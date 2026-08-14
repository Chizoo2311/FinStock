import React, { useEffect, useRef, useState } from 'react';
import { Search, ShoppingCart, User, DollarSign, CreditCard, Smartphone, X, Receipt, CheckCircle, Printer, Mail, Eye, ChevronDown, Phone, MapPin } from 'lucide-react';
import '../CSS/CSS.css';
import '../CSS/PointOfSale.css';
import { productAPI, salesAPI } from '../../../services/api';
import { notify, promptInput } from '../../../services/notify';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';

const DEFAULT_PRODUCT_IMAGE = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect width="240" height="180" rx="24" fill="#F8FAFC"/><rect x="42" y="34" width="156" height="112" rx="18" fill="#E2E8F0"/><path d="M78 62h84l18 18v38a12 12 0 0 1-12 12H78a12 12 0 0 1-12-12V74a12 12 0 0 1 12-12Z" fill="#1E3A8A"/><path d="M78 62l42 24 42-24" fill="none" stroke="#F8FAFC" stroke-width="8" stroke-linejoin="round"/><path d="M120 86v44" stroke="#F8FAFC" stroke-width="8" stroke-linecap="round"/><path d="M24 146h192" stroke="#CBD5E1" stroke-width="8" stroke-linecap="round"/></svg>')}`;

