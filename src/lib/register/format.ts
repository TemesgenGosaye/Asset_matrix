export const REGISTER_TITLE_AM =
  "መተሐራ ስኳር ፋብሪካ የሠራተኞች የመኖሪያ ቤት ነዋሪዎች መመዝገቢያ ቅጽ";
export const REGISTER_PERIOD_LABEL_AM = "የምዝገባ ጊዜ ከ";
export const REGISTER_PERIOD_TO_AM = "እስከ";
export const REGISTER_FOOTER_AM = "ያዘጋጀው ስም ______  ፊርማ ______  ቀን ______";

export const REGISTER_COLUMN_HEADERS = [
  { am: "ተ.ቁ", en: "No." },
  { am: "የሠራተኛው ሙሉ ስም", en: "Employee Full Name" },
  { am: "የቤት ቁጥር", en: "House No." },
  { am: "የሥራ ክፍል", en: "Department" },
  { am: "መለያ ቁጥር", en: "Employee ID" },
  { am: "ወንድ", en: "Male" },
  { am: "ሴት", en: "Female" },
  { am: "ድምር", en: "Total" },
  {
    am: "በጥገኝነት የሚኖሩ ሙሉ ስም",
    en: "Dependents (full names)",
  },
  { am: "ያልተፈቀዱ ሥራዎች", en: "Unauthorised Activities" },
  { am: "መገለጫ", en: "Remarks" },
] as const;

export const REGISTER_FAMILY_GROUP_HEADER = {
  am: "ህጋዊ የቤተሰብ ብዛት",
  en: "Legal Family Size",
} as const;

export const REGISTER_EDITABLE_FIELDS = [
  "familyMale",
  "familyFemale",
  "familyTotal",
  "dependentsText",
  "unauthorizedActivities",
  "remarks",
] as const;

export type RegisterEditableField = (typeof REGISTER_EDITABLE_FIELDS)[number];

export interface RegisterNumericCell {
  kind: "number";
  value: number | null;
  stored: number | null;
}

export interface RegisterTextCell {
  kind: "text";
  value: string | null;
  stored: string | null;
}

export type RegisterCell = RegisterNumericCell | RegisterTextCell;

export interface RegisterRow {
  rowKey: string;
  allocationId: string | null;
  householdId: string;
  block: string;
  blockSortOrder: number;
  isFreeHouse: boolean;
  awaitingInspection: boolean;
  houseNumber: string;
  employeeName: string;
  department: string;
  employeeNumber: string;
  familyMale: RegisterNumericCell;
  familyFemale: RegisterNumericCell;
  familyTotal: RegisterNumericCell;
  dependentsText: RegisterTextCell;
  unauthorizedActivities: RegisterTextCell;
  remarks: RegisterTextCell;
}

export interface RegisterBlock {
  name: string;
  sortOrder: number;
  rows: RegisterRow[];
  counts: {
    records: number;
    occupied: number;
    free: number;
    awaitingInspection: number;
  };
}

export interface RegisterSummary {
  totalHouses: number;
  occupied: number;
  free: number;
  awaitingInspection: number;
  totalFamilyMembers: number;
  residentsWithDependents: number;
}

export interface RegisterPeriod {
  label: string;
  from: string;
  to: string;
}

export interface StandardAllocationEmployee {
  id: string;
  employeeNumber: string;
  firstname: string;
  lastname: string;
  jobGrade: number | null;
  gender: string | null;
  maritalStatus: string | null;
  familySize: number | null;
  phone: string | null;
  department: { name: string; code: string | null } | null;
}

export interface StandardAllocationHouse {
  id: string;
  hid: string;
  houseNumber: string;
  houseType: string;
  rgType: string;
  locationName: string | null;
  status: string;
  occupancyStatus: string;
  bedCount: number;
  chairsCount: number;
  lockerCount: number;
  tablesCount: number;
}

export interface StandardAllocationRow {
  allocationId: string;
  status: string;
  mcdScore: number | null;
  priorityRank: number | null;
  decidedAt: string | null;
  decidedByName: string | null;
  awaitingHandback: boolean;
  house: StandardAllocationHouse | null;
  employee: StandardAllocationEmployee | null;
  inspection: null;
  releaseRequest: null;
}

export interface ResidentRegisterPayload {
  rows: RegisterRow[];
  blocks: RegisterBlock[];
  summary: RegisterSummary;
  period: RegisterPeriod;
  standardRows: StandardAllocationRow[];
}

export interface RegisterFilters {
  periodFrom?: string;
  periodTo?: string;
  search?: string;
  block?: string;
  department?: string;
  occupancy?: "all" | "occupied" | "free";
  hasDependents?: boolean;
  hasUnauthorisedActivity?: boolean;
}

export function numericCell(value: number | null): RegisterNumericCell {
  return { kind: "number", value, stored: value };
}

export function textCell(value: string | null): RegisterTextCell {
  return { kind: "text", value, stored: value };
}

/** Display "-" for NULL only; stored values are never altered. */
export function displayNumeric(value: number | null): string {
  return value === null ? "-" : String(value);
}

