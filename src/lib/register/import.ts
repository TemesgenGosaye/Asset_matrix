export type RegisterImportType = "occupied" | "free";

export const EXPECTED_REGISTER_HEADERS = [
  "ተ.ቁ",
  "የሠራተኛው ሙሉ ስም",
  "የቤት ቁጥር",
  "Location / የሰፈር ስም",
  "የሥራ ክፍል",
  "መለያ ቁጥር",
  "ወንድ",
  "ሴት",
  "ድምር",
  "በጥገኝነት የሚኖሩ ሙሉ ስም",
  "ያልተፈቀዱ ሥራዎች",
  "መግለጫ",
] as const;

const HEADER_ALIASES: ReadonlyArray<ReadonlyArray<string>> = [
  ["ተ", "serial", "no", "sr"],
  ["ሙሉ ስም", "employee", "name", "full name"],
  ["ቤት", "house"],
  ["location", "ሰፈር", "settlement"],
  ["ሥራ", "department", "dept"],
  ["መለያ", "employee id", "id", "emp"],
  ["ወንድ", "male"],
  ["ሴት", "female"],
  ["ድምር", "total"],
  ["ጥገኝ", "dependent"],
  ["ያልተፈቀ", "unauthor"],
  ["መግለጫ", "remark", "note"],
];

export function normalizeImportText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") {
    return value
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim();
  }
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object" && value && "richText" in value) {
    const rich =
      (value as { richText?: Array<{ text?: string }> }).richText ?? [];
    return rich
      .map((r) => r.text ?? "")
      .join("")
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim();
  }
  if (typeof value === "object" && value && "text" in value) {
    return String((value as { text?: string }).text ?? "")
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim();
  }
  if (typeof value === "object" && value && "result" in value) {
    return normalizeImportText((value as { result?: unknown }).result);
  }
  return String(value)
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
}

export function normalizeHeader(value: string): string {
  return normalizeImportText(value).replace(/\s+/g, " ").trim().toLowerCase();
}

export function parseFamilyCount(
  raw: string | null,
): number | null | "invalid" {
  if (raw == null) return null;
  const text = raw.trim();
  if (!text || text === "-") return null;
  if (!/^[0-9]+$/.test(text)) return "invalid";
  const n = Number(text);
  return Number.isSafeInteger(n) && n >= 0 ? n : "invalid";
}

export function isFreeRegisterRow(
  employeeName: string | null,
  remarks: string | null,
): boolean {
  const name = (employeeName ?? "").trim();
  const remark = (remarks ?? "").trim();
  return !name || name.includes("ባዶ") || remark.includes("ባዶ");
}

export function validateRegisterHeaders(headers: string[]): string[] {
  const errors: string[] = [];
  if (headers.length < 12) {
    errors.push(`Expected 12 columns, found ${headers.length}.`);
  }
  for (let i = 0; i < EXPECTED_REGISTER_HEADERS.length; i += 1) {
    const actual = normalizeHeader(headers[i] ?? "");
    if (!actual) {
      errors.push(
        `Missing header at column ${i + 1} (${EXPECTED_REGISTER_HEADERS[i]}).`,
      );
      continue;
    }
    const ok = HEADER_ALIASES[i].some((alias) =>
      actual.includes(normalizeHeader(alias)),
    );
    if (!ok) {
      errors.push(
        `Unexpected header at column ${i + 1}: "${headers[i] ?? ""}".`,
      );
    }
  }
  return errors;
}

export function duplicateHouseWarnings(
  rows: Array<{ sourceRow: number; location: string; houseNo: string | null }>,
): string[] {
  const seen = new Map<string, number[]>();
  for (const row of rows) {
    if (!row.houseNo) continue;
    const key = `${normalizeHeader(row.location)}::${normalizeHeader(row.houseNo)}`;
    const list = seen.get(key) ?? [];
    list.push(row.sourceRow);
    seen.set(key, list);
  }
  return [...seen.entries()]
    .filter(([, list]) => list.length > 1)
    .map(
      ([key, list]) =>
        `Duplicate house number within location (${key}): rows ${list.join(", ")}`,
    );
}
