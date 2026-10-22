import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ, ArrowRight, Banknote, CheckCircle, ChevronDown, CreditCard, Eye, Mail, MapPin,
  LoaderCircle, Minus, Package, Phone, Plus, Printer, Receipt, Search, ShoppingCart, Tag,
  Trash2, User, WalletCards, X
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import '../../../styles/pages/AppLayout.css';
import '../../../styles/pages/PointOfSale.css';
import SystemState from '../../../components/SystemState';
import { salesAPI } from '../../../services/api';
import {
  SYNC_STATE, availableProducts, discardOfflineSale, offlineScope, pendingSales, preparePos, readPos,
  retryOfflineSale, saveOfflineSale, summarizeSync, syncPos
} from '../../../services/offlinePos';
import { useAsyncAction } from '../../../hooks/useAsyncAction';
import '../../../styles/pages/OfflinePos.css';
import { confirmAction, notify } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import {
  DEFAULT_TAX_RATE, MAX_CHANGE, calculateSalePricing, formatDiscountLabel, validateDiscount
} from '../../../utils/salePricing';
import { createRequestKey, getErrorMessage } from '../../../utils/errorMessages';
import { receiptBodyBox, sanitizePrintableHtml } from '../../../utils/printHtml';
import { useReceiptHeader } from '../../../hooks/useReceiptHeader';
import { formatPeso as money } from '../../../utils/money';
import { useErrorToast } from '../../../hooks/useErrorToast';

const DEFAULT_PRODUCT_IMAGE = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#F8FAFC"/><rect x="42" y="34" width="156" height="112" rx="18" fill="#E2E8F0"/><path d="M78 62h84l18 18v38a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12V74a12 12 0 0 1 12-12Z" fill="#071c42"/><path d="M78 62l42 24 42-24" fill="none" stroke="#F8FAFC" stroke-width="8" stroke-linejoin="round"/><path d="M120 86v44" stroke="#F8FAFC" stroke-width="8" stroke-linecap="round"/></svg>')}`;

// Readable names for the durable queue states shown in sync details.
const SYNC_STATUS_LABELS = {
  pending: 'Pending sync',
  syncing: 'Syncing',
  retry: 'Waiting to retry',
  auth: 'Needs sign-in',
  attention: 'Needs attention',
  synced: 'Synced'
};


