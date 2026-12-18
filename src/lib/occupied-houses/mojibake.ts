const MOJIBAKE_MARKERS =
  /[ÃÂâ]|á[‹‰ˆŒ-™š-Ÿ¡-¥¨-«­-¯±-µ¸-»½-¿]|[�][0-9A-Za-z%?^<>"'SOT-]/g;
const ETHIOPIC = /[\u1200-\u137F]/g;

// Windows-1252 codepoints for bytes 0x80-0x9F
const CP1252: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

function encodeCp1252(value: string): Buffer | null {
  const bytes: number[] = [];
  for (const ch of value) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 0xff) {
      bytes.push(cp);
      continue;
    }
    const mapped = CP1252[cp];
    if (mapped === undefined) return null;
    bytes.push(mapped);
  }
  return Buffer.from(bytes);
}

function score(value: string): number {
  const mojibake = (value.match(MOJIBAKE_MARKERS) ?? []).length;
  const ethiopic = (value.match(ETHIOPIC) ?? []).length;
  const replacement = (value.match(/\uFFFD/g) ?? []).length;
  const cjk = (value.match(/[\u3000-\u9FFF]/g) ?? []).length;
  return ethiopic * 4 - mojibake * 2 - replacement * 5 - cjk * 2;
}

function tryRepair(value: string): string | null {
  const bytes = encodeCp1252(value);
  if (!bytes) return null;
  try {
    const repaired = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!repaired) return null;
    return repaired;
  } catch {
    // try non-fatal
    try {
      const repaired = Buffer.from(bytes).toString("utf8");
      if (repaired.includes("\uFFFD")) return null;
      return repaired;
    } catch {
      return null;
    }
  }
}

export function repairMojibakeText<T extends string | null | undefined>(
  value: T,
): T {
  if (value == null || value === "") return value;
  if (!/[ÃÂâáìí]|�/.test(value) && !/[\u0080-\u009F]/.test(value)) {
    // also catch common Ethiopic-mojibake lead chars
    if (!/[áÁàèìíòóú]/.test(value)) return value;
  }
  const repaired = tryRepair(value);
  if (!repaired) return value;
  if (score(repaired) > score(value)) return repaired as T;
  return value;
}

export function repairMojibakeDeep<T>(value: T): T {
  if (typeof value === "string") return repairMojibakeText(value) as T;
  if (Array.isArray(value)) return value.map((v) => repairMojibakeDeep(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[k] = repairMojibakeDeep(v);
    return out as T;
  }
  return value;
}
