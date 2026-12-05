import React, { useState, useEffect, useCallback } from 'react';
import {
  CustomerAddress,
  DeliveryMethodType,
  MockupBackground,
  PincodeQuoteResult,
  SiteSettings,
  TShirtSize,
  TShirtOrder,
} from '../types';
import { createTShirtOrder, validatePaymentScreenshot } from '../services/firebaseGalleryService';
import { quoteCustomerPincode } from '../services/shippingService';
import {
  DEFAULT_SHIPPING_CONFIG,
  DEFAULT_TSHIRT_UNIT_PRICE,
  DELIVERY_METHOD_LABELS,
  isValidIndianPincode,
} from '../utils/shippingEngine';
import { formatOrderMoney } from '../utils/orderHelpers';
import { saveLocalCustomerOrderRef } from './CustomerOrderPortalModal';
import {
  X,
  ShoppingBag,
  QrCode,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Truck,
  ShieldCheck,
  MapPin,
  Bus,
  Building2,
  Loader2,
  Package,
} from 'lucide-react';

interface OrderTShirtModalProps {
  isOpen: boolean;
  onClose: () => void;
  siteSettings: SiteSettings | null;
  productId?: string;
  designId?: string;
  designTitle?: string;
  designArtworkUrl?: string;
  placedDesignIds?: string[];
  customBackgrounds?: MockupBackground[];
  garmentId?: string;
  unitPrice?: number;
  garmentName: string;
  garmentColor?: string;
  mockupImageUrl?: string;
  placedDesignsCount: number;
  onOpenOrderPortal?: (orderId: string, phone: string) => void;
}

const STANDARD_TSHIRT_TYPES = [
  'Crew Neck Classic Tee (180 GSM)',
  'Oversized Streetwear Tee (240 GSM)',
  'Pullover Hoodie Sweatshirt',
  'Polo / Collar Tee',
  'Organic Cotton Tote Bag',
];

const GARMENT_COLOR_OPTIONS = [
  { name: 'Jet Black', hex: '#121316' },
  { name: 'Classic White', hex: '#f8fafc' },
  { name: 'Royal Navy', hex: '#1e3a8a' },
  { name: 'Crimson Red', hex: '#991b1b' },
  { name: 'Heather Grey', hex: '#94a3b8' },
  { name: 'Forest Green', hex: '#14532d' },
  { name: 'Teal Blue', hex: '#0d9488' },
];

