import React, { useState } from 'react';
import { AlertCircle, CalendarClock, CheckCircle2, Download, Plus } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';

const FACILITY_OPTIONS = [
  'Main Auditorium',
  'Seminar Hall A',
  'Smart Lecture Room 204',
  'Innovation Lab',
  'Board Conference Room',
  'Campus Guest Van',
];

const TIME_SLOTS = [
  '09:00 - 11:00',
  '11:00 - 13:00',
  '14:00 - 16:00',
  '16:00 - 18:00',
  'Full Day (09:00 - 17:00)',
];

const EQUIPMENT_CHOICES = ['Projector', 'Wireless Mic', 'PA Sound', 'Livestream Cam', 'AC / Cooling'];

export const Wing6BookingsPanel: React.FC = () => {
  const { state, activeTenant, activeDemoUser, bookFacility, updateFacilityBookingStatus } = useErp();

  const bookingExportHeaders = [
    'Facility',
    'Date',
    'Time Slot',
    'Purpose',
    'Equipment Needed',
    'Booked By',
    'Role',
    'Status',
  ];
  const getBookingExportRows = () =>
    state.facilityBookings.map((b) => [
      b.facilityName,
      b.date,
      b.timeSlot,
      b.purpose,
      b.equipmentNeeded.join('; '),
      b.bookedByName,
      b.bookedByRole,
      b.status,
    ]);

  const [facilityName, setFacilityName] = useState(FACILITY_OPTIONS[0]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [bookedByName, setBookedByName] = useState(
    activeDemoUser?.fullName ?? `${state.activeRole} Desk`
  );
  const [purpose, setPurpose] = useState('');
  const [equipmentNeeded, setEquipmentNeeded] = useState<string[]>(['Projector', 'Wireless Mic']);
  const [conflictError, setConflictError] = useState<string | null>(null);

  const toggleEquip = (item: string) => {
    setEquipmentNeeded((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!purpose.trim() || !bookedByName.trim()) return;
    const res = bookFacility({
      facilityName,
      date,
      timeSlot,
      bookedByName: bookedByName.trim(),
      bookedByRole: state.activeRole,
      purpose: purpose.trim(),
      equipmentNeeded,
    });
    if (!res.ok) {
      setConflictError(res.error ?? 'This facility is already booked for that slot.');
      return;
    }
    setConflictError(null);
    setPurpose('');
  };

  return (
    <section className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#167c73]">
          <CalendarClock className="h-4 w-4" aria-hidden="true" />
          Book a Hall, Lab, or Campus Vehicle
        </div>
        <p className="text-xs text-slate-600">
          Reserve shared campus rooms or vehicles. Automatic conflict detection blocks double bookings for the same facility, date, and time slot.
        </p>

        <form onSubmit={handleBook} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="bk-facility" className="block text-xs font-medium text-slate-700">
                Facility / Vehicle
              </label>
              <select
                id="bk-facility"
                value={facilityName}
                onChange={(e) => {
                  setFacilityName(e.target.value);
                  setConflictError(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {FACILITY_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bk-date" className="block text-xs font-medium text-slate-700">
                Date
              </label>
              <input
                id="bk-date"
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setConflictError(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="bk-slot" className="block text-xs font-medium text-slate-700">
                Time Slot
              </label>
              <select
                id="bk-slot"
                value={timeSlot}
                onChange={(e) => {
                  setTimeSlot(e.target.value);
                  setConflictError(null);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bk-by" className="block text-xs font-medium text-slate-700">
                Booked By
              </label>
              <input
                id="bk-by"
                type="text"
                required
                value={bookedByName}
                onChange={(e) => setBookedByName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-end">
            <div className="lg:col-span-5">
              <label htmlFor="bk-purpose" className="block text-xs font-medium text-slate-700">
                Event / Purpose
              </label>
              <input
                id="bk-purpose"
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g., Guest Lecture on Clean Energy / Faculty Review"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div className="lg:col-span-5">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Equipment Needs
              </span>
              <div className="flex flex-wrap gap-2">
                {EQUIPMENT_CHOICES.map((eq) => (
                  <label key={eq} className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={equipmentNeeded.includes(eq)}
                      onChange={() => toggleEquip(eq)}
                      className="rounded border-slate-300 text-[#167c73]"
                    />
                    {eq}
                  </label>
                ))}
              </div>
            </div>
            <div className="lg:col-span-2 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#167c73] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Book Slot
              </button>
            </div>
          </div>

          {conflictError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{conflictError}</span>
            </div>
          )}
        </form>
      </div>

      {/* Bookings List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Scheduled Bookings ({state.facilityBookings.length})
          </h2>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                exportTableCsv(
                  `${activeTenant.shortCode}_Facility_Bookings`,
                  bookingExportHeaders,
                  getBookingExportRows()
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={() =>
                exportTableExcel(
                  `${activeTenant.shortCode}_Facility_Bookings`,
                  'Bookings',
                  bookingExportHeaders,
                  getBookingExportRows()
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Excel
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Date / Slot</th>
              <th className="px-4 py-3">Purpose / Equipment</th>
              <th className="px-4 py-3">Booked By</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {state.facilityBookings.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-slate-900">{b.facilityName}</td>
                <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                  <div>{b.date}</div>
                  <div className="text-[11px] text-slate-500">{b.timeSlot}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-slate-900">{b.purpose}</div>
                  {b.equipmentNeeded.length > 0 && (
                    <div className="text-[11px] text-slate-500">
                      Needs: {b.equipmentNeeded.join(', ')}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="text-slate-800">{b.bookedByName}</div>
                  <div className="text-[11px] text-slate-500">{b.bookedByRole}</div>
                </td>
                <td className="px-4 py-3 font-semibold">
                  <span
                    className={
                      b.status === 'BOOKED'
                        ? 'text-[#167c73]'
                        : b.status === 'COMPLETED'
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                    }
                  >
                    {b.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {b.status === 'BOOKED' ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateFacilityBookingStatus(b.id, 'COMPLETED')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() => updateFacilityBookingStatus(b.id, 'CANCELLED')}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-400">Closed</span>
                  )}
                </td>
              </tr>
            ))}
            {state.facilityBookings.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No bookings scheduled yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    </section>
  );
};
