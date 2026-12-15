import { useVirtualizer } from "@tanstack/react-virtual";
import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import {
  REGISTER_COLUMN_HEADERS,
  REGISTER_FAMILY_GROUP_HEADER,
  REGISTER_FOOTER_AM,
  REGISTER_PERIOD_LABEL_AM,
  REGISTER_PERIOD_TO_AM,
  REGISTER_TITLE_AM,
  displayNumeric,
  displayText,
  hasFamilyTotalMismatch,
  matchesRegisterFilters,
  type RegisterEditableField,
  type RegisterFilters,
  type RegisterRow,
  type ResidentRegisterPayload,
} from "@/lib/register/format";
import type { AllocatedHouseView } from "@/lib/house-queue/views";
import { toExportRows } from "@/lib/register/format";
import { buildPayload } from "@/lib/register/service";
import { exportResidentRegister } from "@/lib/register/export";
import { notify } from "@/lib/feedback/notify";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AllocatedHousesClient from "./AllocatedHousesClient";

interface Props {
  initialData: ResidentRegisterPayload;
  standardViewRows: AllocatedHouseView[];
  capabilities: {
    view: boolean;
    allocate: boolean;
    manage: boolean;
    audit: boolean;
  };
}

type FlatItem =
  | {
      kind: "band";
      key: string;
      name: string;
      counts: { records: number; occupied: number; free: number };
    }
  | { kind: "row"; key: string; row: RegisterRow; number: number };

const EDITABLE: ReadonlySet<string> = new Set([
  "familyMale",
  "familyFemale",
  "familyTotal",
  "dependentsText",
  "unauthorizedActivities",
  "remarks",
]);

