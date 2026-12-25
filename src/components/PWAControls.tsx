import React from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, installApp } = usePWAInstall();

  if (isInstalled || !isInstallable) return null;

  return (
    <button
      type="button"
      onClick={installApp}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#167c73]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#167c73] hover:bg-[#edf7f6]"
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Install Mobile App</span>
    </button>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950 shadow-sm"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <span>You are offline — changes save locally and sync when reconnected.</span>
    </div>
  );
};