const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const PointOfSale = () => {
  const receiptHeader = useReceiptHeader();
  const CUSTOMER_FIELD_MAX_LENGTH = 64;
  const DELIVERY_ADDRESS_MAX_LENGTH = 160;
  const MONEY_FIELD_MAX_LENGTH = 12;
  const CONTACT_NUMBER_MAX_LENGTH = 11;
  const CUSTOMER_NAME_PATTERN = /^[A-Za-z\s]+$/;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('name-asc');
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [productLoadError, setProductLoadError] = useState('');
  const [quantityDrafts, setQuantityDrafts] = useState({});
  const [quantityFeedback, setQuantityFeedback] = useState({});
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [isConfirmingSale, setIsConfirmingSale] = useState(false);
  const [saleCompletionError, setSaleCompletionError] = useState('');
  useErrorToast(saleCompletionError);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isPosFullscreen, setIsPosFullscreen] = useState(false);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState(false);
  const [discount, setDiscount] = useState(null);
  const [discountEvents, setDiscountEvents] = useState([]);
  const [discountTypeDraft, setDiscountTypeDraft] = useState('percent');
  const [discountValueDraft, setDiscountValueDraft] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [tenderedAmount, setTenderedAmount] = useState('');
  // An empty field is not a mistake until the cashier has engaged with it,
  // so the shortfall warning waits for a keystroke or a blur.
  const [tenderedTouched, setTenderedTouched] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [receiptSale, setCompletedSale] = useState(null);
  const [receiptMeta, setReceiptMeta] = useState({});

  const posReceiptRef = useRef(null);
  const posContainerRef = useRef(null);
  const sortDropdownRef = useRef(null);
  const categoryDropdownRef = useRef(null);
  const productRequestRef = useRef(0);
  const saleRequestKeyRef = useRef(null);
  const saleSubmissionInFlightRef = useRef(false);
  const sessionExpiredRef = useRef(false);
  const navigate = useNavigate();
  const currentUser = useMemo(getStoredUser, []);
  const scope = offlineScope(currentUser);
  const [offlineState, setOfflineState] = useState({ catalog: null, sales: [] });
  const completedSale = offlineState.sales.find((entry) => entry.payload.clientRequestId === receiptSale?.clientRequestId)?.receipt || receiptSale;
  const [connected, setConnected] = useState(navigator.onLine);
  const [syncMessage, setSyncMessage] = useState('');
  const [syncReport, setSyncReport] = useState(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [shellReady, setShellReady] = useState(Boolean(navigator.serviceWorker?.controller));
  const [visibleDeviceSales, setVisibleDeviceSales] = useState(100);
  const pendingDeviceSales = pendingSales(offlineState);
  const { processing: syncing, run: runSync } = useAsyncAction();
  const syncSummary = summarizeSync(offlineState, { connected, syncing, report: syncReport });
  const canApplyDiscount = currentUser?.role === 'admin'
    || currentUser?.role === 'owner'
    || Boolean(currentUser?.permissions?.applySaleDiscount);

  useEffect(() => {
    if (!showSortDropdown && !showCategoryDropdown) return undefined;

    const handleOutsidePointerDown = (event) => {
      if (!sortDropdownRef.current?.contains(event.target)) {
        setShowSortDropdown(false);
      }
      if (!categoryDropdownRef.current?.contains(event.target)) {
        setShowCategoryDropdown(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [showCategoryDropdown, showSortDropdown]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((product) => product.category).filter(Boolean)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return products
      .filter((product) => {
        const matchesSearch = !normalizedSearch
          || String(product.name || '').toLowerCase().includes(normalizedSearch)
          || String(product.sku || '').toLowerCase().includes(normalizedSearch)
          || String(product.category || '').toLowerCase().includes(normalizedSearch);
        const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
        return matchesSearch && matchesCategory;
      })
      .sort((first, second) => {
        if (sortOrder === 'price-asc') return Number(first.price || 0) - Number(second.price || 0);
        if (sortOrder === 'price-desc') return Number(second.price || 0) - Number(first.price || 0);
        return String(first.name || '').localeCompare(String(second.name || ''));
      });
  }, [products, searchQuery, selectedCategory, sortOrder]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + (Number(item.price || 0) * item.quantity), 0),
    [cart]
  );
  const pricing = calculateSalePricing({
    subtotal,
    discountType: discount?.type || 'percent',
    discountValue: discount?.value || 0,
    taxRate: DEFAULT_TAX_RATE,
    deliveryFee
  });
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const tenderedValue = Number(tenderedAmount || 0);
  const remainingAmount = Math.max(0, pricing.total - tenderedValue);
  const changeAmount = Math.max(0, tenderedValue - pricing.total);
  const isInsufficient = !tenderedAmount || tenderedValue < pricing.total;
  const showInsufficientAlert = tenderedTouched && isInsufficient;
  // Change must stay below the largest bill (PHP 1,000); more is almost always a typing mistake.
  const maxTendered = Math.round((pricing.total + MAX_CHANGE) * 100) / 100 - 0.01;
  const isTenderTooHigh = Boolean(tenderedAmount) && Math.round((tenderedValue - pricing.total) * 100) / 100 >= MAX_CHANGE;

  const draftError = validateDiscount({
    subtotal,
    discountType: discountTypeDraft,
    discountValue: discountValueDraft
  });
  const draftPricing = calculateSalePricing({
    subtotal,
    discountType: discountTypeDraft,
    discountValue: Number(discountValueDraft || 0),
    taxRate: DEFAULT_TAX_RATE,
    deliveryFee
  });

  const isUsableProductImage = (image) => {
    const value = String(image || '').trim();
    return Boolean(value) && value !== DEFAULT_PRODUCT_IMAGE;
  };

  // Resolves true when products were refreshed, false when the refresh failed, and null when a newer
  // refresh took over (that one reports its own result, so this one is neither a success nor a failure).
  const loadProducts = useCallback(async () => {
    const requestId = ++productRequestRef.current;
    setProductLoadError('');
    try {
      let state = await readPos(scope);
      if (requestId !== productRequestRef.current) return null;
      if (state.catalog && !sessionExpiredRef.current) {
        setOfflineState(state);
        setProducts(availableProducts(state));
        setIsLoading(false);
        setSyncMessage('Refreshing saved products...');
      } else {
        setIsLoading(true);
      }
      const verifiesSession = navigator.onLine && !pendingSales(state).length;
      try {
        state = await preparePos(scope);
        if (requestId !== productRequestRef.current) return null;
        if (verifiesSession) sessionExpiredRef.current = false;
        setSyncMessage('');
      }
      catch (error) {
        state = await readPos(scope);
        if (!state.catalog || error.response?.status === 401 || error.response?.status === 403) throw error;
        setSyncMessage('Using saved products. Server could not be reached; check sync status.');
      }
      if (requestId !== productRequestRef.current) return null;
      if (sessionExpiredRef.current) {
        setProducts([]);
        setProductLoadError('Your session has expired. Log in again before loading products. Saved sales remain on this device.');
        return false;
      }
      setOfflineState(state);
      setProducts(availableProducts(state));
      if (!state.catalog) throw new Error('Connect once to prepare this device for offline cash sales.');
      return true;
    } catch (error) {
      console.error('Failed to load products for POS', error);
      if (requestId !== productRequestRef.current) return null;
      if ([401, 403].includes(error.response?.status)) {
        setProducts([]);
        sessionExpiredRef.current = true;
      }
      setProductLoadError(getErrorMessage(error, 'Connect once and retry to prepare products for offline sales.'));
      return false;
    } finally {
      if (requestId === productRequestRef.current) setIsLoading(false);
    }
  }, [scope]);

  // One entry point for every trigger (reconnect, timer, tab focus, manual).
  // The queue lock inside syncPos keeps concurrent triggers from uploading the
  // same sale twice, and useAsyncAction stops repeat clicks starting a second job.
  const synchronize = useCallback((options = {}) => runSync(async () => {
    // With a known-dead session every attempt is a guaranteed 401, so automatic
    // triggers stand down until the cashier signs in again. The queue is kept.
    if (sessionExpiredRef.current && !options.force) return;
    try {
      const { state, report } = await syncPos(scope, options);
      setOfflineState(state);
      setProducts(availableProducts(state));
      setSyncReport(report);
      const pending = pendingSales(state);
      setSyncMessage('');
      if (report.synced > 0) {
        notify.success(pending.length
          ? `${report.synced} offline sale${report.synced === 1 ? '' : 's'} synced.`
          : 'All offline sales synced.');
      }
      // Inventory, and the catalog snapshot behind it, are only safe to refresh
      // once nothing is still holding stock locally.
      if (!pending.length) await loadProducts();
    } catch (error) {
      setSyncMessage(getErrorMessage(error, 'Sync could not finish. Saved sales remain on this device; retry.'));
    }
  }), [scope, runSync, loadProducts]);

  const retryDeviceSale = async (clientRequestId) => {
    try {
      await retryOfflineSale(scope, clientRequestId);
      await synchronize({ force: true });
    } catch (error) {
      notify.error(getErrorMessage(error, 'That sale could not be queued again. It is still saved on this device.'));
    }
  };

  const discardDeviceSale = async (entry) => {
    const confirmed = await confirmAction({
      title: 'Discard this local sale?',
      text: `${money(entry.receipt.total)} recorded on this device will be removed permanently and will never reach FinStock. Only do this if the sale was already recorded another way.`,
      confirmText: 'Yes, discard it',
      cancelText: 'Keep the sale',
      icon: 'warning',
      target: document.fullscreenElement || document.body
    });
    if (!confirmed) return;
    try {
      const state = await discardOfflineSale(scope, entry.payload.clientRequestId);
      setOfflineState(state);
      setProducts(availableProducts(state));
      notify.info('The local sale was discarded.');
    } catch (error) {
      notify.error(getErrorMessage(error, 'That sale could not be discarded.'));
    }
  };

  useEffect(() => {
    const expired = () => { sessionExpiredRef.current = true; setSessionExpired(true); };
    const ready = () => setShellReady(Boolean(navigator.serviceWorker?.controller));
    window.addEventListener('finstock:pos-session-expired', expired);
    navigator.serviceWorker?.addEventListener('controllerchange', ready);
    return () => {
      window.removeEventListener('finstock:pos-session-expired', expired);
      navigator.serviceWorker?.removeEventListener('controllerchange', ready);
    };
  }, []);

  useEffect(() => {
    const refresh = () => readPos(scope).then((state) => {
      setOfflineState(state);
      setProducts(availableProducts(state));
    }).catch(() => setSyncMessage('Device storage could not be read. Retry before accepting payment.'));
    const online = () => { setConnected(true); synchronize({ force: true }); };
    const offline = () => setConnected(false);
    // The browser does not always fire `online` (tab asleep, VM, captive
    // portal), so a timer and a focus/visibility check also drive recovery.
    // syncPos itself verifies the API before sending anything.
    const timer = window.setInterval(() => { if (navigator.onLine) synchronize(); }, 30000);
    const resumed = () => {
      setConnected(navigator.onLine);
      if (navigator.onLine && document.visibilityState === 'visible') synchronize();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    window.addEventListener('focus', resumed);
    document.addEventListener('visibilitychange', resumed);
    window.addEventListener('finstock:offline-pos', refresh);
    // Runs on mount, so a queue restored after a reload or app restart is
    // discovered and synced without anyone pressing a button.
    synchronize({ force: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', resumed);
      document.removeEventListener('visibilitychange', resumed);
      window.removeEventListener('finstock:offline-pos', refresh);
    };
  }, [scope, synchronize]);

  useEffect(() => {
    loadProducts();
    return () => { productRequestRef.current += 1; };
  }, [loadProducts]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsPosFullscreen(document.fullscreenElement === posContainerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (discount?.type !== 'amount' || Number(discount.value) <= subtotal) return;
    setDiscountEvents((events) => [...events, {
      action: 'removed', previous: discount, next: null, reason: 'Order subtotal changed'
    }]);
    setDiscount(null);
    notify.info('The fixed discount was removed because it exceeded the updated subtotal.');
  }, [subtotal, discount]);

  const addToCart = (product) => {
    const availableStock = Math.max(0, Math.floor(Number(product.stock || 0)));
    if (availableStock <= 0) {
      notify.warning(`${product.name} is out of stock and cannot be added.`);
      return;
    }
    // The server refuses a sale line without a price; stop it here so the cashier is told why.
    if (!(Number(product.price) > 0)) {
      notify.warning(`${product.name} has no selling price. Set its price in Product Catalog before selling it.`);
      return;
    }
    const existingItem = cart.find((item) => item._id === product._id);
    if (existingItem?.quantity >= availableStock) {
      setQuantityFeedback((current) => ({
        ...current,
        [product._id]: { tone: 'warning', message: `Maximum reached: all ${availableStock.toLocaleString()} available units are already in this order.` }
      }));
      notify.warning(`${product.name}: all ${availableStock.toLocaleString()} available units are already in the cart.`);
      return;
    }
    setCart((currentCart) => existingItem
      ? currentCart.map((item) => item._id === product._id ? { ...item, quantity: item.quantity + 1 } : item)
      : [...currentCart, { ...product, quantity: 1 }]);
    setQuantityFeedback((current) => {
      const next = { ...current };
      delete next[product._id];
      return next;
    });
  };

  const updateQuantity = (productId, requestedQuantity) => {
    const item = cart.find((cartItem) => cartItem._id === productId);
    if (!item) return;
    const availableStock = Math.max(0, Math.floor(Number(item.stock || 0)));
    if (availableStock <= 0) {
      removeCartItem(productId);
      notify.warning(`${item.name} is no longer in stock and was removed from the order.`);
      return;
    }
    const parsedQuantity = Math.floor(Number(requestedQuantity));
    if (!Number.isFinite(parsedQuantity)) return;

    const nextQuantity = Math.max(1, Math.min(parsedQuantity, availableStock));
    setCart((currentCart) => currentCart.map((item) => (
      item._id === productId
        ? { ...item, quantity: nextQuantity }
        : item
    )));
    setQuantityDrafts((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
    setQuantityFeedback((current) => {
      const next = { ...current };
      if (parsedQuantity > availableStock) {
        next[productId] = {
          tone: 'warning',
          message: `Only ${availableStock.toLocaleString()} units are available. Quantity was set to ${availableStock.toLocaleString()}.`
        };
      } else if (parsedQuantity < 1) {
        next[productId] = {
          tone: 'warning',
          message: 'Minimum quantity is 1. Use Remove if this product is not needed.'
        };
      } else {
        delete next[productId];
      }
      return next;
    });
  };

  const handleQuantityInput = (productId, value) => {
    if (value === '') {
      const item = cart.find((cartItem) => cartItem._id === productId);
      setQuantityDrafts((current) => ({ ...current, [productId]: '' }));
      setQuantityFeedback((current) => ({
        ...current,
        [productId]: {
          tone: 'error',
          message: `Quantity is required. Enter 1 to ${Math.max(0, Number(item?.stock || 0)).toLocaleString()}.`
        }
      }));
      return;
    }
    updateQuantity(productId, Number(value));
  };

  const restoreQuantityDraft = (productId) => {
    setQuantityDrafts((current) => {
      if (!(productId in current)) return current;
      const next = { ...current };
      delete next[productId];
      return next;
    });
  };

  const removeCartItem = (productId) => {
    setCart((currentCart) => currentCart.filter((item) => item._id !== productId));
    setQuantityDrafts((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
    setQuantityFeedback((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  };

  const resetOrder = () => {
    setCart([]);
    setDiscount(null);
    setDiscountEvents([]);
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setCustomerAddress('');
    setTenderedAmount('');
    setTenderedTouched(false);
    setDeliveryFee('');
    setQuantityDrafts({});
    setQuantityFeedback({});
    setSaleCompletionError('');
    saleRequestKeyRef.current = null;
  };

  const clearCart = async () => {
    const confirmed = await confirmAction({
      title: 'Clear current order?',
      text: `This will remove ${cartItemCount} ${cartItemCount === 1 ? 'item' : 'items'} and reset the payment details.`,
      confirmText: 'Clear order',
      cancelText: 'Keep editing',
      icon: 'warning',
      target: document.fullscreenElement || document.body,
      customClass: { container: 'pos-order-confirmation' }
    });
    if (!confirmed) return;
    resetOrder();
    notify.info('The current order was cleared.');
  };

  const openDiscountModal = () => {
    if (!connected || pendingSales(offlineState).length) {
      notify.info('Discounts require a connection and all device sales to be synced.');
      return;
    }
    setDiscountTypeDraft(discount?.type || 'percent');
    setDiscountValueDraft(discount ? String(discount.value) : '');
    setDiscountError('');
    setIsDiscountModalOpen(true);
  };

  const applyDiscount = () => {
    const value = Number(discountValueDraft);
    const validationMessage = validateDiscount({
      subtotal, discountType: discountTypeDraft, discountValue: discountValueDraft
    });
    if (validationMessage || value <= 0) {
      setDiscountError(validationMessage || 'Discount value must be greater than zero.');
      return;
    }
    const nextDiscount = { type: discountTypeDraft, value };
    setDiscountEvents((events) => [...events, {
      action: discount ? 'edited' : 'applied', previous: discount, next: nextDiscount
    }]);
    setDiscount(nextDiscount);
    setIsDiscountModalOpen(false);
    notify.success(discount ? 'Discount updated.' : 'Discount applied.');
  };

  const removeDiscount = () => {
    if (!discount) return;
    setDiscountEvents((events) => [...events, {
      action: 'removed', previous: discount, next: null
    }]);
    setDiscount(null);
    setIsDiscountModalOpen(false);
    notify.info('Discount removed.');
  };

  const updateMoneyInput = (value, setter) => {
    if (value === '') {
      setter('');
      return;
    }
    if (/^\d*\.?\d{0,2}$/.test(value) && value.length <= MONEY_FIELD_MAX_LENGTH) setter(value);
  };

  // Amount received never goes past the most that leaves less than PHP 1,000 in change; a larger entry
  // is replaced by that maximum as it is typed.
  const capTendered = (value) => (value !== '' && Number(value) > maxTendered ? maxTendered.toFixed(2) : value);

  const validateCustomerDetails = () => {
    const normalizedName = customerName.trim();
    const normalizedEmail = customerEmail.trim().toLowerCase();
    const normalizedPhone = customerPhone.trim();
    const normalizedAddress = customerAddress.trim();
    if (normalizedName && (!CUSTOMER_NAME_PATTERN.test(normalizedName) || normalizedName.length > CUSTOMER_FIELD_MAX_LENGTH)) {
      notify.error('Customer name can contain letters and spaces only.');
      return false;
    }
    if (normalizedEmail && (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > CUSTOMER_FIELD_MAX_LENGTH)) {
      notify.error('Enter a valid customer email address.');
      return false;
    }
    if (normalizedPhone && (!/^\d+$/.test(normalizedPhone) || normalizedPhone.length > CONTACT_NUMBER_MAX_LENGTH)) {
      notify.error('Contact number must contain no more than 11 digits.');
      return false;
    }
    if (normalizedAddress.length > DELIVERY_ADDRESS_MAX_LENGTH) {
      notify.error('Delivery address must not exceed 160 characters.');
      return false;
    }
    return true;
  };

  const openPaymentModal = () => {
    if (!cart.length) {
      notify.info('Cart is empty. Add products to start a sale.');
      return;
    }
    setSaleCompletionError('');
    setTenderedTouched(false);
    setIsPaymentModalOpen(true);
  };

  const completeSale = async () => {
    if (saleSubmissionInFlightRef.current) return;
    if (sessionExpired) { setSaleCompletionError('Sign in again before accepting another payment. Saved device sales are preserved.'); return; }
    if (!validateCustomerDetails()) return;
    if (!tenderedAmount || !Number.isFinite(tenderedValue) || tenderedValue < pricing.total) {
      notify.error(`Insufficient amount. Remaining: ${money(remainingAmount)}.`);
      return;
    }
    if (isTenderTooHigh) {
      notify.error(`Change of ${money(changeAmount)} is too high. Change must be less than ${money(MAX_CHANGE)}; check the amount received.`);
      return;
    }
    try {
      saleSubmissionInFlightRef.current = true;
      setIsConfirmingSale(true);
      const confirmed = await confirmAction({
        title: 'Complete this sale?',
        text: `${cartItemCount} item(s) · Total: ${money(pricing.total)} · Cash received: ${money(tenderedValue)} · Change: ${money(changeAmount)}.${!navigator.onLine ? ' This cash sale will be saved on this device, pending sync.' : ''}`,
        confirmText: 'Yes, complete sale',
        cancelText: 'Back to payment',
        icon: 'question',
        target: document.fullscreenElement || document.body,
        customClass: { container: 'pos-sale-confirmation' }
      });
      setIsConfirmingSale(false);
      if (!confirmed) return;
      setIsProcessingSale(true);
      setSaleCompletionError('');
      saleRequestKeyRef.current ||= createRequestKey('sale');
      const salePayload = {
        clientRequestId: saleRequestKeyRef.current,
        items: cart.map((item) => ({ productId: item._id, quantity: item.quantity })),
        customerName: customerName.trim() || undefined,
        customerEmail: customerEmail.trim().toLowerCase() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        taxRate: DEFAULT_TAX_RATE,
        deliveryFee: Number(deliveryFee || 0),
        amountTendered: tenderedValue,
        discountType: discount?.type,
        discountValue: discount?.value || 0,
        discountEvents
      };
      let sale;
      if (!navigator.onLine) {
        if (discount || discountEvents.length) throw new Error('Discounted sales require a connection. Keep this order and reconnect.');
        sale = await saveOfflineSale(scope, salePayload, {
          ...pricing, amountTendered: tenderedValue, changeAmount,
          customerName, customerEmail, customerPhone, customerAddress,
          items: cart.map((item) => ({ product: item._id, name: item.name, sku: item.sku, price: item.price, quantity: item.quantity, total: item.price * item.quantity }))
        });
        synchronize();
      } else {
      const deviceState = await readPos(scope);
      if (pendingSales(deviceState).length) {
        synchronize();
        throw new Error('Sync pending device sales before completing an online sale. Your order is preserved; retry after syncing.');
      }
      try {
        sale = await salesAPI.complete(salePayload);
      } catch (firstError) {
        const status = Number(firstError?.response?.status || 0);
        if (firstError?.response && status < 500) throw firstError;
        // A timeout or 5xx can happen after the database commits. Retrying the
        // same request key retrieves that sale instead of creating another one.
        sale = await salesAPI.complete(salePayload);
      }
      }
      setCompletedSale(sale);
      setReceiptMeta({
        tendered: Number(sale.amountTendered || tenderedValue),
        change: Number(sale.changeAmount || changeAmount),
        deliveryFee: Number(sale.deliveryFee || deliveryFee || 0),
        customerEmail: sale.customerEmail || customerEmail,
        customerPhone: sale.customerPhone || customerPhone,
        customerAddress: sale.customerAddress || customerAddress
      });
      setIsPaymentModalOpen(false);
      setIsReceiptOpen(true);
      resetOrder();
      // Success messages stay customer/cashier friendly: no device reference,
      // client request id, queue id or database id is shown anywhere here.
      if (sale.pendingSync) {
        notify.success('Sale saved offline. Sync pending.');
      } else if (sale.cartMismatch) {
        notify.warning(sale.cartMismatchMessage || 'This sale was already completed earlier with different items. The receipt shows what was recorded; the changed items were not charged.');
      } else {
        notify.success('Transaction completed successfully.');
      }
      let inventoryRefreshed = true;
      if (sale.pendingSync) {
        try {
          const state = await readPos(scope);
          setOfflineState(state);
          setProducts(availableProducts(state));
        } catch {
          setProductLoadError('The sale was saved, but device stock could not be refreshed. Retry before accepting another payment.');
        }
      } else {
        inventoryRefreshed = await loadProducts();
      }
      if (inventoryRefreshed === false) {
        notify.warning('The sale was saved, but current inventory could not be refreshed. Use Retry in the product panel before starting the next order.');
      }
    } catch (error) {
      console.error('Failed to complete sale', error);
      setSaleCompletionError(!error.response && !error.isAxiosError ? error.message : getErrorMessage(
        error,
        'The sale result could not be confirmed. Your order is still here; try again to safely retrieve the completed sale or finish it without creating a duplicate.'
      ));
    } finally {
      saleSubmissionInFlightRef.current = false;
      setIsConfirmingSale(false);
      setIsProcessingSale(false);
    }
  };

  const togglePosFullscreen = async () => {
    try {
      if (!document.fullscreenEnabled || !posContainerRef.current) {
        notify.error('Fullscreen mode is not available in this browser.');
        return;
      }
      if (document.fullscreenElement === posContainerRef.current) await document.exitFullscreen();
      else await posContainerRef.current.requestFullscreen();
    } catch (error) {
      console.error('Failed to toggle POS fullscreen', error);
      notify.error('Failed to open full view.');
    }
  };

  const handlePrintReceipt = () => {
    if (!posReceiptRef.current || isPrintingReceipt) return;
    setIsPrintingReceipt(true);
    const shouldRestoreFullscreen = document.fullscreenElement === posContainerRef.current || isPosFullscreen;
    const printFrame = document.createElement('iframe');
    printFrame.title = 'Receipt print preview';
    printFrame.className = 'pos-print-frame';
    document.body.appendChild(printFrame);
    const frameWindow = printFrame.contentWindow;
    const frameDocument = printFrame.contentDocument || frameWindow?.document;
    if (!frameWindow || !frameDocument) {
      printFrame.remove();
      setIsPrintingReceipt(false);
      notify.error('Receipt could not be prepared for printing. Please try again.');
      return;
    }

    let printCleanupStarted = false;
    let printDialogOpened = false;
    const cleanup = async () => {
      if (printCleanupStarted) return;
      printCleanupStarted = true;
      window.setTimeout(() => {
        printFrame.remove();
        setIsPrintingReceipt(false);
        if (printDialogOpened) setIsReceiptOpen(false);
      }, 250);
      if (!shouldRestoreFullscreen || document.fullscreenElement || !document.fullscreenEnabled || !posContainerRef.current) return;
      try {
        await posContainerRef.current.requestFullscreen();
      } catch (error) {
        console.warn('Could not restore POS fullscreen after printing', error);
        notify.info('Print is done. Click Full View to return to fullscreen if the browser did not restore it automatically.');
      }
    };
    frameWindow.addEventListener('afterprint', cleanup, { once: true });
    frameDocument.open();
    frameDocument.write(`<!doctype html><html><head><title>Receipt</title><style>
      @page{size:58mm auto;margin:0}
      *{margin:0;padding:0;box-sizing:border-box}
      html,body{width:58mm;margin:0;background:#fff}
      /* Placed and sized to the area this computer's printer can reach (see receiptBodyBox). */
      body{font-family:Consolas,'Courier New',monospace;${receiptBodyBox()}color:#000!important;font-size:11px;font-weight:600;line-height:1.32;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-rendering:geometricPrecision;-webkit-text-stroke:.08px #000}
      .modal-body,.modal-body *{color:#000!important;font-weight:600!important;text-shadow:none!important}
      .modal-footer{display:none!important}
      .receipt-brand{text-align:center;margin-bottom:8px}
      .receipt-brand-title{font-size:13px;font-weight:900!important;line-height:1.2;color:#000!important}
      .receipt-brand-subtitle{font-family:inherit;font-size:10px;color:#000!important;font-weight:500!important;margin-top:2px}
      .receipt-divider{border-top:1px dashed #000;margin:7px 0}
      .receipt-divider.dashed{border-top-style:dashed}
      .receipt-meta{text-align:center;margin-bottom:4px}
      .receipt-value{font-size:11px;font-weight:700!important;color:#000!important}
      .receipt-muted{font-size:10px;color:#000!important;font-weight:500!important}
      .receipt-items{display:flex;flex-direction:column;gap:6px}
      .receipt-item{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:2px;border-bottom:1px dashed #777;padding-bottom:6px;break-inside:avoid;color:#000}
      .receipt-item-name{font-size:11px;font-weight:700!important;overflow-wrap:anywhere;color:#000!important}
      .receipt-item-sub{font-size:10px;color:#000!important;font-weight:500!important}
      .receipt-item-right{text-align:right;white-space:nowrap;font-size:11px;font-weight:600!important;color:#000!important}
      .receipt-totals,.receipt-payment{display:flex;flex-direction:column;gap:4px}
      .receipt-row{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:2px;font-size:11px;color:#000!important;font-weight:500!important}
      .receipt-row span:last-child{text-align:right;overflow-wrap:anywhere}
      .receipt-private{display:none!important}
      .receipt-row.total{font-size:13px;font-weight:900!important;color:#000!important;padding-top:5px;border-top:1px solid #000}
      .receipt-row.highlight{color:#000!important;font-weight:600!important}
      .receipt-inline-divider{border-top:1px dashed #777;margin:5px 0 1px}
      .receipt-footer-note{text-align:center;font-size:10px;color:#000!important;font-weight:700!important;margin-top:8px}
    </style></head><body>${sanitizePrintableHtml(posReceiptRef.current.innerHTML)}</body></html>`);
    frameDocument.close();
    window.setTimeout(() => {
      try {
        frameWindow.focus();
        printDialogOpened = true;
        frameWindow.print();
        window.setTimeout(cleanup, 1000);
      } catch (error) {
        printDialogOpened = false;
        console.error('Failed to print receipt', error);
        cleanup();
        notify.error('Receipt could not be printed. Please try again.');
      }
    }, 100);
  };

  const renderProductImage = (product, className = '') => (
    <img
      src={isUsableProductImage(product?.productImages?.[0]) ? product.productImages[0] : DEFAULT_PRODUCT_IMAGE}
      alt={product?.name || 'Product'}
      className={className}
      onError={(event) => { event.currentTarget.src = DEFAULT_PRODUCT_IMAGE; }}
    />
  );

  return (
    <div ref={posContainerRef} className={`pos-container ${isPosFullscreen ? 'pos-container-fullscreen' : ''}`}>
      <section className="pos-catalog-panel">
        {(!connected || pendingDeviceSales.length > 0 || sessionExpired || syncMessage) && (
          <aside className={`offline-pos-panel offline-pos-panel-${syncSummary.tone}`} aria-live="polite">
            <div className="offline-pos-summary">
              <div className="offline-pos-status">
                <strong>{syncSummary.title}</strong>
                <span>{syncSummary.detail}</span>
              </div>
              {connected && pendingDeviceSales.length > 0 && !sessionExpired && (
                <button type="button" disabled={syncing || isProcessingSale} onClick={() => synchronize({ force: true })}>
                  {syncing ? 'Syncing...' : syncSummary.tone === 'error' ? 'Retry sync' : 'Sync now'}
                </button>
              )}
            </div>
            {syncMessage && <span className="offline-pos-warning">{syncMessage}</span>}
            {!connected && !shellReady && <span className="offline-pos-warning">Keep this tab open. Offline reload is not ready.</span>}
            {!connected && (!offlineState.catalog || Date.now() > offlineState.catalog.validUntil) && <span className="offline-pos-warning">Reconnect to prepare products before accepting payment.</span>}
            {!connected && offlineState.catalog && <span className="offline-pos-warning">Product details and stock are a saved snapshot from {new Date(offlineState.catalog.issuedAt).toLocaleString()} and are not live.</span>}
            {sessionExpired && <SystemState state="error" compact title="Sign in to sync" message="Saved sales are preserved." actionLabel="Sign in" onAction={() => navigate('/login?reason=session-expired')} />}
            {pendingDeviceSales.length > 0 && <details>
              <summary>View sync details</summary>
              {[...pendingDeviceSales].reverse().slice(0, visibleDeviceSales).map((entry) => {
                const state = SYNC_STATUS_LABELS[entry.status] || SYNC_STATUS_LABELS[SYNC_STATE.PENDING];
                return (
                  <div className={`offline-pos-sale offline-pos-sale-${entry.status}`} key={entry.payload.clientRequestId}>
                    <span className="offline-pos-sale-title">Offline Sale · {money(entry.receipt.total)}</span>
                    <span className="offline-pos-sale-meta">
                      {new Date(entry.queuedAt || entry.receipt.createdAt).toLocaleString()} · {state}
                      {entry.lastAttemptAt ? ` · last tried ${new Date(entry.lastAttemptAt).toLocaleTimeString()}` : ''}
                    </span>
                    {entry.error && <span className="offline-pos-sale-reason">{entry.error}</span>}
                    <div className="offline-pos-sale-actions">
                      <button type="button" onClick={() => { setCompletedSale(entry.receipt); setReceiptMeta({}); setIsReceiptOpen(true); }}>View sale</button>
                      {entry.status === SYNC_STATE.ATTENTION && connected && (
                        <button type="button" disabled={syncing} onClick={() => retryDeviceSale(entry.payload.clientRequestId)}>Retry</button>
                      )}
                      {entry.status === SYNC_STATE.ATTENTION && (
                        <button type="button" className="offline-pos-sale-discard" onClick={() => discardDeviceSale(entry)}>Discard</button>
                      )}
                    </div>
                  </div>
                );
              })}
              {pendingDeviceSales.length > visibleDeviceSales && <button type="button" onClick={() => setVisibleDeviceSales((count) => count + 100)}>Show more</button>}
            </details>}
          </aside>
        )}
        <div className="pos-toolbar">
          <div className="pos-search-bar">
            <Search size={19} className="search-icon" />
            <input type="search" placeholder="Search products by name, SKU, or category..." value={searchQuery}
              onChange={(event) => setSearchQuery(sanitizeSearchInput(event.target.value))}
              className="pos-search-input" maxLength={SEARCH_MAX_LENGTH} />
          </div>
          <div className={`pos-sort-control ${showSortDropdown ? 'active' : ''}`} ref={sortDropdownRef}>
            <ArrowDownAZ size={18} />
            <button
              type="button"
              className="pos-sort-trigger"
              onClick={() => {
                setShowSortDropdown((open) => !open);
                setShowCategoryDropdown(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={showSortDropdown}
            >
              <span>{sortOrder === 'name-asc' ? 'Name A–Z' : sortOrder === 'price-asc' ? 'Price: Low to High' : 'Price: High to Low'}</span>
              <ChevronDown size={16} className="pos-sort-chevron" />
            </button>
            {showSortDropdown && (
              <div className="pos-sort-menu" role="listbox" aria-label="Sort products">
                {[
                  ['name-asc', 'Name A–Z'],
                  ['price-asc', 'Price: Low to High'],
                  ['price-desc', 'Price: High to Low']
                ].map(([value, label]) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={sortOrder === value}
                    key={value}
                    className={`pos-sort-option ${sortOrder === value ? 'active' : ''}`}
                    onClick={() => {
                      setSortOrder(value);
                      setShowSortDropdown(false);
                    }}
                  >
                    {sortOrder === value && <span className="pos-sort-check">✓</span>}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={`pos-category-dropdown filter-dropdown-container ${showCategoryDropdown ? 'active' : ''}`} ref={categoryDropdownRef}>
            <button
              type="button"
              className={`filter-dropdown-btn ${(selectedCategory !== 'All' || showCategoryDropdown) ? 'active' : ''}`}
              onClick={() => {
                setShowCategoryDropdown((open) => !open);
                setShowSortDropdown(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={showCategoryDropdown}
            >
              <span>{selectedCategory === 'All' ? 'All Categories' : selectedCategory}</span>
              <ChevronDown size={16} className="chevron-icon" />
            </button>
            {showCategoryDropdown && (
              <div className="filter-dropdown-menu" role="listbox" aria-label="Product categories">
                {categories.map((category) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedCategory === category}
                    key={category}
                    className={`filter-dropdown-item ${selectedCategory === category ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCategory(category);
                      setShowCategoryDropdown(false);
                    }}
                  >
                    {selectedCategory === category ? <span className="checkmark">✓</span> : null}
                    <span>{category === 'All' ? 'All Categories' : category}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="product-grid">
          {isLoading ? (
            <SystemState state="processing" compact icon={Package} title="Loading products" message="Checking current inventory and availability…" />
          ) : productLoadError ? (
            <SystemState state="error" compact title="Products could not be loaded" message={productLoadError} actionLabel="Retry" onAction={loadProducts} />
          ) : filteredProducts.length === 0 ? (
            products.length ? (
              <SystemState state="empty" compact icon={Package} title="No products match these filters" message="Try a different search or category, or clear the filters to see every available product." actionLabel="Clear filters" onAction={() => { setSearchQuery(''); setSelectedCategory('All'); }} actionIcon={X} />
            ) : (
              <SystemState state="empty" compact icon={Package} title="No products are available for sale" message="Add an active product in Product Catalog before starting an order." actionLabel="Go to Product Catalog" onAction={() => navigate('/inventory/product-catalog')} actionIcon={Package} />
            )
          ) : filteredProducts.map((product) => {
            const outOfStock = Number(product.stock || 0) <= 0;
            return (
              <article key={product._id} className={`product-card ${outOfStock ? 'out-of-stock' : ''}`}>
                <div className="product-image-frame">{renderProductImage(product, 'product-image')}</div>
                <div className="product-info">
                  <h3 className="product-name" title={product.name}>{product.name}</h3>
                  <p className="product-sku">{product.sku}</p>
                  <strong className="product-price">{money(product.price)}</strong>
                  <span className="product-stock">{Number(product.stock || 0).toLocaleString()} in stock</span>
                  <button type="button" className="product-add-btn" onClick={() => addToCart(product)} disabled={outOfStock}>
                    <Plus size={17} /> {outOfStock ? 'Out of stock' : 'Add'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <aside className="pos-right">
        <header className="cart-header">
          <div className="cart-header-title"><ShoppingCart size={23} /><h2>Current Order</h2><span className="cart-badge">{cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}</span></div>
          <div className="cart-header-actions">
            <button type="button" className="full-view-btn" onClick={togglePosFullscreen}><Eye size={15} />{isPosFullscreen ? 'Exit' : 'Full View'}</button>
            {cart.length > 0 && <button type="button" className="clear-order-btn" onClick={clearCart}><Trash2 size={15} />Clear Order</button>}
          </div>
        </header>

        <div className="cart-items-container">
          {cart.length === 0 ? (
            <div className="empty-cart"><SystemState state="empty" compact icon={ShoppingCart} title="Your cart is empty" message="Choose an in-stock product to start this sale." /></div>
          ) : (
            <div className="cart-items">
              {cart.map((item) => {
                const availableStock = Math.max(0, Math.floor(Number(item.stock || 0)));
                const feedback = quantityFeedback[item._id];
                const quantityHelpId = `quantity-help-${item._id}`;
                const maximumReached = item.quantity >= availableStock;
                return (
                <article key={item._id} className={`cart-item ${feedback ? `has-quantity-${feedback.tone}` : ''}`}>
                  <div className="cart-item-info">
                    <h4 className="cart-item-name" title={item.name}>{item.name}</h4>
                    <div className="cart-item-meta"><p className="cart-item-sku" title={item.sku}>{item.sku}</p></div>
                    <div className="cart-quantity-block">
                      <div className="quantity-controls">
                        <button type="button" className="qty-btn" onClick={() => updateQuantity(item._id, item.quantity - 1)} disabled={item.quantity <= 1} aria-label={`Decrease ${item.name} quantity`} aria-describedby={quantityHelpId} title={item.quantity <= 1 ? 'Minimum quantity is 1. Use Remove to delete this item.' : ''}><Minus size={14} /></button>
                        <input type="number" value={quantityDrafts[item._id] ?? item.quantity} onChange={(event) => handleQuantityInput(item._id, event.target.value)} onBlur={() => restoreQuantityDraft(item._id)}
                          className="qty-input-box" min="1" max={availableStock} inputMode="numeric" aria-label={`${item.name} quantity`} aria-describedby={quantityHelpId} aria-invalid={feedback?.tone === 'error'} />
                        <button type="button" className="qty-btn" onClick={() => updateQuantity(item._id, item.quantity + 1)} disabled={maximumReached} aria-label={`Increase ${item.name} quantity`} aria-describedby={quantityHelpId} title={maximumReached ? `Maximum reached: ${availableStock.toLocaleString()} available.` : ''}><Plus size={14} /></button>
                      </div>
                      <p id={quantityHelpId} className={`cart-stock-guidance ${feedback?.tone || ''}`} aria-live="polite">
                        {feedback?.message || ''}
                      </p>
                    </div>
                  </div>
                  <strong className="cart-item-total">{money(item.price * item.quantity)}</strong>
                  <button type="button" className="remove-btn" onClick={() => removeCartItem(item._id)} aria-label={`Remove ${item.name}`}><X size={15} /></button>
                </article>
              );})}
              {canApplyDiscount && (
                <button type="button" className={`discount-trigger ${discount ? 'has-discount' : ''}`} onClick={openDiscountModal}>
                  <Tag size={19} />
                  <span>
                    <strong>{discount ? `Discount (${formatDiscountLabel(discount.type, discount.value)})` : 'Add discount'}</strong>
                    {discount && <small>Edit or remove discount</small>}
                  </span>
                  {discount ? <strong className="discount-trigger-amount">−{money(pricing.discountAmount)}</strong> : <ArrowRight size={18} />}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="cart-checkout">
          <div className="cart-totals">
            <div className="total-row"><span>Subtotal ({cartItemCount} items)</span><span>{money(pricing.subtotal)}</span></div>
            {pricing.discountAmount > 0 && <div className="total-row discount-row"><span>Discount ({formatDiscountLabel(pricing.discountType, pricing.discountValue)})</span><span>−{money(pricing.discountAmount)}</span></div>}
            <div className="total-row"><span>VAT ({(DEFAULT_TAX_RATE * 100).toFixed(0)}%)</span><span>{money(pricing.taxAmount)}</span></div>
            {pricing.deliveryFee > 0 && <div className="total-row"><span>Delivery Fee</span><span>{money(pricing.deliveryFee)}</span></div>}
            <div className="total-row grand-total"><span>Total</span><span>{money(pricing.total)}</span></div>
          </div>
          <button type="button" className="complete-sale-btn" onClick={openPaymentModal} disabled={!cart.length || isProcessingSale}><ArrowRight size={21} /> Proceed to Payment</button>
        </div>
      </aside>

      {isDiscountModalOpen && (
        <div className="pos-dialog-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsDiscountModalOpen(false); }}>
          <section className="pos-dialog discount-dialog" role="dialog" aria-modal="true" aria-labelledby="discount-title">
            <header className="pos-dialog-header">
              <div className="dialog-title-wrap"><span className="dialog-icon"><Tag size={22} /></span><div><h3 id="discount-title">{discount ? 'Edit Discount' : 'Add Discount'}</h3><p>Apply a discount to the current order.</p></div></div>
              <button type="button" className="dialog-close" onClick={() => setIsDiscountModalOpen(false)} aria-label="Close discount dialog"><X size={21} /></button>
            </header>
            <div className="pos-dialog-body">
              <label className="pos-label">Discount Type</label>
              <div className="discount-type-toggle">
                <button type="button" className={discountTypeDraft === 'percent' ? 'active' : ''} onClick={() => { setDiscountTypeDraft('percent'); setDiscountError(''); }}>Percentage (%)</button>
                <button type="button" className={discountTypeDraft === 'amount' ? 'active' : ''} onClick={() => { setDiscountTypeDraft('amount'); setDiscountError(''); }}>Fixed Amount (₱)</button>
              </div>
              <label className="pos-label" htmlFor="discount-value">Discount Value</label>
              <div className={`discount-value-field ${discountError || (discountValueDraft && draftError) ? 'invalid' : ''}`}>
                <input id="discount-value" type="number" min="0" max={discountTypeDraft === 'percent' ? 100 : subtotal} step="0.01"
                  value={discountValueDraft} onChange={(event) => { updateMoneyInput(event.target.value, setDiscountValueDraft); setDiscountError(''); }} placeholder="0.00" autoFocus />
                <span>{discountTypeDraft === 'percent' ? '%' : '₱'}</span>
              </div>
              {(discountError || (discountValueDraft && draftError)) && <p className="field-error">{discountError || draftError}</p>}
              <p className="field-hint">{discountTypeDraft === 'percent' ? 'Enter a value from 1% to 100%.' : `Maximum fixed discount: ${money(subtotal)}.`}</p>
              <div className="discount-preview">
                <div><span>Order subtotal</span><strong>{money(pricing.subtotal)}</strong></div>
                <div className="discount-row"><span>Discount {discountValueDraft ? `(${formatDiscountLabel(discountTypeDraft, discountValueDraft)})` : ''}</span><strong>−{money(draftPricing.discountAmount)}</strong></div>
                <div className="preview-total"><span>New subtotal</span><strong>{money(draftPricing.taxableAmount)}</strong></div>
              </div>
            </div>
            <footer className="pos-dialog-footer">
              {discount && <button type="button" className="pos-btn danger-quiet" onClick={removeDiscount}>Remove</button>}
              <button type="button" className="pos-btn secondary" onClick={() => setIsDiscountModalOpen(false)}>Cancel</button>
              <button type="button" className="pos-btn primary" onClick={applyDiscount}>Apply Discount</button>
            </footer>
          </section>
        </div>
      )}

      {isPaymentModalOpen && (
        <div className="pos-dialog-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isProcessingSale) setIsPaymentModalOpen(false); }}>
          <section className="pos-dialog payment-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-title">
            <header className="pos-dialog-header">
              <div className="dialog-title-wrap"><span className="dialog-icon"><CreditCard size={23} /></span><div><h3 id="payment-title">Complete Payment</h3><p>Enter the payment details to finalize the sale.</p></div></div>
              <button type="button" className="dialog-close" onClick={() => setIsPaymentModalOpen(false)} disabled={isProcessingSale} aria-label="Close payment dialog"><X size={22} /></button>
            </header>

            <div className="payment-dialog-grid">
              <section className="payment-card payment-details-card">
                <h4><WalletCards size={23} />Payment Details</h4>

                <div className="payment-total-display" aria-label={`Total amount ${money(pricing.total)}`}>
                  <span>Total Amount</span>
                  <strong>{money(pricing.total)}</strong>
                </div>

                <div className="payment-money-fields">
                  <div className="pos-field-group">
                    <label className="pos-label" htmlFor="amount-received">Amount Received (Tendered)</label>
                    <div className="pos-input-with-leading"><Banknote size={19} /><span>₱</span><input id="amount-received" type="number" min="0" max={maxTendered.toFixed(2)} step="0.01" value={tenderedAmount} onChange={(event) => { setTenderedTouched(true); updateMoneyInput(capTendered(event.target.value), setTenderedAmount); }} placeholder="0.00" autoFocus /></div>
                  </div>
                  <div className="pos-field-group">
                    <label className="pos-label" htmlFor="change-amount">Change</label>
                    <div className="pos-input-with-leading readonly"><Receipt size={19} /><span>₱</span><input id="change-amount" value={changeAmount.toFixed(2)} readOnly /></div>
                  </div>
                </div>

                {showInsufficientAlert && <div className="insufficient-alert"><span>!</span><div><strong>Insufficient Amount</strong><p>Please enter the amount received.{tenderedAmount ? ` ${money(remainingAmount)} more is required.` : ''}</p></div></div>}

                <div className="payment-section-divider" />

                <h4 className="payment-customer-heading"><User size={23} />Customer Details <span className="pos-section-note">(Optional)</span></h4>
                <div className="payment-customer-fields">
                  <div className="pos-field-group">
                    <label className="pos-label" htmlFor="customer-name">Customer Name</label>
                    <div className="pos-input-with-leading"><User size={19} /><input id="customer-name" value={customerName} onChange={(event) => setCustomerName(event.target.value.slice(0, CUSTOMER_FIELD_MAX_LENGTH))} placeholder="Customer name or ID" /></div>
                  </div>
                  <div className="pos-field-group">
                    <label className="pos-label" htmlFor="customer-phone">Contact Number</label>
                    <div className="pos-input-with-leading"><Phone size={19} /><input id="customer-phone" inputMode="numeric" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value.replace(/\D/g, '').slice(0, CONTACT_NUMBER_MAX_LENGTH))} placeholder="e.g. 09171234567" /></div>
                  </div>
                  <div className="pos-field-group">
                    <label className="pos-label" htmlFor="customer-address">Delivery Address</label>
                    <div className="pos-input-with-leading"><MapPin size={19} /><input id="customer-address" value={customerAddress} onChange={(event) => setCustomerAddress(event.target.value.slice(0, DELIVERY_ADDRESS_MAX_LENGTH))} placeholder="Street, barangay, city" /></div>
                  </div>
                  <div className="pos-field-group">
                    <label className="pos-label" htmlFor="customer-email">Customer Email</label>
                    <div className="pos-input-with-leading"><Mail size={19} /><input id="customer-email" type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value.slice(0, CUSTOMER_FIELD_MAX_LENGTH))} placeholder="customer@example.com" /></div>
                  </div>
                </div>
              </section>

              <aside className="payment-summary-card">
                <header><div><ShoppingCart size={22} /><h4>Order Summary</h4></div><span>{cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}</span></header>
                <div className="payment-summary-items">
                  {cart.map((item) => (
                    <div className="payment-summary-item" key={item._id}>
                      <div className="summary-product-image">{renderProductImage(item, 'product-image')}</div>
                      <div><strong>{item.name}</strong><span>{item.sku}</span></div>
                      <div><span>Qty {item.quantity}</span><strong>{money(item.price * item.quantity)}</strong></div>
                    </div>
                  ))}
                </div>
                {pricing.discountAmount > 0 && <div className="payment-discount-line"><Tag size={19} /><span>Discount ({formatDiscountLabel(pricing.discountType, pricing.discountValue)})</span><strong>−{money(pricing.discountAmount)}</strong></div>}
                <div className="payment-summary-totals">
                  <div><span>Subtotal ({cartItemCount} items)</span><strong>{money(pricing.subtotal)}</strong></div>
                  {pricing.discountAmount > 0 && <div className="discount-row"><span>Discount</span><strong>−{money(pricing.discountAmount)}</strong></div>}
                  <div><span>VAT ({(DEFAULT_TAX_RATE * 100).toFixed(0)}%)</span><strong>{money(pricing.taxAmount)}</strong></div>
                  {pricing.deliveryFee > 0 && <div><span>Delivery Fee</span><strong>{money(pricing.deliveryFee)}</strong></div>}
                  <div className="summary-grand-total"><span>Total</span><strong>{money(pricing.total)}</strong></div>
                </div>
              </aside>
            </div>

            <footer className="pos-dialog-footer payment-footer">
              <button type="button" className="pos-btn secondary" onClick={() => setIsPaymentModalOpen(false)} disabled={isProcessingSale}>Cancel</button>
              <button type="button" className="pos-btn primary" onClick={completeSale} disabled={isConfirmingSale || isProcessingSale || isInsufficient || isTenderTooHigh} aria-busy={isProcessingSale}>{isProcessingSale ? <><LoaderCircle className="pos-button-spinner" size={17} /> Saving sale…</> : isConfirmingSale ? 'Awaiting confirmation…' : 'Complete Sale'}</button>
            </footer>
          </section>
        </div>
      )}

      {isReceiptOpen && completedSale && (
        <div className="pos-dialog-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsReceiptOpen(false); }}>
          <section className="transaction-modal pos-receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
            <div className="modal-header"><div className="modal-title-section"><div className="modal-icon receipt-icon"><CheckCircle size={22} /></div><h2 id="receipt-title">Payment Successful</h2></div><button type="button" className="modal-close-btn5" onClick={() => setIsReceiptOpen(false)} title="Close" disabled={isPrintingReceipt}><X size={20} /></button></div>
            <div className="modal-body" ref={posReceiptRef}>
              <div className="receipt-brand"><div className="receipt-brand-title">David's Home Finishing Center</div>{receiptHeader.tin && <div className="receipt-brand-subtitle">TIN: {receiptHeader.tin}</div>}<div className="receipt-brand-subtitle">{completedSale.pendingSync ? 'Cash received — pending sync' : 'Official Receipt'}</div></div>
              <div className="receipt-divider" />
              <div className="receipt-meta"><div className="receipt-value">{completedSale.pendingSync ? 'Pending server reference' : `TXN-${new Date(completedSale.createdAt || Date.now()).getFullYear()}-${String(completedSale._id || '').slice(-4).toUpperCase()}`}</div><div className="receipt-muted">{new Date(completedSale.createdAt || Date.now()).toLocaleString()}</div></div>
              <div className="receipt-divider dashed" />
              <div className="receipt-items">{completedSale.items?.map((item) => <div key={`${item.product}-${item.sku}`} className="receipt-item"><div><div className="receipt-item-name">{item.name}</div><div className="receipt-item-sub">{item.quantity} × {money(item.price)}</div></div><div className="receipt-item-right"><strong>{money(item.total)}</strong></div></div>)}</div>
              <div className="receipt-divider dashed" />
              <div className="receipt-totals">
                <div className="receipt-row"><span>Subtotal</span><span>{money(completedSale.subtotal)}</span></div>
                {Number(completedSale.discountAmount || 0) > 0 && <div className="receipt-row discount-row"><span>Discount ({formatDiscountLabel(completedSale.discountType, completedSale.discountValue)})</span><span>−{money(completedSale.discountAmount)}</span></div>}
                <div className="receipt-row"><span>VAT ({(Number(completedSale.taxRate ?? DEFAULT_TAX_RATE) * 100).toFixed(0)}%)</span><span>{money(completedSale.taxAmount)}</span></div>
                {Number(completedSale.deliveryFee || receiptMeta.deliveryFee || 0) > 0 && <div className="receipt-row"><span>Delivery Fee</span><span>{money(completedSale.deliveryFee || receiptMeta.deliveryFee)}</span></div>}
                <div className="receipt-row total"><span>TOTAL</span><span>{money(completedSale.total)}</span></div>
              </div>
              <div className="receipt-divider dashed" />
              <div className="receipt-payment">
                <div className="receipt-row"><span>Amount Tendered</span><span>{money(completedSale.amountTendered || receiptMeta.tendered)}</span></div>
                <div className="receipt-row highlight"><span>Change</span><span>{money(completedSale.changeAmount || receiptMeta.change)}</span></div>
                <div className="receipt-inline-divider receipt-private" />
                <div className="receipt-row receipt-private"><span>Customer Name</span><span>{completedSale.customerName?.trim() || 'N/A'}</span></div>
                {(completedSale.customerPhone || receiptMeta.customerPhone) && <div className="receipt-row receipt-private"><span>Contact Number</span><span>{completedSale.customerPhone || receiptMeta.customerPhone}</span></div>}
                {(completedSale.customerEmail || receiptMeta.customerEmail) && <div className="receipt-row receipt-private"><span>Email</span><span>{completedSale.customerEmail || receiptMeta.customerEmail}</span></div>}
                {(completedSale.customerAddress || receiptMeta.customerAddress) && <div className="receipt-row receipt-private"><span>Delivery Address</span><span>{completedSale.customerAddress || receiptMeta.customerAddress}</span></div>}
              </div>
              <div className="receipt-divider dashed" /><div className="receipt-footer-note"><div>Thank you for shopping!</div><div>{completedSale.pendingSync ? 'Saved on the cashier device. Server confirmation pending.' : 'This serves as your official receipt.'}</div></div>
            </div>
            <div className="modal-footer"><button type="button" className="modal-action-btn secondary" onClick={handlePrintReceipt} disabled={isPrintingReceipt} aria-busy={isPrintingReceipt}>{isPrintingReceipt ? <><LoaderCircle className="pos-button-spinner" size={16} />Preparing print...</> : <><Printer size={16} />Print Receipt</>}</button></div>
          </section>
        </div>
      )}
    </div>
  );
};

export default PointOfSale;
