"use client";

import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import React, { ReactNode, useCallback, useMemo, useRef } from "react";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Columns3, X, Inbox, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column {
  key: string;
  label: string;
  hideable?: boolean;
  align?: "left" | "center" | "right";
  className?: string;
  /** Optional adornment rendered after the label (e.g. a sort indicator). */
  icon?: ReactNode;
  /** When provided, the header becomes a button that invokes this handler. */
  onHeaderClick?: () => void;
  /**
   * Current sort state for this column, applied as `aria-sort` on the `<th>`.
   */
  ariaSort?: "ascending" | "descending" | "none";
}

export interface ResponsiveTableProps<T> {
  columns: Column[];
  data: T[];
  renderCell: (item: T, key: string, index?: number) => ReactNode;
  mobileCardView?: boolean;
  minWidth?: string;
  keyExtractor?: (item: T) => string | number;
  emptyMessage?: string;
  emptyDescription?: string;
  emptyIcon?: ReactNode;
  // Visual Styles
  striped?: boolean;
  columnDividers?: boolean;
  stickyHeader?: boolean;
  // Column visibility
  storageKey?: string;
  defaultVisibleColumns?: string[];
  // Selection
  selectable?: boolean;
  selectedKeys?: Set<string>;
  onSelectionChange?: (keys: Set<string>) => void;
  bulkActions?: ReactNode;
  // Virtual scrolling
  virtualized?: boolean;
  /** Max height of the virtual scroll container in px (default: 600) */
  virtualMaxHeight?: number;
  /** Estimated row height in px for virtual scrolling (default: 44) */
  estimatedRowHeight?: number;
  /** Number of extra rows rendered beyond the visible area (default: 10) */
  overscan?: number;
}

