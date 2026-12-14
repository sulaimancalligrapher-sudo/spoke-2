import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { getActiveSheetsWebhookUrl } from '../utils/googleSheets';

interface AiModelCounters {
  requests: number;
  success: number;
  errors: number;
  rateLimit429: number;
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
  lastUsedAt?: number;
  lastError?: string;
}

type AiFeatureCategory = 'pronunciation' | 'translation' | 'tts' | 'other';

interface AiRecentError {
  at: number;
  model: string;
  feature: AiFeatureCategory;
  statusCode: number;
  message: string;
}

interface AiUsageReportResponse {
  success?: boolean;
  dateKey: string;
  timezone: string;
  resetLabel: string;
  msUntilReset: number;
  hasGeminiApiKey: boolean;
  hasGroqApiKey: boolean;
  config: {
    planTier: 'free' | 'paid';
    dailyLimits: Record<string, number>;
    updatedAt: number;
  };
  daily: {
    dateKey: string;
    totals: {
      requests: number;
      success: number;
      errors: number;
      rateLimit429: number;
      promptTokens: number;
      candidatesTokens: number;
      totalTokens: number;
    };
    models: Record<string, AiModelCounters>;
    features: Record<
      AiFeatureCategory,
      { requests: number; success: number; errors: number; rateLimit429: number }
    >;
    recentErrors: AiRecentError[];
  };
  sync: {
    range: string;
    sheetSyncOk: boolean | null;
    lastSyncedAt: string | null;
    sheetSyncError?: string;
  };
  presets: {
    free: Record<string, number>;
    paid: Record<string, number>;
  };
}

interface AiUsageMonitorPanelProps {
  webhookUrl?: string;
}

const MODEL_META: Record<
  string,
  { title: string; role: string; provider: 'gemini' | 'groq' }
> = {
  'gemini-3.8-flash': {
    title: 'Gemini 3.8 Flash',
    role: 'الاستماع الأساسي للنطق + الترجمة الموحدة',
    provider: 'gemini',
  },
  'gemini-3.5-transcribe': {
    title: 'Gemini 3.5 Transcribe',
    role: 'تفريغ صوتي احتياطي (المستوى الثاني)',
    provider: 'gemini',
  },
  'gemini-flash-latest': {
    title: 'Gemini Flash Latest',
    role: 'احتياطي عام للسمع والترجمة (المستوى الثالث)',
    provider: 'gemini',
  },
  'gemini-3.8-flash-lite-tts': {
    title: 'Gemini 3.8 Flash Lite TTS',
    role: 'توليد النطق العربي المعياري للمعلم',
    provider: 'gemini',
  },
  'groq/whisper-large-v3-turbo': {
    title: 'Groq Whisper Large v3 Turbo',
    role: 'احتياطي صامت لتقييم النطق الصوتي عند تعثر أو ضغط Gemini',
    provider: 'groq',
  },
  'groq/llama-3.3-70b-versatile': {
    title: 'Groq Llama 3.3 70B',
    role: 'احتياطي صامت للترجمة السريعة عند تعثر أو ضغط Gemini',
    provider: 'groq',
  },
};

