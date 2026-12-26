import React from 'react';
import { Printer, X } from 'lucide-react';
import { useErp } from '../state/ErpContext';
import { PrintableDocumentPayload } from '../types/erp';
import { PersonAvatar } from './PersonAvatar';

const OFFICE_LABELS: Record<PrintableDocumentPayload['kind'], string> = {
  HALL_TICKET: 'Exam Office',
  FEE_RECEIPT: 'Accounts Office',
  CERTIFICATE: 'Academic Office',
  ID_CARD: 'Campus Office',
  PAYSLIP: 'Accounts / Payroll Office',
  GATE_PASS: 'Main Gate / Hostel Desk',
  BUS_PASS: 'Transport Office',
  PURCHASE_ORDER: 'Stores / Purchase Office',
  GRN: 'Stores Office',
  ISSUE_SLIP: 'Stores Office',
  OFFER_LETTER: 'Admissions Office',
  NO_DUES: 'Academic Office',
  RELIEVING_LETTER: 'Career / Training Office',
  PARTICIPATION_CERT: 'Student Activities Office',
};

export const PrintableDocumentModal: React.FC = () => {
  const { printableDoc, setPrintableDoc } = useErp();

  if (!printableDoc) return null;

  const scheduleHeading =
    printableDoc.kind === 'HALL_TICKET'
      ? 'Exam Schedule'
      : printableDoc.kind === 'CERTIFICATE'
        ? 'Term Record'
        : 'Details';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="printable-doc-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 id="printable-doc-title" className="text-sm font-semibold text-slate-900">
            Document Preview · {printableDoc.serialNo}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / Save PDF
            </button>
            <button
              type="button"
              aria-label="Close document preview"
              onClick={() => setPrintableDoc(null)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div id="printable-document-sheet" className="overflow-y-auto p-6 space-y-5">
          <div className="border-b-2 border-[#167c73] pb-4 flex items-center justify-between gap-4">
            <div className={printableDoc.photoUrl ? 'text-left' : 'w-full text-center'}>
              <p className="text-xs font-medium text-[#167c73]">{printableDoc.subtitle}</p>
              <h3 className="mt-1 text-xl font-bold tracking-tight text-[#1c1e21]">
                {printableDoc.title}
              </h3>
              <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                Ref: {printableDoc.serialNo} · Issued: {printableDoc.issuedDate}
              </p>
            </div>
            {printableDoc.photoUrl && (
              <PersonAvatar
                name={printableDoc.photoName ?? printableDoc.title}
                photoUrl={printableDoc.photoUrl}
                size="xl"
                className="rounded-lg border-2 border-[#b7dcd8]"
              />
            )}
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 text-sm">
            {printableDoc.fields.map((field) => (
              <div key={field.label} className="border-b border-slate-100 pb-2">
                <dt className="text-xs text-slate-500">{field.label}</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{field.value}</dd>
              </div>
            ))}
          </dl>

          {printableDoc.scheduleRows && printableDoc.scheduleRows.length > 0 && (
            <div className="pt-2">
              <h4 className="text-xs font-semibold text-slate-700 mb-2">{scheduleHeading}</h4>
              <table className="w-full border border-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2">Date</th>
                    <th className="border-b border-slate-200 px-3 py-2">Session</th>
                    <th className="border-b border-slate-200 px-3 py-2">Subject</th>
                    <th className="border-b border-slate-200 px-3 py-2">Hall</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {printableDoc.scheduleRows.map((row) => (
                    <tr key={`${row.code}-${row.date}`}>
                      <td className="px-3 py-2 font-mono tabular-nums">{row.date}</td>
                      <td className="px-3 py-2 font-mono">{row.session}</td>
                      <td className="px-3 py-2">
                        {row.code} — {row.subject}
                      </td>
                      <td className="px-3 py-2 font-mono">{row.room}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col gap-4 border-t border-slate-200 pt-4 sm:flex-row sm:items-end sm:justify-between">
            <p className="text-xs text-slate-600 max-w-md">{printableDoc.footerNote}</p>
            <div className="text-right shrink-0">
              {printableDoc.barcodeValue && (
                <div className="mb-2 inline-block border border-slate-300 px-3 py-1 font-mono text-xs tracking-widest text-slate-900">
                  ||{printableDoc.barcodeValue}||
                </div>
              )}
              <div className="text-xs font-semibold text-slate-900">Authorized Signatory</div>
              <div className="text-[11px] text-slate-500">
                {OFFICE_LABELS[printableDoc.kind] ?? 'Campus Office'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
