import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Heart,
  Link2,
  MessageCircle,
  Minus,
  PenLine,
  PlayCircle,
  ShoppingCart,
  Truck,
  Plus,
  X,
} from 'lucide-react';
import type { StoreCategory, StoreProduct, StoreSettings } from '../../types';
import { dedupeMediaUrls, extractDriveFileId } from '../../utils/mediaUrl';
import {
  buildLineContactUrl,
  buildStoreProductShareUrl,
  formatCountdownParts,
  resolveCartEntryUnitPrice,
  resolveEffectiveProductPricing,
  resolveProductPreserveAnimation,
  resolveVariantUnitPrice,
} from '../../utils/storeSheets';
import type { SupportedLang } from '../../utils/translations';
import {
  getLocalizedStoreCategoryName,
  getLocalizedStoreProductCustomLabel,
  getLocalizedStoreProductDesc,
  getLocalizedStoreProductName,
  getLocalizedStoreVariantLabel,
  getStoreUiText,
} from '../../utils/storeI18n';
import { StoreImage } from './StoreImage';

interface ProductModalProps {
  product: StoreProduct;
  category?: StoreCategory;
  settings: StoreSettings;
  botUsername?: string;
  lang?: SupportedLang;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onAddToCart: (product: StoreProduct, variant: string, qty: number, customText?: string) => void;
  onClose: () => void;
}