/** Renders a column label, optionally as a sort control. */
function ColumnHeaderContent({ col }: { col: Column }) {
  const isSorted = Boolean(col.ariaSort && col.ariaSort !== "none");

  if (!col.onHeaderClick) {
    return (
      <span className="inline-flex items-center gap-1">
        {col.label}
        {col.icon}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={col.onHeaderClick}
      aria-label={
        isSorted
          ? `Sort by ${col.label}, currently sorted ${
              col.ariaSort === "ascending" ? "ascending" : "descending"
            }`
          : `Sort by ${col.label}`
      }
      className={cn(
        "hover:text-foreground focus-visible:ring-ring -mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors focus-visible:ring-2 focus-visible:outline-none",
        isSorted ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {col.label}
      {col.icon}
    </button>
  );
}

function alignClass(align?: Column["align"]): string {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
}

export function ResponsiveTable<T>({
  columns = [],
  data = [],
  renderCell,
  mobileCardView = false,
  minWidth = "800px",
  keyExtractor = (item) =>
    (item as Record<string, unknown>).id as string | number,
  emptyMessage = "No records found",
  emptyDescription = "There are no matching entries to display at this time.",
  emptyIcon,
  striped = false,
  columnDividers = false,
  stickyHeader = true,
  storageKey,
  defaultVisibleColumns,
  selectable = false,
  selectedKeys,
  onSelectionChange,
  bulkActions,
  virtualized = false,
  virtualMaxHeight = 600,
  estimatedRowHeight = 44,
  overscan = 10,
}: ResponsiveTableProps<T>) {
  const safeColumns = useMemo(() => columns || [], [columns]);
  const allColumnKeys = useMemo(
    () => safeColumns.map((c) => c.key),
    [safeColumns],
  );
  const [persistedColumns, setPersistedColumns] = usePersistentState<string[]>(
    storageKey || "__unused",
    defaultVisibleColumns || allColumnKeys,
  );

  const visibleColumnKeys = useMemo(
    () => (storageKey ? new Set(persistedColumns) : new Set(allColumnKeys)),
    [storageKey, persistedColumns, allColumnKeys],
  );

  const visibleColumns = useMemo(() => {
    if (!storageKey) return safeColumns;
    return safeColumns.filter((col) => visibleColumnKeys.has(col.key));
  }, [safeColumns, storageKey, visibleColumnKeys]);

  const handleColumnToggle = (columnKey: string) => {
    const current = new Set(persistedColumns);
    if (current.has(columnKey)) {
      if (current.size > 1) {
        current.delete(columnKey);
      }
    } else {
      current.add(columnKey);
    }
    setPersistedColumns(Array.from(current));
  };

  const handleResetColumns = () => {
    setPersistedColumns(allColumnKeys);
  };

  // Selection helpers
  const allPageKeys = useMemo(
    () => data.map((item) => String(keyExtractor(item))),
    [data, keyExtractor],
  );
  const allSelected =
    selectable &&
    selectedKeys &&
    allPageKeys.length > 0 &&
    allPageKeys.every((k) => selectedKeys.has(k));
  const someSelected =
    selectable &&
    selectedKeys &&
    !allSelected &&
    allPageKeys.some((k) => selectedKeys.has(k));

  const handleSelectAll = () => {
    if (!onSelectionChange || !selectedKeys) return;
    const next = new Set(selectedKeys);
    if (allSelected) {
      allPageKeys.forEach((k) => next.delete(k));
    } else {
      allPageKeys.forEach((k) => next.add(k));
    }
    onSelectionChange(next);
  };

  const handleSelectRow = (key: string) => {
    if (!onSelectionChange || !selectedKeys) return;
    const next = new Set(selectedKeys);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    onSelectionChange(next);
  };

  // Virtual scrolling setup
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: virtualized ? data.length : 0,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => estimatedRowHeight,
    overscan,
  });

  const measureRef = useCallback(
    (node: HTMLTableRowElement | null) => {
      if (node) {
        const index = Number(node.dataset.index);
        if (!isNaN(index)) {
          virtualizer.measureElement(node);
        }
      }
    },
    [virtualizer],
  );

  // Column Visibility Toolbar UI
  const columnToggleUI = storageKey ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs font-medium"
        >
          <Columns3 className="text-muted-foreground h-3.5 w-3.5" />
          <span>Columns</span>
          <Badge
            variant="secondary"
            className="ml-0.5 h-4 px-1 text-[10px] font-medium tabular-nums"
          >
            {visibleColumns.length}/{safeColumns.length}
          </Badge>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 text-xs">
        <div className="border-border/70 text-muted-foreground mb-1 flex items-center justify-between border-b px-2 py-1.5 text-[11px] font-medium">
          <span>Visible columns</span>
          <button
            type="button"
            onClick={handleResetColumns}
            className="text-primary text-[11px] font-medium hover:underline"
          >
            Reset
          </button>
        </div>
        <div className="max-h-56 space-y-0.5 overflow-y-auto">
          {safeColumns.map((col) => {
            if (col.hideable === false) return null;
            const isVisible = visibleColumnKeys.has(col.key);
            return (
              <DropdownMenuItem
                key={col.key}
                onSelect={(e) => {
                  e.preventDefault();
                  handleColumnToggle(col.key);
                }}
                className="flex cursor-pointer items-center justify-between py-1.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={isVisible}
                    onCheckedChange={() => handleColumnToggle(col.key)}
                    className="h-3.5 w-3.5"
                  />
                  <span>{col.label}</span>
                </div>
                {isVisible && <Check className="text-primary h-3.5 w-3.5" />}
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;

  // Bulk actions toolbar
  const bulkBar =
    selectable && selectedKeys && selectedKeys.size > 0 ? (
      <div className="border-primary/25 bg-primary/[0.06] flex flex-wrap items-center gap-2.5 rounded-lg border px-3 py-1.5 text-xs">
        <span className="text-foreground font-medium tabular-nums">
          {selectedKeys.size} selected
        </span>
        <div className="bg-border h-3.5 w-px" />
        {bulkActions}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSelectionChange?.(new Set())}
          className="text-muted-foreground hover:text-foreground h-6 px-2 text-xs"
        >
          <X className="mr-1 h-3 w-3" />
          Clear
        </Button>
      </div>
    ) : null;

  const toolbarContent =
    columnToggleUI || bulkBar ? (
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">{bulkBar}</div>
        <div className="ml-auto">{columnToggleUI}</div>
      </div>
    ) : null;

  // Unified Empty State
  if (!data || data.length === 0) {
    return (
      <>
        {toolbarContent}
        <div className="border-border bg-card flex w-full flex-col items-center justify-center gap-2 rounded-lg border px-6 py-12 text-center">
          <div className="bg-muted text-muted-foreground mb-1 flex h-10 w-10 items-center justify-center rounded-full">
            {emptyIcon || (
              <Inbox className="text-muted-foreground/70 h-5 w-5" />
            )}
          </div>
          <h3 className="text-foreground text-sm font-semibold">
            {emptyMessage}
          </h3>
          <p className="text-muted-foreground max-w-sm text-xs">
            {emptyDescription}
          </p>
        </div>
      </>
    );
  }

  const dividerClass = columnDividers
    ? "border-r border-border/60 last:border-r-0"
    : "";

  const renderTableHeader = (forceSticky = false) => (
    <TableHeader
      className={cn(
        (stickyHeader || forceSticky) &&
          "bg-muted/90 sticky top-0 z-10 backdrop-blur-xs",
      )}
    >
      <TableRow>
        {selectable && (
          <TableHead className={cn("w-10 px-3.5", dividerClass)}>
            <Checkbox
              checked={allSelected}
              ref={(el) => {
                if (el)
                  (el as unknown as HTMLInputElement).indeterminate =
                    !!someSelected;
              }}
              onCheckedChange={handleSelectAll}
              aria-label="Select all rows on page"
            />
          </TableHead>
        )}
        {visibleColumns.map((col) => (
          <TableHead
            key={col.key}
            aria-sort={col.ariaSort}
            className={cn(
              alignClass(col.align),
              dividerClass,
              col.ariaSort && col.ariaSort !== "none" && "text-foreground",
              col.className,
            )}
          >
            <ColumnHeaderContent col={col} />
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );

  const renderDataRow = (
    item: T,
    displayIndex: number,
    options?: {
      dataIndex?: number;
      ref?: (el: HTMLTableRowElement | null) => void;
    },
  ) => {
    const itemKey = String(keyExtractor(item));
    const isSelected = selectedKeys?.has(itemKey) ?? false;

    return (
      <TableRow
        key={itemKey}
        data-index={options?.dataIndex}
        data-state={isSelected ? "selected" : undefined}
        ref={options?.ref}
        className={cn(
          !isSelected && striped && displayIndex % 2 === 1 && "bg-muted/20",
        )}
      >
        {selectable && (
          <TableCell className={cn("w-10 px-3.5", dividerClass)}>
            <Checkbox
              checked={isSelected}
              onCheckedChange={() => handleSelectRow(itemKey)}
              aria-label={`Select row ${displayIndex + 1}`}
            />
          </TableCell>
        )}
        {visibleColumns.map((col) => (
          <TableCell
            key={col.key}
            className={cn(alignClass(col.align), dividerClass, col.className)}
          >
            {renderCell(item, col.key, options?.dataIndex ?? displayIndex)}
          </TableCell>
        ))}
      </TableRow>
    );
  };

  // Mobile card view mode
  if (mobileCardView) {
    return (
      <>
        {toolbarContent}
        {/* Mobile: Clean card list */}
        <div className="block space-y-2.5 lg:hidden">
          {data.map((item, idx) => {
            const itemKey = String(keyExtractor(item));
            const isSelected = selectedKeys?.has(itemKey) ?? false;
            return (
              <Card
                key={itemKey}
                className={cn(
                  "border-border bg-card overflow-hidden border transition-colors",
                  isSelected && "border-primary/40 bg-primary/[0.04]",
                )}
              >
                <CardContent className="space-y-1.5 p-3.5">
                  {selectable && (
                    <div className="border-border/60 mb-1 flex items-center gap-2 border-b pb-2">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => handleSelectRow(itemKey)}
                      />
                      <span className="text-muted-foreground text-xs font-medium">
                        Select entry
                      </span>
                    </div>
                  )}
                  {visibleColumns.map((col) => (
                    <div
                      key={col.key}
                      className="border-border/40 flex items-center justify-between gap-4 border-b py-1 last:border-b-0"
                    >
                      <span className="text-muted-foreground shrink-0 text-[11px] font-medium">
                        {col.label}
                      </span>
                      <div className="text-foreground scrollbar-none overflow-x-auto text-right text-[13px] font-normal whitespace-nowrap tabular-nums">
                        {renderCell(item, col.key, idx)}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Desktop: Unified Table view */}
        <div className="border-border bg-card hidden overflow-hidden rounded-lg border lg:block">
          <div className="scrollbar-thin overflow-x-auto">
            <Table style={{ minWidth }}>
              {renderTableHeader()}
              <TableBody>
                {data.map((item, idx) => renderDataRow(item, idx))}
              </TableBody>
            </Table>
          </div>
        </div>
      </>
    );
  }

  // Virtualized mode
  if (virtualized) {
    const virtualItems = virtualizer.getVirtualItems();
    const totalSize = virtualizer.getTotalSize();
    const colSpan = visibleColumns.length + (selectable ? 1 : 0);

    return (
      <>
        {toolbarContent}
        <div className="border-border bg-card w-full overflow-hidden rounded-lg border">
          <div
            ref={scrollContainerRef}
            className="scrollbar-thin overflow-auto"
            style={{ maxHeight: virtualMaxHeight }}
          >
            <Table style={{ minWidth }}>
              {renderTableHeader(true)}
              <TableBody>
                {virtualItems.length > 0 && (
                  <tr>
                    <td
                      colSpan={colSpan}
                      style={{ height: virtualItems[0].start, padding: 0 }}
                    />
                  </tr>
                )}
                {virtualItems.map((virtualRow, idx) =>
                  renderDataRow(data[virtualRow.index], idx, {
                    dataIndex: virtualRow.index,
                    ref: measureRef,
                  }),
                )}
                {virtualItems.length > 0 && (
                  <tr>
                    <td
                      colSpan={colSpan}
                      style={{
                        height:
                          totalSize - virtualItems[virtualItems.length - 1].end,
                        padding: 0,
                      }}
                    />
                  </tr>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </>
    );
  }

  // Standard Table mode
  return (
    <>
      {toolbarContent}
      <div className="border-border bg-card w-full overflow-hidden rounded-lg border">
        <div className="scrollbar-thin overflow-x-auto">
          <Table style={{ minWidth }}>
            {renderTableHeader()}
            <TableBody>
              {data.map((item, idx) => renderDataRow(item, idx))}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
