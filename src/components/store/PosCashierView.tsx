import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertCircle,
  ArrowRight,
  BadgePercent,
  Banknote,
  Building2,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  LogOut,
  Minus,
  Package,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  ScanLine,
  Search,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  StoreCartEntry,
  StoreOrder,
  StorePaymentMethod,
  StoreProduct,
  StorePublicData,
  StudentRegistrant,
} from '../../types';
import {
  calculateStoreCartShipping,
  countSubscriberDiscountOrders,
  createStoreOrderInSheets,
  evaluateStoreCoupon,
  evaluateSubscriberDiscount,
  findStoreCityZone,
  parseSubscriberDiscount,
  resolveCartEntryUnitPrice,
  resolveEffectiveProductPricing,
  resolveProductPreserveAnimation,
  verifyStoreSubscriberInSheets,
  type VerifySubscriberResult,
} from '../../utils/storeSheets';
import { normalizeDigits } from '../../utils/googleSheets';
import { StoreImage } from './StoreImage';
import { StoreReceiptExportModal } from './StoreReceiptExportModal';

interface PosCashierViewProps {
  storeData: StorePublicData;
  onUpdateStoreData: (next: StorePublicData) => void;
  webhookUrl: string;
  registrants?: StudentRegistrant[];
  cashierName: string;
  onRefreshStore: () => Promise<void>;
  onBackToHome: () => void;
  onLogout: () => void;
}

const POS_SCANNER_EL_ID = 'faseeh-pos-barcode-scanner';

function playPosTone(kind: 'ok' | 'warn'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1180, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.17);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.23);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Non-fatal audio cue failure
  }
}