export default function ResidentRegisterClient({
  initialData,
  standardViewRows,
  capabilities,
}: Props) {
  const [data, setData] = useState(initialData);
  const [view, setView] = useState<"register" | "standard">("register");
  const [filters, setFilters] = useState<RegisterFilters>({});
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const parentRef = useRef<HTMLDivElement>(null);

  const payload = useMemo(
    () => buildPayload(data.rows, data.period, filters),
    [data, filters],
  );
  const departments = useMemo(
    () =>
      [...new Set(data.rows.map((r) => r.department).filter(Boolean))].sort(),
    [data.rows],
  );

  const flat = useMemo<FlatItem[]>(() => {
    const items: FlatItem[] = [];
    for (const block of payload.blocks) {
      items.push({
        kind: "band",
        key: `band:${block.name}`,
        name: block.name,
        counts: block.counts,
      });
      if (collapsed.has(block.name)) continue;
      block.rows.forEach((row, index) =>
        items.push({ kind: "row", key: row.rowKey, row, number: index + 1 }),
      );
    }
    return items;
  }, [payload.blocks, collapsed]);

  const virtualizer = useVirtualizer({
    count: flat.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => (flat[index]?.kind === "band" ? 34 : 30),
    overscan: 12,
  });

  const refresh = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/register", { cache: "no-store" });
      if (!res.ok) throw new Error("refresh failed");
      setData((await res.json()) as ResidentRegisterPayload);
    } catch {
      notify.error("Unable to refresh the resident register.");
    } finally {
      setBusy(false);
    }
  };

  const saveCell = async (
    row: RegisterRow,
    field: RegisterEditableField,
    raw: string,
  ) => {
    if (!row.allocationId) return;
    const value =
      field === "familyMale" ||
      field === "familyFemale" ||
      field === "familyTotal"
        ? raw.trim() === "" || raw.trim() === "-"
          ? null
          : Number(raw)
        : raw;
    setEditing(null);
    setData((current) => ({
      ...current,
      rows: current.rows.map((item) =>
        item.rowKey === row.rowKey
          ? {
              ...item,
              [field]: field.startsWith("family")
                ? { kind: "number", value, stored: value }
                : { kind: "text", value: value || null, stored: value || null },
            }
          : item,
      ),
    }));
    try {
      const res = await fetch("/api/register/cell", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allocationId: row.allocationId, field, value }),
      });
      if (!res.ok) throw new Error("save failed");
      const result = (await res.json()) as { row: RegisterRow };
      setData((current) => ({
        ...current,
        rows: current.rows.map((item) =>
          item.rowKey === row.rowKey ? result.row : item,
        ),
      }));
      notify.success("Register value saved and audited.");
    } catch {
      notify.error(
        "Could not save that value. The previous value was restored.",
      );
      void refresh();
    }
  };

  const renderEditable = (
    row: RegisterRow,
    field: RegisterEditableField,
    text: string,
  ) => {
    const key = `${row.rowKey}:${field}`;
    if (!capabilities.allocate && !capabilities.manage) return text;
    if (editing !== key) {
      return (
        <button
          type="button"
          className="block h-full w-full cursor-text truncate px-1 text-left hover:bg-[#e8c874]/15"
          onClick={() => {
            setEditing(key);
            setDraft(text === "-" ? "" : text);
          }}
        >
          {text}
        </button>
      );
    }
    return (
      <input
        autoFocus
        className="h-6 w-full border border-[#c9a227] bg-white px-1 text-xs text-slate-900"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void saveCell(row, field, draft)}
        onKeyDown={(event) => {
          if (event.key === "Enter") void saveCell(row, field, draft);
          if (event.key === "Escape") setEditing(null);
        }}
      />
    );
  };

  const handleExport = async (format: "excel" | "pdf") => {
    const periodLabel = `${REGISTER_PERIOD_LABEL_AM} ${data.period.from} ${REGISTER_PERIOD_TO_AM} ${data.period.to}`;
    try {
      await exportResidentRegister(
        {
          title: REGISTER_TITLE_AM,
          periodLabel,
          rows: toExportRows(payload.blocks, filters.block ?? "all"),
        },
        format,
      );
      notify.success(`Resident register exported as ${format}.`);
    } catch {
      notify.error("Resident register export failed.");
    }
  };

  if (view === "standard") {
    return (
      <div className="space-y-3">
        <Button variant="outline" size="sm" onClick={() => setView("register")}>
          Register View
        </Button>
        <AllocatedHousesClient
          initialData={standardViewRows}
          capabilities={capabilities}
        />
      </div>
    );
  }

  const summary = payload.summary;
  return (
    <div className="text-foreground resident-register">
      <div className="border-b border-[#c9a227]/40 pb-3">
        <h1 className="font-amharic text-center text-base leading-relaxed font-bold">
          {REGISTER_TITLE_AM}
        </h1>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="font-amharic">{REGISTER_PERIOD_LABEL_AM}</span>
          <Input
            type="date"
            aria-label="Registration period from"
            className="h-7 w-36 text-xs"
            value={filters.periodFrom ?? data.period.from}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                periodFrom: event.target.value,
              }))
            }
          />
          <span className="font-amharic">{REGISTER_PERIOD_TO_AM}</span>
          <Input
            type="date"
            aria-label="Registration period to"
            className="h-7 w-36 text-xs"
            value={filters.periodTo ?? data.period.to}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                periodTo: event.target.value,
              }))
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 py-3 text-xs">
        <Button size="sm" variant="outline" onClick={() => setView("standard")}>
          Standard View
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void refresh()}
          disabled={busy}
        >
          <RefreshCw
            className={busy ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
          />
          Refresh
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void handleExport("excel")}
        >
          Export Excel
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void handleExport("pdf")}
        >
          Print / PDF
        </Button>
        <Input
          aria-label="Search register"
          placeholder="Search name, house, ID…"
          className="h-8 w-64 text-xs"
          value={filters.search ?? ""}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              search: event.target.value,
            }))
          }
        />
        <select
          aria-label="Block"
          className="bg-background h-8 rounded border px-2 text-xs"
          value={filters.block ?? "all"}
          onChange={(event) =>
            setFilters((current) => ({ ...current, block: event.target.value }))
          }
        >
          <option value="all">All blocks</option>
          {data.blocks.map((block) => (
            <option key={block.name} value={block.name}>
              {block.name} ({block.counts.records})
            </option>
          ))}
        </select>
        <select
          aria-label="Department"
          className="bg-background h-8 rounded border px-2 text-xs"
          value={filters.department ?? "all"}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              department: event.target.value,
            }))
          }
        >
          <option value="all">All departments</option>
          {departments.map((department) => (
            <option key={department} value={department}>
              {department}
            </option>
          ))}
        </select>
        <select
          aria-label="Occupancy"
          className="bg-background h-8 rounded border px-2 text-xs"
          value={filters.occupancy ?? "all"}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              occupancy: event.target.value as RegisterFilters["occupancy"],
            }))
          }
        >
          <option value="all">Occupied / Free</option>
          <option value="occupied">Occupied</option>
          <option value="free">Free</option>
        </select>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={Boolean(filters.hasDependents)}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                hasDependents: event.target.checked,
              }))
            }
          />
          Dependents
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={Boolean(filters.hasUnauthorisedActivity)}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                hasUnauthorisedActivity: event.target.checked,
              }))
            }
          />
          Unauthorised
        </label>
      </div>

      <div className="mb-3 flex flex-wrap gap-1 text-[11px]">
        {(["all", ...data.blocks.map((b) => b.name)] as string[]).map(
          (block) => {
            const counts =
              block === "all"
                ? data.summary
                : data.blocks.find((b) => b.name === block)?.counts;
            return (
              <button
                key={block}
                type="button"
                onClick={() => setFilters((current) => ({ ...current, block }))}
                className={`border px-2 py-1 ${
                  (filters.block ?? "all") === block
                    ? "border-[#e8c874] bg-[#e8c874]/20"
                    : "border-border"
                }`}
              >
                {block === "all" ? "All blocks" : block} ·{" "}
                {counts && "records" in counts ? counts.records : 0} /{" "}
                {counts?.occupied ?? 0} / {counts?.free ?? 0}
              </button>
            );
          },
        )}
      </div>

      <div className="border-border mb-2 grid grid-cols-3 gap-2 border-y py-2 text-center text-[11px] md:grid-cols-6">
        <span>Houses: {summary.totalHouses}</span>
        <span>Occupied: {summary.occupied}</span>
        <span>Free: {summary.free}</span>
        <span>Awaiting inspection: {summary.awaitingInspection}</span>
        <span>Family members: {summary.totalFamilyMembers}</span>
        <span>With dependents: {summary.residentsWithDependents}</span>
      </div>

      <div
        ref={parentRef}
        className="register-scroll border-border h-[70vh] overflow-auto border"
      >
        <div style={{ minWidth: 1600 }}>
          <div className="sticky top-0 z-30 bg-[#15283f] text-white">
            <div className="grid grid-cols-[40px_220px_100px_160px_110px_60px_60px_70px_260px_220px_220px]">
              {REGISTER_COLUMN_HEADERS.slice(0, 5).map((header) => (
                <div
                  key={header.en}
                  className="border-r border-white/20 px-1 py-1 text-center text-[10px]"
                >
                  <div className="font-amharic">{header.am}</div>
                  <div className="text-[9px] opacity-80">{header.en}</div>
                </div>
              ))}
              <div className="col-span-3 border-r border-white/20 text-center text-[10px]">
                <div className="font-amharic">
                  {REGISTER_FAMILY_GROUP_HEADER.am}
                </div>
                <div className="text-[9px] opacity-80">
                  {REGISTER_FAMILY_GROUP_HEADER.en}
                </div>
              </div>
              {REGISTER_COLUMN_HEADERS.slice(8).map((header) => (
                <div
                  key={header.en}
                  className="border-r border-white/20 px-1 py-1 text-center text-[10px]"
                >
                  <div className="font-amharic">{header.am}</div>
                  <div className="text-[9px] opacity-80">{header.en}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[40px_220px_100px_160px_110px_60px_60px_70px_260px_220px_220px]">
              {REGISTER_COLUMN_HEADERS.map((header, index) => (
                <div
                  key={header.en}
                  className="border-r border-white/20 px-1 text-center text-[9px]"
                >
                  {index >= 5 && index <= 7 ? (
                    <>
                      <span className="font-amharic">{header.am}</span> /{" "}
                      {header.en}
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div
            style={{ height: virtualizer.getTotalSize(), position: "relative" }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const item = flat[virtualItem.index];
              if (!item) return null;
              const style: React.CSSProperties = {
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: virtualItem.size,
                transform: `translateY(${virtualItem.start}px)`,
              };
              if (item.kind === "band") {
                return (
                  <button
                    key={item.key}
                    style={style}
                    type="button"
                    className="flex w-full items-center gap-2 bg-[#c9a227] px-2 text-left text-xs font-semibold text-[#15283f]"
                    onClick={() =>
                      setCollapsed((current) => {
                        const next = new Set(current);
                        if (next.has(item.name)) next.delete(item.name);
                        else next.add(item.name);
                        return next;
                      })
                    }
                  >
                    {collapsed.has(item.name) ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    {item.name} · records {item.counts.records} · occupied{" "}
                    {item.counts.occupied} · free {item.counts.free}
                  </button>
                );
              }
              const row = item.row;
              return (
                <div
                  key={item.key}
                  style={style}
                  className={`border-border grid grid-cols-[40px_220px_100px_160px_110px_60px_60px_70px_260px_220px_220px] border-b text-[11px] ${
                    row.isFreeHouse
                      ? "bg-[#fde8c8] text-[#3a2a10] dark:bg-[#5b431f] dark:text-[#ffe9bd]"
                      : "odd:bg-black/[0.03]"
                  }`}
                >
                  <div className="border-border sticky left-0 z-10 border-r bg-inherit px-1 text-right tabular-nums">
                    {item.number}
                  </div>
                  <div className="border-border font-amharic sticky left-10 z-10 truncate border-r bg-inherit px-1">
                    {row.employeeName || "—"}
                  </div>
                  <div className="border-border truncate border-r px-1">
                    {row.houseNumber}
                  </div>
                  <div className="border-border truncate border-r px-1">
                    {row.department || "—"}
                  </div>
                  <div className="border-border truncate border-r px-1 tabular-nums">
                    {row.employeeNumber || "—"}
                  </div>
                  <div className="border-border border-r text-center">
                    {renderEditable(
                      row,
                      "familyMale",
                      displayNumeric(row.familyMale.stored),
                    )}
                  </div>
                  <div className="border-border border-r text-center">
                    {renderEditable(
                      row,
                      "familyFemale",
                      displayNumeric(row.familyFemale.stored),
                    )}
                  </div>
                  <div className="border-border flex items-center justify-center border-r">
                    {renderEditable(
                      row,
                      "familyTotal",
                      displayNumeric(row.familyTotal.stored),
                    )}
                    {hasFamilyTotalMismatch(
                      row.familyMale.stored,
                      row.familyFemale.stored,
                      row.familyTotal.stored,
                    ) ? (
                      <span
                        title="Stored total differs from Male + Female"
                        className="ml-0.5 text-[10px] text-amber-600"
                      >
                        ≠ M+F
                      </span>
                    ) : null}
                  </div>
                  <div className="border-border font-amharic truncate border-r px-1">
                    {renderEditable(
                      row,
                      "dependentsText",
                      displayText(row.dependentsText.stored),
                    )}
                  </div>
                  <div className="border-border truncate border-r px-1">
                    {renderEditable(
                      row,
                      "unauthorizedActivities",
                      displayText(row.unauthorizedActivities.stored),
                    )}
                  </div>
                  <div className="truncate px-1">
                    {renderEditable(
                      row,
                      "remarks",
                      displayText(row.remarks.stored),
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="font-amharic border-border mt-2 border-t pt-2 text-center text-[11px]">
        {REGISTER_FOOTER_AM}
      </div>
    </div>
  );
}
