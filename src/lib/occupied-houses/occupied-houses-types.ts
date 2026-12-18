export const REGISTER_FLAGS = [
  "NO_EMPID",
  "UNNAMED",
  "DUPLICATE_EMPID",
  "NO_HOUSE_NO",
  "TOTAL_MISMATCH",
] as const;

export type RegisterFlag = (typeof REGISTER_FLAGS)[number];

export type RegisterSourceType = "QUEUE" | "REGISTER_IMPORT" | "MANUAL";

export const EXPECTED_SUMMARY_COUNTS: Record<string, number> = {
  "D-House": 632,
  "C-House": 257,
  "B-House": 221,
  "G-GF-69": 210,
  "Aj-13.1": 159,
  "A house": 139,
  "Genet B House": 131,
  "E-Barack": 130,
  "Sሽቦ ግቢ ቤቶች አጠቃላይ": 120,
  "BL-1-1": 92,
  "C House": 45,
  "Genet A House": 42,
  "ብቱካን ሰፈር": 31,
  "CF-HOUSE": 24,
  "ብርቱካን ሰፈር": 18,
};

export const EXPECTED_TOTAL_ROWS = 2251;

export interface ParsedRegisterRow {
  rowIndex: number;
  rowHash: string;
  serialNo: string | null;
  occupantName: string | null;
  houseNo: string | null;
  location: string | null;
  department: string | null;
  empId: string | null;
  familyMale: number | null;
  familyFemale: number | null;
  familyTotal: number | null;
  dependents: string | null;
  unauthorizedActivity: string | null;
  remark: string | null;
  flags: RegisterFlag[];
  importRaw: Record<string, string | number | null>;
}

export interface SuggestedLocationMerge {
  variants: Array<{ location: string; count: number }>;
  suggestedCanonical: string;
  reason: string;
}

export interface ParsedRegisterWorkbook {
  sheetName: string;
  headerRowNumber: number;
  totalRows: number;
  rows: ParsedRegisterRow[];
  locationCounts: Array<{
    location: string;
    count: number;
    expectedCount: number | null;
  }>;
  flagCounts: Record<RegisterFlag, number>;
  suggestedLocationMerges: SuggestedLocationMerge[];
  problemRows: Array<{
    rowIndex: number;
    location: string | null;
    houseNo: string | null;
    occupantName: string | null;
    empId: string | null;
    flags: RegisterFlag[];
  }>;
}

export interface AllocatedHouseEntryDTO {
  id: string;
  source: RegisterSourceType;
  allocationId: string | null;
  employeeId: string | null;
  householdId: string | null;
  importBatchId: string | null;
  rowIndex: number | null;
  occupantName: string | null;
  houseNo: string | null;
  location: string | null;
  department: string | null;
  empId: string | null;
  familyMale: number | null;
  familyFemale: number | null;
  familyTotal: number | null;
  dependents: string | null;
  unauthorizedActivity: string | null;
  remark: string | null;
  flags: string[];
  importRaw: Record<string, unknown> | null;
  sharedCount: number;
  allocationStatus: string | null;
  awaitingInspection: boolean;
  canRelease: boolean;
  canAdopt: boolean;
  adoptionBlockedReason: string | null;
  canStartRelease: boolean;
  releaseBlockedReason: string | null;
  releaseEmployee: {
    id: string;
    name: string;
    employeeNumber: string;
    jobGrade: number | null;
  } | null;
  houseHid: string | null;
  houseType: string | null;
  occupancyStatus: string | null;
  decidedAt: string | null;
  updatedAt: string;
}

export interface AllocatedHousesSummaryDTO {
  totalRecords: number;
  queueRecords: number;
  registerRecords: number;
  manualRecords: number;
  locationCount: number;
  totalFamilyMembers: number;
  flaggedRows: number;
  flagCounts: Record<string, number>;
  locations: Array<{
    location: string;
    count: number;
  }>;
  lastImport: {
    id: string;
    fileName: string;
    createdAt: string;
    rowCount: number;
    status: string;
  } | null;
}
