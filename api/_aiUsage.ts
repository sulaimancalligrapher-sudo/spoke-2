declare const process: any;

export type AiPlanTier = 'free' | 'paid';

export type AiFeatureCategory = 'pronunciation' | 'translation' | 'tts' | 'other';

export interface AiModelCounters {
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

export interface AiRecentError {
  at: number;
  model: string;
  feature: AiFeatureCategory;
  statusCode: number;
  message: string;
}

export interface AiUsageDaily {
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
  features: Record<AiFeatureCategory, { requests: number; success: number; errors: number; rateLimit429: number }>;
  recentErrors: AiRecentError[];
}

export interface AiUsageConfig {
  planTier: AiPlanTier;
  dailyLimits: Record<string, number>;
  updatedAt: number;
}

export interface AiUsageReport {
  dateKey: string;
  timezone: string;
  resetLabel: string;
  msUntilReset: number;
  hasGeminiApiKey: boolean;
  hasGroqApiKey: boolean;
  config: AiUsageConfig;
  daily: AiUsageDaily;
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

export const DEFAULT_MONITOR_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbxjOltRjg6u2pt9y1gq74w3kOEn5AQdwUMGV8Tec7XzwN01APnuEUv03cmhSdZ48YFX3Q/exec';

export const DEFAULT_FREE_MODEL_LIMITS: Record<string, number> = {
  'gemini-3.8-flash': 250,
  'gemini-3.5-transcribe': 250,
  'gemini-flash-latest': 1500,
  'gemini-3.8-flash-lite-tts': 250,
  'groq/whisper-large-v3-turbo': 2000,
  'groq/llama-3.3-70b-versatile': 1000,
};

export const DEFAULT_PAID_MODEL_LIMITS: Record<string, number> = {
  'gemini-3.8-flash': 10000,
  'gemini-3.5-transcribe': 5000,
  'gemini-flash-latest': 10000,
  'gemini-3.8-flash-lite-tts': 5000,
  'groq/whisper-large-v3-turbo': 20000,
  'groq/llama-3.3-70b-versatile': 14400,
};

export function getGeminiPacificDateKey(now: Date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function getMsUntilPacificMidnight(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(now);
    const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const h = getNum('hour') % 24;
    const m = getNum('minute');
    const s = getNum('second');
    const elapsedMs = ((h * 60 + m) * 60 + s) * 1000;
    return Math.max(0, 24 * 60 * 60 * 1000 - elapsedMs);
  } catch {
    return 12 * 60 * 60 * 1000;
  }
}

function createEmptyDaily(dateKey: string): AiUsageDaily {
  return {
    dateKey,
    totals: {
      requests: 0,
      success: 0,
      errors: 0,
      rateLimit429: 0,
      promptTokens: 0,
      candidatesTokens: 0,
      totalTokens: 0,
    },
    models: {
      'gemini-3.8-flash': { requests: 0, success: 0, errors: 0, rateLimit429: 0, promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
      'gemini-3.5-transcribe': { requests: 0, success: 0, errors: 0, rateLimit429: 0, promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
      'gemini-flash-latest': { requests: 0, success: 0, errors: 0, rateLimit429: 0, promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
      'gemini-3.8-flash-lite-tts': { requests: 0, success: 0, errors: 0, rateLimit429: 0, promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
      'groq/whisper-large-v3-turbo': { requests: 0, success: 0, errors: 0, rateLimit429: 0, promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
      'groq/llama-3.3-70b-versatile': { requests: 0, success: 0, errors: 0, rateLimit429: 0, promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
    },
    features: {
      pronunciation: { requests: 0, success: 0, errors: 0, rateLimit429: 0 },
      translation: { requests: 0, success: 0, errors: 0, rateLimit429: 0 },
      tts: { requests: 0, success: 0, errors: 0, rateLimit429: 0 },
      other: { requests: 0, success: 0, errors: 0, rateLimit429: 0 },
    },
    recentErrors: [],
  };
}

function createEmptyConfig(): AiUsageConfig {
  return {
    planTier: 'free',
    dailyLimits: { ...DEFAULT_FREE_MODEL_LIMITS },
    updatedAt: Date.now(),
  };
}

interface InternalUsageState {
  config: AiUsageConfig;
  daily: AiUsageDaily;
  pendingDelta: AiUsageDaily;
  hydrated: boolean;
  lastSyncedAt: string | null;
  sheetSyncOk: boolean | null;
  sheetSyncError?: string;
}

const g = globalThis as any;
if (!g.__FASEEH_AI_USAGE_STATE__) {
  const today = getGeminiPacificDateKey();
  g.__FASEEH_AI_USAGE_STATE__ = {
    config: createEmptyConfig(),
    daily: createEmptyDaily(today),
    pendingDelta: createEmptyDaily(today),
    hydrated: false,
    lastSyncedAt: null,
    sheetSyncOk: null,
    sheetSyncError: undefined,
  } as InternalUsageState;
}
const state: InternalUsageState = g.__FASEEH_AI_USAGE_STATE__;

if (!g.__FASEEH_MODEL_429_COOLDOWNS__) {
  g.__FASEEH_MODEL_429_COOLDOWNS__ = new Map<string, number>();
}
const model429CooldownMap: Map<string, number> = g.__FASEEH_MODEL_429_COOLDOWNS__;
const COOLDOWN_429_MS = 60_000;

export function isModelIn429Cooldown(model: string): boolean {
  const until = model429CooldownMap.get(model);
  if (!until) return false;
  if (Date.now() < until) return true;
  model429CooldownMap.delete(model);
  return false;
}

export function markModel429Cooldown(model: string, durationMs = COOLDOWN_429_MS): void {
  model429CooldownMap.set(model, Date.now() + durationMs);
}

export function extractGeminiHttpStatus(err: any): number {
  const rawStatus =
    Number(err?.status) ||
    Number(err?.statusCode) ||
    Number(err?.response?.status) ||
    Number(err?.cause?.status) ||
    0;
  if (rawStatus >= 400 && rawStatus < 600) return rawStatus;
  const msg = String(err?.message || err || '');
  if (/\b429\b|RESOURCE_EXHAUSTED|Too Many Requests|quota/i.test(msg)) return 429;
  if (/\b403\b|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/\b401\b|UNAUTHENTICATED/i.test(msg)) return 401;
  if (/\b404\b|NOT_FOUND/i.test(msg)) return 404;
  if (/\b503\b|UNAVAILABLE/i.test(msg)) return 503;
  if (/\b500\b|INTERNAL/i.test(msg)) return 500;
  return 0;
}

function ensureDailyDate(target: AiUsageDaily, todayKey: string): AiUsageDaily {
  if (target.dateKey !== todayKey) {
    return createEmptyDaily(todayKey);
  }
  return target;
}

function ensureDailyStructure(raw: any, todayKey: string): AiUsageDaily {
  const base = createEmptyDaily(todayKey);
  if (!raw || typeof raw !== 'object' || raw.dateKey !== todayKey) {
    return base;
  }

  if (raw.totals && typeof raw.totals === 'object') {
    base.totals.requests = Number(raw.totals.requests) || 0;
    base.totals.success = Number(raw.totals.success) || 0;
    base.totals.errors = Number(raw.totals.errors) || 0;
    base.totals.rateLimit429 = Number(raw.totals.rateLimit429) || 0;
    base.totals.promptTokens = Number(raw.totals.promptTokens) || 0;
    base.totals.candidatesTokens = Number(raw.totals.candidatesTokens) || 0;
    base.totals.totalTokens = Number(raw.totals.totalTokens) || 0;
  }

  if (raw.models && typeof raw.models === 'object') {
    for (const [m, stats] of Object.entries<any>(raw.models)) {
      if (!stats || typeof stats !== 'object') continue;
      base.models[m] = {
        requests: Number(stats.requests) || 0,
        success: Number(stats.success) || 0,
        errors: Number(stats.errors) || 0,
        rateLimit429: Number(stats.rateLimit429) || 0,
        promptTokens: Number(stats.promptTokens) || 0,
        candidatesTokens: Number(stats.candidatesTokens) || 0,
        totalTokens: Number(stats.totalTokens) || 0,
        lastUsedAt: stats.lastUsedAt ? Number(stats.lastUsedAt) : undefined,
        lastError: stats.lastError ? String(stats.lastError) : undefined,
      };
    }
  }

  if (raw.features && typeof raw.features === 'object') {
    (['pronunciation', 'translation', 'tts', 'other'] as AiFeatureCategory[]).forEach((f) => {
      const fStats = raw.features[f];
      if (fStats && typeof fStats === 'object') {
        base.features[f] = {
          requests: Number(fStats.requests) || 0,
          success: Number(fStats.success) || 0,
          errors: Number(fStats.errors) || 0,
          rateLimit429: Number(fStats.rateLimit429) || 0,
        };
      }
    });
  }

  if (Array.isArray(raw.recentErrors)) {
    base.recentErrors = raw.recentErrors.slice(0, 10).map((e: any) => ({
      at: Number(e?.at) || Date.now(),
      model: String(e?.model || ''),
      feature: (['pronunciation', 'translation', 'tts', 'other'].includes(e?.feature) ? e.feature : 'other') as AiFeatureCategory,
      statusCode: Number(e?.statusCode) || 0,
      message: String(e?.message || ''),
    }));
  }

  return base;
}

function mergeDailyWithDelta(baseDaily: AiUsageDaily, delta: AiUsageDaily, todayKey: string): AiUsageDaily {
  const target = ensureDailyStructure(baseDaily, todayKey);
  if (delta.dateKey !== todayKey) return target;

  target.totals.requests += delta.totals.requests;
  target.totals.success += delta.totals.success;
  target.totals.errors += delta.totals.errors;
  target.totals.rateLimit429 += delta.totals.rateLimit429;
  target.totals.promptTokens += delta.totals.promptTokens;
  target.totals.candidatesTokens += delta.totals.candidatesTokens;
  target.totals.totalTokens += delta.totals.totalTokens;

  for (const [m, dStats] of Object.entries(delta.models)) {
    if (!dStats.requests && !dStats.success && !dStats.errors) continue;
    if (!target.models[m]) {
      target.models[m] = {
        requests: 0,
        success: 0,
        errors: 0,
        rateLimit429: 0,
        promptTokens: 0,
        candidatesTokens: 0,
        totalTokens: 0,
      };
    }
    const tStats = target.models[m];
    tStats.requests += dStats.requests;
    tStats.success += dStats.success;
    tStats.errors += dStats.errors;
    tStats.rateLimit429 += dStats.rateLimit429;
    tStats.promptTokens += dStats.promptTokens;
    tStats.candidatesTokens += dStats.candidatesTokens;
    tStats.totalTokens += dStats.totalTokens;
    if (dStats.lastUsedAt && (!tStats.lastUsedAt || dStats.lastUsedAt > tStats.lastUsedAt)) {
      tStats.lastUsedAt = dStats.lastUsedAt;
    }
    if (dStats.lastError) tStats.lastError = dStats.lastError;
  }

  (['pronunciation', 'translation', 'tts', 'other'] as AiFeatureCategory[]).forEach((f) => {
    target.features[f].requests += delta.features[f].requests;
    target.features[f].success += delta.features[f].success;
    target.features[f].errors += delta.features[f].errors;
    target.features[f].rateLimit429 += delta.features[f].rateLimit429;
  });

  if (delta.recentErrors.length > 0) {
    const combined = [...delta.recentErrors, ...target.recentErrors];
    const seen = new Set<string>();
    target.recentErrors = combined
      .filter((item) => {
        const key = `${item.at}_${item.model}_${item.statusCode}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 10);
  }

  return target;
}

function applyCallToBucket(
  bucket: AiUsageDaily,
  params: {
    model: string;
    feature: AiFeatureCategory;
    ok: boolean;
    statusCode?: number;
    promptTokens?: number;
    candidatesTokens?: number;
    totalTokens?: number;
    errorMessage?: string;
    now: number;
  }
) {
  const { model, feature, ok, statusCode = ok ? 200 : 500, promptTokens = 0, candidatesTokens = 0, totalTokens = 0, errorMessage, now } = params;
  const is429 = statusCode === 429 || /\b429\b|quota|resource_exhausted/i.test(errorMessage || '');

  bucket.totals.requests += 1;
  if (ok) bucket.totals.success += 1;
  else bucket.totals.errors += 1;
  if (is429) bucket.totals.rateLimit429 += 1;
  bucket.totals.promptTokens += promptTokens;
  bucket.totals.candidatesTokens += candidatesTokens;
  bucket.totals.totalTokens += totalTokens || promptTokens + candidatesTokens;

  if (!bucket.models[model]) {
    bucket.models[model] = {
      requests: 0,
      success: 0,
      errors: 0,
      rateLimit429: 0,
      promptTokens: 0,
      candidatesTokens: 0,
      totalTokens: 0,
    };
  }
  const m = bucket.models[model];
  m.requests += 1;
  if (ok) m.success += 1;
  else m.errors += 1;
  if (is429) m.rateLimit429 += 1;
  m.promptTokens += promptTokens;
  m.candidatesTokens += candidatesTokens;
  m.totalTokens += totalTokens || promptTokens + candidatesTokens;
  m.lastUsedAt = now;
  if (!ok && errorMessage) {
    m.lastError = String(errorMessage).slice(0, 220);
  }

  const f = bucket.features[feature] || bucket.features.other;
  f.requests += 1;
  if (ok) f.success += 1;
  else f.errors += 1;
  if (is429) f.rateLimit429 += 1;

  if (!ok) {
    bucket.recentErrors = [
      {
        at: now,
        model,
        feature,
        statusCode: is429 ? 429 : statusCode || 500,
        message: String(errorMessage || 'خطأ غير محدد').slice(0, 200),
      },
      ...bucket.recentErrors,
    ].slice(0, 10);
  }
}

export function resolveWebhookUrl(overrideUrl?: string): string {
  const cleanOverride = String(overrideUrl || '').trim();
  if (cleanOverride && cleanOverride.startsWith('http')) return cleanOverride;
  const envUrl = String(process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
  if (envUrl && envUrl.startsWith('http')) return envUrl;
  return DEFAULT_MONITOR_WEBHOOK_URL;
}

export function resolveRequestWebhookUrl(req: any): string | undefined {
  if (!req) return undefined;
  const headerVal = req.headers?.['x-sheets-webhook'];
  const rawHeader = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  const bodyVal = typeof req.body === 'object' && req.body ? req.body.webhookUrl : undefined;
  const queryVal = typeof req.query?.webhookUrl === 'string' ? req.query.webhookUrl : undefined;
  for (const candidate of [rawHeader, bodyVal, queryVal]) {
    const clean = String(candidate || '').trim();
    if (clean && clean.startsWith('http')) {
      return clean;
    }
  }
  return undefined;
}

function normalizeSheetConfig(rawCfg: any): AiUsageConfig {
  const tier: AiPlanTier = rawCfg?.planTier === 'paid' ? 'paid' : 'free';
  const baseLimits = tier === 'paid' ? { ...DEFAULT_PAID_MODEL_LIMITS } : { ...DEFAULT_FREE_MODEL_LIMITS };
  if (rawCfg?.dailyLimits && typeof rawCfg.dailyLimits === 'object') {
    for (const [k, v] of Object.entries<any>(rawCfg.dailyLimits)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) {
        baseLimits[k] = Math.round(n);
      }
    }
  }
  return {
    planTier: tier,
    dailyLimits: baseLimits,
    updatedAt: Number(rawCfg?.updatedAt) || Date.now(),
  };
}

export async function fetchAiUsageFromSheet(webhookUrl?: string, timeoutMs = 4500): Promise<boolean> {
  const targetUrl = resolveWebhookUrl(webhookUrl);
  if (!targetUrl) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const url = `${targetUrl}${sep}action=get_ai_usage_monitor&_t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'Mozilla/5.0',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!parsed || parsed.success !== true || !parsed.range) {
      state.sheetSyncOk = false;
      state.sheetSyncError =
        parsed?.error ||
        'لم يتم تحديث كود Apps Script بعد لدعم حفظ مراقب الذكاء الاصطناعي في الرئيسية A30:B34.';
      return false;
    }

    const todayKey = getGeminiPacificDateKey();
    state.daily = ensureDailyDate(state.daily, todayKey);
    state.pendingDelta = ensureDailyDate(state.pendingDelta, todayKey);

    if (parsed.config && typeof parsed.config === 'object') {
      if (!state.hydrated || Number(parsed.config.updatedAt || 0) >= state.config.updatedAt) {
        state.config = normalizeSheetConfig(parsed.config);
      }
    }

    const sheetDaily = ensureDailyStructure(parsed.daily, todayKey);
    if (sheetDaily.totals.requests >= state.daily.totals.requests || !state.hydrated) {
      state.daily = mergeDailyWithDelta(sheetDaily, state.pendingDelta, todayKey);
    }

    state.hydrated = true;
    state.sheetSyncOk = true;
    state.sheetSyncError = undefined;
    if (parsed.syncedAt) {
      state.lastSyncedAt = String(parsed.syncedAt);
    }
    return true;
  } catch (err: any) {
    state.sheetSyncOk = false;
    state.sheetSyncError = err?.name === 'AbortError' ? 'انتهت مهلة الاتصال بورقة الرئيسية' : String(err?.message || err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function pushAiUsageToSheet(webhookUrl?: string, timeoutMs = 4500): Promise<boolean> {
  const targetUrl = resolveWebhookUrl(webhookUrl);
  if (!targetUrl) return false;

  const todayKey = getGeminiPacificDateKey();
  state.daily = ensureDailyDate(state.daily, todayKey);
  state.pendingDelta = ensureDailyDate(state.pendingDelta, todayKey);

  // If this instance has not hydrated yet and has pending deltas, hydrate first so we never overwrite A30:B34 with stale small numbers
  if (!state.hydrated) {
    await fetchAiUsageFromSheet(targetUrl, Math.min(timeoutMs, 2000));
  }

  const nowIso = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'Mozilla/5.0',
      },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({
        action: 'save_ai_usage_monitor',
        dateKey: state.daily.dateKey,
        config: state.config,
        daily: state.daily,
        syncedAt: nowIso,
      }),
    });
    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!parsed || parsed.success !== true) {
      state.sheetSyncOk = false;
      state.sheetSyncError =
        parsed?.error ||
        'لم يستجب Apps Script لـ save_ai_usage_monitor — تأكد من نشر أحدث كود لـ Google Apps Script.';
      return false;
    }

    state.pendingDelta = createEmptyDaily(todayKey);
    state.hydrated = true;
    state.sheetSyncOk = true;
    state.sheetSyncError = undefined;
    state.lastSyncedAt = String(parsed.syncedAt || nowIso);
    return true;
  } catch (err: any) {
    state.sheetSyncOk = false;
    state.sheetSyncError = err?.name === 'AbortError' ? 'انتهت مهلة الحفظ في ورقة الرئيسية' : String(err?.message || err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function recordAiCall(params: {
  model: string;
  feature: AiFeatureCategory;
  ok: boolean;
  statusCode?: number;
  promptTokens?: number;
  candidatesTokens?: number;
  totalTokens?: number;
  errorMessage?: string;
}): void {
  const now = Date.now();
  const todayKey = getGeminiPacificDateKey(new Date(now));
  state.daily = ensureDailyDate(state.daily, todayKey);
  state.pendingDelta = ensureDailyDate(state.pendingDelta, todayKey);

  applyCallToBucket(state.daily, { ...params, now });
  applyCallToBucket(state.pendingDelta, { ...params, now });

  if (params.statusCode === 429 || /\b429\b|quota|resource_exhausted/i.test(params.errorMessage || '')) {
    markModel429Cooldown(params.model);
  }
}

export async function flushAiUsageBestEffort(webhookUrl?: string, maxWaitMs = 950): Promise<void> {
  if (!state.pendingDelta.totals.requests) return;
  try {
    await Promise.race([
      pushAiUsageToSheet(webhookUrl, 2500),
      new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
    ]);
  } catch {
    // non-fatal
  }
}

export async function getAiUsageReport(webhookUrl?: string, forceSheetRefresh = false): Promise<AiUsageReport> {
  const todayKey = getGeminiPacificDateKey();
  state.daily = ensureDailyDate(state.daily, todayKey);
  state.pendingDelta = ensureDailyDate(state.pendingDelta, todayKey);

  if (!state.hydrated || forceSheetRefresh) {
    await fetchAiUsageFromSheet(webhookUrl, 4500);
  } else if (state.pendingDelta.totals.requests > 0) {
    await pushAiUsageToSheet(webhookUrl, 3500);
  }

  return {
    dateKey: state.daily.dateKey,
    timezone: 'America/Los_Angeles',
    resetLabel: 'منتصف الليل بتوقيت المحيط الهادئ (Pacific)',
    msUntilReset: getMsUntilPacificMidnight(),
    hasGeminiApiKey: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
    hasGroqApiKey: Boolean(String(process.env.GROQ_API_KEY || '').trim()),
    config: {
      planTier: state.config.planTier,
      dailyLimits: { ...state.config.dailyLimits },
      updatedAt: state.config.updatedAt,
    },
    daily: state.daily,
    sync: {
      range: 'الرئيسية!A30:B34',
      sheetSyncOk: state.sheetSyncOk,
      lastSyncedAt: state.lastSyncedAt,
      sheetSyncError: state.sheetSyncError,
    },
    presets: {
      free: { ...DEFAULT_FREE_MODEL_LIMITS },
      paid: { ...DEFAULT_PAID_MODEL_LIMITS },
    },
  };
}

export async function updateAiUsageSettings(params: {
  planTier?: AiPlanTier;
  dailyLimits?: Record<string, number>;
  resetToday?: boolean;
  syncAction?: 'pull' | 'push';
  webhookUrl?: string;
}): Promise<AiUsageReport> {
  const todayKey = getGeminiPacificDateKey();

  if (params.syncAction === 'pull') {
    await fetchAiUsageFromSheet(params.webhookUrl, 5000);
    return getAiUsageReport(params.webhookUrl, false);
  }

  if (!state.hydrated) {
    await fetchAiUsageFromSheet(params.webhookUrl, 3000);
  }

  if (params.planTier === 'free' || params.planTier === 'paid') {
    const preset = params.planTier === 'paid' ? DEFAULT_PAID_MODEL_LIMITS : DEFAULT_FREE_MODEL_LIMITS;
    state.config.planTier = params.planTier;
    state.config.dailyLimits = { ...preset };
    state.config.updatedAt = Date.now();
  }

  if (params.dailyLimits && typeof params.dailyLimits === 'object') {
    for (const [k, v] of Object.entries(params.dailyLimits)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) {
        state.config.dailyLimits[k] = Math.round(n);
      }
    }
    state.config.updatedAt = Date.now();
  }

  if (params.resetToday) {
    state.daily = createEmptyDaily(todayKey);
    state.pendingDelta = createEmptyDaily(todayKey);
    state.hydrated = true;
  }

  await pushAiUsageToSheet(params.webhookUrl, 5000);
  return getAiUsageReport(params.webhookUrl, false);
}

// =========================================================================
// Groq Silent Backup Helpers (Whisper STT + Llama 3.3 Chat Completion)
// =========================================================================

function decodeBase64ToUint8Array(base64Str: string): Uint8Array {
  const binStr = atob(base64Str);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function getExtensionForAudioMime(mimeType: string): string {
  const clean = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (clean.includes('mp4') || clean.includes('m4a') || clean.includes('aac')) return 'm4a';
  if (clean.includes('ogg') || clean.includes('opus')) return 'ogg';
  if (clean.includes('wav')) return 'wav';
  if (clean.includes('mpeg') || clean.includes('mp3')) return 'mp3';
  if (clean.includes('flac')) return 'flac';
  return 'webm';
}

export async function transcribeAudioWithGroqWhisper(params: {
  audioBase64: string;
  mimeType: string;
  targetWord?: string;
  feature?: AiFeatureCategory;
}): Promise<{ ok: boolean; text?: string; error?: string; statusCode?: number }> {
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  const modelName = 'groq/whisper-large-v3-turbo';
  const feature = params.feature || 'pronunciation';

  if (!groqKey) {
    return { ok: false, error: 'GROQ_API_KEY not configured' };
  }
  if (isModelIn429Cooldown(modelName)) {
    return { ok: false, statusCode: 429, error: 'Groq Whisper in 429 cooldown' };
  }

  try {
    let rawBase64 = String(params.audioBase64 || '').trim();
    const commaIdx = rawBase64.indexOf(',');
    if (commaIdx !== -1) rawBase64 = rawBase64.slice(commaIdx + 1);

    const bytes = decodeBase64ToUint8Array(rawBase64);
    const cleanMime = (params.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    const ext = getExtensionForAudioMime(cleanMime);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: cleanMime });

    const formData = new FormData();
    formData.append('file', blob, `recording.${ext}`);
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append('language', 'ar');
    formData.append('response_format', 'json');
    formData.append('temperature', '0');
    formData.append(
      'prompt',
      params.targetWord
        ? `نطق عربي فصيح بالحركات والتشكيل. السياق التعليمي: ${params.targetWord}`
        : 'نطق عربي فصيح بالحركات والتشكيل.'
    );

    const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
      },
      body: formData,
    });

    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      const msg = data?.error?.message || `Groq Whisper HTTP ${resp.status}`;
      recordAiCall({
        model: modelName,
        feature,
        ok: false,
        statusCode: resp.status,
        errorMessage: msg,
      });
      return { ok: false, statusCode: resp.status, error: msg };
    }

    const transcript = String(data?.text || '').trim();
    recordAiCall({
      model: modelName,
      feature,
      ok: true,
      statusCode: 200,
    });
    return { ok: true, text: transcript, statusCode: 200 };
  } catch (err: any) {
    const msg = String(err?.message || err || 'Groq Whisper network error');
    recordAiCall({
      model: modelName,
      feature,
      ok: false,
      statusCode: 500,
      errorMessage: msg,
    });
    return { ok: false, statusCode: 500, error: msg };
  }
}

export async function callGroqChatCompletion(params: {
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  temperature?: number;
  maxTokens?: number;
  responseJson?: boolean;
  feature?: AiFeatureCategory;
}): Promise<{ ok: boolean; text?: string; error?: string; statusCode?: number }> {
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  const modelName = 'groq/llama-3.3-70b-versatile';
  const feature = params.feature || 'translation';

  if (!groqKey) {
    return { ok: false, error: 'GROQ_API_KEY not configured' };
  }
  if (isModelIn429Cooldown(modelName)) {
    return { ok: false, statusCode: 429, error: 'Groq LLM in 429 cooldown' };
  }

  try {
    const payload: any = {
      model: 'llama-3.3-70b-versatile',
      messages: params.messages,
      temperature: params.temperature ?? 0.2,
      max_tokens: params.maxTokens ?? 2048,
    };
    if (params.responseJson) {
      payload.response_format = { type: 'json_object' };
    }

    const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      const msg = data?.error?.message || `Groq Chat HTTP ${resp.status}`;
      recordAiCall({
        model: modelName,
        feature,
        ok: false,
        statusCode: resp.status,
        errorMessage: msg,
      });
      return { ok: false, statusCode: resp.status, error: msg };
    }

    const usage = data?.usage || {};
    const content = String(data?.choices?.[0]?.message?.content || '').trim();
    recordAiCall({
      model: modelName,
      feature,
      ok: true,
      statusCode: 200,
      promptTokens: Number(usage.prompt_tokens) || 0,
      candidatesTokens: Number(usage.completion_tokens) || 0,
      totalTokens: Number(usage.total_tokens) || 0,
    });

    return { ok: true, text: content, statusCode: 200 };
  } catch (err: any) {
    const msg = String(err?.message || err || 'Groq Chat network error');
    recordAiCall({
      model: modelName,
      feature,
      ok: false,
      statusCode: 500,
      errorMessage: msg,
    });
    return { ok: false, statusCode: 500, error: msg };
  }
}
