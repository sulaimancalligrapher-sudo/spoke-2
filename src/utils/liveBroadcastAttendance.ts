import { LiveBroadcastAttendanceRecord, LiveBroadcastSettings } from '../types';
import { callGoogleSheetsPost } from './googleSheets';

const STORAGE_KEY_LIVE_TEACH_URL = 'faseeh_live_teach_webapp_url_v1';
const STORAGE_KEY_LIVE_BROADCAST_RECORDS = 'faseeh_live_broadcast_attendance_v1';
const STORAGE_KEY_LIVE_BROADCAST_META = 'faseeh_live_broadcast_meta_v1';

export function normalizeLiveDigits(input: unknown): string {
  const s = String(input ?? '').trim();
  if (!s) return '';
  const arNums = '٠١٢٣٤٥٦٧٨٩';
  const faNums = '۰۱۲۳۴۵۶۷۸۹';
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const ai = arNums.indexOf(ch);
    if (ai >= 0) {
      out += String(ai);
      continue;
    }
    const fi = faNums.indexOf(ch);
    if (fi >= 0) {
      out += String(fi);
      continue;
    }
    out += ch;
  }
  return out.trim();
}

export function normalizeLiveArabicName(name: unknown): string {
  return normalizeLiveDigits(name)
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeLiveDateStr(raw: unknown): string {
  const s = normalizeLiveDigits(raw);
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const slashMatch = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (slashMatch) {
    return `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`;
  }
  return s;
}

export function buildLiveBroadcastDedupeKey(rec: Partial<LiveBroadcastAttendanceRecord>): string {
  const sid = String(rec.sessionId || '').trim();
  const stId = normalizeLiveDigits(rec.studentId || '');
  if (sid && stId) {
    return `${sid}__${stId}`;
  }
  const datePart = normalizeLiveDateStr(rec.dateStr || '');
  const progPart = String(rec.programName || '').trim().toLowerCase();
  const clsPart = String(rec.classroomName || '').trim().toLowerCase();
  const namePart = normalizeLiveArabicName(rec.studentName || '');
  return `fallback__${sid}__${datePart}__${progPart}__${clsPart}__${stId || namePart}`;
}

export function normalizeLiveBroadcastRecord(raw: any): LiveBroadcastAttendanceRecord {
  const rawScore = raw?.averageScore;
  let parsedScore: number | null = null;
  if (rawScore !== null && rawScore !== undefined && String(rawScore).trim() !== '' && String(rawScore).trim() !== '—') {
    const num = Number(String(rawScore).replace('%', '').trim());
    if (Number.isFinite(num)) parsedScore = Math.round(num * 100) / 100;
  }

  const rawSolved = raw?.exercisesSolvedCount;
  const solvedNum =
    rawSolved !== null && rawSolved !== undefined && String(rawSolved).trim() !== ''
      ? Math.max(0, Math.round(Number(rawSolved) || 0))
      : 0;

  const sessionId = String(raw?.sessionId || '').trim();
  const studentId = normalizeLiveDigits(raw?.studentId || '');
  const studentName = String(raw?.studentName || '').trim();
  const statusRaw = String(raw?.status || '').trim();
  const status: 'حاضر' | 'غائب' | string =
    statusRaw === 'غائب' ? 'غائب' : statusRaw === 'حاضر' ? 'حاضر' : statusRaw || 'غائب';

  const rec: LiveBroadcastAttendanceRecord = {
    id: String(raw?.id || '').trim() || buildLiveBroadcastDedupeKey({ sessionId, studentId, studentName, dateStr: raw?.dateStr, programName: raw?.programName, classroomName: raw?.classroomName }),
    sessionId,
    dateStr: normalizeLiveDateStr(raw?.dateStr || raw?.date || ''),
    rosterSource: String(raw?.rosterSource || '').trim(),
    programId: raw?.programId ? String(raw.programId).trim() : undefined,
    programName: String(raw?.programName || '').trim(),
    classroomId: raw?.classroomId ? String(raw.classroomId).trim() : undefined,
    classroomName: String(raw?.classroomName || '').trim(),
    studentKey: raw?.studentKey ? String(raw.studentKey).trim() : undefined,
    studentId,
    studentName,
    preferredLang: raw?.preferredLang ? String(raw.preferredLang).trim() : undefined,
    status,
    joinedAt: raw?.joinedAt ? String(raw.joinedAt).trim() : undefined,
    joinedTimeStr: String(raw?.joinedTimeStr || '').trim(),
    exercisesSolvedCount: solvedNum,
    averageScore: parsedScore,
    finalEvaluation: String(raw?.finalEvaluation || '').trim(),
    answersDetails: String(raw?.answersDetails || '').trim(),
    telegramStatus: String(raw?.telegramStatus || '').trim(),
    directQuestionsSummary: String(raw?.directQuestionsSummary || '').trim(),
    videoQuestionsSummary: String(raw?.videoQuestionsSummary || '').trim(),
    quizSummary: String(raw?.quizSummary || '').trim(),
    finalResultSummary: String(raw?.finalResultSummary || '').trim(),
    updatedAt: raw?.updatedAt ? String(raw.updatedAt).trim() : undefined,
    syncedAt: raw?.syncedAt ? String(raw.syncedAt).trim() : undefined,
  };
  return rec;
}

export function mergeLiveBroadcastRecords(
  existing: LiveBroadcastAttendanceRecord[],
  incoming: LiveBroadcastAttendanceRecord[]
): LiveBroadcastAttendanceRecord[] {
  const map = new Map<string, LiveBroadcastAttendanceRecord>();
  for (const r of existing) {
    const norm = normalizeLiveBroadcastRecord(r);
    map.set(buildLiveBroadcastDedupeKey(norm), norm);
  }
  for (const r of incoming) {
    const norm = normalizeLiveBroadcastRecord(r);
    const key = buildLiveBroadcastDedupeKey(norm);
    const prev = map.get(key);
    map.set(key, prev ? { ...prev, ...norm } : norm);
  }
  return Array.from(map.values()).sort((a, b) => {
    const dCmp = (b.dateStr || '').localeCompare(a.dateStr || '');
    if (dCmp !== 0) return dCmp;
    const sCmp = (b.sessionId || '').localeCompare(a.sessionId || '');
    if (sCmp !== 0) return sCmp;
    return (a.studentName || '').localeCompare(b.studentName || '', 'ar');
  });
}

export function getLocalLiveTeachUrl(): string {
  try {
    return (localStorage.getItem(STORAGE_KEY_LIVE_TEACH_URL) || '').trim();
  } catch {
    return '';
  }
}

export function saveLocalLiveTeachUrl(url: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_LIVE_TEACH_URL, (url || '').trim());
  } catch {}
}

