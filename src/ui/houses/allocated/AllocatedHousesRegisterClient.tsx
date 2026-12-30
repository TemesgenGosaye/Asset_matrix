"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  FileSpreadsheet,
  Filter,
  Flag,
  Home,
  Link2,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Rows3,
  Search,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { notify } from "@/lib/feedback/notify";
import {
  REGISTER_FLAGS,
  type AllocatedHouseEntryDTO,
  type AllocatedHousesSummaryDTO,
  type RegisterSourceType,
} from "@/lib/occupied-houses/occupied-houses-types";
import type { HouseQueueCapabilities } from "@/ui/house-queue/HouseQueueClient";
import ReleaseWorkflowDialog from "@/ui/house-queue/ReleaseWorkflowDialog";
import AllocatedHousesImportDialog from "./AllocatedHousesImportDialog";
import AllocatedHouseRowDrawer from "./AllocatedHouseRowDrawer";
import { useReleaseAction } from "./useReleaseAction";

interface InitialListResponse {
  items: AllocatedHouseEntryDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  departments: string[];
}

interface AllocatedRegisterClientProps {
  initialList: InitialListResponse;
  initialSummary: AllocatedHousesSummaryDTO;
  capabilities: HouseQueueCapabilities;
}

interface ColumnDef {
  key: string;
  am: string;
  en: string;
  sortKey?: string;
  align?: "left" | "center" | "right";
  sticky?: boolean;
  widthClass: string;
  hideable?: boolean;
}

const TABLE_COLUMNS: ColumnDef[] = [
  {
    key: "serial",
    am: "ተ.ቁ",
    en: "No.",
    align: "right",
    sticky: true,
    widthClass: "w-[56px] min-w-[56px]",
    hideable: false,
  },
  {
    key: "occupantName",
    am: "የሠራተኛው ሙሉ ስም",
    en: "Employee Full Name",
    sortKey: "occupantName",
    sticky: true,
    widthClass: "w-[220px] min-w-[220px]",
    hideable: false,
  },
  {
    key: "houseNo",
    am: "የቤት ቁጥር",
    en: "House No.",
    sortKey: "houseNo",
    widthClass: "w-[120px] min-w-[120px]",
  },
  {
    key: "location",
    am: "Location / የሰፈር ስም",
    en: "Neighbourhood",
    sortKey: "location",
    widthClass: "w-[170px] min-w-[170px]",
  },
  {
    key: "department",
    am: "የሥራ ክፍል",
    en: "Department",
    sortKey: "department",
    widthClass: "w-[180px] min-w-[180px]",
  },
  {
    key: "empId",
    am: "መለያ ቁጥር",
    en: "Emp ID",
    sortKey: "empId",
    align: "center",
    widthClass: "w-[120px] min-w-[120px]",
  },
  {
    key: "familyMale",
    am: "ወንድ",
    en: "Male",
    sortKey: "familyMale",
    align: "center",
    widthClass: "w-[74px] min-w-[74px]",
  },
  {
    key: "familyFemale",
    am: "ሴት",
    en: "Female",
    sortKey: "familyFemale",
    align: "center",
    widthClass: "w-[74px] min-w-[74px]",
  },
  {
    key: "familyTotal",
    am: "ድምር",
    en: "Total",
    sortKey: "familyTotal",
    align: "center",
    widthClass: "w-[82px] min-w-[82px]",
  },
  {
    key: "dependents",
    am: "በጥገኝነት የሚኖሩ ሙሉ ስም",
    en: "Dependants Living In",
    widthClass: "w-[230px] min-w-[230px]",
  },
  {
    key: "unauthorizedActivity",
    am: "ያልተፈቀዱ ሥራዎች",
    en: "Unauthorised Activities",
    widthClass: "w-[180px] min-w-[180px]",
  },
  {
    key: "remark",
    am: "መግለጫ",
    en: "Remarks",
    widthClass: "w-[190px] min-w-[190px]",
  },
  {
    key: "actions",
    am: "እርምጃ",
    en: "Actions",
    align: "center",
    widthClass: "w-[110px] min-w-[110px]",
    hideable: false,
  },
];

