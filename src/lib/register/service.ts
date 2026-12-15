import prisma from "@/lib/prisma";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  createAuditLogWithDiff,
} from "@/lib/audit-log";
import { BadRequestError, NotFoundError } from "@/lib/api-route";
import { LIVE_ALLOCATION_STATUSES } from "@/lib/house-queue/state";
import {
  groupRows,
  matchesRegisterFilters,
  numericCell,
  REGISTER_EDITABLE_FIELDS,
  summarizeRows,
  textCell,
  type RegisterEditableField,
  type RegisterFilters,
  type RegisterPeriod,
  type RegisterRow,
  type ResidentRegisterPayload,
  type StandardAllocationRow,
} from "./format";

export type {
  RegisterRow,
  ResidentRegisterPayload,
  StandardAllocationRow,
} from "./format";

function makeRow(input: {
  allocationId: string | null;
  householdId: string;
  block: string;
  blockSortOrder: number;
  houseNumber: string;
  employeeName: string;
  department: string;
  employeeNumber: string;
  familyMale: number | null;
  familyFemale: number | null;
  familyTotal: number | null;
  dependentsText: string | null;
  unauthorizedActivities: string | null;
  remarks: string | null;
  awaitingInspection: boolean;
  active: boolean;
}): RegisterRow {
  const isFreeHouse = !input.active;
  return {
    rowKey: input.allocationId
      ? `allocation:${input.allocationId}`
      : `house:${input.householdId}`,
    allocationId: input.allocationId,
    householdId: input.householdId,
    block: input.block,
    blockSortOrder: input.blockSortOrder,
    isFreeHouse,
    awaitingInspection: input.awaitingInspection,
    houseNumber: input.houseNumber,
    employeeName: isFreeHouse ? "" : input.employeeName,
    department: isFreeHouse ? "" : input.department,
    employeeNumber: isFreeHouse ? "" : input.employeeNumber,
    familyMale: numericCell(input.familyMale),
    familyFemale: numericCell(input.familyFemale),
    familyTotal: numericCell(input.familyTotal),
    dependentsText: textCell(input.dependentsText),
    unauthorizedActivities: textCell(input.unauthorizedActivities),
    remarks: textCell(
      isFreeHouse
        ? "ባዶ ቤት / Free house"
        : input.awaitingInspection
          ? "Awaiting Inspection"
          : input.remarks,
    ),
  };
}

export async function getRegistrationPeriod(
  organizationId: string,
): Promise<RegisterPeriod> {
  const row = await prisma.registrationPeriod.findFirst({
    where: { organizationId, label: "2025/2026" },
    select: { label: true, periodFrom: true, periodTo: true },
  });
  return row
    ? {
        label: row.label,
        from: row.periodFrom.toISOString().slice(0, 10),
        to: row.periodTo.toISOString().slice(0, 10),
      }
    : { label: "2025/2026", from: "2025-01-01", to: "2026-12-31" };
}

/**
 * One read model for the register. Every live allocation comes from the same
 * HouseAllocation ledger the queue writes; free houses are derived from the
 * absence of an active, non-terminal allocation. No register-owned copy of
 * allocation state exists.
 */
