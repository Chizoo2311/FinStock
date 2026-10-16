import ViewIcon from '../../../components/ViewIcon';
import React, { useEffect, useState, useRef } from 'react';
import { useCachedQuery } from '../../../hooks/useCachedQuery';
import { 
  Search, 
  Calendar, 
  X,
  Receipt,
  Upload,
  TrendingUp,
  ShoppingBag,
  DollarSign,
  Activity,
  Printer,
  RefreshCcw,
  Tag,
  ChevronDown
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import '../CSS/Transactions.css';
import { transactionsAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import SystemState, { LoadingSkeleton, TableStateRow } from '../../../components/SystemState';
import { exchangeReceiptLines, exchangeSettlement } from '../../../utils/replacementReceipt';
import { exportReportWithNotice } from '../../../utils/reportExport';
import { receiptBodyBox, sanitizePrintableHtml } from '../../../utils/printHtml';
import { useReceiptHeader } from '../../../hooks/useReceiptHeader';

// The customer-facing exchange receipt. It reuses the POS receipt-* classes so
// the existing 58mm print routine renders it without a second print system,
// and it reads purely from the completed replacement - opening or printing it
// creates no cash, inventory, sale, or transaction record.
const ExchangeReceiptBody = ({ transaction }) => {
  const receiptHeader = useReceiptHeader();
  const replacement = transaction.replacement || {};
  const { original, replacementItems, originalValue, replacementValue } = exchangeReceiptLines(replacement);
  const { amount, resultLabel } = exchangeSettlement(replacement);
  const money = (value) => `₱${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const lineRows = (lines) => lines.map((line) => (
    <div key={line.key} className="receipt-item">
      <div>
        <div className="receipt-item-name">{line.name}</div>
        <div className="receipt-item-sub">{line.quantity} × {money(line.price)}</div>
      </div>
      <div className="receipt-item-right"><strong>{money(line.total)}</strong></div>
    </div>
  ));

  return (
    <>
      <div className="receipt-brand">
        <div className="receipt-brand-title">David's Home Finishing Center</div>
        {receiptHeader.tin && <div className="receipt-brand-subtitle">TIN: {receiptHeader.tin}</div>}
        <div className="receipt-brand-subtitle">Replacement / Exchange Receipt</div>
      </div>

      <div className="receipt-divider" />

      <div className="receipt-meta">
        <div className="receipt-value">{transaction.code}</div>
        <div className="receipt-muted">{transaction.date} at {transaction.time}</div>
      </div>

      <div className="receipt-divider dashed" />

      <div className="receipt-row">
        <span>Original Transaction</span>
        <span>{transaction.originalTransactionCode || 'Not recorded'}</span>
      </div>

      <div className="receipt-divider dashed" />

      <div className="receipt-section-label">RETURNED ITEM(S)</div>
      <div className="receipt-items">{lineRows(original)}</div>

      <div className="receipt-divider dashed" />

      <div className="receipt-section-label">REPLACEMENT ITEM(S)</div>
      <div className="receipt-items">{lineRows(replacementItems)}</div>

      <div className="receipt-divider dashed" />

      <div className="receipt-totals">
        <div className="receipt-row">
          <span>Returned Item Value</span>
          <span>{money(originalValue)}</span>
        </div>
        <div className="receipt-row">
          <span>Replacement Item Value</span>
          <span>{money(replacementValue)}</span>
        </div>
        <div className="receipt-row total">
          <span>{resultLabel}</span>
          <span>{money(amount)}</span>
        </div>
      </div>

      <div className="receipt-divider dashed" />

      <div className="receipt-footer-note">
        <div>Thank you for your continued trust!</div>
        <div>This serves as your official replacement receipt.</div>
      </div>
    </>
  );
};

// Purchase activity uses the same authorized history snapshot as the table.
// It is an order/payment record, not a customer sales receipt.
const PurchaseTransactionBody = ({ transaction }) => {
  const payment = transaction.kind === 'supplier-payment';
  const amount = Number(transaction.total);
  const money = Number.isFinite(amount)
    ? `₱${Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'Not recorded';
  return <>
    <div className="receipt-brand"><div className="receipt-brand-title">{payment ? 'Purchase Order Payment' : 'Purchase Order'}</div><div className="receipt-brand-subtitle">Transaction Summary</div></div>
    <div className="receipt-divider" />
    <div className="receipt-meta"><div className="receipt-value">{transaction.code}</div><div className="receipt-muted">{transaction.date} at {transaction.time}</div></div>
    <div className="receipt-divider dashed" />
    <div className="receipt-payment">
      <div className="receipt-row"><span>Supplier</span><span>{transaction.customer || 'Not recorded'}</span></div>
      <div className="receipt-row"><span>Order Payment Status</span><span>{transaction.status || 'Not recorded'}</span></div>
      <div className="receipt-row receipt-private"><span>Recorded By</span><span>{transaction.recordedBy || 'Not recorded'}</span></div>
      <div className="receipt-row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '16px' }}><span>Transaction ID</span><span style={{ minWidth: 0, overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{transaction.id}</span></div>
      <div className="receipt-row total"><span>{payment ? 'Amount Paid' : 'Order Total'}</span><span>{money}</span></div>
    </div>
    <div className="receipt-divider dashed" />
    <div className="receipt-footer-note">{payment ? 'Payment to supplier.' : 'Order value; this does not confirm a payment.'}</div>
  </>;
};

const Transactions = ({ setHeaderActions }) => {
  const receiptHeader = useReceiptHeader();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [dateFilter, setDateFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showTypeDD, setShowTypeDD] = useState(false);
  const [visibleTransactionCount, setVisibleTransactionCount] = useState(10);
  const [showStatusDD, setShowStatusDD] = useState(false);
  const [showDateDD, setShowDateDD] = useState(false);
  const dropdownRef = useRef(null);
  const transReceiptRef = useRef(null);
  const transactionModalRef = useRef(null);
  const isPurchaseTransaction = ['purchase-order', 'supplier-payment'].includes(selectedTransaction?.kind);

  useEffect(() => {
    if (!selectedTransaction) return undefined;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const modal = transactionModalRef.current;
    modal?.querySelector('button')?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') setSelectedTransaction(null);
      if (event.key !== 'Tab') return;
      const controls = modal?.querySelectorAll('button:not(:disabled), [href], input, select, textarea, [tabindex="0"]');
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      if (opener?.isConnected) opener.focus();
    };
  }, [selectedTransaction]);
  const handlePrintReceipt = () => {
    const content = transReceiptRef.current;
    if (!content) return;
    const printWindow = window.open('', '_blank', 'width=320,height=600');
    if (!printWindow) {
      notify.error('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html><head><title>Receipt</title>
      <style>
        @page { size: 58mm auto; margin: 0; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        html, body { width: 58mm; margin: 0; background: #fff; }
        body {
          font-family: Consolas, 'Courier New', monospace;
          /* Placed and sized to the area this computer's printer can reach (see receiptBodyBox). */
          ${receiptBodyBox()}
          color: #000 !important;
          font-size: 11px;
          font-weight: 600;
          line-height: 1.32;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
          text-rendering: geometricPrecision;
          -webkit-text-stroke: 0.08px #000;
        }
        .modal-body, .modal-body * {
          color: #000 !important;
          font-weight: 600 !important;
          text-shadow: none !important;
        }
        .receipt-brand { text-align: center; margin-bottom: 8px; }
        .receipt-brand-title { font-size: 13px; font-weight: 900 !important; line-height: 1.2; color: #000 !important; }
        .receipt-brand-subtitle { font-family: inherit; font-size: 10px; color: #000 !important; font-weight: 500 !important; margin-top: 2px; }
        .receipt-divider { border-top: 1px dashed #000; margin: 7px 0; }
        .receipt-divider.dashed { border-top-style: dashed; }
        .receipt-meta { text-align: center; margin-bottom: 4px; }
        .receipt-value { font-size: 11px; font-weight: 700 !important; color: #000 !important; }
        .receipt-muted { font-size: 10px; color: #000 !important; font-weight: 500 !important; }
        .receipt-items { display: flex; flex-direction: column; gap: 6px; }
        .receipt-item { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 2px; border-bottom: 1px dashed #777; padding-bottom: 6px; break-inside: avoid; color: #000; }
        .receipt-item-name { font-size: 11px; font-weight: 700 !important; overflow-wrap: anywhere; color: #000 !important; }
        .receipt-item-sub { font-size: 10px; color: #000 !important; font-weight: 500 !important; }
        .receipt-item-right { text-align: right; white-space: nowrap; font-size: 11px; font-weight: 600 !important; color: #000 !important; }
        .receipt-totals, .receipt-payment { display: flex; flex-direction: column; gap: 4px; }
        .receipt-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 2px; font-size: 11px; color: #000 !important; font-weight: 500 !important; }
        .receipt-row span:last-child { text-align: right; overflow-wrap: anywhere; }
        .receipt-private { display: none !important; }
        .receipt-row.total { font-size: 13px; font-weight: 900 !important; color: #000 !important; padding-top: 5px; border-top: 1px solid #000; }
        .receipt-row.highlight { color: #000 !important; font-weight: 600 !important; }
        .receipt-inline-divider { border-top: 1px dashed #777; margin: 5px 0 1px; }
        .receipt-footer-note { text-align: center; font-size: 10px; color: #000 !important; font-weight: 700 !important; margin-top: 8px; }
        .receipt-section-label { font-size: 11px; font-weight: 900 !important; color: #000 !important; margin: 2px 0 5px; letter-spacing: .03em; }
      </style>
      </head><body>${sanitizePrintableHtml(content.innerHTML)}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 300);
  };

  const statusOptions = [
    { value: 'all', label: 'All Status' },
    { value: 'paid', label: 'Paid' },
    { value: 'unpaid', label: 'Unpaid' },
    { value: 'completed', label: 'Completed' }
  ];

  const getTransactionDisplayStatus = (status) => {
    const normalized = String(status || '').trim().toLowerCase();
    if (['returned', 'partial return', 'partial-return'].includes(normalized)) return 'Completed';
    return status || 'Completed';
  };

  const typeFilterOptions = [
    { value: 'all', label: 'All Types' },
    { value: 'sale', label: 'POS Sales' },
    { value: 'exchange', label: 'Item Exchanges' },
    { value: 'purchase-order', label: 'Purchase Orders' },
    { value: 'supplier-payment', label: 'Purchase Order Payments' }
  ];

  const dateFilterOptions = [
    { value: 'today', label: 'Today' },
    { value: 'last-7', label: 'Last 7 Days' },
    { value: 'last-30', label: 'Last 30 Days' },
    { value: 'this-month', label: 'This Month' },
    { value: 'all', label: 'All Time' }
  ];

  const transactionsRead = useCachedQuery('transactions', {}, transactionsAPI.getAll, { fallback: [] });
  const transactionRows = transactionsRead.data;
  const transactions = transactionRows.filter(row => row.kind === 'sale').map(row => row.source);
  const exchanges = transactionRows.filter(row => row.kind === 'exchange').map(row => row.source);
  const purchaseActivity = transactionRows.filter(row => ['purchase-order', 'supplier-payment'].includes(row.kind)).map(row => ({
    _id: String(row.sourceId), poNumber: row.code, purchaseOrderId: row.purchaseOrderId,
    kind: row.kind, supplier: row.customer, total: row.kind === 'supplier-payment' ? -row.total : row.total,
    createdAt: row.createdAt, paymentStatus: row.status, recordedBy: row.recordedBy,
    typeLabel: row.kind === 'supplier-payment' ? 'Purchase Order Payment' : 'Purchase Order'
  }));
  const isLoading = transactionsRead.loading;
  const loadError = transactionsRead.error;
  const loadTransactions = transactionsRead.reload;

  const getDateRange = (filter) => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    if (filter === 'today') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (filter === 'last-7') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (filter === 'last-30') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (filter === 'this-month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    return { start: null, end: null };
  };

  const { start: rangeStart, end: rangeEnd } = getDateRange(dateFilter);

  const mappedTransactions = transactions.map((t) => {
    const dateObj = t.createdAt ? new Date(t.createdAt) : null;
    const rawId = t._id?.toString?.() || String(t._id || '');
    const year = dateObj ? dateObj.getFullYear() : new Date().getFullYear();
    const shortId = rawId.slice(-4).toUpperCase();
    const code = `TXN-${year}-${shortId || '0000'}`;

    const rawSubtotal = Number(t.subtotal || t.total || 0);
    const rawTaxAmount = Number(t.taxAmount || 0);
    const rawDeliveryFee = Number(t.deliveryFee || 0);
    const rawDiscountAmount = Number(t.discountAmount || 0);
    const rawTaxableAmount = Number(t.taxableAmount ?? Math.max(0, rawSubtotal - rawDiscountAmount));
    const rawTotal = Number(t.total || (rawSubtotal + rawTaxAmount + rawDeliveryFee));
    const rawAmountTendered = Number(t.amountTendered || 0);
    const derivedTendered = rawAmountTendered || rawTotal || 0;
    const rawChangeAmount = Number(t.changeAmount || 0);
    const derivedChange = rawChangeAmount || Math.max(0, derivedTendered - rawTotal);
    const displayStatus = getTransactionDisplayStatus(t.status);
    return {
      id: rawId,
      code,
      dateObj,
      date: dateObj ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-',
      time: dateObj ? dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '-',
      customer: t.customerName?.trim() || 'N/A',
      customerEmail: t.customerEmail?.trim() || '',
      customerPhone: t.customerPhone?.trim() || '',
      customerAddress: t.customerAddress?.trim() || '',
      notes: t.notes || '',
      items: Array.isArray(t.items) ? t.items.length : 0,
      total: rawTotal,
      subtotal: rawSubtotal,
      taxableAmount: rawTaxableAmount,
      taxRate: Number(t.taxRate || 0),
      taxAmount: rawTaxAmount,
      deliveryFee: rawDeliveryFee,
      discountType: t.discountType || 'percent',
      discountValue: Number(t.discountValue || 0),
      discountAmount: rawDiscountAmount,
      amountTendered: derivedTendered,
      changeAmount: derivedChange,
      status: displayStatus,
      statusNormalized: String(displayStatus).toLowerCase().replace(/\s+/g, '-'),
      itemsList: Array.isArray(t.items) ? t.items : [],
      rawReplacementItems: Array.isArray(t.replacementItems) ? t.replacementItems : [],
      rawIssuedReplacementItems: Array.isArray(t.issuedReplacementItems) ? t.issuedReplacementItems : [],
      kind: 'sale'
    };
  });

  // A completed replacement is history, not a sale: its Amount is only the cash
  // settlement, so merchandise value can never reach a revenue figure here.
  const mappedExchanges = exchanges.map((replacement) => {
    const dateObj = replacement.completedAt ? new Date(replacement.completedAt) : null;
    const { signedAmount } = exchangeSettlement(replacement);
    return {
      id: String(replacement._id || ''),
      code: replacement.code,
      dateObj,
      date: dateObj ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-',
      time: dateObj ? dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '-',
      customer: replacement.originalSale?.customerLabel || replacement.originalSale?.customerName?.trim() || 'N/A',
      items: Array.isArray(replacement.items) ? replacement.items.length : 0,
      total: signedAmount,
      status: 'Completed',
      statusNormalized: 'completed',
      kind: 'exchange',
      originalTransactionCode: replacement.originalSale?.transactionNumber || '',
      replacement
    };
  });

  const purchaseRecords = purchaseActivity.map(record => {
    const dateObj = new Date(record.createdAt);
    return { id: record._id, code: record.poNumber, purchaseOrderId: record.purchaseOrderId, kind: record.kind,
      customer: record.supplier, items: 0, total: ['supplier-payment', 'purchase-order-payment'].includes(record.kind) ? -record.total : record.total,
      dateObj, date: dateObj.toLocaleDateString(), time: dateObj.toLocaleTimeString(),
      status: record.paymentStatus, statusNormalized: record.paymentStatus.toLowerCase(), recordedBy: record.recordedBy,
      typeLabel: record.typeLabel };
  });
  const transactionTypeLabel = record => record.typeLabel || ({ 'purchase-order': 'Purchase Order', 'purchase-order-payment': 'Purchase Order', 'supplier-payment': 'Purchase Order', exchange: 'Item Exchange', sale: 'POS Sale' }[record.kind]);
  const viewRows = new Map(transactionRows.map(row => [row._id, row]));
  const allRecords = [...mappedTransactions, ...mappedExchanges, ...purchaseRecords]
    .map(record => {
      const row = viewRows.get(`${record.kind}:${record.id}`);
      return row ? { ...record, code: row.code, total: row.total, status: row.status,
        statusNormalized: String(row.status || '').toLowerCase().replace(/\s+/g, '-'),
        customer: row.customer?.trim() || 'N/A' } : record;
    })
    .sort((a, b) => (b.dateObj?.getTime() || 0) - (a.dateObj?.getTime() || 0));

  useEffect(() => {
    const transactionId = new URLSearchParams(location.search).get('transaction');
    if (!transactionId || !allRecords.length) return;
    const match = allRecords.find((transaction) => (
      transaction.id === transactionId || transaction.code.toLowerCase() === transactionId.toLowerCase()
    ));
    if (match) {
      setDateFilter('all');
      setSearchQuery(match.code);
      setSelectedTransaction(match);
    }
    // The mapped records change only when the loaded source lists change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, transactionRows]);

  const isReplacementTransaction = (transaction) => (
    (Array.isArray(transaction.rawReplacementItems) && transaction.rawReplacementItems.length > 0)
    || (Array.isArray(transaction.rawIssuedReplacementItems) && transaction.rawIssuedReplacementItems.length > 0)
  );

  const isRevenueTransaction = (transaction) => {
    const status = String(transaction.status || '').trim().toLowerCase();
    return ['completed', 'approved', 'returned', 'partial return', 'partial-return', 'pending', 'rejected', 'cancelled'].includes(status)
      || isReplacementTransaction(transaction);
  };

  // Calculate stats
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const tomorrow = new Date(todayStart);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const todayRecords = allRecords.filter(t => t.dateObj && t.dateObj >= todayStart && t.dateObj < tomorrow);
  // Collected total and average stay sales-only. An exchange never represents
  // new revenue, so folding its merchandise value in here would double-count
  // the original sale.
  const todayRevenueTransactions = todayRecords.filter(t => t.kind === 'sale' && isRevenueTransaction(t));
  const totalRevenue = todayRevenueTransactions.reduce((sum, t) => sum + t.total, 0);
  const avgTransaction = totalRevenue / todayRevenueTransactions.length || 0;
  const todayExchangeCount = todayRecords.filter(t => t.kind === 'exchange').length;
  const salesAndExchanges = allRecords.filter(t => t.kind === 'sale' || t.kind === 'exchange');
  const completedCount = salesAndExchanges.filter(t => t.kind === 'exchange' || isRevenueTransaction(t)).length;
  const completionRate = salesAndExchanges.length ? Math.round((completedCount / salesAndExchanges.length) * 100) : 0;

  // Filter transactions
  const filteredTransactions = allRecords.filter(transaction => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      transaction.id.toLowerCase().includes(query) ||
      (transaction.code || '').toLowerCase().includes(query) ||
      (transaction.originalTransactionCode || '').toLowerCase().includes(query) ||
      transaction.customer.toLowerCase().includes(query);
    const matchesType = typeFilter === 'all' || transaction.kind === typeFilter;
    const matchesStatus = statusFilter === 'all' || transaction.statusNormalized === String(statusFilter).toLowerCase().replace(/\s+/g, '-');
    const matchesDate =
      !transaction.dateObj ||
      (!rangeStart && !rangeEnd) ||
      (rangeStart && rangeEnd && transaction.dateObj >= rangeStart && transaction.dateObj <= rangeEnd);
    return matchesSearch && matchesType && matchesStatus && matchesDate;
  });
  const visibleTransactions = filteredTransactions.slice(0, visibleTransactionCount);

  useEffect(() => {
    setVisibleTransactionCount(10);
  }, [searchQuery, statusFilter, dateFilter, typeFilter]);

  const viewTransaction = (transaction) => {
    setSelectedTransaction(transaction);
  };

  const closeModal = () => {
    setSelectedTransaction(null);
  };

  const handleExport = () => {
    if (!filteredTransactions.length) {
      notify.info('No transactions to export.');
      return;
    }
    const rows = filteredTransactions.map(t => ([
      t.code,
      transactionTypeLabel(t),
      t.originalTransactionCode || '',
      t.date,
      t.time,
      t.customer || '',
      t.customerPhone || '',
      t.customerEmail || '',
      t.customerAddress || '',
      t.items,
      t.kind === 'exchange' ? '' : t.subtotal,
      t.discountType,
      t.discountValue,
      t.discountAmount,
      t.taxableAmount,
      t.taxAmount,
      t.deliveryFee,
      t.total,
      t.amountTendered,
      t.changeAmount,
      t.status,
      t.notes || ''
    ]));
    exportReportWithNotice({
      filename: 'transactions',
      title: 'Transactions',
      details: [['Scope', 'The records shown on screen when exported, with the current search and filters']],
      columns: [
        { header: 'Reference' }, { header: 'Type' }, { header: 'Original Transaction' }, { header: 'Date' }, { header: 'Time' },
        { header: 'Customer' }, { header: 'Contact Number' }, { header: 'Email' }, { header: 'Delivery Address' },
        { header: 'Items', type: 'number', total: true }, { header: 'Subtotal (PHP)', type: 'money', total: true },
        { header: 'Discount Type' }, { header: 'Discount Value', type: 'auto' }, { header: 'Discount Amount (PHP)', type: 'money', total: true },
        { header: 'Taxable Amount (PHP)', type: 'money', total: true }, { header: 'VAT (PHP)', type: 'money', total: true },
        { header: 'Delivery Fee (PHP)', type: 'money', total: true }, { header: 'Final Total (PHP)', type: 'money', total: true },
        { header: 'Amount Tendered (PHP)', type: 'money' }, { header: 'Change (PHP)', type: 'money' },
        { header: 'Status' }, { header: 'Notes' }
      ],
      rows
    }, `Exported ${rows.length} transaction${rows.length === 1 ? '' : 's'}.`);
  };

  // POS sales show their final total; exchanges show only the signed settlement.
  const formatAmount = (transaction) => {
    const value = Number(transaction.total || 0);
    const money = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (transaction.kind !== 'exchange') return `₱${money}`;
    if (value > 0) return `+₱${money}`;
    if (value < 0) return `-₱${money}`;
    return `₱${money}`;
  };

  const formatCustomerDisplay = (customer) => {
    const name = String(customer || '').trim();
    return name || 'N/A';
  };

  const currentDateLabel =
    dateFilterOptions.find((option) => option.value === dateFilter)?.label || 'All Time';

  const getStatusLabel = () => statusOptions.find(o => o.value === statusFilter)?.label || 'All Status';

  const closeAllDropdowns = () => {
    setShowStatusDD(false);
    setShowDateDD(false);
    setShowTypeDD(false);
  };

  useEffect(() => {
    if (!setHeaderActions) return undefined;

    setHeaderActions(
      <button
        className="export-btn sales-header-action owner-export-icon-btn"
        onClick={handleExport}
        type="button"
        aria-label="Export transactions"
        title="Export transactions"
      >
        <Upload size={18} />
      </button>
    );

    return () => setHeaderActions(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setHeaderActions, filteredTransactions.length, searchQuery, statusFilter, dateFilter, transactions.length]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        closeAllDropdowns();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (isLoading) {
    return <div className="transactions-container"><LoadingSkeleton rows={8} label="Loading transactions" /></div>;
  }

  if (loadError && allRecords.length === 0) {
    return (
      <div className="transactions-container">
        <SystemState state="error" title="Transactions could not be loaded" message={loadError} actionLabel="Retry" onAction={loadTransactions} />
      </div>
    );
  }

  return (
    <div className="transactions-container">
      {loadError && <SystemState state="error" compact title="Transactions may be out of date" message={loadError} actionLabel="Retry" onAction={loadTransactions} />}
      {/* Stats Cards */}
      <div className="transactions-stats-grid">
        <div className="transactions-stat-card primary">
          <div className="transactions-stat-content-wrapper">
            <div className="transactions-stat-content">
              <div className="transactions-stat-label">Today's Collected Total</div>
              <div className="transactions-stat-value">₱{totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
              <div className="transactions-stat-description">From {todayRevenueTransactions.length} POS sale{todayRevenueTransactions.length === 1 ? '' : 's'}{todayExchangeCount ? ` · ${todayExchangeCount} exchange${todayExchangeCount === 1 ? '' : 's'} excluded` : ''}</div>
            </div>
            <div className="transactions-stat-icon icon-primary">
              <DollarSign size={24} />
            </div>
          </div>
        </div>

        <div className="transactions-stat-card">
          <div className="transactions-stat-content-wrapper">
            <div className="transactions-stat-content">
              <div className="transactions-stat-label">Total Transactions</div>
              <div className="transactions-stat-value">{allRecords.length}</div>
              <div className="transactions-stat-description">All time</div>
            </div>
            <div className="transactions-stat-icon icon-secondary">
              <ShoppingBag size={24} />
            </div>
          </div>
        </div>

        <div className="transactions-stat-card">
          <div className="transactions-stat-content-wrapper">
            <div className="transactions-stat-content">
              <div className="transactions-stat-label">Avg. Sale Total</div>
              <div className="transactions-stat-value">₱{avgTransaction.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
              <div className="transactions-stat-description">Today's POS sales average</div>
            </div>
            <div className="transactions-stat-icon icon-tertiary">
              <TrendingUp size={24} />
            </div>
          </div>
        </div>

        <div className="transactions-stat-card">
          <div className="transactions-stat-content-wrapper">
            <div className="transactions-stat-content">
              <div className="transactions-stat-label">Completion Rate</div>
              <div className="transactions-stat-value">{completionRate}%</div>
              <div className="transactions-stat-description">This week</div>
            </div>
            <div className="transactions-stat-icon icon-quaternary">
              <Activity size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="transactions-content">
        <div className="st-table-card">
          <div className="st-table-header">
            <div className="st-table-header-left">
              <h2 className="st-table-title">All Transactions</h2>
              <span className="st-table-count">{filteredTransactions.length}</span>
            </div>
            <div className="transactions-table-controls" ref={dropdownRef}>
              <div className="return-search-box">
                <Search size={20} className="return-search-icon" />
                <input
                  type="text"
                  placeholder="Search by transaction ID or customer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(sanitizeSearchInput(e.target.value))}
                  className="return-search-input"
                  maxLength={SEARCH_MAX_LENGTH}
                />
                {searchQuery && (
                  <button type="button" className="return-search-clear" onClick={() => setSearchQuery('')}>
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="filters-group">
              <div className="filter-dropdown-container">
                <button
                  className={`filter-dropdown-btn ${typeFilter !== 'all' || showTypeDD ? 'active' : ''}`}
                  onClick={() => {
                    setShowTypeDD(!showTypeDD);
                    setShowDateDD(false);
                    setShowStatusDD(false);
                  }}
                >
                  <Tag size={16} />
                  <span>{typeFilterOptions.find((option) => option.value === typeFilter)?.label || 'All Types'}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showTypeDD && (
                  <div className="filter-dropdown-menu">
                    {typeFilterOptions.map((option) => (
                      <button
                        key={option.value}
                        className={`filter-dropdown-item ${typeFilter === option.value ? 'active' : ''}`}
                        onClick={() => { setTypeFilter(option.value); setShowTypeDD(false); }}
                      >
                        <span>{option.label}</span>
                        {typeFilter === option.value && <span className="checkmark">✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="filter-dropdown-container">
                <button
                  className={`filter-dropdown-btn ${dateFilter !== 'all' || showDateDD ? 'active' : ''}`}
                  onClick={() => {
                    setShowDateDD(!showDateDD);
                    setShowStatusDD(false);
                    setShowTypeDD(false);
                  }}
                >
                  <Calendar size={16} />
                  <span>{currentDateLabel}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showDateDD && (
                  <div className="filter-dropdown-menu">
                    {dateFilterOptions.map((option) => (
                      <button
                        key={option.value}
                        className={`filter-dropdown-item ${dateFilter === option.value ? 'active' : ''}`}
                        onClick={() => {
                          setDateFilter(option.value);
                          setShowDateDD(false);
                        }}
                      >
                        <span>{option.label}</span>
                        {dateFilter === option.value && <span className="checkmark">✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="filter-dropdown-container">
                <button
                  className={`filter-dropdown-btn ${statusFilter !== 'all' || showStatusDD ? 'active' : ''}`}
                  onClick={() => {
                    setShowStatusDD(!showStatusDD);
                    setShowDateDD(false);
                    setShowTypeDD(false);
                  }}
                >
                  <span>{getStatusLabel()}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showStatusDD && (
                  <div className="filter-dropdown-menu">
                    {statusOptions.map(opt => (
                      <button
                        key={opt.value}
                        className={`filter-dropdown-item ${statusFilter === opt.value ? 'active' : ''}`}
                        onClick={() => { setStatusFilter(opt.value); setShowStatusDD(false); }}
                      >
                        <span>{opt.label}</span>
                        {statusFilter === opt.value && <span className="checkmark">✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>
        </div>
        <div className="transactions-table-wrapper">
          <table className="transactions-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Type</th>
                <th>Date & Time</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length > 0 ? (
                visibleTransactions.map((transaction) => (
                  <tr key={`${transaction.kind}:${transaction.id}`}>
                    <td>
                      <span className="transaction-id">{transaction.code}</span>
                    </td>
                    <td>
                      <span className={`txn-type-badge txn-type-${transaction.kind}`}>
                        {transaction.kind === 'exchange' ? <RefreshCcw size={13} /> : <ShoppingBag size={13} />}
                        {transactionTypeLabel(transaction)}
                      </span>
                    </td>
                    <td>
                      <div className="date-time">
                        <span className="date">{transaction.date}</span>
                        <span className="time">{transaction.time}</span>
                      </div>
                    </td>
                    <td>
                      <div className="date-time">
                        <span>{formatCustomerDisplay(transaction.customer)}</span>
                        {transaction.purchaseOrderId && (
                          <small className="time">{transaction.recordedBy || 'Not recorded'}</small>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="items-count">{transaction.purchaseOrderId ? '-' : `${transaction.items} items`}</span>
                    </td>
                    <td>
                      <span className={`total-amount ${transaction.kind === 'exchange' ? (transaction.total > 0 ? 'amount-in' : transaction.total < 0 ? 'amount-out' : 'amount-flat') : ''}`}>
                        {formatAmount(transaction)}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge status-${transaction.status.toLowerCase().replace(' ', '-')}`}>
                        {transaction.status}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button data-view-icon-only="true"
                          className="action-icon-btn action-icon-view"
                          onClick={() => viewTransaction(transaction)}
                          title="View Details"
                        >
                          <ViewIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <TableStateRow
                  colSpan={8}
                  state="empty"
                  icon={Receipt}
                  title={allRecords.length ? 'No transactions match these filters' : 'No transactions recorded yet'}
                  message={allRecords.length ? 'Clear the search and filters or select a different date range.' : 'Sales, purchase orders, supplier payments, and completed exchanges will appear here.'}
                  actionLabel={allRecords.length ? 'Clear filters' : undefined}
                  onAction={allRecords.length ? () => { setSearchQuery(''); setStatusFilter('all'); setDateFilter('all'); setTypeFilter('all'); } : undefined}
                  actionIcon={X}
                />
              )}
            </tbody>
          </table>
        </div>
        {!isLoading && filteredTransactions.length > 0 && (
          <div className="st-pagination">
            <span className="st-pagination-info">
              Showing {visibleTransactions.length} of {filteredTransactions.length} transactions
            </span>
            {visibleTransactions.length < filteredTransactions.length && (
              <div className="st-pagination-controls">
                <button
                  type="button"
                  className="st-page-btn"
                  onClick={() => setVisibleTransactionCount((count) => count + 10)}
                >
                  See More
                </button>
                <button
                  type="button"
                  className="st-page-btn"
                  onClick={() => setVisibleTransactionCount(filteredTransactions.length)}
                >
                  Show All
                </button>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <>
          <div className="modal-overlay"></div>
          <div className="transaction-modal" ref={transactionModalRef} role="dialog" aria-modal="true" aria-labelledby="transaction-details-title">
            <div className="modal-header">
              <div className="modal-title-section">
                <div className="modal-icon">
                  {selectedTransaction.kind === 'exchange' ? <RefreshCcw size={22} /> : <Receipt size={22} />}
                </div>
                <h2 id="transaction-details-title">{isPurchaseTransaction ? selectedTransaction.kind === 'supplier-payment' ? 'Purchase Order Payment Details' : 'Purchase Order Details' : selectedTransaction.kind === 'exchange' ? 'Exchange Details' : 'Transaction Details'}</h2>
              </div>
              <button className="modal-close-btn5" onClick={closeModal} title="Close">
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" ref={transReceiptRef}>
              {isPurchaseTransaction ? <PurchaseTransactionBody transaction={selectedTransaction} /> : selectedTransaction.kind === 'exchange' ? <ExchangeReceiptBody transaction={selectedTransaction} /> : <>
              <div className="receipt-brand">
                <div className="receipt-brand-title">David's Home Finishing Center</div>
                {receiptHeader.tin && <div className="receipt-brand-subtitle">TIN: {receiptHeader.tin}</div>}
                <div className="receipt-brand-subtitle">Official Receipt</div>
              </div>

              <div className="receipt-divider" />

              <div className="receipt-meta">
                <div className="receipt-value">
                  {selectedTransaction.code}
                </div>
                <div className="receipt-muted">
                  {selectedTransaction.date} at {selectedTransaction.time}
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-items">
                {selectedTransaction.itemsList && selectedTransaction.itemsList.length > 0 ? (
                  selectedTransaction.itemsList.map((item, index) => (
                    <div key={`${item.sku || 'item'}-${index}`} className="receipt-item">
                      <div>
                        <div className="receipt-item-name">{item.name}</div>
                        <div className="receipt-item-sub">{item.quantity} × ₱{Number(item.price || 0).toFixed(2)}</div>
                      </div>
                      <div className="receipt-item-right">
                        <strong>₱{Number(item.total || (item.price * item.quantity) || 0).toFixed(2)}</strong>
                      </div>
                    </div>
                  ))
                ) : (
                  <SystemState state="empty" compact icon={ShoppingBag} title="No line items recorded" message="This saved transaction does not contain item details." />
                )}
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-totals">
                <div className="receipt-row">
                  <span>Subtotal</span>
                  <span>₱{Number(selectedTransaction.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                {Number(selectedTransaction.discountAmount || 0) > 0 && (
                  <div className="receipt-row">
                    <span>Discount ({selectedTransaction.discountType === 'amount'
                      ? `Fixed ₱${Number(selectedTransaction.discountValue || 0).toFixed(2)}`
                      : `${Number(selectedTransaction.discountValue || 0).toFixed(2).replace(/\.00$/, '')}%`})</span>
                    <span>-₱{Number(selectedTransaction.discountAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="receipt-row">
                  <span>VAT ({(Number(selectedTransaction.taxRate || 0) * 100).toFixed(0)}%)</span>
                  <span>₱{Number(selectedTransaction.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                {Number(selectedTransaction.deliveryFee || 0) > 0 && (
                  <div className="receipt-row">
                    <span>Delivery Fee</span>
                    <span>₱{Number(selectedTransaction.deliveryFee || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="receipt-row total">
                  <span>TOTAL</span>
                  <span>₱{Number(selectedTransaction.total || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-payment">
                <div className="receipt-row">
                  <span>Amount Tendered</span>
                  <span>₱{Number(selectedTransaction.amountTendered || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="receipt-row highlight">
                  <span>Change</span>
                  <span>₱{Number(selectedTransaction.changeAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className={`receipt-inline-divider ${selectedTransaction.notes ? '' : 'receipt-private'}`} />
                <div className="receipt-row receipt-private">
                  <span>Customer Name</span>
                  <span>{formatCustomerDisplay(selectedTransaction.customer)}</span>
                </div>
                {selectedTransaction.customerPhone && (
                  <div className="receipt-row receipt-private">
                    <span>Contact Number</span>
                    <span>{selectedTransaction.customerPhone}</span>
                  </div>
                )}
                {selectedTransaction.customerEmail && (
                  <div className="receipt-row receipt-private">
                    <span>Email</span>
                    <span>{selectedTransaction.customerEmail}</span>
                  </div>
                )}
                {selectedTransaction.customerAddress && (
                  <div className="receipt-row receipt-private">
                    <span>Delivery Address</span>
                    <span>{selectedTransaction.customerAddress}</span>
                  </div>
                )}
                {selectedTransaction.notes && (
                  <div className="receipt-row">
                    <span>Notes</span>
                    <span>{selectedTransaction.notes}</span>
                  </div>
                )}
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-footer-note">
                <div>Thank you for shopping!</div>
                <div>This serves as your official receipt.</div>
              </div>
              </>}
            </div>

            <div className="modal-footer">
              <button className="modal-action-btn secondary" onClick={handlePrintReceipt}>
                <Printer size={16} />
                {isPurchaseTransaction ? 'Print Summary' : 'Print Receipt'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Transactions;
