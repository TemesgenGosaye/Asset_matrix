"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { notify } from "@/lib/feedback/notify";
import type { RegisterImportPreview } from "@/lib/occupied-houses/occupied-houses-import";

interface ImportRegisterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export default function ImportRegisterDialog({
  open,
  onOpenChange,
  onSuccess,
}: ImportRegisterDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<RegisterImportPreview | null>(null);
  const [selectedMerges, setSelectedMerges] = useState<Record<string, string>>(
    {},
  );
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setSelectedMerges({});
    setError(null);
  };

  const handleFileChange = async (nextFile: File | null) => {
    setFile(nextFile);
    setPreview(null);
    setSelectedMerges({});
    setError(null);
    if (!nextFile) return;

    setLoadingPreview(true);
    try {
      const formData = new FormData();
      formData.append("file", nextFile);
      formData.append("mode", "preview");

      const res = await fetch("/api/houses/allocated/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to parse workbook");
      }
      setPreview(data.preview as RegisterImportPreview);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to preview workbook");
    } finally {
      setLoadingPreview(false);
    }
  };

  const toggleMergeGroup = (
    variants: Array<{ location: string; count: number }>,
    canonical: string,
    checked: boolean,
  ) => {
    setSelectedMerges((prev) => {
      const next = { ...prev };
      for (const v of variants) {
        if (checked) {
          if (v.location !== canonical) {
            next[v.location] = canonical;
          }
        } else {
          delete next[v.location];
        }
      }
      return next;
    });
  };

  const handleCommit = async () => {
    if (!file) return;
    setCommitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "commit");
      if (Object.keys(selectedMerges).length > 0) {
        formData.append("locationOverrides", JSON.stringify(selectedMerges));
      }

      const res = await fetch("/api/houses/allocated/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Import failed");
      }
      const { insertedCount, skippedCount } = data.result as {
        insertedCount: number;
        skippedCount: number;
      };
      notify.success(
        `Imported ${insertedCount.toLocaleString()} row(s)${
          skippedCount > 0 ? ` (${skippedCount} duplicate rows skipped)` : ""
        }.`,
      );
      reset();
      onOpenChange(false);
      onSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import commit failed");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="text-brass-500 h-5 w-5" />
            Import Occupied Houses Register (.xlsx)
          </DialogTitle>
          <DialogDescription>
            Upload <code>MSF_Occupied_Houses_FINAL.xlsx</code> (sheet{" "}
            <code>Occupied_Houses</code>). A dry-run preview is shown before any
            rows are committed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <label className="border-border hover:border-brass-400/70 bg-muted/20 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition">
            <Upload className="text-muted-foreground h-6 w-6" />
            <span className="text-sm font-medium">
              {file ? file.name : "Choose .xlsx workbook to preview"}
            </span>
            <span className="text-muted-foreground text-xs">
              2-row header at row 2 · 12 columns · Idempotent by row hash
            </span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) =>
                void handleFileChange(e.target.files?.[0] ?? null)
              }
            />
          </label>

          {loadingPreview && (
            <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Parsing workbook and matching employees / households...
            </div>
          )}

          {error && (
            <div className="border-destructive/40 bg-destructive/10 text-destructive rounded-md border p-3 text-sm">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="bg-muted/30 rounded-md border p-3">
                  <div className="text-muted-foreground text-xs">
                    Parsed Rows
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {preview.totalRows.toLocaleString()}
                  </div>
                </div>
                <div className="bg-muted/30 rounded-md border p-3">
                  <div className="text-muted-foreground text-xs">
                    New / Existing
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {preview.newRowsCount.toLocaleString()}{" "}
                    <span className="text-muted-foreground text-xs font-normal">
                      / {preview.alreadyImportedCount}
                    </span>
                  </div>
                </div>
                <div className="bg-muted/30 rounded-md border p-3">
                  <div className="text-muted-foreground text-xs">
                    Matched Employees
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {preview.matchedEmployeesCount.toLocaleString()}{" "}
                    <span className="text-muted-foreground text-xs font-normal">
                      / {preview.totalRows}
                    </span>
                  </div>
                </div>
                <div className="bg-muted/30 rounded-md border p-3">
                  <div className="text-muted-foreground text-xs">
                    Matched Houses
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {preview.matchedHouseholdsCount.toLocaleString()}{" "}
                    <span className="text-muted-foreground text-xs font-normal">
                      / {preview.totalRows}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                  Flag Summary
                </h4>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(preview.flagCounts).map(([flag, count]) => (
                    <Badge key={flag} variant="outline" className="gap-1.5">
                      <span>{flag}</span>
                      <span className="font-mono font-bold tabular-nums">
                        {count}
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>

              {preview.suggestedLocationMerges.length > 0 && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4" />
                    Suggested Location Merges (optional — raw values preserved
                    by default)
                  </div>
                  <div className="space-y-2">
                    {preview.suggestedLocationMerges.map((group) => {
                      const isChecked = group.variants.some(
                        (v) =>
                          v.location !== group.suggestedCanonical &&
                          selectedMerges[v.location] ===
                            group.suggestedCanonical,
                      );
                      return (
                        <label
                          key={group.suggestedCanonical}
                          className="flex cursor-pointer items-start gap-2 text-xs"
                        >
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={(checked) =>
                              toggleMergeGroup(
                                group.variants,
                                group.suggestedCanonical,
                                Boolean(checked),
                              )
                            }
                          />
                          <span>
                            Merge{" "}
                            {group.variants
                              .map((v) => `"${v.location}" (${v.count})`)
                              .join(" + ")}{" "}
                            → <strong>{group.suggestedCanonical}</strong>{" "}
                            <span className="text-muted-foreground">
                              ({group.reason})
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <h4 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                  Per-Location Counts ({preview.locationCounts.length})
                </h4>
                <div className="max-h-44 overflow-y-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 sticky top-0">
                      <tr>
                        <th className="px-3 py-1.5 text-left font-medium">
                          Location
                        </th>
                        <th className="px-3 py-1.5 text-right font-medium">
                          Parsed
                        </th>
                        <th className="px-3 py-1.5 text-right font-medium">
                          Expected
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {preview.locationCounts.map((loc) => {
                        const match =
                          loc.expectedCount === null ||
                          loc.expectedCount === loc.count;
                        return (
                          <tr key={loc.location}>
                            <td className="font-amharic px-3 py-1.5">
                              {loc.location}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                              {loc.count}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                              {loc.expectedCount !== null ? (
                                <span
                                  className={
                                    match
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-amber-600 dark:text-amber-400"
                                  }
                                >
                                  {loc.expectedCount}
                                </span>
                              ) : (
                                "–"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {preview.problemRows.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-semibold tracking-wide uppercase">
                    First {preview.problemRows.length} Flagged Rows
                  </h4>
                  <div className="max-h-40 overflow-y-auto rounded-md border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 sticky top-0">
                        <tr>
                          <th className="px-2 py-1 text-right">Row</th>
                          <th className="px-2 py-1 text-left">Location</th>
                          <th className="px-2 py-1 text-left">House</th>
                          <th className="px-2 py-1 text-left">Name</th>
                          <th className="px-2 py-1 text-left">Emp ID</th>
                          <th className="px-2 py-1 text-left">Flags</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {preview.problemRows.map((pr) => (
                          <tr key={pr.rowIndex}>
                            <td className="px-2 py-1 text-right font-mono tabular-nums">
                              {pr.rowIndex}
                            </td>
                            <td className="px-2 py-1">{pr.location ?? "–"}</td>
                            <td className="px-2 py-1">{pr.houseNo ?? "–"}</td>
                            <td className="font-amharic px-2 py-1">
                              {pr.occupantName ?? "–"}
                            </td>
                            <td className="px-2 py-1 font-mono">
                              {pr.empId ?? "–"}
                            </td>
                            <td className="px-2 py-1">
                              <div className="flex flex-wrap gap-1">
                                {pr.flags.map((f) => (
                                  <Badge
                                    key={f}
                                    variant="secondary"
                                    className="px-1 py-0 text-[10px]"
                                  >
                                    {f}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={committing}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void handleCommit()}
            disabled={!preview || committing || loadingPreview}
          >
            {committing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Commit Import ({preview?.newRowsCount ?? 0} new)
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
