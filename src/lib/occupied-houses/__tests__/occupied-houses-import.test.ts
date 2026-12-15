import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";

const mockState = {
  hashes: new Set<string>(),
  batches: new Map<string, { id: string; fileName: string; status: string }>(),
  entries: [] as Array<{ importBatchId: string; rowHash: string }>,
};

vi.mock("@/lib/prisma", () => {
  const txClient = {
    occupiedHouseEntry: {
      findMany: vi.fn(async () =>
        [...mockState.hashes].map((rowHash) => ({ rowHash })),
      ),
      createMany: vi.fn(
        async ({
          data,
        }: {
          data: Array<{ importBatchId: string; rowHash: string }>;
        }) => {
          let count = 0;
          for (const item of data) {
            if (!mockState.hashes.has(item.rowHash)) {
              mockState.hashes.add(item.rowHash);
              mockState.entries.push(item);
              count += 1;
            }
          }
          return { count };
        },
      ),
      deleteMany: vi.fn(
        async ({ where }: { where: { importBatchId: string } }) => {
          const before = mockState.entries.length;
          mockState.entries = mockState.entries.filter(
            (e) => e.importBatchId !== where.importBatchId,
          );
          mockState.hashes = new Set(mockState.entries.map((e) => e.rowHash));
          return { count: before - mockState.entries.length };
        },
      ),
    },
    occupiedHouseImportBatch: {
      create: vi.fn(
        async ({ data }: { data: { fileName: string; status: string } }) => {
          const id = `batch-${mockState.batches.size + 1}`;
          mockState.batches.set(id, {
            id,
            fileName: data.fileName,
            status: data.status,
          });
          return { id, ...data };
        },
      ),
      findFirst: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockState.batches.get(where.id) ?? null;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { status: string };
        }) => {
          const b = mockState.batches.get(where.id);
          if (b) b.status = data.status;
          return b;
        },
      ),
    },
    audit_logs: {
      create: vi.fn(async () => ({})),
    },
  };

  return {
    default: {
      employee: { findMany: vi.fn(async () => []) },
      household: { findMany: vi.fn(async () => []) },
      occupiedHouseEntry: txClient.occupiedHouseEntry,
      occupiedHouseImportBatch: txClient.occupiedHouseImportBatch,
      $extends: vi.fn(() => ({})),
      $transaction: vi.fn(
        async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient),
      ),
    },
  };
});

vi.mock("@/lib/audit-log", () => ({
  AUDIT_ACTIONS: { IMPORT: "IMPORT", DELETE: "DELETE", UPDATE: "UPDATE" },
  AUDIT_ENTITIES: { HOUSEHOLD: "household", HOUSE_QUEUE: "house_queue" },
  createAuditLog: vi.fn(async () => {}),
  createAuditLogWithDiff: vi.fn(async () => {}),
}));

import {
  commitHouseRegisterImport,
  rollbackHouseRegisterImport,
} from "../occupied-houses-import";

async function makeWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Occupied_Houses");
  ws.mergeCells("G1:I1");
  ws.getCell("G1").value = "ህጋዊ የቤተሰብ ብዛት";
  ws.getRow(2).values = [
    "ተ.ቁ",
    "የሠራተኛው ሙሉ ስም",
    "የቤት ቁጥር",
    "Location / የሰፈር ስም",
    "የሥራ ክፍል",
    "መለያ ቁጥር",
    "ወንድ",
    "ሴት",
    "ድምር",
    "በጥገኝነት የሚኖሩ ሙሉ ስም",
    "ያልተፈቀዱ ሥራዎች",
    "መግለጫ",
  ];
  ws.getRow(3).values = [
    1,
    "አበበ",
    "D-1",
    "D-House",
    "Dept",
    "001",
    1,
    1,
    2,
    "-",
    "-",
    "-",
  ];
  ws.getRow(4).values = [
    2,
    "ከበደ",
    "D-2",
    "D-House",
    "Dept",
    "002",
    2,
    1,
    3,
    "-",
    "-",
    "-",
  ];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("commitHouseRegisterImport & rollbackHouseRegisterImport", () => {
  beforeEach(() => {
    mockState.hashes.clear();
    mockState.batches.clear();
    mockState.entries = [];
  });

  it("imports rows idempotently and rolls back by batchId", async () => {
    const buffer = await makeWorkbook();

    const first = await commitHouseRegisterImport({
      organizationId: "org-1",
      fileName: "MSF_Occupied_Houses_FINAL.xlsx",
      buffer,
      userId: "user-1",
    });
    expect(first.insertedCount).toBe(2);
    expect(first.skippedCount).toBe(0);

    // Re-importing the exact same file adds 0 rows
    const second = await commitHouseRegisterImport({
      organizationId: "org-1",
      fileName: "MSF_Occupied_Houses_FINAL.xlsx",
      buffer,
      userId: "user-1",
    });
    expect(second.insertedCount).toBe(0);
    expect(second.skippedCount).toBe(2);

    // Rollback removes the whole batch
    const rolled = await rollbackHouseRegisterImport({
      organizationId: "org-1",
      batchId: first.batchId,
      userId: "user-1",
    });
    expect(rolled.deletedCount).toBe(2);
    expect(mockState.entries.length).toBe(0);
  });
});
