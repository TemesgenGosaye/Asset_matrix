"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  LayoutList,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUrlState } from "@/hooks/useUrlState";
import {
  CANONICAL_ASSET_COLUMNS,
  OPTIONAL_ASSET_COLUMNS,
  getCanonicalAssetValue,
  type CanonicalAssetColumnKey,
  type OptionalAssetColumnKey,
} from "@/lib/asset-columns";
import { filterSelectClass } from "@/lib/select-styles";
import { cn } from "@/lib/utils";
import { stepPropertyNumber } from "@/lib/property-number";
import MetricCard from "@/components/MetricCard";
import { Package, DollarSign, Wrench, UserX, TrendingUp } from "lucide-react";
import AssetOperationDialogs from "./AssetOperationDialogs";
import AssetOperationsMenu from "./AssetOperationsMenu";
import FixedAssetForm from "./FixedAssetForm";
import type {
  ActiveAssetOperation,
  ReferenceItem,
  RegisterAsset,
} from "./asset-types";

function safeColor(color?: string | null): string | null {
  return color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : null;
}

interface Props {
  isAdmin: boolean;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  departments: ReferenceItem[];
  statuses: ReferenceItem[];
  categories: ReferenceItem[];
  initialEditId?: string | null;
}

interface ListResponse {
  items: RegisterAsset[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  facets: { key: string; count: number }[];
}

interface Metrics {
  total: number;
  totalAcquisitionValue: number;
  byStatus: Record<string, number>;
  deployed: number;
  deployable: number;
  inMaintenance: number;
  retired: number;
  lost: number;
  utilizationPct: number | null;
  unassigned: number;
  noLocation: number;
  missingData: number;
  warrantyExpiring30: number;
  warrantyExpiring60: number;
  warrantyExpiring90: number;
  overdueReview: number;
  addedThisMonth: number;
  addedLastMonth: number;
  addedDelta: number;
}

function formatDate(value?: string | Date | null): string {
  if (!value) return "â€”";
  if (typeof value === "string" && Number.isNaN(new Date(value).getTime())) {
    return value;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "â€”";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

function displayCanonicalValue(
  asset: RegisterAsset,
  key: CanonicalAssetColumnKey | OptionalAssetColumnKey,
): string {
  const value = getCanonicalAssetValue(asset, key);
  if (value === null || value === undefined || value === "") return "â€”";
  if (key === "reviewDate1" || key === "reviewDate2") {
    return formatDate(value as string | Date | null);
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function ConditionBadge({
  value,
  color,
}: {
  value?: string | null;
  color?: string | null;
}) {
  const normalized = (value ?? "").toLowerCase();
  const variant =
    normalized === "good" ||
    normalized === "active" ||
    normalized === "assigned"
      ? "success"
      : normalized === "n/f" || normalized === "nf"
        ? "warning"
        : normalized === "scrap" || normalized.includes("demol")
          ? "destructive"
          : "muted";
  const swatch = safeColor(color);
  return (
    <Badge variant={variant}>
      {swatch && (
        <span
          aria-hidden="true"
          className="border-foreground/20 mr-1 inline-block h-2.5 w-2.5 rounded-full border"
          style={{ backgroundColor: swatch }}
        />
      )}
      {value || "â€”"}
    </Badge>
  );
}

type EditableField =
  | "assetname"
  | "serialnumber"
  | "serialNo"
  | "sourceDepartment"
  | "financeNo"
  | "condition1"
  | "location1"
  | "reviewDate1"
  | "condition2Raw"
  | "location2Raw"
  | "reviewsDate"
  | "categoryCode"
  | "additionalData";

function EditableCell({
  field,
  rawValue,
  valueType = "text",
  isEditing,
  onStart,
  onCancel,
  onCommit,
  children,
  className,
}: {
  field: EditableField;
  rawValue: string;
  valueType?: "text" | "date";
  isEditing: boolean;
  onStart: () => void;
  onCancel: () => void;
  onCommit: (value: string) => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  const committed = useRef(false);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    onCommit(ref.current?.value ?? rawValue);
  };

  if (!isEditing) {
    return (
      <TableCell
        className={cn("px-2.5 py-1.5", className)}
        onDoubleClick={(event) => {
          event.stopPropagation();
          committed.current = false;
          onStart();
        }}
        title="Double-click to edit"
        data-field={field}
      >
        {children}
      </TableCell>
    );
  }

  return (
    <TableCell className={cn("px-2.5 py-1.5", className)} data-field={field}>
      <input
        ref={ref}
        autoFocus
        type={valueType}
        defaultValue={rawValue}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Tab") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          }
        }}
        onBlur={commit}
        className="border-input bg-background focus-visible:ring-ring h-8 w-full rounded border px-2 text-xs outline-none focus-visible:ring-1"
      />
    </TableCell>
  );
}

interface InsertDraft {
  id: string;
  position: "above" | "below" | "end";
  referenceId: string | null;
  values: Partial<Record<EditableField, string>>;
  /** How many rows to insert in one go (1–50). */
  count: number;
  /** When true the server derives the Property No from the neighbour. */
  autoProperty: boolean;
  error?: string | null;
  saving?: boolean;
}

/** Map each canonical spreadsheet column to the field it edits inline. */
const DRAFT_FIELD_BY_COLUMN: Record<CanonicalAssetColumnKey, EditableField> = {
  serialNo: "serialNo",
  assetname: "assetname",
  serialnumber: "serialnumber",
  department: "sourceDepartment",
  financeNo: "financeNo",
  condition1: "condition1",
  location1: "location1",
  reviewDate1: "reviewDate1",
  condition2: "condition2Raw",
  location2: "location2Raw",
  reviewDate2: "reviewsDate",
};

const DRAFT_DATE_FIELDS = new Set<EditableField>([
  "reviewDate1",
  "reviewsDate",
]);

const draftInputClass =
  "h-7 w-full min-w-[90px] rounded-[3px] border border-input/60 bg-background px-1.5 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:opacity-50";

export default function FixedAssetRegisterClient({
  isAdmin,
  canCreate,
  canEdit,
  canDelete,
  departments,
  statuses,
  categories,
  initialEditId,
}: Props) {
  const allowCreate = canCreate ?? isAdmin;
  const allowEdit = canEdit ?? isAdmin;
  const allowDelete = canDelete ?? isAdmin;
  const defaults = useMemo(
    () => ({
      search: "",
      department: "",
      categoryCode: "",
      condition: "",
      reviewFrom: "",
      reviewTo: "",
      groupBy: "none",
      sortBy: "sheet",
      sortOrder: "asc",
      page: "1",
      pageSize: "25",
      hidden: "false",
      missingProperty: "false",
      needsReview: "false",
      batch: "",
    }),
    [],
  );
  const [urlState, setUrlState] = useUrlState(defaults);
  const [data, setData] = useState<ListResponse>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 25,
    pageCount: 0,
    facets: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<RegisterAsset | null>(
    initialEditId ? ({ assetid: initialEditId } as RegisterAsset) : null,
  );
  const [drawerItem, setDrawerItem] = useState<RegisterAsset | null>(null);
  const [activeOperation, setActiveOperation] =
    useState<ActiveAssetOperation | null>(null);
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [bulkStatusId, setBulkStatusId] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [optionalColumns, setOptionalColumns] = useState<
    Set<OptionalAssetColumnKey>
  >(new Set());
  const [editingCell, setEditingCell] = useState<{
    assetId: string;
    field: EditableField;
  } | null>(null);
  const [draft, setDraft] = useState<InsertDraft | null>(null);
  const [pendingInsertCount, setPendingInsertCount] = useState(0);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    item: RegisterAsset;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const draftFirstInputRef = useRef<HTMLInputElement | null>(null);
  const savingCells = useRef<Set<string>>(new Set());
  const parentRef = useRef<HTMLDivElement | null>(null);
  const undoStack = useRef<
    {
      id: string;
      field: EditableField;
      prev: unknown;
      next: unknown;
      version?: string | null;
    }[]
  >([]);
  const redoStack = useRef<
    {
      id: string;
      field: EditableField;
      prev: unknown;
      next: unknown;
      version?: string | null;
    }[]
  >([]);

  const visibleOptionalColumns = useMemo(
    () =>
      OPTIONAL_ASSET_COLUMNS.filter((column) =>
        optionalColumns.has(column.key),
      ),
    [optionalColumns],
  );
  const tableColumnCount =
    2 + CANONICAL_ASSET_COLUMNS.length + visibleOptionalColumns.length + 2;

  const toggleOptionalColumn = useCallback((key: OptionalAssetColumnKey) => {
    setOptionalColumns((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    const mapping: Record<string, string> = {
      search: "search",
      department: "departments",
      categoryCode: "categoryCodes",
      condition: "conditions",
      reviewFrom: "reviewFrom",
      reviewTo: "reviewTo",
      groupBy: "groupBy",
      sortBy: "sortBy",
      sortOrder: "sortOrder",
      page: "page",
      pageSize: "pageSize",
      batch: "batch",
    };
    for (const [key, target] of Object.entries(mapping)) {
      if (urlState[key]) params.set(target, urlState[key]);
    }
    for (const key of ["hidden", "missingProperty", "needsReview"]) {
      if (urlState[key] === "true") params.set(key, "true");
    }
    return params.toString();
  }, [urlState]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/fixed-assets?${query}`, { signal });
        const payload = await response.json();
        if (!response.ok)
          throw new Error(payload.error || "Failed to load assets");
        setData(payload as ListResponse);
      } catch (caught) {
        if ((caught as Error).name !== "AbortError") {
          setError((caught as Error).message);
        }
      } finally {
        setLoading(false);
      }
    },
    [query],
  );

  const loadMetrics = useCallback(
    async (signal?: AbortSignal) => {
      setMetricsLoading(true);
      try {
        const res = await fetch(`/api/fixed-assets/metrics?${query}`, {
          signal,
        });
        if (res.ok) setMetrics((await res.json()) as Metrics);
      } finally {
        setMetricsLoading(false);
      }
    },
    [query],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void load(controller.signal);
      void loadMetrics(controller.signal);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, loadMetrics, refreshKey]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "SELECT") return;
      if (event.key.toLowerCase() === "r") setRefreshKey((value) => value + 1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const update = (patch: Partial<typeof defaults>) => {
    setSelected(new Set());
    setUrlState(patch);
  };

  const toggleRow = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyRow = useCallback(
    (assetId: string, updater: (row: RegisterAsset) => RegisterAsset) => {
      setData((previous) => ({
        ...previous,
        items: previous.items.map((row) =>
          row.assetid === assetId ? updater(row) : row,
        ),
      }));
    },
    [],
  );

  const patchAsset = useCallback(
    async (
      item: RegisterAsset,
      field: EditableField,
      raw: string,
      opts?: { silent?: boolean; pushUndo?: boolean },
    ) => {
      const key = `${item.assetid}:${field}`;
      if (savingCells.current.has(key)) return;
      const prevValue =
        (item as unknown as Record<string, unknown>)[field] ?? "";
      if (String(prevValue) === String(raw)) {
        setEditingCell(null);
        return;
      }
      savingCells.current.add(key);
      const previous = item;
      setEditingCell(null);
      applyRow(
        item.assetid,
        (row) => ({ ...row, [field]: raw }) as RegisterAsset,
      );
      try {
        const response = await fetch(`/api/fixed-assets/${item.assetid}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            [field]: raw,
            _expectedVersion: item.change_date ?? undefined,
          }),
        });
        const payload = (await response.json().catch(() => ({}))) as {
          item?: RegisterAsset;
          error?: string;
        };
        if (response.status === 409) {
          applyRow(item.assetid, () => previous);
          setError(
            payload.error ||
              "This row changed on another device. Reloaded latest data.",
          );
          setRefreshKey((value) => value + 1);
          return;
        }
        if (!response.ok)
          throw new Error(payload.error || "Could not save the change");
        if (payload.item)
          applyRow(item.assetid, () => payload.item as RegisterAsset);
        if (opts?.pushUndo !== false) {
          undoStack.current.push({
            id: item.assetid,
            field,
            prev: prevValue,
            next: raw,
            version:
              (payload.item as RegisterAsset | undefined)?.change_date ??
              item.change_date,
          });
          redoStack.current = [];
        }
        if (!opts?.silent) {
          setNotice("Saved");
          window.setTimeout(() => setNotice(null), 1200);
        }
        void loadMetrics();
      } catch (caught) {
        applyRow(item.assetid, () => previous);
        setError(
          caught instanceof Error
            ? caught.message
            : "Could not save the change",
        );
      } finally {
        savingCells.current.delete(key);
      }
    },
    [applyRow, loadMetrics],
  );

  const undo = useCallback(async () => {
    const entry = undoStack.current.pop();
    if (!entry) return;
    const item = data.items.find((i) => i.assetid === entry.id);
    if (!item) return;
    redoStack.current.push(entry);
    await patchAsset(item, entry.field, String(entry.prev ?? ""), {
      pushUndo: false,
      silent: true,
    });
    setNotice("Undone");
    window.setTimeout(() => setNotice(null), 1000);
  }, [data.items, patchAsset]);

  const redo = useCallback(async () => {
    const entry = redoStack.current.pop();
    if (!entry) return;
    const item = data.items.find((i) => i.assetid === entry.id);
    if (!item) return;
    undoStack.current.push(entry);
    await patchAsset(item, entry.field, String(entry.next ?? ""), {
      pushUndo: false,
      silent: true,
    });
    setNotice("Redone");
    window.setTimeout(() => setNotice(null), 1000);
  }, [data.items, patchAsset]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      )
        return;
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === "z"
      ) {
        e.preventDefault();
        void undo();
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "y" ||
          (e.shiftKey && e.key.toLowerCase() === "z"))
      ) {
        e.preventDefault();
        void redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const beginInsert = useCallback(
    (
      item: RegisterAsset | null,
      position: "above" | "below" | "end",
      prefill?: Partial<Record<EditableField, string>>,
      count = 1,
    ) => {
      const effectivePosition = item ? position : "end";
      const safeCount = Math.max(1, Math.min(50, Math.floor(count)));
      const values: Partial<Record<EditableField, string>> = {
        ...(prefill ?? {}),
      };
      let autoProperty = true;

      if (
        typeof values.serialnumber === "string" &&
        values.serialnumber.trim()
      ) {
        autoProperty = false;
      } else {
        let baseSerial: string | null = null;
        if (effectivePosition === "above" || effectivePosition === "below") {
          baseSerial = item?.serialnumber ?? null;
        } else {
          const onLastPage = data.page >= data.pageCount;
          const lastItem = data.items[data.items.length - 1];
          baseSerial = onLastPage ? (lastItem?.serialnumber ?? null) : null;
        }
        if (baseSerial && baseSerial.trim()) {
          const delta = effectivePosition === "above" ? -safeCount : 1;
          const stepped = stepPropertyNumber(baseSerial, delta);
          if (stepped.ok) values.serialnumber = stepped.value;
        }
      }

      setEditingCell(null);
      setDraft({
        id: `draft-${Date.now()}`,
        position: effectivePosition,
        referenceId: item?.assetid ?? null,
        values,
        count: safeCount,
        autoProperty,
      });
      window.setTimeout(() => draftFirstInputRef.current?.focus(), 0);
    },
    [data.items, data.page, data.pageCount],
  );

  const insertNRows = useCallback(
    (item: RegisterAsset | null, position: "above" | "below" | "end") => {
      const raw = window.prompt("How many rows to insert? (1–50)", "1");
      if (!raw) return;
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isFinite(parsed) || parsed < 1) return;
      beginInsert(item, position, undefined, parsed);
    },
    [beginInsert],
  );

  const setDraftValue = (field: EditableField, value: string) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            autoProperty:
              field === "serialnumber" ? false : current.autoProperty,
            values: { ...current.values, [field]: value },
          }
        : current,
    );
  };

  const saveDraft = async () => {
    if (!draft || draft.saving) return;
    const description = (draft.values.assetname ?? "").trim();
    const propertyNo = (draft.values.serialnumber ?? "").trim();
    if (!description || (!draft.autoProperty && !propertyNo)) {
      setDraft((current) =>
        current
          ? {
              ...current,
              error: draft.autoProperty
                ? "Description is required before saving."
                : "Description and Property No are required before saving.",
            }
          : current,
      );
      return;
    }
    setDraft((current) =>
      current ? { ...current, saving: true, error: null } : current,
    );
    try {
      const body: Record<string, unknown> = {
        ...draft.values,
        assetname: description,
        position: draft.position,
        referenceId: draft.referenceId,
        propertyMode: draft.autoProperty ? "auto" : "manual",
        count: draft.count,
      };
      if (draft.autoProperty) {
        delete body.serialnumber;
        delete body.assettag;
      } else {
        body.serialnumber = propertyNo;
        body.assettag = propertyNo;
      }
      const response = await fetch("/api/fixed-assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok)
        throw new Error(payload.error || "Could not insert the row");
      setDraft(null);
      setNotice(
        draft.count > 1 ? `${draft.count} rows inserted` : "Row inserted",
      );
      window.setTimeout(() => setNotice(null), 1500);
      setRefreshKey((value) => value + 1);
    } catch (caught) {
      setDraft((current) =>
        current
          ? {
              ...current,
              saving: false,
              error:
                caught instanceof Error
                  ? caught.message
                  : "Could not insert the row",
            }
          : current,
      );
    }
  };

  const deleteAsset = useCallback(async (item: RegisterAsset) => {
    if (!window.confirm(`Permanently delete â€œ${item.assetname}â€?`)) return;
    const response = await fetch("/api/asset/deleteAsset", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId: item.assetid }),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      setError(payload.error || "Could not delete the asset");
      return;
    }
    setSelected((current) => {
      const next = new Set(current);
      next.delete(item.assetid);
      return next;
    });
    setNotice("Asset deleted");
    window.setTimeout(() => setNotice(null), 1500);
    setRefreshKey((value) => value + 1);
  }, []);

  const duplicateAsset = useCallback(
    (item: RegisterAsset) => {
      beginInsert(item, "below", {
        assetname: `${item.assetname} (copy)`,
        serialNo: item.serialNo ?? "",
        sourceDepartment: item.sourceDepartment ?? item.department?.name ?? "",
        financeNo: item.financeNo ?? "",
        condition1: item.condition1 ?? "",
        location1: item.location1 ?? "",
      });
    },
    [beginInsert],
  );

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (draft) return;
      const focused = data.items.find((item) => item.assetid === focusedId);
      if (!focused) return;
      const withModifier = event.ctrlKey || event.metaKey;
      if (!withModifier) {
        if (event.key === "Delete" && allowDelete) {
          event.preventDefault();
          void deleteAsset(focused);
        }
        return;
      }
      if (event.shiftKey && (event.key === "=" || event.key === "+")) {
        if (!allowCreate) return;
        event.preventDefault();
        beginInsert(focused, "above");
      } else if (event.key === "Enter") {
        if (!allowCreate) return;
        event.preventDefault();
        beginInsert(focused, "below");
      } else if (event.key.toLowerCase() === "d") {
        if (!allowCreate) return;
        event.preventDefault();
        duplicateAsset(focused);
      } else if (event.key === "-" || event.key === "_") {
        if (!allowDelete) return;
        event.preventDefault();
        void deleteAsset(focused);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    focusedId,
    data.items,
    draft,
    beginInsert,
    duplicateAsset,
    deleteAsset,
    allowCreate,
    allowDelete,
  ]);

  const allPageSelected =
    data.items.length > 0 &&
    data.items.every((item) => selected.has(item.assetid));

  const runBulk = async (kind: "status" | "delete") => {
    if (!selected.size) return;
    const ids = [...selected];
    if (kind === "delete") {
      if (!window.confirm(`Permanently delete ${ids.length} asset(s)?`)) return;
      const responses = await Promise.all(
        ids.map((assetId) =>
          fetch("/api/asset/deleteAsset", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ assetId }),
          }),
        ),
      );
      if (responses.some((response) => !response.ok)) {
        setError("One or more assets could not be deleted");
      }
    } else {
      if (!bulkStatusId) return;
      const responses = await Promise.all(
        ids.map((assetId) =>
          fetch("/api/asset/updateStatus", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ assetId, statusTypeId: bulkStatusId }),
          }),
        ),
      );
      if (responses.some((response) => !response.ok)) {
        setError("One or more status changes failed");
      }
    }
    setSelected(new Set());
    setRefreshKey((value) => value + 1);
  };

  const groupedItems = useMemo(() => {
    if (urlState.groupBy === "none") return [{ key: "", items: data.items }];
    const groups = new Map<string, RegisterAsset[]>();
    for (const item of data.items) {
      const key =
        urlState.groupBy === "categoryCode"
          ? item.categoryCode || "â€”"
          : urlState.groupBy === "condition1"
            ? item.condition1 || "â€”"
            : item.sourceDepartment || item.department?.name || "â€”";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.entries()].map(([key, items]) => ({ key, items }));
  }, [data.items, urlState.groupBy]);

  const { orderIndexById, draftRowNumber } = useMemo(() => {
    const map = new Map<string, number>();
    const start = (data.page - 1) * data.pageSize;
    let index = 0;
    let draftNo: number | null = null;
    const anchor = draft?.referenceId ?? null;
    const position = draft?.position ?? null;
    groupedItems.forEach((group, groupIndex) => {
      for (const item of group.items) {
        if (position === "above" && anchor === item.assetid) {
          index += 1;
          draftNo = start + index;
        }
        index += 1;
        map.set(item.assetid, start + index);
        if (position === "below" && anchor === item.assetid) {
          index += 1;
          draftNo = start + index;
        }
      }
      if (position === "end" && groupIndex === groupedItems.length - 1) {
        index += 1;
        draftNo = start + index;
      }
    });
    if (position === "end" && groupedItems.length === 0) {
      index += 1;
      draftNo = start + index;
    }
    return { orderIndexById: map, draftRowNumber: draftNo };
  }, [groupedItems, data.page, data.pageSize, draft]);

  const statusColorByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const status of statuses) {
      const color = safeColor(status.color);
      if (color) map.set(status.name.toLowerCase(), color);
    }
    return map;
  }, [statuses]);

  const fmtMoney = (n: number) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(n || 0);
  const kpiCards = metrics
    ? [
        {
          title: "Total assets",
          value: metrics.total.toLocaleString(),
          icon: Package,
          variant: "brass" as const,
          subtitle: "Records in current scope",
          onClick: () =>
            update({
              search: "",
              department: "",
              categoryCode: "",
              condition: "",
              page: "1",
            }),
        },
        {
          title: "Acquisition value",
          value: fmtMoney(metrics.totalAcquisitionValue),
          icon: DollarSign,
          variant: "navy" as const,
          subtitle: "Sum of purchase price",
        },
        {
          title: "Utilization",
          value:
            metrics.utilizationPct == null
              ? "N/A"
              : `${metrics.utilizationPct}%`,
          icon: TrendingUp,
          variant: "success" as const,
          subtitle: `${metrics.deployed} deployed / ${metrics.deployable} deployable`,
          onClick: () => update({ condition: "deployed", page: "1" }),
        },
        {
          title: "In maintenance",
          value: metrics.inMaintenance.toLocaleString(),
          icon: Wrench,
          variant: "warning" as const,
          subtitle: "Currently under repair",
          onClick: () => update({ condition: "maintenance", page: "1" }),
        },
        {
          title: "Unassigned",
          value: metrics.unassigned.toLocaleString(),
          icon: UserX,
          variant: "default" as const,
          subtitle: "No active assignment record",
        },
      ]
    : [];

  const handleDraftKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void saveDraft();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDraft(null);
    }
  };

  const renderDraftRow = () => {
    if (!draft) return null;
    return (
      <Fragment>
        <TableRow className="bg-primary/[0.06] hover:bg-primary/[0.08]">
          <TableCell className="bg-primary/10 sticky left-0 z-20 w-[72px] min-w-[72px] text-center">
            <span className="text-primary font-mono text-xs font-semibold tabular-nums">
              {draftRowNumber ?? "—"}
            </span>
          </TableCell>
          <TableCell />
          {CANONICAL_ASSET_COLUMNS.map((column) => {
            const field = DRAFT_FIELD_BY_COLUMN[column.key];
            return (
              <TableCell key={column.key} className="p-0.5">
                <input
                  ref={
                    column.key === "serialNo" ? draftFirstInputRef : undefined
                  }
                  type={DRAFT_DATE_FIELDS.has(field) ? "date" : "text"}
                  className={draftInputClass}
                  value={draft.values[field] ?? ""}
                  disabled={draft.saving}
                  aria-label={column.header}
                  placeholder={
                    column.key === "assetname"
                      ? "Description *"
                      : column.key === "serialnumber"
                        ? draft.autoProperty
                          ? "Auto-generated"
                          : "Property No *"
                        : undefined
                  }
                  onChange={(event) => setDraftValue(field, event.target.value)}
                  onKeyDown={handleDraftKey}
                />
              </TableCell>
            );
          })}
          {visibleOptionalColumns.map((column) => {
            if (
              column.key === "categoryCode" ||
              column.key === "additionalData"
            ) {
              return (
                <TableCell key={column.key} className="p-0.5">
                  <input
                    className={draftInputClass}
                    value={draft.values[column.key] ?? ""}
                    disabled={draft.saving}
                    aria-label={column.header}
                    onChange={(event) =>
                      setDraftValue(column.key, event.target.value)
                    }
                    onKeyDown={handleDraftKey}
                  />
                </TableCell>
              );
            }
            return <TableCell key={column.key} />;
          })}
          <TableCell>
            <Badge variant="info">
              {draft.count > 1 ? `New ×${draft.count}` : "New"}
            </Badge>
          </TableCell>
          <TableCell
            className="text-right"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="inline-flex items-center gap-1">
              <Button
                size="sm"
                onClick={() => void saveDraft()}
                disabled={draft.saving}
              >
                <Check className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {draft.saving ? "Saving…" : "Save"}
                </span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDraft(null)}
                disabled={draft.saving}
                aria-label="Cancel insert"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </TableCell>
        </TableRow>
        {draft.error && (
          <TableRow className="bg-destructive/5 hover:bg-destructive/5">
            <TableCell
              colSpan={tableColumnCount}
              className="text-destructive py-1.5 text-xs"
            >
              {draft.error}
            </TableCell>
          </TableRow>
        )}
      </Fragment>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-bold tracking-tight">
            Fixed Asset Register
          </h1>
          <p className="text-muted-foreground text-sm">
            {data.total.toLocaleString()} assets · grouped by {urlState.groupBy}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/fixed-assets/export?${query}`}>
              <Download className="h-4 w-4" /> Export
            </a>
          </Button>
          {allowCreate && (
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href="/assets/register/import">
                  <Upload className="h-4 w-4" /> Import
                </Link>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCreateOpen(true)}
              >
                <Fingerprint className="h-4 w-4" /> Full form
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {metricsLoading && !metrics
          ? Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))
          : kpiCards.map((k) => (
              <button
                key={k.title}
                type="button"
                className="h-full text-left transition-transform duration-200 active:scale-[0.98]"
                onClick={k.onClick}
                disabled={!k.onClick}
              >
                <MetricCard
                  title={k.title}
                  value={k.value}
                  icon={k.icon}
                  variant={k.variant}
                  subtitle={k.subtitle}
                  className={cn(
                    "h-full",
                    k.onClick ? "cursor-pointer" : "cursor-default",
                  )}
                />
              </button>
            ))}
      </div>

      <Card className="border-border/70 from-card to-muted/30 bg-gradient-to-r">
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-[220px] flex-1">
            <label className="text-muted-foreground mb-1 block text-xs">
              Search
            </label>
            <Input
              value={urlState.search}
              placeholder="Description, Property No, Finance Noâ€¦"
              onChange={(event) =>
                update({ search: event.target.value, page: "1" })
              }
            />
          </div>
          <div>
            <label className="text-muted-foreground mb-1 block text-xs">
              Department
            </label>
            <select
              className={filterSelectClass}
              value={urlState.department}
              onChange={(event) =>
                update({ department: event.target.value, page: "1" })
              }
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-muted-foreground mb-1 block text-xs">
              Category code
            </label>
            <select
              className={filterSelectClass}
              value={urlState.categoryCode}
              onChange={(event) =>
                update({ categoryCode: event.target.value, page: "1" })
              }
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option
                  key={category.id}
                  value={category.code ?? category.name}
                >
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-muted-foreground mb-1 block text-xs">
              Condition
            </label>
            <select
              className={filterSelectClass}
              value={urlState.condition}
              onChange={(event) =>
                update({ condition: event.target.value, page: "1" })
              }
            >
              <option value="">All conditions</option>
              {statuses.map((status) => (
                <option key={status.id} value={status.name}>
                  {status.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-muted-foreground mb-1 block text-xs">
              Review from
            </label>
            <Input
              type="date"
              className="h-9"
              value={urlState.reviewFrom}
              onChange={(event) =>
                update({ reviewFrom: event.target.value, page: "1" })
              }
            />
          </div>
          <div>
            <label className="text-muted-foreground mb-1 block text-xs">
              Review to
            </label>
            <Input
              type="date"
              className="h-9"
              value={urlState.reviewTo}
              onChange={(event) =>
                update({ reviewTo: event.target.value, page: "1" })
              }
            />
          </div>
          <div className="flex gap-3 pb-2">
            {(
              [
                ["hidden", "Hidden"],
                ["missingProperty", "No Property No"],
                ["needsReview", "Needs review"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1 text-xs">
                <Checkbox
                  checked={urlState[key] === "true"}
                  onCheckedChange={(checked) =>
                    update({ [key]: checked ? "true" : "false", page: "1" })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="bg-card/60 flex flex-wrap items-center gap-2 rounded-xl border p-2">
        <SlidersHorizontal className="text-muted-foreground h-4 w-4" />
        <select
          className={filterSelectClass}
          value={urlState.groupBy}
          onChange={(event) =>
            update({ groupBy: event.target.value, page: "1" })
          }
        >
          <option value="department">Group: Department</option>
          <option value="categoryCode">Group: Category Code</option>
          <option value="condition1">Group: Condition (1st)</option>
          <option value="none">No grouping</option>
        </select>
        <select
          className={filterSelectClass}
          value={urlState.sortBy}
          onChange={(event) =>
            update({ sortBy: event.target.value, page: "1" })
          }
        >
          <option value="sheet">Sort: Sheet order (S/NO)</option>
          <option value="department">Sort: Department</option>
          <option value="description">Sort: Description</option>
          <option value="propertyNo">Sort: Property No</option>
          <option value="financeNo">Sort: Finance No</option>
          <option value="condition1">Sort: Condition</option>
          <option value="reviewDate1">Sort: Review (1st)</option>
          <option value="reviewDate2">Sort: Review (2nd)</option>
          <option value="created">Sort: Created</option>
        </select>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            update({
              sortOrder: urlState.sortOrder === "asc" ? "desc" : "asc",
              page: "1",
            })
          }
        >
          {urlState.sortOrder === "asc" ? "Ascending" : "Descending"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            setDensity((value) =>
              value === "compact" ? "comfortable" : "compact",
            )
          }
        >
          <LayoutList className="h-4 w-4" /> {density}
        </Button>
        <details className="relative">
          <summary
            className={cn(filterSelectClass, "cursor-pointer list-none")}
          >
            Columns
          </summary>
          <div className="bg-popover border-border absolute top-full left-0 z-30 mt-1 w-56 space-y-2 rounded-lg border p-2 shadow-lg">
            {OPTIONAL_ASSET_COLUMNS.map((column) => (
              <label
                key={column.key}
                className="flex items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={optionalColumns.has(column.key)}
                  onCheckedChange={() => toggleOptionalColumn(column.key)}
                />
                {column.header}
              </label>
            ))}
          </div>
        </details>
        <span className="text-muted-foreground ml-auto text-xs">
          Rows:{" "}
          <select
            className="bg-background h-8 rounded-md border px-1"
            value={urlState.pageSize}
            onChange={(event) =>
              update({ pageSize: event.target.value, page: "1" })
            }
          >
            {["25", "50", "100", "500"].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </span>
      </div>

      {selected.size > 0 && (
        <div className="border-border/70 bg-muted/60 flex flex-wrap items-center gap-2 rounded-xl border p-2 text-sm">
          <span className="font-medium">{selected.size} selected</span>
          {(allowEdit || allowDelete) && (
            <>
              {allowEdit && (
                <>
                  <select
                    className={filterSelectClass}
                    value={bulkStatusId}
                    onChange={(event) => setBulkStatusId(event.target.value)}
                  >
                    <option value="">Change status…</option>
                    {statuses.map((status) => (
                      <option key={status.id} value={status.id}>
                        {status.name}
                      </option>
                    ))}
                  </select>
                  <Button size="sm" onClick={() => void runBulk("status")}>
                    Apply
                  </Button>
                </>
              )}
              {allowDelete && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => void runBulk("delete")}
                >
                  Delete
                </Button>
              )}
            </>
          )}
          <a
            className="ml-auto text-xs underline"
            href={`/api/fixed-assets/export?${query}&ids=${[...selected].join(",")}`}
          >
            Export selected
          </a>
        </div>
      )}

      {error && (
        <div className="border-destructive/40 bg-destructive/10 text-destructive rounded-lg border p-3 text-sm">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <p className="text-muted-foreground text-xs">
        Double-click a cell to edit, then Enter or Tab to save and Esc to
        cancel. Use the + beside a row number or the Add row bar to insert
        inline — Property Nos are numbered automatically (type your own to
        override). Shortcuts: Ctrl+Shift+= insert above, Ctrl+Enter insert
        below, Ctrl+D duplicate, Ctrl+- or Delete delete the focused row.
        Right-click for row actions.
      </p>

      <Card className="overflow-hidden">
        <div className="max-h-[70vh] overflow-auto">
          <Table className="min-w-[1880px] text-xs [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:px-2.5 [&_th]:py-2">
            <TableHeader className="bg-muted/95 sticky top-0 z-10 backdrop-blur">
              <TableRow>
                <TableHead
                  rowSpan={2}
                  className="bg-muted/95 sticky left-0 z-30 w-[72px] min-w-[72px] text-center font-mono text-xs"
                >
                  S/NO
                </TableHead>
                <TableHead rowSpan={2} className="w-10">
                  <Checkbox
                    checked={allPageSelected}
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked
                          ? new Set(data.items.map((item) => item.assetid))
                          : new Set(),
                      )
                    }
                    aria-label="Select all on page"
                  />
                </TableHead>
                {CANONICAL_ASSET_COLUMNS.slice(0, 5).map((column) => (
                  <TableHead
                    key={column.key}
                    rowSpan={2}
                    className="min-w-[140px]"
                  >
                    {column.header}
                  </TableHead>
                ))}
                <TableHead colSpan={3} className="text-center">
                  1st Review
                </TableHead>
                <TableHead colSpan={3} className="text-center">
                  2nd Review
                </TableHead>
                {visibleOptionalColumns.map((column) => (
                  <TableHead
                    key={column.key}
                    rowSpan={2}
                    className="min-w-[130px]"
                  >
                    {column.header}
                  </TableHead>
                ))}
                <TableHead rowSpan={2} className="min-w-[140px]">
                  Flags
                </TableHead>
                <TableHead rowSpan={2} className="min-w-[180px] text-right">
                  Actions
                </TableHead>
              </TableRow>
              <TableRow>
                {CANONICAL_ASSET_COLUMNS.slice(5).map((column) => (
                  <TableHead key={column.key} className="min-w-[140px]">
                    {column.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={tableColumnCount}>
                    <div className="space-y-2">
                      {[0, 1, 2, 3, 4].map((index) => (
                        <Skeleton key={index} className="h-8 w-full" />
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!loading && !data.items.length && !draft && (
                <TableRow>
                  <TableCell
                    colSpan={tableColumnCount}
                    className="text-muted-foreground py-16 text-center"
                  >
                    No assets match the current filters.
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                groupedItems.map((group, groupIndex) => (
                  <Fragment key={group.key || "ungrouped"}>
                    {group.key && (
                      <TableRow className="bg-muted/60">
                        <TableCell
                          colSpan={tableColumnCount}
                          className="text-foreground font-semibold"
                        >
                          {group.key} ({group.items.length})
                        </TableCell>
                      </TableRow>
                    )}
                    {group.items.map((item) => {
                      const isEditing = (field: EditableField) =>
                        editingCell?.assetId === item.assetid &&
                        editingCell.field === field;
                      const startEdit = (field: EditableField) => {
                        if (!allowEdit) return;
                        setEditingCell({ assetId: item.assetid, field });
                      };
                      const commitEdit =
                        (field: EditableField) => (value: string) =>
                          void patchAsset(item, field, value);
                      return (
                        <Fragment key={item.assetid}>
                          {draft?.position === "above" &&
                            draft.referenceId === item.assetid &&
                            renderDraftRow()}
                          <TableRow
                            data-state={
                              selected.has(item.assetid)
                                ? "selected"
                                : undefined
                            }
                            className={cn(
                              "hover:bg-muted/40 cursor-pointer",
                              density === "compact" ? "py-1" : "py-3",
                              item.hiddenInSource && "opacity-60",
                              focusedId === item.assetid &&
                                "ring-primary/40 ring-2 ring-inset",
                            )}
                            onClick={() => {
                              setFocusedId(item.assetid);
                              setDrawerItem(item);
                            }}
                            onContextMenu={(event) => {
                              event.preventDefault();
                              setFocusedId(item.assetid);
                              setContextMenu({
                                x: event.clientX,
                                y: event.clientY,
                                item,
                              });
                            }}
                          >
                            <TableCell
                              className="bg-background group-hover:bg-muted sticky left-0 z-20 w-[72px] min-w-[72px] text-center"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <div className="group/sno flex items-center justify-center gap-1">
                                {allowCreate && (
                                  <button
                                    type="button"
                                    className="text-muted-foreground hover:bg-primary hover:text-primary-foreground rounded-full p-0.5 opacity-0 transition-all group-hover/sno:opacity-100 focus:opacity-100"
                                    title="Insert row below"
                                    aria-label={`Insert row below ${item.assetname}`}
                                    onClick={() => beginInsert(item, "below")}
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                )}
                                <span className="min-w-[2ch] font-mono text-xs tabular-nums">
                                  {orderIndexById.get(item.assetid)}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell
                              onClick={(event) => event.stopPropagation()}
                            >
                              <Checkbox
                                checked={selected.has(item.assetid)}
                                onCheckedChange={() => toggleRow(item.assetid)}
                                aria-label={`Select ${item.serialnumber}`}
                              />
                            </TableCell>
                            <EditableCell
                              field="serialNo"
                              rawValue={item.serialNo ?? ""}
                              isEditing={isEditing("serialNo")}
                              onStart={() => startEdit("serialNo")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("serialNo")}
                              className="font-mono text-xs"
                            >
                              {displayCanonicalValue(item, "serialNo")}
                            </EditableCell>
                            <EditableCell
                              field="assetname"
                              rawValue={item.assetname ?? ""}
                              isEditing={isEditing("assetname")}
                              onStart={() => startEdit("assetname")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("assetname")}
                              className="max-w-[280px] truncate font-medium"
                            >
                              <span title={item.assetname ?? undefined}>
                                {displayCanonicalValue(item, "assetname")}
                              </span>
                            </EditableCell>
                            <EditableCell
                              field="serialnumber"
                              rawValue={item.serialnumber ?? ""}
                              isEditing={isEditing("serialnumber")}
                              onStart={() => startEdit("serialnumber")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("serialnumber")}
                              className="font-mono text-xs"
                            >
                              {displayCanonicalValue(item, "serialnumber")}
                            </EditableCell>
                            <EditableCell
                              field="sourceDepartment"
                              rawValue={
                                item.sourceDepartment ??
                                item.department?.name ??
                                ""
                              }
                              isEditing={isEditing("sourceDepartment")}
                              onStart={() => startEdit("sourceDepartment")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("sourceDepartment")}
                            >
                              {displayCanonicalValue(item, "department")}
                            </EditableCell>
                            <EditableCell
                              field="financeNo"
                              rawValue={
                                item.financeNo ??
                                item.financeNo2 ??
                                item.financeNo1 ??
                                ""
                              }
                              isEditing={isEditing("financeNo")}
                              onStart={() => startEdit("financeNo")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("financeNo")}
                              className="font-mono text-xs"
                            >
                              {displayCanonicalValue(item, "financeNo")}
                            </EditableCell>
                            <EditableCell
                              field="condition1"
                              rawValue={
                                item.condition1 ?? item.condition1Raw ?? ""
                              }
                              isEditing={isEditing("condition1")}
                              onStart={() => startEdit("condition1")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("condition1")}
                              className="min-w-[130px]"
                            >
                              <ConditionBadge
                                value={
                                  getCanonicalAssetValue(item, "condition1") as
                                    string | null
                                }
                                color={safeColor(
                                  statusColorByName.get(
                                    displayCanonicalValue(
                                      item,
                                      "condition1",
                                    ).toLowerCase(),
                                  ) ?? null,
                                )}
                              />
                            </EditableCell>
                            <EditableCell
                              field="location1"
                              rawValue={
                                item.location1 ??
                                item.location1Rel?.locationname ??
                                ""
                              }
                              isEditing={isEditing("location1")}
                              onStart={() => startEdit("location1")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("location1")}
                              className="max-w-[180px] truncate text-xs"
                            >
                              <span
                                title={displayCanonicalValue(item, "location1")}
                              >
                                {displayCanonicalValue(item, "location1")}
                              </span>
                            </EditableCell>
                            <EditableCell
                              field="reviewDate1"
                              rawValue={
                                item.reviewDate1
                                  ? String(item.reviewDate1).slice(0, 10)
                                  : ""
                              }
                              valueType="date"
                              isEditing={isEditing("reviewDate1")}
                              onStart={() => startEdit("reviewDate1")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("reviewDate1")}
                              className="text-xs tabular-nums"
                            >
                              {displayCanonicalValue(item, "reviewDate1")}
                            </EditableCell>
                            <EditableCell
                              field="condition2Raw"
                              rawValue={item.condition2Raw ?? ""}
                              isEditing={isEditing("condition2Raw")}
                              onStart={() => startEdit("condition2Raw")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("condition2Raw")}
                              className="min-w-[130px]"
                            >
                              <ConditionBadge
                                value={
                                  getCanonicalAssetValue(item, "condition2") as
                                    string | null
                                }
                                color={safeColor(
                                  statusColorByName.get(
                                    displayCanonicalValue(
                                      item,
                                      "condition2",
                                    ).toLowerCase(),
                                  ) ?? null,
                                )}
                              />
                            </EditableCell>
                            <EditableCell
                              field="location2Raw"
                              rawValue={
                                item.location2Raw ??
                                item.location?.locationname ??
                                ""
                              }
                              isEditing={isEditing("location2Raw")}
                              onStart={() => startEdit("location2Raw")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("location2Raw")}
                              className="max-w-[180px] truncate text-xs"
                            >
                              <span
                                title={displayCanonicalValue(item, "location2")}
                              >
                                {displayCanonicalValue(item, "location2")}
                              </span>
                            </EditableCell>
                            <EditableCell
                              field="reviewsDate"
                              rawValue={
                                item.reviewsDate
                                  ? String(item.reviewsDate).slice(0, 10)
                                  : ""
                              }
                              valueType="date"
                              isEditing={isEditing("reviewsDate")}
                              onStart={() => startEdit("reviewsDate")}
                              onCancel={() => setEditingCell(null)}
                              onCommit={commitEdit("reviewsDate")}
                              className="text-xs tabular-nums"
                            >
                              {displayCanonicalValue(item, "reviewDate2")}
                            </EditableCell>
                            {visibleOptionalColumns.map((column) => {
                              if (
                                column.key === "categoryCode" ||
                                column.key === "additionalData"
                              ) {
                                return (
                                  <EditableCell
                                    key={column.key}
                                    field={column.key}
                                    rawValue={
                                      column.key === "categoryCode"
                                        ? (item.categoryCode ?? "")
                                        : (item.additionalData ?? "")
                                    }
                                    isEditing={isEditing(column.key)}
                                    onStart={() => startEdit(column.key)}
                                    onCancel={() => setEditingCell(null)}
                                    onCommit={commitEdit(column.key)}
                                    className="max-w-[180px] truncate text-xs"
                                  >
                                    {displayCanonicalValue(item, column.key)}
                                  </EditableCell>
                                );
                              }
                              return (
                                <TableCell
                                  key={column.key}
                                  className="max-w-[180px] truncate text-xs"
                                >
                                  {displayCanonicalValue(item, column.key)}
                                </TableCell>
                              );
                            })}
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {item.hiddenInSource && (
                                  <Badge variant="muted">Hidden</Badge>
                                )}
                                {!item.serialnumber && (
                                  <Badge variant="warning">
                                    No Property No
                                  </Badge>
                                )}
                                {(item.reviewDate1Ambiguous ||
                                  item.reviewDate2Ambiguous) && (
                                  <Badge variant="info">Date?</Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell
                              className="text-right"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1">
                                <Button variant="ghost" size="sm" asChild>
                                  <Link href={`/assets/${item.assetid}`}>
                                    <ExternalLink className="h-4 w-4" /> Details
                                  </Link>
                                </Button>
                                <AssetOperationsMenu
                                  asset={item}
                                  isAdmin={isAdmin}
                                  onEdit={(asset) => setEditingAsset(asset)}
                                  onSelectOperation={(asset, type) =>
                                    setActiveOperation({ asset, type })
                                  }
                                />
                              </div>
                            </TableCell>
                          </TableRow>
                          {draft?.position === "below" &&
                            draft.referenceId === item.assetid &&
                            renderDraftRow()}
                        </Fragment>
                      );
                    })}
                    {draft?.position === "end" &&
                      groupIndex === groupedItems.length - 1 &&
                      renderDraftRow()}
                  </Fragment>
                ))}
              {!loading && !draft && allowCreate && (
                <TableRow className="hover:bg-muted/40">
                  <TableCell colSpan={tableColumnCount} className="p-0">
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium"
                      onClick={() => beginInsert(null, "end")}
                    >
                      <Plus className="h-4 w-4" /> Add row
                    </button>
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                draft?.position === "end" &&
                groupedItems.length === 0 &&
                renderDraftRow()}
            </TableBody>
          </Table>
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <span className="text-muted-foreground text-sm">
          Page {data.page} of {Math.max(data.pageCount, 1)} Â·{" "}
          {data.total.toLocaleString()} rows
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={data.page <= 1}
            onClick={() => update({ page: String(data.page - 1) })}
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.page >= data.pageCount}
            onClick={() => update({ page: String(data.page + 1) })}
          >
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-semibold">
              <Fingerprint className="text-primary h-5 w-5" />
              Add New Fixed Asset
            </DialogTitle>
            <DialogDescription>
              Register an asset using the approved master lists and source
              fields without leaving the register.
            </DialogDescription>
          </DialogHeader>
          {createOpen ? (
            <FixedAssetForm
              mode="create"
              embedded
              onCancel={() => setCreateOpen(false)}
              onSuccess={() => {
                setCreateOpen(false);
                setRefreshKey((value) => value + 1);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editingAsset)}
        onOpenChange={(open) => {
          if (!open) setEditingAsset(null);
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-semibold">
              <Fingerprint className="text-primary h-5 w-5" />
              Edit Fixed Asset
            </DialogTitle>
            <DialogDescription>
              Update {editingAsset?.assetname || "this asset"} without leaving
              the register.
            </DialogDescription>
          </DialogHeader>
          {editingAsset ? (
            <FixedAssetForm
              mode="edit"
              assetId={editingAsset.assetid}
              embedded
              onCancel={() => setEditingAsset(null)}
              onSuccess={() => {
                setEditingAsset(null);
                setRefreshKey((value) => value + 1);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(drawerItem)}
        onOpenChange={(open) => !open && setDrawerItem(null)}
      >
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {drawerItem?.assetname || "Asset detail"}
            </DialogTitle>
            <DialogDescription>
              Property No: {drawerItem?.serialnumber}
            </DialogDescription>
          </DialogHeader>
          {drawerItem && (
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ...CANONICAL_ASSET_COLUMNS.map((column) => ({
                  label: column.header,
                  value: displayCanonicalValue(drawerItem, column.key),
                })),
                ...OPTIONAL_ASSET_COLUMNS.map((column) => ({
                  label: column.header,
                  value: displayCanonicalValue(drawerItem, column.key),
                })),
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg border p-3">
                  <div className="text-muted-foreground text-xs tracking-wide uppercase">
                    {label}
                  </div>
                  <div className="mt-1 text-sm break-words">{value}</div>
                </div>
              ))}
              <div className="sm:col-span-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/assets/${drawerItem.assetid}`}>
                    Open full detail page
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AssetOperationDialogs
        operation={activeOperation}
        statuses={statuses}
        isAdmin={isAdmin}
        onClose={() => setActiveOperation(null)}
        onSuccess={() => setRefreshKey((value) => value + 1)}
      />

      {contextMenu && (
        <div
          className="bg-popover text-popover-foreground border-border fixed z-50 min-w-[190px] rounded-md border p-1 shadow-lg"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          role="menu"
          onClick={(event) => event.stopPropagation()}
        >
          {allowCreate && (
            <>
              <button
                type="button"
                role="menuitem"
                className="hover:bg-muted flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
                onClick={() => {
                  beginInsert(contextMenu.item, "above");
                  setContextMenu(null);
                }}
              >
                <ArrowUp className="h-4 w-4" /> Insert row above
              </button>
              <button
                type="button"
                role="menuitem"
                className="hover:bg-muted flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
                onClick={() => {
                  beginInsert(contextMenu.item, "below");
                  setContextMenu(null);
                }}
              >
                <ArrowDown className="h-4 w-4" /> Insert row below
              </button>
              <button
                type="button"
                role="menuitem"
                className="hover:bg-muted flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
                onClick={() => {
                  void insertNRows(contextMenu.item, "below");
                  setContextMenu(null);
                }}
              >
                <Plus className="h-4 w-4" /> Insert N rows...
              </button>
              <button
                type="button"
                role="menuitem"
                className="hover:bg-muted flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
                onClick={() => {
                  duplicateAsset(contextMenu.item);
                  setContextMenu(null);
                }}
              >
                <Copy className="h-4 w-4" /> Duplicate row
              </button>
            </>
          )}
          {allowEdit && (
            <button
              type="button"
              role="menuitem"
              className="hover:bg-muted flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
              onClick={() => {
                setEditingAsset(contextMenu.item);
                setContextMenu(null);
              }}
            >
              <SlidersHorizontal className="h-4 w-4" /> Edit all fields
            </button>
          )}
          {allowDelete && (
            <button
              type="button"
              role="menuitem"
              className="text-destructive hover:bg-destructive/10 flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm"
              onClick={() => {
                void deleteAsset(contextMenu.item);
                setContextMenu(null);
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete row
            </button>
          )}
        </div>
      )}
    </div>
  );
}
