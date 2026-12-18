import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => {
  const m: any = {
    houseAllocation: { findMany: vi.fn() },
    occupiedHouseEntry: { findMany: vi.fn() },
    occupiedHouseImportBatch: { findFirst: vi.fn() },
  };
  m["$extends"] = vi.fn(() => m);
  m["$transaction"] = vi.fn(async (fn: any) => fn(m));
  return m;
});

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));
vi.mock("@/lib/ai/cache", () => ({
  CACHE_DOMAIN: { housing: "housing", queue: "queue" },
  invalidateAssistantCache: vi.fn(),
}));
vi.mock("@/lib/audit-log", () => ({
  AUDIT_ACTIONS: { UPDATE: "UPDATE", APPROVE: "APPROVE" },
  AUDIT_ENTITIES: { HOUSEHOLD: "HOUSEHOLD", HOUSE_QUEUE: "HOUSE_QUEUE" },
  createAuditLog: vi.fn(),
  createAuditLogWithDiff: vi.fn(),
}));

import { fetchAllAllocatedEntries } from "../occupied-houses-query";

describe("occupied houses release readiness", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.occupiedHouseImportBatch.findFirst.mockResolvedValue(null);
  });

  it("enables release for resolvable register/import row and gives actionable reason when employee/house are missing", async () => {
    prismaMock.houseAllocation.findMany.mockResolvedValue([]);
    prismaMock.occupiedHouseEntry.findMany.mockResolvedValue([
      {
        id: "row-ok",
        source: "REGISTER_IMPORT",
        allocationId: null,
        employeeId: "emp-1",
        householdId: "hh-1",
        importBatchId: "b1",
        rowIndex: 1,
        occupantName: "Abebe Kebede",
        houseNo: "D-01",
        location: "D-House",
        department: "Ops",
        empId: "E001",
        familyMale: 1,
        familyFemale: 1,
        familyTotal: 2,
        dependents: null,
        unauthorizedActivity: null,
        remark: null,
        flags: [],
        importRaw: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        employee: {
          id: "emp-1",
          firstname: "Abebe",
          lastname: "Kebede",
          employeeNumber: "E001",
          jobGrade: 13,
        },
        household: {
          id: "hh-1",
          hid: "H-1",
          houseNumber: "D-01",
          houseType: "B",
          occupancyStatus: "Occupied",
        },
      },
      {
        id: "row-missing",
        source: "REGISTER_IMPORT",
        allocationId: null,
        employeeId: null,
        householdId: null,
        importBatchId: "b1",
        rowIndex: 2,
        occupantName: null,
        houseNo: null,
        location: null,
        department: "Ops",
        empId: null,
        familyMale: null,
        familyFemale: null,
        familyTotal: null,
        dependents: null,
        unauthorizedActivity: null,
        remark: null,
        flags: ["NO_EMPID", "NO_HOUSE_NO"],
        importRaw: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        employee: null,
        household: null,
      },
      {
        id: "row-partial",
        source: "REGISTER_IMPORT",
        allocationId: null,
        employeeId: null,
        householdId: null,
        importBatchId: "b1",
        rowIndex: 3,
        occupantName: "Unknown",
        houseNo: "D-99",
        location: null,
        department: "Ops",
        empId: null,
        familyMale: null,
        familyFemale: null,
        familyTotal: null,
        dependents: null,
        unauthorizedActivity: null,
        remark: null,
        flags: [],
        importRaw: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        employee: null,
        household: null,
      },
    ]);

    const rows = await fetchAllAllocatedEntries("org-1");
    const ok = rows.find((r) => r.id === "row-ok");
    const missing = rows.find((r) => r.id === "row-missing");
    const partial = rows.find((r) => r.id === "row-partial");

    expect(ok).toMatchObject({
      source: "REGISTER_IMPORT",
      canStartRelease: true,
      releaseBlockedReason: null,
    });
    // fully missing -> blocked with actionable reason
    expect(missing).toMatchObject({
      source: "REGISTER_IMPORT",
      canStartRelease: false,
    });
    expect(missing?.releaseBlockedReason).toContain(
      "Cannot release: missing employee",
    );
    expect(missing?.releaseBlockedReason).toContain("house");
    // partial info -> allowed to attempt; prepare will resolve or return specific actionable error (not found/ambiguous)
    expect(partial).toMatchObject({
      source: "REGISTER_IMPORT",
      canStartRelease: true,
      releaseBlockedReason: null,
    });
  });

  it("excludes register entries linked to finalized allocations (released house not shown as allocated)", async () => {
    prismaMock.houseAllocation.findMany.mockResolvedValue([]);
    prismaMock.occupiedHouseEntry.findMany.mockResolvedValue([
      {
        id: "row-linked-released",
        source: "REGISTER_IMPORT",
        allocationId: "alloc-released",
        employeeId: "emp-1",
        householdId: "hh-1",
        importBatchId: "b1",
        rowIndex: 1,
        occupantName: "Abebe Kebede",
        houseNo: "D-01",
        location: "D-House",
        department: "Ops",
        empId: "E001",
        familyMale: null,
        familyFemale: null,
        familyTotal: null,
        dependents: null,
        unauthorizedActivity: null,
        remark: null,
        flags: [],
        importRaw: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        employee: {
          id: "emp-1",
          firstname: "Abebe",
          lastname: "Kebede",
          employeeNumber: "E001",
          jobGrade: 13,
        },
        household: {
          id: "hh-1",
          hid: "H-1",
          houseNumber: "D-01",
          houseType: "B",
          occupancyStatus: "Vacant",
        },
      },
    ]);
    const rows = await fetchAllAllocatedEntries("org-1");
    expect(rows).toHaveLength(0);
  });
});
