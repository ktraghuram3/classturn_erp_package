import React, { useState } from 'react';
import { Download, Fingerprint, Upload } from 'lucide-react';
import { useErp } from '../state/ErpContext';
import { buildParsedCsvText, downloadBulkTemplate, parseSpreadsheetFile } from '../utils/bulkSpreadsheetImport';

interface BiometricSyncPanelProps {
  kind: 'STUDENT' | 'STAFF';
  defaultDate: string;
}

export const BiometricSyncPanel: React.FC<BiometricSyncPanelProps> = ({ kind, defaultDate }) => {
  const { state, activeTenant, importBiometricAttendance } = useErp();
  const [open, setOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ matched: number; skipped: number } | null>(null);

  const handleUploadPunchFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const isHeader = parsed.headers[0] && /roll|code|emp|id/i.test(parsed.headers[0]);
      const dataText = isHeader ? parsed.rows.map((r) => r.join(',')).join('\n') : buildParsedCsvText(parsed);
      setCsvText(dataText);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
    }
    e.target.value = '';
  };

  const handleImportCsv = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^(roll|emp|code|id)/i.test(l));
    const parsed = lines
      .map((line) => {
        const [code, datePart, statusPart] = line.split(/[,\t]/).map((p) => p.trim());
        const normalizedStatus = (statusPart ?? 'PRESENT').toUpperCase();
        const status: 'PRESENT' | 'LATE' | 'ABSENT' =
          normalizedStatus === 'ABSENT' ? 'ABSENT' : normalizedStatus === 'LATE' ? 'LATE' : 'PRESENT';
        return { codeOrRoll: code ?? '', date: datePart || defaultDate, status };
      })
      .filter((r) => r.codeOrRoll);
    if (parsed.length === 0) return;
    const res = importBiometricAttendance(kind, parsed);
    setLastResult(res);
    setCsvText('');
  };

  const sampleCode =
    kind === 'STUDENT'
      ? (state.students[0]?.pinOrRollNo ?? '23001-CM-001')
      : (state.employees[0]?.employeeCode ?? 'EMP-101');

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-900">
            Biometric / RFID Punch Import ({kind === 'STUDENT' ? 'Students' : 'Staff'})
          </span>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap">
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {open ? 'Hide Import' : 'Import Punch Excel/CSV'}
        </button>
      </div>
      {lastResult && <p className="text-xs text-[#0f5c54]">Synced {lastResult.matched} punch records ({lastResult.skipped} unmatched) for {defaultDate}.</p>}
      {fileError && <p className="text-xs text-rose-600">{fileError}</p>}
      {open && (
        <form onSubmit={handleImportCsv} className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-[11px] text-slate-600">
              Upload <span className="font-mono">.xlsx / .csv</span> or paste rows:{' '}
              <span className="font-mono">{kind === 'STUDENT' ? 'RollNo,YYYY-MM-DD,PRESENT' : 'EmpCode,YYYY-MM-DD,PRESENT'}</span>
            </label>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => downloadBulkTemplate('xlsx', `${activeTenant.shortCode}_Biometric_${kind}`, 'Punch Log', [{ key: 'code', label: kind === 'STUDENT' ? 'RollNo' : 'EmpCode', required: true, example: sampleCode }, { key: 'date', label: 'Date', example: defaultDate }, { key: 'status', label: 'Status', example: 'PRESENT' }])} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73]">
                <Download className="h-3 w-3" aria-hidden="true" />Template (.xlsx)
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#167c73] bg-white px-2.5 py-1 text-[11px] font-medium text-[#167c73] hover:bg-[#f0f2f5]">
                <Upload className="h-3 w-3" aria-hidden="true" />Upload .xlsx/.csv
                <input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" className="hidden" onChange={(e) => void handleUploadPunchFile(e)} />
              </label>
            </div>
          </div>
          <textarea rows={3} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder={`${sampleCode},${defaultDate},PRESENT`} className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900" />
          <button type="submit" className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0f5c54]">Import Punch Log</button>
        </form>
      )}
    </div>
  );
};