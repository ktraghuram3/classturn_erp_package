import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Package,
  Plus,
  Printer,
  ShieldCheck,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { useErp } from '../../state/ErpContext';
import { BulkImportButton } from '../BulkImportModal';
import {
  CampusAsset,
  MaterialIndent,
  PurchaseOrder,
  ReceiptProof,
  RepairTicket,
} from '../../types/erp';
import { inferStaffGroup } from '../../utils/instituteTerminology';
import { exportTableCsv, exportTableExcel } from '../../utils/tableExport';
import { ReceiptProofPicker } from '../ReceiptProofPicker';

export type StoresMaintenanceTab = 'INDENTS' | 'PURCHASE' | 'ASSETS' | 'REPAIRS';

interface Props {
  activeTab: StoresMaintenanceTab;
  onNavigateTab: (tab: StoresMaintenanceTab | 'STORES') => void;
}

export const Wing6StoresMaintenancePanel: React.FC<Props> = ({ activeTab, onNavigateTab }) => {
  const {
    state,
    activeTenant,
    regionProfile,
    rolePermissions,
    formatMoney,
    setPrintableDoc,
    addVendor,
    addMaterialIndent,
    updateIndentStatus,
    issueIndentFromStock,
    createPurchaseOrder,
    approvePurchaseOrder,
    receivePurchaseOrderGrn,
    payPurchaseOrder,
    addCampusAsset,
    updateCampusAssetStatus,
    addRepairTicket,
    assignRepairTicket,
    updateRepairTicketStatus,
    completeAmcService,
  } = useErp();

  const allowedCampusTabs = rolePermissions.allowedSubTabs.WING_6 ?? [];
  const canViewStores = allowedCampusTabs.includes('STORES');
  const canViewPurchase = allowedCampusTabs.includes('PURCHASE');
  const canViewRepairs = allowedCampusTabs.includes('REPAIRS');
  const canApproveIndents = rolePermissions.canApproveIndents;
  const canFinalApproveIndents =
    rolePermissions.canManageStoresStock || rolePermissions.canManageAdmin;
  const canManageStock = rolePermissions.canManageStoresStock || rolePermissions.canManageAdmin;
  const canApprovePO = rolePermissions.canApprovePurchaseOrders;
  const canPayPO = rolePermissions.canManageFinance || rolePermissions.canManageAdmin;
  const canManageAssets =
    rolePermissions.canManageStoresStock ||
    rolePermissions.canManageRepairs ||
    rolePermissions.canManageAdmin;
  const canManageRepairs = rolePermissions.canManageRepairs || rolePermissions.canManageAdmin;

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d])),
    [state.departments]
  );
  const assetMap = useMemo(
    () => new Map(state.campusAssets.map((a) => [a.id, a])),
    [state.campusAssets]
  );
  const stockMap = useMemo(
    () => new Map(state.storeItems.map((s) => [s.id, s])),
    [state.storeItems]
  );

  // Technicians / support staff list for repair assignment
  const technicianOptions = useMemo(() => {
    const technical = state.employees.filter((e) => {
      const grp = inferStaffGroup(e);
      return grp === 'Maintenance' || grp === 'Labs' || grp === 'Transport';
    });
    return technical.length > 0 ? technical : state.employees.slice(0, 10);
  }, [state.employees]);

  // --- INDENT FORM STATE ---
  const [indStoreId, setIndStoreId] = useState('');
  const [indItemName, setIndItemName] = useState('');
  const [indCategory, setIndCategory] = useState<MaterialIndent['category']>('Stationery');
  const [indQty, setIndQty] = useState('5');
  const [indUnit, setIndUnit] = useState('Units');
  const [indUrgency, setIndUrgency] = useState<MaterialIndent['urgency']>('NORMAL');
  const [indDeptId, setIndDeptId] = useState(state.departments[0]?.id ?? '');
  const [indRequester, setIndRequester] = useState(state.employees[0]?.fullName ?? 'Campus Staff');
  const [indPurpose, setIndPurpose] = useState('');

  // Quick PO modal/drawer state when raising PO from an approved indent
  const [poForIndent, setPoForIndent] = useState<MaterialIndent | null>(null);

  // --- PURCHASE ORDER FORM STATE ---
  const [poVendorName, setPoVendorName] = useState('');
  const [poVendorPhone, setPoVendorPhone] = useState('');
  const [poItemName, setPoItemName] = useState('');
  const [poCategory, setPoCategory] = useState<PurchaseOrder['category']>('Stationery');
  const [poQty, setPoQty] = useState('10');
  const [poUnitPrice, setPoUnitPrice] = useState('350');
  const [poQuoteCount, setPoQuoteCount] = useState('3');
  const [poIsAsset, setPoIsAsset] = useState(false);
  const [poLinkedIndentId, setPoLinkedIndentId] = useState('');
  const [grnInvoiceInputs, setGrnInvoiceInputs] = useState<Record<string, string>>({});

  // --- VENDOR QUICK ADD STATE ---
  const [showVendors, setShowVendors] = useState(false);
  const [vName, setVName] = useState('');
  const [vCategory, setVCategory] = useState('Stationery');
  const [vPhone, setVPhone] = useState('');
  const [vTaxId, setVTaxId] = useState('');
  const [vCity, setVCity] = useState('');

  // --- ASSET FORM STATE ---
  const [astTag, setAstTag] = useState('');
  const [astName, setAstName] = useState('');
  const [astCategory, setAstCategory] = useState<CampusAsset['category']>('Computer / IT');
  const [astLocation, setAstLocation] = useState('');
  const [astDeptId, setAstDeptId] = useState(state.departments[0]?.id ?? '');
  const [astCost, setAstCost] = useState('45000');
  const [astWarranty, setAstWarranty] = useState('2028-06-30');
  const [astAmcVendor, setAstAmcVendor] = useState('');

  // --- REPAIR TICKET FORM STATE ---
  const [repCategory, setRepCategory] = useState<RepairTicket['category']>('Electrical');
  const [repLocation, setRepLocation] = useState('');
  const [repAssetId, setRepAssetId] = useState('');
  const [repUrgency, setRepUrgency] = useState<RepairTicket['urgency']>('NORMAL');
  const [repReporter, setRepReporter] = useState<string>(state.activeRole);
  const [repSummary, setRepSummary] = useState('');
  const [assignPick, setAssignPick] = useState<Record<string, string>>({});
  const [sparePartTicketId, setSparePartTicketId] = useState<string | null>(null);
  const [sparePartName, setSparePartName] = useState('');
  const [sparePartQty, setSparePartQty] = useState('1');
  const [closingTicketId, setClosingTicketId] = useState<string | null>(null);
  const [closeRepairCost, setCloseRepairCost] = useState('0');
  const [closeRepairNotes, setCloseRepairNotes] = useState('');
  const [closeRepairProof, setCloseRepairProof] = useState<ReceiptProof | undefined>(undefined);

  const handleIndentStorePick = (storeId: string) => {
    setIndStoreId(storeId);
    const found = stockMap.get(storeId);
    if (found) {
      setIndItemName(found.name);
      if (
        found.category === 'Stationery' ||
        found.category === 'Lab Consumables' ||
        found.category === 'Cleaning' ||
        found.category === 'Medical' ||
        found.category === 'Maintenance Spares'
      ) {
        setIndCategory(found.category);
      }
    }
  };

  const openPoFromIndent = (indent: MaterialIndent) => {
    setPoForIndent(indent);
    setPoLinkedIndentId(indent.id);
    setPoItemName(indent.itemName);
    setPoQty(String(indent.quantity));
    const stockMatch = indent.storeItemId ? stockMap.get(indent.storeItemId) : undefined;
    setPoUnitPrice(String(stockMatch?.unitPrice ?? 500));
    setPoCategory(
      indent.category === 'Equipment'
        ? 'Equipment'
        : indent.category === 'IT Spares'
          ? 'Electronics'
          : indent.category === 'Event'
            ? 'Stationery'
            : indent.category
    );
    setPoIsAsset(indent.category === 'Equipment');
    onNavigateTab('PURCHASE');
  };

  return (
    <div className="space-y-6">
      {/* ==================== TAB: INDENTS (MATERIAL REQUESTS) ==================== */}
      {activeTab === 'INDENTS' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Awaiting Approval</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                {
                  state.materialIndents.filter(
                    (m) => m.status === 'PENDING' || m.status === 'HOD_APPROVED'
                  ).length
                }
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Ready to Issue / Buy</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#167c73] tabular-nums">
                {state.materialIndents.filter((m) => m.status === 'APPROVED').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Purchase Raised</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {state.materialIndents.filter((m) => m.status === 'PO_RAISED').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Issued / Completed</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {
                  state.materialIndents.filter(
                    (m) => m.status === 'ISSUED' || m.status === 'COMPLETED'
                  ).length
                }
              </p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Material Requests (Indent Queue)
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Approve department requests, issue items directly from store stock, or raise a
                  purchase order when stock is short.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() =>
                    exportTableCsv(
                      `${activeTenant.shortCode}_Material_Requests`,
                      ['Request No', 'Date', 'Item', 'Category', 'Quantity', 'Unit', 'Urgency', 'Requester', 'Department', 'Purpose', 'Status'],
                      state.materialIndents.map((ind) => [
                        ind.indentNo,
                        ind.createdAt,
                        ind.itemName,
                        ind.category,
                        ind.quantity,
                        ind.unit,
                        ind.urgency,
                        ind.requestedByName,
                        deptMap.get(ind.departmentId)?.code ?? ind.departmentId,
                        ind.purpose,
                        ind.status,
                      ])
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
                      `${activeTenant.shortCode}_Material_Requests`,
                      'Material Requests',
                      ['Request No', 'Date', 'Item', 'Category', 'Quantity', 'Unit', 'Urgency', 'Requester', 'Department', 'Purpose', 'Status'],
                      state.materialIndents.map((ind) => [
                        ind.indentNo,
                        ind.createdAt,
                        ind.itemName,
                        ind.category,
                        ind.quantity,
                        ind.unit,
                        ind.urgency,
                        ind.requestedByName,
                        deptMap.get(ind.departmentId)?.code ?? ind.departmentId,
                        ind.purpose,
                        ind.status,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
                {canViewStores && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('STORES')}
                    className="text-xs font-semibold text-[#167c73] hover:underline whitespace-nowrap"
                  >
                    Open Stock Register →
                  </button>
                )}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!indItemName.trim()) return;
                addMaterialIndent({
                  requestedByName: indRequester.trim() || state.activeRole,
                  departmentId: indDeptId || state.departments[0]?.id || 'dept-cse',
                  category: indCategory,
                  itemName: indItemName.trim(),
                  storeItemId: indStoreId || undefined,
                  quantity: Math.max(1, Number(indQty) || 1),
                  unit: indUnit.trim() || 'Units',
                  urgency: indUrgency,
                  purpose: indPurpose.trim() || 'Department daily use',
                });
                setIndStoreId('');
                setIndItemName('');
                setIndPurpose('');
              }}
              className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:grid-cols-12"
            >
              <select
                aria-label="Pick store catalog item"
                value={indStoreId}
                onChange={(e) => handleIndentStorePick(e.target.value)}
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Catalog item (optional)...</option>
                {state.storeItems
                  .filter((s) => s.status === 'ACTIVE')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.quantityInStock} avail)
                    </option>
                  ))}
              </select>
              <input
                type="text"
                aria-label="Requested item name"
                value={indItemName}
                onChange={(e) => setIndItemName(e.target.value)}
                placeholder="Item needed (e.g. A4 Paper, Lab Acid, HDMI Cable)"
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Request category"
                value={indCategory}
                onChange={(e) => setIndCategory(e.target.value as MaterialIndent['category'])}
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Stationery">Stationery</option>
                <option value="Lab Consumables">Lab Consumables</option>
                <option value="Equipment">Equipment</option>
                <option value="IT Spares">IT Spares</option>
                <option value="Cleaning">Cleaning</option>
                <option value="Medical">Medical</option>
                <option value="Maintenance Spares">Maintenance Spares</option>
                <option value="Event">Event</option>
              </select>
              <input
                type="number"
                min={1}
                aria-label="Quantity"
                value={indQty}
                onChange={(e) => setIndQty(e.target.value)}
                placeholder="Qty"
                className="md:col-span-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                aria-label="Unit"
                value={indUnit}
                onChange={(e) => setIndUnit(e.target.value)}
                placeholder="Unit"
                className="md:col-span-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <select
                aria-label="Urgency"
                value={indUrgency}
                onChange={(e) => setIndUrgency(e.target.value as MaterialIndent['urgency'])}
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="LOW">Low Priority</option>
                <option value="NORMAL">Normal</option>
                <option value="URGENT">Urgent</option>
              </select>

              <input
                type="text"
                aria-label="Requested by"
                value={indRequester}
                onChange={(e) => setIndRequester(e.target.value)}
                placeholder="Requested by"
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Department"
                value={indDeptId}
                onChange={(e) => setIndDeptId(e.target.value)}
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Purpose"
                value={indPurpose}
                onChange={(e) => setIndPurpose(e.target.value)}
                placeholder="Purpose / Lab or Room name"
                className="md:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="md:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Raise Request
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Request No</th>
                    <th className="px-4 py-3">Item / Purpose</th>
                    <th className="px-4 py-3">Requester / Dept</th>
                    <th className="px-4 py-3 text-right">Qty / Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Next Step</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.materialIndents.map((ind) => {
                    const matchedStock = ind.storeItemId
                      ? stockMap.get(ind.storeItemId)
                      : state.storeItems.find(
                          (s) =>
                            s.name.toLowerCase() === ind.itemName.toLowerCase() &&
                            s.status === 'ACTIVE'
                        );
                    const hasEnoughStock =
                      !matchedStock || matchedStock.quantityInStock >= ind.quantity;

                    return (
                      <tr key={ind.id}>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          <div className="font-semibold text-slate-900">{ind.indentNo}</div>
                          <div className="text-slate-500">{ind.createdAt}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {ind.itemName}
                            {ind.urgency === 'URGENT' && (
                              <span className="ml-2 font-mono text-[11px] font-semibold text-red-700">
                                URGENT
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {ind.category} · {ind.purpose}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <div className="font-medium text-slate-900">{ind.requestedByName}</div>
                          <div className="text-slate-500">
                            {deptMap.get(ind.departmentId)?.code ?? 'Campus'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          <div className="font-semibold text-slate-900">
                            {ind.quantity} {ind.unit}
                          </div>
                          {matchedStock ? (
                            <div
                              className={
                                matchedStock.quantityInStock >= ind.quantity
                                  ? 'text-emerald-700'
                                  : 'text-red-700'
                              }
                            >
                              Stock: {matchedStock.quantityInStock}
                            </div>
                          ) : (
                            <div className="text-slate-500">New buy</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              ind.status === 'ISSUED' || ind.status === 'COMPLETED'
                                ? 'text-emerald-700'
                                : ind.status === 'REJECTED'
                                  ? 'text-red-700'
                                  : ind.status === 'APPROVED'
                                    ? 'text-[#167c73]'
                                    : 'text-amber-700'
                            }
                          >
                            {ind.status.replace('_', ' ')}
                          </span>
                          {ind.issuedAt && (
                            <div className="font-mono text-[11px] font-normal text-slate-500">
                              {ind.issuedAt}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {ind.status === 'PENDING' && canApproveIndents && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => updateIndentStatus(ind.id, 'HOD_APPROVED')}
                                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                                >
                                  HOD OK
                                </button>
                                {canFinalApproveIndents && (
                                  <button
                                    type="button"
                                    onClick={() => updateIndentStatus(ind.id, 'APPROVED')}
                                    className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                  >
                                    Approve
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => updateIndentStatus(ind.id, 'REJECTED')}
                                  className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {ind.status === 'PENDING' && !canApproveIndents && (
                              <span className="text-xs text-slate-500">Awaiting Approval</span>
                            )}
                            {ind.status === 'HOD_APPROVED' && canFinalApproveIndents && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => updateIndentStatus(ind.id, 'APPROVED')}
                                  className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                >
                                  Final Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateIndentStatus(ind.id, 'REJECTED')}
                                  className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {ind.status === 'HOD_APPROVED' && !canFinalApproveIndents && (
                              <span className="text-xs text-slate-500">Pending Stores</span>
                            )}
                            {ind.status === 'APPROVED' && canManageStock && (
                              <>
                                {matchedStock && hasEnoughStock && (
                                  <button
                                    type="button"
                                    onClick={() => issueIndentFromStock(ind.id)}
                                    className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                  >
                                    Issue Stock
                                  </button>
                                )}
                                {canViewPurchase && (
                                  <button
                                    type="button"
                                    onClick={() => openPoFromIndent(ind)}
                                    className="rounded-md border border-[#167c73] bg-white px-2.5 py-1 text-xs font-medium text-[#167c73] hover:bg-[#edf7f6]"
                                  >
                                    Raise PO
                                  </button>
                                )}
                              </>
                            )}
                            {ind.status === 'APPROVED' && !canManageStock && (
                              <span className="text-xs text-[#167c73] font-medium">
                                Ready at Stores
                              </span>
                            )}
                            {ind.status === 'PO_RAISED' &&
                              (canViewPurchase ? (
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab('PURCHASE')}
                                  className="text-xs font-semibold text-[#167c73] hover:underline"
                                >
                                  Track PO →
                                </button>
                              ) : (
                                <span className="text-xs text-slate-500">Ordered</span>
                              ))}
                            {(ind.status === 'ISSUED' || ind.status === 'COMPLETED') && (
                              <div className="inline-flex items-center gap-2">
                                <span className="text-xs text-emerald-700 font-medium">Issued</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintableDoc({
                                      kind: 'ISSUE_SLIP',
                                      title: 'MATERIAL ISSUE SLIP',
                                      subtitle: `${activeTenant.name} · Central Stores`,
                                      serialNo: ind.indentNo,
                                      issuedDate:
                                        ind.issuedAt ?? new Date().toISOString().slice(0, 10),
                                      fields: [
                                        { label: 'Request No', value: ind.indentNo },
                                        { label: 'Item Name', value: ind.itemName },
                                        { label: 'Quantity', value: `${ind.quantity} ${ind.unit}` },
                                        { label: 'Category', value: ind.category },
                                        { label: 'Issued To', value: ind.requestedByName },
                                        {
                                          label: 'Department',
                                          value: deptMap.get(ind.departmentId)?.name ?? 'Campus',
                                        },
                                        { label: 'Purpose', value: ind.purpose },
                                      ],
                                      footerNote:
                                        'Items handed over from Central Stores in good condition.',
                                      barcodeValue: ind.indentNo,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Printer className="h-3 w-3" aria-hidden="true" />
                                  Print Slip
                                </button>
                              </div>
                            )}
                            {ind.status === 'REJECTED' && (
                              <span className="text-xs text-slate-400">Closed</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ==================== TAB: PURCHASE ORDERS & GRN ==================== */}
      {activeTab === 'PURCHASE' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Quotations</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                {state.purchaseOrders.filter((p) => p.status === 'QUOTATION').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Approved (In Transit)</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#167c73] tabular-nums">
                {state.purchaseOrders.filter((p) => p.status === 'PO_APPROVED').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">GRN Done (Pay Pending)</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {state.purchaseOrders.filter((p) => p.status === 'RECEIVED_GRN').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Paid in Finance</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {state.purchaseOrders.filter((p) => p.status === 'PAID').length}
              </p>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Purchase Orders, Delivery (GRN), Bills
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Compare quotes, approve order, record delivery (GRN), print PO or GRN, and send
                  bill to Accounts.
                </p>
                {poForIndent && (
                  <p className="mt-2 text-xs font-medium text-[#167c73]">
                    Linked to Request {poForIndent.indentNo}: {poForIndent.itemName} (
                    {poForIndent.quantity} {poForIndent.unit})
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() =>
                    exportTableCsv(
                      `${activeTenant.shortCode}_Purchase_Orders`,
                      ['PO No', 'Date', 'Vendor', 'Vendor Phone', 'Item', 'Category', 'Qty', 'Unit Price', 'Total Amount', 'GRN No', 'Invoice No', 'Status'],
                      state.purchaseOrders.map((po) => [
                        po.poNo,
                        po.createdAt,
                        po.vendorName,
                        po.vendorPhone,
                        po.itemName,
                        po.category,
                        po.quantity,
                        po.unitPrice,
                        po.totalAmount,
                        po.grnNo ?? '',
                        po.invoiceNo ?? '',
                        po.status,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportTableExcel(
                      `${activeTenant.shortCode}_Purchase_Orders`,
                      'Purchase Orders',
                      ['PO No', 'Date', 'Vendor', 'Vendor Phone', 'Item', 'Category', 'Qty', 'Unit Price', 'Total Amount', 'GRN No', 'Invoice No', 'Status'],
                      state.purchaseOrders.map((po) => [
                        po.poNo,
                        po.createdAt,
                        po.vendorName,
                        po.vendorPhone,
                        po.itemName,
                        po.category,
                        po.quantity,
                        po.unitPrice,
                        po.totalAmount,
                        po.grnNo ?? '',
                        po.invoiceNo ?? '',
                        po.status,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => setShowVendors((v) => !v)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  {showVendors ? 'Hide Vendors' : `Vendors (${state.vendors.length})`}
                </button>
              </div>
            </div>

            {showVendors && (
              <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">Saved Vendors</div>
                  <div className="inline-flex items-center gap-1.5">
                    <BulkImportButton
                          buttonLabel="Import Vendors"
                          title="Bulk Import Approved Vendors"
                          description="Upload Excel (.xlsx) or CSV of approved suppliers and service contractors."
                          templateBaseName={`${activeTenant.shortCode}_Vendors`}
                          sheetName="Vendors"
                          columns={[
                            { key: 'name', label: 'Vendor Name', aliases: ['Name', 'Supplier'], required: true, example: 'Apex Lab Instruments' },
                            { key: 'category', label: 'Category', example: 'Lab Equipment' },
                            { key: 'phone', label: 'Phone', aliases: ['Mobile'], required: true, example: '+91 98480 12345' },
                            { key: 'taxId', label: 'Tax ID / GSTIN', aliases: ['GSTIN', 'TaxId'], example: '' },
                            { key: 'city', label: 'City', example: activeTenant.city },
                          ]}
                          validateRow={(r) => {
                            if (!r.name || !r.phone) return { ok: false, error: 'Vendor Name and Phone are required.' };
                            const vCats = ['Stationery', 'Lab Equipment', 'IT & Computers', 'Electrical & Plumbing', 'Furniture', 'General'] as const;
                            const cat = (vCats.find((c) => c.toLowerCase() === (r.category || '').toLowerCase()) ?? 'General') as (typeof vCats)[number];
                            return { ok: true, value: { name: r.name, category: cat, phone: r.phone, taxId: r.taxId || undefined, city: r.city || activeTenant.city } };
                          }}
                          onImport={(rows) => { rows.forEach((row) => addVendor(row)); return rows.length; }}
                        />
                        <button
                      type="button"
                      onClick={() =>
                        exportTableCsv(
                          `${activeTenant.shortCode}_Vendors`,
                          ['Vendor Name', 'Category', 'Phone', 'Tax ID', 'City'],
                          state.vendors.map((v) => [
                            v.name,
                            v.category,
                            v.phone,
                            v.taxId ?? '',
                            v.city ?? '',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportTableExcel(
                          `${activeTenant.shortCode}_Vendors`,
                          'Vendors',
                          ['Vendor Name', 'Category', 'Phone', 'Tax ID', 'City'],
                          state.vendors.map((v) => [
                            v.name,
                            v.category,
                            v.phone,
                            v.taxId ?? '',
                            v.city ?? '',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Excel
                    </button>
                  </div>
                </div>
                {canManageStock && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!vName.trim() || !vPhone.trim()) return;
                      addVendor({
                        name: vName.trim(),
                        category: vCategory,
                        phone: vPhone.trim(),
                        taxId: vTaxId.trim() || undefined,
                        city: vCity.trim() || activeTenant.city,
                      });
                      setVName('');
                      setVPhone('');
                      setVTaxId('');
                      setVCity('');
                    }}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      aria-label="New vendor name"
                      value={vName}
                      onChange={(e) => setVName(e.target.value)}
                      placeholder="Vendor name *"
                      className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      aria-label="New vendor phone"
                      value={vPhone}
                      onChange={(e) => setVPhone(e.target.value)}
                      placeholder="Phone *"
                      className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="text"
                      aria-label="Vendor category"
                      value={vCategory}
                      onChange={(e) => setVCategory(e.target.value)}
                      placeholder="Category"
                      className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      aria-label="Vendor GST or Tax ID"
                      value={vTaxId}
                      onChange={(e) => setVTaxId(e.target.value)}
                      placeholder="GST / Tax ID"
                      className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="text"
                      aria-label="Vendor city"
                      value={vCity}
                      onChange={(e) => setVCity(e.target.value)}
                      placeholder="City"
                      className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Vendor
                    </button>
                  </form>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {state.vendors.map((vnd) => (
                    <div
                      key={vnd.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{vnd.name}</div>
                        <div className="text-slate-500 truncate">
                          {vnd.category} · {vnd.phone}
                          {vnd.taxId ? ` · ${vnd.taxId}` : ''}
                        </div>
                      </div>
                      {canManageStock && (
                        <button
                          type="button"
                          onClick={() => {
                            setPoVendorName(vnd.name);
                            setPoVendorPhone(vnd.phone);
                            setShowVendors(false);
                          }}
                          className="rounded border border-[#167c73] px-2 py-0.5 text-[11px] font-medium text-[#167c73] hover:bg-[#edf7f6] shrink-0"
                        >
                          Use
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {canManageStock && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!poVendorName.trim() || !poItemName.trim()) return;
                  createPurchaseOrder({
                    indentId: poLinkedIndentId || undefined,
                    vendorName: poVendorName.trim(),
                    vendorPhone:
                      poVendorPhone.trim() || `+${regionProfile.callingCode} 98480 00100`,
                    itemName: poItemName.trim(),
                    category: poCategory,
                    isAssetEquipment: poIsAsset,
                    quantity: Math.max(1, Number(poQty) || 1),
                    unitPrice: Math.max(0, Number(poUnitPrice) || 0),
                    quoteCount: Math.max(1, Number(poQuoteCount) || 1),
                  });
                  setPoForIndent(null);
                  setPoLinkedIndentId('');
                  setPoVendorName('');
                  setPoVendorPhone('');
                  setPoItemName('');
                }}
                className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:grid-cols-12"
              >
                <select
                  aria-label="Pick saved vendor"
                  value=""
                  onChange={(e) => {
                    const found = state.vendors.find((v) => v.id === e.target.value);
                    if (found) {
                      setPoVendorName(found.name);
                      setPoVendorPhone(found.phone);
                    }
                  }}
                  className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Pick saved vendor (optional)...</option>
                  {state.vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.category})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Vendor name"
                  value={poVendorName}
                  onChange={(e) => setPoVendorName(e.target.value)}
                  placeholder="Vendor name *"
                  className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  aria-label="Vendor phone"
                  value={poVendorPhone}
                  onChange={(e) => setPoVendorPhone(e.target.value)}
                  placeholder="Vendor phone"
                  className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="text"
                  aria-label="PO item name"
                  value={poItemName}
                  onChange={(e) => setPoItemName(e.target.value)}
                  placeholder="Item / Equipment name *"
                  className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <select
                  aria-label="PO category"
                  value={poCategory}
                  onChange={(e) => setPoCategory(e.target.value as PurchaseOrder['category'])}
                  className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="Stationery">Stationery</option>
                  <option value="Lab Consumables">Lab Consumables</option>
                  <option value="Equipment">Equipment</option>
                  <option value="Electronics">Electronics</option>
                  <option value="Furniture">Furniture</option>
                  <option value="Cleaning">Cleaning</option>
                  <option value="Medical">Medical</option>
                  <option value="Maintenance Spares">Maintenance Spares</option>
                </select>
                <input
                  type="number"
                  min={1}
                  aria-label="PO quantity"
                  value={poQty}
                  onChange={(e) => setPoQty(e.target.value)}
                  placeholder="Qty"
                  className="md:col-span-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                />
                <input
                  type="number"
                  min={0}
                  aria-label="Unit price"
                  value={poUnitPrice}
                  onChange={(e) => setPoUnitPrice(e.target.value)}
                  placeholder="Rate"
                  className="md:col-span-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                />

                <div className="md:col-span-4 flex items-center gap-3 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={poIsAsset}
                      onChange={(e) => setPoIsAsset(e.target.checked)}
                      className="rounded border-slate-300 text-[#167c73]"
                    />
                    Tag as Asset Equipment on Delivery
                  </label>
                </div>
                <div className="md:col-span-3 flex items-center gap-2 text-xs text-slate-600">
                  <span>Quotes compared:</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    aria-label="Quotes compared"
                    value={poQuoteCount}
                    onChange={(e) => setPoQuoteCount(e.target.value)}
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div className="md:col-span-3 flex items-center text-xs font-mono font-semibold text-slate-700 tabular-nums">
                  Total: {formatMoney((Number(poQty) || 0) * (Number(poUnitPrice) || 0))}
                </div>
                <button
                  type="submit"
                  className="md:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create PO
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">PO No</th>
                    <th className="px-4 py-3">Vendor / Item</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">3-Way Match</th>
                    <th className="px-4 py-3 text-right">Stage Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        <div className="font-semibold text-slate-900">{po.poNo}</div>
                        <div className="text-slate-500">{po.createdAt}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {po.itemName} ({po.quantity} × {formatMoney(po.unitPrice)})
                        </div>
                        <div className="text-xs text-slate-500">
                          {po.vendorName} · {po.quoteCount} quote(s) ·{' '}
                          {po.isAssetEquipment ? 'Fixed Asset' : po.category}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatMoney(po.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-slate-800">
                          {po.status.replace('_', ' ')}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {po.grnNo ? `${po.grnNo} · ${po.invoiceNo ?? ''}` : 'Awaiting delivery'}
                          {po.voucherNo ? ` · ${po.voucherNo}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {po.status !== 'QUOTATION' && (
                            <button
                              type="button"
                              onClick={() =>
                                setPrintableDoc({
                                  kind: 'PURCHASE_ORDER',
                                  title: 'PURCHASE ORDER',
                                  subtitle: `${activeTenant.name} · Purchase Office`,
                                  serialNo: po.poNo,
                                  issuedDate: po.createdAt,
                                  fields: [
                                    { label: 'PO Number', value: po.poNo },
                                    { label: 'Vendor', value: `${po.vendorName} (${po.vendorPhone})` },
                                    { label: 'Item', value: po.itemName },
                                    { label: 'Category', value: po.category },
                                    { label: 'Quantity', value: String(po.quantity) },
                                    { label: 'Unit Rate', value: formatMoney(po.unitPrice) },
                                    { label: 'Total Amount', value: formatMoney(po.totalAmount) },
                                    { label: 'Status', value: po.status.replace('_', ' ') },
                                  ],
                                  footerNote:
                                    'Please supply the above items as per approved quote and attach GST/Tax bill.',
                                  barcodeValue: po.poNo,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3 w-3" aria-hidden="true" />
                              Print PO
                            </button>
                          )}
                          {(po.status === 'RECEIVED_GRN' || po.status === 'PAID') && po.grnNo && (
                            <button
                              type="button"
                              onClick={() =>
                                setPrintableDoc({
                                  kind: 'GRN',
                                  title: 'GOODS RECEIVED NOTE (GRN)',
                                  subtitle: `${activeTenant.name} · Central Stores`,
                                  serialNo: po.grnNo ?? po.poNo,
                                  issuedDate: po.receivedDate ?? po.createdAt,
                                  fields: [
                                    { label: 'GRN No', value: po.grnNo ?? '-' },
                                    { label: 'PO No', value: po.poNo },
                                    { label: 'Vendor', value: po.vendorName },
                                    { label: 'Vendor Bill No', value: po.invoiceNo ?? '-' },
                                    { label: 'Item Received', value: `${po.itemName} (Qty ${po.quantity})` },
                                    { label: 'Bill Amount', value: formatMoney(po.totalAmount) },
                                    { label: 'Checked By', value: po.inspectedBy ?? 'Stores Officer' },
                                  ],
                                  footerNote:
                                    'Verified quantity and quality at Stores. Stock / Asset register updated.',
                                  barcodeValue: po.grnNo ?? po.poNo,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3 w-3" aria-hidden="true" />
                              Print GRN
                            </button>
                          )}
                          {po.status === 'QUOTATION' &&
                            (canApprovePO ? (
                              <button
                                type="button"
                                onClick={() => approvePurchaseOrder(po.id)}
                                className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                              >
                                Approve PO
                              </button>
                            ) : (
                              <span className="text-xs text-slate-500">Awaiting Approval</span>
                            ))}
                          {po.status === 'PO_APPROVED' &&
                            (canManageStock ? (
                              <div className="inline-flex items-center gap-1.5">
                                <input
                                  type="text"
                                  aria-label={`Vendor invoice for ${po.poNo}`}
                                  value={grnInvoiceInputs[po.id] ?? ''}
                                  onChange={(e) =>
                                    setGrnInvoiceInputs((prev) => ({
                                      ...prev,
                                      [po.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Bill No"
                                  className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    receivePurchaseOrderGrn(po.id, grnInvoiceInputs[po.id] ?? '')
                                  }
                                  className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
                                >
                                  Receive (GRN)
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">Awaiting Delivery</span>
                            ))}
                          {po.status === 'RECEIVED_GRN' &&
                            (canPayPO ? (
                              <button
                                type="button"
                                onClick={() => payPurchaseOrder(po.id)}
                                className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                              >
                                Pay Bill
                              </button>
                            ) : (
                              <span className="text-xs text-amber-700 font-medium">
                                Pending Accounts
                              </span>
                            ))}
                          {po.status === 'PAID' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Paid
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ==================== TAB: CAMPUS ASSET REGISTER ==================== */}
      {activeTab === 'ASSETS' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">
                  Campus Asset Register (Tagged Equipment)
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Track computers, projectors, lab instruments, generators, CCTV, and furniture with
                asset tags, warranty expiry, and service history.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <BulkImportButton
                  buttonLabel="Import Assets"
                  title="Bulk Import Campus Assets Register"
                  description="Upload Excel (.xlsx) or CSV of computers, lab instruments, projectors, and furniture."
                  templateBaseName={`${activeTenant.shortCode}_Campus_Assets`}
                  sheetName="Campus Assets"
                  columns={[
                    { key: 'assetTag', label: 'Asset Tag', aliases: ['Tag', 'Code'], example: 'AST-CSE-01' },
                    { key: 'name', label: 'Asset Name', aliases: ['Name', 'Item'], required: true, example: 'Dell OptiPlex Workstation' },
                    { key: 'category', label: 'Category', example: 'Computer' },
                    { key: 'location', label: 'Location', aliases: ['Room', 'Lab'], required: true, example: 'CSE Lab 1' },
                    { key: 'deptCode', label: 'Department Code', aliases: ['Department', 'Dept'], example: state.departments[0]?.code ?? '' },
                    { key: 'purchaseCost', label: 'Purchase Cost', aliases: ['Cost', 'Price'], example: '55000' },
                    { key: 'warrantyUntil', label: 'Warranty Until', aliases: ['Warranty'], example: '2028-12-31' },
                    { key: 'amcVendor', label: 'AMC Vendor', aliases: ['Vendor'], example: '' },
                  ]}
                  validateRow={(r) => {
                    if (!r.name || !r.location) return { ok: false, error: 'Asset Name and Location are required.' };
                    const aCats = ['Computer', 'Lab Equipment', 'Projector', 'AC / Electrical', 'Furniture', 'Generator / Lift', 'Other'] as const;
                    const cat = (aCats.find((c) => c.toLowerCase() === (r.category || '').toLowerCase()) ?? 'Other') as (typeof aCats)[number];
                    const dept = state.departments.find((d) => d.code.toLowerCase() === r.deptCode.toLowerCase()) ?? state.departments[0];
                    return { ok: true, value: { assetTag: r.assetTag || undefined, name: r.name, category: cat, location: r.location, departmentId: dept?.id ?? 'dept-cse', purchaseDate: new Date().toISOString().slice(0, 10), purchaseCost: Math.max(0, Number(r.purchaseCost) || 0), warrantyUntil: r.warrantyUntil || '2028-12-31', amcVendor: r.amcVendor || undefined, status: 'WORKING' as const } };
                  }}
                  onImport={(rows) => { rows.forEach((row) => addCampusAsset(row)); return rows.length; }}
                />
                <button
                type="button"
                onClick={() =>
                  exportTableCsv(
                    `${activeTenant.shortCode}_Campus_Assets`,
                    ['Asset Tag', 'Name', 'Category', 'Location', 'Department', 'Purchase Date', 'Purchase Cost', 'Warranty Until', 'AMC Vendor', 'Status'],
                    state.campusAssets.map((a) => [
                      a.assetTag,
                      a.name,
                      a.category,
                      a.location,
                      deptMap.get(a.departmentId)?.code ?? a.departmentId,
                      a.purchaseDate,
                      a.purchaseCost,
                      a.warrantyUntil,
                      a.amcVendor ?? '',
                      a.status,
                    ])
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
                    `${activeTenant.shortCode}_Campus_Assets`,
                    'Campus Assets',
                    ['Asset Tag', 'Name', 'Category', 'Location', 'Department', 'Purchase Date', 'Purchase Cost', 'Warranty Until', 'AMC Vendor', 'Status'],
                    state.campusAssets.map((a) => [
                      a.assetTag,
                      a.name,
                      a.category,
                      a.location,
                      deptMap.get(a.departmentId)?.code ?? a.departmentId,
                      a.purchaseDate,
                      a.purchaseCost,
                      a.warrantyUntil,
                      a.amcVendor ?? '',
                      a.status,
                    ])
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel
              </button>
            </div>
          </div>

          {canManageAssets && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!astName.trim() || !astLocation.trim()) return;
                addCampusAsset({
                  assetTag: astTag.trim() || undefined,
                  name: astName.trim(),
                  category: astCategory,
                  location: astLocation.trim(),
                  departmentId: astDeptId || state.departments[0]?.id || 'dept-cse',
                  purchaseDate: new Date().toISOString().slice(0, 10),
                  purchaseCost: Math.max(0, Number(astCost) || 0),
                  warrantyUntil: astWarranty,
                  amcVendor: astAmcVendor.trim() || undefined,
                  status: 'WORKING',
                });
                setAstTag('');
                setAstName('');
                setAstLocation('');
                setAstAmcVendor('');
              }}
              className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:grid-cols-12"
            >
              <input
                type="text"
                aria-label="Asset tag"
                value={astTag}
                onChange={(e) => setAstTag(e.target.value)}
                placeholder="Tag (auto if blank)"
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                aria-label="Asset name"
                value={astName}
                onChange={(e) => setAstName(e.target.value)}
                placeholder="Equipment name *"
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Asset category"
                value={astCategory}
                onChange={(e) => setAstCategory(e.target.value as CampusAsset['category'])}
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Computer / IT">Computer / IT</option>
                <option value="Projector / AV">Projector / AV</option>
                <option value="Lab Equipment">Lab Equipment</option>
                <option value="Furniture">Furniture</option>
                <option value="Electrical / UPS">Electrical / UPS</option>
                <option value="Vehicle">Vehicle</option>
                <option value="Security / CCTV">Security / CCTV</option>
              </select>
              <input
                type="text"
                aria-label="Asset location"
                value={astLocation}
                onChange={(e) => setAstLocation(e.target.value)}
                placeholder="Room / Lab location *"
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Asset department"
                value={astDeptId}
                onChange={(e) => setAstDeptId(e.target.value)}
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min={0}
                aria-label="Purchase cost"
                value={astCost}
                onChange={(e) => setAstCost(e.target.value)}
                placeholder="Cost"
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="date"
                aria-label="Warranty until"
                value={astWarranty}
                onChange={(e) => setAstWarranty(e.target.value)}
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                aria-label="AMC Vendor"
                value={astAmcVendor}
                onChange={(e) => setAstAmcVendor(e.target.value)}
                placeholder="AMC / Service vendor (optional)"
                className="md:col-span-5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="md:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tag Asset
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Asset Tag</th>
                  <th className="px-4 py-3">Equipment / Location</th>
                  <th className="px-4 py-3">Warranty / AMC</th>
                  <th className="px-4 py-3 text-right">Value</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Lifecycle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {state.campusAssets.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#167c73]">
                      {a.assetTag}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{a.name}</div>
                      <div className="text-xs text-slate-500">
                        {a.category} · {a.location}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-mono">Warranty: {a.warrantyUntil}</div>
                      <div>{a.amcVendor ? `AMC: ${a.amcVendor}` : 'No AMC'}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatMoney(a.purchaseCost)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          a.status === 'WORKING'
                            ? 'text-emerald-700'
                            : a.status === 'UNDER_REPAIR'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }
                      >
                        {a.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {a.status === 'WORKING' && (
                          <>
                            {canViewRepairs && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRepAssetId(a.id);
                                  setRepLocation(a.location);
                                  onNavigateTab('REPAIRS');
                                }}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                              >
                                Report Repair
                              </button>
                            )}
                            {canManageAssets && (
                              <button
                                type="button"
                                onClick={() => updateCampusAssetStatus(a.id, 'CONDEMNED')}
                                className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                              >
                                Condemn
                              </button>
                            )}
                          </>
                        )}
                        {a.status === 'UNDER_REPAIR' && canManageAssets && (
                          <button
                            type="button"
                            onClick={() => updateCampusAssetStatus(a.id, 'WORKING')}
                            className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                          >
                            Mark Working
                          </button>
                        )}
                        {a.status === 'CONDEMNED' && canManageAssets && (
                          <button
                            type="button"
                            onClick={() => updateCampusAssetStatus(a.id, 'DISPOSED')}
                            className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-800 hover:bg-red-100"
                          >
                            Mark Disposed
                          </button>
                        )}
                        {a.status === 'DISPOSED' && (
                          <span className="text-xs text-slate-400">Written Off</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ==================== TAB: REPAIRS & PREVENTIVE AMC ==================== */}
      {activeTab === 'REPAIRS' && (
        <div className="space-y-6">
          {/* Repair Tickets Section */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Repair Helpdesk (Work Orders)
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Assign internal technicians or AMC vendors, request spare parts from Stores, mark
                  fixed, and close on requester sign-off.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    exportTableCsv(
                      `${activeTenant.shortCode}_Repair_Tickets`,
                      ['Ticket No', 'Date', 'Category', 'Location', 'Issue Summary', 'Urgency', 'Reported By', 'Assigned To', 'Status', 'Closed Date'],
                      state.repairTickets.map((t) => [
                        t.ticketNo,
                        t.createdAt,
                        t.category,
                        t.location,
                        t.issueSummary,
                        t.urgency,
                        t.reportedByName,
                        t.assignedToName ?? '',
                        t.status,
                        t.closedAt ?? '',
                      ])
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
                      `${activeTenant.shortCode}_Repair_Tickets`,
                      'Repair Tickets',
                      ['Ticket No', 'Date', 'Category', 'Location', 'Issue Summary', 'Urgency', 'Reported By', 'Assigned To', 'Status', 'Closed Date'],
                      state.repairTickets.map((t) => [
                        t.ticketNo,
                        t.createdAt,
                        t.category,
                        t.location,
                        t.issueSummary,
                        t.urgency,
                        t.reportedByName,
                        t.assignedToName ?? '',
                        t.status,
                        t.closedAt ?? '',
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Excel
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!repLocation.trim() || !repSummary.trim()) return;
                addRepairTicket({
                  reportedByName: repReporter.trim() || state.activeRole,
                  reportedByRole: state.activeRole,
                  category: repCategory,
                  location: repLocation.trim(),
                  assetId: repAssetId || undefined,
                  issueSummary: repSummary.trim(),
                  urgency: repUrgency,
                });
                setRepLocation('');
                setRepAssetId('');
                setRepSummary('');
              }}
              className="grid grid-cols-1 gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:grid-cols-12"
            >
              <select
                aria-label="Repair category"
                value={repCategory}
                onChange={(e) => setRepCategory(e.target.value as RepairTicket['category'])}
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="Electrical">Electrical</option>
                <option value="Plumbing">Plumbing</option>
                <option value="IT / Network">IT / Network</option>
                <option value="Lab Equipment">Lab Equipment</option>
                <option value="Furniture / Civil">Furniture / Civil</option>
                <option value="AC / Cooling">AC / Cooling</option>
                <option value="Vehicle">Vehicle</option>
              </select>
              <input
                type="text"
                aria-label="Repair location"
                value={repLocation}
                onChange={(e) => setRepLocation(e.target.value)}
                placeholder="Room / Lab / Hostel *"
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <select
                aria-label="Tagged asset"
                value={repAssetId}
                onChange={(e) => setRepAssetId(e.target.value)}
                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Linked Asset (optional)...</option>
                {state.campusAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetTag} — {a.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Repair urgency"
                value={repUrgency}
                onChange={(e) => setRepUrgency(e.target.value as RepairTicket['urgency'])}
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="URGENT">Urgent</option>
              </select>
              <input
                type="text"
                aria-label="Reported by"
                value={repReporter}
                onChange={(e) => setRepReporter(e.target.value)}
                placeholder="Reported by"
                className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                aria-label="Issue description"
                value={repSummary}
                onChange={(e) => setRepSummary(e.target.value)}
                placeholder="Describe fault (e.g. Fan capacitor blown, tap leaking, projector no signal) *"
                className="md:col-span-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="md:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#167c73] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#11635b] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Log Ticket
              </button>
            </form>

            {/* Quick Spare Part Request Inline Bar */}
            {sparePartTicketId && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!sparePartName.trim()) return;
                  const tk = state.repairTickets.find((t) => t.id === sparePartTicketId);
                  addMaterialIndent({
                    requestedByName: tk?.assignedToName ?? 'Maintenance Team',
                    departmentId: state.departments[0]?.id ?? 'dept-cse',
                    category: 'Maintenance Spares',
                    itemName: sparePartName.trim(),
                    quantity: Math.max(1, Number(sparePartQty) || 1),
                    unit: 'Units',
                    urgency: 'URGENT',
                    purpose: `Spare part for repair ${tk?.ticketNo ?? ''} at ${tk?.location ?? ''}`,
                    linkedTicketId: sparePartTicketId,
                  });
                  setSparePartTicketId(null);
                  setSparePartName('');
                  setSparePartQty('1');
                }}
                className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50/70 px-5 py-3"
              >
                <span className="text-xs font-semibold text-amber-900">
                  Request Spare Part for Ticket:
                </span>
                <input
                  type="text"
                  aria-label="Spare part name"
                  value={sparePartName}
                  onChange={(e) => setSparePartName(e.target.value)}
                  placeholder="Spare part name (e.g. Ceiling Fan Capacitor 2.5uF)"
                  className="flex-1 min-w-[200px] rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  aria-label="Spare part quantity"
                  value={sparePartQty}
                  onChange={(e) => setSparePartQty(e.target.value)}
                  className="w-16 rounded-md border border-amber-300 bg-white px-2 py-1 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="rounded-md bg-[#167c73] px-3 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                >
                  Send to Stores
                </button>
                <button
                  type="button"
                  onClick={() => setSparePartTicketId(null)}
                  className="text-xs text-slate-600 hover:underline"
                >
                  Cancel
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Ticket No</th>
                    <th className="px-4 py-3">Location / Problem</th>
                    <th className="px-4 py-3">Assigned Technician / Vendor</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Workflow Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.repairTickets.map((t) => {
                    const linkedAsset = t.assetId ? assetMap.get(t.assetId) : undefined;
                    const defaultAssignee =
                      assignPick[t.id] ?? technicianOptions[0]?.fullName ?? 'Campus Electrician';
                    return (
                      <tr key={t.id}>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          <div className="font-semibold text-slate-900">{t.ticketNo}</div>
                          <div className="text-slate-500">{t.createdAt}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {t.location}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              · {t.category}
                            </span>
                            {t.urgency === 'URGENT' && (
                              <span className="ml-2 font-mono text-[11px] font-semibold text-red-700">
                                URGENT
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600">{t.issueSummary}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            By {t.reportedByName}
                            {linkedAsset ? ` · Asset ${linkedAsset.assetTag}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {t.assignedToName ? (
                            <div>
                              <div className="font-medium text-slate-900">{t.assignedToName}</div>
                              <div className="text-[11px] text-slate-500">
                                {t.assignedType === 'VENDOR' ? 'External Vendor' : 'Internal Staff'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              t.status === 'CLOSED' || t.status === 'FIXED'
                                ? 'text-emerald-700'
                                : t.status === 'WAITING_PARTS'
                                  ? 'text-amber-700'
                                  : 'text-slate-800'
                            }
                          >
                            {t.status.replace('_', ' ')}
                          </span>
                          {t.closedAt && (
                            <div className="font-mono text-[11px] font-normal text-slate-500">
                              Closed {t.closedAt}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                            {t.status === 'OPEN' && canManageRepairs && (
                              <>
                                <select
                                  aria-label={`Assign technician for ${t.ticketNo}`}
                                  value={defaultAssignee}
                                  onChange={(e) =>
                                    setAssignPick((prev) => ({ ...prev, [t.id]: e.target.value }))
                                  }
                                  className="max-w-[160px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                                >
                                  <optgroup label="Campus Technicians">
                                    {technicianOptions.map((emp) => (
                                      <option key={emp.id} value={emp.fullName}>
                                        {emp.fullName} ({emp.designation})
                                      </option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="External AMC Vendors">
                                    <option value="VENDOR:Authorized AMC Service">
                                      Authorized AMC Service
                                    </option>
                                    <option value="VENDOR:CoolTech AC Services">
                                      CoolTech AC Services
                                    </option>
                                    <option value="VENDOR:Apex Power Systems">
                                      Apex Power Systems
                                    </option>
                                  </optgroup>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const isVendor = defaultAssignee.startsWith('VENDOR:');
                                    const cleanName = isVendor
                                      ? defaultAssignee.replace('VENDOR:', '')
                                      : defaultAssignee;
                                    assignRepairTicket(
                                      t.id,
                                      cleanName,
                                      isVendor ? 'VENDOR' : 'INTERNAL'
                                    );
                                  }}
                                  className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                >
                                  Assign
                                </button>
                              </>
                            )}
                            {t.status === 'OPEN' && !canManageRepairs && (
                              <span className="text-xs text-slate-500">Queued for Maintenance</span>
                            )}
                            {(t.status === 'ASSIGNED' || t.status === 'WAITING_PARTS') &&
                              canManageRepairs && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setSparePartTicketId(t.id)}
                                    className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                                  >
                                    Need Spare
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRepairTicketStatus(
                                        t.id,
                                        'FIXED',
                                        'Repaired and tested on site'
                                      )
                                    }
                                    className="rounded-md bg-[#167c73] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#11635b]"
                                  >
                                    Mark Fixed
                                  </button>
                                </>
                              )}
                            {(t.status === 'ASSIGNED' || t.status === 'WAITING_PARTS') &&
                              !canManageRepairs && (
                                <span className="text-xs text-slate-500">In Progress</span>
                              )}
                            {t.status === 'FIXED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setClosingTicketId(t.id);
                                  setCloseRepairCost(String(t.repairCost ?? 0));
                                  setCloseRepairNotes(t.repairNotes ?? 'Repaired and verified on site');
                                  setCloseRepairProof(t.proofAttachment);
                                }}
                                className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                              >
                                Sign Off (Close)
                              </button>
                            )}
                            {t.status === 'CLOSED' && (
                              <span className="text-xs font-medium text-emerald-700">
                                {t.proofAttachment ? 'Done · Bill Verified' : 'Done'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {closingTicketId && (
              <div className="border-t border-slate-200 bg-slate-50/90 px-5 py-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Sign Off Repair Ticket & Attach Vendor Invoice Proof
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Any repair cost above 0 requires attaching the spare-parts / vendor bill photo before closing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClosingTicketId(null)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="md:col-span-3">
                    <label htmlFor="rep-close-cost" className="block text-xs font-medium text-slate-700">
                      Repair Bill Cost
                    </label>
                    <input
                      id="rep-close-cost"
                      type="number"
                      min={0}
                      value={closeRepairCost}
                      onChange={(e) => setCloseRepairCost(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label htmlFor="rep-close-notes" className="block text-xs font-medium text-slate-700">
                      Sign-off Notes
                    </label>
                    <input
                      id="rep-close-notes"
                      type="text"
                      value={closeRepairNotes}
                      onChange={(e) => setCloseRepairNotes(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="md:col-span-5">
                    <ReceiptProofPicker
                      label="Spare-Parts / Vendor Invoice Photo"
                      required={Number(closeRepairCost) > 0}
                      value={closeRepairProof}
                      onChange={setCloseRepairProof}
                      compact
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const numericCost = Math.max(0, Number(closeRepairCost) || 0);
                      updateRepairTicketStatus(
                        closingTicketId,
                        'CLOSED',
                        closeRepairNotes.trim() || 'Signed off',
                        numericCost,
                        closeRepairProof,
                        numericCost > 0
                      );
                      if (numericCost === 0 || closeRepairProof) {
                        setClosingTicketId(null);
                      }
                    }}
                    className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                  >
                    Confirm & Close Ticket
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Preventive Maintenance / AMC Schedule Section */}
          {canManageRepairs && (
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#167c73]" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Preventive Maintenance (AMC Schedule)
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Recurring servicing for water purifiers, UPS batteries, fire extinguishers, buses,
                    and lab instrument calibration.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      exportTableCsv(
                        `${activeTenant.shortCode}_AMC_Schedule`,
                        ['Service Item', 'Category', 'Vendor', 'Frequency', 'Last Done', 'Next Due', 'Est Cost', 'Status'],
                        state.amcSchedules.map((a) => [
                          a.title,
                          a.category,
                          a.vendorName,
                          a.frequency,
                          a.lastDoneDate,
                          a.nextDueDate,
                          a.estimatedCost,
                          a.status,
                        ])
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
                        `${activeTenant.shortCode}_AMC_Schedule`,
                        'AMC Schedule',
                        ['Service Item', 'Category', 'Vendor', 'Frequency', 'Last Done', 'Next Due', 'Est Cost', 'Status'],
                        state.amcSchedules.map((a) => [
                          a.title,
                          a.category,
                          a.vendorName,
                          a.frequency,
                          a.lastDoneDate,
                          a.nextDueDate,
                          a.estimatedCost,
                          a.status,
                        ])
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
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Service Item</th>
                      <th className="px-4 py-3">Vendor / Cycle</th>
                      <th className="px-4 py-3">Last / Next Due</th>
                      <th className="px-4 py-3 text-right">Est. Cost</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.amcSchedules.map((amc) => (
                      <tr key={amc.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{amc.title}</div>
                          <div className="text-xs text-slate-500">{amc.category}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <div className="font-medium text-slate-900">{amc.vendorName}</div>
                          <div className="text-slate-500">{amc.frequency}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums">
                          <div className="text-slate-500">Last: {amc.lastDoneDate}</div>
                          <div className="font-semibold text-slate-900">Due: {amc.nextDueDate}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatMoney(amc.estimatedCost)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              amc.status === 'OVERDUE'
                                ? 'text-red-700'
                                : amc.status === 'DUE_SOON'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }
                          >
                            {amc.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => completeAmcService(amc.id)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            Mark Serviced
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
