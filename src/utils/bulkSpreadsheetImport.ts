import ExcelJS from 'exceljs';
import { exportTableCsv, exportTableExcel, type ExportCell } from './tableExport';

export interface ParsedSpreadsheet {
  headers: string[];
  rows: string[][];
}

export interface BulkImportColumn {
  key: string;
  label: string;
  aliases?: string[];
  required?: boolean;
  example?: string;
}

export interface BulkImportValidationResult<T> {
  validRows: T[];
  errors: Array<{ rowNumber: number; reason: string }>;
  totalRows: number;
}

export function normalizeHeaderKey(header: string): string {
  return String(header ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseCsvOrTsvText(rawText: string): ParsedSpreadsheet {
  const clean = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const delimiter = tabCount > commaCount ? '\t' : ',';
  const headers = splitDelimitedLine(firstLine, delimiter);
  const rows = lines
    .slice(1)
    .map((line) => splitDelimitedLine(line, delimiter))
    .filter((cells) => cells.some((c) => c.trim() !== ''));
  return { headers, rows };
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    const obj = val as { text?: string; result?: unknown; richText?: Array<{ text: string }> };
    if (typeof obj.text === 'string') return obj.text.trim();
    if (Array.isArray(obj.richText)) return obj.richText.map((r) => r.text).join('').trim();
    if (obj.result !== undefined) return String(obj.result).trim();
  }
  return String(val).trim();
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.worksheets[0];
    if (!ws) return { headers: [], rows: [] };
    const matrix: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals: string[] = [];
      const maxCol = Math.max(row.cellCount, ws.columnCount || 0);
      for (let c = 1; c <= maxCol; c += 1) {
        vals.push(cellValueToString(row.getCell(c).value));
      }
      if (vals.some((v) => v !== '')) matrix.push(vals);
    });
    if (matrix.length === 0) return { headers: [], rows: [] };
    return { headers: matrix[0], rows: matrix.slice(1) };
  }
  return parseCsvOrTsvText(await file.text());
}

export function buildParsedCsvText(parsed: ParsedSpreadsheet): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [parsed.headers.map(esc).join(','), ...parsed.rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function validateMappedImport<T>(
  parsed: ParsedSpreadsheet,
  columns: BulkImportColumn[],
  validateRow: (
    record: Record<string, string>,
    rowNumber: number
  ) => { ok: true; value: T } | { ok: false; error: string }
): BulkImportValidationResult<T> {
  if (parsed.headers.length === 0) return { validRows: [], errors: [], totalRows: 0 };
  const normHeaders = parsed.headers.map(normalizeHeaderKey);
  const colIndexMap = new Map<string, number>();
  for (const col of columns) {
    const candidates = [col.key, col.label, ...(col.aliases ?? [])].map(normalizeHeaderKey);
    const foundIdx = normHeaders.findIndex((h) => candidates.includes(h));
    if (foundIdx >= 0) colIndexMap.set(col.key, foundIdx);
  }
  const missingReq = columns.filter((c) => c.required && !colIndexMap.has(c.key));
  if (missingReq.length > 0) {
    return {
      validRows: [],
      totalRows: parsed.rows.length,
      errors: [{ rowNumber: 1, reason: `Missing required column(s): ${missingReq.map((c) => c.label).join(', ')}` }],
    };
  }
  const validRows: T[] = [];
  const errors: Array<{ rowNumber: number; reason: string }> = [];
  parsed.rows.forEach((cells, idx) => {
    const rowNumber = idx + 2;
    const record: Record<string, string> = {};
    for (const col of columns) {
      const ci = colIndexMap.get(col.key);
      record[col.key] = ci !== undefined ? (cells[ci] ?? '').trim() : '';
    }
    const res = validateRow(record, rowNumber);
    if (res.ok) validRows.push(res.value);
    else errors.push({ rowNumber, reason: res.error });
  });
  return { validRows, errors, totalRows: parsed.rows.length };
}

export function downloadBulkTemplate(
  format: 'csv' | 'xlsx',
  baseFilename: string,
  sheetName: string,
  columns: BulkImportColumn[],
  sampleRows?: ExportCell[][]
): void {
  const headers = columns.map((c) => c.label);
  const rows: ExportCell[][] = sampleRows && sampleRows.length > 0 ? sampleRows : [columns.map((c) => c.example ?? '')];
  if (format === 'csv') exportTableCsv(`${baseFilename}_Template.csv`, headers, rows);
  else exportTableExcel(`${baseFilename}_Template.xlsx`, sheetName.slice(0, 31), headers, rows);
}
