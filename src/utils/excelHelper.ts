import ExcelJS from 'exceljs';

export type ExcelCellValue = string | number | boolean | null | undefined;

export function createExcelWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ClassTurn Institute ERP';
  wb.created = new Date();
  return wb;
}

export function sanitizeSheetName(raw: string, fallback = 'Sheet1'): string {
  const cleaned = raw.replace(/[\\/*?:[\]]/g, '').trim().slice(0, 31);
  return cleaned || fallback;
}

export function addAoaWorksheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  rows: ExcelCellValue[][],
  autoWidth = true
): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(sanitizeSheetName(sheetName));
  for (const row of rows) {
    ws.addRow(row.map((c) => (c === null || c === undefined ? '' : c)));
  }
  if (autoWidth && rows.length > 0) {
    const colCount = Math.max(...rows.slice(0, 50).map((r) => r.length), 1);
    for (let colIdx = 0; colIdx < colCount; colIdx += 1) {
      let maxLen = 10;
      for (let rIdx = 0; rIdx < Math.min(rows.length, 200); rIdx += 1) {
        const val = rows[rIdx]?.[colIdx];
        const len = val === null || val === undefined ? 0 : String(val).length;
        if (len > maxLen) maxLen = len;
      }
      ws.getColumn(colIdx + 1).width = Math.min(44, Math.max(12, maxLen + 3));
    }
  }
  return ws;
}

export function addJsonWorksheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  records: Array<Record<string, ExcelCellValue>>
): ExcelJS.Worksheet {
  if (records.length === 0) {
    return addAoaWorksheet(wb, sheetName, [['No records']]);
  }
  const headers = Object.keys(records[0]);
  const rows: ExcelCellValue[][] = [
    headers,
    ...records.map((rec) => headers.map((h) => rec[h] ?? '')),
  ];
  return addAoaWorksheet(wb, sheetName, rows, true);
}

export async function writeWorkbookBytes(wb: ExcelJS.Workbook): Promise<Uint8Array> {
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

export async function writeWorkbookArrayBuffer(wb: ExcelJS.Workbook): Promise<ArrayBuffer> {
  const bytes = await writeWorkbookBytes(wb);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
