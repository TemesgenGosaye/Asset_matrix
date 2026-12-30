import prisma from "@/lib/prisma";
import { AUDIT_ACTIONS, AUDIT_ENTITIES, createAuditLog } from "@/lib/audit-log";
import { BadRequestError, NotFoundError } from "@/lib/api-route";
import { repairMojibakeText } from "./mojibake";
import { parseOccupiedHousesWorkbook } from "./occupied-houses-parse";
import type {
  ParsedRegisterWorkbook,
  RegisterFlag,
} from "./occupied-houses-types";

export interface RegisterImportPreview {
  sheetName: string;
  headerRowNumber: number;
  totalRows: number;
  newRowsCount: number;
  alreadyImportedCount: number;
  matchedEmployeesCount: number;
  unmatchedEmployeesCount: number;
  matchedHouseholdsCount: number;
  unmatchedHouseholdsCount: number;
  locationCounts: ParsedRegisterWorkbook["locationCounts"];
  flagCounts: Record<RegisterFlag, number>;
  suggestedLocationMerges: ParsedRegisterWorkbook["suggestedLocationMerges"];
  problemRows: ParsedRegisterWorkbook["problemRows"];
}

export interface RegisterImportCommitResult {
  batchId: string;
  fileName: string;
  totalParsed: number;
  insertedCount: number;
  skippedCount: number;
}

function normKey(value: string | null | undefined): string {
  return (repairMojibakeText(value) ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

async function buildLookupMaps(organizationId: string) {
  const [employees, households] = await Promise.all([
    prisma.employee.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, employeeNumber: true },
    }),
    prisma.household.findMany({
      where: { organizationId },
      select: { id: true, houseNumber: true, locationName: true, block: true },
    }),
  ]);

  const employeeByEmpId = new Map<string, string>();
  for (const emp of employees) {
    const employeeNumber = repairMojibakeText(emp.employeeNumber);
    if (employeeNumber) {
      employeeByEmpId.set(employeeNumber.trim(), emp.id);
    }
  }

  const householdByLocAndNo = new Map<string, string>();
  for (const h of households) {
    const numKey = normKey(h.houseNumber);
    if (!numKey) continue;
    if (h.locationName) {
      householdByLocAndNo.set(`${normKey(h.locationName)}::${numKey}`, h.id);
    }
    if (h.block) {
      householdByLocAndNo.set(`${normKey(h.block)}::${numKey}`, h.id);
    }
  }

  return { employeeByEmpId, householdByLocAndNo };
}

export async function previewHouseRegisterImport(
  organizationId: string,
  buffer: Buffer | ArrayBuffer | Uint8Array,
): Promise<RegisterImportPreview> {
  const parsed = await parseOccupiedHousesWorkbook(buffer);
  const [{ employeeByEmpId, householdByLocAndNo }, existingHashes] =
    await Promise.all([
      buildLookupMaps(organizationId),
      prisma.occupiedHouseEntry.findMany({
        where: { organizationId, rowHash: { not: null } },
        select: { rowHash: true },
      }),
    ]);

  const existingSet = new Set(
    existingHashes.map((r) => r.rowHash).filter((h): h is string => Boolean(h)),
  );

  let alreadyImportedCount = 0;
  let matchedEmployeesCount = 0;
  let unmatchedEmployeesCount = 0;
  let matchedHouseholdsCount = 0;
  let unmatchedHouseholdsCount = 0;

  for (const row of parsed.rows) {
    if (existingSet.has(row.rowHash)) {
      alreadyImportedCount += 1;
    }
    if (row.empId && employeeByEmpId.has(row.empId)) {
      matchedEmployeesCount += 1;
    } else {
      unmatchedEmployeesCount += 1;
    }

    const houseKey = `${normKey(row.location)}::${normKey(row.houseNo)}`;
    if (row.location && row.houseNo && householdByLocAndNo.has(houseKey)) {
      matchedHouseholdsCount += 1;
    } else {
      unmatchedHouseholdsCount += 1;
    }
  }

  return {
    sheetName: parsed.sheetName,
    headerRowNumber: parsed.headerRowNumber,
    totalRows: parsed.totalRows,
    newRowsCount: parsed.totalRows - alreadyImportedCount,
    alreadyImportedCount,
    matchedEmployeesCount,
    unmatchedEmployeesCount,
    matchedHouseholdsCount,
    unmatchedHouseholdsCount,
    locationCounts: parsed.locationCounts,
    flagCounts: parsed.flagCounts,
    suggestedLocationMerges: parsed.suggestedLocationMerges,
    problemRows: parsed.problemRows,
  };
}

