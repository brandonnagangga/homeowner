import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { sanitizeSpreadsheetCell } from "@/lib/export-security";
import { formatPhDateTime } from "@/lib/time";

const BRAND_GREEN = "15803D";
const DARK_GREEN = "166534";
const LIGHT_GREEN = "DCFCE7";
const ZEBRA_GREEN = "F5F8F6";
const BORDER_GRAY = "D1D5DB";
const TEXT_DARK = "111827";
const TEXT_MUTED = "4B5563";

let cachedLogoBase64: string | null | undefined;

function getValleyViewLogoBase64(): string | null {
  if (cachedLogoBase64 !== undefined) return cachedLogoBase64;
  try {
    const logoPath = path.join(process.cwd(), "public", "valley-view-logo.jpg");
    if (!fs.existsSync(logoPath)) {
      cachedLogoBase64 = null;
      return null;
    }
    cachedLogoBase64 = fs.readFileSync(logoPath).toString("base64");
    return cachedLogoBase64;
  } catch {
    cachedLogoBase64 = null;
    return null;
  }
}

/**
 * Styles a standard tabular worksheet (row 1 = header, rows 2+ = data) with:
 * - Dark green header row with white bold text & frozen top row
 * - Zebra-striped data rows with soft borders & comfortable 22pt row height
 * - Dynamic auto-fitted column widths so no cell content is cut off
 * Preserves row 1 as headers so historical Excel imports remain 100% compatible.
 */
export function styleDataWorksheet(sheet: ExcelJS.Worksheet): void {
  const colCount = Math.max(sheet.columnCount, sheet.columns?.length ?? 0);
  if (colCount === 0) return;

  // Freeze top header row and enable auto-filter
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: colCount },
  };

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    if (colNumber > colCount) return;
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: `FF${DARK_GREEN}` },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: `FF${DARK_GREEN}` } },
      bottom: { style: "medium", color: { argb: `FF${BRAND_GREEN}` } },
      left: { style: "thin", color: { argb: `FF${BRAND_GREEN}` } },
      right: { style: "thin", color: { argb: `FF${BRAND_GREEN}` } },
    };
  });

  // Style data rows + compute dynamic auto-fit widths
  const maxLengths = new Array<number>(colCount).fill(12);
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    if (colNumber <= colCount) {
      maxLengths[colNumber - 1] = Math.max(
        maxLengths[colNumber - 1],
        String(cell.value ?? "").length + 3,
      );
    }
  });

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.height = 22;
    const isEven = rowNumber % 2 === 0;
    const bgArgb = isEven ? "FFFFFFFF" : `FF${ZEBRA_GREEN}`;

    for (let c = 1; c <= colCount; c += 1) {
      const cell = row.getCell(c);
      const valText = String(cell.value ?? "");
      if (valText.length > maxLengths[c - 1]) {
        maxLengths[c - 1] = valText.length;
      }
      cell.font = {
        name: "Calibri",
        size: 10.5,
        color: { argb: `FF${TEXT_DARK}` },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: bgArgb },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: "left",
        wrapText: false,
      };
      cell.border = {
        top: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
        bottom: { style: "thin", color: { argb: `FF${BORDER_GRAY}` } },
        left: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
        right: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
      };
    }
  });

  for (let c = 1; c <= colCount; c += 1) {
    const col = sheet.getColumn(c);
    col.width = Math.min(Math.max(maxLengths[c - 1] + 5, 14), 52);
  }
}

/**
 * Adds a branded Valley View Township cover/summary sheet with the logo & green header banner.
 */