export function displayText(value: string | null): string {
  return value === null || value === "" ? "-" : value;
}

/**
 * Historical totals are authoritative. This only decides whether the small
 * warning icon is shown; it never corrects the stored total.
 */
export function hasFamilyTotalMismatch(
  male: number | null,
  female: number | null,
  total: number | null,
): boolean {
  if (total === null || male === null || female === null) return false;
  return total !== male + female;
}

export function normalizeSearch(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\s\u00a0]+/gu, "")
    .toLocaleLowerCase();
}

export function matchesRegisterFilters(
  row: RegisterRow,
  filters: RegisterFilters,
): boolean {
  if (filters.block && filters.block !== "all" && row.block !== filters.block) {
    return false;
  }
  if (
    filters.department &&
    filters.department !== "all" &&
    row.department !== filters.department
  ) {
    return false;
  }
  if (filters.occupancy === "occupied" && row.isFreeHouse) return false;
  if (filters.occupancy === "free" && !row.isFreeHouse) return false;
  if (filters.hasDependents && !(row.dependentsText.stored ?? "").trim()) {
    return false;
  }
  if (
    filters.hasUnauthorisedActivity &&
    !(row.unauthorizedActivities.stored ?? "").trim()
  ) {
    return false;
  }
  const needle = normalizeSearch(filters.search ?? "");
  if (!needle) return true;
  return normalizeSearch(
    [
      row.employeeName,
      row.houseNumber,
      row.employeeNumber,
      row.department,
      row.block,
    ]
      .filter(Boolean)
      .join(" "),
  ).includes(needle);
}

export function groupRows(rows: RegisterRow[]): RegisterBlock[] {
  const groups = new Map<string, RegisterRow[]>();
  for (const row of rows) {
    const key = row.block || "Unassigned Block";
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.entries()]
    .sort(([a, aRows], [b, bRows]) => {
      const delta =
        (aRows[0]?.blockSortOrder ?? 0) - (bRows[0]?.blockSortOrder ?? 0);
      return delta !== 0 ? delta : a.localeCompare(b, "en");
    })
    .map(([name, blockRows]) => ({
      name,
      sortOrder: blockRows[0]?.blockSortOrder ?? 0,
      rows: [...blockRows].sort((a, b) => {
        const houseCompare = a.houseNumber.localeCompare(b.houseNumber, "en", {
          numeric: true,
          sensitivity: "base",
        });
        if (houseCompare !== 0) return houseCompare;
        return a.employeeName.localeCompare(b.employeeName, "en");
      }),
      counts: {
        records: blockRows.length,
        occupied: blockRows.filter((r) => !r.isFreeHouse).length,
        free: blockRows.filter((r) => r.isFreeHouse).length,
        awaitingInspection: blockRows.filter((r) => r.awaitingInspection)
          .length,
      },
    }));
}

export function summarizeRows(rows: RegisterRow[]): RegisterSummary {
  const familyTotals = rows.flatMap((r) =>
    r.isFreeHouse || r.familyTotal.stored === null
      ? []
      : [r.familyTotal.stored],
  );
  return {
    totalHouses: new Set(rows.map((r) => r.householdId)).size,
    occupied: rows.filter((r) => !r.isFreeHouse).length,
    free: rows.filter((r) => r.isFreeHouse).length,
    awaitingInspection: rows.filter((r) => r.awaitingInspection).length,
    totalFamilyMembers: familyTotals.reduce((sum, value) => sum + value, 0),
    residentsWithDependents: rows.filter(
      (r) => !r.isFreeHouse && Boolean((r.dependentsText.stored ?? "").trim()),
    ).length,
  };
}

export const REGISTER_FREE_REMARK = "ባዶ ቤት / Free house";
export const REGISTER_AWAITING_REMARK = "Awaiting Inspection";

export function registerCellValues(row: RegisterRow, number: number): string[] {
  return [
    String(number),
    row.employeeName,
    row.houseNumber,
    row.department,
    row.employeeNumber,
    displayNumeric(row.familyMale.stored),
    displayNumeric(row.familyFemale.stored),
    displayNumeric(row.familyTotal.stored),
    displayText(row.dependentsText.stored),
    displayText(row.unauthorizedActivities.stored),
    displayText(row.remarks.stored),
  ];
}

export interface RegisterFlatExportRow {
  blockBand: boolean;
  block?: string;
  isFreeHouse: boolean;
  values: string[];
}

export function toExportRows(
  blocks: RegisterBlock[],
  blockFilter = "all",
): RegisterFlatExportRow[] {
  const output: RegisterFlatExportRow[] = [];
  for (const block of blocks) {
    if (blockFilter !== "all" && block.name !== blockFilter) continue;
    output.push({
      blockBand: true,
      block: block.name,
      isFreeHouse: false,
      values: [],
    });
    block.rows.forEach((row, index) => {
      output.push({
        blockBand: false,
        isFreeHouse: row.isFreeHouse,
        values: registerCellValues(row, index + 1),
      });
    });
  }
  return output;
}
