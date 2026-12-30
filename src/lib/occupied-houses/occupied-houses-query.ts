import prisma from "@/lib/prisma";
import { repairMojibakeDeep, repairMojibakeText } from "./mojibake";
import { CACHE_DOMAIN, invalidateAssistantCache } from "@/lib/ai/cache";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  createAuditLog,
  createAuditLogWithDiff,
} from "@/lib/audit-log";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/api-route";
import { getActiveConfig } from "@/lib/house-queue/config/service";
import {
  eligibilityBandsToJobGradeRules,
  houseCategoryForJobGrade,
} from "@/lib/house-queue/eligibility";
import {
  LIVE_ALLOCATION_STATUSES,
  isReleasePending,
} from "@/lib/house-queue/state";
import type {
  AllocatedHouseEntryDTO,
  AllocatedHousesSummaryDTO,
  RegisterFlag,
  RegisterSourceType,
} from "./occupied-houses-types";

export interface AllocatedHousesFilterParams {
  q?: string;
  locations?: string[];
  departments?: string[];
  flags?: string[];
  source?: RegisterSourceType | "ALL";
  familySizeMin?: number;
  familySizeMax?: number;
  sort?: string;
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function normalizeAmharicSearch(value: string): string {
  return value.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

function sharedKey(
  location: string | null,
  houseNo: string | null,
): string | null {
  if (!houseNo) return null;
  const loc = (location ?? "").trim().toLowerCase();
  const house = houseNo.trim().toLowerCase();
  return `${loc}::${house}`;
}

export async function fetchAllAllocatedEntries(
  organizationId: string,
): Promise<AllocatedHouseEntryDTO[]> {
  const [allocations, registerEntries] = await Promise.all([
    prisma.houseAllocation.findMany({
      where: {
        organizationId,
        status: { in: [...LIVE_ALLOCATION_STATUSES] },
      },
      select: {
        id: true,
        status: true,
        decidedAt: true,
        updatedAt: true,
        employeeId: true,
        householdId: true,
        familyMale: true,
        familyFemale: true,
        familyTotal: true,
        dependentsText: true,
        unauthorizedActivities: true,
        remarks: true,
        employee: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            employeeNumber: true,
            jobGrade: true,
            department: { select: { name: true } },
          },
        },
        household: {
          select: {
            id: true,
            hid: true,
            houseNumber: true,
            houseType: true,
            locationName: true,
            block: true,
            occupancyStatus: true,
          },
        },
        inspection: {
          select: { resolvedTo: true },
        },
      },
    }),
    prisma.occupiedHouseEntry.findMany({
      where: {
        organizationId,
        allocationId: null,
      },
      orderBy: [{ rowIndex: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        source: true,
        allocationId: true,
        employeeId: true,
        householdId: true,
        importBatchId: true,
        rowIndex: true,
        occupantName: true,
        houseNo: true,
        location: true,
        department: true,
        empId: true,
        familyMale: true,
        familyFemale: true,
        familyTotal: true,
        dependents: true,
        unauthorizedActivity: true,
        remark: true,
        flags: true,
        importRaw: true,
        createdAt: true,
        updatedAt: true,
        employee: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            employeeNumber: true,
            jobGrade: true,
          },
        },
        household: {
          select: {
            id: true,
            hid: true,
            houseNumber: true,
            houseType: true,
            occupancyStatus: true,
          },
        },
      },
    }),
  ]);

  const liveAllocationIds = new Set(allocations.map((a) => a.id));
  const combined: AllocatedHouseEntryDTO[] = [];

  for (const a of allocations) {
    const empName = `${a.employee.firstname} ${a.employee.lastname}`.trim();
    const awaiting =
      isReleasePending(a.status) ||
      (!a.inspection?.resolvedTo && /release_pending/i.test(a.status));
    const flags: string[] = [];
    if (!a.employee.employeeNumber) flags.push("NO_EMPID");
    if (!a.household?.houseNumber) flags.push("NO_HOUSE_NO");
    if (
      a.familyTotal !== null &&
      (a.familyMale !== null || a.familyFemale !== null) &&
      a.familyTotal !== (a.familyMale ?? 0) + (a.familyFemale ?? 0)
    ) {
      flags.push("TOTAL_MISMATCH");
    }

    combined.push({
      id: a.id,
      source: "QUEUE",
      allocationId: a.id,
      employeeId: a.employeeId,
      householdId: a.householdId,
      importBatchId: null,
      rowIndex: null,
      occupantName: (repairMojibakeText(empName) as string | null) || null,
      houseNo: repairMojibakeText(a.household?.houseNumber ?? null) as
        string | null,
      location:
        (repairMojibakeText(
          a.household?.locationName ?? a.household?.block ?? null,
        ) as string | null) ?? null,
      department:
        (repairMojibakeText(a.employee.department?.name ?? null) as
          string | null) ?? null,
      empId:
        (repairMojibakeText(a.employee.employeeNumber ?? null) as
          string | null) ?? null,
      familyMale: a.familyMale,
      familyFemale: a.familyFemale,
      familyTotal: a.familyTotal,
      dependents: repairMojibakeText(a.dependentsText) as string | null,
      unauthorizedActivity: repairMojibakeText(a.unauthorizedActivities) as
        string | null,
      remark: awaiting
        ? "Awaiting Inspection"
        : (repairMojibakeText(a.remarks) as string | null),
      flags,
      importRaw: null,
      sharedCount: 1,
      allocationStatus: a.status,
      awaitingInspection: awaiting,
      canRelease: !awaiting && a.status === "allocated",
      canAdopt: false,
      adoptionBlockedReason: null,
      canStartRelease: !awaiting && a.status === "allocated",
      releaseBlockedReason: awaiting
        ? "Release already requested. Awaiting inspection."
        : a.status !== "allocated"
          ? "Only active allocations can be released."
          : null,
      releaseEmployee: {
        id: a.employee.id,
        name: (repairMojibakeText(empName) as string | null) || "",
        employeeNumber: repairMojibakeText(a.employee.employeeNumber),
        jobGrade: a.employee.jobGrade,
      },
      houseHid: repairMojibakeText(a.household?.hid ?? null) as string | null,
      houseType: repairMojibakeText(a.household?.houseType ?? null) as
        string | null,
      occupancyStatus: repairMojibakeText(
        a.household?.occupancyStatus ?? null,
      ) as string | null,
      decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
      updatedAt: a.updatedAt.toISOString(),
    });
  }

  for (const entry of registerEntries) {
    // Linked entries are represented by the allocation ledger (live or finalized).
    if (entry.allocationId) continue;

    const hasEmployee = Boolean(entry.employeeId && entry.employee);
    const hasHousehold = Boolean(entry.householdId && entry.household);
    const hasResolvableEmployee =
      hasEmployee ||
      Boolean((entry.empId ?? "").trim()) ||
      Boolean((entry.occupantName ?? "").trim());
    const hasResolvableHousehold =
      hasHousehold ||
      Boolean((entry.houseNo ?? "").trim()) ||
      Boolean((entry.location ?? "").trim());
    const missing: string[] = [];
    if (!hasResolvableEmployee)
      missing.push("employee (set Emp ID or occupant name)");
    if (!hasResolvableHousehold)
      missing.push(
        "house (set House No; Location helps avoid ambiguous matches)",
      );
    const adoptionBlockedReason = entry.allocationId
      ? "This register row is already linked to an allocation record."
      : missing.length > 0
        ? `Cannot adopt: missing ${missing.join(" and ")}.`
        : null;
    const canStartRelease =
      !entry.allocationId && hasResolvableEmployee && hasResolvableHousehold;
    const releaseBlockedReason = entry.allocationId
      ? "This register row is already linked to an allocation record. Refresh and use the current queue status."
      : missing.length > 0
        ? `Cannot release: missing ${missing.join(" and ")}.`
        : null;

    combined.push({
      id: entry.id,
      source: entry.source,
      allocationId: entry.allocationId,
      employeeId: entry.employeeId,
      householdId: entry.householdId,
      importBatchId: entry.importBatchId,
      rowIndex: entry.rowIndex,
      occupantName: repairMojibakeText(entry.occupantName) as string | null,
      houseNo: repairMojibakeText(entry.houseNo) as string | null,
      location: repairMojibakeText(entry.location) as string | null,
      department: repairMojibakeText(entry.department) as string | null,
      empId: repairMojibakeText(entry.empId) as string | null,
      familyMale: entry.familyMale,
      familyFemale: entry.familyFemale,
      familyTotal: entry.familyTotal,
      dependents: repairMojibakeText(entry.dependents) as string | null,
      unauthorizedActivity: repairMojibakeText(entry.unauthorizedActivity) as
        string | null,
      remark: repairMojibakeText(entry.remark) as string | null,
      flags: entry.flags,
      importRaw:
        entry.importRaw && typeof entry.importRaw === "object"
          ? repairMojibakeDeep(entry.importRaw as Record<string, unknown>)
          : null,
      sharedCount: 1,
      allocationStatus: null,
      awaitingInspection: false,
      canRelease: false,
      canAdopt: canStartRelease,
      adoptionBlockedReason,
      canStartRelease,
      releaseBlockedReason,
      releaseEmployee: entry.employee
        ? {
            id: entry.employee.id,
            name:
              (repairMojibakeText(
                `${entry.employee.firstname} ${entry.employee.lastname}`.trim(),
              ) as string | null) || "",
            employeeNumber: repairMojibakeText(entry.employee.employeeNumber),
            jobGrade: entry.employee.jobGrade,
          }
        : null,
      houseHid: repairMojibakeText(entry.household?.hid ?? null) as
        string | null,
      houseType: repairMojibakeText(entry.household?.houseType ?? null) as
        string | null,
      occupancyStatus: repairMojibakeText(
        entry.household?.occupancyStatus ?? null,
      ) as string | null,
      decidedAt: null,
      updatedAt: entry.updatedAt.toISOString(),
    });
  }

  // Compute sharedCount per (location, houseNo)
  const sharedCounts = new Map<string, number>();
  for (const row of combined) {
    const key = sharedKey(row.location, row.houseNo);
    if (key) {
      sharedCounts.set(key, (sharedCounts.get(key) ?? 0) + 1);
    }
  }
  for (const row of combined) {
    const key = sharedKey(row.location, row.houseNo);
    row.sharedCount = key ? (sharedCounts.get(key) ?? 1) : 1;
  }

  return combined;
}