const FEATURE_META: Record<AiFeatureCategory, { label: string; desc: string }> = {
  pronunciation: {
    label: 'تقييم النطق الصوتي',
    desc: 'طلبات تفريغ ومقارنة نطق الطلاب (/api/evaluate)',
  },
  translation: {
    label: 'الترجمة التلقائية',
    desc: 'ترجمة الواجهة والمناهج إلى التايلاندية والإنجليزية (/api/translate)',
  },
  tts: {
    label: 'النطق الآلي (TTS)',
    desc: 'توليد الصوت العربي فائق الدقة للكلمات والدروس (/api/tts)',
  },
  other: {
    label: 'فحص الاتصال والتشخيص',
    desc: 'اختبار جاهزية مفاتيح الخادم (/api/ai-status)',
  },
};

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AiUsageMonitorPanel: React.FC<AiUsageMonitorPanelProps> = ({ webhookUrl }) => {
  const [report, setReport] = useState<AiUsageReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [editableLimits, setEditableLimits] = useState<Record<string, string>>({});
  const [countdownMs, setCountdownMs] = useState<number>(0);

  const [diagResult, setDiagResult] = useState<{
    loading: boolean;
    geminiOk?: boolean;
    geminiMsg?: string;
    groqOk?: boolean;
    groqStatus?: string;
    groqMsg?: string;
  } | null>(null);

  const syncEditableLimitsFromReport = useCallback((data: AiUsageReportResponse) => {
    const next: Record<string, string> = {};
    const keys = Object.keys(MODEL_META);
    keys.forEach((k) => {
      next[k] = String(data.config?.dailyLimits?.[k] ?? data.presets?.free?.[k] ?? 250);
    });
    setEditableLimits(next);
  }, []);

  const fetchReport = useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (webhookUrl) params.set('webhookUrl', webhookUrl);
        if (opts?.forceRefresh) params.set('refresh', '1');
        params.set('_t', String(Date.now()));
        const res = await fetch(`/api/ai-usage?${params.toString()}`);
        const data: AiUsageReportResponse = await res.json();
        if (!res.ok || data.success === false) {
          throw new Error((data as any)?.error || 'تعذر قراءة بيانات المراقب');
        }
        setReport(data);
        setCountdownMs(data.msUntilReset || 0);
        if (!opts?.silent) {
          syncEditableLimitsFromReport(data);
        }
      } catch (err: any) {
        if (!opts?.silent) {
          setErrorMsg(err?.message || 'حدث خطأ أثناء تحميل بيانات مراقب الذكاء الاصطناعي');
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [webhookUrl, syncEditableLimitsFromReport]
  );

  useEffect(() => {
    fetchReport({ forceRefresh: true });
  }, [fetchReport]);

  // Silent 25s polling while panel is mounted
  useEffect(() => {
    const poll = setInterval(() => {
      fetchReport({ silent: true });
    }, 25000);
    return () => clearInterval(poll);
  }, [fetchReport]);

  // Live 1s countdown until Pacific midnight
  useEffect(() => {
    const tick = setInterval(() => {
      setCountdownMs((prev) => (prev > 1000 ? prev - 1000 : 0));
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const postUpdate = async (payload: Record<string, any>, successMsg: string) => {
    setSaving(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/ai-usage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          webhookUrl: webhookUrl || undefined,
        }),
      });
      const data: AiUsageReportResponse = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error((data as any)?.error || 'فشل تحديث الإعدادات');
      }
      setReport(data);
      setCountdownMs(data.msUntilReset || 0);
      syncEditableLimitsFromReport(data);
      setStatusNotice(successMsg);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر حفظ التعديلات');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustomLimits = async () => {
    const parsedLimits: Record<string, number> = {};
    for (const [k, rawVal] of Object.entries(editableLimits)) {
      const n = Number(rawVal);
      if (Number.isFinite(n) && n > 0) {
        parsedLimits[k] = Math.round(n);
      }
    }
    await postUpdate(
      { dailyLimits: parsedLimits },
      'تم حفظ الحدود اليومية ومزامنتها مع ورقة الرئيسية (A30:B34).'
    );
  };

  const handleSyncToSheetNow = async () => {
    setSyncingSheet(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/ai-usage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          syncAction: 'push',
          webhookUrl: webhookUrl || undefined,
        }),
      });
      const data: AiUsageReportResponse = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error((data as any)?.error || 'تعذر المزامنة مع الشيت');
      }
      setReport(data);
      if (data.sync?.sheetSyncOk) {
        setStatusNotice('تم حفظ ومزامنة الإحصائيات في ورقة «الرئيسية» (A30:B34) بنجاح!');
      } else {
        setErrorMsg(
          data.sync?.sheetSyncError ||
            'لم تكتمل المزامنة مع Google Apps Script — تأكد من تحديث ونشر السكربت.'
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر المزامنة مع Google Sheets');
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleTestLiveConnections = async () => {
    setDiagResult({ loading: true });
    try {
      const res = await fetch('/api/ai-status', {
        headers: { 'x-sheets-webhook': getActiveSheetsWebhookUrl() },
      });
      const data = await res.json();
      setDiagResult({
        loading: false,
        geminiOk: data.configured && data.status === 'active',
        geminiMsg:
          data.status === 'active'
            ? `متصل بنجاح (${data.sample || 'جاهز'})`
            : data.error || data.message || 'غير متصل',
        groqOk: data.groqConfigured && data.groqStatus === 'active',
        groqStatus: data.groqStatus,
        groqMsg: !data.groqConfigured
          ? 'غير مضاف في Vercel'
          : data.groqStatus === 'active'
          ? 'متصل وجاهز كاحتياطي صامت'
          : data.groqError || 'خطأ في مفتاح Groq',
      });
      fetchReport({ silent: true });
    } catch (err: any) {
      setDiagResult({
        loading: false,
        geminiOk: false,
        geminiMsg: err?.message || 'فشل الاتصال بالسيرفر',
        groqOk: false,
        groqMsg: 'تعذر الفحص',
      });
    }
  };

  const modelKeys = useMemo(() => {
    const baseKeys = Object.keys(MODEL_META);
    const dynamicKeys = Object.keys(report?.daily?.models || {});
    return Array.from(new Set([...baseKeys, ...dynamicKeys]));
  }, [report]);

  const totals = report?.daily?.totals || {
    requests: 0,
    success: 0,
    errors: 0,
    rateLimit429: 0,
    promptTokens: 0,
    candidatesTokens: 0,
    totalTokens: 0,
  };

  const successRate =
    totals.requests > 0 ? Math.round((totals.success / totals.requests) * 100) : 100;

  return (
    <div className="space-y-5 font-cairo" dir="rtl">
      {/* Top Header Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0 shadow-sm">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  مراقب استهلاك وحصص الذكاء الاصطناعي (Gemini + Groq الاحتياطي)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  تاريخ الحصة: {report?.dateKey || '—'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                متابعة فورية لطلبات النطق والترجمة وأخطاء 429 والتحول التلقائي الصامت إلى Groq، مع حفظ السجل في ورقة <strong>«الرئيسية» ({report?.sync?.range || 'A30:B34'})</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTestLiveConnections}
              disabled={Boolean(diagResult?.loading)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-all cursor-pointer disabled:opacity-60"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>{diagResult?.loading ? 'جاري الفحص...' : 'اختبار اتصال المفاتيح'}</span>
            </button>

            <button
              type="button"
              onClick={handleSyncToSheetNow}
              disabled={syncingSheet}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{syncingSheet ? 'جاري المزامنة...' : 'حفظ في الرئيسية A30:B34'}</span>
            </button>

            <button
              type="button"
              onClick={() => fetchReport({ forceRefresh: true })}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {/* Status Badges Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          {/* Gemini Server Key Status */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <div>
                <div className="text-[11px] font-bold text-slate-800">GEMINI_API_KEY (Vercel)</div>
                <div className="text-[10px] text-slate-500">المحرك الأساسي</div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                !report
                  ? 'bg-slate-200 text-slate-700'
                  : report.hasGeminiApiKey
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-rose-100 text-rose-800'
              }`}
            >
              {!report ? (loading ? 'جاري الفحص' : 'تعذر الفحص') : report.hasGeminiApiKey ? 'مفعّل' : 'مفقود'}
            </span>
          </div>

          {/* Groq Server Key Status */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <div>
                <div className="text-[11px] font-bold text-slate-800">GROQ_API_KEY (Vercel)</div>
                <div className="text-[10px] text-slate-500">الاحتياطي الصامت</div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                !report
                  ? 'bg-slate-200 text-slate-700'
                  : report.hasGroqApiKey
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {!report ? (loading ? 'جاري الفحص' : 'تعذر الفحص') : report.hasGroqApiKey ? 'مفعّل' : 'غير مضاف'}
            </span>
          </div>

          {/* Countdown */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              <div>
                <div className="text-[11px] font-bold text-slate-800">تجديد الحصة اليومية</div>
                <div className="text-[10px] text-slate-500">منتصف ليل المحيط الهادئ</div>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2 py-1 rounded-lg border border-slate-200">
              {formatDurationMs(countdownMs)}
            </span>
          </div>

          {/* Google Sheet Sync Badge */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <div>
                <div className="text-[11px] font-bold text-slate-800">مزامنة الرئيسية (A30:B34)</div>
                <div className="text-[10px] text-slate-500 truncate max-w-[145px]">
                  {report?.sync?.lastSyncedAt
                    ? new Date(report.sync.lastSyncedAt).toLocaleTimeString('ar-EG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'لم تتم المزامنة بعد'}
                </div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                report?.sync?.sheetSyncOk === true
                  ? 'bg-emerald-100 text-emerald-800'
                  : report?.sync?.sheetSyncOk === false
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {report?.sync?.sheetSyncOk === true
                ? 'متزامن'
                : report?.sync?.sheetSyncOk === false
                ? 'ينتظر تحديث السكربت'
                : 'معلّق'}
            </span>
          </div>
        </div>

        {/* Live Connection Test Result */}
        {diagResult && !diagResult.loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-900 text-white text-xs">
            <div className="flex items-center gap-2">
              {diagResult.geminiOk ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>
                <strong>Gemini:</strong> {diagResult.geminiMsg}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {diagResult.groqOk ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>
                <strong>Groq:</strong> {diagResult.groqMsg}
              </span>
            </div>
          </div>
        )}

        {/* Notices / Sync guidance */}
        {statusNotice && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}
        {(errorMsg || report?.sync?.sheetSyncOk === false) && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              {errorMsg ||
                `${report?.sync?.sheetSyncError || 'تعذر الوصول لنطاق A30:B34.'} — انسخ كود Apps Script المحدث من تبويب «إعدادات ربط Google Sheets» وانشر إصداراً جديداً (New Version) ليبدأ الحفظ التلقائي في ورقة الرئيسية.`}
            </span>
          </div>
        )}
      </div>

      {/* 429 Quota Alert Banner */}
      {totals.rateLimit429 > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-4 flex items-start gap-3 text-rose-900">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold">
              تنبيه: تم تسجيل {totals.rateLimit429} استجابة حدّ سرعة/حصة (429) اليوم!
            </div>
            <p className="text-rose-800/90">
              عند وصول أحد نماذج Gemini للحد، يتم تفعيل تبريد تلقائي لمدة 60 ثانية والتحويل صامتاً إلى Groq (في حال توفر GROQ_API_KEY) دون انقطاع للطالب.
            </p>
          </div>
        </div>
      )}

      {/* KPI Totals Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">إجمالي طلبات اليوم</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
            {totals.requests.toLocaleString('en-US')}
          </div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-1">
            ناجح: {totals.success.toLocaleString('en-US')}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">نسبة النجاح</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono">
            {successRate}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            أخطاء أخرى: {Math.max(0, totals.errors - totals.rateLimit429)}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">أخطاء الحصة (429)</div>
          <div
            className={`text-2xl font-extrabold mt-1 font-mono ${
              totals.rateLimit429 > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {totals.rateLimit429.toLocaleString('en-US')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">تبريد 60 ثانية تلقائي</div>
        </div>

        <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">إجمالي التوكنز (Tokens)</div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1 font-mono">
            {totals.totalTokens.toLocaleString('en-US')}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            إدخال {totals.promptTokens.toLocaleString('en-US')} / إخراج{' '}
            {totals.candidatesTokens.toLocaleString('en-US')}
          </div>
        </div>
      </div>

      {/* Plan Tier & Limits Controls */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-emerald-600" />
              <span>خطة الحصة والحدود اليومية التقديرية للنماذج</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              اختر الباقة السريعة أو عدّل الحد اليومي لكل نموذج لحساب نسبة الاستهلاك بدقة في اللوحة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                postUpdate(
                  { planTier: 'free' },
                  'تم تفعيل حدود الباقة المجانية (Free) وحفظها في الرئيسية A30:B34.'
                )
              }
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                report?.config?.planTier !== 'paid'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              الباقة المجانية (Free)
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() =>
                postUpdate(
                  { planTier: 'paid' },
                  'تم تفعيل حدود الباقة المدفوعة (Paid Tier 1) وحفظها في الرئيسية A30:B34.'
                )
              }
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                report?.config?.planTier === 'paid'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              الباقة المدفوعة (Paid)
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تصفير عداد اليوم</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                <span className="text-[11px] font-bold text-rose-800">تأكيد التصفير؟</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setConfirmReset(false);
                    await postUpdate(
                      { resetToday: true },
                      'تم تصفير عداد استهلاك اليوم ومزامنته مع ورقة الرئيسية.'
                    );
                  }}
                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  نعم
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded-lg bg-white text-slate-700 text-[11px] font-bold border border-slate-200 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Per-Model Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-2">
          {modelKeys.map((modelKey) => {
            const meta = MODEL_META[modelKey] || {
              title: modelKey,
              role: 'نموذج إضافي',
              provider: modelKey.startsWith('groq/') ? 'groq' : 'gemini',
            };
            const stats: AiModelCounters = report?.daily?.models?.[modelKey] || {
              requests: 0,
              success: 0,
              errors: 0,
              rateLimit429: 0,
              promptTokens: 0,
              candidatesTokens: 0,
              totalTokens: 0,
            };
            const limitNum =
              Number(report?.config?.dailyLimits?.[modelKey]) ||
              Number(editableLimits[modelKey]) ||
              250;
            const pct = Math.min(100, Math.round((stats.requests / Math.max(1, limitNum)) * 100));
            const barColor =
              pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500';

            return (
              <div
                key={modelKey}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900">{meta.title}</h4>
                      <div className="text-[10px] font-mono text-slate-500">{modelKey}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        meta.provider === 'groq'
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                      }`}
                    >
                      {meta.provider === 'groq' ? 'Groq احتياطي صامت' : 'Gemini أساسي'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{meta.role}</p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-700 font-mono">
                      {stats.requests} / {limitNum}
                    </span>
                    <span className="text-slate-600 font-mono">{pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className={`h-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                  <div className="bg-white rounded-xl p-1.5 border border-slate-200/80">
                    <div className="text-slate-500">ناجح</div>
                    <div className="font-bold text-emerald-700 font-mono">{stats.success}</div>
                  </div>
                  <div className="bg-white rounded-xl p-1.5 border border-slate-200/80">
                    <div className="text-slate-500">429</div>
                    <div
                      className={`font-bold font-mono ${
                        stats.rateLimit429 > 0 ? 'text-rose-600' : 'text-slate-700'
                      }`}
                    >
                      {stats.rateLimit429}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl p-1.5 border border-slate-200/80">
                    <div className="text-slate-500">توكنز</div>
                    <div className="font-bold text-indigo-700 font-mono">
                      {stats.totalTokens.toLocaleString('en-US')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                  <label className="text-[10px] font-bold text-slate-600 whitespace-nowrap">
                    الحد اليومي:
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editableLimits[modelKey] ?? String(limitNum)}
                    onChange={(e) =>
                      setEditableLimits((prev) => ({
                        ...prev,
                        [modelKey]: e.target.value,
                      }))
                    }
                    className="w-24 px-2 py-1 rounded-lg bg-white border border-slate-300 text-xs font-mono text-left"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCustomLimits}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ الحدود المخصصة'}</span>
          </button>
        </div>
      </div>

      {/* Per-Feature Breakdown & Recent Errors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Features */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">توزيع الاستهلاك حسب الميزة</h3>
          <div className="space-y-2.5">
            {(Object.keys(FEATURE_META) as AiFeatureCategory[]).map((fKey) => {
              const meta = FEATURE_META[fKey];
              const fStats = report?.daily?.features?.[fKey] || {
                requests: 0,
                success: 0,
                errors: 0,
                rateLimit429: 0,
              };
              return (
                <div
                  key={fKey}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{meta.label}</div>
                    <div className="text-[11px] text-slate-500">{meta.desc}</div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-800">
                      {fStats.requests} طلب
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold">
                      ✓ {fStats.success}
                    </span>
                    {fStats.errors > 0 && (
                      <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold">
                        ✗ {fStats.errors}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Errors + Vercel Guide */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            سجل آخر الأخطاء والملاحظات ({report?.daily?.recentErrors?.length || 0})
          </h3>

          {!report?.daily?.recentErrors?.length ? (
            <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>لا توجد أي أخطاء مسجلة اليوم — جميع الطلبات تعمل بسلاسة!</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {report.daily.recentErrors.map((errItem, idx) => (
                <div
                  key={`${errItem.at}_${idx}`}
                  className="p-3 rounded-2xl bg-rose-50/60 border border-rose-200/80 text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-rose-900">
                    <span className="font-mono">
                      [{errItem.statusCode}] {errItem.model}
                    </span>
                    <span className="text-[10px] text-rose-700 font-mono">
                      {new Date(errItem.at).toLocaleTimeString('ar-EG')}
                    </span>
                  </div>
                  <div className="text-rose-800 break-words">{errItem.message}</div>
                </div>
              ))}
            </div>
          )}

          <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-200 text-[11px] space-y-1.5 leading-relaxed">
            <div className="font-bold text-emerald-400">
              إعداد المفاتيح في Vercel وتخزين الشيت:
            </div>
            <div>
              • تعتمد المنصة على المتغيرات السرية في <strong>Vercel Environment Variables</strong>:
              <span className="font-mono text-white mx-1">GEMINI_API_KEY</span> و
              <span className="font-mono text-white mx-1">GROQ_API_KEY</span> (من console.groq.com).
            </div>
            <div>
              • تُحفظ إعدادات الخطة وعدّادات اليوم تلقائياً في ورقة <strong>«الرئيسية»</strong> بالخلايا{' '}
              <span className="font-mono text-amber-300">A30:B34</span> دون المساس ببيانات المشرفين (D:F).
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
