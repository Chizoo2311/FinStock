import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  Wallet, 
  Banknote,
  CreditCard,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  Info,
  CheckCircle,
  Clock,
  Calendar,
  ChevronDown
} from 'lucide-react';
import '../CSS/Payment.css';
import { cashAPI, salesAPI } from '../../../services/api';
import { notify } from '../../../services/notify';

const isCompletedReturnStatus = (status) => {
  const normalized = String(status || '').trim().toLowerCase();
  return normalized === 'returned' || normalized === 'partial return' || normalized === 'partial-return';
};

const isReplacementSale = (sale) => (
  (Array.isArray(sale?.replacementItems) && sale.replacementItems.length > 0)
  || (Array.isArray(sale?.issuedReplacementItems) && sale.issuedReplacementItems.length > 0)
);

const isRevenueSale = (sale) => {
  const normalized = String(sale?.status || '').trim().toLowerCase();
  return normalized === 'completed'
    || (isReplacementSale(sale) && ['approved', 'returned', 'partial return', 'partial-return'].includes(normalized));
};

const hasSaleCashImpact = (sale) => {
  const normalized = String(sale?.status || '').trim().toLowerCase();
  return normalized === 'completed'
    || normalized === 'pending'
    || normalized === 'approved'
    || isCompletedReturnStatus(normalized);
};

