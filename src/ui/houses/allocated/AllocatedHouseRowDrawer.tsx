"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ClipboardCheck,
  ExternalLink,
  History,
  Link2,
  Loader2,
  Save,
  Undo2,
} from "lucide-react";
import { notify } from "@/lib/feedback/notify";
import type { AllocatedHouseEntryDTO } from "@/lib/occupied-houses/occupied-houses-types";
import ReleaseWorkflowDialog from "@/ui/house-queue/ReleaseWorkflowDialog";
import { useReleaseAction } from "./useReleaseAction";

interface AuditHistoryResponse {
  auditLogs: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor: string;
    details: string | null;
  }>;
  registerAudits: Array<{
    id: string;
    changedFields: string[];
    source: string;
    createdAt: string;
  }>;
}

interface AllocatedRowDrawerProps {
  entry: AllocatedHouseEntryDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEdit: boolean;
  canRelease: boolean;
  onUpdated: () => void;
}

export default function AllocatedRowDrawer({
  entry,
  open,
  onOpenChange,
  canEdit,
  canRelease,
  onUpdated,
}: AllocatedRowDrawerProps) {
  const [saving, setSaving] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [history, setHistory] = useState<AuditHistoryResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(Boolean(entry && open));
  const { preparingReleaseId, releaseTarget, setReleaseTarget, openRelease } =
    useReleaseAction({
      onPrepared: async () => {
        onUpdated();
      },
    });

  const [occupantName, setOccupantName] = useState(entry?.occupantName ?? "");
  const [houseNo, setHouseNo] = useState(entry?.houseNo ?? "");
  const [location, setLocation] = useState(entry?.location ?? "");
  const [department, setDepartment] = useState(entry?.department ?? "");
  const [empId, setEmpId] = useState(entry?.empId ?? "");
  const [familyMale, setFamilyMale] = useState(
    entry && entry.familyMale !== null ? String(entry.familyMale) : "",
  );
  const [familyFemale, setFamilyFemale] = useState(
    entry && entry.familyFemale !== null ? String(entry.familyFemale) : "",
  );
  const [familyTotal, setFamilyTotal] = useState(
    entry && entry.familyTotal !== null ? String(entry.familyTotal) : "",
  );
  const [dependents, setDependents] = useState(entry?.dependents ?? "");
  const [unauthorizedActivity, setUnauthorizedActivity] = useState(
    entry?.unauthorizedActivity ?? "",
  );
  const [remark, setRemark] = useState(entry?.remark ?? "");

  useEffect(() => {
    if (!entry || !open) return;
    let active = true;
    fetch(`/api/houses/allocated/${encodeURIComponent(entry.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setHistory(data as AuditHistoryResponse);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [entry, open]);

  if (!entry) return null;

  const parseIntOrNull = (val: string): number | null => {
    const t = val.trim();
    if (!t || t === "-") return null;
    const n = Number.parseInt(t, 10);
    return Number.isNaN(n) ? null : n;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload =
        entry.source === "QUEUE"
          ? {
              familyMale: parseIntOrNull(familyMale),
              familyFemale: parseIntOrNull(familyFemale),
              familyTotal: parseIntOrNull(familyTotal),
              dependents: dependents.trim() || null,
              unauthorizedActivity: unauthorizedActivity.trim() || null,
              remark: remark.trim() || null,
            }
          : {
              occupantName: occupantName.trim() || null,
              houseNo: houseNo.trim() || null,
              location: location.trim() || null,
              department: department.trim() || null,
              empId: empId.trim() || null,
              familyMale: parseIntOrNull(familyMale),
              familyFemale: parseIntOrNull(familyFemale),
              familyTotal: parseIntOrNull(familyTotal),
              dependents: dependents.trim() || null,
              unauthorizedActivity: unauthorizedActivity.trim() || null,
              remark: remark.trim() || null,
            };

      const res = await fetch(
        `/api/houses/allocated/${encodeURIComponent(entry.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to save changes");
      }
      notify.success("Record updated and audited.");
      onUpdated();
      onOpenChange(false);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  const handleAdopt = async () => {
    if (!canRelease || !entry.canAdopt) return;
    const label =
      entry.occupantName ?? entry.empId ?? entry.houseNo ?? "this record";
    const confirmed = window.confirm(
      `Adopt ${label} into the House Queue allocation ledger?\n\nThis creates a live queue allocation for the linked employee and household so the normal release workflow can be used.`,
    );
    if (!confirmed) return;
    setAdopting(true);
    try {
      const res = await fetch(
        `/api/houses/allocated/${encodeURIComponent(entry.id)}/adopt`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(data.error ?? "Failed to adopt register record");
      notify.success(
        "Register record adopted into House Queue. Release is now available.",
      );
      onUpdated();
      onOpenChange(false);
    } catch (e) {
      notify.error(
        e instanceof Error ? e.message : "Failed to adopt register record",
      );
    } finally {
      setAdopting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-amharic flex flex-wrap items-center gap-2">
              <span>{entry.occupantName ?? "Unnamed Occupant"}</span>
              <Badge variant="outline" className="font-mono text-xs">
                {entry.houseNo ?? "No House No."}
              </Badge>
              <Badge
                variant={entry.source === "QUEUE" ? "default" : "secondary"}
                className="text-[10px]"
              >
                {entry.source === "QUEUE"
                  ? "Queue"
                  : entry.source === "REGISTER_IMPORT"
                    ? "Register"
                    : "Manual"}
              </Badge>
            </DialogTitle>
            <DialogDescription>
              {entry.location ?? "No location"} · Emp ID:{" "}
              <span className="font-mono">{entry.empId ?? "–"}</span>
              {entry.sharedCount > 1 && (
                <span className="ml-2 text-amber-600 dark:text-amber-400">
                  · Shared unit ({entry.sharedCount} households)
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            {entry.flags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {entry.flags.map((f) => (
                  <Badge key={f} variant="destructive" className="text-[10px]">
                    {f}
                  </Badge>
                ))}
              </div>
            )}

            {/* Release & Queue link bar */}
            <div className="bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
              <div className="text-xs">
                {entry.awaitingInspection ? (
                  <span className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                    <ClipboardCheck className="h-4 w-4" />
                    Release requested — Awaiting Inspection
                  </span>
                ) : entry.source === "QUEUE" ? (
                  <span className="text-muted-foreground">
                    Live Queue Allocation ({entry.allocationStatus})
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {entry.employeeId && entry.householdId
                      ? "Matched to Employee & Household"
                      : "Register entry (unlinked to live Queue allocation)"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {entry.allocationId && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/houses/allocated/${entry.allocationId}`}>
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Allocation Detail
                    </Link>
                  </Button>
                )}
                {canRelease &&
                  (entry.source === "QUEUE" || entry.canStartRelease) && (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={
                        preparingReleaseId === entry.id ||
                        entry.awaitingInspection ||
                        (entry.source === "QUEUE"
                          ? !entry.canRelease || !entry.releaseEmployee
                          : !entry.canStartRelease)
                      }
                      title={
                        entry.awaitingInspection
                          ? "Awaiting Inspection"
                          : (entry.releaseBlockedReason ?? undefined)
                      }
                      onClick={() => void openRelease(entry)}
                    >
                      {preparingReleaseId === entry.id ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {preparingReleaseId === entry.id
                        ? "Preparing..."
                        : entry.awaitingInspection
                          ? "Awaiting Inspection"
                          : "Release"}
                    </Button>
                  )}
                {canRelease &&
                  entry.source !== "QUEUE" &&
                  !entry.allocationId && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!entry.canAdopt || adopting}
                      title={
                        entry.adoptionBlockedReason ??
                        "Adopt this register record into House Queue"
                      }
                      onClick={() => void handleAdopt()}
                    >
                      {adopting ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {adopting ? "Adopting..." : "Adopt to Queue"}
                    </Button>
                  )}
              </div>
            </div>

            {/* Editable fields */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs">Occupant Name (ሙሉ ስም)</Label>
                <Input
                  value={occupantName}
                  onChange={(e) => setOccupantName(e.target.value)}
                  disabled={!canEdit || entry.source === "QUEUE"}
                  className="font-amharic mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Emp ID (መለያ ቁጥር)</Label>
                <Input
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  disabled={!canEdit || entry.source === "QUEUE"}
                  className="mt-1 font-mono"
                />
              </div>
              <div>
                <Label className="text-xs">House No. (የቤት ቁጥር)</Label>
                <Input
                  value={houseNo}
                  onChange={(e) => setHouseNo(e.target.value)}
                  disabled={!canEdit || entry.source === "QUEUE"}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Location (የሰፈር ስም)</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  disabled={!canEdit || entry.source === "QUEUE"}
                  className="font-amharic mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Department (የሥራ ክፍል)</Label>
                <Input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={!canEdit || entry.source === "QUEUE"}
                  className="font-amharic mt-1"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div>
                  <Label className="text-xs">Male (ወንድ)</Label>
                  <Input
                    value={familyMale}
                    onChange={(e) => setFamilyMale(e.target.value)}
                    disabled={!canEdit}
                    placeholder="–"
                    className="mt-1 tabular-nums"
                  />
                </div>
                <div>
                  <Label className="text-xs">Female (ሴት)</Label>
                  <Input
                    value={familyFemale}
                    onChange={(e) => setFamilyFemale(e.target.value)}
                    disabled={!canEdit}
                    placeholder="–"
                    className="mt-1 tabular-nums"
                  />
                </div>
                <div>
                  <Label className="text-xs">Total (ድምር)</Label>
                  <Input
                    value={familyTotal}
                    onChange={(e) => setFamilyTotal(e.target.value)}
                    disabled={!canEdit}
                    placeholder="–"
                    className="mt-1 tabular-nums"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs">
                  Dependants (በጥገኝነት የሚኖሩ ሙሉ ስም)
                </Label>
                <Input
                  value={dependents}
                  onChange={(e) => setDependents(e.target.value)}
                  disabled={!canEdit}
                  className="font-amharic mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">
                  Unauthorised Activities (ያልተፈቀዱ ሥራዎች)
                </Label>
                <Input
                  value={unauthorizedActivity}
                  onChange={(e) => setUnauthorizedActivity(e.target.value)}
                  disabled={!canEdit}
                  className="font-amharic mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Remarks (መግለጫ)</Label>
                <Input
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  disabled={!canEdit}
                  className="font-amharic mt-1"
                />
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end">
                <Button onClick={() => void handleSave()} disabled={saving}>
                  {saving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  Save Changes
                </Button>
              </div>
            )}

            {/* Raw imported values */}
            {entry.importRaw && (
              <div className="rounded-md border p-3">
                <h4 className="mb-1.5 text-xs font-semibold tracking-wide uppercase">
                  Raw Imported Values (Row #{entry.rowIndex ?? "–"})
                </h4>
                <pre className="text-muted-foreground max-h-36 overflow-auto text-[11px]">
                  {JSON.stringify(entry.importRaw, null, 2)}
                </pre>
              </div>
            )}

            {/* Edit history */}
            <div className="rounded-md border p-3">
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
                <History className="h-3.5 w-3.5" />
                Audit History
              </h4>
              {loadingHistory ? (
                <div className="text-muted-foreground text-xs">Loading...</div>
              ) : history &&
                (history.auditLogs.length > 0 ||
                  history.registerAudits.length > 0) ? (
                <ul className="space-y-1.5 text-xs">
                  {history.auditLogs.map((log) => (
                    <li
                      key={log.id}
                      className="flex items-center justify-between gap-2 border-b pb-1 last:border-b-0"
                    >
                      <span>
                        <strong>{log.action}</strong> by {log.actor}
                      </span>
                      <span className="text-muted-foreground font-mono text-[10px]">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                  {history.registerAudits.map((ra) => (
                    <li
                      key={ra.id}
                      className="flex items-center justify-between gap-2 border-b pb-1 last:border-b-0"
                    >
                      <span>
                        Edited fields: {ra.changedFields.join(", ")} (
                        {ra.source})
                      </span>
                      <span className="text-muted-foreground font-mono text-[10px]">
                        {new Date(ra.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-muted-foreground text-xs">
                  No edits recorded yet.
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {releaseTarget && (
        <ReleaseWorkflowDialog
          open={Boolean(releaseTarget)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setReleaseTarget(null);
          }}
          employee={releaseTarget.employee}
          allocationId={releaseTarget.allocationId}
          currentHouseNumber={releaseTarget.houseNo}
          currentHid={releaseTarget.houseHid}
          onComplete={() => {
            setReleaseTarget(null);
            onOpenChange(false);
            onUpdated();
          }}
        />
      )}
    </>
  );
}
