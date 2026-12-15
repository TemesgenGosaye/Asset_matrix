"use client";

import {
  REGISTER_COLUMN_HEADERS,
  REGISTER_FAMILY_GROUP_HEADER,
  REGISTER_FOOTER_AM,
  REGISTER_PERIOD_LABEL_AM,
  REGISTER_PERIOD_TO_AM,
  REGISTER_TITLE_AM,
  type RegisterFlatExportRow,
} from "@/lib/register/format";
import {
  REGISTER_EXPORT_FAMILY_MERGE,
  REGISTER_EXPORT_FONT,
  REGISTER_EXPORT_PRINT_TITLE_ROWS,
} from "./export-contract";

export type RegisterExportRow = RegisterFlatExportRow;

export interface RegisterExportPayload {
  title: string;
  periodLabel: string;
  rows: RegisterExportRow[];
}

export const REGISTER_EXPORT_HEADERS = REGISTER_COLUMN_HEADERS.map(
  (h) => `${h.am}\n${h.en}`,
);

function colLetter(index: number): string {
  let n = index;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function rowValues(row: RegisterExportRow): string[] {
  return row.values;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function buildExcel(payload: RegisterExportPayload): Promise<Blob> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Resident Register", {
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
    },
    views: [{ state: "frozen", ySplit: 3 }],
  });
  sheet.columns = [
    { width: 6 },
    { width: 28 },
    { width: 14 },
    { width: 22 },
    { width: 14 },
    { width: 9 },
    { width: 9 },
    { width: 9 },
    { width: 36 },
    { width: 30 },
    { width: 30 },
  ];
  const lastCol = colLetter(11);
  const thin = { style: "thin" as const, color: { argb: "FF9CA3AF" } };

  sheet.mergeCells(`A1:${lastCol}1`);
  const title = sheet.getCell("A1");
  title.value = payload.title;
  title.font = { name: REGISTER_EXPORT_FONT, bold: true, size: 13 };
  title.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(1).height = 26;

  sheet.mergeCells(`A2:${lastCol}2`);
  const period = sheet.getCell("A2");
  period.value = payload.periodLabel;
  period.font = { name: REGISTER_EXPORT_FONT, size: 10 };
  period.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(2).height = 18;

  sheet.mergeCells(REGISTER_EXPORT_FAMILY_MERGE);
  const group = sheet.getCell("F3");
  group.value = `${REGISTER_FAMILY_GROUP_HEADER.am} / ${REGISTER_FAMILY_GROUP_HEADER.en}`;
  group.font = { name: REGISTER_EXPORT_FONT, bold: true, size: 9 };
  group.alignment = { horizontal: "center", vertical: "middle" };
  group.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F3A5F" },
  };

  const topHeaders = [
    REGISTER_COLUMN_HEADERS[0],
    REGISTER_COLUMN_HEADERS[1],
    REGISTER_COLUMN_HEADERS[2],
    REGISTER_COLUMN_HEADERS[3],
    REGISTER_COLUMN_HEADERS[4],
    null,
    null,
    null,
    REGISTER_COLUMN_HEADERS[8],
    REGISTER_COLUMN_HEADERS[9],
    REGISTER_COLUMN_HEADERS[10],
  ];
  topHeaders.forEach((header, index) => {
    const cell = sheet.getRow(4).getCell(index + 1);
    cell.value = header ? `${header.am}\n${header.en}` : "";
    cell.font = {
      name: REGISTER_EXPORT_FONT,
      bold: true,
      size: 9,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F3A5F" },
    };
    cell.border = { top: thin, left: thin, bottom: thin, right: thin };
  });
  REGISTER_COLUMN_HEADERS.slice(5, 8).forEach((header, offset) => {
    const cell = sheet.getRow(5).getCell(6 + offset);
    cell.value = `${header.am}\n${header.en}`;
    cell.font = {
      name: REGISTER_EXPORT_FONT,
      bold: true,
      size: 9,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F3A5F" },
    };
    cell.border = { top: thin, left: thin, bottom: thin, right: thin };
  });
  for (let col = 1; col <= 11; col += 1) {
    const cell = sheet.getRow(5).getCell(col);
    if (col < 6 || col > 8) {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1F3A5F" },
      };
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
    }
  }
  sheet.getRow(4).height = 30;
  sheet.getRow(5).height = 30;

  let excelRow = 6;
  let number = 0;
  for (const row of payload.rows) {
    if (row.blockBand) {
      sheet.mergeCells(`A${excelRow}:K${excelRow}`);
      const band = sheet.getCell(`A${excelRow}`);
      band.value = row.block ?? "";
      band.font = { name: REGISTER_EXPORT_FONT, bold: true, size: 10 };
      band.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFC9A227" },
      };
      band.alignment = { vertical: "middle" };
      excelRow += 1;
      number = 0;
      continue;
    }
    number += 1;
    const values = rowValues(row);
    values.forEach((value, index) => {
      const cell = sheet.getRow(excelRow).getCell(index + 1);
      cell.value = value;
      cell.font = { name: REGISTER_EXPORT_FONT, size: 9 };
      cell.alignment = {
        horizontal: index === 0 ? "right" : "left",
        vertical: "middle",
        wrapText: true,
      };
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      if (row.isFreeHouse) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFDE8C8" },
        };
      }
    });
    excelRow += 1;
  }

  sheet.pageSetup.printTitlesRow = REGISTER_EXPORT_PRINT_TITLE_ROWS;
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

