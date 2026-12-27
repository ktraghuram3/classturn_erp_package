import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderUp,
  HardDrive,
  History,
  LifeBuoy,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { SupportTicketCategory, UserRoleName } from '../../types/erp';
import { LOGIN_ROLE_GROUPS } from '../../utils/instituteTerminology';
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
    cloudInstituteId,
    cloudServerRole,
    cloudInvites,
    signInWithGoogle,
    refreshFromCloud,
    revokeCloudInvite,
    triggerCloudSnapshot,
    toggleRoleLock,
    upsertInstituteMember,
    toggleInstituteMemberActive,
    submitSupportTicket,
    updateSupportTicketStatus,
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
  const [snapshotBusy, setSnapshotBusy] = useState(false);

  // Delegated Per-College Member Directory state
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberRole, setMemberRole] = useState<UserRoleName>('Faculty');
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);
  const [confirmResetBlank, setConfirmResetBlank] = useState(false);
  const [refreshingCloud, setRefreshingCloud] = useState(false);
  const [copiedInviteKey, setCopiedInviteKey] = useState<string | null>(null);

  // Self-Service Support & Ticket Deflection Desk state
  const [ticketCategory, setTicketCategory] = useState<SupportTicketCategory>('FEE_UTR');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');

  const canManageGovernance =
    state.activeRole === 'Super Admin' || state.activeRole === 'Principal';
  const members = state.instituteMembers ?? [];
  const supportTickets = state.supportTickets ?? [];
  const deflectedCount = supportTickets.filter((t) => t.autoDeflected).length;
  const collegeQueueCount = supportTickets.filter((t) => t.status === 'OPEN_COLLEGE').length;
  const platformEscalatedCount = supportTickets.filter(
    (t) => t.status === 'ESCALATED_PLATFORM'
  ).length;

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

  const handleDownloadExcelArchive = async () => {
    const { filename, bytes } = await buildFullCampusExcelArchive(state, activeTenant);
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
        token = await signInWithGoogle({ includeDrive: true });
      }
      if (!token) {
        setDriveError(
          'Google Drive permission was not granted. Please sign in with Google and allow Drive access.'
        );
        setDriveUploading(false);
        return;
      }

      const jsonPkg = buildPortableRecoveryJson(state, activeTenant);
      const xlsxPkg = await buildFullCampusExcelArchive(state, activeTenant);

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

  const handleDownloadArchivedSamplePack = async () => {
    setArchiveBusy(true);
    setArchiveNotice(null);
    try {
      const [{ createInitialSeedState }, { buildDemoAccountsDirectory }] = await Promise.all([
        import('../../data/seedData'),
        import('../../utils/demoAccounts'),
      ]);
      const archivedState = createInitialSeedState();
      const archivedPersonas = buildDemoAccountsDirectory(archivedState);
      const payload = JSON.stringify(
        {
          archiveType: 'CLASSTURN_RETIRED_SAMPLE_PACK_V1',
          exportedAt: new Date().toISOString(),
          summary: {
            students: archivedState.students.length,
            employees: archivedState.employees.length,
            personas: archivedPersonas.length,
          },
          personas: archivedPersonas,
          state: archivedState,
        },
        null,
        2
      );
      triggerFileDownload(
        `ClassTurn_Archived_SampleData_Personas_${dateStamp}.json`,
        payload,
        'application/json;charset=utf-8'
      );
      setArchiveNotice('Archived sample dataset, personas, and avatar mappings downloaded.');
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleSaveArchivedSampleToDrive = async () => {
    setArchiveBusy(true);
    setArchiveNotice(null);
    try {
      let token = driveAccessToken;
      if (!token) {
        token = await signInWithGoogle({ includeDrive: true });
      }
      if (!token) {
        setArchiveNotice('Sign in with Google and grant Drive access to save the archive.');
        return;
      }
      const [{ createInitialSeedState }, { buildDemoAccountsDirectory }] = await Promise.all([
        import('../../data/seedData'),
        import('../../utils/demoAccounts'),
      ]);
      const archivedState = createInitialSeedState();
      const archivedTenant = archivedState.tenants[0];
      const archivedPersonas = buildDemoAccountsDirectory(archivedState);
      const xlsxPkg = await buildFullCampusExcelArchive(archivedState, archivedTenant);
      const jsonContent = JSON.stringify(
        {
          archiveType: 'CLASSTURN_RETIRED_SAMPLE_PACK_V1',
          exportedAt: new Date().toISOString(),
          personas: archivedPersonas,
          state: archivedState,
        },
        null,
        2
      );
      const result = await saveCampusBackupToGoogleDrive(token, {
        rootFolderName: driveRootFolder,
        subFolderName: 'Archived Sample Data & Personas',
        jsonFilename: `ClassTurn_Archived_SampleData_Personas_${dateStamp}.json`,
        jsonContent,
        xlsxFilename: `ClassTurn_Archived_SampleData_${dateStamp}.xlsx`,
        xlsxBytes: xlsxPkg.bytes,
      });
      setArchiveNotice(
        `Saved archived sample dataset & personas to Google Drive (${result.rootFolderName} / ${result.subFolderName}).`
      );
    } catch (err) {
      setArchiveNotice(
        err instanceof Error ? err.message : 'Unable to upload archive to Google Drive.'
      );
    } finally {
      setArchiveBusy(false);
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

      {/* CHECKSUM-VERIFIED RESTORE & CLEAN RESET */}
      {showRestore && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Restore Snapshot
            </h2>
            <p className="mt-1 text-xs text-slate-600 max-w-2xl">
              Restore any <span className="font-mono">{BACKUP_SCHEMA_VERSION}</span> ClassTurn JSON snapshot. Tampered or corrupted files are automatically blocked before overwriting data, and every restore is Undo-protected.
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
            {!confirmResetBlank ? (
              <button
                type="button"
                onClick={() => setConfirmResetBlank(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Clear Workspace Records
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900">
                <span className="font-medium">Clear all records to blank?</span>
                <button
                  type="button"
                  onClick={() => {
                    resetWorkspace();
                    setConfirmResetBlank(false);
                  }}
                  className="rounded-md bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-800"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetBlank(false)}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                >
                  Cancel
                </button>
              </div>
            )}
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

      {/* ARCHIVED SAMPLE DATASET & PERSONAS — KEPT STRICTLY OUTSIDE LIVE ERP */}
      {showBackup && canManageGovernance && (
        <section className="rounded-xl border border-slate-200 bg-[#f7f8fa]/70 p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Archived Reference Pack (Google Drive / Offline)
            </h3>
            <p className="mt-1 text-xs text-slate-600 max-w-2xl">
              Your retired sample college dataset, personas, and portrait mappings are kept separate from this live production ERP. Save them directly to a dedicated Google Drive folder or download locally whenever needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={archiveBusy}
              onClick={() => void handleSaveArchivedSampleToDrive()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#167c73] bg-white px-3.5 py-2 text-xs font-medium text-[#167c73] hover:bg-[#edf7f6] disabled:opacity-50 whitespace-nowrap"
            >
              <FolderUp className="h-3.5 w-3.5" aria-hidden="true" />
              {archiveBusy ? 'Packaging...' : 'Save Archived Sample Pack to My Google Drive'}
            </button>
            <button
              type="button"
              disabled={archiveBusy}
              onClick={() => void handleDownloadArchivedSamplePack()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Archived Pack (.json)
            </button>
          </div>
          {archiveNotice && (
            <p role="status" className="text-xs font-medium text-[#0d4f49]">
              {archiveNotice}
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

      {/* MULTI-USER GOVERNANCE, LIVE ROLE LOCK & AUTOMATED CLOUD SNAPSHOTS */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Users className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Multi-User Security, Live Role Lock &amp; Automated Cloud Snapshots
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Per-record Firestore sync with atomic optimistic locking prevents clerk overwrites. Delegate role access inside each college so 1 solo owner can run 50+ colleges cleanly.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canManageGovernance}
              onClick={() => toggleRoleLock(!state.roleLockEnabled)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap disabled:opacity-50 ${
                state.roleLockEnabled
                  ? 'border-[#167c73] bg-[#167c73] text-white hover:bg-[#11635b]'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {state.roleLockEnabled ? (
                <>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Role Lock: ON
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  Enable Live Role Lock
                </>
              )}
            </button>
            <button
              type="button"
              disabled={refreshingCloud || !authUser}
              onClick={async () => {
                setRefreshingCloud(true);
                try {
                  await refreshFromCloud();
                } finally {
                  setRefreshingCloud(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingCloud ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {refreshingCloud ? 'Refreshing...' : 'Refresh Cloud Data'}
            </button>
            <button
              type="button"
              disabled={snapshotBusy}
              onClick={async () => {
                setSnapshotBusy(true);
                try {
                  await triggerCloudSnapshot('MANUAL');
                  const updated = await listVaultCheckpoints();
                  setCheckpoints(updated);
                } finally {
                  setSnapshotBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3 py-1.5 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap disabled:opacity-50"
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              {snapshotBusy ? 'Snapshotting...' : 'Record Cloud Snapshot'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Shared Cloud Institute</div>
            <div className="mt-0.5 truncate font-mono font-semibold text-slate-900">
              {cloudInstituteId
                ? `${cloudInstituteId} (${cloudServerRole ?? state.activeRole})`
                : 'Local Mode (Sign in to sync)'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Automated Daily Cloud Snapshot</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
              {state.lastAutoCloudSnapshotAt
                ? `${state.lastAutoCloudSnapshotAt.replace('T', ' ').slice(0, 16)} UTC`
                : 'Scheduled on next cloud sign-in'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Delegated Campus Accounts</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
              {members.filter((m) => m.isActive).length} active ·{' '}
              {cloudInvites.filter((i) => i.status === 'PENDING').length} pending invites
            </div>
          </div>
        </div>

        {/* Delegated Per-College Member Provisioning & Multi-Device Cloud Invites */}
        {canManageGovernance && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!memberName.trim() || !memberEmail.trim()) return;
              upsertInstituteMember({
                displayName: memberName.trim(),
                email: memberEmail.trim(),
                role: memberRole,
                password: memberPassword.trim() || undefined,
                isActive: true,
              });
              setMemberName('');
              setMemberEmail('');
              setMemberPassword('');
            }}
            className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 md:grid-cols-12"
          >
            <input
              type="text"
              aria-label="Member full name"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="Staff / Faculty / Student Full Name"
              className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="email"
              aria-label="Member email address"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="person@institution.edu.in"
              className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
            />
            <input
              type="password"
              aria-label="Optional local password"
              value={memberPassword}
              onChange={(e) => setMemberPassword(e.target.value)}
              placeholder="Optional local password"
              className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Assigned server role"
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as UserRoleName)}
              className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
            >
              {LOGIN_ROLE_GROUPS.map((grp) => (
                <optgroup key={grp.group} label={grp.group}>
                  {grp.roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button
              type="submit"
              className="md:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite &amp; Assign
            </button>
          </form>
        )}

        {members.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">Member</th>
                  <th className="px-3.5 py-2.5">Assigned Role</th>
                  <th className="px-3.5 py-2.5">Cloud Invite Status</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {members.map((m) => {
                  const matchedInvite = cloudInvites.find(
                    (inv) => inv.emailLower === m.email.toLowerCase()
                  );
                  const statusLabel = !m.isActive
                    ? 'REVOKED'
                    : matchedInvite?.status === 'ACCEPTED'
                      ? 'JOINED (CLOUD)'
                      : matchedInvite?.status === 'PENDING' || m.cloudStatus === 'PENDING_INVITE'
                        ? 'INVITE PENDING'
                        : 'LOCAL ONLY';
                  const statusClass = !m.isActive
                    ? 'text-red-700'
                    : statusLabel === 'JOINED (CLOUD)'
                      ? 'text-emerald-700'
                      : statusLabel === 'INVITE PENDING'
                        ? 'text-amber-700'
                        : 'text-slate-600';
                  const inviteCopyText = `You are invited to ${activeTenant.name} on ClassTurn ERP as ${m.role}.\n1. Open: ${typeof window !== 'undefined' ? window.location.origin : ''}\n2. Click "Join Invited College" (or "Continue with Google") using your invited email: ${m.email}`;
                  return (
                    <tr key={m.uid}>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-slate-900">{m.displayName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{m.email}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-slate-800">{m.role}</td>
                      <td className="px-3.5 py-2.5 font-semibold">
                        <span className={statusClass}>{statusLabel}</span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {m.isActive && (
                            <button
                              type="button"
                              onClick={() => {
                                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                  void navigator.clipboard.writeText(inviteCopyText);
                                }
                                setCopiedInviteKey(m.uid);
                                window.setTimeout(() => setCopiedInviteKey(null), 2000);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[#b7dcd8] bg-[#edf7f6] px-2.5 py-1 text-[11px] font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
                            >
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              {copiedInviteKey === m.uid ? 'Copied!' : 'Copy Invite'}
                            </button>
                          )}
                          {canManageGovernance && (
                            <button
                              type="button"
                              onClick={() => toggleInstituteMemberActive(m.uid)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              {m.isActive ? 'Revoke Access' : 'Restore'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {canManageGovernance && cloudInvites.filter((i) => i.status === 'PENDING').length > 0 && (
          <div className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6]/50 p-3.5 text-xs space-y-2">
            <div className="font-semibold text-[#0d4f49]">
              Active Cloud Invites Waiting for First Sign-In
            </div>
            <div className="divide-y divide-[#b7dcd8]/60">
              {cloudInvites
                .filter((i) => i.status === 'PENDING')
                .map((inv) => (
                  <div
                    key={inv.inviteId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{inv.displayName}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="font-mono text-slate-700">{inv.emailLower}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="font-medium text-[#167c73]">{inv.role}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void revokeCloudInvite(inv.inviteId)}
                      className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Cancel Invite
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* SELF-SERVICE SUPPORT & TICKET DEFLECTION DESK (SOLO-OPERATOR SCALING) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <LifeBuoy className="mt-0.5 h-4 w-4 text-[#167c73] shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Self-Service Helpdesk &amp; Delegated College Support Queue
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Routine campus issues auto-resolve instantly; college-specific requests route to the College Super Admin before ever escalating to the Platform Owner.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
            <div>
              <span className="text-slate-500">Auto-Deflected: </span>
              <span className="font-semibold text-emerald-700">{deflectedCount}</span>
            </div>
            <div>
              <span className="text-slate-500">College Admin: </span>
              <span className="font-semibold text-amber-700">{collegeQueueCount}</span>
            </div>
            <div>
              <span className="text-slate-500">Platform Escalated: </span>
              <span className="font-semibold text-slate-900">{platformEscalatedCount}</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!ticketSubject.trim()) return;
            submitSupportTicket({
              category: ticketCategory,
              subject: ticketSubject.trim(),
              description: ticketDesc.trim() || 'Submitted via self-service helpdesk.',
            });
            setTicketSubject('');
            setTicketDesc('');
          }}
          className="grid grid-cols-1 gap-2 md:grid-cols-12"
        >
          <select
            aria-label="Support issue category"
            value={ticketCategory}
            onChange={(e) => setTicketCategory(e.target.value as SupportTicketCategory)}
            className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="FEE_UTR">Fee Receipt / UTR Verification</option>
            <option value="LOGIN_ACCESS">Login / Role Access Reset</option>
            <option value="ATTENDANCE">Attendance Correction</option>
            <option value="EXAM_HALL_TICKET">Exam Hall Ticket Block</option>
            <option value="BACKUP_SYNC">Backup / Cloud Sync</option>
            <option value="BUG_REPORT">System Bug / College Escalation</option>
          </select>
          <input
            type="text"
            aria-label="Support ticket subject"
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="Short issue summary (e.g., How to verify student UPI UTR?)"
            className="md:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            aria-label="Support ticket details"
            value={ticketDesc}
            onChange={(e) => setTicketDesc(e.target.value)}
            placeholder="Details (optional)"
            className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="md:col-span-2 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
          >
            Get Instant Help
          </button>
        </form>

        {supportTickets.length > 0 && (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {supportTickets.slice(0, 10).map((tk) => (
              <div key={tk.id} className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{tk.subject}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {tk.category} · {tk.createdByRole}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        tk.status === 'RESOLVED'
                          ? 'text-emerald-700'
                          : tk.status === 'ESCALATED_PLATFORM'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {tk.autoDeflected && tk.status === 'RESOLVED'
                        ? 'AUTO-DEFLECTED'
                        : tk.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {tk.resolutionNote && (
                    <p className="text-slate-600">{tk.resolutionNote}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {tk.status !== 'RESOLVED' && canManageGovernance && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSupportTicketStatus(
                          tk.id,
                          'RESOLVED',
                          `Resolved internally by ${state.activeRole}.`
                        )
                      }
                      className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                    >
                      Mark Resolved
                    </button>
                  )}
                  {tk.status !== 'ESCALATED_PLATFORM' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSupportTicketStatus(
                          tk.id,
                          'ESCALATED_PLATFORM',
                          'Escalated to Platform Owner after college-level review.',
                          'PLATFORM_OWNER'
                        )
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Escalate
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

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