export const OrderTShirtModal: React.FC<OrderTShirtModalProps> = ({
  isOpen,
  onClose,
  siteSettings,
  productId,
  designId,
  designTitle,
  designArtworkUrl,
  placedDesignIds,
  customBackgrounds = [],
  garmentId,
  unitPrice: propUnitPrice,
  garmentName,
  garmentColor,
  mockupImageUrl,
  placedDesignsCount,
  onOpenOrderPortal,
}) => {
  // Order Details State
  const [size, setSize] = useState<TShirtSize>('L');
  const [quantity, setQuantity] = useState<number>(1);
  const [tshirtType, setTshirtType] = useState<string>(garmentName || STANDARD_TSHIRT_TYPES[0]);
  const [selectedColor, setSelectedColor] = useState<string>(garmentColor || 'Jet Black');
  const [customizationNotes, setCustomizationNotes] = useState<string>('');
  const resolvedProductId = designId || productId;
  const resolvedUnitPrice =
    typeof propUnitPrice === 'number' && propUnitPrice > 0
      ? propUnitPrice
      : (garmentId && siteSettings?.garmentPrices?.[garmentId]) ||
        siteSettings?.defaultTShirtPrice ||
        DEFAULT_TSHIRT_UNIT_PRICE;
  const productAmount = Math.round(resolvedUnitPrice * quantity * 100) / 100;

  // Customer Address State
  const [customer, setCustomer] = useState<CustomerAddress>({
    fullName: '',
    phone: '',
    whatsApp: '',
    email: '',
    streetAddress: '',
    city: '',
    district: '',
    state: '',
    zipCode: '',
    country: 'India',
  });

  // Auto-fill existing customer info from previous sessions
  useEffect(() => {
    try {
      const saved = localStorage.getItem('nextprinters_customer_profile');
      if (saved) {
        const p = JSON.parse(saved);
        if (p && typeof p === 'object') {
          setCustomer((prev) => ({
            ...prev,
            fullName: p.fullName || prev.fullName,
            phone: p.phone || prev.phone,
            whatsApp: p.whatsApp || prev.whatsApp,
            email: p.email || prev.email,
            streetAddress: p.streetAddress || prev.streetAddress,
            city: p.city || prev.city,
            district: p.district || prev.district,
            state: p.state || prev.state,
            zipCode: p.zipCode || prev.zipCode,
          }));
        }
      }
    } catch {}
  }, []);

  // PIN Code Smart Shipping State
  const [pinQuote, setPinQuote] = useState<PincodeQuoteResult | null>(null);
  const [isCheckingPin, setIsCheckingPin] = useState(false);
  const [selectedDeliveryMethod, setSelectedDeliveryMethod] = useState<DeliveryMethodType | ''>('');

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<'qr_code' | 'card'>('qr_code');
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [paymentProofPreview, setPaymentProofPreview] = useState<string | null>(null);
  const [paymentTxnId, setPaymentTxnId] = useState('');

  // Card State
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  // Form Progress & Status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<TShirtOrder | null>(null);

  // Sync defaults when opening for a specific design or garment
  useEffect(() => {
    if (isOpen) {
      setConfirmedOrder(null);
      setErrorMsg(null);
      setTshirtType(garmentName || STANDARD_TSHIRT_TYPES[0]);
      if (garmentColor) {
        setSelectedColor(garmentColor);
      }
    }
  }, [isOpen, designId, productId, garmentName, garmentColor]);

  const runPincodeLookup = useCallback(async (rawPin: string, qty: number, autoFillLocation: boolean) => {
    const cleanPin = rawPin.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length !== 6) {
      setPinQuote(null);
      setSelectedDeliveryMethod('');
      return;
    }

    setIsCheckingPin(true);
    try {
      const result = await quoteCustomerPincode(cleanPin, qty);
      setPinQuote(result);

      if (result.serviceable && result.city) {
        if (autoFillLocation) {
          setCustomer((prev) => ({
            ...prev,
            city: result.city || prev.city,
            district: result.district || prev.district,
            state: result.state || prev.state,
          }));
        }
        const availableOptions = result.options || [];
        setSelectedDeliveryMethod((prevSelected) => {
          if (prevSelected && availableOptions.some((o) => o.method === prevSelected)) {
            return prevSelected;
          }
          return availableOptions[0]?.method || '';
        });
      } else {
        setSelectedDeliveryMethod('');
      }
    } catch (err) {
      console.error('PIN lookup failed:', err);
      setPinQuote({
        pincode: cleanPin,
        validFormat: isValidIndianPincode(cleanPin),
        serviceable: false,
        city: '',
        district: '',
        state: '',
        deliveryZone: 'National',
        productWeightKg: Math.round(qty * DEFAULT_SHIPPING_CONFIG.unitWeightKg * 100) / 100,
        options: [],
        error: 'Unable to verify PIN code right now. Please retry.',
      });
      setSelectedDeliveryMethod('');
    } finally {
      setIsCheckingPin(false);
    }
  }, []);

  // Re-evaluate PIN shipping whenever 6-digit PIN or quantity changes
  useEffect(() => {
    const cleanPin = customer.zipCode.replace(/\D/g, '');
    if (cleanPin.length === 6) {
      const timer = setTimeout(() => {
        runPincodeLookup(cleanPin, quantity, true);
      }, 250);
      return () => clearTimeout(timer);
    } else {
      setPinQuote(null);
      setSelectedDeliveryMethod('');
    }
  }, [customer.zipCode, quantity, runPincodeLookup]);

  const activeDeliveryOption =
    pinQuote?.serviceable && selectedDeliveryMethod
      ? pinQuote.options.find((o) => o.method === selectedDeliveryMethod) || null
      : null;

  const shippingCharge = activeDeliveryOption ? activeDeliveryOption.charge : 0;
  const totalPrice = Math.round((productAmount + shippingCharge) * 100) / 100;
  const packageWeightKg =
    pinQuote?.productWeightKg ?? Math.round(quantity * DEFAULT_SHIPPING_CONFIG.unitWeightKg * 100) / 100;

  useEffect(() => {
    if (!paymentProofFile) {
      setPaymentProofPreview(null);
      return;
    }
    const url = URL.createObjectURL(paymentProofFile);
    setPaymentProofPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [paymentProofFile]);

  if (!isOpen) return null;

  const handleAddressChange = (field: keyof CustomerAddress, value: string) => {
    if (field === 'zipCode') {
      const digitsOnly = value.replace(/\D/g, '').slice(0, 6);
      setCustomer((prev) => ({ ...prev, zipCode: digitsOnly }));
      return;
    }
    setCustomer((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!customer.fullName || !customer.phone || !customer.streetAddress || !customer.city || !customer.zipCode) {
      setErrorMsg('Please complete all required customer shipping address fields.');
      return;
    }

    if (!isValidIndianPincode(customer.zipCode)) {
      setErrorMsg('Please enter a valid 6-digit Indian delivery PIN code.');
      return;
    }

    if (!pinQuote || !pinQuote.serviceable) {
      setErrorMsg(
        pinQuote?.error ||
          `Delivery is not currently available for PIN code ${customer.zipCode}. Please enter a serviceable PIN code.`
      );
      return;
    }

    if (!activeDeliveryOption || !selectedDeliveryMethod) {
      setErrorMsg('Please select an available delivery method for your PIN code before placing the order.');
      return;
    }

    if (paymentMethod === 'card') {
      if (!cardName || !cardNumber || !cardExpiry || !cardCvc) {
        setErrorMsg('Please enter valid credit/debit card details.');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const cardLast4 = paymentMethod === 'card' && cardNumber ? cardNumber.slice(-4) : undefined;

      const newOrder = await createTShirtOrder(
        {
          customer,
          size,
          color: selectedColor || garmentColor || garmentName,
          quantity,
          unitPrice: resolvedUnitPrice,
          totalPrice,
          paymentMethod,
          paymentTxnId: paymentTxnId.trim() || undefined,
          cardLast4,
          productId: resolvedProductId,
          designId: resolvedProductId,
          designTitle: designTitle || garmentName,
          tshirtType,
          customizationNotes: customizationNotes.trim() || undefined,
          placedDesignIds: placedDesignIds && placedDesignIds.length > 0 ? placedDesignIds : resolvedProductId ? [resolvedProductId] : undefined,
          garmentId,
          garmentName: tshirtType || garmentName,
          mockupImageUrl: mockupImageUrl || designArtworkUrl || undefined,
          placedDesignsCount,
          deliveryMethod: activeDeliveryOption.method,
        },
        paymentProofFile
      );

      saveLocalCustomerOrderRef(newOrder.id, newOrder.customer.phone);
      try {
        localStorage.setItem(
          'nextprinters_customer_profile',
          JSON.stringify({
            fullName: customer.fullName,
            phone: customer.phone,
            whatsApp: customer.whatsApp,
            email: customer.email,
            streetAddress: customer.streetAddress,
            city: customer.city,
            district: customer.district,
            state: customer.state,
            zipCode: customer.zipCode,
          })
        );
      } catch {}
      setConfirmedOrder(newOrder);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to place order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div
        className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 text-slate-900 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-50 text-sky-600 rounded-xl border border-sky-200">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Order Custom T-Shirt</h2>
              <p className="text-[11px] text-slate-500">Direct print production & express doorstep shipping</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">

          {/* Success Screen */}
          {confirmedOrder ? (
            <div className="text-center py-6 space-y-5">
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-extrabold text-slate-900">Order Placed Successfully!</h3>
                <p className="text-xs text-slate-500 font-mono">Order ID: #{confirmedOrder.id}</p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left max-w-md mx-auto space-y-2 text-xs">
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Item:</span>
                  <span className="text-slate-900 font-bold">{confirmedOrder.garmentName} ({confirmedOrder.size})</span>
                </div>
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Quantity & Weight:</span>
                  <span className="text-slate-900 font-bold">
                    {confirmedOrder.quantity} Shirt(s) • {confirmedOrder.productWeightKg ?? (confirmedOrder.quantity * DEFAULT_SHIPPING_CONFIG.unitWeightKg).toFixed(2)} kg
                  </span>
                </div>
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Delivery Method:</span>
                  <span className="text-slate-900 font-bold">{confirmedOrder.deliveryMethodLabel || 'Standard Delivery'}</span>
                </div>
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Shipping Charge:</span>
                  <span className="text-slate-900 font-bold">
                    {(confirmedOrder.shippingCharge ?? 0) === 0
                      ? '₹0 (Free)'
                      : formatOrderMoney(confirmedOrder, confirmedOrder.shippingCharge)}
                  </span>
                </div>
                <div className="flex justify-between font-medium">
                  <span className="text-slate-500">Total Paid / Due:</span>
                  <span className="text-sky-600 font-extrabold">{formatOrderMoney(confirmedOrder)}</span>
                </div>
                <div className="flex justify-between font-medium border-t border-slate-200 pt-2">
                  <span className="text-slate-500">Deliver To:</span>
                  <span className="text-slate-900 font-semibold text-right">
                    {confirmedOrder.customer.fullName}, {confirmedOrder.customer.city} ({confirmedOrder.customer.zipCode})
                  </span>
                </div>
                {confirmedOrder.courier?.expectedDeliveryDate && (
                  <div className="flex justify-between font-medium">
                    <span className="text-slate-500">Est. Delivery:</span>
                    <span className="text-teal-700 font-bold">{confirmedOrder.courier.expectedDeliveryDate}</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Use your Order ID & Mobile Number anytime to submit/replace payment proof or track courier updates.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                {onOpenOrderPortal && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenOrderPortal(confirmedOrder.id, confirmedOrder.customer.phone);
                    }}
                    className="bg-sky-500 hover:bg-sky-600 text-white font-bold px-6 py-3 rounded-2xl text-xs transition-colors shadow-lg shadow-sky-500/20 flex items-center gap-2"
                  >
                    <Truck className="w-4 h-4" />
                    <span>Submit Payment & Track Order</span>
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-6 py-3 rounded-2xl text-xs transition-colors shadow-lg"
                >
                  Close & Return to Gallery
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitOrder} className="space-y-6">

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* 1. Selected Design & Apparel Selector */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
                {/* Auto-selected Design Preview Banner */}
                {(designArtworkUrl || mockupImageUrl) && (
                  <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
                    <img
                      src={designArtworkUrl || mockupImageUrl}
                      alt={designTitle || garmentName}
                      className="w-14 h-14 object-contain rounded-lg bg-slate-50 border border-slate-200 shrink-0 p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                          Selected Design
                        </span>
                        {resolvedProductId && (
                          <span className="text-[10px] font-mono text-slate-400">ID: {resolvedProductId}</span>
                        )}
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
                        {designTitle || garmentName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Unit Price: <strong className="text-sky-700">₹{resolvedUnitPrice}</strong>
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* T-Shirt Type Selector */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1.5">T-Shirt / Apparel Type *</label>
                    <select
                      value={tshirtType}
                      onChange={(e) => setTshirtType(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold focus:outline-none focus:border-sky-500"
                    >
                      {customBackgrounds.map((bg) => (
                        <option key={`custom-bg-${bg.id}`} value={bg.name}>
                          {bg.name}
                        </option>
                      ))}
                      {STANDARD_TSHIRT_TYPES.map((typeOption) => (
                        <option key={typeOption} value={typeOption}>
                          {typeOption}
                        </option>
                      ))}
                      {garmentName &&
                        !customBackgrounds.some((b) => b.name === garmentName) &&
                        !STANDARD_TSHIRT_TYPES.includes(garmentName) && (
                          <option value={garmentName}>{garmentName}</option>
                        )}
                    </select>
                  </div>

                  {/* Garment Color Selector */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1.5">
                      Garment Color: <span className="text-sky-600">{selectedColor}</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {GARMENT_COLOR_OPTIONS.map((c) => {
                        const isSelected = selectedColor.toLowerCase() === c.name.toLowerCase();
                        return (
                          <button
                            key={c.name}
                            type="button"
                            onClick={() => setSelectedColor(c.name)}
                            title={c.name}
                            className={`w-7 h-7 rounded-full border-2 transition-all flex items-center justify-center ${
                              isSelected
                                ? 'border-sky-600 ring-2 ring-sky-500/30 scale-110'
                                : 'border-slate-300 hover:scale-105'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          >
                            {isSelected && (
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  c.hex === '#f8fafc' ? 'bg-slate-900' : 'bg-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1.5">Select T-Shirt Size *</label>
                    <div className="grid grid-cols-6 gap-1.5">
                      {(['S', 'M', 'L', 'XL', 'XXL', '3XL'] as TShirtSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSize(sz)}
                          className={`py-1.5 text-xs font-bold rounded-xl border transition-all ${
                            size === sz
                              ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-sky-400'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1.5">Quantity</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-24 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-sky-500"
                      />
                      <span className="text-xs font-semibold text-slate-500">
                        x ₹{resolvedUnitPrice} = <strong className="text-slate-900">₹{productAmount}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Customization Requirements */}
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Customization Requirements <span className="text-slate-400 font-normal">(Optional: placement, back print, name/text)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={customizationNotes}
                    onChange={(e) => setCustomizationNotes(e.target.value)}
                    placeholder="E.g., Print on Back instead of Front, add custom text below artwork, chest pocket size..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* 2. Customer Shipping Address */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-sky-500" /> Customer Shipping Address
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={customer.fullName}
                      onChange={(e) => handleAddressChange('fullName', e.target.value)}
                      placeholder="John Doe"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">Phone Number (For Delivery) *</label>
                    <input
                      type="tel"
                      required
                      value={customer.phone}
                      onChange={(e) => handleAddressChange('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                      WhatsApp Number <span className="text-teal-600 font-normal">(Optional for updates)</span>
                    </label>
                    <input
                      type="tel"
                      value={customer.whatsApp || ''}
                      onChange={(e) => handleAddressChange('whatsApp', e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">Email Address (Optional)</label>
                    <input
                      type="email"
                      value={customer.email || ''}
                      onChange={(e) => handleAddressChange('email', e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">Street Address *</label>
                    <input
                      type="text"
                      required
                      value={customer.streetAddress}
                      onChange={(e) => handleAddressChange('streetAddress', e.target.value)}
                      placeholder="123 Main Street, Suite 400"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">Delivery PIN Code (6 Digits) *</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={customer.zipCode}
                        onChange={(e) => handleAddressChange('zipCode', e.target.value)}
                        placeholder="600001"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        disabled={isCheckingPin || customer.zipCode.length !== 6}
                        onClick={() => runPincodeLookup(customer.zipCode, quantity, true)}
                        className="px-3 py-2 bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white rounded-xl text-[11px] font-bold shrink-0 flex items-center gap-1 transition-colors"
                      >
                        {isCheckingPin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                        <span>{isCheckingPin ? 'Checking' : 'Check'}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">City *</label>
                    <input
                      type="text"
                      required
                      value={customer.city}
                      onChange={(e) => handleAddressChange('city', e.target.value)}
                      placeholder="Auto-filled from PIN code"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">District</label>
                    <input
                      type="text"
                      value={customer.district || ''}
                      onChange={(e) => handleAddressChange('district', e.target.value)}
                      placeholder="Auto-filled from PIN code"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">State</label>
                    <input
                      type="text"
                      value={customer.state}
                      onChange={(e) => handleAddressChange('state', e.target.value)}
                      placeholder="Auto-filled from PIN code"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 block mb-1">Country</label>
                    <input
                      type="text"
                      value={customer.country}
                      onChange={(e) => handleAddressChange('country', e.target.value)}
                      placeholder="India"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* 2B. PIN Code Delivery Availability & 3 Delivery Options */}
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-teal-600" /> Delivery Method & Smart Shipping
                  </h3>
                  {pinQuote?.serviceable && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      PIN {pinQuote.pincode} • {pinQuote.city}, {pinQuote.state} ({pinQuote.deliveryZone || 'Standard'})
                    </span>
                  )}
                </div>

                {customer.zipCode.length < 6 ? (
                  <p className="text-xs text-slate-500">
                    Enter your 6-digit Indian PIN code above to check delivery availability and view Normal Courier, Bus Parcel, and Direct Company Delivery options.
                  </p>
                ) : isCheckingPin ? (
                  <div className="flex items-center gap-2 text-xs text-sky-600 font-semibold py-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Validating PIN code {customer.zipCode} & calculating shipping...</span>
                  </div>
                ) : pinQuote && !pinQuote.serviceable ? (
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">PIN Code Not Serviceable</p>
                      <p className="text-[11px] text-teal-800 mt-0.5">
                        {pinQuote.error || `Delivery is not available for PIN code ${customer.zipCode}.`}
                      </p>
                    </div>
                  </div>
                ) : pinQuote?.serviceable ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(['normal_courier', 'bus_parcel', 'direct_delivery'] as DeliveryMethodType[]).map((method) => {
                        const opt = pinQuote.options.find((o) => o.method === method);
                        const isAvailable = Boolean(opt);
                        const isSelected = Boolean(opt && selectedDeliveryMethod === opt.method);
                        const Icon =
                          method === 'bus_parcel'
                            ? Bus
                            : method === 'direct_delivery'
                            ? Building2
                            : Truck;
                        const cardTitle = opt?.label || DELIVERY_METHOD_LABELS[method];

                        return (
                          <button
                            key={method}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => opt && setSelectedDeliveryMethod(opt.method)}
                            className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                              !isAvailable
                                ? 'bg-slate-100/70 border-slate-200 opacity-60 cursor-not-allowed'
                                : isSelected
                                ? 'bg-white border-2 border-sky-500 shadow-md ring-2 ring-sky-500/15'
                                : 'bg-white border-slate-200 hover:border-sky-300'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1">
                                  <Icon className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                  {cardTitle}
                                </span>
                                {isSelected && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                )}
                              </div>

                              {opt ? (
                                <p className="text-base font-extrabold text-sky-700">
                                  {opt.method === 'direct_delivery' ? '₹0' : `₹${opt.charge}`}
                                  {opt.method === 'direct_delivery' && (
                                    <span className="ml-1 text-[10px] font-bold text-teal-700 uppercase">Free</span>
                                  )}
                                </p>
                              ) : (
                                <p className="text-xs font-bold text-slate-400">Unavailable</p>
                              )}
                            </div>

                            <div className="text-[10px] text-slate-500 space-y-0.5">
                              {opt ? (
                                <>
                                  <p className="font-semibold text-slate-700">ETA: {opt.estimatedTime}</p>
                                  <p className="text-slate-400">Est. Date: {opt.estimatedDate}</p>
                                  {opt.busOperator && (
                                    <p className="truncate text-sky-700 font-medium">{opt.busOperator}</p>
                                  )}
                                  {opt.busRoute && (
                                    <p className="truncate text-slate-400">{opt.busRoute}</p>
                                  )}
                                </>
                              ) : (
                                <p className="leading-snug text-slate-400">
                                  Not serviceable for PIN {pinQuote.pincode}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Live Order Summary Breakdown */}
                    <div className="bg-white border border-sky-200 rounded-xl p-3 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Product Amount ({quantity} x ₹{resolvedUnitPrice}):</span>
                        <span className="font-semibold text-slate-900">₹{productAmount}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Estimated Package Weight:</span>
                        <span className="font-semibold text-slate-900">{packageWeightKg} kg</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Selected Delivery Method:</span>
                        <span className="font-bold text-sky-700">
                          {activeDeliveryOption ? activeDeliveryOption.label : 'Select an option'}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Shipping Charge:</span>
                        <span className="font-bold text-slate-900">
                          {activeDeliveryOption ? (shippingCharge === 0 ? '₹0 (Free)' : `₹${shippingCharge}`) : '—'}
                        </span>
                      </div>
                      {activeDeliveryOption && (
                        <div className="flex justify-between text-slate-600">
                          <span>Estimated Delivery Date:</span>
                          <span className="font-semibold text-teal-700">{activeDeliveryOption.estimatedDate}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center border-t border-slate-200 pt-2 text-sm">
                        <span className="font-extrabold text-slate-900">Final Total Amount:</span>
                        <span className="font-extrabold text-sky-600 text-base">₹{totalPrice}</span>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              {/* 3. Payment Method Options */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" /> Choose Payment Option
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qr_code')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                      paymentMethod === 'qr_code'
                        ? 'bg-sky-50/80 border-sky-500 text-sky-950 shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <QrCode className="w-6 h-6 text-sky-500 shrink-0" />
                    <div>
                      <p className="text-xs font-bold">UPI / QR Code Scan</p>
                      <p className="text-[10px] text-slate-500">Scan & Upload Proof</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                      paymentMethod === 'card'
                        ? 'bg-sky-50/80 border-sky-500 text-sky-950 shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <CreditCard className="w-6 h-6 text-sky-500 shrink-0" />
                    <div>
                      <p className="text-xs font-bold">Credit / Debit Card</p>
                      <p className="text-[10px] text-slate-500">Visa, Mastercard, Amex</p>
                    </div>
                  </button>
                </div>

                {/* QR Code Scan Details */}
                {paymentMethod === 'qr_code' && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="text-center space-y-2">
                      <p className="text-xs font-bold text-slate-800">Scan Admin Payment QR Code</p>
                      
                      {siteSettings?.qrCodeUrl ? (
                        <div className="w-44 h-44 bg-white p-2 border border-slate-300 rounded-2xl mx-auto shadow-md flex items-center justify-center">
                          <img src={siteSettings.qrCodeUrl} alt="Payment QR Code" className="w-full h-full object-contain" />
                        </div>
                      ) : (
                        <div className="w-44 h-44 bg-slate-200 border-2 border-dashed border-slate-300 rounded-2xl mx-auto flex flex-col items-center justify-center p-4 text-center">
                          <QrCode className="w-10 h-10 text-slate-400" />
                          <p className="text-[10px] text-slate-500 mt-2 font-medium">Official Admin QR Code</p>
                        </div>
                      )}

                      <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                        Scan with GPay, PhonePe, Paytm or any UPI App to pay <strong className="text-slate-900">₹{totalPrice}</strong>. (You can also submit proof after placing your order.)
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-700 block mb-1">Transaction Ref / UTR ID</label>
                        <input
                          type="text"
                          value={paymentTxnId}
                          onChange={(e) => setPaymentTxnId(e.target.value)}
                          placeholder="e.g. 123456789012"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-700 block mb-1">Upload Payment Screenshot (JPG/PNG/WEBP)</label>
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg, image/webp"
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              const f = e.target.files[0];
                              const check = validatePaymentScreenshot(f);
                              if (!check.valid) {
                                setErrorMsg(check.error || 'Invalid screenshot');
                                return;
                              }
                              setErrorMsg(null);
                              setPaymentProofFile(f);
                            }
                          }}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2 py-1.5 text-xs text-slate-700 focus:outline-none cursor-pointer"
                        />
                      </div>
                    </div>

                    {paymentProofPreview && (
                      <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img src={paymentProofPreview} alt="Payment Preview" className="w-12 h-12 rounded-lg object-contain border border-slate-200" />
                          <span className="text-[11px] font-semibold text-slate-700 truncate">{paymentProofFile?.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPaymentProofFile(null)}
                          className="text-[11px] font-bold text-red-500 hover:underline shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Card Details Form */}
                {paymentMethod === 'card' && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 block mb-1">Cardholder Name *</label>
                      <input
                        type="text"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        placeholder="John Doe"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div className="grid grid-cols-4 gap-3">
                      <div className="col-span-2">
                        <label className="text-[11px] font-semibold text-slate-700 block mb-1">Card Number *</label>
                        <input
                          type="text"
                          maxLength={19}
                          value={cardNumber}
                          onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim())}
                          placeholder="4532 0000 0000 8888"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-700 block mb-1">Expiry *</label>
                        <input
                          type="text"
                          maxLength={5}
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          placeholder="MM/YY"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-700 block mb-1">CVC *</label>
                        <input
                          type="password"
                          maxLength={4}
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, ''))}
                          placeholder="123"
                          className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || isCheckingPin || !pinQuote?.serviceable || !activeDeliveryOption}
                className="w-full bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white font-bold py-3.5 px-6 rounded-2xl text-xs transition-colors shadow-lg shadow-sky-500/20 flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isSubmitting ? 'Processing Order...' : `Confirm & Place Order (₹${totalPrice})`}</span>
              </button>

            </form>
          )}

        </div>
      </div>
    </div>
  );
};
