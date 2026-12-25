import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { StoreInventoryItem } from '../../types/erp';
import { PaginationBar } from '../PaginationBar';

type Wing6Tab = 'LIBRARY' | 'HOSTEL' | 'TRANSPORT' | 'STORES' | 'EWASTE' | 'GATE';

export const Wing6CampusOps: React.FC = () => {
  const {
    state,
    regionProfile,
    formatMoney,
    addLibraryBook,
    toggleLibraryBookIssue,
    addHostelRoom,
    updateHostelOccupancy,
    addTransportRoute,
    addStoreItem,
    adjustStoreStock,
    markStoreItemStatus,
    checkInVisitor,
    checkOutVisitor,
  } = useErp();

  const [tab, setTab] = useState<Wing6Tab>('LIBRARY');
  const [selectedBorrower, setSelectedBorrower] = useState(state.students[0]?.id ?? '');
  const [libPage, setLibPage] = useState(1);

  // Add Book / Hostel / Bus / Store quick states
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookIsbn, setBookIsbn] = useState('');
  const [roomBlock, setRoomBlock] = useState('');
  const [roomNo, setRoomNo] = useState('');
  const [roomCap, setRoomCap] = useState('3');
  const [roomMess, setRoomMess] = useState('450');
  const [routeName, setRouteName] = useState('');
  const [routeVehicle, setRouteVehicle] = useState('');
  const [routeDriver, setRouteDriver] = useState('');
  const [routeStops, setRouteStops] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] = useState<StoreInventoryItem['category']>('Lab Consumables');
  const [itemQty, setItemQty] = useState('25');
  const [itemPrice, setItemPrice] = useState('150');

  // Visitor check-in state
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorPurpose, setVisitorPurpose] = useState('');
  const [hostEmployeeId, setHostEmployeeId] = useState(state.employees[0]?.id ?? '');
  const [visitorError, setVisitorError] = useState<string | null>(null);

  const studentMap = useMemo(
    () => new Map(state.students.map((s) => [s.id, s])),
    [state.students]
  );
  const empMap = useMemo(() => new Map(state.employees.map((e) => [e.id, e])), [state.employees]);

  const handleVisitorCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !visitorPhone.trim()) {
      setVisitorError('Visitor name and phone number are required.');
      return;
    }
    setVisitorError(null);
    checkInVisitor({
      visitorName: visitorName.trim(),
      phone: visitorPhone.trim(),
      purpose: visitorPurpose.trim() || 'Campus Official Visit',
      hostEmployeeId,
    });
    setVisitorName('');
    setVisitorPhone('');
    setVisitorPurpose('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-medium text-[#167c73]">
            Library · Hostel · Transport · Store · Visitors
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Services
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="Campus operations modules"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              ['LIBRARY', 'Library'],
              ['HOSTEL', 'Hostel'],
              ['TRANSPORT', 'Transport'],
              ['STORES', 'Inventory'],
              ['EWASTE', 'E-Waste'],
              ['GATE', 'Visitors'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-white text-[#167c73] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* LIBRARY */}
      {tab === 'LIBRARY' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Library Catalogue
              </h2>
              <p className="text-xs text-slate-500">
                Select a borrower to issue available titles or check in returned books.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="lib-borrower" className="text-xs font-medium text-slate-700">
                Issue To:
              </label>
              <select
                id="lib-borrower"
                value={selectedBorrower}
                onChange={(e) => setSelectedBorrower(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {state.students.slice(0, 60).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.pinOrRollNo} — {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!bookTitle.trim()) return;
              addLibraryBook({
                title: bookTitle.trim(),
                author: bookAuthor.trim() || 'Institute Reference',
                isbn: bookIsbn.trim() || `978-0-${Date.now().toString().slice(-6)}`,
                barcode: `LIB-${String(state.libraryBooks.length + 101)}`,
                rackLocation: 'Rack A-1',
              });
              setBookTitle('');
              setBookAuthor('');
              setBookIsbn('');
            }}
            className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
          >
            <input
              type="text"
              aria-label="New book title"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="Add book title..."
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="New book author"
              value={bookAuthor}
              onChange={(e) => setBookAuthor(e.target.value)}
              placeholder="Author"
              className="w-40 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="New book ISBN"
              value={bookIsbn}
              onChange={(e) => setBookIsbn(e.target.value)}
              placeholder="ISBN (optional)"
              className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Book
            </button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Barcode / Rack</th>
                  <th className="px-4 py-3">Title / Author</th>
                  <th className="px-4 py-3">Borrower / Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.libraryBooks
                  .slice((libPage - 1) * 16, libPage * 16)
                  .map((bk) => {
                    const borrower = bk.issuedToStudentId
                      ? studentMap.get(bk.issuedToStudentId)
                      : null;
                    return (
                      <tr key={bk.id}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                          <div className="font-semibold text-slate-900">{bk.barcode}</div>
                          <div>{bk.rackLocation}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{bk.title}</div>
                          <div className="text-xs text-slate-500">
                            {bk.author} · ISBN {bk.isbn}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {borrower ? (
                            <>
                              <div className="font-medium text-slate-900">{borrower.fullName}</div>
                              <div className="font-mono text-slate-500">Due {bk.dueDate}</div>
                            </>
                          ) : (
                            'On Shelf'
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              bk.status === 'AVAILABLE' ? 'text-emerald-700' : 'text-amber-700'
                            }
                          >
                            {bk.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleLibraryBookIssue(bk.id, selectedBorrower)}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {bk.status === 'ISSUED' ? 'Mark Returned' : 'Issue Book'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            totalItems={state.libraryBooks.length}
            pageSize={16}
            currentPage={libPage}
            onPageChange={setLibPage}
            itemLabel="books"
          />
        </section>
      )}

      {/* HOSTEL */}
      {tab === 'HOSTEL' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Hostel Rooms
            </h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!roomNo.trim()) return;
              addHostelRoom({
                blockName: roomBlock.trim() || 'Main Hostel Block',
                roomNo: roomNo.trim(),
                capacity: Math.max(1, Number(roomCap) || 3),
                wardenName: state.employees[0]?.fullName ?? 'Hostel Warden',
                monthlyMessFee: Math.max(0, Number(roomMess) || 0),
              });
              setRoomBlock('');
              setRoomNo('');
            }}
            className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
          >
            <input
              type="text"
              aria-label="Hostel block name"
              value={roomBlock}
              onChange={(e) => setRoomBlock(e.target.value)}
              placeholder="Block name (e.g., North Residence)"
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Hostel room number"
              value={roomNo}
              onChange={(e) => setRoomNo(e.target.value)}
              placeholder="Room No (e.g., N-101)"
              className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={1}
              aria-label="Room bed capacity"
              value={roomCap}
              onChange={(e) => setRoomCap(e.target.value)}
              placeholder="Beds"
              className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              aria-label="Monthly mess fee"
              value={roomMess}
              onChange={(e) => setRoomMess(e.target.value)}
              placeholder={`Mess (${regionProfile.currencySymbol.trim()})`}
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Room
            </button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Block / Room</th>
                  <th className="px-4 py-3">Warden</th>
                  <th className="px-4 py-3 text-right">Monthly Mess</th>
                  <th className="px-4 py-3 text-right">Occupancy</th>
                  <th className="px-4 py-3 text-right">Bed Allocation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.hostelRooms.map((room) => (
                  <tr key={room.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{room.roomNo}</div>
                      <div className="text-xs text-slate-500">{room.blockName}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{room.wardenName}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums">
                      {formatMoney(room.monthlyMessFee)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                      <span
                        className={
                          room.occupiedCount >= room.capacity
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }
                      >
                        {room.occupiedCount} / {room.capacity} beds
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          disabled={room.occupiedCount <= 0}
                          onClick={() => updateHostelOccupancy(room.id, -1)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                        >
                          Vacate Bed
                        </button>
                        <button
                          type="button"
                          disabled={room.occupiedCount >= room.capacity}
                          onClick={() => updateHostelOccupancy(room.id, 1)}
                          className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] disabled:opacity-40"
                        >
                          Allocate Bed
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TRANSPORT */}
      {tab === 'TRANSPORT' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Bus Fleet Routes
            </h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!routeName.trim()) return;
              addTransportRoute({
                routeName: routeName.trim(),
                vehicleNo: routeVehicle.trim() || 'BUS-01',
                driverName: routeDriver.trim() || 'Assigned Driver',
                driverPhone: `+${regionProfile.callingCode} 555 0199`,
                capacity: 48,
                stops: routeStops.trim()
                  ? routeStops.split(',').map((s) => s.trim()).filter(Boolean)
                  : ['City Center', 'Main Campus'],
              });
              setRouteName('');
              setRouteVehicle('');
              setRouteDriver('');
              setRouteStops('');
            }}
            className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
          >
            <input
              type="text"
              aria-label="Route name"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              placeholder="Route name (e.g., Route 01 — Downtown)"
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Vehicle number"
              value={routeVehicle}
              onChange={(e) => setRouteVehicle(e.target.value)}
              placeholder="Vehicle No"
              className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              aria-label="Driver name"
              value={routeDriver}
              onChange={(e) => setRouteDriver(e.target.value)}
              placeholder="Driver"
              className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Boarding stops"
              value={routeStops}
              onChange={(e) => setRouteStops(e.target.value)}
              placeholder="Stops (comma-separated)"
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Route
            </button>
          </form>
          <div className="divide-y divide-slate-200">
            {state.transportRoutes.map((route) => (
              <div
                key={route.id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{route.routeName}</h3>
                  <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                    Vehicle {route.vehicleNo} · Driver: {route.driverName} ({route.driverPhone})
                  </p>
                  <p className="mt-1.5 text-xs text-slate-700">
                    Stops: {route.stops.join(' -> ')}
                  </p>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <div className="font-semibold text-slate-900">
                    {route.assignedSeats} / {route.capacity} seats
                  </div>
                  <div className="text-emerald-700">
                    {route.capacity - route.assignedSeats} available
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* STORES INVENTORY (ACTIVE STOCK) */}
      {tab === 'STORES' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Central Stores Stock Register
            </h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!itemName.trim()) return;
              addStoreItem({
                itemCode: `STR-${String(state.storeItems.length + 101)}`,
                name: itemName.trim(),
                category: itemCat,
                quantityInStock: Math.max(0, Number(itemQty) || 0),
                reorderLevel: 5,
                unitPrice: Math.max(0, Number(itemPrice) || 0),
              });
              setItemName('');
            }}
            className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3"
          >
            <input
              type="text"
              aria-label="Store item name"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item name (e.g., Lab Microscopes / A4 Paper)"
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Store item category"
              value={itemCat}
              onChange={(e) => setItemCat(e.target.value as StoreInventoryItem['category'])}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="Lab Consumables">Lab Consumables</option>
              <option value="Electronics">Electronics</option>
              <option value="Furniture">Furniture</option>
              <option value="Stationery">Stationery</option>
            </select>
            <input
              type="number"
              min={0}
              aria-label="Initial stock quantity"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder="Qty"
              className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              aria-label="Unit price"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              placeholder={`Price (${regionProfile.currencySymbol.trim()})`}
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Item
            </button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Item Code</th>
                  <th className="px-4 py-3">Item / Category</th>
                  <th className="px-4 py-3 text-right">In Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.storeItems
                  .filter((item) => item.status === 'ACTIVE')
                  .map((item) => {
                    const lowStock = item.quantityInStock <= item.reorderLevel;
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          {item.itemCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500">
                            {item.category} · Unit {formatMoney(item.unitPrice)}
                          </div>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                            lowStock ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {item.quantityInStock}
                          {lowStock ? ' (Reorder)' : ''}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-emerald-700">
                          ACTIVE
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => adjustStoreStock(item.id, -1)}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-50"
                            >
                              Issue -1
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustStoreStock(item.id, 5)}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-50"
                            >
                              GRN +5
                            </button>
                            <button
                              type="button"
                              onClick={() => markStoreItemStatus(item.id, 'CONDEMNED')}
                              className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                            >
                              Condemn
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* E-WASTE CONDEMNATION & DISPOSAL */}
      {tab === 'EWASTE' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              E-Waste Condemnation Register
            </h2>
            <p className="text-xs text-slate-500">
              Track condemned lab equipment and mark certified e-waste disposal.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Item Code</th>
                  <th className="px-4 py-3">Item / Category</th>
                  <th className="px-4 py-3 text-right">Units</th>
                  <th className="px-4 py-3">Disposal Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.storeItems.filter((item) => item.status !== 'ACTIVE').length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No condemned items right now. Move damaged assets from Inventory to condemn and dispose them here.
                    </td>
                  </tr>
                ) : (
                  state.storeItems
                    .filter((item) => item.status !== 'ACTIVE')
                    .map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          {item.itemCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500">{item.category}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {item.quantityInStock}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-amber-800">
                          {item.status.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {item.status === 'CONDEMNED' ? (
                            <button
                              type="button"
                              onClick={() => markStoreItemStatus(item.id, 'EWASTE_DISPOSED')}
                              className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                            >
                              Dispose E-Waste
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-emerald-700">Disposed</span>
                          )}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* GATE VISITORS */}
      {tab === 'GATE' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Gate Visitor Check-In</h2>
            <form onSubmit={handleVisitorCheckIn} className="mt-4 space-y-3" noValidate>
              <div>
                <label htmlFor="gv-name" className="block text-xs font-medium text-slate-700">
                  Visitor Full Name *
                </label>
                <input
                  id="gv-name"
                  type="text"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="e.g., R. Subba Rao"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="gv-phone" className="block text-xs font-medium text-slate-700">
                  Mobile Number *
                </label>
                <input
                  id="gv-phone"
                  type="tel"
                  value={visitorPhone}
                  onChange={(e) => setVisitorPhone(e.target.value)}
                  placeholder={`+${regionProfile.callingCode} 555 010 2000`}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="gv-host" className="block text-xs font-medium text-slate-700">
                  Host Faculty / Officer
                </label>
                <select
                  id="gv-host"
                  value={hostEmployeeId}
                  onChange={(e) => setHostEmployeeId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  {state.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gv-purpose" className="block text-xs font-medium text-slate-700">
                  Purpose of Visit
                </label>
                <input
                  id="gv-purpose"
                  type="text"
                  value={visitorPurpose}
                  onChange={(e) => setVisitorPurpose(e.target.value)}
                  placeholder="Parent meeting, vendor delivery..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              {visitorError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {visitorError}
                </p>
              )}
              <button
                type="submit"
                className="w-full rounded-lg bg-[#167c73] px-4 py-2 text-sm font-medium text-white hover:bg-[#11635b]"
              >
                Issue Digital Gate Pass
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Main Gate Visitor Register</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Visitor</th>
                    <th className="px-4 py-3">Host / Purpose</th>
                    <th className="px-4 py-3">Check-In</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.gateVisitors.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{v.visitorName}</div>
                        <div className="font-mono text-xs text-slate-500">{v.phone}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div className="font-medium text-slate-900">
                          {empMap.get(v.hostEmployeeId)?.fullName}
                        </div>
                        <div>{v.purpose}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                        {v.checkInAt.slice(11, 16)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {v.checkOutAt ? (
                          <span className="font-mono text-xs text-slate-500">
                            Out {v.checkOutAt.slice(11, 16)}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => checkOutVisitor(v.id)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            Mark Exit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
