import React, { useEffect, useMemo, useState } from 'react';
import { AdminUser, OrderLevel, OrderStatus, TShirtOrder } from '../types';
import {
  getEffectiveDeliveryStatus,
  getEffectivePaymentStatus,
  getOrderLevel,
  moveOrderLevel,
  normalizePhoneDigits,
  subscribeToOrders,
  updateOrderAdminNotes,
  updateOrderStatus,
} from '../services/firebaseGalleryService';
import {
  DateFilterPreset,
  ORDER_STATUS_OPTIONS,
  ORDER_STATUS_STYLES,
  PAYMENT_STATUS_OPTIONS,
  PAYMENT_STATUS_STYLES,
  formatCurrency,
  formatOrderMoney,
  formatOrderDateTime,
  getOrderDeliveryMethodDisplay,
  getPaymentMethodLabel,
  isWithinDateFilter,
} from '../utils/orderHelpers';
import { exportThreeLevelExcelWorkbook, exportSingleSheetExcel } from '../utils/excelExport';
import { OrderFlipCard } from './OrderFlipCard';
import { OrderDetailModal } from './OrderDetailModal';
import { OrderInvoiceModal } from './OrderInvoiceModal';
import { ScreenshotViewerModal } from './ScreenshotViewerModal';
import {
  Package,
  Clock,
  Search,
  Filter,
  ArrowUpDown,
  LayoutGrid,
  Table as TableIcon,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Truck,
  XCircle,
  Loader2,
  Shirt,
  Eye,
  AlertCircle,
  FileSpreadsheet,
  Printer,
  FileText,
  ArrowRight,
  Check,
  Edit2,
  Phone,
  MessageCircle,
  ExternalLink,
  DollarSign,
  Layers,
  Send,
  HelpCircle,
} from 'lucide-react';

interface AdminOrdersTabProps {
  adminUser?: AdminUser | null;
  onNavigateToPayment?: (orderId: string) => void;
  onNavigateToCourier?: (orderId: string) => void;
}