export function addValleyViewCoverSheet(
  workbook: ExcelJS.Workbook,
  options: {
    sheetName?: string;
    title: string;
    subtitle: string;
    summaryRows: Array<{ label: string; value: string | number }>;
  },
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(
    options.sheetName ?? "Valley View Summary",
    {
      views: [{ showGridLines: false }],
    },
  );

  sheet.columns = [
    { key: "a", width: 22 },
    { key: "b", width: 32 },
    { key: "c", width: 36 },
    { key: "d", width: 24 },
  ];

  // Top green title banner (rows 1-4)
  sheet.mergeCells("B1:D2");
  const titleCell = sheet.getCell("B1");
  titleCell.value = `VALLEY VIEW TOWNSHIP — ${options.title.toUpperCase()}`;
  titleCell.font = {
    name: "Calibri",
    size: 16,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${BRAND_GREEN}` },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  sheet.mergeCells("B3:D3");
  const subCell = sheet.getCell("B3");
  subCell.value = options.subtitle;
  subCell.font = {
    name: "Calibri",
    size: 11,
    bold: true,
    color: { argb: `FF${DARK_GREEN}` },
  };
  subCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${LIGHT_GREEN}` },
  };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  sheet.mergeCells("B4:D4");
  const genCell = sheet.getCell("B4");
  genCell.value = `Generated: ${formatPhDateTime(new Date().toISOString())}`;
  genCell.font = {
    name: "Calibri",
    size: 10,
    italic: true,
    color: { argb: `FF${TEXT_MUTED}` },
  };
  genCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  sheet.getRow(1).height = 24;
  sheet.getRow(2).height = 24;
  sheet.getRow(3).height = 24;
  sheet.getRow(4).height = 22;
  sheet.getRow(5).height = 14;

  // Embed Valley View Township logo in A1:A4
  const logoBase64 = getValleyViewLogoBase64();
  if (logoBase64) {
    const imageId = workbook.addImage({
      base64: `data:image/jpeg;base64,${logoBase64}`,
      extension: "jpeg",
    });
    sheet.addImage(imageId, {
      tl: { col: 0.15, row: 0.15 },
      ext: { width: 112, height: 112 },
    });
  }

  // Summary Table starting at row 7
  const hdrRow = sheet.getRow(7);
  hdrRow.height = 26;
  hdrRow.getCell(1).value = "Field";
  sheet.mergeCells("B7:D7");
  hdrRow.getCell(2).value = "Details";
  for (let c = 1; c <= 4; c += 1) {
    const cell = hdrRow.getCell(c);
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: `FF${DARK_GREEN}` },
    };
    cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  }

  options.summaryRows.forEach((item, idx) => {
    const rNum = 8 + idx;
    const row = sheet.getRow(rNum);
    row.height = 22;
    sheet.mergeCells(`B${rNum}:D${rNum}`);
    const labelCell = row.getCell(1);
    const valCell = row.getCell(2);
    labelCell.value = item.label;
    valCell.value =
      typeof item.value === "number"
        ? item.value
        : sanitizeSpreadsheetCell(item.value);

    const fillArgb = idx % 2 === 0 ? "FFFFFFFF" : `FF${ZEBRA_GREEN}`;
    labelCell.font = {
      name: "Calibri",
      size: 10.5,
      bold: true,
      color: { argb: `FF${DARK_GREEN}` },
    };
    valCell.font = {
      name: "Calibri",
      size: 10.5,
      color: { argb: `FF${TEXT_DARK}` },
    };
    for (let c = 1; c <= 4; c += 1) {
      const cell = row.getCell(c);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: fillArgb },
      };
      cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
      cell.border = {
        bottom: { style: "thin", color: { argb: `FF${BORDER_GRAY}` } },
        left: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
        right: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
      };
    }
  });

  return sheet;
}

/**
 * Builds a complete green-branded report Excel workbook with embedded Valley View Township logo,
 * styled header banner, auto-fitted columns, zebra striping, and borders.
 */
