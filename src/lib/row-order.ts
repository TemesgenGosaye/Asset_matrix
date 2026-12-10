/**
 * Numeric fractional ordering for the asset register sheet.
 *
 * We store `asset.rowOrder` as a NUMERIC(38, 18). To insert a row between two
 * neighbours we only need to write the midpoint of their order values, so a
 * single row is ever written. When the gap between two neighbours becomes too
 * small to represent at the column's scale we surface {@link RowOrderGapError}
 * so the caller can rebalance just the affected sheet.
 */

/** Number of fractional digits stored in the database column. */
export const ROW_ORDER_SCALE = 18;

const BIG_ZERO = BigInt(0);
const BIG_ONE = BigInt(1);
const BIG_TWO = BigInt(2);
const SCALE_FACTOR = BigInt(`1${"0".repeat(ROW_ORDER_SCALE)}`);

/** Spacing (in whole units) used when appending or rebalancing. */
export const ROW_ORDER_STEP = BigInt(1024) * SCALE_FACTOR;

/** Value used for the very first row of an empty sheet. */
export const ROW_ORDER_DEFAULT = ROW_ORDER_STEP;

/** Raised when two neighbours are too close to produce a distinct midpoint. */
export class RowOrderGapError extends Error {
  constructor(
    readonly previous: string | null,
    readonly next: string | null,
  ) {
    super(
      `No representable row order between "${previous ?? "start"}" and "${next ?? "end"}"; rebalance required.`,
    );
    this.name = "RowOrderGapError";
  }
}

/** Parse a stored numeric order value into a scaled BigInt. */
export function parseRowOrder(
  value: string | number | bigint | null | undefined,
): bigint | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "bigint") return value * SCALE_FACTOR;
  const raw = typeof value === "number" ? value.toString() : value.trim();
  if (raw === "") return null;

  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;

  const [intPartRaw, fracPartRaw = ""] = unsigned.split(".");
  const intPart = intPartRaw === "" ? "0" : intPartRaw;
  if (!/^\d+$/.test(intPart) || !/^\d*$/.test(fracPartRaw)) {
    throw new Error(`Invalid row order value: ${value}`);
  }

  const fracPart = (fracPartRaw + "0".repeat(ROW_ORDER_SCALE)).slice(
    0,
    ROW_ORDER_SCALE,
  );
  const scaled = BigInt(intPart) * SCALE_FACTOR + BigInt(fracPart);
  return negative ? -scaled : scaled;
}

/** Format a scaled BigInt back into a fixed-scale decimal string. */
export function formatRowOrder(scaled: bigint): string {
  const negative = scaled < BIG_ZERO;
  const abs = negative ? -scaled : scaled;
  const intPart = abs / SCALE_FACTOR;
  const fracPart = (abs % SCALE_FACTOR)
    .toString()
    .padStart(ROW_ORDER_SCALE, "0");
  return `${negative ? "-" : ""}${intPart}.${fracPart}`;
}

/**
 * Return an order value strictly between `previous` and `next`.
 *
 * Pass `null` for an open end (start or end of the sheet). Throws
 * {@link RowOrderGapError} when the neighbours are adjacent at column scale.
 */
export function generateRowOrderBetween(
  previous: string | null | undefined,
  next: string | null | undefined,
): string {
  const a = parseRowOrder(previous);
  const b = parseRowOrder(next);

  if (a === null && b === null) {
    return formatRowOrder(ROW_ORDER_DEFAULT);
  }

  if (a === null) {
    // Insert before the first row; split the space between zero and `b`.
    const candidate = (b as bigint) / BIG_TWO;
    if (candidate <= BIG_ZERO) {
      throw new RowOrderGapError(previous ?? null, next ?? null);
    }
    return formatRowOrder(candidate);
  }

  if (b === null) {
    // Append after the last row with a wide, predictable gap.
    return formatRowOrder(a + ROW_ORDER_STEP);
  }

  if (b <= a) {
    throw new Error(`Row order is not increasing (${previous} >= ${next}).`);
  }

  const gap = b - a;
  if (gap <= BIG_ONE) {
    throw new RowOrderGapError(previous ?? null, next ?? null);
  }

  return formatRowOrder(a + gap / BIG_TWO);
}

/**
 * Generate `count` increasing order values strictly between `previous` and
 * `next`. Each value is placed after the one before it, so the returned list
 * is already sorted and fits in the opening between the two neighbours.
 *
 * Throws {@link RowOrderGapError} if the space is exhausted before `count`
 * values have been produced; callers should rebalance and retry.
 */
export function generateRowOrderSequence(
  previous: string | null | undefined,
  next: string | null | undefined,
  count: number,
): string[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(
      `generateRowOrderSequence expects a non-negative integer, received ${count}`,
    );
  }
  const sequence: string[] = [];
  let cursor = previous ?? null;
  for (let index = 0; index < count; index += 1) {
    const value = generateRowOrderBetween(cursor, next);
    sequence.push(value);
    cursor = value;
  }
  return sequence;
}

/** Spaced order value for the nth (0-based) position; used when rebalancing. */
export function rowOrderForIndex(index: number): string {
  if (!Number.isInteger(index) || index < 0) {
    throw new Error(
      `rowOrderForIndex expects a non-negative integer, received ${index}`,
    );
  }
  return formatRowOrder(BigInt(index + 1) * ROW_ORDER_STEP);
}

/** Numeric comparison helper for sorting in memory. */
export function compareRowOrder(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const pa = parseRowOrder(a);
  const pb = parseRowOrder(b);
  if (pa === null && pb === null) return 0;
  if (pa === null) return 1;
  if (pb === null) return -1;
  if (pa < pb) return -1;
  if (pa > pb) return 1;
  return 0;
}
