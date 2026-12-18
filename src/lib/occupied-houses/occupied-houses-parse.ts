import crypto from "node:crypto";
import ExcelJS from "exceljs";
import { repairMojibakeText } from "./mojibake";
import {
  EXPECTED_SUMMARY_COUNTS,
  REGISTER_FLAGS,
  type ParsedRegisterRow,
  type ParsedRegisterWorkbook,
  type RegisterFlag,
  type SuggestedLocationMerge,
} from "./occupied-houses-types";

const DITTO_REGEX = /^[›»>"〃''\s]+$/;

export function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  let raw: string;
  if (typeof value === "string") {
    raw = value;
  } else if (typeof value === "number" || typeof value === "boolean") {
    raw = String(value);
  } else if (value instanceof Date) {
    raw = value.toISOString().slice(0, 10);
  } else if (typeof value === "object") {
    const obj = value as {
      richText?: Array<{ text?: string }>;
      text?: string;
      result?: unknown;
    };
    if (Array.isArray(obj.richText)) {
      raw = obj.richText.map((r) => r.text ?? "").join("");
    } else if (typeof obj.text === "string") {
      raw = obj.text;
    } else if ("result" in obj) {
      return cleanText(obj.result);
    } else {
      raw = String(value);
    }
  } else {
    raw = String(value);
  }

  const repaired = (repairMojibakeText(raw) ?? raw) as string;
  const normalized = repaired
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return null;
  if (/^[-–—]+$/.test(normalized)) return null;
  return normalized;
}

export function extractCellString(cell: ExcelJS.Cell): string | null {
  // Prefer cell.text for string/number cells so leading zeros & formatting are preserved
  const val = cell.value;
  if (val === null || val === undefined) return null;

  if (typeof val === "object" && val !== null) {
    if ("richText" in val || "result" in val || "text" in val) {
      return cleanText(val);
    }
  }

  // If ExcelJS provides cell.text (formatted string), use it for numbers/strings
  const textVal = typeof cell.text === "string" ? cell.text : null;
  if (textVal !== null && textVal.trim() !== "") {
    return cleanText(textVal);
  }
  return cleanText(val);
}

export function isDittoMark(value: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return DITTO_REGEX.test(trimmed);
}

