// Windows-1252 codepoints for bytes 0x80-0x9F (undefined bytes keep their
// Latin-1 codepoint, matching the WHATWG windows-1252 decoder).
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

// Bytes that CP1252/Latin-1 can round-trip back to UTF-8: ASCII, Latin-1,
// and the CP1252 replacements for 0x80-0x9F. U+FFFD stands for a replacement
// char produced by a previous lossy decode.
const ENCODABLE_CHAR =
  /[\u0000-\u00FF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201D\u2020-\u2026\u2030\u2039\u203A\u20AC\u2122\uFFFD]/;

// Multi-character mojibake sequences (lead byte + continuation bytes decoded
// as CP1252/Latin-1). Includes Ethiopic (E1 88-8D 80-BF -> "áˆ..." /
// "áŠ..."), punctuation (E2 80 xx -> "â€..."), and C3/C2prefixes ("Ã", "Â").
const MOJIBAKE_MARKERS =
  /[ÃÂâ][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u201D\u2020-\u2026\u2030\u2039\u203A\u20AC\u2122]|á[\u0080-\u00BF\u0152\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u2030\u2039\u203A\u20AC\u2122]|ï¿½|[\u0080-\u009F]|\uFFFD/g;

const CANDIDATE = /[ÃÂâáìíòóúÀÁÈÌÒÙï¿½]|[\u0080-\u009F]|\uFFFD/;
const ETHIOPIC = /[\u1200-\u137F]/g;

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
    return score(repaired) > score(value) ? repaired : null;
  } catch {
    return null;
  }
}

function repairEncodableRuns(value: string): string {
  let out = "";
  let run = "";
  const flush = () => {
    if (run && CANDIDATE.test(run)) {
      const repaired = tryRepair(run);
      out += repaired ?? run;
    } else {
      out += run;
    }
    run = "";
  };

  for (const ch of value) {
    if (ENCODABLE_CHAR.test(ch)) {
      run += ch;
    } else {
      flush();
      out += ch;
    }
  }
  flush();
  return out;
}

function repairOnce(value: string): string {
  const whole = tryRepair(value);
  if (whole !== null) return whole;

  // Mixed strings can contain both already-correct Ethiopic text and legacy
  // mojibake spans. Repair only the CP1252-encodable spans.
  const byRuns = repairEncodableRuns(value);
  return score(byRuns) > score(value) ? byRuns : value;
}

/**
 * Repairs UTF-8 text that was decoded as Windows-1252 / Latin-1 (including
 * repeated round-trips). Leaves clean text untouched.
 */
export function repairMojibakeText<T extends string | null | undefined>(
  value: T,
): T {
  if (value == null || value === "") return value;
  if (!CANDIDATE.test(value)) return value;

  let current: string = value;
  for (let pass = 0; pass < 4; pass += 1) {
    const next = repairOnce(current);
    if (next === current) break;
    current = next;
  }
  return current as T;
}

export function repairMojibakeDeep<T>(value: T): T {
  if (typeof value === "string") return repairMojibakeText(value) as T;
  if (Array.isArray(value)) return value.map((v) => repairMojibakeDeep(v)) as T;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[k] = repairMojibakeDeep(v);
    return out as T;
  }
  return value;
}
