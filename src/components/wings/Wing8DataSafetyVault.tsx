import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderUp,
  HardDrive,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import {
  BACKUP_SCHEMA_VERSION,
  buildDisasterRecoveryManifest,
  buildFullCampusExcelArchive,
  buildPortableRecoveryJson,
} from '../../utils/dataContinuity';
import { triggerBinaryDownload, triggerFileDownload } from '../../utils/downloads';
import {
  DriveUploadResult,
  saveCampusBackupToGoogleDrive,
} from '../../utils/googleDriveExport';
import {
  listVaultCheckpoints,
  loadCheckpointState,
  saveCheckpointToVault,
  VaultCheckpointMeta,
} from '../../utils/localVault';

export interface Wing8DataSafetyVaultProps {
  mode?: 'BACKUP' | 'RESTORE' | 'ALL';
}

export const Wing8DataSafetyVault: React.FC<Wing8DataSafetyVaultProps> = ({ mode = 'ALL' }) => {
  const {
    state,
    activeTenant,
    authUser,
    driveAccessToken,
    clearDriveAccessToken,
    cloudSyncStatus,
    lastCloudSyncAt,
    signInWithGoogle,
    markPortableBackupCompleted,
    importWorkspaceJson,
    resetWorkspace,
  } = useErp();

  const [restoreFeedback, setRestoreFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Google Drive Backup Confirmation Modal state
  const [showDriveConfirm, setShowDriveConfirm] = useState(false);
  const [driveRootFolder, setDriveRootFolder] = useState('classturn erp');
  const [driveSubFolder, setDriveSubFolder] = useState('Campus Disaster Recovery Backups');
  const [driveUploading, setDriveUploading] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveResult, setDriveResult] = useState<DriveUploadResult | null>(null);
  const [checkpoints, setCheckpoints] = useState<VaultCheckpointMeta[]>([]);

  useEffect(() => {
    void listVaultCheckpoints().then(setCheckpoints);
  }, [state.auditLogs.length]);

  const handleCreateManualCheckpoint = async () => {
    await saveCheckpointToVault(state, 'Manual Safe Point');
    const updated = await listVaultCheckpoints();
    setCheckpoints(updated);
    setRestoreFeedback({
      ok: true,
      message: 'Local crash-proof checkpoint saved to browser IndexedDB vault.',
    });
  };

  const handleRestoreCheckpoint = async (chk: VaultCheckpointMeta) => {
    const raw = await loadCheckpointState(chk.id);
    if (!raw) {
      setRestoreFeedback({ ok: false, message: 'Checkpoint data could not be read.' });
      return;
    }
    const res = importWorkspaceJson(raw);
    setRestoreFeedback({
      ok: res.ok,
      message: res.ok
        ? `Restored local checkpoint (${chk.savedAt.slice(0, 16).replace('T', ' ')}) successfully.`
        : res.error ?? 'Failed to restore checkpoint.',
    });
  };

  const manifest = useMemo(
    () => buildDisasterRecoveryManifest(state, activeTenant),
    [state, activeTenant]
  );

  const dateStamp = new Date().toISOString().slice(0, 10);
  const expectedJsonFilename = `${activeTenant.shortCode}_DisasterRecovery_${dateStamp}.json`;
  const expectedXlsxFilename = `${activeTenant.shortCode}_FullCampus_MasterArchive_${dateStamp}.xlsx`;

  const handleDownloadExcelArchive = () => {
    const { filename, bytes } = buildFullCampusExcelArchive(state, activeTenant);
    triggerBinaryDownload(
      filename,
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    markPortableBackupCompleted('Excel (.xlsx) Master Archive');
  };

  const handleDownloadVerifiedJson = () => {
    const { filename, jsonText } = buildPortableRecoveryJson(state, activeTenant);
    triggerFileDownload(filename, jsonText, 'application/json;charset=utf-8');
    markPortableBackupCompleted('Checksum-Verified JSON');
  };

  const handleUploadRecoveryFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importWorkspaceJson(String(reader.result ?? ''));
      setRestoreFeedback({
        ok: res.ok,
        message: res.ok
          ? `Snapshot "${file.name}" verified and restored. Use Undo in the top bar if you need to revert.`
          : res.error ?? 'Restore failed: file failed integrity validation.',
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmDriveBackup = async () => {
    setDriveError(null);
    setDriveUploading(true);
    try {
      let token = driveAccessToken;
      if (!token) {
        token = await signInWithGoogle();
      }
      if (!token) {
        setDriveError(
          'Google Drive permission was not granted. Please sign in with Google and allow Drive access.'
        );
        setDriveUploading(false);
        return;
      }

      const jsonPkg = buildPortableRecoveryJson(state, activeTenant);
      const xlsxPkg = buildFullCampusExcelArchive(state, activeTenant);

      const result = await saveCampusBackupToGoogleDrive(token, {
        rootFolderName: driveRootFolder,
        subFolderName: driveSubFolder,
        jsonFilename: jsonPkg.filename,
        jsonContent: jsonPkg.jsonText,
        xlsxFilename: xlsxPkg.filename,
        xlsxBytes: xlsxPkg.bytes,
      });

      setDriveResult(result);
      setShowDriveConfirm(false);
      markPortableBackupCompleted(`Google Drive (${result.rootFolderName}/${result.subFolderName})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive upload failed.';
      if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
        clearDriveAccessToken();
      }
      setDriveError(msg);
    } finally {
      setDriveUploading(false);
    }
  };

  const showBackup = mode === 'ALL' || mode === 'BACKUP';
  const showRestore = mode === 'ALL' || mode === 'RESTORE';

  return (
    <div className="space-y-6">
      {/* ANTI-COLLAPSE DATA CONTINUITY & ZERO-LOCK-IN ASSURANCE */}
      {showBackup && (
        <section className="rounded-xl border border-[#b7dcd8] bg-white p-5 space-y-5">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-[#167c73] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Backup Vault
                </h2>
                <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                  You own 100% of your data in standard Excel (.xlsx) and verified JSON files — always readable in Excel, LibreOffice, or Google Drive.
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6]/70 px-3.5 py-2 text-right shrink-0">
              <div className="text-[11px] font-medium text-[#11635b]">Protected Records</div>
              <div className="font-mono text-lg font-semibold text-[#0d4f49] tabular-nums">
                {manifest.totalProtectedRecords.toLocaleString()}
              </div>
              <div className="text-[10px] font-mono text-[#11635b]">
                {state.lastPortableBackupAt
                  ? `Last backup: ${state.lastPortableBackupAt.replace('T', ' ').slice(0, 16)} UTC`
                  : 'No backup downloaded yet'}
              </div>
            </div>
          </div>

          {/* 3 Independent Redundancy Layers */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-[#f7f8fa]/70 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <HardDrive className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                  1 · Offline Local Save
                </span>
                <span className="font-mono text-[11px] font-semibold text-emerald-700">ACTIVE</span>
              </div>
              <p className="text-xs text-slate-600">
                Instant local auto-save with 1-click Undo. Safe during power or internet cuts.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#f7f8fa]/70 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Cloud className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                  2 · Cloud Sync
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold ${
                    authUser ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {authUser ? cloudSyncStatus.toUpperCase() : 'OPTIONAL'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {authUser
                  ? `Synced to ${authUser.email}${
                      lastCloudSyncAt ? ` (${lastCloudSyncAt.slice(11, 19)} UTC)` : ''
                    } with Audit Logs.`
                  : 'Sign in with Google for live multi-device cloud sync.'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#f7f8fa]/70 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#167c73]" aria-hidden="true" />
                  3 · Excel / Google Drive
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#167c73]">
                  ZERO LOCK-IN
                </span>
              </div>
              <p className="text-xs text-slate-600">
                10-sheet Excel (.xlsx) and verified JSON saved locally or to your Google Drive.
              </p>
            </div>
          </div>

          {/* Protected Record Counts Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            {[
              ['Students', manifest.counts.students],
              ['Staff', manifest.counts.employees],
              ['Fee Ledgers', manifest.counts.feeDues],
              ['Receipts', manifest.counts.feePayments + manifest.counts.feeRefunds],
              ['Transcripts', manifest.counts.transcriptArchive],
              ['Audit Logs', manifest.counts.auditLogs],
            ].map(([label, count]) => (
              <div key={String(label)} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="text-[11px] text-slate-500">{label}</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {count}
                </div>
              </div>
            ))}
          </div>

          {/* Primary Export & Google Drive Backup Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleDownloadExcelArchive}
              className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Download 10-Sheet Excel Archive (.xlsx)
            </button>

            <button
              type="button"
              onClick={handleDownloadVerifiedJson}
              className="inline-flex items-center gap-2 rounded-lg border border-[#167c73] bg-white px-4 py-2 text-xs font-medium text-[#167c73] hover:bg-[#edf7f6] whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Verified Recovery JSON
            </button>

            <button
              type="button"
              onClick={() => {
                setDriveError(null);
                setShowDriveConfirm(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <FolderUp className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              Backup Live Campus to My Google Drive
            </button>
          </div>

          {driveResult && (
            <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Campus Disaster Recovery Backup Saved to Google Drive!
                  </p>
                  <p className="text-emerald-800">
                    Saved {driveResult.uploadedFiles.map((f) => f.name).join(', ')} inside{' '}
                    <span className="font-mono">
                      {driveResult.rootFolderName} / {driveResult.subFolderName}
                    </span>
                  </p>
                </div>
              </div>
              <a
                href={driveResult.subFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
              >
                Open Backup Folder
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
        </section>
      )}

      {/* CHECKSUM-VERIFIED RESTORE & DEMO RESET */}
      {showRestore && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Restore Snapshot
            </h2>
            <p className="mt-1 text-xs text-slate-600 max-w-2xl">
              Restore any <span className="font-mono">{BACKUP_SCHEMA_VERSION}</span> or legacy ClassTurn JSON snapshot. Tampered or corrupted files are automatically blocked before overwriting data, and every restore is Undo-protected.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50">
              <Upload className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
              <span>Restore Verified JSON Snapshot</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleUploadRecoveryFile}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={resetWorkspace}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset 560-Student Demo Data
            </button>
          </div>
          {restoreFeedback && (
            <p
              role={restoreFeedback.ok ? 'status' : 'alert'}
              className={`text-xs font-medium ${
                restoreFeedback.ok ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {restoreFeedback.message}
            </p>
          )}
        </section>
      )}

      {/* MANDATORY GOOGLE DRIVE WRITE CONFIRMATION MODAL */}
      {/* Local Crash-Proof Auto-Checkpoints (IndexedDB) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Crash-Proof Local Auto-Checkpoints (IndexedDB Vault)
              </h3>
              <p className="text-xs text-slate-500">
                Rolling verified copies stored safely in this device&apos;s high-capacity vault.
                Survives browser crashes, offline outages, and storage limits.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCreateManualCheckpoint()}
            className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3 py-1.5 text-xs font-semibold text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
          >
            Save Checkpoint Now
          </button>
        </div>

        {checkpoints.length === 0 ? (
          <p className="text-xs text-slate-500">
            First automatic checkpoint saves after your next edit, or click Save Checkpoint Now.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {checkpoints.map((chk) => (
              <div
                key={chk.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">{chk.label}</span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {chk.savedAt.slice(0, 16).replace('T', ' ')}
                  </span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span className="text-slate-600">
                    {chk.tenantName} ({chk.studentCount} students)
                  </span>
                  <span className="ml-2 font-mono text-[10px] text-slate-400">
                    {chk.checksum}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRestoreCheckpoint(chk)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {showDriveConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-backup-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-semibold text-[#167c73]">
                  Google Drive Disaster Recovery Confirmation
                </p>
                <h3
                  id="drive-backup-confirm-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Confirm Campus Backup Upload to Your Google Drive
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close Google Drive backup confirmation"
                onClick={() => !driveUploading && setShowDriveConfirm(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="drv-bkp-root"
                  className="block text-xs font-medium text-slate-700"
                >
                  Parent Google Drive Folder
                </label>
                <input
                  id="drv-bkp-root"
                  type="text"
                  value={driveRootFolder}
                  onChange={(e) => setDriveRootFolder(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label
                  htmlFor="drv-bkp-sub"
                  className="block text-xs font-medium text-slate-700"
                >
                  Backup Subfolder Name
                </label>
                <input
                  id="drv-bkp-sub"
                  type="text"
                  value={driveSubFolder}
                  onChange={(e) => setDriveSubFolder(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
              <p className="font-semibold text-slate-900">
                Files that will be created / updated in your Google Drive:
              </p>
              <ul className="list-disc pl-4 space-y-1 font-mono text-slate-700">
                <li>{expectedXlsxFilename} (10-sheet Excel Master Archive)</li>
                <li>{expectedJsonFilename} (Checksum-Verified Full Restore Snapshot)</li>
              </ul>
              <p className="text-[11px] text-slate-500 pt-1">
                Account: {authUser ? authUser.email : 'Will prompt Google Sign-In and Drive approval'}
              </p>
            </div>

            {driveError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {driveError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={driveUploading}
                onClick={() => setShowDriveConfirm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={driveUploading}
                onClick={() => void handleConfirmDriveBackup()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-60"
              >
                {driveUploading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Uploading Backup...
                  </>
                ) : (
                  <>
                    <FolderUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {driveAccessToken
                      ? 'Save to Google Drive'
                      : 'Sign in with Google'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
