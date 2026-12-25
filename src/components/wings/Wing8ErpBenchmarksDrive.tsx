import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  PlayCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { ERP_RESEARCH_PACK, ErpResearchFile } from '../../data/erpBenchmarksLibrary';
import { triggerFileDownload } from '../../utils/downloads';
import {
  DriveAuthExpiredError,
  DriveUploadResult,
  saveErpResearchPackToGoogleDrive,
} from '../../utils/googleDriveExport';

const GoogleMarkSvg: React.FC = () => (
  <svg
    className="h-4 w-4 shrink-0"
    viewBox="0 0 48 48"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const Wing8ErpBenchmarksDrive: React.FC = () => {
  const { authUser, driveAccessToken, clearDriveAccessToken, signInWithGoogle } = useErp();

  const [rootFolderName, setRootFolderName] = useState('classturn erp');
  const [subFolderName, setSubFolderName] = useState('Famous ERP Observations and Manuals');
  const [selectedFileId, setSelectedFileId] = useState<string>(ERP_RESEARCH_PACK[0].id);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [isConnecting, setIsConnecting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    completed: number;
    total: number;
    currentFile: string;
  } | null>(null);
  const [uploadResult, setUploadResult] = useState<DriveUploadResult | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  const selectedFile: ErpResearchFile =
    ERP_RESEARCH_PACK.find((f) => f.id === selectedFileId) ?? ERP_RESEARCH_PACK[0];

  const manualFiles = ERP_RESEARCH_PACK.filter((f) => f.category === 'MANUAL');

  const handleConnectDrive = async () => {
    setIsConnecting(true);
    setDriveError(null);
    try {
      const token = await signInWithGoogle();
      if (!token) {
        setDriveError('Google Drive sign-in was cancelled or blocked. Please allow pop-ups and try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConfirmSaveToDrive = async () => {
    if (!driveAccessToken) {
      setShowConfirmModal(false);
      setDriveError('Please connect Google Drive first.');
      return;
    }
    setShowConfirmModal(false);
    setIsUploading(true);
    setDriveError(null);
    setUploadResult(null);

    try {
      const result = await saveErpResearchPackToGoogleDrive(driveAccessToken, {
        rootFolderName,
        subFolderName,
        files: ERP_RESEARCH_PACK.map((item) => ({
          filename: item.filename,
          content: item.content,
        })),
        onProgress: (completed, total, currentFile) => {
          setUploadProgress({ completed, total, currentFile });
        },
      });
      setUploadResult(result);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearDriveAccessToken();
        setDriveError(err.message);
      } else {
        setDriveError(
          err instanceof Error
            ? err.message
            : 'Could not save files to Google Drive. Please try again.'
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadSingle = (file: ErpResearchFile) => {
    triggerFileDownload(file.filename, file.content, 'text/plain;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      {/* GOOGLE DRIVE SAVE PANEL */}
      <section className="rounded-xl border border-[#b7dcd8] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <FolderPlus className="mt-0.5 h-5 w-5 text-[#167c73] shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#1c1e21]">
                Save ERP Manuals to Google Drive
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 max-w-2xl">
                Locates your existing <span className="font-mono font-medium text-[#1c1e21]">classturn erp</span>{' '}
                folder in Google Drive (or creates it if missing), creates a separate subfolder inside it,
                and saves the complete end-to-end observations text report plus all 6 collected ERP manuals.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadSingle(ERP_RESEARCH_PACK[0])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-xs font-medium text-[#1c1e21] hover:border-[#167c73] hover:bg-[#edf7f6] hover:text-[#167c73] whitespace-nowrap shrink-0 self-start"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Observations .txt
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="drive-root-folder" className="block text-xs font-medium text-slate-700">
              Google Drive Parent Folder
            </label>
            <input
              id="drive-root-folder"
              type="text"
              value={rootFolderName}
              onChange={(e) => setRootFolderName(e.target.value)}
              placeholder="classturn erp"
              className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-sm font-mono text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="drive-sub-folder" className="block text-xs font-medium text-slate-700">
              Separate Subfolder Inside Parent Folder
            </label>
            <input
              id="drive-sub-folder"
              type="text"
              value={subFolderName}
              onChange={(e) => setSubFolderName(e.target.value)}
              placeholder="Famous ERP Observations and Manuals"
              className="mt-1 w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-1.5 text-sm text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#f7f8fa] px-4 py-3">
          <div className="text-xs text-slate-600">
            {driveAccessToken ? (
              <span className="font-medium text-[#0d4f49]">
                Google Drive connected{authUser?.email ? ` · ${authUser.email}` : ''} · Ready to save{' '}
                {ERP_RESEARCH_PACK.length} text files
              </span>
            ) : (
              <span>
                Connect your Google account to save all {ERP_RESEARCH_PACK.length} files directly into{' '}
                <span className="font-mono text-[#1c1e21]">{rootFolderName || 'classturn erp'}</span> /{' '}
                <span className="font-medium text-[#1c1e21]">
                  {subFolderName || 'Famous ERP Observations and Manuals'}
                </span>
                .
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!driveAccessToken ? (
              <button
                type="button"
                disabled={isConnecting}
                onClick={() => void handleConnectDrive()}
                className="inline-flex items-center gap-2.5 rounded-lg border border-[#dadde1] bg-white px-4 py-2 text-xs font-medium text-[#1c1e21] shadow-2xs hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <GoogleMarkSvg />
                <span>{isConnecting ? 'Connecting Google...' : 'Sign in with Google'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isUploading}
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-60 whitespace-nowrap"
              >
                {isUploading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isUploading
                    ? `Saving (${uploadProgress?.completed ?? 0}/${uploadProgress?.total ?? ERP_RESEARCH_PACK.length})...`
                    : `Save All ${ERP_RESEARCH_PACK.length} Files to Google Drive`}
                </span>
              </button>
            )}
          </div>
        </div>

        {isUploading && uploadProgress && (
          <div className="text-xs text-[#11635b] font-mono">
            Uploading {uploadProgress.completed}/{uploadProgress.total}: {uploadProgress.currentFile}
          </div>
        )}

        {driveError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            <span>{driveError}</span>
            {!driveAccessToken && (
              <button
                type="button"
                onClick={() => void handleConnectDrive()}
                className="font-semibold text-red-900 underline whitespace-nowrap"
              >
                Reconnect Google
              </button>
            )}
          </div>
        )}

        {uploadResult && (
          <div className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6]/70 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0d4f49]">
                <CheckCircle2 className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                <span>
                  Saved {uploadResult.uploadedFiles.length} files into Google Drive:{' '}
                  <span className="font-mono">{uploadResult.rootFolderName}</span> /{' '}
                  <span className="font-mono">{uploadResult.subFolderName}</span>
                </span>
              </div>
              <a
                href={uploadResult.subFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                Open Folder in Google Drive
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {uploadResult.uploadedFiles.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[#b7dcd8]/80 bg-white px-2.5 py-1.5 text-[11px]"
                >
                  <span className="truncate font-mono text-[#1c1e21]">{f.name}</span>
                  <span className="text-[10px] font-medium uppercase text-[#167c73] shrink-0">
                    {f.action}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* FAMOUS ERP WALKTHROUGH VIDEOS & COLLECTED MANUALS GRID */}
      <section className="space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#167c73]">
              ERP Reference Manuals ({manualFiles.length})
            </h2>
            <p className="text-xs text-slate-600">
              Open official video tutorials or documentation portals in a new tab, read each structured
              Day-1-to-Year-End manual below, or download .txt copies.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {manualFiles.map((manual) => (
            <article
              key={manual.id}
              className="flex flex-col justify-between rounded-xl border border-[#dadde1] bg-white p-4 shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#167c73]">
                    {manual.platform}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">TXT Manual</span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-[#1c1e21]">{manual.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{manual.summary}</p>
                {manual.videoHighlights && manual.videoHighlights.length > 0 && (
                  <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                    {manual.videoHighlights.map((vid) => (
                      <li key={vid} className="flex items-start gap-1.5">
                        <PlayCircle
                          className="mt-0.5 h-3 w-3 text-[#167c73] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{vid}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                {manual.tutorialSearchUrl && (
                  <a
                    href={manual.tutorialSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-[#edf7f6] px-2 py-1 text-[11px] font-medium text-[#0d4f49] hover:bg-[#d8eeec] whitespace-nowrap"
                  >
                    <PlayCircle className="h-3 w-3" aria-hidden="true" />
                    Videos
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                )}
                {manual.officialManualUrl && (
                  <a
                    href={manual.officialManualUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#ced0d4] bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"
                  >
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    Docs
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedFileId(manual.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#ced0d4] bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"
                >
                  <FileText className="h-3 w-3" aria-hidden="true" />
                  Read
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(manual)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#ced0d4] bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  .txt
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* LIVE DOCUMENT READER */}
      <section className="rounded-xl border border-[#dadde1] bg-white overflow-hidden shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-[#dadde1] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1c1e21]">
              Document Reader · <span className="font-mono text-sm text-[#167c73]">{selectedFile.filename}</span>
            </h2>
            <p className="text-xs text-slate-500">{selectedFile.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select ERP research file or manual"
              value={selectedFile.id}
              onChange={(e) => setSelectedFileId(e.target.value)}
              className="rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1c1e21] focus:border-[#167c73] focus:outline-none"
            >
              {ERP_RESEARCH_PACK.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.filename}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleDownloadSingle(selectedFile)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download File
            </button>
          </div>
        </div>
        <pre className="max-h-[460px] overflow-auto bg-[#f7f8fa] p-5 font-mono text-xs leading-relaxed text-[#1c1e21] whitespace-pre-wrap">
          {selectedFile.content}
        </pre>
      </section>

      {/* MANDATORY CONFIRMATION DIALOG BEFORE SAVING TO GOOGLE DRIVE */}
      {showConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#dadde1] bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 id="drive-confirm-title" className="text-base font-semibold text-[#1c1e21]">
                  Confirm Save to Google Drive
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Review the folder destination and files below before creating or updating them in your Google Drive.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close confirmation modal"
                onClick={() => setShowConfirmModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#f7f8fa] p-3 text-xs space-y-1">
              <div>
                <span className="text-slate-500">Parent Folder:</span>{' '}
                <span className="font-mono font-semibold text-[#1c1e21]">
                  {rootFolderName.trim() || 'classturn erp'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Separate Subfolder:</span>{' '}
                <span className="font-mono font-semibold text-[#167c73]">
                  {subFolderName.trim() || 'Famous ERP Observations and Manuals'}
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">
                Files to create or update ({ERP_RESEARCH_PACK.length}):
              </p>
              <ul className="max-h-44 overflow-y-auto space-y-1 rounded-lg border border-slate-200 p-2.5 font-mono text-[11px] text-slate-700">
                {ERP_RESEARCH_PACK.map((item) => (
                  <li key={item.id}>{item.filename}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="rounded-lg border border-[#ced0d4] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSaveToDrive()}
                className="rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b]"
              >
                Save to Google Drive
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
