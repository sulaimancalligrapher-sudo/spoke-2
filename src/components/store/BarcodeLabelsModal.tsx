import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Barcode,
  FileText,
  Loader2,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import type { StoreProduct, StoreSettings } from '../../types';
import {
  buildA4PdfBlobFromCanvases,
  drawCode128OnCanvas,
  getCode128SvgRects,
  shareBlobFileIfSupported,
  triggerScopedPrint,
} from '../../utils/barcodePrint';
import { resolveEffectiveProductPricing } from '../../utils/storeSheets';

interface BarcodeLabelsModalProps {
  products: StoreProduct[];
  settings: StoreSettings;
  onClose: () => void;
}

interface LabelEntry {
  product: StoreProduct;
  code: string;
  price: number;
}

export const BarcodeLabelsModal: React.FC<BarcodeLabelsModalProps> = ({
  products,
  settings,
  onClose,
}) => {
  const currency = settings.currency || '฿';
  const [query, setQuery] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    products.forEach((p) => {
      if (p.is_active !== false) initial[p.id] = 1;
    });
    return initial;
  });
  const [codeFormat, setCodeFormat] = useState<'code128' | 'qr'>('code128');
  const [colsCount, setColsCount] = useState<3 | 4>(3);
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSkuText, setShowSkuText] = useState(true);
  const [qrDataMap, setQrDataMap] = useState<Record<string, string>>({});
  const [exportingPdf, setExportingPdf] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.name_th || '').toLowerCase().includes(q) ||
        (p.name_en || '').toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }, [products, query]);

  const flatLabels = useMemo<LabelEntry[]>(() => {
    const list: LabelEntry[] = [];
    products.forEach((p) => {
      const count = Math.max(0, Math.floor(qtyMap[p.id] || 0));
      if (count <= 0) return;
      const code = (p.sku || p.id).trim();
      const price = resolveEffectiveProductPricing(p).effectiveBasePrice;
      for (let i = 0; i < count; i++) {
        list.push({ product: p, code, price });
      }
    });
    return list;
  }, [products, qtyMap]);

  useEffect(() => {
    if (codeFormat !== 'qr') return;
    let active = true;
    const uniqueCodes = Array.from(new Set(flatLabels.map((l) => l.code)));
    Promise.all(
      uniqueCodes.map(async (code) => {
        const url = await QRCode.toDataURL(code, { width: 140, margin: 1 });
        return [code, url] as const;
      })
    ).then((pairs) => {
      if (!active) return;
      const map: Record<string, string> = {};
      pairs.forEach(([k, v]) => {
        map[k] = v;
      });
      setQrDataMap(map);
    });
    return () => {
      active = false;
    };
  }, [codeFormat, flatLabels]);

  useEffect(() => {
    const onAfterPrint = () => document.body.classList.remove('store-printing-active');
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      document.body.classList.remove('store-printing-active');
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const updateQty = (id: string, next: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(200, Math.floor(next) || 0)),
    }));
  };

  const applyPreset = (mode: 'one' | 'stock' | 'clear') => {
    const next: Record<string, number> = {};
    products.forEach((p) => {
      if (mode === 'clear') next[p.id] = 0;
      else if (mode === 'one') next[p.id] = p.is_active !== false ? 1 : 0;
      else next[p.id] = Math.max(0, Math.min(100, Math.floor(p.stock || 0)));
    });
    setQtyMap(next);
  };

  const handleExportPdf = async () => {
    if (flatLabels.length === 0) return;
    setExportingPdf(true);
    setStatusMsg(null);
    try {
      if ((document as any).fonts?.ready) {
        try {
          await (document as any).fonts.ready;
        } catch {}
      }

      const W = 1240;
      const H = 1754;
      const margin = 52;
      const gap = 16;
      const cols = colsCount;
      const rowsPerPage = cols === 3 ? 7 : 9;
      const perPage = cols * rowsPerPage;
      const cellW = Math.floor((W - margin * 2 - gap * (cols - 1)) / cols);
      const cellH = Math.floor((H - margin * 2 - gap * (rowsPerPage - 1)) / rowsPerPage);
      const fontFamily = "'Cairo', system-ui, sans-serif";

      // Pre-render QR canvases if needed
      const qrCanvasCache: Record<string, HTMLCanvasElement> = {};
      if (codeFormat === 'qr') {
        const uniqueCodes = Array.from(new Set(flatLabels.map((l) => l.code)));
        for (const c of uniqueCodes) {
          const qc = document.createElement('canvas');
          await QRCode.toCanvas(qc, c, { width: 120, margin: 1 });
          qrCanvasCache[c] = qc;
        }
      }

      const pages: HTMLCanvasElement[] = [];
      for (let start = 0; start < flatLabels.length; start += perPage) {
        const chunk = flatLabels.slice(start, start + perPage);
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);

        chunk.forEach((entry, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const x = margin + c * (cellW + gap);
          const y = margin + r * (cellH + gap);

          // Sticker outline (light dashed cut guide)
          ctx.save();
          ctx.strokeStyle = '#cbd5e1';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, cellW, cellH);
          ctx.restore();

          ctx.save();
          (ctx as any).direction = 'rtl';
          ctx.textAlign = 'center';
          const cx = x + cellW / 2;
          let cy = y + 26;

          if (showStoreName) {
            ctx.fillStyle = '#64748b';
            ctx.font = `700 ${cols === 3 ? 13 : 11}px ${fontFamily}`;
            ctx.fillText((settings.store_name || '').slice(0, 26), cx, cy);
            cy += 22;
          }

          ctx.fillStyle = '#0f172a';
          ctx.font = `800 ${cols === 3 ? 16 : 14}px ${fontFamily}`;
          ctx.fillText(entry.product.name.slice(0, cols === 3 ? 28 : 22), cx, cy);
          cy += 16;

          const codeAreaH = Math.max(48, cellH - (cy - y) - (showPrice || showSkuText ? 44 : 18));
          if (codeFormat === 'code128') {
            const barW = Math.floor(cellW * 0.82);
            drawCode128OnCanvas(ctx, entry.code, Math.round(cx - barW / 2), cy, barW, codeAreaH);
          } else if (qrCanvasCache[entry.code]) {
            const qrSize = Math.min(codeAreaH, Math.floor(cellW * 0.48));
            ctx.drawImage(qrCanvasCache[entry.code], Math.round(cx - qrSize / 2), cy, qrSize, qrSize);
          }

          const bottomY = y + cellH - 14;
          if (showSkuText || showPrice) {
            const footerTxt = [
              showSkuText ? entry.code : '',
              showPrice ? `${entry.price} ${currency}` : '',
            ]
              .filter(Boolean)
              .join('  ·  ');
            ctx.fillStyle = '#0f172a';
            ctx.font = `800 ${cols === 3 ? 15 : 13}px ${fontFamily}`;
            ctx.fillText(footerTxt, cx, bottomY);
          }
          ctx.restore();
        });

        pages.push(canvas);
      }

      const pdfBlob = buildA4PdfBlobFromCanvases(pages);
      await shareBlobFileIfSupported(pdfBlob, 'store-barcodes-A4.pdf', 'ملصقات باركود المنتجات A4');
      setStatusMsg(`تم تجهيز ملف PDF (${pages.length} صفحة / ${flatLabels.length} ملصق).`);
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintA4 = () => {
    if (flatLabels.length === 0) return;
    document.body.classList.add('store-printing-active');
    window.setTimeout(() => {
      triggerScopedPrint('@page { size: A4 portrait; margin: 8mm; }');
    }, 60);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        onClick={onClose}
      >
        <div
          dir="rtl"
          className="w-full max-w-4xl rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92dvh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Barcode className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  تجهيز وطباعة ملصقات باركود السلع (A4)
                </h3>
                <p className="text-[11px] text-slate-500">
                  اختر المنتجات والكميات لتوليد صفحة ملصقات A4 جاهزة للقص والمسح بكاميرا الجوال
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Print Controls Bar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-700">نوع الباركود وتخطيط الورقة</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCodeFormat('code128')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                      codeFormat === 'code128'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    <Barcode className="w-4 h-4" />
                    <span>باركود خطوطي (Code128)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeFormat('qr')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                      codeFormat === 'qr'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>رمز QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setColsCount(colsCount === 3 ? 4 : 3)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-800 border border-slate-300 cursor-pointer"
                  >
                    {colsCount === 3 ? '3 أعمدة / سطر' : '4 أعمدة / سطر'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-700">محتوى كل ملصق</div>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStoreName}
                      onChange={(e) => setShowStoreName(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-700"
                    />
                    <span>اسم المتجر</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPrice}
                      onChange={(e) => setShowPrice(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-700"
                    />
                    <span>السعر ({currency})</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showSkuText}
                      onChange={(e) => setShowSkuText(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-700"
                    />
                    <span>رمز SKU</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Product Picker & Quantities */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="ابحث بالاسم أو SKU..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 pr-9 pl-3 py-2 text-xs focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset('one')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    ملصق واحد للكل
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('stock')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold border border-emerald-200 cursor-pointer"
                  >
                    حسب المخزون
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('clear')}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold border border-rose-200 cursor-pointer"
                  >
                    تصفير
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                {filteredProducts.map((p) => {
                  const cnt = qtyMap[p.id] || 0;
                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        cnt > 0
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {p.sku || p.id} · {resolveEffectiveProductPricing(p).effectiveBasePrice}{' '}
                          {currency}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateQty(p.id, cnt - 1)}
                          className="w-9 h-9 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          value={cnt}
                          onChange={(e) => updateQty(p.id, Number(e.target.value))}
                          className="w-12 h-9 rounded-lg border border-slate-300 bg-white text-center text-xs font-extrabold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => updateQty(p.id, cnt + 1)}
                          className="w-9 h-9 rounded-lg border border-slate-300 bg-white flex items-center justify-center text-slate-700 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Preview Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold text-slate-700">
                <span>معاينة ورقة الملصقات ({flatLabels.length} ملصق جاهز)</span>
                {statusMsg && <span className="text-emerald-800">{statusMsg}</span>}
              </div>
              {flatLabels.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-xs text-slate-500">
                  اختر كمية ملصق واحد على الأقل لعرض المعاينة والطباعة.
                </div>
              ) : (
                <div
                  className={`grid gap-2.5 p-4 rounded-2xl border border-slate-200 bg-slate-100/70 ${
                    colsCount === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {flatLabels.slice(0, 24).map((entry, idx) => {
                    const svg = getCode128SvgRects(entry.code);
                    return (
                      <div
                        key={`${entry.product.id}-${idx}`}
                        className="rounded-lg border border-dashed border-slate-300 bg-white p-2.5 text-center space-y-1"
                      >
                        {showStoreName && (
                          <div className="text-[10px] font-bold text-slate-500 truncate">
                            {settings.store_name}
                          </div>
                        )}
                        <div className="text-[11px] font-extrabold text-slate-900 truncate">
                          {entry.product.name}
                        </div>
                        {codeFormat === 'code128' ? (
                          <svg
                            viewBox={`0 0 ${svg.viewBoxWidth} 36`}
                            className="h-9 w-full mx-auto"
                            shapeRendering="crispEdges"
                          >
                            <rect x="0" y="0" width={svg.viewBoxWidth} height="36" fill="#ffffff" />
                            {svg.rects.map((r, i) => (
                              <rect key={i} x={r.x} y="2" width={r.w} height="32" fill="#0f172a" />
                            ))}
                          </svg>
                        ) : (
                          qrDataMap[entry.code] && (
                            <img
                              src={qrDataMap[entry.code]}
                              alt={entry.code}
                              className="h-12 w-12 mx-auto object-contain"
                            />
                          )
                        )}
                        {(showSkuText || showPrice) && (
                          <div className="text-[10px] font-extrabold text-slate-800 tabular-nums">
                            {[showSkuText ? entry.code : '', showPrice ? `${entry.price} ${currency}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {flatLabels.length > 24 && (
                    <div className="col-span-full text-center text-[11px] font-bold text-slate-500 pt-1">
                      + {flatLabels.length - 24} ملصق إضافي ستظهر كاملة عند التصدير والطباعة
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-600 tabular-nums">
              إجمالي الملصقات المحددة: {flatLabels.length}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={flatLabels.length === 0 || exportingPdf}
                onClick={handleExportPdf}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {exportingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                <span>تحميل PDF (A4)</span>
              </button>
              <button
                type="button"
                disabled={flatLabels.length === 0}
                onClick={handlePrintA4}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة A4</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Print Portal for A4 Barcode Stickers */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="store-print-portal" dir="rtl" className="bg-white text-slate-900 font-cairo">
            <div
              className={`grid gap-2.5 p-2 ${
                colsCount === 4 ? 'grid-cols-4' : 'grid-cols-3'
              }`}
            >
              {flatLabels.map((entry, idx) => {
                const svg = getCode128SvgRects(entry.code);
                return (
                  <div
                    key={`p-${entry.product.id}-${idx}`}
                    className="border border-dashed border-slate-400 rounded-md p-2 text-center space-y-1 break-inside-avoid"
                  >
                    {showStoreName && (
                      <div className="text-[9px] font-bold text-slate-600 truncate">
                        {settings.store_name}
                      </div>
                    )}
                    <div className="text-[10px] font-extrabold truncate">{entry.product.name}</div>
                    {codeFormat === 'code128' ? (
                      <svg
                        viewBox={`0 0 ${svg.viewBoxWidth} 36`}
                        className="h-9 w-full mx-auto"
                        shapeRendering="crispEdges"
                      >
                        {svg.rects.map((r, i) => (
                          <rect key={i} x={r.x} y="2" width={r.w} height="32" fill="#000" />
                        ))}
                      </svg>
                    ) : (
                      qrDataMap[entry.code] && (
                        <img
                          src={qrDataMap[entry.code]}
                          alt={entry.code}
                          className="h-12 w-12 mx-auto object-contain"
                        />
                      )
                    )}
                    {(showSkuText || showPrice) && (
                      <div className="text-[10px] font-extrabold tabular-nums">
                        {[showSkuText ? entry.code : '', showPrice ? `${entry.price} ${currency}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