function extractProductTokenFromScan(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('product=')) {
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://local.host/?${trimmed}`);
      const p = parsed.searchParams.get('product');
      if (p) return p.trim();
    } catch {
      const m = trimmed.match(/[?&]product=([^&#]+)/i);
      if (m?.[1]) return decodeURIComponent(m[1]).trim();
    }
  }
  return trimmed;
}

export const PosCashierView: React.FC<PosCashierViewProps> = ({
  storeData,
  onUpdateStoreData,
  webhookUrl,
  registrants = [],
  cashierName,
  onRefreshStore,
  onBackToHome,
  onLogout,
}) => {
  const currency = storeData.settings.currency || '฿';
  const activeCategories = useMemo(
    () =>
      [...storeData.categories]
        .filter((c) => c.is_active !== false)
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
    [storeData.categories]
  );
  const activeProducts = useMemo(
    () =>
      [...storeData.products]
        .filter((p) => p.is_active !== false)
        .sort((a, b) => (a.sort_order || 999) - (b.sort_order || 999)),
    [storeData.products]
  );
  const activeCities = useMemo(
    () => storeData.cities.filter((c) => c.is_active !== false),
    [storeData.cities]
  );

  // Mobile navigation tab
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>('catalog');

  // Search & category filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>('all');

  // Scanner state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerStarting, setScannerStarting] = useState(false);
  const [continuousScan, setContinuousScan] = useState(true);
  const [scanFeedback, setScanFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const continuousScanRef = useRef(continuousScan);
  continuousScanRef.current = continuousScan;
  const activeProductsRef = useRef(activeProducts);
  activeProductsRef.current = activeProducts;

  // Sync refresh state
  const [refreshing, setRefreshing] = useState(false);

  // Cart state
  const [cart, setCart] = useState<StoreCartEntry[]>([]);
  const cartRef = useRef(cart);
  cartRef.current = cart;

  // Customer state
  const [customerMode, setCustomerMode] = useState<'walkin' | 'subscriber'>('walkin');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [subscriberIdInput, setSubscriberIdInput] = useState('');
  const [verifyingSub, setVerifyingSub] = useState(false);
  const [verifiedSub, setVerifiedSub] = useState<VerifySubscriberResult | null>(null);

  // Delivery / pickup state
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'delivery'>('pickup');
  const [selectedCity, setSelectedCity] = useState<string>(() => activeCities[0]?.name || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');

  // Discounts
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [adminDiscType, setAdminDiscType] = useState<'fixed' | 'percent'>('fixed');
  const [adminDiscValue, setAdminDiscValue] = useState('');
  const [adminDiscReason, setAdminDiscReason] = useState('');

  // Payment & Change
  const [paymentMethod, setPaymentMethod] = useState<StorePaymentMethod>('cash');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [notes, setNotes] = useState('');

  // Submit & Receipt state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<StoreOrder | null>(null);
  const [lastCompletedOrder, setLastCompletedOrder] = useState<StoreOrder | null>(null);

  const filteredProducts = useMemo(() => {
    const q = normalizeDigits(searchQuery.trim()).toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCatId !== 'all' && p.category_id !== selectedCatId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.name_th || '').toLowerCase().includes(q) ||
        (p.name_en || '').toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, searchQuery, selectedCatId]);

  const stopScanner = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) await inst.stop();
      } catch {}
      try {
        inst.clear();
      } catch {}
    }
    setScannerOpen(false);
    setScannerStarting(false);
  };

  useEffect(() => {
    return () => {
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        try {
          if (inst.isScanning) {
            void inst.stop().then(() => {
              try {
                inst.clear();
              } catch {}
            });
          } else {
            inst.clear();
          }
        } catch {}
      }
    };
  }, []);

  const flashScanMsg = (ok: boolean, text: string) => {
    setScanFeedback({ ok, text });
    window.setTimeout(() => {
      setScanFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  };

  const addProductToCart = (product: StoreProduct, chosenVariant?: string): boolean => {
    if (product.stock <= 0) {
      playPosTone('warn');
      flashScanMsg(false, `«${product.name}» غير متوفر في المخزون حالياً.`);
      return false;
    }

    const totalInCartForProd = cartRef.current
      .filter((e) => e.product.id === product.id)
      .reduce((sum, e) => sum + e.qty, 0);

    if (totalInCartForProd + 1 > product.stock) {
      playPosTone('warn');
      flashScanMsg(false, `وصلت للحد الأقصى المتاح بالمخزون (${product.stock}) لمنتج «${product.name}».`);
      return false;
    }

    const variant = chosenVariant ?? (product.variants?.[0]?.label || '');
    const key = `${product.id}__${variant}__`;
    setCart((prev) => {
      const existing = prev.find((e) => e.key === key);
      if (existing) {
        return prev.map((e) => (e.key === key ? { ...e, qty: e.qty + 1 } : e));
      }
      return [...prev, { key, product, variant, custom_text: '', qty: 1 }];
    });
    return true;
  };

  const handleScannedCode = (rawDecoded: string) => {
    const token = extractProductTokenFromScan(rawDecoded);
    if (!token) return;
    const norm = normalizeDigits(token).trim().toLowerCase();
    const matched = activeProductsRef.current.find(
      (p) =>
        normalizeDigits(p.sku).trim().toLowerCase() === norm ||
        p.id.trim().toLowerCase() === norm
    );

    if (!matched) {
      playPosTone('warn');
      flashScanMsg(false, `لم يتم العثور على منتج بالرمز: ${token}`);
      return;
    }

    const added = addProductToCart(matched);
    if (added) {
      playPosTone('ok');
      flashScanMsg(true, `تمت إضافة: ${matched.name} (${matched.sku})`);
      if (!continuousScanRef.current) {
        void stopScanner();
      }
    }
  };

  const startScanner = () => {
    setScanFeedback(null);
    setScannerOpen(true);
    setScannerStarting(true);

    window.setTimeout(async () => {
      const el = document.getElementById(POS_SCANNER_EL_ID);
      if (!el) {
        setScannerStarting(false);
        return;
      }

      try {
        const scanner = new Html5Qrcode(POS_SCANNER_EL_ID, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.ITF,
          ],
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 260, height: 150 },
            aspectRatio: 1.6,
          },
          (decodedText) => {
            const clean = String(decodedText || '').trim();
            if (!clean) return;
            const now = Date.now();
            if (lastScanRef.current.code === clean && now - lastScanRef.current.at < 1300) {
              return;
            }
            lastScanRef.current = { code: clean, at: now };
            handleScannedCode(clean);
          },
          () => {}
        );
      } catch {
        flashScanMsg(false, 'تعذر تشغيل كاميرا الجهاز لقراءة الباركود. تأكد من منح صلاحية الكاميرا للمتصفح.');
        await stopScanner();
      } finally {
        setScannerStarting(false);
      }
    }, 80);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const raw = normalizeDigits(searchQuery.trim()).toLowerCase();
    if (!raw) return;
    const exact = activeProducts.find(
      (p) =>
        normalizeDigits(p.sku).trim().toLowerCase() === raw ||
        p.id.trim().toLowerCase() === raw
    );
    if (exact) {
      e.preventDefault();
      if (addProductToCart(exact)) {
        playPosTone('ok');
        flashScanMsg(true, `تمت إضافة: ${exact.name}`);
        setSearchQuery('');
      }
    }
  };

  const handleUpdateCartQty = (entryKey: string, delta: number) => {
    setCart((prev) => {
      const target = prev.find((e) => e.key === entryKey);
      if (!target) return prev;
      const nextQty = target.qty + delta;
      if (nextQty <= 0) {
        return prev.filter((e) => e.key !== entryKey);
      }
      if (delta > 0) {
        const totalForProd = prev
          .filter((e) => e.product.id === target.product.id)
          .reduce((sum, e) => sum + e.qty, 0);
        if (totalForProd + delta > target.product.stock) {
          flashScanMsg(false, `المتوفر بالمخزون من «${target.product.name}» هو ${target.product.stock} فقط.`);
          return prev;
        }
      }
      return prev.map((e) => (e.key === entryKey ? { ...e, qty: nextQty } : e));
    });
  };

  const handleChangeEntryVariant = (entryKey: string, nextVariant: string) => {
    setCart((prev) => {
      const target = prev.find((e) => e.key === entryKey);
      if (!target) return prev;
      const updatedKey = `${target.product.id}__${nextVariant}__${(target.custom_text || '').trim()}`;
      const existingSame = prev.find((e) => e.key === updatedKey && e.key !== entryKey);
      if (existingSame) {
        return prev
          .filter((e) => e.key !== entryKey)
          .map((e) =>
            e.key === updatedKey ? { ...e, qty: e.qty + target.qty } : e
          );
      }
      return prev.map((e) =>
        e.key === entryKey ? { ...e, key: updatedKey, variant: nextVariant } : e
      );
    });
  };

  const handleChangeEntryCustomText = (entryKey: string, nextText: string) => {
    setCart((prev) =>
      prev.map((e) => (e.key === entryKey ? { ...e, custom_text: nextText } : e))
    );
  };

  const handleVerifySubscriber = async () => {
    if (!subscriberIdInput.trim()) return;
    setVerifyingSub(true);
    try {
      const res = await verifyStoreSubscriberInSheets(webhookUrl, subscriberIdInput, registrants);
      setVerifiedSub(res);
      if (res.valid) {
        if (res.studentName && !customerName.trim()) {
          setCustomerName(res.studentName);
        }
        if (res.phone && !customerPhone.trim()) {
          setCustomerPhone(res.phone);
        }
        if (res.savedCity) {
          const matchedCity = findStoreCityZone(activeCities, res.savedCity);
          if (matchedCity) setSelectedCity(matchedCity.name);
        }
        if (res.savedAddress && !deliveryAddress.trim()) {
          setDeliveryAddress(res.savedAddress);
        }
      }
    } finally {
      setVerifyingSub(false);
    }
  };

  // Calculations
  const nowMs = Date.now();
  const cartItemsCount = cart.reduce((sum, e) => sum + e.qty, 0);
  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, e) =>
          sum + resolveCartEntryUnitPrice(e.product, e.variant, e.custom_text, nowMs) * e.qty,
        0
      ),
    [cart, nowMs]
  );

  const evalCartItems = useMemo(
    () =>
      cart.map((e) => ({
        product_id: e.product.id,
        line_total: resolveCartEntryUnitPrice(e.product, e.variant, e.custom_text, nowMs) * e.qty,
      })),
    [cart, nowMs]
  );

  const couponEval = useMemo(() => {
    if (!appliedCouponCode.trim()) return null;
    return evaluateStoreCoupon(
      storeData.coupons,
      appliedCouponCode,
      subtotal,
      currency,
      evalCartItems,
      'ar',
      storeData.settings
    );
  }, [appliedCouponCode, storeData.coupons, storeData.settings, subtotal, currency, evalCartItems]);

  const subscriberDiscountCfg = useMemo(
    () => parseSubscriberDiscount(storeData.settings.subscriber_discount_json),
    [storeData.settings.subscriber_discount_json]
  );

  const subscriberUsedCount = useMemo(() => {
    if (!verifiedSub?.valid) return 0;
    return Math.max(
      Number(verifiedSub.subscriberUsedCount) || 0,
      countSubscriberDiscountOrders(storeData.orders || [], verifiedSub.studentId)
    );
  }, [verifiedSub, storeData.orders]);

  const subscriberEval = useMemo(() => {
    if (customerMode !== 'subscriber' || !verifiedSub?.valid) return null;
    return evaluateSubscriberDiscount(
      subscriberDiscountCfg,
      subtotal,
      currency,
      true,
      subscriberUsedCount,
      evalCartItems,
      'ar',
      storeData.settings
    );
  }, [
    customerMode,
    verifiedSub,
    subscriberDiscountCfg,
    subtotal,
    currency,
    subscriberUsedCount,
    evalCartItems,
    storeData.settings,
  ]);

  const couponDiscount = couponEval?.valid ? couponEval.discount : 0;
  const subDiscount = subscriberEval?.valid ? subscriberEval.discount : 0;
  const remainingAfterAuto = Math.max(0, subtotal - couponDiscount - subDiscount);

  const rawAdminDiscNum = Math.max(0, Number(normalizeDigits(adminDiscValue)) || 0);
  const computedAdminDiscount = useMemo(() => {
    if (rawAdminDiscNum <= 0 || remainingAfterAuto <= 0) return 0;
    if (adminDiscType === 'percent') {
      const pct = Math.min(100, rawAdminDiscNum);
      return Math.min(remainingAfterAuto, Math.round((remainingAfterAuto * pct) / 100));
    }
    return Math.min(remainingAfterAuto, rawAdminDiscNum);
  }, [rawAdminDiscNum, adminDiscType, remainingAfterAuto]);

  const selectedCityObj = useMemo(
    () => findStoreCityZone(activeCities, selectedCity),
    [activeCities, selectedCity]
  );

  const deliveryFee = useMemo(() => {
    if (cart.length === 0 || deliveryMode === 'pickup') return 0;
    if (couponEval?.valid && couponEval.freeShipping) return 0;
    if (subscriberEval?.valid && subscriberEval.freeShipping) return 0;
    const cityFee = selectedCityObj
      ? selectedCityObj.delivery_fee
      : storeData.settings.default_delivery_fee;
    const freeMin =
      selectedCityObj && selectedCityObj.free_shipping_min > 0
        ? selectedCityObj.free_shipping_min
        : storeData.settings.free_shipping_min;
    return calculateStoreCartShipping(
      cart.map((e) => ({
        line_total:
          resolveCartEntryUnitPrice(e.product, e.variant, e.custom_text, nowMs) * e.qty,
        free_shipping: Boolean(e.product.free_shipping),
      })),
      cityFee,
      freeMin
    ).deliveryFee;
  }, [cart, deliveryMode, couponEval, subscriberEval, selectedCityObj, storeData.settings, nowMs]);

  const finalTotal = Math.max(
    0,
    subtotal - couponDiscount - subDiscount - computedAdminDiscount + deliveryFee
  );

  const parsedPaidNum =
    amountPaidInput.trim() !== ''
      ? Math.max(0, Number(normalizeDigits(amountPaidInput)) || 0)
      : finalTotal;
  const changeGiven =
    paymentMethod === 'cash' ? Math.max(0, parsedPaidNum - finalTotal) : 0;

  const handleRefreshInventory = async () => {
    setRefreshing(true);
    try {
      await onRefreshStore();
      flashScanMsg(true, 'تم تحديث المخزون والأسعار من Google Sheets.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleCompleteSale = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSubmitError(null);

    if (cart.length === 0) {
      setSubmitError('السلة فارغة — أضف منتجات أو امسح باركود منتج أولاً.');
      return;
    }

    if (deliveryMode === 'delivery' && !deliveryAddress.trim()) {
      setSubmitError('أدخل عنوان التوصيل عند اختيار خيار التوصيل.');
      return;
    }

    if (paymentMethod === 'cash' && amountPaidInput.trim() !== '' && parsedPaidNum < finalTotal) {
      setSubmitError(`المبلغ المستلم (${parsedPaidNum} ${currency}) أقل من صافي الفاتورة (${finalTotal} ${currency}).`);
      return;
    }

    const finalCustomerName =
      customerName.trim() ||
      (customerMode === 'subscriber' && verifiedSub?.studentName
        ? verifiedSub.studentName
        : 'عميل كاشير مباشر');
    const finalCity =
      deliveryMode === 'pickup'
        ? 'استلام مباشر (الكاشير)'
        : selectedCityObj?.name || selectedCity || 'غير محدد';
    const finalAddress =
      deliveryMode === 'pickup' ? 'نقطة البيع السريعة (استلام فوري)' : deliveryAddress.trim();

    setSubmitting(true);
    try {
      const res = await createStoreOrderInSheets(webhookUrl, {
        customer_name: finalCustomerName,
        customer_phone: normalizeDigits(customerPhone.trim()) || 'POS',
        customer_city: finalCity,
        customer_address: finalAddress,
        telegram_username: verifiedSub?.telegramUsername || '',
        payment_method: paymentMethod,
        bank_reference: paymentMethod === 'bank_transfer' ? bankReference.trim() : '',
        coupon_code: couponEval?.valid ? couponEval.normalizedCode : '',
        subscriber_id:
          customerMode === 'subscriber' && verifiedSub?.valid ? verifiedSub.studentId : '',
        subscriber_verified: Boolean(customerMode === 'subscriber' && verifiedSub?.valid),
        subscriber_used_count: subscriberUsedCount,
        admin_discount: computedAdminDiscount,
        admin_discount_reason: computedAdminDiscount > 0 ? adminDiscReason.trim() : '',
        order_source: 'pos',
        cashier_name: cashierName || 'الكاشير',
        amount_paid: paymentMethod === 'cash' ? parsedPaidNum : finalTotal,
        change_given: paymentMethod === 'cash' ? changeGiven : 0,
        delivery_fee_override: deliveryMode === 'pickup' ? 0 : undefined,
        initial_status: deliveryMode === 'pickup' ? 'delivered' : 'confirmed',
        notes: notes.trim(),
        items: cart.map((entry) => ({
          product_id: entry.product.id,
          variant: entry.variant,
          custom_text: entry.custom_text?.trim() || undefined,
          qty: entry.qty,
        })),
        storeData,
      });

      if (!res.success || !res.order) {
        setSubmitError(res.error || 'تعذر تسجيل الفاتورة — يرجى المحاولة مرة أخرى.');
        return;
      }

      if (res.updatedStoreData) {
        onUpdateStoreData(res.updatedStoreData);
      }

      setLastCompletedOrder(res.order);
      setReceiptOrder(res.order);

      // Reset current POS basket for next customer
      setCart([]);
      setCustomerMode('walkin');
      setCustomerName('');
      setCustomerPhone('');
      setSubscriberIdInput('');
      setVerifiedSub(null);
      setDeliveryMode('pickup');
      setDeliveryAddress('');
      setCouponInput('');
      setAppliedCouponCode('');
      setAdminDiscValue('');
      setAdminDiscReason('');
      setPaymentMethod('cash');
      setAmountPaidInput('');
      setBankReference('');
      setNotes('');
      setMobileTab('catalog');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-100 text-slate-900 font-['Cairo',sans-serif] flex flex-col pb-20 lg:pb-6"
    >
      {/* Top Cashier Header */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                الكاشير السريع (POS) — {storeData.settings.store_name}
              </h1>
              <p className="text-[11px] text-slate-300 truncate">
                المسؤول: {cashierName || 'موظف المبيعات'} · العملة المعتمدة: {currency}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            {lastCompletedOrder && (
              <button
                type="button"
                onClick={() => setReceiptOrder(lastCompletedOrder)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                <span className="hidden sm:inline">آخر فاتورة ({lastCompletedOrder.id})</span>
                <span className="sm:hidden">آخر فاتورة</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRefreshInventory}
              disabled={refreshing}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">تحديث المخزون</span>
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span className="hidden sm:inline">العودة للموقع</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Dual-Tab Bar */}
        <div className="lg:hidden bg-white border-t border-slate-200 px-3 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileTab('catalog')}
            className={`flex-1 min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'catalog'
                ? 'bg-emerald-800 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>المنتجات والباركود</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('cart')}
            className={`flex-1 min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'cart'
                ? 'bg-emerald-800 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="tabular-nums">
              الفاتورة ({cartItemsCount}) · {finalTotal} {currency}
            </span>
          </button>
        </div>
      </header>

      {/* Main Split POS Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT/RIGHT MAIN PANEL: SCANNER + SEARCH + PRODUCT GRID */}
        <section
          className={`lg:col-span-7 space-y-4 ${
            mobileTab === 'catalog' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Barcode Scanner & SKU Search Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="ابحث بالاسم أو رمز SKU (اضغط Enter للإضافة السريعة)..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 pr-9 pl-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                />
              </div>

              {scannerOpen ? (
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>إيقاف الكاميرا</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startScanner}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Camera className="w-4 h-4" />
                  <span>فتح كاميرا الباركود / QR</span>
                </button>
              )}
            </div>

            {scanFeedback && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-extrabold flex items-center justify-between gap-2 border ${
                  scanFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  {scanFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{scanFeedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setScanFeedback(null)}
                  className="p-1 text-current opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {scannerOpen && (
              <div className="rounded-xl border border-slate-300 bg-slate-950 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <QrCode className="w-4 h-4 text-emerald-400" />
                    <span>وجّه الكاميرا نحو الباركود (Code128 / EAN) أو رمز QR</span>
                  </span>
                  <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={continuousScan}
                      onChange={(e) => setContinuousScan(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-500"
                    />
                    <span>مسح متواصل لعدة منتجات</span>
                  </label>
                </div>

                {scannerStarting && (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                    <span>جاري تشغيل الكاميرا...</span>
                  </div>
                )}

                <div
                  id={POS_SCANNER_EL_ID}
                  className="w-full max-w-md mx-auto rounded-lg overflow-hidden bg-black min-h-[200px]"
                />
              </div>
            )}

            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCatId('all')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                  selectedCatId === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                كل المنتجات ({activeProducts.length})
              </button>
              {activeCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    selectedCatId === cat.id
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Product Quick-Tap Grid */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              لا توجد منتجات مطابقة لبحثك.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredProducts.map((p) => {
                const eff = resolveEffectiveProductPricing(p, nowMs);
                const inCartCount = cart
                  .filter((e) => e.product.id === p.id)
                  .reduce((sum, e) => sum + e.qty, 0);
                const outOfStock = p.stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => {
                      if (addProductToCart(p)) {
                        playPosTone('ok');
                      }
                    }}
                    className={`group relative text-right rounded-2xl border p-3 transition-all flex flex-col justify-between gap-2 min-h-[168px] ${
                      outOfStock
                        ? 'border-slate-200 bg-slate-100 opacity-60 cursor-not-allowed'
                        : inCartCount > 0
                        ? 'border-emerald-600 bg-emerald-50/40 shadow-xs cursor-pointer'
                        : 'border-slate-200 bg-white hover:border-emerald-500 hover:shadow-xs cursor-pointer'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="relative h-24 w-full rounded-xl overflow-hidden bg-slate-50 border border-slate-100">
                        <StoreImage
                          src={p.image_url}
                          alt={p.name}
                          aspectClass="w-full h-full"
                          fitMode="contain"
                          preserveAnimation={resolveProductPreserveAnimation(p)}
                        />
                        {inCartCount > 0 && (
                          <span className="absolute top-1.5 left-1.5 min-w-[26px] h-[26px] px-1.5 rounded-full bg-emerald-800 text-white text-xs font-extrabold flex items-center justify-center tabular-nums shadow">
                            {inCartCount}
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-xs font-extrabold text-slate-900 line-clamp-2 leading-snug">
                          {p.name}
                        </p>
                        <p dir="ltr" className="text-[10px] font-mono text-slate-500 mt-0.5 truncate text-right">
                          {p.sku}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                      <span className="text-sm font-extrabold text-emerald-900 tabular-nums">
                        {eff.effectiveBasePrice} {currency}
                      </span>
                      <span
                        className={`text-[10px] font-bold tabular-nums ${
                          outOfStock
                            ? 'text-rose-700'
                            : p.stock <= 5
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {outOfStock ? 'نفد' : `متوفر: ${p.stock}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT/LEFT STICKY CHECKOUT PANEL */}
        <section
          className={`lg:col-span-5 lg:sticky lg:top-20 space-y-4 ${
            mobileTab === 'cart' ? 'block' : 'hidden lg:block'
          }`}
        >
          <form
            onSubmit={handleCompleteSale}
            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-emerald-800" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  سلة الفاتورة ({cartItemsCount})
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-bold text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>تفريغ السلة</span>
                </button>
              )}
            </div>

            {/* Cart Lines */}
            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl bg-slate-50/70">
                امسح باركود المنتج أو اضغط على أي بطاقة منتج لإضافته إلى الفاتورة.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[270px] overflow-y-auto pr-1">
                {cart.map((entry) => {
                  const unitPrice = resolveCartEntryUnitPrice(
                    entry.product,
                    entry.variant,
                    entry.custom_text,
                    nowMs
                  );
                  const lineTotal = unitPrice * entry.qty;
                  return (
                    <div
                      key={entry.key}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-slate-900 leading-snug">
                            {entry.product.name}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            {unitPrice} {currency} × {entry.qty} ={' '}
                            <span className="font-extrabold text-emerald-900">
                              {lineTotal} {currency}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(entry.key, -1)}
                            className="w-9 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 flex items-center justify-center cursor-pointer"
                            aria-label="إنقاص الكمية"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[26px] text-center text-xs font-extrabold tabular-nums">
                            {entry.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(entry.key, 1)}
                            className="w-9 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 flex items-center justify-center cursor-pointer"
                            aria-label="زيادة الكمية"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {entry.product.variants && entry.product.variants.length > 0 && (
                        <select
                          value={entry.variant}
                          onChange={(e) => handleChangeEntryVariant(entry.key, e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                        >
                          {entry.product.variants.map((v) => (
                            <option key={v.label} value={v.label}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      )}

                      {entry.product.custom_text_enabled && (
                        <input
                          value={entry.custom_text || ''}
                          onChange={(e) => handleChangeEntryCustomText(entry.key, e.target.value)}
                          placeholder={
                            entry.product.custom_text_label || 'كتابة الاسم / عبارة التخصيص (اختياري)'
                          }
                          maxLength={entry.product.custom_text_max_length || 60}
                          className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Customer Type & Data */}
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCustomerMode('walkin');
                    setVerifiedSub(null);
                  }}
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                    customerMode === 'walkin'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  عميل كاشير مباشر
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMode('subscriber')}
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1 cursor-pointer ${
                    customerMode === 'subscriber'
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>مشترك مسجل (ID)</span>
                </button>
              </div>

              {customerMode === 'subscriber' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      dir="ltr"
                      value={subscriberIdInput}
                      onChange={(e) => {
                        setSubscriberIdInput(e.target.value);
                        setVerifiedSub(null);
                      }}
                      placeholder="رقم المشترك ID..."
                      className="flex-1 min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={verifyingSub || !subscriberIdInput.trim()}
                      onClick={handleVerifySubscriber}
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {verifyingSub ? 'جاري التحقق...' : 'تحقق'}
                    </button>
                  </div>
                  {verifiedSub && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                        verifiedSub.valid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <p>{verifiedSub.message}</p>
                      {subscriberEval && (
                        <p className="text-[11px] mt-0.5 font-semibold">
                          {subscriberEval.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="اسم العميل (اختياري — افتراضي: عميل مباشر)"
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                />
                <input
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="رقم الجوال (اختياري)"
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            {/* Pickup vs Delivery Toggle */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('pickup')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    deliveryMode === 'pickup'
                      ? 'bg-teal-800 text-white border-teal-800'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>استلام فوري (0 {currency})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode('delivery')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    deliveryMode === 'delivery'
                      ? 'bg-teal-800 text-white border-teal-800'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>شحن / توصيل لمنطقة</span>
                </button>
              </div>

              {deliveryMode === 'delivery' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
                  >
                    {activeCities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.delivery_fee} {currency})
                      </option>
                    ))}
                  </select>
                  <input
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="العنوان بالتفصيل *"
                    className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                  />
                </div>
              )}
            </div>

            {/* Coupon + Admin Custom Discount */}
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              {/* Coupon Row */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    dir="ltr"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="كوبون خصم (اختياري)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 pr-8 pl-3 py-1.5 text-xs font-mono uppercase"
                  />
                </div>
                {appliedCouponCode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCouponCode('');
                      setCouponInput('');
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!couponInput.trim()}
                    onClick={() => setAppliedCouponCode(couponInput.trim().toUpperCase())}
                    className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    تطبيق
                  </button>
                )}
              </div>
              {couponEval && (
                <p
                  className={`text-[11px] font-bold ${
                    couponEval.valid ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {couponEval.message}
                </p>
              )}

              {/* Admin Custom Discount */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-amber-950">
                  <span className="inline-flex items-center gap-1.5">
                    <BadgePercent className="w-4 h-4 text-amber-700" />
                    <span>خصم إداري خاص للعميل (يُحسب في المدخلات والمخرجات)</span>
                  </span>
                  {computedAdminDiscount > 0 && (
                    <span className="tabular-nums text-amber-800">
                      -{computedAdminDiscount} {currency}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <select
                    value={adminDiscType}
                    onChange={(e) => setAdminDiscType(e.target.value as 'fixed' | 'percent')}
                    className="col-span-4 min-h-[38px] rounded-lg border border-amber-300 bg-white px-2 text-xs font-bold"
                  >
                    <option value="fixed">مبلغ ({currency})</option>
                    <option value="percent">نسبة %</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    value={adminDiscValue}
                    onChange={(e) => setAdminDiscValue(e.target.value)}
                    placeholder={adminDiscType === 'percent' ? 'النسبة %' : `المبلغ (${currency})`}
                    className="col-span-8 min-h-[38px] rounded-lg border border-amber-300 bg-white px-3 text-xs tabular-nums"
                  />
                </div>
                {rawAdminDiscNum > 0 && (
                  <input
                    value={adminDiscReason}
                    onChange={(e) => setAdminDiscReason(e.target.value)}
                    placeholder="سبب الخصم الإداري (مثال: عميل دائم / ترضية / شراء كمية)"
                    className="w-full min-h-[38px] rounded-lg border border-amber-300 bg-white px-3 text-xs"
                  />
                )}
              </div>
            </div>

            {/* Payment Method + Cash Tendered & Change Calculator */}
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'cash', label: 'نقداً (كاش)', icon: <Banknote className="w-3.5 h-3.5" /> },
                    { id: 'bank_transfer', label: 'تحويل بنكي', icon: <Building2 className="w-3.5 h-3.5" /> },
                    { id: 'cod', label: 'عند الاستلام', icon: <Truck className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`min-h-[42px] px-2 rounded-xl border text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                      paymentMethod === pm.id
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {pm.icon}
                    <span>{pm.label}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'cash' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">
                      المبلغ المستلم من العميل ({currency})
                    </label>
                    <button
                      type="button"
                      onClick={() => setAmountPaidInput(String(finalTotal))}
                      className="text-[11px] font-extrabold text-emerald-800 hover:underline cursor-pointer"
                    >
                      المبلغ مضبوط ({finalTotal})
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    value={amountPaidInput}
                    onChange={(e) => setAmountPaidInput(e.target.value)}
                    placeholder={String(finalTotal)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-extrabold tabular-nums text-slate-900"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[100, 500, 1000, 2000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountPaidInput(String(preset))}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold tabular-nums cursor-pointer"
                      >
                        {preset} {currency}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-xs font-extrabold">
                    <span className="text-slate-600">الباقي للعميل:</span>
                    <span className="text-base text-emerald-800 tabular-nums">
                      {changeGiven} {currency}
                    </span>
                  </div>
                </div>
              )}

              {paymentMethod === 'bank_transfer' && (
                <input
                  dir="ltr"
                  value={bankReference}
                  onChange={(e) => setBankReference(e.target.value)}
                  placeholder="رقم مرجع التحويل البنكي (اختياري)"
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-mono"
                />
              )}

              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظة إضافية تظهر في الفاتورة (اختياري)"
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs"
              />
            </div>

            {/* Financial Summary */}
            <div className="rounded-xl bg-slate-900 text-white p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>المجموع الفرعي:</span>
                <span className="tabular-nums font-bold">
                  {subtotal} {currency}
                </span>
              </div>
              {deliveryFee > 0 && (
                <div className="flex justify-between text-slate-300">
                  <span>رسوم التوصيل:</span>
                  <span className="tabular-nums font-bold">
                    +{deliveryFee} {currency}
                  </span>
                </div>
              )}
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-300 font-bold">
                  <span>خصم الكوبون ({couponEval?.normalizedCode}):</span>
                  <span className="tabular-nums">
                    -{couponDiscount} {currency}
                  </span>
                </div>
              )}
              {subDiscount > 0 && (
                <div className="flex justify-between text-emerald-300 font-bold">
                  <span>خصم المشترك (#{verifiedSub?.studentId}):</span>
                  <span className="tabular-nums">
                    -{subDiscount} {currency}
                  </span>
                </div>
              )}
              {computedAdminDiscount > 0 && (
                <div className="flex justify-between text-amber-300 font-bold">
                  <span>خصم إداري:</span>
                  <span className="tabular-nums">
                    -{computedAdminDiscount} {currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center pt-2 mt-1 border-t border-slate-700 text-base font-extrabold">
                <span>الإجمالي المستحق:</span>
                <span className="text-xl text-emerald-300 tabular-nums">
                  {finalTotal} {currency}
                </span>
              </div>
            </div>

            {submitError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full min-h-[48px] rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري تسجيل الفاتورة وخصم المخزون...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>إتمام البيع وإصدار الفاتورة (PDF / طباعة)</span>
                </>
              )}
            </button>
          </form>
        </section>
      </main>

      {/* Mobile Compact Bottom Bar (within <=15% viewport height) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-3 py-2 shadow-lg flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold text-slate-500">
            {cartItemsCount} صنف · صافي الفاتورة
          </div>
          <div className="text-base font-extrabold text-emerald-900 tabular-nums">
            {finalTotal} {currency}
          </div>
        </div>
        {mobileTab === 'catalog' ? (
          <button
            type="button"
            onClick={() => setMobileTab('cart')}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>مراجعة السلة والدفع</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting || cart.length === 0}
            onClick={() => void handleCompleteSale()}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{submitting ? 'جاري التسجيل...' : 'إتمام البيع والفاتورة'}</span>
          </button>
        )}
      </div>

      {/* Auto-opened Receipt Export Modal (A4 PDF / Thermal 58-80mm / PNG Image) */}
      {receiptOrder && (
        <StoreReceiptExportModal
          order={receiptOrder}
          settings={storeData.settings}
          cities={storeData.cities}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
};