export function getLocalLiveBroadcastRecords(): LiveBroadcastAttendanceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LIVE_BROADCAST_RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeLiveBroadcastRecord);
  } catch {
    return [];
  }
}

export function saveLocalLiveBroadcastRecords(records: LiveBroadcastAttendanceRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_LIVE_BROADCAST_RECORDS, JSON.stringify(records));
  } catch {}
}

export function getLocalLiveBroadcastSyncMeta(): LiveBroadcastSettings {
  try {
    const url = getLocalLiveTeachUrl();
    const raw = localStorage.getItem(STORAGE_KEY_LIVE_BROADCAST_META);
    if (!raw) return { liveTeachWebAppUrl: url };
    const parsed = JSON.parse(raw);
    return {
      liveTeachWebAppUrl: String(parsed?.liveTeachWebAppUrl || url || '').trim(),
      lastSyncAt: parsed?.lastSyncAt ? String(parsed.lastSyncAt) : undefined,
      lastSyncCount: typeof parsed?.lastSyncCount === 'number' ? parsed.lastSyncCount : undefined,
    };
  } catch {
    return { liveTeachWebAppUrl: getLocalLiveTeachUrl() };
  }
}

export function saveLocalLiveBroadcastSyncMeta(meta: Partial<LiveBroadcastSettings>): void {
  try {
    const prev = getLocalLiveBroadcastSyncMeta();
    const next: LiveBroadcastSettings = {
      liveTeachWebAppUrl:
        meta.liveTeachWebAppUrl !== undefined ? meta.liveTeachWebAppUrl.trim() : prev.liveTeachWebAppUrl,
      lastSyncAt: meta.lastSyncAt !== undefined ? meta.lastSyncAt : prev.lastSyncAt,
      lastSyncCount: meta.lastSyncCount !== undefined ? meta.lastSyncCount : prev.lastSyncCount,
    };
    if (next.liveTeachWebAppUrl) {
      saveLocalLiveTeachUrl(next.liveTeachWebAppUrl);
    }
    localStorage.setItem(STORAGE_KEY_LIVE_BROADCAST_META, JSON.stringify(next));
  } catch {}
}