export async function listResidentRegister(
  organizationId: string,
): Promise<ResidentRegisterPayload> {
  const [allocations, households, period] = await Promise.all([
    prisma.houseAllocation.findMany({
      where: {
        organizationId,
        status: { in: [...LIVE_ALLOCATION_STATUSES] },
      },
      orderBy: [{ priorityRank: "asc" }, { employee: { lastname: "asc" } }],
      select: {
        id: true,
        status: true,
        mcdScore: true,
        priorityRank: true,
        decidedAt: true,
        householdId: true,
        familyMale: true,
        familyFemale: true,
        familyTotal: true,
        dependentsText: true,
        unauthorizedActivities: true,
        remarks: true,
        household: {
          select: {
            id: true,
            block: true,
            blockSortOrder: true,
            houseNumber: true,
          },
        },
        employee: {
          select: {
            firstname: true,
            lastname: true,
            employeeNumber: true,
            department: { select: { name: true } },
          },
        },
        inspection: {
          select: { resolvedTo: true, completedAt: true },
        },
      },
    }),
    prisma.household.findMany({
      where: { organizationId },
      select: {
        id: true,
        block: true,
        blockSortOrder: true,
        houseNumber: true,
        status: true,
        occupancyStatus: true,
        inspections: {
          where: { resolvedTo: null },
          select: { id: true },
          take: 1,
        },
      },
      orderBy: [{ blockSortOrder: "asc" }, { houseNumber: "asc" }],
    }),
    getRegistrationPeriod(organizationId),
  ]);

  const occupiedHouseIds = new Set(
    allocations
      .map((a) => a.householdId)
      .filter((id): id is string => Boolean(id)),
  );

  const rows: RegisterRow[] = allocations
    .filter((a) => a.household)
    .map((a) => {
      const house = a.household;
      if (!house) throw new NotFoundError("Allocation house not found.");
      const employee = a.employee;
      return makeRow({
        allocationId: a.id,
        householdId: house.id,
        block: house.block ?? "Unassigned Block",
        blockSortOrder: house.blockSortOrder,
        houseNumber: house.houseNumber,
        employeeName: employee
          ? `${employee.firstname} ${employee.lastname}`.trim()
          : "",
        department: employee?.department?.name ?? "",
        employeeNumber: employee?.employeeNumber ?? "",
        familyMale: a.familyMale,
        familyFemale: a.familyFemale,
        familyTotal: a.familyTotal,
        dependentsText: a.dependentsText,
        unauthorizedActivities: a.unauthorizedActivities,
        remarks: a.remarks,
        awaitingInspection:
          !a.inspection?.resolvedTo &&
          Boolean(a.inspection) &&
          /release_pending/i.test(a.status),
        active: true,
      });
    });

  for (const house of households) {
    if (occupiedHouseIds.has(house.id)) continue;
    rows.push(
      makeRow({
        allocationId: null,
        householdId: house.id,
        block: house.block ?? "Unassigned Block",
        blockSortOrder: house.blockSortOrder,
        houseNumber: house.houseNumber,
        employeeName: "",
        department: "",
        employeeNumber: "",
        familyMale: null,
        familyFemale: null,
        familyTotal: null,
        dependentsText: null,
        unauthorizedActivities: null,
        remarks: null,
        awaitingInspection: house.inspections.length > 0,
        active: false,
      }),
    );
  }

  const standardRows: StandardAllocationRow[] = allocations.map((a) => ({
    allocationId: a.id,
    status: a.status,
    mcdScore: a.mcdScore ?? null,
    priorityRank: a.priorityRank ?? null,
    decidedAt: a.decidedAt?.toISOString() ?? null,
    decidedByName: null,
    awaitingHandback: /release_pending/i.test(a.status),
    house: null,
    employee: null,
    inspection: null,
    releaseRequest: null,
  }));

  return buildPayload(rows, period, {}, standardRows);
}

export function filterRegisterRows(
  rows: RegisterRow[],
  filters: RegisterFilters,
): RegisterRow[] {
  return rows.filter((row) => matchesRegisterFilters(row, filters));
}

export function buildPayload(
  rows: RegisterRow[],
  period: RegisterPeriod,
  filters: RegisterFilters,
  standardRows: StandardAllocationRow[] = [],
): ResidentRegisterPayload {
  const filtered = filterRegisterRows(rows, filters);
  return {
    rows: filtered,
    blocks: groupRows(filtered),
    summary: summarizeRows(filtered),
    period,
    standardRows,
  };
}

const isEditableField = (value: string): value is RegisterEditableField =>
  (REGISTER_EDITABLE_FIELDS as readonly string[]).includes(value);

