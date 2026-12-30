import "../../../../tests/setup/test-env";
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import prisma from "@/lib/prisma";
import {
  requestRelease,
  cancelReleaseRequest,
  completeInspection,
} from "../service";
import { prepareOccupiedEntryForRelease } from "@/lib/occupied-houses/occupied-houses-query";

const hasDb = Boolean(process.env.DATABASE_URL);
const describeDb = hasDb ? describe : describe.skip;

let organizationId = "";
let actorId = "";
let stamp = "";
let seq = 0;
const GRADE_B = 13;

function makeStamp() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

async function makeHouse(houseType = "B") {
  seq += 1;
  const tag = `${stamp}-${seq}`;
  return prisma.household.create({
    data: {
      organizationId,
      hid: `hid-${tag}`,
      houseNumber: `${houseType}${tag.slice(-6)}`,
      houseType,
      rgType: "Regular",
      status: "Active",
      occupancyStatus: "Vacant",
      locationName: `Loc-${tag.slice(-4)}`,
      block: `Blk-${tag.slice(-2)}`,
    },
    select: {
      id: true,
      houseNumber: true,
      locationName: true,
      houseType: true,
      hid: true,
    },
  });
}

async function makeEmployee(jobGrade = GRADE_B) {
  seq += 1;
  return prisma.employee.create({
    data: {
      organizationId,
      employeeNumber: `EMP-${stamp}-${seq}`,
      firstname: "Parity",
      lastname: `User-${seq}`,
      jobGrade,
    },
    select: {
      id: true,
      employeeNumber: true,
      firstname: true,
      lastname: true,
      jobGrade: true,
    },
  });
}

const cleanHandback = {
  window: false,
  door: false,
  waterPanel: false,
  roof: false,
  wall: false,
  electricity: false,
};

async function setupQueueAllocated() {
  const house = await makeHouse("B");
  const employee = await makeEmployee();
  const allocation = await prisma.houseAllocation.create({
    data: {
      organizationId,
      employeeId: employee.id,
      householdId: house.id,
      status: "allocated",
      recommendedHouseId: house.id,
      decidedBy: actorId,
      decidedAt: new Date(),
    },
    select: { id: true },
  });
  await prisma.household.update({
    where: { id: house.id },
    data: { occupancyStatus: "Occupied" },
  });
  return {
    house,
    employee,
    allocationId: allocation.id as string,
    entryId: null as string | null,
  };
}

async function setupImportedBridged() {
  const house = await makeHouse("B");
  const employee = await makeEmployee();
  const entry = await prisma.occupiedHouseEntry.create({
    data: {
      organizationId,
      employeeId: employee.id,
      householdId: house.id,
      source: "REGISTER_IMPORT",
      occupantName: `${employee.firstname} ${employee.lastname}`,
      houseNo: house.houseNumber,
      location: house.locationName,
      empId: employee.employeeNumber,
      familyMale: 1,
      familyFemale: 1,
      familyTotal: 2,
    },
    select: { id: true },
  });
  return {
    house,
    employee,
    allocationId: null as string | null,
    entryId: entry.id as string,
  };
}

beforeEach(async () => {
  stamp = makeStamp();
  if (!organizationId) {
    const org = await prisma.organization.create({
      data: { name: `parity-${stamp}`, slug: `parity-${stamp}` },
      select: { id: true },
    });
    organizationId = org.id;
    const user = await prisma.user.create({
      data: {
        username: `parity-${stamp}`,
        firstname: "Parity",
        lastname: "Actor",
        email: `parity-${stamp}@example.invalid`,
        isadmin: false,
        canrequest: true,
        organizationId,
        creation_date: new Date(),
        mfaBackupCodes: [],
      },
      select: { userid: true },
    });
    actorId = user.userid;
  }
});

afterAll(async () => {
  if (!organizationId) return;
  await prisma.houseInspection.deleteMany({ where: { organizationId } });
  await prisma.houseAllocation.deleteMany({ where: { organizationId } });
  await prisma.occupiedHouseEntry.deleteMany({ where: { organizationId } });
  await prisma.household.deleteMany({ where: { organizationId } });
  await prisma.employee.deleteMany({ where: { organizationId } });
  await prisma.user.deleteMany({ where: { organizationId } });
  await prisma.organization.deleteMany({ where: { id: organizationId } });
});