async function fetchJsonViaSheetsProxy(targetUrl: string): Promise<any> {
  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
    const json = await proxyRes.json().catch(() => null);
    if (proxyRes.ok && json) return json;
    if (json && json.error) throw new Error(json.error);
  } catch (err: any) {
    // Fallback to direct GET
    try {
      const directRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (directRes.ok) {
        const directJson = await directRes.json().catch(() => null);
        if (directJson) return directJson;
      }
    } catch {}
    throw err;
  }
  // Direct fallback if proxy failed without JSON
  const directRes = await fetch(targetUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return directRes.json().catch(() => null);
}

/**
 * Fetch live broadcast attendance records directly from Live-teach Web App (doGet action=getSessionAttendanceRecords)
 */
export async function fetchLiveTeachSourceAttendance(
  liveTeachWebAppUrl: string,
  sessionId?: string
): Promise<{
  success: boolean;
  records: LiveBroadcastAttendanceRecord[];
  sheetMissing?: boolean;
  error?: string;
}> {
  const cleanUrl = (liveTeachWebAppUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http')) {
    return {
      success: false,
      records: [],
      error: 'يرجى إدخال رابط Web App الصحيح الخاص بمشروع Live-teach أولاً.',
    };
  }

  const sep = cleanUrl.includes('?') ? '&' : '?';
  const params = new URLSearchParams({
    action: 'getSessionAttendanceRecords',
    _t: String(Date.now()),
  });
  if (sessionId && sessionId.trim()) {
    params.set('sessionId', sessionId.trim());
  }

  try {
    const data = await fetchJsonViaSheetsProxy(`${cleanUrl}${sep}${params.toString()}`);
    if (!data || data.success === false) {
      return {
        success: false,
        records: [],
        error: data?.error || data?.message || 'تعذر قراءة ورقة «الحضور» من رابط Live-teach.',
      };
    }

    const rawList = Array.isArray(data.data) ? data.data : Array.isArray(data.records) ? data.records : [];
    const normalized = rawList.map(normalizeLiveBroadcastRecord);
    return {
      success: true,
      records: normalized,
      sheetMissing: Boolean(data.sheetMissing),
    };
  } catch (err: any) {
    return {
      success: false,
      records: [],
      error: err?.message || 'فشل الاتصال برابط Live-teach Web App.',
    };
  }
}

/**
 * Fetch cached/stored live broadcast attendance records from spoke-2 Google Sheet ("حضور البث المباشر")
 */
