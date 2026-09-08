import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ, ArrowRight, Banknote, CheckCircle, CreditCard, Eye, Mail, MapPin,
  Minus, PackageOpen, Phone, Plus, Printer, Receipt, Search, ShoppingCart, Tag,
  Trash2, User, WalletCards, X
} from 'lucide-react';
import '../CSS/CSS.css';
import '../CSS/PointOfSale.css';
import { productAPI, salesAPI } from '../../../services/api';
import { notify } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';
import {
  DEFAULT_TAX_RATE, calculateSalePricing, formatDiscountLabel, validateDiscount
} from '../../../utils/salePricing';

const DEFAULT_PRODUCT_IMAGE = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#F8FAFC"/><rect x="42" y="34" width="156" height="112" rx="18" fill="#E2E8F0"/><path d="M78 62h84l18 18v38a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12V74a12 12 0 0 1 12-12Z" fill="#071c42"/><path d="M78 62l42 24 42-24" fill="none" stroke="#F8FAFC" stroke-width="8" stroke-linejoin="round"/><path d="M120 86v44" stroke="#F8FAFC" stroke-width="8" stroke-linecap="round"/></svg>')}`;

const money = (value) => `₱${Number(value || 0).toLocaleString('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})}`;

const getStoredUser = () => {
  try {
    const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const PointOfSale = () => {
  const CUSTOMER_FIELD_MAX_LENGTH = 64;
  const DELIVERY_ADDRESS_MAX_LENGTH = 160;
  const MONEY_FIELD_MAX_LENGTH = 12;
  const CONTACT_NUMBER_MAX_LENGTH = 15;
  const CUSTOMER_NAME_PATTERN = /^[A-Za-z\s]+$/;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('name-asc');
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isPosFullscreen, setIsPosFullscreen] = useState(false);
  const [discount, setDiscount] = useState(null);
  const [discountEvents, setDiscountEvents] = useState([]);
  const [discountTypeDraft, setDiscountTypeDraft] = useState('percent');
  const [discountValueDraft, setDiscountValueDraft] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [tenderedAmount, setTenderedAmount] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [completedSale, setCompletedSale] = useState(null);
  const [receiptMeta, setReceiptMeta] = useState({});

  const posReceiptRef = useRef(null);
  const posContainerRef = useRef(null);
  const currentUser = useMemo(getStoredUser, []);
  const canApplyDiscount = currentUser?.role === 'admin'
    || currentUser?.role === 'owner'
    || Boolean(currentUser?.permissions?.applySaleDiscount);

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

  useEffect(() => {
    let mounted = true;
    const loadProducts = async () => {
      try {
        setIsLoading(true);
        const data = await productAPI.getAll();
        if (mounted) setProducts(data || []);
      } catch (error) {
        console.error('Failed to load products for POS', error);
        if (mounted) setProducts([]);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    loadProducts();
    return () => { mounted = false; };
  }, []);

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
    if (Number(product.stock || 0) <= 0) {
      notify.warning('This product is out of stock.');
      return;
    }
    setCart((currentCart) => {
      const existingItem = currentCart.find((item) => item._id === product._id);
      if (existingItem) {
        if (existingItem.quantity >= Number(product.stock || 0)) {
          notify.warning('Cannot add more than available stock.');
          return currentCart;
        }
        return currentCart.map((item) => (
          item._id === product._id ? { ...item, quantity: item.quantity + 1 } : item
        ));
      }
      return [...currentCart, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId, requestedQuantity) => {
    if (requestedQuantity <= 0) {
      setCart((currentCart) => currentCart.filter((item) => item._id !== productId));
      return;
    }
    setCart((currentCart) => currentCart.map((item) => (
      item._id === productId
        ? { ...item, quantity: Math.min(requestedQuantity, Number(item.stock || 0)) }
        : item
    )));
  };

  const clearCart = () => {
    setCart([]);
    setDiscount(null);
    setDiscountEvents([]);
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setCustomerAddress('');
    setTenderedAmount('');
    setDeliveryFee('');
  };

  const openDiscountModal = () => {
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
      notify.error('Contact number must contain no more than 15 digits.');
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
    setIsPaymentModalOpen(true);
  };

  const completeSale = async () => {
    if (!validateCustomerDetails()) return;
    if (!tenderedAmount || !Number.isFinite(tenderedValue) || tenderedValue < pricing.total) {
      notify.error(`Insufficient amount. Remaining: ${money(remainingAmount)}.`);
      return;
    }
    try {
      setIsProcessingSale(true);
      const sale = await salesAPI.complete({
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
      });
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
      clearCart();
      notify.success('Sale completed successfully!');
      const updatedProducts = await productAPI.getAll();
      setProducts(updatedProducts || []);
    } catch (error) {
      console.error('Failed to complete sale', error);
      notify.error(error.response?.data?.message || 'Failed to complete sale.');
    } finally {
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
    if (!posReceiptRef.current) return;
    const printWindow = window.open('', '_blank', 'width=380,height=700');
    if (!printWindow) {
      notify.error('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }
    printWindow.document.write(`<!doctype html><html><head><title>Receipt</title><style>
      @page{size:58mm auto;margin:0}*{box-sizing:border-box}body{width:58mm;margin:0;padding:3mm;font:11px/1.35 Consolas,monospace;color:#000}
      .receipt-brand,.receipt-meta,.receipt-footer-note{text-align:center}.receipt-brand-title{font-size:13px;font-weight:800}.receipt-divider{border-top:1px dashed #000;margin:7px 0}
      .receipt-item,.receipt-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin:3px 0}.receipt-item-right,.receipt-row span:last-child{text-align:right}
      .receipt-row.total{font-size:13px;font-weight:800;border-top:1px solid #000;padding-top:5px}.modal-footer{display:none}
    </style></head><body>${posReceiptRef.current.innerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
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
        <div className="pos-toolbar">
          <div className="pos-search-bar">
            <Search size={19} className="search-icon" />
            <input type="search" placeholder="Search products by name, SKU, or category..." value={searchQuery}
              onChange={(event) => setSearchQuery(sanitizeSearchInput(event.target.value))}
              className="pos-search-input" maxLength={SEARCH_MAX_LENGTH} />
          </div>
          <label className="pos-sort-control">
            <ArrowDownAZ size={18} />
            <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} aria-label="Sort products">
              <option value="name-asc">Name A–Z</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </label>
        </div>

        <div className="category-filters" aria-label="Product categories">
          {categories.map((category) => (
            <button type="button" key={category} className={`category-btn ${selectedCategory === category ? 'active' : ''}`}
              onClick={() => setSelectedCategory(category)}>{category}</button>
          ))}
        </div>

        <div className="product-grid">
          {isLoading ? (
            <div className="pos-empty-state"><PackageOpen size={42} /><strong>Loading products...</strong></div>
          ) : filteredProducts.length === 0 ? (
            <div className="pos-empty-state"><PackageOpen size={42} /><strong>No products found</strong><span>Try a different search or category.</span></div>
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
            <div className="empty-cart"><ShoppingCart size={46} /><p className="empty-cart-title">Cart is empty</p><p className="empty-cart-subtitle">Add products to start a sale.</p></div>
          ) : (
            <div className="cart-items">
              {cart.map((item) => (
                <article key={item._id} className="cart-item">
                  <div className="cart-item-image">{renderProductImage(item, 'product-image')}</div>
                  <div className="cart-item-info">
                    <h4 className="cart-item-name">{item.name}</h4><p className="cart-item-sku">{item.sku}</p><strong className="cart-item-price">{money(item.price)}</strong>
                    <div className="quantity-controls">
                      <button type="button" className="qty-btn" onClick={() => updateQuantity(item._id, item.quantity - 1)} aria-label={`Decrease ${item.name}`}><Minus size={14} /></button>
                      <input type="number" value={item.quantity} onChange={(event) => updateQuantity(item._id, Number.parseInt(event.target.value, 10) || 0)}
                        className="qty-input-box" min="1" max={item.stock} aria-label={`${item.name} quantity`} />
                      <button type="button" className="qty-btn" onClick={() => updateQuantity(item._id, item.quantity + 1)} aria-label={`Increase ${item.name}`}><Plus size={14} /></button>
                    </div>
                  </div>
                  <strong className="cart-item-total">{money(item.price * item.quantity)}</strong>
                  <button type="button" className="remove-btn" onClick={() => updateQuantity(item._id, 0)} aria-label={`Remove ${item.name}`}><X size={15} /></button>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="cart-checkout">
          {canApplyDiscount && cart.length > 0 && (
            <button type="button" className={`discount-trigger ${discount ? 'has-discount' : ''}`} onClick={openDiscountModal}>
              <Tag size={19} />
              <span>
                <strong>{discount ? `Discount (${formatDiscountLabel(discount.type, discount.value)})` : 'Add discount'}</strong>
                {discount && <small>Edit or remove discount</small>}
              </span>
              {discount ? <strong className="discount-trigger-amount">−{money(pricing.discountAmount)}</strong> : <ArrowRight size={18} />}
            </button>
          )}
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
              <div className="payment-form-column">
                <section className="payment-card">
                  <h4><WalletCards size={19} />Payment Details</h4>
                  <label className="pos-label" htmlFor="payment-total">Total Amount</label>
                  <div className="pos-input-with-leading readonly"><CreditCard size={17} /><span>₱</span><input id="payment-total" value={pricing.total.toFixed(2)} readOnly /></div>
                  <label className="pos-label" htmlFor="amount-received">Amount Received (Tendered)</label>
                  <div className="pos-input-with-leading"><Banknote size={17} /><span>₱</span><input id="amount-received" type="number" min="0" step="0.01" value={tenderedAmount} onChange={(event) => updateMoneyInput(event.target.value, setTenderedAmount)} placeholder="0.00" autoFocus /></div>
                  <label className="pos-label" htmlFor="change-amount">Change</label>
                  <div className="pos-input-with-leading readonly"><Receipt size={17} /><span>₱</span><input id="change-amount" value={changeAmount.toFixed(2)} readOnly /></div>
                  <label className="pos-label" htmlFor="delivery-fee">Delivery Fee <span className="pos-section-note">(Optional)</span></label>
                  <div className="pos-input-with-leading"><MapPin size={17} /><span>₱</span><input id="delivery-fee" type="number" min="0" step="0.01" value={deliveryFee} onChange={(event) => updateMoneyInput(event.target.value, setDeliveryFee)} placeholder="0.00" /></div>
                  {isInsufficient && <div className="insufficient-alert"><span>!</span><div><strong>Insufficient Amount</strong><p>Please enter the amount received.{tenderedAmount ? ` ${money(remainingAmount)} more is required.` : ''}</p></div></div>}
                </section>

                <section className="payment-card customer-card">
                  <h4><User size={19} />Customer Details <span className="pos-section-note">(Optional)</span></h4>
                  <label className="pos-label" htmlFor="customer-name">Customer Name</label>
                  <div className="pos-input-with-leading"><User size={17} /><input id="customer-name" value={customerName} onChange={(event) => setCustomerName(event.target.value.slice(0, CUSTOMER_FIELD_MAX_LENGTH))} placeholder="Customer name or ID" /></div>
                  <label className="pos-label" htmlFor="customer-phone">Contact Number</label>
                  <div className="pos-input-with-leading"><Phone size={17} /><input id="customer-phone" inputMode="numeric" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value.replace(/\D/g, '').slice(0, CONTACT_NUMBER_MAX_LENGTH))} placeholder="e.g. 09171234567" /></div>
                  <label className="pos-label" htmlFor="customer-address">Delivery Address</label>
                  <div className="pos-input-with-leading"><MapPin size={17} /><input id="customer-address" value={customerAddress} onChange={(event) => setCustomerAddress(event.target.value.slice(0, DELIVERY_ADDRESS_MAX_LENGTH))} placeholder="Street, barangay, city" /></div>
                  <label className="pos-label" htmlFor="customer-email">Customer Email</label>
                  <div className="pos-input-with-leading"><Mail size={17} /><input id="customer-email" type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value.slice(0, CUSTOMER_FIELD_MAX_LENGTH))} placeholder="customer@example.com" /></div>
                </section>
              </div>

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
              <button type="button" className="pos-btn primary" onClick={completeSale} disabled={isProcessingSale || isInsufficient}>{isProcessingSale ? 'Processing...' : 'Complete Sale'}</button>
            </footer>
          </section>
        </div>
      )}

      {isReceiptOpen && completedSale && (
        <div className="pos-dialog-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsReceiptOpen(false); }}>
          <section className="transaction-modal pos-receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
            <div className="modal-header"><div className="modal-title-section"><div className="modal-icon receipt-icon"><CheckCircle size={22} /></div><h2 id="receipt-title">Payment Successful</h2></div><button type="button" className="modal-close-btn5" onClick={() => setIsReceiptOpen(false)} title="Close"><X size={20} /></button></div>
            <div className="modal-body" ref={posReceiptRef}>
              <div className="receipt-brand"><div className="receipt-brand-title">David's Home Finishing Center</div><div className="receipt-brand-subtitle">Official Receipt</div></div>
              <div className="receipt-divider" />
              <div className="receipt-meta"><div className="receipt-value">{`TXN-${new Date(completedSale.createdAt || Date.now()).getFullYear()}-${String(completedSale._id || '').slice(-4).toUpperCase()}`}</div><div className="receipt-muted">{new Date(completedSale.createdAt || Date.now()).toLocaleString()}</div></div>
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
                <div className="receipt-inline-divider" />
                <div className="receipt-row"><span>Customer Name</span><span>{completedSale.customerName || 'Walk-in Customer'}</span></div>
                {(completedSale.customerPhone || receiptMeta.customerPhone) && <div className="receipt-row"><span>Contact Number</span><span>{completedSale.customerPhone || receiptMeta.customerPhone}</span></div>}
                {(completedSale.customerEmail || receiptMeta.customerEmail) && <div className="receipt-row"><span>Email</span><span>{completedSale.customerEmail || receiptMeta.customerEmail}</span></div>}
                {(completedSale.customerAddress || receiptMeta.customerAddress) && <div className="receipt-row"><span>Delivery Address</span><span>{completedSale.customerAddress || receiptMeta.customerAddress}</span></div>}
              </div>
              <div className="receipt-divider dashed" /><div className="receipt-footer-note"><div>Thank you for shopping!</div><div>This serves as your official receipt.</div></div>
            </div>
            <div className="modal-footer"><button type="button" className="modal-action-btn secondary" onClick={handlePrintReceipt}><Printer size={16} />Print Receipt</button></div>
          </section>
        </div>
      )}
    </div>
  );
};

export default PointOfSale;
