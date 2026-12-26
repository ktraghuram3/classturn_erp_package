import React, { useState } from 'react';
import { CreditCard, ShieldCheck, X } from 'lucide-react';
import { useErp } from '../state/ErpContext';
import { PaymentMode } from '../types/erp';

interface SimulatedOnlinePayModalProps {
  dueId: string | null;
  studentName: string;
  categoryName: string;
  amount: number;
  onClose: () => void;
}

export const SimulatedOnlinePayModal: React.FC<SimulatedOnlinePayModalProps> = ({
  dueId,
  studentName,
  categoryName,
  amount,
  onClose,
}) => {
  const { formatMoney, regionProfile, collectFeePayment } = useErp();
  const [channel, setChannel] = useState<'CARD' | 'UPI' | 'BANK_TRANSFER'>(
    regionProfile.supportsUpiQr ? 'UPI' : 'CARD'
  );
  const [payerLabel, setPayerLabel] = useState(studentName);
  const [referenceInput, setReferenceInput] = useState('');
  const [refError, setRefError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  if (!dueId || amount <= 0) return null;

  const handlePayNow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRef = referenceInput.trim();
    if (cleanRef.length < 6) {
      setRefError('Enter the valid bank UTR, UPI reference, or card authorization code (min 6 characters).');
      return;
    }
    setRefError(null);
    setProcessing(true);
    const mode: PaymentMode =
      channel === 'UPI' ? 'UPI' : channel === 'CARD' ? 'CARD' : 'BANK_TRANSFER';
    collectFeePayment({
      dueId,
      amountPaid: amount,
      paymentMode: mode,
      referenceId: cleanRef,
    });
    setProcessing(false);
    setReferenceInput('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sim-pay-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
            <h2 id="sim-pay-title" className="text-sm font-bold text-slate-900">
              Record Online Fee Payment
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close payment window"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handlePayNow} className="p-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-[#f8fafc] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">{studentName}</p>
              <p className="text-sm font-semibold text-slate-900">{categoryName}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-500">Amount</p>
              <p className="font-mono text-lg font-bold text-[#167c73] tabular-nums">
                {formatMoney(amount)}
              </p>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">
              Payment Channel
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['CARD', 'Debit / Credit Card'],
                  ['UPI', 'UPI / Instant'],
                  ['BANK_TRANSFER', 'Bank Transfer'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannel(key)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    channel === key
                      ? 'border-[#167c73] bg-[#edf7f6] text-[#0d4f49]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="sim-payer-name" className="block text-xs font-medium text-slate-700">
              Payer Name
            </label>
            <input
              id="sim-payer-name"
              type="text"
              required
              value={payerLabel}
              onChange={(e) => setPayerLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="online-pay-ref" className="block text-xs font-medium text-slate-700">
              Transaction UTR / Reference ID
            </label>
            <input
              id="online-pay-ref"
              type="text"
              required
              value={referenceInput}
              onChange={(e) => {
                setReferenceInput(e.target.value);
                setRefError(null);
              }}
              placeholder="Enter 12-digit UTR or gateway transaction ID"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900"
            />
            {refError && <p className="mt-1 text-xs text-rose-700">{refError}</p>}
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[#b7dcd8] bg-[#edf7f6] p-3 text-[11px] text-[#0d4f49]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#167c73]" aria-hidden="true" />
            <span>
              Payment references are queued for bank statement reconciliation in Accounts and logged in the audit ledger.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={processing}
              className="rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] disabled:opacity-50"
            >
              Record {formatMoney(amount)} Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
