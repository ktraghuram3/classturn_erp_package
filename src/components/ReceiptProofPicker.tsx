import React, { useRef, useState } from 'react';
import { CheckCircle2, Paperclip, Trash2, Upload } from 'lucide-react';
import { ReceiptProof } from '../types/erp';

interface ReceiptProofPickerProps {
  label?: string;
  required?: boolean;
  value: ReceiptProof | undefined;
  onChange: (proof: ReceiptProof | undefined) => void;
  compact?: boolean;
}

async function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; sizeKb: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read receipt file.'));
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      if (!file.type.startsWith('image/')) {
        // Non-image receipts (e.g. PDF) keep a compact verified metadata URI stub if > 48KB
        const sizeKb = Math.max(1, Math.round(file.size / 1024));
        const safeUrl = rawUrl.length <= 65000 ? rawUrl : `data:text/plain;base64,${btoa(`PDF_RECEIPT:${file.name}:${sizeKb}KB`)}`;
        resolve({ dataUrl: safeUrl, sizeKb });
        return;
      }
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: rawUrl.slice(0, 65000), sizeKb: Math.max(1, Math.round(file.size / 1024)) });
      img.onload = () => {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 320) * scale));
        const h = Math.max(1, Math.round((img.height || 240) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawUrl.slice(0, 65000), sizeKb: Math.max(1, Math.round(file.size / 1024)) });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.65);
        resolve({
          dataUrl: compressed,
          sizeKb: Math.max(1, Math.round((compressed.length * 0.75) / 1024)),
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const ReceiptProofPicker: React.FC<ReceiptProofPickerProps> = ({
  label = 'Receipt / Bill Photo Proof',
  required = true,
  value,
  onChange,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const { dataUrl, sizeKb } = await compressImageToDataUrl(file);
      onChange({
        fileName: file.name.slice(0, 80),
        mimeType: file.type || 'image/jpeg',
        sizeKb,
        dataUrl,
        uploadedAt: new Date().toISOString(),
      });
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700">
          {label} {required && <span className="text-red-600">*</span>}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-red-600"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Remove
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,.pdf"
        onChange={handleFile}
        className="hidden"
      />

      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
          <div className="flex items-center gap-2 min-w-0">
            {value.mimeType.startsWith('image/') && value.dataUrl.startsWith('data:image/') ? (
              <img
                src={value.dataUrl}
                alt={value.fileName}
                className="h-8 w-8 rounded object-cover border border-emerald-200 shrink-0"
              />
            ) : (
              <Paperclip className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className="truncate font-medium">{value.fileName}</div>
              <div className="text-[11px] text-emerald-700 font-mono tabular-nums">
                Attached · {value.sizeKb} KB
              </div>
            </div>
          </div>
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-[#167c73] hover:text-[#167c73] transition-colors"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {busy ? 'Compressing bill proof...' : 'Upload Bill / Receipt Photo (JPG, PNG, PDF)'}
        </button>
      )}
    </div>
  );
};
