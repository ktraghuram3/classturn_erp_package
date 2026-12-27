import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode, Smartphone, X } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface AndroidPairingModalProps {
  open: boolean;
  onClose: () => void;
  defaultTarget?: 'PUNCH' | 'KIOSK';
}

export const AndroidPairingModal: React.FC<AndroidPairingModalProps> = ({
  open,
  onClose,
  defaultTarget = 'PUNCH',
}) => {
  const { activeTenant, setAttendanceAppMode } = useErp();
  const { isInstallable, isInstalled, installApp } = usePWAInstall();
  const [target, setTarget] = useState<'PUNCH' | 'KIOSK'>(defaultTarget);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const basePath =
    typeof window !== 'undefined'
      ? window.location.pathname.replace(/\/+$/, '')
      : '';
  const appUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${basePath}/?mode=attend${target === 'KIOSK' ? '&tab=kiosk' : ''}`
      : '/erp/?mode=attend';

  useEffect(() => {
    setTarget(defaultTarget);
  }, [defaultTarget, open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void QRCode.toDataURL(appUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [appUrl, open]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pair Android Attendance App"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#dadde1] bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#dadde1] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#edf7f6] text-[#167c73]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-[#1c1e21]">
                Install & Pair Android Attendance App
              </h2>
              <p className="text-xs text-slate-500">
                {activeTenant.name} · Real-time Firestore ERP Sync
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pairing dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTarget('PUNCH')}
              className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                target === 'PUNCH'
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Staff & Student Android App
            </button>
            <button
              type="button"
              onClick={() => setTarget('KIOSK')}
              className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                target === 'KIOSK'
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gate / Classroom Face Kiosk
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:items-center">
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#dadde1] bg-[#f7f8fa] p-4">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Scan on Android to open ClassTurn Attendance App"
                  className="h-44 w-44 rounded-lg border border-white bg-white p-1.5 shadow-2xs"
                />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-white text-slate-400">
                  <QrCode className="h-10 w-10" aria-hidden="true" />
                </div>
              )}
              <p className="mt-2 text-center text-[11px] font-medium text-slate-600">
                Scan with Android Camera or Chrome
              </p>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <p className="font-semibold text-[#1c1e21]">Setup on any Android phone or tablet:</p>
              <ol className="list-decimal space-y-2 pl-4 leading-relaxed">
                <li>Scan the QR code on an Android phone or gate tablet in Chrome.</li>
                <li>
                  Tap <strong className="text-[#1c1e21]">Install App</strong> (or Chrome menu{' '}
                  <span className="font-mono">⋮</span> →{' '}
                  <strong className="text-[#1c1e21]">Add to Home screen</strong>) to run as a
                  standalone Android app.
                </li>
                <li>
                  Sign in with your campus account — every Face, Fingerprint, QR, or Roll punch
                  updates this ERP live.
                </li>
              </ol>
            </div>
          </div>

          {/* Direct URL Copy */}
          <div className="flex items-center gap-2 rounded-xl border border-[#dadde1] bg-[#f7f8fa] px-3 py-2">
            <span className="flex-1 truncate font-mono text-[11px] text-slate-700">{appUrl}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-[#ced0d4] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void installApp()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#167c73] bg-[#edf7f6] px-3.5 py-2 text-xs font-medium text-[#0d4f49] hover:bg-[#dcefeb] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install on This Device</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                setAttendanceAppMode(true, target);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Attendance App Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
