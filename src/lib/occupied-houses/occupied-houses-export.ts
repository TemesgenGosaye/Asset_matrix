import ExcelJS from "exceljs";
import type { AllocatedHouseEntryDTO } from "./occupied-houses-types";

const COLUMN_HEADERS = [
  "ተ.ቁ\nSerial No.",
  "የሠራተኛው ሙሉ ስም\nEmployee Full Name",
  "የቤት ቁጥር\nHouse No.",
  "Location / የሰፈር ስም\nNeighbourhood",
  "የሥራ ክፍል\nDepartment",
  "መለያ ቁጥር\nEmp ID",
  "ወንድ\nMale",
  "ሴት\nFemale",
  "ድምር\nTotal",
  "በጥገኝነት የሚኖሩ ሙሉ ስም\nDependants Living In",
  "ያልተፈቀዱ ሥራዎች\nUnauthorised Activities",
  "መግለጫ\nRemarks",
] as const;

const COLUMN_WIDTHS = [7, 32, 12, 24, 24, 12, 8, 8, 8, 30, 22, 26] as const;

const HEADER_FILL: ExcelJS.FillPattern = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1F3864" },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: "Arial",
  size: 10,
  bold: true,
  color: { argb: "FFFFFFFF" },
};

const DATA_FONT: Partial<ExcelJS.Font> = {
  name: "Arial",
  size: 10,
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

export async function buildOccupiedHousesWorkbookBuffer(
  rows: AllocatedHouseEntryDTO[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MSF Asset & House Portal";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Occupied_Houses", {
    views: [{ state: "frozen", xSplit: 3, ySplit: 2, topLeftCell: "D3" }],
  });

  sheet.columns = COLUMN_WIDTHS.map((width) => ({ width }));

  // Row 1: Group header G1:I1 merged -> "ህጋዊ የቤተሰብ ብዛት"
  sheet.mergeCells("G1:I1");
  const row1 = sheet.getRow(1);
  row1.height = 22;
  for (let c = 1; c <= 12; c += 1) {
    const cell = row1.getCell(c);
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  }
  row1.getCell(7).value = "ህጋዊ የቤተሰብ ብዛት";

  // Row 2: Column headers
  const row2 = sheet.getRow(2);
  row2.height = 30;
  COLUMN_HEADERS.forEach((label, idx) => {
    const cell = row2.getCell(idx + 1);
    cell.value = label;
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });

  sheet.autoFilter = {
    from: "A2",
    to: "L2",
  };

  // Data rows start at row 3; serial no. restarts per location
  const serialByLocation = new Map<string, number>();
  const locationSet = new Set<string>();

  rows.forEach((entry, idx) => {
    const excelRowNum = idx + 3;
    const locKey = entry.location ?? "";
    const nextSerial = (serialByLocation.get(locKey) ?? 0) + 1;
    serialByLocation.set(locKey, nextSerial);
    if (entry.location) {
      locationSet.add(entry.location);
    }

    const r = sheet.getRow(excelRowNum);
    r.getCell(1).value = nextSerial;
    r.getCell(2).value = entry.occupantName ?? "-";
    r.getCell(3).value = entry.houseNo ?? "-";
    r.getCell(4).value = entry.location ?? "-";
    r.getCell(5).value = entry.department ?? "-";

    // Write Emp ID as text to preserve leading zeros
    const empCell = r.getCell(6);
    empCell.numFmt = "@";
    empCell.value = entry.empId !== null ? String(entry.empId) : "-";

    r.getCell(7).value = entry.familyMale !== null ? entry.familyMale : "-";
    r.getCell(8).value = entry.familyFemale !== null ? entry.familyFemale : "-";
    r.getCell(9).value = entry.familyTotal !== null ? entry.familyTotal : "-";
    r.getCell(10).value = entry.dependents ?? "-";
    r.getCell(11).value = entry.unauthorizedActivity ?? "-";
    r.getCell(12).value = entry.remark ?? "-";

    for (let c = 1; c <= 12; c += 1) {
      const cell = r.getCell(c);
      cell.font = DATA_FONT;
      cell.border = THIN_BORDER;
      if (c === 1 || (c >= 6 && c <= 9)) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      }
    }
  });

  // Summary sheet
  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [{ width: 28 }, { width: 14 }];

  const sHeader = summarySheet.getRow(1);
  sHeader.height = 24;
  sHeader.getCell(1).value = "Location / የሰፈር ስም";
  sHeader.getCell(2).value = "Count";
  for (let c = 1; c <= 2; c += 1) {
    const cell = sHeader.getCell(c);
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = THIN_BORDER;
  }

  const lastDataRow = Math.max(3, rows.length + 2);
  const locations = [...locationSet].sort((a, b) => a.localeCompare(b));
  locations.forEach((loc, idx) => {
    const rowNum = idx + 2;
    const row = summarySheet.getRow(rowNum);
    row.getCell(1).value = loc;
    row.getCell(1).font = DATA_FONT;
    row.getCell(1).border = THIN_BORDER;

    row.getCell(2).value = {
      formula: `COUNTIF(Occupied_Houses!$D$3:$D$${lastDataRow}, A${rowNum})`,
    };
    row.getCell(2).font = DATA_FONT;
    row.getCell(2).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(2).border = THIN_BORDER;
  });

  const totalRowNum = locations.length + 2;
  const totalRow = summarySheet.getRow(totalRowNum);
  totalRow.getCell(1).value = "TOTAL";
  totalRow.getCell(1).font = { ...DATA_FONT, bold: true };
  totalRow.getCell(1).border = THIN_BORDER;

  totalRow.getCell(2).value =
    locations.length > 0 ? { formula: `SUM(B2:B${totalRowNum - 1})` } : 0;
  totalRow.getCell(2).font = { ...DATA_FONT, bold: true };
  totalRow.getCell(2).alignment = { horizontal: "right", vertical: "middle" };
  totalRow.getCell(2).border = THIN_BORDER;

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}
