import React from 'react';
import { AlertTriangle, Download, History, RotateCcw } from 'lucide-react';
import {
  exportEmergencySnapshotFromBrowser,
  restoreLastCheckpointToLocalStorage,
} from '../utils/localVault';
import { triggerFileDownload } from '../utils/downloads';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  statusNote: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', statusNote: null };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    let message = 'An unexpected workspace error occurred.';
    if (error instanceof Error) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
        if (parsed && parsed.error) {
          message = `Cloud sync could not complete (${parsed.operationType ?? 'operation'}): ${parsed.error}`;
        } else {
          message = error.message;
        }
      } catch {
        message = error.message;
      }
    }
    return { hasError: true, message, statusNote: null };
  }

  componentDidCatch(error: unknown) {
    console.error('ClassTurn ERP ErrorBoundary caught error:', error);
  }

  handleEmergencyDownload = async () => {
    const snap = await exportEmergencySnapshotFromBrowser();
    if (!snap) {
      this.setState({
        statusNote: 'No local browser snapshot was found to export.',
      });
      return;
    }
    triggerFileDownload(snap.filename, snap.jsonText, 'application/json;charset=utf-8');
    this.setState({
      statusNote: `Emergency backup "${snap.filename}" downloaded safely to your device.`,
    });
  };

  handleRestoreLastCheckpoint = async () => {
    const ok = await restoreLastCheckpointToLocalStorage();
    if (ok) {
      window.location.reload();
      return;
    }
    this.setState({
      statusNote: 'No earlier auto-checkpoint found yet. Use Emergency Backup or Reload.',
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] p-6">
          <div className="w-full max-w-lg rounded-xl border border-[#dadde1] bg-white p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-700">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="font-heading text-base font-bold text-[#1c1e21]">
                Self-Healing Workspace Recovery
              </h1>
            </div>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <p className="rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3.5 py-2.5 text-xs text-[#0d4f49]">
              Your campus records are protected in this device&apos;s local crash-proof vault (and
              Cloud Firestore when signed in). Download an emergency rescue copy or auto-restore the
              last safe checkpoint below.
            </p>
            {this.state.statusNote && (
              <p className="text-xs font-medium text-[#167c73]">{this.state.statusNote}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void this.handleEmergencyDownload()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#11635b]"
              >
                <Download className="h-3.5 w-3.5" />
                Download Emergency Backup
              </button>
              <button
                type="button"
                onClick={() => void this.handleRestoreLastCheckpoint()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#b7dcd8] bg-[#edf7f6] px-3.5 py-2 text-xs font-semibold text-[#0d4f49] hover:bg-[#dcefeb]"
              >
                <History className="h-3.5 w-3.5" />
                Restore Last Checkpoint
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reload ERP
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