const PointOfSale = () => {
  const CUSTOMER_FIELD_MAX_LENGTH = 64;
  const DELIVERY_ADDRESS_MAX_LENGTH = 160;
  const TENDERED_AMOUNT_MAX_LENGTH = 12;
  const DELIVERY_FEE_MAX_LENGTH = 12;
  const CONTACT_NUMBER_MAX_LENGTH = 15;
  const CUSTOMER_NAME_PATTERN = /^[A-Za-z\s]+$/;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const CONTACT_NUMBER_PATTERN = /^\d+$/;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isSaleConfirmOpen, setIsSaleConfirmOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isPosFullscreen, setIsPosFullscreen] = useState(false);
  const [tenderedAmount, setTenderedAmount] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('');
  const [completedSale, setCompletedSale] = useState(null);
  const [pendingSalePayload, setPendingSalePayload] = useState(null);
  const [receiptMeta, setReceiptMeta] = useState({ tendered: 0, change: 0, paymentMethod: 'Cash', deliveryFee: 0 });
  const [showPaymentMethodDD, setShowPaymentMethodDD] = useState(false);
  const [isEmailingReceipt, setIsEmailingReceipt] = useState(false);
  const paymentDDRef = useRef(null);
  const posReceiptRef = useRef(null);
  const posContainerRef = useRef(null);
  const isUsableProductImage = (image) => {
    const value = String(image || '').trim();
    return Boolean(value) && value !== DEFAULT_PRODUCT_IMAGE;
  };

  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))];

  const handlePrintReceipt = () => {
    const content = posReceiptRef.current;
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
      </style>
      </head><body>${content.innerHTML}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 300);
  };

  const paymentMethodOptions = [
    { value: 'Cash', label: 'Cash' },
    { value: 'Card', label: 'Credit/Debit Card' },
    { value: 'Online', label: 'Online Payment' },
  ];

  const getPaymentLabel = (val) => {
    const opt = paymentMethodOptions.find((o) => o.value === val);
    return opt ? opt.label : val;
  };

  // Close payment method dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (paymentDDRef.current && !paymentDDRef.current.contains(e.target)) {
        setShowPaymentMethodDD(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadProducts = async () => {
      try {
        setIsLoading(true);
        const data = await productAPI.getAll();
        if (!mounted) return;
        setProducts(data || []);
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

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         product.sku.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const addToCart = (product) => {
    if ((product.stock || 0) <= 0) {
      notify.warning('This product is out of stock.');
      return;
    }
    const existingItem = cart.find(item => item._id === product._id);
    if (existingItem) {
      if (existingItem.quantity >= (product.stock || 0)) {
        notify.warning('Cannot add more than available stock.');
        return;
      }
      setCart(cart.map(item =>
        item._id === product._id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setCart([...cart, { ...product, quantity: 1 }]);
    }
  };

  const updateQuantity = (productId, newQuantity) => {
    const product = cart.find((item) => item._id === productId);
    const maxQty = product?.stock || 0;
    const safeQty = Math.min(Math.max(0, newQuantity), maxQty);
    setCart(cart.map(item =>
      item._id === productId ? { ...item, quantity: safeQty } : item
    ));
  };

  const removeFromCart = (productId) => {
    setCart(cart.filter(item => item._id !== productId));
  };

  const calculateSubtotal = () => {
    return cart.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  const VAT_RATE = 0.12;

  const calculateVat = () => {
    return calculateSubtotal() * VAT_RATE;
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateVat() + Number(deliveryFee || 0);
  };

  const calculateChange = (tendered = tenderedAmount) => {
    const tenderedValue = Number(tendered || 0);
    return Math.max(0, tenderedValue - calculateTotal());
  };

  const clearCart = () => {
    setCart([]);
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setCustomerAddress('');
    setTenderedAmount('');
    setDeliveryFee('');
  };

  const validateCustomerName = (value) => {
    const trimmedValue = value.trim();

    if (!trimmedValue) return true;
    if (trimmedValue.length > CUSTOMER_FIELD_MAX_LENGTH) {
      notify.error(`Customer name must not exceed ${CUSTOMER_FIELD_MAX_LENGTH} characters.`);
      return false;
    }
    if (!CUSTOMER_NAME_PATTERN.test(trimmedValue)) {
      notify.error('Customer name can contain letters and spaces only.');
      return false;
    }

    return true;
  };

  const validateCustomerEmail = (value) => {
    const trimmedValue = value.trim().toLowerCase();

    if (!trimmedValue) return true;
    if (trimmedValue.length > CUSTOMER_FIELD_MAX_LENGTH) {
      notify.error(`Customer email must not exceed ${CUSTOMER_FIELD_MAX_LENGTH} characters.`);
      return false;
    }
    if (!EMAIL_PATTERN.test(trimmedValue)) {
      notify.error('Enter a valid customer email address.');
      return false;
    }

    return true;
  };

  const validateCustomerPhone = (value) => {
    const trimmedValue = value.trim();

    if (!trimmedValue) return true;
    if (trimmedValue.length > CONTACT_NUMBER_MAX_LENGTH) {
      notify.error(`Contact number must not exceed ${CONTACT_NUMBER_MAX_LENGTH} digits.`);
      return false;
    }
    if (!CONTACT_NUMBER_PATTERN.test(trimmedValue)) {
      notify.error('Contact number must contain digits only.');
      return false;
    }

    return true;
  };

  const validateCustomerAddress = (value) => {
    const trimmedValue = value.trim();

    if (!trimmedValue) return true;
    if (trimmedValue.length > DELIVERY_ADDRESS_MAX_LENGTH) {
      notify.error(`Delivery address must not exceed ${DELIVERY_ADDRESS_MAX_LENGTH} characters.`);
      return false;
    }

    return true;
  };

  const handleCustomerNameChange = (e) => {
    const nextValue = e.target.value.slice(0, CUSTOMER_FIELD_MAX_LENGTH);
    setCustomerName(nextValue);
  };

  const handleCustomerEmailChange = (e) => {
    const nextValue = e.target.value.slice(0, CUSTOMER_FIELD_MAX_LENGTH);
    setCustomerEmail(nextValue);
  };

  const handleCustomerPhoneChange = (e) => {
    const nextValue = e.target.value.replace(/\D/g, '').slice(0, CONTACT_NUMBER_MAX_LENGTH);
    setCustomerPhone(nextValue);
  };

  const handleCustomerAddressChange = (e) => {
    const nextValue = e.target.value.slice(0, DELIVERY_ADDRESS_MAX_LENGTH);
    setCustomerAddress(nextValue);
  };

  const handleTenderedAmountChange = (e) => {
    const nextValue = e.target.value;
    if (nextValue === '') {
      setTenderedAmount('');
      return;
    }

    if (!/^\d*\.?\d{0,2}$/.test(nextValue)) {
      return;
    }

    if (nextValue.length > TENDERED_AMOUNT_MAX_LENGTH) {
      return;
    }

    setTenderedAmount(nextValue);
  };

  const handleDeliveryFeeChange = (e) => {
    const nextValue = e.target.value;
    if (nextValue === '') {
      setDeliveryFee('');
      return;
    }

    if (!/^\d*\.?\d{0,2}$/.test(nextValue)) {
      return;
    }

    if (nextValue.length > DELIVERY_FEE_MAX_LENGTH) {
      return;
    }

    setDeliveryFee(nextValue);
  };

  const validateDeliveryFee = (value) => {
    if (value === '') return true;
    if (value.length > DELIVERY_FEE_MAX_LENGTH) {
      notify.error(`Delivery fee must not exceed ${DELIVERY_FEE_MAX_LENGTH} characters.`);
      return false;
    }

    const parsedValue = Number(value);
    if (!Number.isFinite(parsedValue) || parsedValue < 0) {
      notify.error('Enter a valid delivery fee amount.');
      return false;
    }

    return true;
  };

  const validateTenderedAmount = (value) => {
    if (value === '') {
      notify.error('Enter the amount received.');
      return false;
    }

    if (value.length > TENDERED_AMOUNT_MAX_LENGTH) {
      notify.error(`Amount received must not exceed ${TENDERED_AMOUNT_MAX_LENGTH} characters.`);
      return false;
    }

    const parsedValue = Number(value);
    if (!Number.isFinite(parsedValue)) {
      notify.error('Enter a valid amount received.');
      return false;
    }

    if (parsedValue <= 0) {
      notify.error('Amount received must be greater than zero.');
      return false;
    }

    const totalAmount = calculateTotal();
    if (parsedValue < totalAmount) {
      notify.error(`Insufficient amount. Remaining: ₱${(totalAmount - parsedValue).toFixed(2)}.`);
      return false;
    }

    return true;
  };

  const openPaymentModal = () => {
    if (cart.length === 0) {
      notify.info('Cart is empty. Add products to start a sale.');
      return;
    }
    setIsPaymentModalOpen(true);
  };

  const completeSale = () => {
    const normalizedCustomerName = customerName.trim();
    const normalizedCustomerEmail = customerEmail.trim().toLowerCase();
    const normalizedCustomerPhone = customerPhone.trim();
    const normalizedCustomerAddress = customerAddress.trim();
    if (
      !validateCustomerName(normalizedCustomerName)
      || !validateCustomerEmail(normalizedCustomerEmail)
      || !validateCustomerPhone(normalizedCustomerPhone)
      || !validateCustomerAddress(normalizedCustomerAddress)
    ) {
      return;
    }
    if (!validateDeliveryFee(deliveryFee)) {
      return;
    }
    if (!validateTenderedAmount(tenderedAmount)) {
      return;
    }

    const normalizedTendered = Number(tenderedAmount);
    const normalizedDeliveryFee = Number(deliveryFee || 0);
    const normalizedChange = calculateChange();

    setPendingSalePayload({
      items: cart.map((item) => ({
        productId: item._id,
        quantity: item.quantity
      })),
      customerName: normalizedCustomerName || undefined,
      customerEmail: normalizedCustomerEmail || undefined,
      customerPhone: normalizedCustomerPhone || undefined,
      customerAddress: normalizedCustomerAddress || undefined,
      paymentMethod,
      deliveryFee: normalizedDeliveryFee,
      amountTendered: normalizedTendered,
      changeAmount: normalizedChange,
      totalAmount: calculateTotal()
    });
    setIsPaymentModalOpen(false);
    setIsSaleConfirmOpen(true);
  };

  const submitCompletedSale = async () => {
    if (!pendingSalePayload) return;

    try {
      setIsProcessingSale(true);
      setIsSaleConfirmOpen(false);

      const sale = await salesAPI.complete({
        items: pendingSalePayload.items,
        customerName: pendingSalePayload.customerName,
        customerEmail: pendingSalePayload.customerEmail,
        customerPhone: pendingSalePayload.customerPhone,
        customerAddress: pendingSalePayload.customerAddress,
        paymentMethod: pendingSalePayload.paymentMethod,
        deliveryFee: pendingSalePayload.deliveryFee,
        amountTendered: pendingSalePayload.amountTendered,
        changeAmount: pendingSalePayload.changeAmount
      });
      setCompletedSale(sale);
      setReceiptMeta({
        tendered: pendingSalePayload.amountTendered,
        change: pendingSalePayload.changeAmount,
        paymentMethod: pendingSalePayload.paymentMethod,
        deliveryFee: pendingSalePayload.deliveryFee
      });
      setIsPaymentModalOpen(false);
      setIsReceiptOpen(true);
      setPendingSalePayload(null);
      notify.success('Sale completed successfully!');
      clearCart();
      const updated = await productAPI.getAll();
      setProducts(updated || []);
    } catch (error) {
      console.error('Failed to complete sale', error);
      notify.error(error.response?.data?.message || 'Failed to complete sale.');
    } finally {
      setIsProcessingSale(false);
    }
  };

  const totalAmount = calculateTotal();
  const tenderedValue = Number(tenderedAmount || 0);
  const remainingAmount = Math.max(0, totalAmount - tenderedValue);
  const changeAmount = Math.max(0, tenderedValue - totalAmount);
  const isInsufficient = tenderedValue < totalAmount;

  const handleEmailReceipt = async () => {
    if (!completedSale || isEmailingReceipt) return;

    let recipientEmail = String(completedSale.customerEmail || customerEmail || '').trim().toLowerCase();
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

    if (!validateCustomerEmail(recipientEmail)) {
      return;
    }

    try {
      setIsEmailingReceipt(true);
      await salesAPI.emailReceipt(completedSale._id, { email: recipientEmail });
      setCompletedSale((current) => (
        current ? { ...current, customerEmail: recipientEmail } : current
      ));
      setCustomerEmail(recipientEmail);
      notify.success(`Receipt sent to ${recipientEmail}.`);
    } catch (error) {
      notify.error(error.response?.data?.message || 'Failed to email receipt.');
    } finally {
      setIsEmailingReceipt(false);
    }
  };

  const togglePosFullscreen = async () => {
    try {
      if (!document.fullscreenEnabled || !posContainerRef.current) {
        notify.error('Fullscreen mode is not available in this browser.');
        return;
      }

      if (document.fullscreenElement === posContainerRef.current) {
        await document.exitFullscreen();
        return;
      }

      await posContainerRef.current.requestFullscreen();
    } catch (error) {
      console.error('Failed to toggle POS fullscreen', error);
      notify.error('Failed to open full view.');
    }
  };

  return (
    <div
      ref={posContainerRef}
      className={`pos-container ${isPosFullscreen ? 'pos-container-fullscreen' : ''}`}
    >
      {/* Left Section - Product Catalog */}
      <div className="pos-left">
        {/* Search Bar */}
        <div className="pos-search-bar">
          <Search size={20} className="search-icon" />
          <input
            type="text"
            placeholder="Search by product name or SKU..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(sanitizeSearchInput(e.target.value))}
            className="pos-search-input"
            maxLength={SEARCH_MAX_LENGTH}
          />
        </div>

        {/* Category Filters */}
        <div className="category-filters">
          {categories.map((category) => (
            <button
              key={category}
              className={`category-btn ${selectedCategory === category ? 'active' : ''}`}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        <div className="product-grid">
          {isLoading ? (
            <div className="empty-cart">
              <p className="empty-cart-title">Loading products...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-cart">
              <p className="empty-cart-title">No products found</p>
              <p className="empty-cart-subtitle">Try a different search or category</p>
            </div>
          ) : (
            filteredProducts.map((product) => (
              <div key={product._id} className="product-card" onClick={() => addToCart(product)}>
                {isUsableProductImage(product.productImages?.[0]) ? (
                  <div className="product-image-frame">
                    <img
                      src={product.productImages[0]}
                      alt={product.name}
                      className="product-image"
                    />
                  </div>
                ) : (
                  <div className="product-image-placeholder">
                    <svg width="60" height="60" viewBox="0 0 60 60" fill="none">
                      <path d="M30 10L40 20L30 30L20 20L30 10Z" fill="#94a3b8" fillOpacity="0.3" />
                      <path d="M30 30L40 40L30 50L20 40L30 30Z" fill="#94a3b8" fillOpacity="0.5" />
                      <path d="M20 20L30 30L20 40L10 30L20 20Z" fill="#94a3b8" fillOpacity="0.4" />
                      <path d="M40 20L50 30L40 40L30 30L40 20Z" fill="#94a3b8" fillOpacity="0.4" />
                    </svg>
                  </div>
                )}
                <div className="product-info">
                  <h3 className="product-name">{product.name}</h3>
                  <p className="product-sku">{product.sku}</p>
                  <div className="product-footer">
                    <span className="product-price">₱{product.price.toFixed(2)}</span>
                    <span className="product-stock">{product.stock} left</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right Section - Cart */}
      <div className="pos-right">
        <div className="cart-header">
          <ShoppingCart size={20} />
          <h2>Current Order</h2>
          <div className="cart-header-actions">
            <span className="cart-badge">{cart.length} items</span>
            <button
              type="button"
              className="full-view-btn"
              onClick={togglePosFullscreen}
            >
              <Eye size={14} /> {isPosFullscreen ? 'Exit Full View' : 'Full View'}
            </button>
          </div>
        </div>

        {/* Cart Items */}
        <div className="cart-items-container">
          {cart.length === 0 ? (
            <div className="empty-cart">
              <ShoppingCart size={48} color="#cbd5e1" />
              <p className="empty-cart-title">Cart is empty</p>
              <p className="empty-cart-subtitle">Add products to start a sale</p>
            </div>
          ) : (
            <div className="cart-items">
              {cart.map((item) => (
                <div key={item._id} className="cart-item">
                  <div className="cart-item-info">
                    <h4 className="cart-item-name">{item.name}</h4>
                    <p className="cart-item-sku">{item.sku}</p>
                    <p className="cart-item-price">₱{item.price.toFixed(2)}</p>
                  </div>
                  <div className="cart-item-actions">
                    <div className="quantity-controls">
                      <button
                        className="qty-btn"
                        onClick={() => updateQuantity(item._id, item.quantity - 1)}
                      >
                        -
                      </button>
                      <input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => updateQuantity(item._id, parseInt(e.target.value) || 0)}
                        className="qty-input-box"
                        min="0"
                      />
                      <button
                        className="qty-btn"
                        onClick={() => updateQuantity(item._id, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <div className="cart-item-total">
                      ₱{(item.price * item.quantity).toFixed(2)}
                    </div>
                  </div>
                  <button
                    className="remove-btn"
                    onClick={() => removeFromCart(item._id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Totals */}
        <div className="cart-totals">
          <div className="total-row subtotal">
            <span>Subtotal</span>
            <span>₱{calculateSubtotal().toFixed(2)}</span>
          </div>
          <div className="total-row vat">
            <span>VAT (12%)</span>
            <span>₱{calculateVat().toFixed(2)}</span>
          </div>
          {Number(deliveryFee || 0) > 0 && (
            <div className="total-row vat">
              <span>Delivery Fee</span>
              <span>₱{Number(deliveryFee || 0).toFixed(2)}</span>
            </div>
          )}
          <div className="total-row grand-total">
            <span>Total</span>
            <span>₱{calculateTotal().toFixed(2)}</span>
          </div>
        </div>

        {/* Payment Methods */}
        <div className="payment-methods">
          <button className={`payment-btn ${paymentMethod === 'Cash' ? 'active' : ''}`} onClick={() => setPaymentMethod('Cash')}>
            <DollarSign size={20} />
            <span>Cash</span>
          </button>
          <button className={`payment-btn ${paymentMethod === 'Card' ? 'active' : ''}`} onClick={() => setPaymentMethod('Card')}>
            <CreditCard size={20} />
            <span>Card</span>
          </button>
          <button className={`payment-btn ${paymentMethod === 'Online' ? 'active' : ''}`} onClick={() => setPaymentMethod('Online')}>
            <Smartphone size={20} />
            <span>Online</span>
          </button>
        </div>

        {/* Complete Sale Button */}
        <button className="complete-sale-btn" onClick={openPaymentModal} disabled={isProcessingSale}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <rect x="3" y="4" width="14" height="13" rx="2" stroke="currentColor" fill="none" strokeWidth="1.5" />
            <path d="M7 4V3C7 2.44772 7.44772 2 8 2H12C12.5523 2 13 2.44772 13 3V4" stroke="currentColor" strokeWidth="1.5" fill="none" />
            <line x1="3" y1="8" x2="17" y2="8" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          {isProcessingSale ? 'Processing...' : 'Complete Sale'}
        </button>
      </div>

      {isSaleConfirmOpen && pendingSalePayload && (
        <>
          <div className="pos-modal-overlay" onClick={() => {
            setIsSaleConfirmOpen(false);
            setIsPaymentModalOpen(true);
          }} />
          <div className="pos-modal pos-confirm-modal">
            <div className="pos-modal-header">
              <div>
                <h3>Complete this sale?</h3>
                <p>You are about to record a sale for <span className="accent">₱{pendingSalePayload.totalAmount.toFixed(2)}</span>.</p>
              </div>
            </div>

            <div className="pos-modal-body">
              <div className="pos-confirm-summary">
                <div className="pos-confirm-row">
                  <span>Items</span>
                  <strong>{cart.length}</strong>
                </div>
                <div className="pos-confirm-row">
                  <span>Payment Method</span>
                  <strong>{pendingSalePayload.paymentMethod}</strong>
                </div>
                {pendingSalePayload.customerPhone && (
                  <div className="pos-confirm-row">
                    <span>Contact Number</span>
                    <strong>{pendingSalePayload.customerPhone}</strong>
                  </div>
                )}
                {pendingSalePayload.customerAddress && (
                  <div className="pos-confirm-row">
                    <span>Delivery Address</span>
                    <strong>{pendingSalePayload.customerAddress}</strong>
                  </div>
                )}
                <div className="pos-confirm-row">
                  <span>Delivery Fee</span>
                  <strong>₱{Number(pendingSalePayload.deliveryFee || 0).toFixed(2)}</strong>
                </div>
                <div className="pos-confirm-row">
                  <span>Amount Tendered</span>
                  <strong>₱{pendingSalePayload.amountTendered.toFixed(2)}</strong>
                </div>
                <div className="pos-confirm-row">
                  <span>Change</span>
                  <strong>₱{pendingSalePayload.changeAmount.toFixed(2)}</strong>
                </div>
              </div>
            </div>

            <div className="pos-modal-footer">
              <button
                className="pos-btn secondary"
                onClick={() => {
                  setIsSaleConfirmOpen(false);
                  setIsPaymentModalOpen(true);
                }}
                disabled={isProcessingSale}
              >
                Cancel
              </button>
              <button
                className="pos-btn primary"
                onClick={submitCompletedSale}
                disabled={isProcessingSale}
              >
                {isProcessingSale ? 'Processing...' : 'Complete Sale'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Payment Modal */}
      {isPaymentModalOpen && (
        <>
          <div className="pos-modal-overlay" onClick={() => setIsPaymentModalOpen(false)} />
          <div className="pos-modal">
            <div className="pos-modal-header">
              <div>
                <h3>Complete Payment</h3>
                <p>Total amount: <span className="accent">₱{totalAmount.toFixed(2)}</span></p>
              </div>
              {/* Removed small close button beside total per UX request */}
            </div>

            <div className="pos-modal-body">
              <label className="pos-label">Delivery Fee (Optional)</label>
              <input
                type="number"
                className="pos-input pos-payment-input"
                placeholder="₱ 0.00"
                value={deliveryFee}
                onChange={handleDeliveryFeeChange}
                max="999999999.99"
                min="0"
                step="0.01"
              />

              <label className="pos-label">Payment Method</label>
              <div className="filter-dropdown-container" ref={paymentDDRef}>
                <button
                  type="button"
                  className={`filter-dropdown-btn ${(paymentMethod || showPaymentMethodDD) ? 'active' : ''}`}
                  onClick={() => setShowPaymentMethodDD(!showPaymentMethodDD)}
                >
                  <span>{getPaymentLabel(paymentMethod)}</span>
                  <ChevronDown size={16} className="chevron-icon" />
                </button>
                {showPaymentMethodDD && (
                  <div className="filter-dropdown-menu">
                    {paymentMethodOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`filter-dropdown-item ${paymentMethod === opt.value ? 'active' : ''}`}
                        onClick={() => {
                          setPaymentMethod(opt.value);
                          setShowPaymentMethodDD(false);
                        }}
                      >
                        {paymentMethod === opt.value && <span className="checkmark">✓</span>}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <>
                <label className="pos-label">Amount Received (Tendered)</label>
                <input
                  type="number"
                  className="pos-input pos-payment-input"
                  placeholder="₱ 0.00"
                  value={tenderedAmount}
                  onChange={handleTenderedAmountChange}
                  max="999999999.99"
                  min="0"
                  step="0.01"
                />
                <div className={`pos-change-card ${isInsufficient ? 'insufficient' : 'sufficient'}`}>
                  <div className="pos-change-label">{isInsufficient ? 'Insufficient Amount' : 'Change'}</div>
                  <div className="pos-change-value">₱{(isInsufficient ? remainingAmount : changeAmount).toFixed(2)}</div>
                </div>
              </>

              <label className="pos-label">Customer Name (Optional)</label>
              <div className="pos-input-with-icon pos-customer-input">
                <input
                  type="text"
                  className="pos-input pos-customer-field"
                  placeholder="Customer name or ID"
                  value={customerName}
                  onChange={handleCustomerNameChange}
                  maxLength={CUSTOMER_FIELD_MAX_LENGTH}
                />
                <User size={16} />
              </div>

              <label className="pos-label">Contact Number (Optional)</label>
              <div className="pos-input-with-icon pos-customer-input">
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="pos-input pos-customer-field"
                  placeholder="e.g. 09171234567"
                  value={customerPhone}
                  onChange={handleCustomerPhoneChange}
                  maxLength={CONTACT_NUMBER_MAX_LENGTH}
                />
                <Phone size={16} />
              </div>

              <label className="pos-label">Delivery Address (Optional)</label>
              <div className="pos-input-with-icon pos-customer-input">
                <input
                  type="text"
                  className="pos-input pos-customer-field"
                  placeholder="Street, barangay, city"
                  value={customerAddress}
                  onChange={handleCustomerAddressChange}
                  maxLength={DELIVERY_ADDRESS_MAX_LENGTH}
                />
                <MapPin size={16} />
              </div>

              <label className="pos-label">Customer Email (Optional)</label>
              <div className="pos-input-with-icon pos-customer-input">
                <input
                  type="email"
                  className="pos-input pos-customer-field"
                  placeholder="customer@example.com"
                  value={customerEmail}
                  onChange={handleCustomerEmailChange}
                  maxLength={CUSTOMER_FIELD_MAX_LENGTH}
                />
                <Mail size={16} />
              </div>
            </div>

            <div className="pos-modal-footer">
              <button className="pos-btn secondary" onClick={() => setIsPaymentModalOpen(false)}>
                Cancel
              </button>
              <button
                className="pos-btn primary"
                onClick={completeSale}
                disabled={isProcessingSale || isInsufficient}
              >
                {isProcessingSale ? 'Processing...' : 'Complete Sale'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Receipt Modal */}
      {isReceiptOpen && completedSale && (
        <>
          <div className="pos-modal-overlay modal-overlay" onClick={() => setIsReceiptOpen(false)} />
          <div className="transaction-modal pos-receipt-modal">
            <div className="modal-header">
              <div className="modal-title-section">
                <div className="modal-icon receipt-icon">
                  <CheckCircle size={22} />
                </div>
                <h2>Payment Successful</h2>
              </div>
              <button className="modal-close-btn5" onClick={() => setIsReceiptOpen(false)} title="Close">
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" ref={posReceiptRef}>
              <div className="receipt-brand">
                <div className="receipt-brand-title">David's Home Finishing Center</div>
                <div className="receipt-brand-subtitle">Official Receipt</div>
              </div>

              <div className="receipt-divider" />

              <div className="receipt-meta">
                <div className="receipt-value">
                  {`TXN-${new Date().getFullYear()}-${String(completedSale._id || '')
                    .slice(-4)
                    .toUpperCase()}`}
                </div>
                <div className="receipt-muted">
                  {completedSale.createdAt
                    ? new Date(completedSale.createdAt).toLocaleString()
                    : new Date().toLocaleString()}
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-items">
                {completedSale.items?.map((item) => (
                  <div key={`${item.product}-${item.sku}`} className="receipt-item">
                    <div>
                      <div className="receipt-item-name">{item.name}</div>
                      <div className="receipt-item-sub">
                        {item.quantity} × ₱{Number(item.price).toFixed(2)}
                      </div>
                    </div>
                    <div className="receipt-item-right">
                      <strong>₱{Number(item.total).toFixed(2)}</strong>
                    </div>
                  </div>
                ))}
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-totals">
                <div className="receipt-row">
                  <span>Subtotal</span>
                  <span>₱{Number(completedSale.subtotal || 0).toFixed(2)}</span>
                </div>
                <div className="receipt-row">
                  <span>VAT (12%)</span>
                  <span>₱{(Number(completedSale.subtotal || 0) * VAT_RATE).toFixed(2)}</span>
                </div>
                {Number(completedSale.deliveryFee || receiptMeta.deliveryFee || 0) > 0 && (
                  <div className="receipt-row">
                    <span>Delivery Fee</span>
                    <span>₱{Number(completedSale.deliveryFee || receiptMeta.deliveryFee || 0).toFixed(2)}</span>
                  </div>
                )}
                <div className="receipt-row total">
                  <span>TOTAL</span>
                  <span>₱{(
                    Number(completedSale.subtotal || 0) * (1 + VAT_RATE)
                    + Number(completedSale.deliveryFee || receiptMeta.deliveryFee || 0)
                  ).toFixed(2)}</span>
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-payment">
                <div className="receipt-row">
                  <span>Payment Method</span>
                  <span>{receiptMeta.paymentMethod}</span>
                </div>
                {completedSale.customerPhone && (
                  <div className="receipt-row">
                    <span>Contact Number</span>
                    <span>{completedSale.customerPhone}</span>
                  </div>
                )}
                {completedSale.customerAddress && (
                  <div className="receipt-row">
                    <span>Delivery Address</span>
                    <span>{completedSale.customerAddress}</span>
                  </div>
                )}
                <div className="receipt-row">
                  <span>Amount Tendered</span>
                  <span>₱{Number(receiptMeta.tendered || 0).toFixed(2)}</span>
                </div>
                <div className="receipt-row highlight">
                  <span>Change</span>
                  <span>₱{Number(receiptMeta.change || 0).toFixed(2)}</span>
                </div>
              </div>

              <div className="receipt-divider dashed" />

              <div className="receipt-footer-note">
                <div>Thank you for shopping!</div>
                <div>This serves as your official receipt.</div>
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

export default PointOfSale;
