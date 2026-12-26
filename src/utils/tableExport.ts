import { triggerBinaryDownload, triggerFileDownload } from './downloads';
import {
  addAoaWorksheet,
  createExcelWorkbook,
  writeWorkbookArrayBuffer,
} from './excelHelper';

export type ExportCell = string | number | boolean | null | undefined;

function csvEscapeCell(val: ExportCell): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(headers: string[], rows: ExportCell[][]): string {
  const lines = [
    headers.map(csvEscapeCell).join(','),
    ...rows.map((r) => r.map(csvEscapeCell).join(',')),
  ];
  return lines.join('\r\n');
}

export function exportTableCsv(filename: string, headers: string[], rows: ExportCell[][]): void {
  const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const csv = buildCsvContent(headers, rows);
  triggerFileDownload(safeName, csv, 'text/csv;charset=utf-8;');
}

export async function buildExcelArrayBuffer(
  sheetName: string,
  headers: string[],
  rows: ExportCell[][]
): Promise<ArrayBuffer> {
  const wb = createExcelWorkbook();
  const data = [headers, ...rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : c)))];
  addAoaWorksheet(wb, sheetName || 'Data', data, true);
  return writeWorkbookArrayBuffer(wb);
}

export function exportTableExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: ExportCell[][]
): void {
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  void buildExcelArrayBuffer(sheetName, headers, rows).then((buf) => {
    triggerBinaryDownload(
      safeName,
      new Uint8Array(buf),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  });
}
