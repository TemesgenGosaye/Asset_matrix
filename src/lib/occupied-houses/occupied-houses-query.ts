import prisma from "@/lib/prisma";
import { repairMojibakeText } from "./mojibake";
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
      houseNo: a.household?.houseNumber ?? null,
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
        name: empName,
        employeeNumber: a.employee.employeeNumber,
        jobGrade: a.employee.jobGrade,
      },
      houseHid: a.household?.hid ?? null,
      houseType: a.household?.houseType ?? null,
      occupancyStatus: a.household?.occupancyStatus ?? null,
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
      hasEmployee || Boolean((entry.empId ?? "").trim());
    const hasResolvableHousehold =
      hasHousehold ||
      (Boolean((entry.houseNo ?? "").trim()) &&
        Boolean((entry.location ?? "").trim()));
    const missing: string[] = [];
    if (!hasResolvableEmployee) missing.push("employee (Emp ID)");
    if (!hasResolvableHousehold)
      missing.push("household (House No + Location)");
    const adoptionBlockedReason = entry.allocationId
      ? "This register row is already linked to an allocation record."
      : missing.length > 0
        ? `Cannot adopt: missing ${missing.join(" and ")}.`
        : null;
    const canStartRelease =
      !entry.allocationId && hasResolvableEmployee && hasResolvableHousehold;
    const releaseBlockedReason = entry.allocationId
      ? "This register row is already linked to an allocation record."
      : missing.length > 0
        ? `Cannot release: missing ${missing.join(" and ")}. Link employee / house first.`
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
          ? (entry.importRaw as Record<string, unknown>)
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
            name: `${entry.employee.firstname} ${entry.employee.lastname}`.trim(),
            employeeNumber: entry.employee.employeeNumber,
            jobGrade: entry.employee.jobGrade,
          }
        : null,
      houseHid: entry.household?.hid ?? null,
      houseType: entry.household?.houseType ?? null,
      occupancyStatus: entry.household?.occupancyStatus ?? null,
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
          fileName: lastBatch.fileName,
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
    const nextOccupantName =
      data.occupantName !== undefined ? data.occupantName : entry.occupantName;
    const nextHouseNo =
      data.houseNo !== undefined ? data.houseNo : entry.houseNo;
    const nextLocation =
      data.location !== undefined ? data.location : entry.location;
    const nextDept =
      data.department !== undefined ? data.department : entry.department;
    const nextEmpId = data.empId !== undefined ? data.empId : entry.empId;
    const nextMale =
      data.familyMale !== undefined ? data.familyMale : entry.familyMale;
    const nextFemale =
      data.familyFemale !== undefined ? data.familyFemale : entry.familyFemale;
    const nextTotal =
      data.familyTotal !== undefined ? data.familyTotal : entry.familyTotal;
    const nextDeps =
      data.dependents !== undefined ? data.dependents : entry.dependents;
    const nextUnauth =
      data.unauthorizedActivity !== undefined
        ? data.unauthorizedActivity
        : entry.unauthorizedActivity;
    const nextRemark = data.remark !== undefined ? data.remark : entry.remark;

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
    let household = entry.household;
    let householdId = entry.householdId;
    if (
      (!householdId || !household) &&
      entry.houseNo?.trim() &&
      entry.location?.trim()
    ) {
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
      const key = `${norm(entry.location)}::${norm(entry.houseNo)}`;
      household =
        households.find(
          (h) =>
            `${norm(h.locationName ?? h.block)}::${norm(h.houseNumber)}` ===
            key,
        ) ?? null;
      householdId = household?.id ?? null;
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
            "Linked allocation exists but employee/household context could not be resolved.",
          );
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
        "This register row is already linked to a queue allocation.",
      );
    }

    if (!employeeId || !employee)
      throw new BadRequestError(
        "Cannot release: employee not found. Set a valid Emp ID that exists in Employees.",
      );
    if (!householdId || !household)
      throw new BadRequestError(
        "Cannot release: household not found. Set matching House No and Location from House Register.",
      );

    const existingEmployeeAlloc = await tx.houseAllocation.findFirst({
      where: {
        organizationId,
        employeeId,
        status: { in: [...LIVE_ALLOCATION_STATUSES] },
      },
      select: { id: true, status: true },
    });
    if (existingEmployeeAlloc)
      throw new ConflictError(
        `Employee already has a live allocation (${existingEmployeeAlloc.status}). Release/reconcile it before continuing.`,
      );

    const conflictingHouseAlloc = await tx.houseAllocation.findFirst({
      where: {
        organizationId,
        householdId,
        status: { in: [...LIVE_ALLOCATION_STATUSES] },
      },
      select: { id: true },
    });
    if (conflictingHouseAlloc)
      throw new ConflictError(
        "This household already has an active queue allocation.",
      );

    const allocation = await tx.houseAllocation.create({
      data: {
        organizationId,
        employeeId,
        householdId,
        status: "allocated",
        recommendedHouseId: householdId,
        reason:
          note?.trim() || "Prepared from Occupied Houses register for release",
        decidedBy: userId,
        decidedAt: new Date(),
        familyMale: entry.familyMale,
        familyFemale: entry.familyFemale,
        familyTotal: entry.familyTotal,
        dependentsText: entry.dependents,
        unauthorizedActivities: entry.unauthorizedActivity,
        remarks: entry.remark,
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
