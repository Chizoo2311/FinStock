import React, { useEffect, useState, useRef } from 'react';
import { 
  Search, 
  Filter, 
  Calendar, 
  Eye, 
  X,
  Receipt,
  Upload,
  TrendingUp,
  ShoppingBag,
  DollarSign,
  Activity,
  Printer,
  Mail,
  ShieldCheck,
  ChevronDown
} from 'lucide-react';
import '../CSS/Transactions.css';
import { salesAPI } from '../../../services/api';
import { notify, promptInput } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';

const Transactions = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEmailingReceipt, setIsEmailingReceipt] = useState(false);
  const [dateFilter, setDateFilter] = useState('last-7');
  const [showPaymentDD, setShowPaymentDD] = useState(false);
  const [showStatusDD, setShowStatusDD] = useState(false);
  const [showDateDD, setShowDateDD] = useState(false);
  const dropdownRef = useRef(null);
  const transReceiptRef = useRef(null);
  const handlePrintReceipt = () => {
    const content = transReceiptRef.current;
    if (!content) return;
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    if (!printWindow) {
      notify.error('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html><head><title>Receipt</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', sans-serif; padding: 24px; color: #1e293b; max-width: 400px; margin: 0 auto; }
        .receipt-brand { text-align: center; margin-bottom: 16px; }
        .receipt-brand-title { font-size: 18px; font-weight: 700; }
        .receipt-brand-subtitle { font-size: 13px; color: #64748b; margin-top: 2px; }
        .receipt-divider { border-top: 1px solid #e2e8f0; margin: 12px 0; }
        .receipt-divider.dashed { border-top-style: dashed; }
        .receipt-meta { text-align: center; margin-bottom: 4px; }
        .receipt-value { font-size: 14px; font-weight: 600; }
        .receipt-muted { font-size: 12px; color: #94a3b8; }
        .receipt-items { display: flex; flex-direction: column; gap: 10px; }
        .receipt-item { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 10px; }
        .receipt-item-name { font-size: 14px; font-weight: 600; }
        .receipt-item-sub { font-size: 12px; color: #64748b; }
        .receipt-item-right { text-align: right; white-space: nowrap; }
        .receipt-totals, .receipt-payment { display: flex; flex-direction: column; gap: 6px; }
        .receipt-row { display: flex; justify-content: space-between; font-size: 13px; color: #475569; }
        .receipt-row.total { font-size: 16px; font-weight: 700; color: #1e293b; padding-top: 6px; border-top: 2px solid #1e293b; }
        .receipt-row.highlight { color: #16a34a; font-weight: 600; }
        .receipt-footer-note { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 12px; }
        .blockchain-panel { display: none; }
      </style>
      </head><body>${content.innerHTML}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 300);
  };

  const [verificationState, setVerificationState] = useState({
    status: 'idle',
    data: null,
    error: ''
  });

  const paymentOptions = [
    { value: 'all', label: 'All Payments' },
    { value: 'cash', label: 'Cash' },
    { value: 'card', label: 'Card' },
    { value: 'online', label: 'Online' }
  ];

  const statusOptions = [
    { value: 'all', label: 'All Status' },
    { value: 'completed', label: 'Completed' },
    { value: 'returned', label: 'Returned' },
    { value: 'partial-return', label: 'Partial Return' }
  ];

  const dateFilterOptions = [
    { value: 'last-7', label: 'Last 7 Days' },
    { value: 'last-30', label: 'Last 30 Days' },
    { value: 'this-month', label: 'This Month' },
    { value: 'all', label: 'All Time' }
  ];

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        setIsLoading(true);
        const data = await salesAPI.getAll();
        if (!mounted) return;
        setTransactions(data || []);
      } catch (error) {
        console.error('Failed to load transactions', error);
        if (mounted) setTransactions([]);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    setVerificationState({ status: 'idle', data: null, error: '' });
  }, [selectedTransaction?.id]);

  const getDateRange = (filter) => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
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
    const rawTotal = Number(t.total || rawSubtotal);
    const rawAmountTendered = Number(t.amountTendered || 0);
    const derivedTendered = rawAmountTendered || rawTotal || 0;
    const rawChangeAmount = Number(t.changeAmount || 0);
    const derivedChange = rawChangeAmount || Math.max(0, derivedTendered - rawTotal);
    const isAnchored = Boolean(t.isAnchored || t.blockchainHash || t.blockchainAnchoredAt);
    return {
      id: rawId,
      code,
      dateObj,
      date: dateObj ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-',
      time: dateObj ? dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '-',
      customer: t.customerName?.trim() || '',
      customerEmail: t.customerEmail?.trim() || '',
      items: Array.isArray(t.items) ? t.items.length : 0,
      total: rawTotal,
      subtotal: rawSubtotal,
      discountAmount: Number(t.discountAmount || 0),
      amountTendered: derivedTendered,
      changeAmount: derivedChange,
      payment: t.paymentMethod || 'Cash',
      paymentNormalized: String(t.paymentMethod || 'Cash').toLowerCase().replace(/\s+/g, ''),
      status: t.status || 'Completed',
      statusNormalized: String(t.status || 'Completed').toLowerCase().replace(/\s+/g, '-'),
      itemsList: Array.isArray(t.items) ? t.items : [],
      rawReplacementItems: Array.isArray(t.replacementItems) ? t.replacementItems : [],
      rawIssuedReplacementItems: Array.isArray(t.issuedReplacementItems) ? t.issuedReplacementItems : [],
      isAnchored,
      blockchainHash: t.blockchainHash || '',
      blockchainAnchoredAt: t.blockchainAnchoredAt || null
    };
  });

  const isReplacementTransaction = (transaction) => (
    (Array.isArray(transaction.rawReplacementItems) && transaction.rawReplacementItems.length > 0)
    || (Array.isArray(transaction.rawIssuedReplacementItems) && transaction.rawIssuedReplacementItems.length > 0)
  );

  const isRevenueTransaction = (transaction) => {
    const status = String(transaction.status || '').trim().toLowerCase();
    return status === 'completed'
      || (isReplacementTransaction(transaction) && ['approved', 'returned', 'partial return', 'partial-return'].includes(status));
  };

  // Calculate stats
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const tomorrow = new Date(todayStart);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const todayTransactions = mappedTransactions.filter(t => t.dateObj && t.dateObj >= todayStart && t.dateObj < tomorrow);
  const todayRevenueTransactions = todayTransactions.filter(isRevenueTransaction);
  const totalRevenue = todayRevenueTransactions.reduce((sum, t) => sum + t.total, 0);
  const avgTransaction = totalRevenue / todayRevenueTransactions.length || 0;
  const completedCount = mappedTransactions.filter(isRevenueTransaction).length;
  const completionRate = mappedTransactions.length ? Math.round((completedCount / mappedTransactions.length) * 100) : 0;

  // Filter transactions
  const filteredTransactions = mappedTransactions.filter(transaction => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      transaction.id.toLowerCase().includes(query) ||
      (transaction.code || '').toLowerCase().includes(query) ||
      transaction.customer.toLowerCase().includes(query);
    const matchesPayment = paymentFilter === 'all' || transaction.paymentNormalized === String(paymentFilter).toLowerCase().replace(/\s+/g, '');
    const matchesStatus = statusFilter === 'all' || transaction.statusNormalized === String(statusFilter).toLowerCase().replace(/\s+/g, '-');
    const matchesDate =
      !transaction.dateObj ||
      (!rangeStart && !rangeEnd) ||
      (rangeStart && rangeEnd && transaction.dateObj >= rangeStart && transaction.dateObj <= rangeEnd);
    return matchesSearch && matchesPayment && matchesStatus && matchesDate;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, paymentFilter, statusFilter, dateFilter]);

  // Pagination
  const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentTransactions = filteredTransactions.slice(startIndex, endIndex);

  const viewTransaction = (transaction) => {
    setSelectedTransaction(transaction);
  };

  const closeModal = () => {
    setSelectedTransaction(null);
  };

  const syncTransactionAnchorState = (saleId, updates) => {
    setTransactions((current) => current.map((sale) => (
      String(sale._id) === String(saleId)
        ? { ...sale, ...updates }
        : sale
    )));

    setSelectedTransaction((current) => (
      current && String(current.id) === String(saleId)
        ? { ...current, ...updates }
        : current
    ));
  };

  const handleVerify = async () => {
    if (!selectedTransaction) return;
    try {
      setVerificationState({ status: 'loading', data: null, error: '' });
      const verification = await salesAPI.verifySale(selectedTransaction.id);
      syncTransactionAnchorState(selectedTransaction.id, {
        isAnchored: Boolean(verification?.anchored),
        blockchainAnchoredAt: verification?.anchoredAt || null,
        blockchainHash: verification?.chainHash || ''
      });
      setVerificationState({ status: 'done', data: verification, error: '' });
    } catch (error) {
      setVerificationState({
        status: 'error',
        data: null,
        error: error.response?.data?.message || 'Failed to verify sale on-chain.'
      });
    }
  };

  const handleAnchor = async () => {
    if (!selectedTransaction) return;
    try {
      setVerificationState({ status: 'loading', data: null, error: '' });
      await salesAPI.anchorSale(selectedTransaction.id);
      const verification = await salesAPI.verifySale(selectedTransaction.id);
      syncTransactionAnchorState(selectedTransaction.id, {
        isAnchored: true,
        blockchainAnchoredAt: verification?.anchoredAt || null,
        blockchainHash: verification?.chainHash || ''
      });
      setVerificationState({ status: 'done', data: verification, error: '' });
    } catch (error) {
      setVerificationState({
        status: 'error',
        data: null,
        error: error.response?.data?.message || 'Failed to anchor sale on-chain.'
      });
    }
  };

  const handleExport = () => {
    if (!filteredTransactions.length) {
      notify.info('No transactions to export.');
      return;
    }
    const headers = ['Transaction ID', 'Date', 'Time', 'Customer', 'Items', 'Total', 'Payment', 'Status'];
    const rows = filteredTransactions.map(t => ([
      t.id,
      t.date,
      t.time,
      `"${(t.customer || '').toString().replace(/"/g, '""')}"`,
      t.items,
      t.total,
      t.payment,
      t.status
    ].join(',')));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentDateLabel =
    dateFilterOptions.find((option) => option.value === dateFilter)?.label || 'Last 7 Days';

  const transactionAnchored = Boolean(
    selectedTransaction && (
      verificationState.data?.anchored
      || selectedTransaction.isAnchored
      || selectedTransaction.blockchainHash
      || selectedTransaction.blockchainAnchoredAt
    )
  );
  const canAnchorTransaction = Boolean(
    selectedTransaction
    && selectedTransaction.status === 'Completed'
    && !transactionAnchored
  );

  const getPaymentLabel = () => paymentOptions.find(o => o.value === paymentFilter)?.label || 'All Payments';
  const getStatusLabel = () => statusOptions.find(o => o.value === statusFilter)?.label || 'All Status';

  const closeAllDropdowns = () => {
    setShowPaymentDD(false);
    setShowStatusDD(false);
    setShowDateDD(false);
  };

  const handleEmailReceipt = async () => {
    if (!selectedTransaction || isEmailingReceipt) return;

    const transaction = selectedTransaction;
    closeModal();

    let recipientEmail = String(transaction.customerEmail || '').trim().toLowerCase();

    if (!recipientEmail) {
      recipientEmail = await promptInput({
        title: 'Send receipt by email',
        inputLabel: 'Recipient email',
        inputPlaceholder: 'customer@example.com',
        confirmText: 'Send Email',
        cancelText: 'Cancel'
      });
      if (!recipientEmail) return;
      recipientEmail = recipientEmail.trim().toLowerCase();
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(recipientEmail)) {
      notify.error('Enter a valid email address.');
      return;
    }

    try {
      setIsEmailingReceipt(true);
      await salesAPI.emailReceipt(transaction.id, { email: recipientEmail });
      setTransactions((current) => current.map((sale) => (
        String(sale._id || '') === String(transaction.id)
          ? { ...sale, customerEmail: recipientEmail }
          : sale
      )));
      notify.success(`Receipt sent to ${recipientEmail}.`);
    } catch (error) {
      notify.error(error.response?.data?.message || 'Failed to email receipt.');
    } finally {
      setIsEmailingReceipt(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        closeAllDropdowns();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="transactions-container">
      {/* Header */}
      <div className="transactions-header">
        <div className="transactions-header-title">
          <h1>Transaction History</h1>
          <p>View and manage all sales transactions</p>
        </div>
        <div className="header-actions">
          <button className="export-btn" onClick={handleExport}>
            <Upload size={18} />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="transactions-stats-grid">
        <div className="transactions-stat-card primary">
          <div className="transactions-stat-content-wrapper">
            <div className="transactions-stat-content">
              <div className="transactions-stat-label">Today's Revenue</div>
              <div className="transactions-stat-value">₱{totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
              <div className="transactions-stat-description">From {todayTransactions.length} transactions</div>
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
              <div className="transactions-stat-value">{mappedTransactions.length}</div>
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
              <div className="transactions-stat-label">Avg. Transaction</div>
              <div className="transactions-stat-value">₱{avgTransaction.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
              <div className="transactions-stat-description">Today's average</div>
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
                  className={`filter-dropdown-btn ${paymentFilter !== 'all' || showPaymentDD ? 'active' : ''}`}
                  onClick={() => {
                    setShowPaymentDD(!showPaymentDD);
                    setShowStatusDD(false);
                    setShowDateDD(false);
                  }}
                >
                  <span>{getPaymentLabel()}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showPaymentDD && (
                  <div className="filter-dropdown-menu">
                    {paymentOptions.map(opt => (
                      <button
                        key={opt.value}
                        className={`filter-dropdown-item ${paymentFilter === opt.value ? 'active' : ''}`}
                        onClick={() => { setPaymentFilter(opt.value); setShowPaymentDD(false); }}
                      >
                        <span>{opt.label}</span>
                        {paymentFilter === opt.value && <span className="checkmark">✓</span>}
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
                    setShowPaymentDD(false);
                    setShowDateDD(false);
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

              <div className="filter-dropdown-container">
                <button
                  className={`filter-dropdown-btn ${dateFilter !== 'last-7' || showDateDD ? 'active' : ''}`}
                  onClick={() => {
                    setShowDateDD(!showDateDD);
                    setShowPaymentDD(false);
                    setShowStatusDD(false);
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
              </div>
            </div>
          </div>
        </div>
        <div className="transactions-table-wrapper">
          <table className="transactions-table">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Date & Time</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="8" className="empty-state">Loading transactions...</td>
                </tr>
              ) : currentTransactions.length > 0 ? (
                currentTransactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>
                      <span className="transaction-id">{transaction.code}</span>
                    </td>
                    <td>
                      <div className="date-time">
                        <span className="date">{transaction.date}</span>
                        <span className="time">{transaction.time}</span>
                      </div>
                    </td>
                    <td>{transaction.customer}</td>
                    <td>
                      <span className="items-count">{transaction.items} items</span>
                    </td>
                    <td>
                      <span className="total-amount">₱{transaction.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </td>
                    <td>
                      <span className={`payment-badge payment-${transaction.payment.toLowerCase()}`}>
                        {transaction.payment}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge status-${transaction.status.toLowerCase().replace(' ', '-')}`}>
                        {transaction.status}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="action-icon-btn action-icon-view"
                          onClick={() => viewTransaction(transaction)}
                          title="View Details"
                        >
                          <Eye size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="empty-state">No transactions found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredTransactions.length > 0 && (
          <div className="st-pagination">
            <span className="st-pagination-info">
              Showing <strong>{startIndex + 1}-{Math.min(endIndex, filteredTransactions.length)}</strong> of <strong>{filteredTransactions.length}</strong>
            </span>
            <div className="st-pagination-controls">
              <button
                type="button"
                className="st-page-btn"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronDown size={16} className="st-chevron-left" />
                Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).slice(
                Math.max(0, currentPage - 3),
                Math.min(totalPages, currentPage + 2)
              ).map((page) => (
                <button
                  key={page}
                  type="button"
                  className={`st-page-num ${page === currentPage ? 'active' : ''}`}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                className="st-page-btn"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronDown size={16} className="st-chevron-right" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <>
          <div className="modal-overlay"></div>
          <div className="transaction-modal">
            <div className="modal-header">
              <div className="modal-title-section">
                <div className="modal-icon">
                  <Receipt size={22} />
                </div>
                <h2>Transaction Details</h2>
              </div>
              <button className="modal-close-btn5" onClick={closeModal} title="Close">
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" ref={transReceiptRef}>
              <div className="receipt-brand">
                <div className="receipt-brand-title">David's Home Finishing Center</div>
                <div className="receipt-brand-subtitle">Official Receipt</div>
              </div>

              <div className="receipt-divider" />

              <div className="receipt-meta">
                <div className="receipt-value">
                  {`TXN-${new Date().getFullYear()}-${String(selectedTransaction.id || '')
                    .slice(-4)
                    .toUpperCase()}`}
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
                  <div className="receipt-item">
                    <div className="receipt-item-name">No items found</div>
                    <div className="receipt-item-right">
                      <strong>₱0.00</strong>
                    </div>
                  </div>
                )}
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-totals">
                <div className="receipt-row">
                  <span>Subtotal</span>
                  <span>₱{Number(selectedTransaction.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="receipt-row">
                  <span>VAT (12%)</span>
                  <span>₱{(Number(selectedTransaction.subtotal || 0) * 0.12).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="receipt-row total">
                  <span>TOTAL</span>
                  <span>₱{(Number(selectedTransaction.subtotal || 0) * 1.12).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-payment">
                <div className="receipt-row">
                  <span>Payment Method</span>
                  <span>{selectedTransaction.payment}</span>
                </div>
                <div className="receipt-row">
                  <span>Amount Tendered</span>
                  <span>₱{Number(selectedTransaction.amountTendered || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="receipt-row highlight">
                  <span>Change</span>
                  <span>₱{Number(selectedTransaction.changeAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-footer-note">
                <div>Thank you for shopping!</div>
                <div>This serves as your official receipt.</div>
              </div>

              <div className="blockchain-panel">
                <div className="blockchain-panel-header">
                  <div className="blockchain-title">
                    <ShieldCheck size={18} />
                    <span>On-chain Verification</span>
                  </div>
                  <span className={`blockchain-status ${(() => {
                    if (verificationState.status === 'loading') return 'status-pending';
                    if (verificationState.status === 'error') return 'status-error';
                    if (verificationState.status === 'done') {
                      if (verificationState.data?.anchored && verificationState.data?.match) return 'status-verified';
                      if (verificationState.data?.anchored && !verificationState.data?.match) return 'status-mismatch';
                      return 'status-not-anchored';
                    }
                    return 'status-idle';
                  })()}`}>
                    {(() => {
                      if (verificationState.status === 'loading') return 'Checking...';
                      if (verificationState.status === 'error') return 'Error';
                      if (verificationState.status === 'done') {
                        if (verificationState.data?.anchored && verificationState.data?.match) return 'Verified';
                        if (verificationState.data?.anchored && !verificationState.data?.match) return 'Mismatch';
                        return 'Not anchored';
                      }
                      return 'Not checked';
                    })()}
                  </span>
                </div>

                <div className="blockchain-body">
                  <div className="blockchain-row">
                    <span>Sale Hash</span>
                    <span className="mono">
                      {verificationState.data?.saleHash || '—'}
                    </span>
                  </div>
                  <div className="blockchain-row">
                    <span>Chain Hash</span>
                    <span className="mono">
                      {verificationState.data?.chainHash || '—'}
                    </span>
                  </div>
                  <div className="blockchain-row">
                    <span>Anchored At</span>
                    <span>
                      {verificationState.data?.anchoredAt
                        ? new Date(verificationState.data.anchoredAt).toLocaleString()
                        : '—'}
                    </span>
                  </div>
                </div>

                {verificationState.error && (
                  <div className="blockchain-error">{verificationState.error}</div>
                )}

                <div className="blockchain-actions">
                  {transactionAnchored && (
                    <button
                      className="blockchain-btn"
                      type="button"
                      onClick={handleVerify}
                      disabled={verificationState.status === 'loading'}
                    >
                      Retrieve from blockchain
                    </button>
                  )}
                  {canAnchorTransaction && (
                    <button
                      className="blockchain-btn primary"
                      type="button"
                      onClick={handleAnchor}
                      disabled={verificationState.status === 'loading'}
                    >
                      Anchor to blockchain
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button className="modal-action-btn secondary" onClick={handlePrintReceipt}>
                <Printer size={16} />
                Print Receipt
              </button>
              <button className="modal-action-btn secondary" onClick={handleEmailReceipt} disabled={isEmailingReceipt}>
                <Mail size={16} />
                {isEmailingReceipt ? 'Sending...' : 'Email'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Transactions;