function parseCell(
  field: RegisterEditableField,
  value: unknown,
): number | string | null {
  if (value === null || value === undefined || value === "") return null;
  if (
    field === "familyMale" ||
    field === "familyFemale" ||
    field === "familyTotal"
  ) {
    if (
      typeof value !== "number" ||
      !Number.isSafeInteger(value) ||
      value < 0
    ) {
      throw new BadRequestError(`${field} must be a non-negative integer.`);
    }
    return value;
  }
  if (typeof value !== "string") {
    throw new BadRequestError(`${field} must be text.`);
  }
  return value.trim() || null;
}

export interface UpdateRegisterCellParams {
  organizationId: string;
  allocationId: string;
  field: RegisterEditableField;
  value: unknown;
  changedById: string;
}

export async function updateRegisterCell({
  organizationId,
  allocationId,
  field,
  value,
  changedById,
}: UpdateRegisterCellParams): Promise<RegisterRow | null> {
  if (!isEditableField(field)) {
    throw new BadRequestError(`Field ${field} is read-only.`);
  }
  const parsed = parseCell(field, value);

  const existing = await findExistingRow(organizationId, allocationId);
  if (!existing) {
    throw new NotFoundError("Allocation not found in this organization.");
  }
  const before: Record<string, unknown> = {
    familyMale: existing.familyMale,
    familyFemale: existing.familyFemale,
    familyTotal: existing.familyTotal,
    dependentsText: existing.dependentsText,
    unauthorizedActivities: existing.unauthorizedActivities,
    remarks: existing.remarks,
  };
  if (before[field] === parsed) return listSingleRow(existing);

  const after = { ...before, [field]: parsed };

  await prisma.$transaction(async (tx) => {
    await tx.houseAllocation.update({
      where: { id: allocationId },
      data: { [field]: parsed },
    });
    await tx.allocationRegisterAudit.create({
      data: {
        organizationId,
        allocationId,
        changedById,
        changedFields: [field],
        beforeValues: before as never,
        afterValues: after as never,
      },
    });
    await createAuditLogWithDiff({
      tx,
      userId: changedById,
      action: AUDIT_ACTIONS.UPDATE,
      entity: AUDIT_ENTITIES.HOUSE_QUEUE,
      entityId: allocationId,
      before,
      after,
      details: { source: "resident_register_inline_edit", field },
    });
  });

  return listSingleRow(existing);
}

type ExistingRegisterRow = NonNullable<
  Awaited<ReturnType<typeof findExistingRow>>
>;

async function findExistingRow(organizationId: string, allocationId: string) {
  return prisma.houseAllocation.findFirst({
    where: { id: allocationId, organizationId },
    select: {
      id: true,
      status: true,
      householdId: true,
      familyMale: true,
      familyFemale: true,
      familyTotal: true,
      dependentsText: true,
      unauthorizedActivities: true,
      remarks: true,
      household: {
        select: { block: true, blockSortOrder: true, houseNumber: true },
      },
      employee: {
        select: {
          firstname: true,
          lastname: true,
          employeeNumber: true,
          department: { select: { name: true } },
        },
      },
      inspection: { select: { resolvedTo: true } },
    },
  });
}

function listSingleRow(existing: ExistingRegisterRow): RegisterRow {
  const house = existing.household;
  return makeRow({
    allocationId: existing.id,
    householdId: existing.householdId ?? "",
    block: house?.block ?? "Unassigned Block",
    blockSortOrder: house?.blockSortOrder ?? 0,
    houseNumber: house?.houseNumber ?? "",
    employeeName: existing.employee
      ? `${existing.employee.firstname} ${existing.employee.lastname}`.trim()
      : "",
    department: existing.employee?.department?.name ?? "",
    employeeNumber: existing.employee?.employeeNumber ?? "",
    familyMale: existing.familyMale,
    familyFemale: existing.familyFemale,
    familyTotal: existing.familyTotal,
    dependentsText: existing.dependentsText,
    unauthorizedActivities: existing.unauthorizedActivities,
    remarks: existing.remarks,
    awaitingInspection:
      !existing.inspection?.resolvedTo &&
      /release_pending/i.test(existing.status),
    active: true,
  });
}
