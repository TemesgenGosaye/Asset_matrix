import { describe, expect, it } from "vitest";
import {
  displayNumeric,
  displayText,
  groupRows,
  hasFamilyTotalMismatch,
  matchesRegisterFilters,
  registerCellValues,
  summarizeRows,
  toExportRows,
  type RegisterRow,
} from "../format";

function row(overrides: Partial<RegisterRow> = {}): RegisterRow {
  return {
    rowKey: "allocation:1",
    allocationId: "a1",
    householdId: "h1",
    block: "Block 01",
    blockSortOrder: 1,
    isFreeHouse: false,
    awaitingInspection: false,
    houseNumber: "A-01",
    employeeName: "Abebe Kebede",
    department: "Finance",
    employeeNumber: "000123",
    familyMale: { kind: "number", value: 2, stored: 2 },
    familyFemale: { kind: "number", value: 3, stored: 3 },
    familyTotal: { kind: "number", value: 5, stored: 5 },
    dependentsText: { kind: "text", value: "Child A", stored: "Child A" },
    unauthorizedActivities: { kind: "text", value: null, stored: null },
    remarks: { kind: "text", value: "OK", stored: "OK" },
    ...overrides,
  };
}

describe("register format", () => {
  it("renders null numeric/text as dash but preserves stored values", () => {
    expect(displayNumeric(null)).toBe("-");
    expect(displayNumeric(0)).toBe("0");
    expect(displayText(null)).toBe("-");
    expect(displayText("")).toBe("-");
    expect(displayText("?? ??")).toBe("?? ??");
  });

  it("flags total mismatch only as a warning condition", () => {
    expect(hasFamilyTotalMismatch(2, 3, 5)).toBe(false);
    expect(hasFamilyTotalMismatch(2, 3, 6)).toBe(true);
    expect(hasFamilyTotalMismatch(null, 3, 6)).toBe(false);
  });

  it("keeps leading-zero employee IDs and row values in export order", () => {
    const values = registerCellValues(row(), 7);
    expect(values[0]).toBe("7");
    expect(values[4]).toBe("000123");
    expect(values).toHaveLength(11);
  });

  it("filters by search/block/occupancy/dependents/unauthorised", () => {
    const occupied = row();
    const free = row({
      rowKey: "house:h2",
      allocationId: null,
      isFreeHouse: true,
      employeeName: "",
      employeeNumber: "",
      department: "",
      houseNumber: "A-02",
      dependentsText: { kind: "text", value: null, stored: null },
      remarks: {
        kind: "text",
        value: "?? ?? / Free house",
        stored: "?? ?? / Free house",
      },
    });
    expect(matchesRegisterFilters(occupied, { search: "000123" })).toBe(true);
    expect(matchesRegisterFilters(occupied, { search: "finance" })).toBe(true);
    expect(matchesRegisterFilters(occupied, { occupancy: "free" })).toBe(false);
    expect(matchesRegisterFilters(free, { occupancy: "free" })).toBe(true);
    expect(matchesRegisterFilters(occupied, { hasDependents: true })).toBe(
      true,
    );
    expect(matchesRegisterFilters(free, { hasDependents: true })).toBe(false);
    expect(
      matchesRegisterFilters(occupied, { hasUnauthorisedActivity: true }),
    ).toBe(false);
  });

  it("groups by block with numeric house ordering and summarizes totals", () => {
    const rows = [
      row({
        rowKey: "a",
        householdId: "h-a",
        block: "Block 02",
        blockSortOrder: 2,
        houseNumber: "A-10",
      }),
      row({
        rowKey: "b",
        householdId: "h-b",
        block: "Block 01",
        blockSortOrder: 1,
        houseNumber: "A-2",
      }),
      row({
        rowKey: "c",
        householdId: "h-c",
        block: "Block 01",
        blockSortOrder: 1,
        houseNumber: "A-1",
        isFreeHouse: true,
        familyTotal: { kind: "number", value: null, stored: null },
      }),
    ];
    const blocks = groupRows(rows);
    expect(blocks.map((b) => b.name)).toEqual(["Block 01", "Block 02"]);
    expect(blocks[0].rows.map((r) => r.houseNumber)).toEqual(["A-1", "A-2"]);
    const summary = summarizeRows(rows);
    expect(summary.totalHouses).toBe(3);
    expect(summary.occupied).toBe(2);
    expect(summary.free).toBe(1);
    expect(summary.totalFamilyMembers).toBe(10);
  });

  it("builds export rows with block bands and per-block numbering", () => {
    const rows = toExportRows(
      groupRows([
        row({
          rowKey: "b1",
          block: "Block 01",
          blockSortOrder: 1,
          houseNumber: "A-1",
        }),
        row({
          rowKey: "b2",
          block: "Block 01",
          blockSortOrder: 1,
          houseNumber: "A-2",
        }),
        row({
          rowKey: "b3",
          block: "Block 02",
          blockSortOrder: 2,
          houseNumber: "B-1",
        }),
      ]),
    );
    expect(rows[0]).toMatchObject({ blockBand: true, block: "Block 01" });
    expect(rows[1].values[0]).toBe("1");
    expect(rows[2].values[0]).toBe("2");
    expect(rows[3]).toMatchObject({ blockBand: true, block: "Block 02" });
    expect(rows[4].values[0]).toBe("1");
  });
});
