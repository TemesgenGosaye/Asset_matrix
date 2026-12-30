import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseOccupiedHousesWorkbook } from "../occupied-houses-parse";
import { buildOccupiedHousesWorkbookBuffer } from "../occupied-houses-export";
import type { AllocatedHouseEntryDTO } from "../occupied-houses-types";

async function buildSampleWorkbookBuffer(
  rows: Array<Array<string | number | null>>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Occupied_Houses");
  ws.mergeCells("G1:I1");
  ws.getCell("G1").value = "ህጋዊ የቤተሰብ ብዛት";
  ws.getRow(2).values = [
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
  rows.forEach((r, idx) => {
    const row = ws.getRow(idx + 3);
    r.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      if (cIdx === 5 && typeof val === "string") {
        cell.numFmt = "@";
      }
      cell.value = val;
    });
  });
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

describe("parseOccupiedHousesWorkbook", () => {
  it("normalizes '-', resolves department dittos per location, preserves leading-zero empId, and generates flags", async () => {
    const buffer = await buildSampleWorkbookBuffer([
      [
        1,
        "አበበ ከበደ",
        "D-01",
        "D-House",
        "ፋብሪካ ኦፕሬሽን",
        "00872",
        2,
        3,
        5,
        "-",
        "-",
        "-",
      ],
      [
        2,
        "››",
        "D-02",
        "D-House",
        "››   ››",
        "-",
        "-",
        1,
        3,
        "ልጅ",
        "-",
        "ጡረተኛ",
      ],
      [3, "መከላከያ", null, "C-House", "››", "00872", 0, 0, 0, "-", "ሱቅ", "-"],
      [
        4,
        "አለሙ ታደሰ",
        "C-02",
        "C House",
        "ግብርና",
        "01234",
        1,
        1,
        2,
        "-",
        "-",
        "-",
      ],
    ]);

    const parsed = await parseOccupiedHousesWorkbook(buffer);

    expect(parsed.sheetName).toBe("Occupied_Houses");
    expect(parsed.headerRowNumber).toBe(2);
    expect(parsed.totalRows).toBe(4);

    // Row 1: leading-zero empId, "-" -> null
    const r1 = parsed.rows[0]!;
    expect(r1.empId).toBe("00872");
    expect(r1.dependents).toBeNull();
    expect(r1.unauthorizedActivity).toBeNull();
    expect(r1.remark).toBeNull();
    expect(r1.flags).toContain("DUPLICATE_EMPID");

    // Row 2: name ditto -> null + UNNAMED, dept ditto -> resolved from D-House, empId "-" -> null + NO_EMPID, total 3 != 0+1 -> TOTAL_MISMATCH
    const r2 = parsed.rows[1]!;
    expect(r2.occupantName).toBeNull();
    expect(r2.department).toBe("ፋብሪካ ኦፕሬሽን");
    expect(r2.importRaw.department).toBe("›› ››");
    expect(r2.empId).toBeNull();
    expect(r2.familyMale).toBeNull();
    expect(r2.familyFemale).toBe(1);
    expect(r2.familyTotal).toBe(3);
    expect(r2.flags).toEqual(
      expect.arrayContaining(["UNNAMED", "NO_EMPID", "TOTAL_MISMATCH"]),
    );

    // Row 3: dept ditto in C-House has no previous dept in C-House -> null; missing houseNo -> NO_HOUSE_NO
    const r3 = parsed.rows[2]!;
    expect(r3.department).toBeNull();
    expect(r3.houseNo).toBeNull();
    expect(r3.flags).toEqual(
      expect.arrayContaining(["NO_HOUSE_NO", "DUPLICATE_EMPID"]),
    );

    // Suggested location merge for C-House vs C House
    expect(parsed.suggestedLocationMerges.length).toBe(1);
    expect(
      parsed.suggestedLocationMerges[0]!.variants.map((v) => v.location),
    ).toEqual(expect.arrayContaining(["C-House", "C House"]));
  });

  it("round-trips through buildOccupiedHousesWorkbookBuffer with zero errors", async () => {
    const entries: AllocatedHouseEntryDTO[] = [
      {
        id: "1",
        source: "REGISTER_IMPORT",
        allocationId: null,
        employeeId: null,
        householdId: null,
        importBatchId: null,
        rowIndex: 3,
        occupantName: "አበበ ከበደ",
        houseNo: "D-01",
        location: "D-House",
        department: "ፋብሪካ",
        empId: "00045",
        familyMale: null,
        familyFemale: 2,
        familyTotal: 4,
        dependents: "2 ልጆች",
        unauthorizedActivity: null,
        remark: "ጡረተኛ",
        flags: ["TOTAL_MISMATCH"],
        importRaw: null,
        sharedCount: 1,
        allocationStatus: null,
        awaitingInspection: false,
        canRelease: false,
        canAdopt: false,
        adoptionBlockedReason: null,
        canStartRelease: false,
        releaseBlockedReason: null,
        releaseEmployee: null,
        houseHid: null,
        houseType: null,
        occupancyStatus: null,
        decidedAt: null,
        updatedAt: new Date().toISOString(),
      },
    ];

    const exportedBuffer = await buildOccupiedHousesWorkbookBuffer(entries);
    const reimported = await parseOccupiedHousesWorkbook(exportedBuffer);

    expect(reimported.totalRows).toBe(1);
    expect(reimported.rows[0]!.empId).toBe("00045");
    expect(reimported.rows[0]!.familyMale).toBeNull();
    expect(reimported.rows[0]!.familyFemale).toBe(2);
    expect(reimported.rows[0]!.familyTotal).toBe(4);
    expect(reimported.rows[0]!.remark).toBe("ጡረተኛ");
  });

  it("repairs CP1252-mojibake cells in imported register workbooks", async () => {
    const cp1252 = (value: string) =>
      new TextDecoder("windows-1252").decode(Buffer.from(value, "utf8"));
    const buffer = await buildSampleWorkbookBuffer([
      [
        1,
        cp1252("አበበ ከበደ"),
        "D-01",
        "D-House",
        cp1252("ፋብሪካ ኦፕሬሽን"),
        "00872",
        2,
        3,
        5,
        "-",
        "-",
        cp1252("ጡረተኛ"),
      ],
    ]);

    const parsed = await parseOccupiedHousesWorkbook(buffer);
    const row = parsed.rows[0]!;
    expect(row.occupantName).toBe("አበበ ከበደ");
    expect(row.department).toBe("ፋብሪካ ኦፕሬሽን");
    expect(row.remark).toBe("ጡረተኛ");
    expect(row.importRaw.occupantName).toBe("አበበ ከበደ");
    expect(row.importRaw.department).toBe("ፋብሪካ ኦፕሬሽን");
  });
});
