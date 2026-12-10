/**
 * Property-number arithmetic for the fixed asset register.
 *
 * A Property No is treated as an opaque prefix followed by a trailing run of
 * digits — the counter. Everything before the trailing digits (prefix,
 * separators, zero padding width) is preserved verbatim, so stepping
 * `AST-0007` yields `AST-0008` and `PROP-12/3` yields `PROP-12/4`.
 *
 * This module is intentionally dependency-free so the same rules run in the
 * browser (for previews) and on the server (the authoritative derivation).
 *
 * `BigInt(...)` calls are used instead of `1n`-style literals because the app
 * compiles against a pre-ES2020 target.
 */

/** Why a property number could not be parsed or stepped. */
export type PropertyNumberReason = "missing" | "non_numeric" | "underflow";

export interface ParsedPropertyNumber {
  /** Everything before the trailing digit run (may be empty). */
  prefix: string;
  /** The trailing digit run exactly as written (preserves zero padding). */
  digits: string;
  /** The numeric value of {@link digits}. */
  number: bigint;
  /** Width of the digit run; used to pad smaller values back to size. */
  width: number;
}

export interface StepPropertyNumberResult {
  ok: boolean;
  value: string | null;
  reason?: PropertyNumberReason;
}

const BIG_ZERO = BigInt(0);
const DIGITS_AT_END = /^(.*?)(\d+)$/;

/**
 * Split a property number into its preserved prefix and trailing counter.
 * Returns `null` when the value is absent or has no trailing digit run.
 */
export function parsePropertyNumber(
  value: string | null | undefined,
): ParsedPropertyNumber | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = DIGITS_AT_END.exec(trimmed);
  if (!match) return null;
  const [, prefix, digits] = match;
  return {
    prefix,
    digits,
    number: BigInt(digits),
    width: digits.length,
  };
}

/** Rebuild a property number from its preserved prefix and a new counter. */
export function formatPropertyNumber(
  parsed: ParsedPropertyNumber,
  number: bigint,
): string {
  const negated = number < BIG_ZERO;
  const magnitude = negated ? -number : number;
  const digits = magnitude.toString().padStart(parsed.width, "0");
  return `${parsed.prefix}${negated ? "-" : ""}${digits}`;
}

/**
 * Step a property number by `delta`, preserving its prefix and zero padding.
 * Returns a structured failure instead of throwing so callers can decide
 * whether to fall back to manual entry.
 */
export function stepPropertyNumber(
  value: string | null | undefined,
  delta: number | bigint,
): StepPropertyNumberResult {
  if (typeof value !== "string" || !value.trim()) {
    return { ok: false, value: null, reason: "missing" };
  }
  const parsed = parsePropertyNumber(value);
  if (!parsed) {
    return { ok: false, value: null, reason: "non_numeric" };
  }
  const step = typeof delta === "bigint" ? delta : BigInt(delta);
  const next = parsed.number + step;
  if (next < BIG_ZERO) {
    return { ok: false, value: null, reason: "underflow" };
  }
  return { ok: true, value: formatPropertyNumber(parsed, next) };
}

/** Convenience wrapper returning just the stepped string, or `null`. */
export function tryStepPropertyNumber(
  value: string | null | undefined,
  delta: number | bigint,
): string | null {
  const result = stepPropertyNumber(value, delta);
  return result.ok ? result.value : null;
}