export async function commitHouseRegisterImport(params: {
  organizationId: string;
  fileName: string;
  buffer: Buffer | ArrayBuffer | Uint8Array;
  userId: string | null;
  locationOverrides?: Record<string, string>;
}): Promise<RegisterImportCommitResult> {
  const { organizationId, fileName, buffer, userId, locationOverrides } =
    params;
  const parsed = await parseOccupiedHousesWorkbook(buffer);
  const { employeeByEmpId, householdByLocAndNo } =
    await buildLookupMaps(organizationId);

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.occupiedHouseEntry.findMany({
        where: { organizationId, rowHash: { not: null } },
        select: { rowHash: true },
      });
      const existingSet = new Set(
        existing.map((r) => r.rowHash).filter((h): h is string => Boolean(h)),
      );

      const newRows = parsed.rows.filter((r) => !existingSet.has(r.rowHash));
      const skippedCount = parsed.rows.length - newRows.length;

      const batch = await tx.occupiedHouseImportBatch.create({
        data: {
          organizationId,
          fileName: (repairMojibakeText(fileName) ?? fileName).slice(0, 255),
          uploadedBy: userId,
          rowCount: newRows.length,
          status: "COMMITTED",
          summary: {
            totalParsed: parsed.totalRows,
            insertedCount: newRows.length,
            skippedCount,
            flagCounts: parsed.flagCounts,
            locationCounts: parsed.locationCounts,
          },
        },
      });

      const CHUNK_SIZE = 500;
      for (let i = 0; i < newRows.length; i += CHUNK_SIZE) {
        const chunk = newRows.slice(i, i + CHUNK_SIZE);
        await tx.occupiedHouseEntry.createMany({
          data: chunk.map((row) => {
            const override = row.location
              ? locationOverrides?.[row.location]
              : undefined;
            const effectiveLocation = override
              ? (repairMojibakeText(override) ?? override)
              : row.location;
            const employeeId = row.empId
              ? (employeeByEmpId.get(row.empId) ?? null)
              : null;
            const houseKey = `${normKey(effectiveLocation)}::${normKey(row.houseNo)}`;
            const householdId =
              effectiveLocation && row.houseNo
                ? (householdByLocAndNo.get(houseKey) ?? null)
                : null;

            return {
              organizationId,
              employeeId,
              householdId,
              importBatchId: batch.id,
              rowHash: row.rowHash,
              rowIndex: row.rowIndex,
              occupantName: row.occupantName,
              houseNo: row.houseNo,
              location: effectiveLocation,
              department: row.department,
              empId: row.empId,
              familyMale: row.familyMale,
              familyFemale: row.familyFemale,
              familyTotal: row.familyTotal,
              dependents: row.dependents,
              unauthorizedActivity: row.unauthorizedActivity,
              remark: row.remark,
              source: "REGISTER_IMPORT",
              flags: row.flags,
              importRaw: row.importRaw,
            };
          }),
          skipDuplicates: true,
        });
      }

      await createAuditLog({
        tx,
        userId,
        action: AUDIT_ACTIONS.IMPORT,
        entity: AUDIT_ENTITIES.HOUSEHOLD,
        entityId: batch.id,
        details: {
          module: "house_register",
          fileName,
          totalParsed: parsed.totalRows,
          insertedCount: newRows.length,
          skippedCount,
        },
      });

      return {
        batchId: batch.id,
        fileName,
        totalParsed: parsed.totalRows,
        insertedCount: newRows.length,
        skippedCount,
      };
    },
    { timeout: 60_000 },
  );
}

export async function rollbackHouseRegisterImport(params: {
  organizationId: string;
  batchId: string;
  userId: string | null;
}): Promise<{ batchId: string; deletedCount: number }> {
  const { organizationId, batchId, userId } = params;

  return prisma.$transaction(
    async (tx) => {
      const batch = await tx.occupiedHouseImportBatch.findFirst({
        where: { id: batchId, organizationId },
      });
      if (!batch) {
        throw new NotFoundError("Import batch not found.");
      }
      if (batch.status === "ROLLED_BACK") {
        throw new BadRequestError("Import batch has already been rolled back.");
      }

      const deleted = await tx.occupiedHouseEntry.deleteMany({
        where: { organizationId, importBatchId: batchId },
      });

      await tx.occupiedHouseImportBatch.update({
        where: { id: batchId },
        data: {
          status: "ROLLED_BACK",
          rolledBackAt: new Date(),
          rolledBackBy: userId,
        },
      });

      await createAuditLog({
        tx,
        userId,
        action: AUDIT_ACTIONS.DELETE,
        entity: AUDIT_ENTITIES.HOUSEHOLD,
        entityId: batchId,
        details: {
          module: "house_register_rollback",
          fileName: batch.fileName,
          deletedCount: deleted.count,
        },
      });

      return {
        batchId,
        deletedCount: deleted.count,
      };
    },
    { timeout: 30_000 },
  );
}
