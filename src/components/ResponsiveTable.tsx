"use client";

import React from "react";
import { Inbox } from "lucide-react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";

export interface ResponsiveTableColumn {
  key: string;
  label: string;
  primary?: boolean;
}

interface ResponsiveTableProps {
  columns: ResponsiveTableColumn[];
  data: Record<string, unknown>[];
  onRowClick?: (row: Record<string, unknown>) => void;
}

export default function ResponsiveTable({
  columns,
  data,
  onRowClick,
}: ResponsiveTableProps) {
  const primaryColumn = columns.find((col) => col.primary) || columns[0];
  const secondaryColumns = columns.filter(
    (col) => col.key !== primaryColumn?.key,
  );

  if (!data || data.length === 0) {
    return (
      <div className="border-border bg-card flex w-full flex-col items-center justify-center gap-2 rounded-lg border px-6 py-12 text-center">
        <div className="bg-muted text-muted-foreground mb-1 flex h-10 w-10 items-center justify-center rounded-full">
          <Inbox className="text-muted-foreground/70 h-5 w-5" />
        </div>
        <p className="text-foreground text-sm font-semibold">
          No records found
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile: Stacked card view */}
      <div className="block space-y-2.5 md:hidden">
        {data.map((row, index) => (
          <Card
            key={(row.id as string | number) ?? index}
            className={
              onRowClick
                ? "hover:border-foreground/20 cursor-pointer transition-colors"
                : ""
            }
            onClick={onRowClick ? () => onRowClick(row) : undefined}
          >
            <CardContent className="px-3.5 py-3">
              {primaryColumn && (
                <p className="text-foreground mb-2 text-[13px] font-semibold">
                  {String(row[primaryColumn.key] ?? "")}
                </p>
              )}
              <div className="space-y-1">
                {secondaryColumns.map((col) => (
                  <div
                    key={col.key}
                    className="border-border/40 flex items-center justify-between gap-4 border-b py-1 text-[13px] last:border-b-0"
                  >
                    <span className="text-muted-foreground shrink-0 text-[11px] font-medium">
                      {col.label}
                    </span>
                    <span className="text-foreground truncate text-right tabular-nums">
                      {String(row[col.key] ?? "-")}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop: Unified table view */}
      <div className="border-border bg-card hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col) => (
                <TableHead key={col.key}>{col.label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row, index) => (
              <TableRow
                key={(row.id as string | number) ?? index}
                className={onRowClick ? "cursor-pointer" : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <TableCell key={col.key}>
                    {String(row[col.key] ?? "-")}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