export async function fetchLiveBroadcastAttendanceFromSpokeSheets(
  webhookUrl: string,
  filter?: { studentId?: string; studentName?: string; dateStr?: string; programName?: string }
): Promise<{
  records: LiveBroadcastAttendanceRecord[];
  settings?: LiveBroadcastSettings;
  scriptSupported: boolean;
  sheetMissing?: boolean;
}> {
  const local = getLocalLiveBroadcastRecords();
  const localMeta = getLocalLiveBroadcastSyncMeta();
  const cleanWebhook = (webhookUrl || '').trim();

  const applyFilter = (list: LiveBroadcastAttendanceRecord[]) =>
    list.filter((r) => {
      if (filter?.studentId) {
        const targetId = normalizeLiveDigits(filter.studentId);
        const rowId = normalizeLiveDigits(r.studentId);
        if (rowId) {
          if (rowId !== targetId) return false;
        } else if (filter.studentName) {
          if (normalizeLiveArabicName(r.studentName) !== normalizeLiveArabicName(filter.studentName)) {
            return false;
          }
        } else {
          return false;
        }
      }
      if (filter?.dateStr && r.dateStr !== normalizeLiveDateStr(filter.dateStr)) {
        return false;
      }
      if (filter?.programName && (r.programName || '').trim() !== filter.programName.trim()) {
        return false;
      }
      return true;
    });

  if (!cleanWebhook || !cleanWebhook.startsWith('http')) {
    return {
      records: applyFilter(local),
      settings: localMeta,
      scriptSupported: true,
    };
  }

  try {
    const sep = cleanWebhook.includes('?') ? '&' : '?';
    const params = new URLSearchParams({
      action: 'get_live_broadcast_attendance',
      _t: String(Date.now()),
    });
    if (filter?.studentId) params.set('studentId', normalizeLiveDigits(filter.studentId));
    if (filter?.studentName) params.set('studentName', filter.studentName.trim());
    if (filter?.dateStr) params.set('dateStr', normalizeLiveDateStr(filter.dateStr));
    if (filter?.programName) params.set('programName', filter.programName.trim());

    const json = await fetchJsonViaSheetsProxy(`${cleanWebhook}${sep}${params.toString()}`).catch(() => null);
    if (json && json.liveBroadcastHandled && Array.isArray(json.records)) {
      const normalizedCloud: LiveBroadcastAttendanceRecord[] = json.records.map(normalizeLiveBroadcastRecord);
      const isFiltered = Boolean(filter?.studentId || filter?.dateStr || filter?.programName);
      const merged = isFiltered ? mergeLiveBroadcastRecords(local, normalizedCloud) : normalizedCloud;
      saveLocalLiveBroadcastRecords(merged);

      if (json.settings && typeof json.settings === 'object') {
        saveLocalLiveBroadcastSyncMeta({
          liveTeachWebAppUrl: json.settings.liveTeachWebAppUrl || localMeta.liveTeachWebAppUrl,
          lastSyncAt: json.settings.lastSyncAt || localMeta.lastSyncAt,
          lastSyncCount:
            typeof json.settings.lastSyncCount === 'number'
              ? json.settings.lastSyncCount
              : localMeta.lastSyncCount,
        });
      }

      return {
        records: isFiltered ? applyFilter(merged) : merged,
        settings: {
          liveTeachWebAppUrl: String(json.settings?.liveTeachWebAppUrl || localMeta.liveTeachWebAppUrl || '').trim(),
          lastSyncAt: json.settings?.lastSyncAt || localMeta.lastSyncAt,
          lastSyncCount:
            typeof json.settings?.lastSyncCount === 'number'
              ? json.settings.lastSyncCount
              : localMeta.lastSyncCount,
        },
        scriptSupported: true,
        sheetMissing: Boolean(json.sheetMissing),
      };
    }

    return {
      records: applyFilter(local),
      settings: localMeta,
      scriptSupported: false,
    };
  } catch {
    return {
      records: applyFilter(local),
      settings: localMeta,
      scriptSupported: true,
    };
  }
}