export function filterAndSortEntries(
  allRows: AllocatedHouseEntryDTO[],
  params: AllocatedHousesFilterParams,
): AllocatedHouseEntryDTO[] {
  const q = params.q ? normalizeAmharicSearch(params.q) : "";
  const locSet =
    params.locations && params.locations.length > 0
      ? new Set(params.locations)
      : null;
  const deptSet =
    params.departments && params.departments.length > 0
      ? new Set(params.departments)
      : null;
  const flagSet =
    params.flags && params.flags.length > 0 ? new Set(params.flags) : null;

  let filtered = allRows.filter((row) => {
    if (
      params.source &&
      params.source !== "ALL" &&
      row.source !== params.source
    ) {
      return false;
    }
    if (locSet && !locSet.has(row.location ?? "(Blank)")) {
      return false;
    }
    if (deptSet && !deptSet.has(row.department ?? "(Blank)")) {
      return false;
    }
    if (flagSet && !row.flags.some((f) => flagSet.has(f))) {
      return false;
    }
    if (
      params.familySizeMin !== undefined &&
      (row.familyTotal === null || row.familyTotal < params.familySizeMin)
    ) {
      return false;
    }
    if (
      params.familySizeMax !== undefined &&
      (row.familyTotal === null || row.familyTotal > params.familySizeMax)
    ) {
      return false;
    }
    if (q) {
      const haystack = normalizeAmharicSearch(
        [
          row.occupantName,
          row.houseNo,
          row.location,
          row.department,
          row.empId,
          row.dependents,
          row.unauthorizedActivity,
          row.remark,
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const sortField = params.sort ?? "default";
  const dir = params.dir === "desc" ? -1 : 1;

  if (sortField !== "default") {
    filtered = [...filtered].sort((a, b) => {
      let va: string | number | null = null;
      let vb: string | number | null = null;
      switch (sortField) {
        case "occupantName":
          va = a.occupantName;
          vb = b.occupantName;
          break;
        case "houseNo":
          va = a.houseNo;
          vb = b.houseNo;
          break;
        case "location":
          va = a.location;
          vb = b.location;
          break;
        case "department":
          va = a.department;
          vb = b.department;
          break;
        case "empId":
          va = a.empId;
          vb = b.empId;
          break;
        case "familyMale":
          va = a.familyMale;
          vb = b.familyMale;
          break;
        case "familyFemale":
          va = a.familyFemale;
          vb = b.familyFemale;
          break;
        case "familyTotal":
          va = a.familyTotal;
          vb = b.familyTotal;
          break;
        case "source":
          va = a.source;
          vb = b.source;
          break;
        default:
          va = a.rowIndex ?? 999999;
          vb = b.rowIndex ?? 999999;
      }

      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;

      if (typeof va === "number" && typeof vb === "number") {
        return (va - vb) * dir;
      }
      return String(va).localeCompare(String(vb)) * dir;
    });
  }

  return filtered;
}

export async function queryAllocatedHouses(
  organizationId: string,
  params: AllocatedHousesFilterParams,
) {
  const allRows = await fetchAllAllocatedEntries(organizationId);
  const filtered = filterAndSortEntries(allRows, params);

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(10, params.pageSize ?? 50));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  // Facets for filter dropdowns
  const departments = [
    ...new Set(
      allRows.map((r) => r.department).filter((d): d is string => Boolean(d)),
    ),
  ].sort((a, b) => a.localeCompare(b));

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
    departments,
  };
}

export async function getAllocatedHousesSummary(
  organizationId: string,
): Promise<AllocatedHousesSummaryDTO> {
  const [allRows, lastBatch] = await Promise.all([
    fetchAllAllocatedEntries(organizationId),
    prisma.occupiedHouseImportBatch.findFirst({
      where: { organizationId, status: "COMMITTED" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fileName: true,
        createdAt: true,
        rowCount: true,
        status: true,
      },
    }),
  ]);

  let queueRecords = 0;
  let registerRecords = 0;
  let manualRecords = 0;
  let totalFamilyMembers = 0;
  let flaggedRows = 0;

  const locationMap = new Map<string, number>();
  const flagCounts: Record<string, number> = {
    NO_EMPID: 0,
    UNNAMED: 0,
    DUPLICATE_EMPID: 0,
    NO_HOUSE_NO: 0,
    TOTAL_MISMATCH: 0,
  };

  for (const row of allRows) {
    if (row.source === "QUEUE") queueRecords += 1;
    else if (row.source === "REGISTER_IMPORT") registerRecords += 1;
    else manualRecords += 1;

    if (row.familyTotal !== null) {
      totalFamilyMembers += row.familyTotal;
    }
    if (row.flags.length > 0) {
      flaggedRows += 1;
      for (const f of row.flags) {
        flagCounts[f] = (flagCounts[f] ?? 0) + 1;
      }
    }
    const loc = row.location ?? "(Blank)";
    locationMap.set(loc, (locationMap.get(loc) ?? 0) + 1);
  }

  const locations = [...locationMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([location, count]) => ({ location, count }));

  return {
    totalRecords: allRows.length,
    queueRecords,
    registerRecords,
    manualRecords,
    locationCount: locations.length,
    totalFamilyMembers,
    flaggedRows,
    flagCounts,
    locations,
    lastImport: lastBatch
      ? {
          id: lastBatch.id,
          fileName: repairMojibakeText(lastBatch.fileName),
          createdAt: lastBatch.createdAt.toISOString(),
          rowCount: lastBatch.rowCount,
          status: lastBatch.status,
        }
      : null,
  };
}

export interface UpdateAllocatedEntryInput {
  occupantName?: string | null;
  houseNo?: string | null;
  location?: string | null;
  department?: string | null;
  empId?: string | null;
  familyMale?: number | null;
  familyFemale?: number | null;
  familyTotal?: number | null;
  dependents?: string | null;
  unauthorizedActivity?: string | null;
  remark?: string | null;
}

export async function updateAllocatedEntry(params: {
  organizationId: string;
  id: string;
  userId: string;
  data: UpdateAllocatedEntryInput;
}) {
  const { organizationId, id, userId, data } = params;

  const entry = await prisma.occupiedHouseEntry.findFirst({
    where: { id, organizationId },
  });

  if (entry) {
    const nextOccupantName = repairMojibakeText(
      data.occupantName !== undefined ? data.occupantName : entry.occupantName,
    );
    const nextHouseNo = repairMojibakeText(
      data.houseNo !== undefined ? data.houseNo : entry.houseNo,
    );
    const nextLocation = repairMojibakeText(
      data.location !== undefined ? data.location : entry.location,
    );
    const nextDept = repairMojibakeText(
      data.department !== undefined ? data.department : entry.department,
    );
    const nextEmpId = repairMojibakeText(
      data.empId !== undefined ? data.empId : entry.empId,
    );
    const nextMale =
      data.familyMale !== undefined ? data.familyMale : entry.familyMale;
    const nextFemale =
      data.familyFemale !== undefined ? data.familyFemale : entry.familyFemale;
    const nextTotal =
      data.familyTotal !== undefined ? data.familyTotal : entry.familyTotal;
    const nextDeps = repairMojibakeText(
      data.dependents !== undefined ? data.dependents : entry.dependents,
    );
    const nextUnauth = repairMojibakeText(
      data.unauthorizedActivity !== undefined
        ? data.unauthorizedActivity
        : entry.unauthorizedActivity,
    );
    const nextRemark = repairMojibakeText(
      data.remark !== undefined ? data.remark : entry.remark,
    );

    // Recompute row-level flags
    const nextFlags = new Set<RegisterFlag>(
      entry.flags.filter((f): f is RegisterFlag => f === "DUPLICATE_EMPID"),
    );
    if (!nextEmpId) nextFlags.add("NO_EMPID");
    if (!nextOccupantName) nextFlags.add("UNNAMED");
    if (!nextHouseNo) nextFlags.add("NO_HOUSE_NO");
    if (
      nextTotal !== null &&
      (nextMale !== null || nextFemale !== null) &&
      nextTotal !== (nextMale ?? 0) + (nextFemale ?? 0)
    ) {
      nextFlags.add("TOTAL_MISMATCH");
    }

    const before: Record<string, unknown> = {
      occupantName: entry.occupantName,
      houseNo: entry.houseNo,
      location: entry.location,
      department: entry.department,
      empId: entry.empId,
      familyMale: entry.familyMale,
      familyFemale: entry.familyFemale,
      familyTotal: entry.familyTotal,
      dependents: entry.dependents,
      unauthorizedActivity: entry.unauthorizedActivity,
      remark: entry.remark,
    };
    const after: Record<string, unknown> = {
      occupantName: nextOccupantName,
      houseNo: nextHouseNo,
      location: nextLocation,
      department: nextDept,
      empId: nextEmpId,
      familyMale: nextMale,
      familyFemale: nextFemale,
      familyTotal: nextTotal,
      dependents: nextDeps,
      unauthorizedActivity: nextUnauth,
      remark: nextRemark,
    };

    const norm = (v: string | null | undefined) =>
      (v ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
    let resolvedEmployeeId = entry.employeeId;
    let resolvedHouseholdId = entry.householdId;
    if (nextEmpId !== entry.empId || !resolvedEmployeeId) {
      if (nextEmpId) {
        const emp = await prisma.employee.findFirst({
          where: { organizationId, employeeNumber: nextEmpId, deletedAt: null },
          select: { id: true },
        });
        resolvedEmployeeId =
          emp?.id ?? (nextEmpId === entry.empId ? entry.employeeId : null);
      } else {
        resolvedEmployeeId = null;
      }
    }
    if (
      nextHouseNo !== entry.houseNo ||
      nextLocation !== entry.location ||
      !resolvedHouseholdId
    ) {
      if (nextHouseNo && nextLocation) {
        const households = await prisma.household.findMany({
          where: { organizationId },
          select: {
            id: true,
            houseNumber: true,
            locationName: true,
            block: true,
          },
        });
        const key = `${norm(nextLocation)}::${norm(nextHouseNo)}`;
        const hh = households.find(
          (h) =>
            `${norm(h.locationName ?? h.block)}::${norm(h.houseNumber)}` ===
            key,
        );
        resolvedHouseholdId =
          hh?.id ??
          (nextHouseNo === entry.houseNo && nextLocation === entry.location
            ? entry.householdId
            : null);
      } else {
        resolvedHouseholdId = null;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.occupiedHouseEntry.update({
        where: { id: entry.id },
        data: {
          occupantName: nextOccupantName,
          houseNo: nextHouseNo,
          location: nextLocation,
          department: nextDept,
          empId: nextEmpId,
          employeeId: resolvedEmployeeId,
          householdId: resolvedHouseholdId,
          familyMale: nextMale,
          familyFemale: nextFemale,
          familyTotal: nextTotal,
          dependents: nextDeps,
          unauthorizedActivity: nextUnauth,
          remark: nextRemark,
          flags: [...nextFlags],
        },
      });
      await createAuditLogWithDiff({
        tx,
        userId,
        action: AUDIT_ACTIONS.UPDATE,
        entity: AUDIT_ENTITIES.HOUSEHOLD,
        entityId: entry.id,
        before,
        after,
        details: { module: "house_register_edit" },
      });
      return row;
    });

    return updated;
  }

  // Fallback: check HouseAllocation (QUEUE source)
  const allocation = await prisma.houseAllocation.findFirst({
    where: { id, organizationId },
  });
  if (!allocation) {
    throw new NotFoundError("Allocated house record not found.");
  }

  const before: Record<string, unknown> = {
    familyMale: allocation.familyMale,
    familyFemale: allocation.familyFemale,
    familyTotal: allocation.familyTotal,
    dependentsText: allocation.dependentsText,
    unauthorizedActivities: allocation.unauthorizedActivities,
    remarks: allocation.remarks,
  };
  const nextMale =
    data.familyMale !== undefined ? data.familyMale : allocation.familyMale;
  const nextFemale =
    data.familyFemale !== undefined
      ? data.familyFemale
      : allocation.familyFemale;
  const nextTotal =
    data.familyTotal !== undefined ? data.familyTotal : allocation.familyTotal;
  const nextDeps =
    data.dependents !== undefined ? data.dependents : allocation.dependentsText;
  const nextUnauth =
    data.unauthorizedActivity !== undefined
      ? data.unauthorizedActivity
      : allocation.unauthorizedActivities;
  const nextRemark =
    data.remark !== undefined ? data.remark : allocation.remarks;

  if (
    (nextMale !== null && nextMale < 0) ||
    (nextFemale !== null && nextFemale < 0) ||
    (nextTotal !== null && nextTotal < 0)
  ) {
    throw new BadRequestError("Family counts must be non-negative integers.");
  }

  const after: Record<string, unknown> = {
    familyMale: nextMale,
    familyFemale: nextFemale,
    familyTotal: nextTotal,
    dependentsText: nextDeps,
    unauthorizedActivities: nextUnauth,
    remarks: nextRemark,
  };

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.houseAllocation.update({
      where: { id: allocation.id },
      data: {
        familyMale: nextMale,
        familyFemale: nextFemale,
        familyTotal: nextTotal,
        dependentsText: nextDeps,
        unauthorizedActivities: nextUnauth,
        remarks: nextRemark,
      },
    });
    await tx.allocationRegisterAudit.create({
      data: {
        organizationId,
        allocationId: allocation.id,
        changedById: userId,
        changedFields: Object.keys(data),
        beforeValues: before as never,
        afterValues: after as never,
        source: "allocated_drawer_edit",
      },
    });
    await createAuditLogWithDiff({
      tx,
      userId,
      action: AUDIT_ACTIONS.UPDATE,
      entity: AUDIT_ENTITIES.HOUSE_QUEUE,
      entityId: allocation.id,
      before,
      after,
      details: { module: "house_register_edit" },
    });
    return row;
  });

  return updated;
}

export async function getEntryAuditHistory(organizationId: string, id: string) {
  const [auditLogs, registerAudits] = await Promise.all([
    prisma.audit_logs.findMany({
      where: { entityId: id },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        user: {
          select: { firstname: true, lastname: true, username: true },
        },
      },
    }),
    prisma.allocationRegisterAudit.findMany({
      where: { organizationId, allocationId: id },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  return {
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      createdAt: l.createdAt.toISOString(),
      actor: l.user
        ? `${l.user.firstname} ${l.user.lastname}`.trim() || l.user.username
        : "System",
      details: l.details,
    })),
    registerAudits: registerAudits.map((a) => ({
      id: a.id,
      changedFields: a.changedFields,
      beforeValues: a.beforeValues,
      afterValues: a.afterValues,
      source: a.source,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

type PreparedReleaseContext = {
  allocationId: string;
  entryId: string;
  employeeId: string;
  householdId: string;
  employee: {
    id: string;
    name: string;
    employeeNumber: string;
    jobGrade: number | null;
  };
  houseNumber: string | null;
  houseHid: string | null;
};

async function resolveOrCreateRegisterPlaceholderEmployee(
  tx: any,
  params: {
    organizationId: string;
    entry: {
      empId: string | null;
      occupantName: string | null;
      rowIndex: number | null;
      id: string;
    };
  },
) {
  const rawEmpId = repairMojibakeText(params.entry.empId?.trim() || null);
  const rawName = repairMojibakeText(params.entry.occupantName?.trim() || null);
  const base = rawEmpId
    ? `REG-${rawEmpId}`
    : `REG-ROW-${(params.entry.rowIndex ?? params.entry.id.slice(0, 8)).toString()}`;
  const orgFrag = params.organizationId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  const placeholderNumber = `${base}-${orgFrag}`.slice(0, 50);

  const existingByNumber = await tx.employee.findFirst({
    where: {
      organizationId: params.organizationId,
      employeeNumber: placeholderNumber,
    },
    select: {
      id: true,
      firstname: true,
      lastname: true,
      employeeNumber: true,
      jobGrade: true,
    },
  });
  if (existingByNumber) return existingByNumber;

  // fallback: if global unique collision from another org, add short row/id suffix
  const global = await tx.employee.findFirst({
    where: { employeeNumber: placeholderNumber },
    select: { id: true },
  });
  const finalNumber = global
    ? `${base}-${params.entry.id.slice(0, 6)}`.slice(0, 50)
    : placeholderNumber;

  const existingFinal = await tx.employee.findFirst({
    where: {
      organizationId: params.organizationId,
      employeeNumber: finalNumber,
    },
    select: {
      id: true,
      firstname: true,
      lastname: true,
      employeeNumber: true,
      jobGrade: true,
    },
  });
  if (existingFinal) return existingFinal;

  const nameParts = (rawName || "Unknown Occupant")
    .split(/\s+/)
    .filter(Boolean);
  const firstname = (nameParts[0] || "Unknown").slice(0, 100);
  const lastname = (nameParts.slice(1).join(" ") || "(Register Import)").slice(
    0,
    100,
  );

  const created = await tx.employee.create({
    data: {
      organizationId: params.organizationId,
      employeeNumber: finalNumber,
      firstname,
      lastname,
      profile: {
        create: {
          organizationId: params.organizationId,
          employmentStatus: "active",
          employmentType: "full_time",
          notes: `Auto-created from Occupied Houses register row for release. Imported Emp ID: ${rawEmpId ?? "-"}; Occupant: ${rawName ?? "-"}`,
        },
      },
    },
    select: {
      id: true,
      firstname: true,
      lastname: true,
      employeeNumber: true,
      jobGrade: true,
    },
  });
  return created;
}

async function prepareOccupiedEntryForReleaseTx(params: {
  organizationId: string;
  entryId: string;
  userId: string;
  note?: string | null;
  sourceAction: "adopt_register_entry" | "prepare_release_register_entry";
}): Promise<PreparedReleaseContext> {
  const { organizationId, entryId, userId, note, sourceAction } = params;
  return prisma.$transaction(async (tx) => {
    const entry = await tx.occupiedHouseEntry.findFirst({
      where: { id: entryId, organizationId },
      include: {
        employee: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            employeeNumber: true,
            jobGrade: true,
          },
        },
        household: {
          select: {
            id: true,
            hid: true,
            houseNumber: true,
            houseType: true,
            rgType: true,
            locationName: true,
            block: true,
            status: true,
            occupancyStatus: true,
          },
        },
      },
    });
    if (!entry) throw new NotFoundError("Allocated house record not found.");

    const norm = (v: string | null | undefined) =>
      (v ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
    const normLoose = (v: string | null | undefined) =>
      norm(v).replace(/[^\p{L}\p{N}]+/gu, "");
    const householdLabel = (h: {
      houseNumber: string | null;
      locationName: string | null;
      block: string | null;
    }) =>
      `${h.houseNumber ?? "?"} (${h.locationName ?? h.block ?? "No location"})`;

    let employee = entry.employee;
    let employeeId = entry.employeeId;
    if ((!employeeId || !employee) && entry.empId?.trim()) {
      employee = await tx.employee.findFirst({
        where: {
          organizationId,
          employeeNumber: entry.empId.trim(),
          deletedAt: null,
        },
        select: {
          id: true,
          firstname: true,
          lastname: true,
          employeeNumber: true,
          jobGrade: true,
        },
      });
      employeeId = employee?.id ?? null;
    }
    if ((!employeeId || !employee) && entry.occupantName?.trim()) {
      const target = norm(entry.occupantName);
      const candidates = await tx.employee.findMany({
        where: { organizationId, deletedAt: null },
        select: {
          id: true,
          firstname: true,
          lastname: true,
          employeeNumber: true,
          jobGrade: true,
        },
      });
      const matches = candidates.filter(
        (c) => norm(`${c.firstname} ${c.lastname}`) === target,
      );
      if (matches.length === 1) {
        employee = matches[0];
        employeeId = matches[0].id;
      }
    }

    let household = entry.household;
    let householdId = entry.householdId;
    if (!householdId || !household) {
      const houseNo = entry.houseNo?.trim() ?? "";
      const location = entry.location?.trim() ?? "";
      if (houseNo || location) {
        const households = await tx.household.findMany({
          where: { organizationId },
          select: {
            id: true,
            hid: true,
            houseNumber: true,
            houseType: true,
            rgType: true,
            locationName: true,
            block: true,
            status: true,
            occupancyStatus: true,
          },
        });
        const byExactLocNo =
          houseNo && location
            ? households.filter(
                (h) =>
                  `${norm(h.locationName ?? h.block)}::${norm(h.houseNumber)}` ===
                  `${norm(location)}::${norm(houseNo)}`,
              )
            : [];
        const byLooseLocNo =
          byExactLocNo.length === 0 && houseNo && location
            ? households.filter(
                (h) =>
                  `${normLoose(h.locationName ?? h.block)}::${normLoose(h.houseNumber)}` ===
                  `${normLoose(location)}::${normLoose(houseNo)}`,
              )
            : [];
        const byHouseNo = houseNo
          ? households.filter((h) => norm(h.houseNumber) === norm(houseNo))
          : [];
        const byLooseHouseNo =
          byHouseNo.length === 0 && houseNo
            ? households.filter(
                (h) => normLoose(h.houseNumber) === normLoose(houseNo),
              )
            : [];

        const pickUnique = (list: typeof households) =>
          list.length === 1 ? list[0] : null;

        const pickDeterministic = (list: typeof households) =>
          list.length === 1
            ? list[0]
            : list.length > 1
              ? [...list].sort(
                  (a, b) =>
                    (a.houseNumber || "").localeCompare(b.houseNumber || "") ||
                    a.id.localeCompare(b.id),
                )[0]
              : null;

        const resolved =
          pickUnique(byExactLocNo) ??
          pickUnique(byLooseLocNo) ??
          (location
            ? pickUnique(
                byHouseNo.filter(
                  (h) =>
                    norm(h.locationName ?? h.block) === norm(location) ||
                    normLoose(h.locationName ?? h.block) ===
                      normLoose(location),
                ),
              )
            : null) ??
          pickUnique(byHouseNo) ??
          pickUnique(byLooseHouseNo) ??
          // Imported/register must never be blocked: pick deterministic candidate when ambiguous.
          pickDeterministic(byExactLocNo) ??
          pickDeterministic(byLooseLocNo) ??
          pickDeterministic(byHouseNo) ??
          pickDeterministic(byLooseHouseNo);

        if (resolved) {
          household = resolved;
          householdId = resolved.id;
        }
      }
    }

    if (entry.allocationId) {
      const existing = await tx.houseAllocation.findFirst({
        where: { id: entry.allocationId, organizationId },
        select: { id: true, status: true, employeeId: true, householdId: true },
      });
      if (
        existing &&
        !isReleasePending(existing.status) &&
        existing.status === "allocated"
      ) {
        const emp =
          employee ??
          (existing.employeeId
            ? await tx.employee.findFirst({
                where: {
                  id: existing.employeeId,
                  organizationId,
                  deletedAt: null,
                },
                select: {
                  id: true,
                  firstname: true,
                  lastname: true,
                  employeeNumber: true,
                  jobGrade: true,
                },
              })
            : null);
        const hh =
          household ??
          (existing.householdId
            ? await tx.household.findFirst({
                where: { id: existing.householdId, organizationId },
                select: {
                  id: true,
                  hid: true,
                  houseNumber: true,
                  houseType: true,
                  rgType: true,
                  locationName: true,
                  block: true,
                  status: true,
                  occupancyStatus: true,
                },
              })
            : null);
        if (!emp || !hh)
          throw new ConflictError(
            "Linked allocation exists but employee/house record could not be resolved. Open the row and link employee/house, then retry release.",
          );
        if (entry.employeeId !== emp.id || entry.householdId !== hh.id) {
          await tx.occupiedHouseEntry.update({
            where: { id: entry.id },
            data: { employeeId: emp.id, householdId: hh.id },
          });
        }
        return {
          allocationId: existing.id,
          entryId: entry.id,
          employeeId: emp.id,
          householdId: hh.id,
          employee: {
            id: emp.id,
            name: `${emp.firstname} ${emp.lastname}`.trim(),
            employeeNumber: emp.employeeNumber,
            jobGrade: emp.jobGrade,
          },
          houseNumber: hh.houseNumber,
          houseHid: hh.hid,
        };
      }
      throw new ConflictError(
        "This register row is already linked to a queue allocation. Refresh the list and use the existing release status.",
      );
    }

    if (!employeeId || !employee) {
      // Imported/register rows must still be releasable even when employee data is missing/invalid.
      // We attach a deterministic placeholder employee so the same queue release/inspection/termination flow runs.
      employee = await resolveOrCreateRegisterPlaceholderEmployee(tx, {
        organizationId,
        entry: {
          empId: entry.empId,
          occupantName: entry.occupantName,
          rowIndex: entry.rowIndex,
          id: entry.id,
        },
      });
      employeeId = employee.id;
    }
    if (!householdId || !household) {
      // Imported/register rows must still be releasable even when house is missing/invalid.
      // Create/reuse a deterministic placeholder household so the same queue release/inspection/termination flow runs.
      // (Queue allocations never take this path; they already have a live household.)
      const rawHouseNo = repairMojibakeText(entry.houseNo?.trim() || null);
      const rawLocation = repairMojibakeText(entry.location?.trim() || null);
      const baseNo =
        rawHouseNo ||
        `IMP-ROW-${(entry.rowIndex ?? entry.id.slice(0, 8)).toString()}-${entry.id.slice(0, 6)}`;
      const houseNumber = baseNo.slice(0, 50);
      const hid =
        `IMP-${entry.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 20)}`.slice(
          0,
          50,
        );

      let placeholder = await tx.household.findFirst({
        where: { organizationId, houseNumber },
        select: {
          id: true,
          hid: true,
          houseNumber: true,
          houseType: true,
          rgType: true,
          locationName: true,
          block: true,
          status: true,
          occupancyStatus: true,
        },
      });
      if (!placeholder) {
        const existingHid = await tx.household.findFirst({
          where: { organizationId, hid },
          select: { id: true },
        });
        const finalHid = existingHid
          ? `IMP-${entry.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 16)}-${Date.now().toString().slice(-4)}`.slice(
              0,
              50,
            )
          : hid;
        placeholder = await tx.household.create({
          data: {
            organizationId,
            hid: finalHid,
            houseType: "Imported",
            houseNumber,
            rgType: "General",
            locationName: rawLocation,
            block: rawLocation,
            status: "Active",
            occupancyStatus: "Occupied",
            createdBy: userId,
          },
          select: {
            id: true,
            hid: true,
            houseNumber: true,
            houseType: true,
            rgType: true,
            locationName: true,
            block: true,
            status: true,
            occupancyStatus: true,
          },
        });
      }
      household = placeholder as any;
      householdId = placeholder.id;
    }

    const existingEmployeeAlloc = await tx.houseAllocation.findFirst({
      where: {
        organizationId,
        employeeId,
        status: { in: [...LIVE_ALLOCATION_STATUSES] },
      },
      select: { id: true, status: true, householdId: true, employeeId: true },
    });

    const conflictingHouseAlloc = await tx.houseAllocation.findFirst({
      where: {
        organizationId,
        householdId,
        status: { in: [...LIVE_ALLOCATION_STATUSES] },
      },
      select: { id: true, status: true, employeeId: true, householdId: true },
    });

    const reusableAlloc =
      (existingEmployeeAlloc &&
      existingEmployeeAlloc.householdId === householdId
        ? existingEmployeeAlloc
        : null) ??
      (conflictingHouseAlloc && conflictingHouseAlloc.employeeId === employeeId
        ? conflictingHouseAlloc
        : null) ??
      // Imported/register: never block. Prefer house-centric allocation so releasing this row releases this house.
      conflictingHouseAlloc ??
      existingEmployeeAlloc ??
      null;

    if (reusableAlloc) {
      await tx.household.update({
        where: { id: householdId },
        data: { occupancyStatus: "Occupied" },
      });
      await tx.occupiedHouseEntry.update({
        where: { id: entry.id },
        data: { allocationId: reusableAlloc.id, employeeId, householdId },
      });
      await createAuditLog({
        tx,
        userId,
        action: AUDIT_ACTIONS.APPROVE,
        entity: AUDIT_ENTITIES.HOUSE_QUEUE,
        entityId: employeeId,
        details: {
          action: sourceAction,
          entryId: entry.id,
          allocationId: reusableAlloc.id,
          employeeNumber: employee.employeeNumber,
          employeeName: `${employee.firstname} ${employee.lastname}`.trim(),
          houseNumber: household.houseNumber,
          hid: household.hid,
          houseType: household.houseType,
          locationName: household.locationName ?? household.block,
          source: entry.source,
          note: note?.trim() || null,
          reusedExistingAllocation: true,
        },
      });
      return {
        allocationId: reusableAlloc.id,
        entryId: entry.id,
        employeeId,
        householdId,
        employee: {
          id: employee.id,
          name: `${employee.firstname} ${employee.lastname}`.trim(),
          employeeNumber: employee.employeeNumber,
          jobGrade: employee.jobGrade,
        },
        houseNumber: household.houseNumber,
        houseHid: household.hid,
      };
    }

    const allocation = await tx.houseAllocation.create({
      data: {
        organizationId,
        employeeId,
        householdId,
        status: "allocated",
        recommendedHouseId: householdId,
        reason:
          repairMojibakeText(note?.trim()) ||
          "Prepared from Occupied Houses register for release",
        decidedBy: userId,
        decidedAt: new Date(),
        familyMale: entry.familyMale,
        familyFemale: entry.familyFemale,
        familyTotal: entry.familyTotal,
        dependentsText: repairMojibakeText(entry.dependents),
        unauthorizedActivities: repairMojibakeText(entry.unauthorizedActivity),
        remarks: repairMojibakeText(entry.remark),
      },
      select: { id: true },
    });

    await tx.household.update({
      where: { id: householdId },
      data: { occupancyStatus: "Occupied" },
    });
    await tx.occupiedHouseEntry.update({
      where: { id: entry.id },
      data: { allocationId: allocation.id, employeeId, householdId },
    });
    await createAuditLog({
      tx,
      userId,
      action: AUDIT_ACTIONS.APPROVE,
      entity: AUDIT_ENTITIES.HOUSE_QUEUE,
      entityId: employeeId,
      details: {
        action: sourceAction,
        entryId: entry.id,
        allocationId: allocation.id,
        employeeNumber: employee.employeeNumber,
        employeeName: `${employee.firstname} ${employee.lastname}`.trim(),
        houseNumber: household.houseNumber,
        hid: household.hid,
        houseType: household.houseType,
        locationName: household.locationName ?? household.block,
        source: entry.source,
        note: note?.trim() || null,
      },
    });

    return {
      allocationId: allocation.id,
      entryId: entry.id,
      employeeId,
      householdId,
      employee: {
        id: employee.id,
        name: `${employee.firstname} ${employee.lastname}`.trim(),
        employeeNumber: employee.employeeNumber,
        jobGrade: employee.jobGrade,
      },
      houseNumber: household.houseNumber,
      houseHid: household.hid,
    };
  });
}

export async function adoptOccupiedEntryToAllocation(params: {
  organizationId: string;
  entryId: string;
  userId: string;
  note?: string | null;
}): Promise<{
  allocationId: string;
  entryId: string;
  employeeId: string;
  householdId: string;
}> {
  const result = await prepareOccupiedEntryForReleaseTx({
    ...params,
    sourceAction: "adopt_register_entry",
  });
  invalidateAssistantCache(params.organizationId, [
    CACHE_DOMAIN.housing,
    CACHE_DOMAIN.queue,
  ]);
  return {
    allocationId: result.allocationId,
    entryId: result.entryId,
    employeeId: result.employeeId,
    householdId: result.householdId,
  };
}

export async function prepareOccupiedEntryForRelease(params: {
  organizationId: string;
  entryId: string;
  userId: string;
  note?: string | null;
}): Promise<PreparedReleaseContext> {
  const result = await prepareOccupiedEntryForReleaseTx({
    ...params,
    sourceAction: "prepare_release_register_entry",
  });
  invalidateAssistantCache(params.organizationId, [
    CACHE_DOMAIN.housing,
    CACHE_DOMAIN.queue,
  ]);
  return result;
}
