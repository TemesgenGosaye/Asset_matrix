"use client";

import { useCallback, useState } from "react";
import { notify } from "@/lib/feedback/notify";
import type { AllocatedHouseEntryDTO } from "@/lib/occupied-houses/occupied-houses-types";

type ReleaseEmployee = {
  id: string;
  name: string;
  employeeNumber: string;
  jobGrade: number | null;
};

export type ReleaseDialogTarget = {
  allocationId?: string | null;
  entryId: string;
  employee: ReleaseEmployee;
  houseNo: string | null;
  houseHid: string | null;
};

type PreparedReleaseResponse = {
  allocationId: string;
  entryId: string;
  employeeId: string;
  householdId: string;
  employee: ReleaseEmployee;
  houseNumber: string | null;
  houseHid: string | null;
};

export function useReleaseAction(options: {
  onPrepared?: () => Promise<void> | void;
}) {
  const [preparingReleaseId, setPreparingReleaseId] = useState<string | null>(
    null,
  );
  const [releaseTarget, setReleaseTarget] =
    useState<ReleaseDialogTarget | null>(null);

  const openRelease = useCallback(
    async (row: AllocatedHouseEntryDTO) => {
      if (row.awaitingInspection) return;

      if (row.source === "QUEUE") {
        const employee =
          row.releaseEmployee ??
          (row.employeeId
            ? {
                id: row.employeeId,
                name: row.occupantName || row.empId || "Employee",
                employeeNumber: row.empId || "-",
                jobGrade: null,
              }
            : null);
        if (!employee) {
          notify.error(
            row.releaseBlockedReason ??
              "Cannot release: missing employee. Set a valid Emp ID from Employees.",
          );
          return;
        }
        setReleaseTarget({
          allocationId: row.allocationId ?? row.id,
          entryId: row.id,
          employee,
          houseNo: row.houseNo,
          houseHid: row.houseHid,
        });
        return;
      }

      setPreparingReleaseId(row.id);
      try {
        const res = await fetch(
          `/api/houses/allocated/${encodeURIComponent(row.id)}/prepare-release`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          },
        );
        const data = (await res.json().catch(() => ({}))) as
          | ({
              success?: boolean;
              result?: PreparedReleaseResponse;
            } & PreparedReleaseResponse)
          | { error?: string };
        if (!res.ok) {
          throw new Error(
            ("error" in data && data.error) ||
              "Failed to prepare row for release",
          );
        }
        const prepared = (
          "result" in data && data.result ? data.result : data
        ) as PreparedReleaseResponse;
        setReleaseTarget({
          allocationId: prepared.allocationId,
          entryId: prepared.entryId,
          employee: prepared.employee,
          houseNo: prepared.houseNumber ?? row.houseNo,
          houseHid: prepared.houseHid ?? row.houseHid,
        });
        await options.onPrepared?.();
      } catch (e) {
        notify.error(
          e instanceof Error ? e.message : "Failed to prepare row for release",
        );
      } finally {
        setPreparingReleaseId(null);
      }
    },
    [options],
  );

  return {
    preparingReleaseId,
    releaseTarget,
    setReleaseTarget,
    openRelease,
  };
}
