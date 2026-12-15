import { describe, expect, it } from "vitest";
import {
  duplicateHouseWarnings,
  isFreeRegisterRow,
  normalizeImportText,
  parseFamilyCount,
  validateRegisterHeaders,
} from "../import";

const H = [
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
];

describe("register import helpers", () => {
  it("validates expected 12 headers", () => {
    expect(validateRegisterHeaders(H)).toEqual([]);
  });

  it("rejects wrong headers", () => {
    expect(validateRegisterHeaders(["A", "B", "C"]).length).toBeGreaterThan(0);
  });

  it("preserves raw markers and sanitizes control chars", () => {
    expect(normalizeImportText("  -  ")).toBe("-");
    expect(normalizeImportText("››")).toBe("››");
    expect(normalizeImportText("A\u0000B")).toBe("AB");
  });

  it("parses counts but keeps non-integers invalid", () => {
    expect(parseFamilyCount("-")).toBeNull();
    expect(parseFamilyCount("")).toBeNull();
    expect(parseFamilyCount("12")).toBe(12);
    expect(parseFamilyCount("0012")).toBe(12);
    expect(parseFamilyCount("1.2")).toBe("invalid");
  });

  it("detects free rows", () => {
    expect(isFreeRegisterRow(null, null)).toBe(true);
    expect(isFreeRegisterRow("ባዶ ቤት", null)).toBe(true);
    expect(isFreeRegisterRow("Abebe", null)).toBe(false);
  });

  it("warns on duplicate house numbers within a location but keeps both", () => {
    expect(
      duplicateHouseWarnings([
        { sourceRow: 3, location: "A house", houseNo: "A-69" },
        { sourceRow: 4, location: "A house", houseNo: "A-69" },
        { sourceRow: 5, location: "B house", houseNo: "A-69" },
      ]),
    ).toHaveLength(1);
  });
});