type SortField = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc' | 'qty_desc' | 'name_asc' | 'status';

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  adminUser = null,
  onNavigateToPayment,
  onNavigateToCourier,
}) => {
  const [orders, setOrders] = useState<TShirtOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 3-Level Management Tab
  const [activeLevel, setActiveLevel] = useState<OrderLevel>('all');

  // Filters, Search, Sort & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('date_desc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Modals state
  const [selectedOrder, setSelectedOrder] = useState<TShirtOrder | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<TShirtOrder | null>(null);
  const [screenshotViewer, setScreenshotViewer] = useState<{ url: string; orderId: string } | null>(null);

  // Movement Modal state
  const [moveModalData, setMoveModalData] = useState<{
    order: TShirtOrder;
    targetLevel: OrderLevel;
  } | null>(null);
  const [moveRemarks, setMoveRemarks] = useState('');
  const [moveSubmitting, setMoveSubmitting] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  // Inline Admin Remarks editing
  const [editingRemarksOrderId, setEditingRemarksOrderId] = useState<string | null>(null);
  const [editingRemarksText, setEditingRemarksText] = useState('');
  const [savingRemarks, setSavingRemarks] = useState(false);

  // Real-time subscription to orders
  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToOrders(
      (list) => {
        setOrders(list);
        setLoading(false);
        setErrorMsg(null);
      },
      (err) => {
        console.error('Failed to subscribe to orders:', err);
        setErrorMsg('Failed to sync orders in real-time. Check network or permissions.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Compute live Dashboard Statistics
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    let allCount = 0;
    let finishedCount = 0;
    let deliveredCount = 0;
    let totalRevenue = 0;
    let pendingPaymentAmount = 0;
    let verifiedPaymentAmount = 0;

    orders.forEach((o) => {
      const level = getOrderLevel(o);
      if (level === 'all') allCount++;
      else if (level === 'finished') finishedCount++;
      else if (level === 'delivered') deliveredCount++;

      const pStatus = getEffectivePaymentStatus(o);
      const amt = Number(o.totalPrice) || 0;
      totalRevenue += amt;

      if (pStatus === 'Verified') {
        verifiedPaymentAmount += amt;
      } else {
        pendingPaymentAmount += amt;
      }
    });

    return {
      totalOrders,
      allCount,
      finishedCount,
      deliveredCount,
      totalRevenue,
      pendingPaymentAmount,
      verifiedPaymentAmount,
    };
  }, [orders]);

  // Filter orders according to active 3-level tab
  const levelFilteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const level = getOrderLevel(o);
      if (activeLevel === 'all') {
        // Level 1: All active incoming orders (not yet moved to finished or delivered)
        return level === 'all';
      }
      if (activeLevel === 'finished') {
        // Level 2: Finished orders
        return level === 'finished';
      }
      if (activeLevel === 'delivered') {
        // Level 3: Delivered orders
        return level === 'delivered';
      }
      return true;
    });
  }, [orders, activeLevel]);

  // Apply Search, Date range, and multi-criteria filters
  const filteredOrders = useMemo(() => {
    return levelFilteredOrders.filter((order) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const idMatch = order.id.toLowerCase().includes(q);
        const nameMatch = (order.customer?.fullName || '').toLowerCase().includes(q);
        const phoneMatch = (order.customer?.phone || '').includes(q);
        const whatsAppMatch = (order.customer?.whatsApp || order.whatsApp || '').includes(q);
        const emailMatch = (order.customer?.email || '').toLowerCase().includes(q);
        const pinMatch = (order.customer?.zipCode || '').includes(q);
        const cityMatch = (order.customer?.city || '').toLowerCase().includes(q);
        const txnMatch = (order.paymentTxnId || '').toLowerCase().includes(q);
        const garmentMatch = (order.garmentName || '').toLowerCase().includes(q);
        const courierMatch = (order.courier?.courierCompany || '').toLowerCase().includes(q);
        const trackingMatch = (order.courier?.trackingId || '').toLowerCase().includes(q);

        if (
          !idMatch &&
          !nameMatch &&
          !phoneMatch &&
          !whatsAppMatch &&
          !emailMatch &&
          !pinMatch &&
          !cityMatch &&
          !txnMatch &&
          !garmentMatch &&
          !courierMatch &&
          !trackingMatch
        ) {
          return false;
        }
      }

      // 2. Date Filter
      if (
        !isWithinDateFilter(
          order.createdAt,
          datePreset,
          customStartDate || undefined,
          customEndDate || undefined
        )
      ) {
        return false;
      }

      // 3. Payment Filter
      if (paymentFilter !== 'all') {
        const effPayment = getEffectivePaymentStatus(order);
        if (effPayment !== paymentFilter) return false;
      }

      // 4. Delivery Method Filter
      if (deliveryFilter !== 'all') {
        if (order.deliveryMethod !== deliveryFilter) return false;
      }

      return true;
    });
  }, [levelFilteredOrders, searchQuery, datePreset, customStartDate, customEndDate, paymentFilter, deliveryFilter]);

  // Apply Sorting
  const sortedOrders = useMemo(() => {
    return [...filteredOrders].sort((a, b) => {
      if (sortField === 'date_desc') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortField === 'date_asc') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortField === 'amount_desc') {
        return (b.totalPrice || 0) - (a.totalPrice || 0);
      }
      if (sortField === 'amount_asc') {
        return (a.totalPrice || 0) - (b.totalPrice || 0);
      }
      if (sortField === 'qty_desc') {
        return (b.quantity || 0) - (a.quantity || 0);
      }
      if (sortField === 'name_asc') {
        return (a.customer?.fullName || '').localeCompare(b.customer?.fullName || '');
      }
      if (sortField === 'status') {
        return a.status.localeCompare(b.status);
      }
      return 0;
    });
  }, [filteredOrders, sortField]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedOrders.slice(start, start + pageSize);
  }, [sortedOrders, currentPage, pageSize]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeLevel, searchQuery, datePreset, customStartDate, customEndDate, paymentFilter, deliveryFilter, pageSize]);

  // Handle Order Status Quick Change
  const handleQuickStatusChange = async (order: TShirtOrder, nextStatus: OrderStatus) => {
    if (!adminUser?.isAdmin) {
      alert('Only authenticated administrators can update order status.');
      return;
    }
    try {
      await updateOrderStatus(
        order,
        nextStatus,
        adminUser,
        `Quick updated from Excel Grid to ${nextStatus}`
      );
    } catch (e: any) {
      alert(`Status update failed: ${e.message}`);
    }
  };

  // Handle Inline Admin Remarks Save
  const handleSaveRemarks = async (order: TShirtOrder, remarksText?: string) => {
    if (!adminUser?.isAdmin) {
      alert('Only authenticated administrators can update admin remarks.');
      return;
    }
    setSavingRemarks(true);
    try {
      await updateOrderAdminNotes(order, remarksText ?? editingRemarksText, adminUser);
      setEditingRemarksOrderId(null);
      setEditingRemarksText('');
    } catch (err: any) {
      alert(`Failed to save admin remarks: ${err.message}`);
    } finally {
      setSavingRemarks(false);
    }
  };

  // Open Movement Modal with safeguards
  const handleOpenMoveModal = (order: TShirtOrder, targetLevel: OrderLevel) => {
    setMoveModalData({ order, targetLevel });
    setMoveRemarks('');
    setMoveError(null);
  };

  // Execute Order Level Movement
  const handleConfirmMove = async () => {
    if (!moveModalData || !adminUser) return;
    setMoveSubmitting(true);
    setMoveError(null);

    try {
      await moveOrderLevel({
        order: moveModalData.order,
        toLevel: moveModalData.targetLevel,
        remarks: moveRemarks.trim(),
        adminUser,
      });
      setMoveModalData(null);
      setMoveRemarks('');
    } catch (err: any) {
      setMoveError(err.message || 'Failed to move order level.');
    } finally {
      setMoveSubmitting(false);
    }
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchQuery('');
    setDatePreset('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setPaymentFilter('all');
    setDeliveryFilter('all');
    setSortField('date_desc');
  };

  // Export 3-Sheet Excel Workbook
  const handleExportFullWorkbook = () => {
    exportThreeLevelExcelWorkbook(orders);
  };

  // Export Current Level Sheet
  const handleExportCurrentSheet = () => {
    const levelLabel =
      activeLevel === 'all'
        ? 'All Orders'
        : activeLevel === 'finished'
        ? 'Finished Orders'
        : 'Delivered Orders';
    exportSingleSheetExcel(
      sortedOrders,
      levelLabel,
      `NextPrinters_${levelLabel.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  // Print current filtered orders
  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP LIVE STATISTICS DASHBOARD */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {/* Total Orders */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Orders</span>
            <Package className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-2">{stats.totalOrders}</p>
          <span className="text-[10px] text-slate-400 font-medium">All logged records</span>
        </div>

        {/* Level 1 - All Active */}
        <div
          onClick={() => setActiveLevel('all')}
          className={`cursor-pointer rounded-xl p-3.5 border transition-all shadow-sm flex flex-col justify-between ${
            activeLevel === 'all'
              ? 'bg-sky-50 border-sky-300 ring-2 ring-sky-500/20'
              : 'bg-white border-slate-200 hover:border-sky-300'
          }`}
        >
          <div className="flex items-center justify-between text-sky-700">
            <span className="text-[11px] font-bold uppercase tracking-wider">Level 1: New</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-xl font-extrabold text-sky-900 mt-2">{stats.allCount}</p>
          <span className="text-[10px] text-sky-600 font-medium">Pending & In Production</span>
        </div>

        {/* Level 2 - Finished Orders */}
        <div
          onClick={() => setActiveLevel('finished')}
          className={`cursor-pointer rounded-xl p-3.5 border transition-all shadow-sm flex flex-col justify-between ${
            activeLevel === 'finished'
              ? 'bg-teal-50 border-teal-300 ring-2 ring-teal-500/20'
              : 'bg-white border-slate-200 hover:border-teal-300'
          }`}
        >
          <div className="flex items-center justify-between text-teal-700">
            <span className="text-[11px] font-bold uppercase tracking-wider">Level 2: Finished</span>
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-xl font-extrabold text-teal-900 mt-2">{stats.finishedCount}</p>
          <span className="text-[10px] text-teal-600 font-medium">Ready for Dispatch</span>
        </div>

        {/* Level 3 - Delivered Orders */}
        <div
          onClick={() => setActiveLevel('delivered')}
          className={`cursor-pointer rounded-xl p-3.5 border transition-all shadow-sm flex flex-col justify-between ${
            activeLevel === 'delivered'
              ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-[11px] font-bold uppercase tracking-wider">Level 3: Delivered</span>
            <Truck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-extrabold text-emerald-900 mt-2">{stats.deliveredCount}</p>
          <span className="text-[10px] text-emerald-600 font-medium">Completed & Invoiced</span>
        </div>

        {/* Total Revenue */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Revenue</span>
            <DollarSign className="w-4 h-4 text-slate-700" />
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-2">{formatCurrency(stats.totalRevenue)}</p>
          <span className="text-[10px] text-slate-400 font-medium">Gross order value</span>
        </div>

        {/* Pending Payments */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-amber-700">
            <span className="text-[11px] font-bold uppercase tracking-wider">Pending Pay</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-xl font-extrabold text-amber-900 mt-2">{formatCurrency(stats.pendingPaymentAmount)}</p>
          <span className="text-[10px] text-amber-600 font-medium">Under verification</span>
        </div>

        {/* Verified Payments */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-teal-700">
            <span className="text-[11px] font-bold uppercase tracking-wider">Verified Pay</span>
            <ShieldCheck className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-xl font-extrabold text-teal-900 mt-2">{formatCurrency(stats.verifiedPaymentAmount)}</p>
          <span className="text-[10px] text-teal-600 font-medium">Settled & Confirmed</span>
        </div>
      </div>

      {/* 2. 3-LEVEL NAVIGATION TABS & ACTION BUTTONS BAR */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          {/* Level Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            <button
              onClick={() => setActiveLevel('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
                activeLevel === 'all'
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Level 1: ALL ORDERS</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  activeLevel === 'all' ? 'bg-white text-sky-700' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {stats.allCount}
              </span>
            </button>

            <button
              onClick={() => setActiveLevel('finished')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
                activeLevel === 'finished'
                  ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Level 2: FINISHED ORDERS</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  activeLevel === 'finished' ? 'bg-white text-teal-700' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {stats.finishedCount}
              </span>
            </button>

            <button
              onClick={() => setActiveLevel('delivered')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap ${
                activeLevel === 'delivered'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Level 3: DELIVERED ORDERS</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  activeLevel === 'delivered' ? 'bg-white text-emerald-700' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {stats.deliveredCount}
              </span>
            </button>
          </div>

          {/* Excel Export & Print Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleExportFullWorkbook}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              title="Download 3-Sheet Excel Workbook (ALL ORDERS, FINISHED ORDERS, DELIVERED ORDERS)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export 3-Sheet Excel (.xlsx)</span>
            </button>

            <button
              onClick={handleExportCurrentSheet}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              title="Export only current view to Excel"
            >
              <FileText className="w-3.5 h-3.5 text-teal-600" />
              <span>Export Current View</span>
            </button>

            <button
              onClick={handlePrintReport}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              title="Print Orders Report"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline">Print Report</span>
            </button>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-300">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'table' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Excel Table View"
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'cards' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Flip Cards View"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 3. MULTI-CRITERIA SEARCH & FILTER TOOLBAR */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          {/* Universal Search Input */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Order ID, Name, Phone, PIN, Txn..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
            />
          </div>

          {/* Date Filter Preset */}
          <div>
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as DateFilterPreset)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Payment Status Filter */}
          <div>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Payments</option>
              {PAYMENT_STATUS_OPTIONS.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>

          {/* Delivery Method Filter */}
          <div>
            <select
              value={deliveryFilter}
              onChange={(e) => setDeliveryFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:border-sky-500"
            >
              <option value="all">All Delivery Types</option>
              <option value="normal_courier">Normal Courier</option>
              <option value="bus_parcel">Bus Parcel</option>
              <option value="direct_delivery">Direct Company (₹0)</option>
            </select>
          </div>

          {/* Sort By Field */}
          <div className="flex items-center gap-1.5">
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SortField)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:border-sky-500"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
              <option value="qty_desc">Highest Quantity</option>
              <option value="name_asc">Customer Name A-Z</option>
              <option value="status">Order Status</option>
            </select>

            {(searchQuery || datePreset !== 'all' || paymentFilter !== 'all' || deliveryFilter !== 'all') && (
              <button
                onClick={handleResetFilters}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl border border-slate-300 transition-colors"
                title="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Custom Date Inputs if 'custom' is active */}
        {datePreset === 'custom' && (
          <div className="flex items-center gap-2 pt-1 text-xs">
            <span className="text-slate-500 font-medium">From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800"
            />
            <span className="text-slate-500 font-medium">To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800"
            />
          </div>
        )}
      </div>

      {/* 4. ORDERS DATA REPRESENTATION */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-sky-600 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Loading Order Management Data...</p>
        </div>
      ) : sortedOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No Orders Found in this View</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {searchQuery || paymentFilter !== 'all' || deliveryFilter !== 'all' || datePreset !== 'all'
              ? 'Try adjusting your search criteria or date filters.'
              : `No orders currently residing in Level: ${activeLevel.toUpperCase()}.`}
          </p>
          <button
            onClick={handleResetFilters}
            className="px-3.5 py-1.5 bg-sky-50 text-sky-700 border border-sky-300 rounded-xl text-xs font-bold hover:bg-sky-100 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'table' ? (
        /* EXCEL-STYLE STRUCTURED TABLE (19 COLUMNS) */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                  <th className="py-3 px-3 w-12 text-center">S.No</th>
                  <th className="py-3 px-3">Order ID</th>
                  <th className="py-3 px-3">Date & Time</th>
                  <th className="py-3 px-3 min-w-[140px]">Customer Name</th>
                  <th className="py-3 px-3 min-w-[130px]">Mobile / WhatsApp</th>
                  <th className="py-3 px-3 min-w-[140px]">Product Name</th>
                  <th className="py-3 px-2 text-center">Size</th>
                  <th className="py-3 px-3">Color</th>
                  <th className="py-3 px-2 text-center">Qty</th>
                  <th className="py-3 px-3 text-right">Product Amt</th>
                  <th className="py-3 px-3">Payment Method</th>
                  <th className="py-3 px-3">Txn / UTR ID</th>
                  <th className="py-3 px-3">Payment Status</th>
                  <th className="py-3 px-2 text-center">PIN</th>
                  <th className="py-3 px-3">Delivery Type</th>
                  <th className="py-3 px-3 text-right">Courier Chg</th>
                  <th className="py-3 px-3 text-right font-extrabold text-slate-900">Final Total</th>
                  <th className="py-3 px-3">Order Status</th>
                  <th className="py-3 px-3 min-w-[200px]">Remarks & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedOrders.map((order, index) => {
                  const sNo = (currentPage - 1) * pageSize + index + 1;
                  const pStatus = getEffectivePaymentStatus(order);
                  const pStyle = PAYMENT_STATUS_STYLES[pStatus] || 'bg-slate-100 text-slate-700 border-slate-200';
                  const oStyle = ORDER_STATUS_STYLES[order.status] || 'bg-slate-100 text-slate-700 border-slate-200';
                  const unitP = order.unitPrice ?? (order.quantity > 0 ? (order.productAmount ?? order.totalPrice) / order.quantity : order.totalPrice);
                  const pAmt = order.productAmount ?? Math.round(unitP * order.quantity * 100) / 100;
                  const shipAmt = order.shippingCharge ?? order.courier?.shippingCharge ?? 0;
                  const level = getOrderLevel(order);

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-slate-50/80 transition-colors text-slate-800 whitespace-nowrap"
                    >
                      {/* 1. S.No */}
                      <td className="py-3 px-3 text-center text-slate-500 font-semibold">{sNo}</td>

                      {/* 2. Order ID */}
                      <td className="py-3 px-3">
                        <button
                          onClick={() => setSelectedOrder(order)}
                          className="font-bold text-sky-600 hover:text-sky-800 hover:underline flex items-center gap-1"
                          title="Click to view full details"
                        >
                          #{order.id}
                        </button>
                      </td>

                      {/* 3. Order Date & Time */}
                      <td className="py-3 px-3 text-slate-600 text-[11px]">
                        {formatOrderDateTime(order.createdAt)}
                      </td>

                      {/* 4. Customer Name */}
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {order.customer?.fullName || '—'}
                      </td>

                      {/* 5. Mobile / WhatsApp */}
                      <td className="py-3 px-3 text-slate-600">
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${order.customer?.phone || ''}`}
                            className="text-slate-800 hover:text-sky-600 flex items-center gap-1"
                            title="Call customer"
                          >
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{order.customer?.phone || '—'}</span>
                          </a>
                          {(order.customer?.whatsApp || order.whatsApp) && (
                            <a
                              href={`https://wa.me/${normalizePhoneDigits(order.customer?.whatsApp || order.whatsApp || '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-600 hover:text-emerald-700"
                              title="Chat on WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </td>

                      {/* 6. Product Name */}
                      <td className="py-3 px-3 font-medium text-slate-800">
                        <div className="flex items-center gap-1.5">
                          <Shirt className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span className="truncate max-w-[120px]" title={order.garmentName}>
                            {order.garmentName || 'Custom T-Shirt'}
                          </span>
                        </div>
                      </td>

                      {/* 7. Size */}
                      <td className="py-3 px-2 text-center font-bold text-slate-700">
                        <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px]">
                          {order.size}
                        </span>
                      </td>

                      {/* 8. Color */}
                      <td className="py-3 px-3 text-slate-700 text-xs">
                        <span className="truncate max-w-[80px]" title={order.color}>
                          {order.color || 'Selected'}
                        </span>
                      </td>

                      {/* 9. Quantity */}
                      <td className="py-3 px-2 text-center font-bold text-slate-900">
                        {order.quantity}
                      </td>

                      {/* 10. Product Amount */}
                      <td className="py-3 px-3 text-right font-medium text-slate-700">
                        {formatOrderMoney(order, pAmt)}
                      </td>

                      {/* 11. Payment Method */}
                      <td className="py-3 px-3 text-slate-600 text-xs">
                        {getPaymentMethodLabel(order.paymentMethod)}
                      </td>

                      {/* 12. Txn ID / Screenshot */}
                      <td className="py-3 px-3 text-xs">
                        {order.paymentTxnId ? (
                          <span className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                            {order.paymentTxnId}
                          </span>
                        ) : order.paymentProofUrl ? (
                          <button
                            onClick={() => setScreenshotViewer({ url: order.paymentProofUrl!, orderId: order.id })}
                            className="text-sky-600 hover:underline flex items-center gap-1 font-semibold text-[11px]"
                          >
                            <span>View Proof</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* 13. Payment Status */}
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pStyle}`}
                        >
                          {pStatus}
                        </span>
                      </td>

                      {/* 14. PIN Code */}
                      <td className="py-3 px-2 text-center font-mono font-medium text-slate-700">
                        {order.customer?.zipCode || '—'}
                      </td>

                      {/* 15. Delivery Type */}
                      <td className="py-3 px-3 text-slate-700 text-xs">
                        {getOrderDeliveryMethodDisplay(order)}
                      </td>

                      {/* 16. Courier Charge */}
                      <td className="py-3 px-3 text-right font-medium text-slate-700">
                        {shipAmt === 0 ? (
                          <span className="text-teal-700 font-bold">₹0 (Free)</span>
                        ) : (
                          formatOrderMoney(order, shipAmt)
                        )}
                      </td>

                      {/* 17. Final Total Amount */}
                      <td className="py-3 px-3 text-right font-extrabold text-slate-900 text-sm">
                        {formatOrderMoney(order, order.totalPrice)}
                      </td>

                      {/* 18. Order Status Dropdown */}
                      <td className="py-3 px-3">
                        <select
                          value={order.status}
                          onChange={(e) => handleQuickStatusChange(order, e.target.value as OrderStatus)}
                          className={`text-[11px] font-bold rounded-lg px-2 py-1 border transition-colors cursor-pointer ${oStyle}`}
                        >
                          {ORDER_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st} className="bg-white text-slate-800">
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 19. Admin Remarks & Level Movement Actions */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Remarks display & edit trigger */}
                          {editingRemarksOrderId === order.id ? (
                            <div className="flex items-center gap-1 bg-white p-1 border border-sky-400 rounded-lg shadow-sm">
                              <input
                                type="text"
                                autoFocus
                                value={editingRemarksText}
                                onChange={(e) => setEditingRemarksText(e.target.value)}
                                placeholder="Admin remarks..."
                                className="px-1.5 py-0.5 text-xs text-slate-800 outline-none w-32"
                              />
                              <button
                                onClick={() => handleSaveRemarks(order)}
                                disabled={savingRemarks}
                                className="p-1 bg-sky-600 text-white rounded hover:bg-sky-700"
                                title="Save remark"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setEditingRemarksOrderId(order.id);
                                setEditingRemarksText(order.adminRemarks || order.adminNotes || '');
                              }}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-semibold border border-slate-300 flex items-center gap-1 max-w-[120px] truncate"
                              title={order.adminRemarks || order.adminNotes || 'Click to add remarks'}
                            >
                              <Edit2 className="w-2.5 h-2.5 shrink-0 text-slate-500" />
                              <span className="truncate">
                                {order.adminRemarks || order.adminNotes || 'Add Remark'}
                              </span>
                            </button>
                          )}

                          {/* Level 1 Actions */}
                          {level === 'all' && (
                            <>
                              <button
                                onClick={() => onNavigateToPayment?.(order.id)}
                                className="px-2 py-1 bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 rounded-lg text-[10px] font-bold transition-colors"
                                title="Verify Payment"
                              >
                                Verify Pay
                              </button>
                              <button
                                onClick={() => handleOpenMoveModal(order, 'finished')}
                                className="px-2 py-1 bg-teal-600 text-white hover:bg-teal-700 rounded-lg text-[10px] font-bold shadow-sm flex items-center gap-1 transition-colors"
                                title="Move to Finished Orders"
                              >
                                <span>Finished</span>
                                <ArrowRight className="w-2.5 h-2.5" />
                              </button>
                            </>
                          )}

                          {/* Level 2 Actions */}
                          {level === 'finished' && (
                            <>
                              <button
                                onClick={() => onNavigateToCourier?.(order.id)}
                                className="px-2 py-1 bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 rounded-lg text-[10px] font-bold transition-colors"
                                title="Assign Courier or AWB Tracking"
                              >
                                Courier
                              </button>
                              <button
                                onClick={() => handleOpenMoveModal(order, 'delivered')}
                                className="px-2 py-1 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-[10px] font-bold shadow-sm flex items-center gap-1 transition-colors"
                                title="Move to Delivered Orders"
                              >
                                <span>Delivered</span>
                                <ArrowRight className="w-2.5 h-2.5" />
                              </button>
                            </>
                          )}

                          {/* Level 3 Actions */}
                          {level === 'delivered' && (
                            <>
                              <button
                                onClick={() => setInvoiceOrder(order)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors"
                                title="Download Tax Invoice"
                              >
                                <FileText className="w-2.5 h-2.5 text-teal-600" />
                                <span>Invoice</span>
                              </button>
                            </>
                          )}

                          {/* View Complete Details modal */}
                          <button
                            onClick={() => setSelectedOrder(order)}
                            className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded"
                            title="View full order details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Pagination Bar */}
          <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>
                Showing <strong>{(currentPage - 1) * pageSize + 1}</strong> to{' '}
                <strong>{Math.min(currentPage * pageSize, sortedOrders.length)}</strong> of{' '}
                <strong>{sortedOrders.length}</strong> orders in Level: <strong>{activeLevel.toUpperCase()}</strong>
              </span>
              <div className="h-4 w-px bg-slate-300 mx-1" />
              <div className="flex items-center gap-1">
                <span>Page Size:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs text-slate-800"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-bold text-slate-800">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* FLIP CARDS VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {paginatedOrders.map((order) => (
            <OrderFlipCard
              key={order.id}
              order={order}
              onViewComplete={(ord) => setSelectedOrder(ord)}
              onVerifyPayment={(ord) => onNavigateToPayment?.(ord.id)}
              onManageCourier={(ord) => onNavigateToCourier?.(ord.id)}
              onUpdateStatus={async (orderId, nextStatus) => {
                const target = orders.find((o) => o.id === orderId) || order;
                await handleQuickStatusChange(target, nextStatus);
              }}
              onSaveNotes={async (orderId, notes) => {
                const target = orders.find((o) => o.id === orderId) || order;
                await handleSaveRemarks(target, notes);
              }}
              onViewScreenshot={(url, orderId) => setScreenshotViewer({ url, orderId })}
            />
          ))}
        </div>
      )}

      {/* 5. LEVEL MOVEMENT CONFIRMATION MODAL */}
      {moveModalData && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-teal-600" />
                <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                  Confirm Order Level Transition
                </h3>
              </div>
              <button
                onClick={() => setMoveModalData(null)}
                className="p-1 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-200"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Order Summary Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">#{moveModalData.order.id}</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {formatOrderMoney(moveModalData.order, moveModalData.order.totalPrice)}
                  </span>
                </div>
                <div className="text-slate-600">
                  Customer: <strong>{moveModalData.order.customer?.fullName}</strong> ({moveModalData.order.customer?.phone})
                </div>
                <div className="flex items-center gap-2 pt-1 font-semibold">
                  <span className="px-2 py-0.5 bg-slate-200 text-slate-800 rounded">
                    Current: [{getOrderLevel(moveModalData.order).toUpperCase()}]
                  </span>
                  <ArrowRight className="w-4 h-4 text-teal-600" />
                  <span className="px-2 py-0.5 bg-teal-100 text-teal-900 rounded font-bold">
                    Target: [{moveModalData.targetLevel.toUpperCase()}]
                  </span>
                </div>
              </div>

              {/* Safeguard warnings */}
              {moveModalData.targetLevel === 'finished' &&
                getEffectivePaymentStatus(moveModalData.order) !== 'Verified' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Payment Under Verification / Pending</p>
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        Moving this order to Finished requires mandatory admin remarks explaining payment status.
                      </p>
                    </div>
                  </div>
                )}

              {moveModalData.targetLevel === 'delivered' &&
                !moveModalData.order.courier?.trackingId && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">No Courier Tracking ID Attached</p>
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        Assigning tracking is recommended before delivery. Please provide delivery remarks to proceed.
                      </p>
                    </div>
                  </div>
                )}

              {/* Admin Remarks Input */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">
                  Admin Movement Remarks <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={moveRemarks}
                  onChange={(e) => setMoveRemarks(e.target.value)}
                  placeholder="Enter remarks for this level transition (e.g., 'Screen printing complete, inspected and packed in parcel box.')..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              {moveError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{moveError}</span>
                </div>
              )}
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setMoveModalData(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmMove}
                disabled={moveSubmitting}
                className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-colors shadow-md shadow-teal-600/20 flex items-center gap-1.5 disabled:opacity-50"
              >
                {moveSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Moving Order...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm Movement</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. ORDER DETAIL MODAL */}
      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdateStatus={async (orderId, nextStatus) => {
            const target = orders.find((o) => o.id === orderId) || selectedOrder;
            await handleQuickStatusChange(target, nextStatus);
          }}
          onSaveNotes={async (orderId, notes) => {
            const target = orders.find((o) => o.id === orderId) || selectedOrder;
            await handleSaveRemarks(target, notes);
          }}
          onOpenPaymentVerify={(ord) => {
            setSelectedOrder(null);
            onNavigateToPayment?.(ord.id);
          }}
          onOpenCourierEdit={(ord) => {
            setSelectedOrder(null);
            onNavigateToCourier?.(ord.id);
          }}
          onViewScreenshot={(url, orderId) => setScreenshotViewer({ url, orderId })}
        />
      )}

      {/* 7. ORDER INVOICE MODAL */}
      {invoiceOrder && (
        <OrderInvoiceModal
          order={invoiceOrder}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {/* 8. SCREENSHOT VIEWER MODAL */}
      {screenshotViewer && (
        <ScreenshotViewerModal
          imageUrl={screenshotViewer.url}
          orderId={screenshotViewer.orderId}
          onClose={() => setScreenshotViewer(null)}
        />
      )}
    </div>
  );
};
