import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  FileCheck2,
  FileSearch,
  FileText,
  Info,
  Minus,
  Package,
  Paperclip,
  Plus,
  Printer,
  ReceiptText,
  RefreshCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Upload,
  UserRound,
  X
} from 'lucide-react';
import { replacementAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import SystemState, { ProcessingButton, TableStateRow } from '../../../components/SystemState';
import { useAsyncAction } from '../../../hooks/useAsyncAction';
import { createRequestKey, getErrorMessage } from '../../../utils/errorMessages';
import { exchangeReceiptLines, exchangeSettlement } from '../../../utils/replacementReceipt';
import { sanitizePrintableHtml } from '../../../utils/printHtml';
import '../CSS/ReplacementWorkspace.css';

const STEPS = [
  ['Original Transaction', 'Find and select'],
  ['Affected Items', 'Select products'],
  ['Replacement Details', 'Reason and resolution'],
  ['Verification', 'Proof of purchase'],
  ['Review & Submit', 'Confirm and create']
];
const REASONS = [
  'Defective Item',
  'Damaged Item',
  'Broken Item',
  'Incorrect Item Issued',
  'Incorrect Variant / Specification',
  'Quantity Shortage',
  'Visible Damage Upon Delivery',
  'Concealed / Later-Discovered Damage',
  'Other'
];
const RETURN_HANDLING = [
  'Return to Sellable Stock',
  'Defective — Do Not Return to Sellable Stock',
  'Damaged — Do Not Return to Sellable Stock',
  'Broken — Do Not Return to Sellable Stock',
  'For Supplier Return',
  'Other'
];
const QUICK_FILTERS = [
  ['', 'All dates'],
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['last-7', 'Last 7 Days'],
  ['this-month', 'This Month'],
  ['last-month', 'Last Month']
];
const RESOLUTION_LABELS = {
  same: 'Replace with Same Product',
  exchange: 'Exchange for Different Product',
  shortage: 'Fulfill Missing Quantity'
};

const businessDate = (value = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(value);
const shiftedBusinessDate = (days) => businessDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
const quickFilterFields = (quick) => {
  const today = businessDate();
  const [year, month] = today.split('-');
  if (quick === 'today') return { startDate: today, endDate: today, month, year };
  if (quick === 'yesterday') {
    const yesterday = shiftedBusinessDate(-1);
    return { startDate: yesterday, endDate: yesterday, month: yesterday.slice(5, 7), year: yesterday.slice(0, 4) };
  }
  if (quick === 'last-7') return { startDate: shiftedBusinessDate(-7), endDate: today, month, year };
  if (quick === 'this-month') return { startDate: `${year}-${month}-01`, endDate: today, month, year };
  if (quick === 'last-month') {
    const firstThisMonth = new Date(`${year}-${month}-01T12:00:00+08:00`);
    const lastPreviousMonth = new Date(firstThisMonth.getTime() - 24 * 60 * 60 * 1000);
    const lastKey = businessDate(lastPreviousMonth);
    return { startDate: `${lastKey.slice(0, 7)}-01`, endDate: lastKey, month: lastKey.slice(5, 7), year: lastKey.slice(0, 4) };
  }
  return { startDate: '', endDate: '', month: '', year: '' };
};
const DEFAULT_FILTERS = { search: '', ...quickFilterFields('last-7'), quick: 'last-7', sort: 'newest', page: 1 };
const currency = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateLabel = (value, fallback = 'Not available') => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
    : fallback;
};
const dateTimeLabel = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : 'Not recorded';
};
const transactionDateTimeLabel = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Not recorded';
  const datePart = date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  const timePart = date.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
};
const receiptDateTimeLabel = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Not recorded';
  const datePart = date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  const timePart = date.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} at ${timePart}`;
};
const fileSizeLabel = (bytes = 0) => bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const productName = (item) => item?.name || item?.productName || 'Unknown Product';
// An exchange can swap one item for a different number of another product, so
// the exchange quantity defaults to the returned quantity but is editable.
const EXCHANGE_QUANTITY_LIMIT = 999;
const exchangeQuantityFor = (detail, item) => {
  const requested = Number(detail?.exchangeQuantity);
  return Number.isFinite(requested) && requested >= 1 ? Math.floor(requested) : Number(item?.quantity || 1);
};
const itemCount = (sale) => Array.isArray(sale?.items) ? sale.items.length : 0;
const isEligible = (sale) => Boolean(sale?.policy?.eligible);
// Scheduling persists both the method and the date, so those stored fields are
// the source of truth for "this delivery is already booked" — no extra flag.
const deliveryDateKey = (replacement) => (replacement?.scheduledDeliveryDate
  ? businessDate(new Date(replacement.scheduledDeliveryDate))
  : '');
const isDeliveryScheduled = (replacement) => replacement?.fulfillmentMethod === 'Delivery' && Boolean(deliveryDateKey(replacement));
const deliveryStatus = (replacement) => {
  if (!isDeliveryScheduled(replacement)) return '';
  if (replacement.status === 'Completed') return 'Delivered';
  return deliveryDateKey(replacement) > businessDate() ? 'Scheduled' : 'Ready to Complete';
};

const ProductThumb = ({ item, exchange = false }) => {
  const source = exchange ? item?.exchangeImage : item?.image;
  if (source) return <img className="ir-product-thumb" src={source} alt="" />;
  return <span className="ir-product-thumb ir-product-placeholder"><Package size={20} /></span>;
};

const StatusBadge = ({ status }) => (
  <span className={`ir-status-badge ${String(status || '').toLowerCase().replaceAll(' ', '-')}`}>{status}</span>
);

const PolicyPanel = ({ policy, compact = false }) => (
  <section className={`ir-policy-panel ${policy?.eligible ? 'eligible' : 'blocked'} ${compact ? 'compact' : ''}`}>
    <div className="ir-policy-heading">
      <span>{policy?.eligible ? <Check size={20} /> : <AlertCircle size={20} />}</span>
      <div><strong>{policy?.status || 'Eligibility will be checked'}</strong><p>{policy?.eligible ? 'This transaction is within the 7-day replacement period.' : 'This transaction cannot proceed through the normal replacement workflow.'}</p></div>
    </div>
    <div className="ir-policy-facts">
      <div><span>Replacement Period</span><strong>{policy?.replacementWindowDays || 7} calendar days</strong></div>
      <div><span>Based On</span><strong>{policy?.basedOn || 'Delivery Date'}</strong>{policy?.replacementStartDate && <small>{dateLabel(policy.replacementStartDate)}</small>}</div>
      <div><span>Days Elapsed</span><strong>{policy?.daysElapsed == null ? 'Not available' : `${policy.daysElapsed} day${policy.daysElapsed === 1 ? '' : 's'}`}</strong></div>
    </div>
  </section>
);

const FinancialSummary = ({ items = [], difference = 0, compact = false, title = '' }) => {
  const original = items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
  const exchange = items.reduce((sum, item) => sum + (item.resolution === 'exchange' ? Number(item.exchangePrice || 0) * Number(item.exchangeQuantity || item.quantity || 0) : 0), 0);
  const label = difference > 0 ? 'Customer Pays' : difference < 0 ? 'Amount Due to Customer' : 'No Price Difference';
  return <section className={`ir-financial-card ${compact ? 'compact' : ''}`}>
    <h3><Calculator size={18} />{title || `Financial ${compact ? 'Impact' : 'Summary'}`}</h3>
    <div className="ir-money-row"><span>Total Original Value</span><strong>{currency(original)}</strong></div>
    <div className="ir-money-row"><span>Total Exchange Value</span><strong>{currency(exchange)}</strong></div>
    <div className={`ir-money-result ${difference > 0 ? 'pay' : difference < 0 ? 'refund' : 'equal'}`}><span><i />{label}</span><strong>{difference ? `${difference < 0 ? '-' : ''}${currency(Math.abs(difference))}` : '—'}</strong></div>
    {difference !== 0 && <div className="ir-auto-note"><Info size={17} /><span>This amount will be processed automatically during completion and reflected in Payments &amp; Cash.</span></div>}
  </section>;
};

const SelectedTransaction = ({ sale, items, onChange, selectedLines, difference, step = 1 }) => {
  if (!sale) return <aside className="ir-side-panel ir-empty-side"><SystemState state="empty" compact icon={ShoppingBag} title="No transaction selected" message="Select an eligible transaction to review its details here." /></aside>;
  const lines = items || sale.items || [];
  if (step === 1) return <aside className="ir-side-panel ir-transaction-details">
    <div className="ir-transaction-details-heading"><span><FileSearch size={21} /></span><h3>Transaction Details</h3></div>
    <div className="ir-transaction-details-code"><div><strong>{sale.transactionNumber}</strong><span>{transactionDateTimeLabel(sale.createdAt)}</span></div><StatusBadge status={sale.status || 'Completed'} /></div>
    <dl className="ir-summary-list">
      <div><dt>Customer</dt><dd>{sale.customerLabel || sale.customerName || 'N/A'}</dd></div>
      <div><dt>Total Amount</dt><dd>{currency(sale.total)}</dd></div>
      <div><dt>Items</dt><dd>{itemCount(sale)} item{itemCount(sale) === 1 ? '' : 's'}</dd></div>
      <div><dt>Cashier</dt><dd>{sale.processedBy || 'Not recorded'}</dd></div>
    </dl>
    <div className="ir-side-divider" />
    <div className="ir-purchased-heading"><strong>Items Purchased</strong><span>{lines.length} item{lines.length === 1 ? '' : 's'}</span></div>
    <div className="ir-purchased-items">
      {lines.map((item, index) => <div className="ir-purchased-item" key={`${item.originalLineIndex ?? index}-${item.sku}`}>
        <ProductThumb item={item} />
        <div><strong title={productName(item)}>{productName(item)}</strong><span>{item.sku || '—'}</span></div>
        <div><span>Qty: {item.quantity || item.quantityPurchased || 1}</span><strong>{currency(item.price)}</strong></div>
      </div>)}
    </div>
  </aside>;
  return <aside className="ir-side-panel">
    <div className="ir-side-heading"><h3>Selected Transaction</h3>{onChange && <button type="button" onClick={onChange}>Change</button>}</div>
    <div className="ir-transaction-code-row"><strong>{sale.transactionNumber}</strong><StatusBadge status={isEligible(sale) ? 'Eligible' : 'Outside Period'} /></div>
    <dl className="ir-summary-list">
      <div><dt>Transaction Date</dt><dd>{dateLabel(sale.createdAt)}</dd></div>
      <div><dt>Delivery Date</dt><dd>{dateLabel(sale.deliveryDate, '—')}</dd></div>
      <div><dt>Customer</dt><dd>{sale.customerLabel || sale.customerName || 'N/A'}</dd></div>
      <div><dt>Total Amount</dt><dd>{currency(sale.total)}</dd></div>
      <div><dt>Total Items</dt><dd>{itemCount(sale)} item{itemCount(sale) === 1 ? '' : 's'}</dd></div>
      <div><dt>Cashier</dt><dd>{sale.processedBy || 'Not recorded'}</dd></div>
    </dl>
    <div className="ir-side-divider" />
    <div className="ir-side-subheading">{selectedLines ? `${step === 4 ? 'Replacement' : 'Selected'} Items (${selectedLines.length})` : `${step === 2 ? 'Transaction' : 'Purchased'} Items (${lines.length})`}</div>
    <div className="ir-side-items">
      {(selectedLines || lines).map((item, index) => <div className={`ir-side-item ${selectedLines ? 'selected-line' : ''}`} key={`${item.originalLineIndex ?? index}-${item.sku}`}>
        <ProductThumb item={item} />
        <div className="ir-side-item-copy"><strong>{productName(item)}</strong><span>{currency(item.price)}</span>{step === 4 && selectedLines && <><small>{item.reason}</small><small>{RESOLUTION_LABELS[item.resolution]}</small>{item.priceDifference !== 0 && <em className={item.priceDifference < 0 ? 'refund' : 'pay'}>{item.priceDifference < 0 ? 'Amount due to customer' : 'Customer pays'}: {currency(Math.abs(item.priceDifference))}</em>}</>}</div>
        <span className="ir-side-qty">Qty: {item.quantity || item.quantityPurchased || 1}</span>
      </div>)}
    </div>
    {!selectedLines && <div className="ir-side-info"><Info size={18} /><span>{step === 2 ? 'You can only select items from this transaction. Other products cannot be added here.' : 'Only items from this transaction can be selected for replacement.'}</span></div>}
    {selectedLines && <FinancialSummary items={selectedLines} difference={difference} compact title={step === 3 ? 'Replacement Summary' : 'Financial Impact'} />}
  </aside>;
};

const Stepper = ({ step }) => <div className="ir-stepper">{STEPS.map(([title, subtitle], index) => {
  const number = index + 1;
  const done = number < step;
  const active = number === step;
  return <div className={`ir-step ${done ? 'done' : ''} ${active ? 'active' : ''}`} key={title}>
    <div className="ir-step-track"><span>{done ? <Check size={17} /> : number}</span>{index < STEPS.length - 1 && <i />}</div>
    <strong>{title}</strong><small>{subtitle}</small>
  </div>;
})}</div>;

const SectionHeading = ({ icon, title, subtitle, trailing }) => <div className="ir-section-heading"><span>{createElement(icon, { size: 20 })}</span><div><h2>{title}</h2><p>{subtitle}</p></div>{trailing}</div>;

export const ReplacementWorkflow = ({ onClose, onCreated }) => {
  const [step, setStep] = useState(1);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [transactions, setTransactions] = useState([]);
  const [transactionTotal, setTransactionTotal] = useState(0);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [selectedSale, setSelectedSale] = useState(null);
  const [saleItems, setSaleItems] = useState([]);
  const [selectedQuantities, setSelectedQuantities] = useState({});
  const [quantityDrafts, setQuantityDrafts] = useState({});
  const [quantityFeedback, setQuantityFeedback] = useState({});
  const [details, setDetails] = useState({});
  const [catalog, setCatalog] = useState([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [issueReportedDate] = useState(businessDate());
  const [verificationMethod, setVerificationMethod] = useState('Original Receipt Presented');
  const [proofAttachment, setProofAttachment] = useState(null);
  const [customerNotes, setCustomerNotes] = useState('');
  const [preview, setPreview] = useState(null);
  const [transactionLoadError, setTransactionLoadError] = useState('');
  const [workflowNotice, setWorkflowNotice] = useState(null);
  const replacementRequestKeyRef = useRef(null);
  const { processing: busy, run: runWorkflowAction } = useAsyncAction();

  const selectedItems = useMemo(() => saleItems.filter((item) => Number(selectedQuantities[item.originalLineIndex] || 0) > 0).map((item) => ({
    ...item,
    quantity: Number(selectedQuantities[item.originalLineIndex])
  })), [saleItems, selectedQuantities]);
  const detailedItems = useMemo(() => selectedItems.map((item) => {
    const detail = details[item.originalLineIndex] || {};
    const exchange = catalog.find((product) => product._id === detail.exchangeProduct);
    return {
      ...item,
      ...detail,
      exchangeName: exchange?.name,
      exchangeSku: exchange?.sku,
      exchangePrice: Number(exchange?.price || 0),
      exchangeStock: Number(exchange?.stock || 0),
      exchangeImage: exchange?.productImages?.[0] || '',
      exchangeQuantity: exchangeQuantityFor(detail, item),
      priceDifference: detail.resolution === 'exchange' && exchange
        ? Number(exchange.price || 0) * exchangeQuantityFor(detail, item) - Number(item.price || 0) * item.quantity
        : 0
    };
  }), [catalog, details, selectedItems]);
  const difference = detailedItems.reduce((sum, item) => sum + Number(item.priceDifference || 0), 0);
  const selectableItemCount = saleItems.filter((item) => Number(item.remainingReplaceableQuantity || 0) > 0).length;
  const currentNotice = workflowNotice?.step === step ? workflowNotice : null;

  useEffect(() => {
    if (!currentNotice) return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector('.ir-workflow-modal .ir-workflow-state')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentNotice]);

  const showNotice = (state, title, message, retry = '') => {
    setWorkflowNotice({ step, state, title, message, retry });
  };
  const clearNotice = () => setWorkflowNotice(null);

  const searchTransactions = async (next = filters) => {
    try {
      setLoadingTransactions(true);
      setTransactionLoadError('');
      setWorkflowNotice((current) => current?.step === 1 ? null : current);
      const query = { ...next };
      const params = Object.fromEntries(Object.entries({ ...query, reportedDate: issueReportedDate, limit: 5 }).filter(([, value]) => value !== '' && value != null));
      const response = await replacementAPI.findTransactions(params);
      const rows = response.sales || [];
      setTransactions(rows);
      setTransactionTotal(Number(response.total || 0));
      setSelectedSale((current) => rows.find((sale) => String(sale._id) === String(current?._id)) || rows.find(isEligible) || null);
    } catch (error) {
      const message = getErrorMessage(error, 'Transactions could not be loaded. Check your connection and try again.');
      setTransactionLoadError(message);
      setWorkflowNotice({ step: 1, state: 'error', title: transactions.length ? 'Transactions may be out of date' : 'Transactions could not be loaded', message, retry: 'transactions' });
    } finally {
      setLoadingTransactions(false);
    }
  };

  useEffect(() => { searchTransactions(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (step !== 1 || !selectedSale?._id) return undefined;
    let active = true;
    const selectedId = String(selectedSale._id);
    replacementAPI.transactionItems(selectedId).then((response) => {
      if (!active) return;
      setSaleItems(response.items || []);
      setSelectedSale((current) => String(current?._id || '') === selectedId
        ? { ...response.sale, policy: current.policy }
        : current);
    }).catch(() => {
      // The transaction summary remains usable if its product thumbnails cannot be loaded.
    });
    return () => { active = false; };
  }, [selectedSale?._id, step]);
  useEffect(() => () => {
    if (proofAttachment?.previewUrl) URL.revokeObjectURL(proofAttachment.previewUrl);
  }, [proofAttachment]);
  useEffect(() => {
    if (step !== 3 || !catalogSearch.trim()) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const matches = (await replacementAPI.products(catalogSearch.trim())) || [];
        if (!active) return;
        setCatalog((current) => {
          const merged = new Map([...current, ...matches].map((product) => [String(product._id), product]));
          return Array.from(merged.values());
        });
      } catch {
        // The existing catalog remains usable if a background search fails.
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [catalogSearch, step]);

  const updateFilters = (updates) => setFilters((current) => ({ ...current, ...updates }));
  const applyFilters = (updates) => {
    const next = { ...filters, ...updates, page: 1 };
    setFilters(next);
    searchTransactions(next);
  };
  const chooseQuick = (quick) => applyFilters({ quick, ...quickFilterFields(quick) });
  const clearFilters = () => {
    const next = { search: '', startDate: '', endDate: '', month: '', year: '', quick: '', sort: 'newest', page: 1 };
    setFilters(next);
    searchTransactions(next);
  };
  const changePage = (page) => {
    const next = { ...filters, page };
    setFilters(next);
    searchTransactions(next);
  };

  const selectTransaction = (sale) => {
    if (!isEligible(sale)) return;
    if (String(selectedSale?._id || '') !== String(sale._id)) {
      setSaleItems([]);
      setSelectedQuantities({});
      setQuantityDrafts({});
      setQuantityFeedback({});
      setDetails({});
      setPreview(null);
      setCatalogSearch('');
      setCustomerNotes('');
      setVerificationMethod('Original Receipt Presented');
      setProofAttachment(null);
    }
    clearNotice();
    setSelectedSale(sale);
  };

  const enterAffectedItems = async () => {
    if (!selectedSale || !isEligible(selectedSale)) return;
    try {
      await runWorkflowAction(async () => {
        clearNotice();
        const response = await replacementAPI.transactionItems(selectedSale._id);
        setSelectedSale({ ...response.sale, policy: selectedSale.policy });
        setSaleItems(response.items || []);
        setSelectedQuantities({});
        setQuantityDrafts({});
        setQuantityFeedback({});
        setStep(2);
      });
    } catch (error) {
      setWorkflowNotice({
        step: 1,
        state: 'error',
        title: 'Transaction items could not be loaded',
        message: getErrorMessage(error, 'Unable to load transaction items. Try again.'),
        retry: 'next'
      });
    }
  };

  const toggleItem = (item) => {
    const key = item.originalLineIndex;
    if (!Number(item.remainingReplaceableQuantity || 0)) {
      showNotice('empty', 'No quantity remains for this item', `${productName(item)} has already been fully replaced or is reserved by an active replacement request.`);
      return;
    }
    setSelectedQuantities((current) => ({ ...current, [key]: current[key] ? 0 : 1 }));
    setQuantityDrafts((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setQuantityFeedback((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    clearNotice();
  };
  const setQuantity = (item, requestedQuantity) => {
    const key = item.originalLineIndex;
    const maximum = Math.max(0, Math.floor(Number(item.remainingReplaceableQuantity || 0)));
    const numeric = Number(requestedQuantity);
    const parsed = Math.floor(numeric);
    if (!maximum || !Number.isFinite(parsed)) return;
    const nextQuantity = Math.max(1, Math.min(parsed, maximum));
    setSelectedQuantities((current) => ({ ...current, [key]: nextQuantity }));
    setQuantityDrafts((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setQuantityFeedback((current) => {
      const next = { ...current };
      if (parsed > maximum) {
        next[key] = { tone: 'warning', message: `Only ${maximum.toLocaleString()} unit${maximum === 1 ? '' : 's'} can be replaced. Quantity was set to ${maximum.toLocaleString()}.` };
      } else if (parsed < 1) {
        next[key] = { tone: 'warning', message: 'Minimum quantity is 1. Uncheck the item if it should not be included.' };
      } else if (numeric !== parsed) {
        next[key] = { tone: 'warning', message: `Quantity must be a whole number. It was set to ${parsed.toLocaleString()}.` };
      } else {
        delete next[key];
      }
      return next;
    });
    clearNotice();
  };
  const handleQuantityInput = (item, value) => {
    const key = item.originalLineIndex;
    const maximum = Math.max(0, Math.floor(Number(item.remainingReplaceableQuantity || 0)));
    if (value === '') {
      setQuantityDrafts((current) => ({ ...current, [key]: '' }));
      setQuantityFeedback((current) => ({
        ...current,
        [key]: { tone: 'error', message: `Quantity is required. Enter 1 to ${maximum.toLocaleString()}.` }
      }));
      return;
    }
    setQuantity(item, Number(value));
  };
  const restoreQuantityDraft = (item) => {
    const key = item.originalLineIndex;
    setQuantityDrafts((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setQuantityFeedback((current) => {
      if (current[key]?.tone !== 'error') return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const enterDetails = async () => {
    if (!selectedItems.length) {
      showNotice(
        selectableItemCount ? 'error' : 'empty',
        selectableItemCount ? 'Select at least one affected item' : 'No items are available for replacement',
        selectableItemCount
          ? 'Check an available product and set its replacement quantity before continuing.'
          : 'Every purchased quantity has already been replaced or is reserved by an active request. Choose another transaction to continue.',
        selectableItemCount ? '' : 'change-transaction'
      );
      return;
    }
    const initial = { ...details };
    selectedItems.forEach((item) => {
      initial[item.originalLineIndex] ||= { reason: '', resolution: 'same', remarks: '', exchangeProduct: '' };
    });
    setDetails(initial);
    try {
      await runWorkflowAction(async () => {
        clearNotice();
        if (!catalog.length) setCatalog((await replacementAPI.products('')) || []);
        setStep(3);
      });
    } catch (error) {
      setWorkflowNotice({ step: 2, state: 'error', title: 'Product catalog could not be loaded', message: getErrorMessage(error, 'Unable to load the product catalog. Try again.'), retry: 'next' });
    }
  };

  const updateDetail = (index, updates) => {
    clearNotice();
    setDetails((current) => ({ ...current, [index]: { ...current[index], ...updates } }));
  };
  const selectProofFile = (file) => {
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      showNotice('error', 'Unsupported receipt file', 'Upload a PNG, JPG, or PDF receipt.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showNotice('error', 'Receipt file is too large', 'Choose a receipt file that is 5 MB or smaller.');
      return;
    }
    clearNotice();
    setProofAttachment({
      name: file.name,
      size: file.size,
      type: file.type,
      isImage: file.type.startsWith('image/'),
      previewUrl: URL.createObjectURL(file)
    });
  };
  const validateDetails = () => {
    for (const item of selectedItems) {
      const detail = details[item.originalLineIndex] || {};
      if (!detail.reason) return `Choose a replacement reason for ${productName(item)}.`;
      if (!detail.resolution) return `Choose a requested resolution for ${productName(item)}.`;
      if (detail.reason === 'Other' && !detail.remarks?.trim()) return `Add issue remarks for ${productName(item)}.`;
      if (detail.resolution === 'exchange' && !detail.exchangeProduct) return `Choose an exchange product for ${productName(item)}.`;
      if (detail.resolution === 'exchange') {
        const exchange = catalog.find((product) => product._id === detail.exchangeProduct);
        const quantity = exchangeQuantityFor(detail, item);
        if (quantity < 1) return `Enter an exchange quantity of at least 1 for ${productName(item)}.`;
        if (exchange && quantity > Number(exchange.stock || 0)) {
          return `Only ${Number(exchange.stock || 0).toLocaleString()} pc(s) of ${exchange.name} are in stock.`;
        }
      }
    }
    return '';
  };
  const payload = () => ({
    saleId: selectedSale._id,
    issueReportedDate,
    verificationMethod,
    customerNotes: customerNotes.trim(),
    items: selectedItems.map((item) => {
      const detail = details[item.originalLineIndex];
      return {
        originalLineIndex: item.originalLineIndex,
        quantity: item.quantity,
        reason: detail.reason,
        remarks: detail.remarks?.trim() || '',
        resolution: detail.resolution,
        ...(detail.resolution === 'exchange' ? { exchangeProduct: detail.exchangeProduct, exchangeQuantity: exchangeQuantityFor(detail, item) } : {})
      };
    })
  });

  const enterVerification = async () => {
    const message = validateDetails();
    if (message) {
      showNotice('error', 'Complete the replacement details', message);
      return;
    }
    try {
      await runWorkflowAction(async () => {
        clearNotice();
        const quote = await replacementAPI.preview(payload());
        setPreview(quote);
        setStep(4);
      });
    } catch (error) {
      setWorkflowNotice({ step: 3, state: 'error', title: 'Replacement details could not be verified', message: getErrorMessage(error, 'These replacement details do not satisfy the current policy.'), retry: 'next' });
    }
  };

  const enterReview = async () => {
    if (!verificationMethod) {
      showNotice('error', 'Choose a verification method', 'Select how the customer verified the original purchase.');
      return;
    }
    try {
      await runWorkflowAction(async () => {
        clearNotice();
        const quote = await replacementAPI.preview(payload());
        setPreview(quote);
        setStep(5);
      });
    } catch (error) {
      setWorkflowNotice({ step: 4, state: 'error', title: 'Replacement request could not be verified', message: getErrorMessage(error, 'Unable to verify the replacement request.'), retry: 'next' });
    }
  };

  const submit = async () => {
    try {
      await runWorkflowAction(async () => {
        clearNotice();
        replacementRequestKeyRef.current ||= createRequestKey('replacement');
        const created = await replacementAPI.create({ ...payload(), clientRequestId: replacementRequestKeyRef.current });
        replacementRequestKeyRef.current = null;
        notify.success(`${created.code} was submitted and is pending approval.`);
        onCreated(created);
      });
    } catch (error) {
      setWorkflowNotice({ step: 5, state: 'error', title: 'Replacement result could not be confirmed', message: getErrorMessage(error, 'Your entries are still here. Try again to safely retrieve the original result or submit the request.'), retry: 'next' });
    }
  };

  const goBack = () => {
    clearNotice();
    setStep((current) => Math.max(1, current - 1));
  };
  const goNext = () => {
    if (step === 1) return enterAffectedItems();
    if (step === 2) return enterDetails();
    if (step === 3) return enterVerification();
    if (step === 4) return enterReview();
    return submit();
  };
  const retryNotice = () => {
    const retry = currentNotice?.retry;
    clearNotice();
    if (retry === 'transactions') return searchTransactions(filters);
    if (retry === 'next') return goNext();
    if (retry === 'change-transaction') return setStep(1);
    return undefined;
  };

  const workingItems = preview?.items || detailedItems;
  const workingPolicy = preview?.policy || selectedSale?.policy;
  const totalPages = Math.max(1, Math.ceil(transactionTotal / 5));
  const workflowState = currentNotice ? <SystemState
    state={currentNotice.state}
    compact
    className="ir-workflow-state"
    title={currentNotice.title}
    message={currentNotice.message}
    actionLabel={currentNotice.retry ? (currentNotice.retry === 'change-transaction' ? 'Choose another transaction' : 'Try again') : undefined}
    onAction={currentNotice.retry ? retryNotice : undefined}
  /> : null;

  return <div className="ir-workflow-backdrop" onMouseDown={(event) => { if (!busy) onClose(event); }}>
    <section className="ir-workflow-modal" role="dialog" aria-modal="true" aria-labelledby="ir-workflow-title" aria-busy={busy} onMouseDown={(event) => event.stopPropagation()}>
      <header className="ir-workflow-header">
        <div><h1 id="ir-workflow-title">New Item Replacement Request</h1><p>{step === 5 ? 'Review all details before submitting the request.' : 'Create a replacement request for items purchased from an existing transaction.'}</p></div>
        <button className="ir-icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Close"><X size={23} /></button>
      </header>
      <Stepper step={step} />

      <div className={`ir-workflow-body step-${step}`}>
        <main className="ir-work-area">
          {step === 1 && <>
            <section className="ir-work-card">
              <SectionHeading icon={Search} title="Find Original Transaction" subtitle={<>Search for the transaction where the item(s) were purchased.<br />Only transactions within 7 days are eligible.</>} trailing={<div className="ir-policy-chip"><Info size={17} /><div><span>Replacement period: 7 calendar days</span><u>Learn more</u></div></div>} />
              <form className="ir-transaction-filters" onSubmit={(event) => { event.preventDefault(); const next = { ...filters, page: 1 }; setFilters(next); searchTransactions(next); }}>
                <label className="ir-field wide"><span>Search</span><div className="ir-input-icon"><Search size={17} /><input value={filters.search} onChange={(event) => updateFilters({ search: event.target.value })} placeholder="Transaction ID or customer name..." /></div></label>
                <label className="ir-field"><span>Date From</span><div className="ir-input-icon ir-date-input"><CalendarDays size={17} /><input type="date" value={filters.startDate} onChange={(event) => applyFilters({ startDate: event.target.value, quick: '', month: '', year: '' })} /></div></label>
                <label className="ir-field"><span>Date To</span><div className="ir-input-icon ir-date-input"><CalendarDays size={17} /><input type="date" min={filters.startDate || undefined} value={filters.endDate} onChange={(event) => applyFilters({ endDate: event.target.value, quick: '', month: '', year: '' })} /></div></label>
                <label className="ir-field"><span>Quick Filter</span><select value={filters.quick} onChange={(event) => chooseQuick(event.target.value)}>{QUICK_FILTERS.map(([value, label]) => <option value={value} key={label}>{label}</option>)}</select></label>
                <div className="ir-filter-actions"><button type="button" className="ir-clear-filters" onClick={clearFilters}>Clear Filters</button></div>
              </form>
            </section>
            {currentNotice && transactions.length ? workflowState : null}
            <section className="ir-work-card ir-results-card">
              <div className="ir-card-title"><div><h3>Select a Transaction</h3><p>{filters.startDate || filters.endDate ? <>Showing transactions from {dateLabel(`${filters.startDate || filters.endDate}T00:00:00`)} to {dateLabel(`${filters.endDate || filters.startDate}T00:00:00`)} ({filters.quick === 'last-7' ? '7-day period' : 'selected period'})</> : 'Showing all completed transactions.'}</p></div></div>
              <div className="ir-table-scroll"><table className="ir-data-table"><thead><tr><th aria-label="Select" /><th>Date</th><th>Transaction ID</th><th>Customer</th><th>Items</th><th>Total Amount</th><th>Status</th></tr></thead><tbody>
                {loadingTransactions ? <TableStateRow colSpan={7} state="processing" title="Loading eligible transactions" message="Checking current sale and replacement status…" /> : transactionLoadError && !transactions.length ? <TableStateRow colSpan={7} state="error" title="Transactions could not be loaded" message={transactionLoadError} actionLabel="Try again" onAction={() => searchTransactions(filters)} /> : transactions.length ? transactions.map((sale) => <tr key={sale._id} className={`${selectedSale?._id === sale._id ? 'selected' : ''} ${!isEligible(sale) ? 'disabled' : ''}`} onClick={() => selectTransaction(sale)}>
                  <td><input type="radio" checked={selectedSale?._id === sale._id} disabled={!isEligible(sale)} onChange={() => selectTransaction(sale)} aria-label={`Select ${sale.transactionNumber}`} /></td><td>{dateLabel(sale.createdAt)}</td><td><strong>{sale.transactionNumber}</strong></td><td>{sale.customerLabel || 'N/A'}</td><td>{itemCount(sale)} item{itemCount(sale) === 1 ? '' : 's'}</td><td>{currency(sale.total)}</td><td><StatusBadge status={sale.status || 'Completed'} /></td>
                </tr>) : <TableStateRow colSpan={7} state="empty" icon={FileSearch} title="No eligible transactions match these filters" message="Clear the filters or search for another transaction reference or customer." actionLabel="Clear filters" onAction={clearFilters} actionIcon={RefreshCcw} />}
              </tbody></table></div>
              <div className="ir-pagination"><span>Showing {transactions.length ? (filters.page - 1) * 5 + 1 : 0} to {Math.min(filters.page * 5, transactionTotal)} of {transactionTotal} transactions</span><div><button type="button" disabled={filters.page <= 1} onClick={() => changePage(filters.page - 1)}><ChevronLeft size={16} /></button>{Array.from({ length: Math.min(totalPages, 3) }, (_, index) => index + 1).map((pageNumber) => <button type="button" className={filters.page === pageNumber ? 'active' : ''} onClick={() => changePage(pageNumber)} key={pageNumber}>{pageNumber}</button>)}<button type="button" disabled={filters.page >= totalPages} onClick={() => changePage(filters.page + 1)}><ChevronRight size={16} /></button></div></div>
              {transactions.some((sale) => !isEligible(sale)) && <div className="ir-warning-note"><AlertCircle size={20} /><div><strong>Outside 7-Day Replacement Period</strong><span>Transactions older than 7 days are shown for reference only and cannot be selected for a new replacement request.</span></div></div>}
            </section>
          </>}

          {step === 2 && <>
            <section className="ir-work-card"><SectionHeading icon={ShoppingBag} title="2. Select Affected Items" subtitle="Choose the item(s) from this transaction that need to be replaced. You can select one or more items." /></section>
            <div className="ir-info-note"><Info size={19} /><span>Only items from the selected transaction are shown. Maximum quantity is based on the purchased quantity minus any previously replaced or currently reserved quantity.</span></div>
            {workflowState || (saleItems.length > 0 && !selectableItemCount ? <SystemState state="empty" compact className="ir-workflow-state" title="No items are available for replacement" message="Every purchased quantity has already been replaced or is reserved by an active request. Choose another transaction to continue." actionLabel="Choose another transaction" onAction={() => { clearNotice(); setStep(1); }} /> : null)}
            <section className="ir-work-card ir-items-table-card"><div className="ir-table-scroll"><table className="ir-data-table ir-items-table"><thead><tr><th aria-label="Select" /><th>Product</th><th>Price (₱)</th><th>Purchased Qty</th><th>Previously Replaced</th><th>Available Qty</th><th>Replacement Qty</th></tr></thead><tbody>{saleItems.length ? saleItems.map((item) => {
              const key = item.originalLineIndex;
              const maximum = Math.max(0, Math.floor(Number(item.remainingReplaceableQuantity || 0)));
              const quantity = Number(selectedQuantities[key] || 0);
              const feedback = quantityFeedback[key];
              const quantityHelpId = `ir-quantity-help-${key}`;
              const maximumReached = Boolean(quantity) && quantity >= maximum;
              const unavailableParts = [
                Number(item.quantityPreviouslyReplaced || 0) ? `${Number(item.quantityPreviouslyReplaced).toLocaleString()} replaced` : '',
                Number(item.reservedQuantity || 0) ? `${Number(item.reservedQuantity).toLocaleString()} reserved` : ''
              ].filter(Boolean);
              const guidance = !maximum
                ? `No units remain${unavailableParts.length ? ` · ${unavailableParts.join(' · ')}` : ''}.`
                : !quantity
                  ? `Select this item to set quantity · ${maximum.toLocaleString()} available.`
                  : feedback?.message || (maximumReached
                    ? `Maximum reached · ${maximum.toLocaleString()} available for replacement.`
                    : `${maximum.toLocaleString()} available · Maximum quantity ${maximum.toLocaleString()}.`);
              return <tr
                key={key}
                className={`${quantity ? 'selected' : ''} ${!maximum ? 'unavailable' : ''} ${feedback ? `has-quantity-${feedback.tone}` : ''}`}
                onClick={(event) => { if (!event.target.closest('button, input')) toggleItem(item); }}
              ><td><input type="checkbox" checked={Boolean(quantity)} disabled={!maximum} onChange={() => toggleItem(item)} aria-label={`${quantity ? 'Deselect' : 'Select'} ${productName(item)} for replacement`} aria-describedby={quantityHelpId} /></td><td><div className="ir-table-product"><ProductThumb item={item} /><div><strong title={productName(item)}>{productName(item)}</strong><span>SKU: {item.sku || '—'}</span></div></div></td><td>{Number(item.price || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td><td>{item.quantityPurchased}</td><td>{item.quantityPreviouslyReplaced}</td><td><strong>{maximum}</strong></td><td><div className="ir-quantity-block"><div className="ir-quantity-control"><button type="button" disabled={!quantity || quantity <= 1} onClick={() => setQuantity(item, quantity - 1)} aria-label={`Decrease ${productName(item)} replacement quantity`} aria-describedby={quantityHelpId} title={quantity <= 1 ? 'Minimum quantity is 1. Uncheck the item to remove it.' : ''}><Minus size={13} /></button><input type="number" inputMode="numeric" min="1" max={maximum} step="1" disabled={!quantity} value={quantityDrafts[key] ?? quantity} onChange={(event) => handleQuantityInput(item, event.target.value)} onBlur={() => restoreQuantityDraft(item)} aria-label={`${productName(item)} replacement quantity`} aria-describedby={quantityHelpId} aria-invalid={feedback?.tone === 'error'} /><button type="button" disabled={!quantity || maximumReached} onClick={() => setQuantity(item, quantity + 1)} aria-label={`Increase ${productName(item)} replacement quantity`} aria-describedby={quantityHelpId} title={maximumReached ? `Maximum reached: ${maximum.toLocaleString()} available.` : ''}><Plus size={13} /></button></div><p id={quantityHelpId} className={`ir-quantity-guidance ${feedback?.tone || (maximumReached ? 'maximum' : '')}`} aria-live="polite">{guidance}</p></div></td></tr>;
            }) : <TableStateRow colSpan={7} state="empty" title="No transaction items were found" message="Choose another completed transaction to start a replacement request." actionLabel="Choose another transaction" onAction={() => setStep(1)} />}</tbody></table></div><div className="ir-items-total"><span>{selectedItems.length} item{selectedItems.length === 1 ? '' : 's'} selected</span><strong>Total Units to Replace: <b>{selectedItems.reduce((sum, item) => sum + item.quantity, 0)}</b></strong></div></section>
            <div className="ir-next-hint"><span className="ir-hint-icon"><RefreshCcw size={22} /></span><div><strong>Need to replace a different product?</strong><span>If the customer wants to exchange to a different product, you can select the option in the next step after choosing the affected item(s) here.</span></div><button type="button" disabled={busy} onClick={enterDetails}><span>{busy ? 'Loading details…' : 'Next: Set Reason and Resolution'}</span><ArrowRight size={18} /></button></div>
          </>}

          {step === 3 && <>
            <section className="ir-work-card"><SectionHeading icon={ClipboardCheck} title="3. Replacement Details" subtitle="Set the reason for replacement and the requested resolution for each selected item." /></section>
            <div className="ir-info-note"><Info size={19} /><span>Provide accurate details for each item. The available resolution options may vary depending on the reason selected.</span></div>
            {workflowState}
            <div className="ir-detail-cards">{selectedItems.map((item) => {
              const detail = details[item.originalLineIndex] || {};
              const exchange = catalog.find((product) => product._id === detail.exchangeProduct);
              const exchangeQuantity = exchangeQuantityFor(detail, item);
              const exchangeStock = Math.max(0, Math.floor(Number(exchange?.stock || 0)));
              const exchangeMaximum = exchange ? Math.min(exchangeStock, EXCHANGE_QUANTITY_LIMIT) : EXCHANGE_QUANTITY_LIMIT;
              const lineDifference = detail.resolution === 'exchange' && exchange ? Number(exchange.price) * exchangeQuantity - Number(item.price) * item.quantity : 0;
              const options = detail.reason === 'Quantity Shortage' ? [['shortage', 'Fulfill Missing Quantity']] : [['same', 'Replace with Same Product'], ['exchange', 'Exchange for Different Product']];
              return <section className="ir-item-detail-card" key={item.originalLineIndex}>
                <div className="ir-item-card-header"><div className="ir-table-product"><ProductThumb item={item} /><div><strong title={productName(item)}>{productName(item)}</strong><span>SKU: {item.sku || '—'} · Price: {currency(item.price)}</span></div></div><div><strong>Requested Qty: {item.quantity}</strong><span>Available for Replacement: {item.remainingReplaceableQuantity}</span></div></div>
                <div className="ir-detail-grid"><label className="ir-field"><span>Replacement Reason <b>*</b></span><select value={detail.reason || ''} onChange={(event) => { const reason = event.target.value; updateDetail(item.originalLineIndex, { reason, resolution: reason === 'Quantity Shortage' ? 'shortage' : detail.resolution === 'shortage' ? 'same' : (detail.resolution || 'same'), exchangeProduct: reason === 'Quantity Shortage' ? '' : detail.exchangeProduct }); }}><option value="">Select reason</option>{REASONS.map((reason) => <option key={reason}>{reason}</option>)}</select></label><label className="ir-field"><span>Requested Resolution <b>*</b></span><select value={detail.resolution || ''} onChange={(event) => updateDetail(item.originalLineIndex, { resolution: event.target.value, exchangeProduct: event.target.value === 'exchange' ? detail.exchangeProduct : '' })}>{options.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label></div>
                {detail.resolution === 'exchange' && <div className="ir-exchange-box">
                  <div className="ir-exchange-heading"><span><RefreshCcw size={18} /></span><strong>Select Exchange Product</strong></div>
                  <div className="ir-exchange-controls"><label className="ir-field ir-exchange-select"><span>Exchange Product</span><select value={detail.exchangeProduct || ''} onChange={(event) => { const picked = catalog.find((product) => product._id === event.target.value); const stock = Math.max(1, Math.floor(Number(picked?.stock || 1))); updateDetail(item.originalLineIndex, { exchangeProduct: event.target.value, exchangeQuantity: Math.min(exchangeQuantity, stock) }); }}><option value="">Choose an active product</option>{catalog.filter((product) => String(product._id) !== String(item.product) && Number(product.stock) >= 1).filter((product) => String(product._id) === String(detail.exchangeProduct) || !catalogSearch || `${product.name} ${product.sku}`.toLowerCase().includes(catalogSearch.toLowerCase())).map((product) => <option value={product._id} key={product._id}>{product.name} ({product.sku}) · {currency(product.price)} · Stock: {product.stock}</option>)}</select></label><label className="ir-field ir-catalog-search"><span>Search Catalog</span><div className="ir-input-icon"><Search size={16} /><input value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} placeholder="Name or SKU" /></div></label></div>
                  <div className="ir-exchange-quantity"><div className="ir-field"><span>Exchange Quantity <b>*</b></span><div className="ir-quantity-control"><button type="button" disabled={exchangeQuantity <= 1} onClick={() => updateDetail(item.originalLineIndex, { exchangeQuantity: exchangeQuantity - 1 })} aria-label={`Decrease exchange quantity for ${productName(item)}`}><Minus size={13} /></button><input type="number" inputMode="numeric" min="1" max={exchangeMaximum} step="1" value={exchangeQuantity} onChange={(event) => { const parsed = Math.floor(Number(event.target.value)); if (!Number.isFinite(parsed)) return; updateDetail(item.originalLineIndex, { exchangeQuantity: Math.max(1, Math.min(parsed, exchangeMaximum)) }); }} aria-label={`Exchange quantity for ${productName(item)}`} /><button type="button" disabled={exchangeQuantity >= exchangeMaximum} onClick={() => updateDetail(item.originalLineIndex, { exchangeQuantity: exchangeQuantity + 1 })} aria-label={`Increase exchange quantity for ${productName(item)}`}><Plus size={13} /></button></div></div><p className="ir-quantity-guidance">{exchange ? `${exchangeStock.toLocaleString()} pc(s) of ${exchange.name} in stock. The customer may take a different number of units than the ${item.quantity} being returned.` : 'Choose an exchange product to set how many units the customer receives.'}</p></div>
                  {exchange && <div className="ir-comparison-grid"><div><span>Original Product Value</span><strong>{currency(item.price * item.quantity)}</strong><small>{item.quantity} pc × {currency(item.price)}</small></div><div><span>Exchange Product Value</span><strong>{currency(exchange.price * exchangeQuantity)}</strong><small>{exchangeQuantity} pc × {currency(exchange.price)}</small></div><div><span>Price Difference</span><strong className={lineDifference < 0 ? 'negative' : lineDifference > 0 ? 'positive' : ''}>{lineDifference > 0 ? '+' : lineDifference < 0 ? '-' : ''}{currency(Math.abs(lineDifference))}</strong><small className={lineDifference < 0 ? 'refund' : lineDifference > 0 ? 'pay' : ''}>{lineDifference > 0 ? 'Customer Pays' : lineDifference < 0 ? 'Amount Due to Customer' : 'No Price Difference'}</small></div><div className="ir-comparison-explainer">{lineDifference > 0 ? `This means the customer will pay ${currency(lineDifference)} to the business.` : lineDifference < 0 ? `This means the business will return ${currency(Math.abs(lineDifference))} to the customer.` : 'No settlement will be created for this line.'}</div></div>}
                </div>}
                <label className="ir-field"><span>Item Remarks {detail.reason === 'Other' ? <b>*</b> : ''}</span><textarea className="owner-notes-field" rows="2" maxLength="300" value={detail.remarks || ''} onChange={(event) => updateDetail(item.originalLineIndex, { remarks: event.target.value })} placeholder="Enter specific details about the issue (e.g. cracked tile, chipped edges, etc.)" /><small className="ir-char-count">{(detail.remarks || '').length}/300</small></label>
              </section>;
            })}</div>
          </>}

          {step === 4 && <>
            <section className="ir-work-card"><SectionHeading icon={FileCheck2} title="4. Verification" subtitle="Confirm the proof of purchase and review important policy details." /></section>
            {workflowState}
            <section className="ir-work-card ir-verification-card">
              <div className="ir-card-title"><div><h3>Proof of Purchase <b>*</b></h3><p>Select how the customer verified their purchase.</p></div></div>
              <div className="ir-verification-options">{[['Original Receipt Presented', ReceiptText, 'Customer provided the official receipt.'], ['Verified Through System Record', FileCheck2, 'Verified using transaction record in the system.']].map(([value, icon, helper]) => <label className={verificationMethod === value ? 'selected' : ''} key={value}><input type="radio" checked={verificationMethod === value} onChange={() => { clearNotice(); setVerificationMethod(value); }} /><span>{createElement(icon, { size: 27 })}</span><div><strong>{value}</strong><small>{helper}</small></div></label>)}</div>
              <div className="ir-upload-section"><div className="ir-upload-title"><strong>Receipt / Document (Optional)</strong><span>Upload a photo or scan of the receipt for reference.</span></div><div className={`ir-upload-zone ${proofAttachment ? 'has-file' : ''}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); selectProofFile(event.dataTransfer.files?.[0]); }}>
                <input id="ir-proof-upload" type="file" accept=".png,.jpg,.jpeg,.pdf" onChange={(event) => { selectProofFile(event.target.files?.[0]); event.target.value = ''; }} />
                {proofAttachment && (proofAttachment.isImage ? <img src={proofAttachment.previewUrl} alt="Receipt preview" /> : <span className="ir-file-preview"><ReceiptText size={29} /></span>)}
                <div className="ir-upload-copy"><Upload size={25} /><span><label htmlFor="ir-proof-upload">Click to upload</label> or drag and drop</span><small>PNG, JPG, or PDF (Max 5MB)</small></div>
                {proofAttachment && <div className="ir-upload-file"><strong>{proofAttachment.name}</strong><span>{fileSizeLabel(proofAttachment.size)}</span><button type="button" onClick={() => setProofAttachment(null)} aria-label="Remove receipt"><X size={17} /></button></div>}
              </div></div>
            </section>
            <section className="ir-policy-check"><div className="ir-card-title"><div><h3>Replacement Policy Check</h3><p>The system will automatically check if the request is within the allowed replacement period.</p></div></div><PolicyPanel policy={workingPolicy} /></section>
            <div className="ir-info-note ir-reminders"><Info size={19} /><div><strong>Important Reminders</strong><ul><li>Standard replacement period is 7 calendar days from the delivery date (when available), otherwise from the transaction date.</li><li>Make sure all details are correct before proceeding.</li></ul></div></div>
          </>}

          {step === 5 && <>
            <section className="ir-work-card"><SectionHeading icon={ReceiptText} title="5. Review & Submit" subtitle="Review all information below. Once submitted, the request will be sent for approval." /></section>
            {workflowState}
            <section className="ir-review-section"><div className="ir-review-title"><ShoppingBag size={18} /><h3>Original Transaction</h3><button type="button" onClick={() => setStep(1)}>Change</button></div><div className="ir-review-facts"><div><span>Transaction ID</span><strong>{selectedSale.transactionNumber}</strong></div><div><span>Transaction Date</span><strong>{dateLabel(selectedSale.createdAt)}</strong></div><div><span>Delivery Date</span><strong>{dateLabel(selectedSale.deliveryDate, '—')}</strong></div><div><span>Customer</span><strong>{selectedSale.customerLabel || 'N/A'}</strong></div><div><span>Total Amount</span><strong>{currency(selectedSale.total)}</strong></div><div><span>Total Items</span><strong>{itemCount(selectedSale)} items</strong></div><div><span>Cashier</span><strong>{selectedSale.processedBy || 'Not recorded'}</strong></div></div></section>
            <section className="ir-review-section"><div className="ir-review-title"><Package size={18} /><h3>Replacement Items ({workingItems.length})</h3><button type="button" onClick={() => setStep(3)}>Change</button></div><div className="ir-table-scroll"><table className="ir-data-table ir-review-table"><thead><tr><th>Product</th><th>Original Qty</th><th>Replacement Qty</th><th>Reason</th><th>Resolution</th><th>Details</th></tr></thead><tbody>{workingItems.map((item) => <tr key={item.originalLineIndex}><td><div className="ir-table-product"><ProductThumb item={item} /><div><strong title={productName(item)}>{productName(item)}</strong><span>SKU: {item.sku}</span></div></div></td><td>{item.quantityPurchased}</td><td>{item.quantity}</td><td>{item.reason}</td><td>{RESOLUTION_LABELS[item.resolution]}</td><td>{item.resolution === 'exchange' ? <><strong>Exchange: {item.exchangeName}</strong><span className={`ir-inline-money ${item.priceDifference < 0 ? 'refund' : item.priceDifference > 0 ? 'pay' : ''}`}>{item.priceDifference > 0 ? 'Customer Pays' : item.priceDifference < 0 ? 'Due to Customer' : 'Equal Value'}: {currency(Math.abs(item.priceDifference))}</span></> : item.remarks || '—'}</td></tr>)}</tbody></table></div></section>
            <section className="ir-review-section"><div className="ir-review-title"><FileCheck2 size={18} /><h3>Purchase Verification</h3><button type="button" onClick={() => setStep(4)}>Change</button></div><div className="ir-review-facts ir-verification-review"><div><span>Verification Method</span><strong>{verificationMethod}</strong></div><div><span>Receipt / Document</span>{proofAttachment ? <a href={proofAttachment.previewUrl} target="_blank" rel="noreferrer"><Paperclip size={16} /><span><strong>{proofAttachment.name}</strong><small>{fileSizeLabel(proofAttachment.size)}</small></span></a> : <strong>—</strong>}</div></div></section>
            <section className="ir-review-section"><div className="ir-review-title"><ShieldCheck size={18} /><h3>Policy Status</h3></div><PolicyPanel policy={workingPolicy} compact /></section>
            <section className="ir-review-section"><div className="ir-review-title"><UserRound size={18} /><h3>Customer Notes</h3><button type="button" onClick={() => document.querySelector('.ir-customer-notes')?.focus()}>Edit</button></div><textarea className="ir-customer-notes owner-notes-field" rows="2" maxLength="500" value={customerNotes} onChange={(event) => setCustomerNotes(event.target.value)} placeholder="Add customer notes (optional)..." /></section>
          </>}
        </main>

        {step < 5 ? <SelectedTransaction sale={selectedSale} items={saleItems.length ? saleItems : undefined} selectedLines={step >= 3 ? detailedItems : undefined} difference={difference} step={step} onChange={step > 1 ? () => setStep(1) : selectedSale ? () => setSelectedSale(null) : undefined} /> : <aside className="ir-review-sidebar"><FinancialSummary items={workingItems} difference={preview?.priceDifference ?? difference} /><section className="ir-guidelines"><h3><ReceiptText size={18} />Replacement Guidelines</h3><ul><li>Standard replacement period is 7 calendar days from delivery date (when available), otherwise from the transaction date.</li><li>This request will be reviewed by an authorized personnel before approval.</li><li>You will be notified once the request has been processed.</li></ul></section></aside>}
      </div>

      <footer className="ir-workflow-footer"><button type="button" className="ir-secondary-button" disabled={busy} onClick={step === 1 ? onClose : goBack}>{step === 1 ? 'Cancel' : 'Back'}</button><ProcessingButton type="button" className={`ir-primary-button ${step === 5 ? 'ir-submit-button' : ''}`} processing={busy} processingLabel={step === 5 ? 'Submitting…' : 'Loading…'} disabled={step === 1 && (!selectedSale || !isEligible(selectedSale))} onClick={goNext}>{step === 5 ? <><Send size={17} />Submit Replacement Request</> : <>Next<ArrowRight size={17} /></>}</ProcessingButton></footer>
    </section>
  </div>;
};