export async function saveLiveBroadcastSourceConfigToSpokeSheets(
  webhookUrl: string,
  liveTeachWebAppUrl: string
): Promise<{
  success: boolean;
  scriptSupported: boolean;
  error?: string;
}> {
  const cleanLiveUrl = (liveTeachWebAppUrl || '').trim();
  saveLocalLiveBroadcastSyncMeta({ liveTeachWebAppUrl: cleanLiveUrl });

  const cleanWebhook = (webhookUrl || '').trim();
  if (!cleanWebhook || !cleanWebhook.startsWith('http')) {
    return { success: true, scriptSupported: true };
  }

  const res = await callGoogleSheetsPost(cleanWebhook, {
    action: 'save_live_broadcast_settings',
    liveTeachWebAppUrl: cleanLiveUrl,
  });

  if (res.success && res.data?.liveBroadcastHandled) {
    return { success: true, scriptSupported: true };
  }
  if (res.success && !res.data?.liveBroadcastHandled) {
    return {
      success: true,
      scriptSupported: false,
      error: 'تم الحفظ محلياً، لكن يرجى تحديث ونشر نسخة جديدة من سكربت Google Apps Script في spoke-2 ليُحفظ الرابط سحابياً.',
    };
  }
  return {
    success: false,
    scriptSupported: true,
    error: res.error || 'تعذر حفظ رابط Live-teach في Google Sheets.',
  };
}

export async function syncLiveBroadcastToSpokeSheets(
  webhookUrl: string,
  incomingRecords: LiveBroadcastAttendanceRecord[],
  liveTeachWebAppUrl?: string
): Promise<{
  success: boolean;
  inserted: number;
  updated: number;
  total: number;
  records: LiveBroadcastAttendanceRecord[];
  scriptSupported: boolean;
  message: string;
  error?: string;
}> {
  const normalizedIncoming = (incomingRecords || []).map(normalizeLiveBroadcastRecord);
  const existingLocal = getLocalLiveBroadcastRecords();
  const mergedLocal = mergeLiveBroadcastRecords(existingLocal, normalizedIncoming);
  saveLocalLiveBroadcastRecords(mergedLocal);

  const nowIso = new Date().toISOString();
  saveLocalLiveBroadcastSyncMeta({
    liveTeachWebAppUrl: liveTeachWebAppUrl !== undefined ? liveTeachWebAppUrl : getLocalLiveTeachUrl(),
    lastSyncAt: nowIso,
    lastSyncCount: normalizedIncoming.length,
  });

  const cleanWebhook = (webhookUrl || '').trim();
  if (!cleanWebhook || !cleanWebhook.startsWith('http')) {
    return {
      success: true,
      inserted: normalizedIncoming.length,
      updated: 0,
      total: mergedLocal.length,
      records: mergedLocal,
      scriptSupported: true,
      message: `تم حفظ ${mergedLocal.length} سجل محلياً (لم يتم ربط Google Sheets لـ spoke-2).`,
    };
  }

  const res = await callGoogleSheetsPost(cleanWebhook, {
    action: 'sync_live_broadcast_attendance',
    liveTeachWebAppUrl: (liveTeachWebAppUrl ?? getLocalLiveTeachUrl()).trim(),
    records: normalizedIncoming,
  });

  if (res.success && res.data?.liveBroadcastHandled) {
    const cloudRecords = Array.isArray(res.data.records)
      ? res.data.records.map(normalizeLiveBroadcastRecord)
      : mergedLocal;
    saveLocalLiveBroadcastRecords(cloudRecords);
    saveLocalLiveBroadcastSyncMeta({
      liveTeachWebAppUrl: res.data.settings?.liveTeachWebAppUrl || liveTeachWebAppUrl || getLocalLiveTeachUrl(),
      lastSyncAt: res.data.settings?.lastSyncAt || nowIso,
      lastSyncCount:
        typeof res.data.settings?.lastSyncCount === 'number'
          ? res.data.settings.lastSyncCount
          : normalizedIncoming.length,
    });
    return {
      success: true,
      inserted: Number(res.data.inserted || 0),
      updated: Number(res.data.updated || 0),
      total: Number(res.data.total || cloudRecords.length),
      records: cloudRecords,
      scriptSupported: true,
      message:
        res.data.message ||
        `تمت المزامنة بنجاح: +${Number(res.data.inserted || 0)} سجل جديد، وتحديث ${Number(res.data.updated || 0)} سجل في ورقة «حضور البث المباشر».`,
    };
  }

  if (res.success && !res.data?.liveBroadcastHandled) {
    return {
      success: true,
      inserted: normalizedIncoming.length,
      updated: 0,
      total: mergedLocal.length,
      records: mergedLocal,
      scriptSupported: false,
      message:
        'تم جلب السجلات وحفظها محلياً، ولكن Google Apps Script في spoke-2 لا يحتوي على دالة «حضور البث المباشر» بعد — يرجى نسخ الكود المحدّث ونشر نسخة جديدة (New Version).',
    };
  }

  return {
    success: false,
    inserted: 0,
    updated: 0,
    total: mergedLocal.length,
    records: mergedLocal,
    scriptSupported: true,
    message: res.error || 'تعذر مزامنة السجلات إلى ورقة «حضور البث المباشر».',
    error: res.error || 'فشل الحفظ في Google Sheets',
  };
}