const Payments = () => {
  const [showCashAdjustmentModal, setShowCashAdjustmentModal] = useState(false);
  const [adjustmentType, setAdjustmentType] = useState('add');
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [adjustmentNotes, setAdjustmentNotes] = useState('');
  const [showReasonDD, setShowReasonDD] = useState(false);
  const [activeTab, setActiveTab] = useState('summary');
  const [sales, setSales] = useState([]);
  const [cashAdjustments, setCashAdjustments] = useState([]);
  const [openingBalance, setOpeningBalance] = useState(0);
  const [openingBalanceInput, setOpeningBalanceInput] = useState('');
  const [isSavingOpeningBalance, setIsSavingOpeningBalance] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const reasonDropdownRef = useRef(null);
  const CASH_AMOUNT_LIMIT = 99999999;
  const CASH_NOTES_LIMIT = 500;

  const adjustmentReasonOptions = [
    { value: 'opening-float', label: 'Opening Float' },
    { value: 'closing-float', label: 'Closing Float' },
    { value: 'cash-drop', label: 'Cash Drop' },
    { value: 'petty-cash', label: 'Petty Cash' },
    { value: 'till-variance', label: 'Till Variance' },
    { value: 'other', label: 'Other' }
  ];

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        setIsLoading(true);
        setLoadError('');
        const [salesData, balanceData, adjustmentsData] = await Promise.all([
          salesAPI.getAll(),
          cashAPI.getBalance(),
          cashAPI.getAdjustments()
        ]);
        if (!mounted) return;
        setSales(salesData || []);
        const opening = Number(balanceData?.openingBalance) || 0;
        setOpeningBalance(opening);
        setOpeningBalanceInput(opening.toString());
        setCashAdjustments(adjustmentsData || []);
      } catch (err) {
        console.error('Failed to load payments data', err);
        if (!mounted) return;
        setSales([]);
        setCashAdjustments([]);
        setOpeningBalance(0);
        setOpeningBalanceInput('0');
        setLoadError('Failed to load payment data.');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (reasonDropdownRef.current && !reasonDropdownRef.current.contains(event.target)) {
        setShowReasonDD(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizePaymentMethod = (method) => {
    const value = String(method || '').toLowerCase();
    if (value.includes('online') || value.includes('gcash')) return 'online';
    if (value.includes('card') || value.includes('debit') || value.includes('credit')) return 'card';
    return 'cash';
  };

  const paymentSummary = useMemo(() => {
    const completed = sales.filter((s) => isRevenueSale(s));
    const totals = { cash: { amount: 0, count: 0 }, online: { amount: 0, count: 0 }, card: { amount: 0, count: 0 } };

    completed.forEach((s) => {
      const key = normalizePaymentMethod(s.paymentMethod);
      const amt = Number(s.total) || 0;
      totals[key].amount += amt;
      totals[key].count += 1;
    });

    const totalAmount = totals.cash.amount + totals.online.amount + totals.card.amount;
    const percent = (amt) => (totalAmount > 0 ? Math.round((amt / totalAmount) * 100) : 0);

    return {
      totals,
      totalAmount,
      percents: {
        cash: percent(totals.cash.amount),
        online: percent(totals.online.amount),
        card: percent(totals.card.amount)
      }
    };
  }, [sales]);

  const todaySummary = useMemo(() => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    const todaysSales = sales.filter((s) => {
      const createdAt = s.createdAt ? new Date(s.createdAt) : null;
      if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
      return createdAt >= start && createdAt < end;
    });

    const completed = todaysSales.filter((s) => isRevenueSale(s));
    const refunded = todaysSales.filter((s) => isCompletedReturnStatus(s.status) && !isReplacementSale(s));

    const totalTransactions = todaysSales.length;
    const totalSales = completed.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const totalRefunds = refunded.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const netSales = totalSales - totalRefunds;

    return { totalTransactions, totalSales, totalRefunds, netSales };
  }, [sales]);

  const totalTransactionsCount = useMemo(() => sales.length, [sales]);

  const latestCashAdjustment = useMemo(() => {
    if (!cashAdjustments.length) return null;

    return cashAdjustments.reduce((latest, adjustment) => {
      const currentTime = new Date(adjustment?.createdAt || 0).getTime();
      const latestTime = new Date(latest?.createdAt || 0).getTime();
      return currentTime > latestTime ? adjustment : latest;
    }, cashAdjustments[0]);
  }, [cashAdjustments]);

  const cashData = useMemo(() => {
    const adjustments = cashAdjustments.reduce((sum, adj) => {
      const amount = Number(adj.amount) || 0;
      return adj.type === 'remove' ? sum - amount : sum + amount;
    }, 0);
    const cashSales = sales.filter(
      (s) => hasSaleCashImpact(s) && normalizePaymentMethod(s.paymentMethod) === 'cash'
    );
    const refundedCash = sales.filter(
      (s) => isCompletedReturnStatus(s.status) && !isReplacementSale(s) && normalizePaymentMethod(s.paymentMethod) === 'cash'
    );

    const salesAdded = cashSales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const refunds = refundedCash.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
    const currentBalance = openingBalance + salesAdded - refunds + adjustments;

    return { currentBalance, openingBalance, salesAdded, refunds, adjustments };
  }, [sales, cashAdjustments, openingBalance]);

  const openCashAdjustment = (type) => {
    setAdjustmentType(type);
    setShowCashAdjustmentModal(true);
    setAdjustmentAmount('');
    setAdjustmentReason('');
    setAdjustmentNotes('');
    setShowReasonDD(false);
  };

  const closeCashAdjustmentModal = () => {
    setShowCashAdjustmentModal(false);
    setAdjustmentAmount('');
    setAdjustmentReason('');
    setAdjustmentNotes('');
    setShowReasonDD(false);
  };

  const getAdjustmentReasonLabel = () =>
    adjustmentReasonOptions.find((option) => option.value === adjustmentReason)?.label || 'Select reason';

  const handleConfirmAdjustment = () => {
    if (!adjustmentAmount || parseFloat(adjustmentAmount) <= 0) {
      notify.warning('Please enter a valid amount');
      return;
    }
    if (parseFloat(adjustmentAmount) > CASH_AMOUNT_LIMIT) {
      notify.warning('Amount must be 99,999,999 or less');
      return;
    }
    if (!adjustmentReason) {
      notify.warning('Please select a reason');
      return;
    }
    if (adjustmentNotes.trim().length > CASH_NOTES_LIMIT) {
      notify.warning('Notes must be 500 characters or less');
      return;
    }

    const submit = async () => {
      try {
        const created = await cashAPI.createAdjustment({
          type: adjustmentType,
          amount: parseFloat(adjustmentAmount),
          reason: adjustmentReason,
          notes: adjustmentNotes.trim()
        });
        setCashAdjustments((prev) => [created, ...prev]);
        closeCashAdjustmentModal();
      } catch (err) {
        console.error('Failed to create adjustment', err);
        notify.error(err.response?.data?.message || 'Failed to create adjustment');
      }
    };

    submit();
  };

  const handleSaveOpeningBalance = async () => {
    const parsed = Number(openingBalanceInput);
    if (Number.isNaN(parsed) || parsed < 0) {
      notify.warning('Opening balance must be a non-negative number');
      return;
    }
    if (parsed > CASH_AMOUNT_LIMIT) {
      notify.warning('Opening balance must be 99,999,999 or less');
      return;
    }
    try {
      setIsSavingOpeningBalance(true);
      const updated = await cashAPI.updateBalance(parsed);
      const nextOpening = Number(updated?.openingBalance) || 0;
      setOpeningBalance(nextOpening);
      setOpeningBalanceInput(nextOpening.toString());
    } catch (err) {
      console.error('Failed to update opening balance', err);
      notify.error(err.response?.data?.message || 'Failed to update opening balance');
    } finally {
      setIsSavingOpeningBalance(false);
    }
  };

  const formatAdjustmentDate = (value) => {
    const parsed = value ? new Date(value) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleString();
  };

  return (
    <div className="sales-transactions-content payments-container">
      {/* Cash Balance Section */}
      <div className="cash-balance-section">
        <div className="cash-balance-card">
          <div className="cash-balance-header">
            <div className="cash-icon-wrapper">
              <Wallet size={32} />
            </div>
            <div className="cash-balance-info">
              <h2 className="cash-balance-label">Current Cash Balance</h2>
              <div className="cash-balance-amount">
                {isLoading ? 'Loading...' : `₱${cashData.currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </div>
            </div>
            <button className="adjust-cash-btn" onClick={() => openCashAdjustment('add')}>
              + Adjust Cash
            </button>
          </div>

          <div className="cash-breakdown-grid">
            <div className="cash-breakdown-item">
              <div className="breakdown-label">Opening Balance</div>
              <div className="opening-balance-controls">
                <input
                  type="number"
                  className="opening-balance-input"
                  value={openingBalanceInput}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    if (nextValue === '') {
                      setOpeningBalanceInput('');
                      return;
                    }
                    const parsed = Math.min(Math.max(parseFloat(nextValue) || 0, 0), CASH_AMOUNT_LIMIT);
                    setOpeningBalanceInput(parsed.toString());
                  }}
                  min="0"
                  max={CASH_AMOUNT_LIMIT}
                  step="0.01"
                />
                <button
                  type="button"
                  className="opening-balance-save"
                  onClick={handleSaveOpeningBalance}
                  disabled={isSavingOpeningBalance}
                >
                  {isSavingOpeningBalance ? 'Saving...' : 'Save'}
                </button>
              </div>
              <div className="breakdown-amount">₱{cashData.openingBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
            <div className="cash-breakdown-item positive">
              <div className="breakdown-label">+ Sales Added</div>
              <div className="breakdown-amount">+₱{cashData.salesAdded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
            <div className="cash-breakdown-item negative">
              <div className="breakdown-label">- Refunds</div>
              <div className="breakdown-amount">-₱{cashData.refunds.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
            <div className="cash-breakdown-item adjustment">
              <div className="breakdown-label">Adjustments</div>
              <div className="breakdown-amount">₱{cashData.adjustments.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
          </div>
          {loadError && (
            <div style={{ padding: '8px 0', color: '#ef4444', fontSize: '12px' }}>
              {loadError}
            </div>
          )}
        </div>

        {/* Drawer Status and Shift Duration removed as requested */}
        <div className="custom-cards-grid">
          <div className="custom-card">
            <div className="custom-card-header">
              <CreditCard size={28} />
              <span className="custom-card-title">Total Transactions</span>
            </div>
            <div className="custom-card-value">
              {isLoading ? 'Loading...' : totalTransactionsCount.toLocaleString('en-US')}
            </div>
            <div className="custom-card-desc">All payment transactions recorded</div>
          </div>
          <div className="custom-card">
            <Info size={28} />
            <span className="custom-card-title">Last Cash Adjustment</span>
            <div className="custom-card-value">
              {isLoading ? 'Loading...' : formatAdjustmentDate(latestCashAdjustment?.createdAt)}
            </div>
            <div className="custom-card-desc">Most recent cash adjustment date</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="payment-tabs">
        <button
          className={`payment-tab ${activeTab === 'summary' ? 'active' : ''}`}
          onClick={() => setActiveTab('summary')}
        >
          Payment Summary
        </button>
        <button
          className={`payment-tab ${activeTab === 'adjustments' ? 'active' : ''}`}
          onClick={() => setActiveTab('adjustments')}
        >
          Cash Adjustments
        </button>
      </div>

      {activeTab === 'summary' && (
        <>
      {/* Payment Summary Cards */}
      <div className="payment-summary-grid">
        <div className="payment-method-card cash-card">
          <div className="payment-card-header">
            <div className="payment-icon cash">
              <Banknote size={24} />
            </div>
            <div className="payment-percentage">{paymentSummary.percents.cash}%</div>
          </div>
          <h3 className="payment-method-name">Cash</h3>
          <div className="payment-stats">
            <div className="payment-stat">
              <span className="stat-label">Transactions</span>
              <span className="stat-value">{paymentSummary.totals.cash.count}</span>
            </div>
            <div className="payment-stat">
              <span className="stat-label">Total Amount</span>
              <span className="stat-value">₱{paymentSummary.totals.cash.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
          <div className="payment-progress-bar">
            <div className="payment-progress cash" style={{ width: `${paymentSummary.percents.cash}%` }}></div>
          </div>
        </div>

        <div className="payment-method-card online-card">
          <div className="payment-card-header">
            <div className="payment-icon online">
              <Wallet size={24} />
            </div>
            <div className="payment-percentage">{paymentSummary.percents.online}%</div>
          </div>
          <h3 className="payment-method-name">Online</h3>
          <div className="payment-stats">
            <div className="payment-stat">
              <span className="stat-label">Transactions</span>
              <span className="stat-value">{paymentSummary.totals.online.count}</span>
            </div>
            <div className="payment-stat">
              <span className="stat-label">Total Amount</span>
              <span className="stat-value">₱{paymentSummary.totals.online.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
          <div className="payment-progress-bar">
            <div className="payment-progress online" style={{ width: `${paymentSummary.percents.online}%` }}></div>
          </div>
        </div>

        <div className="payment-method-card card-card">
          <div className="payment-card-header">
            <div className="payment-icon card">
              <CreditCard size={24} />
            </div>
            <div className="payment-percentage">{paymentSummary.percents.card}%</div>
          </div>
          <h3 className="payment-method-name">Card</h3>
          <div className="payment-stats">
            <div className="payment-stat">
              <span className="stat-label">Transactions</span>
              <span className="stat-value">{paymentSummary.totals.card.count}</span>
            </div>
            <div className="payment-stat">
              <span className="stat-label">Total Amount</span>
              <span className="stat-value">₱{paymentSummary.totals.card.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
          <div className="payment-progress-bar">
            <div className="payment-progress card" style={{ width: `${paymentSummary.percents.card}%` }}></div>
          </div>
        </div>
      </div>

      {/* Today's Summary */}
      <div className="todays-summary-section">
        <div className="summary-header">
          <Calendar size={20} />
          <h2>Today's Summary</h2>
        </div>
        <div className="summary-grid">
          <div className="summary-item">
            <div className="summary-label">Total Transactions</div>
            <div className="summary-value">{todaySummary.totalTransactions}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">Total Sales</div>
            <div className="summary-value positive">
              {'\u20b1'}{todaySummary.totalSales.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="summary-item">
            <div className="summary-label">Total Refunds</div>
            <div className="summary-value negative">
              {'\u20b1'}{todaySummary.totalRefunds.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="summary-item">
            <div className="summary-label">Net Sales</div>
            <div className="summary-value highlight">
              {'\u20b1'}{todaySummary.netSales.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>
      </div>
        </>
      )}

      {activeTab === 'adjustments' && (
        <div className="cash-adjustments-section">
          <div className="adjustments-header">
            <h2>Cash Adjustments</h2>
          </div>
          <div className="adjustments-table">
            <div className="adjustments-row adjustments-head">
              <div>Type</div>
              <div>Amount</div>
              <div>Reason</div>
              <div>Notes</div>
              <div>Date</div>
            </div>
            {cashAdjustments.length === 0 ? (
              <div className="adjustments-empty">No cash adjustments yet.</div>
            ) : (
              cashAdjustments.map((adj) => (
                <div className="adjustments-row" key={adj._id}>
                  <div className={`adjustment-type ${adj.type}`}>{adj.type === 'remove' ? 'Remove' : 'Add'}</div>
                  <div className={`adjustment-amount ${adj.type}`}>
                    {adj.type === 'remove' ? '-' : '+'}₱{Number(adj.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div>{adj.reason || '—'}</div>
                  <div>{adj.notes || '—'}</div>
                  <div>{formatAdjustmentDate(adj.createdAt)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Cash Adjustment Modal */}
      {showCashAdjustmentModal && (
        <>
          <div className="modal-overlay"></div>
          <div className="cash-adjustment-modal">
            <div className="modal-header">
              <div className="modal-title-section">
                <div className="modal-icon">
                  <Wallet size={22} />
                </div>
                <h2>Cash Adjustment</h2>
              </div>
              <button className="modal-close-btn5" onClick={closeCashAdjustmentModal} title="Close">
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div className="adjustment-type-section">
                <label className="input-label">Adjustment Type</label>
                <div className="adjustment-type-toggle">
                  <button
                    className={`adjustment-type-btn ${adjustmentType === 'add' ? 'active add' : ''}`}
                    type="button"
                    onClick={() => setAdjustmentType('add')}
                  >
                    <ArrowDownLeft size={16} />
                    Add Cash
                  </button>
                  <button
                    className={`adjustment-type-btn ${adjustmentType === 'remove' ? 'active remove' : ''}`}
                    type="button"
                    onClick={() => setAdjustmentType('remove')}
                  >
                    <ArrowUpRight size={16} />
                    Remove Cash
                  </button>
                </div>
              </div>

              {/* Amount Input */}
              <div className="form-group">
                <label className="input-label">Amount (₱)</label>
                <input
                  type="number"
                  className="cash-input cash-adjustment-field"
                  placeholder="0.00"
                  value={adjustmentAmount}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    if (nextValue === '') {
                      setAdjustmentAmount('');
                      return;
                    }
                    const parsed = Math.min(Math.max(parseFloat(nextValue) || 0, 0), CASH_AMOUNT_LIMIT);
                    setAdjustmentAmount(parsed.toString());
                  }}
                  min="0"
                  max={CASH_AMOUNT_LIMIT}
                  step="0.01"
                />
              </div>

              {/* Reason Dropdown */}
              <div className="form-group">
                <label className="input-label">Reason</label>
                <div className="filter-dropdown-container payment-adjustment-dropdown" ref={reasonDropdownRef}>
                  <button
                    type="button"
                    className={`filter-dropdown-btn ${adjustmentReason || showReasonDD ? 'active' : ''}`}
                    onClick={() => setShowReasonDD((prev) => !prev)}
                  >
                    <span>{getAdjustmentReasonLabel()}</span>
                    <ChevronDown size={16} className={`chevron-icon ${showReasonDD ? 'open' : ''}`} />
                  </button>
                  {showReasonDD && (
                    <div className="filter-dropdown-menu">
                      {adjustmentReasonOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`filter-dropdown-item ${adjustmentReason === option.value ? 'active' : ''}`}
                          onClick={() => {
                            setAdjustmentReason(option.value);
                            setShowReasonDD(false);
                          }}
                        >
                          <span>{option.label}</span>
                          {adjustmentReason === option.value && <span className="checkmark">✓</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Notes Textarea */}
              <div className="form-group">
                <label className="input-label">Notes (optional)</label>
                <textarea
                  className="notes-textarea cash-adjustment-field"
                  placeholder="Add any additional notes..."
                  value={adjustmentNotes}
                  onChange={(e) => setAdjustmentNotes(e.target.value.slice(0, CASH_NOTES_LIMIT))}
                  maxLength={CASH_NOTES_LIMIT}
                  rows="3"
                ></textarea>
              </div>
            </div>

            <div className="modal-footer">
              <button className="modal-action-btn secondary" onClick={closeCashAdjustmentModal}>
                Cancel
              </button>
              <button
                className={`modal-action-btn primary ${adjustmentType === 'remove' ? 'danger' : ''}`}
                onClick={handleConfirmAdjustment}
              >
                {adjustmentType === 'add' ? 'Confirm Addition' : 'Confirm Removal'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Payments;
