import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Languages,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { StoreCategory, StoreProduct, StoreProductVariantOption } from '../../types';
import { extractDriveFileId } from '../../utils/mediaUrl';
import { parseProductVariants } from '../../utils/storeSheets';
import { translateBatchWithAI } from '../../utils/translations';
import { StoreImage } from './StoreImage';

interface ProductFormModalProps {
  product: StoreProduct | null;
  categories: StoreCategory[];
  currency: string;
  geminiApiKey?: string;
  onSave: (product: StoreProduct) => void;
  onClose: () => void;
}

interface VariantDraftRow {
  label: string;
  label_th: string;
  label_en: string;
  priceText: string;
  imageUrl: string;
}

function toDatetimeLocalValue(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string {
  if (!val || !val.trim()) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toISOString();
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  product,
  categories,
  currency,
  geminiApiKey,
  onSave,
  onClose,
}) => {
  const isEdit = Boolean(product);
  const [name, setName] = useState(product?.name || '');
  const [nameTh, setNameTh] = useState(product?.name_th || '');
  const [nameEn, setNameEn] = useState(product?.name_en || '');
  const [categoryId, setCategoryId] = useState(
    product?.category_id || categories[0]?.id || 'cat_qalam'
  );
  const [sortOrder, setSortOrder] = useState(
    product?.sort_order !== undefined ? String(product.sort_order) : '1'
  );
  const [sku, setSku] = useState(product?.sku || '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [costPrice, setCostPrice] = useState(
    product?.cost_price !== null && product?.cost_price !== undefined
      ? String(product.cost_price)
      : ''
  );
  const [compareAtPrice, setCompareAtPrice] = useState(
    product?.compare_at_price ? String(product.compare_at_price) : ''
  );
  const [stock, setStock] = useState(product ? String(product.stock) : '15');
  const [imageUrl, setImageUrl] = useState(product?.image_url || '');
  const [galleryText, setGalleryText] = useState((product?.gallery_urls || []).join(', '));
  const [videoUrl, setVideoUrl] = useState(product?.video_url || '');
  const [description, setDescription] = useState(product?.description || '');
  const [descriptionTh, setDescriptionTh] = useState(product?.description_th || '');
  const [descriptionEn, setDescriptionEn] = useState(product?.description_en || '');
  const [isFeatured, setIsFeatured] = useState(product?.is_featured ?? true);
  const [showOnHome, setShowOnHome] = useState(product?.show_on_home ?? false);
  const [freeShipping, setFreeShipping] = useState(Boolean(product?.free_shipping));
  const [animateImage, setAnimateImage] = useState(Boolean(product?.animate_image));
  const [isActive, setIsActive] = useState(product?.is_active ?? true);

  // Custom Personalization (كتابة اسم أو عبارة خاصة)
  const [customTextEnabled, setCustomTextEnabled] = useState(Boolean(product?.custom_text_enabled));
  const [customTextLabel, setCustomTextLabel] = useState(
    product?.custom_text_label || 'كتابة الاسم أو العبارة المطلوبة على المنتج'
  );
  const [customTextLabelTh, setCustomTextLabelTh] = useState(product?.custom_text_label_th || '');
  const [customTextLabelEn, setCustomTextLabelEn] = useState(product?.custom_text_label_en || '');
  const [customTextRequired, setCustomTextRequired] = useState(Boolean(product?.custom_text_required));
  const [customTextMaxLength, setCustomTextMaxLength] = useState(
    String(product?.custom_text_max_length || 60)
  );
  const [customTextFee, setCustomTextFee] = useState(
    product?.custom_text_fee ? String(product.custom_text_fee) : '0'
  );

  // Timed Promotional Discount state
  const [promoEnabled, setPromoEnabled] = useState(Boolean(product?.promo_enabled));
  const [promoPrice, setPromoPrice] = useState(
    product?.promo_price !== null && product?.promo_price !== undefined
      ? String(product.promo_price)
      : ''
  );
  const [promoStartsAt, setPromoStartsAt] = useState(
    toDatetimeLocalValue(product?.promo_starts_at)
  );
  const [promoEndsAt, setPromoEndsAt] = useState(toDatetimeLocalValue(product?.promo_ends_at));
  const [promoShowCountdown, setPromoShowCountdown] = useState(
    product?.promo_show_countdown !== false
  );
  const [promoLabel, setPromoLabel] = useState(product?.promo_label || '');
  const [promoLabelTh, setPromoLabelTh] = useState(product?.promo_label_th || '');
  const [promoLabelEn, setPromoLabelEn] = useState(product?.promo_label_en || '');

  // Translations collapsible & busy state
  const [showTranslations, setShowTranslations] = useState(false);
  const [translating, setTranslating] = useState(false);

  const [variantRows, setVariantRows] = useState<VariantDraftRow[]>(() => {
    const parsed = parseProductVariants(product?.variants || []);
    return parsed.map((v) => ({
      label: v.label,
      label_th: v.label_th || '',
      label_en: v.label_en || '',
      priceText: v.price !== null && v.price !== undefined ? String(v.price) : '',
      imageUrl: v.image_url || '',
    }));
  });

  const isOrphanCategory =
    Boolean(categoryId) && !categories.some((c) => c.id === categoryId);

  const handleAutoTranslateProduct = async () => {
    const batch: { id: string; text: string }[] = [];
    if (name.trim()) batch.push({ id: 'name', text: name.trim() });
    if (description.trim()) batch.push({ id: 'desc', text: description.trim() });
    if (promoLabel.trim()) batch.push({ id: 'promo_label', text: promoLabel.trim() });
    if (customTextEnabled && customTextLabel.trim()) {
      batch.push({ id: 'custom_label', text: customTextLabel.trim() });
    }
    variantRows.forEach((v, idx) => {
      if (v.label.trim()) batch.push({ id: `var_${idx}`, text: v.label.trim() });
    });

    if (batch.length === 0) return;
    setTranslating(true);
    try {
      const res = await translateBatchWithAI(batch, geminiApiKey);
      if (res.name) {
        setNameTh(res.name.th || nameTh);
        setNameEn(res.name.en || nameEn);
      }
      if (res.desc) {
        setDescriptionTh(res.desc.th || descriptionTh);
        setDescriptionEn(res.desc.en || descriptionEn);
      }
      if (res.promo_label) {
        setPromoLabelTh(res.promo_label.th || promoLabelTh);
        setPromoLabelEn(res.promo_label.en || promoLabelEn);
      }
      if (res.custom_label) {
        setCustomTextLabelTh(res.custom_label.th || customTextLabelTh);
        setCustomTextLabelEn(res.custom_label.en || customTextLabelEn);
      }
      setVariantRows((prev) =>
        prev.map((row, idx) => {
          const r = res[`var_${idx}`];
          if (!r) return row;
          return {
            ...row,
            label_th: r.th || row.label_th,
            label_en: r.en || row.label_en,
          };
        })
      );
      setShowTranslations(true);
    } finally {
      setTranslating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedVariants: StoreProductVariantOption[] = variantRows
      .map((r) => {
        const label = r.label.trim();
        if (!label) return null;
        const pTrim = r.priceText.trim();
        const pNum = pTrim !== '' ? Number(pTrim) : null;
        return {
          label,
          price: pNum !== null && !Number.isNaN(pNum) && pNum >= 0 ? pNum : null,
          ...(r.imageUrl.trim() ? { image_url: r.imageUrl.trim() } : {}),
          ...(r.label_th.trim() ? { label_th: r.label_th.trim() } : {}),
          ...(r.label_en.trim() ? { label_en: r.label_en.trim() } : {}),
        };
      })
      .filter(Boolean) as StoreProductVariantOption[];

    const galleryUrls = galleryText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedPromoPrice =
      promoPrice.trim() !== '' && Number(promoPrice) > 0 ? Number(promoPrice) : null;

    const saved: StoreProduct = {
      id: product?.id || `prod_${Date.now().toString().slice(-6)}`,
      name: name.trim(),
      name_th: nameTh.trim() || undefined,
      name_en: nameEn.trim() || undefined,
      category_id: categoryId,
      sku: sku.trim() || `FSH-${Date.now().toString().slice(-4)}`,
      price: Math.max(0, Number(price) || 0),
      cost_price: costPrice.trim() !== '' ? Math.max(0, Number(costPrice) || 0) : null,
      compare_at_price: compareAtPrice.trim() ? Math.max(0, Number(compareAtPrice) || 0) : null,
      stock: Math.max(0, Math.floor(Number(stock) || 0)),
      image_url: imageUrl.trim(),
      gallery_urls: galleryUrls,
      video_url: videoUrl.trim() || undefined,
      variants: cleanedVariants,
      custom_text_enabled: customTextEnabled,
      custom_text_label: customTextEnabled ? customTextLabel.trim() || undefined : undefined,
      custom_text_label_th: customTextEnabled ? customTextLabelTh.trim() || undefined : undefined,
      custom_text_label_en: customTextEnabled ? customTextLabelEn.trim() || undefined : undefined,
      custom_text_required: customTextEnabled ? customTextRequired : false,
      custom_text_max_length: Math.max(10, Math.floor(Number(customTextMaxLength) || 60)),
      custom_text_fee: customTextEnabled ? Math.max(0, Number(customTextFee) || 0) : 0,
      description: description.trim(),
      description_th: descriptionTh.trim() || undefined,
      description_en: descriptionEn.trim() || undefined,
      sort_order: Math.max(1, Math.floor(Number(sortOrder) || 1)),
      promo_enabled: promoEnabled,
      promo_price: promoEnabled ? parsedPromoPrice : null,
      promo_starts_at: promoEnabled ? fromDatetimeLocalValue(promoStartsAt) : undefined,
      promo_ends_at: promoEnabled ? fromDatetimeLocalValue(promoEndsAt) : undefined,
      promo_show_countdown: promoEnabled ? promoShowCountdown : false,
      promo_label: promoLabel.trim() || undefined,
      promo_label_th: promoLabelTh.trim() || undefined,
      promo_label_en: promoLabelEn.trim() || undefined,
      is_featured: isFeatured,
      show_on_home: showOnHome,
      free_shipping: freeShipping,
      animate_image: animateImage,
      is_active: isActive,
      created_at: product?.created_at || new Date().toISOString(),
    };
    onSave(saved);
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <h2 className="text-base font-extrabold text-slate-900">
            {isEdit ? 'تعديل بيانات المنتج' : 'إضافة منتج جديد للمتجر'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82dvh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">اسم المنتج *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: طقم أقلام قصب جاوي (5 مقاسات)"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">ترتيب العرض</label>
              <input
                type="number"
                min="1"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm tabular-nums focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">القسم *</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
            >
              {isOrphanCategory && (
                <option value={categoryId}>⚠️ قسم محذوف ({categoryId}) — يُنصح بتغييره</option>
              )}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {isOrphanCategory && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>القسم المربوط سابقاً غير موجود في الأقسام الحالية؛ اختر قسماً نشطاً ليظهر المنتج تحته.</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">السعر ({currency}) *</label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                سعر التكلفة ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="اختياري للربح"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">سعر قبل الخصم</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                placeholder="اختياري"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">الكمية بالمخزون *</label>
              <input
                required
                type="number"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="mb-1 block text-xs font-bold text-slate-700">رمز SKU / الباركود</label>
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="تلقائي"
                dir="ltr"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">رابط الصورة الرئيسية *</label>
              <input
                required
                dir="ltr"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view?usp=sharing أو رابط مباشر"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-mono focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
              {extractDriveFileId(imageUrl) ? (
                <p className="text-[11px] font-bold text-emerald-700">
                  تم التعرف على رابط Google Drive وسيُحوّل للعرض المباشر تلقائياً.
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  يقبل روابط الصور المباشرة أو Google Drive (مشاركة: أي شخص لديه الرابط).
                </p>
              )}
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 font-semibold">
                المقاس المثالي: <span className="font-mono font-bold text-slate-800">800×600</span> أو{' '}
                <span className="font-mono font-bold text-slate-800">800×800</span> px (حجم 100–250 KB) — تظهر كاملة بدون قص أو تمطيط.
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-900 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={animateImage}
                  onChange={(e) => setAnimateImage(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                <span>صورة متحركة (GIF / WebP) — الحفاظ على الحركة وتخزين سريع</span>
              </label>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <StoreImage
                src={imageUrl}
                alt={name || 'معاينة الصورة'}
                aspectClass="aspect-[4/3]"
                fitMode="contain"
                preserveAnimation={animateImage}
              />
            </div>
          </div>

          {/* Timed Promotional Discount Section */}
          <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-extrabold text-rose-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoEnabled}
                  onChange={(e) => setPromoEnabled(e.target.checked)}
                  className="h-4 w-4 rounded accent-rose-600"
                />
                <Clock className="w-4 h-4 text-rose-700" />
                <span>تفعيل عرض وتخفيض مؤقت (يعود للسعر الأصلي تلقائياً عند الانتهاء)</span>
              </label>
            </div>

            {promoEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    سعر العرض المؤقت ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={promoPrice}
                    onChange={(e) => setPromoPrice(e.target.value)}
                    placeholder={`أقل من ${price || '0'}`}
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    نص شارة العرض (اختياري)
                  </label>
                  <input
                    value={promoLabel}
                    onChange={(e) => setPromoLabel(e.target.value)}
                    placeholder="عرض خاص لفترة محدودة"
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    بداية العرض (اختياري — فوري إذا تُرك فارغاً)
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={promoStartsAt}
                    onChange={(e) => setPromoStartsAt(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    انتهاء العرض *
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={promoEndsAt}
                    onChange={(e) => setPromoEndsAt(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promoShowCountdown}
                      onChange={(e) => setPromoShowCountdown(e.target.checked)}
                      className="h-4 w-4 rounded accent-rose-600"
                    />
                    <span>إظهار العداد التنازلي الحي لانتهاء العرض على البطاقة ونافذة المنتج</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Per-Variant Custom Pricing + Per-Variant Image Builder */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  الخيارات والمقاسات (مع تسعير وصورة خاصة لكل خيار)
                </p>
                <p className="text-[11px] text-slate-500">
                  أضف خيارات (مثل: اللون الأسود، مقاس A4) ويمكنك ربط صورة خاصة تظهر عند اختياره.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setVariantRows((prev) => [
                    ...prev,
                    { label: '', label_th: '', label_en: '', priceText: '', imageUrl: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-800 hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة خيار</span>
              </button>
            </div>

            {variantRows.length > 0 && (
              <div className="space-y-2.5">
                {variantRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2"
                  >
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-6">
                        <input
                          value={row.label}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, label: e.target.value } : item
                              )
                            )
                          }
                          placeholder="اسم الخيار (مثال: أسود / A4)"
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs focus:border-emerald-700 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="col-span-5">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.priceText}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, priceText: e.target.value } : item
                              )
                            )
                          }
                          placeholder={`السعر (${price || 'الأساسي'} ${currency})`}
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs tabular-nums focus:border-emerald-700 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setVariantRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          title="حذف الخيار"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        dir="ltr"
                        value={row.imageUrl}
                        onChange={(e) =>
                          setVariantRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, imageUrl: e.target.value } : item
                            )
                          )
                        }
                        placeholder="اختياري: رابط صورة خاصة بهذا الخيار (Drive أو رابط مباشر)"
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-mono focus:border-emerald-700 focus:bg-white focus:outline-none"
                      />
                      {row.imageUrl.trim() && (
                        <div className="w-9 h-9 rounded-lg border border-slate-200 overflow-hidden bg-white shrink-0">
                          <StoreImage
                            src={row.imageUrl}
                            alt={row.label || 'خيار'}
                            aspectClass="w-full h-full"
                            fitMode="contain"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                روابط صور إضافية (اختياري، مفصولة بفاصلة)
              </label>
              <input
                dir="ltr"
                value={galleryText}
                onChange={(e) => setGalleryText(e.target.value)}
                placeholder="https://..., https://..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Video className="w-3.5 h-3.5 text-emerald-700" />
                <span>رابط فيديو توضيحي للمنتج (اختياري)</span>
              </label>
              <input
                dir="ltr"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="YouTube / Google Drive / Vimeo / MP4"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-mono focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Custom Personalization Option (كتابة اسم أو عبارة خاصة) */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-extrabold text-teal-950 cursor-pointer">
              <input
                type="checkbox"
                checked={customTextEnabled}
                onChange={(e) => setCustomTextEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              <PenLine className="w-4 h-4 text-teal-700" />
              <span>تفعيل التخصيص حسب الطلب (كتابة اسم / عبارة مخصصة من العميل)</span>
            </label>

            {customTextEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    نص السؤال أو التوجيه الذي يظهر للعميل
                  </label>
                  <input
                    value={customTextLabel}
                    onChange={(e) => setCustomTextLabel(e.target.value)}
                    placeholder="مثال: اكتب الاسم المطلوب نقشه أو كتابته"
                    className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    رسوم إضافية للتخصيص ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={customTextFee}
                    onChange={(e) => setCustomTextFee(e.target.value)}
                    placeholder="0 = مجاني"
                    className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    الحد الأقصى للحروف
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="250"
                    value={customTextMaxLength}
                    onChange={(e) => setCustomTextMaxLength(e.target.value)}
                    className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customTextRequired}
                      onChange={(e) => setCustomTextRequired(e.target.checked)}
                      className="h-4 w-4 rounded accent-teal-700"
                    />
                    <span>حقل إجباري</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">وصف المنتج</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اكتب مواصفات المنتج ومميزاته..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Inline AR / TH / EN Translations + AI Auto-Translate */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowTranslations((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-950 cursor-pointer"
              >
                <Languages className="w-4 h-4 text-indigo-700" />
                <span>الترجمة المدمجة للمنتج (التايلاندية والإنجليزية)</span>
                {showTranslations ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                disabled={translating || !name.trim()}
                onClick={handleAutoTranslateProduct}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
              >
                {translating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>ترجمة تلقائية بالذكاء الاصطناعي</span>
              </button>
            </div>

            {showTranslations && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      اسم المنتج (التايلاندية - TH)
                    </label>
                    <input
                      dir="ltr"
                      value={nameTh}
                      onChange={(e) => setNameTh(e.target.value)}
                      placeholder="ชื่อสินค้าภาษาไทย..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      اسم المنتج (الإنجليزية - EN)
                    </label>
                    <input
                      dir="ltr"
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
                      placeholder="Product name in English..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      وصف المنتج (التايلاندية - TH)
                    </label>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={descriptionTh}
                      onChange={(e) => setDescriptionTh(e.target.value)}
                      placeholder="รายละเอียดสินค้า..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      وصف المنتج (الإنجليزية - EN)
                    </label>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={descriptionEn}
                      onChange={(e) => setDescriptionEn(e.target.value)}
                      placeholder="Product description..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                {promoLabel.trim() && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        شارة العرض (TH)
                      </label>
                      <input
                        dir="ltr"
                        value={promoLabelTh}
                        onChange={(e) => setPromoLabelTh(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        شارة العرض (EN)
                      </label>
                      <input
                        dir="ltr"
                        value={promoLabelEn}
                        onChange={(e) => setPromoLabelEn(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                {customTextEnabled && customTextLabel.trim() && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        سؤال التخصيص (TH)
                      </label>
                      <input
                        dir="ltr"
                        value={customTextLabelTh}
                        onChange={(e) => setCustomTextLabelTh(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">
                        سؤال التخصيص (EN)
                      </label>
                      <input
                        dir="ltr"
                        value={customTextLabelEn}
                        onChange={(e) => setCustomTextLabelEn(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                {variantRows.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-indigo-200/70">
                    <p className="text-[11px] font-extrabold text-indigo-900">ترجمة الخيارات:</p>
                    {variantRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                        <span className="text-xs font-bold text-slate-700 truncate">
                          {row.label || `#${idx + 1}`}
                        </span>
                        <input
                          dir="ltr"
                          value={row.label_th}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, label_th: e.target.value } : it
                              )
                            )
                          }
                          placeholder="TH..."
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <input
                          dir="ltr"
                          value={row.label_en}
                          onChange={(e) =>
                            setVariantRows((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, label_en: e.target.value } : it
                              )
                            )
                          }
                          placeholder="EN..."
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-700"
              />
              <span>متاح للبيع في المتجر</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-600"
              />
              <span>منتج مميز</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
              <input
                type="checkbox"
                checked={showOnHome}
                onChange={(e) => setShowOnHome(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-700"
              />
              <span>عرض في الصفحة العامة</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-extrabold text-teal-900 cursor-pointer">
              <input
                type="checkbox"
                checked={freeShipping}
                onChange={(e) => setFreeShipping(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              <span>السعر شامل التوصيل (توصيل مجاني لهذا المنتج)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-800 px-6 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-900 cursor-pointer"
            >
              {isEdit ? 'حفظ التعديلات' : 'إضافة المنتج'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