describeDb("release parity across origins", () => {
  const reasons = ["TRANSFER", "EMPLOYEE_LEAVE", "RETIREMENT"] as const;
  const origins = ["QUEUE", "IMPORTED_BRIDGED"] as const;

  for (const reason of reasons) {
    for (const origin of origins) {
      it(`${reason} ${origin}: request -> inspection created -> awaiting inspection -> complete`, async () => {
        const ctx =
          origin === "QUEUE"
            ? await setupQueueAllocated()
            : await setupImportedBridged();
        const replacement = reason === "TRANSFER" ? await makeHouse("B") : null;

        const requested = await requestRelease({
          organizationId,
          decidedBy: actorId,
          branch: reason,
          reason: `${reason}-${origin}`,
          employeeId: ctx.employee.id,
          allocationId: ctx.allocationId,
          entryId: ctx.entryId,
          transferHouseholdId: replacement?.id ?? null,
        });

        expect(requested.inspectionId).toBeTruthy();
        expect(requested.allocationId).toBeTruthy();

        const afterRequestAlloc = await prisma.houseAllocation.findUnique({
          where: { id: requested.allocationId },
          select: {
            status: true,
            terminationReason: true,
            transferHouseholdId: true,
            terminatedAt: true,
          },
        });
        expect(afterRequestAlloc?.status).toBe("RELEASE_PENDING");
        expect(afterRequestAlloc?.terminationReason).toBe(reason);
        expect(afterRequestAlloc?.terminatedAt).toBeNull();
        if (reason === "TRANSFER")
          expect(afterRequestAlloc?.transferHouseholdId).toBe(replacement!.id);

        const inspection = await prisma.houseInspection.findUnique({
          where: { id: requested.inspectionId },
          select: {
            status: true,
            resolvedTo: true,
            householdId: true,
            allocationId: true,
          },
        });
        expect(inspection?.status).toBe("SCHEDULED");
        expect(inspection?.resolvedTo).toBeNull();
        expect(inspection?.householdId).toBe(ctx.house.id);
        expect(inspection?.allocationId).toBe(requested.allocationId);

        const vacatedHouse = await prisma.household.findUnique({
          where: { id: ctx.house.id },
          select: { status: true, occupancyStatus: true },
        });
        expect(vacatedHouse?.status).toBe("PendingInspection");
        expect(vacatedHouse?.occupancyStatus).toBe("Vacant");

        const completed = await completeInspection({
          organizationId,
          inspectionId: requested.inspectionId,
          decidedBy: actorId,
          checklist: cleanHandback,
        });
        expect(completed.status).toBe("released");

        const afterCompleteAlloc = await prisma.houseAllocation.findUnique({
          where: { id: requested.allocationId },
          select: { status: true, terminatedAt: true },
        });
        expect(afterCompleteAlloc?.status).toBe("released");
        expect(afterCompleteAlloc?.terminatedAt).toBeInstanceOf(Date);

        const oldHouse = await prisma.household.findUnique({
          where: { id: ctx.house.id },
          select: { status: true, occupancyStatus: true },
        });
        expect(oldHouse?.status).toBe("Active");
        expect(oldHouse?.occupancyStatus).toBe("Vacant");

        if (reason === "TRANSFER") {
          const newHouse = await prisma.household.findUnique({
            where: { id: replacement!.id },
            select: { status: true, occupancyStatus: true },
          });
          expect(newHouse?.status).toBe("Active");
          expect(newHouse?.occupancyStatus).toBe("Occupied");
          const newAlloc = await prisma.houseAllocation.findFirst({
            where: {
              organizationId,
              employeeId: ctx.employee.id,
              status: "allocated",
            },
            select: { householdId: true, previousHouseholdId: true },
          });
          expect(newAlloc?.householdId).toBe(replacement!.id);
          expect(newAlloc?.previousHouseholdId).toBe(ctx.house.id);
        } else {
          const activeAlloc = await prisma.houseAllocation.findFirst({
            where: {
              organizationId,
              employeeId: ctx.employee.id,
              status: "allocated",
            },
          });
          expect(activeAlloc).toBeNull();
        }

        if (origin === "IMPORTED_BRIDGED") {
          const entry = await prisma.occupiedHouseEntry.findUnique({
            where: { id: ctx.entryId! },
            select: { allocationId: true, employeeId: true },
          });
          expect(entry?.allocationId).toBe(requested.allocationId);
          expect(entry?.employeeId).toBeNull(); // closed/marked vacant (no active occupant)
        }

        const audits = await prisma.audit_logs.findMany({
          where: {
            entityId: { in: [ctx.employee.id, requested.allocationId] },
          },
          select: { entity: true },
        });
        expect(
          audits.filter((a) => a.entity === "HOUSE_QUEUE").length,
        ).toBeGreaterThan(0);
      });
    }
  }

  it("cancel-release works for both origins", async () => {
    for (const origin of ["QUEUE", "IMPORTED_BRIDGED"] as const) {
      const ctx =
        origin === "QUEUE"
          ? await setupQueueAllocated()
          : await setupImportedBridged();
      const requested = await requestRelease({
        organizationId,
        decidedBy: actorId,
        branch: "EMPLOYEE_LEAVE",
        reason: "cancel test",
        employeeId: ctx.employee.id,
        allocationId: ctx.allocationId,
        entryId: ctx.entryId,
      });
      const cancelled = await cancelReleaseRequest({
        organizationId,
        allocationId: requested.allocationId,
        cancelledBy: actorId,
      });
      expect(cancelled.status).toBe("allocated");
      const alloc = await prisma.houseAllocation.findUnique({
        where: { id: requested.allocationId },
        select: { status: true },
      });
      expect(alloc?.status).toBe("allocated");
      const house = await prisma.household.findUnique({
        where: { id: ctx.house.id },
        select: { status: true, occupancyStatus: true },
      });
      expect(house?.status).toBe("Active");
      expect(house?.occupancyStatus).toBe("Occupied");
      const insp = await prisma.houseInspection.findFirst({
        where: { allocationId: requested.allocationId },
      });
      expect(insp).toBeNull();
    }
  });

  it("TRANSFER with double-booked replacement is rejected", async () => {
    const ctx = await setupQueueAllocated();
    const replacement = await makeHouse("B");
    const other = await makeEmployee();
    await prisma.houseAllocation.create({
      data: {
        organizationId,
        employeeId: other.id,
        householdId: replacement.id,
        status: "allocated",
        decidedBy: actorId,
        decidedAt: new Date(),
      },
    });
    await expect(
      requestRelease({
        organizationId,
        decidedBy: actorId,
        branch: "TRANSFER",
        reason: "x",
        employeeId: ctx.employee.id,
        allocationId: ctx.allocationId,
        transferHouseholdId: replacement.id,
      }),
    ).rejects.toThrow(/already allocated/);
  });

  it("unresolved import row returns structured error on prepare", async () => {
    const entry = await prisma.occupiedHouseEntry.create({
      data: {
        organizationId,
        source: "REGISTER_IMPORT",
        occupantName: "No links",
        houseNo: null,
        location: null,
        empId: null,
      },
      select: { id: true },
    });
    await expect(
      prepareOccupiedEntryForRelease({
        organizationId,
        entryId: entry.id,
        userId: actorId,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("double-click/retry: second request is rejected and only one allocation/inspection exists", async () => {
    const ctx = await setupImportedBridged();
    const first = await requestRelease({
      organizationId,
      decidedBy: actorId,
      branch: "EMPLOYEE_LEAVE",
      reason: "first",
      entryId: ctx.entryId,
      employeeId: ctx.employee.id,
    });
    await expect(
      requestRelease({
        organizationId,
        decidedBy: actorId,
        branch: "EMPLOYEE_LEAVE",
        reason: "second",
        entryId: ctx.entryId,
        employeeId: ctx.employee.id,
      }),
    ).rejects.toThrow();
    const allocs = await prisma.houseAllocation.findMany({
      where: { organizationId, employeeId: ctx.employee.id },
    });
    const insps = await prisma.houseInspection.findMany({
      where: { organizationId, allocationId: first.allocationId },
    });
    expect(allocs).toHaveLength(1);
    expect(insps).toHaveLength(1);
  });

  it("close-wizard-after-bridge: prepared entry remains a normal allocated row with working release (cancel then re-request)", async () => {
    const ctx = await setupImportedBridged();
    // simulate "prepare only" then user closes wizard
    const prepared = await prepareOccupiedEntryForRelease({
      organizationId,
      entryId: ctx.entryId,
      userId: actorId,
    });
    expect(prepared.allocationId).toBeTruthy();
    const alloc = await prisma.houseAllocation.findUnique({
      where: { id: prepared.allocationId },
      select: { status: true },
    });
    expect(alloc?.status).toBe("allocated");
    // row should remain releasable: request works after "close"
    const requested = await requestRelease({
      organizationId,
      decidedBy: actorId,
      branch: "RETIREMENT",
      reason: "after close",
      allocationId: prepared.allocationId,
      employeeId: prepared.employeeId,
    });
    expect(requested.inspectionId).toBeTruthy();
  });
});