function resolveEmbedVideoSource(
  rawUrl?: string
): { kind: 'iframe' | 'video'; src: string } | null {
  const s = String(rawUrl || '').trim();
  if (!s) return null;

  // YouTube
  const ytMatch = s.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/
  );
  if (ytMatch && ytMatch[1]) {
    return {
      kind: 'iframe',
      src: `https://www.youtube.com/embed/${encodeURIComponent(ytMatch[1])}?autoplay=1&rel=0`,
    };
  }

  // Vimeo
  const vimeoMatch = s.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${encodeURIComponent(vimeoMatch[1])}?autoplay=1`,
    };
  }

  // Google Drive video preview
  const driveId = extractDriveFileId(s);
  if (driveId) {
    return {
      kind: 'iframe',
      src: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
    };
  }

  // Direct video file URL (.mp4 / .webm / .mov)
  return { kind: 'video', src: s };
}

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  category,
  settings,
  botUsername,
  lang = 'ar',
  isFavorite,
  onToggleFavorite,
  onAddToCart,
  onClose,
}) => {
  const tUi = (key: string) => getStoreUiText(settings, key, lang);

  const images = useMemo(
    () =>
      dedupeMediaUrls([
        product.image_url,
        ...(product.gallery_urls || []),
        ...(product.variants || []).map((v) => v.image_url || ''),
      ]),
    [product.image_url, product.gallery_urls, product.variants]
  );

  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState(product.variants[0]?.label || '');
  const [customText, setCustomText] = useState('');
  const [customError, setCustomError] = useState('');
  const [videoOpen, setVideoOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const videoSource = useMemo(
    () => resolveEmbedVideoSource(product.video_url),
    [product.video_url]
  );

  // Sync initial variant image if the default variant has a dedicated photo
  useEffect(() => {
    const firstVarImg = product.variants[0]?.image_url?.trim();
    if (!firstVarImg) {
      setActiveImgIdx(0);
      return;
    }
    const idx = images.findIndex((u) => {
      const d1 = extractDriveFileId(u);
      const d2 = extractDriveFileId(firstVarImg);
      return (d1 && d2 && d1 === d2) || u === firstVarImg;
    });
    if (idx >= 0) setActiveImgIdx(idx);
  }, [product.id]);

  const pricing = resolveEffectiveProductPricing(product, nowMs);
  useEffect(() => {
    if (!pricing.isPromoActive || pricing.endsAtMs === null) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pricing.isPromoActive, pricing.endsAtMs]);

  useEffect(() => {
    if (!videoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVideoOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [videoOpen]);

  const outOfStock = product.stock <= 0;
  const currentPrice = resolveCartEntryUnitPrice(product, selectedVariant, customText, nowMs);
  const prodName = getLocalizedStoreProductName(product, lang);
  const prodDesc = getLocalizedStoreProductDesc(product, lang);
  const catName = category
    ? getLocalizedStoreCategoryName(category, lang)
    : tUi('default_category_label');
  const customLabel = getLocalizedStoreProductCustomLabel(product, settings, lang);
  const customMaxLen = Math.max(10, Number(product.custom_text_max_length) || 60);
  const customFee = Math.max(0, Number(product.custom_text_fee) || 0);

  const countdown =
    pricing.isPromoActive && pricing.showCountdown && pricing.endsAtMs !== null
      ? formatCountdownParts(pricing.endsAtMs, nowMs)
      : null;

  const tgHandle = (settings.telegram_username || botUsername || '').replace(/^@/, '').trim();
  const tgUrl = tgHandle ? `https://t.me/${tgHandle}` : '';
  const lineUrl = buildLineContactUrl(settings.line_url);

  const handleSelectVariant = (variantLabel: string, variantImageUrl?: string) => {
    setSelectedVariant(variantLabel);
    if (variantImageUrl && variantImageUrl.trim()) {
      const dTarget = extractDriveFileId(variantImageUrl);
      const foundIdx = images.findIndex((u) => {
        const du = extractDriveFileId(u);
        return (du && dTarget && du === dTarget) || u === variantImageUrl.trim();
      });
      if (foundIdx >= 0) setActiveImgIdx(foundIdx);
    }
  };

  const handleAdd = () => {
    if (outOfStock) return;
    const cleanCustom = customText.trim();
    if (product.custom_text_enabled && product.custom_text_required && !cleanCustom) {
      setCustomError(tUi('custom_text_required_err'));
      return;
    }
    onAddToCart(product, selectedVariant, qty, cleanCustom || undefined);
    onClose();
  };

  const handleCopyLink = () => {
    const shareUrl = buildStoreProductShareUrl(product.id);
    navigator.clipboard
      ?.writeText(shareUrl)
      .then(() => {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 overflow-y-auto"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`absolute top-4 ${lang === 'ar' ? 'left-4' : 'right-4'} z-10 flex items-center gap-2`}
        >
          <button
            type="button"
            onClick={handleCopyLink}
            className="rounded-xl border border-slate-200 bg-white/95 px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            title={tUi('share_product_btn')}
          >
            {copiedLink ? (
              <Check className="h-4 w-4 text-emerald-700" />
            ) : (
              <Link2 className="h-4 w-4 text-sky-700" />
            )}
            <span className="hidden sm:inline">
              {copiedLink ? tUi('copied_btn') : tUi('share_product_btn')}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white/95 p-2 text-slate-800 hover:bg-slate-100 cursor-pointer"
            aria-label={tUi('close_label')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Gallery */}
          <div className="md:col-span-6 bg-slate-50 p-5 space-y-3 border-b md:border-b-0 md:border-l border-slate-200">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <StoreImage
                src={images[activeImgIdx] || product.image_url}
                alt={prodName}
                aspectClass="aspect-[4/3]"
                fitMode="contain"
                preserveAnimation={resolveProductPreserveAnimation(product)}
              />
              {pricing.isPromoActive && pricing.discountPercent > 0 && (
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-extrabold shadow-xs tabular-nums">
                  -{pricing.discountPercent}%
                </div>
              )}
              {product.free_shipping && (
                <div
                  className={`absolute ${
                    pricing.isPromoActive && pricing.discountPercent > 0 ? 'top-11' : 'top-3'
                  } right-3 px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-extrabold shadow-xs inline-flex items-center gap-1`}
                >
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>{tUi('free_shipping_included_badge')}</span>
                </div>
              )}
            </div>

            {(images.length > 1 || videoSource) && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    className={`w-16 h-12 shrink-0 overflow-hidden rounded-xl border-2 cursor-pointer transition-colors bg-white ${
                      activeImgIdx === idx
                        ? 'border-emerald-800'
                        : 'border-slate-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <StoreImage
                      src={url}
                      alt={`${prodName} ${idx + 1}`}
                      aspectClass="w-full h-full"
                      fitMode="contain"
                    />
                  </button>
                ))}
                {videoSource && (
                  <button
                    type="button"
                    onClick={() => setVideoOpen(true)}
                    className="w-16 h-12 shrink-0 rounded-xl border-2 border-emerald-300 bg-emerald-950 text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-emerald-900 transition-colors"
                    title={tUi('watch_video_btn')}
                  >
                    <PlayCircle className="w-5 h-5 text-amber-300" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Details */}
          <div className="md:col-span-6 p-6 md:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-bold">
                <span>{catName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono" dir="ltr">
                  {product.sku}
                </span>
                {outOfStock ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-700 font-extrabold">{tUi('out_of_stock')}</span>
                  </>
                ) : product.stock <= 5 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 font-extrabold">
                      {tUi('low_stock_prefix')} {product.stock} {tUi('low_stock_suffix')}
                    </span>
                  </>
                ) : null}
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                {prodName}
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`text-2xl font-extrabold tabular-nums ${
                    pricing.isPromoActive ? 'text-rose-700' : 'text-emerald-900'
                  }`}
                >
                  {currentPrice} {settings.currency}
                </span>
                {pricing.crossedOutPrice !== null && pricing.crossedOutPrice > currentPrice && (
                  <span className="text-sm text-slate-400 line-through tabular-nums">
                    {pricing.crossedOutPrice} {settings.currency}
                  </span>
                )}
                {product.free_shipping && (
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs font-extrabold inline-flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>{tUi('free_shipping_included_badge')}</span>
                  </span>
                )}
              </div>

              {countdown && countdown.active && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-extrabold text-amber-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-700" />
                    <span>{tUi('promo_ends_in')}</span>
                  </span>
                  <span dir="ltr" className="font-mono tabular-nums text-rose-700">
                    {countdown.days > 0 ? `${countdown.days}d ` : ''}
                    {countdown.hours}:{countdown.minutes}:{countdown.seconds}
                  </span>
                </div>
              )}

              <p className="text-sm leading-relaxed text-slate-600">{prodDesc}</p>

              {videoSource && (
                <button
                  type="button"
                  onClick={() => setVideoOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-extrabold text-emerald-900 transition-colors cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{tUi('watch_video_btn')}</span>
                </button>
              )}

              {product.variants.length > 0 && (
                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-extrabold text-slate-900">
                    {tUi('choose_variant')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const variantPrice = resolveVariantUnitPrice(product, variant.label, nowMs);
                      const active = selectedVariant === variant.label;
                      return (
                        <button
                          key={variant.label}
                          type="button"
                          onClick={() => handleSelectVariant(variant.label, variant.image_url)}
                          className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-emerald-800 bg-emerald-800 text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-700'
                          }`}
                        >
                          <span>{getLocalizedStoreVariantLabel(variant, lang)}</span>
                          <span
                            className={`${lang === 'ar' ? 'mr-1.5' : 'ml-1.5'} tabular-nums ${
                              active ? 'text-emerald-100' : 'text-slate-500'
                            }`}
                          >
                            · {variantPrice} {settings.currency}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {product.custom_text_enabled && (
                <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-950">
                      <PenLine className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>
                        {customLabel}
                        {product.custom_text_required ? ' *' : ''}
                      </span>
                    </label>
                    {customFee > 0 && (
                      <span className="text-[11px] font-extrabold text-teal-800 tabular-nums shrink-0">
                        +{customFee} {settings.currency}
                      </span>
                    )}
                  </div>
                  <input
                    value={customText}
                    maxLength={customMaxLen}
                    onChange={(e) => {
                      setCustomText(e.target.value);
                      if (customError) setCustomError('');
                    }}
                    placeholder={customLabel}
                    className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                    <span>
                      {customError && <span className="text-rose-700">{customError}</span>}
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {customText.length}/{customMaxLen}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-slate-800 hover:bg-slate-200 rounded-r-xl cursor-pointer"
                    aria-label={tUi('decrease_qty')}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-extrabold tabular-nums">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                    className="p-2.5 text-slate-800 hover:bg-slate-200 rounded-l-xl cursor-pointer"
                    aria-label={tUi('increase_qty')}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAdd}
                  title={outOfStock ? tUi('out_of_stock') : tUi('add_to_cart')}
                  aria-label={outOfStock ? tUi('out_of_stock') : tUi('add_to_cart')}
                  className="flex-1 inline-flex items-center justify-center rounded-xl bg-emerald-800 px-5 py-3 text-white hover:bg-emerald-900 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ShoppingCart className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(product.id)}
                  className={`rounded-xl border p-3 transition-colors cursor-pointer ${
                    isFavorite
                      ? 'border-rose-200 bg-rose-50 text-rose-600'
                      : 'border-slate-300 bg-white text-slate-500 hover:text-slate-900'
                  }`}
                  aria-label={tUi('favorite_label')}
                >
                  <Heart className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`} />
                </button>
              </div>

              {(tgUrl || lineUrl) && (
                <div className={`grid ${tgUrl && lineUrl ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                  {tgUrl && (
                    <a
                      href={tgUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-3 text-xs font-bold text-slate-800 hover:bg-sky-50 hover:border-sky-200 transition-colors"
                    >
                      <MessageCircle className="h-4 w-4 text-sky-600 shrink-0" />
                      <span className="truncate">{tUi('ask_tg_product')}</span>
                    </a>
                  )}
                  {lineUrl && (
                    <a
                      href={lineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 py-2.5 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition-colors"
                    >
                      <MessageCircle className="h-4 w-4 text-emerald-700 shrink-0" />
                      <span className="truncate">{tUi('line_follow_order_btn')}</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Video Lightbox Modal */}
      {videoOpen && videoSource && (
        <div
          className="fixed inset-0 z-[105] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setVideoOpen(false);
          }}
        >
          <div
            className="w-full max-w-3xl rounded-3xl border border-slate-700 bg-slate-900 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between text-white">
              <span className="text-xs sm:text-sm font-extrabold truncate">
                {tUi('video_modal_title')} · {prodName}
              </span>
              <button
                type="button"
                onClick={() => setVideoOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                aria-label={tUi('close_label')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video bg-black w-full">
              {videoSource.kind === 'iframe' ? (
                <iframe
                  src={videoSource.src}
                  title={prodName}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={videoSource.src}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
