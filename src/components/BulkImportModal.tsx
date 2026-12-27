import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  BulkImportColumn,
  downloadBulkTemplate,
  ParsedSpreadsheet,
  parseCsvOrTsvText,
  parseSpreadsheetFile,
  validateMappedImport,
} from '../utils/bulkSpreadsheetImport';
import type { ExportCell } from '../utils/tableExport';

export interface BulkImportButtonProps<T> {
  buttonLabel?: string;
  title: string;
  description: string;
  templateBaseName: string;
  sheetName?: string;
  columns: BulkImportColumn[];
  sampleRows?: ExportCell[][];
  validateRow: (
    record: Record<string, string>,
    rowNumber: number
  ) => { ok: true; value: T } | { ok: false; error: string };
  onImport: (validRows: T[]) => number | void;
  buttonClassName?: string;
}

export function BulkImportButton<T>({
  buttonLabel = 'Bulk Import',
  title,
  description,
  templateBaseName,
  sheetName = 'Import Template',
  columns,
  sampleRows,
  validateRow,
  onImport,
  buttonClassName,
}: BulkImportButtonProps<T>) {
  const [open, setOpen] = useState(false);
  const [rawText, setRawText] = useState('');
  const [parsedFile, setParsedFile] = useState<ParsedSpreadsheet | null>(null);
  const [fileLabel, setFileLabel] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const activeParsed = useMemo<ParsedSpreadsheet | null>(() => {
    if (parsedFile) return parsedFile;
    if (rawText.trim()) return parseCsvOrTsvText(rawText);
    return null;
  }, [parsedFile, rawText]);

  const preview = useMemo(() => {
    if (!activeParsed) return null;
    return validateMappedImport(activeParsed, columns, validateRow);
  }, [activeParsed, columns, validateRow]);

  const resetModal = () => {
    setRawText('');
    setParsedFile(null);
    setFileLabel(null);
    setFileError(null);
    setDoneMessage(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileError(null);
    setDoneMessage(null);
    try {
      const parsed = await parseSpreadsheetFile(f);
      if (parsed.headers.length === 0) setFileError('The uploaded file appears empty.');
      else {
        setParsedFile(parsed);
        setRawText('');
        setFileLabel(`${f.name} (${parsed.rows.length} rows)`);
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
    }
    e.target.value = '';
  };

  const handleConfirm = () => {
    if (!preview || preview.validRows.length === 0) return;
    const result = onImport(preview.validRows);
    const importedCount = typeof result === 'number' ? result : preview.validRows.length;
    setDoneMessage(`Imported ${importedCount} record(s) successfully.`);
    setRawText('');
    setParsedFile(null);
    setFileLabel(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          resetModal();
          setOpen(true);
        }}
        className={
          buttonClassName ??
          'inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3 py-1.5 text-xs font-medium text-[#167c73] hover:bg-[#f0f2f5] whitespace-nowrap'
        }
      >
        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#ced0d4] bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#e4e6eb] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f0f2f5] text-[#167c73]">
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[#1c1e21]">{title}</h2>
                  <p className="text-xs text-[#65676b]">{description}</p>
                </div>
              </div>
              <button type="button" aria-label="Close bulk import dialog" onClick={() => setOpen(false)} className="rounded-lg p-1 text-slate-500 hover:bg-[#f0f2f5] hover:text-[#1c1e21]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4e6eb] bg-[#f7f8fa] px-3.5 py-2.5">
              <div className="text-xs text-[#1c1e21]">
                <span className="font-semibold">Step 1:</span> Download template with expected columns
                <div className="mt-0.5 text-[11px] text-[#65676b]">
                  Columns: {columns.map((c) => `${c.label}${c.required ? '*' : ''}`).join(' · ')}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={() => downloadBulkTemplate('xlsx', templateBaseName, sheetName, columns, sampleRows)} className="inline-flex items-center gap-1 rounded-lg border border-[#167c73] bg-white px-2.5 py-1.5 text-xs font-medium text-[#167c73] hover:bg-[#f0f2f5]">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />Excel (.xlsx)
                </button>
                <button type="button" onClick={() => downloadBulkTemplate('csv', templateBaseName, sheetName, columns, sampleRows)} className="inline-flex items-center gap-1 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:text-[#167c73]">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />CSV
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1c1e21]">Step 2: Upload Excel (.xlsx) / CSV file or paste rows below</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0f5c54]">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Choose .xlsx / .csv File</span>
                  <input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" className="hidden" onChange={(e) => void handleFileChange(e)} />
                </label>
              </div>
              {fileLabel && (
                <div className="flex items-center justify-between rounded-lg border border-[#ced0d4] bg-[#f0f2f5] px-3 py-1.5 text-xs text-[#1c1e21]">
                  <span>Loaded file: <strong>{fileLabel}</strong></span>
                  <button type="button" onClick={() => { setParsedFile(null); setFileLabel(null); }} className="text-[11px] font-medium text-rose-600 hover:underline">Clear</button>
                </div>
              )}
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => { setParsedFile(null); setFileLabel(null); setDoneMessage(null); setRawText(e.target.value); }}
                placeholder={`Paste CSV or Excel/Sheets rows with header row:\n${columns.map((c) => c.label).join(',')}\n${columns.map((c) => c.example ?? '').join(',')}`}
                className="w-full rounded-lg border border-[#ced0d4] bg-white p-2.5 font-mono text-xs text-[#1c1e21]"
              />
            </div>

            {fileError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{fileError}</span>
              </div>
            )}
            {doneMessage && (
              <div className="flex items-center gap-2 rounded-lg border border-[#ced0d4] bg-[#f0f2f5] px-3 py-2 text-xs font-medium text-[#0f5c54]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#167c73]" aria-hidden="true" /><span>{doneMessage}</span>
              </div>
            )}
            {preview && (
              <div className="space-y-2 rounded-lg border border-[#e4e6eb] bg-[#f7f8fa] p-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#1c1e21]">Parsed {preview.totalRows} row(s):</span>
                  <span className="rounded-full bg-[#167c73] px-2.5 py-0.5 text-[11px] font-semibold text-white">{preview.validRows.length} Valid</span>
                  {preview.errors.length > 0 && <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">{preview.errors.length} Error(s)</span>}
                </div>
                {preview.errors.length > 0 && (
                  <ul className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-rose-700 list-disc pl-4">
                    {preview.errors.slice(0, 20).map((err, i) => <li key={i}>Row {err.rowNumber}: {err.reason}</li>)}
                  </ul>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#e4e6eb] pt-3">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-[#ced0d4] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1c1e21] hover:bg-[#f0f2f5]">Close</button>
              <button type="button" disabled={!preview || preview.validRows.length === 0} onClick={handleConfirm} className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0f5c54] disabled:opacity-50">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import {preview?.validRows.length ?? 0} Valid Row(s)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
