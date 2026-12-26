import React, { useState } from 'react';
import { Fingerprint, Upload } from 'lucide-react';
import { useErp } from '../state/ErpContext';

interface BiometricSyncPanelProps {
  kind: 'STUDENT' | 'STAFF';
  defaultDate: string;
}

export const BiometricSyncPanel: React.FC<BiometricSyncPanelProps> = ({ kind, defaultDate }) => {
  const { state, importBiometricAttendance } = useErp();
  const [open, setOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [lastResult, setLastResult] = useState<{ matched: number; skipped: number } | null>(null);

  const handleDemoSync = () => {
    const sampleRows =
      kind === 'STUDENT'
        ? state.students.slice(0, 8).map((s, idx) => ({
            codeOrRoll: s.pinOrRollNo,
            date: defaultDate,
            status: (idx === 6 ? 'LATE' : idx === 7 ? 'ABSENT' : 'PRESENT') as
              | 'PRESENT'
              | 'LATE'
              | 'ABSENT',
          }))
        : state.employees.slice(0, 8).map((e, idx) => ({
            codeOrRoll: e.employeeCode,
            date: defaultDate,
            status: (idx === 7 ? 'LATE' : 'PRESENT') as 'PRESENT' | 'LATE' | 'ABSENT',
          }));
    const res = importBiometricAttendance(kind, sampleRows);
    setLastResult(res);
  };

  const handleImportCsv = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines
      .map((line) => {
        const [code, datePart, statusPart] = line.split(',').map((p) => p.trim());
        const normalizedStatus = (statusPart ?? 'PRESENT').toUpperCase();
        const status: 'PRESENT' | 'LATE' | 'ABSENT' =
          normalizedStatus === 'ABSENT'
            ? 'ABSENT'
            : normalizedStatus === 'LATE'
              ? 'LATE'
              : 'PRESENT';
        return {
          codeOrRoll: code ?? '',
          date: datePart || defaultDate,
          status,
        };
      })
      .filter((r) => r.codeOrRoll);
    if (parsed.length === 0) return;
    const res = importBiometricAttendance(kind, parsed);
    setLastResult(res);
    setCsvText('');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-900">
            Biometric / RFID Punch Sync ({kind === 'STUDENT' ? 'Students' : 'Staff'})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDemoSync}
            className="rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
          >
            Run Demo Punch Sync
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {open ? 'Hide CSV' : 'Paste Punch CSV'}
          </button>
        </div>
      </div>

      {lastResult && (
        <p className="text-xs text-[#0d4f49]">
          Synced {lastResult.matched} punch records ({lastResult.skipped} unmatched) for {defaultDate}.
        </p>
      )}

      {open && (
        <form onSubmit={handleImportCsv} className="space-y-2 border-t border-slate-100 pt-3">
          <label className="block text-[11px] text-slate-600">
            Paste one row per line:{' '}
            <span className="font-mono">
              {kind === 'STUDENT' ? 'RollNo,YYYY-MM-DD,PRESENT' : 'EmpCode,YYYY-MM-DD,PRESENT'}
            </span>
          </label>
          <textarea
            rows={3}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={
              kind === 'STUDENT'
                ? `${state.students[0]?.pinOrRollNo ?? '23001-CM-001'},${defaultDate},PRESENT`
                : `${state.employees[0]?.employeeCode ?? 'EMP-101'},${defaultDate},PRESENT`
            }
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b]"
          >
            Import Punch Log
          </button>
        </form>
      )}
    </div>
  );
};