export async function buildBrandedReportWorkbook(params: {
  title: string;
  subtitle: string;
  sheetName: string;
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Valley View Township Portal";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(params.sheetName.slice(0, 31));
  const colCount = Math.max(params.headers.length, 4);

  // Branded banner rows (1-4)
  sheet.mergeCells(1, 2, 2, colCount);
  const titleCell = sheet.getCell(1, 2);
  titleCell.value = `VALLEY VIEW TOWNSHIP — ${params.title.toUpperCase()}`;
  titleCell.font = {
    name: "Calibri",
    size: 15,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${BRAND_GREEN}` },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  sheet.mergeCells(3, 2, 3, colCount);
  const subCell = sheet.getCell(3, 2);
  subCell.value = `${params.subtitle} · Total Records: ${params.rows.length}`;
  subCell.font = {
    name: "Calibri",
    size: 10.5,
    bold: true,
    color: { argb: `FF${DARK_GREEN}` },
  };
  subCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${LIGHT_GREEN}` },
  };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  sheet.mergeCells(4, 2, 4, colCount);
  const genCell = sheet.getCell(4, 2);
  genCell.value = `Exported: ${formatPhDateTime(new Date().toISOString())}`;
  genCell.font = {
    name: "Calibri",
    size: 9.5,
    italic: true,
    color: { argb: `FF${TEXT_MUTED}` },
  };
  genCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  sheet.getRow(1).height = 24;
  sheet.getRow(2).height = 24;
  sheet.getRow(3).height = 22;
  sheet.getRow(4).height = 20;
  sheet.getRow(5).height = 10;

  const logoBase64 = getValleyViewLogoBase64();
  if (logoBase64) {
    const imageId = workbook.addImage({
      base64: `data:image/jpeg;base64,${logoBase64}`,
      extension: "jpeg",
    });
    sheet.addImage(imageId, {
      tl: { col: 0.1, row: 0.1 },
      ext: { width: 100, height: 100 },
    });
  }

  // Table header row (row 6)
  const headerRowIdx = 6;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.height = 28;
  const maxLengths = new Array<number>(params.headers.length).fill(14);

  params.headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    maxLengths[idx] = Math.max(maxLengths[idx], h.length + 4);
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: `FF${DARK_GREEN}` },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      top: { style: "thin", color: { argb: `FF${DARK_GREEN}` } },
      bottom: { style: "medium", color: { argb: `FF${BRAND_GREEN}` } },
      left: { style: "thin", color: { argb: `FF${BRAND_GREEN}` } },
      right: { style: "thin", color: { argb: `FF${BRAND_GREEN}` } },
    };
  });

  // Data rows (row 7+)
  params.rows.forEach((rawRow, rIdx) => {
    const row = sheet.getRow(headerRowIdx + 1 + rIdx);
    row.height = 22;
    const bgArgb = rIdx % 2 === 0 ? "FFFFFFFF" : `FF${ZEBRA_GREEN}`;

    params.headers.forEach((_, cIdx) => {
      const val = rawRow[cIdx];
      const cell = row.getCell(cIdx + 1);
      const safeVal =
        typeof val === "number" ? val : sanitizeSpreadsheetCell(String(val ?? ""));
      cell.value = safeVal;
      const len = String(safeVal).length;
      if (len > maxLengths[cIdx]) maxLengths[cIdx] = len;

      cell.font = {
        name: "Calibri",
        size: 10.5,
        color: { argb: `FF${TEXT_DARK}` },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: bgArgb },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
        bottom: { style: "thin", color: { argb: `FF${BORDER_GRAY}` } },
        left: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
        right: { style: "hair", color: { argb: `FF${BORDER_GRAY}` } },
      };
    });
  });

  // Auto-fit every column so nothing is cut off
  maxLengths.forEach((len, idx) => {
    const minWidth = idx === 0 ? 18 : 14;
    sheet.getColumn(idx + 1).width = Math.min(Math.max(len + 5, minWidth), 52);
  });

  sheet.views = [{ state: "frozen", ySplit: headerRowIdx }];
  sheet.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: params.headers.length },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