function MutedDash() {
  return <span className="text-muted-foreground/60 select-none">–</span>;
}

export default function AllocatedRegisterClient({
  initialList,
  initialSummary,
  capabilities,
}: AllocatedRegisterClientProps) {
  const router = useRouter();
  const [rows, setRows] = useState<AllocatedHouseEntryDTO[]>(initialList.items);
  const [total, setTotal] = useState(initialList.total);
  const [page, setPage] = useState(initialList.page);
  const [pageSize, setPageSize] = useState(initialList.pageSize);
  const [totalPages, setTotalPages] = useState(initialList.totalPages);
  const [departments, setDepartments] = useState<string[]>(
    initialList.departments,
  );
  const [summary, setSummary] =
    useState<AllocatedHousesSummaryDTO>(initialSummary);

  // Filters & query state
  const [searchDraft, setSearchDraft] = useState("");
  const [q, setQ] = useState("");
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedFlags, setSelectedFlags] = useState<string[]>([]);
  const [source, setSource] = useState<RegisterSourceType | "ALL">("ALL");
  const [familyMin, setFamilyMin] = useState("");
  const [familyMax, setFamilyMax] = useState("");
  const [sort, setSort] = useState("default");
  const [dir, setDir] = useState<"asc" | "desc">("asc");

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [drawerEntry, setDrawerEntry] = useState<AllocatedHouseEntryDTO | null>(
    null,
  );
  const [adoptingId, setAdoptingId] = useState<string | null>(null);
  const [rollingBack, setRollingBack] = useState(false);
  const isFirstRender = useRef(true);
  const { preparingReleaseId, releaseTarget, setReleaseTarget, openRelease } =
    useReleaseAction({
      onPrepared: async () => {
        await fetchData(true);
        router.refresh();
      },
    });

  const buildQueryString = useCallback(
    (overrides?: { page?: number; pageSize?: number }) => {
      const sp = new URLSearchParams();
      sp.set("page", String(overrides?.page ?? page));
      sp.set("pageSize", String(overrides?.pageSize ?? pageSize));
      if (q) sp.set("q", q);
      for (const loc of selectedLocations) sp.append("location", loc);
      for (const dept of selectedDepartments) sp.append("department", dept);
      for (const fl of selectedFlags) sp.append("flag", fl);
      if (source !== "ALL") sp.set("source", source);
      if (familyMin.trim()) sp.set("familySizeMin", familyMin.trim());
      if (familyMax.trim()) sp.set("familySizeMax", familyMax.trim());
      if (sort !== "default") {
        sp.set("sort", sort);
        sp.set("dir", dir);
      }
      return sp.toString();
    },
    [
      page,
      pageSize,
      q,
      selectedLocations,
      selectedDepartments,
      selectedFlags,
      source,
      familyMin,
      familyMax,
      sort,
      dir,
    ],
  );

  const fetchData = useCallback(
    async (withSummary = false) => {
      setLoading(true);
      setError(null);
      try {
        const qs = buildQueryString();
        const requests: [Promise<Response>, Promise<Response>?] = [
          fetch(`/api/houses/allocated?${qs}`, { cache: "no-store" }),
        ];
        if (withSummary) {
          requests.push(
            fetch("/api/houses/allocated/summary", { cache: "no-store" }),
          );
        }
        const [listRes, sumRes] = await Promise.all(requests);
        if (!listRes.ok) {
          throw new Error("Failed to load allocated houses");
        }
        const listData = (await listRes.json()) as InitialListResponse;
        setRows(listData.items);
        setTotal(listData.total);
        setPage(listData.page);
        setTotalPages(listData.totalPages);
        setDepartments(listData.departments);

        if (sumRes && sumRes.ok) {
          setSummary((await sumRes.json()) as AllocatedHousesSummaryDTO);
        }
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Failed to load allocated houses",
        );
      } finally {
        setLoading(false);
      }
    },
    [buildQueryString],
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void fetchData(false);
  }, [fetchData]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQ(searchDraft.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  const resetFilters = () => {
    setSearchDraft("");
    setQ("");
    setSelectedLocations([]);
    setSelectedDepartments([]);
    setSelectedFlags([]);
    setSource("ALL");
    setFamilyMin("");
    setFamilyMax("");
    setSort("default");
    setDir("asc");
    setPage(1);
  };

  const toggleLocationChip = (loc: string) => {
    setPage(1);
    setSelectedLocations((prev) =>
      prev.includes(loc) ? prev.filter((l) => l !== loc) : [...prev, loc],
    );
  };

  const handleSort = (sortKey?: string) => {
    if (!sortKey) return;
    setPage(1);
    if (sort === sortKey) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSort(sortKey);
      setDir("asc");
    }
  };

  const handleExport = (exportAll: boolean) => {
    const url = exportAll
      ? "/api/houses/allocated/export?all=true"
      : `/api/houses/allocated/export?${buildQueryString()}`;
    window.location.href = url;
  };

  const handleRollbackLastImport = async () => {
    if (!summary.lastImport) return;
    setRollingBack(true);
    try {
      const res = await fetch("/api/houses/allocated/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rollback",
          batchId: summary.lastImport.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Rollback failed");
      }
      notify.success(
        `Rolled back ${data.deletedCount} rows from ${summary.lastImport.fileName}.`,
      );
      void fetchData(true);
      router.refresh();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Rollback failed");
    } finally {
      setRollingBack(false);
    }
  };

  const handleAdopt = async (row: AllocatedHouseEntryDTO) => {
    if (!capabilities.manage || !row.canAdopt) return;
    const label = row.occupantName ?? row.empId ?? row.houseNo ?? "this record";
    const confirmed = window.confirm(
      `Adopt ${label} into the House Queue allocation ledger?\n\nThis will create a live queue allocation for the linked employee and household, then you can release it through the normal inspection workflow.`,
    );
    if (!confirmed) return;
    setAdoptingId(row.id);
    try {
      const res = await fetch(
        `/api/houses/allocated/${encodeURIComponent(row.id)}/adopt`,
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
      await fetchData(true);
      router.refresh();
    } catch (e) {
      notify.error(
        e instanceof Error ? e.message : "Failed to adopt register record",
      );
    } finally {
      setAdoptingId(null);
    }
  };

  const visibleColumns = TABLE_COLUMNS.filter((c) => !hiddenCols.has(c.key));
  const showMale = !hiddenCols.has("familyMale");
  const showFemale = !hiddenCols.has("familyFemale");
  const showTotal = !hiddenCols.has("familyTotal");
  const familyColSpan =
    (showMale ? 1 : 0) + (showFemale ? 1 : 0) + (showTotal ? 1 : 0);

  const rowPadding = density === "compact" ? "py-1.5" : "py-2.5";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="housing-serif flex items-center gap-2 text-2xl font-bold tracking-tight">
            <span>Allocated Houses</span>
            <span className="font-amharic text-brass-500 text-lg font-normal">
              / የተያዙ ቤቶች መዝገብ
            </span>
          </h1>
          <div className="from-brass-400 mt-1 h-0.5 w-20 rounded bg-gradient-to-r to-transparent" />
          <p className="text-muted-foreground mt-1 text-xs">
            Official MSF Occupied Houses register &amp; live House Queue
            allocations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchData(true)}
            disabled={loading}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {(capabilities.manage || capabilities.allocate) && (
            <Button size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Import Register
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Export .xlsx
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Excel Export (Round-Trip)</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => handleExport(false)}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Export Current Filtered View ({total.toLocaleString()})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport(true)}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Export All Records ({summary.totalRecords.toLocaleString()})
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        <div className="metric-card flex flex-col justify-between">
          <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px] font-medium tracking-[0.03em] uppercase">
            <span className="truncate">Total Records</span>
            <span className="bg-brass-500/10 text-brass-600 border-brass-500/25 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border">
              <Home className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-1.5 text-xl leading-tight font-semibold tracking-tight tabular-nums">
            {summary.totalRecords.toLocaleString()}
          </div>
          <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
            Queue {summary.queueRecords} · Register {summary.registerRecords}
          </div>
        </div>

        <div className="metric-card flex flex-col justify-between">
          <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px] font-medium tracking-[0.03em] uppercase">
            <span className="truncate">Locations</span>
            <span className="bg-brass-500/10 text-brass-600 border-brass-500/25 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border">
              <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-1.5 text-xl leading-tight font-semibold tracking-tight tabular-nums">
            {summary.locationCount}
          </div>
          <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
            Click chips below to filter
          </div>
        </div>

        <div className="metric-card flex flex-col justify-between">
          <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px] font-medium tracking-[0.03em] uppercase">
            <span className="truncate">Total Family Members</span>
            <span className="bg-brass-500/10 text-brass-600 border-brass-500/25 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border">
              <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-1.5 text-xl leading-tight font-semibold tracking-tight tabular-nums">
            {summary.totalFamilyMembers.toLocaleString()}
          </div>
          <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
            Stored verbatim from register
          </div>
        </div>

        <div className="metric-card flex flex-col justify-between">
          <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px] font-medium tracking-[0.03em] uppercase">
            <span className="truncate">Flagged Rows</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-amber-500/25 bg-amber-500/10 text-amber-600">
              <Flag className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-1.5 text-xl leading-tight font-semibold tracking-tight tabular-nums">
            {summary.flaggedRows.toLocaleString()}
          </div>
          <div className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
            No ID {summary.flagCounts.NO_EMPID ?? 0} · Dup{" "}
            {summary.flagCounts.DUPLICATE_EMPID ?? 0}
          </div>
        </div>

        <div className="metric-card col-span-2 flex flex-col justify-between sm:col-span-1">
          <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px] font-medium tracking-[0.03em] uppercase">
            <span className="truncate">Last Import</span>
            <span className="bg-brass-500/10 text-brass-600 border-brass-500/25 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border">
              <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          {summary.lastImport ? (
            <>
              <div
                className="mt-1 truncate text-xs font-semibold"
                title={summary.lastImport.fileName}
              >
                {summary.lastImport.fileName}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground">
                  {summary.lastImport.rowCount.toLocaleString()} rows
                </span>
                {capabilities.manage && (
                  <button
                    type="button"
                    disabled={rollingBack}
                    onClick={() => void handleRollbackLastImport()}
                    className="text-destructive inline-flex items-center gap-1 hover:underline disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Rollback
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-muted-foreground mt-1 text-xs">
              No imports yet
            </div>
          )}
        </div>
      </div>

      {/* Location Summary Chips */}
      {summary.locations.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setSelectedLocations([]);
            }}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              selectedLocations.length === 0
                ? "border-brass-500 bg-brass-500/15 text-foreground"
                : "border-border text-muted-foreground hover:bg-muted/50"
            }`}
          >
            All · {summary.totalRecords.toLocaleString()}
          </button>
          {summary.locations.map((loc) => {
            const active = selectedLocations.includes(loc.location);
            return (
              <button
                key={loc.location}
                type="button"
                onClick={() => toggleLocationChip(loc.location)}
                className={`font-amharic rounded-full border px-2.5 py-1 text-xs transition ${
                  active
                    ? "border-brass-500 bg-brass-500/15 text-foreground font-semibold"
                    : "border-border text-muted-foreground hover:bg-muted/50"
                }`}
              >
                {loc.location}{" "}
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  ({loc.count})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-card flex flex-wrap items-center gap-2 rounded-lg border p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="text-muted-foreground absolute top-2.5 left-2.5 h-4 w-4" />
          <Input
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Search Amharic/English name, house no, Emp ID, dependants, remark..."
            className="font-amharic h-9 pr-8 pl-8 text-xs"
          />
          {searchDraft && (
            <button
              type="button"
              onClick={() => setSearchDraft("")}
              className="text-muted-foreground hover:text-foreground absolute top-2.5 right-2.5"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Location Multi-Select */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 text-xs">
              <MapPin className="mr-1.5 h-3.5 w-3.5" />
              Location
              {selectedLocations.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1.5 px-1.5 text-[10px]"
                >
                  {selectedLocations.length}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-2" align="start">
            <div className="max-h-60 space-y-1 overflow-y-auto">
              {summary.locations.map((loc) => (
                <label
                  key={loc.location}
                  className="hover:bg-muted/50 flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs"
                >
                  <span className="flex items-center gap-2">
                    <Checkbox
                      checked={selectedLocations.includes(loc.location)}
                      onCheckedChange={() => toggleLocationChip(loc.location)}
                    />
                    <span className="font-amharic">{loc.location}</span>
                  </span>
                  <span className="text-muted-foreground font-mono text-[10px]">
                    {loc.count}
                  </span>
                </label>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        {/* Department Multi-Select */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 text-xs">
              <Filter className="mr-1.5 h-3.5 w-3.5" />
              Department
              {selectedDepartments.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1.5 px-1.5 text-[10px]"
                >
                  {selectedDepartments.length}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2" align="start">
            <div className="max-h-60 space-y-1 overflow-y-auto">
              {departments.map((dept) => (
                <label
                  key={dept}
                  className="hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs"
                >
                  <Checkbox
                    checked={selectedDepartments.includes(dept)}
                    onCheckedChange={(checked) => {
                      setPage(1);
                      setSelectedDepartments((prev) =>
                        checked
                          ? [...prev, dept]
                          : prev.filter((d) => d !== dept),
                      );
                    }}
                  />
                  <span className="font-amharic truncate">{dept}</span>
                </label>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        {/* Flags Multi-Select */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 text-xs">
              <Flag className="mr-1.5 h-3.5 w-3.5" />
              Flags
              {selectedFlags.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-1.5 px-1.5 text-[10px]"
                >
                  {selectedFlags.length}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-2" align="start">
            <div className="space-y-1">
              {REGISTER_FLAGS.map((flag) => (
                <label
                  key={flag}
                  className="hover:bg-muted/50 flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs"
                >
                  <span className="flex items-center gap-2">
                    <Checkbox
                      checked={selectedFlags.includes(flag)}
                      onCheckedChange={(checked) => {
                        setPage(1);
                        setSelectedFlags((prev) =>
                          checked
                            ? [...prev, flag]
                            : prev.filter((f) => f !== flag),
                        );
                      }}
                    />
                    <span>{flag}</span>
                  </span>
                  <span className="text-muted-foreground font-mono text-[10px]">
                    {summary.flagCounts[flag] ?? 0}
                  </span>
                </label>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        {/* Source Filter */}
        <Select
          value={source}
          onValueChange={(v) => {
            setPage(1);
            setSource(v as RegisterSourceType | "ALL");
          }}
        >
          <SelectTrigger className="h-9 w-[135px] text-xs">
            <SelectValue placeholder="Source" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Sources</SelectItem>
            <SelectItem value="QUEUE">Queue Only</SelectItem>
            <SelectItem value="REGISTER_IMPORT">Register Import</SelectItem>
            <SelectItem value="MANUAL">Manual</SelectItem>
          </SelectContent>
        </Select>

        {/* Family Size Range */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 text-xs">
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              Family Size
              {(familyMin || familyMax) && (
                <Badge
                  variant="secondary"
                  className="ml-1.5 px-1.5 text-[10px]"
                >
                  {familyMin || "0"}–{familyMax || "∞"}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-3" align="start">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-muted-foreground mb-1 text-[11px]">
                  Min
                </div>
                <Input
                  type="number"
                  min={0}
                  value={familyMin}
                  onChange={(e) => {
                    setPage(1);
                    setFamilyMin(e.target.value);
                  }}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <div className="text-muted-foreground mb-1 text-[11px]">
                  Max
                </div>
                <Input
                  type="number"
                  min={0}
                  value={familyMax}
                  onChange={(e) => {
                    setPage(1);
                    setFamilyMax(e.target.value);
                  }}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {/* Column Visibility */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 text-xs">
              <Columns3 className="mr-1.5 h-3.5 w-3.5" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {TABLE_COLUMNS.filter((c) => c.hideable !== false).map((col) => (
              <DropdownMenuCheckboxItem
                key={col.key}
                checked={!hiddenCols.has(col.key)}
                onCheckedChange={(checked) => {
                  setHiddenCols((prev) => {
                    const next = new Set(prev);
                    if (checked) next.delete(col.key);
                    else next.add(col.key);
                    return next;
                  });
                }}
              >
                <span className="font-amharic mr-1.5">{col.am}</span>
                <span className="text-muted-foreground text-xs">
                  ({col.en})
                </span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Density Toggle */}
        <Button
          variant="outline"
          size="sm"
          className="h-9 text-xs"
          onClick={() =>
            setDensity((d) => (d === "compact" ? "comfortable" : "compact"))
          }
          title="Toggle row density"
        >
          <Rows3 className="mr-1.5 h-3.5 w-3.5" />
          {density === "compact" ? "Compact" : "Comfortable"}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          className="h-9 text-xs"
          onClick={resetFilters}
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          Reset
        </Button>
      </div>

      {/* Error state */}
      {error && (
        <div className="border-destructive/40 bg-destructive/10 text-destructive flex items-center justify-between rounded-lg border p-3 text-sm">
          <span>{error}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchData(true)}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Main 2-tier Register Table (matches existing Table theme, Amharic-only headers) */}
      <div className="bg-card border-border overflow-hidden rounded-lg border shadow-sm">
        <div className="max-h-[68vh] overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead className="bg-muted text-muted-foreground sticky top-0 z-30 shadow-xs">
              {/* Row 1: Group header G1:I1 */}
              <tr>
                {visibleColumns.map((col) => {
                  if (col.key === "familyMale") {
                    return (
                      <th
                        key="family-group"
                        colSpan={familyColSpan}
                        className="border-border bg-muted border-r border-b px-2 py-2 text-center text-[11px] font-semibold"
                      >
                        <span className="font-amharic text-foreground">
                          ህጋዊ የቤተሰብ ብዛት
                        </span>
                      </th>
                    );
                  }
                  if (col.key === "familyFemale" || col.key === "familyTotal") {
                    return null;
                  }
                  const stickyClass =
                    col.key === "serial"
                      ? "sticky left-0 z-40 bg-muted"
                      : col.key === "occupantName"
                        ? "sticky left-[56px] z-40 bg-muted"
                        : "bg-muted";
                  return (
                    <th
                      key={col.key}
                      rowSpan={2}
                      className={`${col.widthClass} ${stickyClass} border-border border-r border-b-2 px-2.5 py-2.5 align-middle last:border-r-0 ${
                        col.align === "right"
                          ? "text-right"
                          : col.align === "center"
                            ? "text-center"
                            : "text-left"
                      }`}
                    >
                      {col.sortKey ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.sortKey)}
                          className="text-foreground hover:text-primary inline-flex items-center gap-1 font-semibold"
                        >
                          <span className="font-amharic text-[11px]">
                            {col.am}
                          </span>
                          <ArrowUpDown className="h-3 w-3 opacity-60" />
                        </button>
                      ) : (
                        <span className="font-amharic text-foreground text-[11px] font-semibold">
                          {col.am}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
              {/* Row 2: Male / Female / Total subheaders */}
              <tr>
                {visibleColumns
                  .filter(
                    (c) =>
                      c.key === "familyMale" ||
                      c.key === "familyFemale" ||
                      c.key === "familyTotal",
                  )
                  .map((col) => (
                    <th
                      key={col.key}
                      className={`${col.widthClass} border-border bg-muted border-r border-b-2 px-2 py-1.5 text-center`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(col.sortKey)}
                        className="text-foreground hover:text-primary inline-flex items-center gap-1 font-semibold"
                      >
                        <span className="font-amharic text-[11px]">
                          {col.am}
                        </span>
                        <ArrowUpDown className="h-2.5 w-2.5 opacity-60" />
                      </button>
                    </th>
                  ))}
              </tr>
            </thead>

            <tbody className="bg-background [&_td]:border-border [&_td]:border-b">
              {loading && rows.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    {visibleColumns.map((c) => (
                      <td key={c.key} className="px-2 py-3">
                        <div className="bg-muted h-3.5 rounded" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length}
                    className="text-muted-foreground py-12 text-center text-sm"
                  >
                    No allocated houses match the current filters.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const runningNo = (page - 1) * pageSize + idx + 1;
                  const totalMismatch = row.flags.includes("TOTAL_MISMATCH");

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setDrawerEntry(row)}
                      className="hover:bg-muted/50 even:bg-muted/15 cursor-pointer transition-colors"
                    >
                      {visibleColumns.map((col) => {
                        switch (col.key) {
                          case "serial":
                            return (
                              <td
                                key={col.key}
                                className={`bg-card sticky left-0 z-10 border-r px-2 ${rowPadding} text-right font-mono tabular-nums`}
                              >
                                {runningNo}
                              </td>
                            );
                          case "occupantName":
                            return (
                              <td
                                key={col.key}
                                className={`bg-card sticky left-[56px] z-10 border-r px-2 ${rowPadding}`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-amharic truncate font-medium">
                                    {row.occupantName ?? <MutedDash />}
                                  </span>
                                  <Badge
                                    variant={
                                      row.source === "QUEUE"
                                        ? "default"
                                        : "secondary"
                                    }
                                    className="shrink-0 px-1 py-0 text-[9px]"
                                  >
                                    {row.source === "QUEUE"
                                      ? "Queue"
                                      : row.source === "REGISTER_IMPORT"
                                        ? "Register"
                                        : "Manual"}
                                  </Badge>
                                </div>
                              </td>
                            );
                          case "houseNo":
                            return (
                              <td
                                key={col.key}
                                className={`border-r px-2 ${rowPadding}`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium">
                                    {row.houseNo ?? <MutedDash />}
                                  </span>
                                  {row.sharedCount > 1 && (
                                    <Badge
                                      variant="outline"
                                      className="border-brass-500/50 text-brass-500 px-1 py-0 text-[9px]"
                                    >
                                      Shared ({row.sharedCount})
                                    </Badge>
                                  )}
                                </div>
                              </td>
                            );
                          case "location":
                            return (
                              <td
                                key={col.key}
                                className={`font-amharic border-r px-2 ${rowPadding}`}
                              >
                                {row.location ?? <MutedDash />}
                              </td>
                            );
                          case "department":
                            return (
                              <td
                                key={col.key}
                                className={`font-amharic border-r px-2 ${rowPadding}`}
                              >
                                {row.department ?? <MutedDash />}
                              </td>
                            );
                          case "empId":
                            return (
                              <td
                                key={col.key}
                                className={`border-r px-2 ${rowPadding} text-center font-mono tabular-nums`}
                              >
                                {row.empId ?? <MutedDash />}
                              </td>
                            );
                          case "familyMale":
                            return (
                              <td
                                key={col.key}
                                className={`border-r px-2 ${rowPadding} text-center tabular-nums`}
                              >
                                {row.familyMale !== null ? (
                                  row.familyMale
                                ) : (
                                  <MutedDash />
                                )}
                              </td>
                            );
                          case "familyFemale":
                            return (
                              <td
                                key={col.key}
                                className={`border-r px-2 ${rowPadding} text-center tabular-nums`}
                              >
                                {row.familyFemale !== null ? (
                                  row.familyFemale
                                ) : (
                                  <MutedDash />
                                )}
                              </td>
                            );
                          case "familyTotal":
                            return (
                              <td
                                key={col.key}
                                className={`border-r px-2 ${rowPadding} text-center font-semibold tabular-nums`}
                              >
                                <span className="inline-flex items-center gap-1">
                                  {row.familyTotal !== null ? (
                                    row.familyTotal
                                  ) : (
                                    <MutedDash />
                                  )}
                                  {totalMismatch && (
                                    <span
                                      title="Stored total differs from Male + Female (preserved verbatim)"
                                      className="text-amber-500"
                                    >
                                      <Check className="h-3 w-3" />
                                    </span>
                                  )}
                                </span>
                              </td>
                            );
                          case "dependents":
                            return (
                              <td
                                key={col.key}
                                className={`font-amharic max-w-[230px] truncate border-r px-2 ${rowPadding}`}
                                title={row.dependents ?? undefined}
                              >
                                {row.dependents ?? <MutedDash />}
                              </td>
                            );
                          case "unauthorizedActivity":
                            return (
                              <td
                                key={col.key}
                                className={`font-amharic border-r px-2 ${rowPadding}`}
                              >
                                {row.unauthorizedActivity ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                    {row.unauthorizedActivity}
                                  </span>
                                ) : (
                                  <MutedDash />
                                )}
                              </td>
                            );
                          case "remark":
                            return (
                              <td
                                key={col.key}
                                className={`font-amharic border-r px-2 ${rowPadding}`}
                              >
                                <div className="flex flex-wrap items-center gap-1">
                                  {row.remark ? (
                                    <span className="inline-flex rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                                      {row.remark}
                                    </span>
                                  ) : (
                                    <MutedDash />
                                  )}
                                  {row.flags
                                    .filter((f) => f !== "TOTAL_MISMATCH")
                                    .map((f) => (
                                      <Badge
                                        key={f}
                                        variant="outline"
                                        className="px-1 py-0 text-[9px]"
                                      >
                                        {f}
                                      </Badge>
                                    ))}
                                </div>
                              </td>
                            );
                          case "actions":
                            return (
                              <td
                                key={col.key}
                                className={`px-2 ${rowPadding} text-right`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-end gap-1">
                                  {capabilities.manage && (
                                    <>
                                      {row.source !== "QUEUE" &&
                                        !row.awaitingInspection &&
                                        row.releaseBlockedReason && (
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 px-2 text-[11px]"
                                            title={row.releaseBlockedReason}
                                            onClick={() => setDrawerEntry(row)}
                                          >
                                            <Link2 className="mr-1 h-3 w-3" />
                                            Fix & release
                                          </Button>
                                        )}
                                      <Button
                                        variant={
                                          row.source === "QUEUE"
                                            ? "ghost"
                                            : "outline"
                                        }
                                        size="sm"
                                        className="h-7 px-2 text-[11px]"
                                        disabled={
                                          preparingReleaseId === row.id ||
                                          row.awaitingInspection
                                        }
                                        title={
                                          row.awaitingInspection
                                            ? "Awaiting Inspection"
                                            : (row.releaseBlockedReason ??
                                              "Release house")
                                        }
                                        onClick={() => void openRelease(row)}
                                      >
                                        {preparingReleaseId === row.id ? (
                                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                        ) : (
                                          <Undo2 className="mr-1 h-3 w-3" />
                                        )}
                                        {preparingReleaseId === row.id
                                          ? "Preparing..."
                                          : row.awaitingInspection
                                            ? "Awaiting Inspection"
                                            : "Release"}
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </td>
                            );
                          default:
                            return null;
                        }
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2 text-xs">
          <div className="text-muted-foreground flex items-center gap-2">
            <span>
              Showing{" "}
              <strong className="text-foreground">
                {total === 0 ? 0 : (page - 1) * pageSize + 1}
              </strong>
              –
              <strong className="text-foreground">
                {Math.min(page * pageSize, total)}
              </strong>{" "}
              of{" "}
              <strong className="text-foreground">
                {total.toLocaleString()}
              </strong>{" "}
              records
            </span>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPage(1);
                setPageSize(Number(v));
              }}
            >
              <SelectTrigger className="h-8 w-[84px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 / pg</SelectItem>
                <SelectItem value="50">50 / pg</SelectItem>
                <SelectItem value="100">100 / pg</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2 font-mono tabular-nums">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <AllocatedHousesImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onSuccess={() => {
          void fetchData(true);
          router.refresh();
        }}
      />

      <AllocatedHouseRowDrawer
        key={drawerEntry?.id ?? "none"}
        entry={drawerEntry}
        open={Boolean(drawerEntry)}
        onOpenChange={(open) => {
          if (!open) setDrawerEntry(null);
        }}
        canEdit={capabilities.allocate || capabilities.manage}
        canRelease={capabilities.manage}
        onUpdated={() => {
          void fetchData(true);
          router.refresh();
        }}
      />

      {releaseTarget && (
        <ReleaseWorkflowDialog
          open={Boolean(releaseTarget)}
          onOpenChange={(open) => {
            if (!open) setReleaseTarget(null);
          }}
          employee={releaseTarget.employee}
          allocationId={releaseTarget.allocationId}
          currentHouseNumber={releaseTarget.houseNo}
          currentHid={releaseTarget.houseHid}
          onComplete={() => {
            setReleaseTarget(null);
            void fetchData(true);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
