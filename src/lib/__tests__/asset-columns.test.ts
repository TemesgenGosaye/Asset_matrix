import { describe, expect, it } from "vitest";
import {
  CANONICAL_ASSET_HEADERS,
  getCanonicalAssetValue,
  resolveFinanceNo,
} from "../asset-columns";

describe("canonical asset columns", () => {
  it("uses the exact canonical header order", () => {
    expect([...CANONICAL_ASSET_HEADERS]).toEqual([
      "S/N0",
      "Description",
      "Property No",
      "Dept",
      "Finance No",
      "Condition (1st)",
      "Location (1st)",
      "Review Date (1st)",
      "Condition (2nd)",
      "Location (2nd)",
      "Review Date (2nd)",
    ]);
  });

  it("resolves one Finance No from canonical, second, then first values", () => {
    expect(
      resolveFinanceNo({
        financeNo: " canonical ",
        financeNo2: "second",
        financeNo1: "first",
      }),
    ).toBe(" canonical ");
    expect(
      resolveFinanceNo({
        financeNo: "   ",
        financeNo2: "second",
        financeNo1: "first",
      }),
    ).toBe("second");
    expect(
      resolveFinanceNo({
        financeNo: null,
        financeNo2: " ",
        financeNo1: "first",
      }),
    ).toBe("first");
    expect(
      resolveFinanceNo({
        financeNo: null,
        financeNo2: null,
        financeNo1: null,
      }),
    ).toBeNull();
  });

  it("reads canonical display values from legacy-backed fields", () => {
    expect(
      getCanonicalAssetValue(
        {
          sourceDepartment: "Warehouse",
          department: { name: "Store" },
          financeNo2: "second",
          financeNo1: "first",
          condition1Status: { statustypename: "Good" },
          statusType: { statustypename: "N/F" },
        },
        "department",
      ),
    ).toBe("Warehouse");
    expect(
      getCanonicalAssetValue(
        {
          financeNo2: "second",
          financeNo1: "first",
        },
        "financeNo",
      ),
    ).toBe("second");
    expect(
      getCanonicalAssetValue(
        {
          condition1Status: { statustypename: "Good" },
          condition1: "Legacy",
        },
        "condition1",
      ),
    ).toBe("Legacy");
  });

  it("prefers raw register values over joined relations for inline edits", () => {
    expect(
      getCanonicalAssetValue(
        {
          condition1: "Scrap",
          condition1Raw: "ScrapRaw",
          condition1Status: { statustypename: "Good" },
        },
        "condition1",
      ),
    ).toBe("Scrap");
    expect(
      getCanonicalAssetValue(
        {
          location1: "Store A",
          location1Rel: { locationname: "Warehouse" },
        },
        "location1",
      ),
    ).toBe("Store A");
    expect(
      getCanonicalAssetValue(
        {
          condition2Raw: "N/F",
          statusType: { statustypename: "Good" },
        },
        "condition2",
      ),
    ).toBe("N/F");
    expect(
      getCanonicalAssetValue(
        {
          location2Raw: "Room 12",
          location: { locationname: "Warehouse" },
        },
        "location2",
      ),
    ).toBe("Room 12");
  });

  it("falls back to joined relations when raw values are blank", () => {
    expect(
      getCanonicalAssetValue(
        {
          condition1: null,
          condition1Status: { statustypename: "Good" },
        },
        "condition1",
      ),
    ).toBe("Good");
    expect(
      getCanonicalAssetValue(
        {
          location1: null,
          location1Rel: { locationname: "Warehouse" },
        },
        "location1",
      ),
    ).toBe("Warehouse");
  });
});