export function filterLiveBroadcastForStudent(
  records: LiveBroadcastAttendanceRecord[],
  student: { id?: string; name?: string } | null | undefined
): LiveBroadcastAttendanceRecord[] {
  if (!student) return [];
  const targetId = normalizeLiveDigits(student.id || '');
  const targetName = normalizeLiveArabicName(student.name || '');
  if (!targetId && !targetName) return [];

  return (records || [])
    .filter((r) => {
      const rowId = normalizeLiveDigits(r.studentId || '');
      if (targetId && rowId) {
        return rowId === targetId;
      }
      if (!rowId && targetName && r.studentName) {
        return normalizeLiveArabicName(r.studentName) === targetName;
      }
      return false;
    })
    .slice()
    .sort((a, b) => {
      const d = (b.dateStr || '').localeCompare(a.dateStr || '');
      if (d !== 0) return d;
      return (b.sessionId || '').localeCompare(a.sessionId || '');
    });
}

export function exportLiveBroadcastCsv(records: LiveBroadcastAttendanceRecord[]): void {
  const headers = [
    'التاريخ',
    'معرف الجلسة',
    'المصدر',
    'البرنامج',
    'الفصل',
    'رقم الطالب',
    'اسم الطالب',
    'حالة الحضور',
    'وقت الحضور',
    'عدد التمارين المحلولة',
    'متوسط الدرجة (%)',
    'التقييم النهائي',
    'تفاصيل الدرجات والإجابات',
    'حالة إرسال تيليغرام',
    'الأسئلة المباشرة',
    'أسئلة الفيديو',
    'تحدي الكويز',
    'الناتج النهائي',
    'تاريخ المزامنة',
  ];

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = records.map((r) => [
    r.dateStr || '',
    r.sessionId || '',
    r.rosterSource || '',
    r.programName || '',
    r.classroomName || '',
    r.studentId || '',
    r.studentName || '',
    r.status || '',
    r.joinedTimeStr || '',
    r.exercisesSolvedCount ?? 0,
    r.averageScore !== null && r.averageScore !== undefined ? r.averageScore : '',
    r.finalEvaluation || '',
    r.answersDetails || '',
    r.telegramStatus || '',
    r.directQuestionsSummary || '',
    r.videoQuestionsSummary || '',
    r.quizSummary || '',
    r.finalResultSummary || '',
    r.syncedAt || r.updatedAt || '',
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `live_broadcast_attendance_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