const ActionDialog = ({ action, replacement, onClose, onSaved }) => {
  const [remarks, setRemarks] = useState('');
  const [fulfillmentMethod, setFulfillmentMethod] = useState(replacement.fulfillmentMethod || 'Release Now');
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState(replacement.scheduledDeliveryDate ? businessDate(new Date(replacement.scheduledDeliveryDate)) : businessDate());
  const [deliveryNotes, setDeliveryNotes] = useState(replacement.deliveryNotes || '');
  // The original sale already holds the customer's delivery details, so they
  // are prefilled and stay editable for a different drop-off.
  const [delivery, setDelivery] = useState(() => ({
    deliveryAddress: replacement.deliveryAddress || replacement.originalSale?.customerAddress || '',
    deliveryContactPerson: replacement.deliveryContactPerson || replacement.originalSale?.customerName || '',
    deliveryContactNumber: replacement.deliveryContactNumber || replacement.originalSale?.customerPhone || ''
  }));
  const [returns, setReturns] = useState(() => Object.fromEntries(replacement.items.filter((item) => item.resolution !== 'shortage').map((item) => [item.originalLineIndex, { physicalReturn: false, handling: '', remarks: '' }])));
  const [busy, setBusy] = useState(false);
  const scheduled = isDeliveryScheduled(replacement);
  const scheduling = action === 'schedule';
  // A booked delivery is read-only here, unless it predates the contact fields
  // and still needs them captured before completion.
  const contactComplete = Boolean(replacement.deliveryAddress && replacement.deliveryContactPerson && replacement.deliveryContactNumber);
  const lockedDelivery = scheduled && !scheduling && contactComplete;
  // A delivery that is already on the calendar is never rescheduled from the
  // completion dialog, so completing it can no longer loop back into the
  // scheduling branch below.
  const willSchedule = scheduling || (!scheduled && fulfillmentMethod === 'Delivery' && scheduledDeliveryDate > businessDate());
  const awaitingDelivery = !scheduling && scheduled && deliveryDateKey(replacement) > businessDate();
  const title = action === 'approve' ? 'Approve Replacement Request'
    : action === 'reject' ? 'Reject Replacement Request'
      : scheduling ? 'Reschedule Replacement Delivery' : 'Complete Replacement / Exchange';

  const save = async () => {
    try {
      setBusy(true);
      if (action === 'approve') {
        const result = await replacementAPI.action(replacement._id, 'approve', { approvalRemarks: remarks.trim() });
        notify.success(`${replacement.code} was approved.`);
        return onSaved(result);
      }
      if (action === 'reject') {
        if (!remarks.trim()) return notify.warning('Enter a rejection reason.');
        const result = await replacementAPI.action(replacement._id, 'reject', { rejectionReason: remarks.trim() });
        notify.success(`${replacement.code} was rejected.`);
        return onSaved(result);
      }
      if (fulfillmentMethod === 'Delivery') {
        if (!delivery.deliveryAddress.trim()) return notify.warning('Enter the delivery address.');
        if (!delivery.deliveryContactPerson.trim()) return notify.warning('Enter the contact person for this delivery.');
        if (!delivery.deliveryContactNumber.trim()) return notify.warning('Enter the contact number for this delivery.');
      }
      const deliveryFields = fulfillmentMethod === 'Delivery' ? {
        deliveryAddress: delivery.deliveryAddress.trim(),
        deliveryContactPerson: delivery.deliveryContactPerson.trim(),
        deliveryContactNumber: delivery.deliveryContactNumber.trim()
      } : {};
      if (willSchedule) {
        const result = await replacementAPI.action(replacement._id, 'schedule', { fulfillmentMethod, scheduledDeliveryDate, deliveryNotes: deliveryNotes.trim(), ...deliveryFields });
        notify.success(`Delivery for ${replacement.code} is scheduled for ${dateLabel(result.scheduledDeliveryDate)}. Complete the replacement once it has been delivered.`);
        return onSaved(result);
      }
      if (awaitingDelivery) {
        return notify.warning(`This delivery is scheduled for ${dateLabel(replacement.scheduledDeliveryDate)}. Complete the replacement on or after that date, or reschedule it.`);
      }
      for (const item of replacement.items.filter((line) => line.resolution !== 'shortage')) {
        const entry = returns[item.originalLineIndex];
        if (!entry) return notify.warning(`Confirm returned-item handling for ${productName(item)}.`);
        if (entry.physicalReturn && !entry.handling) return notify.warning(`Choose returned-item handling for ${productName(item)}.`);
        if (entry.physicalReturn && entry.handling === 'Other' && !entry.remarks.trim()) return notify.warning(`Explain the returned-item handling for ${productName(item)}.`);
      }
      const result = await replacementAPI.action(replacement._id, 'complete', {
        fulfillmentMethod,
        ...(fulfillmentMethod === 'Delivery' ? { scheduledDeliveryDate } : {}),
        deliveryNotes: deliveryNotes.trim(),
        ...deliveryFields,
        ...(replacement.priceDifference ? { settlementMethod: 'Cash' } : {}),
        returns: Object.entries(returns).map(([originalLineIndex, entry]) => ({ originalLineIndex: Number(originalLineIndex), physicalReturn: entry.physicalReturn, ...(entry.physicalReturn ? { handling: entry.handling, remarks: entry.remarks.trim() } : {}) }))
      });
      notify.success(result.code ? `${result.code} was completed. Inventory${replacement.priceDifference ? ' and Payments & Cash were' : ' was'} updated automatically.` : 'Replacement completed.');
      return onSaved(result);
    } catch (error) {
      notify.error(error.response?.data?.message || `Unable to ${action} this replacement.`);
    } finally { setBusy(false); }
  };

  return <div className="ir-action-backdrop" onMouseDown={onClose}><section className="ir-action-dialog" onMouseDown={(event) => event.stopPropagation()}><header><div><h2>{title}</h2><p>{replacement.code} · {replacement.originalSale?.transactionNumber}</p></div><button type="button" onClick={onClose}><X size={19} /></button></header><div className="ir-action-body">
    {action === 'approve' && <><div className="ir-decision-summary">{replacement.items.map((item) => <div key={item.originalLineIndex}><ProductThumb item={item} /><div><strong>{productName(item)} · Qty: {item.quantity}</strong><span>{item.reason} · {RESOLUTION_LABELS[item.resolution]}</span><small>{replacement.verificationMethod} · {replacement.policy?.status}</small></div></div>)}</div>{replacement.priceDifference !== 0 && <FinancialSummary items={replacement.items} difference={replacement.priceDifference} compact />}<label className="ir-field"><span>Approval Remarks <small>(optional)</small></span><textarea className="owner-notes-field" rows="3" maxLength="500" value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Add remarks for the approval record..." /></label></>}
    {action === 'reject' && <label className="ir-field"><span>Rejection Reason <b>*</b></span><textarea rows="4" maxLength="500" value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Explain why this request is being rejected..." /></label>}
    {(action === 'complete' || scheduling) && <>{!scheduling && <div className="ir-completion-lines">{replacement.items.map((item) => <section key={item.originalLineIndex}>
      <div className="ir-table-product"><ProductThumb item={item} /><div><strong title={productName(item)}>{productName(item)}</strong><span>{RESOLUTION_LABELS[item.resolution]} · Qty: {item.quantity}</span></div></div>
      {item.resolution === 'same' && <div className="ir-exchange-release"><span>Replacement Product</span><strong>{productName(item)} · Qty: {item.quantity}</strong><small>Stock available: {item.currentStock}</small></div>}
      {item.resolution === 'exchange' && <div className="ir-exchange-release"><span>Exchange Product</span><strong>{item.exchangeName} · Qty: {item.exchangeQuantity}</strong><small>Stock available: {item.exchangeStock} · Settlement: {replacement.settlementStatus}</small></div>}
      {item.resolution === 'shortage' ? <div className="ir-shortage-release"><span>Missing Quantity</span><strong>{item.quantity}</strong><span>Quantity Released</span><strong>{item.quantity}</strong></div> : <div className="ir-return-question"><label><input type="checkbox" checked={returns[item.originalLineIndex]?.physicalReturn || false} onChange={(event) => setReturns((current) => ({ ...current, [item.originalLineIndex]: { ...current[item.originalLineIndex], physicalReturn: event.target.checked, handling: '', remarks: '' } }))} />A physical item is being returned</label>{returns[item.originalLineIndex]?.physicalReturn && <><label className="ir-field"><span>What should happen to the returned item?</span><select value={returns[item.originalLineIndex]?.handling || ''} onChange={(event) => setReturns((current) => ({ ...current, [item.originalLineIndex]: { ...current[item.originalLineIndex], handling: event.target.value } }))}><option value="">Select handling</option>{RETURN_HANDLING.map((option) => <option key={option}>{option}</option>)}</select></label>{returns[item.originalLineIndex]?.handling === 'Other' && <label className="ir-field"><span>Handling Remarks <b>*</b></span><textarea className="owner-notes-field" rows="2" value={returns[item.originalLineIndex]?.remarks || ''} onChange={(event) => setReturns((current) => ({ ...current, [item.originalLineIndex]: { ...current[item.originalLineIndex], remarks: event.target.value } }))} /></label>}</>}</div>}
    </section>)}</div>}
      <div className="ir-fulfillment-block"><h3><Truck size={18} />Fulfillment</h3>{!scheduling && <div className="ir-segmented">{['Release Now', 'Customer Pickup', 'Delivery'].map((method) => <button type="button" className={fulfillmentMethod === method ? 'active' : ''} disabled={scheduled} onClick={() => setFulfillmentMethod(method)} key={method}>{method}</button>)}</div>}
      {lockedDelivery
        ? <div className="ir-delivery-summary"><dl><div><dt>Fulfillment Method</dt><dd>Delivery</dd></div><div><dt>Scheduled Delivery Date</dt><dd>{dateLabel(replacement.scheduledDeliveryDate)}</dd></div><div><dt>Delivery Status</dt><dd><span className={`ir-delivery-chip ${deliveryStatus(replacement).toLowerCase().replaceAll(' ', '-')}`}>{deliveryStatus(replacement)}</span></dd></div><div><dt>Contact Person</dt><dd>{replacement.deliveryContactPerson || 'Not recorded'}</dd></div><div><dt>Contact Number</dt><dd>{replacement.deliveryContactNumber || 'Not recorded'}</dd></div><div className="wide"><dt>Delivery Address</dt><dd>{replacement.deliveryAddress || 'Not recorded'}</dd></div>{replacement.deliveryNotes && <div className="wide"><dt>Delivery Notes</dt><dd>{replacement.deliveryNotes}</dd></div>}</dl><p>{awaitingDelivery ? `This delivery is already scheduled. Complete the replacement on or after ${dateLabel(replacement.scheduledDeliveryDate)}, or use Reschedule Delivery to move it.` : 'The scheduled delivery date has arrived. Completing now releases the stock and records any settlement.'}</p></div>
        : fulfillmentMethod === 'Delivery' && <div className="ir-delivery-fields">
        <label className="ir-field"><span>Scheduled Replacement Delivery Date <b>*</b></span><input type="date" min={businessDate()} value={scheduledDeliveryDate} onChange={(event) => setScheduledDeliveryDate(event.target.value)} /></label>
        <label className="ir-field"><span>Contact Person <b>*</b></span><input value={delivery.deliveryContactPerson} maxLength="120" onChange={(event) => setDelivery((current) => ({ ...current, deliveryContactPerson: event.target.value }))} placeholder="Who will receive the delivery" /></label>
        <label className="ir-field"><span>Contact Number <b>*</b></span><input value={delivery.deliveryContactNumber} maxLength="30" inputMode="tel" onChange={(event) => setDelivery((current) => ({ ...current, deliveryContactNumber: event.target.value }))} placeholder="e.g. 0917 000 0000" /></label>
        <label className="ir-field wide"><span>Delivery Address <b>*</b></span><input value={delivery.deliveryAddress} maxLength="300" onChange={(event) => setDelivery((current) => ({ ...current, deliveryAddress: event.target.value }))} placeholder="House/Unit, Street, Barangay, City" /></label>
        <label className="ir-field wide"><span>Delivery Notes</span><textarea className="owner-notes-field" rows="2" value={deliveryNotes} maxLength="500" onChange={(event) => setDeliveryNotes(event.target.value)} placeholder="Optional delivery instructions" /></label>
      </div>}</div>
      {!scheduling && replacement.priceDifference !== 0 && <div className="ir-settlement-confirm"><CircleDollarSign size={20} /><div><strong>{replacement.priceDifference > 0 ? `Collect ${currency(replacement.priceDifference)} from the customer` : `Return ${currency(Math.abs(replacement.priceDifference))} to the customer`}</strong><span>Method: Cash. Completion automatically creates one {replacement.priceDifference > 0 ? 'Exchange Payment' : 'Exchange Refund'} in Payments &amp; Cash. Do not use Adjust Cash.</span></div></div>}</>}
  </div><footer><button type="button" className="ir-secondary-button" onClick={onClose}>Cancel</button><button type="button" className={`ir-primary-button ${action === 'reject' ? 'danger' : ''}`} disabled={busy || awaitingDelivery} title={awaitingDelivery ? `Available on ${dateLabel(replacement.scheduledDeliveryDate)}` : ''} onClick={save}>{busy ? 'Please wait...' : action === 'approve' ? 'Approve Request' : action === 'reject' ? 'Reject Request' : scheduling ? 'Reschedule Delivery' : willSchedule ? 'Schedule Delivery' : 'Complete Replacement'}</button></footer></section></div>;
};

// The receipt only presents the settlement the completion already recorded. It
// never calls the API, so printing and reprinting cannot duplicate inventory,
// payments, cash ledger entries, or sales. The line and settlement derivation
// is shared with the Transactions exchange view.
export const ReplacementReceipt = ({ replacement, onClose }) => {
  const receiptBodyRef = useRef(null);
  const { original, replacementItems, originalValue, replacementValue } = useMemo(() => exchangeReceiptLines(replacement), [replacement]);
  const { difference, direction, amount: settlementAmount, settlementLabel } = exchangeSettlement(replacement);

  const printReceipt = () => {
    if (!receiptBodyRef.current) return;
    const printWindow = window.open('', '_blank', 'width=380,height=700');
    if (!printWindow) {
      notify.error('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><title>Replacement Receipt</title><style>
      @page{size:58mm auto;margin:0}
      *{margin:0;padding:0;box-sizing:border-box}
      html,body{width:58mm;margin:0;background:#fff}
      body{font-family:Consolas,'Courier New',monospace;width:46mm;margin:0 auto;padding:2mm 0 10mm;color:#000!important;font-size:10.5px;font-weight:600;line-height:1.32;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-rendering:geometricPrecision;-webkit-text-stroke:.08px #000}
      .ir-receipt-body,.ir-receipt-body *{color:#000!important;text-shadow:none!important}
      .ir-receipt-brand,.ir-receipt-meta,.ir-receipt-footer-note{text-align:center}
      .ir-receipt-brand strong{font-size:12.5px;line-height:1.2}
      .ir-receipt-brand strong,.ir-receipt-brand span,.ir-receipt-meta strong,.ir-receipt-meta span,.ir-receipt-footer-note strong,.ir-receipt-footer-note span{display:block;font-weight:700;overflow-wrap:anywhere}
      .ir-receipt-divider{border-top:1px dashed #000;margin:7px 0}
      .ir-receipt-section-heading{margin:8px 0 4px;font-size:10.5px;font-weight:900!important;text-transform:uppercase}
      .ir-receipt-lines,.ir-receipt-totals{display:flex;flex-direction:column;gap:5px}
      .ir-receipt-line{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:2px;border-bottom:1px dashed #777;padding-bottom:5px;break-inside:avoid}
      .ir-receipt-line > div{min-width:0}
      .ir-receipt-line span{display:block;font-size:10px;font-weight:500!important;overflow-wrap:anywhere}
      .ir-receipt-line > div strong{display:block;font-size:10.5px;font-weight:700!important;overflow-wrap:anywhere}
      .ir-receipt-line > strong{font-size:10.5px;font-weight:700!important;text-align:right;white-space:nowrap}
      .ir-receipt-row{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:2px;margin:3px 0}
      .ir-receipt-row > span{min-width:0;overflow-wrap:anywhere}
      .ir-receipt-row > strong{text-align:right;overflow-wrap:anywhere;max-width:22mm}
      .ir-receipt-settlement-heading{margin:8px 0 4px;font-size:10.5px;font-weight:900!important;text-transform:uppercase;overflow-wrap:anywhere}
      .ir-receipt-amount{font-size:11.5px;font-weight:800}
    </style></head><body>${sanitizePrintableHtml(receiptBodyRef.current.innerHTML)}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
  };

  return <div className="ir-receipt-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ir-receipt-modal" role="dialog" aria-modal="true" aria-labelledby="ir-receipt-title" onMouseDown={(event) => event.stopPropagation()}>
      <header className="ir-receipt-header">
        <div className="ir-receipt-title-group"><span className="ir-receipt-icon"><RefreshCcw size={20} /></span><h2 id="ir-receipt-title">Replacement Receipt</h2></div>
        <button type="button" className="ir-receipt-close" onClick={onClose} aria-label="Close replacement receipt"><X size={20} /></button>
      </header>
      <div className="ir-receipt-body" ref={receiptBodyRef}>
        <div className="ir-receipt-brand"><strong>David&apos;s Home Finishing Center</strong><span>Official Replacement Receipt</span></div>
        <div className="ir-receipt-divider" />
        <div className="ir-receipt-meta"><strong>{replacement.code}</strong><span>{receiptDateTimeLabel(replacement.completedAt || replacement.updatedAt)}</span></div>
        <div className="ir-receipt-divider" />
        <div className="ir-receipt-row"><span>Original Transaction No.</span><strong>{replacement.originalSale?.transactionNumber || 'Not recorded'}</strong></div>
        <div className="ir-receipt-section-heading">Original Item(s)</div>
        <div className="ir-receipt-lines">{original.map((line) => <div className="ir-receipt-line" key={line.key}>
          <div><strong>{line.name}</strong><span>{line.quantity} × {currency(line.price)}</span></div><strong>{currency(line.total)}</strong>
        </div>)}</div>
        <div className="ir-receipt-section-heading">Replacement Item(s)</div>
        <div className="ir-receipt-lines">{replacementItems.map((line) => <div className="ir-receipt-line" key={line.key}>
          <div><strong>{line.name}</strong><span>{line.quantity} × {currency(line.price)}</span></div><strong>{currency(line.total)}</strong>
        </div>)}</div>
        <div className="ir-receipt-totals">
          <div className="ir-receipt-row"><span>Original Item Value</span><strong>{currency(originalValue)}</strong></div>
          <div className="ir-receipt-row"><span>Replacement Item Value</span><strong>{currency(replacementValue)}</strong></div>
          <div className="ir-receipt-row"><span>Price Difference</span><strong>{currency(Math.abs(difference))}</strong></div>
        </div>
        <div className={`ir-receipt-settlement-heading ${direction || 'equal'}`}>{settlementLabel}</div>
        <div className="ir-receipt-row ir-receipt-amount"><span>{direction ? (direction === 'refund' ? 'Amount Returned' : 'Amount Paid') : 'Amount'}</span><strong>{direction ? currency(settlementAmount) : currency(0)}</strong></div>
        <div className="ir-receipt-divider" />
        <div className="ir-receipt-footer-note"><strong>Thank you for your continued trust!</strong><span>This serves as your official replacement receipt.</span></div>
      </div>
      <footer className="ir-receipt-footer"><button type="button" className="ir-receipt-print" onClick={printReceipt}><Printer size={17} />Print Receipt</button></footer>
    </section>
  </div>;
};

// The internal counterpart to the customer receipt. Every value is read from
// the persisted record so the report, Payments & Cash, and the receipt cannot
// disagree, and each section renders only when that scenario applies.
const activityEntry = (replacement, action) => (replacement.activity || []).find((entry) => entry.action === action);

export const ReplacementReport = ({ replacement, onClose }) => {
  const reportBodyRef = useRef(null);
  const sale = replacement.originalSale || {};
  const items = replacement.items || [];
  const exchangeLines = items.filter((item) => item.resolution === 'exchange');
  const returnedLines = items.filter((item) => item.physicalReturn && item.resolution !== 'shortage');
  const difference = Number(replacement.priceDifference || 0);
  const settlement = replacement.settlementRecord;
  const originalValue = items.reduce((total, item) => total + Number(item.price || 0) * Number(item.quantity || 0), 0);
  const replacementValue = items.reduce((total, item) => {
    const exchanged = item.resolution === 'exchange';
    return total + Number((exchanged ? item.exchangePrice : item.price) || 0) * Number((exchanged ? item.exchangeQuantity : item.quantity) || item.quantity || 0);
  }, 0);
  const approval = activityEntry(replacement, 'Approved');
  const rejection = activityEntry(replacement, 'Rejected');
  const scheduledEntry = activityEntry(replacement, 'Fulfillment scheduled');
  const completedEntry = activityEntry(replacement, 'Replacement completed');
  const scheduled = isDeliveryScheduled(replacement);

  const printReport = () => {
    if (!reportBodyRef.current) return;
    const printWindow = window.open('', '_blank', 'width=900,height=1000');
    if (!printWindow) {
      notify.error('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><title>${replacement.code} Replacement Report</title><style>
      @page{size:A4 portrait;margin:14mm}*{box-sizing:border-box}body{margin:0;font:11px/1.45 Arial,Helvetica,sans-serif;color:#10233d}
      .ir-report-title{text-align:center;margin-bottom:14px}.ir-report-title strong{display:block;font-size:16px}.ir-report-title span{display:block;font-size:11px}
      .ir-report-section{margin-top:14px;page-break-inside:avoid}
      .ir-report-section > h4{margin:0 0 6px;padding-bottom:3px;border-bottom:1px solid #10233d;font-size:11px;text-transform:uppercase;letter-spacing:.05em}
      .ir-report-facts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 14px}
      .ir-report-facts > div{display:block}.ir-report-facts dt,.ir-report-facts span{display:block;font-size:9px;color:#4a5c73}.ir-report-facts dd,.ir-report-facts strong{display:block;margin:0;font-size:11px;font-weight:700}
      .ir-report-facts .wide{grid-column:1 / -1}
      .ir-report-line{margin-top:6px;padding:6px 8px;border:1px solid #b9c6d6}
      .ir-report-line-head{display:flex;justify-content:space-between;gap:10px;font-weight:700;margin-bottom:4px}
      .ir-report-chip{display:inline-block;padding:1px 6px;border:1px solid #10233d;font-size:9px}
      .ir-report-money{display:grid;grid-template-columns:1fr auto;gap:4px}
      .ir-report-money > span:nth-child(even){text-align:right;font-weight:700}
      .ir-report-money .net{border-top:1px solid #10233d;padding-top:4px;font-weight:800}
      .ir-report-footer{display:none}
    </style></head><body>${sanitizePrintableHtml(reportBodyRef.current.innerHTML)}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
  };

  return <div className="ir-report-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ir-report-modal" role="dialog" aria-modal="true" aria-labelledby="ir-report-title" onMouseDown={(event) => event.stopPropagation()}>
      <header className="ir-report-header">
        <div className="ir-report-header-copy"><span className="ir-report-icon"><FileText size={20} /></span><div><h2 id="ir-report-title">Replacement Report</h2><p>{replacement.code} · Internal business document</p></div></div>
        <button type="button" className="ir-report-close" onClick={onClose} aria-label="Close replacement report"><X size={20} /></button>
      </header>
      <div className="ir-report-body" ref={reportBodyRef}>
        <div className="ir-report-title"><strong>David&apos;s Home Finishing Center</strong><span>Item Replacement Report — Internal Use Only</span></div>

        <section className="ir-report-section"><h4>Request Summary</h4><dl className="ir-report-facts">
          <div><dt>Replacement ID</dt><dd>{replacement.code}</dd></div>
          <div><dt>Original Transaction ID</dt><dd>{sale.transactionNumber || 'Not recorded'}</dd></div>
          <div><dt>Status</dt><dd>{replacement.status}</dd></div>
          <div><dt>Issue Reported</dt><dd>{dateLabel(replacement.issueReportedDate)}</dd></div>
          <div><dt>Request Date</dt><dd>{dateTimeLabel(replacement.createdAt)}</dd></div>
          {replacement.approvedAt && <div><dt>Approval Date</dt><dd>{dateTimeLabel(replacement.approvedAt)}</dd></div>}
          {replacement.completedAt && <div><dt>Completion Date</dt><dd>{dateTimeLabel(replacement.completedAt)}</dd></div>}
          {scheduled && <div><dt>Scheduled Delivery Date</dt><dd>{dateLabel(replacement.scheduledDeliveryDate)}</dd></div>}
        </dl></section>

        <section className="ir-report-section"><h4>Affected Items ({items.length})</h4>{items.map((item) => {
          const exchanged = item.resolution === 'exchange';
          const lineDifference = Number(item.priceDifference || 0);
          return <div className="ir-report-line" key={item.originalLineIndex}>
            <div className="ir-report-line-head"><span>{productName(item)}</span><span className="ir-report-chip">{RESOLUTION_LABELS[item.resolution]}</span></div>
            <dl className="ir-report-facts">
              <div><dt>SKU</dt><dd>{item.sku || '—'}</dd></div>
              <div><dt>Quantity Purchased</dt><dd>{item.quantityPurchased ?? '—'}</dd></div>
              <div><dt>Replacement Quantity</dt><dd>{item.quantity}</dd></div>
              <div><dt>Original Unit Price</dt><dd>{currency(item.price)}</dd></div>
              <div><dt>Original Eligible Value</dt><dd>{currency(Number(item.price || 0) * Number(item.quantity || 0))}</dd></div>
              <div><dt>Replacement Reason</dt><dd>{item.reason}</dd></div>
              {exchanged && <><div><dt>Exchange Product</dt><dd>{item.exchangeName} ({item.exchangeSku || '—'})</dd></div>
                <div><dt>Exchange Quantity</dt><dd>{item.exchangeQuantity}</dd></div>
                <div><dt>Exchange Unit Price</dt><dd>{currency(item.exchangePrice)}</dd></div>
                <div><dt>Exchange Value</dt><dd>{currency(Number(item.exchangePrice || 0) * Number(item.exchangeQuantity || 0))}</dd></div>
                <div><dt>Line Difference</dt><dd>{lineDifference === 0 ? 'No difference' : `${lineDifference > 0 ? 'Customer pays' : 'Due to customer'} ${currency(Math.abs(lineDifference))}`}</dd></div></>}
              {item.physicalReturn && item.resolution !== 'shortage' && <div><dt>Returned Item Handling</dt><dd>{item.returnHandling || 'Not recorded'}</dd></div>}
              {item.remarks && <div className="wide"><dt>Item Remarks</dt><dd>{item.remarks}</dd></div>}
              {item.returnRemarks && <div className="wide"><dt>Return Handling Remarks</dt><dd>{item.returnRemarks}</dd></div>}
            </dl>
          </div>;
        })}</section>

        {exchangeLines.length > 0 && <section className="ir-report-section"><h4>Financial Settlement</h4><div className="ir-report-money">
          <span>Original Eligible Value</span><span>{currency(originalValue)}</span>
          <span>Replacement Value</span><span>{currency(replacementValue)}</span>
          <span className="net">{difference > 0 ? 'Final Net Difference — Customer Pays' : difference < 0 ? 'Final Net Difference — Amount Due to Customer' : 'Final Net Difference'}</span><span className="net">{difference === 0 ? 'No price difference' : currency(Math.abs(difference))}</span>
        </div><dl className="ir-report-facts">
          <div><dt>Settlement Status</dt><dd>{replacement.settlementStatus}</dd></div>
          {settlement && <><div><dt>Settlement Activity</dt><dd>{settlement.activity}</dd></div>
            <div><dt>Settlement Amount</dt><dd>{currency(settlement.amount)}</dd></div>
            <div><dt>Payment Method</dt><dd>{settlement.paymentMethod}</dd></div>
            <div><dt>Processed At</dt><dd>{dateTimeLabel(settlement.processedAt)}</dd></div>
            <div><dt>Settlement Reference</dt><dd>{settlement.replacementCode || replacement.code}</dd></div></>}
        </dl></section>}

        <section className="ir-report-section"><h4>Proof of Purchase</h4><dl className="ir-report-facts">
          <div><dt>Status</dt><dd>{replacement.purchaseVerified ? 'Verified' : 'Not verified'}</dd></div>
          <div><dt>Verification Method</dt><dd>{replacement.verificationMethod}</dd></div>
        </dl></section>

        <section className="ir-report-section"><h4>Policy &amp; Eligibility</h4><dl className="ir-report-facts">
          <div><dt>Replacement Period</dt><dd>{replacement.policy?.replacementWindowDays || 7} calendar days</dd></div>
          <div><dt>Reference Date</dt><dd>{replacement.policy?.basedOn || 'Original Transaction Date'}{replacement.policy?.replacementStartDate ? ` · ${dateLabel(replacement.policy.replacementStartDate)}` : ''}</dd></div>
          <div><dt>Days Elapsed</dt><dd>{replacement.policy?.daysElapsed == null ? 'Not available' : `${replacement.policy.daysElapsed} day(s)`}</dd></div>
          <div className="wide"><dt>Eligibility</dt><dd>{replacement.policy?.status}</dd></div>
        </dl></section>

        {replacement.status === 'Rejected'
          ? <section className="ir-report-section"><h4>Rejection</h4><dl className="ir-report-facts">
            <div><dt>Rejected By</dt><dd>{rejection?.actor || 'Not recorded'}</dd></div>
            <div><dt>Rejected At</dt><dd>{dateTimeLabel(rejection?.at)}</dd></div>
            <div className="wide"><dt>Rejection Reason</dt><dd>{replacement.rejectionReason || 'Not recorded'}</dd></div>
          </dl></section>
          : replacement.approvedAt && <section className="ir-report-section"><h4>Approval</h4><dl className="ir-report-facts">
            <div><dt>Approved By</dt><dd>{approval?.actor || 'Not recorded'}</dd></div>
            <div><dt>Approved At</dt><dd>{dateTimeLabel(replacement.approvedAt)}</dd></div>
            {replacement.approvalRemarks && <div className="wide"><dt>Approval Remarks</dt><dd>{replacement.approvalRemarks}</dd></div>}
          </dl></section>}

        {replacement.fulfillmentMethod && (replacement.status === 'Completed' || scheduled) && <section className="ir-report-section"><h4>Fulfillment</h4><dl className="ir-report-facts">
          <div><dt>Fulfillment Method</dt><dd>{replacement.fulfillmentMethod}</dd></div>
          {scheduled && <><div><dt>Scheduled Delivery Date</dt><dd>{dateLabel(replacement.scheduledDeliveryDate)}</dd></div>
            <div><dt>Delivery Status</dt><dd>{deliveryStatus(replacement)}</dd></div>
            <div><dt>Scheduled At</dt><dd>{dateTimeLabel(scheduledEntry?.at)}</dd></div>
            <div><dt>Contact Person</dt><dd>{replacement.deliveryContactPerson || 'Not recorded'}</dd></div>
            <div><dt>Contact Number</dt><dd>{replacement.deliveryContactNumber || 'Not recorded'}</dd></div>
            <div className="wide"><dt>Delivery Address</dt><dd>{replacement.deliveryAddress || 'Not recorded'}</dd></div>
            {replacement.deliveryNotes && <div className="wide"><dt>Delivery Notes</dt><dd>{replacement.deliveryNotes}</dd></div>}</>}
          {replacement.status === 'Completed' && <div><dt>{replacement.fulfillmentMethod === 'Delivery' ? 'Delivered / Fulfilled At' : replacement.fulfillmentMethod === 'Customer Pickup' ? 'Pickup Completed At' : 'Released At'}</dt><dd>{dateTimeLabel(replacement.completedAt)}</dd></div>}
          {replacement.status === 'Completed' && <div><dt>Completed By</dt><dd>{completedEntry?.actor || 'Not recorded'}</dd></div>}
        </dl></section>}

        {returnedLines.length > 0 && <section className="ir-report-section"><h4>Returned Item Handling</h4><dl className="ir-report-facts">
          {returnedLines.map((item) => <div className="wide" key={item.originalLineIndex}><dt>{productName(item)} · Qty {item.quantity}</dt><dd>{item.returnHandling || 'Not recorded'}{item.returnRemarks ? ` — ${item.returnRemarks}` : ''}</dd></div>)}
        </dl></section>}

        {replacement.customerNotes && <section className="ir-report-section"><h4>Customer Notes</h4><dl className="ir-report-facts"><div className="wide"><dd>{replacement.customerNotes}</dd></div></dl></section>}
      </div>
      <footer className="ir-report-footer"><button type="button" className="ir-secondary-button" onClick={onClose}>Close</button><button type="button" className="ir-primary-button" onClick={printReport}><Printer size={17} />Print Report</button></footer>
    </section>
  </div>;
};

export const ReplacementDetails = ({ replacement, onClose, onChanged }) => {
  const [action, setAction] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const sale = replacement.originalSale || {};
  return <div className="ir-workflow-backdrop" onMouseDown={onClose}><section className="ir-details-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
    <header className="ir-details-header"><div><div className="ir-details-title-row"><h1>{replacement.code}</h1><StatusBadge status={replacement.status === 'Pending' ? 'Pending Approval' : replacement.status} /></div><p>Item replacement for {sale.transactionNumber}</p></div><button type="button" className="ir-icon-button" onClick={onClose}><X size={22} /></button></header>
    <div className="ir-details-body"><main>
      <section className="ir-review-section"><div className="ir-review-title"><ShoppingBag size={18} /><h3>Original Transaction</h3></div><div className="ir-review-facts"><div><span>Transaction ID</span><strong>{sale.transactionNumber}</strong></div><div><span>Transaction Date</span><strong>{dateLabel(sale.createdAt)}</strong></div><div><span>Delivery Date</span><strong>{dateLabel(sale.deliveryDate, '—')}</strong></div><div><span>Customer</span><strong>{sale.customerLabel || 'N/A'}</strong></div><div><span>Total Amount</span><strong>{currency(sale.total)}</strong></div><div><span>Cashier</span><strong>{sale.processedBy || 'Not recorded'}</strong></div></div></section>
      <section className="ir-review-section"><div className="ir-review-title"><Package size={18} /><h3>Affected Items ({replacement.items.length})</h3></div><div className="ir-pending-items">{replacement.items.map((item) => <article key={item.originalLineIndex}><div className="ir-table-product"><ProductThumb item={item} /><div><strong title={productName(item)}>{productName(item)}</strong><span>SKU: {item.sku} · Qty: {item.quantity}</span></div></div><div className="ir-pending-grid"><div><span>Reason</span><strong>{item.reason}</strong></div><div><span>Resolution</span><strong>{RESOLUTION_LABELS[item.resolution]}</strong></div>{item.resolution === 'exchange' && <div><span>Exchange Product</span><strong>{item.exchangeName} · {currency(item.exchangePrice)}</strong></div>}<div><span>Eligibility</span><strong className="ir-success-text">{replacement.policy?.status}</strong></div>{item.remarks && <div className="wide"><span>Item Remarks</span><strong>{item.remarks}</strong></div>}</div></article>)}</div></section>
      {replacement.customerNotes && <section className="ir-review-section"><div className="ir-review-title"><UserRound size={18} /><h3>Customer Notes</h3></div><p className="ir-note-copy">{replacement.customerNotes}</p></section>}
      {replacement.status === 'Rejected' && <section className="ir-review-section"><div className="ir-review-title"><AlertCircle size={18} /><h3>Rejection Reason</h3></div><p className="ir-note-copy">{replacement.rejectionReason}</p></section>}
    </main><aside className="ir-details-side"><section className="ir-side-panel"><h3><FileCheck2 size={18} />Purchase Verification</h3><div className="ir-verification-result"><CheckCircle2 size={22} /><div><strong>Verified</strong><span>{replacement.verificationMethod}</span></div></div><dl className="ir-summary-list"><div><dt>Reported</dt><dd>{dateLabel(replacement.issueReportedDate)}</dd></div><div><dt>Requested</dt><dd>{dateTimeLabel(replacement.createdAt)}</dd></div></dl></section><PolicyPanel policy={replacement.policy} compact />{replacement.priceDifference !== 0 && <FinancialSummary items={replacement.items} difference={replacement.priceDifference} compact />}{isDeliveryScheduled(replacement) && <section className="ir-side-panel"><h3><Truck size={18} />Fulfillment</h3><dl className="ir-summary-list"><div><dt>Method</dt><dd>Delivery</dd></div><div><dt>Scheduled Delivery Date</dt><dd>{dateLabel(replacement.scheduledDeliveryDate)}</dd></div><div><dt>Delivery Status</dt><dd><span className={`ir-delivery-chip ${deliveryStatus(replacement).toLowerCase().replaceAll(' ', '-')}`}>{deliveryStatus(replacement)}</span></dd></div><div><dt>Contact Person</dt><dd>{replacement.deliveryContactPerson || 'Not recorded'}</dd></div><div><dt>Contact Number</dt><dd>{replacement.deliveryContactNumber || 'Not recorded'}</dd></div><div><dt>Address</dt><dd>{replacement.deliveryAddress || 'Not recorded'}</dd></div>{replacement.deliveryNotes && <div><dt>Notes</dt><dd>{replacement.deliveryNotes}</dd></div>}</dl></section>}{replacement.fulfillmentMethod && replacement.fulfillmentMethod !== 'Delivery' && replacement.status === 'Completed' && <section className="ir-side-panel"><h3><Truck size={18} />Fulfillment</h3><dl className="ir-summary-list"><div><dt>Method</dt><dd>{replacement.fulfillmentMethod}</dd></div><div><dt>{replacement.fulfillmentMethod === 'Customer Pickup' ? 'Pickup Completed' : 'Released'}</dt><dd>{dateTimeLabel(replacement.completedAt)}</dd></div></dl></section>}{replacement.status === 'Completed' && replacement.settlementRecord && <section className="ir-side-panel"><h3><CircleDollarSign size={18} />Settlement Recorded</h3><dl className="ir-summary-list"><div><dt>Activity</dt><dd>{replacement.settlementRecord.activity}</dd></div><div><dt>Amount</dt><dd>{currency(replacement.settlementRecord.amount)}</dd></div><div><dt>Method</dt><dd>{replacement.settlementRecord.paymentMethod}</dd></div><div><dt>Processed</dt><dd>{dateTimeLabel(replacement.settlementRecord.processedAt)}</dd></div></dl></section>}</aside></div>
    <footer className="ir-details-footer"><button type="button" className="ir-secondary-button" onClick={onClose}>Close</button><button type="button" className="ir-secondary-button" onClick={() => setReportOpen(true)}><FileText size={17} />Replacement Report</button>{replacement.status === 'Pending' && <><button type="button" className="ir-secondary-button danger-text" onClick={() => setAction('reject')}>Reject</button><button type="button" className="ir-primary-button" onClick={() => setAction('approve')}><CheckCircle2 size={17} />Approve</button></>}{replacement.status === 'Approved' && <>{isDeliveryScheduled(replacement) && <button type="button" className="ir-secondary-button" onClick={() => setAction('schedule')}><CalendarDays size={17} />Reschedule Delivery</button>}<button type="button" className="ir-primary-button" onClick={() => setAction('complete')}><RefreshCcw size={17} />Complete Replacement</button></>}{replacement.status === 'Completed' && <button type="button" className="ir-primary-button" onClick={() => setReceipt(replacement)}><Printer size={17} />Print Replacement Receipt</button>}</footer>
    {action && <ActionDialog action={action} replacement={replacement} onClose={() => setAction('')} onSaved={(updated) => {
      setAction('');
      onChanged(updated);
      // Completion is the only action that finishes the replacement, so the
      // customer receipt opens straight away instead of waiting for the
      // employee to reopen the record.
      if (updated?.status === 'Completed') setReceipt(updated);
    }} />}
    {receipt && <ReplacementReceipt replacement={receipt} onClose={() => setReceipt(null)} />}
    {reportOpen && <ReplacementReport replacement={replacement} onClose={() => setReportOpen(false)} />}
  </section></div>;
};
