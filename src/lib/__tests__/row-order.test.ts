import { describe, expect, it } from "vitest";
import {
  compareRowOrder,
  formatRowOrder,
  generateRowOrderBetween,
  generateRowOrderSequence,
  parseRowOrder,
  RowOrderGapError,
  ROW_ORDER_STEP,
  rowOrderForIndex,
} from "../row-order";

describe("row order", () => {
  it("round-trips decimal strings through scaled bigints", () => {
    const value = "1234.500000000000000000";
    expect(formatRowOrder(parseRowOrder(value)!)).toBe(value);
    expect(parseRowOrder("1")! * 10n).toBe(parseRowOrder("10")!);
    expect(parseRowOrder(null)).toBeNull();
  });

  it("generates a value strictly between two neighbours", () => {
    const between = generateRowOrderBetween(
      "1.000000000000000000",
      "2.000000000000000000",
    );
    expect(compareRowOrder(between, "1")).toBe(1);
    expect(compareRowOrder(between, "2")).toBe(-1);
  });

  it("appends after the last row and prepends before the first", () => {
    const appended = generateRowOrderBetween("5.000000000000000000", null);
    expect(compareRowOrder(appended, "5")).toBe(1);

    const prepended = generateRowOrderBetween(null, "5.000000000000000000");
    expect(compareRowOrder(prepended, "5")).toBe(-1);
    expect(compareRowOrder(prepended, null)).toBe(-1);
  });

  it("produces a default seed for an empty sheet", () => {
    expect(
      compareRowOrder(generateRowOrderBetween(null, null), null),
    ).toBeLessThan(0);
  });

  it("keeps ordering stable across many random insertions", () => {
    let sheet: string[] = [
      rowOrderForIndex(0),
      rowOrderForIndex(1),
      rowOrderForIndex(2),
    ];

    for (let i = 0; i < 150; i += 1) {
      const at = Math.floor(Math.random() * (sheet.length + 1));
      const previous = at === 0 ? null : sheet[at - 1];
      const next = at === sheet.length ? null : sheet[at];
      let value: string;
      try {
        value = generateRowOrderBetween(previous, next);
      } catch (error) {
        if (error instanceof RowOrderGapError) {
          // Simulate a local rebalance, then retry.
          sheet = sheet.map((_, index) => rowOrderForIndex(index));
          value = generateRowOrderBetween(
            at === 0 ? null : sheet[at - 1],
            at === sheet.length ? null : sheet[at],
          );
        } else {
          throw error;
        }
      }
      sheet.splice(at, 0, value);

      for (let j = 1; j < sheet.length; j += 1) {
        expect(compareRowOrder(sheet[j - 1], sheet[j])).toBe(-1);
      }
    }

    expect(sheet.length).toBe(153);
  });

  it("raises a gap error when neighbours are adjacent at scale", () => {
    expect(() =>
      generateRowOrderBetween("1.000000000000000000", "1.000000000000000001"),
    ).toThrow(RowOrderGapError);
  });

  it("spaces rebalanced indices by the step constant", () => {
    expect(parseRowOrder(rowOrderForIndex(0))).toBe(ROW_ORDER_STEP);
    expect(compareRowOrder(rowOrderForIndex(0), rowOrderForIndex(1))).toBe(-1);
  });

  it("generates a strictly increasing block between two neighbours", () => {
    const block = generateRowOrderSequence("1.000000000000000000", null, 5);
    expect(block).toHaveLength(5);
    let previous = "1.000000000000000000";
    for (const value of block) {
      expect(compareRowOrder(previous, value)).toBe(-1);
      previous = value;
    }
  });

  it("keeps a block strictly inside a bounded gap", () => {
    const block = generateRowOrderSequence(
      "1.000000000000000000",
      "2.000000000000000000",
      10,
    );
    for (const value of block) {
      expect(compareRowOrder("1", value)).toBe(-1);
      expect(compareRowOrder(value, "2")).toBe(-1);
    }
    expect(block).toHaveLength(10);
  });
});