export function parseNullableInt(cell: ExcelJS.Cell): number | null {
  const val = cell.value;
  if (val === null || val === undefined) return null;

  if (typeof val === "number") {
    if (!Number.isFinite(val)) return null;
    const rounded = Math.trunc(val);
    return rounded >= 0 ? rounded : null;
  }

  if (typeof val === "object" && val !== null && "result" in val) {
    const res = (val as { result?: unknown }).result;
    if (typeof res === "number" && Number.isFinite(res)) {
      const rounded = Math.trunc(res);
      return rounded >= 0 ? rounded : null;
    }
  }

  const text = extractCellString(cell);
  if (text === null) return null;
  const digits = text.replace(/,/g, "").trim();
  if (!/^\d+$/.test(digits)) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function detectHeaderRow(sheet: ExcelJS.Worksheet): number {
  const maxScan = Math.min(sheet.rowCount, 10);
  for (let r = 1; r <= maxScan; r += 1) {
    const row = sheet.getRow(r);
    const cells: string[] = [];
    for (let c = 1; c <= 12; c += 1) {
      const text = extractCellString(row.getCell(c)) ?? "";
      cells.push(text.toLowerCase());
    }
    const joined = cells.join(" ");
    const hasSerial = cells[0]?.includes("ተ.ቁ") || cells[0]?.includes("no");
    const hasName =
      joined.includes("ሙሉ ስም") || joined.includes("employee full name");
    const hasHouse = joined.includes("የቤት ቁጥር") || joined.includes("house");
    const hasLocation = joined.includes("location") || joined.includes("ሰፈር");
    if ((hasSerial && hasName) || (hasHouse && hasLocation)) {
      return r;
    }
  }
  // Default per MSF_Occupied_Houses_FINAL.xlsx spec: row 2
  return 2;
}

export function computeRowHash(input: {
  location: string | null;
  houseNo: string | null;
  occupantName: string | null;
  empId: string | null;
  rowIndex: number;
}): string {
  const payload = [
    input.location ?? "",
    input.houseNo ?? "",
    input.occupantName ?? "",
    input.empId ?? "",
    String(input.rowIndex),
  ].join("|");
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

function normalizeLocationKey(loc: string): string {
  // Strip stray leading ASCII letter before Ethiopic, remove spaces/hyphens/punctuation
  return loc
    .replace(/^[A-Za-z](?=[\u1200-\u137F])/, "")
    .replace(/[\s\-_.]+/g, "")
    .toLowerCase();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = dp[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

export function detectSuggestedLocationMerges(
  countsMap: Map<string, number>,
): SuggestedLocationMerge[] {
  const entries = [...countsMap.entries()].map(([location, count]) => ({
    location,
    count,
    key: normalizeLocationKey(location),
  }));

  const visited = new Set<string>();
  const merges: SuggestedLocationMerge[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const base = entries[i]!;
    if (visited.has(base.location)) continue;

    const group = [base];
    let reason = "Spelling / punctuation variant";

    for (let j = i + 1; j < entries.length; j += 1) {
      const cand = entries[j]!;
      if (visited.has(cand.location)) continue;

      if (base.key === cand.key) {
        group.push(cand);
        reason = "Case, space, or hyphen variant";
      } else if (
        base.key.length >= 4 &&
        cand.key.length >= 4 &&
        levenshtein(base.key, cand.key) <= 2
      ) {
        group.push(cand);
        reason = "Near-identical spelling (possible typo)";
      }
    }

    if (group.length > 1) {
      for (const item of group) visited.add(item.location);
      const sorted = [...group].sort((a, b) => b.count - a.count);
      merges.push({
        variants: sorted.map(({ location, count }) => ({ location, count })),
        suggestedCanonical: sorted[0]!.location,
        reason,
      });
    }
  }

  return merges;
}

export async function parseOccupiedHousesWorkbook(
  input: Buffer | ArrayBuffer | Uint8Array,
): Promise<ParsedRegisterWorkbook> {
  const workbook = new ExcelJS.Workbook();
  const buffer = Buffer.isBuffer(input)
    ? input
    : Buffer.from(input instanceof Uint8Array ? input : new Uint8Array(input));
  await workbook.xlsx.load(
    buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
  );

  const sheet =
    workbook.getWorksheet("Occupied_Houses") ??
    workbook.worksheets.find(
      (ws) => ws.name.trim().toLowerCase() === "occupied_houses",
    );

  if (!sheet) {
    const names = workbook.worksheets.map((ws) => ws.name).join(", ");
    throw new Error(
      `Worksheet "Occupied_Houses" not found. Available sheets: ${names || "(none)"}`,
    );
  }

  const headerRowNumber = detectHeaderRow(sheet);
  const startRow = headerRowNumber + 1;

  const rows: ParsedRegisterRow[] = [];
  const lastDeptByLocation = new Map<string, string>();
  const empIdOccurrences = new Map<string, number>();

  for (let r = startRow; r <= sheet.rowCount; r += 1) {
    const excelRow = sheet.getRow(r);

    const rawSerial = extractCellString(excelRow.getCell(1));
    const rawName = extractCellString(excelRow.getCell(2));
    const rawHouseNo = extractCellString(excelRow.getCell(3));
    const rawLocation = extractCellString(excelRow.getCell(4));
    const rawDept = extractCellString(excelRow.getCell(5));
    const rawEmpId = extractCellString(excelRow.getCell(6));
    const rawMaleStr = extractCellString(excelRow.getCell(7));
    const rawFemaleStr = extractCellString(excelRow.getCell(8));
    const rawTotalStr = extractCellString(excelRow.getCell(9));
    const rawDependents = extractCellString(excelRow.getCell(10));
    const rawUnauthorized = extractCellString(excelRow.getCell(11));
    const rawRemark = extractCellString(excelRow.getCell(12));

    // Skip completely empty rows
    const hasAnyValue = [
      rawSerial,
      rawName,
      rawHouseNo,
      rawLocation,
      rawDept,
      rawEmpId,
      rawMaleStr,
      rawFemaleStr,
      rawTotalStr,
      rawDependents,
      rawUnauthorized,
      rawRemark,
    ].some((v) => v !== null);
    if (!hasAnyValue) continue;

    // Skip accidental summary/total footer rows if present
    if (
      rawSerial?.toLowerCase() === "total" ||
      rawLocation?.toLowerCase() === "total"
    ) {
      continue;
    }

    const flags: RegisterFlag[] = [];
    const location = rawLocation;
    const houseNo = rawHouseNo;

    let occupantName: string | null = rawName;
    if (isDittoMark(rawName) || rawName === null) {
      occupantName = null;
      flags.push("UNNAMED");
    }

    let department: string | null = rawDept;
    if (isDittoMark(rawDept)) {
      const locKey = location ?? "__NONE__";
      department = lastDeptByLocation.get(locKey) ?? null;
    } else if (rawDept !== null) {
      const locKey = location ?? "__NONE__";
      lastDeptByLocation.set(locKey, rawDept);
    }

    const empId = rawEmpId && !isDittoMark(rawEmpId) ? rawEmpId : null;
    if (empId === null) {
      flags.push("NO_EMPID");
    } else {
      empIdOccurrences.set(empId, (empIdOccurrences.get(empId) ?? 0) + 1);
    }

    if (houseNo === null) {
      flags.push("NO_HOUSE_NO");
    }

    const familyMale = parseNullableInt(excelRow.getCell(7));
    const familyFemale = parseNullableInt(excelRow.getCell(8));
    const familyTotal = parseNullableInt(excelRow.getCell(9));

    if (
      familyTotal !== null &&
      (familyMale !== null || familyFemale !== null) &&
      familyTotal !== (familyMale ?? 0) + (familyFemale ?? 0)
    ) {
      flags.push("TOTAL_MISMATCH");
    }

    const rowHash = computeRowHash({
      location,
      houseNo,
      occupantName,
      empId,
      rowIndex: r,
    });

    rows.push({
      rowIndex: r,
      rowHash,
      serialNo: rawSerial,
      occupantName,
      houseNo,
      location,
      department,
      empId,
      familyMale,
      familyFemale,
      familyTotal,
      dependents: rawDependents,
      unauthorizedActivity: rawUnauthorized,
      remark: rawRemark,
      flags,
      importRaw: {
        serialNo: rawSerial,
        occupantName: rawName,
        houseNo: rawHouseNo,
        location: rawLocation,
        department: rawDept,
        empId: rawEmpId,
        familyMale: rawMaleStr,
        familyFemale: rawFemaleStr,
        familyTotal: rawTotalStr,
        dependents: rawDependents,
        unauthorizedActivity: rawUnauthorized,
        remark: rawRemark,
      },
    });
  }

  // Second pass: mark DUPLICATE_EMPID and compute counts
  const locationCountsMap = new Map<string, number>();
  const flagCounts: Record<RegisterFlag, number> = {
    NO_EMPID: 0,
    UNNAMED: 0,
    DUPLICATE_EMPID: 0,
    NO_HOUSE_NO: 0,
    TOTAL_MISMATCH: 0,
  };
  const problemRows: ParsedRegisterWorkbook["problemRows"] = [];

  for (const row of rows) {
    if (row.empId !== null && (empIdOccurrences.get(row.empId) ?? 0) > 1) {
      if (!row.flags.includes("DUPLICATE_EMPID")) {
        row.flags.push("DUPLICATE_EMPID");
      }
    }

    for (const f of REGISTER_FLAGS) {
      if (row.flags.includes(f)) {
        flagCounts[f] += 1;
      }
    }

    const locKey = row.location ?? "(Blank)";
    locationCountsMap.set(locKey, (locationCountsMap.get(locKey) ?? 0) + 1);

    if (row.flags.length > 0 && problemRows.length < 20) {
      problemRows.push({
        rowIndex: row.rowIndex,
        location: row.location,
        houseNo: row.houseNo,
        occupantName: row.occupantName,
        empId: row.empId,
        flags: [...row.flags],
      });
    }
  }

  const locationCounts = [...locationCountsMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([location, count]) => ({
      location,
      count,
      expectedCount: EXPECTED_SUMMARY_COUNTS[location] ?? null,
    }));

  const suggestedLocationMerges =
    detectSuggestedLocationMerges(locationCountsMap);

  return {
    sheetName: sheet.name,
    headerRowNumber,
    totalRows: rows.length,
    rows,
    locationCounts,
    flagCounts,
    suggestedLocationMerges,
    problemRows,
  };
}