async function buildPdf(payload: RegisterExportPayload): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const fontUrl = "/fonts/NotoSerifEthiopic-Regular.ttf";
  const fontResponse = await fetch(fontUrl).catch(() => null);
  if (fontResponse?.ok) {
    const bytes = await fontResponse.arrayBuffer();
    let binary = "";
    const view = new Uint8Array(bytes);
    for (let i = 0; i < view.length; i += 1) {
      binary += String.fromCharCode(view[i]);
    }
    doc.addFileToVFS("NotoSerifEthiopic.ttf", binary);
    doc.addFont("NotoSerifEthiopic.ttf", "NotoSerifEthiopic", "normal");
    doc.setFont("NotoSerifEthiopic");
  } else {
    doc.setFont("helvetica");
  }

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 24;
  const contentW = pageW - margin * 2;
  const widths = [26, 150, 58, 92, 58, 38, 38, 38, 130, 112, 112];
  const scale = contentW / widths.reduce((a, b) => a + b, 0);
  const cols = widths.map((w) => w * scale);

  const footer = () => {
    doc.setFontSize(8);
    doc.text(REGISTER_FOOTER_AM, pageW / 2, pageH - 14, {
      align: "center",
    });
  };

  let y = 34;
  const drawHeader = () => {
    doc.setFontSize(11);
    doc.text(payload.title, pageW / 2, y, { align: "center" });
    y += 15;
    doc.setFontSize(9);
    doc.text(payload.periodLabel, pageW / 2, y, { align: "center" });
    y += 13;
    doc.setFillColor(31, 58, 95);
    doc.rect(margin, y - 9, contentW, 18, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(6.5);
    let x = margin;
    REGISTER_EXPORT_HEADERS.forEach((header, index) => {
      doc.text(header.replace("\n", " / "), x + 2, y, {
        maxWidth: cols[index] - 4,
      });
      x += cols[index];
    });
    doc.setTextColor(31, 41, 55);
    y += 12;
  };

  drawHeader();
  let number = 0;
  for (const row of payload.rows) {
    if (row.blockBand) {
      if (y > pageH - 50) {
        footer();
        doc.addPage();
        y = 34;
        drawHeader();
      }
      doc.setFillColor(201, 162, 39);
      doc.rect(margin, y - 9, contentW, 13, "F");
      doc.setTextColor(31, 41, 55);
      doc.setFontSize(8);
      doc.text(row.block ?? "", margin + 3, y);
      y += 15;
      number = 0;
      continue;
    }
    if (y > pageH - 48) {
      footer();
      doc.addPage();
      y = 34;
      drawHeader();
    }
    number += 1;
    if (row.isFreeHouse) {
      doc.setFillColor(253, 232, 200);
      doc.rect(margin, y - 9, contentW, 13, "F");
    }
    const values = rowValues(row);
    doc.setFontSize(6.5);
    let x = margin;
    values.forEach((value, index) => {
      doc.text(value, x + 2, y, { maxWidth: cols[index] - 4 });
      x += cols[index];
    });
    y += 13;
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    footer();
  }
  return doc.output("blob");
}

export async function exportResidentRegister(
  payload: RegisterExportPayload,
  format: "excel" | "pdf",
): Promise<void> {
  const blob =
    format === "excel" ? await buildExcel(payload) : await buildPdf(payload);
  downloadBlob(
    blob,
    `msf-resident-register-${new Date().toISOString().slice(0, 10)}.${format === "excel" ? "xlsx" : "pdf"}`,
  );
}
