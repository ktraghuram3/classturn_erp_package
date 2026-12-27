import React, { useMemo, useState } from 'react';
import {
  Camera,
  Download,
  Fingerprint,
  QrCode,
  Radio,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useErp } from '../state/ErpContext';
import { AttendanceVerificationMethod } from '../types/erp';
import { AndroidPairingModal } from './attendance/AndroidPairingModal';
import { buildParsedCsvText, downloadBulkTemplate, parseSpreadsheetFile } from '../utils/bulkSpreadsheetImport';

interface BiometricSyncPanelProps {
  kind: 'STUDENT' | 'STAFF';
  defaultDate: string;
}

const METHOD_LABELS: Record<AttendanceVerificationMethod, string> = {
  FACE_LIVENESS: 'Face Liveness',
  BIOMETRIC_PASSKEY: 'Fingerprint / Bio',
  QR_BADGE: 'QR Scan',
  GPS_SELFIE: 'GPS Selfie',
  MANUAL_APP: 'Mobile Roll',
  ERP_WEB: 'ERP Web',
};

function formatPunchTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso.slice(11, 19);
  }
}

export const BiometricSyncPanel: React.FC<BiometricSyncPanelProps> = ({ kind, defaultDate }) => {
  const {
    state,
    activeTenant,
    importBiometricAttendance,
    setAttendanceAppMode,
    liveAttendanceConnected,
    offlinePunchQueueCount,
    flushOfflinePunchQueue,
  } = useErp();

  const [open, setOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [lastResult, setLastResult] = useState<{ matched: number; skipped: number } | null>(null);

  const kindPunchesToday = useMemo(
    () =>
      (state.attendancePunches ?? []).filter(
        (p) => p.personKind === kind && p.date === defaultDate
      ),
    [state.attendancePunches, kind, defaultDate]
  );

  const recentPunches = useMemo(() => {
    const allKind = (state.attendancePunches ?? []).filter((p) => p.personKind === kind);
    const today = allKind.filter((p) => p.date === defaultDate);
    return (today.length > 0 ? today : allKind).slice(0, 3);
  }, [state.attendancePunches, kind, defaultDate]);

  const enrolledFacesCount = useMemo(
    () => (state.biometricProfiles ?? []).filter((b) => b.personKind === kind).length,
    [state.biometricProfiles, kind]
  );

  const handleUploadPunchFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = await parseSpreadsheetFile(f);
      const isHeader = parsed.headers[0] && /roll|code|emp|id/i.test(parsed.headers[0]);
      setCsvText(isHeader ? parsed.rows.map((r) => r.join(',')).join('\n') : buildParsedCsvText(parsed));
    } catch {
      setCsvText(await f.text());
    }
    e.target.value = '';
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
    <div className="rounded-xl border border-[#dadde1] bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#1c1e21]">
              Live Face, Biometric &amp; Android Attendance Sync (
              {kind === 'STUDENT' ? 'Students' : 'Staff'})
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1 font-medium text-[#167c73]">
              <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
              {liveAttendanceConnected ? 'Live Cloud ERP Sync' : 'Live Local Sync'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {kindPunchesToday.length} live punches on {defaultDate}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{enrolledFacesCount} faces enrolled</span>
            {offlinePunchQueueCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => void flushOfflinePunchQueue()}
                  className="font-medium text-amber-700 underline hover:text-amber-900"
                >
                  Sync {offlinePunchQueueCount} queued offline
                </button>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAttendanceAppMode(true, 'PUNCH')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Open Attendance App</span>
          </button>
          <button
            type="button"
            onClick={() => setAttendanceAppMode(true, 'KIOSK')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3 py-1.5 text-xs font-medium text-[#0d4f49] hover:border-[#167c73] whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Face Kiosk</span>
          </button>
          <button
            type="button"
            onClick={() => setPairingOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Pair Android (QR)</span>
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{open ? 'Hide CSV' : 'CSV Import'}</span>
          </button>
        </div>
      </div>

      {/* Real-time Incoming Punches Stream */}
      {recentPunches.length > 0 && (
        <div className="border-t border-slate-100 pt-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5">
            <span className="font-medium text-slate-700">Latest live-synced punches</span>
            <button
              type="button"
              onClick={() => setAttendanceAppMode(true, 'LIVE')}
              className="font-medium text-[#167c73] hover:underline whitespace-nowrap"
            >
              View full live feed
            </button>
          </div>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-[#f7f8fa]/70">
            {recentPunches.map((punch) => (
              <div
                key={punch.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#1c1e21]">{punch.personName}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-500">
                    {punch.personCode}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                  <span
                    className={`font-semibold ${
                      punch.status === 'LATE'
                        ? 'text-amber-700'
                        : punch.status === 'ABSENT'
                          ? 'text-rose-700'
                          : 'text-[#167c73]'
                    }`}
                  >
                    {punch.direction === 'OUT' ? 'OUT' : punch.status}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{METHOD_LABELS[punch.method]}</span>
                  {typeof punch.matchConfidencePct === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{punch.matchConfidencePct}%</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatPunchTime(punch.punchedAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {lastResult && (
        <p className="text-xs text-[#0d4f49]">
          Synced {lastResult.matched} punch records ({lastResult.skipped} unmatched) for{' '}
          {defaultDate}.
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
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => downloadBulkTemplate('xlsx', `${activeTenant.shortCode}_Biometric_${kind}`, 'Punch Log', [{ key: 'code', label: kind === 'STUDENT' ? 'RollNo' : 'EmpCode', required: true, example: kind === 'STUDENT' ? (state.students[0]?.pinOrRollNo ?? '23001-CM-001') : (state.employees[0]?.employeeCode ?? 'EMP-101') }, { key: 'date', label: 'Date', example: defaultDate }, { key: 'status', label: 'Status', example: 'PRESENT' }])} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73]"><Download className="h-3 w-3" aria-hidden="true" />Template (.xlsx)</button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#167c73] bg-white px-2.5 py-1 text-[11px] font-medium text-[#167c73] hover:bg-[#f0f2f5]"><Upload className="h-3 w-3" aria-hidden="true" />Upload .xlsx/.csv<input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" className="hidden" onChange={(e) => void handleUploadPunchFile(e)} /></label>
          </div>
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

      <AndroidPairingModal
        open={pairingOpen}
        onClose={() => setPairingOpen(false)}
        defaultTarget={kind === 'STUDENT' ? 'KIOSK' : 'PUNCH'}
      />
    </div>
  );
};
