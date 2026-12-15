import type { RegisterFlatExportRow } from "@/lib/register/format";

/**
 * Column contract for the official register export. Kept independent of the
 * browser-only renderer so tests can assert exact order and merge coordinates.
 */
export const REGISTER_EXPORT_COLUMN_COUNT = 11;
export const REGISTER_EXPORT_HEADER_ROW = 4;
export const REGISTER_EXPORT_SUBHEADER_ROW = 5;
export const REGISTER_EXPORT_FAMILY_MERGE = "F3:H3";
export const REGISTER_EXPORT_PRINT_TITLE_ROWS = "1:5";
export const REGISTER_EXPORT_FONT = "Arial";

export interface RegisterExportModel {
  title: string;
  periodLabel: string;
  rows: RegisterFlatExportRow[];
}

export function buildRegisterExportModel(input: {
  title: string;
  periodLabel: string;
  rows: RegisterFlatExportRow[];
}): RegisterExportModel {
  return input;
}
