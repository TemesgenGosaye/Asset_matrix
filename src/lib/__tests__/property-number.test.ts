import { describe, expect, it } from "vitest";
import {
  formatPropertyNumber,
  parsePropertyNumber,
  stepPropertyNumber,
  tryStepPropertyNumber,
} from "../property-number";

describe("property numbers", () => {
  it("parses the trailing digit run and preserves the prefix", () => {
    const parsed = parsePropertyNumber("AST-0007");
    expect(parsed?.prefix).toBe("AST-");
    expect(parsed?.number).toBe(BigInt(7));
    expect(parsed?.width).toBe(4);
  });

  it("treats the digits after the last separator as the counter", () => {
    const parsed = parsePropertyNumber("PROP-12/3");
    expect(parsed?.prefix).toBe("PROP-12/");
    expect(parsed?.number).toBe(BigInt(3));
    expect(parsed?.width).toBe(1);
  });

  it("returns null for blank or non-numeric values", () => {
    expect(parsePropertyNumber("")).toBeNull();
    expect(parsePropertyNumber("   ")).toBeNull();
    expect(parsePropertyNumber(null)).toBeNull();
    expect(parsePropertyNumber("ABC")).toBeNull();
    expect(parsePropertyNumber("ABC-")).toBeNull();
    expect(parsePropertyNumber("12-X")).toBeNull();
  });

  it("steps up and down preserving zero padding", () => {
    expect(stepPropertyNumber("AST-0007", 1)).toMatchObject({
      ok: true,
      value: "AST-0008",
    });
    expect(stepPropertyNumber("AST-0007", -1)).toMatchObject({
      ok: true,
      value: "AST-0006",
    });
    expect(stepPropertyNumber("PROP-12/3", 1)).toMatchObject({
      ok: true,
      value: "PROP-12/4",
    });
    expect(stepPropertyNumber("0009", 1)).toMatchObject({
      ok: true,
      value: "0010",
    });
  });

  it("grows past the padded width instead of truncating", () => {
    expect(tryStepPropertyNumber("A-99", 1)).toBe("A-100");
    expect(tryStepPropertyNumber("A-9", 2)).toBe("A-11");
  });

  it("reports the reason a value cannot be stepped", () => {
    expect(stepPropertyNumber("", 1)).toMatchObject({
      ok: false,
      reason: "missing",
    });
    expect(stepPropertyNumber("ABC", 1)).toMatchObject({
      ok: false,
      reason: "non_numeric",
    });
    expect(stepPropertyNumber("A-0", -1)).toMatchObject({
      ok: false,
      reason: "underflow",
    });
  });

  it("round-trips through format and parse", () => {
    const parsed = parsePropertyNumber("BLD/00042");
    expect(parsed).not.toBeNull();
    expect(formatPropertyNumber(parsed!, parsed!.number)).toBe("BLD/00042");
  });
});
