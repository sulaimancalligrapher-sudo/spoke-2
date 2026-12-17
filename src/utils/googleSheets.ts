import {
  WordItem,
  StudentSubmissionRecord,
  StudentRegistrant,
  HomeBrandConfig,
  HomeContentBlock,
  HomeBlockType,
  HomeSlideItem,
  HomeNavbarControls,
  SocialLinkItem,
  PracticeHistoryItem,
  Answers1SubmissionRow,
  AdminUserRecord,
  MatchingLessonSubject,
  MatchingExercise,
  MatchingPair,
  MatchingHistoryItem,
  MatchingExerciseHistoryEntry,
  DictationLessonSubject,
  DictationExercise,
  DictationHistoryItem,
  DictationExerciseHistoryEntry,
  WritingHistoryItem,
  WritingExerciseHistoryEntry,
  CatchLessonSubject,
  CatchHistoryItem,
  CatchExerciseHistoryEntry,
} from '../types';
import { removeTashkeel } from './arabicMatcher';
import { normalizeAdminAccessLevel } from './adminAuth';
import { INITIAL_MATCHING_SUBJECTS } from '../data/matchingCurriculum';
import { INITIAL_DICTATION_SUBJECTS } from '../data/dictationCurriculum';
import { INITIAL_CATCH_SUBJECTS } from '../data/catchCurriculum';
import { formatDictationSettingsString, parseDictationSettingsString } from './dictationUtils';
import {
  ARRewardTier,
  AR_INTRO_ID,
  getDefaultARRewards,
  splitARRewardsPayload,
} from '../arWriting/services/arRewardsService';
import {
  formatCatchSettingsString,
  getDefaultCatchARIntroReward,
  parseCatchSettingsString,
} from './catchArRewards';
import {
  formatRetrySettingToken,
  parseRetryCountFromSettingsText,
  resolveEffectiveMaxRetries,
} from './retryLimit';

export const DEFAULT_DRIVE_AUDIO_FOLDER_ID = '1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t'; // مجلد أصوات وشرح المعلم
export const STUDENT_AUDIO_DRIVE_FOLDER_ID = '1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA'; // مجلد تسجيلات أصوات الطلاب
export const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbzS7IXh84e698DFqmR9-CvBifwivrXxqNgyh7J3UE1W52M6yh-IEp3WsClNsxqE8x5tmg/exec';

export function getActiveSheetsWebhookUrl(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem('faseeh_sheets_config_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        const url = typeof parsed?.webhookUrl === 'string' ? parsed.webhookUrl.trim() : '';
        if (url && url.startsWith('http')) {
          return url;
        }
      }
    }
  } catch {
    // ignore storage read error
  }
  return DEFAULT_WEBHOOK_URL;
}

/**
 * Convert any Google Drive image / gif / webp / svg link to direct viewable high-res thumbnail
 */
export function normalizeDriveImageUrl(url?: string): string {
  if (!url) return '';
  const clean = url.trim();
  if (clean.includes('drive.google.com')) {
    let fileId = '';
    const matchD = clean.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (matchD && matchD[1]) {
      fileId = matchD[1];
    } else {
      const matchId = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      if (matchId && matchId[1]) {
        fileId = matchId[1];
      }
    }
    if (fileId) {
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
    }
  }
  return clean;
}

/**
 * Fetch curriculum (lessons and exercises) directly from Google Sheet tab "الدروس"
 * Supports the horizontal layout:
 * - Col A: موضوع الدرس
 * - Col B:I (1st word / text)
 * - Col J:Q (2nd word / text)
 * - Col R:Y (3rd word / text)
 * - Col Z:AG (4th word / text) ... and so on!
 */
/**
 * Sends a POST request to Google Apps Script.
 * 1. First tries the local /api/google-sheets proxy (eliminates all browser CORS errors).
 * 2. If the proxy returns an error message or fails to connect:
 *    Falls back to direct fetch.
 * 3. If direct fetch triggers a browser CORS/redirect error (TypeError: Failed to fetch),
 *    retries with mode: 'no-cors' so the browser delivers the payload directly to Google Apps Script!
 */
export async function callGoogleSheetsPost(webhookUrl: string, payload: any): Promise<{
  success: boolean;
  data?: any;
  message?: string;
  error?: string;
}> {
  const cleanUrl = webhookUrl.trim();

  // 1. Try server-side proxy first (best for CORS on Vercel & local server)
  try {
    const proxyRes = await fetch('/api/google-sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl: cleanUrl, payload }),
    });

    if (proxyRes.ok) {
      const data = await proxyRes.json().catch(() => null);
      if (data && data.success === true && !data.error) {
        return { success: true, data, message: data.message };
      }
      if (data && (data.success === false || data.error)) {
        return { success: false, data, error: data.error || data.message || 'خطأ من مزود Google Sheets' };
      }
    } else {
      const errData = await proxyRes.json().catch(() => null);
      if (errData && (errData.error || errData.message)) {
        return { success: false, data: errData, error: errData.error || errData.message };
      }
    }
  } catch (proxyErr) {
    console.warn('Proxy fetch failed, attempting direct fetch:', proxyErr);
  }

  // 2. Direct fetch fallback
  try {
    const directRes = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    if (directRes.ok) {
      const data = await directRes.json().catch(() => null);
      if (data && (data.success === false || data.error)) {
        return { success: false, data, error: data.error || data.message || 'خطأ من مزود Google Sheets' };
      }
      return { success: true, data, message: data?.message };
    }
  } catch (directErr: any) {
    console.warn('Direct fetch failed with CORS error, delivering via no-cors mode:', directErr);
    // 3. Fallback to mode: 'no-cors' so the browser delivers the payload directly to Google Apps Script
    try {
      await fetch(cleanUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      return {
        success: true,
        message: 'تم إرسال البيانات إلى Google Sheets بنجاح!',
      };
    } catch (noCorsErr: any) {
      return {
        success: false,
        error: 'تعذر الاتصال بـ Google Sheets: ' + (noCorsErr?.message || 'خطأ في الشبكة'),
      };
    }
  }

  return { success: true, message: 'تم إرسال الطلب إلى Google Sheets!' };
}

/**
 * Fetch curriculum (lessons and exercises) directly from Google Sheet tab "الدروس"
 * Supports the horizontal layout:
 * - Col A: موضوع الدرس
 * - Col B:I (1st word / text)
 * - Col J:Q (2nd word / text)
 * - Col R:Y (3rd word / text)
 * - Col Z:AG (4th word / text) ... and so on!
 */
export async function fetchCurriculumFromSheets(webhookUrl: string): Promise<{
  success: boolean;
  curriculum?: WordItem[];
  subjects?: string[];
  categories?: string[];
  sheetName?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  error?: string;
}> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets غير صالح' };
  }

  const cleanUrl = webhookUrl.trim();
  const targetUrl = cleanUrl.includes('?') 
    ? `${cleanUrl}&action=get_curriculum&_t=${Date.now()}` 
    : `${cleanUrl}?action=get_curriculum&_t=${Date.now()}`;

  let data: any = null;

  // 1. Try server-side proxy first (bypasses browser CORS)
  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
    if (proxyRes.ok) {
      data = await proxyRes.json().catch(() => null);
    } else {
      const errJson = await proxyRes.json().catch(() => null);
      if (errJson && errJson.error) {
        return { success: false, error: errJson.error };
      }
    }
  } catch (proxyErr) {
    console.warn('Proxy GET failed, trying direct fetch:', proxyErr);
  }

  // 2. Direct fetch fallback
  if (!data || !Array.isArray(data.curriculum)) {
    try {
      const directRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (directRes.ok) {
        data = await directRes.json().catch(() => null);
      }
    } catch (directErr: any) {
      console.warn('Direct GET failed:', directErr);
      if (!data) {
        return {
          success: false,
          error:
            'تم حظر الاتصال بـ Google Sheets (CORS). يرجى التأكد عند نشر السكربت (Deploy) في Google Sheets من ضبط: (من يملك حق الوصول Who has access) = (أي شخص Anyone) وليس (أنا فقط Only myself).',
        };
      }
    }
  }

  if (!data || !Array.isArray(data.curriculum)) {
    return {
      success: false,
      error:
        'لم يتم العثور على تمارين في ورقة "الدروس". تأكد من تسمية الورقة (الدروس) وترتيب الأعمدة A:I ونشر السكربت كـ Web App للجميع (Anyone).',
    };
  }

  const words: WordItem[] = data.curriculum
    .map((item: any, idx: number) => ({
      id: item.id || `sheet-${idx + 1}-${Date.now()}`,
      word: String(item.word || '').trim(),
      plainWord: removeTashkeel(String(item.word || '').trim()),
      meaning: item.meaning !== undefined && item.meaning !== null ? String(item.meaning).trim() : '',
      category: String(item.category || '').trim() || 'الكلمة',
      lessonSubject: String(item.lessonSubject || '').trim() || 'الدرس الأول',
      imageUrl: item.imageUrl ? String(item.imageUrl).trim() : undefined,
      audioUrl: item.audioUrl ? String(item.audioUrl).trim() : undefined,
      autoReadText: item.autoReadText ? String(item.autoReadText).trim() : undefined,
      makhrajTip: item.makhrajTip !== undefined && item.makhrajTip !== null ? String(item.makhrajTip).trim() : '',
      letterFocus: String(item.word || '').trim()[0],
      repeatCount: (() => {
        const raw = String(item.repeatCount || '1').trim();
        const parts = raw.split(/[,|]/).map((s) => s.trim());
        const p = parseInt(parts[0]);
        return !isNaN(p) && p > 0 ? p : 1;
      })(),
      difficultyLevel: (() => {
        if (item.difficultyLevel === 'easy' || item.difficultyLevel === 'hard' || item.difficultyLevel === 'medium') {
          return item.difficultyLevel;
        }
        const raw = String(item.repeatCount || '').trim().toLowerCase();
        if (raw.includes('سهل') || raw.includes('easy')) return 'easy';
        if (raw.includes('متقدم') || raw.includes('hard') || raw.includes('صارم')) return 'hard';
        return 'medium';
      })(),
      recordingDuration: (() => {
        if (typeof item.recordingDuration === 'number' && item.recordingDuration >= 2) {
          return item.recordingDuration;
        }
        const raw = String(item.repeatCount || '').trim();
        const parts = raw.split(/[,|]/).map((s) => s.trim());
        if (parts.length >= 3) {
          const d = parseInt(parts[2].replace(/[^0-9]/g, ''));
          if (!isNaN(d) && d >= 2) return d;
        }
        return 5;
      })(),
      allowRetry: (() => {
        if (typeof item.maxRetries === 'number') return item.maxRetries !== 0;
        if (typeof item.allowRetry === 'boolean') {
          return item.allowRetry;
        }
        return parseRetryCountFromSettingsText(String(item.repeatCount || '')).allowRetry;
      })(),
      maxRetries: (() => {
        if (typeof item.maxRetries === 'number' && !isNaN(item.maxRetries)) {
          return item.maxRetries < 0 ? -1 : Math.max(0, Math.floor(item.maxRetries));
        }
        if (typeof item.allowRetry === 'boolean' && !item.allowRetry) {
          return 0;
        }
        return parseRetryCountFromSettingsText(String(item.repeatCount || '')).maxRetries;
      })(),
    }))
    .filter((w: WordItem) => Boolean(w.word));

  const extractedSubjects: string[] = Array.from(new Set(words.map((w) => w.lessonSubject).filter(Boolean)));
  const extractedCategories: string[] = Array.from(new Set(words.map((w) => w.category).filter(Boolean)));
  return {
    success: true,
    curriculum: words,
    subjects: extractedSubjects.length > 0 ? extractedSubjects : undefined,
    categories: extractedCategories.length > 0 ? extractedCategories : undefined,
    sheetName: data.sheetName,
    spreadsheetName: data.spreadsheetName,
    spreadsheetUrl: data.spreadsheetUrl,
  };
}

/**
 * Save or update a word in Google Sheets (Sheet: "الدروس")
 * Automatically places it in the lesson's row in the corresponding 8-column block (B:I, J:Q, R:Y, ...)
 * and uploads audio to Google Drive folder 1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t.
 */
export async function saveWordToGoogleSheets(
  webhookUrl: string,
  wordItem: WordItem,
  audioBase64?: string,
  driveFolderId = DEFAULT_DRIVE_AUDIO_FOLDER_ID
): Promise<{ success: boolean; audioUrl?: string; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير صالح' };
  }

  const payload = {
    action: 'save_word',
    driveFolderId,
    wordItem: {
      lessonSubject: wordItem.lessonSubject,
      category: wordItem.category,
      imageUrl: wordItem.imageUrl || '',
      audioUrl: wordItem.audioUrl || '',
      autoReadText: wordItem.autoReadText || '',
      word: wordItem.word,
      meaning: wordItem.meaning,
      makhrajTip: wordItem.makhrajTip || '',
      repeatCount: wordItem.repeatCount || 1,
      difficultyLevel: wordItem.difficultyLevel || 'medium',
      recordingDuration: wordItem.recordingDuration || 5,
      allowRetry: resolveEffectiveMaxRetries(wordItem) !== 0,
      maxRetries: resolveEffectiveMaxRetries(wordItem),
    },
    audioBase64: audioBase64 || undefined,
  };

  const res = await callGoogleSheetsPost(webhookUrl, payload);

  return {
    success: res.success,
    audioUrl: res.data?.audioUrl,
    message: res.message || (res.success ? 'تم حفظ التمرين في ورقة "الدروس" بنجاح!' : (res.error || 'خطأ أثناء الحفظ')),
  };
}

/**
 * Upload an audio recording (Base64) to Google Drive folder 1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t
 * and return the direct Google Drive playable URL
 */
export async function uploadAudioToDrive(
  webhookUrl: string,
  audioBase64: string,
  wordText: string,
  driveFolderId = DEFAULT_DRIVE_AUDIO_FOLDER_ID,
  customFileName?: string
): Promise<{ success: boolean; audioUrl?: string; fileId?: string; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير مدخل' };
  }

  const payload = {
    action: 'upload_audio',
    driveFolderId,
    word: wordText || 'lesson',
    customFileName: customFileName || undefined,
    audioBase64,
  };

  const res = await callGoogleSheetsPost(webhookUrl, payload);
  if (res.success && res.data?.audioUrl) {
    return {
      success: true,
      audioUrl: res.data.audioUrl,
      fileId: res.data.fileId,
      message: res.data.message || 'تم حفظ ورفع ملف الصوت في Google Drive بنجاح!',
    };
  }

  return {
    success: false,
    message: res.error || res.message || 'تعذر رفع الصوت إلى Google Drive. تأكد من تحديث كود السكربت بالنسخة الجديدة.',
  };
}

/**
 * Delete a word from Google Sheets (Sheet: "الدروس")
 */
export async function deleteWordFromGoogleSheets(
  webhookUrl: string,
  wordText: string,
  lessonSubject: string
): Promise<{ success: boolean; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير صالح' };
  }

  const res = await callGoogleSheetsPost(webhookUrl, {
    action: 'delete_word',
    word: wordText,
    lessonSubject,
  });

  return {
    success: res.success,
    message: res.success ? 'تم حذف التمرين من ورقة "الدروس" بنجاح' : (res.error || 'خطأ أثناء الحذف'),
  };
}

/**
 * Sync entire curriculum from the App into Google Sheets (Sheet: "الدروس")
 * Groups words by lessonSubject and writes each lesson horizontally with 8-column blocks
 */
export async function syncAllCurriculumToSheets(
  webhookUrl: string,
  curriculum: WordItem[],
  driveFolderId?: string
): Promise<{ success: boolean; count?: number; lessonsCount?: number; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير صالح أو غير مدخل' };
  }

  const payload = {
    action: 'sync_full_curriculum',
    driveFolderId: driveFolderId || DEFAULT_DRIVE_AUDIO_FOLDER_ID,
    curriculum: curriculum.map((item) => ({
      lessonSubject: item.lessonSubject || 'الدرس الأول',
      category: item.category || 'الكلمة',
      imageUrl: item.imageUrl || '',
      audioUrl: item.audioUrl || '',
      autoReadText: item.autoReadText || '',
      word: item.word,
      meaning: item.meaning || '',
      makhrajTip: item.makhrajTip || '',
      repeatCount: item.repeatCount || 1,
      difficultyLevel: item.difficultyLevel || 'medium',
      recordingDuration: item.recordingDuration || 5,
      allowRetry: resolveEffectiveMaxRetries(item) !== 0,
      maxRetries: resolveEffectiveMaxRetries(item),
    })),
  };

  const res = await callGoogleSheetsPost(webhookUrl, payload);

  if (res.success) {
    return {
      success: true,
      count: res.data?.count || curriculum.length,
      lessonsCount: res.data?.lessonsCount,
      message:
        res.data?.message ||
        `تم بنجاح رفع وتحديث ${curriculum.length} كلمة وتدريب في ورقة "الدروس" في Google Sheets بالهيكل الأفقي المعتمد!`,
    };
  }

  return {
    success: false,
    message: res.error || 'تعذر رفع المنهج إلى Google Sheets. تأكد من نشر السكربت بوضعية Anyone.',
  };
}

/**
 * Send a student evaluation record to Google Sheets (Sheet: "سجل_النتائج")
 */
export async function sendScoreToGoogleSheets(
  webhookUrl: string,
  record: StudentSubmissionRecord
): Promise<{ success: boolean; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير صالح' };
  }

  const payload = {
    action: 'record_submission',
    timestamp: new Date(record.timestamp).toLocaleString('ar-SA'),
    studentName: record.studentName || 'طالب',
    word: record.word,
    score: record.score,
    grade: record.grade,
    detectedWord: record.detectedWord || '',
    engineUsed: record.engineUsed === 'ai' ? 'ذكاء اصطناعي (Gemini)' : 'النظام الداخلي (مستمر)',
    feedback: record.feedback || '',
  };

  const res = await callGoogleSheetsPost(webhookUrl, payload);
  return {
    success: res.success,
    message: res.success ? 'تم إرسال الدرجة بنجاح إلى جدول Google Sheets!' : (res.error || 'تعذر الاتصال'),
  };
}

const DEVICE_ID_STORAGE_KEY = 'faseeh_device_id_v1';

/**
 * Normalize Eastern Arabic-Indic (٠-٩) and Persian (۰-۹) digits to Western ASCII digits (0-9)
 */
export function normalizeDigits(input: string): string {
  return String(input || '')
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .trim();
}

/**
 * Get or generate a persistent browser Device ID for multi-device limit enforcement
 */
export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated = `DEV_${Math.random().toString(36).slice(2, 10).toUpperCase()}_${Date.now().toString(36).toUpperCase()}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `DEV_TEMP_${Date.now().toString(36).toUpperCase()}`;
  }
}

/**
 * Non-blocking optional geolocation lookup with strict fast timeout (default 250ms)
 */
export async function getFastOptionalGeolocation(
  timeoutMs = 250
): Promise<{ lat: number | null; lng: number | null }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { lat: null, lng: null };
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (coords: { lat: number | null; lng: number | null }) => {
      if (settled) return;
      settled = true;
      resolve(coords);
    };
    const timer = window.setTimeout(() => done({ lat: null, lng: null }), timeoutMs);
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(timer);
          done({
            lat: typeof pos.coords?.latitude === 'number' ? pos.coords.latitude : null,
            lng: typeof pos.coords?.longitude === 'number' ? pos.coords.longitude : null,
          });
        },
        () => {
          window.clearTimeout(timer);
          done({ lat: null, lng: null });
        },
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 600000 }
      );
    } catch {
      window.clearTimeout(timer);
      done({ lat: null, lng: null });
    }
  });
}

export async function requestMandatoryGeolocation(
  timeoutMs = 9000
): Promise<{
  lat: number | null;
  lng: number | null;
  denialReason?: 'permission_denied' | 'timeout' | 'unavailable' | 'unsupported';
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { lat: null, lng: null, denialReason: 'unsupported' };
  }

  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      if (perm.state === 'denied') {
        return { lat: null, lng: null, denialReason: 'permission_denied' };
      }
    }
  } catch {}

  const attemptGetPosition = (
    enableHighAccuracy: boolean,
    waitMs: number,
    maxAge: number
  ): Promise<{
    lat: number | null;
    lng: number | null;
    denialReason?: 'permission_denied' | 'timeout' | 'unavailable';
  }> =>
    new Promise((resolve) => {
      let settled = false;
      const done = (res: {
        lat: number | null;
        lng: number | null;
        denialReason?: 'permission_denied' | 'timeout' | 'unavailable';
      }) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };
      const timer = window.setTimeout(() => done({ lat: null, lng: null, denialReason: 'timeout' }), waitMs);
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            window.clearTimeout(timer);
            const lat = typeof pos.coords?.latitude === 'number' ? pos.coords.latitude : null;
            const lng = typeof pos.coords?.longitude === 'number' ? pos.coords.longitude : null;
            if (lat !== null && lng !== null) {
              done({ lat, lng });
            } else {
              done({ lat: null, lng: null, denialReason: 'unavailable' });
            }
          },
          (err) => {
            window.clearTimeout(timer);
            const reason: 'permission_denied' | 'timeout' | 'unavailable' =
              err?.code === 1 ? 'permission_denied' : err?.code === 3 ? 'timeout' : 'unavailable';
            done({ lat: null, lng: null, denialReason: reason });
          },
          { enableHighAccuracy, timeout: waitMs, maximumAge: maxAge }
        );
      } catch {
        window.clearTimeout(timer);
        done({ lat: null, lng: null, denialReason: 'unavailable' });
      }
    });

  // 1) Try accurate GPS first (~55% of budget)
  const highAccRes = await attemptGetPosition(true, Math.max(3500, Math.floor(timeoutMs * 0.55)), 30000);
  if (highAccRes.lat !== null && highAccRes.lng !== null) {
    return highAccRes;
  }
  if (highAccRes.denialReason === 'permission_denied') {
    return highAccRes;
  }

  // 2) Fallback to Wi-Fi / cell / network geolocation (critical indoors & on laptops)
  const lowAccRes = await attemptGetPosition(false, Math.max(3500, Math.floor(timeoutMs * 0.5)), 300000);
  return lowAccRes;
}

function parseRegistrantDevicesList(raw: any): { deviceId: string; location?: string; lastLogin?: string }[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((d) => d && (d.deviceId || d.id))
      .map((d) => ({
        deviceId: String(d.deviceId || d.id || '').trim(),
        location: d.location ? String(d.location).trim() : undefined,
        lastLogin: d.lastLogin ? String(d.lastLogin).trim() : undefined,
      }));
  }
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      return parseRegistrantDevicesList(JSON.parse(raw));
    } catch {
      return [];
    }
  }
  return [];
}

function parseRequireLocationFlag(val: any): boolean {
  if (val === true) return true;
  const s = String(val || '').trim().toLowerCase();
  return s === 'إجبار' || s === 'اجبار' || s === 'نعم' || s === 'true' || s === 'required' || s === '1';
}

function getAppOriginBaseUrl(): string {
  try {
    if (typeof window !== 'undefined' && window.location) {
      return `${window.location.origin}${window.location.pathname}`;
    }
  } catch {}
  return '';
}

export function normalizeStudentLang(val?: any): 'ar' | 'th' | 'en' {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'th' || s === 'thai' || s.includes('تايلاند') || s.includes('ไทย')) return 'th';
  if (s === 'en' || s === 'english' || s.includes('انجليز') || s.includes('إنجليز')) return 'en';
  return 'ar';
}

function normalizeRegistrantRow(r: any): StudentRegistrant {
  const maxDevNum = Number(r?.maxDevices);
  return {
    id: normalizeDigits(String(r?.id || '')),
    name: String(r?.name || '').trim(),
    status: String(r?.status || 'مفعّل').trim() || 'مفعّل',
    maxDevices: Number.isFinite(maxDevNum) && maxDevNum >= 1 ? Math.min(10, Math.round(maxDevNum)) : 1,
    devices: parseRegistrantDevicesList(r?.devices),
    requireLocation: parseRequireLocationFlag(r?.requireLocation),
    directLoginUrl: r?.directLoginUrl ? String(r.directLoginUrl).trim() : undefined,
    qrImageUrl: r?.qrImageUrl ? String(r.qrImageUrl).trim() : undefined,
    programId: r?.programId ? String(r.programId).trim() : undefined,
    classroomId: r?.classroomId ? String(r.classroomId).trim() : undefined,
    telegramDirectUrl: r?.telegramDirectUrl ? String(r.telegramDirectUrl).trim() : undefined,
    telegramQrImageUrl: r?.telegramQrImageUrl ? String(r.telegramQrImageUrl).trim() : undefined,
    telegramLinked: r?.telegramLinked !== undefined ? Boolean(r.telegramLinked) : undefined,
    photoUrl: r?.photoUrl ? String(r.photoUrl).trim() : undefined,
    handwrittenNameUrl: r?.handwrittenNameUrl ? String(r.handwrittenNameUrl).trim() : undefined,
    email: r?.email ? String(r.email).trim() : undefined,
    preferredLang: normalizeStudentLang(r?.preferredLang || r?.lang),
  };
}

/**
 * Initialize or ensure sheet "ID registrants" exists with 16 columns
 * (ID, Name, Status, MaxDevices, DevicesJSON, RequireLocation, DirectLoginUrl, QRImage, ProgramId, TelegramDirectUrl, TelegramQRImage, ClassroomId, PhotoUrl, HandwrittenNameUrl, Email, PreferredLang)
 */
export async function ensureIDRegistrantsSheet(
  webhookUrl: string
): Promise<{ success: boolean; message: string; supportsDeviceSecurity?: boolean }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير صالح' };
  }

  const res = await callGoogleSheetsPost(webhookUrl, {
    action: 'init_registrants_sheet',
    appBaseUrl: getAppOriginBaseUrl(),
  });

  return {
    success: res.success,
    supportsDeviceSecurity: Boolean(res.data?.registrantHandled),
    message: res.message || (res.success ? 'تم تجهيز وتحديث الأعمدة الـ 16 لورقة ID registrants بنجاح' : (res.error || 'خطأ في الاتصال')),
  };
}

/**
 * Fetch all registrants from sheet "ID registrants" along with capability flag
 */
export async function fetchIDRegistrantsDetailed(webhookUrl: string): Promise<{
  registrants: StudentRegistrant[];
  supportsDeviceSecurity: boolean;
}> {
  if (webhookUrl && webhookUrl.trim().startsWith('http')) {
    try {
      const res = await callGoogleSheetsPost(webhookUrl, { action: 'get_registrants' });
      if (res.success && res.data && Array.isArray(res.data.registrants)) {
        const list: StudentRegistrant[] = res.data.registrants
          .map(normalizeRegistrantRow)
          .filter((r: StudentRegistrant) => r.id && r.name && r.id !== 'ID' && r.name !== 'اسم المشترك');

        try {
          localStorage.setItem('faseeh_cached_registrants', JSON.stringify(list));
        } catch {}

        return {
          registrants: list,
          supportsDeviceSecurity: Boolean(res.data.supportsDeviceSecurity),
        };
      }
    } catch (e) {
      console.warn('Error fetching ID registrants from Google Sheets:', e);
    }
  }

  // Fallback to local cached registrants
  try {
    const cached = localStorage.getItem('faseeh_cached_registrants');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {
          registrants: parsed.map(normalizeRegistrantRow),
          supportsDeviceSecurity: false,
        };
      }
    }
  } catch {}

  // Default demo registrants for offline/initial state
  return {
    registrants: [
      { id: '1001', name: 'أحمد علي', status: 'مفعّل', maxDevices: 1, devices: [], requireLocation: false },
      { id: '1002', name: 'فاطمة محمد', status: 'مفعّل', maxDevices: 1, devices: [], requireLocation: false },
      { id: '1003', name: 'عمر خالد', status: 'مفعّل', maxDevices: 1, devices: [], requireLocation: false },
    ],
    supportsDeviceSecurity: false,
  };
}

/**
 * Fetch all registrants from sheet "ID registrants"
 */
export async function fetchIDRegistrants(webhookUrl: string): Promise<StudentRegistrant[]> {
  const res = await fetchIDRegistrantsDetailed(webhookUrl);
  return res.registrants;
}

/**
 * Add a new registrant to sheet "ID registrants"
 */
export async function addIDRegistrantToSheet(
  webhookUrl: string,
  payload: {
    id: string;
    name: string;
    status?: string;
    maxDevices?: number;
    requireLocation?: boolean;
    programId?: string;
    classroomId?: string;
    photoUrl?: string;
    handwrittenNameUrl?: string;
    email?: string;
    preferredLang?: 'ar' | 'th' | 'en';
  }
): Promise<{ success: boolean; message: string; needsScriptUpdate?: boolean }> {
  const cleanId = normalizeDigits(payload.id);
  const cleanName = payload.name.trim();
  if (!cleanId || !cleanName) {
    return { success: false, message: 'يرجى إدخال رقم ID واسم المشترك.' };
  }
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير مضبوط.' };
  }

  const res = await callGoogleSheetsPost(webhookUrl, {
    action: 'add_registrant',
    id: cleanId,
    name: cleanName,
    status: payload.status || 'مفعّل',
    maxDevices: payload.maxDevices ?? 1,
    requireLocation: Boolean(payload.requireLocation),
    programId: payload.programId ? String(payload.programId).trim() : '',
    classroomId: payload.classroomId ? String(payload.classroomId).trim() : '',
    photoUrl: payload.photoUrl ? String(payload.photoUrl).trim() : '',
    handwrittenNameUrl: payload.handwrittenNameUrl ? String(payload.handwrittenNameUrl).trim() : '',
    email: payload.email ? String(payload.email).trim() : '',
    preferredLang: normalizeStudentLang(payload.preferredLang),
    appBaseUrl: getAppOriginBaseUrl(),
  });

  if (!res.success) {
    return { success: false, message: res.error || 'تعذر إضافة المشترك' };
  }
  return {
    success: true,
    needsScriptUpdate: res.data?.registrantHandled !== true,
    message: res.message || 'تمت إضافة المشترك إلى ورقة ID registrants بنجاح',
  };
}

/**
 * Update an existing registrant (ID, Name, Status, MaxDevices, RequireLocation, ProgramId, ClassroomId, PhotoUrl, HandwrittenNameUrl, Email, PreferredLang) in sheet "ID registrants"
 */
export async function updateIDRegistrantInSheet(
  webhookUrl: string,
  payload: {
    originalId: string;
    id: string;
    name: string;
    status: string;
    maxDevices: number;
    requireLocation?: boolean;
    programId?: string;
    classroomId?: string;
    photoUrl?: string;
    handwrittenNameUrl?: string;
    email?: string;
    preferredLang?: 'ar' | 'th' | 'en';
  }
): Promise<{ success: boolean; message: string; needsScriptUpdate?: boolean }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير مضبوط.' };
  }
  const res = await callGoogleSheetsPost(webhookUrl, {
    action: 'update_registrant',
    originalId: normalizeDigits(payload.originalId),
    id: normalizeDigits(payload.id),
    name: payload.name.trim(),
    status: payload.status || 'مفعّل',
    maxDevices: Math.max(1, Math.min(10, Number(payload.maxDevices) || 1)),
    requireLocation: Boolean(payload.requireLocation),
    programId: payload.programId !== undefined ? String(payload.programId || '').trim() : undefined,
    classroomId: payload.classroomId !== undefined ? String(payload.classroomId || '').trim() : undefined,
    photoUrl: payload.photoUrl !== undefined ? String(payload.photoUrl || '').trim() : undefined,
    handwrittenNameUrl:
      payload.handwrittenNameUrl !== undefined ? String(payload.handwrittenNameUrl || '').trim() : undefined,
    email: payload.email !== undefined ? String(payload.email || '').trim() : undefined,
    preferredLang:
      payload.preferredLang !== undefined ? normalizeStudentLang(payload.preferredLang) : undefined,
    appBaseUrl: getAppOriginBaseUrl(),
  });
  if (!res.success) {
    return { success: false, message: res.error || 'تعذر تحديث بيانات المشترك' };
  }
  if (res.data?.registrantHandled !== true) {
    return {
      success: false,
      needsScriptUpdate: true,
      message: 'يرجى تحديث نشر Google Apps Script (New Version) لتفعيل تعديل حالة الحساب والأجهزة وإجبار الموقع والبرنامج والفصل واللغة.',
    };
  }
  return { success: true, message: res.message || 'تم تحديث بيانات المشترك بنجاح' };
}

/**
 * Lightweight sync of student preferred language (Col P) when student switches site language
 */
export async function updateIDRegistrantLangInSheet(
  webhookUrl: string,
  studentId: string,
  preferredLang: 'ar' | 'th' | 'en'
): Promise<boolean> {
  const cleanId = normalizeDigits(studentId);
  if (!cleanId || !webhookUrl || !webhookUrl.trim().startsWith('http')) return false;
  try {
    const res = await callGoogleSheetsPost(webhookUrl, {
      action: 'update_registrant_lang',
      id: cleanId,
      preferredLang: normalizeStudentLang(preferredLang),
    });
    return Boolean(res.success);
  } catch {
    return false;
  }
}

/**
 * Translate text to Thai & English via Google Apps Script while preserving {{tokens}}, {tokens}, and HTML tags
 */
export async function translateTextWithPlaceholders(
  webhookUrl: string,
  sourceText: string,
  targetLangs: ('th' | 'en')[] = ['th', 'en'],
  sourceLang: 'ar' | 'th' | 'en' = 'ar'
): Promise<{ success: boolean; translations: Record<string, string>; error?: string }> {
  const raw = String(sourceText || '').trim();
  if (!raw) return { success: true, translations: { th: '', en: '' } };
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, translations: {}, error: 'رابط Google Sheets غير مضبوط.' };
  }
  const tokens: string[] = [];
  const masked = raw.replace(/(\{\{[^}]+\}\}|\{[a-zA-Z0-9_]+\}|<\/?[a-zA-Z0-9]+[^>]*>)/g, (m) => {
    const idx = tokens.length;
    tokens.push(m);
    return ` [[TK${idx}]] `;
  });
  try {
    const res = await callGoogleSheetsPost(webhookUrl, {
      action: 'translate_marking_text',
      text: masked,
      sourceLang,
      targetLangs,
    });
    if (res.success && res.data?.translations) {
      const out: Record<string, string> = {};
      for (const lg of targetLangs) {
        let translated = String(res.data.translations[lg] || masked);
        translated = translated.replace(/\[\[\s*TK\s*(\d+)\s*\]\]/gi, (_, nStr) => {
          const idx = Number(nStr);
          return tokens[idx] !== undefined ? tokens[idx] : _;
        });
        out[lg] = translated.replace(/\s+\n/g, '\n').trim();
      }
      return { success: true, translations: out };
    }
    return { success: false, translations: {}, error: res.error || 'تعذر تنفيذ الترجمة الآلية.' };
  } catch (err: any) {
    return { success: false, translations: {}, error: err?.message || 'تعذر الاتصال بالخادم.' };
  }
}

/**
 * Reset all registered devices for a student so they can log in from new devices
 */
export async function resetRegistrantDevicesInSheet(
  webhookUrl: string,
  id: string
): Promise<{ success: boolean; message: string; needsScriptUpdate?: boolean }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير مضبوط.' };
  }
  const res = await callGoogleSheetsPost(webhookUrl, {
    action: 'reset_registrant_devices',
    id: normalizeDigits(id),
  });
  if (!res.success) {
    return { success: false, message: res.error || 'تعذر تصفير الأجهزة' };
  }
  if (res.data?.registrantHandled !== true) {
    return {
      success: false,
      needsScriptUpdate: true,
      message: 'يرجى تحديث نشر Google Apps Script (New Version) لتفعيل تصفير الأجهزة.',
    };
  }
  return { success: true, message: res.message || 'تم تصفير الأجهزة المسجلة للطالب بنجاح' };
}

/**
 * Delete a registrant row from sheet "ID registrants"
 */
export async function deleteIDRegistrantFromSheet(
  webhookUrl: string,
  id: string
): Promise<{ success: boolean; message: string; needsScriptUpdate?: boolean }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير مضبوط.' };
  }
  const res = await callGoogleSheetsPost(webhookUrl, {
    action: 'delete_registrant',
    id: normalizeDigits(id),
  });
  if (!res.success) {
    return { success: false, message: res.error || 'تعذر حذف المشترك' };
  }
  if (res.data?.registrantHandled !== true) {
    return {
      success: false,
      needsScriptUpdate: true,
      message: 'يرجى تحديث نشر Google Apps Script (New Version) لتفعيل حذف المشترك من الشيت.',
    };
  }
  return { success: true, message: res.message || 'تم حذف المشترك بنجاح' };
}

/**
 * Verify student credentials against sheet "ID registrants"
 * Supports server-side device limit locking, status check, and optional geolocation,
 * with graceful fallback to legacy 2-column registrant matching if Apps Script hasn't been redeployed.
 */
export async function verifyStudentLogin(
  webhookUrl: string,
  enteredName: string,
  enteredId: string,
  opts?: { deviceId?: string; lat?: number | null; lng?: number | null }
): Promise<{ success: boolean; student?: StudentRegistrant; error?: string; errorCode?: string }> {
  const cleanName = enteredName.trim();
  const cleanId = normalizeDigits(enteredId);

  if (!cleanName || !cleanId) {
    return { success: false, error: 'يرجى إدخال اسم المشترك ورقم ID معاً.' };
  }

  // 1. Server-side verification with device + location enforcement when webhookUrl is configured
  if (webhookUrl && webhookUrl.trim().startsWith('http')) {
    try {
      const deviceId = opts?.deviceId || getOrCreateDeviceId();
      const serverRes = await callGoogleSheetsPost(webhookUrl, {
        action: 'verify_student_login',
        studentName: cleanName,
        studentId: cleanId,
        deviceId,
        lat: opts?.lat ?? null,
        lng: opts?.lng ?? null,
      });

      if (serverRes.data?.loginCheckHandled === true) {
        if (serverRes.success && serverRes.data.student) {
          return {
            success: true,
            student: normalizeRegistrantRow(serverRes.data.student),
          };
        }
        return {
          success: false,
          errorCode: serverRes.data.errorCode,
          error: serverRes.data.error || serverRes.error || 'تعذر تسجيل الدخول.',
        };
      }
    } catch (e) {
      console.warn('verify_student_login server check fallback triggered:', e);
    }
  }

  // 2. Legacy / offline fallback matching against ID registrants list
  const registrants = await fetchIDRegistrants(webhookUrl);

  const normalizeArabic = (s: string) =>
    removeTashkeel(s)
      .toLowerCase()
      .replace(/[إأآا]/g, 'ا')
      .replace(/[ىي]/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();

  const normEntered = normalizeArabic(cleanName);

  // Exact match on both normalized ID and Name
  const matched = registrants.find((r) => {
    return normalizeDigits(r.id) === cleanId && normalizeArabic(r.name) === normEntered;
  });

  if (matched) {
    const rawStatus = String(matched.status || '').trim().toLowerCase();
    if (
      rawStatus === 'معطل' ||
      rawStatus === 'معطّل' ||
      rawStatus === 'لا' ||
      rawStatus === 'no' ||
      rawStatus === 'false' ||
      rawStatus === 'disabled'
    ) {
      return {
        success: false,
        errorCode: 'ACCOUNT_DISABLED',
        error: 'تم تعطيل هذا الحساب. يرجى التواصل مع الإدارة.',
      };
    }

    const hasCoords =
      opts?.lat !== null &&
      opts?.lat !== undefined &&
      opts?.lng !== null &&
      opts?.lng !== undefined &&
      !Number.isNaN(Number(opts.lat)) &&
      !Number.isNaN(Number(opts.lng));

    if (matched.requireLocation && !hasCoords) {
      return {
        success: false,
        errorCode: 'LOCATION_REQUIRED',
        error:
          'هذا الحساب يتطلب تفعيل وتحديد الموقع الجغرافي (Location) للدخول. يرجى السماح بصلاحية الموقع والمحاولة مرة أخرى.',
      };
    }

    return { success: true, student: matched };
  }

  // ID matches but name differs
  const idMatch = registrants.find((r) => normalizeDigits(r.id) === cleanId);
  if (idMatch) {
    return {
      success: false,
      error: `رقم ID موجود ولكن الاسم غير مطابق للاسم المسجل في ورقة ID registrants (${idMatch.name}).`,
    };
  }

  // Name matches but ID differs
  const nameMatch = registrants.find((r) => normalizeArabic(r.name) === normEntered);
  if (nameMatch) {
    return {
      success: false,
      error: 'الاسم مسجل ولكن رقم ID غير مطابق للرقم المسجل له في ورقة (ID registrants).',
    };
  }

  return {
    success: false,
    error: 'عفواً، لم يتم العثور على هذا الاسم والرقم في ورقة (ID registrants). تأكد من صحة البيانات.',
  };
}

/**
 * Export student records to CSV file for Excel / Google Sheets import
 */
export function exportRecordsToCSV(records: StudentSubmissionRecord[], filename = 'درجات_الطلاب_فصيح.csv') {
  if (records.length === 0) return;

  const headers = ['التاريخ والوقت', 'اسم الطالب', 'الكلمة', 'الدرجة', 'التقدير', 'ما نطق به', 'نوع التقييم', 'الملاحظات'];

  const rows = records.map((r) => [
    `"${new Date(r.timestamp).toLocaleString('ar-SA')}"`,
    `"${r.studentName || 'طالب'}"`,
    `"${r.word}"`,
    r.score,
    `"${r.grade}"`,
    `"${r.detectedWord || ''}"`,
    `"${r.engineUsed === 'ai' ? 'ذكاء اصطناعي' : 'داخلي'}"`,
    `"${(r.feedback || '').replace(/"/g, '""')}"`,
  ]);

  const BOM = '\uFEFF';
  const csvContent = BOM + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Convert a blob URL to a clean Base64 data URL
 */
export async function blobUrlToBase64(blobUrl: string): Promise<string> {
  const response = await fetch(blobUrl);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(reader.result as string);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export interface StudentAnswerSubmissionPayload {
  studentId: string;
  studentName: string;
  lessonSubject: string;
  targetWord: string;
  detectedWord: string;
  score: number;
  grade: string;
  feedback?: string;
  audioBlobUrl?: string | null;
  audioBase64?: string | null;
  driveFolderId?: string;
  studentDriveFolderId?: string;
  wordIndex: number;
}

/**
 * Submit approved student answer to Google Sheets (Sheet: "answers 1") and upload audio to Google Drive
 */
export async function submitStudentAnswerToSheet(
  webhookUrl: string,
  payload: StudentAnswerSubmissionPayload
): Promise<{ success: boolean; audioUrl?: string; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير محدد أو غير صالح.' };
  }

  let finalBase64 = payload.audioBase64 || '';
  if (!finalBase64 && payload.audioBlobUrl) {
    try {
      finalBase64 = await blobUrlToBase64(payload.audioBlobUrl);
    } catch (e) {
      console.warn('Could not convert audio blob to base64:', e);
    }
  }

  // Ensure student audio always routes to student folder (1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA)
  const resolvedStudentFolderId =
    payload.studentDriveFolderId ||
    (payload.driveFolderId && payload.driveFolderId !== DEFAULT_DRIVE_AUDIO_FOLDER_ID
      ? payload.driveFolderId
      : STUDENT_AUDIO_DRIVE_FOLDER_ID);

  const finalGradeFeedback = (payload.feedback || payload.grade || '').trim();

  const postPayload = {
    action: 'submit_student_answer',
    studentId: payload.studentId || '',
    studentName: payload.studentName || 'طالب',
    lessonSubject: payload.lessonSubject || 'الدرس الأول',
    targetWord: payload.targetWord,
    detectedWord: payload.detectedWord || '',
    score: payload.score,
    grade: finalGradeFeedback,
    feedback: finalGradeFeedback,
    audioBase64: finalBase64,
    studentDriveFolderId: resolvedStudentFolderId,
    driveFolderId: resolvedStudentFolderId,
    wordIndex: payload.wordIndex >= 0 ? payload.wordIndex : 0,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    audioUrl: res.data?.audioUrl,
    message:
      res.data?.message ||
      (res.success
        ? 'تم إرسال إجابتك واعتمادها بنجاح في ورقة answers 1! ✅'
        : res.error || 'تعذر الإرسال إلى Google Sheets'),
  };
}

/**
 * Fetch branding and social media configuration from sheet "الرئيسية"
 * - B2: Logo Image / Drive URL
 * - B3: Main Title
 * - B4: Subtitle / Description
 * - B8:B17 (URLs) & C8:C17 (Icons)
 */
export async function fetchHomeConfigFromSheets(webhookUrl: string): Promise<HomeBrandConfig | null> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    // Return cached if available
    try {
      const cached = localStorage.getItem('faseeh_cached_home_config');
      if (cached) return JSON.parse(cached);
    } catch {}
    return null;
  }

  const cleanUrl = webhookUrl.trim();
  const targetUrl = cleanUrl.includes('?')
    ? `${cleanUrl}&action=get_home_config&_t=${Date.now()}`
    : `${cleanUrl}?action=get_home_config&_t=${Date.now()}`;

  let data: any = null;

  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
    if (proxyRes.ok) {
      data = await proxyRes.json().catch(() => null);
    }
  } catch (proxyErr) {
    console.warn('Proxy fetch of homeConfig failed, trying direct:', proxyErr);
  }

  if (!data || !data.homeConfig) {
    try {
      const directRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (directRes.ok) {
        data = await directRes.json().catch(() => null);
      }
    } catch (e) {
      console.warn('Direct fetch of homeConfig failed:', e);
    }
  }

  if (data && data.homeConfig) {
    const rawCard = data.homeConfig.card || {};
    const cardConfig = {
      cardLogoUrl: rawCard.cardLogoUrl ? normalizeDriveImageUrl(rawCard.cardLogoUrl) : '',
      cardBgUrl: rawCard.cardBgUrl ? normalizeDriveImageUrl(rawCard.cardBgUrl) : '',
      cardTitle: rawCard.cardTitle || '',
      cardSubtitle: rawCard.cardSubtitle || '',
      extraText1: rawCard.extraText1 || '',
      extraText2: rawCard.extraText2 || '',
      extraText3: rawCard.extraText3 || '',
    };

    const rawBlocks = Array.isArray(data.contentBlocks)
      ? data.contentBlocks
      : Array.isArray(data.homeConfig.contentBlocks)
      ? data.homeConfig.contentBlocks
      : null;
    const normalizedBlocks = rawBlocks ? normalizeHomeContentBlocks(rawBlocks) : undefined;
    if (normalizedBlocks) {
      saveLocalHomeContentBlocks(normalizedBlocks);
    }

    const cfg: HomeBrandConfig = {
      logoUrl: data.homeConfig.logoUrl ? normalizeDriveImageUrl(data.homeConfig.logoUrl) : '',
      title: data.homeConfig.title || '',
      subtitle: data.homeConfig.subtitle || '',
      socialLinks: Array.isArray(data.homeConfig.socialLinks)
        ? data.homeConfig.socialLinks.filter((s: any) => s.url && s.iconKey)
        : [],
      card: cardConfig,
      adminUsers: Array.isArray(data.homeConfig.adminUsers)
        ? data.homeConfig.adminUsers.map((u: any) => {
            const level = normalizeAdminAccessLevel(
              u?.accessLevel !== undefined ? u.accessLevel : u?.role,
              Boolean(u?.blocked)
            );
            return {
              name: String(u?.name || '').trim(),
              pin: String(u?.pin || '').trim(),
              blocked: Boolean(u?.blocked) || level === 0,
              accessLevel: level,
            };
          })
        : [],
      contentBlocks: normalizedBlocks,
    };

    try {
      localStorage.setItem('faseeh_cached_home_config', JSON.stringify(cfg));
    } catch {}

    return cfg;
  }

  // Fallback to local cached
  try {
    const cached = localStorage.getItem('faseeh_cached_home_config');
    if (cached) return JSON.parse(cached);
  } catch {}

  return null;
}

export const STORAGE_KEY_HOME_CONTENT = 'faseeh_home_content_blocks_v1';
export const STORAGE_KEY_HOME_NAVBAR_CONTROLS = 'faseeh_home_navbar_controls_v1';
export const STORAGE_KEY_HOME_UI_TEXTS = 'faseeh_home_ui_texts_v1';
export const NAVBAR_CONTROLS_BLOCK_ID = '__NAVBAR_CONTROLS__';
export const HOME_UI_TEXTS_BLOCK_ID = '__HOME_UI_TEXTS__';

export interface HomeUiTextEntry {
  ar: string;
  th: string;
  en: string;
}

export type HomeUiTextsMap = Record<string, HomeUiTextEntry>;

export const HOME_UI_TEXT_METADATA: { key: string; labelAr: string; group?: string }[] = [
  // بطاقة الترحيب والحضور العلوية
  { key: 'welcome_greeting_student', labelAr: 'كلمة الترحيب قبل اسم الطالب (مثال: مرحباً)', group: 'بطاقة الترحيب' },
  { key: 'welcome_greeting_guest', labelAr: 'عبارة الترحيب للزائر (قبل تسجيل الدخول)', group: 'بطاقة الترحيب' },
  { key: 'welcome_stage1_badge', labelAr: 'شارة المرحلة التمهيدية في البطاقة', group: 'بطاقة الترحيب' },
  { key: 'welcome_check_upgrade_btn', labelAr: 'زر «تحقق من الترقية» (للمرحلة التمهيدية)', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_program_ended', labelAr: 'تنبيه انتهاء البرنامج وإخفاء الجدول', group: 'بطاقة الترحيب' },
  { key: 'welcome_live_inperson', labelAr: 'تنبيه الحضور المباشر في الفصل', group: 'بطاقة الترحيب' },
  { key: 'welcome_live_online', labelAr: 'تنبيه حصة البث المباشر', group: 'بطاقة الترحيب' },
  { key: 'welcome_enter_live_btn', labelAr: 'زر «دخول البث» المباشر', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_login_checkin_btn', labelAr: 'زر «دخول وتأكيد الحضور» (غير المسجل)', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_checked_in_badge', labelAr: 'شارة «تم تأكيد الحضور ✓»', group: 'بطاقة الترحيب' },
  { key: 'welcome_checkin_btn', labelAr: 'زر «تأكيد الحضور»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_checkin_late_btn', labelAr: 'زر «تأكيد الحضور (متأخر)»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_checkin_saving', labelAr: 'نص زر «جاري التأكيد...»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_today_lessons_btn', labelAr: 'زر «درس اليوم»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_schedule_btn', labelAr: 'زر «الجدول»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_teacher_corrections_btn', labelAr: 'زر «تصحيحات المعلم»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_telegram_link_btn', labelAr: 'زر «ربط تيليغرام»', group: 'أزرار بطاقة الترحيب' },
  { key: 'welcome_lessons_count_suffix', labelAr: 'كلمة عدد الدروس (مثال: دروس)', group: 'بطاقة الترحيب' },
  { key: 'welcome_no_lessons_today', labelAr: 'رسالة عدم وجود دروس مجدولة لليوم', group: 'بطاقة الترحيب' },
  { key: 'welcome_att_present', labelAr: 'حالة الحضور: حاضر', group: 'بطاقة الترحيب' },
  { key: 'welcome_att_late', labelAr: 'حالة الحضور: متأخر', group: 'بطاقة الترحيب' },
  { key: 'welcome_att_very_late', labelAr: 'حالة الحضور: متأخر جداً', group: 'بطاقة الترحيب' },
  { key: 'welcome_att_absent', labelAr: 'حالة الحضور: غائب', group: 'بطاقة الترحيب' },
  // أزرار وتسميات بطاقات المحتوى الإضافية
  { key: 'open_link', labelAr: 'نص زر الرابط الافتراضي (للمصادر والروابط)', group: 'بطاقات المحتوى' },
  { key: 'details_btn', labelAr: 'نص زر التفاصيل الافتراضي (للإعلانات)', group: 'بطاقات المحتوى' },
  { key: 'watch_open_link', labelAr: 'نص زر مشاهدة / فتح الرابط (للفيديو)', group: 'بطاقات المحتوى' },
  { key: 'intro_video_title', labelAr: 'عنوان افتراضي للفيديو التعريفي', group: 'بطاقات المحتوى' },
  { key: 'prev_slide', labelAr: 'وصف زر الشريحة السابقة', group: 'بطاقات المحتوى' },
  { key: 'next_slide', labelAr: 'وصف زر الشريحة التالية', group: 'بطاقات المحتوى' },
  { key: 'slide_alt_fallback', labelAr: 'النص البديل لصورة العرض', group: 'بطاقات المحتوى' },
];

export const DEFAULT_HOME_UI_TEXTS: HomeUiTextsMap = {
  welcome_greeting_student: { ar: 'مرحباً', th: 'สวัสดี', en: 'Welcome,' },
  welcome_greeting_guest: { ar: 'مرحباً بك', th: 'ยินดีต้อนรับ', en: 'Welcome' },
  welcome_stage1_badge: { ar: 'مرحلة تمهيدية', th: 'ขั้นแนะนำเบื้องต้น', en: 'Introductory Stage' },
  welcome_check_upgrade_btn: { ar: 'تحقق من الترقية', th: 'ตรวจสอบการอัปเกรด', en: 'Check Promotion' },
  welcome_program_ended: { ar: 'تم إنهاء البرنامج وإخفاء الجدول والدروس', th: 'สิ้นสุดหลักสูตรแล้ว และซ่อนตารางเรียนและบทเรียน', en: 'Program ended; schedule and lessons are archived' },
  welcome_live_inperson: { ar: 'حضور مباشر في الفصل', th: 'เข้าเรียนแบบพบผู้สอนในห้องเรียน', en: 'In-Person Classroom Session' },
  welcome_live_online: { ar: 'حصة بث مباشر', th: 'คาบเรียนถ่ายทอดสด', en: 'Live Broadcast Class' },
  welcome_enter_live_btn: { ar: 'دخول البث', th: 'เข้าห้องเรียนสด', en: 'Join Live Class' },
  welcome_login_checkin_btn: { ar: 'دخول وتأكيد الحضور', th: 'เข้าสู่ระบบและเช็คชื่อ', en: 'Log In & Check In' },
  welcome_checked_in_badge: { ar: 'تم تأكيد الحضور ✓', th: 'เช็คชื่อเข้าเรียนแล้ว ✓', en: 'Attendance Confirmed ✓' },
  welcome_checkin_btn: { ar: 'تأكيد الحضور', th: 'ยืนยันการเข้าเรียน', en: 'Check In' },
  welcome_checkin_late_btn: { ar: 'تأكيد الحضور (متأخر)', th: 'ยืนยันการเข้าเรียน (สาย)', en: 'Check In (Late)' },
  welcome_checkin_saving: { ar: 'جاري التأكيد...', th: 'กำลังบันทึก...', en: 'Confirming...' },
  welcome_today_lessons_btn: { ar: 'درس اليوم', th: 'บทเรียนวันนี้', en: "Today's Lesson" },
  welcome_schedule_btn: { ar: 'الجدول', th: 'ตารางเรียน', en: 'Schedule' },
  welcome_teacher_corrections_btn: { ar: 'تصحيحات المعلم', th: 'การตรวจงานจากครู', en: 'Teacher Corrections' },
  welcome_telegram_link_btn: { ar: 'ربط تيليغرام', th: 'เชื่อมต่อ Telegram', en: 'Link Telegram' },
  welcome_lessons_count_suffix: { ar: 'دروس', th: 'บทเรียน', en: 'lessons' },
  welcome_no_lessons_today: { ar: 'لا توجد دروس مجدولة لهذا اليوم.', th: 'ไม่มีบทเรียนในตารางสำหรับวันนี้', en: 'No scheduled lessons for today.' },
  welcome_att_present: { ar: 'حاضر', th: 'มาเรียน', en: 'Present' },
  welcome_att_late: { ar: 'متأخر', th: 'มาสาย', en: 'Late' },
  welcome_att_very_late: { ar: 'متأخر جداً', th: 'สายมาก', en: 'Very Late' },
  welcome_att_absent: { ar: 'غائب', th: 'ขาดเรียน', en: 'Absent' },
  open_link: { ar: 'فتح الرابط', th: 'เปิดลิงก์', en: 'Open Link' },
  details_btn: { ar: 'التفاصيل', th: 'รายละเอียด', en: 'Details' },
  watch_open_link: { ar: 'مشاهدة / فتح الرابط', th: 'รับชม / เปิดลิงก์', en: 'Watch / Open Link' },
  intro_video_title: { ar: 'فيديو تعريفي', th: 'วิดีโอแนะนำ', en: 'Intro Video' },
  prev_slide: { ar: 'الشريحة السابقة', th: 'สไลด์ก่อนหน้า', en: 'Previous slide' },
  next_slide: { ar: 'الشريحة التالية', th: 'สไลด์ถัดไป', en: 'Next slide' },
  slide_alt_fallback: { ar: 'صورة العرض', th: 'ภาพสไลด์', en: 'Slide image' },
};

export function getHomeUiText(
  uiTexts: HomeUiTextsMap | undefined,
  key: string,
  lang: 'ar' | 'th' | 'en' = 'ar'
): string {
  const entry = (uiTexts && uiTexts[key]) || DEFAULT_HOME_UI_TEXTS[key];
  if (!entry) return '';
  if (lang === 'th') return (entry.th || entry.ar || '').trim();
  if (lang === 'en') return (entry.en || entry.ar || '').trim();
  return (entry.ar || '').trim();
}

export const DEFAULT_HOME_NAVBAR_CONTROLS: HomeNavbarControls = {
  showLessons: false, // مخفي افتراضياً
  showVideo: false, // مخفي افتراضياً
  showSchedule: true, // مسموح / ظاهر افتراضياً
};

export function sanitizeExternalUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/')) return s;
  return '';
}

export function normalizeHomeUiTexts(raw?: unknown): HomeUiTextsMap {
  const merged: HomeUiTextsMap = {};
  for (const key of Object.keys(DEFAULT_HOME_UI_TEXTS)) {
    merged[key] = { ...DEFAULT_HOME_UI_TEXTS[key] };
  }
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, any>)) {
      if (!v || typeof v !== 'object') continue;
      const base = merged[k] || { ar: '', th: '', en: '' };
      merged[k] = {
        ar: v.ar !== undefined ? String(v.ar) : base.ar,
        th: v.th !== undefined ? String(v.th) : base.th,
        en: v.en !== undefined ? String(v.en) : base.en,
      };
    }
  }
  return merged;
}

export function getLocalHomeUiTexts(): HomeUiTextsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOME_UI_TEXTS);
    if (!raw) return normalizeHomeUiTexts();
    return normalizeHomeUiTexts(JSON.parse(raw));
  } catch {
    return normalizeHomeUiTexts();
  }
}

export function saveLocalHomeUiTexts(texts: HomeUiTextsMap): void {
  try {
    localStorage.setItem(STORAGE_KEY_HOME_UI_TEXTS, JSON.stringify(normalizeHomeUiTexts(texts)));
  } catch {}
}

export function normalizeHomeContentBlocks(rawList: any[]): HomeContentBlock[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter(
      (b) =>
        b &&
        (b.id === NAVBAR_CONTROLS_BLOCK_ID ||
          b.id === HOME_UI_TEXTS_BLOCK_ID ||
          b.title ||
          b.body ||
          b.mediaUrl ||
          b.linkUrl ||
          (Array.isArray(b.slides) && b.slides.length > 0))
    )
    .map((b, idx) => {
      const bid = String(b.id || `home_blk_${idx + 1}`).trim();
      const isSystem = bid === NAVBAR_CONTROLS_BLOCK_ID || bid === HOME_UI_TEXTS_BLOCK_ID;
      const rawType = String(b.type || 'announcement').trim().toLowerCase();
      const type: HomeBlockType =
        rawType === 'slideshow' || rawType === 'video' || rawType === 'link'
          ? (rawType as HomeBlockType)
          : 'announcement';
      const rawColor = String(b.accentColor || 'emerald').trim();
      const accentColor: HomeContentBlock['accentColor'] =
        rawColor === 'indigo' || rawColor === 'amber' || rawColor === 'rose' || rawColor === 'sky'
          ? rawColor
          : 'emerald';
      const slides: HomeSlideItem[] = Array.isArray(b.slides)
        ? b.slides
            .filter((sl: any) => sl && sl.imageUrl)
            .map((sl: any) => ({
              imageUrl: String(sl.imageUrl || '').trim(),
              caption: sl.caption ? String(sl.caption).trim() : '',
              captionTh: sl.captionTh ? String(sl.captionTh).trim() : '',
              captionEn: sl.captionEn ? String(sl.captionEn).trim() : '',
              linkUrl: sl.linkUrl ? String(sl.linkUrl).trim() : '',
            }))
        : [];
      const parseProgramIds = (raw: unknown): string[] => {
        if (Array.isArray(raw)) {
          return raw
            .map((v) => String(v || '').trim())
            .filter((v) => v && v !== 'all' && v !== 'الكل');
        }
        if (typeof raw === 'string' && raw.trim()) {
          const s = raw.trim();
          if (s === 'all' || s === 'الكل') return [];
          if (s.startsWith('[')) {
            try {
              const arr = JSON.parse(s);
              if (Array.isArray(arr)) {
                return arr
                  .map((v) => String(v || '').trim())
                  .filter((v) => v && v !== 'all' && v !== 'الكل');
              }
            } catch {}
          }
          return s
            .split(',')
            .map((v) => v.trim())
            .filter((v) => v && v !== 'all' && v !== 'الكل');
        }
        return [];
      };
      return {
        id: bid,
        type,
        title: String(b.title || '').trim(),
        titleTh: b.titleTh ? String(b.titleTh).trim() : '',
        titleEn: b.titleEn ? String(b.titleEn).trim() : '',
        body: b.body ? String(b.body).trim() : '',
        bodyTh: b.bodyTh ? String(b.bodyTh).trim() : '',
        bodyEn: b.bodyEn ? String(b.bodyEn).trim() : '',
        mediaUrl: b.mediaUrl ? String(b.mediaUrl).trim() : '',
        linkUrl: b.linkUrl ? String(b.linkUrl).trim() : '',
        buttonLabel: b.buttonLabel ? String(b.buttonLabel).trim() : '',
        buttonLabelTh: b.buttonLabelTh ? String(b.buttonLabelTh).trim() : '',
        buttonLabelEn: b.buttonLabelEn ? String(b.buttonLabelEn).trim() : '',
        badgeText: b.badgeText ? String(b.badgeText).trim() : '',
        badgeTextTh: b.badgeTextTh ? String(b.badgeTextTh).trim() : '',
        badgeTextEn: b.badgeTextEn ? String(b.badgeTextEn).trim() : '',
        accentColor,
        slides,
        enabled: isSystem
          ? false
          : b.enabled === false || String(b.enabled).toLowerCase() === 'false' || String(b.enabled) === '0'
          ? false
          : true,
        sortOrder: isSystem ? 9999 : Number.isFinite(Number(b.sortOrder)) ? Number(b.sortOrder) : idx + 1,
        programIds: isSystem ? [] : parseProgramIds(b.programIds),
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function extractHomeNavbarControls(blocks: HomeContentBlock[]): HomeNavbarControls {
  const sys = blocks.find((b) => b.id === NAVBAR_CONTROLS_BLOCK_ID);
  if (sys?.body) {
    try {
      const parsed = JSON.parse(sys.body);
      return {
        showLessons: parsed.showLessons === true,
        showVideo: parsed.showVideo === true,
        showSchedule: parsed.showSchedule !== false,
      };
    } catch {}
  }
  return getLocalHomeNavbarControls();
}

export function extractHomeUiTexts(blocks: HomeContentBlock[]): HomeUiTextsMap {
  const sys = blocks.find((b) => b.id === HOME_UI_TEXTS_BLOCK_ID);
  if (sys?.body) {
    try {
      const parsed = JSON.parse(sys.body);
      const normalized = normalizeHomeUiTexts(parsed);
      saveLocalHomeUiTexts(normalized);
      return normalized;
    } catch {}
  }
  return getLocalHomeUiTexts();
}

export function stripSystemHomeBlocks(blocks: HomeContentBlock[]): HomeContentBlock[] {
  return blocks.filter(
    (b) => b.id !== NAVBAR_CONTROLS_BLOCK_ID && b.id !== HOME_UI_TEXTS_BLOCK_ID
  );
}

export function mergeHomeNavbarControlsIntoBlocks(
  blocks: HomeContentBlock[],
  controls: HomeNavbarControls,
  uiTexts?: HomeUiTextsMap
): HomeContentBlock[] {
  const userBlocks = stripSystemHomeBlocks(blocks).map((b, idx) => ({
    ...b,
    sortOrder: idx + 1,
  }));
  const sysBlock: HomeContentBlock = {
    id: NAVBAR_CONTROLS_BLOCK_ID,
    type: 'announcement',
    title: 'إعدادات أزرار الشريط العلوي',
    body: JSON.stringify({
      showLessons: Boolean(controls.showLessons),
      showVideo: Boolean(controls.showVideo),
      showSchedule: controls.showSchedule !== false,
    }),
    enabled: false,
    sortOrder: 9999,
  };
  const resolvedUiTexts = normalizeHomeUiTexts(uiTexts || getLocalHomeUiTexts());
  if (uiTexts) saveLocalHomeUiTexts(resolvedUiTexts);
  const uiTextsBlock: HomeContentBlock = {
    id: HOME_UI_TEXTS_BLOCK_ID,
    type: 'announcement',
    title: 'نصوص واجهة محتوى الرئيسية المترجمة',
    body: JSON.stringify(resolvedUiTexts),
    enabled: false,
    sortOrder: 10000,
  };
  return [...userBlocks, sysBlock, uiTextsBlock];
}

export function getLocalHomeNavbarControls(): HomeNavbarControls {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOME_NAVBAR_CONTROLS);
    if (!raw) return { ...DEFAULT_HOME_NAVBAR_CONTROLS };
    const parsed = JSON.parse(raw);
    return {
      showLessons: parsed.showLessons === true,
      showVideo: parsed.showVideo === true,
      showSchedule: parsed.showSchedule !== false,
    };
  } catch {
    return { ...DEFAULT_HOME_NAVBAR_CONTROLS };
  }
}

export function saveLocalHomeNavbarControls(controls: HomeNavbarControls): void {
  try {
    localStorage.setItem(STORAGE_KEY_HOME_NAVBAR_CONTROLS, JSON.stringify(controls));
  } catch {}
}

export function getLocalHomeContentBlocks(): HomeContentBlock[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOME_CONTENT);
    if (!raw) return [];
    return normalizeHomeContentBlocks(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveLocalHomeContentBlocks(blocks: HomeContentBlock[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_HOME_CONTENT, JSON.stringify(blocks));
  } catch {}
}

export async function fetchHomeContentFromSheets(
  webhookUrl: string
): Promise<{ blocks: HomeContentBlock[]; scriptSupported: boolean }> {
  const local = getLocalHomeContentBlocks();
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { blocks: local, scriptSupported: true };
  }
  try {
    const cleanUrl = webhookUrl.trim();
    const targetUrl = cleanUrl.includes('?')
      ? `${cleanUrl}&action=get_home_content&_t=${Date.now()}`
      : `${cleanUrl}?action=get_home_content&_t=${Date.now()}`;
    const res = await fetch(targetUrl, { method: 'GET', headers: { Accept: 'application/json' } });
    const json = await res.json();
    if (json && json.homeContentHandled && Array.isArray(json.blocks)) {
      const normalized = normalizeHomeContentBlocks(json.blocks);
      saveLocalHomeContentBlocks(normalized);
      return { blocks: normalized, scriptSupported: true };
    }
    return { blocks: local, scriptSupported: false };
  } catch {
    return { blocks: local, scriptSupported: true };
  }
}

export async function saveHomeContentToSheets(
  webhookUrl: string,
  blocks: HomeContentBlock[]
): Promise<{
  success: boolean;
  cloudSaved: boolean;
  needsScriptUpdate?: boolean;
  message: string;
}> {
  const ordered = blocks.map((b, idx) => ({ ...b, sortOrder: idx + 1 }));
  saveLocalHomeContentBlocks(ordered);
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return {
      success: true,
      cloudSaved: false,
      message: 'تم الحفظ محلياً في المتصفح فقط (لم يتم ضبط رابط Google Sheets Webhook).',
    };
  }
  try {
    const res = await fetch(webhookUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'save_home_content',
        blocks: ordered,
      }),
    });
    const json = await res.json();
    if (json && json.homeContentSaved) {
      return {
        success: true,
        cloudSaved: true,
        message: json.message || 'تم حفظ ومزامنة محتوى الصفحة الرئيسية في ورقة محتوى_الرئيسية بنجاح!',
      };
    }
    return {
      success: true,
      cloudSaved: false,
      needsScriptUpdate: true,
      message: 'تم الحفظ محلياً، لكن كود Google Apps Script المنشور قديم. انسخ الكود المحدّث وانشر إصداراً جديداً (New version) لحفظ ورقة محتوى_الرئيسية.',
    };
  } catch (err: any) {
    return {
      success: false,
      cloudSaved: false,
      message: err?.message || 'حدث خطأ أثناء الاتصال بـ Google Sheets.',
    };
  }
}

/**
 * Fetch evaluation and submission history specifically for the logged in student
 * from sheet "answers 1" and local storage
 */
export async function fetchStudentSubmissionsFromSheet(
  webhookUrl: string,
  studentId: string,
  studentName: string
): Promise<PracticeHistoryItem[]> {
  const resultList: PracticeHistoryItem[] = [];
  const cleanId = (studentId || '').trim();
  const cleanName = (studentName || '').trim();

  // 1. Fetch from Google Sheets "answers 1"
  if (webhookUrl && webhookUrl.trim().startsWith('http') && (cleanId || cleanName)) {
    try {
      const targetUrl = `${webhookUrl}?action=get_student_history&studentId=${encodeURIComponent(
        cleanId
      )}&studentName=${encodeURIComponent(cleanName)}&_t=${Date.now()}`;

      let data: any = null;
      try {
        const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
        if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
      } catch {}

      if (!data || !Array.isArray(data.history)) {
        try {
          const directRes = await fetch(targetUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (directRes.ok) data = await directRes.json().catch(() => null);
        } catch {}
      }

      if (data && Array.isArray(data.history)) {
        for (const item of data.history) {
          resultList.push({
            id: item.id || `sheet-${item.word}-${item.timestamp}`,
            wordId: item.wordId || `w-${item.word}`,
            word: item.word,
            score: typeof item.score === 'number' ? item.score : parseInt(item.score) || 0,
            grade: item.grade || 'معتمد',
            timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
            spokenText: item.spokenText || '',
            recordedAudioUrl: item.recordedAudioUrl || undefined,
            studentName: item.studentName || cleanName,
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching student history from Google Sheets:', e);
    }
  }

  // 2. Merge with locally cached approved student submissions for this student
  try {
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (k.startsWith('faseeh_sub_')) {
        // Matches faseeh_sub_{studentId}_... or matches when studentId matches
        if (cleanId && k.startsWith(`faseeh_sub_${cleanId}_`)) {
          const raw = localStorage.getItem(k);
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              const exists = resultList.some(
                (r) => r.word === parsed.targetWord && Math.abs(r.score - parsed.score) < 2
              );
              if (!exists) {
                resultList.push({
                  id: `local-${k}-${parsed.timestamp || Date.now()}`,
                  wordId: `w-${parsed.targetWord}`,
                  word: parsed.targetWord,
                  score: parsed.score || 0,
                  grade: parsed.grade || 'معتمد',
                  timestamp: parsed.timestamp || Date.now(),
                  spokenText: parsed.detectedWord || '',
                  recordedAudioUrl: parsed.audioUrl || undefined,
                  studentName: parsed.studentName || cleanName,
                });
              }
            } catch {}
          }
        }
      }
    }
  } catch {}

  // Sort by latest timestamp first
  return resultList.sort((a, b) => b.timestamp - a.timestamp);
}

export function normalizeArabicDigits(str: string): string {
  return String(str || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

/**
 * Extract accurate percentage (0-100) from answers 2 formulaString or raw value.
 * Handles formats like:
 * - "(5 - 4 صحيح - 1 خطأ = 80%)"
 * - "(5 - الصحيح 5 - أخطاء المحاولات 2 = 71%)"
 * - "%80", "80٪", "80 %", "= 80", Arabic digits "٨٠٪", or Google Sheets decimal "0.8"
 */
export function extractPercentageFromMatchingText(text: string, rawPct?: unknown): number {
  const normalized = normalizeArabicDigits(text || '');

  // 1. Direct match like "80%", "80 %", "80٪"
  const afterPct = normalized.match(/(\d+(?:\.\d+)?)\s*[%٪]/);
  if (afterPct) {
    return Math.min(100, Math.max(0, Math.round(parseFloat(afterPct[1]))));
  }

  // 2. Prefix match like "%80" or "٪80" (common in RTL sheets)
  const beforePct = normalized.match(/[%٪]\s*(\d+(?:\.\d+)?)/);
  if (beforePct) {
    return Math.min(100, Math.max(0, Math.round(parseFloat(beforePct[1]))));
  }

  // 3. Equals / rate label match like "= 80" or "النسبة: 80"
  const eqMatch = normalized.match(/(?:=|النسبة(?:\s*التراكمية)?\s*:?)\s*(\d+(?:\.\d+)?)/);
  if (eqMatch) {
    const val = parseFloat(eqMatch[1]);
    if (val > 0 && val <= 1 && eqMatch[1].includes('.')) {
      return Math.round(val * 100);
    }
    return Math.min(100, Math.max(0, Math.round(val)));
  }

  // 4. Compute from "X صحيح" and total or "Y خطأ"
  const correctMatch = normalized.match(/(\d+)\s*صحيح|صحيح\s*(\d+)|الصحيح\s*(\d+)/);
  const wrongMatch = normalized.match(/(\d+)\s*خطأ|خطأ\s*(\d+)|الخطأ\s*(\d+)|أخطاء\s*المحاولات\s*(\d+)/);
  if (correctMatch) {
    const c = parseInt(correctMatch[1] || correctMatch[2] || correctMatch[3], 10);
    const w = wrongMatch
      ? parseInt(wrongMatch[1] || wrongMatch[2] || wrongMatch[3] || wrongMatch[4], 10)
      : 0;
    const firstNumMatch = normalized.match(/^\s*\(?\s*(\d+)/);
    const totalPairs = firstNumMatch ? parseInt(firstNumMatch[1], 10) : c + w;
    const denom = Math.max(1, c + w > totalPairs ? c + w : totalPairs);
    if (denom > 0) {
      return Math.min(100, Math.max(0, Math.round((c / denom) * 100)));
    }
  }

  // 5. Fallback to raw numeric percentage (supports decimal ratio like 0.8 from Google Sheets)
  if (typeof rawPct === 'number' && !isNaN(rawPct)) {
    if (rawPct > 0 && rawPct <= 1) return Math.round(rawPct * 100);
    return Math.min(100, Math.max(0, Math.round(rawPct)));
  }
  if (typeof rawPct === 'string' && rawPct.trim()) {
    const parsed = parseFloat(normalizeArabicDigits(rawPct));
    if (!isNaN(parsed)) {
      if (parsed > 0 && parsed <= 1 && !rawPct.includes('%') && !rawPct.includes('٪')) {
        return Math.round(parsed * 100);
      }
      return Math.min(100, Math.max(0, Math.round(parsed)));
    }
  }

  return 0;
}

/**
 * Fetch student matching exercise history from sheet "answers 2" and merge with local cache
 */
export async function fetchStudentMatchingHistory(
  webhookUrl: string,
  studentId: string,
  studentName: string
): Promise<MatchingHistoryItem[]> {
  const cleanId = (studentId || '').trim();
  const cleanName = (studentName || '').trim();
  const mergedMap = new Map<string, MatchingHistoryItem>();

  // 1. Fetch from Google Sheets "answers 2"
  if (webhookUrl && webhookUrl.trim().startsWith('http') && (cleanId || cleanName)) {
    try {
      const cleanUrl = webhookUrl.trim();
      const separator = cleanUrl.includes('?') ? '&' : '?';
      const targetUrl = `${cleanUrl}${separator}action=get_student_matching_history&studentId=${encodeURIComponent(
        cleanId
      )}&studentName=${encodeURIComponent(cleanName)}&_t=${Date.now()}`;

      let data: any = null;
      try {
        const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
        if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
      } catch {}

      if (!data || !Array.isArray(data.matchingHistory)) {
        try {
          const directRes = await fetch(targetUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (directRes.ok) data = await directRes.json().catch(() => null);
        } catch {}
      }

      if (data && Array.isArray(data.matchingHistory)) {
        for (const item of data.matchingHistory) {
          const subj = String(item.lessonSubject || item.subjectName || '').trim();
          if (!subj) continue;
          const exercises: MatchingExerciseHistoryEntry[] = Array.isArray(item.exercises)
            ? item.exercises
                .map((ex: any) => {
                  const formulaStr = String(ex.formulaString || '').trim();
                  return {
                    exerciseNumber: Number(ex.exerciseNumber) || 1,
                    formulaString: formulaStr,
                    percentage: extractPercentageFromMatchingText(formulaStr, ex.percentage),
                  };
                })
                .sort((a: MatchingExerciseHistoryEntry, b: MatchingExerciseHistoryEntry) => a.exerciseNumber - b.exerciseNumber)
            : [];
          mergedMap.set(subj, {
            id: item.id || `ans2-${subj}`,
            timestamp: String(item.timestamp || '').trim(),
            studentId: String(item.studentId || cleanId).trim(),
            studentName: String(item.studentName || cleanName).trim(),
            lessonSubject: subj,
            completionStatus: String(item.completionStatus || '').trim(),
            exercises,
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching student matching history from Google Sheets:', e);
    }
  }

  // 2. Merge with locally cached matching submissions for this student
  try {
    const cacheKey = cleanId ? `faseeh_matching_sub_${cleanId}` : 'faseeh_matching_sub_guest';
    const rawCache = localStorage.getItem(cacheKey);
    if (rawCache) {
      const localItems: MatchingHistoryItem[] = JSON.parse(rawCache);
      if (Array.isArray(localItems)) {
        for (const localItem of localItems) {
          const subj = (localItem.lessonSubject || '').trim();
          if (!subj) continue;
          const normalizedLocalExercises = (localItem.exercises || []).map((ex) => ({
            ...ex,
            percentage: extractPercentageFromMatchingText(ex.formulaString, ex.percentage),
          }));
          const existing = mergedMap.get(subj);
          if (!existing) {
            mergedMap.set(subj, {
              ...localItem,
              exercises: normalizedLocalExercises,
            });
          } else {
            // Merge any locally saved exercises that aren't in the sheet row yet
            const exMap = new Map<number, MatchingExerciseHistoryEntry>();
            for (const ex of existing.exercises) exMap.set(ex.exerciseNumber, ex);
            for (const ex of normalizedLocalExercises) {
              if (!exMap.has(ex.exerciseNumber)) {
                exMap.set(ex.exerciseNumber, ex);
              }
            }
            existing.exercises = Array.from(exMap.values()).sort(
              (a, b) => a.exerciseNumber - b.exerciseNumber
            );
            if (!existing.completionStatus && localItem.completionStatus) {
              existing.completionStatus = localItem.completionStatus;
            }
          }
        }
      }
    }
  } catch {}

  return Array.from(mergedMap.values());
}

/**
 * Fetch all student submissions summary from sheet "answers 1"
 */
export async function fetchAllSubmissionsFromSheet(webhookUrl: string): Promise<Answers1SubmissionRow[]> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return [];
  }

  const cleanUrl = webhookUrl.trim();
  const targetUrl = cleanUrl.includes('?')
    ? `${cleanUrl}&action=get_all_submissions&_t=${Date.now()}`
    : `${cleanUrl}?action=get_all_submissions&_t=${Date.now()}`;

  let data: any = null;
  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
    if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
  } catch {}

  if (!data || !Array.isArray(data.submissions)) {
    try {
      const directRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (directRes.ok) data = await directRes.json().catch(() => null);
    } catch {}
  }

  if (data && Array.isArray(data.submissions)) {
    return data.submissions;
  }
  return [];
}

/**
 * Fetch all translations from Google Sheets (Sheet: "الترجمة")
 */
export async function fetchTranslationsFromSheets(webhookUrl: string): Promise<any[] | null> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) return null;
  const cleanUrl = webhookUrl.trim();
  const targetUrl = cleanUrl.includes('?')
    ? `${cleanUrl}&action=get_translations&_t=${Date.now()}`
    : `${cleanUrl}?action=get_translations&_t=${Date.now()}`;

  let data: any = null;
  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
    if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
  } catch {}

  if (!data || !Array.isArray(data.translations)) {
    try {
      const directRes = await fetch(targetUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (directRes.ok) data = await directRes.json().catch(() => null);
    } catch {}
  }

  if (data && Array.isArray(data.translations)) {
    return data.translations;
  }
  return null;
}

/**
 * Save all translations to Google Sheets (Sheet: "الترجمة")
 */
export async function saveTranslationsToSheets(
  webhookUrl: string,
  items: any[]
): Promise<{ success: boolean; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير صالح' };
  }
  const payload = {
    action: 'save_translations',
    items: items,
  };
  const res = await callGoogleSheetsPost(webhookUrl, payload);
  return {
    success: res.success,
    message: res.success
      ? 'تم حفظ وتوثيق الترجمات بنجاح في ورقة "الترجمة" وتحديث ورقة "الرئيسية" في Google Sheets!'
      : (res.error || 'تعذر حفظ الترجمات في الشيت'),
  };
}

/**
 * Automatically create and prepare the dedicated "الترجمة" sheet in Google Sheets
 */
export async function ensureTranslationsSheet(
  webhookUrl: string,
  items?: any[]
): Promise<{ success: boolean; message: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets غير متوفر' };
  }
  const payload = {
    action: 'save_translations',
    items: items || [],
  };
  const res = await callGoogleSheetsPost(webhookUrl, payload);
  return {
    success: res.success,
    message: res.success
      ? 'تم إنشاء وتجهيز ورقة "الترجمة" بنجاح في Google Sheets!'
      : (res.error || 'تعذر إنشاء ورقة الترجمة في الشيت'),
  };
}

export const STORAGE_KEY_MATCHING_CURRICULUM = 'faseeh_matching_curriculum';

/**
 * Fetch matching exercises from sheet "وصل"
 */
export async function fetchMatchingExercisesFromSheets(
  webhookUrl?: string
): Promise<{ success: boolean; subjects: MatchingLessonSubject[]; error?: string }> {
  // If webhook is not provided, return cached or initial curriculum
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    try {
      const cached = localStorage.getItem(STORAGE_KEY_MATCHING_CURRICULUM);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return { success: true, subjects: parsed };
        }
      }
    } catch {}
    return { success: true, subjects: INITIAL_MATCHING_SUBJECTS };
  }

  try {
    const cleanUrl = webhookUrl.trim();
    const targetUrl = cleanUrl.includes('?')
      ? `${cleanUrl}&action=get_matching&_t=${Date.now()}`
      : `${cleanUrl}?action=get_matching&_t=${Date.now()}`;

    let res: any = null;
    try {
      const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
      if (proxyRes.ok) {
        res = await proxyRes.json().catch(() => null);
      }
    } catch (proxyErr) {
      console.warn('Proxy GET matching failed, trying direct:', proxyErr);
    }

    if (!res || !res.subjects) {
      try {
        const directRes = await fetch(targetUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (directRes.ok) {
          res = await directRes.json().catch(() => null);
        }
      } catch (directErr) {
        console.warn('Direct GET matching failed:', directErr);
      }
    }

    if (res && res.success && Array.isArray(res.subjects) && res.subjects.length > 0) {
      const normalizedSubjects: MatchingLessonSubject[] = res.subjects.map((s: any, sIdx: number) => ({
        id: s.id || `subj-${sIdx + 1}`,
        subjectName: String(s.subjectName || s.subject || `الموضوع ${sIdx + 1}`).trim(),
        exercises: Array.isArray(s.exercises)
          ? s.exercises.map((ex: any, eIdx: number) => {
              const rawSettings = String(ex.settingsString || ex.settings || '').trim();
              const resolvedMaxRetries =
                typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
                  ? resolveEffectiveMaxRetries({ maxRetries: ex.maxRetries })
                  : rawSettings
                  ? parseRetryCountFromSettingsText(rawSettings).maxRetries
                  : resolveEffectiveMaxRetries({ allowRetry: ex.allowRetry });
              return {
                id: ex.id || `ex-${eIdx + 1}`,
                exerciseNumber: ex.exerciseNumber || eIdx + 1,
                questionText: ex.questionText || `صل الكلمات المناسبة ${eIdx + 1}`,
                pairs: Array.isArray(ex.pairs) ? ex.pairs : [],
                inputMode: ex.inputMode || 'both',
                durationSeconds: typeof ex.durationSeconds === 'number' ? ex.durationSeconds : 4,
                lockOnMistake: Boolean(ex.lockOnMistake),
                showMistakeFeedback: ex.showMistakeFeedback !== false,
                allowSmartReassign: Boolean(ex.allowSmartReassign),
                allowRetry: resolvedMaxRetries !== 0,
                maxRetries: resolvedMaxRetries,
              };
            })
          : [],
      }));

      try {
        localStorage.setItem(STORAGE_KEY_MATCHING_CURRICULUM, JSON.stringify(normalizedSubjects));
      } catch {}
      return { success: true, subjects: normalizedSubjects };
    }
  } catch (err: any) {
    console.warn('Failed to fetch matching exercises from sheets:', err);
  }

  // Fallback to cached or initial curriculum
  try {
    const cached = localStorage.getItem(STORAGE_KEY_MATCHING_CURRICULUM);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { success: true, subjects: parsed };
      }
    }
  } catch {}

  return { success: true, subjects: INITIAL_MATCHING_SUBJECTS };
}

/**
 * Format exercise settings object to readable string for Column 4 in sheet "وصل"
 * e.g. "صوت فقط | لا تراجع | إخفاء الخطأ | 4 ثواني"
 */
export function formatExerciseSettingsString(exercise: {
  inputMode?: 'voice_only' | 'both';
  durationSeconds?: number;
  lockOnMistake?: boolean;
  showMistakeFeedback?: boolean;
  allowSmartReassign?: boolean;
  allowRetry?: boolean;
  maxRetries?: number;
}): string {
  const modeStr = exercise.inputMode === 'voice_only' ? 'صوت فقط' : 'فأرة وصوت';
  const lockStr = exercise.lockOnMistake ? 'لا تراجع' : 'إتاحة المحاولة';
  const feedbackStr = exercise.showMistakeFeedback === false ? 'إخفاء الخطأ' : 'إظهار الخطأ';
  const smartStr = exercise.allowSmartReassign ? 'تصحيح ذكي' : 'بدون تصحيح ذكي';
  const retryStr = formatRetrySettingToken(exercise.maxRetries, exercise.allowRetry);
  const dur = typeof exercise.durationSeconds === 'number' && exercise.durationSeconds > 0 ? exercise.durationSeconds : 4;
  return `${modeStr} | ${lockStr} | ${feedbackStr} | ${smartStr} | ${retryStr} | ${dur} ثواني`;
}

/**
 * Parse Column 4 settings string from sheet "وصل" back into exercise properties
 */
export function parseExerciseSettingsString(str?: string): {
  inputMode: 'voice_only' | 'both';
  durationSeconds: number;
  lockOnMistake: boolean;
  showMistakeFeedback: boolean;
  allowSmartReassign: boolean;
  allowRetry: boolean;
  maxRetries: number;
} {
  const s = String(str || '').trim();
  const inputMode: 'voice_only' | 'both' = s.includes('صوت فقط') ? 'voice_only' : 'both';
  const lockOnMistake = s.includes('لا تراجع') || s.includes('قفل');
  const showMistakeFeedback = !s.includes('إخفاء');
  const allowSmartReassign =
    (s.includes('تصحيح ذكي') && !s.includes('بدون تصحيح ذكي')) ||
    s.includes('فك ذكي') ||
    s.includes('تبديل الإجابة');
  const { allowRetry, maxRetries } = parseRetryCountFromSettingsText(s);
  const durMatch = s.match(/(\d+)\s*ثوان/);
  const durationSeconds = durMatch ? parseInt(durMatch[1], 10) : 4;
  return { inputMode, durationSeconds, lockOnMistake, showMistakeFeedback, allowSmartReassign, allowRetry, maxRetries };
}

/**
 * Save or update a matching exercise in sheet "وصل" (4 columns per exercise)
 */
export async function saveMatchingExerciseToSheets(
  webhookUrl: string,
  payload: {
    subjectName: string;
    exerciseNumber: number;
    questionText: string;
    pairs: MatchingPair[];
    inputMode?: 'voice_only' | 'both';
    durationSeconds?: number;
    lockOnMistake?: boolean;
    showMistakeFeedback?: boolean;
    allowSmartReassign?: boolean;
    allowRetry?: boolean;
    maxRetries?: number;
  }
): Promise<{ success: boolean; error?: string; message?: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets Webhook غير متوفر' };
  }

  const rightWords = payload.pairs.map((p) => p.rightText.trim()).filter(Boolean).join(' | ');
  const leftWords = payload.pairs.map((p) => p.leftText.trim()).filter(Boolean).join(' | ');
  const settingsString = formatExerciseSettingsString(payload);

  const postPayload = {
    action: 'save_matching_exercise',
    sheetName: 'وصل',
    subjectName: payload.subjectName.trim(),
    subject: payload.subjectName.trim(),
    exerciseNumber: payload.exerciseNumber,
    exerciseIndex: payload.exerciseNumber,
    questionText: payload.questionText.trim(),
    rightWords: rightWords,
    leftWords: leftWords,
    settingsString: settingsString,
    settings: settingsString,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    error: res.error,
    message: res.success ? 'تم حفظ التمرين بنجاح في ورقة "وصل" بالهيكل المعتمد!' : res.error,
  };
}

/**
 * Submit student matching answer directly to sheet "answers 2"
 */
export async function submitMatchingAnswerToSheet(
  webhookUrl: string,
  payload: {
    studentId: string;
    studentName: string;
    subjectName: string;
    exerciseNumber: number;
    totalPairs: number;
    correctCount: number;
    wrongCount: number;
    percentage: number;
    totalExercisesInSubject: number;
    completedCountInSubject: number;
    overallPercentage: number;
    modeDescription?: string;
    summaryString?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets Webhook غير متوفر' };
  }

  // Format: e.g. "(5 - 4 صحيح - 1 خطأ = 80%)" or "(5 - الصحيح 5 - أخطاء المحاولات 2 = 71%)"
  const summaryString =
    payload.summaryString ||
    `(${payload.totalPairs} - الصحيح ${payload.correctCount} - الخطأ ${payload.wrongCount} = ${payload.percentage}%)`;
  
  // Format overall status: e.g. "تم إنجاز (2 من 3 تمارين) - النسبة التراكمية: 85%"
  const completionStatus = payload.completedCountInSubject >= payload.totalExercisesInSubject
    ? `مكتمل (${payload.completedCountInSubject} من ${payload.totalExercisesInSubject} تمارين) - النسبة: ${payload.overallPercentage}%`
    : `جاري الإنجاز (${payload.completedCountInSubject} من ${payload.totalExercisesInSubject} تمارين) - النسبة التراكمية: ${payload.overallPercentage}%`;

  const timestampStr = new Date().toLocaleString('ar-SA');

  // Cache locally so the student sees their matching scores immediately in StatsModal
  try {
    const cleanId = (payload.studentId || '').trim();
    const cacheKey = cleanId ? `faseeh_matching_sub_${cleanId}` : 'faseeh_matching_sub_guest';
    const raw = localStorage.getItem(cacheKey);
    const list: MatchingHistoryItem[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    const subjName = payload.subjectName.trim();
    const existingIdx = safeList.findIndex((item) => item.lessonSubject === subjName);
    const newEntry: MatchingExerciseHistoryEntry = {
      exerciseNumber: payload.exerciseNumber,
      formulaString: summaryString,
      percentage: payload.percentage,
    };

    if (existingIdx >= 0) {
      const existing = safeList[existingIdx];
      const filteredEx = (existing.exercises || []).filter(
        (ex) => ex.exerciseNumber !== payload.exerciseNumber
      );
      filteredEx.push(newEntry);
      filteredEx.sort((a, b) => a.exerciseNumber - b.exerciseNumber);
      safeList[existingIdx] = {
        ...existing,
        timestamp: timestampStr,
        completionStatus,
        exercises: filteredEx,
      };
    } else {
      safeList.unshift({
        id: `local-ans2-${Date.now()}`,
        timestamp: timestampStr,
        studentId: cleanId,
        studentName: payload.studentName,
        lessonSubject: subjName,
        completionStatus,
        exercises: [newEntry],
      });
    }
    localStorage.setItem(cacheKey, JSON.stringify(safeList));
  } catch {}

  const postPayload = {
    action: 'submit_matching_answer',
    sheetName: 'answers 2',
    studentId: payload.studentId,
    studentName: payload.studentName,
    subjectName: payload.subjectName,
    lessonSubject: payload.subjectName,
    exerciseNumber: payload.exerciseNumber,
    exerciseIndex: payload.exerciseNumber,
    resultFormula: summaryString,
    summaryString: summaryString,
    completionStatus: completionStatus,
    percentage: payload.percentage,
    timestamp: timestampStr,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    error: res.error,
  };
}

/**
 * Export and populate all matching exercises and subjects directly to sheet "وصل"
 * Exact 4-Column Sheet Specification:
 * - Col A: موضوع الدرس
 * - Ex 1 (Cols B:E): B = نص السؤال | C = الكلمات في اليمين ( | ) | D = الكلمات في اليسار ( | ) | E = إعدادات التمرين
 * - Ex 2 (Cols F:I): F = نص السؤال | G = الكلمات في اليمين ( | ) | H = الكلمات في اليسار ( | ) | I = إعدادات التمرين
 * - Ex 3 (Cols J:M)... and so on!
 */
export async function exportAllMatchingCurriculumToSheets(
  webhookUrl: string,
  subjects: MatchingLessonSubject[]
): Promise<{ success: boolean; message: string; count: number }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير متوفر', count: 0 };
  }

  const formattedSubjects = subjects.map((subj) => ({
    subjectName: subj.subjectName,
    exercises: subj.exercises.map((ex) => ({
      exerciseNumber: ex.exerciseNumber,
      questionText: ex.questionText,
      rightWords: ex.pairs.map((p) => p.rightText.trim()).filter(Boolean).join(' | '),
      leftWords: ex.pairs.map((p) => p.leftText.trim()).filter(Boolean).join(' | '),
      settingsString: formatExerciseSettingsString(ex),
    })),
  }));

  const totalExercises = subjects.reduce((sum, s) => sum + s.exercises.length, 0);

  // 1. Try single atomic bulk export action (fastest and guarantees 4-column layout)
  const bulkRes = await callGoogleSheetsPost(webhookUrl, {
    action: 'export_matching_curriculum',
    sheetName: 'وصل',
    subjects: formattedSubjects,
  });

  if (bulkRes.success) {
    return {
      success: true,
      message: `تم نقل وتصدير ${subjects.length} مواضيع و ${totalExercises} تمارين بنجاح إلى ورقة (وصل) بالهيكل الجديد المعتمد (4 أعمدة لكل تمرين)!`,
      count: totalExercises,
    };
  }

  // 2. Fallback to save_matching_exercise per exercise if script is on an older version
  let savedCount = 0;
  for (const subj of subjects) {
    for (const ex of subj.exercises) {
      await saveMatchingExerciseToSheets(webhookUrl, {
        subjectName: subj.subjectName,
        exerciseNumber: ex.exerciseNumber,
        questionText: ex.questionText,
        pairs: ex.pairs,
        inputMode: ex.inputMode,
        durationSeconds: ex.durationSeconds,
        lockOnMistake: ex.lockOnMistake,
        showMistakeFeedback: ex.showMistakeFeedback,
        allowSmartReassign: ex.allowSmartReassign,
        allowRetry: ex.allowRetry,
        maxRetries: ex.maxRetries,
      });
      savedCount++;
    }
  }

  return {
    success: true,
    message: `تم نقل وتصدير ${subjects.length} مواضيع و ${savedCount} تمارين إلى ورقة (وصل)!`,
    count: savedCount,
  };
}

export const STORAGE_KEY_DICTATION_CURRICULUM = 'faseeh_dictation_curriculum';

/**
 * Fetch dictation exercises from sheet "كلمات"
 */
export async function fetchDictationExercisesFromSheets(
  webhookUrl?: string
): Promise<{ success: boolean; subjects: DictationLessonSubject[]; error?: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    try {
      const cached = localStorage.getItem(STORAGE_KEY_DICTATION_CURRICULUM);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return { success: true, subjects: parsed };
        }
      }
    } catch {}
    return { success: true, subjects: INITIAL_DICTATION_SUBJECTS };
  }

  try {
    const cleanUrl = webhookUrl.trim();
    const targetUrl = cleanUrl.includes('?')
      ? `${cleanUrl}&action=get_dictation&_t=${Date.now()}`
      : `${cleanUrl}?action=get_dictation&_t=${Date.now()}`;

    let res: any = null;
    try {
      const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
      if (proxyRes.ok) {
        res = await proxyRes.json().catch(() => null);
      }
    } catch (proxyErr) {
      console.warn('Proxy GET dictation failed, trying direct:', proxyErr);
    }

    if (!res || !res.subjects) {
      try {
        const directRes = await fetch(targetUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (directRes.ok) {
          res = await directRes.json().catch(() => null);
        }
      } catch (directErr) {
        console.warn('Direct GET dictation failed:', directErr);
      }
    }

    if (res && res.success && Array.isArray(res.subjects) && res.subjects.length > 0) {
      const normalizedSubjects: DictationLessonSubject[] = res.subjects.map((s: any, sIdx: number) => ({
        id: s.id || `dict-subj-${sIdx + 1}`,
        subjectName: String(s.subjectName || s.subject || `الموضوع ${sIdx + 1}`).trim(),
        exercises: Array.isArray(s.exercises)
          ? s.exercises.map((ex: any, eIdx: number) => {
              const parsedSet = parseDictationSettingsString(ex.settingsString || ex.settings || '');
              return {
                id: ex.id || `dict-ex-${eIdx + 1}`,
                exerciseNumber: ex.exerciseNumber || eIdx + 1,
                questionText: String(ex.questionText || `رتب الحروف أو الكلمات ${eIdx + 1}`).trim(),
                scrambledPool: String(ex.scrambledPool || '').trim(),
                correctAnswer: String(ex.correctAnswer || '').trim(),
                settingsString: String(ex.settingsString || ex.settings || '').trim(),
                inputMode: ex.inputMode === 'voice_only' || ex.inputMode === 'both' ? ex.inputMode : parsedSet.inputMode,
                lockOnMistake: ex.lockOnMistake !== undefined ? Boolean(ex.lockOnMistake) : parsedSet.lockOnMistake,
                durationSeconds:
                  typeof ex.durationSeconds === 'number' ? ex.durationSeconds : parsedSet.durationSeconds,
                allowRetry:
                  typeof ex.maxRetries === 'number'
                    ? ex.maxRetries !== 0
                    : ex.allowRetry !== undefined
                    ? Boolean(ex.allowRetry)
                    : parsedSet.allowRetry,
                maxRetries:
                  typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
                    ? ex.maxRetries < 0
                      ? -1
                      : Math.max(0, Math.floor(ex.maxRetries))
                    : ex.allowRetry === false
                    ? 0
                    : parsedSet.maxRetries,
              };
            })
          : [],
      }));

      try {
        localStorage.setItem(STORAGE_KEY_DICTATION_CURRICULUM, JSON.stringify(normalizedSubjects));
      } catch {}
      return { success: true, subjects: normalizedSubjects };
    }
  } catch (err: any) {
    console.warn('Failed to fetch dictation exercises from sheets:', err);
  }

  try {
    const cached = localStorage.getItem(STORAGE_KEY_DICTATION_CURRICULUM);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { success: true, subjects: parsed };
      }
    }
  } catch {}

  return { success: true, subjects: INITIAL_DICTATION_SUBJECTS };
}

/**
 * Save or update a single dictation exercise in sheet "كلمات"
 */
export async function saveDictationExerciseToSheets(
  webhookUrl: string,
  payload: {
    subjectName: string;
    exerciseNumber: number;
    questionText: string;
    scrambledPool: string;
    correctAnswer: string;
    inputMode?: 'voice_only' | 'both';
    lockOnMistake?: boolean;
    durationSeconds?: number;
    allowRetry?: boolean;
    maxRetries?: number;
  }
): Promise<{ success: boolean; error?: string; message?: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets Webhook غير متوفر' };
  }

  const settingsString = formatDictationSettingsString(payload);
  const postPayload = {
    action: 'save_dictation_exercise',
    sheetName: 'كلمات',
    subjectName: payload.subjectName.trim(),
    subject: payload.subjectName.trim(),
    exerciseNumber: payload.exerciseNumber,
    exerciseIndex: payload.exerciseNumber,
    questionText: payload.questionText.trim(),
    scrambledPool: payload.scrambledPool.trim(),
    correctAnswer: payload.correctAnswer.trim(),
    settingsString,
    settings: settingsString,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    error: res.error,
    message: res.success ? 'تم حفظ التمرين بنجاح في ورقة "كلمات"!' : res.error,
  };
}

/**
 * Bulk export all dictation exercises to sheet "كلمات" (4 columns per exercise)
 */
export async function exportAllDictationCurriculumToSheets(
  webhookUrl: string,
  subjects: DictationLessonSubject[]
): Promise<{ success: boolean; message: string; count: number }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير متوفر', count: 0 };
  }

  const formattedSubjects = subjects.map((subj) => ({
    subjectName: subj.subjectName,
    exercises: subj.exercises.map((ex) => {
      const parsedFallback = parseDictationSettingsString(ex.settingsString || '');
      const normalizedEx = {
        inputMode:
          ex.inputMode === 'voice_only' || ex.inputMode === 'both'
            ? ex.inputMode
            : parsedFallback.inputMode,
        lockOnMistake:
          ex.lockOnMistake !== undefined ? Boolean(ex.lockOnMistake) : parsedFallback.lockOnMistake,
        durationSeconds:
          typeof ex.durationSeconds === 'number' && ex.durationSeconds > 0
            ? ex.durationSeconds
            : parsedFallback.durationSeconds,
        allowRetry:
          typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
            ? ex.maxRetries !== 0
            : ex.allowRetry !== undefined
            ? Boolean(ex.allowRetry)
            : parsedFallback.allowRetry,
        maxRetries:
          typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
            ? ex.maxRetries
            : ex.allowRetry === false
            ? 0
            : parsedFallback.maxRetries,
      };
      return {
        exerciseNumber: ex.exerciseNumber,
        questionText: ex.questionText,
        scrambledPool: ex.scrambledPool,
        correctAnswer: ex.correctAnswer,
        settingsString: formatDictationSettingsString(normalizedEx),
      };
    }),
  }));

  const totalExercises = subjects.reduce((sum, s) => sum + s.exercises.length, 0);

  const bulkRes = await callGoogleSheetsPost(webhookUrl, {
    action: 'export_dictation_curriculum',
    sheetName: 'كلمات',
    subjects: formattedSubjects,
  });

  if (bulkRes.success) {
    return {
      success: true,
      message: `تم تصدير ${subjects.length} مواضيع و ${totalExercises} تمارين إملاء بنجاح إلى ورقة "كلمات"!`,
      count: totalExercises,
    };
  }

  let savedCount = 0;
  for (const subj of subjects) {
    for (const ex of subj.exercises) {
      await saveDictationExerciseToSheets(webhookUrl, {
        subjectName: subj.subjectName,
        exerciseNumber: ex.exerciseNumber,
        questionText: ex.questionText,
        scrambledPool: ex.scrambledPool,
        correctAnswer: ex.correctAnswer,
        inputMode: ex.inputMode,
        lockOnMistake: ex.lockOnMistake,
        durationSeconds: ex.durationSeconds,
        allowRetry: ex.allowRetry,
        maxRetries: ex.maxRetries,
      });
      savedCount++;
    }
  }

  return {
    success: true,
    message: `تم تصدير ${subjects.length} مواضيع و ${savedCount} تمارين إملاء إلى ورقة "كلمات"!`,
    count: savedCount,
  };
}

/**
 * Submit student dictation answer to sheet "answers 3" + local cache
 */
export async function submitDictationAnswerToSheet(
  webhookUrl: string,
  payload: {
    studentId: string;
    studentName: string;
    subjectName: string;
    exerciseNumber: number;
    wrongAttempts: number;
    percentage: number;
    totalExercisesInSubject: number;
    completedCountInSubject: number;
    overallPercentage: number;
    summaryString?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  const summaryString =
    payload.summaryString ||
    (payload.wrongAttempts > 0
      ? `(صحيح - أخطاء التحقق ${payload.wrongAttempts} = ${payload.percentage}%)`
      : `(صحيح من أول محاولة = ${payload.percentage}%)`);

  const completionStatus =
    payload.completedCountInSubject >= payload.totalExercisesInSubject
      ? `مكتمل (${payload.completedCountInSubject} من ${payload.totalExercisesInSubject} تمارين) - النسبة: ${payload.overallPercentage}%`
      : `جاري الإنجاز (${payload.completedCountInSubject} من ${payload.totalExercisesInSubject} تمارين) - النسبة التراكمية: ${payload.overallPercentage}%`;

  const timestampStr = new Date().toLocaleString('ar-SA');

  try {
    const cleanId = (payload.studentId || '').trim();
    const cacheKey = cleanId ? `faseeh_dictation_sub_${cleanId}` : 'faseeh_dictation_sub_guest';
    const raw = localStorage.getItem(cacheKey);
    const list: DictationHistoryItem[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    const subjName = payload.subjectName.trim();
    const existingIdx = safeList.findIndex((item) => item.lessonSubject === subjName);
    const newEntry: DictationExerciseHistoryEntry = {
      exerciseNumber: payload.exerciseNumber,
      formulaString: summaryString,
      percentage: payload.percentage,
    };

    if (existingIdx >= 0) {
      const existing = safeList[existingIdx];
      const filteredEx = (existing.exercises || []).filter(
        (ex) => ex.exerciseNumber !== payload.exerciseNumber
      );
      filteredEx.push(newEntry);
      filteredEx.sort((a, b) => a.exerciseNumber - b.exerciseNumber);
      safeList[existingIdx] = {
        ...existing,
        timestamp: timestampStr,
        completionStatus,
        exercises: filteredEx,
      };
    } else {
      safeList.unshift({
        id: `local-ans3-${Date.now()}`,
        timestamp: timestampStr,
        studentId: cleanId,
        studentName: payload.studentName,
        lessonSubject: subjName,
        completionStatus,
        exercises: [newEntry],
      });
    }
    localStorage.setItem(cacheKey, JSON.stringify(safeList));
  } catch {}

  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets Webhook غير متوفر' };
  }

  const postPayload = {
    action: 'submit_dictation_answer',
    sheetName: 'answers 3',
    studentId: payload.studentId,
    studentName: payload.studentName,
    subjectName: payload.subjectName,
    lessonSubject: payload.subjectName,
    exerciseNumber: payload.exerciseNumber,
    exerciseIndex: payload.exerciseNumber,
    resultFormula: summaryString,
    summaryString,
    completionStatus,
    percentage: payload.percentage,
    timestamp: timestampStr,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    error: res.error,
  };
}

/**
 * Fetch student dictation history from sheet "answers 3" and merge with local cache
 */
export async function fetchStudentDictationHistory(
  webhookUrl: string,
  studentId: string,
  studentName: string
): Promise<DictationHistoryItem[]> {
  const cleanId = (studentId || '').trim();
  const cleanName = (studentName || '').trim();
  const mergedMap = new Map<string, DictationHistoryItem>();

  if (webhookUrl && webhookUrl.trim().startsWith('http') && (cleanId || cleanName)) {
    try {
      const cleanUrl = webhookUrl.trim();
      const separator = cleanUrl.includes('?') ? '&' : '?';
      const targetUrl = `${cleanUrl}${separator}action=get_student_dictation_history&studentId=${encodeURIComponent(
        cleanId
      )}&studentName=${encodeURIComponent(cleanName)}&_t=${Date.now()}`;

      let data: any = null;
      try {
        const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
        if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
      } catch {}

      if (!data || !Array.isArray(data.dictationHistory)) {
        try {
          const directRes = await fetch(targetUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (directRes.ok) data = await directRes.json().catch(() => null);
        } catch {}
      }

      if (data && Array.isArray(data.dictationHistory)) {
        for (const item of data.dictationHistory) {
          const subj = String(item.lessonSubject || item.subjectName || '').trim();
          if (!subj) continue;
          const exercises: DictationExerciseHistoryEntry[] = Array.isArray(item.exercises)
            ? item.exercises
                .map((ex: any) => {
                  const formulaStr = String(ex.formulaString || '').trim();
                  return {
                    exerciseNumber: Number(ex.exerciseNumber) || 1,
                    formulaString: formulaStr,
                    percentage: extractPercentageFromMatchingText(formulaStr, ex.percentage),
                  };
                })
                .sort(
                  (a: DictationExerciseHistoryEntry, b: DictationExerciseHistoryEntry) =>
                    a.exerciseNumber - b.exerciseNumber
                )
            : [];
          mergedMap.set(subj, {
            id: item.id || `ans3-${subj}`,
            timestamp: String(item.timestamp || '').trim(),
            studentId: String(item.studentId || cleanId).trim(),
            studentName: String(item.studentName || cleanName).trim(),
            lessonSubject: subj,
            completionStatus: String(item.completionStatus || '').trim(),
            exercises,
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching student dictation history from Google Sheets:', e);
    }
  }

  try {
    const cacheKey = cleanId ? `faseeh_dictation_sub_${cleanId}` : 'faseeh_dictation_sub_guest';
    const rawCache = localStorage.getItem(cacheKey);
    if (rawCache) {
      const localItems: DictationHistoryItem[] = JSON.parse(rawCache);
      if (Array.isArray(localItems)) {
        for (const localItem of localItems) {
          const subj = (localItem.lessonSubject || '').trim();
          if (!subj) continue;
          const normalizedLocalExercises = (localItem.exercises || []).map((ex) => ({
            ...ex,
            percentage: extractPercentageFromMatchingText(ex.formulaString, ex.percentage),
          }));
          const existing = mergedMap.get(subj);
          if (!existing) {
            mergedMap.set(subj, {
              ...localItem,
              exercises: normalizedLocalExercises,
            });
          } else {
            const exMap = new Map<number, DictationExerciseHistoryEntry>();
            for (const ex of existing.exercises) exMap.set(ex.exerciseNumber, ex);
            for (const ex of normalizedLocalExercises) {
              if (!exMap.has(ex.exerciseNumber)) {
                exMap.set(ex.exerciseNumber, ex);
              }
            }
            existing.exercises = Array.from(exMap.values()).sort(
              (a, b) => a.exerciseNumber - b.exerciseNumber
            );
            if (!existing.completionStatus && localItem.completionStatus) {
              existing.completionStatus = localItem.completionStatus;
            }
          }
        }
      }
    }
  } catch {}

  return Array.from(mergedMap.values());
}

export const STORAGE_KEY_CATCH_CURRICULUM = 'faseeh_catch_curriculum_v1';

/**
 * Fetch Catch & Connect exercises from sheet "صيد" (Col A: موضوع الدرس, 4 cols per exercise)
 */
export async function fetchCatchExercisesFromSheets(webhookUrl: string): Promise<{
  success: boolean;
  subjects: CatchLessonSubject[];
  error?: string;
}> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    try {
      const cached = localStorage.getItem(STORAGE_KEY_CATCH_CURRICULUM);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return { success: true, subjects: parsed };
        }
      }
    } catch {}
    return { success: true, subjects: INITIAL_CATCH_SUBJECTS };
  }

  try {
    const cleanUrl = webhookUrl.trim();
    const targetUrl = cleanUrl.includes('?')
      ? `${cleanUrl}&action=get_catch&_t=${Date.now()}`
      : `${cleanUrl}?action=get_catch&_t=${Date.now()}`;

    let res: any = null;
    try {
      const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
      if (proxyRes.ok) {
        res = await proxyRes.json().catch(() => null);
      }
    } catch (proxyErr) {
      console.warn('Proxy GET catch failed, trying direct:', proxyErr);
    }

    if (!res || !res.subjects) {
      try {
        const directRes = await fetch(targetUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (directRes.ok) {
          res = await directRes.json().catch(() => null);
        }
      } catch (directErr) {
        console.warn('Direct GET catch failed:', directErr);
      }
    }

    if (res && res.success && Array.isArray(res.subjects) && res.subjects.length > 0) {
      const normalizedSubjects: CatchLessonSubject[] = res.subjects.map((s: any, sIdx: number) => ({
        id: s.id || `catch-subj-${sIdx + 1}`,
        subjectName: String(s.subjectName || s.subject || `الموضوع ${sIdx + 1}`).trim(),
        exercises: Array.isArray(s.exercises)
          ? s.exercises.map((ex: any, eIdx: number) => {
              const parsedSet = parseCatchSettingsString(ex.settingsString || ex.settings || '');
              return {
                id: ex.id || `catch-ex-${eIdx + 1}`,
                exerciseNumber: ex.exerciseNumber || eIdx + 1,
                questionText: String(ex.questionText || `اصطد الحروف الصحيحة ${eIdx + 1}`).trim(),
                scrambledPool: String(ex.scrambledPool || '').trim(),
                correctAnswer: String(ex.correctAnswer || '').trim(),
                settingsString: String(ex.settingsString || ex.settings || '').trim(),
                lockOnMistake:
                  ex.lockOnMistake !== undefined ? Boolean(ex.lockOnMistake) : parsedSet.lockOnMistake,
                allowRetry:
                  typeof ex.maxRetries === 'number'
                    ? ex.maxRetries !== 0
                    : ex.allowRetry !== undefined
                    ? Boolean(ex.allowRetry)
                    : parsedSet.allowRetry,
                maxRetries:
                  typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
                    ? ex.maxRetries < 0
                      ? -1
                      : Math.max(0, Math.floor(ex.maxRetries))
                    : ex.allowRetry === false
                    ? 0
                    : parsedSet.maxRetries,
              };
            })
          : [],
      }));

      try {
        localStorage.setItem(STORAGE_KEY_CATCH_CURRICULUM, JSON.stringify(normalizedSubjects));
      } catch {}
      return { success: true, subjects: normalizedSubjects };
    }
  } catch (err: any) {
    console.warn('Failed to fetch catch exercises from sheets:', err);
  }

  try {
    const cached = localStorage.getItem(STORAGE_KEY_CATCH_CURRICULUM);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { success: true, subjects: parsed };
      }
    }
  } catch {}

  return { success: true, subjects: INITIAL_CATCH_SUBJECTS };
}

/**
 * Save or update a single Catch exercise in sheet "صيد"
 */
export async function saveCatchExerciseToSheets(
  webhookUrl: string,
  payload: {
    subjectName: string;
    exerciseNumber: number;
    questionText: string;
    scrambledPool: string;
    correctAnswer: string;
    lockOnMistake?: boolean;
    allowRetry?: boolean;
    maxRetries?: number;
  }
): Promise<{ success: boolean; error?: string; message?: string }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets Webhook غير متوفر' };
  }

  const settingsString = formatCatchSettingsString(payload);
  const postPayload = {
    action: 'save_catch_exercise',
    sheetName: 'صيد',
    subjectName: payload.subjectName.trim(),
    subject: payload.subjectName.trim(),
    exerciseNumber: payload.exerciseNumber,
    exerciseIndex: payload.exerciseNumber,
    questionText: payload.questionText.trim(),
    scrambledPool: payload.scrambledPool.trim(),
    correctAnswer: payload.correctAnswer.trim(),
    settingsString,
    settings: settingsString,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    error: res.error,
    message: res.success ? 'تم حفظ التمرين بنجاح في ورقة "صيد"!' : res.error,
  };
}

/**
 * Bulk export all Catch exercises to sheet "صيد" (4 columns per exercise)
 */
export async function exportAllCatchCurriculumToSheets(
  webhookUrl: string,
  subjects: CatchLessonSubject[]
): Promise<{ success: boolean; message: string; count: number }> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, message: 'رابط Google Sheets Webhook غير متوفر', count: 0 };
  }

  const formattedSubjects = subjects.map((subj) => ({
    subjectName: subj.subjectName,
    exercises: subj.exercises.map((ex) => {
      const parsedFallback = parseCatchSettingsString(ex.settingsString || '');
      const normalizedEx = {
        lockOnMistake:
          ex.lockOnMistake !== undefined ? Boolean(ex.lockOnMistake) : parsedFallback.lockOnMistake,
        allowRetry:
          typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
            ? ex.maxRetries !== 0
            : ex.allowRetry !== undefined
            ? Boolean(ex.allowRetry)
            : parsedFallback.allowRetry,
        maxRetries:
          typeof ex.maxRetries === 'number' && !isNaN(ex.maxRetries)
            ? ex.maxRetries
            : ex.allowRetry === false
            ? 0
            : parsedFallback.maxRetries,
      };
      return {
        exerciseNumber: ex.exerciseNumber,
        questionText: ex.questionText,
        scrambledPool: ex.scrambledPool,
        correctAnswer: ex.correctAnswer,
        settingsString: formatCatchSettingsString(normalizedEx),
      };
    }),
  }));

  const totalExercises = subjects.reduce((sum, s) => sum + s.exercises.length, 0);

  const bulkRes = await callGoogleSheetsPost(webhookUrl, {
    action: 'export_catch_curriculum',
    sheetName: 'صيد',
    subjects: formattedSubjects,
  });

  if (bulkRes.success) {
    return {
      success: true,
      message: `تم تصدير ${subjects.length} مواضيع و ${totalExercises} تمارين صيد بنجاح إلى ورقة "صيد"!`,
      count: totalExercises,
    };
  }

  let savedCount = 0;
  for (const subj of subjects) {
    for (const ex of subj.exercises) {
      await saveCatchExerciseToSheets(webhookUrl, {
        subjectName: subj.subjectName,
        exerciseNumber: ex.exerciseNumber,
        questionText: ex.questionText,
        scrambledPool: ex.scrambledPool,
        correctAnswer: ex.correctAnswer,
        lockOnMistake: ex.lockOnMistake,
        allowRetry: ex.allowRetry,
        maxRetries: ex.maxRetries,
      });
      savedCount++;
    }
  }

  return {
    success: true,
    message: `تم تصدير ${subjects.length} مواضيع و ${savedCount} تمارين صيد إلى ورقة "صيد"!`,
    count: savedCount,
  };
}

/**
 * Submit student Catch answer to sheet "اجابات صيد" + local cache
 */
export async function submitCatchAnswerToSheet(
  webhookUrl: string,
  payload: {
    studentId: string;
    studentName: string;
    subjectName: string;
    exerciseNumber: number;
    wrongAttempts: number;
    percentage: number;
    totalExercisesInSubject: number;
    completedCountInSubject: number;
    overallPercentage: number;
    summaryString?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  const summaryString =
    payload.summaryString ||
    (payload.wrongAttempts > 0
      ? `(صحيح - أخطاء التحقق ${payload.wrongAttempts} = ${payload.percentage}%)`
      : `(صحيح من أول محاولة = ${payload.percentage}%)`);

  const completionStatus =
    payload.completedCountInSubject >= payload.totalExercisesInSubject
      ? `مكتمل (${payload.completedCountInSubject} من ${payload.totalExercisesInSubject} تمارين) - النسبة: ${payload.overallPercentage}%`
      : `جاري الإنجاز (${payload.completedCountInSubject} من ${payload.totalExercisesInSubject} تمارين) - النسبة التراكمية: ${payload.overallPercentage}%`;

  const timestampStr = new Date().toLocaleString('ar-SA');

  try {
    const cleanId = (payload.studentId || '').trim();
    const cacheKey = cleanId ? `faseeh_catch_sub_${cleanId}` : 'faseeh_catch_sub_guest';
    const raw = localStorage.getItem(cacheKey);
    const list: CatchHistoryItem[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    const subjName = payload.subjectName.trim();
    const existingIdx = safeList.findIndex((item) => item.lessonSubject === subjName);
    const newEntry: CatchExerciseHistoryEntry = {
      exerciseNumber: payload.exerciseNumber,
      formulaString: summaryString,
      percentage: payload.percentage,
    };

    if (existingIdx >= 0) {
      const existing = safeList[existingIdx];
      const filteredEx = (existing.exercises || []).filter(
        (ex) => ex.exerciseNumber !== payload.exerciseNumber
      );
      filteredEx.push(newEntry);
      filteredEx.sort((a, b) => a.exerciseNumber - b.exerciseNumber);
      safeList[existingIdx] = {
        ...existing,
        timestamp: timestampStr,
        completionStatus,
        exercises: filteredEx,
      };
    } else {
      safeList.unshift({
        id: `local-catch-${Date.now()}`,
        timestamp: timestampStr,
        studentId: cleanId,
        studentName: payload.studentName,
        lessonSubject: subjName,
        completionStatus,
        exercises: [newEntry],
      });
    }
    localStorage.setItem(cacheKey, JSON.stringify(safeList));
  } catch {}

  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets Webhook غير متوفر' };
  }

  const postPayload = {
    action: 'submit_catch_answer',
    sheetName: 'اجابات صيد',
    studentId: payload.studentId,
    studentName: payload.studentName,
    subjectName: payload.subjectName,
    lessonSubject: payload.subjectName,
    exerciseNumber: payload.exerciseNumber,
    exerciseIndex: payload.exerciseNumber,
    resultFormula: summaryString,
    summaryString,
    completionStatus,
    percentage: payload.percentage,
    timestamp: timestampStr,
  };

  const res = await callGoogleSheetsPost(webhookUrl, postPayload);
  return {
    success: res.success,
    error: res.error,
  };
}

/**
 * Fetch student Catch history from sheet "اجابات صيد" and merge with local cache
 */
export async function fetchStudentCatchHistory(
  webhookUrl: string,
  studentId: string,
  studentName: string
): Promise<CatchHistoryItem[]> {
  const cleanId = (studentId || '').trim();
  const cleanName = (studentName || '').trim();
  const mergedMap = new Map<string, CatchHistoryItem>();

  if (webhookUrl && webhookUrl.trim().startsWith('http') && (cleanId || cleanName)) {
    try {
      const cleanUrl = webhookUrl.trim();
      const separator = cleanUrl.includes('?') ? '&' : '?';
      const targetUrl = `${cleanUrl}${separator}action=get_student_catch_history&studentId=${encodeURIComponent(
        cleanId
      )}&studentName=${encodeURIComponent(cleanName)}&_t=${Date.now()}`;

      let data: any = null;
      try {
        const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
        if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
      } catch {}

      if (!data || !Array.isArray(data.catchHistory)) {
        try {
          const directRes = await fetch(targetUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (directRes.ok) data = await directRes.json().catch(() => null);
        } catch {}
      }

      if (data && Array.isArray(data.catchHistory)) {
        for (const item of data.catchHistory) {
          const subj = String(item.lessonSubject || item.subjectName || '').trim();
          if (!subj) continue;
          const exercises: CatchExerciseHistoryEntry[] = Array.isArray(item.exercises)
            ? item.exercises
                .map((ex: any) => {
                  const formulaStr = String(ex.formulaString || '').trim();
                  return {
                    exerciseNumber: Number(ex.exerciseNumber) || 1,
                    formulaString: formulaStr,
                    percentage: extractPercentageFromMatchingText(formulaStr, ex.percentage),
                  };
                })
                .sort(
                  (a: CatchExerciseHistoryEntry, b: CatchExerciseHistoryEntry) =>
                    a.exerciseNumber - b.exerciseNumber
                )
            : [];
          mergedMap.set(subj, {
            id: item.id || `catch-ans-${subj}`,
            timestamp: String(item.timestamp || '').trim(),
            studentId: String(item.studentId || cleanId).trim(),
            studentName: String(item.studentName || cleanName).trim(),
            lessonSubject: subj,
            completionStatus: String(item.completionStatus || '').trim(),
            exercises,
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching student catch history from Google Sheets:', e);
    }
  }

  try {
    const cacheKey = cleanId ? `faseeh_catch_sub_${cleanId}` : 'faseeh_catch_sub_guest';
    const rawCache = localStorage.getItem(cacheKey);
    if (rawCache) {
      const localItems: CatchHistoryItem[] = JSON.parse(rawCache);
      if (Array.isArray(localItems)) {
        for (const localItem of localItems) {
          const subj = (localItem.lessonSubject || '').trim();
          if (!subj) continue;
          const normalizedLocalExercises = (localItem.exercises || []).map((ex) => ({
            ...ex,
            percentage: extractPercentageFromMatchingText(ex.formulaString, ex.percentage),
          }));
          const existing = mergedMap.get(subj);
          if (!existing) {
            mergedMap.set(subj, {
              ...localItem,
              exercises: normalizedLocalExercises,
            });
          } else {
            const exMap = new Map<number, CatchExerciseHistoryEntry>();
            for (const ex of existing.exercises) exMap.set(ex.exerciseNumber, ex);
            for (const ex of normalizedLocalExercises) {
              if (!exMap.has(ex.exerciseNumber)) {
                exMap.set(ex.exerciseNumber, ex);
              }
            }
            existing.exercises = Array.from(exMap.values()).sort(
              (a, b) => a.exerciseNumber - b.exerciseNumber
            );
            if (!existing.completionStatus && localItem.completionStatus) {
              existing.completionStatus = localItem.completionStatus;
            }
          }
        }
      }
    }
  } catch {}

  return Array.from(mergedMap.values());
}

/**
 * Fetch Catch-specific AR Rewards from sheet "مكافآت صيد AR"
 */
export async function fetchCatchARRewardsFromSheet(webhookUrl: string): Promise<{
  success: boolean;
  rewards: ARRewardTier[];
  introReward: ARRewardTier | null;
  needsScriptUpdate?: boolean;
  error?: string;
}> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return {
      success: false,
      rewards: getDefaultARRewards(),
      introReward: getDefaultCatchARIntroReward(),
      error: 'رابط Google Sheets غير متوفر',
    };
  }

  try {
    const cleanUrl = webhookUrl.trim();
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const targetUrl = `${cleanUrl}${sep}action=get_catch_ar_rewards&_t=${Date.now()}`;

    let res: any = null;
    try {
      const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
      if (proxyRes.ok) res = await proxyRes.json().catch(() => null);
    } catch {}

    if (!res) {
      try {
        const directRes = await fetch(targetUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (directRes.ok) res = await directRes.json().catch(() => null);
      } catch {}
    }

    if (res && Array.isArray(res.rewards)) {
      const { intro, tiers } = splitARRewardsPayload(res.rewards);
      return {
        success: true,
        rewards: tiers,
        introReward: intro,
      };
    }

    if (res && Array.isArray(res.curriculum)) {
      return {
        success: false,
        rewards: [],
        introReward: null,
        needsScriptUpdate: true,
        error: 'كود Apps Script يحتاج تحديث لإضافة دعم ورقة مكافآت صيد AR',
      };
    }
  } catch (err: any) {
    return {
      success: false,
      rewards: [],
      introReward: null,
      error: err?.message || 'تعذر جلب مكافآت صيد AR',
    };
  }

  return {
    success: false,
    rewards: [],
    introReward: null,
    error: 'تعذر جلب مكافآت صيد AR',
  };
}

/**
 * Save Catch-specific AR Rewards to sheet "مكافآت صيد AR"
 */
export async function saveCatchARRewardsToSheet(
  webhookUrl: string,
  rewards: ARRewardTier[],
  introReward?: ARRewardTier | null
): Promise<{
  success: boolean;
  rewards?: ARRewardTier[];
  introReward?: ARRewardTier | null;
  needsScriptUpdate?: boolean;
  error?: string;
}> {
  if (!webhookUrl || !webhookUrl.trim().startsWith('http')) {
    return { success: false, error: 'رابط Google Sheets غير متوفر' };
  }

  const allItems: ARRewardTier[] = [
    ...(introReward ? [{ ...introReward, id: AR_INTRO_ID, minScore: 0, maxScore: 0 }] : []),
    ...rewards.filter((r) => r.id !== AR_INTRO_ID),
  ];

  const postRes = await callGoogleSheetsPost(webhookUrl, {
    action: 'save_catch_ar_rewards',
    sheetName: 'مكافآت صيد AR',
    rewards: allItems.map((r) => ({
      ...r,
      imageUrl: r.presetId ? '' : r.imageUrl,
    })),
  });

  if (postRes.success && postRes.data && Array.isArray(postRes.data.rewards)) {
    const { intro, tiers } = splitARRewardsPayload(postRes.data.rewards);
    return {
      success: true,
      rewards: tiers,
      introReward: intro,
    };
  }

  if (postRes.success && postRes.data && postRes.data.status !== 'success' && postRes.data.success === undefined) {
    return {
      success: false,
      needsScriptUpdate: true,
      error: 'كود Apps Script يحتاج تحديث لحفظ ورقة مكافآت صيد AR',
    };
  }

  return {
    success: postRes.success,
    error: postRes.error,
  };
}

/**
 * Save a completed writing exercise entry to local storage cache so completed lessons hide immediately
 */
export function saveLocalWritingSubmission(
  studentId: string,
  studentName: string,
  topic: string,
  entry: WritingExerciseHistoryEntry,
  completionStatus?: string
): WritingHistoryItem[] {
  const cleanId = (studentId || '').trim();
  const cleanTopic = (topic || '').trim();
  const cacheKey = cleanId ? `faseeh_writing_sub_${cleanId}` : 'faseeh_writing_sub_guest';
  let list: WritingHistoryItem[] = [];
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {}

  const ts = new Date().toLocaleString('ar-SA');
  const idx = list.findIndex((item) => (item.topic || '').trim() === cleanTopic);
  if (idx >= 0) {
    const existing = list[idx];
    const filtered = (existing.exercises || []).filter(
      (ex) => !(ex.slotIndex === entry.slotIndex && (ex.title || '').trim() === (entry.title || '').trim())
    );
    filtered.push(entry);
    filtered.sort((a, b) => a.slotIndex - b.slotIndex);
    list[idx] = {
      ...existing,
      timestamp: ts,
      completionStatus: completionStatus || existing.completionStatus,
      exercises: filtered,
    };
  } else {
    list.unshift({
      id: `local-ans4-${Date.now()}`,
      timestamp: ts,
      studentId: cleanId,
      studentName: (studentName || '').trim(),
      topic: cleanTopic,
      completionStatus: completionStatus || '',
      exercises: [entry],
    });
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify(list));
  } catch {}
  return list;
}

/**
 * Fetch student writing history from sheet "answers 4" and merge with local cache
 */
export async function fetchStudentWritingHistory(
  webhookUrl: string,
  studentId: string,
  studentName: string
): Promise<WritingHistoryItem[]> {
  const cleanId = (studentId || '').trim();
  const cleanName = (studentName || '').trim();
  const mergedMap = new Map<string, WritingHistoryItem>();

  if (webhookUrl && webhookUrl.trim().startsWith('http') && (cleanId || cleanName)) {
    try {
      const cleanUrl = webhookUrl.trim();
      const separator = cleanUrl.includes('?') ? '&' : '?';
      const targetUrl = `${cleanUrl}${separator}action=get_student_writing_history&studentId=${encodeURIComponent(
        cleanId
      )}&studentName=${encodeURIComponent(cleanName)}&_t=${Date.now()}`;

      let data: any = null;
      try {
        const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
        if (proxyRes.ok) data = await proxyRes.json().catch(() => null);
      } catch {}

      if (!data || !Array.isArray(data.writingHistory)) {
        try {
          const directRes = await fetch(targetUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (directRes.ok) data = await directRes.json().catch(() => null);
        } catch {}
      }

      if (data && Array.isArray(data.writingHistory)) {
        for (const item of data.writingHistory) {
          const topic = String(item.topic || '').trim();
          if (!topic) continue;
          const exercises: WritingExerciseHistoryEntry[] = Array.isArray(item.exercises)
            ? item.exercises
                .map((ex: any) => ({
                  slotIndex: Number(ex.slotIndex) || 1,
                  category: String(ex.category || 'حروف').trim(),
                  title: String(ex.title || '').trim(),
                  imageUrl: String(ex.imageUrl || '').trim(),
                  score: extractPercentageFromMatchingText(String(ex.score || ''), Number(ex.score)),
                  details: String(ex.details || '').trim(),
                }))
                .sort((a: WritingExerciseHistoryEntry, b: WritingExerciseHistoryEntry) => a.slotIndex - b.slotIndex)
            : [];
          mergedMap.set(topic, {
            id: item.id || `ans4-${topic}`,
            timestamp: String(item.timestamp || '').trim(),
            studentId: String(item.studentId || cleanId).trim(),
            studentName: String(item.studentName || cleanName).trim(),
            topic,
            completionStatus: String(item.completionStatus || '').trim(),
            exercises,
          });
        }
      }
    } catch (e) {
      console.warn('Error fetching student writing history from Google Sheets:', e);
    }
  }

  try {
    const cacheKey = cleanId ? `faseeh_writing_sub_${cleanId}` : 'faseeh_writing_sub_guest';
    const rawCache = localStorage.getItem(cacheKey);
    if (rawCache) {
      const localItems: WritingHistoryItem[] = JSON.parse(rawCache);
      if (Array.isArray(localItems)) {
        for (const localItem of localItems) {
          const topic = (localItem.topic || '').trim();
          if (!topic) continue;
          const existing = mergedMap.get(topic);
          if (!existing) {
            mergedMap.set(topic, localItem);
          } else {
            const seen = new Set(
              existing.exercises.map((ex) => `${ex.slotIndex}::${(ex.title || '').trim()}`)
            );
            for (const ex of localItem.exercises || []) {
              const k = `${ex.slotIndex}::${(ex.title || '').trim()}`;
              if (!seen.has(k)) {
                existing.exercises.push(ex);
                seen.add(k);
              }
            }
            existing.exercises.sort((a, b) => a.slotIndex - b.slotIndex);
            if (!existing.completionStatus && localItem.completionStatus) {
              existing.completionStatus = localItem.completionStatus;
            }
          }
        }
      }
    }
  } catch {}

  return Array.from(mergedMap.values());
}

/**
 * Complete Google Apps Script Template Code
 * Supports:
 * - Sheet "الدروس" with horizontal lessons:
 *   - Col A: موضوع الدرس
 *   - Col B:I: النص الأول (8 أعمدة: الفئة | الصورة | الصوت | القراءة الآلية | نص الدرس | المعنى | المخرج | التكرار)
 *   - Col J:Q: النص الثاني (8 أعمدة)
 *   - Col R:Y: النص الثالث (8 أعمدة)
 *   - Col Z:AG: النص الرابع (8 أعمدة)... وهكذا بلا حدود!
 * - Sheet "answers 1" with horizontal student responses:
 *   - Col A: وقت الارسال
 *   - Col B: ID المشترك
 *   - Col C: اسم المشترك
 *   - Col D: موضوع الدرس
 *   - Col E: محجوز
 *   - Col F:J: الإجابة الأولى (الكلمة المستهدفة | النص المنطوق | رابط ملف الصوت | الدرجة % | التقدير)
 *   - Col K:O: الإجابة الثانية (5 أعمدة في نفس الصف)
 *   - Col P:T: الإجابة الثالثة... وهكذا!
 * - Sheet "ID registrants" for student IDs and names
 * - Automatic saving of recorded audio directly into user's Google Drive folder
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * كود Google Apps Script المتكامل لمنصة (فصيح)
 * ----------------------------------------------------
 * هيكل ورقة "الدروس" المعتمد:
 * العامود A: موضوع الدرس
 * النص الأول (B:I):
 *   B: الفئة | C: الصورة | D: الصوت | E: قراءة آلية | F: نص الدرس | G: المعنى | H: المخرج | I: التكرار
 * النص الثاني (J:Q):
 *   J: الفئة | K: الصورة | L: الصوت | M: قراءة آلية | N: نص الدرس | O: المعنى | P: المخرج | Q: التكرار
 * النص الثالث (R:Y):
 *   R: الفئة | S: الصورة | T: الصوت | U: قراءة آلية | V: نص الدرس | W: المعنى | X: المخرج | Y: التكرار
 * النص الرابع (Z:AG)... وهكذا لكل تمرين 8 أعمدة في نفس صف الدرس!
 *
 * يتم حفظ الأصوات تلقائياً داخل مجلد (فصيح_أصوات_الدروس) في Google Drive الخاص بك!
 */

/**
 * -----------------------------------------------------------------------
 * خطوة تفويض الصلاحيات (Authorization) - لمرة واحدة فقط:
 * إذا ظهر لك أي تنبيه يخص صلاحيات Google Drive أو Sheets:
 * 1. افتح محرر السكربت من الشيت: Extensions -> Apps Script
 * 2. اختر دالة authorizePermissions من القائمة المنسدلة بالأعلى
 * 3. اضغط على زر "تشغيل / Run"
 * 4. ستفتح نافذة جوجل لمنح الإذن لـ Google Drive والشيت والاتصال الخارجي (UrlFetchApp / تيليغرام): اضغط Review Permissions ثم اضغط Allow.
 * 5. اضغط على Deploy -> Manage Deployments -> أيقونة القلم (Edit) -> اختر New Version -> ثم اضغط Deploy.
 * -----------------------------------------------------------------------
 */
function authorizePermissions() {
  var root = DriveApp.getRootFolder();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  // إنشاء مجلد تجريبي ومسحه للتأكد من تفويض صلاحيات الإنشاء والكتابة الكاملة
  var testFolder = DriveApp.createFolder("فصيح_أصوات_الدروس");
  var testFile = testFolder.createFile("test_auth.txt", "OK");
  testFile.setTrashed(true);
  // تفويض الاتصال الخارجي لإرسال إشعارات بوت تيليغرام
  var tgPing = UrlFetchApp.fetch("https://api.telegram.org", { muteHttpExceptions: true });
  // تفويض إرسال البريد الإلكتروني عبر MailApp بدون try/catch لكي تفتح نافذة موافقة Google صراحةً لصلاحية script.send_mail
  var mailQuota = MailApp.getRemainingDailyQuota();
  Logger.log("تم تفويض Google Drive بنجاح: " + root.getName());
  Logger.log("تم تفويض Google Sheets بنجاح: " + ss.getName());
  Logger.log("تم تفويض الاتصال الخارجي (UrlFetchApp / تيليغرام) بنجاح: HTTP " + tgPing.getResponseCode());
  if (mailQuota > 0) {
    Logger.log("تم تفويض البريد الإلكتروني (MailApp) بنجاح — الحصة المتبقية اليوم: " + mailQuota);
  } else {
    Logger.log("تحذير: صلاحية MailApp مفعّلة ولكن الحصة المتبقية اليوم تساوي 0 (قد يكون حساباً جديداً أو تم استهلاك الحصة اليومية).");
  }
}

/**
 * شغّل هذه الدالة مرة واحدة من محرر Apps Script لمنح صلاحية إرسال البريد وإرسال رسالة اختبارية لبريدك.
 */
function authorizeAndTestEmailGS() {
  var ownerEmail = "";
  try {
    ownerEmail = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || "";
  } catch (e) {}
  var quota = MailApp.getRemainingDailyQuota();
  if (ownerEmail) {
    MailApp.sendEmail({
      to: ownerEmail,
      name: "اختبار البريد الإلكتروني - المنصة التعليمية",
      subject: "اختبار صلاحية إرسال البريد بنجاح",
      body: "تم تفويض صلاحية MailApp بنجاح. الرصيد اليومي المتبقي: " + quota + " رسالة."
    });
    Logger.log("تم إرسال بريد اختباري بنجاح إلى: " + ownerEmail + " | المتبقي اليوم: " + quota);
  } else {
    Logger.log("تم تفويض MailApp بنجاح. الرصيد اليومي المتبقي: " + quota);
  }
}

function diagnoseEmailStatusGS() {
  var effectiveUserEmail = "";
  var activeUserEmail = "";
  try { effectiveUserEmail = String(Session.getEffectiveUser().getEmail() || "").trim(); } catch (e) {}
  try { activeUserEmail = String(Session.getActiveUser().getEmail() || "").trim(); } catch (e) {}

  var mailAuthorized = false;
  var remainingQuota = 0;
  var diagnosisCode = "UNKNOWN";
  var rawError = "";

  try {
    remainingQuota = MailApp.getRemainingDailyQuota();
    mailAuthorized = true;
    diagnosisCode = remainingQuota > 0 ? "OK" : "QUOTA_ZERO";
  } catch (err) {
    rawError = String(err && err.message ? err.message : err || "Unknown MailApp error");
    mailAuthorized = false;
    if (rawError.indexOf("send_mail") !== -1 || rawError.indexOf("permission") !== -1 || rawError.indexOf("إذن") !== -1) {
      diagnosisCode = "AUTH_REQUIRED";
    } else {
      diagnosisCode = "MAIL_ERROR";
    }
  }

  return {
    success: true,
    emailDiagHandled: true,
    scriptVersion: "email_diag_v2_classroom_v1",
    mailAuthorized: mailAuthorized,
    remainingQuota: remainingQuota,
    diagnosisCode: diagnosisCode,
    rawError: rawError,
    effectiveUserEmail: effectiveUserEmail,
    activeUserEmail: activeUserEmail,
    scriptTimezone: Session.getScriptTimeZone() || ""
  };
}

/**
 * شغّل هذه الدالة مرة واحدة لتفعيل المؤقت التلقائي كل 5 دقائق لإرسال تذكيرات الحصص وتسجيل الغياب تلقائياً.
 */
function setupAttendanceTriggersGS() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "runScheduledAttendanceChecksGS") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("runScheduledAttendanceChecksGS")
    .timeBased()
    .everyMinutes(5)
    .create();
  Logger.log("تم تثبيت المؤقت الآلي للحصص والغياب (كل 5 دقائق) بنجاح.");
}

function runScheduledAttendanceChecksGS() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  runAttendanceSchedulerGS(ss, null);
}

function getOrCreateAudioFolder(folderId) {
  // 1. إذا أدخل المعلم معرف مجلد خاص به في Google Drive
  if (folderId && typeof folderId === "string") {
    var fId = folderId.trim();
    if (fId.length > 15) {
      try {
        var customFolder = DriveApp.getFolderById(fId);
        return customFolder;
      } catch (e) {
        Logger.log("Folder by id inaccessible, fallback to auto folder: " + e);
      }
    }
  }

  // 2. البحث عن مجلد "فصيح_أصوات_الدروس" في درايف المعلم نفسه (ملفاتي) أو إنشاؤه تلقائياً
  try {
    var folders = DriveApp.getFoldersByName("فصيح_أصوات_الدروس");
    if (folders.hasNext()) {
      return folders.next();
    }
    var created = DriveApp.createFolder("فصيح_أصوات_الدروس");
    try {
      created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {}
    return created;
  } catch (err) {
    Logger.log("Fallback to root folder: " + err);
    // 3. المجلد الجذري (ملفاتي) كخيار بديل نهائي مضمون 100%
    return DriveApp.getRootFolder();
  }
}

// دالة مساعدة لإنشاء أو استرجاع ورقة "الرئيسية" للتحكم بالشعار والعنوان والوصف وروابط التواصل
function getHomeSheet(ss) {
  var sheet = ss.getSheetByName("الرئيسية");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim() === "الرئيسية") {
        return all[i];
      }
    }
    sheet = ss.insertSheet("الرئيسية");
    sheet.getRange(1, 1, 1, 3).setValues([["عنصر الواجهة", "القيمة / الرابط (B)", "اسم الأيقونة (C)"]])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
    sheet.getRange(2, 1, 1, 3).setValues([["شعار المنصة (رابط صورة أو Drive)", "", ""]]);
    sheet.getRange(3, 1, 1, 3).setValues([["عنوان المنصة الرئيسي", "فَصِيح — منصة تدريب وتقييم النطق ومخارج الحروف العربية", ""]]);
    sheet.getRange(4, 1, 1, 3).setValues([["الوصف التعريفي", "برنامج تعليمي متكامل لضبط وتجويد نطق الحروف والكلمات العربية، يجمع بين دقة التفريغ الصوتي والمقارنة الفيزيائية مع صوت المعلم.", ""]]);
    
    sheet.getRange(6, 1, 1, 3).setValues([["حسابات ومواقع التواصل (10 خانات)", "رابط المنصة / الصفحة (B)", "اسم الأيقونة (C: مطلوب للظهور)"]])
      .setBackground("#047857").setFontColor("#ffffff").setFontWeight("bold");
    sheet.getRange(7, 1, 1, 3).setValues([["الرقم (#)", "رابط المنصة (URL)", "اسم الأيقونة (line / facebook / instagram / youtube)"]])
      .setBackground("#e6f4ea").setFontWeight("bold");
      
    var defaultSocials = [
      ["1", "", "line"],
      ["2", "", "facebook"],
      ["3", "", "instagram"],
      ["4", "", "youtube"],
      ["5", "", ""],
      ["6", "", ""],
      ["7", "", ""],
      ["8", "", ""],
      ["9", "", ""],
      ["10", "", ""]
    ];
    sheet.getRange(8, 1, 10, 3).setValues(defaultSocials);

    // بطاقة الصفحة الرئيسية (B21:B27)
    sheet.getRange(19, 1, 1, 3).setValues([["بطاقة الصفحة الرئيسية (B21:B27)", "القيمة / الرابط (B)", "ملاحظات"]])
      .setBackground("#4338ca").setFontColor("#ffffff").setFontWeight("bold");
    sheet.getRange(20, 1, 1, 3).setValues([["البيان", "القيمة / الرابط", "التفاصيل"]])
      .setBackground("#e0e7ff").setFontWeight("bold");
    sheet.getRange(21, 1, 1, 3).setValues([["رابط صورة شعار البطاقة", "", "رابط صورة أو Drive"]]);
    sheet.getRange(22, 1, 1, 3).setValues([["رابط صورة خلفية البطاقة", "", "رابط صورة أو GIF متحرك أو Drive"]]);
    sheet.getRange(23, 1, 1, 3).setValues([["عنوان البطاقة الرئيسي", "فَصِيح — منصة تدريب وتقييم النطق ومخارج الحروف العربية", "نص العنوان الرئيسي للبطاقة"]]);
    sheet.getRange(24, 1, 1, 3).setValues([["النص الوصفي للبطاقة", "برنامج تعليمي متكامل لضبط وتجويد نطق الحروف والكلمات العربية، يجمع بين دقة التفريغ الصوتي والمقارنة الفيزيائية مع صوت المعلم.", "الوصف التعريفي للبطاقة"]]);
    sheet.getRange(25, 1, 1, 3).setValues([["نص إضافي 1", "", "اختياري"]]);
    sheet.getRange(26, 1, 1, 3).setValues([["نص إضافي 2", "", "اختياري"]]);
    sheet.getRange(27, 1, 1, 3).setValues([["نص إضافي 3", "", "اختياري"]]);

    try {
      sheet.setColumnWidth(1, 230);
      sheet.setColumnWidth(2, 380);
      sheet.setColumnWidth(3, 220);
    } catch(wErr) {}
  }
  return sheet;
}

// دالة قراءة بيانات ورقة "الرئيسية"
function readHomeConfig(ss) {
  try {
    var hSheet = ss.getSheetByName("الرئيسية");
    if (!hSheet) return null;
    var logoUrl = String(hSheet.getRange(2, 2).getValue() || "").trim();
    var title = String(hSheet.getRange(3, 2).getValue() || "").trim();
    var subtitle = String(hSheet.getRange(4, 2).getValue() || "").trim();
    
    var socialLinks = [];
    var maxSocialRow = Math.min(hSheet.getLastRow(), 18);
    if (maxSocialRow >= 8) {
      var rows = hSheet.getRange(8, 2, maxSocialRow - 7, 2).getValues();
      for (var s = 0; s < rows.length; s++) {
        var url = String(rows[s][0] || "").trim();
        var iconKey = String(rows[s][1] || "").trim().toLowerCase();
        // شرط المستخدم: إذا كان يوجد رابط ولم يتم وضع أيقونة لا تظهر! تظهر فقط إذا وُجد الرابط واسم الأيقونة
        if (url && iconKey) {
          socialLinks.push({
            url: url,
            iconKey: iconKey
          });
        }
      }
    }

    // بطاقة الصفحة الرئيسية B21:B27
    var cardLogoUrl = String(hSheet.getRange(21, 2).getValue() || "").trim();
    var cardBgUrl = String(hSheet.getRange(22, 2).getValue() || "").trim();
    var cardTitle = String(hSheet.getRange(23, 2).getValue() || "").trim();
    var cardSubtitle = String(hSheet.getRange(24, 2).getValue() || "").trim();
    var extraText1 = String(hSheet.getRange(25, 2).getValue() || "").trim();
    var extraText2 = String(hSheet.getRange(26, 2).getValue() || "").trim();
    var extraText3 = String(hSheet.getRange(27, 2).getValue() || "").trim();

    var cardConfig = {
      cardLogoUrl: cardLogoUrl,
      cardBgUrl: cardBgUrl,
      cardTitle: cardTitle,
      cardSubtitle: cardSubtitle,
      extraText1: extraText1,
      extraText2: extraText2,
      extraText3: extraText3
    };

    // D2:F31: أسماء الإداريين وأرقام الدخول وصلاحية الغرف (1 = التحكم السريع + POS، 2 = الإدارة الكاملة، 3 = POS الكاشير السريع فقط، "لا" = منع الدخول فوراً)
    var adminUsers = [];
    try {
      var adminValues = hSheet.getRange(2, 4, 30, 3).getValues(); // Cols D, E, F (Rows 2 to 31)
      for (var a = 0; a < adminValues.length; a++) {
        var aName = String(adminValues[a][0] || "").trim();
        var aPin = String(adminValues[a][1] || "").trim();
        var aRoleRaw = String(adminValues[a][2] || "").trim()
          .replace(/[٠-٩]/g, function(d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
        var isBlocked = (
          aRoleRaw === "لا" ||
          aRoleRaw.toLowerCase() === "no" ||
          aRoleRaw === "ممنوع" ||
          aRoleRaw === "نعم منع" ||
          aRoleRaw === "0"
        );
        var accessLevel = isBlocked ? 0 : (aRoleRaw === "1" ? 1 : (aRoleRaw === "3" ? 3 : 2));
        if (aName && aPin) {
          adminUsers.push({
            name: aName,
            pin: aPin,
            blocked: isBlocked,
            accessLevel: accessLevel
          });
        }
      }
    } catch(adErr) {}

    return {
      logoUrl: logoUrl,
      title: title,
      subtitle: subtitle,
      socialLinks: socialLinks,
      card: cardConfig,
      adminUsers: adminUsers
    };
  } catch(e) {
    return null;
  }
}

// دوال قراءة وحفظ مراقب استهلاك الذكاء الاصطناعي في ورقة "الرئيسية" (النطاق A30:B34 فقط دون المساس ببقية الأعمدة)
function getAiUsageMonitorFromHomeGS(ss) {
  try {
    var hSheet = getHomeSheet(ss);
    var vals = hSheet.getRange(30, 1, 5, 2).getValues();
    var headerTitle = String(vals[0][0] || "").trim();
    if (!headerTitle) {
      hSheet.getRange(30, 1, 1, 2).setValues([["مراقب استهلاك الذكاء الاصطناعي (AI Usage)", "القيمة (تحديث تلقائي)"]])
        .setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
      hSheet.getRange(31, 1, 4, 2).setValues([
        ["تاريخ اليوم بتوقيت الحصة (YYYY-MM-DD)", ""],
        ["نوع الخطة وحدود النماذج اليومية", "{}"],
        ["إحصائيات استهلاك اليوم", "{}"],
        ["وقت آخر مزامنة", ""]
      ]);
      vals = hSheet.getRange(30, 1, 5, 2).getValues();
    }

    var dateKey = String(vals[1][1] || "").trim();
    var configRaw = String(vals[2][1] || "").trim();
    var dailyRaw = String(vals[3][1] || "").trim();
    var syncedAt = String(vals[4][1] || "").trim();

    var configObj = null;
    if (configRaw && configRaw.charAt(0) === "{") {
      try { configObj = JSON.parse(configRaw); } catch (ce) {}
    }

    var dailyObj = null;
    if (dailyRaw && dailyRaw.charAt(0) === "{") {
      try { dailyObj = JSON.parse(dailyRaw); } catch (de) {}
    }

    return {
      success: true,
      range: "الرئيسية!A30:B34",
      dateKey: dateKey,
      config: configObj,
      daily: dailyObj,
      syncedAt: syncedAt
    };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

function saveAiUsageMonitorToHomeGS(ss, payload) {
  try {
    var lock = LockService.getScriptLock();
    lock.tryLock(8000);
    try {
      var hSheet = getHomeSheet(ss);
      var p = payload || {};
      var dateKey = String(p.dateKey || (p.daily && p.daily.dateKey) || "").trim();
      var configStr = typeof p.config === "string" ? p.config : JSON.stringify(p.config || {});
      var dailyStr = typeof p.daily === "string" ? p.daily : JSON.stringify(p.daily || {});
      var nowStr = String(p.syncedAt || new Date().toISOString());

      hSheet.getRange(30, 1, 1, 2).setValues([["مراقب استهلاك الذكاء الاصطناعي (AI Usage)", "القيمة (تحديث تلقائي)"]])
        .setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
      hSheet.getRange(31, 1, 4, 2).setValues([
        ["تاريخ اليوم بتوقيت الحصة (YYYY-MM-DD)", dateKey],
        ["نوع الخطة وحدود النماذج اليومية", configStr],
        ["إحصائيات استهلاك اليوم", dailyStr],
        ["وقت آخر مزامنة", nowStr]
      ]);

      return {
        success: true,
        range: "الرئيسية!A30:B34",
        syncedAt: nowStr
      };
    } finally {
      try { lock.releaseLock(); } catch (le) {}
    }
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

// =========================================================================
// دوال ورقة "حضور البث المباشر" (مزامنة حضور ودرجات Live-teach دون تكرار)
// =========================================================================
var LIVE_BROADCAST_ATTENDANCE_SHEET = "حضور البث المباشر";
var LIVE_BROADCAST_PROP_KEY = "FASEEH_LIVE_TEACH_CONFIG";

function findLiveBroadcastSheetGS(ss) {
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var nm = String(sheets[i].getName() || "").trim();
    if (nm === LIVE_BROADCAST_ATTENDANCE_SHEET || nm === "حضور_البث_المباشر") {
      return sheets[i];
    }
  }
  return null;
}

function getLiveBroadcastAttendanceSheetGS(ss) {
  var sheet = findLiveBroadcastSheetGS(ss);
  var headers = [
    "التاريخ",
    "معرف الجلسة",
    "المصدر",
    "البرنامج",
    "الفصل",
    "رقم الطالب",
    "اسم الطالب",
    "حالة الحضور",
    "وقت الحضور",
    "عدد التمارين المحلولة",
    "متوسط الدرجة (%)",
    "التقييم النهائي",
    "تفاصيل الدرجات والإجابات",
    "حالة إرسال تيليغرام",
    "الأسئلة المباشرة",
    "أسئلة الفيديو",
    "تحدي الكويز",
    "الناتج النهائي",
    "تاريخ المزامنة"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(LIVE_BROADCAST_ATTENDANCE_SHEET);
    try { sheet.setRightToLeft(true); } catch (re) {}
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#0f766e")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#0f766e")
      .setFontColor("#ffffff")
      .setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readLiveBroadcastSettingsGS() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(LIVE_BROADCAST_PROP_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      return {
        liveTeachWebAppUrl: String(parsed.liveTeachWebAppUrl || "").trim(),
        lastSyncAt: parsed.lastSyncAt ? String(parsed.lastSyncAt) : "",
        lastSyncCount: Number(parsed.lastSyncCount || 0)
      };
    }
  } catch (e) {}
  return { liveTeachWebAppUrl: "", lastSyncAt: "", lastSyncCount: 0 };
}

function saveLiveBroadcastSettingsGS(cfg) {
  var prev = readLiveBroadcastSettingsGS();
  var next = {
    liveTeachWebAppUrl: cfg && cfg.liveTeachWebAppUrl !== undefined ? String(cfg.liveTeachWebAppUrl || "").trim() : prev.liveTeachWebAppUrl,
    lastSyncAt: cfg && cfg.lastSyncAt !== undefined ? String(cfg.lastSyncAt || "") : prev.lastSyncAt,
    lastSyncCount: cfg && cfg.lastSyncCount !== undefined ? Number(cfg.lastSyncCount || 0) : prev.lastSyncCount
  };
  PropertiesService.getScriptProperties().setProperty(LIVE_BROADCAST_PROP_KEY, JSON.stringify(next));
  return next;
}

function normLiveDigitsGS(v) {
  var s = String(v === undefined || v === null ? "" : v).trim();
  if (!s) return "";
  var ar = "٠١٢٣٤٥٦٧٨٩";
  var fa = "۰۱۲۳۴۵۶۷۸۹";
  var out = "";
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i);
    var ai = ar.indexOf(ch);
    if (ai >= 0) { out += String(ai); continue; }
    var fi = fa.indexOf(ch);
    if (fi >= 0) { out += String(fi); continue; }
    out += ch;
  }
  return out.trim();
}

function normLiveArabicNameGS(v) {
  return normLiveDigitsGS(v)
    .replace(/[\\u064B-\\u065F\\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\\s+/g, " ")
    .trim()
    .toLowerCase();
}

function formatLiveDateCellGS(val, tz) {
  if (!val) return "";
  if (val instanceof Date) {
    try { return Utilities.formatDate(val, tz || "Asia/Bangkok", "yyyy-MM-dd"); } catch (e) {}
  }
  return normLiveDigitsGS(val).slice(0, 10);
}

function formatLiveTimeCellGS(val, tz) {
  if (!val) return "";
  if (val instanceof Date) {
    try { return Utilities.formatDate(val, tz || "Asia/Bangkok", "HH:mm:ss"); } catch (e) {}
  }
  return String(val).trim();
}

function buildLiveDedupeKeyGS(rec) {
  var sid = String(rec.sessionId || "").trim();
  var stId = normLiveDigitsGS(rec.studentId || "");
  if (sid && stId) return sid + "__" + stId;
  return "fallback__" + sid + "__" + String(rec.dateStr || "").trim() + "__" +
    String(rec.programName || "").trim().toLowerCase() + "__" +
    String(rec.classroomName || "").trim().toLowerCase() + "__" +
    (stId || normLiveArabicNameGS(rec.studentName || ""));
}

function readLiveBroadcastAttendanceGS(ss, filters) {
  var settings = readLiveBroadcastSettingsGS();
  var sheet = findLiveBroadcastSheetGS(ss);
  if (!sheet || sheet.getLastRow() <= 1) {
    return {
      success: true,
      liveBroadcastHandled: true,
      sheetMissing: !sheet,
      records: [],
      settings: settings
    };
  }
  var tz = ss.getSpreadsheetTimeZone() || "Asia/Bangkok";
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(19, sheet.getLastColumn());
  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var filterId = filters && filters.studentId ? normLiveDigitsGS(filters.studentId) : "";
  var filterName = filters && filters.studentName ? normLiveArabicNameGS(filters.studentName) : "";
  var filterDate = filters && filters.dateStr ? String(filters.dateStr).trim() : "";
  var filterProgram = filters && filters.programName ? String(filters.programName).trim() : "";
  var out = [];

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var dStr = formatLiveDateCellGS(r[0], tz);
    var sId = String(r[1] || "").trim();
    var stName = String(r[6] || "").trim();
    if (!dStr && !sId && !stName) continue;

    var stId = normLiveDigitsGS(r[5]);
    var progName = String(r[3] || "").trim();
    if (filterId) {
      if (stId) {
        if (stId !== filterId) continue;
      } else if (filterName) {
        if (normLiveArabicNameGS(stName) !== filterName) continue;
      } else {
        continue;
      }
    }
    if (filterDate && dStr !== filterDate) continue;
    if (filterProgram && progName !== filterProgram) continue;

    var rawAvg = r[10];
    var avgNum = null;
    if (rawAvg !== "" && rawAvg !== null && rawAvg !== undefined && String(rawAvg).trim() !== "—") {
      var parsedAvg = Number(String(rawAvg).replace("%", "").trim());
      if (!isNaN(parsedAvg)) avgNum = Math.round(parsedAvg * 100) / 100;
    }

    var solvedNum = 0;
    if (r[9] !== "" && r[9] !== null && r[9] !== undefined) {
      var pn = Number(r[9]);
      if (!isNaN(pn)) solvedNum = pn;
    }

    var recObj = {
      id: buildLiveDedupeKeyGS({
        sessionId: sId,
        studentId: stId,
        studentName: stName,
        dateStr: dStr,
        programName: progName,
        classroomName: String(r[4] || "").trim()
      }),
      dateStr: dStr,
      sessionId: sId,
      rosterSource: String(r[2] || "").trim(),
      programName: progName,
      classroomName: String(r[4] || "").trim(),
      studentId: stId,
      studentName: stName,
      status: String(r[7] || "غائب").trim(),
      joinedTimeStr: formatLiveTimeCellGS(r[8], tz),
      exercisesSolvedCount: solvedNum,
      averageScore: avgNum,
      finalEvaluation: String(r[11] || "").trim(),
      answersDetails: String(r[12] || "").trim(),
      telegramStatus: String(r[13] || "").trim(),
      directQuestionsSummary: String(r[14] || "").trim(),
      videoQuestionsSummary: String(r[15] || "").trim(),
      quizSummary: String(r[16] || "").trim(),
      finalResultSummary: String(r[17] || "").trim(),
      syncedAt: r[18] instanceof Date ? r[18].toISOString() : String(r[18] || "").trim()
    };
    out.push(recObj);
  }

  return {
    success: true,
    liveBroadcastHandled: true,
    sheetMissing: false,
    records: out,
    settings: settings
  };
}

function syncLiveBroadcastAttendanceGS(ss, data) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var sheet = getLiveBroadcastAttendanceSheetGS(ss);
    var tz = ss.getSpreadsheetTimeZone() || "Asia/Bangkok";
    var nowIso = new Date().toISOString();
    var incoming = Array.isArray(data && data.records) ? data.records : [];

    var existingMap = {};
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      var existingRows = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
      for (var i = 0; i < existingRows.length; i++) {
        var er = existingRows[i];
        var key = buildLiveDedupeKeyGS({
          dateStr: formatLiveDateCellGS(er[0], tz),
          sessionId: String(er[1] || "").trim(),
          programName: String(er[3] || "").trim(),
          classroomName: String(er[4] || "").trim(),
          studentId: normLiveDigitsGS(er[5]),
          studentName: String(er[6] || "").trim()
        });
        if (!existingMap[key]) {
          existingMap[key] = i + 2; // 1-based sheet row
        }
      }
    }

    var inserted = 0;
    var updated = 0;
    var rowsToAppend = [];

    for (var j = 0; j < incoming.length; j++) {
      var rec = incoming[j] || {};
      var dStr = normLiveDigitsGS(rec.dateStr || "");
      var sId = String(rec.sessionId || "").trim();
      var stId = normLiveDigitsGS(rec.studentId || "");
      var stName = String(rec.studentName || "").trim();
      if (!sId && !stName && !stId) continue;

      var rowArr = [
        dStr,
        sId,
        String(rec.rosterSource || ""),
        String(rec.programName || ""),
        String(rec.classroomName || ""),
        stId,
        stName,
        String(rec.status || "غائب"),
        String(rec.joinedTimeStr || ""),
        Number(rec.exercisesSolvedCount || 0),
        (rec.averageScore !== null && rec.averageScore !== undefined && rec.averageScore !== "") ? Number(rec.averageScore) : "",
        String(rec.finalEvaluation || ""),
        String(rec.answersDetails || ""),
        String(rec.telegramStatus || ""),
        String(rec.directQuestionsSummary || ""),
        String(rec.videoQuestionsSummary || ""),
        String(rec.quizSummary || ""),
        String(rec.finalResultSummary || ""),
        nowIso
      ];

      var dKey = buildLiveDedupeKeyGS({
        dateStr: dStr,
        sessionId: sId,
        programName: String(rec.programName || ""),
        classroomName: String(rec.classroomName || ""),
        studentId: stId,
        studentName: stName
      });

      if (existingMap[dKey]) {
        var targetRow = existingMap[dKey];
        sheet.getRange(targetRow, 1, 1, 19).setValues([rowArr]);
        updated++;
      } else {
        rowsToAppend.push(rowArr);
        existingMap[dKey] = lastRow + rowsToAppend.length;
        inserted++;
      }
    }

    if (rowsToAppend.length > 0) {
      var startAppendRow = sheet.getLastRow() + 1;
      sheet.getRange(startAppendRow, 1, rowsToAppend.length, 19).setValues(rowsToAppend);
    }

    // التنسيق النصي لعمود التاريخ ورقم الطالب لمنع التحويلات العشوائية
    var totalRowsAfter = sheet.getLastRow();
    if (totalRowsAfter > 1) {
      try {
        sheet.getRange(2, 1, totalRowsAfter - 1, 1).setNumberFormat("@");
        sheet.getRange(2, 6, totalRowsAfter - 1, 1).setNumberFormat("@");
      } catch (fe) {}
    }

    var savedCfg = saveLiveBroadcastSettingsGS({
      liveTeachWebAppUrl: data && data.liveTeachWebAppUrl !== undefined ? data.liveTeachWebAppUrl : undefined,
      lastSyncAt: nowIso,
      lastSyncCount: incoming.length
    });

    var readRes = readLiveBroadcastAttendanceGS(ss, {});
    return {
      success: true,
      liveBroadcastHandled: true,
      inserted: inserted,
      updated: updated,
      total: readRes.records.length,
      records: readRes.records,
      settings: savedCfg,
      message: "تمت مزامنة حضور البث المباشر في ورقة [" + LIVE_BROADCAST_ATTENDANCE_SHEET + "]: +" + inserted + " جديد، وتحديث " + updated + " سجل."
    };
  } catch (e) {
    return { success: false, liveBroadcastHandled: true, error: e.toString() };
  } finally {
    try { lock.releaseLock(); } catch (le) {}
  }
}

// دالة قراءة الترجمات من ورقة "الترجمة"
function readTranslations(ss) {
  try {
    var tSheet = ss.getSheetByName("الترجمة") || ss.getSheetByName("Translations");
    if (!tSheet || tSheet.getLastRow() <= 1) return [];
    var data = tSheet.getRange(2, 1, tSheet.getLastRow() - 1, 5).getValues();
    var list = [];
    for (var i = 0; i < data.length; i++) {
      var id = String(data[i][0] || "").trim();
      if (id) {
        list.push({
          id: id,
          category: String(data[i][1] || "home").trim(),
          ar: String(data[i][2] || "").trim(),
          th: String(data[i][3] || "").trim(),
          en: String(data[i][4] || "").trim()
        });
      }
    }
    return list;
  } catch(e) {
    return [];
  }
}

// دالة مساعدة للتأكد التلقائي وتوليد كافة عناوين الأعمدة في ورقة "الدروس" مهما زاد عدد الأعمدة أفقياً
function ensureLessonsHeaders(sheet, maxColNeeded) {
  try {
    var col1 = sheet.getRange(1, 1).getValue();
    if (!col1) {
      sheet.getRange(1, 1).setValue("موضوع الدرس").setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
    }
    var targetColMax = Math.max(sheet.getLastColumn(), maxColNeeded || 9);
    var totalBlocks = Math.ceil((targetColMax - 1) / 8);
    for (var k = 1; k <= totalBlocks; k++) {
      var startC = 2 + (k - 1) * 8;
      if (sheet.getMaxColumns() < startC + 7) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), (startC + 7) - sheet.getMaxColumns());
      }
      var hVal = sheet.getRange(1, startC).getValue();
      if (!hVal) {
        var blockHeaders = [
          "الفئة " + k,
          "رابط الصورة " + k,
          "رابط الصوت " + k,
          "نص للقراءة الآلية " + k,
          "نص الدرس " + k,
          "المعنى والتوضيح " + k,
          "إرشادات المخرج " + k,
          "عدد التكرار " + k
        ];
        sheet.getRange(1, startC, 1, 8).setValues([blockHeaders])
          .setBackground("#e6f4ea")
          .setFontColor("#065f46")
          .setFontWeight("bold");
      }
    }
  } catch (err) {
    Logger.log("ensureLessonsHeaders note: " + err);
  }
}

// دالة مساعدة للتأكد التلقائي وتوليد كافة عناوين الأعمدة في ورقة "answers 1" مهما زاد عدد الإجابات أفقياً
function ensureAnswersHeaders(sheet, maxColNeeded) {
  try {
    var col1 = sheet.getRange(1, 1).getValue();
    if (!col1) {
      var baseHeaders = ["وقت الارسال", "ID المشترك", "اسم المشترك", "موضوع الدرس", "حالة الإنجاز"];
      sheet.getRange(1, 1, 1, 5).setValues([baseHeaders])
        .setBackground("#047857")
        .setFontColor("#ffffff")
        .setFontWeight("bold");
    }
    var targetColMax = Math.max(sheet.getLastColumn(), maxColNeeded || 10);
    var totalBlocks = Math.ceil((targetColMax - 5) / 5);
    for (var k = 1; k <= totalBlocks; k++) {
      var startC = 6 + (k - 1) * 5;
      if (sheet.getMaxColumns() < startC + 4) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), (startC + 4) - sheet.getMaxColumns());
      }
      var hVal = sheet.getRange(1, startC).getValue();
      if (!hVal) {
        var blockHeaders = [
          "الكلمة المستهدفة " + k,
          "النص المنطوق " + k,
          "رابط ملف الصوت " + k,
          "الدرجة " + k + " (%)",
          "التقدير " + k
        ];
        sheet.getRange(1, startC, 1, 5).setValues([blockHeaders])
          .setBackground("#e6f4ea")
          .setFontColor("#065f46")
          .setFontWeight("bold");
      }
    }
  } catch (err) {
    Logger.log("ensureAnswersHeaders note: " + err);
  }
}

// دالة مساعدة ذكية للعثور على ورقة الدروس وتجنب أي خطأ في التسمية
function getLessonsSheet(ss) {
  var sheet = ss.getSheetByName("الدروس");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      var name = all[i].getName().trim();
      if (name === "الدروس" || name === "دروس") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      try {
        sheet = ss.insertSheet("الدروس");
      } catch(e) {
        for (var j = 0; j < all.length; j++) {
          if (all[j].getName().indexOf("سجل") === -1 && all[j].getName().indexOf("نتائج") === -1) {
            sheet = all[j];
            break;
          }
        }
        if (!sheet) sheet = all[0];
      }
    }
  }
  ensureLessonsHeaders(sheet, 33);
  return sheet;
}

// دالة مساعدة لضمان ترويسة الأعمدة الـ 16 لورقة المشتركين "ID registrants"
function ensureIDRegistrantsHeadersGS(sheet) {
  var expected = [
    "ID",
    "اسم المشترك",
    "الحالة",
    "الحد الأقصى للأجهزة",
    "الأجهزة المسجلة JSON",
    "إجبار الموقع",
    "رابط الدخول المباشر",
    "صورة QR",
    "البرنامج التدريبي",
    "رابط الدخول السريع لتيليغرام",
    "QR الدخول السريع لتيليغرام",
    "الفصل",
    "رابط الصورة الشخصية",
    "رابط صورة الاسم بالخط",
    "البريد الإلكتروني",
    "اللغة المفضلة"
  ];
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 16).setValues([expected])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
    return;
  }
  var existingCols = Math.max(2, sheet.getLastColumn());
  if (existingCols < 9) {
    sheet.getRange(1, 1, 1, 16).setValues([expected])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
  } else if (existingCols < 11) {
    sheet.getRange(1, 10, 1, 7).setValues([[expected[9], expected[10], expected[11], expected[12], expected[13], expected[14], expected[15]]])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
  } else if (existingCols < 12) {
    sheet.getRange(1, 12, 1, 5).setValues([[expected[11], expected[12], expected[13], expected[14], expected[15]]])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
  } else if (existingCols < 14) {
    sheet.getRange(1, 13, 1, 4).setValues([[expected[12], expected[13], expected[14], expected[15]]])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
  } else if (existingCols < 15) {
    sheet.getRange(1, 15, 1, 2).setValues([[expected[14], expected[15]]])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
  } else if (existingCols < 16) {
    sheet.getRange(1, 16).setValue(expected[15])
      .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
  }
}

function normPreferredLangGS(val) {
  var s = String(val || "").trim().toLowerCase();
  if (s === "th" || s === "thai" || s.indexOf("تايلاند") !== -1) return "th";
  if (s === "en" || s === "english" || s.indexOf("انجليز") !== -1 || s.indexOf("إنجليز") !== -1) return "en";
  return "ar";
}

function saveAppBaseUrlGS(baseUrl) {
  var clean = String(baseUrl || "").trim();
  if (!clean) return;
  try {
    PropertiesService.getScriptProperties().setProperty("APP_BASE_URL", clean);
  } catch (e) {}
}

function getAppBaseUrlGS() {
  try {
    return String(PropertiesService.getScriptProperties().getProperty("APP_BASE_URL") || "").trim();
  } catch (e) {
    return "";
  }
}

function buildDirectLoginUrlGS(baseUrl, studentId, studentName) {
  var cleanBase = String(baseUrl || getAppBaseUrlGS() || "").trim();
  var q = "student_id=" + encodeURIComponent(String(studentId || "")) + "&student_name=" + encodeURIComponent(String(studentName || ""));
  if (!cleanBase) return "";
  return cleanBase + (cleanBase.indexOf("?") === -1 ? "?" : "&") + q;
}

function buildTelegramQuickJoinUrlGS(botUsername, studentId) {
  var cleanBot = String(botUsername || "").replace(/^@/, "").replace(/^https?:\\/\\/t\\.me\\//i, "").trim();
  if (!cleanBot) return "";
  var cleanId = normRegDigitsGS(studentId || "");
  if (!cleanId) return "https://t.me/" + cleanBot;
  return "https://t.me/" + cleanBot + "?start=" + encodeURIComponent(cleanId);
}

function buildQrImageUrlGS(directUrl) {
  if (!directUrl) return "";
  return "https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=" + encodeURIComponent(directUrl);
}

function syncRegistrantLinkAndQrCellsGS(sheet, rowNum, studentId, studentName, baseUrl, botUsernameOverride) {
  var directUrl = buildDirectLoginUrlGS(baseUrl, studentId, studentName);
  var qrImgUrl = directUrl ? buildQrImageUrlGS(directUrl) : "";
  if (directUrl) {
    sheet.getRange(rowNum, 7).setValue(directUrl);
    sheet.getRange(rowNum, 8).setFormula('=IMAGE("' + qrImgUrl + '")');
  }
  var resolvedBot = String(botUsernameOverride || "").replace(/^@/, "").trim();
  if (!resolvedBot) {
    try {
      var tgSheetCfg = readTelegramConfigGS(sheet.getParent());
      resolvedBot = String(tgSheetCfg.botUsername || "").replace(/^@/, "").trim();
    } catch (e) {}
  }
  var tgDirectUrl = buildTelegramQuickJoinUrlGS(resolvedBot, studentId);
  var tgQrImgUrl = tgDirectUrl ? buildQrImageUrlGS(tgDirectUrl) : "";
  if (tgDirectUrl) {
    sheet.getRange(rowNum, 10).setValue(tgDirectUrl);
    sheet.getRange(rowNum, 11).setFormula('=IMAGE("' + tgQrImgUrl + '")');
  }
  return {
    directLoginUrl: directUrl,
    qrImageUrl: qrImgUrl,
    telegramDirectUrl: tgDirectUrl,
    telegramQrImageUrl: tgQrImgUrl
  };
}

function isLocationRequiredGS(val) {
  var s = String(val || "").trim().toLowerCase();
  return s === "إجبار" || s === "اجبار" || s === "نعم" || s === "true" || s === "required" || s === "1";
}

function normRegDigitsGS(str) {
  var s = String(str || "").trim();
  var arNums = "٠١٢٣٤٥٦٧٨٩";
  var faNums = "۰۱۲۳۴۵۶۷۸۹";
  for (var i = 0; i < 10; i++) {
    s = s.split(arNums[i]).join(String(i)).split(faNums[i]).join(String(i));
  }
  return s;
}

function normRegArabicGS(str) {
  return String(str || "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .toLowerCase()
    .replace(/[إأآا]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\\s+/g, " ")
    .trim();
}

function parseRegistrantDevicesGS(raw) {
  if (!raw) return [];
  var str = String(raw || "").trim();
  if (!str || str.charAt(0) !== "[") return [];
  try {
    var arr = JSON.parse(str);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function isRegistrantDisabledGS(statusVal) {
  var s = String(statusVal || "").trim().toLowerCase();
  return s === "معطل" || s === "معطّل" || s === "لا" || s === "no" || s === "false" || s === "disabled" || s === "0";
}

function reverseGeocodeLocGS(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined || lat === "" || lng === "") {
    return "غير متاح";
  }
  var nLat = Number(lat);
  var nLng = Number(lng);
  if (isNaN(nLat) || isNaN(nLng)) return "غير متاح";
  try {
    var geo = Maps.newGeocoder().reverseGeocode(nLat, nLng);
    if (geo && geo.results && geo.results.length > 0) {
      var comps = geo.results[0].address_components || [];
      var city = "";
      var country = "";
      for (var c = 0; c < comps.length; c++) {
        var types = comps[c].types || [];
        if (!city && (types.indexOf("locality") !== -1 || types.indexOf("administrative_area_level_1") !== -1)) {
          city = comps[c].long_name || "";
        }
        if (!country && types.indexOf("country") !== -1) {
          country = comps[c].long_name || "";
        }
      }
      if (city && country) return city + "، " + country;
      if (country) return country;
      if (geo.results[0].formatted_address) return String(geo.results[0].formatted_address).slice(0, 60);
    }
  } catch (e) {}
  return nLat.toFixed(4) + ", " + nLng.toFixed(4);
}

function readAllRegistrantsGS(sheet) {
  var lastR = sheet.getLastRow();
  var list = [];
  if (lastR <= 1) return list;
  var colCount = Math.max(16, sheet.getLastColumn());
  var vals = sheet.getRange(2, 1, lastR - 1, colCount).getValues();
  var baseUrl = getAppBaseUrlGS();
  var botUserFromCfg = "";
  try {
    botUserFromCfg = String(readTelegramConfigGS(sheet.getParent()).botUsername || "").replace(/^@/, "").trim();
  } catch (e) {}
  for (var i = 0; i < vals.length; i++) {
    var rId = normRegDigitsGS(vals[i][0]);
    var rName = String(vals[i][1] || "").trim();
    if (rId && rName && rId !== "ID") {
      var rStatus = String(vals[i][2] || "").trim() || "مفعّل";
      var rMax = Number(vals[i][3]);
      if (isNaN(rMax) || rMax < 1) rMax = 1;
      var rDevices = parseRegistrantDevicesGS(vals[i][4]);
      var reqLoc = isLocationRequiredGS(vals[i][5]);
      var directUrl = String(vals[i][6] || "").trim() || buildDirectLoginUrlGS(baseUrl, rId, rName);
      var qrUrl = buildQrImageUrlGS(directUrl);
      var progId = String(vals[i][8] || "").trim();
      var tgDirectUrl = String(vals[i][9] || "").trim() || buildTelegramQuickJoinUrlGS(botUserFromCfg, rId);
      var tgQrUrl = buildQrImageUrlGS(tgDirectUrl);
      var clsId = String(vals[i][11] || "").trim();
      var photoUrl = String(vals[i][12] || "").trim();
      var hwNameUrl = String(vals[i][13] || "").trim();
      var stuEmail = String(vals[i][14] || "").trim();
      var stuLang = normPreferredLangGS(vals[i][15]);
      list.push({
        rowNumber: i + 2,
        id: rId,
        name: rName,
        status: rStatus,
        maxDevices: rMax,
        devices: rDevices,
        requireLocation: reqLoc,
        directLoginUrl: directUrl,
        qrImageUrl: qrUrl,
        programId: progId,
        classroomId: clsId,
        telegramDirectUrl: tgDirectUrl,
        telegramQrImageUrl: tgQrUrl,
        photoUrl: photoUrl,
        handwrittenNameUrl: hwNameUrl,
        email: stuEmail,
        preferredLang: stuLang
      });
    }
  }
  return list;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة المشتركين "ID registrants"
function getIDRegistrantsSheet(ss) {
  var sheet = ss.getSheetByName("ID registrants");
  if (!sheet) {
    sheet = ss.insertSheet("ID registrants");
    ensureIDRegistrantsHeadersGS(sheet);
    sheet.appendRow(["1001", "أحمد علي", "مفعّل", 1, "[]", "مسموح", "", "", "", "", "", "", "", "", "", "ar"]);
  } else {
    ensureIDRegistrantsHeadersGS(sheet);
  }
  return sheet;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة إجابات الطلاب الأفقية "answers 1"
function getAnswers1Sheet(ss) {
  var sheet = ss.getSheetByName("answers 1");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim().toLowerCase() === "answers 1") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("answers 1");
    }
  }
  ensureAnswersHeaders(sheet, 25);
  return sheet;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة أسئلة تمرين الوصل "وصل" (4 أعمدة لكل تمرين)
function getMatchingSheet(ss) {
  var sheet = ss.getSheetByName("وصل");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim() === "وصل") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("وصل");
      var headers = ["موضوع الدرس"];
      for (var ex = 1; ex <= 10; ex++) {
        headers.push("السؤال " + ex);
        headers.push("الكلمات في اليمين " + ex + " ( | )");
        headers.push("الكلمات في اليسار " + ex + " ( | )");
        headers.push("إعدادات التمرين " + ex);
      }
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground("#6b21a8").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة إجابات تمرين الوصل "answers 2"
function getAnswers2Sheet(ss) {
  var sheet = ss.getSheetByName("answers 2");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim().toLowerCase() === "answers 2") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("answers 2");
      var headers = ["وقت الإرسال", "ID المشترك", "اسم المشترك", "موضوع الدرس", "حالة الإنجاز"];
      for (var ex = 1; ex <= 20; ex++) {
        headers.push("تمرين " + ex);
      }
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground("#581c87").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة أسئلة التمرين الثالث "كلمات" (4 أعمدة لكل تمرين)
function getWordsSheet(ss) {
  var sheet = ss.getSheetByName("كلمات");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim() === "كلمات") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("كلمات");
      var headers = ["موضوع الدرس"];
      for (var ex = 1; ex <= 10; ex++) {
        headers.push("السؤال " + ex);
        headers.push("الحروف والكلمات المشتتة " + ex);
        headers.push("الإجابة الصحيحة " + ex);
        headers.push("الإعدادات " + ex);
      }
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة إجابات التمرين الثالث "answers 3"
function getAnswers3Sheet(ss) {
  var sheet = ss.getSheetByName("answers 3");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim().toLowerCase() === "answers 3") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("answers 3");
      var headers = ["وقت الإرسال", "ID المشترك", "اسم المشترك", "موضوع الدرس", "حالة الإنجاز"];
      for (var ex = 1; ex <= 20; ex++) {
        headers.push("تمرين " + ex);
      }
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground("#115e59").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

// دالة مساعدة لإنشاء أو استرجاع ورقة سجل محاولات الإعادة "سجل_المحاولات"
function getRetriesSheet(ss) {
  var sheet = ss.getSheetByName("سجل_المحاولات");
  if (!sheet) {
    sheet = ss.insertSheet("سجل_المحاولات");
    sheet.appendRow(["رقم المشترك", "اسم المشترك", "نوع التمرين", "معرف التمرين", "عدد الإعادات", "آخر تحديث"]);
    sheet.getRange(1, 1, 1, 6).setFontWeight("bold").setBackground("#ede9fe");
  }
  return sheet;
}

// دوال مساعدة للتمرين الرابع: تمرين الكتابة والسبورة والواقع المعزز (ArabicLessons + AR Rewards + answers 4)
var WRITING_LESSONS_SHEET_NAME = "ArabicLessons";
var WRITING_ANSWERS_SHEET_NAME = "answers 4";
var AR_REWARDS_SHEET_NAME = "AR Rewards";
var WRITING_DRIVE_FOLDER_ID = "1kYNXRiFvHY09BYLRbINxerXC5cpYiIOX";
var AR_REWARDS_DRIVE_FOLDER_ID = "1tbmh_Br7_yWw5fpi9gJY8a5NZhv5glFz";
var WRITING_COLS_PER_LESSON = 7;
var WRITING_SUB_HEADERS = ["الفئة", "رابط الصورة", "عنوان الصورة", "نص للقراءة الالية", "عدد التكرار", "المستوى", "خطوات الحرف"];
var WRITING_ANSWER_SUB_HEADERS = ["الفئة", "النص", "صورة التمرين", "الدرجة (%)", "تفاصيل"];

function getWritingLessonsSheet(ss) {
  var sheet = ss.getSheetByName(WRITING_LESSONS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(WRITING_LESSONS_SHEET_NAME);
    var headers = ["الموضوع"];
    for (var i = 1; i <= 20; i++) {
      for (var s = 0; s < WRITING_SUB_HEADERS.length; s++) {
        headers.push("الدرس " + i + " - " + WRITING_SUB_HEADERS[s]);
      }
    }
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#1e293b").setFontColor("#f8fafc").setFontWeight("bold");
  }
  return sheet;
}

function ensureWritingLessonsHeaderLength(sheet, lessonSlotCount) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var neededCols = 1 + (lessonSlotCount * WRITING_COLS_PER_LESSON);
  if (neededCols > lastCol) {
    var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var newHeaders = currentHeaders.slice();
    var currentSlots = Math.floor((lastCol - 1) / WRITING_COLS_PER_LESSON);
    for (var i = currentSlots + 1; i <= lessonSlotCount; i++) {
      for (var s = 0; s < WRITING_SUB_HEADERS.length; s++) {
        newHeaders.push("الدرس " + i + " - " + WRITING_SUB_HEADERS[s]);
      }
    }
    sheet.getRange(1, 1, 1, newHeaders.length).setValues([newHeaders]);
    sheet.getRange(1, 1, 1, newHeaders.length).setBackground("#1e293b").setFontColor("#f8fafc").setFontWeight("bold");
  }
}

function getAnswers4Sheet(ss) {
  var sheet = ss.getSheetByName(WRITING_ANSWERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(WRITING_ANSWERS_SHEET_NAME);
    var headers = ["وقت الارسال", "رقم تسجيل المشترك", "اسم المشترك", "موضوع الدرس", "حالة الانجاز"];
    for (var k = 1; k <= 10; k++) {
      for (var s = 0; s < WRITING_ANSWER_SUB_HEADERS.length; s++) {
        headers.push(WRITING_ANSWER_SUB_HEADERS[s] + " " + k);
      }
    }
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0f172a").setFontColor("#f8fafc").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(5);
  }
  return sheet;
}

function ensureAnswers4HeaderLength(sheet, slotNumber) {
  var lastCol = Math.max(sheet.getLastColumn(), 5);
  var neededCols = 5 + (slotNumber * 5);
  if (neededCols > lastCol) {
    var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var newHeaders = currentHeaders.slice();
    var currentSlots = Math.floor((lastCol - 5) / 5);
    for (var k = currentSlots + 1; k <= slotNumber; k++) {
      for (var s = 0; s < WRITING_ANSWER_SUB_HEADERS.length; s++) {
        newHeaders.push(WRITING_ANSWER_SUB_HEADERS[s] + " " + k);
      }
    }
    sheet.getRange(1, 1, 1, newHeaders.length).setValues([newHeaders]);
    sheet.getRange(1, 1, 1, newHeaders.length).setBackground("#0f172a").setFontColor("#f8fafc").setFontWeight("bold");
  }
}

function getARRewardsSheet(ss) {
  var sheet = ss.getSheetByName(AR_REWARDS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(AR_REWARDS_SHEET_NAME);
    var headers = ["المعرف", "العنوان", "من درجة", "إلى درجة", "التصميم الجاهز", "رابط الصورة", "الحجم", "الإزاحة", "مفعّل"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#1e293b").setFontColor("#f8fafc").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// دوال مساعدة للتمرين الخامس: تحدي الصيد AR ("صيد" + "اجابات صيد" + "مكافآت صيد AR")
function getCatchSheet(ss) {
  var sheet = ss.getSheetByName("صيد");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim() === "صيد") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("صيد");
      var headers = ["موضوع الدرس"];
      for (var ex = 1; ex <= 10; ex++) {
        headers.push("السؤال " + ex);
        headers.push("الحروف والكلمات المشتتة " + ex);
        headers.push("الإجابة الصحيحة " + ex);
        headers.push("الإعدادات " + ex);
      }
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground("#0284c7").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

function getCatchAnswersSheet(ss) {
  var sheet = ss.getSheetByName("اجابات صيد");
  if (!sheet) {
    var all = ss.getSheets();
    for (var i = 0; i < all.length; i++) {
      if (all[i].getName().trim() === "اجابات صيد") {
        sheet = all[i];
        break;
      }
    }
    if (!sheet) {
      sheet = ss.insertSheet("اجابات صيد");
      var headers = ["وقت الإرسال", "ID المشترك", "اسم المشترك", "موضوع الدرس", "حالة الإنجاز"];
      for (var ex = 1; ex <= 20; ex++) {
        headers.push("تمرين " + ex);
      }
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground("#0369a1").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

function getCatchARRewardsSheet(ss) {
  var sheet = ss.getSheetByName("مكافآت صيد AR");
  if (!sheet) {
    sheet = ss.insertSheet("مكافآت صيد AR");
    var headers = ["المعرف", "العنوان", "من درجة", "إلى درجة", "التصميم الجاهز", "رابط الصورة", "الحجم", "الإزاحة", "مفعّل"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0369a1").setFontColor("#f8fafc").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// =========================================================================
// دوال مساعدة لقسم الفيديو التفاعلي وبوت تيليغرام (مستقل تماماً عن التمارين الأخرى)
// =========================================================================
var VIDEO_QUESTIONS_SHEET_NAME = "فيديو_الأسئلة";
var VIDEO_ANSWERS_SHEET_NAME = "فيديو_الإجابات";
var VIDEO_CORRECTIONS_SHEET_NAME = "فيديو_التصحيح";
var TELEGRAM_CONFIG_SHEET_NAME = "تيليغرام_الإعدادات";
var TELEGRAM_USERS_SHEET_NAME = "تيليغرام_الطلاب";
var SCHEDULE_GROUPS_SHEET_NAME = "مجموعات_الجدول";
var SCHEDULE_DAYS_SHEET_NAME = "الجدول_اليومي";
var ATTENDANCE_SHEET_NAME = "سجل_الحضور";
var HOME_CONTENT_SHEET_NAME = "محتوى_الرئيسية";
var MARKING_CONFIG_SHEET_NAME = "إعدادات_التصحيح";
var MARKING_CORRECTIONS_SHEET_NAME = "تصحيح_الواجبات";
var ARCHIVE_RECORDS_SHEET_NAME = "أرشيف_السجلات";
var ARCHIVE_CONFIG_SHEET_NAME = "إعدادات_الأرشيف";

function getVideoQuestionsSheet(ss) {
  var sheet = ss.getSheetByName(VIDEO_QUESTIONS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(VIDEO_QUESTIONS_SHEET_NAME);
    var headers = [
      "ID", "موضوع الدرس", "عنوان الدرس", "التعليمات", "رابط الفيديو",
      "رابط صوت الشرح", "صورة الدرس", "إظهار النتيجة", "السماح بالتسجيل",
      "مدة التسجيل (ث)", "السماح برفع صورة", "عنوان الواجب", "عدد الإعادات",
      "تاريخ البدء", "تاريخ الانتهاء", "ينتهي بعد أيام", "الأسئلة الزمنية JSON", "أسئلة الصوت JSON"
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getVideoAnswersSheet(ss) {
  var sheet = ss.getSheetByName(VIDEO_ANSWERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(VIDEO_ANSWERS_SHEET_NAME);
    var headers = [
      "آخر تحديث", "ID المشترك", "اسم المشترك", "معرف الدرس", "موضوع الدرس",
      "عنوان الدرس", "حالة الإكمال", "درجة الفيديو", "درجة الصوت",
      "الإجابات JSON", "المحاولات المتبقية", "رابط الصورة", "رابط التسجيل الصوتي"
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getVideoCorrectionsSheet(ss) {
  var sheet = ss.getSheetByName(VIDEO_CORRECTIONS_SHEET_NAME);
  var headers = [
    "عنوان الدرس", "ID المشترك", "اسم المشترك",
    "حالة الصورة", "درجة الصورة", "الصورة المصححة", "صور إضافية JSON", "تاريخ تصحيح الصورة", "ملاحظات الصورة",
    "حالة الصوت", "درجة الصوت", "تسجيلات المعلم JSON", "فيديوهات المعلم JSON", "تاريخ تصحيح الصوت", "ملاحظات الصوت",
    "روابط الصورة JSON", "روابط الصوت JSON"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(VIDEO_CORRECTIONS_SHEET_NAME);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#7c2d12").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headers.length) {
    var curCols = Math.max(15, sheet.getLastColumn());
    for (var vcCol = curCols + 1; vcCol <= headers.length; vcCol++) {
      sheet.getRange(1, vcCol).setValue(headers[vcCol - 1]).setBackground("#7c2d12").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

function getTelegramConfigSheet(ss) {
  var sheet = ss.getSheetByName(TELEGRAM_CONFIG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(TELEGRAM_CONFIG_SHEET_NAME);
    sheet.appendRow(["المفتاح", "القيمة"]);
    sheet.getRange(1, 1, 1, 2).setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    sheet.appendRow(["botToken", ""]);
    sheet.appendRow(["botUsername", ""]);
    sheet.appendRow(["enabled", "false"]);
    sheet.appendRow(["welcomeMessage", "مرحباً بك! تم ربط حسابك بنجاح لتلقي إشعارات الدروس وتصحيحات المعلم."]);
    sheet.appendRow(["adminChatId", ""]);
    sheet.appendRow(["notifyOnVideoCorrection", "true"]);
    sheet.appendRow(["notifyAdminOnHomework", "false"]);
    sheet.appendRow(["dailyReminderEnabled", "false"]);
    sheet.appendRow(["customFooter", ""]);
    sheet.appendRow(["templatesJson", "{}"]);
  }
  return sheet;
}

function getTelegramUsersSheet(ss) {
  var sheet = ss.getSheetByName(TELEGRAM_USERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(TELEGRAM_USERS_SHEET_NAME);
    sheet.appendRow(["ID المشترك", "اسم المشترك", "Chat ID", "معرف تيليغرام", "تاريخ الربط", "الإشعارات مفعلة"]);
    sheet.getRange(1, 1, 1, 6).setBackground("#0284c7").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

var DEFAULT_TG_TEMPLATES_GS = {
  student_welcome: "مرحباً بك يا {studentName}! تم ربط حسابك بنجاح لتلقي إشعارات الدروس وتصحيحات المعلم.\\nرقم المشترك: <code>{studentId}</code>",
  student_id_not_found: "لم يتم العثور على رقم المشترك ({studentId}). أرسل رقم الـ ID الصحيح للربط.",
  student_disabled: "عذراً {studentName}، هذا الحساب معطّل حالياً. يرجى التواصل مع الإدارة.",
  student_stage_transfer: "<b>تهانينا يا {studentName}!</b>\\nتم قبولك وتحويل حسابك إلى: <b>{programName}</b>.\\nيمكنك الآن الدخول إلى صفحتك الخاصة لبدء التدريب.",
  student_program_request_received: "📩 <b>تم استلام طلب التحاقك بنجاح</b>\\nمرحباً يا {studentName}، تم استلام طلبك للانضمام إلى برنامج: <b>{programName}</b> (رقم الطلب: <code>{requestId}</code>).\\nطلبك الآن <b>قيد الانتظار والمراجعة</b> وسنتواصل معك قريباً بإذن الله.",
  student_program_approved: "<b>تهانينا يا {studentName}!</b>\\nتمت الموافقة على طلبك ونقلك إلى برنامج: <b>{programName}</b> (ID: <code>{studentId}</code>).\\nيمكنك الدخول الآن إلى صفحتك الخاصة لبدء البرنامج.",
  student_video_correction: "<b>تم تصحيح واجبك في درس: {lessonTitle}</b>\\nدرجة الصورة: {imageScore}\\nملاحظة المعلم: {imageNotes}\\nدرجة الصوت: {audioScore}\\nالتوجيه الصوتي: {audioNotes}",
  student_marking_image: "<b>{statusBadge}</b> {stickerHeader}\\nالطالب: <b>{studentName}</b>\\nالدرس: <b>{lessonTitle}</b>\\n🖼️ درجة الصورة: <b>{imageScore}</b>\\n📝 ملاحظة المعلم: {imageNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 المعلم: {teacherName}\\n{portalLink}",
  student_marking_audio: "<b>{statusBadge}</b> {stickerHeader}\\nالطالب: <b>{studentName}</b>\\nالدرس: <b>{lessonTitle}</b>\\n🎙️ درجة الصوت: <b>{audioScore}</b>\\n📝 ملاحظة المعلم: {audioNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 المعلم: {teacherName}\\n{portalLink}",
  student_marking_full: "<b>{statusBadge}</b> {stickerHeader}\\nالطالب: <b>{studentName}</b>\\nالدرس: <b>{lessonTitle}</b>\\n🖼️ درجة الصورة: <b>{imageScore}</b>\\n📝 ملاحظة الصورة: {imageNotes}\\n🎙️ درجة الصوت: <b>{audioScore}</b>\\n📝 ملاحظة الصوت: {audioNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 المعلم: {teacherName}\\n{portalLink}",
  student_class_reminder: "⏰ <b>تذكير بموعد الحصة</b>\\nمرحباً يا {studentName}، حصة <b>{sessionTitle}</b> ({programName}) تبدأ الساعة <b>{scheduledTime}</b> بتاريخ {date}.\\nنرجو الدخول وتأكيد الحضور عبر صفحتك الخاصة.",
  student_attendance_early: "🌟 <b>أحسنت يا {studentName}! حضور مبكر</b>\\nتم تسجيل حضورك في <b>{sessionTitle}</b> الساعة <code>{time}</code> (قبل الموعد بـ {minutesDelta} دقيقة).",
  student_attendance_ontime: "✅ <b>تم تسجيل حضورك في الموعد</b>\\nالطالب: {studentName}\\nالحصة: <b>{sessionTitle}</b>\\nوقت التسجيل: <code>{time}</code>",
  student_attendance_late: "⚠️ <b>تنبيه: تم تسجيل حضورك متأخراً</b>\\nالطالب: {studentName}\\nالحصة: <b>{sessionTitle}</b> (موعدها {scheduledTime})\\nوقت دخولك: <code>{time}</code> (تأخير {minutesDelta} دقيقة).",
  student_attendance_absent: "❌ <b>إشعار غياب عن حصة اليوم</b>\\nمرحباً يا {studentName}، لم يُسجَّل حضورك في حصة <b>{sessionTitle}</b> ({programName}) بتاريخ {date} الساعة {scheduledTime}.\\nيمكنك الدخول للمنصة لتأكيد حضورك أو مراجعة الدرس.",
  student_pdf_issued: "🎉 <b>مبارك للطالب/ة: {studentName}</b> (ID: <code>{studentId}</code>)\\nتم إصدار <b>{docType}</b> في برنامج «{programName}» ({classroomName}).\\nالتقدير: <b>{grade}</b> — النسبة العامة: <b>{overallPct}</b>.\\nتاريخ الإصدار: {issuedDate}.",
  admin_new_registration: "<b>طلب تسجيل مشترك جديد (المرحلة 1)</b>\\nالاسم: <b>{studentName}</b>\\nرقم التسجيل (ID): <code>{studentId}</code>\\nالقسم المبدئي: {programName}\\nالهاتف: {phone}\\nالبريد: {email}\\nتيليغرام: {telegramUsername}\\n{answersSummary}",
  admin_program_request: "<b>طلب التحاق ببرنامج تدريبي</b>\\nالمشترك: <b>{studentName}</b>\\nرقم المشترك (ID): <code>{studentId}</code>\\nالبرنامج المطلوب: <b>{programName}</b>\\nالهاتف: {phone}\\nتيليغرام: {telegramUsername}\\nالبريد: {email}\\nملاحظة: {notes}",
  admin_store_order: "<b>🛒 طلب جديد في المتجر ({orderId})</b>\\nنوع المشتري: <b>{subscriberStatus}</b>\\nالعميل: <b>{customerName}</b>\\nالجوال: <code>{phone}</code>\\nقنوات التواصل: {contactChannels}\\nالمنطقة: {city}\\nالعنوان: {address}\\nالتنسيق: {paymentMethod}\\n<b>المنتجات:</b>\\n{itemsSummary}\\n{discountSummary}الإجمالي النهائي: <b>{total} {currency}</b>",
  admin_store_program_enroll: "<b>طلب التحاق ببرنامج من المتجر ({requestId})</b>\\nالبرنامج: <b>{programName}</b>\\nالمتدرب: <b>{studentName}</b> ({studentId})\\nالجوال: <code>{phone}</code>\\nالرسوم: {priceLabel}\\nملاحظة: {notes}",
  admin_homework_submitted: "📝 <b>تسليم واجب جديد</b>\\nالطالب: <b>{studentName}</b> (ID: <code>{studentId}</code>)\\nالدرس: {lessonTitle}\\nالنوع: {actionLabel}",
  admin_attendance_checkin: "📌 <b>تسجيل حضور حصة ({statusLabel})</b>\\nالطالب: <b>{studentName}</b> (ID: <code>{studentId}</code>)\\nالتاريخ: {date} — وقت الدخول: {time} (الموعد: {scheduledTime})\\nالحصة: {sessionTitle}\\nالموقع: {location}",
  admin_daily_absence_summary: "📊 <b>ملخص الغياب عن الحصة</b>\\nالبرنامج: <b>{programName}</b>\\nالحصة: {sessionTitle}\\nالتاريخ: {date} · الموعد: {scheduledTime}\\nعدد الغائبين: <b>{absentCount}</b>\\n{absentList}"
};

function readTelegramConfigGS(ss) {
  var sheet = getTelegramConfigSheet(ss);
  var rows = sheet.getDataRange().getValues();
  var cfg = {
    botToken: "",
    botUsername: "",
    enabled: false,
    welcomeMessage: "مرحباً بك! تم ربط حسابك بنجاح لتلقي إشعارات الدروس وتصحيحات المعلم.",
    adminChatId: "",
    notifyOnVideoCorrection: true,
    notifyAdminOnHomework: false,
    dailyReminderEnabled: false,
    customFooter: "",
    templates: {}
  };
  for (var i = 1; i < rows.length; i++) {
    var k = String(rows[i][0] || "").trim();
    var v = String(rows[i][1] || "").trim();
    if (k === "botToken") cfg.botToken = v;
    else if (k === "botUsername") cfg.botUsername = v;
    else if (k === "enabled") cfg.enabled = (v.toLowerCase() === "true" || v === "نعم" || v === "1");
    else if (k === "welcomeMessage" && v) cfg.welcomeMessage = v;
    else if (k === "adminChatId") cfg.adminChatId = v;
    else if (k === "notifyOnVideoCorrection") cfg.notifyOnVideoCorrection = (v.toLowerCase() !== "false" && v !== "لا" && v !== "0");
    else if (k === "notifyAdminOnHomework") cfg.notifyAdminOnHomework = (v.toLowerCase() === "true" || v === "نعم" || v === "1");
    else if (k === "dailyReminderEnabled") cfg.dailyReminderEnabled = (v.toLowerCase() === "true" || v === "نعم" || v === "1");
    else if (k === "customFooter") cfg.customFooter = v;
    else if (k === "templatesJson" && v) {
      try {
        var parsedT = JSON.parse(v);
        if (parsedT && typeof parsedT === "object") cfg.templates = parsedT;
      } catch (tErr) {}
    }
  }
  return cfg;
}

function writeTelegramConfigGS(ss, cfg) {
  var sheet = getTelegramConfigSheet(ss);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  var templatesObj = (cfg.templates && typeof cfg.templates === "object") ? cfg.templates : {};
  var welcomeStr = String(cfg.welcomeMessage || "").trim();
  if (!welcomeStr && templatesObj.student_welcome && templatesObj.student_welcome.text) {
    welcomeStr = String(templatesObj.student_welcome.text).trim();
  }
  if (!welcomeStr) welcomeStr = "مرحباً بك! تم ربط حسابك بنجاح.";
  var rows = [
    ["botToken", String(cfg.botToken || "").trim()],
    ["botUsername", String(cfg.botUsername || "").trim()],
    ["enabled", cfg.enabled ? "true" : "false"],
    ["welcomeMessage", welcomeStr],
    ["adminChatId", String(cfg.adminChatId || "").trim()],
    ["notifyOnVideoCorrection", cfg.notifyOnVideoCorrection === false ? "false" : "true"],
    ["notifyAdminOnHomework", cfg.notifyAdminOnHomework ? "true" : "false"],
    ["dailyReminderEnabled", cfg.dailyReminderEnabled ? "true" : "false"],
    ["customFooter", String(cfg.customFooter || "").trim()],
    ["templatesJson", JSON.stringify(templatesObj)]
  ];
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
}

var DEFAULT_TG_TEMPLATES_TH_GS = {
  student_welcome: "ยินดีต้อนรับคุณ {studentName}! เชื่อมต่อบัญชีของคุณเรียบร้อยแล้ว เพื่อรับการแจ้งเตือนบทเรียนและผลการตรวจจากครู\\nรหัสสมาชิก: <code>{studentId}</code>",
  student_id_not_found: "ไม่พบรหัสสมาชิก ({studentId}) ในระบบ กรุณาส่งรหัส ID ที่ถูกต้องเพื่อเชื่อมต่อบัญชี",
  student_disabled: "ขออภัยคุณ {studentName} บัญชีนี้ถูกปิดใช้งานชั่วคราว กรุณาติดต่อฝ่ายบริหาร",
  student_stage_transfer: "<b>ขอแสดงความยินดีคุณ {studentName}!</b>\\nคุณได้รับการอนุมัติและย้ายเข้าสู่หลักสูตร: <b>{programName}</b> เรียบร้อยแล้ว\\nสามารถเข้าสู่หน้าส่วนตัวเพื่อเริ่มฝึกฝนได้ทันที",
  student_program_request_received: "📩 <b>ได้รับคำขอสมัครเรียนของคุณแล้ว</b>\\nสวัสดีคุณ {studentName} เราได้รับคำขอเข้าร่วมหลักสูตร <b>{programName}</b> (รหัสคำขอ: <code>{requestId}</code>) เรียบร้อยแล้ว\\nขณะนี้อยู่ระหว่าง <b>รอการตรวจสอบ</b> และจะติดต่อกลับโดยเร็ว",
  student_program_approved: "<b>ขอแสดงความยินดีคุณ {studentName}!</b>\\nคำขอเข้าร่วมหลักสูตรของคุณได้รับการอนุมัติแล้ว: <b>{programName}</b> (ID: <code>{studentId}</code>)\\nเข้าสู่ระบบเพื่อเริ่มเรียนได้ทันที",
  student_video_correction: "<b>ตรวจการบ้านบทเรียน: {lessonTitle} เรียบร้อยแล้ว</b>\\nคะแนนภาพ: {imageScore}\\nหมายเหตุจากครู: {imageNotes}\\nคะแนนเสียง: {audioScore}\\nคำแนะนำเสียง: {audioNotes}",
  student_marking_image: "<b>{statusBadge}</b> {stickerHeader}\\nผู้เรียน: <b>{studentName}</b>\\nบทเรียน: <b>{lessonTitle}</b>\\n🖼️ คะแนนภาพ: <b>{imageScore}</b>\\n📝 หมายเหตุจากครู: {imageNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 ครูผู้สอน: {teacherName}\\n{portalLink}",
  student_marking_audio: "<b>{statusBadge}</b> {stickerHeader}\\nผู้เรียน: <b>{studentName}</b>\\nบทเรียน: <b>{lessonTitle}</b>\\n🎙️ คะแนนเสียง: <b>{audioScore}</b>\\n📝 หมายเหตุจากครู: {audioNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 ครูผู้สอน: {teacherName}\\n{portalLink}",
  student_marking_full: "<b>{statusBadge}</b> {stickerHeader}\\nผู้เรียน: <b>{studentName}</b>\\nบทเรียน: <b>{lessonTitle}</b>\\n🖼️ คะแนนภาพ: <b>{imageScore}</b>\\n📝 หมายเหตุภาพ: {imageNotes}\\n🎙️ คะแนนเสียง: <b>{audioScore}</b>\\n📝 หมายเหตุเสียง: {audioNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 ครูผู้สอน: {teacherName}\\n{portalLink}",
  student_class_reminder: "⏰ <b>แจ้งเตือนเวลาเรียน</b>\\nสวัสดีคุณ {studentName} คาบเรียน <b>{sessionTitle}</b> ({programName}) จะเริ่มเวลา <b>{scheduledTime}</b> วันที่ {date}\\nกรุณาเข้าสู่ระบบเพื่อยืนยันการเข้าเรียน",
  student_attendance_early: "🌟 <b>ยอดเยี่ยมคุณ {studentName}! เข้าเรียนก่อนเวลา</b>\\nบันทึกการเข้าเรียน <b>{sessionTitle}</b> เวลา <code>{time}</code> (ก่อนเวลา {minutesDelta} นาที)",
  student_attendance_ontime: "✅ <b>บันทึกการเข้าเรียนตรงเวลา</b>\\nผู้เรียน: {studentName}\\nคาบเรียน: <b>{sessionTitle}</b>\\nเวลาที่บันทึก: <code>{time}</code>",
  student_attendance_late: "⚠️ <b>แจ้งเตือน: บันทึกการเข้าเรียนสาย</b>\\nผู้เรียน: {studentName}\\nคาบเรียน: <b>{sessionTitle}</b> (เวลาปกติ {scheduledTime})\\nเวลาเข้าเรียน: <code>{time}</code> (สาย {minutesDelta} นาที)",
  student_attendance_absent: "❌ <b>แจ้งเตือนการขาดเรียนวันนี้</b>\\nสวัสดีคุณ {studentName} ไม่พบการบันทึกเข้าเรียนในคาบ <b>{sessionTitle}</b> ({programName}) วันที่ {date} เวลา {scheduledTime}\\nคุณสามารถเข้าสู่ระบบเพื่อทบทวนบทเรียนได้",
  student_pdf_issued: "🎉 <b>ขอแสดงความยินดีกับผู้เรียน: {studentName}</b> (ID: <code>{studentId}</code>)\\nออกเอกสาร <b>{docType}</b> ในหลักสูตร «{programName}» ({classroomName}) เรียบร้อยแล้ว\\nระดับผลการเรียน: <b>{grade}</b> — คะแนนรวม: <b>{overallPct}</b>\\nวันที่ออกเอกสาร: {issuedDate}"
};

var DEFAULT_TG_TEMPLATES_EN_GS = {
  student_welcome: "Welcome, {studentName}! Your account has been linked successfully to receive lesson alerts and teacher feedback.\\nSubscriber ID: <code>{studentId}</code>",
  student_id_not_found: "Subscriber ID ({studentId}) was not found. Please send a valid Subscriber ID to link your account.",
  student_disabled: "Sorry {studentName}, this account is currently disabled. Please contact the administration.",
  student_stage_transfer: "<b>Congratulations, {studentName}!</b>\\nYou have been approved and transferred to: <b>{programName}</b>.\\nYou can now sign in to your page and start training.",
  student_program_request_received: "📩 <b>Enrollment Request Received</b>\\nHello {studentName}, we received your request to join <b>{programName}</b> (Ref: <code>{requestId}</code>).\\nYour request is currently <b>pending review</b> and we will contact you soon.",
  student_program_approved: "<b>Congratulations, {studentName}!</b>\\nYour enrollment request has been approved for: <b>{programName}</b> (ID: <code>{studentId}</code>).\\nYou can now access your program.",
  student_video_correction: "<b>Your homework has been graded: {lessonTitle}</b>\\nImage score: {imageScore}\\nTeacher notes: {imageNotes}\\nAudio score: {audioScore}\\nAudio feedback: {audioNotes}",
  student_marking_image: "<b>{statusBadge}</b> {stickerHeader}\\nStudent: <b>{studentName}</b>\\nLesson: <b>{lessonTitle}</b>\\n🖼️ Image score: <b>{imageScore}</b>\\n📝 Teacher note: {imageNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 Teacher: {teacherName}\\n{portalLink}",
  student_marking_audio: "<b>{statusBadge}</b> {stickerHeader}\\nStudent: <b>{studentName}</b>\\nLesson: <b>{lessonTitle}</b>\\n🎙️ Audio score: <b>{audioScore}</b>\\n📝 Teacher note: {audioNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 Teacher: {teacherName}\\n{portalLink}",
  student_marking_full: "<b>{statusBadge}</b> {stickerHeader}\\nStudent: <b>{studentName}</b>\\nLesson: <b>{lessonTitle}</b>\\n🖼️ Image score: <b>{imageScore}</b>\\n📝 Image note: {imageNotes}\\n🎙️ Audio score: <b>{audioScore}</b>\\n📝 Audio note: {audioNotes}\\n{attachmentsNotice}\\n{retryNotice}\\n👨‍🏫 Teacher: {teacherName}\\n{portalLink}",
  student_class_reminder: "⏰ <b>Class Reminder</b>\\nHello {studentName}, session <b>{sessionTitle}</b> ({programName}) starts at <b>{scheduledTime}</b> on {date}.\\nPlease sign in and confirm attendance.",
  student_attendance_early: "🌟 <b>Great job, {studentName}! Early Attendance</b>\\nRecorded attendance for <b>{sessionTitle}</b> at <code>{time}</code> ({minutesDelta} min early).",
  student_attendance_ontime: "✅ <b>On-Time Attendance Recorded</b>\\nStudent: {studentName}\\nSession: <b>{sessionTitle}</b>\\nCheck-in time: <code>{time}</code>",
  student_attendance_late: "⚠️ <b>Notice: Late Attendance Recorded</b>\\nStudent: {studentName}\\nSession: <b>{sessionTitle}</b> (Scheduled {scheduledTime})\\nCheck-in: <code>{time}</code> ({minutesDelta} min late).",
  student_attendance_absent: "❌ <b>Absence Notice</b>\\nHello {studentName}, no attendance was recorded for <b>{sessionTitle}</b> ({programName}) on {date} at {scheduledTime}.\\nYou may sign in to review the lesson.",
  student_pdf_issued: "🎉 <b>Congratulations, {studentName}</b> (ID: <code>{studentId}</code>)\\nYour <b>{docType}</b> for program \\"{programName}\\" ({classroomName}) has been issued.\\nGrade: <b>{grade}</b> — Overall Score: <b>{overallPct}</b>\\nIssue Date: {issuedDate}."
};

function getStudentPreferredLangGS(ss, studentId, studentName) {
  try {
    var regSheet = ss.getSheetByName("ID registrants");
    if (!regSheet || regSheet.getLastRow() <= 1) return "ar";
    var colCount = regSheet.getLastColumn();
    if (colCount < 16) return "ar";
    var vals = regSheet.getRange(2, 1, regSheet.getLastRow() - 1, Math.max(16, colCount)).getValues();
    var normSid = normRegDigitsGS(studentId || "");
    var cleanName = String(studentName || "").trim();
    for (var i = 0; i < vals.length; i++) {
      var rId = normRegDigitsGS(vals[i][0]);
      var rName = String(vals[i][1] || "").trim();
      if ((normSid && rId === normSid) || (!normSid && cleanName && rName === cleanName)) {
        return normPreferredLangGS(vals[i][15]);
      }
    }
  } catch (e) {}
  return "ar";
}

function renderTelegramTemplateGS(ss, tgCfg, key, vars, extraEnabledFlag, langOverride) {
  if (extraEnabledFlag === false) return { enabled: false, text: "" };
  var templatesMap = (tgCfg && tgCfg.templates && typeof tgCfg.templates === "object") ? tgCfg.templates : {};
  var customEntry = templatesMap[key];
  if (customEntry && customEntry.enabled === false) {
    return { enabled: false, text: "" };
  }
  var isStudentTpl = String(key || "").indexOf("student_") === 0;
  var resolvedLang = "ar";
  if (isStudentTpl) {
    if (langOverride && (langOverride === "ar" || langOverride === "th" || langOverride === "en")) {
      resolvedLang = langOverride;
    } else if (vars && (vars.studentId || vars.studentName)) {
      resolvedLang = getStudentPreferredLangGS(ss, vars.studentId || "", vars.studentName || "");
    }
  }

  var baseArText = "";
  if (customEntry && customEntry.text !== undefined && String(customEntry.text).trim() !== "") {
    baseArText = String(customEntry.text);
  } else if (key === "student_welcome" && tgCfg && tgCfg.welcomeMessage) {
    baseArText = String(tgCfg.welcomeMessage);
  } else {
    baseArText = String(DEFAULT_TG_TEMPLATES_GS[key] || "");
  }

  var rawText = baseArText;
  if (isStudentTpl && resolvedLang === "th") {
    if (customEntry && customEntry.textTh !== undefined && String(customEntry.textTh).trim() !== "") {
      rawText = String(customEntry.textTh);
    } else if (DEFAULT_TG_TEMPLATES_TH_GS[key]) {
      rawText = String(DEFAULT_TG_TEMPLATES_TH_GS[key]);
    }
  } else if (isStudentTpl && resolvedLang === "en") {
    if (customEntry && customEntry.textEn !== undefined && String(customEntry.textEn).trim() !== "") {
      rawText = String(customEntry.textEn);
    } else if (DEFAULT_TG_TEMPLATES_EN_GS[key]) {
      rawText = String(DEFAULT_TG_TEMPLATES_EN_GS[key]);
    }
  }

  if (!rawText) return { enabled: false, text: "" };
  var out = rawText;
  if (vars && typeof vars === "object") {
    var keys = Object.keys(vars);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var val = vars[k] === undefined || vars[k] === null ? "" : String(vars[k]);
      out = out.replace(new RegExp("\\\\{" + k + "\\\\}", "g"), val);
    }
  }
  out = out.replace(/\\{[a-zA-Z0-9_]+\\}/g, "—");
  if (tgCfg && tgCfg.customFooter && String(tgCfg.customFooter).trim()) {
    out = out + "\\n\\n" + String(tgCfg.customFooter).trim();
  }
  return { enabled: true, text: out, lang: resolvedLang };
}

function findStudentTelegramChatIdGS(ss, studentId, studentName) {
  var uRows = getTelegramUsersSheet(ss).getDataRange().getValues();
  var normSid = normRegDigitsGS(studentId || "");
  var sNameClean = String(studentName || "").trim();
  for (var u = 1; u < uRows.length; u++) {
    var uId = normRegDigitsGS(uRows[u][0]);
    var uName = String(uRows[u][1] || "").trim();
    var uChatId = String(uRows[u][2] || "").trim();
    var uEnabled = String(uRows[u][5] || "true").trim().toLowerCase() !== "false";
    if (!uEnabled || !uChatId) continue;
    if ((normSid && uId === normSid) || (!normSid && sNameClean && uName === sNameClean)) {
      return uChatId;
    }
  }
  return "";
}

function findTelegramChatIdByAnyGS(ss, studentId, studentName, telegramUsername) {
  var direct = findStudentTelegramChatIdGS(ss, studentId, studentName);
  if (direct) return direct;
  var cleanUser = String(telegramUsername || "").replace(/^@/, "").trim().toLowerCase();
  var cleanName = String(studentName || "").trim();
  if (!cleanUser && !cleanName) return "";
  var uRows = getTelegramUsersSheet(ss).getDataRange().getValues();
  for (var u = 1; u < uRows.length; u++) {
    var uChatId = String(uRows[u][2] || "").trim();
    var uEnabled = String(uRows[u][5] || "true").trim().toLowerCase() !== "false";
    if (!uEnabled || !uChatId) continue;
    var uUser = String(uRows[u][3] || "").replace(/^@/, "").trim().toLowerCase();
    var uName = String(uRows[u][1] || "").trim();
    if (cleanUser && uUser && uUser === cleanUser) return uChatId;
    if (cleanName && uName && uName === cleanName) return uChatId;
  }
  return "";
}

function sendTelegramBotMessageGS(ss, chatId, text, photoUrl, tokenOverride) {
  var cfg = readTelegramConfigGS(ss);
  var token = String(tokenOverride || cfg.botToken || "").trim();
  if (!token) return { ok: false, error: "لم يتم ضبط رمز البوت (Bot Token)." };
  if (!chatId) return { ok: false, error: "لم يتم تحديد Chat ID." };
  try {
    var apiBase = "https://api.telegram.org/bot" + token;
    var endpoint = photoUrl ? (apiBase + "/sendPhoto") : (apiBase + "/sendMessage");
    var body = photoUrl
      ? { chat_id: String(chatId), photo: String(photoUrl), caption: String(text || ""), parse_mode: "HTML" }
      : { chat_id: String(chatId), text: String(text || ""), parse_mode: "HTML" };
    var resp = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });
    var code = resp.getResponseCode();
    var respText = resp.getContentText();
    var parsedResp = null;
    try { parsedResp = JSON.parse(respText); } catch (pErr) {}
    if (code >= 200 && code < 300 && (!parsedResp || parsedResp.ok !== false)) {
      return { ok: true };
    }
    var tgErrDesc = (parsedResp && parsedResp.description) ? String(parsedResp.description) : ("HTTP " + code);
    return { ok: false, error: tgErrDesc };
  } catch (tgErr) {
    Logger.log("Telegram send error: " + tgErr);
    return { ok: false, error: String(tgErr) };
  }
}

function sendTelegramBotDocumentGS(ss, chatId, pdfBlob, captionText, tokenOverride) {
  var cfg = readTelegramConfigGS(ss);
  var token = String(tokenOverride || cfg.botToken || "").trim();
  if (!token) return { ok: false, error: "لم يتم ضبط رمز البوت (Bot Token)." };
  if (!chatId) return { ok: false, error: "لم يتم تحديد Chat ID." };
  if (!pdfBlob) return { ok: false, error: "ملف PDF غير متاح." };
  try {
    var apiUrl = "https://api.telegram.org/bot" + token + "/sendDocument";
    var cleanCaption = String(captionText || "").slice(0, 1000);
    var formPayload = {
      chat_id: String(chatId),
      document: pdfBlob
    };
    if (cleanCaption) {
      formPayload.caption = cleanCaption;
      formPayload.parse_mode = "HTML";
    }
    var resp = UrlFetchApp.fetch(apiUrl, {
      method: "post",
      payload: formPayload,
      muteHttpExceptions: true
    });
    var code = resp.getResponseCode();
    var respText = resp.getContentText();
    var parsedResp = null;
    try { parsedResp = JSON.parse(respText); } catch (pErr) {}
    if (code >= 200 && code < 300 && (!parsedResp || parsedResp.ok !== false)) {
      return { ok: true };
    }
    var tgErrDesc = (parsedResp && parsedResp.description) ? String(parsedResp.description) : ("HTTP " + code);
    return { ok: false, error: tgErrDesc };
  } catch (tgDocErr) {
    Logger.log("Telegram sendDocument error: " + tgDocErr);
    return { ok: false, error: String(tgDocErr) };
  }
}

function extractDriveIdFromUrlGS(u) {
  var s = String(u || "").trim();
  if (!s) return "";
  var m1 = s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (m1 && m1[1]) return m1[1];
  var m2 = s.match(/\\/file\\/d\\/([a-zA-Z0-9_-]{15,})/);
  if (m2 && m2[1]) return m2[1];
  var m3 = s.match(/googleusercontent\\.com\\/d\\/([a-zA-Z0-9_-]{15,})/);
  if (m3 && m3[1]) return m3[1];
  return "";
}

function fetchImageAsDataUriGS(urlStr, cacheObj) {
  var clean = String(urlStr || "").replace(/&amp;/g, "&").trim();
  if (!clean || clean.indexOf("data:") === 0) return clean;
  if (cacheObj && cacheObj[clean] !== undefined) return cacheObj[clean];
  var dataUri = "";
  try {
    var driveId = extractDriveIdFromUrlGS(clean);
    if (driveId) {
      var dFile = DriveApp.getFileById(driveId);
      var dBlob = dFile.getBlob();
      var dMime = String(dBlob.getContentType() || "image/png");
      if (dMime.indexOf("image/") === 0 && dBlob.getBytes().length <= 4500000) {
        dataUri = "data:" + dMime + ";base64," + Utilities.base64Encode(dBlob.getBytes());
      }
    }
  } catch (drvErr) {}
  if (!dataUri && (clean.indexOf("https://") === 0 || clean.indexOf("http://") === 0)) {
    try {
      var imgResp = UrlFetchApp.fetch(clean, { muteHttpExceptions: true, followRedirects: true });
      if (imgResp.getResponseCode() >= 200 && imgResp.getResponseCode() < 300) {
        var fBlob = imgResp.getBlob();
        var fMime = String(fBlob.getContentType() || "image/png");
        if (fMime.indexOf("image/") === 0 && fBlob.getBytes().length <= 3500000) {
          dataUri = "data:" + fMime + ";base64," + Utilities.base64Encode(fBlob.getBytes());
        }
      }
    } catch (netErr) {}
  }
  var finalVal = dataUri || clean;
  if (cacheObj) cacheObj[clean] = finalVal;
  return finalVal;
}

function inlinePdfImagesGS(htmlStr, cacheObj) {
  var out = String(htmlStr || "");
  if (!out) return out;
  var cache = cacheObj || {};
  out = out.replace(/(<img\\b[^>]*\\bsrc\\s*=\\s*["'])([^"']+)(["'])/gi, function(m, p1, srcVal, p3) {
    return p1 + fetchImageAsDataUriGS(srcVal, cache) + p3;
  });
  out = out.replace(/(background-image\\s*:\\s*url\\(\\s*['"]?)([^'")]+)(['"]?\\s*\\))/gi, function(m, p1, urlVal, p3) {
    return p1 + fetchImageAsDataUriGS(urlVal, cache) + p3;
  });
  return out;
}

function buildTelegramPdfFileNameGS(itemObj, studentName, studentId, fallbackRawName, idx) {
  var cleanRe = new RegExp("[\\\\\\\\/?%*:|\\"<>]", "g");
  var sName = String(studentName || "").replace(cleanRe, "_").trim();
  var sId = String(studentId || "").replace(cleanRe, "_").trim();
  var kindRaw = String((itemObj && itemObj.docKind) || "").toLowerCase();
  var baseLower = String(fallbackRawName || "").toLowerCase();
  var typeAr = "مستند";
  if (kindRaw === "certificate" || baseLower.indexOf("شهادة") !== -1 || baseLower.indexOf("certificate") !== -1 || baseLower.indexOf("ประกาศนียบัตร") !== -1) {
    typeAr = "شهادة";
  } else if (kindRaw === "report" || baseLower.indexOf("تقرير") !== -1 || baseLower.indexOf("report") !== -1 || baseLower.indexOf("รายงาน") !== -1) {
    typeAr = "تقرير";
  }
  var parts = [];
  if (sName) parts.push(sName);
  if (sId) parts.push(sId);
  parts.push(typeAr);
  var joined = parts.join(" - ");
  if (itemObj && itemObj.docLang && (baseLower.indexOf("_th") !== -1 || baseLower.indexOf("_en") !== -1 || baseLower.indexOf("_ar") !== -1)) {
    joined += " (" + String(itemObj.docLang).toUpperCase() + ")";
  } else if (baseLower.indexOf("bilingual") !== -1 || baseLower.indexOf("بلغتين") !== -1) {
    joined += " (بلغتين)";
  }
  var finalBase = (joined || String(fallbackRawName || ("document_" + (idx + 1)))).replace(cleanRe, "_").trim();
  return finalBase + ".pdf";
}

function getMarkingConfigSheet(ss) {
  var sheet = ss.getSheetByName(MARKING_CONFIG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(MARKING_CONFIG_SHEET_NAME);
    sheet.appendRow(["المفتاح", "القيمة", "ملخص مرئي وروابط الصور (للقراءة)"]);
    sheet.getRange(1, 1, 1, 3).setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
    sheet.appendRow(["videoStorageProvider", "drive", ""]);
    sheet.appendRow(["driveRecordQuality", "standard", "جودة تسجيل Google Drive (fhd / high / standard)"]);
    sheet.appendRow(["cloudinaryCloudName", "", ""]);
    sheet.appendRow(["cloudinaryUploadPreset", "", ""]);
    sheet.appendRow(["cloudinaryFolder", "faseeh_marking", ""]);
    sheet.appendRow(["cloudinaryRecordQuality", "fhd", "جودة تسجيل Cloudinary (fhd / high / standard)"]);
    sheet.appendRow(["cloudinaryPlaybackQuality", "best", "جودة بث Cloudinary (best / good)"]);
    sheet.appendRow(["teacherTelegramChatId", "", ""]);
    sheet.appendRow(["notifyTeacherOnSubmission", "true", ""]);
    sheet.appendRow(["notifyStudentOnCorrection", "true", ""]);
    sheet.appendRow(["portalBaseUrl", "", ""]);
  } else if (sheet.getLastColumn() < 3) {
    sheet.getRange(1, 3).setValue("ملخص مرئي وروابط الصور (للقراءة)").setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function readMarkingConfigGS(ss) {
  var sheet = getMarkingConfigSheet(ss);
  var rows = sheet.getDataRange().getValues();
  var cfg = {
    videoStorageProvider: "drive",
    driveRecordQuality: "standard",
    cloudinaryCloudName: "",
    cloudinaryUploadPreset: "",
    cloudinaryFolder: "faseeh_marking",
    cloudinaryRecordQuality: "fhd",
    cloudinaryPlaybackQuality: "best",
    teacherTelegramChatId: "",
    notifyTeacherOnSubmission: true,
    notifyStudentOnCorrection: true,
    portalBaseUrl: "",
    presetTexts: [],
    stickers: [],
    watermark: null
  };
  for (var i = 1; i < rows.length; i++) {
    var k = String(rows[i][0] || "").trim();
    var v = String(rows[i][1] || "").trim();
    if (k === "videoStorageProvider") cfg.videoStorageProvider = (v === "cloudinary" ? "cloudinary" : "drive");
    else if (k === "driveRecordQuality" && (v === "standard" || v === "high" || v === "fhd")) cfg.driveRecordQuality = v;
    else if (k === "cloudinaryCloudName") cfg.cloudinaryCloudName = v;
    else if (k === "cloudinaryUploadPreset") cfg.cloudinaryUploadPreset = v;
    else if (k === "cloudinaryFolder" && v) cfg.cloudinaryFolder = v;
    else if (k === "cloudinaryRecordQuality" && (v === "standard" || v === "high" || v === "fhd")) cfg.cloudinaryRecordQuality = v;
    else if (k === "cloudinaryPlaybackQuality" && (v === "best" || v === "good")) cfg.cloudinaryPlaybackQuality = v;
    else if (k === "teacherTelegramChatId") cfg.teacherTelegramChatId = v;
    else if (k === "notifyTeacherOnSubmission") cfg.notifyTeacherOnSubmission = (v.toLowerCase() !== "false" && v !== "0");
    else if (k === "notifyStudentOnCorrection") cfg.notifyStudentOnCorrection = (v.toLowerCase() !== "false" && v !== "0");
    else if (k === "portalBaseUrl") cfg.portalBaseUrl = v;
    else if (k === "presetTextsJson" && v) {
      try { var pt = JSON.parse(v); if (Array.isArray(pt)) cfg.presetTexts = pt; } catch (e1) {}
    }
    else if (k === "stickersJson" && v) {
      try { var st = JSON.parse(v); if (Array.isArray(st)) cfg.stickers = st; } catch (e2) {}
    }
    else if (k === "watermarkJson" && v) {
      try { var wm = JSON.parse(v); if (wm && typeof wm === "object") cfg.watermark = wm; } catch (e3) {}
    }
  }
  return cfg;
}

function writeMarkingConfigGS(ss, cfg) {
  var sheet = getMarkingConfigSheet(ss);
  var clearCols = Math.max(3, sheet.getLastColumn());
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, clearCols).clearContent();
  }
  var providerVal = (String(cfg.videoStorageProvider || "").trim() === "cloudinary") ? "cloudinary" : "drive";
  var driveQualityVal = (cfg.driveRecordQuality === "standard" || cfg.driveRecordQuality === "high" || cfg.driveRecordQuality === "fhd") ? cfg.driveRecordQuality : "standard";
  var recQualityVal = (cfg.cloudinaryRecordQuality === "standard" || cfg.cloudinaryRecordQuality === "high" || cfg.cloudinaryRecordQuality === "fhd") ? cfg.cloudinaryRecordQuality : "fhd";
  var playQualityVal = (cfg.cloudinaryPlaybackQuality === "good" || cfg.cloudinaryPlaybackQuality === "best") ? cfg.cloudinaryPlaybackQuality : "best";
  var presetsArr = Array.isArray(cfg.presetTexts) ? cfg.presetTexts : [];
  var stickersArr = Array.isArray(cfg.stickers) ? cfg.stickers : [];

  var stickersColSummary = stickersArr.map(function(st, idx) {
    var parts = [(idx + 1) + ") " + (st.symbol || "✨") + " " + (st.label || "")];
    if (st.labelTh) parts.push("TH: " + st.labelTh);
    if (st.labelEn) parts.push("EN: " + st.labelEn);
    if (st.imageUrl) parts.push("صورة: " + st.imageUrl);
    return parts.join(" | ");
  }).join("\\n");

  var presetsColSummary = presetsArr.map(function(pr, idx) {
    var parts = [(idx + 1) + ") " + (pr.text || "")];
    if (pr.textTh) parts.push("TH: " + pr.textTh);
    if (pr.textEn) parts.push("EN: " + pr.textEn);
    return parts.join(" | ");
  }).join("\\n");

  var rows = [
    ["videoStorageProvider", providerVal, "مزود حفظ الفيديو (drive أو cloudinary)"],
    ["driveRecordQuality", driveQualityVal, "جودة تسجيل Google Drive (fhd / high / standard)"],
    ["cloudinaryCloudName", String(cfg.cloudinaryCloudName || "").trim(), ""],
    ["cloudinaryUploadPreset", String(cfg.cloudinaryUploadPreset || "").trim(), ""],
    ["cloudinaryFolder", String(cfg.cloudinaryFolder || "faseeh_marking").trim(), ""],
    ["cloudinaryRecordQuality", recQualityVal, "جودة تسجيل Cloudinary (fhd / high / standard)"],
    ["cloudinaryPlaybackQuality", playQualityVal, "جودة بث Cloudinary (best / good)"],
    ["teacherTelegramChatId", String(cfg.teacherTelegramChatId || "").trim(), ""],
    ["notifyTeacherOnSubmission", cfg.notifyTeacherOnSubmission === false ? "false" : "true", ""],
    ["notifyStudentOnCorrection", cfg.notifyStudentOnCorrection === false ? "false" : "true", ""],
    ["portalBaseUrl", String(cfg.portalBaseUrl || "").trim(), ""],
    ["presetTextsJson", JSON.stringify(presetsArr), presetsColSummary],
    ["stickersJson", JSON.stringify(stickersArr), stickersColSummary],
    ["watermarkJson", JSON.stringify(cfg.watermark && typeof cfg.watermark === "object" ? cfg.watermark : {}), "إعدادات العلامة المائية"]
  ];
  sheet.getRange(2, 1, rows.length, 3).setValues(rows);
}

function getMarkingCorrectionsSheet(ss) {
  var sheet = ss.getSheetByName(MARKING_CORRECTIONS_SHEET_NAME);
  var fullHeaders = [
    "مفتاح التسليم", "نوع التمرين", "ID المشترك", "اسم المشترك",
    "الدرس/الموضوع", "العنصر", "الحالة", "الدرجة", "التقييم",
    "ملاحظة المعلم", "الصورة المصححة", "صوت المعلم", "فيديو التصحيح",
    "اسم المعلم", "تاريخ التصحيح", "إشعار تيليغرام",
    "صور إضافية JSON", "أصوات إضافية JSON", "فيديوهات إضافية JSON",
    "رمز الاستيكر", "نص الاستيكر",
    "حالة الصورة", "درجة الصورة", "تقدير الصورة", "ملاحظة الصورة", "رمز استيكر الصورة", "نص استيكر الصورة", "روابط الصورة JSON",
    "حالة الصوت", "درجة الصوت", "تقدير الصوت", "ملاحظة الصوت", "رمز استيكر الصوت", "نص استيكر الصوت", "روابط الصوت JSON"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(MARKING_CORRECTIONS_SHEET_NAME);
    sheet.appendRow(fullHeaders);
    sheet.getRange(1, 1, 1, fullHeaders.length).setBackground("#065f46").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < fullHeaders.length) {
    var existingColCount = Math.max(16, sheet.getLastColumn());
    for (var hc = existingColCount + 1; hc <= fullHeaders.length; hc++) {
      sheet.getRange(1, hc).setValue(fullHeaders[hc - 1]).setBackground("#065f46").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

function parseJsonStrArrayGS(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(function(x) { return Boolean(String(x || "").trim()); });
  var s = String(raw || "").trim();
  if (!s) return [];
  if (s.charAt(0) === "[") {
    try {
      var parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsed.filter(function(x) { return Boolean(String(x || "").trim()); });
    } catch (e) {}
  }
  return [s];
}

function mergeUniqueStrArrayGS(baseArr, extraArr) {
  var out = [];
  var seen = {};
  var pushAll = function(arr) {
    if (!Array.isArray(arr)) return;
    for (var i = 0; i < arr.length; i++) {
      var item = String(arr[i] || "").trim();
      if (!item) continue;
      var dId = extractDriveFileIdGS(item);
      var key = dId ? ("drive:" + dId) : item;
      if (seen[key]) continue;
      seen[key] = true;
      out.push(item);
    }
  };
  pushAll(baseArr);
  pushAll(extraArr);
  return out;
}

function readMarkingCorrectionsGS(ss, filterStudentId, filterStudentName) {
  var sheet = getMarkingCorrectionsSheet(ss);
  var lastR = sheet.getLastRow();
  var list = [];
  if (lastR <= 1) return list;
  var colCount = Math.max(16, Math.min(35, sheet.getLastColumn()));
  var rows = sheet.getRange(2, 1, lastR - 1, colCount).getValues();
  var cleanId = normRegDigitsGS(filterStudentId || "");
  var cleanName = String(filterStudentName || "").trim();
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    var sKey = String(row[0] || "").trim();
    var sId = String(row[2] || "").trim();
    var sName = String(row[3] || "").trim();
    if (!sKey && !sId && !sName) continue;
    if (cleanId || cleanName) {
      var idOk = cleanId && normRegDigitsGS(sId) === cleanId;
      var nameOk = (!cleanId || !sId) && cleanName && sName === cleanName;
      if (!idOk && !nameOk) continue;
    }
    var corrImg = String(row[10] || "").trim();
    var tAud = String(row[11] || "").trim();
    var tVid = String(row[12] || "").trim();
    var addImgs = colCount >= 17 ? parseJsonStrArrayGS(row[16]) : [];
    var addAuds = colCount >= 18 ? parseJsonStrArrayGS(row[17]) : [];
    var addVids = colCount >= 19 ? parseJsonStrArrayGS(row[18]) : [];
    if (tAud) addAuds = mergeUniqueStrArrayGS([tAud], addAuds);
    if (tVid) addVids = mergeUniqueStrArrayGS([tVid], addVids);

    var imgStatus = colCount >= 22 ? String(row[21] || "").trim() : "";
    var imgScoreRaw = colCount >= 23 ? row[22] : "";
    var imgRating = colCount >= 24 ? String(row[23] || "").trim() : "";
    var imgNotes = colCount >= 25 ? String(row[24] || "").trim() : "";
    var imgStSym = colCount >= 26 ? String(row[25] || "").trim() : "";
    var imgStLbl = colCount >= 27 ? String(row[26] || "").trim() : "";
    var imgLinks = colCount >= 28 ? parseJsonStrArrayGS(row[27]) : [];

    var audStatus = colCount >= 29 ? String(row[28] || "").trim() : "";
    var audScoreRaw = colCount >= 30 ? row[29] : "";
    var audRating = colCount >= 31 ? String(row[30] || "").trim() : "";
    var audNotes = colCount >= 32 ? String(row[31] || "").trim() : "";
    var audStSym = colCount >= 33 ? String(row[32] || "").trim() : "";
    var audStLbl = colCount >= 34 ? String(row[33] || "").trim() : "";
    var audLinks = colCount >= 35 ? parseJsonStrArrayGS(row[34]) : [];

    list.push({
      id: "mc-" + (r + 2),
      submissionKey: sKey,
      exerciseType: String(row[1] || "writing").trim(),
      studentId: sId,
      studentName: sName,
      lessonSubject: String(row[4] || "").trim(),
      itemTitle: String(row[5] || "").trim(),
      status: String(row[6] || "corrected").trim(),
      score: row[7] !== "" && row[7] !== null && row[7] !== undefined ? Number(row[7]) : undefined,
      ratingLabel: String(row[8] || "").trim(),
      notes: String(row[9] || "").trim(),
      correctedImageUrl: corrImg,
      additionalImages: addImgs,
      teacherAudioUrl: tAud || addAuds[0] || "",
      teacherAudios: addAuds,
      teacherVideoUrl: tVid || addVids[0] || "",
      teacherVideos: addVids,
      stickerSymbol: colCount >= 20 ? String(row[19] || "").trim() : "",
      stickerLabel: colCount >= 21 ? String(row[20] || "").trim() : "",
      imageStatus: imgStatus || undefined,
      imageScore: imgScoreRaw !== "" && imgScoreRaw !== null && imgScoreRaw !== undefined ? Number(imgScoreRaw) : undefined,
      imageRatingLabel: imgRating || undefined,
      imageNotes: imgNotes || undefined,
      imageStickerSymbol: imgStSym || undefined,
      imageStickerLabel: imgStLbl || undefined,
      imageLinks: imgLinks,
      audioStatus: audStatus || undefined,
      audioScore: audScoreRaw !== "" && audScoreRaw !== null && audScoreRaw !== undefined ? Number(audScoreRaw) : undefined,
      audioRatingLabel: audRating || undefined,
      audioNotes: audNotes || undefined,
      audioStickerSymbol: audStSym || undefined,
      audioStickerLabel: audStLbl || undefined,
      audioLinks: audLinks,
      teacherName: String(row[13] || "").trim(),
      updatedAt: String(row[14] || "").trim(),
      telegramNotified: String(row[15] || "").trim() === "true"
    });
  }
  return list;
}

function sendTelegramRichCorrectionGS(ss, chatId, captionText, videoUrlsInput, photoUrlsInput, audioUrlsInput) {
  var cfg = readTelegramConfigGS(ss);
  var token = String(cfg.botToken || "").trim();
  if (!token || !chatId) return { ok: false, error: "missing token or chatId" };
  var apiBase = "https://api.telegram.org/bot" + token;

  var toTgDirectDriveUrl = function(rawU, kind) {
    var s = String(rawU || "").trim();
    if (!s) return "";
    if (s.indexOf("drive.google.com") !== -1) {
      var m1 = s.match(new RegExp("/file/d/([a-zA-Z0-9_-]+)"));
      var m2 = s.match(new RegExp("[?&]id=([a-zA-Z0-9_-]+)"));
      var dId = (m1 && m1[1]) ? m1[1] : ((m2 && m2[1]) ? m2[1] : "");
      if (dId) {
        return kind === "photo"
          ? ("https://drive.google.com/uc?export=view&id=" + dId)
          : ("https://drive.google.com/uc?export=download&id=" + dId);
      }
    }
    return s;
  };

  var videoList = Array.isArray(videoUrlsInput) ? videoUrlsInput.slice() : (videoUrlsInput ? [String(videoUrlsInput)] : []);
  var photoList = Array.isArray(photoUrlsInput) ? photoUrlsInput.slice() : (photoUrlsInput ? [String(photoUrlsInput)] : []);
  var audioList = Array.isArray(audioUrlsInput) ? audioUrlsInput.slice() : (audioUrlsInput ? [String(audioUrlsInput)] : []);
  var sentAny = false;
  var captionUsed = false;

  for (var vi = 0; vi < videoList.length; vi++) {
    var vOrigUrl = String(videoList[vi] || "").trim();
    if (!vOrigUrl) continue;
    var vUrlToSend = toTgDirectDriveUrl(vOrigUrl, "video");
    if (vUrlToSend.indexOf("res.cloudinary.com") !== -1 && vUrlToSend.indexOf("/video/upload/") !== -1 && vUrlToSend.indexOf("/f_mp4") === -1) {
      vUrlToSend = vUrlToSend.replace("/video/upload/", "/video/upload/f_mp4,vc_h264/");
    }
    try {
      var vResp = UrlFetchApp.fetch(apiBase + "/sendVideo", {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          chat_id: String(chatId),
          video: vUrlToSend,
          caption: !captionUsed ? String(captionText || "").slice(0, 1020) : ("🎬 فيديو توضيحي (" + (vi + 1) + ")"),
          parse_mode: "HTML",
          supports_streaming: true
        }),
        muteHttpExceptions: true
      });
      var vJson = null;
      try { vJson = JSON.parse(vResp.getContentText()); } catch (e) {}
      if (vResp.getResponseCode() >= 200 && vResp.getResponseCode() < 300 && vJson && vJson.ok) {
        sentAny = true;
        captionUsed = true;
      } else {
        var linkRes = sendTelegramBotMessageGS(ss, chatId, (!captionUsed ? String(captionText || "") + "\\n\\n" : "") + "🎬 <b>فيديو التصحيح:</b> " + vOrigUrl, "");
        if (linkRes.ok) { sentAny = true; captionUsed = true; }
      }
    } catch (vErr) {}
  }

  for (var pi = 0; pi < photoList.length; pi++) {
    var pOrigUrl = String(photoList[pi] || "").trim();
    if (!pOrigUrl) continue;
    var pUrlToSend = toTgDirectDriveUrl(pOrigUrl, "photo");
    var pCaption = !captionUsed ? String(captionText || "").slice(0, 1020) : ("🖼️ صورة مرفقة (" + (pi + 1) + ")");
    var pRes = sendTelegramBotMessageGS(ss, chatId, pCaption, pUrlToSend);
    if (pRes.ok) {
      sentAny = true;
      captionUsed = true;
    } else {
      var pLinkRes = sendTelegramBotMessageGS(ss, chatId, (!captionUsed ? String(captionText || "") + "\\n\\n" : "") + "🖼️ <b>صورة التصحيح:</b> " + pOrigUrl, "");
      if (pLinkRes.ok) { sentAny = true; captionUsed = true; }
    }
  }

  if (!captionUsed && String(captionText || "").trim()) {
    var mRes = sendTelegramBotMessageGS(ss, chatId, String(captionText || ""), "");
    if (mRes.ok) {
      sentAny = true;
      captionUsed = true;
    }
  }

  for (var ai = 0; ai < audioList.length; ai++) {
    var aOrigUrl = String(audioList[ai] || "").trim();
    if (!aOrigUrl) continue;
    var aUrlToSend = toTgDirectDriveUrl(aOrigUrl, "audio");
    try {
      var aResp = UrlFetchApp.fetch(apiBase + "/sendAudio", {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          chat_id: String(chatId),
          audio: aUrlToSend,
          caption: "🎙️ ملاحظة صوتية من المعلم" + (audioList.length > 1 ? (" (" + (ai + 1) + ")") : "")
        }),
        muteHttpExceptions: true
      });
      var aJson = null;
      try { aJson = JSON.parse(aResp.getContentText()); } catch (e) {}
      if (aResp.getResponseCode() >= 200 && aResp.getResponseCode() < 300 && aJson && aJson.ok) {
        sentAny = true;
      } else {
        var aLinkRes = sendTelegramBotMessageGS(ss, chatId, "🎙️ <b>ملاحظة المعلم الصوتية:</b> " + aOrigUrl, "");
        if (aLinkRes.ok) sentAny = true;
      }
    } catch (aErr) {}
  }
  return { ok: sentAny };
}

function notifyTeacherOnSubmissionGS(ss, info) {
  try {
    var mCfg = readMarkingConfigGS(ss);
    if (mCfg.notifyTeacherOnSubmission === false) return false;
    var tgCfg = readTelegramConfigGS(ss);
    var targetChat = String(mCfg.teacherTelegramChatId || tgCfg.adminChatId || "").trim();
    if (!targetChat || !tgCfg.botToken) return false;

    var typeAr = info.exerciseType === "writing" ? "الكتابة والخط"
      : info.exerciseType === "pronunciation" ? "النطق والتلاوة"
      : info.exerciseType === "dictation" ? "الإملاء"
      : "الفيديو التفاعلي";
    var lines = [
      "📥 <b>واجب جديد بانتظار التصحيح</b>",
      "الطالب: <b>" + String(info.studentName || "طالب") + "</b>" + (info.studentId ? (" (<code>" + info.studentId + "</code>)") : ""),
      "النوع: <b>" + typeAr + "</b>",
      "الدرس: " + String(info.lessonSubject || "—") + (info.itemTitle ? (" · " + info.itemTitle) : "")
    ];
    if (info.score !== undefined && info.score !== null && info.score !== "") {
      lines.push("النتيجة المبدئية: <b>" + info.score + "%</b>");
    }
    if (mCfg.portalBaseUrl) {
      var sep = mCfg.portalBaseUrl.indexOf("?") === -1 ? "?" : "&";
      var markLink = mCfg.portalBaseUrl.replace(/#.*$/, "") + sep + "page=marking";
      lines.push("\\n🔗 <a href=\\"" + markLink + "\\">فتح بوابة التصحيح للمعلم</a>");
    }
    var txt = lines.join("\\n");
    var res = sendTelegramBotMessageGS(ss, targetChat, txt, info.imageUrl || "");
    return Boolean(res && res.ok);
  } catch (err) {
    return false;
  }
}

function mirrorCorrectionToVideoSheetGS(ss, opts) {
  try {
    var vcSheet = getVideoCorrectionsSheet(ss);
    var lTitle = String(opts.lessonTitle || "").trim();
    var sId = String(opts.studentId || "").trim();
    var sName = String(opts.studentName || "").trim();
    if (!lTitle) return;
    var lastR = vcSheet.getLastRow();
    var targetR = -1;
    var existingRow = null;
    if (lastR > 1) {
      var rows = vcSheet.getRange(2, 1, lastR - 1, Math.max(17, vcSheet.getLastColumn())).getValues();
      for (var r = 0; r < rows.length; r++) {
        var rTitle = String(rows[r][0] || "").trim();
        var rId = normRegDigitsGS(rows[r][1] || "");
        var rName = String(rows[r][2] || "").trim();
        var stMatch = (sId && rId === normRegDigitsGS(sId)) || ((!sId || !rId) && sName && rName === sName);
        if (stMatch && rTitle === lTitle) {
          targetR = r + 2;
          existingRow = rows[r];
          break;
        }
      }
    }
    var mode = String(opts.saveMode || "full").trim();
    var imgDone = mode === "image_only" || mode === "append_image" || mode === "append_both" || mode === "full";
    var audDone = mode === "audio_only" || mode === "append_audio" || mode === "append_both" || mode === "full";

    var imgBadge = opts.imageStatus === "retry" ? "يحتاج إعادة" : (opts.imageRatingLabel || (opts.status === "retry" ? "يحتاج إعادة" : (opts.ratingLabel || "ممتاز")));
    var audBadge = opts.audioStatus === "retry" ? "يحتاج إعادة" : (opts.audioRatingLabel || (opts.status === "retry" ? "يحتاج إعادة" : (opts.ratingLabel || "ممتاز")));

    var imgStickerLine = opts.imageStickerText ? (opts.imageStickerText + "\\n") : "";
    var audStickerLine = opts.audioStickerText ? (opts.audioStickerText + "\\n") : "";
    var imgNotesFull = imgStickerLine + String(opts.imageNotes || opts.notes || "");
    var audNotesFull = audStickerLine + String(opts.audioNotes || opts.notes || "");

    var prevImgStatus = existingRow ? String(existingRow[3] || "").trim() : "";
    var prevImgScore = existingRow ? String(existingRow[4] || "").trim() : "";
    var prevCorrImg = existingRow ? String(existingRow[5] || "").trim() : "";
    var prevAddImgs = existingRow ? parseJsonStrArrayGS(existingRow[6]) : [];
    var prevImgDate = existingRow ? String(existingRow[7] || "").trim() : "";
    var prevImgNotes = existingRow ? String(existingRow[8] || "").trim() : "";
    var prevImgLinks = existingRow && existingRow.length >= 16 ? parseJsonStrArrayGS(existingRow[15]) : [];

    var prevAudStatus = existingRow ? String(existingRow[9] || "").trim() : "";
    var prevAudScore = existingRow ? String(existingRow[10] || "").trim() : "";
    var prevTAuds = existingRow ? parseJsonStrArrayGS(existingRow[11]) : [];
    var prevTVids = existingRow ? parseJsonStrArrayGS(existingRow[12]) : [];
    var prevAudDate = existingRow ? String(existingRow[13] || "").trim() : "";
    var prevAudNotes = existingRow ? String(existingRow[14] || "").trim() : "";
    var prevAudLinks = existingRow && existingRow.length >= 17 ? parseJsonStrArrayGS(existingRow[16]) : [];

    var rowImgStatus = imgDone ? ((opts.correctedImageUrl || (opts.additionalImages && opts.additionalImages.length > 0) || opts.imageScore !== "" || opts.imageNotes) ? imgBadge : prevImgStatus) : prevImgStatus;
    var rowImgScore = imgDone ? (opts.imageScore !== "" && opts.imageScore !== undefined ? String(opts.imageScore) : prevImgScore) : prevImgScore;
    var rowCorrImg = imgDone ? (opts.correctedImageUrl !== undefined ? opts.correctedImageUrl : prevCorrImg) : prevCorrImg;
    var rowAddImgs = imgDone ? (Array.isArray(opts.additionalImages) ? opts.additionalImages : prevAddImgs) : prevAddImgs;
    var rowImgDate = imgDone ? (opts.nowStr || prevImgDate) : prevImgDate;
    var rowImgNotes = imgDone ? (imgNotesFull || prevImgNotes) : prevImgNotes;
    var rowImgLinks = imgDone ? (Array.isArray(opts.imageLinks) ? opts.imageLinks : prevImgLinks) : prevImgLinks;

    var rowAudStatus = audDone ? (((opts.teacherAudios && opts.teacherAudios.length > 0) || opts.audioScore !== "" || opts.audioNotes) ? audBadge : prevAudStatus) : prevAudStatus;
    var rowAudScore = audDone ? (opts.audioScore !== "" && opts.audioScore !== undefined ? String(opts.audioScore) : prevAudScore) : prevAudScore;
    var rowTAuds = audDone ? (Array.isArray(opts.teacherAudios) ? opts.teacherAudios : prevTAuds) : prevTAuds;
    var rowTVids = (imgDone || audDone) ? (Array.isArray(opts.teacherVideos) ? opts.teacherVideos : prevTVids) : prevTVids;
    var rowAudDate = audDone ? (opts.nowStr || prevAudDate) : prevAudDate;
    var rowAudNotes = audDone ? (audNotesFull || prevAudNotes) : prevAudNotes;
    var rowAudLinks = audDone ? (Array.isArray(opts.audioLinks) ? opts.audioLinks : prevAudLinks) : prevAudLinks;

    var rowData = [
      lTitle, sId, sName,
      rowImgStatus, rowImgScore, rowCorrImg, JSON.stringify(rowAddImgs || []), rowImgDate, rowImgNotes,
      rowAudStatus, rowAudScore, JSON.stringify(rowTAuds || []), JSON.stringify(rowTVids || []), rowAudDate, rowAudNotes,
      JSON.stringify(rowImgLinks || []), JSON.stringify(rowAudLinks || [])
    ];
    if (targetR !== -1) {
      vcSheet.getRange(targetR, 1, 1, 17).setValues([rowData]);
    } else {
      vcSheet.appendRow(rowData);
    }
  } catch (mirErr) {}
}

function upsertMarkingCorrectionGS(ss, item, defaultTeacherName) {
  var mcSheet = getMarkingCorrectionsSheet(ss);
  var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Bangkok", "yyyy/MM/dd HH:mm:ss");
  var sKey = String(item.submissionKey || "").trim();
  var exType = String(item.exerciseType || "video").trim();
  var sId = String(item.studentId || "").trim();
  var sName = String(item.studentName || "").trim();
  var lSubj = String(item.lessonSubject || "").trim();
  var iTitle = String(item.itemTitle || "").trim();
  var saveMode = String(item.saveMode || "full").trim();

  var lastR = mcSheet.getLastRow();
  var targetRow = -1;
  var prev = null;
  if (lastR > 1 && sKey) {
    var keysCol = mcSheet.getRange(2, 1, lastR - 1, 1).getValues();
    for (var k = 0; k < keysCol.length; k++) {
      if (String(keysCol[k][0] || "").trim() === sKey) {
        targetRow = k + 2;
        var prevCols = Math.max(21, Math.min(35, mcSheet.getLastColumn()));
        prev = mcSheet.getRange(targetRow, 1, 1, prevCols).getValues()[0];
        break;
      }
    }
  }

  var prevCorrImg = prev ? String(prev[10] || "").trim() : "";
  var prevTAudio = prev ? String(prev[11] || "").trim() : "";
  var prevTVideo = prev ? String(prev[12] || "").trim() : "";
  var prevAddImgs = prev && prev.length >= 17 ? parseJsonStrArrayGS(prev[16]) : [];
  var prevTAuds = prev && prev.length >= 18 ? parseJsonStrArrayGS(prev[17]) : [];
  var prevTVids = prev && prev.length >= 19 ? parseJsonStrArrayGS(prev[18]) : [];
  var prevStSym = prev && prev.length >= 20 ? String(prev[19] || "").trim() : "";
  var prevStLbl = prev && prev.length >= 21 ? String(prev[20] || "").trim() : "";

  var prevImgStatus = prev && prev.length >= 22 ? String(prev[21] || "").trim() : "";
  var prevImgScore = prev && prev.length >= 23 && prev[22] !== "" ? prev[22] : "";
  var prevImgRating = prev && prev.length >= 24 ? String(prev[23] || "").trim() : "";
  var prevImgNotes = prev && prev.length >= 25 ? String(prev[24] || "").trim() : "";
  var prevImgStSym = prev && prev.length >= 26 ? String(prev[25] || "").trim() : "";
  var prevImgStLbl = prev && prev.length >= 27 ? String(prev[26] || "").trim() : "";
  var prevImgLinks = prev && prev.length >= 28 ? parseJsonStrArrayGS(prev[27]) : [];

  var prevAudStatus = prev && prev.length >= 29 ? String(prev[28] || "").trim() : "";
  var prevAudScore = prev && prev.length >= 30 && prev[29] !== "" ? prev[29] : "";
  var prevAudRating = prev && prev.length >= 31 ? String(prev[30] || "").trim() : "";
  var prevAudNotes = prev && prev.length >= 32 ? String(prev[31] || "").trim() : "";
  var prevAudStSym = prev && prev.length >= 33 ? String(prev[32] || "").trim() : "";
  var prevAudStLbl = prev && prev.length >= 34 ? String(prev[33] || "").trim() : "";
  var prevAudLinks = prev && prev.length >= 35 ? parseJsonStrArrayGS(prev[34]) : [];

  // Incoming parsed values
  var incCorrImg = String(item.correctedImageUrl || "").trim();
  var incAddImgs = mergeUniqueStrArrayGS([], parseJsonStrArrayGS(item.additionalImages));
  var incImgLinks = parseJsonStrArrayGS(item.imageLinks);

  var incTAuds = parseJsonStrArrayGS(item.teacherAudios);
  var incTAudio = String(item.teacherAudioUrl || "").trim();
  if (incTAudio && incTAuds.indexOf(incTAudio) === -1) incTAuds.unshift(incTAudio);
  var incAudLinks = parseJsonStrArrayGS(item.audioLinks);

  var incTVids = mergeUniqueStrArrayGS([], parseJsonStrArrayGS(item.teacherVideos));
  var incTVideo = String(item.teacherVideoUrl || "").trim();
  if (incTVideo) incTVids = mergeUniqueStrArrayGS([incTVideo], incTVids);

  var incImgStatus = String(item.imageStatus || (saveMode === "image_only" ? item.status : "") || "").trim();
  var incImgScore = (item.imageScore !== undefined && item.imageScore !== null && item.imageScore !== "") ? Number(item.imageScore) : "";
  var incImgRating = String(item.imageRatingLabel || (saveMode === "image_only" ? item.ratingLabel : "") || "").trim();
  var incImgNotes = String(item.imageNotes !== undefined ? item.imageNotes : (saveMode === "image_only" || saveMode === "append_image" || saveMode === "append_both" ? item.notes : "") || "").trim();
  var incImgStSym = String(item.imageStickerSymbol || (saveMode === "image_only" || saveMode === "append_image" || saveMode === "append_both" ? item.stickerSymbol : "") || "").trim();
  var incImgStLbl = String(item.imageStickerLabel || (saveMode === "image_only" || saveMode === "append_image" || saveMode === "append_both" ? item.stickerLabel : "") || "").trim();

  var incAudStatus = String(item.audioStatus || (saveMode === "audio_only" ? item.status : "") || "").trim();
  var incAudScore = (item.audioScore !== undefined && item.audioScore !== null && item.audioScore !== "") ? Number(item.audioScore) : "";
  var incAudRating = String(item.audioRatingLabel || (saveMode === "audio_only" ? item.ratingLabel : "") || "").trim();
  var incAudNotes = String(item.audioNotes !== undefined ? item.audioNotes : (saveMode === "audio_only" || saveMode === "append_audio" || saveMode === "append_both" ? item.notes : "") || "").trim();
  var incAudStSym = String(item.audioStickerSymbol || (saveMode === "audio_only" || saveMode === "append_audio" || saveMode === "append_both" ? item.stickerSymbol : "") || "").trim();
  var incAudStLbl = String(item.audioStickerLabel || (saveMode === "audio_only" || saveMode === "append_audio" || saveMode === "append_both" ? item.stickerLabel : "") || "").trim();

  var corrImg = prevCorrImg;
  var addImgs = prevAddImgs.slice();
  var imgLinks = prevImgLinks.slice();
  var tAudio = prevTAudio;
  var tAudios = prevTAuds.slice();
  var audLinks = prevAudLinks.slice();
  var tVideo = prevTVideo;
  var tVideos = prevTVids.slice();

  var finalImgStatus = prevImgStatus;
  var finalImgScore = prevImgScore;
  var finalImgRating = prevImgRating;
  var finalImgNotes = prevImgNotes;
  var finalImgStSym = prevImgStSym;
  var finalImgStLbl = prevImgStLbl;

  var finalAudStatus = prevAudStatus;
  var finalAudScore = prevAudScore;
  var finalAudRating = prevAudRating;
  var finalAudNotes = prevAudNotes;
  var finalAudStSym = prevAudStSym;
  var finalAudStLbl = prevAudStLbl;

  if (saveMode === "image_only") {
    corrImg = incCorrImg || prevCorrImg;
    addImgs = Array.isArray(item.additionalImages)
      ? incAddImgs
      : mergeUniqueStrArrayGS(prevAddImgs, incAddImgs);
    imgLinks = Array.isArray(item.imageLinks) ? incImgLinks : prevImgLinks;
    if (Array.isArray(item.teacherVideos)) {
      tVideos = mergeUniqueStrArrayGS([], incTVids);
      tVideo = incTVideo || tVideos[0] || "";
    } else if (incTVids.length > 0) {
      tVideos = mergeUniqueStrArrayGS(prevTVids, incTVids);
      if (!tVideo && tVideos.length > 0) tVideo = tVideos[0];
    }
    finalImgStatus = incImgStatus || "corrected";
    if (incImgScore !== "") finalImgScore = incImgScore;
    finalImgRating = incImgRating || prevImgRating;
    finalImgNotes = incImgNotes;
    if (incImgStSym) finalImgStSym = incImgStSym;
    if (incImgStLbl) finalImgStLbl = incImgStLbl;
  } else if (saveMode === "audio_only") {
    tAudios = Array.isArray(item.teacherAudios)
      ? incTAuds
      : (incTAuds.length > 0 ? incTAuds : prevTAuds);
    tAudio = incTAudio || (tAudios[0] || (Array.isArray(item.teacherAudios) ? "" : prevTAudio));
    audLinks = Array.isArray(item.audioLinks) ? incAudLinks : prevAudLinks;
    if (Array.isArray(item.teacherVideos)) {
      tVideos = mergeUniqueStrArrayGS([], incTVids);
      tVideo = incTVideo || tVideos[0] || "";
    } else if (incTVids.length > 0) {
      tVideos = mergeUniqueStrArrayGS(prevTVids, incTVids);
      if (!tVideo && tVideos.length > 0) tVideo = tVideos[0];
    }
    finalAudStatus = incAudStatus || "corrected";
    if (incAudScore !== "") finalAudScore = incAudScore;
    finalAudRating = incAudRating || prevAudRating;
    finalAudNotes = incAudNotes;
    if (incAudStSym) finalAudStSym = incAudStSym;
    if (incAudStLbl) finalAudStLbl = incAudStLbl;
  } else if (saveMode === "append_image") {
    addImgs = mergeUniqueStrArrayGS(prevAddImgs, incAddImgs);
    imgLinks = mergeUniqueStrArrayGS(prevImgLinks, incImgLinks);
    tVideos = mergeUniqueStrArrayGS(prevTVids, incTVids);
    if (!tVideo && tVideos.length > 0) tVideo = tVideos[0];
    if (!finalImgStatus) finalImgStatus = incImgStatus || "corrected";
    if (incImgNotes) finalImgNotes = prevImgNotes ? (prevImgNotes + "\\n" + incImgNotes) : incImgNotes;
    if (incImgStSym) finalImgStSym = incImgStSym;
    if (incImgStLbl) finalImgStLbl = incImgStLbl;
  } else if (saveMode === "append_audio") {
    tAudios = mergeUniqueStrArrayGS(prevTAuds, incTAuds);
    tAudio = prevTAudio || (tAudios[0] || "");
    audLinks = mergeUniqueStrArrayGS(prevAudLinks, incAudLinks);
    if (incTVids.length > 0) tVideos = mergeUniqueStrArrayGS(prevTVids, incTVids);
    if (!tVideo && tVideos.length > 0) tVideo = tVideos[0];
    if (!finalAudStatus) finalAudStatus = incAudStatus || "corrected";
    if (incAudNotes) finalAudNotes = prevAudNotes ? (prevAudNotes + "\\n" + incAudNotes) : incAudNotes;
    if (incAudStSym) finalAudStSym = incAudStSym;
    if (incAudStLbl) finalAudStLbl = incAudStLbl;
  } else if (saveMode === "append_both") {
    addImgs = mergeUniqueStrArrayGS(prevAddImgs, incAddImgs);
    imgLinks = mergeUniqueStrArrayGS(prevImgLinks, incImgLinks);
    if (!finalImgStatus && (addImgs.length > 0 || imgLinks.length > 0 || incImgNotes || incTVids.length > 0)) finalImgStatus = incImgStatus || "corrected";
    if (incImgNotes) finalImgNotes = prevImgNotes ? (prevImgNotes + "\\n" + incImgNotes) : incImgNotes;
    if (incImgStSym) finalImgStSym = incImgStSym;
    if (incImgStLbl) finalImgStLbl = incImgStLbl;

    tAudios = mergeUniqueStrArrayGS(prevTAuds, incTAuds);
    tAudio = prevTAudio || (tAudios[0] || "");
    audLinks = mergeUniqueStrArrayGS(prevAudLinks, incAudLinks);
    if (!finalAudStatus && (tAudios.length > 0 || audLinks.length > 0 || incAudNotes)) finalAudStatus = incAudStatus || "corrected";
    if (incAudNotes) finalAudNotes = prevAudNotes ? (prevAudNotes + "\\n" + incAudNotes) : incAudNotes;
    if (incAudStSym) finalAudStSym = incAudStSym;
    if (incAudStLbl) finalAudStLbl = incAudStLbl;

    if (incTVids.length > 0) tVideos = mergeUniqueStrArrayGS(prevTVids, incTVids);
    if (!tVideo && tVideos.length > 0) tVideo = tVideos[0];
  } else {
    // Full save mode
    corrImg = item.correctedImageUrl !== undefined ? incCorrImg : prevCorrImg;
    addImgs = incAddImgs;
    imgLinks = incImgLinks;
    tAudio = incTAudio || (incTAuds[0] || "");
    tAudios = incTAuds;
    audLinks = incAudLinks;
    tVideo = incTVideo || (incTVids[0] || "");
    tVideos = incTVids;
    finalImgStatus = incImgStatus || (corrImg || addImgs.length > 0 || incImgNotes || incImgScore !== "" ? String(item.status || "corrected") : prevImgStatus);
    if (incImgScore !== "") finalImgScore = incImgScore;
    if (incImgRating) finalImgRating = incImgRating;
    if (incImgNotes) finalImgNotes = incImgNotes;
    if (incImgStSym) finalImgStSym = incImgStSym;
    if (incImgStLbl) finalImgStLbl = incImgStLbl;
    finalAudStatus = incAudStatus || (tAudio || tAudios.length > 0 || incAudNotes || incAudScore !== "" ? String(item.status || "corrected") : prevAudStatus);
    if (incAudScore !== "") finalAudScore = incAudScore;
    if (incAudRating) finalAudRating = incAudRating;
    if (incAudNotes) finalAudNotes = incAudNotes;
    if (incAudStSym) finalAudStSym = incAudStSym;
    if (incAudStLbl) finalAudStLbl = incAudStLbl;
  }

  var stStatus = (finalImgStatus === "retry" || finalAudStatus === "retry") ? "retry" : String(item.status || (prev ? prev[6] : "corrected") || "corrected").trim();
  var scVal = (item.score !== undefined && item.score !== null && item.score !== "")
    ? Number(item.score)
    : (finalImgScore !== "" && finalAudScore !== "")
      ? Math.round((Number(finalImgScore) + Number(finalAudScore)) / 2)
      : (finalImgScore !== "" ? Number(finalImgScore) : (finalAudScore !== "" ? Number(finalAudScore) : (prev && prev[7] !== "" ? Number(prev[7]) : "")));
  var ratLabel = String(item.ratingLabel || finalImgRating || finalAudRating || (prev ? prev[8] : "") || "").trim();
  var combinedNotesParts = [];
  if (finalImgNotes) combinedNotesParts.push("🖼️ " + finalImgNotes);
  if (finalAudNotes) combinedNotesParts.push("🎙️ " + finalAudNotes);
  var notesStr = combinedNotesParts.length > 0 ? combinedNotesParts.join("\\n") : String(item.notes || (prev ? prev[9] : "") || "").trim();

  var stSym = String(item.stickerSymbol || finalImgStSym || finalAudStSym || prevStSym || "").trim();
  var stLbl = String(item.stickerLabel || finalImgStLbl || finalAudStLbl || prevStLbl || "").trim();
  var imgStickerHeader = (finalImgStSym || finalImgStLbl) ? ((finalImgStSym ? finalImgStSym + " " : "") + finalImgStLbl).trim() : "";
  var audStickerHeader = (finalAudStSym || finalAudStLbl) ? ((finalAudStSym ? finalAudStSym + " " : "") + finalAudStLbl).trim() : "";
  var stickerHeader = imgStickerHeader || audStickerHeader || ((stSym || stLbl) ? ((stSym ? stSym + " " : "") + stLbl).trim() : "");
  var tName = String(item.teacherName || defaultTeacherName || "المعلم").trim();

  var tgSent = false;
  var mCfg = readMarkingConfigGS(ss);
  var tgCfgMark = readTelegramConfigGS(ss);
  if (item.sendTelegram !== false && mCfg.notifyStudentOnCorrection !== false) {
    var stuChatId = findStudentTelegramChatIdGS(ss, sId, sName);
    if (stuChatId) {
      var stuLang = getStudentPreferredLangGS(ss, sId, sName);
      var includeExtraImgs = item.telegramIncludeExtraImages === true;
      var includeVid = item.telegramIncludeVideo === true;
      var includeAud = item.telegramIncludeAudio === true;

      var isAppendMode = (saveMode === "append_image" || saveMode === "append_audio" || saveMode === "append_both");
      var localizedStatusBadge = stStatus === "retry"
        ? (stuLang === "th" ? "🔄 กรุณาส่งงานใหม่อีกครั้ง" : stuLang === "en" ? "🔄 Retry Requested" : "🔄 مطلوب إعادة المحاولة")
        : isAppendMode
          ? (stuLang === "th" ? "📌 คำอธิบายและสื่อเพิ่มเติมจากครู" : stuLang === "en" ? "📌 New Teacher Feedback & Materials" : "📌 توضيحات ومرفقات جديدة من المعلم")
          : (stuLang === "th" ? "✅ ตรวจการบ้านเรียบร้อยแล้ว" : stuLang === "en" ? "✅ Homework Graded & Approved" : "✅ تم التصحيح والاعتماد");

      var tplKey = (saveMode === "image_only" || saveMode === "append_image")
        ? "student_marking_image"
        : (saveMode === "audio_only" || saveMode === "append_audio")
          ? "student_marking_audio"
          : "student_marking_full";

      var hasExtraImagesOrLinks = (addImgs.length > 0 || imgLinks.length > 0);
      var hasTeacherVids = (tVideos.length > 0);
      var hasTeacherAuds = (tAudios.length > 0 || audLinks.length > 0);
      var attNoticeLines = [];
      if (hasExtraImagesOrLinks && (saveMode === "image_only" || saveMode === "append_image" || saveMode === "append_both" || saveMode === "full")) {
        attNoticeLines.push(
          stuLang === "th"
            ? "🖼️ มีภาพ/ลิงก์อธิบายเพิ่มเติมในหน้าบทเรียนของคุณ"
            : stuLang === "en"
              ? "🖼️ Clarifying images/links are available on your lesson page"
              : ("🖼️ توجد صور/روابط توضيحية في صفحتك" + (includeExtraImgs ? " (مُرفقة هنا أيضاً)" : " (افتح المنصة للمشاهدة)"))
        );
      }
      if (hasTeacherVids && (saveMode === "image_only" || saveMode === "append_image" || saveMode === "append_both" || saveMode === "full")) {
        attNoticeLines.push(
          stuLang === "th"
            ? "🎬 มีวิดีโออธิบายเพิ่มเติม (" + tVideos.length + ") ในหน้าบทเรียนของคุณ"
            : stuLang === "en"
              ? "🎬 Explanation video (" + tVideos.length + ") is available on your page"
              : ("🎬 يوجد فيديو شرح توضيحي (" + tVideos.length + ") في صفحتك بالمنصة" + (includeVid ? " (مُرفق هنا)" : ""))
        );
      }
      if (hasTeacherAuds && (saveMode === "audio_only" || saveMode === "append_audio" || saveMode === "append_both" || saveMode === "full")) {
        attNoticeLines.push(
          stuLang === "th"
            ? "🎙️ มีข้อความเสียงจากครูในหน้าบทเรียนของคุณ"
            : stuLang === "en"
              ? "🎙️ Teacher audio feedback is available on your page"
              : ("🎙️ توجد ملاحظة صوتية من المعلم في صفحتك بالمنصة" + (includeAud ? " (مُرفقة هنا)" : ""))
        );
      }
      if ((saveMode === "append_image" || saveMode === "append_both") && imgLinks.length > 0) {
        attNoticeLines.push("🔗 " + imgLinks.slice(-3).join(" | "));
      }
      if ((saveMode === "append_audio" || saveMode === "append_both") && audLinks.length > 0) {
        attNoticeLines.push("🔗 " + audLinks.slice(-3).join(" | "));
      }

      var localizedRetry = item.allowRetry
        ? (stuLang === "th" ? "🔓 ครูเปิดโอกาสให้คุณส่งงานเพิ่มเติมในระบบแล้ว" : stuLang === "en" ? "🔓 An additional attempt has been unlocked for you on the platform." : "🔓 تم فتح محاولة إضافية لك في المنصة.")
        : "";

      var homeLinkRaw = String(mCfg.portalBaseUrl || item.portalBaseUrl || "").trim().replace(/#.*$/, "");
      var localizedPortalLink = (homeLinkRaw.indexOf("http") === 0)
        ? (stuLang === "th"
            ? ("🔗 <a href=\\"" + homeLinkRaw + "\\">เข้าสู่หน้าหลักเพื่อตรวจสอบผลการตรวจทันที</a>")
            : stuLang === "en"
              ? ("🔗 <a href=\\"" + homeLinkRaw + "\\">Open the platform home page to review feedback</a>")
              : ("🔗 <a href=\\"" + homeLinkRaw + "\\">الدخول المباشر إلى الصفحة الرئيسية لمراجعة التصحيح</a>"))
        : "";

      var lessonDisplay = (lSubj || "—") + (iTitle ? (" — " + iTitle) : "");
      var imgScoreStr = finalImgScore !== "" ? (String(finalImgScore) + (finalImgRating ? (" (" + finalImgRating + ")") : "")) : "—";
      var audScoreStr = finalAudScore !== "" ? (String(finalAudScore) + (finalAudRating ? (" (" + finalAudRating + ")") : "")) : "—";
      var imgNotesDisplay = finalImgNotes || (stuLang === "th" ? "ไม่มีหมายเหตุ" : stuLang === "en" ? "No notes" : "لا توجد ملاحظات");
      var audNotesDisplay = finalAudNotes || (stuLang === "th" ? "ไม่มีหมายเหตุ" : stuLang === "en" ? "No notes" : "لا توجد ملاحظات");

      var tplRendered = renderTelegramTemplateGS(ss, tgCfgMark, tplKey, {
        statusBadge: localizedStatusBadge,
        stickerHeader: stickerHeader,
        studentId: sId,
        studentName: sName || (stuLang === "th" ? "ผู้เรียน" : stuLang === "en" ? "Student" : "طالبنا الكريم"),
        lessonTitle: lessonDisplay,
        imageScore: imgScoreStr,
        imageRating: finalImgRating || "—",
        imageNotes: imgNotesDisplay,
        audioScore: audScoreStr,
        audioRating: finalAudRating || "—",
        audioNotes: audNotesDisplay,
        attachmentsNotice: attNoticeLines.join("\\n"),
        retryNotice: localizedRetry,
        teacherName: tName,
        portalLink: localizedPortalLink
      }, true, stuLang);

      if (tplRendered.enabled) {
        var finalCaptionText = String(tplRendered.text || "")
          .replace(/[ \\t]+\\n/g, "\\n")
          .replace(/(\\n[ \\t]*){2,}/g, "\\n")
          .trim();

        var tgVideos = [];
        if (includeVid && (saveMode === "image_only" || saveMode === "append_image" || saveMode === "audio_only" || saveMode === "append_audio" || saveMode === "append_both" || saveMode === "full")) {
          tgVideos = incTVids.length > 0 ? incTVids : (saveMode === "full" ? tVideos : []);
        }

        var tgPhotos = [];
        if (saveMode === "image_only" || saveMode === "append_image" || saveMode === "append_both" || saveMode === "full") {
          // Blackboard annotated image always sends automatically when present
          if (incCorrImg) tgPhotos.push(incCorrImg);
          else if ((saveMode === "full" || saveMode === "image_only") && corrImg) tgPhotos.push(corrImg);
          // Additional clarifying photos send ONLY when explicitly enabled
          if (includeExtraImgs) {
            tgPhotos = mergeUniqueStrArrayGS(tgPhotos, incAddImgs);
          }
        }

        var tgAudios = [];
        if (includeAud && (saveMode === "audio_only" || saveMode === "append_audio" || saveMode === "append_both" || saveMode === "full")) {
          tgAudios = incTAuds.length > 0 ? incTAuds : (saveMode === "full" ? tAudios : []);
        }

        tgSent = sendTelegramRichCorrectionGS(ss, stuChatId, finalCaptionText, tgVideos, tgPhotos, tgAudios).ok;
      }
    }
  }

  if (item.allowRetry && (sId || sName)) {
    try {
      var rSheet = getRetriesSheet(ss);
      var rLast = rSheet.getLastRow();
      if (rLast > 1) {
        var rRows = rSheet.getRange(2, 1, rLast - 1, 5).getValues();
        for (var ri = 0; ri < rRows.length; ri++) {
          var rowSid = normRegDigitsGS(rRows[ri][0]);
          var rowSname = String(rRows[ri][1] || "").trim();
          var rowMode = String(rRows[ri][2] || "").trim();
          var stMatched = (sId && rowSid === normRegDigitsGS(sId)) || (!sId && sName && rowSname === sName);
          if (stMatched && (!exType || rowMode === exType)) {
            rSheet.getRange(ri + 2, 5).setValue(0);
          }
        }
      }
    } catch (retErr) {}
  }

  if (exType === "video") {
    mirrorCorrectionToVideoSheetGS(ss, {
      lessonTitle: iTitle || lSubj,
      studentId: sId,
      studentName: sName,
      saveMode: saveMode,
      status: stStatus,
      score: scVal,
      ratingLabel: ratLabel,
      notes: notesStr,
      imageStatus: finalImgStatus,
      imageScore: finalImgScore,
      imageRatingLabel: finalImgRating,
      imageNotes: finalImgNotes,
      imageStickerText: imgStickerHeader,
      imageLinks: imgLinks,
      audioStatus: finalAudStatus,
      audioScore: finalAudScore,
      audioRatingLabel: finalAudRating,
      audioNotes: finalAudNotes,
      audioStickerText: audStickerHeader,
      audioLinks: audLinks,
      correctedImageUrl: corrImg,
      additionalImages: addImgs,
      teacherAudios: tAudios,
      teacherVideos: tVideos,
      nowStr: nowStr
    });
  }

  var rowArr = [
    sKey, exType, sId, sName, lSubj, iTitle,
    stStatus, scVal, ratLabel, notesStr,
    corrImg, tAudio, tVideo, tName, nowStr, tgSent ? "true" : "false",
    JSON.stringify(addImgs), JSON.stringify(tAudios), JSON.stringify(tVideos),
    stSym, stLbl,
    finalImgStatus, finalImgScore, finalImgRating, finalImgNotes, finalImgStSym, finalImgStLbl, JSON.stringify(imgLinks),
    finalAudStatus, finalAudScore, finalAudRating, finalAudNotes, finalAudStSym, finalAudStLbl, JSON.stringify(audLinks)
  ];
  if (targetRow !== -1) {
    mcSheet.getRange(targetRow, 1, 1, 35).setValues([rowArr]);
  } else {
    mcSheet.appendRow(rowArr);
  }
  return {
    id: "mc-" + (targetRow !== -1 ? targetRow : mcSheet.getLastRow()),
    submissionKey: sKey,
    exerciseType: exType,
    studentId: sId,
    studentName: sName,
    lessonSubject: lSubj,
    itemTitle: iTitle,
    status: stStatus,
    score: scVal === "" ? undefined : Number(scVal),
    ratingLabel: ratLabel,
    notes: notesStr,
    correctedImageUrl: corrImg,
    additionalImages: addImgs,
    teacherAudioUrl: tAudio,
    teacherAudios: tAudios,
    teacherVideoUrl: tVideo,
    teacherVideos: tVideos,
    stickerSymbol: stSym,
    stickerLabel: stLbl,
    imageStatus: finalImgStatus || undefined,
    imageScore: finalImgScore === "" ? undefined : Number(finalImgScore),
    imageRatingLabel: finalImgRating || undefined,
    imageNotes: finalImgNotes || undefined,
    imageStickerSymbol: finalImgStSym || undefined,
    imageStickerLabel: finalImgStLbl || undefined,
    imageLinks: imgLinks,
    audioStatus: finalAudStatus || undefined,
    audioScore: finalAudScore === "" ? undefined : Number(finalAudScore),
    audioRatingLabel: finalAudRating || undefined,
    audioNotes: finalAudNotes || undefined,
    audioStickerSymbol: finalAudStSym || undefined,
    audioStickerLabel: finalAudStLbl || undefined,
    audioLinks: audLinks,
    saveMode: saveMode,
    teacherName: tName,
    updatedAt: nowStr,
    telegramNotified: tgSent
  };
}

function buildStudentAchievementSummaryGS(ss, studentId, studentName) {
  var cleanId = normRegDigitsGS(studentId || "");
  var cleanName = String(studentName || "").trim();
  var matchesStudent = function(rowIdRaw, rowNameRaw) {
    var rId = normRegDigitsGS(rowIdRaw || "");
    var rNm = String(rowNameRaw || "").trim();
    if (cleanId && rId) return rId === cleanId;
    if (cleanName && rNm) return rNm === cleanName || normRegArabicGS(rNm) === normRegArabicGS(cleanName);
    return false;
  };
  var nowFormatted = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Bangkok", "yyyy/MM/dd HH:mm");

  // 1) Interactive Video
  var allVideoLessons = readVideoLessonsListGS(ss);
  var vaSh = getVideoAnswersSheet(ss);
  var vaRows = vaSh.getLastRow() > 1 ? vaSh.getRange(2, 1, vaSh.getLastRow() - 1, Math.max(13, vaSh.getLastColumn())).getValues() : [];
  var stuVideoMap = {};
  for (var vri = 0; vri < vaRows.length; vri++) {
    var vRow = vaRows[vri];
    if (!matchesStudent(vRow[1], vRow[2])) continue;
    var vLid = String(vRow[3] || "").trim();
    var vTitle = String(vRow[5] || "").trim();
    var pAns = {};
    try { if (vRow[9]) pAns = JSON.parse(String(vRow[9])); } catch (e) {}
    var ansCount = 0;
    for (var ak in pAns) { if (Object.prototype.hasOwnProperty.call(pAns, ak)) ansCount++; }
    var recObj = {
      lessonId: vLid,
      lessonTitle: vTitle,
      topic: String(vRow[4] || "").trim(),
      completed: String(vRow[6] || "").trim(),
      videoScore: Number(vRow[7] || 0),
      answeredCount: ansCount,
      hasImage: Boolean(String(vRow[11] || "").trim()),
      hasAudio: Boolean(String(vRow[12] || "").trim()),
      updatedAt: String(vRow[0] || "").trim()
    };
    if (vLid) stuVideoMap[vLid] = recObj;
    if (vTitle) stuVideoMap[normRegArabicGS(vTitle)] = recObj;
  }

  var videoQuizDetails = [];
  var vidCompletedItems = [];
  var vidPendingItems = [];
  var vidScoreSum = 0;
  var vidScoreCount = 0;
  for (var vl = 0; vl < allVideoLessons.length; vl++) {
    var vLess = allVideoLessons[vl];
    var foundV = stuVideoMap[vLess.id] || stuVideoMap[normRegArabicGS(vLess.title)];
    var totQ = Array.isArray(vLess.questions) ? vLess.questions.length : 0;
    if (foundV) {
      vidCompletedItems.push({ title: vLess.title, score: foundV.videoScore, status: foundV.completed || "منجز" });
      vidScoreSum += foundV.videoScore;
      vidScoreCount++;
      videoQuizDetails.push({
        lessonId: vLess.id,
        lessonTitle: vLess.title,
        topic: vLess.topic,
        completed: foundV.completed || "مكتمل",
        videoScore: foundV.videoScore,
        answeredCount: foundV.answeredCount,
        totalQuestions: totQ,
        hasImage: foundV.hasImage,
        hasAudio: foundV.hasAudio,
        updatedAt: foundV.updatedAt
      });
    } else {
      vidPendingItems.push(vLess.title);
      videoQuizDetails.push({
        lessonId: vLess.id,
        lessonTitle: vLess.title,
        topic: vLess.topic,
        completed: "لم يبدأ",
        videoScore: 0,
        answeredCount: 0,
        totalQuestions: totQ,
        hasImage: false,
        hasAudio: false,
        updatedAt: ""
      });
    }
  }

  // Helper to compare Topic-based Curriculum vs Answers Sheet
  var buildTopicModule = function(modKey, modLabel, qSheet, aSheet, scoreColMode) {
    var topics = [];
    var seenT = {};
    if (qSheet && qSheet.getLastRow() > 1) {
      var qVals = qSheet.getRange(2, 1, qSheet.getLastRow() - 1, 1).getValues();
      for (var qi = 0; qi < qVals.length; qi++) {
        var tName = String(qVals[qi][0] || "").trim();
        if (tName && !seenT[tName]) {
          seenT[tName] = true;
          topics.push(tName);
        }
      }
    }
    var doneMap = {};
    if (aSheet && aSheet.getLastRow() > 1) {
      var aLastC = Math.max(6, aSheet.getLastColumn());
      var aVals = aSheet.getRange(2, 1, aSheet.getLastRow() - 1, aLastC).getValues();
      for (var ai = 0; ai < aVals.length; ai++) {
        var ar = aVals[ai];
        if (!matchesStudent(ar[1], ar[2])) continue;
        var aSubj = String(ar[3] || "").trim();
        if (!aSubj) continue;
        if (!seenT[aSubj]) { seenT[aSubj] = true; topics.push(aSubj); }
        var avgPct = undefined;
        var pctSum = 0; var pctCnt = 0;
        if (scoreColMode === "pron") {
          for (var pc = 5; pc < ar.length; pc += 5) {
            if (!String(ar[pc] || "").trim()) continue;
            var pNum = Number(String(ar[pc + 3] || "").replace(/[^0-9.]/g, ""));
            if (!isNaN(pNum)) { pctSum += pNum; pctCnt++; }
          }
        } else if (scoreColMode === "writ") {
          for (var wc = 5; wc < ar.length; wc += 5) {
            if (!String(ar[wc + 1] || "").trim() && !String(ar[wc + 2] || "").trim()) continue;
            var wNum = Number(String(ar[wc + 3] || "").replace(/[^0-9.]/g, ""));
            if (!isNaN(wNum)) { pctSum += wNum; pctCnt++; }
          }
        } else {
          for (var fc = 5; fc < ar.length; fc++) {
            var fTxt = String(ar[fc] || "").trim();
            if (!fTxt) continue;
            var eqM = fTxt.match(/=\s*(\d+)/);
            if (eqM && eqM[1]) { pctSum += Number(eqM[1]); pctCnt++; }
          }
        }
        if (pctCnt > 0) avgPct = Math.round(pctSum / pctCnt);
        doneMap[aSubj] = { status: String(ar[4] || "منجز").trim(), score: avgPct };
      }
    }
    var completedItems = [];
    var pendingItems = [];
    var sumS = 0; var cntS = 0;
    for (var ti = 0; ti < topics.length; ti++) {
      var tn = topics[ti];
      if (doneMap[tn]) {
        completedItems.push({ title: tn, score: doneMap[tn].score, status: doneMap[tn].status });
        if (typeof doneMap[tn].score === "number") { sumS += doneMap[tn].score; cntS++; }
      } else {
        pendingItems.push(tn);
      }
    }
    return {
      key: modKey,
      label: modLabel,
      totalLessons: topics.length,
      completedLessons: completedItems.length,
      pendingLessons: pendingItems.length,
      averageScore: cntS > 0 ? Math.round(sumS / cntS) : null,
      completedItems: completedItems,
      pendingItems: pendingItems
    };
  };

  var modules = [
    {
      key: "video",
      label: "الفيديو التفاعلي",
      totalLessons: allVideoLessons.length,
      completedLessons: vidCompletedItems.length,
      pendingLessons: vidPendingItems.length,
      averageScore: vidScoreCount > 0 ? Math.round(vidScoreSum / vidScoreCount) : null,
      completedItems: vidCompletedItems,
      pendingItems: vidPendingItems
    },
    buildTopicModule("pronunciation", "النطق والتلاوة", getLessonsSheet(ss), getAnswers1Sheet(ss), "pron"),
    buildTopicModule("matching", "تمرين الوصل", getMatchingSheet(ss), getAnswers2Sheet(ss), "formula"),
    buildTopicModule("dictation", "الإملاء", getWordsSheet(ss), getAnswers3Sheet(ss), "formula"),
    buildTopicModule("writing", "الكتابة والخط", getWritingLessonsSheet(ss), getAnswers4Sheet(ss), "writ"),
    buildTopicModule("catch", "تحدي الصيد", getCatchSheet(ss), getCatchAnswersSheet(ss), "formula")
  ];

  return {
    studentId: cleanId,
    studentName: cleanName,
    generatedAt: nowFormatted,
    videoQuizDetails: videoQuizDetails,
    modules: modules
  };
}

function uploadVideoBase64ToDriveGS(base64Data, filePrefix, mimeType, folderId, subFolderName, keepExactName) {
  var folder = getOrCreateAudioFolder(folderId || "1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA");
  var cleanSub = String(subFolderName || "").replace(/[/\\\\?%*:|"<>]/g, "_").trim();
  if (cleanSub) {
    try {
      var subIt = folder.getFoldersByName(cleanSub);
      if (subIt.hasNext()) {
        folder = subIt.next();
      } else {
        var createdSub = folder.createFolder(cleanSub);
        try {
          createdSub.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        } catch (subShareErr) {}
        folder = createdSub;
      }
    } catch (subErr) {
      Logger.log("Subfolder fallback: " + subErr);
    }
  }
  var cleanBase64 = String(base64Data || "").trim();
  if (cleanBase64.indexOf("base64,") !== -1) {
    cleanBase64 = cleanBase64.split("base64,")[1];
  }
  if (!cleanBase64 || cleanBase64.length < 20) return "";
  var resolvedMime = String(mimeType || "application/octet-stream");
  var ext = ".bin";
  if (resolvedMime.indexOf("pdf") !== -1) ext = ".pdf";
  else if (resolvedMime.indexOf("png") !== -1) ext = ".png";
  else if (resolvedMime.indexOf("jpeg") !== -1 || resolvedMime.indexOf("jpg") !== -1) ext = ".jpg";
  else if (resolvedMime.indexOf("webp") !== -1) ext = ".webp";
  else if (resolvedMime.indexOf("gif") !== -1) ext = ".gif";
  else if (resolvedMime.indexOf("image/") === 0) ext = ".jpg";
  else if (resolvedMime.indexOf("mp4") !== -1) ext = ".mp4";
  else if (resolvedMime.indexOf("quicktime") !== -1 || resolvedMime.indexOf("mov") !== -1) ext = ".mov";
  else if (resolvedMime.indexOf("webm") !== -1) ext = ".webm";
  else if (resolvedMime.indexOf("wav") !== -1) ext = ".wav";
  else if (resolvedMime.indexOf("audio/") === 0) ext = ".mp3";
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy-MM-dd_HH-mm-ss");
  var safePrefix = String(filePrefix || "video_media")
    .replace(/[/\\\\?%*:|"<>]/g, "_")
    .replace(new RegExp("\\\\.(png|jpe?g|webp|gif|pdf|mp4|mov|webm|wav|mp3)$", "i"), "")
    .trim() || "media_file";
  var finalFileName = keepExactName ? (safePrefix + ext) : (safePrefix + "_" + stamp + ext);
  var blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), resolvedMime, finalFileName);
  var file;
  try {
    file = folder.createFile(blob);
  } catch (e) {
    file = DriveApp.getRootFolder().createFile(blob);
  }
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (sErr) {}
  var fid = file.getId();
  if (resolvedMime.indexOf("image/") === 0) {
    return "https://drive.google.com/uc?export=view&id=" + fid;
  }
  return "https://drive.google.com/file/d/" + fid + "/view";
}

function extractDriveFileIdGS(rawUrl) {
  var s = String(rawUrl || "").trim();
  if (!s) return "";
  var m1 = s.match(new RegExp("/file/d/([a-zA-Z0-9_-]+)"));
  if (m1 && m1[1]) return m1[1];
  var m2 = s.match(new RegExp("[?&]id=([a-zA-Z0-9_-]+)"));
  if (m2 && m2[1]) return m2[1];
  var m3 = s.match(new RegExp("lh3\\.googleusercontent\\.com/d/([a-zA-Z0-9_-]+)"));
  if (m3 && m3[1]) return m3[1];
  return "";
}

function detectMediaKindGS(mimeType, name) {
  var m = String(mimeType || "").toLowerCase();
  var n = String(name || "").toLowerCase();
  if (m.indexOf("video/") === 0 || n.indexOf(".mp4") !== -1 || n.indexOf(".webm") !== -1 || n.indexOf(".mov") !== -1) return "video";
  if (m.indexOf("audio/") === 0 || n.indexOf(".mp3") !== -1 || n.indexOf(".wav") !== -1 || n.indexOf(".m4a") !== -1 || n.indexOf(".ogg") !== -1) return "audio";
  if (m.indexOf("image/") === 0 || n.indexOf(".png") !== -1 || n.indexOf(".jpg") !== -1 || n.indexOf(".jpeg") !== -1 || n.indexOf(".webp") !== -1) return "image";
  if (m.indexOf("pdf") !== -1 || n.indexOf(".pdf") !== -1) return "pdf";
  return "other";
}

function listMarkingDriveFilesGS(ss) {
  var folders = [
    { id: "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t", kind: "teacher" },
    { id: "1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA", kind: "student" }
  ];
  var results = [];
  for (var fi = 0; fi < folders.length; fi++) {
    try {
      var folder = DriveApp.getFolderById(folders[fi].id);
      var iter = folder.getFiles();
      var count = 0;
      while (iter.hasNext() && count < 120) {
        var f = iter.next();
        if (f.isTrashed()) continue;
        count++;
        var fId = f.getId();
        var fName = f.getName();
        var fMime = f.getMimeType();
        var mKind = detectMediaKindGS(fMime, fName);
        var fUrl = mKind === "image"
          ? ("https://drive.google.com/uc?export=view&id=" + fId)
          : ("https://drive.google.com/file/d/" + fId + "/view");
        results.push({
          id: fId,
          name: fName,
          url: fUrl,
          mimeType: fMime,
          size: f.getSize(),
          createdAt: f.getDateCreated() ? f.getDateCreated().toISOString() : "",
          source: "drive",
          folderKind: folders[fi].kind,
          mediaKind: mKind
        });
      }
    } catch (fErr) {}
  }
  results.sort(function(a, b) {
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
  return results;
}

function deleteMarkingDriveFileGS(ss, rawFileId, rawFileUrl) {
  var cleanFileId = String(rawFileId || "").trim();
  var cleanUrl = String(rawFileUrl || "").trim();
  if (!cleanFileId && cleanUrl) {
    cleanFileId = extractDriveFileIdGS(cleanUrl);
  }
  var trashedDrive = false;
  if (cleanFileId) {
    try {
      var fileObj = DriveApp.getFileById(cleanFileId);
      if (fileObj && !fileObj.isTrashed()) {
        fileObj.setTrashed(true);
        trashedDrive = true;
      }
    } catch (tErr) {}
  }

  var matchesTarget = function(val) {
    var s = String(val || "").trim();
    if (!s) return false;
    if (cleanUrl && s === cleanUrl) return true;
    if (cleanFileId && s.indexOf(cleanFileId) !== -1) return true;
    return false;
  };

  var cleanJsonArrayCell = function(rawCell) {
    var arr = parseJsonStrArrayGS(rawCell);
    var next = [];
    var changed = false;
    for (var i = 0; i < arr.length; i++) {
      if (matchesTarget(arr[i])) {
        changed = true;
      } else {
        next.push(arr[i]);
      }
    }
    return { changed: changed, value: JSON.stringify(next), arr: next };
  };

  var cleanedRows = 0;
  try {
    var mcSh = getMarkingCorrectionsSheet(ss);
    var mcLR = mcSh.getLastRow();
    if (mcLR > 1) {
      var mcCols = Math.max(21, Math.min(35, mcSh.getLastColumn()));
      var mcVals = mcSh.getRange(2, 1, mcLR - 1, mcCols).getValues();
      for (var r = 0; r < mcVals.length; r++) {
        var row = mcVals[r];
        var rowChanged = false;
        if (matchesTarget(row[10])) { row[10] = ""; rowChanged = true; }
        if (matchesTarget(row[11])) { row[11] = ""; rowChanged = true; }
        if (matchesTarget(row[12])) { row[12] = ""; rowChanged = true; }
        if (mcCols >= 17) {
          var qRes = cleanJsonArrayCell(row[16]);
          if (qRes.changed) { row[16] = qRes.value; if (!row[10] && qRes.arr.length > 0) row[10] = qRes.arr[0]; rowChanged = true; }
        }
        if (mcCols >= 18) {
          var rRes = cleanJsonArrayCell(row[17]);
          if (rRes.changed) { row[17] = rRes.value; if (!row[11] && rRes.arr.length > 0) row[11] = rRes.arr[0]; rowChanged = true; }
        }
        if (mcCols >= 19) {
          var sRes = cleanJsonArrayCell(row[18]);
          if (sRes.changed) { row[18] = sRes.value; if (!row[12] && sRes.arr.length > 0) row[12] = sRes.arr[0]; rowChanged = true; }
        }
        if (mcCols >= 28) {
          var ilRes = cleanJsonArrayCell(row[27]);
          if (ilRes.changed) { row[27] = ilRes.value; rowChanged = true; }
        }
        if (mcCols >= 35) {
          var alRes = cleanJsonArrayCell(row[34]);
          if (alRes.changed) { row[34] = alRes.value; rowChanged = true; }
        }
        if (rowChanged) {
          mcSh.getRange(r + 2, 1, 1, mcCols).setValues([row]);
          cleanedRows++;
        }
      }
    }
  } catch (mcCleanErr) {}

  try {
    var vcSh = getVideoCorrectionsSheet(ss);
    var vcLR = vcSh.getLastRow();
    if (vcLR > 1) {
      var vcCols = Math.max(15, Math.min(17, vcSh.getLastColumn()));
      var vcVals = vcSh.getRange(2, 1, vcLR - 1, vcCols).getValues();
      for (var vr = 0; vr < vcVals.length; vr++) {
        var vrow = vcVals[vr];
        var vChanged = false;
        if (matchesTarget(vrow[5])) { vrow[5] = ""; vChanged = true; }
        var vai = cleanJsonArrayCell(vrow[6]);
        if (vai.changed) { vrow[6] = vai.value; if (!vrow[5] && vai.arr.length > 0) vrow[5] = vai.arr[0]; vChanged = true; }
        var vau = cleanJsonArrayCell(vrow[11]);
        if (vau.changed) { vrow[11] = vau.value; vChanged = true; }
        var vvd = cleanJsonArrayCell(vrow[12]);
        if (vvd.changed) { vrow[12] = vvd.value; vChanged = true; }
        if (vcCols >= 16) {
          var vil = cleanJsonArrayCell(vrow[15]);
          if (vil.changed) { vrow[15] = vil.value; vChanged = true; }
        }
        if (vcCols >= 17) {
          var val = cleanJsonArrayCell(vrow[16]);
          if (val.changed) { vrow[16] = val.value; vChanged = true; }
        }
        if (vChanged) {
          vcSh.getRange(vr + 2, 1, 1, vcCols).setValues([vrow]);
          cleanedRows++;
        }
      }
    }
  } catch (vcCleanErr) {}

  return {
    success: true,
    trashedDrive: trashedDrive,
    cleanedRows: cleanedRows
  };
}

function readVideoLessonsListGS(ss) {
  var sheet = getVideoQuestionsSheet(ss);
  var lastR = sheet.getLastRow();
  var lessons = [];
  if (lastR <= 1) return lessons;
  var rows = sheet.getRange(2, 1, lastR - 1, Math.max(18, sheet.getLastColumn())).getValues();
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    var lid = String(row[0] || "").trim();
    var title = String(row[2] || "").trim();
    var vUrl = String(row[4] || "").trim();
    if (!lid && !title && !vUrl) continue;
    var qs = [];
    var aqs = [];
    try { if (row[16]) qs = JSON.parse(String(row[16])); } catch (e) {}
    try { if (row[17]) aqs = JSON.parse(String(row[17])); } catch (e) {}
    lessons.push({
      id: lid || ("video-row-" + (r + 2)),
      rowIndex: r + 2,
      topic: String(row[1] || "دروس الفيديو التفاعلي").trim(),
      title: title || ("درس فيديو " + (r + 1)),
      instruction: String(row[3] || "").trim(),
      videoUrl: vUrl,
      explainSound: String(row[5] || "").trim(),
      image: String(row[6] || "").trim(),
      showResult: String(row[7] || "نعم").trim() === "لا" ? "لا" : "نعم",
      allowRecording: String(row[8] || "نعم").trim() === "لا" ? "لا" : "نعم",
      maxRecordingTime: Number(row[9]) || 60,
      allowUpload: String(row[10] || "نعم").trim() === "لا" ? "لا" : "نعم",
      uploadTitle: String(row[11] || "").trim(),
      retryCount: row[12] !== "" && row[12] !== null && row[12] !== undefined ? Number(row[12]) : 1,
      startDate: String(row[13] || "").trim(),
      endDate: String(row[14] || "").trim(),
      expireAfterDays: row[15] !== "" && row[15] !== null && row[15] !== undefined ? Number(row[15]) : "",
      questions: Array.isArray(qs) ? qs : [],
      audioQuestions: Array.isArray(aqs) ? aqs : []
    });
  }
  return lessons;
}

function readVideoCorrectionsListGS(ss, filterId, filterName) {
  var sheet = getVideoCorrectionsSheet(ss);
  var lastR = sheet.getLastRow();
  var list = [];
  if (lastR <= 1) return list;
  var colCnt = Math.max(15, Math.min(17, sheet.getLastColumn()));
  var rows = sheet.getRange(2, 1, lastR - 1, colCnt).getValues();
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    var cTitle = String(row[0] || "").trim();
    var cId = String(row[1] || "").trim();
    var cName = String(row[2] || "").trim();
    if (!cTitle && !cId && !cName) continue;
    if (filterId || filterName) {
      var matchId = filterId && cId === filterId;
      var matchName = (!filterId || !cId) && filterName && cName === filterName;
      if (!matchId && !matchName) continue;
    }
    var addImgs = [];
    var tAudios = [];
    var tVideos = [];
    var imgLinks = [];
    var audLinks = [];
    try { if (row[6]) addImgs = JSON.parse(String(row[6])); } catch (e) {}
    try { if (row[11]) tAudios = JSON.parse(String(row[11])); } catch (e) {}
    try { if (row[12]) tVideos = JSON.parse(String(row[12])); } catch (e) {}
    try { if (colCnt >= 16 && row[15]) imgLinks = JSON.parse(String(row[15])); } catch (e) {}
    try { if (colCnt >= 17 && row[16]) audLinks = JSON.parse(String(row[16])); } catch (e) {}
    list.push({
      lessonTitle: cTitle,
      studentId: cId,
      studentName: cName,
      imageStatus: String(row[3] || "").trim(),
      imageScore: String(row[4] || "").trim(),
      correctedImage: String(row[5] || "").trim(),
      additionalImages: Array.isArray(addImgs) ? addImgs : [],
      imageLinks: Array.isArray(imgLinks) ? imgLinks : [],
      imageDate: String(row[7] || "").trim(),
      imageNotes: String(row[8] || "").trim(),
      audioStatus: String(row[9] || "").trim(),
      audioScore: String(row[10] || "").trim(),
      teacherAudios: Array.isArray(tAudios) ? tAudios : [],
      teacherVideos: Array.isArray(tVideos) ? tVideos : [],
      audioLinks: Array.isArray(audLinks) ? audLinks : [],
      audioDate: String(row[13] || "").trim(),
      audioNotes: String(row[14] || "").trim()
    });
  }
  return list;
}

function saveWritingRewardBase64ToDrive(imageBase64, filePrefix) {
  var folder = getOrCreateAudioFolder(AR_REWARDS_DRIVE_FOLDER_ID);
  var markerIdx = imageBase64.indexOf("base64,");
  var headerPart = markerIdx !== -1 ? imageBase64.slice(0, markerIdx) : "";
  var cleanBase64 = markerIdx !== -1 ? imageBase64.slice(markerIdx + 7) : imageBase64;
  var isSvg = headerPart.indexOf("svg") !== -1;
  var isWebp = headerPart.indexOf("webp") !== -1;
  var isJpeg = headerPart.indexOf("jpeg") !== -1 || headerPart.indexOf("jpg") !== -1;
  var mime = isSvg ? "image/svg+xml" : isWebp ? "image/webp" : isJpeg ? "image/jpeg" : "image/png";
  var ext = isSvg ? "svg" : isWebp ? "webp" : isJpeg ? "jpg" : "png";
  var decoded = Utilities.base64Decode(cleanBase64);
  var fileName = (filePrefix || "ar_reward") + "_" + Utilities.formatDate(new Date(), "GMT+3", "yyyyMMdd_HHmmss") + "." + ext;
  var blob = Utilities.newBlob(decoded, mime, fileName);
  var file;
  try {
    file = folder.createFile(blob);
  } catch (e) {
    file = DriveApp.getRootFolder().createFile(blob);
  }
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (sErr) {}
  return {
    fileId: file.getId(),
    imageUrl: "https://lh3.googleusercontent.com/d/" + file.getId()
  };
}

function parseRetryLimitSettingGS(rawStr) {
  var s = String(rawStr || "").trim().toLowerCase();
  if (!s) return { allowRetry: true, maxRetries: 3 };
  if (s.indexOf("منع الإعادة") !== -1 || s.indexOf("منع الاعادة") !== -1 || s.indexOf("لا إعادة") !== -1 || s.indexOf("no_retry") !== -1 || s === "false" || s.indexOf(",منع") !== -1) {
    return { allowRetry: false, maxRetries: 0 };
  }
  if (s.indexOf("غير محدود") !== -1 || s.indexOf("مفتوح") !== -1 || s.indexOf("unlimited") !== -1) {
    return { allowRetry: true, maxRetries: -1 };
  }
  var m = s.match(/(?:إعادة|اعادة|محاولات|retry)\\s*[:=]?\\s*(\\d+)/);
  if (m) {
    var n = parseInt(m[1], 10);
    if (!isNaN(n)) return { allowRetry: n > 0, maxRetries: Math.max(0, n) };
  }
  return { allowRetry: true, maxRetries: 3 };
}

// =========================================================================
// دوال مساعدة لأرشفة وتصفية المجموعات والطلاب واسترجاعها وبوابة حقيبة الطالب (ZIP)
// =========================================================================
function getArchiveRecordsSheetGS(ss) {
  var sheet = ss.getSheetByName(ARCHIVE_RECORDS_SHEET_NAME);
  var headers = [
    "معرف الدفعة", "تاريخ الأرشفة", "نوع العملية", "وضع التصفية", "نطاق التمرين",
    "ID البرنامج", "اسم البرنامج", "ID الفصل", "اسم الفصل",
    "ID المشترك", "اسم المشترك", "ملخص البيانات", "عدد السجلات",
    "روابط الميديا JSON", "البيانات الخام JSON", "الجزء", "إجمالي الأجزاء", "الحالة"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(ARCHIVE_RECORDS_SHEET_NAME);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#312e81").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

function getArchiveConfigSheetGS(ss) {
  var sheet = ss.getSheetByName(ARCHIVE_CONFIG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ARCHIVE_CONFIG_SHEET_NAME);
    sheet.appendRow(["المفتاح", "القيمة"]);
    sheet.getRange(1, 1, 1, 2).setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    sheet.appendRow(["bagPortalEnabled", "false"]);
    sheet.appendRow(["bagAllowedScope", "archived_only"]);
    sheet.appendRow(["bagAllowedCohortsJson", "[]"]);
    sheet.appendRow(["bagAllowedIdsJson", "[]"]);
    sheet.appendRow(["bagAllowVideos", "true"]);
    sheet.appendRow(["bagUpdatedAt", ""]);
  }
  return sheet;
}

function readArchiveConfigGS(ss) {
  var cfg = {
    bagPortalEnabled: false,
    bagAllowedScope: "archived_only",
    bagAllowedCohorts: [],
    bagAllowedIds: [],
    bagAllowVideos: true,
    bagUpdatedAt: ""
  };
  try {
    var sheet = getArchiveConfigSheetGS(ss);
    var rows = sheet.getDataRange().getValues();
    for (var i = 1; i < rows.length; i++) {
      var k = String(rows[i][0] || "").trim();
      var v = String(rows[i][1] || "").trim();
      if (k === "bagPortalEnabled") cfg.bagPortalEnabled = (v.toLowerCase() === "true" || v === "1" || v === "نعم");
      else if (k === "bagAllowedScope" && v) cfg.bagAllowedScope = v;
      else if (k === "bagAllowedCohortsJson" && v) {
        try {
          var pc = JSON.parse(v);
          if (Array.isArray(pc)) cfg.bagAllowedCohorts = pc;
        } catch (e1) {}
      } else if (k === "bagAllowedIdsJson" && v) {
        try {
          var pi = JSON.parse(v);
          if (Array.isArray(pi)) cfg.bagAllowedIds = pi.map(function(x) { return normRegDigitsGS(x); }).filter(Boolean);
        } catch (e2) {}
      } else if (k === "bagAllowVideos") {
        cfg.bagAllowVideos = !(v.toLowerCase() === "false" || v === "0" || v === "لا");
      } else if (k === "bagUpdatedAt") {
        cfg.bagUpdatedAt = v;
      }
    }
  } catch (err) {}
  return cfg;
}

function writeArchiveConfigGS(ss, cfg) {
  var sheet = getArchiveConfigSheetGS(ss);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  var nowStr = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Riyadh", "yyyy/MM/dd HH:mm");
  var cohortsArr = Array.isArray(cfg.bagAllowedCohorts) ? cfg.bagAllowedCohorts : [];
  var idsArr = Array.isArray(cfg.bagAllowedIds) ? cfg.bagAllowedIds.map(function(x) { return normRegDigitsGS(x); }).filter(Boolean) : [];
  var rows = [
    ["bagPortalEnabled", cfg.bagPortalEnabled ? "true" : "false"],
    ["bagAllowedScope", String(cfg.bagAllowedScope || "archived_only")],
    ["bagAllowedCohortsJson", JSON.stringify(cohortsArr)],
    ["bagAllowedIdsJson", JSON.stringify(idsArr)],
    ["bagAllowVideos", cfg.bagAllowVideos === false ? "false" : "true"],
    ["bagUpdatedAt", nowStr]
  ];
  sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  return readArchiveConfigGS(ss);
}

function parseCloudinaryMetaGS(rawUrl) {
  var s = String(rawUrl || "").trim();
  if (!s || s.indexOf("res.cloudinary.com") === -1 || s.indexOf("/upload/") === -1) return null;
  var cleanNoQuery = s.split("?")[0];
  var upIdx = cleanNoQuery.indexOf("/upload/");
  var beforeUp = cleanNoQuery.slice(0, upIdx);
  var afterUp = cleanNoQuery.slice(upIdx + 8);
  var rType = "video";
  if (beforeUp.indexOf("/image") !== -1) rType = "image";
  else if (beforeUp.indexOf("/raw") !== -1) rType = "raw";
  var segs = afterUp.split("/").filter(function(x) { return Boolean(x); });
  var publicParts = [];
  var seenVersion = false;
  for (var i = 0; i < segs.length; i++) {
    var seg = segs[i];
    if (!seenVersion && /^v[0-9]+$/.test(seg)) {
      seenVersion = true;
      continue;
    }
    if (!seenVersion && (seg.indexOf(",") !== -1 || /^(f_|q_|vc_|c_|w_|h_|ac_|so_|eo_)/.test(seg))) {
      continue;
    }
    publicParts.push(seg);
  }
  if (publicParts.length === 0) return null;
  var lastIdx = publicParts.length - 1;
  if (rType !== "raw") {
    publicParts[lastIdx] = publicParts[lastIdx].replace(/\\.[a-zA-Z0-9]{2,5}$/, "");
  }
  var pid = publicParts.join("/");
  if (!pid) return null;
  return { url: s, publicId: pid, resourceType: rType };
}

function collectMediaUrlsFromValueGS(val, outDriveMap, outCloudinaryMap, outOtherList) {
  if (val === null || val === undefined) return;
  var s = String(val || "").trim();
  if (!s) return;
  var matches = s.match(/https?:\\/\\/[^\\s"'\\]\\}\\)>,]+/g);
  if (!matches || matches.length === 0) return;
  for (var i = 0; i < matches.length; i++) {
    var u = matches[i].replace(/\\\\+$/, "");
    var dId = extractDriveFileIdGS(u);
    if (dId) {
      if (!outDriveMap[dId]) outDriveMap[dId] = u;
      continue;
    }
    var cld = parseCloudinaryMetaGS(u);
    if (cld) {
      var cldKey = cld.resourceType + "::" + cld.publicId;
      if (!outCloudinaryMap[cldKey]) outCloudinaryMap[cldKey] = cld;
      continue;
    }
    if (outOtherList && outOtherList.indexOf(u) === -1) {
      outOtherList.push(u);
    }
  }
}

function collectMediaFromRowsGS(rowsList) {
  var driveMap = {};
  var cldMap = {};
  for (var r = 0; r < rowsList.length; r++) {
    var row = rowsList[r];
    if (!Array.isArray(row)) continue;
    for (var c = 0; c < row.length; c++) {
      collectMediaUrlsFromValueGS(row[c], driveMap, cldMap, null);
    }
  }
  var driveIds = Object.keys(driveMap);
  var driveUrls = driveIds.map(function(id) { return driveMap[id]; });
  var cloudinaryItems = Object.keys(cldMap).map(function(k) { return cldMap[k]; });
  return {
    driveIds: driveIds,
    driveUrls: driveUrls,
    cloudinaryItems: cloudinaryItems
  };
}

function normCohortTextGS(str) {
  return normRegArabicGS(String(str || "").replace(/\\s+/g, " ").trim());
}

function buildScheduleLookupsGS(ss) {
  var progById = {};
  var progByName = {};
  var clsById = {};
  var clsByName = {};
  try {
    var cs = readCourseScheduleGS(ss);
    var progs = Array.isArray(cs.programs) ? cs.programs : [];
    var clss = Array.isArray(cs.classrooms) ? cs.classrooms : [];
    for (var i = 0; i < progs.length; i++) {
      var p = progs[i];
      if (p.id) progById[String(p.id).trim()] = String(p.name || p.id).trim();
      if (p.name) progByName[normCohortTextGS(p.name)] = String(p.id || p.name).trim();
    }
    for (var j = 0; j < clss.length; j++) {
      var c = clss[j];
      if (c.id) clsById[String(c.id).trim()] = c;
      if (c.name) clsByName[normCohortTextGS(c.name)] = c;
    }
  } catch (e) {}
  return { progById: progById, progByName: progByName, clsById: clsById, clsByName: clsByName };
}

function doesRegMatchCohortGS(reg, lookups, targetProgId, targetProgName, targetClsId, targetClsName) {
  var regProgRaw = String(reg.programId || "").trim();
  var regClsRaw = String(reg.classroomId || "").trim();

  var resolvedProgId = lookups.progById[regProgRaw] ? regProgRaw : (lookups.progByName[normCohortTextGS(regProgRaw)] || regProgRaw);
  var resolvedProgName = lookups.progById[regProgRaw] || regProgRaw;

  var progMatch = false;
  if (targetProgId && resolvedProgId === targetProgId) progMatch = true;
  if (targetProgName && normCohortTextGS(resolvedProgName) === normCohortTextGS(targetProgName)) progMatch = true;
  if (targetProgId && normCohortTextGS(regProgRaw) === normCohortTextGS(targetProgId)) progMatch = true;
  if (!targetProgId && !targetProgName) progMatch = true;
  if (!progMatch) return false;

  if (!targetClsId || targetClsId === "__ALL__" || targetClsName === "__ALL__") {
    return true;
  }

  var clsObj = lookups.clsById[regClsRaw] || lookups.clsByName[normCohortTextGS(regClsRaw)] || null;
  var resolvedClsId = clsObj ? String(clsObj.id || regClsRaw).trim() : regClsRaw;
  var resolvedClsName = clsObj ? String(clsObj.name || regClsRaw).trim() : regClsRaw;

  if (targetClsId && resolvedClsId === targetClsId) return true;
  if (targetClsName && normCohortTextGS(resolvedClsName) === normCohortTextGS(targetClsName)) return true;
  if (targetClsId && normCohortTextGS(regClsRaw) === normCohortTextGS(targetClsId)) return true;
  return false;
}

function resolveTargetStudentsForPurgeGS(ss, payload) {
  var scopeType = String(payload.scopeType || "cohort").trim();
  var allRegs = readAllRegistrantsGS(getIDRegistrantsSheet(ss));
  var lookups = buildScheduleLookupsGS(ss);

  var targetProgId = String(payload.programId || "").trim();
  var targetProgName = String(payload.programName || "").trim() || lookups.progById[targetProgId] || targetProgId;
  var targetClsId = String(payload.classroomId || "").trim();
  var targetClsName = String(payload.classroomName || "").trim() || (lookups.clsById[targetClsId] ? lookups.clsById[targetClsId].name : targetClsId);

  var students = [];
  if (scopeType === "individual") {
    var sid = normRegDigitsGS(payload.studentId || "");
    var sname = String(payload.studentName || "").trim();
    var matchedReg = null;
    for (var i = 0; i < allRegs.length; i++) {
      if (sid && allRegs[i].id === sid) {
        matchedReg = allRegs[i];
        break;
      }
      if (!sid && sname && normCohortTextGS(allRegs[i].name) === normCohortTextGS(sname)) {
        matchedReg = allRegs[i];
        break;
      }
    }
    if (matchedReg) {
      var pNm = lookups.progById[matchedReg.programId] || matchedReg.programId || targetProgName;
      var cObj = lookups.clsById[matchedReg.classroomId];
      var cNm = cObj ? cObj.name : (matchedReg.classroomId || targetClsName);
      students.push({
        id: matchedReg.id,
        name: matchedReg.name,
        programId: matchedReg.programId || targetProgId,
        programName: pNm || "",
        classroomId: matchedReg.classroomId || targetClsId,
        classroomName: cNm || ""
      });
    } else if (sid) {
      students.push({
        id: sid,
        name: sname || ("طالب " + sid),
        programId: targetProgId,
        programName: targetProgName,
        classroomId: targetClsId,
        classroomName: targetClsName
      });
    }
  } else {
    for (var j = 0; j < allRegs.length; j++) {
      if (doesRegMatchCohortGS(allRegs[j], lookups, targetProgId, targetProgName, targetClsId, targetClsName)) {
        var rpNm = lookups.progById[allRegs[j].programId] || allRegs[j].programId || targetProgName;
        var rcObj = lookups.clsById[allRegs[j].classroomId];
        var rcNm = rcObj ? rcObj.name : (allRegs[j].classroomId || targetClsName);
        students.push({
          id: allRegs[j].id,
          name: allRegs[j].name,
          programId: allRegs[j].programId || targetProgId,
          programName: rpNm,
          classroomId: allRegs[j].classroomId || targetClsId,
          classroomName: rcNm
        });
      }
    }
  }
  return {
    students: students,
    programId: targetProgId,
    programName: targetProgName,
    classroomId: targetClsId,
    classroomName: targetClsName
  };
}

function getSheetDescriptorsForPurgeGS(purgeMode, moduleKey) {
  var allExerciseSheets = [
    { name: "answers 1", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: "answers 2", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: "answers 3", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: WRITING_ANSWERS_SHEET_NAME, idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: "اجابات صيد", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: -1, allowedTypes: null },
    { name: VIDEO_ANSWERS_SHEET_NAME, idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: VIDEO_CORRECTIONS_SHEET_NAME, idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
    { name: MARKING_CORRECTIONS_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: -1, allowedTypes: null },
    { name: ATTENDANCE_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: -1, allowedTypes: null },
    { name: LIVE_BROADCAST_ATTENDANCE_SHEET, idCol: 5, nameCol: 6, typeCol: -1, allowedTypes: null }
  ];
  if (purgeMode === "full") {
    return [
      { name: "ID registrants", idCol: 0, nameCol: 1, typeCol: -1, allowedTypes: null },
      { name: TELEGRAM_USERS_SHEET_NAME, idCol: 0, nameCol: 1, typeCol: -1, allowedTypes: null }
    ].concat(allExerciseSheets);
  }
  if (purgeMode === "results_only") {
    return allExerciseSheets;
  }
  var mk = String(moduleKey || "pronunciation").trim();
  if (mk === "pronunciation") {
    return [
      { name: "answers 1", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: MARKING_CORRECTIONS_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: 1, allowedTypes: ["pronunciation"] },
      { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: 2, allowedTypes: ["pronunciation"] }
    ];
  }
  if (mk === "matching") {
    return [
      { name: "answers 2", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: 2, allowedTypes: ["matching"] }
    ];
  }
  if (mk === "dictation") {
    return [
      { name: "answers 3", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: MARKING_CORRECTIONS_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: 1, allowedTypes: ["dictation"] },
      { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: 2, allowedTypes: ["dictation"] }
    ];
  }
  if (mk === "writing") {
    return [
      { name: WRITING_ANSWERS_SHEET_NAME, idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: MARKING_CORRECTIONS_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: 1, allowedTypes: ["writing"] },
      { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: 2, allowedTypes: ["writing"] }
    ];
  }
  if (mk === "catch") {
    return [
      { name: "اجابات صيد", idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: 2, allowedTypes: ["catch"] }
    ];
  }
  if (mk === "video") {
    return [
      { name: VIDEO_ANSWERS_SHEET_NAME, idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: VIDEO_CORRECTIONS_SHEET_NAME, idCol: 1, nameCol: 2, typeCol: -1, allowedTypes: null },
      { name: MARKING_CORRECTIONS_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: 1, allowedTypes: ["video"] },
      { name: "سجل_المحاولات", idCol: 0, nameCol: 1, typeCol: 2, allowedTypes: ["video"] }
    ];
  }
  if (mk === "attendance") {
    return [
      { name: ATTENDANCE_SHEET_NAME, idCol: 2, nameCol: 3, typeCol: -1, allowedTypes: null }
    ];
  }
  if (mk === "liveBroadcast") {
    return [
      { name: LIVE_BROADCAST_ATTENDANCE_SHEET, idCol: 5, nameCol: 6, typeCol: -1, allowedTypes: null }
    ];
  }
  return [];
}

function collectMatchingRowsForPurgeGS(ss, targetStudents, purgeMode, moduleKey) {
  var descriptors = getSheetDescriptorsForPurgeGS(purgeMode, moduleKey);
  var studentById = {};
  var studentIdsByNormName = {};
  var byStudent = {};

  for (var si = 0; si < targetStudents.length; si++) {
    var st = targetStudents[si];
    var sid = normRegDigitsGS(st.id);
    if (!sid) continue;
    studentById[sid] = st;
    var nNm = normCohortTextGS(st.name);
    if (nNm) {
      if (!studentIdsByNormName[nNm]) studentIdsByNormName[nNm] = [];
      studentIdsByNormName[nNm].push(sid);
    }
    byStudent[sid] = {
      student: st,
      sheets: {},
      rawRowsForMedia: [],
      totalRows: 0
    };
  }

  var sheetBreakdown = [];
  var totalMatchedRows = 0;
  var allMatchedRawRows = [];
  var deletionsBySheet = {};

  for (var di = 0; di < descriptors.length; di++) {
    var desc = descriptors[di];
    var sh = desc.name === LIVE_BROADCAST_ATTENDANCE_SHEET ? findLiveBroadcastSheetGS(ss) : ss.getSheetByName(desc.name);
    var outSheetName = sh ? sh.getName() : desc.name;
    if (!sh) {
      sheetBreakdown.push({ sheetName: outSheetName, count: 0 });
      continue;
    }
    var lr = sh.getLastRow();
    var lc = sh.getLastColumn();
    if (lr <= 1 || lc < 1) {
      sheetBreakdown.push({ sheetName: outSheetName, count: 0 });
      continue;
    }
    var headers = sh.getRange(1, 1, 1, lc).getValues()[0].map(function(h) { return String(h || "").trim(); });
    var vals = sh.getRange(2, 1, lr - 1, lc).getValues();
    var matchedHere = 0;
    var rowNumsToDelete = [];

    for (var r = 0; r < vals.length; r++) {
      var row = vals[r];
      var rowSid = desc.idCol >= 0 && desc.idCol < row.length ? normRegDigitsGS(row[desc.idCol]) : "";
      var rowName = desc.nameCol >= 0 && desc.nameCol < row.length ? normCohortTextGS(row[desc.nameCol]) : "";
      var matchedSid = "";

      if (rowSid && studentById[rowSid]) {
        matchedSid = rowSid;
      } else if (!rowSid && rowName && studentIdsByNormName[rowName] && studentIdsByNormName[rowName].length === 1) {
        matchedSid = studentIdsByNormName[rowName][0];
      }
      if (!matchedSid) continue;

      if (desc.typeCol >= 0 && Array.isArray(desc.allowedTypes)) {
        var rTypeVal = String(row[desc.typeCol] || "").trim().toLowerCase();
        if (desc.allowedTypes.indexOf(rTypeVal) === -1) {
          continue;
        }
      }

      matchedHere++;
      totalMatchedRows++;
      var sheetRowNumber = r + 2;
      rowNumsToDelete.push(sheetRowNumber);

      var serialRow = row.map(function(cell) {
        if (cell instanceof Date) {
          return Utilities.formatDate(cell, ss.getSpreadsheetTimeZone() || "Asia/Riyadh", "yyyy-MM-dd HH:mm:ss");
        }
        return cell;
      });
      allMatchedRawRows.push(serialRow);

      var sb = byStudent[matchedSid];
      if (!sb.sheets[outSheetName]) {
        sb.sheets[outSheetName] = { sheetName: outSheetName, headers: headers, rows: [] };
      }
      sb.sheets[outSheetName].rows.push(serialRow);
      sb.rawRowsForMedia.push(serialRow);
      sb.totalRows++;
    }

    sheetBreakdown.push({ sheetName: outSheetName, count: matchedHere });
    if (rowNumsToDelete.length > 0) {
      deletionsBySheet[outSheetName] = rowNumsToDelete;
    }
  }

  var mediaSummary = collectMediaFromRowsGS(allMatchedRawRows);
  return {
    students: targetStudents,
    byStudent: byStudent,
    sheetBreakdown: sheetBreakdown,
    totalMatchedRows: totalMatchedRows,
    deletionsBySheet: deletionsBySheet,
    mediaSummary: mediaSummary
  };
}

function previewPurgeScopeGS(ss, payload) {
  var resolved = resolveTargetStudentsForPurgeGS(ss, payload);
  var purgeMode = String(payload.purgeMode || "results_only").trim();
  var moduleKey = String(payload.moduleKey || "pronunciation").trim();
  var collected = collectMatchingRowsForPurgeGS(ss, resolved.students, purgeMode, moduleKey);
  return {
    success: true,
    archiveHandled: true,
    scopeType: String(payload.scopeType || "cohort"),
    programId: resolved.programId,
    programName: resolved.programName,
    classroomId: resolved.classroomId,
    classroomName: resolved.classroomName,
    purgeMode: purgeMode,
    moduleKey: moduleKey,
    studentsCount: resolved.students.length,
    students: resolved.students,
    totalMatchedRows: collected.totalMatchedRows,
    sheetBreakdown: collected.sheetBreakdown,
    driveFilesCount: collected.mediaSummary.driveIds.length,
    cloudinaryFilesCount: collected.mediaSummary.cloudinaryItems.length
  };
}

function deleteSheetRowsDescendingGS(sheet, rowNumbers) {
  if (!sheet || !Array.isArray(rowNumbers) || rowNumbers.length === 0) return 0;
  var sorted = rowNumbers.slice().sort(function(a, b) { return b - a; });
  var deleted = 0;
  var prev = -1;
  for (var i = 0; i < sorted.length; i++) {
    var rn = sorted[i];
    if (rn <= 1 || rn === prev) continue;
    try {
      sheet.deleteRow(rn);
      deleted++;
      prev = rn;
    } catch (e) {}
  }
  return deleted;
}

function executePurgeOrArchiveGS(ss, payload) {
  var resolved = resolveTargetStudentsForPurgeGS(ss, payload);
  var scopeType = String(payload.scopeType || "cohort").trim();
  var purgeMode = String(payload.purgeMode || "results_only").trim();
  var moduleKey = String(payload.moduleKey || "").trim();
  var deliveryMode = String(payload.deliveryMode || "archive").trim(); // "archive" | "permanent_delete"
  var deleteMediaFiles = Boolean(payload.deleteMediaFiles) && deliveryMode === "permanent_delete";

  var collected = collectMatchingRowsForPurgeGS(ss, resolved.students, purgeMode, moduleKey);
  if (collected.totalMatchedRows === 0) {
    return {
      success: false,
      archiveHandled: true,
      error: "لا توجد أي سجلات مطابقة للنطاق المختار حالياً."
    };
  }

  var tz = ss.getSpreadsheetTimeZone() || "Asia/Riyadh";
  var nowObj = new Date();
  var batchId = "arch_" + Utilities.formatDate(nowObj, tz, "yyyyMMdd_HHmmss") + "_" + Math.floor(Math.random() * 900 + 100);
  var archivedAt = Utilities.formatDate(nowObj, tz, "yyyy/MM/dd HH:mm");
  var archivedStudentsCount = 0;

  if (deliveryMode === "archive") {
    var archSheet = getArchiveRecordsSheetGS(ss);
    var rowsToAppend = [];
    var stuKeys = Object.keys(collected.byStudent);
    for (var i = 0; i < stuKeys.length; i++) {
      var sid = stuKeys[i];
      var sb = collected.byStudent[sid];
      if (!sb || sb.totalRows === 0) continue;
      archivedStudentsCount++;

      var sheetNames = Object.keys(sb.sheets);
      var summaryParts = [];
      var sheetsArr = [];
      for (var sn = 0; sn < sheetNames.length; sn++) {
        var sObj = sb.sheets[sheetNames[sn]];
        if (sObj && sObj.rows.length > 0) {
          summaryParts.push(sObj.sheetName + ": " + sObj.rows.length);
          sheetsArr.push(sObj);
        }
      }
      var stuMedia = collectMediaFromRowsGS(sb.rawRowsForMedia);
      var payloadStr = JSON.stringify({ sheets: sheetsArr });
      var mediaJsonStr = JSON.stringify({
        driveUrls: stuMedia.driveUrls,
        cloudinaryItems: stuMedia.cloudinaryItems
      });

      var CHUNK_LIMIT = 40000;
      var chunks = [];
      if (payloadStr.length <= CHUNK_LIMIT) {
        chunks.push(payloadStr);
      } else {
        for (var pos = 0; pos < payloadStr.length; pos += CHUNK_LIMIT) {
          chunks.push(payloadStr.slice(pos, pos + CHUNK_LIMIT));
        }
      }

      for (var ch = 0; ch < chunks.length; ch++) {
        rowsToAppend.push([
          batchId,
          archivedAt,
          scopeType,
          purgeMode,
          moduleKey || "all",
          sb.student.programId || resolved.programId || "",
          sb.student.programName || resolved.programName || "",
          sb.student.classroomId || resolved.classroomId || "",
          sb.student.classroomName || resolved.classroomName || "",
          sb.student.id,
          sb.student.name,
          summaryParts.join(" | "),
          sb.totalRows,
          ch === 0 ? mediaJsonStr : "{}",
          chunks[ch],
          ch + 1,
          chunks.length,
          "archived"
        ]);
      }
    }
    if (rowsToAppend.length > 0) {
      var startR = archSheet.getLastRow() + 1;
      archSheet.getRange(startR, 1, rowsToAppend.length, 18).setValues(rowsToAppend);
    }
  }

  var deletedRowsTotal = 0;
  var delSheetNames = Object.keys(collected.deletionsBySheet);
  for (var ds = 0; ds < delSheetNames.length; ds++) {
    var targetSh = ss.getSheetByName(delSheetNames[ds]);
    deletedRowsTotal += deleteSheetRowsDescendingGS(targetSh, collected.deletionsBySheet[delSheetNames[ds]]);
  }

  var trashedDriveCount = 0;
  var cloudinaryToDelete = [];
  if (deleteMediaFiles) {
    for (var dIdx = 0; dIdx < collected.mediaSummary.driveIds.length; dIdx++) {
      try {
        var fObj = DriveApp.getFileById(collected.mediaSummary.driveIds[dIdx]);
        if (fObj && !fObj.isTrashed()) {
          fObj.setTrashed(true);
          trashedDriveCount++;
        }
      } catch (trErr) {}
    }
    cloudinaryToDelete = collected.mediaSummary.cloudinaryItems;
  }

  return {
    success: true,
    archiveHandled: true,
    deliveryMode: deliveryMode,
    batchId: deliveryMode === "archive" ? batchId : "",
    archivedAt: archivedAt,
    studentsCount: deliveryMode === "archive" ? archivedStudentsCount : resolved.students.length,
    deletedRowsCount: deletedRowsTotal,
    trashedDriveCount: trashedDriveCount,
    cloudinaryToDelete: cloudinaryToDelete,
    message: deliveryMode === "archive"
      ? ("تم نقل " + deletedRowsTotal + " صفاً (" + archivedStudentsCount + " طالب) إلى ورقة الأرشيف بنجاح.")
      : ("تم حذف " + deletedRowsTotal + " صفاً نهائياً بنجاح.")
  };
}

function readAllArchiveEntriesGS(ss) {
  var sheet = getArchiveRecordsSheetGS(ss);
  var lr = sheet.getLastRow();
  if (lr <= 1) return { records: [], batches: [] };
  var vals = sheet.getRange(2, 1, lr - 1, Math.max(18, sheet.getLastColumn())).getValues();

  var groupedMap = {};
  var orderKeys = [];
  for (var i = 0; i < vals.length; i++) {
    var row = vals[i];
    var bId = String(row[0] || "").trim();
    var sid = normRegDigitsGS(row[9] || "");
    if (!bId || !sid) continue;
    var gKey = bId + "::" + sid;
    if (!groupedMap[gKey]) {
      groupedMap[gKey] = {
        key: gKey,
        batchId: bId,
        archivedAt: String(row[1] || "").trim(),
        actionType: String(row[2] || "").trim(),
        purgeMode: String(row[3] || "").trim(),
        moduleScope: String(row[4] || "").trim(),
        programId: String(row[5] || "").trim(),
        programName: String(row[6] || "").trim(),
        classroomId: String(row[7] || "").trim(),
        classroomName: String(row[8] || "").trim(),
        studentId: sid,
        studentName: String(row[10] || "").trim(),
        summaryText: String(row[11] || "").trim(),
        recordsCount: Number(row[12] || 0),
        mediaUrlsJson: String(row[13] || "{}"),
        status: String(row[17] || "archived").trim(),
        chunks: [],
        rowNumbers: []
      };
      orderKeys.push(gKey);
    }
    groupedMap[gKey].chunks.push({
      part: Number(row[15] || 1),
      text: String(row[14] || "")
    });
    groupedMap[gKey].rowNumbers.push(i + 2);
  }

  var records = [];
  var batchesMap = {};
  var batchOrder = [];

  for (var k = 0; k < orderKeys.length; k++) {
    var g = groupedMap[orderKeys[k]];
    g.chunks.sort(function(a, b) { return a.part - b.part; });
    var rawJsonStr = g.chunks.map(function(c) { return c.text; }).join("");
    var mediaObj = { driveUrls: [], cloudinaryItems: [] };
    try {
      var pm = JSON.parse(g.mediaUrlsJson || "{}");
      if (pm && typeof pm === "object") {
        mediaObj.driveUrls = Array.isArray(pm.driveUrls) ? pm.driveUrls : [];
        mediaObj.cloudinaryItems = Array.isArray(pm.cloudinaryItems) ? pm.cloudinaryItems : [];
      }
    } catch (mErr) {}

    var sheetDetails = [];
    try {
      var parsedRaw = JSON.parse(rawJsonStr || "{}");
      if (parsedRaw && Array.isArray(parsedRaw.sheets)) {
        for (var s = 0; s < parsedRaw.sheets.length; s++) {
          var shObj = parsedRaw.sheets[s];
          sheetDetails.push({
            sheetName: shObj.sheetName,
            headers: shObj.headers || [],
            rowsCount: Array.isArray(shObj.rows) ? shObj.rows.length : 0,
            rows: Array.isArray(shObj.rows) ? shObj.rows : []
          });
        }
      }
    } catch (rErr) {}

    var rec = {
      key: g.key,
      batchId: g.batchId,
      archivedAt: g.archivedAt,
      actionType: g.actionType,
      purgeMode: g.purgeMode,
      moduleScope: g.moduleScope,
      programId: g.programId,
      programName: g.programName,
      classroomId: g.classroomId,
      classroomName: g.classroomName,
      studentId: g.studentId,
      studentName: g.studentName,
      summaryText: g.summaryText,
      recordsCount: g.recordsCount,
      mediaUrls: mediaObj,
      sheetDetails: sheetDetails,
      rowNumbers: g.rowNumbers,
      status: g.status
    };
    records.push(rec);

    if (!batchesMap[g.batchId]) {
      batchesMap[g.batchId] = {
        batchId: g.batchId,
        archivedAt: g.archivedAt,
        actionType: g.actionType,
        purgeMode: g.purgeMode,
        moduleScope: g.moduleScope,
        programId: g.programId,
        programName: g.programName,
        classroomId: g.classroomId,
        classroomName: g.classroomName,
        studentsCount: 0,
        totalRecordsCount: 0
      };
      batchOrder.push(g.batchId);
    }
    batchesMap[g.batchId].studentsCount++;
    batchesMap[g.batchId].totalRecordsCount += g.recordsCount;
  }

  records.reverse();
  var batches = batchOrder.map(function(id) { return batchesMap[id]; }).reverse();
  return { records: records, batches: batches };
}

function getOrCreateTargetSheetForRestoreGS(ss, sheetName, fallbackHeaders) {
  if (sheetName === "ID registrants") return getIDRegistrantsSheet(ss);
  if (sheetName === "answers 1") return getAnswers1Sheet(ss);
  if (sheetName === "answers 2") return getAnswers2Sheet(ss);
  if (sheetName === "answers 3") return getAnswers3Sheet(ss);
  if (sheetName === WRITING_ANSWERS_SHEET_NAME) return getAnswers4Sheet(ss);
  if (sheetName === "اجابات صيد") return getCatchAnswersSheet(ss);
  if (sheetName === "سجل_المحاولات") return getRetriesSheet(ss);
  if (sheetName === VIDEO_ANSWERS_SHEET_NAME) return getVideoAnswersSheet(ss);
  if (sheetName === VIDEO_CORRECTIONS_SHEET_NAME) return getVideoCorrectionsSheet(ss);
  if (sheetName === MARKING_CORRECTIONS_SHEET_NAME) return getMarkingCorrectionsSheet(ss);
  if (sheetName === TELEGRAM_USERS_SHEET_NAME) return getTelegramUsersSheet(ss);
  if (sheetName === ATTENDANCE_SHEET_NAME) return getAttendanceSheetGS(ss);
  if (sheetName === LIVE_BROADCAST_ATTENDANCE_SHEET || sheetName === "حضور_البث_المباشر") return getLiveBroadcastAttendanceSheetGS(ss);

  var sh = ss.getSheetByName(sheetName);
  if (!sh) {
    sh = ss.insertSheet(sheetName);
    if (Array.isArray(fallbackHeaders) && fallbackHeaders.length > 0) {
      sh.getRange(1, 1, 1, fallbackHeaders.length).setValues([fallbackHeaders]);
    }
  }
  return sh;
}

function restoreArchiveRecordsGS(ss, payload) {
  var restoreMode = String(payload.restoreMode || "individual").trim(); // "individual" | "batch"
  var targetBatchId = String(payload.batchId || "").trim();
  var targetStudentId = normRegDigitsGS(payload.studentId || "");
  var targetKey = String(payload.key || "").trim();

  var parsed = readAllArchiveEntriesGS(ss);
  var matches = parsed.records.filter(function(rec) {
    if (targetKey) return rec.key === targetKey;
    if (restoreMode === "batch") return targetBatchId && rec.batchId === targetBatchId;
    return targetBatchId && rec.batchId === targetBatchId && targetStudentId && rec.studentId === targetStudentId;
  });

  if (matches.length === 0) {
    return { success: false, archiveHandled: true, error: "لم يتم العثور على السجل المؤرشف للاسترجاع." };
  }

  var existingRegIds = {};
  try {
    var curRegs = readAllRegistrantsGS(getIDRegistrantsSheet(ss));
    for (var ri = 0; ri < curRegs.length; ri++) {
      existingRegIds[curRegs[ri].id] = true;
    }
  } catch (re) {}

  var restoredRows = 0;
  var restoredStudents = 0;
  var archiveRowNumsToDelete = [];

  for (var m = 0; m < matches.length; m++) {
    var rec = matches[m];
    restoredStudents++;
    for (var s = 0; s < rec.sheetDetails.length; s++) {
      var sd = rec.sheetDetails[s];
      if (!sd || !Array.isArray(sd.rows) || sd.rows.length === 0) continue;
      var targetSh = getOrCreateTargetSheetForRestoreGS(ss, sd.sheetName, sd.headers);
      var targetCols = Math.max(targetSh.getLastColumn(), (sd.headers || []).length, 1);
      var targetHeaders = targetSh.getLastRow() >= 1
        ? targetSh.getRange(1, 1, 1, targetCols).getValues()[0].map(function(h) { return String(h || "").trim(); })
        : (sd.headers || []);

      var rowsToInsert = [];
      for (var rIdx = 0; rIdx < sd.rows.length; rIdx++) {
        var oldRow = sd.rows[rIdx];
        if (sd.sheetName === "ID registrants") {
          var regIdCandidate = normRegDigitsGS(oldRow[0] || "");
          if (regIdCandidate && existingRegIds[regIdCandidate]) {
            continue;
          }
          if (regIdCandidate) existingRegIds[regIdCandidate] = true;
        }
        var aligned = [];
        for (var cIdx = 0; cIdx < Math.max(targetHeaders.length, oldRow.length); cIdx++) {
          aligned.push("");
        }
        if (Array.isArray(sd.headers) && sd.headers.length > 0 && targetHeaders.length > 0) {
          for (var oc = 0; oc < oldRow.length; oc++) {
            var hName = String(sd.headers[oc] || "").trim();
            var destCol = hName ? targetHeaders.indexOf(hName) : oc;
            if (destCol === -1) destCol = oc;
            if (destCol >= 0 && destCol < aligned.length) {
              aligned[destCol] = oldRow[oc];
            }
          }
        } else {
          for (var oc2 = 0; oc2 < oldRow.length; oc2++) {
            aligned[oc2] = oldRow[oc2];
          }
        }
        rowsToInsert.push(aligned);
      }

      if (rowsToInsert.length > 0) {
        var insColCount = rowsToInsert[0].length;
        var nextRow = Math.max(2, targetSh.getLastRow() + 1);
        targetSh.getRange(nextRow, 1, rowsToInsert.length, insColCount).setValues(rowsToInsert);
        restoredRows += rowsToInsert.length;
      }
    }
    for (var rn = 0; rn < rec.rowNumbers.length; rn++) {
      archiveRowNumsToDelete.push(rec.rowNumbers[rn]);
    }
  }

  var archSh = getArchiveRecordsSheetGS(ss);
  deleteSheetRowsDescendingGS(archSh, archiveRowNumsToDelete);

  return {
    success: true,
    archiveHandled: true,
    restoredStudents: restoredStudents,
    restoredRows: restoredRows,
    message: "تم استرجاع بيانات " + restoredStudents + " طالب (" + restoredRows + " صف) إلى الأوراق الأصلية بنجاح."
  };
}

function deleteArchiveRecordsPermanentlyGS(ss, payload) {
  var deleteMode = String(payload.deleteMode || "individual").trim();
  var targetBatchId = String(payload.batchId || "").trim();
  var targetStudentId = normRegDigitsGS(payload.studentId || "");
  var targetKey = String(payload.key || "").trim();
  var deleteMediaFiles = Boolean(payload.deleteMediaFiles);

  var parsed = readAllArchiveEntriesGS(ss);
  var matches = parsed.records.filter(function(rec) {
    if (targetKey) return rec.key === targetKey;
    if (deleteMode === "batch") return targetBatchId && rec.batchId === targetBatchId;
    return targetBatchId && rec.batchId === targetBatchId && targetStudentId && rec.studentId === targetStudentId;
  });

  if (matches.length === 0) {
    return { success: false, archiveHandled: true, error: "لم يتم العثور على السجل في الأرشيف لحذفه." };
  }

  var rowNumsToDelete = [];
  var rawRowsForMedia = [];
  var archivedDriveMap = {};
  var archivedCldMap = {};

  for (var i = 0; i < matches.length; i++) {
    var rec = matches[i];
    for (var rn = 0; rn < rec.rowNumbers.length; rn++) {
      rowNumsToDelete.push(rec.rowNumbers[rn]);
    }
    if (deleteMediaFiles) {
      if (rec.mediaUrls && Array.isArray(rec.mediaUrls.driveUrls)) {
        for (var du = 0; du < rec.mediaUrls.driveUrls.length; du++) {
          collectMediaUrlsFromValueGS(rec.mediaUrls.driveUrls[du], archivedDriveMap, archivedCldMap, null);
        }
      }
      if (rec.mediaUrls && Array.isArray(rec.mediaUrls.cloudinaryItems)) {
        for (var cu = 0; cu < rec.mediaUrls.cloudinaryItems.length; cu++) {
          var ci = rec.mediaUrls.cloudinaryItems[cu];
          if (ci && ci.url) collectMediaUrlsFromValueGS(ci.url, archivedDriveMap, archivedCldMap, null);
        }
      }
      for (var s = 0; s < rec.sheetDetails.length; s++) {
        var sd = rec.sheetDetails[s];
        if (Array.isArray(sd.rows)) {
          for (var rr = 0; rr < sd.rows.length; rr++) {
            rawRowsForMedia.push(sd.rows[rr]);
          }
        }
      }
    }
  }

  var trashedDriveCount = 0;
  var cloudinaryToDelete = [];
  if (deleteMediaFiles) {
    var fromRowsMedia = collectMediaFromRowsGS(rawRowsForMedia);
    for (var fi = 0; fi < fromRowsMedia.driveIds.length; fi++) {
      archivedDriveMap[fromRowsMedia.driveIds[fi]] = fromRowsMedia.driveUrls[fi];
    }
    for (var fc = 0; fc < fromRowsMedia.cloudinaryItems.length; fc++) {
      var cm = fromRowsMedia.cloudinaryItems[fc];
      archivedCldMap[cm.resourceType + "::" + cm.publicId] = cm;
    }
    var driveIds = Object.keys(archivedDriveMap);
    for (var dIdx = 0; dIdx < driveIds.length; dIdx++) {
      try {
        var fObj = DriveApp.getFileById(driveIds[dIdx]);
        if (fObj && !fObj.isTrashed()) {
          fObj.setTrashed(true);
          trashedDriveCount++;
        }
      } catch (e) {}
    }
    cloudinaryToDelete = Object.keys(archivedCldMap).map(function(k) { return archivedCldMap[k]; });
  }

  var archSh = getArchiveRecordsSheetGS(ss);
  var deletedArchiveRows = deleteSheetRowsDescendingGS(archSh, rowNumsToDelete);

  return {
    success: true,
    archiveHandled: true,
    deletedEntriesCount: matches.length,
    deletedArchiveRows: deletedArchiveRows,
    trashedDriveCount: trashedDriveCount,
    cloudinaryToDelete: cloudinaryToDelete,
    message: "تم حذف " + matches.length + " سجل من الأرشيف نهائياً."
  };
}

function addMediaToStudentBagMapGS(mediaMap, category, url, label, lesson, dateStr) {
  var u = String(url || "").trim();
  if (!u || (u.indexOf("http://") !== 0 && u.indexOf("https://") !== 0)) return;
  if (mediaMap[u]) return;
  var source = "other";
  if (extractDriveFileIdGS(u)) source = "drive";
  else if (u.indexOf("res.cloudinary.com") !== -1) source = "cloudinary";
  mediaMap[u] = {
    category: category,
    url: u,
    label: String(label || "").trim() || category,
    lesson: String(lesson || "").trim(),
    date: String(dateStr || "").trim(),
    source: source
  };
}

function studentBagVerifyAndFetchGS(ss, payload, isAdminBypass) {
  var cfg = readArchiveConfigGS(ss);
  if (!isAdminBypass && !cfg.bagPortalEnabled) {
    return {
      success: false,
      archiveHandled: true,
      code: "PORTAL_DISABLED",
      error: "بوابة تحميل حقيبة الملفات مغلقة حالياً من قِبل الإدارة."
    };
  }

  var sid = normRegDigitsGS(payload.studentId || "");
  var sname = String(payload.studentName || "").trim();
  if (!sid || (!isAdminBypass && !sname)) {
    return {
      success: false,
      archiveHandled: true,
      code: "MISSING_CREDENTIALS",
      error: "يرجى إدخال اسم الطالب ورقم المشترك (ID)."
    };
  }

  var lookups = buildScheduleLookupsGS(ss);
  var allRegs = readAllRegistrantsGS(getIDRegistrantsSheet(ss));
  var activeMatch = null;
  for (var i = 0; i < allRegs.length; i++) {
    if (allRegs[i].id === sid) {
      activeMatch = allRegs[i];
      break;
    }
  }

  var archiveParsed = readAllArchiveEntriesGS(ss);
  var studentArchiveRecords = archiveParsed.records.filter(function(r) { return r.studentId === sid; });

  var resolvedName = activeMatch ? activeMatch.name : (studentArchiveRecords.length > 0 ? studentArchiveRecords[0].studentName : (isAdminBypass ? sname : ""));
  if (!resolvedName) {
    return {
      success: false,
      archiveHandled: true,
      code: "NOT_FOUND",
      error: "لم يتم العثور على هذا الرقم في السجلات النشطة أو المؤرشفة."
    };
  }

  if (!isAdminBypass && normCohortTextGS(resolvedName) !== normCohortTextGS(sname)) {
    return {
      success: false,
      archiveHandled: true,
      code: "NAME_MISMATCH",
      error: "رقم المشترك موجود ولكن الاسم غير مطابق للاسم المسجل."
    };
  }

  var stuProgramId = activeMatch ? (activeMatch.programId || "") : (studentArchiveRecords[0] ? studentArchiveRecords[0].programId : "");
  var stuClassroomId = activeMatch ? (activeMatch.classroomId || "") : (studentArchiveRecords[0] ? studentArchiveRecords[0].classroomId : "");
  var stuProgramName = lookups.progById[stuProgramId] || stuProgramId || (studentArchiveRecords[0] ? studentArchiveRecords[0].programName : "");
  var clsObj = lookups.clsById[stuClassroomId];
  var stuClassroomName = clsObj ? clsObj.name : (stuClassroomId || (studentArchiveRecords[0] ? studentArchiveRecords[0].classroomName : ""));
  var stuPreferredLang = activeMatch ? activeMatch.preferredLang : "ar";

  // Check scope authorization
  var scope = cfg.bagAllowedScope || "archived_only";
  var authorized = Boolean(isAdminBypass);
  if (!authorized && scope === "all") {
    authorized = true;
  } else if (!authorized && scope === "archived_only") {
    authorized = studentArchiveRecords.length > 0;
  } else if (scope === "specific_ids") {
    authorized = cfg.bagAllowedIds.indexOf(sid) !== -1;
  } else if (scope === "specific_cohorts") {
    var cohortSources = [];
    if (activeMatch) {
      cohortSources.push({ programId: activeMatch.programId, classroomId: activeMatch.classroomId });
    }
    for (var ar = 0; ar < studentArchiveRecords.length; ar++) {
      cohortSources.push({
        programId: studentArchiveRecords[ar].programId || studentArchiveRecords[ar].programName,
        classroomId: studentArchiveRecords[ar].classroomId || studentArchiveRecords[ar].classroomName
      });
    }
    for (var ac = 0; ac < cfg.bagAllowedCohorts.length; ac++) {
      var rule = cfg.bagAllowedCohorts[ac];
      if (!rule) continue;
      for (var cs = 0; cs < cohortSources.length; cs++) {
        if (doesRegMatchCohortGS(cohortSources[cs], lookups, rule.programId || "", rule.programName || "", rule.classroomId || "", rule.classroomName || "")) {
          authorized = true;
          break;
        }
      }
      if (authorized) break;
    }
  }

  if (!authorized) {
    return {
      success: false,
      archiveHandled: true,
      code: "NOT_AUTHORIZED_SCOPE",
      error: "حسابك غير مشمول في صلاحية تحميل الحقيبة في هذه الفترة. يرجى مراجعة الإدارة."
    };
  }

  // Gather all rows for this student from BOTH active sheets AND archived records
  var sheetRowsBySheet = {};
  var pushSheetRow = function(sName, rowArr) {
    if (!sheetRowsBySheet[sName]) sheetRowsBySheet[sName] = [];
    sheetRowsBySheet[sName].push(rowArr);
  };

  // 1) Active sheets
  var activeDescriptors = getSheetDescriptorsForPurgeGS("full", "");
  for (var ad = 0; ad < activeDescriptors.length; ad++) {
    var desc = activeDescriptors[ad];
    var sh = desc.name === LIVE_BROADCAST_ATTENDANCE_SHEET ? findLiveBroadcastSheetGS(ss) : ss.getSheetByName(desc.name);
    if (!sh || sh.getLastRow() <= 1 || sh.getLastColumn() < 1) continue;
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    for (var r = 0; r < vals.length; r++) {
      var row = vals[r];
      var rSid = desc.idCol >= 0 && desc.idCol < row.length ? normRegDigitsGS(row[desc.idCol]) : "";
      if (rSid === sid) {
        pushSheetRow(desc.name, row);
      }
    }
  }

  // 2) Archived records
  for (var sa = 0; sa < studentArchiveRecords.length; sa++) {
    var sRec = studentArchiveRecords[sa];
    for (var sdIdx = 0; sdIdx < sRec.sheetDetails.length; sdIdx++) {
      var sd = sRec.sheetDetails[sdIdx];
      if (Array.isArray(sd.rows)) {
        for (var sr = 0; sr < sd.rows.length; sr++) {
          pushSheetRow(sd.sheetName, sd.rows[sr]);
        }
      }
    }
  }

  var mediaMap = {};
  if (activeMatch) {
    if (activeMatch.photoUrl) addMediaToStudentBagMapGS(mediaMap, "image", activeMatch.photoUrl, "الصورة الشخصية للطالب", "الملف الشخصي", "");
    if (activeMatch.handwrittenNameUrl) addMediaToStudentBagMapGS(mediaMap, "image", activeMatch.handwrittenNameUrl, "الاسم بالخط اليدوي", "الملف الشخصي", "");
  }

  var reportData = {
    pronunciation: [],
    matching: [],
    dictation: [],
    writing: [],
    catchGame: [],
    video: [],
    corrections: [],
    attendance: [],
    liveBroadcast: []
  };

  // ID registrants from archive if needed
  var idRows = sheetRowsBySheet["ID registrants"] || [];
  for (var idr = 0; idr < idRows.length; idr++) {
    if (idRows[idr][12]) addMediaToStudentBagMapGS(mediaMap, "image", idRows[idr][12], "الصورة الشخصية للطالب", "الملف الشخصي", "");
    if (idRows[idr][13]) addMediaToStudentBagMapGS(mediaMap, "image", idRows[idr][13], "الاسم بالخط اليدوي", "الملف الشخصي", "");
  }

  // answers 1 (Pronunciation)
  var a1 = sheetRowsBySheet["answers 1"] || [];
  for (var i1 = 0; i1 < a1.length; i1++) {
    var row1 = a1[i1];
    var d1 = String(row1[0] || "").trim();
    var topic1 = String(row1[3] || "").trim();
    for (var c1 = 5; c1 < row1.length; c1 += 5) {
      var w1 = String(row1[c1] || "").trim();
      if (!w1) continue;
      var aud1 = String(row1[c1 + 2] || "").trim();
      var sc1 = String(row1[c1 + 3] || "").trim();
      var gr1 = String(row1[c1 + 4] || "").trim();
      reportData.pronunciation.push({ date: d1, lesson: topic1, word: w1, score: sc1, grade: gr1 });
      if (aud1) addMediaToStudentBagMapGS(mediaMap, "audio", aud1, "تسجيل نطق: " + w1, topic1, d1);
    }
  }

  // answers 2 (Matching)
  var a2 = sheetRowsBySheet["answers 2"] || [];
  for (var i2 = 0; i2 < a2.length; i2++) {
    reportData.matching.push({
      date: String(a2[i2][0] || "").trim(),
      lesson: String(a2[i2][3] || "").trim(),
      status: String(a2[i2][4] || "").trim()
    });
  }

  // answers 3 (Dictation)
  var a3 = sheetRowsBySheet["answers 3"] || [];
  for (var i3 = 0; i3 < a3.length; i3++) {
    reportData.dictation.push({
      date: String(a3[i3][0] || "").trim(),
      lesson: String(a3[i3][3] || "").trim(),
      status: String(a3[i3][4] || "").trim()
    });
  }

  // answers 4 (Writing)
  var a4 = sheetRowsBySheet[WRITING_ANSWERS_SHEET_NAME] || [];
  for (var i4 = 0; i4 < a4.length; i4++) {
    var row4 = a4[i4];
    var d4 = String(row4[0] || "").trim();
    var top4 = String(row4[3] || "").trim();
    for (var c4 = 5; c4 < row4.length; c4 += 5) {
      var txt4 = String(row4[c4 + 1] || "").trim();
      var img4 = String(row4[c4 + 2] || "").trim();
      var sc4 = String(row4[c4 + 3] || "").trim();
      if (!txt4 && !img4 && !sc4) continue;
      reportData.writing.push({ date: d4, lesson: top4, item: txt4, score: sc4 });
      if (img4) addMediaToStudentBagMapGS(mediaMap, "image", img4, "واجب كتابة: " + (txt4 || top4), top4, d4);
    }
  }

  // اجابات صيد (Catch)
  var acRows = sheetRowsBySheet["اجابات صيد"] || [];
  for (var ic = 0; ic < acRows.length; ic++) {
    reportData.catchGame.push({
      date: String(acRows[ic][0] || "").trim(),
      lesson: String(acRows[ic][3] || "").trim(),
      status: String(acRows[ic][4] || "").trim()
    });
  }

  // فيديو_الإجابات
  var vaRows = sheetRowsBySheet[VIDEO_ANSWERS_SHEET_NAME] || [];
  for (var iv = 0; iv < vaRows.length; iv++) {
    var rva = vaRows[iv];
    var vd = String(rva[0] || "").trim();
    var vTop = String(rva[5] || rva[4] || "").trim();
    reportData.video.push({
      date: vd,
      lesson: vTop,
      status: String(rva[6] || "").trim(),
      videoScore: rva[7] || 0,
      audioScore: rva[8] || 0
    });
    if (rva[11]) addMediaToStudentBagMapGS(mediaMap, "image", rva[11], "صورة واجب الفيديو: " + vTop, vTop, vd);
    if (rva[12]) addMediaToStudentBagMapGS(mediaMap, "audio", rva[12], "تسجيل صوتي للفيديو: " + vTop, vTop, vd);
  }

  // تصحيح_الواجبات
  var mcRows = sheetRowsBySheet[MARKING_CORRECTIONS_SHEET_NAME] || [];
  for (var im = 0; im < mcRows.length; im++) {
    var rm = mcRows[im];
    var md = String(rm[14] || "").trim();
    var mLess = String(rm[5] || rm[4] || "").trim();
    reportData.corrections.push({
      type: String(rm[1] || "").trim(),
      lesson: mLess,
      status: String(rm[6] || "").trim(),
      score: rm[7],
      rating: String(rm[8] || "").trim(),
      notes: String(rm[9] || "").trim(),
      teacherName: String(rm[13] || "").trim(),
      date: md
    });
    if (rm[10]) addMediaToStudentBagMapGS(mediaMap, "image", rm[10], "السبورة المصححة: " + mLess, mLess, md);
    var addImgArr = parseJsonStrArrayGS(rm[16]);
    for (var ai = 0; ai < addImgArr.length; ai++) {
      addMediaToStudentBagMapGS(mediaMap, "image", addImgArr[ai], "صورة توضيحية من المعلم: " + mLess, mLess, md);
    }
    if (rm[11]) addMediaToStudentBagMapGS(mediaMap, "audio", rm[11], "توجيه المعلم الصوتي: " + mLess, mLess, md);
    var addAudArr = parseJsonStrArrayGS(rm[17]);
    for (var aa = 0; aa < addAudArr.length; aa++) {
      addMediaToStudentBagMapGS(mediaMap, "audio", addAudArr[aa], "صوت توضيحي من المعلم: " + mLess, mLess, md);
    }
    if (cfg.bagAllowVideos !== false) {
      if (rm[12]) addMediaToStudentBagMapGS(mediaMap, "video", rm[12], "فيديو تصحيح المعلم: " + mLess, mLess, md);
      var addVidArr = parseJsonStrArrayGS(rm[18]);
      for (var av = 0; av < addVidArr.length; av++) {
        addMediaToStudentBagMapGS(mediaMap, "video", addVidArr[av], "فيديو تصحيح المعلم: " + mLess, mLess, md);
      }
    }
  }

  // فيديو_التصحيح (fallback media)
  var vcRows = sheetRowsBySheet[VIDEO_CORRECTIONS_SHEET_NAME] || [];
  for (var ivc = 0; ivc < vcRows.length; ivc++) {
    var rvc = vcRows[ivc];
    var vcd = String(rvc[7] || rvc[13] || "").trim();
    var vcLess = String(rvc[0] || "").trim();
    if (rvc[5]) addMediaToStudentBagMapGS(mediaMap, "image", rvc[5], "الصورة المصححة: " + vcLess, vcLess, vcd);
    var vcImgs = parseJsonStrArrayGS(rvc[6]);
    for (var vci = 0; vci < vcImgs.length; vci++) {
      addMediaToStudentBagMapGS(mediaMap, "image", vcImgs[vci], "صورة إضافية: " + vcLess, vcLess, vcd);
    }
    var vcAuds = parseJsonStrArrayGS(rvc[11]);
    for (var vca = 0; vca < vcAuds.length; vca++) {
      addMediaToStudentBagMapGS(mediaMap, "audio", vcAuds[vca], "توجيه صوتي: " + vcLess, vcLess, vcd);
    }
    if (cfg.bagAllowVideos !== false) {
      var vcVids = parseJsonStrArrayGS(rvc[12]);
      for (var vcv = 0; vcv < vcVids.length; vcv++) {
        addMediaToStudentBagMapGS(mediaMap, "video", vcVids[vcv], "فيديو التصحيح: " + vcLess, vcLess, vcd);
      }
    }
  }

  // سجل_الحضور
  var attRows = sheetRowsBySheet[ATTENDANCE_SHEET_NAME] || [];
  for (var ia = 0; ia < attRows.length; ia++) {
    reportData.attendance.push({
      date: String(attRows[ia][0] || "").trim(),
      time: String(attRows[ia][1] || "").trim(),
      session: String(attRows[ia][4] || "").trim(),
      status: String(attRows[ia][9] || "").trim()
    });
  }

  // حضور البث المباشر
  var bagTz = ss.getSpreadsheetTimeZone() || "Asia/Bangkok";
  var lbRows = (sheetRowsBySheet[LIVE_BROADCAST_ATTENDANCE_SHEET] || []).concat(sheetRowsBySheet["حضور_البث_المباشر"] || []);
  for (var ilb = 0; ilb < lbRows.length; ilb++) {
    var lbr = lbRows[ilb];
    var lbJoinedRaw = lbr[8];
    var lbJoined = "";
    if (lbJoinedRaw instanceof Date) {
      lbJoined = formatLiveTimeCellGS(lbJoinedRaw, bagTz);
    } else {
      var lbJoinedStr = String(lbJoinedRaw || "").trim();
      var tmMatch = lbJoinedStr.match(/^\\d{4}-\\d{2}-\\d{2}\\s+(\\d{2}:\\d{2}(?::\\d{2})?)$/);
      lbJoined = tmMatch ? tmMatch[1] : lbJoinedStr;
    }
    var lbAvgRaw = lbr[10];
    var lbAvg = null;
    if (lbAvgRaw !== "" && lbAvgRaw !== null && lbAvgRaw !== undefined && String(lbAvgRaw).trim() !== "—") {
      var parsedLbAvg = Number(String(lbAvgRaw).replace("%", "").trim());
      if (!isNaN(parsedLbAvg)) lbAvg = Math.round(parsedLbAvg * 100) / 100;
    }
    var lbSolved = 0;
    if (lbr[9] !== "" && lbr[9] !== null && lbr[9] !== undefined) {
      var parsedLbSolved = Number(lbr[9]);
      if (!isNaN(parsedLbSolved)) lbSolved = parsedLbSolved;
    }
    reportData.liveBroadcast.push({
      date: formatLiveDateCellGS(lbr[0], bagTz),
      program: String(lbr[3] || "").trim(),
      classroom: String(lbr[4] || "").trim(),
      status: String(lbr[7] || "").trim(),
      joinedTime: lbJoined,
      solvedCount: lbSolved,
      averageScore: lbAvg,
      finalEvaluation: String(lbr[11] || "").trim(),
      finalResultSummary: String(lbr[17] || "").trim()
    });
  }

  var mediaItems = Object.keys(mediaMap).map(function(k) { return mediaMap[k]; });
  return {
    success: true,
    archiveHandled: true,
    allowVideos: cfg.bagAllowVideos !== false,
    student: {
      id: sid,
      name: resolvedName,
      programId: stuProgramId,
      programName: stuProgramName,
      classroomId: stuClassroomId,
      classroomName: stuClassroomName,
      preferredLang: stuPreferredLang,
      isArchived: !activeMatch && studentArchiveRecords.length > 0
    },
    reportData: reportData,
    mediaItems: mediaItems
  };
}

// =========================================================================
// دوال مساعدة لقسم المجموعات والجدول اليومي للدورة (ورقتان مستقلتان تماماً)
// =========================================================================
function getScheduleGroupsSheet(ss) {
  var sheet = ss.getSheetByName(SCHEDULE_GROUPS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SCHEDULE_GROUPS_SHEET_NAME);
    var headers = ["ID المجموعة", "اسم المجموعة", "الوصف", "الدروس المختارة JSON", "تاريخ الإنشاء", "ID البرنامج"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < 6) {
    sheet.getRange(1, 6).setValue("ID البرنامج").setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function getScheduleDaysSheet(ss) {
  var sheet = ss.getSheetByName(SCHEDULE_DAYS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SCHEDULE_DAYS_SHEET_NAME);
    var headers = ["معرف اليوم", "التاريخ", "نوع اليوم", "ID المجموعة", "عنوان مخصص", "ملاحظات", "إعدادات الجدول JSON", "ID البرنامج", "وقت الحصة", "المدة (دقيقة)", "نمط الحصة", "رابط البث المباشر", "مكان الفصل الحضوري", "ID الفصل"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else {
    if (sheet.getLastColumn() < 8) {
      sheet.getRange(1, 8).setValue("ID البرنامج").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (sheet.getLastColumn() < 10) {
      sheet.getRange(1, 9).setValue("وقت الحصة").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
      sheet.getRange(1, 10).setValue("المدة (دقيقة)").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (sheet.getLastColumn() < 13) {
      sheet.getRange(1, 11).setValue("نمط الحصة").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
      sheet.getRange(1, 12).setValue("رابط البث المباشر").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
      sheet.getRange(1, 13).setValue("مكان الفصل الحضوري").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (sheet.getLastColumn() < 14) {
      sheet.getRange(1, 14).setValue("ID الفصل").setBackground("#1e293b").setFontColor("#ffffff").setFontWeight("bold");
    }
  }
  return sheet;
}

function formatSheetDateISO(val) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || "GMT+3", "yyyy-MM-dd");
  }
  var s = String(val).trim();
  var m = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  return s;
}

function formatSheetTimeHHmmGS(val, tz) {
  if (val === undefined || val === null || val === "") return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz || Session.getScriptTimeZone() || "Asia/Bangkok", "HH:mm");
  }
  var s = String(val).trim();
  var m = s.match(/^(\\d{1,2}):(\\d{2})/);
  if (m) return ("0" + m[1]).slice(-2) + ":" + m[2];
  return "";
}

function parseScheduleGroupIdsGS(rawVal) {
  if (Array.isArray(rawVal)) {
    return rawVal.map(function (v) { return String(v || "").trim(); }).filter(Boolean);
  }
  var s = String(rawVal || "").trim();
  if (!s) return [];
  if (s.charAt(0) === "[") {
    try {
      var arr = JSON.parse(s);
      if (Array.isArray(arr)) {
        return arr.map(function (v) { return String(v || "").trim(); }).filter(Boolean);
      }
    } catch (e) {}
  }
  return s.split(",").map(function (v) { return String(v || "").trim(); }).filter(Boolean);
}

function readCourseScheduleGS(ss) {
  var gSheet = ss.getSheetByName(SCHEDULE_GROUPS_SHEET_NAME);
  var dSheet = ss.getSheetByName(SCHEDULE_DAYS_SHEET_NAME);
  var groups = [];
  var days = [];
  var settings = { lockFutureDays: true, courseTitle: "جدول الدورة اليومي" };
  var programs = [];
  var classrooms = [];
  var customSchedules = [];

  if (gSheet && gSheet.getLastRow() > 1) {
    var gRows = gSheet.getRange(2, 1, gSheet.getLastRow() - 1, Math.max(6, gSheet.getLastColumn())).getValues();
    for (var i = 0; i < gRows.length; i++) {
      var r = gRows[i];
      var gid = String(r[0] || "").trim();
      var gname = String(r[1] || "").trim();
      if (!gid && !gname) continue;
      var lessonsArr = [];
      try { if (r[3]) lessonsArr = JSON.parse(String(r[3])); } catch (e) {}
      groups.push({
        id: gid || ("grp_" + (i + 1)),
        name: gname || ("مجموعة " + (i + 1)),
        description: String(r[2] || "").trim(),
        lessons: Array.isArray(lessonsArr) ? lessonsArr : [],
        createdAt: String(r[4] || "").trim(),
        programId: String(r[5] || "").trim() || "prog_default"
      });
    }
  }

  if (dSheet && dSheet.getLastRow() > 1) {
    var dCols = Math.max(14, dSheet.getLastColumn());
    var dRows = dSheet.getRange(2, 1, dSheet.getLastRow() - 1, dCols).getValues();
    var settingsLoaded = false;
    for (var j = 0; j < dRows.length; j++) {
      var dr = dRows[j];
      if (!settingsLoaded && dr[6]) {
        try {
          var parsedSettings = JSON.parse(String(dr[6]));
          if (parsedSettings && typeof parsedSettings === "object") {
            settings = parsedSettings;
            if (Array.isArray(parsedSettings.programs)) {
              programs = parsedSettings.programs;
            }
            if (Array.isArray(parsedSettings.classrooms)) {
              classrooms = parsedSettings.classrooms;
            }
            if (Array.isArray(parsedSettings.customSchedules)) {
              customSchedules = parsedSettings.customSchedules;
            }
            settingsLoaded = true;
          }
        } catch (se) {}
      }
      var did = String(dr[0] || "").trim();
      var dDate = formatSheetDateISO(dr[1]);
      if (!dDate && did === "__SETTINGS__") continue;
      if (!dDate) continue;
      var gIds = parseScheduleGroupIdsGS(dr[3]);
      var dayStartTime = formatSheetTimeHHmmGS(dr[8], ss.getSpreadsheetTimeZone());
      var dayDur = dr[9] !== "" && dr[9] !== null && dr[9] !== undefined ? Number(dr[9]) : undefined;
      var attModeVal = String(dr[10] || "").trim();
      var liveUrlVal = String(dr[11] || "").trim();
      var classLocVal = String(dr[12] || "").trim();
      var dayClsVal = String(dr[13] || "").trim();
      days.push({
        id: did || ("day_" + dDate),
        date: dDate,
        dayType: String(dr[2] || "lesson").trim(),
        groupIds: gIds,
        groupId: gIds[0] || "",
        customTitle: String(dr[4] || "").trim(),
        notes: String(dr[5] || "").trim(),
        programId: String(dr[7] || "").trim() || "prog_default",
        classroomId: dayClsVal || undefined,
        startTime: dayStartTime || undefined,
        durationMinutes: (dayDur && !isNaN(dayDur)) ? dayDur : undefined,
        attendanceMode: attModeVal || undefined,
        liveUrl: liveUrlVal || undefined,
        classroomLocation: classLocVal || undefined
      });
    }
  }

  return { groups: groups, days: days, settings: settings, programs: programs, classrooms: classrooms, customSchedules: customSchedules };
}

function writeCourseScheduleGS(ss, payload) {
  var gSheet = getScheduleGroupsSheet(ss);
  var dSheet = getScheduleDaysSheet(ss);
  var groups = Array.isArray(payload.groups) ? payload.groups : [];
  var days = Array.isArray(payload.days) ? payload.days : [];
  var programs = Array.isArray(payload.programs) ? payload.programs : (payload.settings && Array.isArray(payload.settings.programs) ? payload.settings.programs : []);
  var classrooms = Array.isArray(payload.classrooms) ? payload.classrooms : (payload.settings && Array.isArray(payload.settings.classrooms) ? payload.settings.classrooms : []);
  var customSchedules = Array.isArray(payload.customSchedules) ? payload.customSchedules : (payload.settings && Array.isArray(payload.settings.customSchedules) ? payload.settings.customSchedules : []);
  var settings = payload.settings || { lockFutureDays: true, courseTitle: "جدول الدورة اليومي" };
  var settingsPayload = {
    lockFutureDays: settings.lockFutureDays !== undefined ? Boolean(settings.lockFutureDays) : true,
    courseTitle: String(settings.courseTitle || "جدول الدورة اليومي"),
    defaultStartTime: formatSheetTimeHHmmGS(settings.defaultStartTime, "") || "",
    durationMinutes: settings.durationMinutes ? Number(settings.durationMinutes) : 60,
    timezone: String(settings.timezone || ""),
    graceMinutes: settings.graceMinutes !== undefined ? Number(settings.graceMinutes) : 10,
    reminderMinutesBefore: settings.reminderMinutesBefore !== undefined ? Number(settings.reminderMinutesBefore) : 15,
    absenceGraceMinutes: settings.absenceGraceMinutes !== undefined ? Number(settings.absenceGraceMinutes) : 30,
    autoSendReminders: Boolean(settings.autoSendReminders),
    autoMarkAbsent: Boolean(settings.autoMarkAbsent),
    programStartDate: String(settings.programStartDate || ""),
    programEndDate: String(settings.programEndDate || ""),
    archiveDate: String(settings.archiveDate || ""),
    genWeekdays: Array.isArray(settings.genWeekdays) ? settings.genWeekdays : [0, 1, 2, 3, 4],
    genDayType: String(settings.genDayType || "lesson"),
    genGroupsPerDay: settings.genGroupsPerDay !== undefined ? String(settings.genGroupsPerDay) : "",
    genMode: settings.genMode === "append" ? "append" : "replace",
    defaultAttendanceMode: settings.defaultAttendanceMode === "in_person" ? "in_person" : "live",
    defaultLiveUrl: String(settings.defaultLiveUrl || ""),
    defaultClassroomLocation: String(settings.defaultClassroomLocation || ""),
    programs: programs,
    classrooms: classrooms,
    customSchedules: customSchedules
  };

  if (gSheet.getLastRow() > 1) {
    gSheet.getRange(2, 1, gSheet.getLastRow() - 1, Math.max(6, gSheet.getLastColumn())).clearContent();
  }
  if (groups.length > 0) {
    var gValues = [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      gValues.push([
        String(g.id || ("grp_" + (i + 1))),
        String(g.name || ""),
        String(g.description || ""),
        JSON.stringify(Array.isArray(g.lessons) ? g.lessons : []),
        String(g.createdAt || ""),
        String(g.programId || "prog_default")
      ]);
    }
    gSheet.getRange(2, 1, gValues.length, 6).setValues(gValues);
  }

  if (dSheet.getLastRow() > 1) {
    dSheet.getRange(2, 1, dSheet.getLastRow() - 1, Math.max(14, dSheet.getLastColumn())).clearContent();
  }
  var dValues = [];
  if (days.length > 0) {
    for (var j = 0; j < days.length; j++) {
      var d = days[j];
      var dayGIds = Array.isArray(d.groupIds) ? d.groupIds : parseScheduleGroupIdsGS(d.groupId);
      dValues.push([
        String(d.id || ("day_" + (j + 1))),
        String(d.date || ""),
        String(d.dayType || "lesson"),
        dayGIds.length > 0 ? JSON.stringify(dayGIds) : "",
        String(d.customTitle || ""),
        String(d.notes || ""),
        j === 0 ? JSON.stringify(settingsPayload) : "",
        String(d.programId || "prog_default"),
        formatSheetTimeHHmmGS(d.startTime, "") || "",
        d.durationMinutes ? Number(d.durationMinutes) : "",
        String(d.attendanceMode || ""),
        String(d.liveUrl || ""),
        String(d.classroomLocation || ""),
        String(d.classroomId || "")
      ]);
    }
  } else {
    dValues.push(["__SETTINGS__", "", "", "", "", "", JSON.stringify(settingsPayload), "", "", "", "", "", "", ""]);
  }
  dSheet.getRange(2, 1, dValues.length, 14).setValues(dValues);
}

// =========================================================================
// دوال مساعدة لقسم تأكيد حضور الحصة (ورقة مستقلة تماماً: سجل_الحضور)
// =========================================================================
function getAttendanceSheetGS(ss) {
  var sheet = ss.getSheetByName(ATTENDANCE_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ATTENDANCE_SHEET_NAME);
    var headers = ["التاريخ", "الوقت", "ID المشترك", "اسم المشترك", "الحصة / المجموعات", "نوع اليوم", "الموقع", "معرف الجهاز", "وقت التسجيل", "الحالة", "فرق الدقائق", "موعد الحصة", "ID البرنامج", "ID الفصل"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#065f46").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < 14) {
    var extraHeaders = ["الحالة", "فرق الدقائق", "موعد الحصة", "ID البرنامج", "ID الفصل"];
    for (var eh = 0; eh < extraHeaders.length; eh++) {
      var colIdx = 10 + eh;
      if (colIdx > sheet.getLastColumn() || !String(sheet.getRange(1, colIdx).getValue() || "").trim()) {
        sheet.getRange(1, colIdx).setValue(extraHeaders[eh]).setBackground("#065f46").setFontColor("#ffffff").setFontWeight("bold");
      }
    }
  }
  return sheet;
}

function parseHHmmToMinutesGS(hhmm) {
  var s = String(hhmm || "").trim();
  var m = s.match(/^(\\d{1,2}):(\\d{2})/);
  if (!m) return null;
  var h = parseInt(m[1], 10);
  var min = parseInt(m[2], 10);
  if (isNaN(h) || isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function evalAttendanceTimingGS(checkInTime, scheduledTime, graceMinutes) {
  var schedMin = parseHHmmToMinutesGS(scheduledTime);
  var checkMin = parseHHmmToMinutesGS(checkInTime);
  var grace = (graceMinutes !== undefined && graceMinutes !== null && !isNaN(Number(graceMinutes))) ? Math.max(0, Number(graceMinutes)) : 10;
  if (schedMin === null || checkMin === null) {
    return { status: "on_time", minutesDelta: 0, scheduledTime: formatSheetTimeHHmmGS(scheduledTime, "") || "" };
  }
  var delta = checkMin - schedMin;
  var st = "on_time";
  if (delta < 0) st = "early";
  else if (delta <= grace) st = "on_time";
  else st = "late";
  return { status: st, minutesDelta: delta, scheduledTime: formatSheetTimeHHmmGS(scheduledTime, "") };
}

function getAttendanceStatusLabelArGS(status, minutesDelta) {
  var dAbs = Math.abs(Number(minutesDelta) || 0);
  if (status === "early") return "حاضر مبكراً" + (dAbs > 0 ? (" (-" + dAbs + " د)") : "");
  if (status === "late") return "متأخر" + (dAbs > 0 ? (" (+" + dAbs + " د)") : "");
  if (status === "absent") return "غائب";
  return "حاضر في الموعد";
}

function readAttendanceRecordsGS(ss, filterStudentId, filterDate) {
  var sheet = getAttendanceSheetGS(ss);
  var lastR = sheet.getLastRow();
  var list = [];
  if (lastR <= 1) return list;
  var colCount = Math.max(14, sheet.getLastColumn());
  var rows = sheet.getRange(2, 1, lastR - 1, colCount).getValues();
  var cleanFilterId = filterStudentId ? normRegDigitsGS(filterStudentId) : "";
  var cleanFilterDate = filterDate ? formatSheetDateISO(filterDate) : "";

  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    var rDate = formatSheetDateISO(r[0]);
    var rId = normRegDigitsGS(r[2]);
    if (!rDate && !rId) continue;
    if (cleanFilterId && rId !== cleanFilterId) continue;
    if (cleanFilterDate && rDate !== cleanFilterDate) continue;
    var rawTime = r[1];
    var rTime = "";
    if (Object.prototype.toString.call(rawTime) === "[object Date]" && !isNaN(rawTime.getTime())) {
      rTime = Utilities.formatDate(rawTime, Session.getScriptTimeZone() || "Asia/Bangkok", "HH:mm");
    } else {
      rTime = String(rawTime || "").trim();
    }
    var rStatus = String(r[9] || "on_time").trim();
    if (rStatus !== "early" && rStatus !== "on_time" && rStatus !== "late" && rStatus !== "absent") {
      rStatus = "on_time";
    }
    var rDelta = (r[10] !== "" && r[10] !== null && r[10] !== undefined && !isNaN(Number(r[10]))) ? Number(r[10]) : undefined;
    var rSchedTime = formatSheetTimeHHmmGS(r[11], ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : "") || "";
    list.push({
      rowNumber: i + 2,
      date: rDate,
      time: rTime,
      studentId: rId,
      studentName: String(r[3] || "").trim(),
      sessionTitle: String(r[4] || "").trim(),
      dayType: String(r[5] || "lesson").trim(),
      location: String(r[6] || "").trim(),
      deviceId: String(r[7] || "").trim(),
      createdAt: String(r[8] || "").trim(),
      status: rStatus,
      minutesDelta: rDelta,
      scheduledTime: rSchedTime || undefined,
      programId: String(r[12] || "").trim() || undefined,
      classroomId: String(r[13] || "").trim() || undefined,
      syncedToSheets: true
    });
  }
  return list;
}

function runAttendanceSchedulerGS(ss, overrideNow) {
  var sched = readCourseScheduleGS(ss);
  var tgCfg = readTelegramConfigGS(ss);
  var programs = Array.isArray(sched.programs) && sched.programs.length > 0
    ? sched.programs
    : [{ id: "prog_default", name: "البرنامج الافتراضي", isDefault: true, settings: sched.settings || {} }];
  var defaultProgId = programs[0].id || "prog_default";
  for (var pi = 0; pi < programs.length; pi++) {
    if (programs[pi].isDefault) {
      defaultProgId = programs[pi].id;
      break;
    }
  }
  var allClassrooms = Array.isArray(sched.classrooms) ? sched.classrooms : [];
  var allCustomSchedules = Array.isArray(sched.customSchedules) ? sched.customSchedules : [];
  var customStudentByProgAndId = {};
  var customStudentAnyProg = {};
  for (var csi = 0; csi < allCustomSchedules.length; csi++) {
    var cp = allCustomSchedules[csi];
    if (!cp || cp.enabled === false) continue;
    var cpProgId = String(cp.programId || defaultProgId).trim() || defaultProgId;
    var cpSids = Array.isArray(cp.studentIds) ? cp.studentIds : [];
    for (var csj = 0; csj < cpSids.length; csj++) {
      var nSid = normRegDigitsGS(cpSids[csj]);
      if (nSid) {
        customStudentByProgAndId[cpProgId + "_" + nSid] = true;
        customStudentAnyProg[nSid] = true;
      }
    }
  }
  var allRegs = readAllRegistrantsGS(getIDRegistrantsSheet(ss));
  var attSheet = getAttendanceSheetGS(ss);
  var scriptProps = PropertiesService.getScriptProperties();
  var remindersSent = 0;
  var absencesMarked = 0;
  var adminSummariesSent = 0;
  var details = [];

  for (var i = 0; i < programs.length; i++) {
    var prog = programs[i];
    var pSet = (prog && prog.settings) ? prog.settings : (sched.settings || {});
    var progClassrooms = [];
    for (var ci = 0; ci < allClassrooms.length; ci++) {
      if (String(allClassrooms[ci].programId || defaultProgId).trim() === prog.id) {
        progClassrooms.push(allClassrooms[ci]);
      }
    }
    if (progClassrooms.length === 0) {
      progClassrooms.push({
        id: "cls_default_" + prog.id,
        programId: prog.id,
        name: "",
        isDefault: true,
        settings: pSet
      });
    }
    var defaultClsId = progClassrooms[0].id;
    for (var dci = 0; dci < progClassrooms.length; dci++) {
      if (progClassrooms[dci].isDefault) {
        defaultClsId = progClassrooms[dci].id;
        break;
      }
    }

    for (var cli = 0; cli < progClassrooms.length; cli++) {
      var cls = progClassrooms[cli];
      var cSet = (cls && cls.settings) ? cls.settings : pSet;
      var tz = (overrideNow && overrideNow.timezone) ? String(overrideNow.timezone).trim() : (String(cSet.timezone || pSet.timezone || "").trim() || ss.getSpreadsheetTimeZone() || "Asia/Bangkok");
      var nowObj = new Date();
      var todayISO = (overrideNow && overrideNow.date) ? formatSheetDateISO(overrideNow.date) : Utilities.formatDate(nowObj, tz, "yyyy-MM-dd");
      var nowHHmm = (overrideNow && overrideNow.time) ? formatSheetTimeHHmmGS(overrideNow.time, tz) : Utilities.formatDate(nowObj, tz, "HH:mm");
      var archDate = formatSheetDateISO(cSet.archiveDate || pSet.archiveDate || "");
      if (archDate && todayISO >= archDate) continue;
      var nowMins = parseHHmmToMinutesGS(nowHHmm);
      if (nowMins === null) continue;

      // البحث عن حصة اليوم لهذا البرنامج وهذا الفصل
      var todayDay = null;
      for (var di = 0; di < sched.days.length; di++) {
        var dItem = sched.days[di];
        var dPid = String(dItem.programId || defaultProgId).trim();
        var dCid = String(dItem.classroomId || defaultClsId).trim();
        if (dItem.date === todayISO && dPid === prog.id && dCid === cls.id) {
          todayDay = dItem;
          break;
        }
      }
      if (!todayDay) continue;

      var effStart = formatSheetTimeHHmmGS(todayDay.startTime || cSet.defaultStartTime || pSet.defaultStartTime || "", tz);
      if (!effStart) continue;
      var startMins = parseHHmmToMinutesGS(effStart);
      if (startMins === null) continue;

      var effDuration = Number(todayDay.durationMinutes || cSet.durationMinutes || pSet.durationMinutes || 60) || 60;
      var remBefore = (cSet.reminderMinutesBefore !== undefined && cSet.reminderMinutesBefore !== null) ? Number(cSet.reminderMinutesBefore) : 15;
      var absGrace = (cSet.absenceGraceMinutes !== undefined && cSet.absenceGraceMinutes !== null) ? Number(cSet.absenceGraceMinutes) : 30;
      var cohortDisplayName = cls.name && progClassrooms.length > 1 ? (prog.name + " · " + cls.name) : prog.name;

      var sessionTitle = String(todayDay.customTitle || "").trim();
      if (!sessionTitle) {
        var gNames = [];
        var gIds = Array.isArray(todayDay.groupIds) ? todayDay.groupIds : [];
        for (var gi = 0; gi < gIds.length; gi++) {
          for (var gj = 0; gj < sched.groups.length; gj++) {
            if (sched.groups[gj].id === gIds[gi]) {
              gNames.push(sched.groups[gj].name);
              break;
            }
          }
        }
        sessionTitle = gNames.length > 0 ? gNames.join(" + ") : "حصة اليوم";
      }

      // المشتركون التابعون لهذا البرنامج وهذا الفصل والمفعلون (باستثناء أصحاب الجداول الخاصة المفعلة أو المفصولين عن الفصول)
      var progStudents = [];
      for (var ri = 0; ri < allRegs.length; ri++) {
        var st = allRegs[ri];
        if (isRegistrantDisabledGS(st.status)) continue;
        var stNormId = normRegDigitsGS(st.id);
        var stRawCid = String(st.classroomId || "").trim();
        if (stRawCid === "جدول خاص فقط" || stRawCid === "__CUSTOM_ONLY__" || stRawCid === "بدون فصل") continue;
        if (customStudentAnyProg[stNormId]) continue;
        var stPid = String(st.programId || defaultProgId).trim() || defaultProgId;
        var stCid = stRawCid || defaultClsId;
        if (customStudentByProgAndId[stPid + "_" + stNormId]) continue;
        if (stPid === prog.id && (stCid === cls.id || (progClassrooms.length === 1 && !st.classroomId))) {
          progStudents.push(st);
        }
      }

      // 1. إرسال التذكير التلقائي قبل الحصة
      var remFlagKey = "ATT_REM_" + prog.id + "_" + cls.id + "_" + todayISO;
      var alreadyReminded = scriptProps.getProperty(remFlagKey) === "1";
      var remWindowStart = startMins - Math.max(0, remBefore);
      var remWindowEnd = startMins + 30;
      if (cSet.autoSendReminders && !alreadyReminded && nowMins >= remWindowStart && nowMins <= remWindowEnd && tgCfg.enabled && tgCfg.botToken) {
        var sentHere = 0;
        for (var si = 0; si < progStudents.length; si++) {
          var stu = progStudents[si];
          var stuChat = findStudentTelegramChatIdGS(ss, stu.id, stu.name);
          if (!stuChat) continue;
          var remMsgObj = renderTelegramTemplateGS(ss, tgCfg, "student_class_reminder", {
            studentName: stu.name,
            studentId: stu.id,
            programName: cohortDisplayName,
            sessionTitle: sessionTitle,
            scheduledTime: effStart,
            date: todayISO
          });
          if (remMsgObj.enabled && sendTelegramBotMessageGS(ss, stuChat, remMsgObj.text, "").ok) {
            sentHere++;
            remindersSent++;
          }
        }
        scriptProps.setProperty(remFlagKey, "1");
        details.push(cohortDisplayName + ": تم إرسال " + sentHere + " تذكير حصة");
      }

      // 2. التسجيل التلقائي للغياب بعد انتهاء الحصة وفترة السماح
      var absFlagKey = "ATT_ABS_" + prog.id + "_" + cls.id + "_" + todayISO;
      var alreadyAbsDone = scriptProps.getProperty(absFlagKey) === "1";
      var absCutoffMins = startMins + effDuration + Math.max(0, absGrace);
      if (cSet.autoMarkAbsent && !alreadyAbsDone && nowMins >= absCutoffMins) {
        var todayAttList = readAttendanceRecordsGS(ss, "", todayISO);
        var checkedInIds = {};
        for (var ai = 0; ai < todayAttList.length; ai++) {
          checkedInIds[todayAttList[ai].studentId] = true;
        }
        var absentNames = [];
        var createdStamp = Utilities.formatDate(nowObj, tz, "yyyy/MM/dd HH:mm:ss");
        for (var si2 = 0; si2 < progStudents.length; si2++) {
          var astu = progStudents[si2];
          if (checkedInIds[astu.id]) continue;
          attSheet.appendRow([
            todayISO,
            effStart,
            astu.id,
            astu.name,
            sessionTitle,
            todayDay.dayType || "lesson",
            "تلقائي (غياب)",
            "scheduler",
            createdStamp,
            "absent",
            0,
            effStart,
            prog.id,
            cls.id
          ]);
          absencesMarked++;
          absentNames.push("• " + astu.name + " (ID: " + astu.id + ")");
          if (tgCfg.enabled && tgCfg.botToken) {
            var astuChat = findStudentTelegramChatIdGS(ss, astu.id, astu.name);
            if (astuChat) {
              var absMsgObj = renderTelegramTemplateGS(ss, tgCfg, "student_attendance_absent", {
                studentName: astu.name,
                studentId: astu.id,
                programName: cohortDisplayName,
                sessionTitle: sessionTitle,
                scheduledTime: effStart,
                date: todayISO
              });
              if (absMsgObj.enabled) {
                sendTelegramBotMessageGS(ss, astuChat, absMsgObj.text, "");
              }
            }
          }
        }
        if (tgCfg.enabled && tgCfg.botToken && tgCfg.adminChatId && absentNames.length > 0) {
          var sumObj = renderTelegramTemplateGS(ss, tgCfg, "admin_daily_absence_summary", {
            programName: cohortDisplayName,
            sessionTitle: sessionTitle,
            date: todayISO,
            scheduledTime: effStart,
            absentCount: absentNames.length,
            absentList: absentNames.join("\\n")
          });
          if (sumObj.enabled && sendTelegramBotMessageGS(ss, tgCfg.adminChatId, sumObj.text, "").ok) {
            adminSummariesSent++;
          }
        }
        scriptProps.setProperty(absFlagKey, "1");
        details.push(cohortDisplayName + ": تم تسجيل " + absentNames.length + " حالة غياب");
      }
    }
  }

  // معالجة الجداول الخاصة (للمشتركين الأفراد أو الإخوة خارج الفصول)
  for (var cpi = 0; cpi < allCustomSchedules.length; cpi++) {
    var plan = allCustomSchedules[cpi];
    if (!plan || plan.enabled === false) continue;
    var planPid = String(plan.programId || defaultProgId).trim() || defaultProgId;
    var planProg = null;
    for (var ppi = 0; ppi < programs.length; ppi++) {
      if (programs[ppi].id === planPid) {
        planProg = programs[ppi];
        break;
      }
    }
    var planPSet = (planProg && planProg.settings) ? planProg.settings : (sched.settings || {});
    var planSet = (plan.settings && typeof plan.settings === "object") ? plan.settings : planPSet;
    var cTz = (overrideNow && overrideNow.timezone) ? String(overrideNow.timezone).trim() : (String(planSet.timezone || planPSet.timezone || "").trim() || ss.getSpreadsheetTimeZone() || "Asia/Bangkok");
    var cNowObj = new Date();
    var cTodayISO = (overrideNow && overrideNow.date) ? formatSheetDateISO(overrideNow.date) : Utilities.formatDate(cNowObj, cTz, "yyyy-MM-dd");
    var cNowHHmm = (overrideNow && overrideNow.time) ? formatSheetTimeHHmmGS(overrideNow.time, cTz) : Utilities.formatDate(cNowObj, cTz, "HH:mm");
    var cArchDate = formatSheetDateISO(planSet.archiveDate || planPSet.archiveDate || "");
    if (cArchDate && cTodayISO >= cArchDate) continue;
    var cNowMins = parseHHmmToMinutesGS(cNowHHmm);
    if (cNowMins === null) continue;

    var planDays = Array.isArray(plan.days) ? plan.days : [];
    var cTodayDay = null;
    for (var cdi = 0; cdi < planDays.length; cdi++) {
      if (formatSheetDateISO(planDays[cdi].date) === cTodayISO) {
        cTodayDay = planDays[cdi];
        break;
      }
    }
    if (!cTodayDay) continue;

    var cEffStart = formatSheetTimeHHmmGS(cTodayDay.startTime || planSet.defaultStartTime || planPSet.defaultStartTime || "", cTz);
    if (!cEffStart) continue;
    var cStartMins = parseHHmmToMinutesGS(cEffStart);
    if (cStartMins === null) continue;

    var cEffDuration = Number(cTodayDay.durationMinutes || planSet.durationMinutes || planPSet.durationMinutes || 60) || 60;
    var cRemBefore = (planSet.reminderMinutesBefore !== undefined && planSet.reminderMinutesBefore !== null) ? Number(planSet.reminderMinutesBefore) : 15;
    var cAbsGrace = (planSet.absenceGraceMinutes !== undefined && planSet.absenceGraceMinutes !== null) ? Number(planSet.absenceGraceMinutes) : 30;
    var customDisplayName = (planProg && planProg.name ? planProg.name + " · " : "") + "جدول خاص: " + (plan.name || plan.id);

    var cSessionTitle = String(cTodayDay.customTitle || "").trim();
    if (!cSessionTitle) {
      var cgNames = [];
      var cgIds = Array.isArray(cTodayDay.groupIds) ? cTodayDay.groupIds : (cTodayDay.groupId ? [cTodayDay.groupId] : []);
      for (var cgi = 0; cgi < cgIds.length; cgi++) {
        for (var cgj = 0; cgj < sched.groups.length; cgj++) {
          if (sched.groups[cgj].id === cgIds[cgi]) {
            cgNames.push(sched.groups[cgj].name);
            break;
          }
        }
      }
      cSessionTitle = cgNames.length > 0 ? cgNames.join(" + ") : "حصة اليوم";
    }

    var targetSidSet = {};
    var pSidList = Array.isArray(plan.studentIds) ? plan.studentIds : [];
    for (var psi = 0; psi < pSidList.length; psi++) {
      var pSidNorm = normRegDigitsGS(pSidList[psi]);
      if (pSidNorm) targetSidSet[pSidNorm] = true;
    }
    var planStudents = [];
    for (var pri = 0; pri < allRegs.length; pri++) {
      var pst = allRegs[pri];
      if (isRegistrantDisabledGS(pst.status)) continue;
      if (targetSidSet[normRegDigitsGS(pst.id)]) {
        planStudents.push(pst);
      }
    }
    if (planStudents.length === 0) continue;

    var cRemFlagKey = "ATT_REM_CUSTOM_" + plan.id + "_" + cTodayISO;
    var cAlreadyReminded = scriptProps.getProperty(cRemFlagKey) === "1";
    var cRemWindowStart = cStartMins - Math.max(0, cRemBefore);
    var cRemWindowEnd = cStartMins + 30;
    if (planSet.autoSendReminders && !cAlreadyReminded && cNowMins >= cRemWindowStart && cNowMins <= cRemWindowEnd && tgCfg.enabled && tgCfg.botToken) {
      var cSentHere = 0;
      for (var csi2 = 0; csi2 < planStudents.length; csi2++) {
        var cStu = planStudents[csi2];
        var cStuChat = findStudentTelegramChatIdGS(ss, cStu.id, cStu.name);
        if (!cStuChat) continue;
        var cRemMsgObj = renderTelegramTemplateGS(ss, tgCfg, "student_class_reminder", {
          studentName: cStu.name,
          studentId: cStu.id,
          programName: customDisplayName,
          sessionTitle: cSessionTitle,
          scheduledTime: cEffStart,
          date: cTodayISO
        });
        if (cRemMsgObj.enabled && sendTelegramBotMessageGS(ss, cStuChat, cRemMsgObj.text, "").ok) {
          cSentHere++;
          remindersSent++;
        }
      }
      scriptProps.setProperty(cRemFlagKey, "1");
      details.push(customDisplayName + ": تم إرسال " + cSentHere + " تذكير حصة");
    }

    var cAbsFlagKey = "ATT_ABS_CUSTOM_" + plan.id + "_" + cTodayISO;
    var cAlreadyAbsDone = scriptProps.getProperty(cAbsFlagKey) === "1";
    var cAbsCutoffMins = cStartMins + cEffDuration + Math.max(0, cAbsGrace);
    if (planSet.autoMarkAbsent && !cAlreadyAbsDone && cNowMins >= cAbsCutoffMins) {
      var cTodayAttList = readAttendanceRecordsGS(ss, "", cTodayISO);
      var cCheckedInIds = {};
      for (var cai2 = 0; cai2 < cTodayAttList.length; cai2++) {
        cCheckedInIds[cTodayAttList[cai2].studentId] = true;
      }
      var cAbsentNames = [];
      var cCreatedStamp = Utilities.formatDate(cNowObj, cTz, "yyyy/MM/dd HH:mm:ss");
      for (var csi3 = 0; csi3 < planStudents.length; csi3++) {
        var cAstu = planStudents[csi3];
        if (cCheckedInIds[cAstu.id]) continue;
        attSheet.appendRow([
          cTodayISO,
          cEffStart,
          cAstu.id,
          cAstu.name,
          cSessionTitle,
          cTodayDay.dayType || "lesson",
          "تلقائي (غياب)",
          "scheduler",
          cCreatedStamp,
          "absent",
          0,
          cEffStart,
          planPid,
          plan.id
        ]);
        absencesMarked++;
        cAbsentNames.push("• " + cAstu.name + " (ID: " + cAstu.id + ")");
        if (tgCfg.enabled && tgCfg.botToken) {
          var cAstuChat = findStudentTelegramChatIdGS(ss, cAstu.id, cAstu.name);
          if (cAstuChat) {
            var cAbsMsgObj = renderTelegramTemplateGS(ss, tgCfg, "student_attendance_absent", {
              studentName: cAstu.name,
              studentId: cAstu.id,
              programName: customDisplayName,
              sessionTitle: cSessionTitle,
              scheduledTime: cEffStart,
              date: cTodayISO
            });
            if (cAbsMsgObj.enabled) {
              sendTelegramBotMessageGS(ss, cAstuChat, cAbsMsgObj.text, "");
            }
          }
        }
      }
      if (tgCfg.enabled && tgCfg.botToken && tgCfg.adminChatId && cAbsentNames.length > 0) {
        var cSumObj = renderTelegramTemplateGS(ss, tgCfg, "admin_daily_absence_summary", {
          programName: customDisplayName,
          sessionTitle: cSessionTitle,
          date: cTodayISO,
          scheduledTime: cEffStart,
          absentCount: cAbsentNames.length,
          absentList: cAbsentNames.join("\\n")
        });
        if (cSumObj.enabled && sendTelegramBotMessageGS(ss, tgCfg.adminChatId, cSumObj.text, "").ok) {
          adminSummariesSent++;
        }
      }
      scriptProps.setProperty(cAbsFlagKey, "1");
      details.push(customDisplayName + ": تم تسجيل " + cAbsentNames.length + " حالة غياب");
    }
  }

  return {
    remindersSent: remindersSent,
    absencesMarked: absencesMarked,
    adminSummariesSent: adminSummariesSent,
    details: details
  };
}

// =========================================================================
// دوال مساعدة لقسم محتوى الصفحة الرئيسية الديناميكي (ورقة محتوى_الرئيسية)
// =========================================================================
function getHomeContentSheetGS(ss) {
  var sheet = ss.getSheetByName(HOME_CONTENT_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(HOME_CONTENT_SHEET_NAME);
    var headers = [
      "ID", "النوع (announcement/slideshow/video/link)", "العنوان", "النص / الوصف",
      "رابط الوسائط / الفيديو", "الرابط التفاعلي", "نص الزر", "الوسم", "اللون",
      "مفعّل", "الترتيب", "الشرائح JSON", "البرامج المستهدفة JSON", "الترجمات JSON"
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#312e81").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else {
    try {
      var m1 = String(sheet.getRange(1, 13).getValue() || "").trim();
      if (!m1) {
        sheet.getRange(1, 13).setValue("البرامج المستهدفة JSON").setBackground("#312e81").setFontColor("#ffffff").setFontWeight("bold");
      }
      var n1 = String(sheet.getRange(1, 14).getValue() || "").trim();
      if (!n1) {
        sheet.getRange(1, 14).setValue("الترجمات JSON").setBackground("#312e81").setFontColor("#ffffff").setFontWeight("bold");
      }
    } catch (e) {}
  }
  return sheet;
}

function readHomeContentBlocksGS(ss) {
  var sheet = ss.getSheetByName(HOME_CONTENT_SHEET_NAME);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var colCount = Math.max(14, sheet.getLastColumn());
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, colCount).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var bId = String(r[0] || "").trim();
    var bTitle = String(r[2] || "").trim();
    var bBody = String(r[3] || "").trim();
    var bMedia = String(r[4] || "").trim();
    var bLink = String(r[5] || "").trim();
    var slidesArr = [];
    try { if (r[11]) slidesArr = JSON.parse(String(r[11])); } catch (e) {}
    if (!bId && !bTitle && !bBody && !bMedia && !bLink && slidesArr.length === 0) continue;
    var rawEnabled = String(r[9] === undefined || r[9] === null || r[9] === "" ? "true" : r[9]).trim().toLowerCase();
    var isEnabled = rawEnabled !== "false" && rawEnabled !== "0" && rawEnabled !== "لا" && rawEnabled !== "no";
    var progIdsArr = [];
    var rawProgCell = r[12] !== undefined && r[12] !== null ? String(r[12]).trim() : "";
    if (rawProgCell && rawProgCell !== "all" && rawProgCell !== "الكل") {
      if (rawProgCell.charAt(0) === "[") {
        try {
          var parsedPids = JSON.parse(rawProgCell);
          if (Array.isArray(parsedPids)) {
            for (var pi = 0; pi < parsedPids.length; pi++) {
              var pv = String(parsedPids[pi] || "").trim();
              if (pv && pv !== "all" && pv !== "الكل") progIdsArr.push(pv);
            }
          }
        } catch (e) {}
      } else {
        var splitPids = rawProgCell.split(",");
        for (var si = 0; si < splitPids.length; si++) {
          var sv = String(splitPids[si] || "").trim();
          if (sv && sv !== "all" && sv !== "الكل") progIdsArr.push(sv);
        }
      }
    }
    var trObj = {};
    try {
      if (r[13]) trObj = JSON.parse(String(r[13])) || {};
    } catch (e) {}
    list.push({
      id: bId || ("home_blk_" + (i + 1)),
      type: String(r[1] || "announcement").trim() || "announcement",
      title: bTitle,
      titleTh: String(trObj.titleTh || "").trim(),
      titleEn: String(trObj.titleEn || "").trim(),
      body: bBody,
      bodyTh: String(trObj.bodyTh || "").trim(),
      bodyEn: String(trObj.bodyEn || "").trim(),
      mediaUrl: bMedia,
      linkUrl: bLink,
      buttonLabel: String(r[6] || "").trim(),
      buttonLabelTh: String(trObj.buttonLabelTh || "").trim(),
      buttonLabelEn: String(trObj.buttonLabelEn || "").trim(),
      badgeText: String(r[7] || "").trim(),
      badgeTextTh: String(trObj.badgeTextTh || "").trim(),
      badgeTextEn: String(trObj.badgeTextEn || "").trim(),
      accentColor: String(r[8] || "emerald").trim() || "emerald",
      enabled: isEnabled,
      sortOrder: Number(r[10]) || (i + 1),
      slides: Array.isArray(slidesArr) ? slidesArr : [],
      programIds: progIdsArr
    });
  }
  list.sort(function(a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
  return list;
}

function writeHomeContentBlocksGS(ss, blocks) {
  var sheet = getHomeContentSheetGS(ss);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(14, sheet.getLastColumn())).clearContent();
  }
  if (!Array.isArray(blocks) || blocks.length === 0) return;
  var rows = [];
  for (var i = 0; i < blocks.length; i++) {
    var b = blocks[i];
    var pIds = Array.isArray(b.programIds) ? b.programIds : [];
    var trJson = JSON.stringify({
      titleTh: String(b.titleTh || ""),
      titleEn: String(b.titleEn || ""),
      bodyTh: String(b.bodyTh || ""),
      bodyEn: String(b.bodyEn || ""),
      buttonLabelTh: String(b.buttonLabelTh || ""),
      buttonLabelEn: String(b.buttonLabelEn || ""),
      badgeTextTh: String(b.badgeTextTh || ""),
      badgeTextEn: String(b.badgeTextEn || "")
    });
    rows.push([
      String(b.id || ("home_blk_" + (i + 1))),
      String(b.type || "announcement"),
      String(b.title || ""),
      String(b.body || ""),
      String(b.mediaUrl || ""),
      String(b.linkUrl || ""),
      String(b.buttonLabel || ""),
      String(b.badgeText || ""),
      String(b.accentColor || "emerald"),
      b.enabled === false ? "false" : "true",
      Number(b.sortOrder) || (i + 1),
      JSON.stringify(Array.isArray(b.slides) ? b.slides : []),
      JSON.stringify(pIds),
      trJson
    ]);
  }
  sheet.getRange(2, 1, rows.length, 14).setValues(rows);
}

function getPdfSettingsSheetGS(ss) {
  var sheet = ss.getSheetByName("إعدادات_PDF");
  if (!sheet) {
    sheet = ss.insertSheet("إعدادات_PDF");
    var headers = ["المفتاح", "القيمة JSON", "آخر تحديث"];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#e6f4ea");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

function readPdfSettingsGS(ss) {
  var sheet = ss.getSheetByName("إعدادات_PDF");
  if (!sheet || sheet.getLastRow() < 2) return null;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(3, sheet.getLastColumn())).getValues();
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i][0] || "").trim();
    if (k === "pdf_report_settings") {
      try {
        return JSON.parse(String(rows[i][1] || "{}"));
      } catch (e) {
        return null;
      }
    }
  }
  return null;
}

function writePdfSettingsGS(ss, settingsObj) {
  var sheet = getPdfSettingsSheetGS(ss);
  var jsonStr = JSON.stringify(settingsObj || {});
  var nowStr = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Riyadh", "yyyy/MM/dd HH:mm:ss");
  var lastR = sheet.getLastRow();
  if (lastR >= 2) {
    var rows = sheet.getRange(2, 1, lastR - 1, 1).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || "").trim() === "pdf_report_settings") {
        sheet.getRange(i + 2, 1, 1, 3).setValues([["pdf_report_settings", jsonStr, nowStr]]);
        return;
      }
    }
  }
  sheet.appendRow(["pdf_report_settings", jsonStr, nowStr]);
}

// =========================================================================
// دوال مساعدة مستقلة تماماً للبوابة التعريفية العامة ونظام التسجيل ذي المرحلتين
// =========================================================================
var PORTAL_CONTENT_SHEET_NAME = "محتوى_البوابة_العامة";
var REG_QUESTIONS_SHEET_NAME = "أسئلة_التسجيل";
var REG_SUBMISSIONS_SHEET_NAME = "طلبات_التسجيل";
var PROGRAM_REQUESTS_SHEET_NAME = "طلبات_البرامج";

function getPortalContentSheetGS(ss) {
  var sheet = ss.getSheetByName(PORTAL_CONTENT_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(PORTAL_CONTENT_SHEET_NAME);
    var headers = [
      "المعرف", "نوع السجل / القسم", "العنوان", "العنوان الفرعي", "الوصف والمحتوى",
      "رابط الوسائط", "الرابط الإضافي", "نص الزر", "شارة / تصنيف",
      "بيان إضافي 1", "بيان إضافي 2", "مفعّل", "الترتيب", "بيانات JSON"
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#065f46").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

function readPortalDataGS(ss) {
  var sheet = ss.getSheetByName(PORTAL_CONTENT_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(14, sheet.getLastColumn())).getValues();
  var settingsObj = null;
  var items = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var id = String(row[0] || "").trim();
    var sec = String(row[1] || "").trim();
    if (!id && !sec) continue;
    if (id === "__PORTAL_SETTINGS__" || sec === "__SETTINGS__") {
      try {
        settingsObj = JSON.parse(String(row[13] || "{}"));
      } catch (e) {}
      continue;
    }
    var extra = {};
    try {
      if (row[13]) extra = JSON.parse(String(row[13])) || {};
    } catch (e) {}
    var enStr = String(row[11] === undefined || row[11] === "" ? "true" : row[11]).trim().toLowerCase();
    items.push({
      id: id || ("pitem_" + i),
      section: sec || "about",
      title: String(row[2] || "").trim(),
      titleEn: extra.titleEn || undefined,
      titleTh: extra.titleTh || undefined,
      subtitle: String(row[3] || "").trim() || undefined,
      subtitleEn: extra.subtitleEn || undefined,
      subtitleTh: extra.subtitleTh || undefined,
      description: String(row[4] || "").trim(),
      descriptionEn: extra.descriptionEn || undefined,
      descriptionTh: extra.descriptionTh || undefined,
      mediaUrl: String(row[5] || "").trim() || undefined,
      galleryImages: Array.isArray(extra.galleryImages) ? extra.galleryImages : undefined,
      thumbnailUrl: extra.thumbnailUrl || undefined,
      chatThumbnailUrl: extra.chatThumbnailUrl || undefined,
      linkUrl: String(row[6] || "").trim() || undefined,
      linkLabel: String(row[7] || "").trim() || undefined,
      linkLabelEn: extra.linkLabelEn || undefined,
      linkLabelTh: extra.linkLabelTh || undefined,
      badgeText: String(row[8] || "").trim() || undefined,
      badgeTextEn: extra.badgeTextEn || undefined,
      badgeTextTh: extra.badgeTextTh || undefined,
      metaPrimary: String(row[9] || "").trim() || undefined,
      metaPrimaryEn: extra.metaPrimaryEn || undefined,
      metaPrimaryTh: extra.metaPrimaryTh || undefined,
      metaSecondary: String(row[10] || "").trim() || undefined,
      metaSecondaryEn: extra.metaSecondaryEn || undefined,
      metaSecondaryTh: extra.metaSecondaryTh || undefined,
      actionType: extra.actionType || undefined,
      slug: extra.slug || undefined,
      targetProgramId: extra.targetProgramId || undefined,
      targetClassroomId: extra.targetClassroomId || undefined,
      targetClassroomName: extra.targetClassroomName || undefined,
      enabled: !(enStr === "false" || enStr === "0" || enStr === "لا"),
      sortOrder: Number(row[12]) || (i + 1),
      showOnHome: extra.showOnHome !== undefined ? Boolean(extra.showOnHome) : undefined,
      showInStore: extra.showInStore !== undefined ? Boolean(extra.showInStore) : undefined,
      cardColorTheme: extra.cardColorTheme || undefined,
      price: extra.price !== undefined && extra.price !== null && extra.price !== "" ? Number(extra.price) || 0 : undefined,
      compareAtPrice: extra.compareAtPrice ? Number(extra.compareAtPrice) : null,
      format: extra.format || undefined,
      duration: extra.duration || undefined,
      durationEn: extra.durationEn || undefined,
      durationTh: extra.durationTh || undefined,
      durationValue: extra.durationValue || undefined,
      durationUnit: extra.durationUnit || undefined,
      startDate: extra.startDate || undefined,
      startDateEn: extra.startDateEn || undefined,
      startDateTh: extra.startDateTh || undefined,
      instructor: extra.instructor || undefined,
      instructorEn: extra.instructorEn || undefined,
      instructorTh: extra.instructorTh || undefined,
      seatsTotal: extra.seatsTotal !== undefined && extra.seatsTotal !== null && extra.seatsTotal !== "" ? Number(extra.seatsTotal) : undefined,
      seatsLeft: extra.seatsLeft !== undefined && extra.seatsLeft !== null && extra.seatsLeft !== "" ? Number(extra.seatsLeft) : undefined,
      showSeats: extra.showSeats !== undefined ? Boolean(extra.showSeats) : true,
      enrollmentMode: extra.enrollmentMode || "open",
      postStartAction: extra.postStartAction || undefined,
      announcementMessage: extra.announcementMessage || undefined,
      announcementMessageEn: extra.announcementMessageEn || undefined,
      announcementMessageTh: extra.announcementMessageTh || undefined,
      filterTabIds: Array.isArray(extra.filterTabIds) ? extra.filterTabIds : undefined,
      syllabus: Array.isArray(extra.syllabus) ? extra.syllabus : undefined,
      syllabusEn: Array.isArray(extra.syllabusEn) ? extra.syllabusEn : undefined,
      syllabusTh: Array.isArray(extra.syllabusTh) ? extra.syllabusTh : undefined,
      recommendedProductIds: Array.isArray(extra.recommendedProductIds) ? extra.recommendedProductIds : undefined
    });
  }
  items.sort(function(a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });

  // حساب المقاعد المتبقية تلقائياً من ورقة ID registrants حسب البرنامج والفصل المربوط
  try {
    var hasLinkedProgramSeats = false;
    for (var chk = 0; chk < items.length; chk++) {
      if (items[chk].section === "programs" && items[chk].targetProgramId && items[chk].seatsTotal !== undefined) {
        hasLinkedProgramSeats = true;
        break;
      }
    }
    if (hasLinkedProgramSeats) {
      var rSheetSeats = ss.getSheetByName("ID registrants");
      var allRegsSeats = rSheetSeats ? readAllRegistrantsGS(rSheetSeats) : [];
      var schedSeats = readCourseScheduleGS(ss);
      var progNameById = {};
      var progIdByName = {};
      var schedProgs = (schedSeats && Array.isArray(schedSeats.programs)) ? schedSeats.programs : [];
      for (var sp = 0; sp < schedProgs.length; sp++) {
        var pIdKey = String(schedProgs[sp].id || "").trim();
        var pNameKey = String(schedProgs[sp].name || "").trim().toLowerCase();
        if (pIdKey && pNameKey) {
          progNameById[pIdKey] = pNameKey;
          progIdByName[pNameKey] = pIdKey;
        }
      }
      var clsNameById = {};
      var clsIdByName = {};
      var schedClss = (schedSeats && Array.isArray(schedSeats.classrooms)) ? schedSeats.classrooms : [];
      for (var sc = 0; sc < schedClss.length; sc++) {
        var cIdKey = String(schedClss[sc].id || "").trim();
        var cNameKey = String(schedClss[sc].name || "").trim().toLowerCase();
        if (cIdKey && cNameKey) {
          clsNameById[cIdKey] = cNameKey;
          clsIdByName[cNameKey] = cIdKey;
        }
      }
      for (var pi = 0; pi < items.length; pi++) {
        var cardItem = items[pi];
        if (cardItem.section !== "programs" || !cardItem.targetProgramId || cardItem.seatsTotal === undefined) continue;
        var cardProgId = String(cardItem.targetProgramId || "").trim();
        var cardProgName = progNameById[cardProgId] || cardProgId.toLowerCase();
        var cardClsId = String(cardItem.targetClassroomId || "").trim();
        var cardClsName = String(cardItem.targetClassroomName || (cardClsId ? (clsNameById[cardClsId] || "") : "")).trim().toLowerCase();
        var activeCount = 0;
        for (var ri = 0; ri < allRegsSeats.length; ri++) {
          var regItem = allRegsSeats[ri];
          if (isRegistrantDisabledGS(regItem.status)) continue;
          var regProgRaw = String(regItem.programId || "").trim();
          var regProgLow = regProgRaw.toLowerCase();
          var regProgResolvedId = progIdByName[regProgLow] || regProgRaw;
          var progMatches = (regProgRaw === cardProgId) || (regProgResolvedId === cardProgId) || (cardProgName && regProgLow === cardProgName);
          if (!progMatches) continue;
          if (cardClsId || cardClsName) {
            var regClsRaw = String(regItem.classroomId || "").trim();
            var regClsLow = regClsRaw.toLowerCase();
            var regClsResolvedId = clsIdByName[regClsLow] || regClsRaw;
            var clsMatches = (cardClsId && (regClsRaw === cardClsId || regClsResolvedId === cardClsId)) || (cardClsName && regClsLow === cardClsName);
            if (!clsMatches) continue;
          }
          activeCount++;
        }
        cardItem.seatsLeft = Math.max(0, Number(cardItem.seatsTotal) - activeCount);
      }
    }
  } catch (seatCalcErr) {}

  return { settings: settingsObj, items: items };
}

function writePortalDataGS(ss, dataObj) {
  var sheet = getPortalContentSheetGS(ss);
  var lastR = sheet.getLastRow();
  if (lastR > 1) {
    sheet.getRange(2, 1, lastR - 1, Math.max(14, sheet.getLastColumn())).clearContent();
  }
  var rows = [];
  if (dataObj && dataObj.settings) {
    rows.push([
      "__PORTAL_SETTINGS__",
      "__SETTINGS__",
      String(dataObj.settings.academyName || ""),
      String(dataObj.settings.academyTagline || ""),
      String(dataObj.settings.heroTitle || ""),
      String(dataObj.settings.heroMediaUrl || ""),
      String(dataObj.settings.telegramBotUsername || ""),
      String(dataObj.settings.stage1DefaultProgramId || "prog_default"),
      "",
      "",
      "",
      "true",
      0,
      JSON.stringify(dataObj.settings)
    ]);
  }
  var list = (dataObj && Array.isArray(dataObj.items)) ? dataObj.items : [];
  for (var i = 0; i < list.length; i++) {
    var it = list[i] || {};
    var extraObj = {
      titleEn: it.titleEn || "",
      titleTh: it.titleTh || "",
      subtitleEn: it.subtitleEn || "",
      subtitleTh: it.subtitleTh || "",
      descriptionEn: it.descriptionEn || "",
      descriptionTh: it.descriptionTh || "",
      galleryImages: Array.isArray(it.galleryImages) ? it.galleryImages : [],
      thumbnailUrl: it.thumbnailUrl || "",
      chatThumbnailUrl: it.chatThumbnailUrl || "",
      linkLabelEn: it.linkLabelEn || "",
      linkLabelTh: it.linkLabelTh || "",
      badgeTextEn: it.badgeTextEn || "",
      badgeTextTh: it.badgeTextTh || "",
      metaPrimaryEn: it.metaPrimaryEn || "",
      metaPrimaryTh: it.metaPrimaryTh || "",
      metaSecondaryEn: it.metaSecondaryEn || "",
      metaSecondaryTh: it.metaSecondaryTh || "",
      actionType: it.actionType || "",
      slug: it.slug || "",
      targetProgramId: it.targetProgramId || "",
      targetClassroomId: it.targetClassroomId || "",
      targetClassroomName: it.targetClassroomName || "",
      showOnHome: it.showOnHome !== undefined ? Boolean(it.showOnHome) : undefined,
      showInStore: it.showInStore !== undefined ? Boolean(it.showInStore) : undefined,
      cardColorTheme: it.cardColorTheme || undefined,
      price: it.price !== undefined && it.price !== null ? Number(it.price) : undefined,
      compareAtPrice: it.compareAtPrice !== undefined && it.compareAtPrice !== null ? Number(it.compareAtPrice) : null,
      format: it.format || "",
      duration: it.duration || "",
      durationEn: it.durationEn || "",
      durationTh: it.durationTh || "",
      durationValue: it.durationValue || "",
      durationUnit: it.durationUnit || "",
      startDate: it.startDate || "",
      startDateEn: it.startDateEn || "",
      startDateTh: it.startDateTh || "",
      instructor: it.instructor || "",
      instructorEn: it.instructorEn || "",
      instructorTh: it.instructorTh || "",
      seatsTotal: it.seatsTotal !== undefined && it.seatsTotal !== null ? Number(it.seatsTotal) : undefined,
      seatsLeft: it.seatsLeft !== undefined && it.seatsLeft !== null ? Number(it.seatsLeft) : undefined,
      showSeats: it.showSeats !== undefined ? Boolean(it.showSeats) : true,
      enrollmentMode: it.enrollmentMode || "open",
      postStartAction: it.postStartAction || "",
      announcementMessage: it.announcementMessage || "",
      announcementMessageEn: it.announcementMessageEn || "",
      announcementMessageTh: it.announcementMessageTh || "",
      filterTabIds: Array.isArray(it.filterTabIds) ? it.filterTabIds : undefined,
      syllabus: Array.isArray(it.syllabus) ? it.syllabus : undefined,
      syllabusEn: Array.isArray(it.syllabusEn) ? it.syllabusEn : undefined,
      syllabusTh: Array.isArray(it.syllabusTh) ? it.syllabusTh : undefined,
      recommendedProductIds: Array.isArray(it.recommendedProductIds) ? it.recommendedProductIds : undefined
    };
    rows.push([
      String(it.id || ("pitem_" + (i + 1))),
      String(it.section || "about"),
      String(it.title || ""),
      String(it.subtitle || ""),
      String(it.description || ""),
      String(it.mediaUrl || ""),
      String(it.linkUrl || ""),
      String(it.linkLabel || ""),
      String(it.badgeText || ""),
      String(it.metaPrimary || ""),
      String(it.metaSecondary || ""),
      it.enabled === false ? "false" : "true",
      Number(it.sortOrder) || (i + 1),
      JSON.stringify(extraObj)
    ]);
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, 14).setValues(rows);
  }
}

function getRegistrationQuestionsSheetGS(ss) {
  var sheet = ss.getSheetByName(REG_QUESTIONS_SHEET_NAME);
  var headers = [
    "المعرف", "السؤال (عربي)", "السؤال (إنجليزي)", "السؤال (تايلندي)",
    "نوع الحقل", "إلزامي", "الخيارات JSON", "نص توضيحي",
    "رابط شرح", "مفعّل", "الترتيب", "ترجمات ووصف إضافي JSON"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(REG_QUESTIONS_SHEET_NAME);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  } else if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 12) {
    sheet.getRange(1, 12, 1, 1).setValues([["ترجمات ووصف إضافي JSON"]])
      .setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function readRegistrationQuestionsGS(ss) {
  var sheet = ss.getSheetByName(REG_QUESTIONS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(12, sheet.getLastColumn())).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var label = String(row[1] || "").trim();
    if (!label) continue;
    var opts = [];
    try {
      var parsedOpts = JSON.parse(String(row[6] || "[]"));
      if (Array.isArray(parsedOpts)) opts = parsedOpts;
    } catch (e) {
      var rawOpt = String(row[6] || "").trim();
      if (rawOpt) opts = rawOpt.split(",").map(function(s) { return s.trim(); }).filter(Boolean);
    }
    var extraQ = {};
    try {
      var parsedExtraQ = JSON.parse(String(row[11] || "{}"));
      if (parsedExtraQ && typeof parsedExtraQ === "object") extraQ = parsedExtraQ;
    } catch (e2) {}
    var reqStr = String(row[5] || "").trim().toLowerCase();
    var enStr = String(row[9] === undefined || row[9] === "" ? "true" : row[9]).trim().toLowerCase();
    list.push({
      id: String(row[0] || ("q_" + (i + 1))).trim(),
      label: label,
      labelEn: String(row[2] || "").trim() || undefined,
      labelTh: String(row[3] || "").trim() || undefined,
      description: String(extraQ.description || "").trim() || undefined,
      descriptionEn: String(extraQ.descriptionEn || "").trim() || undefined,
      descriptionTh: String(extraQ.descriptionTh || "").trim() || undefined,
      type: String(row[4] || "text").trim() || "text",
      required: (reqStr === "true" || reqStr === "1" || reqStr === "نعم"),
      options: opts.length > 0 ? opts : undefined,
      optionsEn: Array.isArray(extraQ.optionsEn) && extraQ.optionsEn.length > 0 ? extraQ.optionsEn : undefined,
      optionsTh: Array.isArray(extraQ.optionsTh) && extraQ.optionsTh.length > 0 ? extraQ.optionsTh : undefined,
      placeholder: String(row[7] || "").trim() || undefined,
      placeholderEn: String(extraQ.placeholderEn || "").trim() || undefined,
      placeholderTh: String(extraQ.placeholderTh || "").trim() || undefined,
      guideUrl: String(row[8] || "").trim() || undefined,
      enabled: !(enStr === "false" || enStr === "0" || enStr === "لا"),
      sortOrder: Number(row[10]) || (i + 1)
    });
  }
  list.sort(function(a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
  return list;
}

function writeRegistrationQuestionsGS(ss, questions) {
  var sheet = getRegistrationQuestionsSheetGS(ss);
  var lastR = sheet.getLastRow();
  if (lastR > 1) {
    sheet.getRange(2, 1, lastR - 1, Math.max(12, sheet.getLastColumn())).clearContent();
  }
  var list = Array.isArray(questions) ? questions : [];
  if (list.length === 0) return;
  var rows = list.map(function(q, idx) {
    var extraPayload = {
      description: q.description || "",
      descriptionEn: q.descriptionEn || "",
      descriptionTh: q.descriptionTh || "",
      placeholderEn: q.placeholderEn || "",
      placeholderTh: q.placeholderTh || "",
      optionsEn: Array.isArray(q.optionsEn) ? q.optionsEn : undefined,
      optionsTh: Array.isArray(q.optionsTh) ? q.optionsTh : undefined
    };
    return [
      String(q.id || ("q_" + (idx + 1))),
      String(q.label || ""),
      String(q.labelEn || ""),
      String(q.labelTh || ""),
      String(q.type || "text"),
      q.required ? "نعم" : "لا",
      JSON.stringify(Array.isArray(q.options) ? q.options : []),
      String(q.placeholder || ""),
      String(q.guideUrl || ""),
      q.enabled === false ? "لا" : "نعم",
      Number(q.sortOrder) || (idx + 1),
      JSON.stringify(extraPayload)
    ];
  });
  sheet.getRange(2, 1, rows.length, 12).setValues(rows);
}

function getRegistrationSubmissionsSheetGS(ss) {
  var sheet = ss.getSheetByName(REG_SUBMISSIONS_SHEET_NAME);
  var headers = [
    "تاريخ التسجيل", "رقم المشترك ID", "اسم المتقدم", "البرنامج الحالي",
    "المرحلة", "الحالة", "قنوات التواصل / تيليغرام", "البريد الإلكتروني",
    "رقم الهاتف", "الإجابات JSON", "المرفقات JSON", "ملاحظات الإدارة",
    "معرف الجهاز", "الموقع الجغرافي"
  ];
  if (!sheet) {
    sheet = ss.insertSheet(REG_SUBMISSIONS_SHEET_NAME);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
    sheet.getRange("B:B").setNumberFormat("@");
    sheet.getRange("I:I").setNumberFormat("@");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  } else {
    if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 14) {
      sheet.getRange(1, 13, 1, 2).setValues([["معرف الجهاز", "الموقع الجغرافي"]])
        .setBackground("#0c3868").setFontColor("#ffffff").setFontWeight("bold");
    }
    try { sheet.getRange("I:I").setNumberFormat("@"); } catch (fmtErr) {}
  }
  return sheet;
}

function readRegistrationSubmissionsGS(ss) {
  var sheet = ss.getSheetByName(REG_SUBMISSIONS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(14, sheet.getLastColumn())).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var regId = normRegDigitsGS(row[1]);
    var name = String(row[2] || "").trim();
    if (!regId && !name) continue;
    var ansObj = {};
    try { ansObj = JSON.parse(String(row[9] || "{}")); } catch (e) {}
    var attArr = [];
    try { attArr = JSON.parse(String(row[10] || "[]")); } catch (e) {}
    list.push({
      rowIndex: i + 2,
      submittedAt: String(row[0] || "").trim(),
      registrationId: regId,
      studentName: name,
      programId: String(row[3] || "prog_default").trim() || "prog_default",
      stage: String(row[4] || "stage1_default").trim() || "stage1_default",
      status: String(row[5] || "").trim(),
      telegramUsername: String(row[6] || "").trim() || undefined,
      email: String(row[7] || "").trim() || undefined,
      phone: String(row[8] || "").trim() || undefined,
      answers: (ansObj && typeof ansObj === "object") ? ansObj : {},
      attachments: Array.isArray(attArr) ? attArr : [],
      adminNotes: String(row[11] || "").trim() || undefined,
      deviceId: String(row[12] || "").trim() || undefined,
      location: String(row[13] || "").trim() || undefined
    });
  }
  return list.reverse();
}

function generateNextRegistrantIdGS(regSheet, ss, mode, length) {
  var existing = readAllRegistrantsGS(regSheet);
  var maxNum = 1000;
  var used = {};
  for (var i = 0; i < existing.length; i++) {
    var clean = normRegDigitsGS(existing[i].id);
    if (clean) used[clean] = true;
    var n = parseInt(clean, 10);
    if (!isNaN(n) && n >= maxNum && n < 99999999) {
      maxNum = n;
    }
  }
  if (ss) {
    try {
      var subs = readRegistrationSubmissionsGS(ss);
      for (var j = 0; j < subs.length; j++) {
        var cleanS = normRegDigitsGS(subs[j].registrationId);
        if (cleanS) used[cleanS] = true;
      }
    } catch (subErr) {}
  }

  var idMode = String(mode || "random").trim();
  if (idMode === "sequential") {
    var nextNum = maxNum + 1;
    while (used[String(nextNum)]) {
      nextNum++;
    }
    return String(nextNum);
  }

  var safeLen = Math.min(9, Math.max(5, Number(length) || 7));
  var minVal = Math.pow(10, safeLen - 1);
  var maxVal = Math.pow(10, safeLen) - 1;
  var span = maxVal - minVal + 1;
  for (var attempt = 0; attempt < 1000; attempt++) {
    var rnd = minVal + Math.floor(Math.random() * span);
    var cand = String(rnd);
    if (!used[cand]) return cand;
  }
  return String(minVal + Math.floor(Math.random() * span));
}

function getProgramRequestsSheetGS(ss) {
  var sheet = ss.getSheetByName(PROGRAM_REQUESTS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(PROGRAM_REQUESTS_SHEET_NAME);
    var headers = [
      "رقم الطلب", "التاريخ والوقت", "رقم المشترك ID", "اسم المشترك",
      "البرنامج الحالي", "معرف بطاقة البرنامج", "اسم البرنامج المطلوب", "معرف البرنامج بالجدول",
      "الحالة", "وصف الحالة", "ملاحظة المشترك", "ملاحظة الإدارة", "بيانات المتجر JSON"
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

function readProgramRequestsGS(ss) {
  var sheet = ss.getSheetByName(PROGRAM_REQUESTS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(13, sheet.getLastColumn())).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var reqId = String(row[0] || "").trim();
    var regId = String(row[2] || "").trim().toUpperCase() === "NEW" ? "NEW" : normRegDigitsGS(row[2]);
    var sName = String(row[3] || "").trim();
    if (!reqId && !regId && !sName) continue;
    var extraStore = {};
    try {
      if (row[12]) extraStore = JSON.parse(String(row[12])) || {};
    } catch (e) {}
    list.push({
      rowIndex: i + 2,
      requestId: reqId || ("preq_" + (i + 1)),
      requestedAt: String(row[1] || "").trim(),
      registrationId: regId,
      studentName: sName,
      currentProgramId: String(row[4] || "").trim() || undefined,
      targetProgramCardId: String(row[5] || "").trim(),
      targetProgramTitle: String(row[6] || "").trim(),
      targetProgramId: String(row[7] || "").trim() || undefined,
      targetClassroomId: extraStore.targetClassroomId || undefined,
      targetClassroomName: extraStore.targetClassroomName || undefined,
      status: String(row[8] || "pending").trim() || "pending",
      statusLabel: String(row[9] || "قيد المراجعة").trim(),
      studentNote: String(row[10] || "").trim() || undefined,
      adminNotes: String(row[11] || "").trim() || undefined,
      phone: extraStore.phone || undefined,
      telegramUsername: extraStore.telegramUsername || undefined,
      email: extraStore.email || undefined,
      paymentMethod: extraStore.paymentMethod || undefined,
      bankReference: extraStore.bankReference || undefined,
      pricePaid: extraStore.pricePaid !== undefined ? Number(extraStore.pricePaid) : undefined,
      source: extraStore.source || undefined,
      isWaitlist: Boolean(extraStore.isWaitlist)
    });
  }
  return list.reverse();
}

// =========================================================================
// دوال مساعدة مستقلة للمتجر الإلكتروني (أوراق متجر_*)
// =========================================================================
var STORE_SETTINGS_SHEET = "متجر_الإعدادات";
var STORE_CATEGORIES_SHEET = "متجر_الأقسام";
var STORE_BANNERS_SHEET = "متجر_البانرات";
var STORE_PRODUCTS_SHEET = "متجر_المنتجات";
var STORE_CITIES_SHEET = "متجر_المدن_والشحن";
var STORE_COUPONS_SHEET = "متجر_الكوبونات";
var STORE_ORDERS_SHEET = "متجر_الطلبات";
var STORE_ORDER_ITEMS_SHEET = "متجر_تفاصيل_الطلبات";
var STORE_SUBSCRIBER_ADDR_SHEET = "عناوين_المشتركين";
var STORE_EXPENSES_SHEET = "متجر_المصروفات";

function ensureStoreSheetGS(ss, name, headers, bgHex) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setBackground(bgHex || "#065f46").setFontColor("#ffffff").setFontWeight("bold");
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

function storeBoolGS(v, defVal) {
  if (v === undefined || v === null || v === "") return defVal;
  var s = String(v).trim().toLowerCase();
  if (s === "false" || s === "0" || s === "لا" || s === "no") return false;
  if (s === "true" || s === "1" || s === "نعم" || s === "yes") return true;
  return Boolean(v);
}

function storeSheetToObjectsGS(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  var lastC = sheet.getLastColumn();
  if (lastC < 1) return [];
  var headers = sheet.getRange(1, 1, 1, lastC).getValues()[0];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastC).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var obj = {};
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      var h = String(headers[c] || "").trim();
      if (!h) continue;
      obj[h] = row[c];
      if (row[c] !== "" && row[c] !== null && row[c] !== undefined) hasAny = true;
    }
    if (hasAny) out.push(obj);
  }
  return out;
}

function readStoreDataGS(ss, includeAdminOrders) {
  var stSheet = ss.getSheetByName(STORE_SETTINGS_SHEET);
  var settingsObj = null;
  if (stSheet && stSheet.getLastRow() >= 2) {
    var stRows = stSheet.getRange(2, 1, stSheet.getLastRow() - 1, Math.max(2, stSheet.getLastColumn())).getValues();
    settingsObj = {};
    for (var si = 0; si < stRows.length; si++) {
      var sk = String(stRows[si][0] || "").trim();
      if (!sk) continue;
      var sv = stRows[si][1];
      if (sk === "cod_enabled" || sk === "bank_transfer_enabled" || sk === "notify_telegram_on_order" || sk === "show_in_public_portal") {
        settingsObj[sk] = storeBoolGS(sv, sk === "notify_telegram_on_order" || sk === "show_in_public_portal");
      } else if (sk === "default_delivery_fee" || sk === "free_shipping_min") {
        settingsObj[sk] = Number(sv) || 0;
      } else {
        settingsObj[sk] = String(sv === undefined || sv === null ? "" : sv);
      }
    }
  }

  var catObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_CATEGORIES_SHEET));
  var categories = catObjs.map(function(r, idx) {
    return {
      id: String(r.id || ("cat_" + (idx + 1))).trim(),
      name: String(r.name || "").trim(),
      name_th: String(r.name_th || "").trim(),
      name_en: String(r.name_en || "").trim(),
      slug: String(r.slug || ("cat-" + (idx + 1))).trim(),
      image_url: String(r.image_url || "").trim(),
      sort_order: Number(r.sort_order) || (idx + 1),
      is_active: storeBoolGS(r.is_active, true)
    };
  });

  var ssTzGS = ss.getSpreadsheetTimeZone() || "Asia/Bangkok";
  function fmtStoreScheduleValGS(v) {
    if (v === undefined || v === null || v === "") return "";
    if (Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v.getTime())) {
      return Utilities.formatDate(v, ssTzGS, "yyyy-MM-dd'T'HH:mm");
    }
    return String(v).trim();
  }

  var banObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_BANNERS_SHEET));
  var banners = banObjs.map(function(r, idx) {
    var parsedSlides = [];
    try {
      if (r.slides) {
        var ps = JSON.parse(String(r.slides));
        if (Array.isArray(ps)) parsedSlides = ps;
      }
    } catch (e) {}
    return {
      id: String(r.id || ("ban_" + (idx + 1))).trim(),
      title: String(r.title || ""),
      title_th: String(r.title_th || ""),
      title_en: String(r.title_en || ""),
      subtitle: String(r.subtitle || ""),
      subtitle_th: String(r.subtitle_th || ""),
      subtitle_en: String(r.subtitle_en || ""),
      image_url: String(r.image_url || ""),
      slides: parsedSlides,
      primary_btn_label: String(r.primary_btn_label || ""),
      primary_btn_label_th: String(r.primary_btn_label_th || ""),
      primary_btn_label_en: String(r.primary_btn_label_en || ""),
      secondary_btn_label: String(r.secondary_btn_label || ""),
      secondary_btn_label_th: String(r.secondary_btn_label_th || ""),
      secondary_btn_label_en: String(r.secondary_btn_label_en || ""),
      link_url: String(r.link_url || "#catalog"),
      sort_order: Number(r.sort_order) || (idx + 1),
      is_primary: storeBoolGS(r.is_primary, false),
      is_active: storeBoolGS(r.is_active, true),
      animate_slides: storeBoolGS(r.animate_slides, false),
      starts_at: fmtStoreScheduleValGS(r.starts_at),
      ends_at: fmtStoreScheduleValGS(r.ends_at)
    };
  });

  var prodObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_PRODUCTS_SHEET));
  var products = prodObjs.map(function(r, idx) {
    var gal = [];
    try {
      if (r.gallery_urls) {
        var pg = JSON.parse(String(r.gallery_urls));
        if (Array.isArray(pg)) gal = pg;
      }
    } catch (e) {}
    var vars = [];
    try {
      if (r.variants) {
        var pv = JSON.parse(String(r.variants));
        if (Array.isArray(pv)) vars = pv;
      }
    } catch (e) {}
    var custOpts = [];
    try {
      if (r.custom_options) {
        var pco = JSON.parse(String(r.custom_options));
        if (Array.isArray(pco)) custOpts = pco;
      }
    } catch (e) {}
    var computedStock = Number(r.stock) || 0;
    if (Array.isArray(vars) && vars.some(function(v) { return v && v.stock !== null && v.stock !== undefined && v.stock !== ""; })) {
      computedStock = vars.reduce(function(acc, v) {
        return acc + ((v && v.stock !== null && v.stock !== undefined && v.stock !== "") ? Math.max(0, Math.floor(Number(v.stock) || 0)) : 0);
      }, 0);
    }
    return {
      id: String(r.id || ("prod_" + (idx + 1))).trim(),
      category_id: String(r.category_id || "").trim(),
      name: String(r.name || "").trim(),
      name_th: String(r.name_th || "").trim(),
      name_en: String(r.name_en || "").trim(),
      sku: String(r.sku || "").trim(),
      description: String(r.description || ""),
      description_th: String(r.description_th || ""),
      description_en: String(r.description_en || ""),
      price: Number(r.price) || 0,
      cost_price: r.cost_price !== "" && r.cost_price !== null && r.cost_price !== undefined ? Number(r.cost_price) : null,
      compare_at_price: r.compare_at_price !== "" && r.compare_at_price !== null && r.compare_at_price !== undefined ? Number(r.compare_at_price) : null,
      stock: computedStock,
      image_url: String(r.image_url || "").trim(),
      video_url: String(r.video_url || "").trim(),
      gallery_urls: gal,
      variants: vars,
      sort_order: Number(r.sort_order) || (idx + 1),
      promo_enabled: storeBoolGS(r.promo_enabled, false),
      promo_price: r.promo_price !== "" && r.promo_price !== null && r.promo_price !== undefined ? Number(r.promo_price) : null,
      promo_starts_at: fmtStoreScheduleValGS(r.promo_starts_at),
      promo_ends_at: fmtStoreScheduleValGS(r.promo_ends_at),
      promo_show_countdown: (r.promo_show_countdown !== undefined && r.promo_show_countdown !== "") ? storeBoolGS(r.promo_show_countdown, true) : true,
      promo_label: String(r.promo_label || ""),
      promo_label_th: String(r.promo_label_th || ""),
      promo_label_en: String(r.promo_label_en || ""),
      custom_text_enabled: storeBoolGS(r.custom_text_enabled, false) || custOpts.length > 0,
      custom_text_label: String(r.custom_text_label || ""),
      custom_text_label_th: String(r.custom_text_label_th || ""),
      custom_text_label_en: String(r.custom_text_label_en || ""),
      custom_text_required: storeBoolGS(r.custom_text_required, false),
      custom_text_max_length: Number(r.custom_text_max_length) || 60,
      custom_text_fee: Number(r.custom_text_fee) || 0,
      custom_options: custOpts,
      is_featured: storeBoolGS(r.is_featured, false),
      show_on_home: (r.show_on_home !== undefined && r.show_on_home !== "") ? storeBoolGS(r.show_on_home, false) : (idx < 3),
      free_shipping: storeBoolGS(r.free_shipping, false),
      animate_image: storeBoolGS(r.animate_image, false),
      is_active: storeBoolGS(r.is_active, true),
      created_at: String(r.created_at || new Date().toISOString())
    };
  });

  var cityObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_CITIES_SHEET));
  var cities = cityObjs.map(function(r, idx) {
    return {
      id: String(r.id || ("city_" + (idx + 1))).trim(),
      name: String(r.name || "").trim(),
      name_th: String(r.name_th || "").trim(),
      name_en: String(r.name_en || "").trim(),
      delivery_fee: Number(r.delivery_fee) || 0,
      estimated_days: String(r.estimated_days || "2 - 4 أيام"),
      estimated_days_th: String(r.estimated_days_th || ""),
      estimated_days_en: String(r.estimated_days_en || ""),
      free_shipping_min: Number(r.free_shipping_min) || 0,
      is_active: storeBoolGS(r.is_active, true)
    };
  });

  var coupObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_COUPONS_SHEET));
  var coupons = coupObjs.map(function(r, idx) {
    var prodIds = [];
    try {
      var rawPids = String(r.product_ids || "").trim();
      if (rawPids.indexOf("[") === 0) {
        var parsedPids = JSON.parse(rawPids);
        if (Array.isArray(parsedPids)) prodIds = parsedPids.map(function(x) { return String(x || "").trim(); }).filter(Boolean);
      } else if (rawPids) {
        prodIds = rawPids.split(",").map(function(x) { return x.trim(); }).filter(Boolean);
      }
    } catch (e) {}
    return {
      id: String(r.id || ("coup_" + (idx + 1))).trim(),
      code: String(r.code || "").trim().toUpperCase(),
      discount_type: String(r.discount_type || "percent") === "fixed" ? "fixed" : "percent",
      discount_value: Number(r.discount_value) || 0,
      min_order: Number(r.min_order) || 0,
      min_order_scope: String(r.min_order_scope || "eligible_items") === "order_subtotal" ? "order_subtotal" : "eligible_items",
      product_ids: prodIds,
      free_shipping: storeBoolGS(r.free_shipping, false),
      max_uses: Number(r.max_uses) || 0,
      used_count: Number(r.used_count) || 0,
      expires_at: fmtStoreScheduleValGS(r.expires_at),
      is_active: storeBoolGS(r.is_active, true)
    };
  });

  var orders = [];
  var expenses = [];
  if (includeAdminOrders) {
    var ordObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_ORDERS_SHEET));
    orders = ordObjs.map(function(r) {
      var parsedItems = [];
      try { parsedItems = JSON.parse(String(r.items_json || "[]")); } catch (e) {}
      var parsedChannels = {};
      try {
        if (r.contact_channels_json) parsedChannels = JSON.parse(String(r.contact_channels_json)) || {};
      } catch (e) {}
      var pmRaw = String(r.payment_method || "direct_contact").trim();
      var pmFinal = (pmRaw === "bank_transfer" || pmRaw === "cod" || pmRaw === "cash") ? pmRaw : "direct_contact";
      return {
        id: String(r.id || "").trim(),
        created_at: String(r.created_at || ""),
        customer_name: String(r.customer_name || ""),
        customer_phone: String(r.customer_phone || ""),
        customer_city: String(r.customer_city || ""),
        customer_address: String(r.customer_address || ""),
        telegram_username: String(r.telegram_username || ""),
        payment_method: pmFinal,
        bank_reference: String(r.bank_reference || ""),
        coupon_code: String(r.coupon_code || ""),
        discount_amount: Number(r.discount_amount) || 0,
        subscriber_id: String(r.subscriber_id || ""),
        subscriber_discount: Number(r.subscriber_discount) || 0,
        admin_discount: Number(r.admin_discount) || 0,
        admin_discount_reason: String(r.admin_discount_reason || ""),
        order_source: String(r.order_source || "online") === "pos" ? "pos" : "online",
        cashier_name: String(r.cashier_name || ""),
        amount_paid: r.amount_paid !== "" && r.amount_paid !== null && r.amount_paid !== undefined ? Number(r.amount_paid) : undefined,
        change_given: r.change_given !== "" && r.change_given !== null && r.change_given !== undefined ? Number(r.change_given) : undefined,
        contact_channels: parsedChannels,
        is_hidden: storeBoolGS(r.is_hidden, false),
        items: Array.isArray(parsedItems) ? parsedItems : [],
        subtotal: Number(r.subtotal) || 0,
        delivery_fee: Number(r.delivery_fee) || 0,
        total: Number(r.total) || 0,
        status: String(r.status || "pending").trim() || "pending",
        notes: String(r.notes || "")
      };
    }).reverse();

    var expObjs = storeSheetToObjectsGS(ss.getSheetByName(STORE_EXPENSES_SHEET));
    expenses = expObjs.map(function(er, eidx) {
      return {
        id: String(er.id || ("EXP-" + (eidx + 1))).trim(),
        date: String(er.date || "").trim(),
        category: String(er.category || "مصروفات تشغيلية").trim(),
        description: String(er.description || "").trim(),
        amount: Number(er.amount) || 0,
        recorded_by: String(er.recorded_by || "").trim(),
        created_at: String(er.created_at || "")
      };
    }).reverse();
  }

  return {
    settings: settingsObj,
    categories: categories,
    banners: banners,
    products: products,
    cities: cities,
    coupons: coupons,
    orders: orders,
    expenses: expenses
  };
}

function writeStoreDataGS(ss, storeData) {
  if (!storeData || typeof storeData !== "object") return;

  if (storeData.settings && typeof storeData.settings === "object") {
    var stSheet = ensureStoreSheetGS(ss, STORE_SETTINGS_SHEET, ["key", "value"], "#065f46");
    if (stSheet.getLastRow() > 1) stSheet.getRange(2, 1, stSheet.getLastRow() - 1, Math.max(2, stSheet.getLastColumn())).clearContent();
    var keys = Object.keys(storeData.settings);
    if (keys.length > 0) {
      var stRows = keys.map(function(k) {
        var val = storeData.settings[k];
        var strVal = val === undefined || val === null ? "" : (typeof val === "object" ? JSON.stringify(val) : String(val));
        return [k, strVal];
      });
      stSheet.getRange(2, 2, stRows.length, 1).setNumberFormat("@");
      stSheet.getRange(2, 1, stRows.length, 2).setValues(stRows);
    }
  }

  if (Array.isArray(storeData.categories)) {
    var catHeaders = ["id", "name", "slug", "image_url", "sort_order", "is_active", "name_th", "name_en"];
    var catSheet = ensureStoreSheetGS(ss, STORE_CATEGORIES_SHEET, catHeaders, "#0f766e");
    if (catSheet.getLastColumn() < catHeaders.length) {
      catSheet.getRange(1, 1, 1, catHeaders.length).setValues([catHeaders]).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (catSheet.getLastRow() > 1) catSheet.getRange(2, 1, catSheet.getLastRow() - 1, Math.max(catHeaders.length, catSheet.getLastColumn())).clearContent();
    if (storeData.categories.length > 0) {
      var catRows = storeData.categories.map(function(c, i) {
        return [String(c.id || ("cat_" + (i + 1))), String(c.name || ""), String(c.slug || ""), String(c.image_url || ""), Number(c.sort_order) || (i + 1), c.is_active === false ? "false" : "true", String(c.name_th || ""), String(c.name_en || "")];
      });
      catSheet.getRange(2, 1, catRows.length, catHeaders.length).setValues(catRows);
    }
  }

  if (Array.isArray(storeData.banners)) {
    var banHeaders = [
      "id", "title", "subtitle", "image_url", "link_url", "sort_order", "is_active",
      "title_th", "title_en", "subtitle_th", "subtitle_en",
      "slides", "primary_btn_label", "primary_btn_label_th", "primary_btn_label_en",
      "secondary_btn_label", "secondary_btn_label_th", "secondary_btn_label_en",
      "animate_slides", "starts_at", "ends_at", "is_primary"
    ];
    var banSheet = ensureStoreSheetGS(ss, STORE_BANNERS_SHEET, banHeaders, "#0f766e");
    if (banSheet.getLastColumn() < banHeaders.length) {
      banSheet.getRange(1, 1, 1, banHeaders.length).setValues([banHeaders]).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (banSheet.getLastRow() > 1) banSheet.getRange(2, 1, banSheet.getLastRow() - 1, Math.max(banHeaders.length, banSheet.getLastColumn())).clearContent();
    if (storeData.banners.length > 0) {
      var banRows = storeData.banners.map(function(b, i) {
        return [
          String(b.id || ("ban_" + (i + 1))), String(b.title || ""), String(b.subtitle || ""),
          String(b.image_url || ""), String(b.link_url || ""), Number(b.sort_order) || (i + 1),
          b.is_active === false ? "false" : "true", String(b.title_th || ""), String(b.title_en || ""),
          String(b.subtitle_th || ""), String(b.subtitle_en || ""),
          JSON.stringify(Array.isArray(b.slides) ? b.slides : []),
          String(b.primary_btn_label || ""), String(b.primary_btn_label_th || ""), String(b.primary_btn_label_en || ""),
          String(b.secondary_btn_label || ""), String(b.secondary_btn_label_th || ""), String(b.secondary_btn_label_en || ""),
          b.animate_slides ? "true" : "false", String(b.starts_at || ""), String(b.ends_at || ""),
          b.is_primary ? "true" : "false"
        ];
      });
      banSheet.getRange(2, 20, banRows.length, 2).setNumberFormat("@");
      banSheet.getRange(2, 1, banRows.length, banHeaders.length).setValues(banRows);
    }
  }

  if (Array.isArray(storeData.products)) {
    var prodHeaders = [
      "id", "category_id", "name", "sku", "description", "price", "compare_at_price", "stock",
      "image_url", "gallery_urls", "variants", "is_featured", "show_on_home", "is_active", "created_at",
      "name_th", "name_en", "description_th", "description_en",
      "sort_order", "promo_enabled", "promo_price", "promo_starts_at", "promo_ends_at",
      "promo_show_countdown", "promo_label", "promo_label_th", "promo_label_en",
      "video_url", "custom_text_enabled", "custom_text_label", "custom_text_label_th",
      "custom_text_label_en", "custom_text_required", "custom_text_max_length", "custom_text_fee",
      "free_shipping", "animate_image", "cost_price", "custom_options"
    ];
    var prodSheet = ensureStoreSheetGS(ss, STORE_PRODUCTS_SHEET, prodHeaders, "#115e59");
    if (prodSheet.getLastColumn() < prodHeaders.length) {
      prodSheet.getRange(1, 1, 1, prodHeaders.length).setValues([prodHeaders]).setBackground("#115e59").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (prodSheet.getLastRow() > 1) prodSheet.getRange(2, 1, prodSheet.getLastRow() - 1, Math.max(prodHeaders.length, prodSheet.getLastColumn())).clearContent();
    if (storeData.products.length > 0) {
      var prodRows = storeData.products.map(function(p, i) {
        var varsArrGS = Array.isArray(p.variants) ? p.variants : [];
        var hasVarStockGS = varsArrGS.some(function(v) { return v && v.stock !== null && v.stock !== undefined && v.stock !== ""; });
        var totalStockGS = hasVarStockGS
          ? varsArrGS.reduce(function(acc, v) {
              return acc + ((v && v.stock !== null && v.stock !== undefined && v.stock !== "") ? Math.max(0, Math.floor(Number(v.stock) || 0)) : 0);
            }, 0)
          : (Number(p.stock) || 0);
        var custOptsGS = Array.isArray(p.custom_options) ? p.custom_options : [];
        return [
          String(p.id || ("prod_" + (i + 1))),
          String(p.category_id || ""),
          String(p.name || ""),
          String(p.sku || ""),
          String(p.description || ""),
          Number(p.price) || 0,
          p.compare_at_price !== null && p.compare_at_price !== undefined ? Number(p.compare_at_price) : "",
          totalStockGS,
          String(p.image_url || ""),
          JSON.stringify(Array.isArray(p.gallery_urls) ? p.gallery_urls : []),
          JSON.stringify(varsArrGS),
          p.is_featured ? "true" : "false",
          p.show_on_home ? "true" : "false",
          p.is_active === false ? "false" : "true",
          String(p.created_at || new Date().toISOString()),
          String(p.name_th || ""),
          String(p.name_en || ""),
          String(p.description_th || ""),
          String(p.description_en || ""),
          Number(p.sort_order) || (i + 1),
          p.promo_enabled ? "true" : "false",
          p.promo_price !== null && p.promo_price !== undefined && p.promo_price !== "" ? Number(p.promo_price) : "",
          String(p.promo_starts_at || ""),
          String(p.promo_ends_at || ""),
          p.promo_show_countdown === false ? "false" : "true",
          String(p.promo_label || ""),
          String(p.promo_label_th || ""),
          String(p.promo_label_en || ""),
          String(p.video_url || ""),
          (p.custom_text_enabled || custOptsGS.length > 0) ? "true" : "false",
          String(p.custom_text_label || ""),
          String(p.custom_text_label_th || ""),
          String(p.custom_text_label_en || ""),
          p.custom_text_required ? "true" : "false",
          Number(p.custom_text_max_length) || 60,
          Number(p.custom_text_fee) || 0,
          p.free_shipping ? "true" : "false",
          p.animate_image ? "true" : "false",
          p.cost_price !== null && p.cost_price !== undefined && p.cost_price !== "" ? Number(p.cost_price) : "",
          JSON.stringify(custOptsGS)
        ];
      });
      prodSheet.getRange(2, 23, prodRows.length, 2).setNumberFormat("@");
      prodSheet.getRange(2, 1, prodRows.length, prodHeaders.length).setValues(prodRows);
    }
  }

  if (Array.isArray(storeData.cities)) {
    var cityHeaders = ["id", "name", "delivery_fee", "estimated_days", "free_shipping_min", "is_active", "name_th", "name_en", "estimated_days_th", "estimated_days_en"];
    var citySheet = ensureStoreSheetGS(ss, STORE_CITIES_SHEET, cityHeaders, "#1e3a8a");
    if (citySheet.getLastColumn() < cityHeaders.length) {
      citySheet.getRange(1, 1, 1, cityHeaders.length).setValues([cityHeaders]).setBackground("#1e3a8a").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (citySheet.getLastRow() > 1) citySheet.getRange(2, 1, citySheet.getLastRow() - 1, Math.max(cityHeaders.length, citySheet.getLastColumn())).clearContent();
    if (storeData.cities.length > 0) {
      var cityRows = storeData.cities.map(function(c, i) {
        return [String(c.id || ("city_" + (i + 1))), String(c.name || ""), Number(c.delivery_fee) || 0, String(c.estimated_days || ""), Number(c.free_shipping_min) || 0, c.is_active === false ? "false" : "true", String(c.name_th || ""), String(c.name_en || ""), String(c.estimated_days_th || ""), String(c.estimated_days_en || "")];
      });
      citySheet.getRange(2, 1, cityRows.length, cityHeaders.length).setValues(cityRows);
    }
  }

  if (Array.isArray(storeData.coupons)) {
    var coupHeaders = ["id", "code", "discount_type", "discount_value", "min_order", "max_uses", "used_count", "expires_at", "is_active", "product_ids", "min_order_scope", "free_shipping"];
    var coupSheet = ensureStoreSheetGS(ss, STORE_COUPONS_SHEET, coupHeaders, "#92400e");
    if (coupSheet.getLastColumn() < coupHeaders.length) {
      coupSheet.getRange(1, 1, 1, coupHeaders.length).setValues([coupHeaders]).setBackground("#92400e").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (coupSheet.getLastRow() > 1) coupSheet.getRange(2, 1, coupSheet.getLastRow() - 1, Math.max(coupHeaders.length, coupSheet.getLastColumn())).clearContent();
    if (storeData.coupons.length > 0) {
      var coupRows = storeData.coupons.map(function(c, i) {
        return [
          String(c.id || ("coup_" + (i + 1))),
          String(c.code || "").trim().toUpperCase(),
          String(c.discount_type || "percent"),
          Number(c.discount_value) || 0,
          Number(c.min_order) || 0,
          Number(c.max_uses) || 0,
          Number(c.used_count) || 0,
          String(c.expires_at || ""),
          c.is_active === false ? "false" : "true",
          JSON.stringify(Array.isArray(c.product_ids) ? c.product_ids : []),
          String(c.min_order_scope || "eligible_items"),
          c.free_shipping ? "true" : "false"
        ];
      });
      coupSheet.getRange(2, 8, coupRows.length, 1).setNumberFormat("@");
      coupSheet.getRange(2, 1, coupRows.length, coupHeaders.length).setValues(coupRows);
    }
  }
  if (Array.isArray(storeData.expenses)) {
    var expHeaders = ["id", "date", "category", "description", "amount", "recorded_by", "created_at"];
    var expSheet = ensureStoreSheetGS(ss, STORE_EXPENSES_SHEET, expHeaders, "#991b1b");
    if (expSheet.getLastColumn() < expHeaders.length) {
      expSheet.getRange(1, 1, 1, expHeaders.length).setValues([expHeaders]).setBackground("#991b1b").setFontColor("#ffffff").setFontWeight("bold");
    }
    if (expSheet.getLastRow() > 1) expSheet.getRange(2, 1, expSheet.getLastRow() - 1, Math.max(expHeaders.length, expSheet.getLastColumn())).clearContent();
    if (storeData.expenses.length > 0) {
      var expRows = storeData.expenses.map(function(ex, i) {
        return [
          String(ex.id || ("EXP-" + (i + 1))),
          String(ex.date || ""),
          String(ex.category || "مصروفات تشغيلية"),
          String(ex.description || ""),
          Number(ex.amount) || 0,
          String(ex.recorded_by || ""),
          String(ex.created_at || new Date().toISOString())
        ];
      });
      expSheet.getRange(2, 2, expRows.length, 1).setNumberFormat("@");
      expSheet.getRange(2, 1, expRows.length, expHeaders.length).setValues(expRows);
    }
  }
}

function getStoreExpensesSheetGS(ss) {
  var expHeaders = ["id", "date", "category", "description", "amount", "recorded_by", "created_at"];
  var sheet = ensureStoreSheetGS(ss, STORE_EXPENSES_SHEET, expHeaders, "#991b1b");
  if (sheet.getLastColumn() < expHeaders.length) {
    sheet.getRange(1, 1, 1, expHeaders.length).setValues([expHeaders]).setBackground("#991b1b").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function getStoreOrdersSheetGS(ss) {
  var ordHeaders = [
    "id", "created_at", "customer_name", "customer_phone", "customer_city",
    "customer_address", "telegram_username", "payment_method", "bank_reference",
    "coupon_code", "discount_amount", "items_json", "subtotal",
    "delivery_fee", "total", "status", "notes",
    "is_hidden", "subscriber_id", "subscriber_discount", "contact_channels_json",
    "admin_discount", "admin_discount_reason", "order_source", "cashier_name",
    "amount_paid", "change_given"
  ];
  var sheet = ensureStoreSheetGS(ss, STORE_ORDERS_SHEET, ordHeaders, "#065f46");
  if (sheet.getLastColumn() < ordHeaders.length) {
    sheet.getRange(1, 1, 1, ordHeaders.length).setValues([ordHeaders]).setBackground("#065f46").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sheet;
}

function getStoreOrderItemsSheetGS(ss) {
  return ensureStoreSheetGS(ss, STORE_ORDER_ITEMS_SHEET, [
    "order_id", "created_at", "product_id", "sku", "product_name", "variant", "qty", "unit_price", "line_total"
  ], "#0f766e");
}



// 1. GET: جلب الدروس، أو بيانات ورقة الرئيسية، أو المشتركين، أو سجل إجابات الطالب من answers 1
function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // (أ) إذا كان الطلب جلب بيانات ورقة "الرئيسية" ومحتوى الصفحة الرئيسية
    if (e && e.parameter && e.parameter.action === "get_home_config") {
      var hConfig = readHomeConfig(ss);
      var hContentBlocks = readHomeContentBlocksGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        homeConfig: hConfig,
        contentBlocks: hContentBlocks
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-1) جلب حالة مراقب استهلاك الذكاء الاصطناعي من النطاق A30:B34 في ورقة "الرئيسية"
    if (e && e.parameter && e.parameter.action === "get_ai_usage_monitor") {
      return ContentService.createTextOutput(JSON.stringify(getAiUsageMonitorFromHomeGS(ss)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-1-ب) جلب سجلات حضور البث المباشر من ورقة "حضور البث المباشر"
    if (e && e.parameter && e.parameter.action === "get_live_broadcast_attendance") {
      return ContentService.createTextOutput(JSON.stringify(readLiveBroadcastAttendanceGS(ss, {
        studentId: e.parameter.studentId || "",
        studentName: e.parameter.studentName || "",
        dateStr: e.parameter.dateStr || "",
        programName: e.parameter.programName || ""
      }))).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-2) جلب كتل محتوى الصفحة الرئيسية فقط من ورقة "محتوى_الرئيسية"
    if (e && e.parameter && e.parameter.action === "get_home_content") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        homeContentHandled: true,
        blocks: readHomeContentBlocksGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-3) جلب إعدادات تقارير PDF والشهادات من ورقة "إعدادات_PDF"
    if (e && e.parameter && e.parameter.action === "get_pdf_settings") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        pdfSettingsHandled: true,
        settings: readPdfSettingsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-4) جلب بيانات البوابة العامة وأسئلة وطلبات التسجيل
    if (e && e.parameter && e.parameter.action === "get_portal_data") {
      var pData = readPortalDataGS(ss);
      var tgInfo = readTelegramConfigGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        portalSchemaVersion: 2,
        portalData: pData,
        botUsername: tgInfo.botUsername || ""
      })).setMimeType(ContentService.MimeType.JSON);
    }
    if (e && e.parameter && e.parameter.action === "get_registration_questions") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        questions: readRegistrationQuestionsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }
    if (e && e.parameter && e.parameter.action === "get_registration_submissions") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        submissions: readRegistrationSubmissionsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "get_program_requests") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        requests: readProgramRequestsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-5) نقاط نهاية المتجر الإلكتروني عبر GET
    if (e && e.parameter && e.parameter.action === "get_store_data") {
      var stIncAdmin = String(e.parameter.includeAdminData || "") === "true";
      var tgInfoSt = readTelegramConfigGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        storeData: readStoreDataGS(ss, stIncAdmin),
        telegramConfigured: Boolean(tgInfoSt.botToken && tgInfoSt.adminChatId),
        botUsername: tgInfoSt.botUsername || ""
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ب) إذا كان الطلب جلب سجل تقييمات وإجابات طالب معين من ورقة "answers 1"
    if (e && e.parameter && e.parameter.action === "get_student_history") {
      var ansSheet = getAnswers1Sheet(ss);
      var qId = String(e.parameter.studentId || "").trim();
      var qName = String(e.parameter.studentName || "").trim();
      var lastR = ansSheet.getLastRow();
      var lastC = Math.max(5, ansSheet.getLastColumn());
      var historyList = [];
      
      if (lastR > 1) {
        var dataRows = ansSheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var row = dataRows[r];
          var rowId = String(row[1] || "").trim();
          var rowName = String(row[2] || "").trim();
          var rowSubj = String(row[3] || "").trim();
          var rowTime = String(row[0] || "").trim();
          
          var match = (qId && rowId === qId) || (qName && rowName === qName);
          if (match) {
            // استخراج حزم التمارين الأفقية المكونة من 5 أعمدة
            for (var c = 5; c < row.length; c += 5) {
              var word = String(row[c] || "").trim();
              if (word) {
                var spoken = String(row[c + 1] || "").trim();
                var audio = String(row[c + 2] || "").trim();
                var scoreRaw = String(row[c + 3] || "").replace(/[^0-9]/g, '');
                var grade = String(row[c + 4] || "").trim();
                historyList.push({
                  id: "ans-r" + (r + 2) + "-c" + c,
                  wordId: "w-" + word,
                  word: word,
                  spokenText: spoken,
                  recordedAudioUrl: audio || undefined,
                  score: scoreRaw ? parseInt(scoreRaw) : 0,
                  grade: grade || "معتمد",
                  timestamp: rowTime ? (new Date(rowTime).getTime() || Date.now()) : Date.now(),
                  studentName: rowName || qName,
                  lessonSubject: rowSubj
                });
              }
            }
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        studentId: qId,
        studentName: qName,
        history: historyList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ب-2) إذا كان الطلب جلب سجل درجات تمرين التوصيل لطالب معين من ورقة "answers 2"
    if (e && e.parameter && e.parameter.action === "get_student_matching_history") {
      var a2Sheet = getAnswers2Sheet(ss);
      var qId = String(e.parameter.studentId || "").trim();
      var qName = String(e.parameter.studentName || "").trim();
      var lastR = a2Sheet.getLastRow();
      var lastC = Math.max(6, a2Sheet.getLastColumn());
      var matchingList = [];

      if (lastR > 1) {
        var dataRows = a2Sheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var row = dataRows[r];
          var rowTime = String(row[0] || "").trim();
          var rowId = String(row[1] || "").trim();
          var rowName = String(row[2] || "").trim();
          var rowSubj = String(row[3] || "").trim();
          var rowStatus = String(row[4] || "").trim();

          var isMatch = (qId && rowId === qId) || (qName && rowName === qName);
          if (isMatch && rowSubj) {
            var exercisesArr = [];
            for (var c = 5; c < row.length; c++) {
              var cellRaw = row[c];
              var cellStr = String(cellRaw || "").trim();
              if (cellStr) {
                var normCell = cellStr.replace(/[٠-٩]/g, function(d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
                var pctMatch = normCell.match(/(\d+(?:\.\d+)?)\s*[%٪]/) || normCell.match(/[%٪]\s*(\d+(?:\.\d+)?)/) || normCell.match(/=\s*(\d+(?:\.\d+)?)/);
                var pctVal = 0;
                if (pctMatch) {
                  pctVal = Math.round(parseFloat(pctMatch[1]));
                } else if (typeof cellRaw === "number" && cellRaw > 0 && cellRaw <= 1) {
                  pctVal = Math.round(cellRaw * 100);
                }
                exercisesArr.push({
                  exerciseNumber: (c - 5) + 1,
                  formulaString: cellStr,
                  percentage: pctVal
                });
              }
            }
            matchingList.push({
              id: "ans2-r" + (r + 2),
              timestamp: rowTime,
              studentId: rowId || qId,
              studentName: rowName || qName,
              lessonSubject: rowSubj,
              completionStatus: rowStatus,
              exercises: exercisesArr
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        studentId: qId,
        studentName: qName,
        matchingHistory: matchingList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ب-3) إذا كان الطلب جلب سجل درجات تمرين الإملاء لطالب معين من ورقة "answers 3"
    if (e && e.parameter && e.parameter.action === "get_student_dictation_history") {
      var a3Sheet = getAnswers3Sheet(ss);
      var qId = String(e.parameter.studentId || "").trim();
      var qName = String(e.parameter.studentName || "").trim();
      var lastR = a3Sheet.getLastRow();
      var lastC = Math.max(6, a3Sheet.getLastColumn());
      var dictList = [];

      if (lastR > 1) {
        var dataRows = a3Sheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var row = dataRows[r];
          var rowTime = String(row[0] || "").trim();
          var rowId = String(row[1] || "").trim();
          var rowName = String(row[2] || "").trim();
          var rowSubj = String(row[3] || "").trim();
          var rowStatus = String(row[4] || "").trim();

          var isMatch = (qId && rowId === qId) || (qName && rowName === qName);
          if (isMatch && rowSubj) {
            var exercisesArr = [];
            for (var c = 5; c < row.length; c++) {
              var cellRaw = row[c];
              var cellStr = String(cellRaw || "").trim();
              if (cellStr) {
                var normCell = cellStr.replace(/[٠-٩]/g, function(d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
                var pctMatch = normCell.match(/(\d+(?:\.\d+)?)\s*[%٪]/) || normCell.match(/[%٪]\s*(\d+(?:\.\d+)?)/) || normCell.match(/=\s*(\d+(?:\.\d+)?)/);
                var pctVal = 0;
                if (pctMatch) {
                  pctVal = Math.round(parseFloat(pctMatch[1]));
                } else if (typeof cellRaw === "number" && cellRaw > 0 && cellRaw <= 1) {
                  pctVal = Math.round(cellRaw * 100);
                }
                exercisesArr.push({
                  exerciseNumber: (c - 5) + 1,
                  formulaString: cellStr,
                  percentage: pctVal
                });
              }
            }
            dictList.push({
              id: "ans3-r" + (r + 2),
              timestamp: rowTime,
              studentId: rowId || qId,
              studentName: rowName || qName,
              lessonSubject: rowSubj,
              completionStatus: rowStatus,
              exercises: exercisesArr
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        studentId: qId,
        studentName: qName,
        dictationHistory: dictList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ب-3-مكرر) إذا كان الطلب جلب سجل درجات تمرين الكتابة لطالب معين من ورقة "answers 4"
    if (e && e.parameter && e.parameter.action === "get_student_writing_history") {
      var a4Sheet = getAnswers4Sheet(ss);
      var qId = String(e.parameter.studentId || "").trim();
      var qName = String(e.parameter.studentName || "").trim();
      var lastR = a4Sheet.getLastRow();
      var lastC = Math.max(6, a4Sheet.getLastColumn());
      var writingList = [];

      if (lastR > 1) {
        var dataRows = a4Sheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var row = dataRows[r];
          var rowTime = String(row[0] || "").trim();
          var rowId = String(row[1] || "").trim();
          var rowName = String(row[2] || "").trim();
          var rowTopic = String(row[3] || "").trim();
          var rowStatus = String(row[4] || "").trim();

          var isMatch = (qId && rowId === qId) || (qName && rowName === qName);
          if (isMatch && rowTopic) {
            var exercisesArr = [];
            var slotNum = 1;
            for (var c = 5; c < row.length; c += 5) {
              var catStr = String(row[c] || "").trim();
              var titleStr = String(row[c + 1] || "").trim();
              var imgUrlStr = String(row[c + 2] || "").trim();
              var rawScore = row[c + 3];
              var scoreStr = String(rawScore || "").trim();
              var detailsStr = String(row[c + 4] || "").trim();
              if (titleStr || scoreStr || imgUrlStr) {
                var normScore = scoreStr.replace(/[٠-٩]/g, function(d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
                var pctM = normScore.match(/(\d+(?:\.\d+)?)/);
                var pctVal = 0;
                if (typeof rawScore === "number" && rawScore > 0 && rawScore <= 1) {
                  pctVal = Math.round(rawScore * 100);
                } else if (pctM) {
                  pctVal = Math.round(parseFloat(pctM[1]));
                }
                exercisesArr.push({
                  slotIndex: slotNum,
                  category: catStr || "حروف",
                  title: titleStr,
                  imageUrl: imgUrlStr,
                  score: pctVal,
                  details: detailsStr
                });
              }
              slotNum++;
            }
            writingList.push({
              id: "ans4-r" + (r + 2),
              timestamp: rowTime,
              studentId: rowId || qId,
              studentName: rowName || qName,
              topic: rowTopic,
              completionStatus: rowStatus,
              exercises: exercisesArr
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        studentId: qId,
        studentName: qName,
        writingHistory: writingList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ب-4) جلب سجل عدد محاولات الإعادة لطالب معين من ورقة "سجل_المحاولات"
    if (e && e.parameter && e.parameter.action === "get_student_retries") {
      var rSheet = getRetriesSheet(ss);
      var qId = String(e.parameter.studentId || "").trim();
      var qName = String(e.parameter.studentName || "").trim();
      var lastR = rSheet.getLastRow();
      var retriesList = [];
      if (lastR > 1) {
        var rRows = rSheet.getRange(2, 1, lastR - 1, 6).getValues();
        for (var i = 0; i < rRows.length; i++) {
          var rowId = String(rRows[i][0] || "").trim();
          var rowName = String(rRows[i][1] || "").trim();
          var matched = (qId && rowId === qId) || ((!qId || !rowId) && qName && rowName === qName);
          if (matched) {
            retriesList.push({
              mode: String(rRows[i][2] || "").trim(),
              exerciseKey: String(rRows[i][3] || "").trim(),
              retryCount: parseInt(rRows[i][4], 10) || 0
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        retries: retriesList
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // (ج) إذا كان الطلب جلب قائمة المشتركين من ورقة "ID registrants"
    if (e && e.parameter && e.parameter.action === "get_registrants") {
      var regSheet = getIDRegistrantsSheet(ss);
      var rows = readAllRegistrantsGS(regSheet).map(function(r) {
        return {
          id: r.id,
          name: r.name,
          status: r.status,
          maxDevices: r.maxDevices,
          devices: r.devices,
          programId: r.programId || "",
          classroomId: r.classroomId || "",
          photoUrl: r.photoUrl || "",
          handwrittenNameUrl: r.handwrittenNameUrl || "",
          email: r.email || ""
        };
      });
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        supportsDeviceSecurity: true,
        registrants: rows
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-2) إذا كان الطلب جلب ملخص نتائج إجابات الطلاب من ورقة "answers 1"
    if (e && e.parameter && e.parameter.action === "get_all_submissions") {
      var ansSheet = getAnswers1Sheet(ss);
      var lastR = ansSheet.getLastRow();
      var lastC = Math.max(5, ansSheet.getLastColumn());
      var submissionsList = [];
      if (lastR > 1) {
        var dataRows = ansSheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var row = dataRows[r];
          var rowTime = String(row[0] || "").trim();
          var rowId = String(row[1] || "").trim();
          var rowName = String(row[2] || "").trim();
          var rowSubj = String(row[3] || "").trim();
          var rowStatus = String(row[4] || "").trim();
          
          if (rowId || rowName || rowSubj) {
            var exercises = [];
            for (var c = 5; c < row.length; c += 5) {
              var word = String(row[c] || "").trim();
              if (word) {
                var spoken = String(row[c + 1] || "").trim();
                var audio = String(row[c + 2] || "").trim();
                var scoreRaw = String(row[c + 3] || "").replace(/[^0-9]/g, '');
                var grade = String(row[c + 4] || "").trim();
                exercises.push({
                  word: word,
                  spokenText: spoken,
                  audioUrl: audio,
                  score: scoreRaw ? parseInt(scoreRaw) : 0,
                  grade: grade
                });
              }
            }
            submissionsList.push({
              rowIndex: r + 2,
              timestamp: rowTime,
              studentId: rowId,
              studentName: rowName,
              lessonSubject: rowSubj,
              status: rowStatus,
              totalExercises: exercises.length,
              exercises: exercises
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        submissions: submissionsList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-3) إذا كان الطلب جلب الترجمات من ورقة "الترجمة"
    if (e && e.parameter && e.parameter.action === "get_translations") {
      var transList = readTranslations(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        translations: transList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-4) إذا كان الطلب جلب أسئلة تمرين الوصل من ورقة "وصل" (4 أعمدة لكل تمرين)
    if (e && e.parameter && e.parameter.action === "get_matching") {
      var mSheet = getMatchingSheet(ss);
      var lastR = mSheet.getLastRow();
      var lastC = Math.max(5, mSheet.getLastColumn());
      var subjectsList = [];
      if (lastR > 1) {
        var rows = mSheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var subjName = String(row[0] || "").trim();
          if (subjName) {
            var exercises = [];
            var exNum = 1;
            for (var c = 1; c < row.length; c += 4) {
              var qText = String(row[c] || "").trim();
              var rWords = String(row[c + 1] || "").trim();
              var lWords = String(row[c + 2] || "").trim();
              var sStr = String(row[c + 3] || "").trim();
              if (qText || rWords || lWords || sStr) {
                var rArr = rWords ? rWords.split("|").map(function(s){return s.trim();}).filter(Boolean) : [];
                var lArr = lWords ? lWords.split("|").map(function(s){return s.trim();}).filter(Boolean) : [];
                var pairs = [];
                var maxLen = Math.max(rArr.length, lArr.length);
                for (var p = 0; p < maxLen; p++) {
                  pairs.push({
                    id: "p-" + p,
                    rightText: rArr[p] || "",
                    leftText: lArr[p] || ""
                  });
                }
                var inputMode = sStr.indexOf("صوت فقط") !== -1 ? "voice_only" : "both";
                var lockOnMistake = sStr.indexOf("لا تراجع") !== -1 || sStr.indexOf("قفل") !== -1;
                var showMistakeFeedback = sStr.indexOf("إخفاء") === -1;
                var allowSmartReassign = (sStr.indexOf("تصحيح ذكي") !== -1 && sStr.indexOf("بدون تصحيح ذكي") === -1) || sStr.indexOf("فك ذكي") !== -1 || sStr.indexOf("تبديل الإجابة") !== -1;
                var parsedR = parseRetryLimitSettingGS(sStr);
                var durMatch = sStr.match(/(\d+)\s*ثوان/);
                var durationSeconds = durMatch ? parseInt(durMatch[1]) : 4;
                exercises.push({
                  id: "ex-" + exNum,
                  exerciseNumber: exNum,
                  questionText: qText || ("صل الكلمات المناسبة " + exNum),
                  pairs: pairs,
                  inputMode: inputMode,
                  durationSeconds: durationSeconds,
                  lockOnMistake: lockOnMistake,
                  showMistakeFeedback: showMistakeFeedback,
                  allowSmartReassign: allowSmartReassign,
                  allowRetry: parsedR.allowRetry,
                  maxRetries: parsedR.maxRetries
                });
                exNum++;
              }
            }
            subjectsList.push({
              id: "subj-" + (r + 1),
              subjectName: subjName,
              subject: subjName,
              exercises: exercises
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        subjects: subjectsList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-5) إذا كان الطلب جلب أسئلة التمرين الثالث من ورقة "كلمات" (4 أعمدة لكل تمرين)
    if (e && e.parameter && e.parameter.action === "get_dictation") {
      var wSheet = getWordsSheet(ss);
      var lastR = wSheet.getLastRow();
      var lastC = Math.max(5, wSheet.getLastColumn());
      var dictSubjects = [];
      if (lastR > 1) {
        var rows = wSheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var subjName = String(row[0] || "").trim();
          if (subjName) {
            var exercises = [];
            var exNum = 1;
            for (var c = 1; c < row.length; c += 4) {
              var qText = String(row[c] || "").trim();
              var poolStr = String(row[c + 1] || "").trim();
              var ansStr = String(row[c + 2] || "").trim();
              var setStr = String(row[c + 3] || "").trim();
              if (qText || poolStr || ansStr || setStr) {
                var parsedDictR = parseRetryLimitSettingGS(setStr);
                var durMatch = setStr.match(/(\\d+)\\s*ثوان/);
                var durationSeconds = durMatch ? parseInt(durMatch[1]) : 5;
                exercises.push({
                  id: "dict-ex-" + (r + 2) + "-" + exNum,
                  exerciseNumber: exNum,
                  questionText: qText || ("تمرين إملاء " + exNum),
                  scrambledPool: poolStr,
                  correctAnswer: ansStr,
                  settingsString: setStr,
                  durationSeconds: durationSeconds,
                  allowRetry: parsedDictR.allowRetry,
                  maxRetries: parsedDictR.maxRetries
                });
                exNum++;
              }
            }
            dictSubjects.push({
              id: "dict-subj-" + (r + 1),
              subjectName: subjName,
              subject: subjName,
              exercises: exercises
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        subjects: dictSubjects
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-6) جلب دروس التمرين الرابع (الكتابة والواقع المعزز) من ورقة "ArabicLessons"
    if (e && e.parameter && e.parameter.action === "get_writing_lessons") {
      var wlSheet = getWritingLessonsSheet(ss);
      var wlData = wlSheet.getDataRange().getValues();
      var wlLessons = [];
      for (var r = 1; r < wlData.length; r++) {
        var row = wlData[r];
        var topic = String(row[0] || "").trim();
        if (!topic) continue;
        var slotIdx = 1;
        for (var c = 1; c < row.length; c += WRITING_COLS_PER_LESSON) {
          var cat = String(row[c] || "").trim();
          var imgUrl = String(row[c + 1] || "").trim();
          var title = String(row[c + 2] || "").trim();
          var tts = String(row[c + 3] || "").trim();
          var rep = Number(row[c + 4]) || 1;
          var diff = String(row[c + 5] || "سهل").trim();
          var stepsStr = String(row[c + 6] || "").trim();
          if (title || imgUrl) {
            var parsedWritingR = parseRetryLimitSettingGS(diff);
            wlLessons.push({
              id: topic + "_" + slotIdx + "_" + (title || ("lesson_" + c)),
              topic: topic,
              category: cat || "حروف",
              imageUrl: imgUrl,
              title: title || ("درس " + slotIdx),
              arabicAudioText: tts || title || ("درس " + slotIdx),
              repeatCount: rep,
              difficulty: diff || "سهل",
              allowRetry: parsedWritingR.allowRetry,
              maxRetries: parsedWritingR.maxRetries,
              stepsData: stepsStr,
              slotIndex: slotIdx,
              colStart: c + 1
            });
          }
          slotIdx++;
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        count: wlLessons.length,
        lessons: wlLessons
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-7) جلب جوائز التاج بالواقع المعزز من ورقة "AR Rewards"
    if (e && e.parameter && e.parameter.action === "get_ar_rewards") {
      var arSheet = getARRewardsSheet(ss);
      var arData = arSheet.getDataRange().getValues();
      var rewards = [];
      for (var i = 1; i < arData.length; i++) {
        var row = arData[i];
        var id = String(row[0] || "").trim();
        var title = String(row[1] || "").trim();
        var presetId = String(row[4] || "").trim();
        var imageUrl = String(row[5] || "").trim();
        if (!id && !title && !presetId && !imageUrl) continue;
        rewards.push({
          id: id || ("tier_" + i),
          title: title,
          minScore: Number(row[2]) || 0,
          maxScore: row[3] !== "" && row[3] !== null && row[3] !== undefined ? Number(row[3]) : 100,
          presetId: presetId || undefined,
          imageUrl: imageUrl,
          scaleRatio: Number(row[6]) || 1.35,
          offsetYRatio: row[7] !== "" && row[7] !== null && row[7] !== undefined ? Number(row[7]) : -0.45,
          enabled: String(row[8] !== undefined ? row[8] : "true").toLowerCase() !== "false" && String(row[8]) !== "0"
        });
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        count: rewards.length,
        rewards: rewards
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-8) جلب أسئلة التمرين الخامس (صيد) من ورقة "صيد"
    if (e && e.parameter && e.parameter.action === "get_catch") {
      var cSheet = getCatchSheet(ss);
      var lastR = cSheet.getLastRow();
      var lastC = Math.max(5, cSheet.getLastColumn());
      var catchSubjects = [];
      if (lastR > 1) {
        var rows = cSheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var subjName = String(row[0] || "").trim();
          if (subjName) {
            var exercises = [];
            var exNum = 1;
            for (var c = 1; c < row.length; c += 4) {
              var qText = String(row[c] || "").trim();
              var poolStr = String(row[c + 1] || "").trim();
              var ansStr = String(row[c + 2] || "").trim();
              var setStr = String(row[c + 3] || "").trim();
              if (qText || poolStr || ansStr || setStr) {
                var parsedCatchR = parseRetryLimitSettingGS(setStr);
                exercises.push({
                  id: "catch-ex-" + (r + 2) + "-" + exNum,
                  exerciseNumber: exNum,
                  questionText: qText || ("اصطد الحروف الصحيحة " + exNum),
                  scrambledPool: poolStr,
                  correctAnswer: ansStr,
                  settingsString: setStr,
                  lockOnMistake: setStr.indexOf("لا تراجع") !== -1 || setStr.indexOf("لا يمكن التراجع") !== -1 || setStr.indexOf("قفل") !== -1,
                  allowRetry: parsedCatchR.allowRetry,
                  maxRetries: parsedCatchR.maxRetries
                });
                exNum++;
              }
            }
            catchSubjects.push({
              id: "catch-subj-" + (r + 1),
              subjectName: subjName,
              subject: subjName,
              exercises: exercises
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        subjects: catchSubjects
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-9) جلب سجل إجابات التمرين الخامس من ورقة "اجابات صيد"
    if (e && e.parameter && e.parameter.action === "get_student_catch_history") {
      var caSheet = getCatchAnswersSheet(ss);
      var qId = String(e.parameter.studentId || "").trim();
      var qName = String(e.parameter.studentName || "").trim();
      var lastR = caSheet.getLastRow();
      var lastC = Math.max(6, caSheet.getLastColumn());
      var catchList = [];

      if (lastR > 1) {
        var dataRows = caSheet.getRange(2, 1, lastR - 1, lastC).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var row = dataRows[r];
          var rowTime = String(row[0] || "").trim();
          var rowId = String(row[1] || "").trim();
          var rowName = String(row[2] || "").trim();
          var rowSubj = String(row[3] || "").trim();
          var rowStatus = String(row[4] || "").trim();

          var isMatch = (qId && rowId === qId) || (qName && rowName === qName);
          if (isMatch && rowSubj) {
            var exercisesArr = [];
            for (var c = 5; c < row.length; c++) {
              var cellRaw = row[c];
              var cellStr = String(cellRaw || "").trim();
              if (cellStr) {
                var normCell = cellStr.replace(/[٠-٩]/g, function(d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
                var pctMatch = normCell.match(/(\\d+(?:\\.\\d+)?)\\s*[%٪]/) || normCell.match(/[%٪]\\s*(\\d+(?:\\.\\d+)?)/) || normCell.match(/=\\s*(\\d+(?:\\.\\d+)?)/);
                var pctVal = 0;
                if (pctMatch) {
                  pctVal = Math.round(parseFloat(pctMatch[1]));
                } else if (typeof cellRaw === "number" && cellRaw > 0 && cellRaw <= 1) {
                  pctVal = Math.round(cellRaw * 100);
                }
                exercisesArr.push({
                  exerciseNumber: (c - 5) + 1,
                  formulaString: cellStr,
                  percentage: pctVal
                });
              }
            }
            catchList.push({
              id: "catch-ans-r" + (r + 2),
              timestamp: rowTime,
              studentId: rowId || qId,
              studentName: rowName || qName,
              lessonSubject: rowSubj,
              completionStatus: rowStatus,
              exercises: exercisesArr
            });
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        studentId: qId,
        studentName: qName,
        catchHistory: catchList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-10) جلب مكافآت الواقع المعزز الخاصة بتحدي الصيد من ورقة "مكافآت صيد AR"
    if (e && e.parameter && e.parameter.action === "get_catch_ar_rewards") {
      var carSheet = getCatchARRewardsSheet(ss);
      var carData = carSheet.getDataRange().getValues();
      var catchRewards = [];
      for (var i = 1; i < carData.length; i++) {
        var row = carData[i];
        var id = String(row[0] || "").trim();
        var title = String(row[1] || "").trim();
        var presetId = String(row[4] || "").trim();
        var imageUrl = String(row[5] || "").trim();
        if (!id && !title && !presetId && !imageUrl) continue;
        catchRewards.push({
          id: id || ("tier_" + i),
          title: title,
          minScore: Number(row[2]) || 0,
          maxScore: row[3] !== "" && row[3] !== null && row[3] !== undefined ? Number(row[3]) : 100,
          presetId: presetId || undefined,
          imageUrl: imageUrl,
          scaleRatio: Number(row[6]) || 1.35,
          offsetYRatio: row[7] !== "" && row[7] !== null && row[7] !== undefined ? Number(row[7]) : -0.45,
          enabled: String(row[8] !== undefined ? row[8] : "true").toLowerCase() !== "false" && String(row[8]) !== "0"
        });
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        count: catchRewards.length,
        rewards: catchRewards
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-11) نقاط نهاية قسم الفيديو التفاعلي وبوت تيليغرام (GET)
    if (e && e.parameter && e.parameter.action === "get_video_lessons") {
      var vLessons = readVideoLessonsListGS(ss);
      return ContentService.createTextOutput(JSON.stringify({ success: true, lessons: vLessons }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "get_video_corrections") {
      var vCorr = readVideoCorrectionsListGS(
        ss,
        String(e.parameter.studentId || "").trim(),
        String(e.parameter.studentName || "").trim()
      );
      return ContentService.createTextOutput(JSON.stringify({ success: true, corrections: vCorr }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "get_telegram_config") {
      return ContentService.createTextOutput(JSON.stringify({ success: true, config: readTelegramConfigGS(ss) }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-11-ب) فحص وتشخيص حالة البريد الإلكتروني (GET)
    if (e && e.parameter && e.parameter.action === "diagnose_email_status") {
      return ContentService.createTextOutput(JSON.stringify(diagnoseEmailStatusGS()))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-12) جلب بيانات المجموعات والجدول اليومي للدورة والبرامج التدريبية والفصول والجداول الخاصة (GET)
    if (e && e.parameter && e.parameter.action === "get_course_schedule") {
      var schedData = readCourseScheduleGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        programs: schedData.programs || [],
        classrooms: schedData.classrooms || [],
        customSchedules: schedData.customSchedules || [],
        groups: schedData.groups,
        days: schedData.days,
        settings: schedData.settings
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-13) جلب سجلات حضور الحصص اليومية من ورقة "سجل_الحضور" (GET)
    if (e && e.parameter && e.parameter.action === "get_attendance_records") {
      var attListGet = readAttendanceRecordsGS(
        ss,
        String(e.parameter.studentId || "").trim(),
        String(e.parameter.date || "").trim()
      );
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        attendanceHandled: true,
        records: attListGet
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ج-14) نقاط نهاية نظام التصحيح الجماعي وتصحيحات المعلم (GET)
    if (e && e.parameter && e.parameter.action === "get_student_corrections") {
      var stCorrs = readMarkingCorrectionsGS(
        ss,
        String(e.parameter.studentId || "").trim(),
        String(e.parameter.studentName || "").trim()
      );
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        corrections: stCorrs
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "get_student_achievement_summary") {
      var achSummaryGet = buildStudentAchievementSummaryGS(
        ss,
        String(e.parameter.studentId || "").trim(),
        String(e.parameter.studentName || "").trim()
      );
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        summary: achSummaryGet
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "get_marking_workspace_data") {
      var mCfgGet = readMarkingConfigGS(ss);
      var allCorrsGet = readMarkingCorrectionsGS(ss, "", "");
      var allVidCorrsGet = [];
      try { allVidCorrsGet = readVideoCorrectionsListGS(ss, "", ""); } catch (vcErr) {}

      // 1) الكتابة والخط (answers 4)
      var writingListGet = [];
      try {
        var a4Sh = getAnswers4Sheet(ss);
        var a4LR = a4Sh.getLastRow();
        if (a4LR > 1) {
          var a4Rows = a4Sh.getRange(2, 1, a4LR - 1, Math.max(6, a4Sh.getLastColumn())).getValues();
          for (var r4 = 0; r4 < a4Rows.length; r4++) {
            var row4 = a4Rows[r4];
            var ts4 = String(row4[0] || "").trim();
            var id4 = String(row4[1] || "").trim();
            var nm4 = String(row4[2] || "").trim();
            var top4 = String(row4[3] || "").trim();
            if (!id4 && !nm4 && !top4) continue;
            var slot4 = 1;
            for (var c4 = 5; c4 < row4.length; c4 += 5) {
              var title4 = String(row4[c4 + 1] || "").trim();
              var img4 = String(row4[c4 + 2] || "").trim();
              var sc4Raw = String(row4[c4 + 3] || "").trim();
              var det4 = String(row4[c4 + 4] || "").trim();
              if (title4 || img4 || sc4Raw) {
                var num4Match = sc4Raw.replace(/[^0-9.]/g, "");
                writingListGet.push({
                  timestamp: ts4,
                  studentId: id4,
                  studentName: nm4,
                  lessonSubject: top4,
                  slotIndex: slot4,
                  itemTitle: title4 || ("تمرين " + slot4),
                  imageUrl: img4,
                  score: num4Match ? Math.round(parseFloat(num4Match)) : 0,
                  details: det4
                });
              }
              slot4++;
            }
          }
        }
      } catch (wGetErr) {}

      // 2) الإملاء (answers 3)
      var dictListGet = [];
      try {
        var a3Sh = getAnswers3Sheet(ss);
        var a3LR = a3Sh.getLastRow();
        if (a3LR > 1) {
          var a3Rows = a3Sh.getRange(2, 1, a3LR - 1, Math.max(6, a3Sh.getLastColumn())).getValues();
          for (var r3 = 0; r3 < a3Rows.length; r3++) {
            var row3 = a3Rows[r3];
            var ts3 = String(row3[0] || "").trim();
            var id3 = String(row3[1] || "").trim();
            var nm3 = String(row3[2] || "").trim();
            var sub3 = String(row3[3] || "").trim();
            var st3 = String(row3[4] || "").trim();
            if (!sub3 && !nm3) continue;
            var exParts3 = [];
            for (var c3 = 5; c3 < row3.length; c3++) {
              var f3 = String(row3[c3] || "").trim();
              if (f3) exParts3.push("تمرين " + (c3 - 4) + ": " + f3);
            }
            dictListGet.push({
              timestamp: ts3,
              studentId: id3,
              studentName: nm3,
              lessonSubject: sub3,
              completionStatus: st3,
              details: exParts3.join(" | ")
            });
          }
        }
      } catch (dGetErr) {}

      // 3) النطق والتلاوة (answers 1)
      var pronListGet = [];
      try {
        var a1Sh = getAnswers1Sheet(ss);
        var a1LR = a1Sh.getLastRow();
        if (a1LR > 1) {
          var a1Rows = a1Sh.getRange(2, 1, a1LR - 1, Math.max(5, a1Sh.getLastColumn())).getValues();
          for (var r1 = 0; r1 < a1Rows.length; r1++) {
            var row1 = a1Rows[r1];
            var ts1 = String(row1[0] || "").trim();
            var id1 = String(row1[1] || "").trim();
            var nm1 = String(row1[2] || "").trim();
            var sub1 = String(row1[3] || "").trim();
            if (!id1 && !nm1 && !sub1) continue;
            for (var c1 = 5; c1 < row1.length; c1 += 5) {
              var w1 = String(row1[c1] || "").trim();
              if (!w1) continue;
              var sp1 = String(row1[c1 + 1] || "").trim();
              var aud1 = String(row1[c1 + 2] || "").trim();
              var sc1Raw = String(row1[c1 + 3] || "").replace(/[^0-9]/g, "");
              var gr1 = String(row1[c1 + 4] || "").trim();
              pronListGet.push({
                timestamp: ts1,
                studentId: id1,
                studentName: nm1,
                lessonSubject: sub1,
                itemTitle: w1,
                spokenText: sp1,
                audioUrl: aud1,
                score: sc1Raw ? parseInt(sc1Raw, 10) : 0,
                grade: gr1
              });
            }
          }
        }
      } catch (pGetErr) {}

      // 4) الفيديو التفاعلي (فيديو_الإجابات) — المصدر الأساسي للاستوديو
      var vidListGet = [];
      try {
        var vaSh = getVideoAnswersSheet(ss);
        var vaLR = vaSh.getLastRow();
        if (vaLR > 1) {
          var vaRows = vaSh.getRange(2, 1, vaLR - 1, Math.max(13, vaSh.getLastColumn())).getValues();
          for (var rv = 0; rv < vaRows.length; rv++) {
            var rva = vaRows[rv];
            var vId = String(rva[1] || "").trim();
            var vNm = String(rva[2] || "").trim();
            var vTitle = String(rva[5] || "").trim();
            if (!vId && !vNm && !vTitle) continue;
            var parsedVAns = {};
            try { if (rva[9]) parsedVAns = JSON.parse(String(rva[9])); } catch (paErr) {}
            vidListGet.push({
              timestamp: String(rva[0] || "").trim(),
              studentId: vId,
              studentName: vNm,
              lessonId: String(rva[3] || "").trim(),
              lessonSubject: String(rva[4] || "").trim(),
              itemTitle: vTitle,
              completed: String(rva[6] || "").trim(),
              score: Number(rva[7] || 0),
              videoScore: Number(rva[7] || 0),
              answeredQuestions: parsedVAns,
              imageUrl: String(rva[11] || "").trim(),
              audioUrl: String(rva[12] || "").trim()
            });
          }
        }
      } catch (vGetErr) {}

      // 5) المشتركون لربط البرنامج والفصل
      var regsLight = [];
      try {
        regsLight = readAllRegistrantsGS(getIDRegistrantsSheet(ss)).map(function(rg) {
          return { id: rg.id, name: rg.name, programId: rg.programId || "", classroomId: rg.classroomId || "" };
        });
      } catch (rGetErr) {}

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        config: mCfgGet,
        corrections: allCorrsGet,
        videoCorrections: allVidCorrsGet,
        writingSubmissions: writingListGet,
        dictationSubmissions: dictListGet,
        pronunciationSubmissions: pronListGet,
        videoSubmissions: vidListGet,
        registrants: regsLight
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "list_marking_media_files") {
      var driveMediaFiles = listMarkingDriveFilesGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        files: driveMediaFiles
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "get_archive_portal_config") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        archiveHandled: true,
        config: readArchiveConfigGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (e && e.parameter && e.parameter.action === "list_archive_records") {
      var archDataGet = readAllArchiveEntriesGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        archiveHandled: true,
        records: archDataGet.records,
        batches: archDataGet.batches
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var sheet = getLessonsSheet(ss);
    
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return ContentService.createTextOutput(JSON.stringify({ success: true, count: 0, curriculum: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    var lastCol = sheet.getLastColumn();
    var values = sheet.getRange(2, 1, lastRow - 1, Math.max(9, lastCol)).getValues();
    var curriculum = [];
    var currentLessonSubject = "الدرس الأول";
    
    for (var r = 0; r < values.length; r++) {
      var row = values[r];
      var rawSubject = String(row[0] || "").trim();
      if (rawSubject) {
        currentLessonSubject = rawSubject;
      }
      
      // مسح التمارين الأفقية: كل 8 أعمدة تمثل نصاً/تمريناً
      // B:I (col 1..8), J:Q (col 9..16), R:Y (col 17..24)...
      for (var col = 1; col < row.length; col += 8) {
        var wordText = String(row[col + 4] || "").trim(); // نص الدرس (مثل F أو N أو V)
        if (!wordText) continue; // تخطي الخانات الفارغة
        
        var category = String(row[col] || "").trim() || "الكلمة";
        var imageUrl = String(row[col + 1] || "").trim();
        var audioUrl = String(row[col + 2] || "").trim();
        var autoReadText = String(row[col + 3] || "").trim();
        var meaning = String(row[col + 5] || "").trim();
        var makhrajTip = String(row[col + 6] || "").trim();
        var repeatRaw = String(row[col + 7] || "").trim();
        var repeatCount = 1;
        var difficultyLevel = "medium";
        var recordingDuration = 5;
        var parsedLessonRetry = parseRetryLimitSettingGS(repeatRaw);
        var allowRetry = parsedLessonRetry.allowRetry;
        var maxRetries = parsedLessonRetry.maxRetries;
        if (repeatRaw) {
          var parts = repeatRaw.split(/[,|]/).map(function(s) { return s.trim(); });
          if (parts.length >= 1) {
            var p1 = parseInt(parts[0]);
            if (!isNaN(p1) && p1 >= 1) repeatCount = p1;
          }
          if (parts.length >= 2) {
            var p2 = parts[1].toLowerCase();
            if (p2 === "سهل" || p2 === "easy" || p2 === "مبتدئ") difficultyLevel = "easy";
            else if (p2 === "متقدم" || p2 === "hard" || p2 === "صارم") difficultyLevel = "hard";
            else difficultyLevel = "medium";
          }
          if (parts.length >= 3) {
            var p3 = parseInt(parts[2].replace(/[^0-9]/g, ''));
            if (!isNaN(p3) && p3 >= 2) recordingDuration = p3;
          }
        }
        
        curriculum.push({
          id: "sheet-r" + (r + 2) + "-c" + col,
          lessonSubject: currentLessonSubject,
          category: category,
          imageUrl: imageUrl || undefined,
          audioUrl: audioUrl || undefined,
          autoReadText: autoReadText || undefined,
          word: wordText,
          meaning: meaning || "",
          makhrajTip: makhrajTip || "",
          repeatCount: repeatCount,
          difficultyLevel: difficultyLevel,
          recordingDuration: recordingDuration,
          allowRetry: allowRetry,
          maxRetries: maxRetries
        });
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      count: curriculum.length,
      sheetName: sheet.getName(),
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      curriculum: curriculum,
      homeConfig: readHomeConfig(ss),
      contentBlocks: readHomeContentBlocksGS(ss)
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// 2. POST: استقبال الصوت وتخزينه في Drive وحفظ أو حذف التمارين في الصف المناسب
function doPost(e) {
  try {
    var raw = e.postData.contents;
    var data = JSON.parse(raw);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // (-2) معالجة تحديثات بوت تيليغرام الواردة (Telegram Bot Webhook) لربط الطالب تلقائياً
    if (data && data.message && data.message.chat && !data.action) {
      var chat = data.message.chat;
      var chatId = String(chat.id);
      var tgUser = chat.username ? ("@" + chat.username) : String(chat.first_name || "");
      var textMsg = String(data.message.text || "").trim();

      // أمر معرفة رقم Chat ID للمشرف أو الطالب
      var lowerTgCmd = textMsg.toLowerCase();
      if (lowerTgCmd === "/id" || lowerTgCmd === "/myid" || lowerTgCmd === "id") {
        sendTelegramBotMessageGS(ss, chatId, "رقم Chat ID الخاص بك هو:\\n<code>" + chatId + "</code>", "");
        return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
      }

      var candidateId = "";
      var startMatch = textMsg.match(/\\/start\\s+([^\\s]+)/i);
      if (startMatch) {
        candidateId = normRegDigitsGS(startMatch[1]);
      } else {
        var normMsgId = normRegDigitsGS(textMsg);
        if (/^[a-zA-Z0-9_-]{2,}$/.test(normMsgId)) {
          candidateId = normMsgId;
        }
      }

      if (candidateId) {
        var regSheetTg = getIDRegistrantsSheet(ss);
        var allRegsTg = readAllRegistrantsGS(regSheetTg);
        var matchedStudent = null;
        for (var rIdx = 0; rIdx < allRegsTg.length; rIdx++) {
          if (allRegsTg[rIdx].id === candidateId) {
            matchedStudent = allRegsTg[rIdx];
            break;
          }
        }
        var tgCfgWh = readTelegramConfigGS(ss);
        if (matchedStudent && isRegistrantDisabledGS(matchedStudent.status)) {
          var disObj = renderTelegramTemplateGS(ss, tgCfgWh, "student_disabled", {
            studentName: matchedStudent.name,
            studentId: matchedStudent.id
          });
          if (disObj.enabled) sendTelegramBotMessageGS(ss, chatId, disObj.text, "");
        } else if (matchedStudent) {
          var uSheet = getTelegramUsersSheet(ss);
          var uRows = uSheet.getDataRange().getValues();
          var foundRow = -1;
          for (var u = 1; u < uRows.length; u++) {
            if (normRegDigitsGS(uRows[u][0]) === matchedStudent.id) {
              foundRow = u + 1;
              break;
            }
          }
          var nowTg = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Bangkok", "yyyy/MM/dd HH:mm");
          var rowVals = [matchedStudent.id, matchedStudent.name, chatId, tgUser, nowTg, "true"];
          if (foundRow !== -1) {
            uSheet.getRange(foundRow, 1, 1, 6).setValues([rowVals]);
          } else {
            uSheet.appendRow(rowVals);
          }
          var welObj = renderTelegramTemplateGS(ss, tgCfgWh, "student_welcome", {
            studentName: matchedStudent.name,
            studentId: matchedStudent.id
          });
          if (welObj.enabled) sendTelegramBotMessageGS(ss, chatId, welObj.text, "");
        } else {
          var nfObj = renderTelegramTemplateGS(ss, tgCfgWh, "student_id_not_found", {
            studentId: candidateId
          });
          if (nfObj.enabled) sendTelegramBotMessageGS(ss, chatId, nfObj.text, "");
        }
      } else {
        sendTelegramBotMessageGS(ss, chatId, "أهلاً بك! أرسل رقم المشترك (ID) الخاص بك لربط حسابك وتلقي الإشعارات وتصحيح المعلم.\\nأو أرسل /id لمعرفة Chat ID الخاص بك.", "");
      }
      return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
    }

    // =========================================================================
    // (V) نقاط نهاية قسم الفيديو التفاعلي وبوت تيليغرام (POST)
    // =========================================================================
    if (data.action === "get_video_lessons") {
      return ContentService.createTextOutput(JSON.stringify({ success: true, lessons: readVideoLessonsListGS(ss) }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_video_lesson" && data.lesson) {
      var vqSheet = getVideoQuestionsSheet(ss);
      var l = data.lesson;
      var lId = String(l.id || ("vid_" + new Date().getTime())).trim();
      var rowArr = [
        lId,
        l.topic || "دروس الفيديو التفاعلي",
        l.title || "",
        l.instruction || "",
        l.videoUrl || "",
        l.explainSound || "",
        l.image || "",
        l.showResult === "لا" ? "لا" : "نعم",
        l.allowRecording === "لا" ? "لا" : "نعم",
        Number(l.maxRecordingTime) || 60,
        l.allowUpload === "لا" ? "لا" : "نعم",
        l.uploadTitle || "",
        l.retryCount !== undefined && l.retryCount !== null ? Number(l.retryCount) : 1,
        l.startDate || "",
        l.endDate || "",
        l.expireAfterDays !== undefined ? l.expireAfterDays : "",
        JSON.stringify(Array.isArray(l.questions) ? l.questions : []),
        JSON.stringify(Array.isArray(l.audioQuestions) ? l.audioQuestions : [])
      ];
      var lastR = vqSheet.getLastRow();
      var targetR = -1;
      if (lastR > 1) {
        var idsCol = vqSheet.getRange(2, 1, lastR - 1, 1).getValues();
        for (var i = 0; i < idsCol.length; i++) {
          if (String(idsCol[i][0] || "").trim() === lId) {
            targetR = i + 2;
            break;
          }
        }
      }
      if (targetR !== -1) {
        vqSheet.getRange(targetR, 1, 1, rowArr.length).setValues([rowArr]);
      } else {
        vqSheet.appendRow(rowArr);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: "تم حفظ درس الفيديو بنجاح!" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_video_lesson") {
      var vqSheet = getVideoQuestionsSheet(ss);
      var targetId = String(data.lessonId || "").trim();
      var lastR = vqSheet.getLastRow();
      if (lastR > 1 && targetId) {
        var idsCol = vqSheet.getRange(2, 1, lastR - 1, 1).getValues();
        for (var i = idsCol.length - 1; i >= 0; i--) {
          if (String(idsCol[i][0] || "").trim() === targetId) {
            vqSheet.deleteRow(i + 2);
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "sync_video_lessons" && Array.isArray(data.lessons)) {
      var vqSheet = getVideoQuestionsSheet(ss);
      var lastR = vqSheet.getLastRow();
      if (lastR > 1) {
        vqSheet.getRange(2, 1, lastR - 1, Math.max(18, vqSheet.getLastColumn())).clearContent();
      }
      var rowsToWrite = [];
      for (var i = 0; i < data.lessons.length; i++) {
        var l = data.lessons[i];
        rowsToWrite.push([
          String(l.id || ("vid_" + (i + 1))),
          l.topic || "دروس الفيديو التفاعلي",
          l.title || "",
          l.instruction || "",
          l.videoUrl || "",
          l.explainSound || "",
          l.image || "",
          l.showResult === "لا" ? "لا" : "نعم",
          l.allowRecording === "لا" ? "لا" : "نعم",
          Number(l.maxRecordingTime) || 60,
          l.allowUpload === "لا" ? "لا" : "نعم",
          l.uploadTitle || "",
          l.retryCount !== undefined && l.retryCount !== null ? Number(l.retryCount) : 1,
          l.startDate || "",
          l.endDate || "",
          l.expireAfterDays !== undefined ? l.expireAfterDays : "",
          JSON.stringify(Array.isArray(l.questions) ? l.questions : []),
          JSON.stringify(Array.isArray(l.audioQuestions) ? l.audioQuestions : [])
        ]);
      }
      if (rowsToWrite.length > 0) {
        vqSheet.getRange(2, 1, rowsToWrite.length, 18).setValues(rowsToWrite);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        count: rowsToWrite.length,
        message: "تمت مزامنة " + rowsToWrite.length + " دروس في ورقة فيديو_الأسئلة!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_video_answers") {
      var vaSheet = getVideoAnswersSheet(ss);
      var sId = String(data.studentId || "").trim();
      var sName = String(data.studentName || "").trim();
      var lastR = vaSheet.getLastRow();
      var answersList = [];
      if (lastR > 1) {
        var rows = vaSheet.getRange(2, 1, lastR - 1, Math.max(13, vaSheet.getLastColumn())).getValues();
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var rId = String(row[1] || "").trim();
          var rName = String(row[2] || "").trim();
          var matched = (sId && rId === sId) || ((!sId || !rId) && sName && rName === sName);
          if (!matched) continue;
          var parsedAns = {};
          try { if (row[9]) parsedAns = JSON.parse(String(row[9])); } catch (e) {}
          answersList.push({
            updatedAt: String(row[0] || "").trim(),
            studentId: rId,
            studentName: rName,
            lessonId: String(row[3] || "").trim(),
            topic: String(row[4] || "").trim(),
            title: String(row[5] || "").trim(),
            completed: String(row[6] || "").trim(),
            videoScore: Number(row[7] || 0),
            explainAudioScore: Number(row[8] || 0),
            answeredQuestions: parsedAns,
            retryResetCount: (row[10] !== "" && row[10] !== null && row[10] !== undefined) ? Number(row[10]) : null,
            imageLink: String(row[11] || "").trim(),
            recordingLink: String(row[12] || "").trim()
          });
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, answers: answersList }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (
      data.action === "save_video_answer" ||
      data.action === "upload_video_media" ||
      data.action === "complete_video_lesson" ||
      data.action === "retry_video_lesson"
    ) {
      var vaSheet = getVideoAnswersSheet(ss);
      var sId = String(data.studentId || "").trim();
      var sName = String(data.studentName || "طالب").trim();
      var lId = String(data.lessonId || "").trim();
      var topic = String(data.topic || "").trim();
      var title = String(data.title || "").trim();
      var nowFormatted = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy/MM/dd HH:mm");

      var lastR = vaSheet.getLastRow();
      var targetR = -1;
      var existingRow = [nowFormatted, sId, sName, lId, topic, title, "", 0, 0, "{}", "", "", ""];
      if (lastR > 1) {
        var rows = vaSheet.getRange(2, 1, lastR - 1, Math.max(13, vaSheet.getLastColumn())).getValues();
        for (var r = 0; r < rows.length; r++) {
          var rId = String(rows[r][1] || "").trim();
          var rName = String(rows[r][2] || "").trim();
          var rLid = String(rows[r][3] || "").trim();
          var idMatch = (sId && rId === sId) || ((!sId || !rId) && sName && rName === sName);
          if (idMatch && rLid === lId) {
            targetR = r + 2;
            existingRow = rows[r];
            break;
          }
        }
      }

      var ansObj = {};
      try { if (existingRow[9]) ansObj = JSON.parse(String(existingRow[9])); } catch (e) {}

      var uploadedUrl = "";
      if (data.action === "save_video_answer" && data.questionKey) {
        ansObj[String(data.questionKey)] = {
          questionKey: String(data.questionKey),
          question: String(data.question || ""),
          selectedAnswer: String(data.selectedAnswer || ""),
          isCorrect: data.isCorrect !== undefined ? data.isCorrect : null,
          type: String(data.questionType || "video"),
          answeredAt: String(data.answeredAt || nowFormatted)
        };
        if (data.videoScore !== undefined) existingRow[7] = Number(data.videoScore) || 0;
        if (data.completed === "تم" || data.completed === "فيديو_تم") existingRow[6] = String(data.completed);
        if (data.retryResetCount !== undefined && data.retryResetCount !== null && data.retryResetCount !== "") {
          existingRow[10] = Number(data.retryResetCount);
        }
      } else if (data.action === "upload_video_media" && data.base64Data) {
        uploadedUrl = uploadVideoBase64ToDriveGS(
          data.base64Data,
          (sId ? sId + "_" : "") + sName + "_" + (data.mediaType || "media"),
          data.mimeType || (data.mediaType === "image" ? "image/jpeg" : "audio/mp3"),
          "1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA"
        );
        if (data.mediaType === "image") existingRow[11] = uploadedUrl;
        else existingRow[12] = uploadedUrl;
        if (data.completed === "تم") existingRow[6] = "تم";
        if (data.retryResetCount !== undefined && data.retryResetCount !== null && data.retryResetCount !== "") {
          existingRow[10] = Number(data.retryResetCount);
        }
      } else if (data.action === "complete_video_lesson") {
        existingRow[6] = (data.completed === "فيديو_تم" ? "فيديو_تم" : "تم");
        if (data.videoScore !== undefined) existingRow[7] = Number(data.videoScore) || 0;
        if (data.explainAudioScore !== undefined) existingRow[8] = Number(data.explainAudioScore) || 0;
        if (data.imageLink) existingRow[11] = String(data.imageLink);
        if (data.recordingLink) existingRow[12] = String(data.recordingLink);
        if (data.retryResetCount !== undefined && data.retryResetCount !== null && data.retryResetCount !== "") {
          existingRow[10] = Number(data.retryResetCount);
        }
      } else if (data.action === "retry_video_lesson") {
        existingRow[6] = "إعادة";
        existingRow[7] = 0;
        ansObj = {};
        if (data.retryResetCount !== undefined && data.retryResetCount !== null && data.retryResetCount !== "") {
          existingRow[10] = Number(data.retryResetCount);
        }
      }

      existingRow[0] = nowFormatted;
      existingRow[1] = sId;
      existingRow[2] = sName;
      existingRow[3] = lId;
      existingRow[4] = topic || existingRow[4];
      existingRow[5] = title || existingRow[5];
      existingRow[9] = JSON.stringify(ansObj);

      if (targetR !== -1) {
        vaSheet.getRange(targetR, 1, 1, 13).setValues([existingRow.slice(0, 13)]);
      } else {
        vaSheet.appendRow(existingRow.slice(0, 13));
      }

      if (data.action === "upload_video_media" || data.action === "complete_video_lesson") {
        var tgCfgHw = readTelegramConfigGS(ss);
        if (tgCfgHw.enabled && tgCfgHw.notifyAdminOnHomework && tgCfgHw.adminChatId) {
          var hwActLabel = data.action === "upload_video_media"
            ? (data.mediaType === "image" ? "رفع صورة الواجب" : "إرسال تسجيل صوتي")
            : "إتمام درس الفيديو";
          var hwObj = renderTelegramTemplateGS(ss, tgCfgHw, "admin_homework_submitted", {
            studentName: sName,
            studentId: sId || "—",
            lessonTitle: title || topic || lId,
            actionLabel: hwActLabel
          });
          if (hwObj.enabled) {
            sendTelegramBotMessageGS(ss, tgCfgHw.adminChatId, hwObj.text, "");
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        url: uploadedUrl || undefined
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_all_video_submissions") {
      var vaSheet = getVideoAnswersSheet(ss);
      var allCorr = readVideoCorrectionsListGS(ss, "", "");
      var corrMap = {};
      for (var cIdx = 0; cIdx < allCorr.length; cIdx++) {
        var cItem = allCorr[cIdx];
        corrMap[(cItem.studentId || cItem.studentName) + "::" + cItem.lessonTitle] = cItem;
      }
      var lastR = vaSheet.getLastRow();
      var subs = [];
      if (lastR > 1) {
        var rows = vaSheet.getRange(2, 1, lastR - 1, Math.max(13, vaSheet.getLastColumn())).getValues();
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r];
          var rId = String(row[1] || "").trim();
          var rName = String(row[2] || "").trim();
          var rTitle = String(row[5] || "").trim();
          if (!rId && !rName && !rTitle) continue;
          var parsedAns = {};
          try { if (row[9]) parsedAns = JSON.parse(String(row[9])); } catch (e) {}
          var key = (rId || rName) + "::" + rTitle;
          subs.push({
            rowIndex: r + 2,
            updatedAt: String(row[0] || "").trim(),
            studentId: rId,
            studentName: rName,
            lessonId: String(row[3] || "").trim(),
            topic: String(row[4] || "").trim(),
            title: rTitle,
            completed: String(row[6] || "").trim(),
            videoScore: Number(row[7] || 0),
            explainAudioScore: Number(row[8] || 0),
            answeredQuestions: parsedAns,
            retryResetCount: Number(row[10] || 0),
            imageLink: String(row[11] || "").trim(),
            recordingLink: String(row[12] || "").trim(),
            correction: corrMap[key] || null
          });
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, submissions: subs }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_video_corrections") {
      var vCorr = readVideoCorrectionsListGS(
        ss,
        String(data.studentId || "").trim(),
        String(data.studentName || "").trim()
      );
      return ContentService.createTextOutput(JSON.stringify({ success: true, corrections: vCorr }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_video_correction") {
      var vcSheet = getVideoCorrectionsSheet(ss);
      var lTitle = String(data.lessonTitle || "").trim();
      var sId = String(data.studentId || "").trim();
      var sName = String(data.studentName || "").trim();
      var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy/MM/dd HH:mm");

      var correctedImage = String(data.correctedImage || "").trim();
      if (data.correctedImageBase64) {
        correctedImage = uploadVideoBase64ToDriveGS(
          data.correctedImageBase64,
          "corr_img_" + (sId || sName),
          "image/jpeg",
          "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t"
        );
      }

      var teacherAudios = Array.isArray(data.teacherAudios) ? data.teacherAudios.slice() : [];
      if (data.teacherAudioBase64) {
        var uploadedAud = uploadVideoBase64ToDriveGS(
          data.teacherAudioBase64,
          "corr_aud_" + (sId || sName),
          "audio/mp3",
          "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t"
        );
        if (uploadedAud) teacherAudios.push(uploadedAud);
      }

      var addImages = Array.isArray(data.additionalImages) ? data.additionalImages : [];
      var teacherVideos = Array.isArray(data.teacherVideos) ? data.teacherVideos : [];

      var lastR = vcSheet.getLastRow();
      var targetR = -1;
      if (lastR > 1) {
        var rows = vcSheet.getRange(2, 1, lastR - 1, 3).getValues();
        for (var r = 0; r < rows.length; r++) {
          var rTitle = String(rows[r][0] || "").trim();
          var rId = String(rows[r][1] || "").trim();
          var rName = String(rows[r][2] || "").trim();
          var stMatch = (sId && rId === sId) || ((!sId || !rId) && sName && rName === sName);
          if (stMatch && rTitle === lTitle) {
            targetR = r + 2;
            break;
          }
        }
      }

      var rowData = [
        lTitle,
        sId,
        sName,
        String(data.imageStatus || "").trim(),
        String(data.imageScore || "").trim(),
        correctedImage,
        JSON.stringify(addImages),
        data.imageStatus || data.imageScore || correctedImage || data.imageNotes ? nowStr : "",
        String(data.imageNotes || "").trim(),
        String(data.audioStatus || "").trim(),
        String(data.audioScore || "").trim(),
        JSON.stringify(teacherAudios),
        JSON.stringify(teacherVideos),
        data.audioStatus || data.audioScore || teacherAudios.length > 0 || data.audioNotes ? nowStr : "",
        String(data.audioNotes || "").trim()
      ];

      if (targetR !== -1) {
        vcSheet.getRange(targetR, 1, 1, 15).setValues([rowData]);
      } else {
        vcSheet.appendRow(rowData);
      }

      var telegramSent = false;
      var tgCfgCorr = readTelegramConfigGS(ss);
      if (data.sendTelegram && tgCfgCorr.notifyOnVideoCorrection !== false) {
        var corrChatId = findStudentTelegramChatIdGS(ss, sId, sName);
        if (corrChatId) {
          var corrMsgObj = renderTelegramTemplateGS(ss, tgCfgCorr, "student_video_correction", {
            studentId: sId,
            studentName: sName || "طالبنا الكريم",
            lessonTitle: lTitle,
            imageScore: data.imageScore || "—",
            imageNotes: data.imageNotes || "لا توجد ملاحظات",
            audioScore: data.audioScore || "—",
            audioNotes: data.audioNotes || "لا توجد ملاحظات"
          });
          if (corrMsgObj.enabled) {
            telegramSent = sendTelegramBotMessageGS(ss, corrChatId, corrMsgObj.text, correctedImage || "").ok;
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        telegramSent: telegramSent,
        message: "تم حفظ تصحيح المعلم بنجاح!",
        correction: {
          lessonTitle: lTitle,
          studentId: sId,
          studentName: sName,
          imageStatus: rowData[3],
          imageScore: rowData[4],
          correctedImage: correctedImage,
          additionalImages: addImages,
          imageDate: rowData[7],
          imageNotes: rowData[8],
          audioStatus: rowData[9],
          audioScore: rowData[10],
          teacherAudios: teacherAudios,
          teacherVideos: teacherVideos,
          audioDate: rowData[13],
          audioNotes: rowData[14]
        }
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_telegram_config") {
      return ContentService.createTextOutput(JSON.stringify({ success: true, config: readTelegramConfigGS(ss) }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_telegram_config" && data.config) {
      writeTelegramConfigGS(ss, data.config);
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: "تم حفظ إعدادات تيليغرام في الشيت بنجاح!" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_telegram_users") {
      var uSheet = getTelegramUsersSheet(ss);
      var rows = uSheet.getDataRange().getValues();
      var usersList = [];
      for (var u = 1; u < rows.length; u++) {
        if (!rows[u][0] && !rows[u][2]) continue;
        usersList.push({
          studentId: normRegDigitsGS(rows[u][0]),
          studentName: String(rows[u][1] || "").trim(),
          chatId: String(rows[u][2] || "").trim(),
          telegramUsername: String(rows[u][3] || "").trim(),
          linkedAt: String(rows[u][4] || "").trim(),
          notificationsEnabled: String(rows[u][5] || "true") !== "false"
        });
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        supportsTelegramV2: true,
        users: usersList
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "link_telegram_user") {
      var uSheet = getTelegramUsersSheet(ss);
      var sIdLink = normRegDigitsGS(data.studentId || "");
      var sNameLink = String(data.studentName || "").trim();
      var chatIdLink = String(data.chatId || "").trim();
      var tgUserLink = String(data.telegramUsername || "").trim();
      var enabledLink = data.notificationsEnabled === false ? "false" : "true";
      if (!sIdLink || !chatIdLink) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          telegramHandled: true,
          error: "يرجى إدخال رقم الطالب (ID) ورقم Chat ID."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var uRows = uSheet.getDataRange().getValues();
      var matchRow = -1;
      for (var u = 1; u < uRows.length; u++) {
        if (normRegDigitsGS(uRows[u][0]) === sIdLink || String(uRows[u][2] || "").trim() === chatIdLink) {
          matchRow = u + 1;
          break;
        }
      }
      var nowTg = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy/MM/dd HH:mm");
      var rowVals = [sIdLink, sNameLink || ("طالب #" + sIdLink), chatIdLink, tgUserLink, nowTg, enabledLink];
      if (matchRow !== -1) {
        uSheet.getRange(matchRow, 1, 1, 6).setValues([rowVals]);
      } else {
        uSheet.appendRow(rowVals);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        telegramHandled: true,
        message: "تم حفظ وربط حساب الطالب في ورقة تيليغرام_الطلاب بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "toggle_telegram_user") {
      var uSheet = getTelegramUsersSheet(ss);
      var uRows = uSheet.getDataRange().getValues();
      var tChat = String(data.chatId || "").trim();
      var tId = normRegDigitsGS(data.studentId || "");
      var nextFlag = data.notificationsEnabled === false ? "false" : "true";
      for (var u = 1; u < uRows.length; u++) {
        if ((tChat && String(uRows[u][2] || "").trim() === tChat) || (tId && normRegDigitsGS(uRows[u][0]) === tId)) {
          uSheet.getRange(u + 1, 6).setValue(nextFlag);
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            telegramHandled: true,
            message: "تم تحديث حالة الإشعارات للطالب بنجاح"
          })).setMimeType(ContentService.MimeType.JSON);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        telegramHandled: true,
        error: "لم يتم العثور على الطالب في ورقة تيليغرام_الطلاب."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_telegram_user") {
      var uSheet = getTelegramUsersSheet(ss);
      var uRows = uSheet.getDataRange().getValues();
      var dChat = String(data.chatId || "").trim();
      var dId = normRegDigitsGS(data.studentId || "");
      for (var u = uRows.length - 1; u >= 1; u--) {
        if ((dChat && String(uRows[u][2] || "").trim() === dChat) || (dId && normRegDigitsGS(uRows[u][0]) === dId)) {
          uSheet.deleteRow(u + 1);
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            telegramHandled: true,
            message: "تم إلغاء ربط الطالب وحذفه من ورقة تيليغرام_الطلاب"
          })).setMimeType(ContentService.MimeType.JSON);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        telegramHandled: true,
        error: "لم يتم العثور على السجل."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "send_telegram_notification") {
      var tgCfgSend = readTelegramConfigGS(ss);
      var resolvedToken = String(data.botToken || tgCfgSend.botToken || "").trim();
      if (!resolvedToken) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          sentCount: 0,
          message: "يرجى إدخال رمز البوت (Bot Token) وحفظ الإعدادات أولاً."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var msg = String(data.message || "").trim();
      if (tgCfgSend.customFooter) {
        msg = msg + "\\n\\n" + tgCfgSend.customFooter;
      }
      var photo = String(data.photoUrl || "").trim();
      var sentCount = 0;
      var attemptedCount = 0;
      var lastTgError = "";

      if (data.chatId) {
        attemptedCount = 1;
        var directSendRes = sendTelegramBotMessageGS(ss, String(data.chatId).trim(), msg, photo, resolvedToken);
        if (directSendRes.ok) {
          sentCount++;
        } else {
          lastTgError = directSendRes.error || "";
        }
      } else {
        var targetIdsMap = {};
        var hasTargetIds = Array.isArray(data.studentIds) && data.studentIds.length > 0;
        if (hasTargetIds) {
          for (var ti = 0; ti < data.studentIds.length; ti++) {
            targetIdsMap[normRegDigitsGS(data.studentIds[ti])] = true;
          }
        }
        var uRows = getTelegramUsersSheet(ss).getDataRange().getValues();
        for (var u = 1; u < uRows.length; u++) {
          var uId = normRegDigitsGS(uRows[u][0]);
          var uName = String(uRows[u][1] || "").trim();
          var uChatId = String(uRows[u][2] || "").trim();
          var uEnabled = String(uRows[u][5] || "true").trim().toLowerCase() !== "false";
          if (!uEnabled || !uChatId) continue;
          var matchedGroup = hasTargetIds && targetIdsMap[uId];
          var matchedSingle = (data.studentId && uId === normRegDigitsGS(data.studentId)) || (data.studentName && uName === data.studentName);
          if (data.broadcastAll || matchedGroup || matchedSingle) {
            attemptedCount++;
            var grpSendRes = sendTelegramBotMessageGS(ss, uChatId, msg, photo, resolvedToken);
            if (grpSendRes.ok) {
              sentCount++;
            } else {
              lastTgError = grpSendRes.error || lastTgError;
            }
          }
        }
      }

      var resultMessage = "";
      if (sentCount > 0) {
        resultMessage = "تم إرسال الإشعار بنجاح (" + sentCount + ")";
      } else if (data.chatId) {
        resultMessage = "فشل الإرسال إلى معرف تيليغرام (" + data.chatId + "): " + (lastTgError || "تأكد من إرسال /start للبوت أولاً وصحة Chat ID");
      } else if (attemptedCount === 0) {
        resultMessage = "لا يوجد طلاب مربوطون ومفعّلون في ورقة (تيليغرام_الطلاب) حالياً. يجب على الطالب فتح البوت وإرسال رقم المشترك (ID) أولاً.";
      } else {
        resultMessage = "تم العثور على " + attemptedCount + " طالب مربوط، ولكن فشل الإرسال من تيليغرام: " + (lastTgError || "تحقق من رمز البوت Bot Token");
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: sentCount > 0,
        sentCount: sentCount,
        attemptedCount: attemptedCount,
        message: resultMessage
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // (S) نقاط نهاية قسم المجموعات والجدول اليومي للدورة والبرامج التدريبية والفصول والجداول الخاصة (POST)
    if (data.action === "get_course_schedule") {
      var schedRes = readCourseScheduleGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        programs: schedRes.programs || [],
        classrooms: schedRes.classrooms || [],
        customSchedules: schedRes.customSchedules || [],
        groups: schedRes.groups,
        days: schedRes.days,
        settings: schedRes.settings
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_course_schedule") {
      writeCourseScheduleGS(ss, data);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        scheduleSaved: true,
        message: "تم حفظ البرامج والفصول والمجموعات والجدول اليومي في Google Sheets بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (M) نقاط نهاية بوابة التصحيح للمعلم ونظام التصحيح الجماعي (POST)
    if (data.action === "get_marking_config") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        config: readMarkingConfigGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_marking_config" && data.config) {
      writeMarkingConfigGS(ss, data.config);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        message: "تم حفظ إعدادات التصحيح وCloudinary وتنبيهات المعلم بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "translate_marking_text" && data.text) {
      var srcText = String(data.text || "").trim();
      var srcLang = String(data.sourceLang || "ar").trim() || "ar";
      var multiTargets = Array.isArray(data.targetLangs) ? data.targetLangs : null;
      if (multiTargets && multiTargets.length > 0) {
        var translationsMap = {};
        for (var ti = 0; ti < multiTargets.length; ti++) {
          var tLang = String(multiTargets[ti] || "").trim();
          if (!tLang) continue;
          try {
            translationsMap[tLang] = (tLang === srcLang) ? srcText : LanguageApp.translate(srcText, srcLang, tLang);
          } catch (trErr1) {
            translationsMap[tLang] = srcText;
          }
        }
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          markingHandled: true,
          translations: translationsMap
        })).setMimeType(ContentService.MimeType.JSON);
      } else {
        var singleTarget = String(data.targetLang || "th").trim() || "th";
        var translatedOut = srcText;
        try {
          if (singleTarget !== srcLang && srcText) {
            translatedOut = LanguageApp.translate(srcText, srcLang, singleTarget);
          }
        } catch (trErr2) {
          return ContentService.createTextOutput(JSON.stringify({
            success: false,
            markingHandled: true,
            error: "تعذر تنفيذ الترجمة: " + String(trErr2)
          })).setMimeType(ContentService.MimeType.JSON);
        }
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          markingHandled: true,
          translatedText: translatedOut
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    if (data.action === "upload_marking_media" && data.base64Data) {
      var mType = String(data.mediaType || "image").trim();
      var mMime = String(data.mimeType || "").trim() || (mType === "pdf" ? "application/pdf" : mType === "audio" ? "audio/mp3" : mType === "video" ? "video/webm" : "image/png");
      var mPrefix = String(data.fileName || ("marking_" + mType)).trim();
      var uploadedMediaUrl = uploadVideoBase64ToDriveGS(
        data.base64Data,
        mPrefix,
        mMime,
        "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t"
      );
      return ContentService.createTextOutput(JSON.stringify({
        success: Boolean(uploadedMediaUrl),
        markingHandled: true,
        url: uploadedMediaUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_student_achievement_summary") {
      var achSummaryPost = buildStudentAchievementSummaryGS(
        ss,
        String(data.studentId || "").trim(),
        String(data.studentName || "").trim()
      );
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        summary: achSummaryPost
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_marking_correction" && data.correction) {
      var corrInput = data.correction;
      if (corrInput.correctedImageBase64) {
        corrInput.correctedImageUrl = uploadVideoBase64ToDriveGS(
          corrInput.correctedImageBase64,
          "corr_board_" + (corrInput.studentId || corrInput.studentName || "stu"),
          "image/png",
          "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t"
        );
      }
      var addImgsArr = parseJsonStrArrayGS(corrInput.additionalImages);
      if (Array.isArray(corrInput.additionalImagesBase64)) {
        for (var aii = 0; aii < corrInput.additionalImagesBase64.length; aii++) {
          var b64Img = String(corrInput.additionalImagesBase64[aii] || "").trim();
          if (!b64Img) continue;
          var upImgUrl = uploadVideoBase64ToDriveGS(b64Img, "corr_add_img_" + (aii + 1), "image/png", "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
          if (upImgUrl) addImgsArr.push(upImgUrl);
        }
      }
      corrInput.additionalImages = addImgsArr;

      if (corrInput.teacherAudioBase64) {
        corrInput.teacherAudioUrl = uploadVideoBase64ToDriveGS(
          corrInput.teacherAudioBase64,
          "corr_voice_" + (corrInput.studentId || corrInput.studentName || "stu"),
          "audio/mp3",
          "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t"
        );
      }
      var tAudsArr = parseJsonStrArrayGS(corrInput.teacherAudios);
      if (Array.isArray(corrInput.teacherAudiosBase64)) {
        for (var aai = 0; aai < corrInput.teacherAudiosBase64.length; aai++) {
          var b64Aud = String(corrInput.teacherAudiosBase64[aai] || "").trim();
          if (!b64Aud) continue;
          var upAudUrl = uploadVideoBase64ToDriveGS(b64Aud, "corr_add_aud_" + (aai + 1), "audio/mp3", "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
          if (upAudUrl) tAudsArr.push(upAudUrl);
        }
      }
      corrInput.teacherAudios = tAudsArr;

      var savedCorr = upsertMarkingCorrectionGS(ss, corrInput, data.teacherName || "المعلم");
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        correction: savedCorr,
        telegramNotified: savedCorr.telegramNotified,
        message: "تم حفظ التصحيح بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_marking_batch" && Array.isArray(data.items)) {
      var batchSaveMode = String(data.saveMode || "").trim();
      var sharedImgUrl = String(data.sharedCorrectedImageUrl || "").trim();
      var sharedAudUrl = String(data.sharedTeacherAudioUrl || "").trim();
      var sharedVidUrl = String(data.sharedTeacherVideoUrl || "").trim();
      var sharedAddImgs = parseJsonStrArrayGS(data.sharedAdditionalImages);
      var sharedImgLinks = parseJsonStrArrayGS(data.sharedImageLinks);
      var sharedAddAuds = parseJsonStrArrayGS(data.sharedTeacherAudios);
      var sharedAudLinks = parseJsonStrArrayGS(data.sharedAudioLinks);
      var sharedAddVids = parseJsonStrArrayGS(data.sharedTeacherVideos);

      if (data.sharedCorrectedImageBase64) {
        sharedImgUrl = uploadVideoBase64ToDriveGS(data.sharedCorrectedImageBase64, "batch_img", "image/png", "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
      }
      if (Array.isArray(data.sharedAdditionalImagesBase64)) {
        for (var biImg = 0; biImg < data.sharedAdditionalImagesBase64.length; biImg++) {
          var bImgRaw = String(data.sharedAdditionalImagesBase64[biImg] || "").trim();
          if (!bImgRaw) continue;
          var bImgMime = bImgRaw.indexOf("data:image/jpeg") === 0 ? "image/jpeg" : bImgRaw.indexOf("data:image/webp") === 0 ? "image/webp" : "image/png";
          var upBImg = uploadVideoBase64ToDriveGS(bImgRaw, "batch_add_img_" + (biImg + 1), bImgMime, "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
          if (upBImg) sharedAddImgs.push(upBImg);
        }
      }
      sharedAddImgs = mergeUniqueStrArrayGS([], sharedAddImgs);

      if (data.sharedTeacherAudioBase64) {
        sharedAudUrl = uploadVideoBase64ToDriveGS(data.sharedTeacherAudioBase64, "batch_voice", "audio/mp3", "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
      }
      if (Array.isArray(data.sharedTeacherAudiosBase64)) {
        for (var biAud = 0; biAud < data.sharedTeacherAudiosBase64.length; biAud++) {
          var bAudRaw = String(data.sharedTeacherAudiosBase64[biAud] || "").trim();
          if (!bAudRaw) continue;
          var upBAud = uploadVideoBase64ToDriveGS(bAudRaw, "batch_add_aud_" + (biAud + 1), "audio/mp3", "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
          if (upBAud) sharedAddAuds.push(upBAud);
        }
      }
      if (sharedAudUrl && sharedAddAuds.indexOf(sharedAudUrl) === -1) sharedAddAuds.unshift(sharedAudUrl);
      if (!sharedAudUrl && sharedAddAuds.length > 0) sharedAudUrl = sharedAddAuds[0];

      if (sharedVidUrl && sharedAddVids.indexOf(sharedVidUrl) === -1) sharedAddVids.unshift(sharedVidUrl);
      if (!sharedVidUrl && sharedAddVids.length > 0) sharedVidUrl = sharedAddVids[0];

      var batchResults = [];
      var tgSentCount = 0;
      for (var bi = 0; bi < data.items.length; bi++) {
        var bItem = data.items[bi] || {};
        if (!bItem.saveMode && batchSaveMode) bItem.saveMode = batchSaveMode;
        if (!bItem.correctedImageUrl && sharedImgUrl) bItem.correctedImageUrl = sharedImgUrl;
        if ((!bItem.additionalImages || bItem.additionalImages.length === 0) && sharedAddImgs.length > 0) {
          bItem.additionalImages = sharedAddImgs.slice();
        }
        if ((!bItem.imageLinks || bItem.imageLinks.length === 0) && sharedImgLinks.length > 0) {
          bItem.imageLinks = sharedImgLinks.slice();
        }
        if (!bItem.teacherAudioUrl && sharedAudUrl) bItem.teacherAudioUrl = sharedAudUrl;
        if ((!bItem.teacherAudios || bItem.teacherAudios.length === 0) && sharedAddAuds.length > 0) {
          bItem.teacherAudios = sharedAddAuds.slice();
        }
        if ((!bItem.audioLinks || bItem.audioLinks.length === 0) && sharedAudLinks.length > 0) {
          bItem.audioLinks = sharedAudLinks.slice();
        }
        if (!bItem.teacherVideoUrl && sharedVidUrl) bItem.teacherVideoUrl = sharedVidUrl;
        if ((!bItem.teacherVideos || bItem.teacherVideos.length === 0) && sharedAddVids.length > 0) {
          bItem.teacherVideos = sharedAddVids.slice();
        }
        if (!bItem.stickerSymbol && data.sharedStickerSymbol) bItem.stickerSymbol = data.sharedStickerSymbol;
        if (!bItem.stickerLabel && data.sharedStickerLabel) bItem.stickerLabel = data.sharedStickerLabel;
        if (!bItem.imageStickerSymbol && data.sharedImageStickerSymbol) bItem.imageStickerSymbol = data.sharedImageStickerSymbol;
        if (!bItem.imageStickerLabel && data.sharedImageStickerLabel) bItem.imageStickerLabel = data.sharedImageStickerLabel;
        if (!bItem.audioStickerSymbol && data.sharedAudioStickerSymbol) bItem.audioStickerSymbol = data.sharedAudioStickerSymbol;
        if (!bItem.audioStickerLabel && data.sharedAudioStickerLabel) bItem.audioStickerLabel = data.sharedAudioStickerLabel;
        if (bItem.telegramIncludeExtraImages === undefined && data.telegramIncludeExtraImages !== undefined) bItem.telegramIncludeExtraImages = data.telegramIncludeExtraImages;
        if (bItem.telegramIncludeVideo === undefined && data.telegramIncludeVideo !== undefined) bItem.telegramIncludeVideo = data.telegramIncludeVideo;
        if (bItem.telegramIncludeAudio === undefined && data.telegramIncludeAudio !== undefined) bItem.telegramIncludeAudio = data.telegramIncludeAudio;
        if (!bItem.portalBaseUrl && data.portalBaseUrl) bItem.portalBaseUrl = data.portalBaseUrl;

        var bSaved = upsertMarkingCorrectionGS(ss, bItem, data.teacherName || "المعلم");
        if (bSaved.telegramNotified) tgSentCount++;
        batchResults.push(bSaved);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        count: batchResults.length,
        telegramSentCount: tgSentCount,
        corrections: batchResults,
        message: "تم حفظ التصحيح الجماعي لـ " + batchResults.length + " تسليم بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "clear_marking_correction" && data.submissionKey) {
      var mcDelSheet = getMarkingCorrectionsSheet(ss);
      var targetDelKey = String(data.submissionKey || "").trim();
      var delLast = mcDelSheet.getLastRow();
      var deletedRows = 0;
      if (delLast > 1 && targetDelKey) {
        var delKeys = mcDelSheet.getRange(2, 1, delLast - 1, 1).getValues();
        for (var dIdx = delKeys.length - 1; dIdx >= 0; dIdx--) {
          if (String(delKeys[dIdx][0] || "").trim() === targetDelKey) {
            mcDelSheet.deleteRow(dIdx + 2);
            deletedRows++;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        deleted: deletedRows
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "clear_marking_batch" && Array.isArray(data.submissionKeys)) {
      var mcBatchDel = getMarkingCorrectionsSheet(ss);
      var keySet = {};
      for (var kbi = 0; kbi < data.submissionKeys.length; kbi++) {
        var kVal = String(data.submissionKeys[kbi] || "").trim();
        if (kVal) keySet[kVal] = true;
      }
      var bDelLast = mcBatchDel.getLastRow();
      var bDelCount = 0;
      if (bDelLast > 1) {
        var bDelKeys = mcBatchDel.getRange(2, 1, bDelLast - 1, 1).getValues();
        for (var bIdx = bDelKeys.length - 1; bIdx >= 0; bIdx--) {
          if (keySet[String(bDelKeys[bIdx][0] || "").trim()]) {
            mcBatchDel.deleteRow(bIdx + 2);
            bDelCount++;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        markingHandled: true,
        count: bDelCount
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_marking_media_file") {
      var delMediaRes = deleteMarkingDriveFileGS(ss, data.fileId || "", data.url || "");
      return ContentService.createTextOutput(JSON.stringify({
        success: Boolean(delMediaRes.success),
        markingHandled: true,
        trashedDrive: Boolean(delMediaRes.trashedDrive),
        cleanedRows: Number(delMediaRes.cleanedRows || 0)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ARCHIVE) نقاط نهاية الأرشفة وتصفية المجموعات والطلاب وحقيبة الطالب المضغوطة
    if (data.action === "get_archive_portal_config") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        archiveHandled: true,
        config: readArchiveConfigGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_archive_portal_config" && data.config) {
      var savedArchCfg = writeArchiveConfigGS(ss, data.config);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        archiveHandled: true,
        config: savedArchCfg
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "preview_purge_scope") {
      return ContentService.createTextOutput(JSON.stringify(
        previewPurgeScopeGS(ss, data)
      )).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "execute_purge_or_archive") {
      return ContentService.createTextOutput(JSON.stringify(
        executePurgeOrArchiveGS(ss, data)
      )).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "list_archive_records") {
      var archDataPost = readAllArchiveEntriesGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        archiveHandled: true,
        records: archDataPost.records,
        batches: archDataPost.batches
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "restore_archive_records") {
      return ContentService.createTextOutput(JSON.stringify(
        restoreArchiveRecordsGS(ss, data)
      )).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_archive_records_permanently") {
      return ContentService.createTextOutput(JSON.stringify(
        deleteArchiveRecordsPermanentlyGS(ss, data)
      )).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "student_bag_verify_and_fetch") {
      return ContentService.createTextOutput(JSON.stringify(
        studentBagVerifyAndFetchGS(ss, data, false)
      )).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "admin_bag_fetch") {
      return ContentService.createTextOutput(JSON.stringify(
        studentBagVerifyAndFetchGS(ss, data, true)
      )).setMimeType(ContentService.MimeType.JSON);
    }

    // (S-2) نقاط نهاية سجل حضور الحصص اليومية (ورقة سجل_الحضور)
    if (data.action === "check_in_attendance") {
      var tzAtt = String(data.timezone || ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || "Asia/Bangkok").trim();
      var nowObjAtt = new Date();
      var attDate = formatSheetDateISO(data.date) || Utilities.formatDate(nowObjAtt, tzAtt, "yyyy-MM-dd");
      var attTime = formatSheetTimeHHmmGS(data.time, tzAtt) || Utilities.formatDate(nowObjAtt, tzAtt, "HH:mm");
      var attCreated = Utilities.formatDate(nowObjAtt, tzAtt, "yyyy/MM/dd HH:mm:ss");
      var attSid = normRegDigitsGS(data.studentId || "");
      var attSname = String(data.studentName || "").trim();
      var attSession = String(data.sessionTitle || "حصة اليوم").trim();
      var attDayType = String(data.dayType || "lesson").trim();
      var attDevId = String(data.deviceId || "").trim();
      var attProgId = String(data.programId || "prog_default").trim();
      var attClsId = String(data.classroomId || "").trim();
      var attSchedTime = formatSheetTimeHHmmGS(data.scheduledTime || "", tzAtt);
      var attGrace = (data.graceMinutes !== undefined && data.graceMinutes !== null) ? Number(data.graceMinutes) : 10;

      if (!attSid) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          attendanceHandled: true,
          error: "يرجى تسجيل الدخول برقم المشترك أولاً."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      // البحث في الجدول السحابي (الخاص أولاً ثم الفصول والبرامج) إذا لم يُمرّر scheduledTime
      if (!attSchedTime) {
        try {
          var csAtt = readCourseScheduleGS(ss);
          var progsAtt = Array.isArray(csAtt.programs) ? csAtt.programs : [];
          var clssAtt = Array.isArray(csAtt.classrooms) ? csAtt.classrooms : [];
          var customsAtt = Array.isArray(csAtt.customSchedules) ? csAtt.customSchedules : [];
          var matchedCustomPlan = null;
          for (var cpiAtt = 0; cpiAtt < customsAtt.length; cpiAtt++) {
            var cpAtt = customsAtt[cpiAtt];
            if (!cpAtt || cpAtt.enabled === false) continue;
            if (attProgId && cpAtt.programId && cpAtt.programId !== attProgId) continue;
            var cpSidsAtt = Array.isArray(cpAtt.studentIds) ? cpAtt.studentIds : [];
            for (var csiAtt = 0; csiAtt < cpSidsAtt.length; csiAtt++) {
              if (normRegDigitsGS(cpSidsAtt[csiAtt]) === attSid) {
                matchedCustomPlan = cpAtt;
                break;
              }
            }
            if (matchedCustomPlan) break;
          }
          if (!matchedCustomPlan) {
            for (var cpiAttAny = 0; cpiAttAny < customsAtt.length; cpiAttAny++) {
              var cpAttAny = customsAtt[cpiAttAny];
              if (!cpAttAny || cpAttAny.enabled === false) continue;
              var cpSidsAttAny = Array.isArray(cpAttAny.studentIds) ? cpAttAny.studentIds : [];
              for (var csiAttAny = 0; csiAttAny < cpSidsAttAny.length; csiAttAny++) {
                if (normRegDigitsGS(cpSidsAttAny[csiAttAny]) === attSid) {
                  matchedCustomPlan = cpAttAny;
                  break;
                }
              }
              if (matchedCustomPlan) break;
            }
          }
          if (matchedCustomPlan) {
            if (matchedCustomPlan.settings) {
              if (matchedCustomPlan.settings.defaultStartTime) attSchedTime = formatSheetTimeHHmmGS(matchedCustomPlan.settings.defaultStartTime, tzAtt);
              if (matchedCustomPlan.settings.graceMinutes !== undefined) attGrace = Number(matchedCustomPlan.settings.graceMinutes);
            }
            var cpDaysAtt = Array.isArray(matchedCustomPlan.days) ? matchedCustomPlan.days : [];
            for (var cdiAtt = 0; cdiAtt < cpDaysAtt.length; cdiAtt++) {
              if (formatSheetDateISO(cpDaysAtt[cdiAtt].date) === attDate && cpDaysAtt[cdiAtt].startTime) {
                attSchedTime = formatSheetTimeHHmmGS(cpDaysAtt[cdiAtt].startTime, tzAtt);
                break;
              }
            }
          } else {
            for (var cai = 0; cai < clssAtt.length; cai++) {
              if (attClsId && clssAtt[cai].id === attClsId && clssAtt[cai].settings) {
                if (clssAtt[cai].settings.defaultStartTime) attSchedTime = formatSheetTimeHHmmGS(clssAtt[cai].settings.defaultStartTime, tzAtt);
                if (clssAtt[cai].settings.graceMinutes !== undefined) attGrace = Number(clssAtt[cai].settings.graceMinutes);
                break;
              }
            }
            if (!attSchedTime) {
              for (var pai = 0; pai < progsAtt.length; pai++) {
                if (progsAtt[pai].id === attProgId && progsAtt[pai].settings) {
                  if (progsAtt[pai].settings.defaultStartTime) attSchedTime = formatSheetTimeHHmmGS(progsAtt[pai].settings.defaultStartTime, tzAtt);
                  if (progsAtt[pai].settings.graceMinutes !== undefined) attGrace = Number(progsAtt[pai].settings.graceMinutes);
                  break;
                }
              }
            }
            for (var dai = 0; dai < csAtt.days.length; dai++) {
              var dAtt = csAtt.days[dai];
              if (dAtt.date === attDate && (!dAtt.programId || dAtt.programId === attProgId) && (!attClsId || !dAtt.classroomId || dAtt.classroomId === attClsId) && dAtt.startTime) {
                attSchedTime = formatSheetTimeHHmmGS(dAtt.startTime, tzAtt);
                break;
              }
            }
          }
        } catch (csErr) {}
      }

      var existingAtt = readAttendanceRecordsGS(ss, attSid, attDate);
      var existingAbsentRow = null;
      if (existingAtt.length > 0) {
        if (existingAtt[0].status !== "absent") {
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            attendanceHandled: true,
            alreadyCheckedIn: true,
            record: existingAtt[0],
            message: "تم تسجيل حضورك لهذا اليوم مسبقاً."
          })).setMimeType(ContentService.MimeType.JSON);
        } else {
          existingAbsentRow = existingAtt[0];
        }
      }

      var timingEval = evalAttendanceTimingGS(attTime, attSchedTime, attGrace);
      var finalAttStatus = existingAbsentRow && timingEval.status !== "late" ? "late" : timingEval.status;
      var statusLabelAr = getAttendanceStatusLabelArGS(finalAttStatus, timingEval.minutesDelta);

      var attLoc = String(data.location || "").trim();
      if (!attLoc || attLoc === "غير متاح") {
        attLoc = reverseGeocodeLocGS(data.lat, data.lng);
      }
      var attSheet = getAttendanceSheetGS(ss);
      var rowPayloadAtt = [
        attDate,
        attTime,
        attSid,
        attSname || ("طالب #" + attSid),
        attSession,
        attDayType,
        attLoc,
        attDevId,
        attCreated,
        finalAttStatus,
        timingEval.minutesDelta,
        timingEval.scheduledTime || "",
        attProgId,
        attClsId
      ];
      if (existingAbsentRow && existingAbsentRow.rowNumber >= 2) {
        attSheet.getRange(existingAbsentRow.rowNumber, 1, 1, 14).setValues([rowPayloadAtt]);
      } else {
        attSheet.appendRow(rowPayloadAtt);
      }

      var savedRec = {
        date: attDate,
        time: attTime,
        studentId: attSid,
        studentName: attSname || ("طالب #" + attSid),
        sessionTitle: attSession,
        dayType: attDayType,
        location: attLoc,
        deviceId: attDevId,
        createdAt: attCreated,
        status: finalAttStatus,
        minutesDelta: timingEval.minutesDelta,
        scheduledTime: timingEval.scheduledTime || undefined,
        programId: attProgId,
        classroomId: attClsId || undefined,
        syncedToSheets: true
      };

      var tgCfgAtt = readTelegramConfigGS(ss);
      if (tgCfgAtt.enabled && tgCfgAtt.botToken) {
        if (tgCfgAtt.notifyAdminOnHomework && tgCfgAtt.adminChatId) {
          var admAttObj = renderTelegramTemplateGS(ss, tgCfgAtt, "admin_attendance_checkin", {
            studentName: savedRec.studentName,
            studentId: savedRec.studentId,
            statusLabel: statusLabelAr,
            date: attDate,
            time: attTime,
            scheduledTime: timingEval.scheduledTime || "غير محدد",
            sessionTitle: attSession,
            location: (attLoc && attLoc !== "غير متاح") ? attLoc : "غير محدد"
          });
          if (admAttObj.enabled) {
            sendTelegramBotMessageGS(ss, tgCfgAtt.adminChatId, admAttObj.text, "");
          }
        }
        var stuChatAtt = findStudentTelegramChatIdGS(ss, savedRec.studentId, savedRec.studentName);
        if (stuChatAtt) {
          var stuTplKey = finalAttStatus === "early"
            ? "student_attendance_early"
            : finalAttStatus === "late"
            ? "student_attendance_late"
            : "student_attendance_ontime";
          var stuAttObj = renderTelegramTemplateGS(ss, tgCfgAtt, stuTplKey, {
            studentName: savedRec.studentName,
            studentId: savedRec.studentId,
            sessionTitle: attSession,
            time: attTime,
            scheduledTime: timingEval.scheduledTime || attTime,
            minutesDelta: Math.abs(timingEval.minutesDelta || 0)
          });
          if (stuAttObj.enabled) {
            sendTelegramBotMessageGS(ss, stuChatAtt, stuAttObj.text, "");
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        attendanceHandled: true,
        alreadyCheckedIn: false,
        record: savedRec,
        message: "تم تأكيد حضورك في حصة اليوم (" + statusLabelAr + ") بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_attendance_records") {
      var attListPost = readAttendanceRecordsGS(ss, data.studentId || "", data.date || "");
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        attendanceHandled: true,
        records: attListPost
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_attendance_record") {
      var delAttSheet = getAttendanceSheetGS(ss);
      var delRows = delAttSheet.getDataRange().getValues();
      var targetDelDate = formatSheetDateISO(data.date || "");
      var targetDelId = normRegDigitsGS(data.studentId || "");
      var deletedAny = false;
      for (var dIdx = delRows.length - 1; dIdx >= 1; dIdx--) {
        var rowDate = formatSheetDateISO(delRows[dIdx][0]);
        var rowId = normRegDigitsGS(delRows[dIdx][2]);
        if (rowDate === targetDelDate && rowId === targetDelId) {
          delAttSheet.deleteRow(dIdx + 1);
          deletedAny = true;
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: deletedAny,
        attendanceHandled: true,
        message: deletedAny ? "تم حذف سجل الحضور من ورقة سجل_الحضور بنجاح." : "لم يتم العثور على سجل الحضور المطلوب."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (S-3) تشغيل فحص تذكيرات الحصص وتسجيل الغياب التلقائي فوراً من لوحة التحكم
    if (data.action === "run_attendance_scheduler_now") {
      var schedRunRes = runAttendanceSchedulerGS(ss, {
        date: data.date || "",
        time: data.time || "",
        timezone: data.timezone || ""
      });
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        schedulerHandled: true,
        remindersSent: schedRunRes.remindersSent,
        absencesMarked: schedRunRes.absencesMarked,
        adminSummariesSent: schedRunRes.adminSummariesSent,
        details: schedRunRes.details,
        message: "تم تنفيذ فحص الحصص الآن: تذكيرات مرسلة (" + schedRunRes.remindersSent + ") · حالات غياب مسجلة (" + schedRunRes.absencesMarked + ")."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (E-0) فحص شامل لصلاحيات وحصة البريد الإلكتروني في Apps Script
    if (data.action === "diagnose_email_status") {
      return ContentService.createTextOutput(JSON.stringify(diagnoseEmailStatusGS()))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (E-0-B) إرسال تقرير التقييم (PDF) أو الشهادة (PDF) أو كليهما معاً عبر البريد الإلكتروني + إشعار تيليغرام اختياري
    if (data.action === "send_pdf_document_email") {
      var toAddrPdf = String(data.toEmail || "").trim();
      var subjPdf = String(data.subject || "مستند تعليمي (PDF)").trim();
      var bodyHtmlPdf = String(data.bodyHtml || "").trim();
      var bodyTextPdf = String(data.bodyText || "").trim();
      var pdfHtmlSrc = String(data.pdfHtml || "").trim();
      var fileNamePdf = String(data.fileName || "document")
        .replace(/[\\\\/?%*:|"<>]/g, "_")
        .replace(new RegExp("\\\\.pdf$", "i"), "")
        .trim() || "document";
      var rawAttachments = Array.isArray(data.pdfAttachments) ? data.pdfAttachments : [];
      var attachPdfFlag = data.attachPdf !== false;
      var portalTitlePdf = String(data.academyName || "المنصة التعليمية").trim();
      if (!toAddrPdf || toAddrPdf.indexOf("@") === -1) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          emailHandled: true,
          error: "البريد الإلكتروني غير صالح."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      try {
        var safeTextHtml = (bodyTextPdf || subjPdf)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\\n/g, "<br/>");
        var emailDirPdf = (data.docLang === "th" || data.docLang === "en") ? "ltr" : "rtl";
        var optsPdf = {
          to: toAddrPdf,
          name: portalTitlePdf,
          subject: subjPdf,
          body: bodyTextPdf || subjPdf,
          htmlBody: bodyHtmlPdf || ('<div dir="' + emailDirPdf + '" style="font-family:Tahoma,Arial,sans-serif;padding:20px;background:#f8fafc;color:#0f172a;"><div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;padding:20px;"><p style="margin:0;line-height:1.8;font-size:14px;">' + safeTextHtml + '</p></div></div>')
        };
        var pdfAttachedCount = 0;
        var pdfConvErr = "";
        var attList = [];
        var tgAttList = [];
        var pdfImgCacheMail = {};
        if (attachPdfFlag || data.attachPdfInTelegram) {
          var itemsToConvert = [];
          if (rawAttachments.length > 0) {
            for (var ai = 0; ai < rawAttachments.length; ai++) {
              var aItem = rawAttachments[ai];
              if (aItem && aItem.pdfHtml) {
                var cleanAttName = String(aItem.fileName || ("document_" + (ai + 1)))
                  .replace(/[\\\\/?%*:|"<>]/g, "_")
                  .replace(new RegExp("\\\\.pdf$", "i"), "")
                  .trim() || ("document_" + (ai + 1));
                itemsToConvert.push({
                  html: String(aItem.pdfHtml),
                  name: cleanAttName,
                  tgName: buildTelegramPdfFileNameGS(aItem, data.studentName || "", data.studentId || "", cleanAttName, ai)
                });
              }
            }
          } else if (pdfHtmlSrc) {
            itemsToConvert.push({
              html: pdfHtmlSrc,
              name: fileNamePdf,
              tgName: buildTelegramPdfFileNameGS({ docKind: "" }, data.studentName || "", data.studentId || "", fileNamePdf, 0)
            });
          }
          for (var ci = 0; ci < itemsToConvert.length; ci++) {
            try {
              var cEntry = itemsToConvert[ci];
              var preparedMailHtml = inlinePdfImagesGS(cEntry.html, pdfImgCacheMail);
              var htmlBlob = Utilities.newBlob(preparedMailHtml, "text/html", cEntry.name + ".html");
              var pdfBlob = htmlBlob.getAs("application/pdf");
              pdfBlob.setName(cEntry.name + ".pdf");
              if (attachPdfFlag) {
                attList.push(pdfBlob);
                pdfAttachedCount++;
              }
              if (data.attachPdfInTelegram) {
                var tgBlobCopy = pdfBlob.copyBlob();
                tgBlobCopy.setName(cEntry.tgName);
                tgAttList.push(tgBlobCopy);
              }
            } catch (convErr) {
              pdfConvErr += (pdfConvErr ? " | " : "") + String(convErr && convErr.message ? convErr.message : convErr);
            }
          }
          if (attachPdfFlag && attList.length > 0) {
            optsPdf.attachments = attList;
          }
        }
        MailApp.sendEmail(optsPdf);

        var tgSentOk = false;
        var tgLinked = false;
        var tgNoticeErr = "";
        var tgPdfDocsSent = 0;
        if (data.sendTelegram) {
          try {
            var tgCfgMail = readTelegramConfigGS(ss);
            var tgMsgForEmail = String(data.telegramText || "").trim();
            if (data.useBotTemplate || !tgMsgForEmail) {
              var renderedEmailTg = renderTelegramTemplateGS(ss, tgCfgMail, "student_pdf_issued", data.tgVars || {}, true, data.docLang || "");
              if (renderedEmailTg && renderedEmailTg.text) {
                tgMsgForEmail = renderedEmailTg.text;
              }
            }
            if (tgMsgForEmail) {
              var tgChat = findStudentTelegramChatIdGS(ss, data.studentId || "", data.studentName || "");
              if (tgChat) {
                tgLinked = true;
                if (data.attachPdfInTelegram && tgAttList.length > 0) {
                  for (var tdi = 0; tdi < tgAttList.length; tdi++) {
                    var docResMail = sendTelegramBotDocumentGS(ss, tgChat, tgAttList[tdi], tdi === 0 ? tgMsgForEmail : "");
                    if (docResMail && docResMail.ok) {
                      tgPdfDocsSent++;
                      tgSentOk = true;
                    } else if (docResMail && docResMail.error) {
                      tgNoticeErr = String(docResMail.error);
                    }
                  }
                }
                if (!tgSentOk) {
                  var tgSendRes = sendTelegramBotMessageGS(ss, tgChat, tgMsgForEmail);
                  tgSentOk = Boolean(tgSendRes && tgSendRes.ok);
                  if (!tgSentOk && tgSendRes && tgSendRes.error) {
                    tgNoticeErr = String(tgSendRes.error);
                  }
                }
              } else {
                tgNoticeErr = "حساب الطالب غير مربوط ببوت تيليغرام";
              }
            }
          } catch (tgEx) {
            tgNoticeErr = String(tgEx && tgEx.message ? tgEx.message : tgEx);
          }
        }

        var remQuotaPdf = -1;
        try { remQuotaPdf = MailApp.getRemainingDailyQuota(); } catch (qErr) {}
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          emailHandled: true,
          pdfAttached: pdfAttachedCount > 0,
          pdfAttachedCount: pdfAttachedCount,
          pdfConvertError: pdfConvErr,
          telegramSent: tgSentOk,
          telegramLinked: tgLinked,
          telegramPdfCount: tgPdfDocsSent,
          telegramError: tgNoticeErr,
          remainingQuota: remQuotaPdf
        })).setMimeType(ContentService.MimeType.JSON);
      } catch (sendPdfErr) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          emailHandled: true,
          error: String(sendPdfErr && sendPdfErr.message ? sendPdfErr.message : sendPdfErr)
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    // (E-0-C) إرسال إشعار تيليغرام للطالب عند إصدار الشهادة أو التقرير (يدعم قالب البوت + إرسال ملفات PDF مباشرة)
    if (data.action === "send_student_pdf_telegram") {
      var tgStuId = String(data.studentId || "").trim();
      var tgStuName = String(data.studentName || "").trim();
      var tgCfgDirect = readTelegramConfigGS(ss);
      if (!tgCfgDirect.botToken) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          telegramHandled: true,
          error: "لم يتم ضبط Bot Token في تبويب بوت تيليغرام والإشعارات."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var tgMsgText = String(data.telegramText || "").trim();
      if (data.useBotTemplate || !tgMsgText) {
        var tplObjDirect = renderTelegramTemplateGS(ss, tgCfgDirect, "student_pdf_issued", data.tgVars || {}, true, data.docLang || "");
        if (tplObjDirect && tplObjDirect.enabled === false && !tgMsgText) {
          return ContentService.createTextOutput(JSON.stringify({
            success: false,
            telegramHandled: true,
            error: "قالب إشعار إصدار الشهادة/التقييم معطّل في إعدادات بوت تيليغرام."
          })).setMimeType(ContentService.MimeType.JSON);
        }
        if (tplObjDirect && tplObjDirect.text) {
          tgMsgText = tplObjDirect.text;
        }
      }
      if (!tgMsgText) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          telegramHandled: true,
          error: "نص رسالة تيليغرام فارغ."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var targetChat = findStudentTelegramChatIdGS(ss, tgStuId, tgStuName);
      if (!targetChat) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          telegramHandled: true,
          telegramLinked: false,
          error: "حساب الطالب غير مربوط ببوت تيليغرام"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var tgAttachmentsSent = 0;
      var tgDirectOk = false;
      var tgDirectErr = "";
      var tgRawPdfList = Array.isArray(data.pdfAttachments) ? data.pdfAttachments : [];
      var pdfImgCacheTg = {};
      if (data.attachPdfInTelegram && tgRawPdfList.length > 0) {
        for (var tpi = 0; tpi < tgRawPdfList.length; tpi++) {
          var tpItem = tgRawPdfList[tpi];
          if (tpItem && tpItem.pdfHtml) {
            try {
              var tpCleanName = String(tpItem.fileName || ("document_" + (tpi + 1)))
                .replace(/[\\\\/?%*:|"<>]/g, "_")
                .replace(new RegExp("\\\\.pdf$", "i"), "")
                .trim() || ("document_" + (tpi + 1));
              var tpPreparedHtml = inlinePdfImagesGS(String(tpItem.pdfHtml), pdfImgCacheTg);
              var tpHtmlBlob = Utilities.newBlob(tpPreparedHtml, "text/html", tpCleanName + ".html");
              var tpPdfBlob = tpHtmlBlob.getAs("application/pdf");
              var tpTgFileName = buildTelegramPdfFileNameGS(tpItem, tgStuName, tgStuId, tpCleanName, tpi);
              tpPdfBlob.setName(tpTgFileName);
              var tpSendRes = sendTelegramBotDocumentGS(ss, targetChat, tpPdfBlob, tpi === 0 ? tgMsgText : "");
              if (tpSendRes && tpSendRes.ok) {
                tgAttachmentsSent++;
                tgDirectOk = true;
              } else if (tpSendRes && tpSendRes.error) {
                tgDirectErr = String(tpSendRes.error);
              }
            } catch (tpErr) {
              tgDirectErr = String(tpErr && tpErr.message ? tpErr.message : tpErr);
            }
          }
        }
      }
      if (!tgDirectOk) {
        var tgDirectRes = sendTelegramBotMessageGS(ss, targetChat, tgMsgText);
        tgDirectOk = Boolean(tgDirectRes && tgDirectRes.ok);
        if (!tgDirectOk && tgDirectRes && tgDirectRes.error) {
          tgDirectErr = String(tgDirectRes.error);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: tgDirectOk,
        telegramHandled: true,
        telegramLinked: true,
        telegramPdfCount: tgAttachmentsSent,
        error: tgDirectOk ? "" : tgDirectErr
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (E-0-D) تحويل ملفات HTML لملفات PDF حقيقية مستقلة لكل طالب لتجميعها في ملف مضغوط ZIP
    if (data.action === "export_student_pdf_files") {
      var rawFilesExp = Array.isArray(data.files) ? data.files : [];
      var outFilesExp = [];
      var expErr = "";
      var pdfImgCacheExp = {};
      for (var efi = 0; efi < rawFilesExp.length; efi++) {
        var efItem = rawFilesExp[efi];
        if (!efItem || !efItem.pdfHtml) continue;
        try {
          var efCleanName = String(efItem.fileName || ("document_" + (efi + 1)))
            .replace(/[\\\\/?%*:|"<>]/g, "_")
            .replace(new RegExp("\\\\.pdf$", "i"), "")
            .trim() || ("document_" + (efi + 1));
          var efPreparedHtml = inlinePdfImagesGS(String(efItem.pdfHtml), pdfImgCacheExp);
          var efHtmlBlob = Utilities.newBlob(efPreparedHtml, "text/html", efCleanName + ".html");
          var efPdfBlob = efHtmlBlob.getAs("application/pdf");
          outFilesExp.push({
            fileName: efCleanName + ".pdf",
            base64: Utilities.base64Encode(efPdfBlob.getBytes())
          });
        } catch (efConvErr) {
          expErr += (expErr ? " | " : "") + String(efConvErr && efConvErr.message ? efConvErr.message : efConvErr);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: outFilesExp.length > 0 && !expErr,
        pdfHandled: true,
        files: outFilesExp,
        error: expErr
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (E-1) اختبار وتشخيص إرسال البريد الإلكتروني (MailApp) من لوحة الإدارة
    if (data.action === "test_welcome_email") {
      var toEmailTest = String(data.toEmail || "").trim();
      var portalTitleTest = String(data.academyName || "المنصة التعليمية").trim();
      var replyToTest = String(data.replyToEmail || data.adminNotificationEmail || "").trim();
      var diagTest = diagnoseEmailStatusGS();
      if (!toEmailTest || toEmailTest.indexOf("@") === -1) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          emailTestHandled: true,
          diagnosisCode: "RECIPIENT_INVALID",
          remainingQuota: diagTest.remainingQuota,
          effectiveUserEmail: diagTest.effectiveUserEmail,
          error: "يرجى إدخال بريد إلكتروني صحيح للاختبار."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (!diagTest.mailAuthorized) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          emailTestHandled: true,
          diagnosisCode: "AUTH_REQUIRED",
          remainingQuota: 0,
          effectiveUserEmail: diagTest.effectiveUserEmail,
          rawError: diagTest.rawError,
          error: "صلاحية إرسال البريد (script.send_mail) غير مفوّضة بعد في Google Apps Script. الخطأ الخام: " + diagTest.rawError
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (diagTest.remainingQuota <= 0) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          emailTestHandled: true,
          diagnosisCode: "QUOTA_ZERO",
          remainingQuota: 0,
          effectiveUserEmail: diagTest.effectiveUserEmail,
          rawError: "Daily MailApp quota is 0",
          error: "الحصة اليومية لإرسال البريد تساوي 0 رسالة لحساب المالك (" + (diagTest.effectiveUserEmail || "غير معروف") + "). جرب لاحقاً أو تحقق من قيود حساب Google."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      try {
        var quotaBefore = MailApp.getRemainingDailyQuota();
        var mailOptsTest = {
          to: toEmailTest,
          name: portalTitleTest,
          subject: portalTitleTest + " — رسالة اختبار وتشخيص البريد الإلكتروني",
          body: "مرحباً! هذه رسالة اختبار من منصة " + portalTitleTest + " لتأكيد أن إرسال البريد الترحيبي وإشعارات التسجيل يعمل بنجاح.\\nالحصة المتبقية اليوم قبل الإرسال: " + quotaBefore,
          htmlBody: '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;padding:20px;background:#f8fafc;"><div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:16px;padding:20px;"><h2 style="margin:0 0 8px;color:#065f46;">تم نجاح اختبار البريد الإلكتروني ✓</h2><p style="margin:0 0 10px;color:#334155;font-size:14px;">نظام MailApp في Google Apps Script مفوّض ويعمل بنجاح في <strong>' + portalTitleTest + '</strong>.</p><p style="margin:0;color:#64748b;font-size:12px;">الحصة اليومية المتبقية: ' + Math.max(0, quotaBefore - 1) + ' رسالة</p></div></div>'
        };
        if (replyToTest && replyToTest.indexOf("@") !== -1) {
          mailOptsTest.replyTo = replyToTest;
        }
        MailApp.sendEmail(mailOptsTest);
        var quotaAfter = MailApp.getRemainingDailyQuota();
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          emailTestHandled: true,
          diagnosisCode: "SUCCESS",
          quotaBefore: quotaBefore,
          remainingQuota: quotaAfter,
          effectiveUserEmail: diagTest.effectiveUserEmail,
          activeUserEmail: diagTest.activeUserEmail,
          message: "تم إرسال الرسالة الاختبارية بنجاح إلى (" + toEmailTest + "). المتبقي من رصيدك اليومي: " + quotaAfter + " رسالة."
        })).setMimeType(ContentService.MimeType.JSON);
      } catch (eTestErr) {
        var eMsg = String(eTestErr && eTestErr.message ? eTestErr.message : eTestErr || "خطأ غير معروف");
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          emailTestHandled: true,
          diagnosisCode: eMsg.indexOf("send_mail") !== -1 ? "AUTH_REQUIRED" : "SEND_ERROR",
          quotaBefore: diagTest.remainingQuota,
          effectiveUserEmail: diagTest.effectiveUserEmail,
          rawError: eMsg,
          error: "فشل إرسال البريد: " + eMsg
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    // (E-2) إرسال رسالة بريد إلكتروني مخصصة (فردي أو جماعي) من قسم البريد الإلكتروني
    if (data.action === "send_custom_email") {
      var recipientsRaw = Array.isArray(data.recipients) ? data.recipients : [];
      var subjectCustom = String(data.subject || "").trim();
      var bodyCustom = String(data.body || "").trim();
      var senderNameCustom = String(data.senderName || data.academyName || "المنصة التعليمية").trim();
      var replyToCustom = String(data.replyToEmail || "").trim();
      var diagCustom = diagnoseEmailStatusGS();

      if (!diagCustom.mailAuthorized) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          customEmailHandled: true,
          diagnosisCode: "AUTH_REQUIRED",
          rawError: diagCustom.rawError,
          error: "صلاحية إرسال البريد غير مفوّضة بعد في Google Apps Script. يرجى تشغيل دالة authorizePermissions أو authorizeAndTestEmailGS."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (!subjectCustom || !bodyCustom || recipientsRaw.length === 0) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          customEmailHandled: true,
          error: "يرجى تحديد مستلم واحد على الأقل وإدخال الموضوع ونص الرسالة."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var escHtmlC = function(txt) {
        return String(txt || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      };

      var subjectMapC = (data.subjectMap && typeof data.subjectMap === "object") ? data.subjectMap : {};
      var bodyMapC = (data.bodyMap && typeof data.bodyMap === "object") ? data.bodyMap : {};
      var useRecipientLangC = Boolean(data.useRecipientLang);

      var sentCountC = 0;
      var failedListC = [];
      for (var riC = 0; riC < recipientsRaw.length; riC++) {
        var rItemC = recipientsRaw[riC];
        var rEmailC = typeof rItemC === "string" ? rItemC.trim() : String((rItemC && rItemC.email) || "").trim();
        var rNameC = typeof rItemC === "object" && rItemC && rItemC.name ? String(rItemC.name).trim() : "";
        var rIdC = typeof rItemC === "object" && rItemC && rItemC.registrationId ? String(rItemC.registrationId).trim() : "";
        var rLangC = (typeof rItemC === "object" && rItemC && rItemC.preferredLang) ? normPreferredLangGS(rItemC.preferredLang) : (rIdC ? getStudentPreferredLangGS(ss, rIdC, rNameC) : "ar");
        if (!rEmailC || rEmailC.indexOf("@") === -1) continue;

        var rawSubjHere = subjectCustom;
        var rawBodyHere = bodyCustom;
        var activeDirC = "rtl";
        if (useRecipientLangC && rLangC !== "ar") {
          if (subjectMapC[rLangC] && String(subjectMapC[rLangC]).trim()) rawSubjHere = String(subjectMapC[rLangC]).trim();
          if (bodyMapC[rLangC] && String(bodyMapC[rLangC]).trim()) rawBodyHere = String(bodyMapC[rLangC]).trim();
          activeDirC = "ltr";
        } else if (data.forceLang === "th" || data.forceLang === "en") {
          activeDirC = "ltr";
        }
        var fallbackStudentLabel = activeDirC === "ltr" ? (rLangC === "th" ? "ผู้เรียน" : "Student") : "مشتركنا الكريم";

        var personalizedBody = rawBodyHere
          .split("{name}").join(rNameC || fallbackStudentLabel)
          .split("{id}").join(rIdC || "");
        var personalizedSubject = rawSubjHere
          .split("{name}").join(rNameC || fallbackStudentLabel)
          .split("{id}").join(rIdC || "");

        var htmlMsgC = '<div dir="' + activeDirC + '" style="font-family:Tahoma,Arial,sans-serif;background:#f8fafc;padding:20px;color:#0f172a;">'
          + '<div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">'
          + '<div style="background:#0f172a;color:#ffffff;padding:18px 22px;"><h2 style="margin:0;font-size:17px;">' + escHtmlC(senderNameCustom) + '</h2></div>'
          + '<div style="padding:22px;font-size:14px;line-height:1.8;white-space:pre-line;">' + escHtmlC(personalizedBody) + '</div>'
          + '</div></div>';
        try {
          var cMailOpts = {
            to: rEmailC,
            name: senderNameCustom,
            subject: personalizedSubject,
            body: personalizedBody,
            htmlBody: htmlMsgC
          };
          if (replyToCustom && replyToCustom.indexOf("@") !== -1) {
            cMailOpts.replyTo = replyToCustom;
          }
          MailApp.sendEmail(cMailOpts);
          sentCountC++;
        } catch (cErr) {
          failedListC.push({ email: rEmailC, error: String(cErr && cErr.message ? cErr.message : cErr) });
        }
      }

      var remainingAfterC = 0;
      try { remainingAfterC = MailApp.getRemainingDailyQuota(); } catch (e) {}

      return ContentService.createTextOutput(JSON.stringify({
        success: sentCountC > 0,
        customEmailHandled: true,
        sentCount: sentCountC,
        failedCount: failedListC.length,
        failedList: failedListC,
        remainingQuota: remainingAfterC,
        message: "تم إرسال " + sentCountC + " رسالة بريد بنجاح" + (failedListC.length > 0 ? (" (تعذر إرسال " + failedListC.length + ")") : "") + "."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (-1) تهيئة ورقة "الرئيسية"
    if (data.action === "init_home_sheet") {
      getHomeSheet(ss);
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: "تم تهيئة ورقة الرئيسية بنجاح" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (-1-أ) جلب وحفظ إحصائيات مراقب الذكاء الاصطناعي (AI Usage) في الرئيسية A30:B34
    if (data.action === "get_ai_usage_monitor") {
      return ContentService.createTextOutput(JSON.stringify(getAiUsageMonitorFromHomeGS(ss)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_ai_usage_monitor") {
      return ContentService.createTextOutput(JSON.stringify(saveAiUsageMonitorToHomeGS(ss, data)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (-1-أ2) مزامنة وقراءة حضور البث المباشر في ورقة "حضور البث المباشر"
    if (data.action === "get_live_broadcast_attendance") {
      return ContentService.createTextOutput(JSON.stringify(readLiveBroadcastAttendanceGS(ss, {
        studentId: data.studentId || "",
        studentName: data.studentName || "",
        dateStr: data.dateStr || "",
        programName: data.programName || ""
      }))).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_live_broadcast_settings") {
      var savedLiveCfg = saveLiveBroadcastSettingsGS({
        liveTeachWebAppUrl: data.liveTeachWebAppUrl || ""
      });
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        liveBroadcastHandled: true,
        settings: savedLiveCfg,
        message: "تم حفظ رابط Live-teach في إعدادات spoke-2 بنجاح."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "sync_live_broadcast_attendance") {
      return ContentService.createTextOutput(JSON.stringify(syncLiveBroadcastAttendanceGS(ss, data)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (-1-ب) جلب وحفظ كتل محتوى الصفحة الرئيسية الديناميكي في ورقة "محتوى_الرئيسية"
    if (data.action === "get_home_content") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        homeContentHandled: true,
        blocks: readHomeContentBlocksGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_home_content") {
      var hcBlocks = Array.isArray(data.blocks) ? data.blocks : [];
      writeHomeContentBlocksGS(ss, hcBlocks);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        homeContentSaved: true,
        blocks: readHomeContentBlocksGS(ss),
        message: "تم حفظ ومزامنة محتوى الصفحة الرئيسية في ورقة محتوى_الرئيسية بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (-1-ج) جلب وحفظ إعدادات تقارير PDF والشهادات في ورقة "إعدادات_PDF"
    if (data.action === "get_pdf_settings") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        pdfSettingsHandled: true,
        settings: readPdfSettingsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_pdf_settings") {
      writePdfSettingsGS(ss, data.settings || {});
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        pdfSettingsSaved: true,
        settings: readPdfSettingsGS(ss),
        message: "تم حفظ ومزامنة إعدادات تقارير PDF والشهادات في ورقة إعدادات_PDF بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (-1-ج) نقاط نهاية البوابة العامة ونظام التسجيل ذي المرحلتين (معزولة تماماً)
    if (data.action === "get_portal_data") {
      var pDataPost = readPortalDataGS(ss);
      var tgInfoPost = readTelegramConfigGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        portalSchemaVersion: 2,
        portalData: pDataPost,
        botUsername: tgInfoPost.botUsername || ""
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_portal_data") {
      writePortalDataGS(ss, data.portalData || {});
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        portalSchemaVersion: 2,
        portalData: readPortalDataGS(ss),
        message: "تم حفظ ومزامنة محتوى البوابة العامة في ورقة محتوى_البوابة_العامة بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_registration_questions") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        questions: readRegistrationQuestionsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_registration_questions") {
      writeRegistrationQuestionsGS(ss, data.questions || []);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        questions: readRegistrationQuestionsGS(ss),
        message: "تم حفظ ومزامنة أسئلة التسجيل في ورقة أسئلة_التسجيل بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "upload_portal_file" && data.base64Data) {
      var pFileUrl = uploadVideoBase64ToDriveGS(
        data.base64Data,
        String(data.fileName || ("reg_attachment_" + new Date().getTime())),
        String(data.mimeType || "image/jpeg"),
        String(data.folderId || "1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA"),
        String(data.subFolderName || ""),
        Boolean(data.keepExactName)
      );
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        url: pFileUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "submit_portal_registration") {
      if (data.appBaseUrl) saveAppBaseUrlGS(data.appBaseUrl);
      var regStudentName = String(data.studentName || "").trim();
      if (!regStudentName) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          portalHandled: true,
          error: "يرجى إدخال الاسم الكامل في استمارة التسجيل."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var regEmail = String(data.email || "").trim();
      var regPhone = String(data.phone || "").trim();
      var regTgUser = String(data.telegramUsername || "").trim();
      var regDeviceId = String(data.deviceId || "").trim();
      var ansMap = (data.answers && typeof data.answers === "object") ? data.answers : {};
      var attList = Array.isArray(data.attachments) ? data.attachments : [];

      var normPhoneSimGS = function(rawVal) {
        var digits = normRegDigitsGS(rawVal).replace(/[^0-9]/g, "");
        if (digits.length < 7) return "";
        if (digits.indexOf("66") === 0 && digits.length >= 10 && digits.length <= 12) {
          return "0" + digits.slice(2);
        }
        if (digits.indexOf("0066") === 0 && digits.length >= 12) {
          return "0" + digits.slice(4);
        }
        return digits;
      };
      var normSocialSimGS = function(rawVal) {
        var raw = String(rawVal || "").trim().toLowerCase();
        if (!raw || raw === "لا يوجد" || raw === "لايوجد" || raw === "none" || raw === "ไม่มี") return "";
        var s = raw
          .replace(new RegExp("^(line|fb|facebook|ig|instagram|tg|telegram|wa|whatsapp|x|twitter)\\\\s*:\\\\s*", "i"), "")
          .replace(new RegExp("^https?://(www\\\\.|m\\\\.)?(t\\\\.me|telegram\\\\.me|line\\\\.me/ti/p/~?|line\\\\.me|wa\\\\.me|fb\\\\.com|facebook\\\\.com|instagram\\\\.com|instagr\\\\.am|x\\\\.com|twitter\\\\.com)/?", "i"), "")
          .replace(/^@+/, "")
          .replace(new RegExp("[?#].*$"), "")
          .replace(new RegExp("/+$"), "")
          .trim();
        return (s.length >= 3 && s !== "لا يوجد" && s !== "none") ? s : "";
      };
      var normNameSimGS = function(rawVal) {
        return String(rawVal || "")
          .replace(/[\\u064B-\\u065F\\u0670\\u0640]/g, "")
          .replace(/[أإآٱ]/g, "ا")
          .replace(/ى/g, "ي")
          .replace(/ة/g, "ه")
          .replace(/\\s+/g, " ")
          .trim()
          .toLowerCase();
      };

      // فحص قائمة المنع الصامتة قبل إنشاء رقم تسجيل أو كتابة أي صف في الأوراق
      var curPhoneNorm = normPhoneSimGS(regPhone);
      var curEmailNorm = String(regEmail || "").trim().toLowerCase();
      var curTgNorm = normSocialSimGS(regTgUser);
      try {
        var pDataSec = readPortalDataGS(ss);
        var settingsSec = (pDataSec && pDataSec.settings) ? pDataSec.settings : {};
        var bDevices = Array.isArray(settingsSec.blockedDevices) ? settingsSec.blockedDevices : [];
        var bContacts = Array.isArray(settingsSec.blockedContacts) ? settingsSec.blockedContacts : [];
        var isBlockedReg = false;
        if (regDeviceId) {
          var regDevLow = regDeviceId.toLowerCase();
          for (var bdIdx = 0; bdIdx < bDevices.length; bdIdx++) {
            if (String(bDevices[bdIdx] || "").trim().toLowerCase() === regDevLow) {
              isBlockedReg = true;
              break;
            }
          }
        }
        if (!isBlockedReg && bContacts.length > 0) {
          var ansVals = [];
          var ansKeysSec = Object.keys(ansMap);
          for (var akSec = 0; akSec < ansKeysSec.length; akSec++) {
            var vSec = String(ansMap[ansKeysSec[akSec]] || "").trim();
            if (vSec) ansVals.push(vSec);
          }
          for (var bcIdx = 0; bcIdx < bContacts.length; bcIdx++) {
            var bc = bContacts[bcIdx];
            if (!bc || !bc.value) continue;
            var bcVal = String(bc.value || "").trim().toLowerCase();
            if (bc.type === "phone") {
              var bcPhone = normPhoneSimGS(bcVal);
              if (bcPhone && curPhoneNorm === bcPhone) { isBlockedReg = true; break; }
              for (var av1 = 0; av1 < ansVals.length; av1++) {
                if (bcPhone && normPhoneSimGS(ansVals[av1]) === bcPhone) { isBlockedReg = true; break; }
              }
            } else if (bc.type === "email") {
              if (curEmailNorm && curEmailNorm === bcVal) { isBlockedReg = true; break; }
              for (var av2 = 0; av2 < ansVals.length; av2++) {
                if (ansVals[av2].toLowerCase() === bcVal) { isBlockedReg = true; break; }
              }
            } else if (bc.type === "social") {
              var bcSoc = normSocialSimGS(bcVal);
              if (bcSoc && curTgNorm === bcSoc) { isBlockedReg = true; break; }
              for (var av3 = 0; av3 < ansVals.length; av3++) {
                if (bcSoc && normSocialSimGS(ansVals[av3]) === bcSoc) { isBlockedReg = true; break; }
              }
            }
            if (isBlockedReg) break;
          }
        }
        if (isBlockedReg) {
          try {
            var tgCfgSec = readTelegramConfigGS(ss);
            if (tgCfgSec.botToken && tgCfgSec.adminChatId) {
              sendTelegramBotMessageGS(
                ss,
                tgCfgSec.adminChatId,
                "⛔ <b>محاولة تسجيل محظورة</b> تم صدّها صامتاً قبل إنشاء رقم للمشترك.\\n• الاسم المدخل: " + regStudentName + (regPhone ? "\\n• الهاتف: " + regPhone : "") + (regDeviceId ? "\\n• الجهاز: <code>" + regDeviceId + "</code>" : ""),
                ""
              );
            }
          } catch (tgBlkErr) {}
          return ContentService.createTextOutput(JSON.stringify({
            success: false,
            portalHandled: true,
            blocked: true,
            errorCode: "REGISTRATION_BLOCKED",
            error: "BLOCKED"
          })).setMimeType(ContentService.MimeType.JSON);
        }
      } catch (secErr) {}

      var regSheetSub = getIDRegistrantsSheet(ss);
      var subSheet = getRegistrationSubmissionsSheetGS(ss);
      var newRegId = generateNextRegistrantIdGS(
        regSheetSub,
        ss,
        String(data.registrationIdMode || "random"),
        Number(data.registrationIdLength) || 7
      );
      var stage1ProgramId = String(data.stage1DefaultProgramId || "prog_default").trim() || "prog_default";
      var stage1ClassroomId = String(data.stage1DefaultClassroomId || "").trim();
      var stage1ProgramName = String(data.stage1ProgramName || "القسم الافتراضي (المرحلة التمهيدية)").trim();
      var stage1ClassroomName = String(data.stage1DefaultClassroomName || stage1ClassroomId || "").trim();
      var activeBaseUrlSub = String(data.appBaseUrl || getAppBaseUrlGS() || "").trim();
      var nowSub = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Bangkok", "yyyy/MM/dd HH:mm");

      var regLocDisplay = "";
      var hasGeoSub = data.lat !== undefined && data.lat !== null && data.lng !== undefined && data.lng !== null && String(data.lat) !== "" && String(data.lng) !== "" && !isNaN(Number(data.lat)) && !isNaN(Number(data.lng));
      if (hasGeoSub) {
        var rLatN = Number(data.lat);
        var rLngN = Number(data.lng);
        var geoLblSub = reverseGeocodeLocGS(rLatN, rLngN);
        var coordText = rLatN.toFixed(5) + ", " + rLngN.toFixed(5);
        regLocDisplay = (geoLblSub && geoLblSub !== "غير متاح" && geoLblSub.indexOf(rLatN.toFixed(4)) === -1)
          ? (geoLblSub + " (" + coordText + ")")
          : coordText;
      }

      // 1. إضافة المشترك فوراً في ورقة ID registrants بالمسميات المقروءة للبرنامج والفصل واللغة المفضلة
      var tgCfgSub = readTelegramConfigGS(ss);
      var cleanBotUser = String(tgCfgSub.botUsername || data.botUsername || "").replace(/^@/, "").trim();
      var regLang = normPreferredLangGS(data.preferredLang || data.lang || "ar");
      var initialDevicesList = regDeviceId
        ? [{ deviceId: regDeviceId, location: regLocDisplay || "تسجيل جديد", lastLogin: nowSub }]
        : [];
      regSheetSub.appendRow([newRegId, regStudentName, "مفعّل", 1, JSON.stringify(initialDevicesList), "مسموح", "", "", stage1ProgramName || stage1ProgramId, "", "", stage1ClassroomName, "", "", regEmail, regLang]);
      var createdRegRowNum = regSheetSub.getLastRow();
      var syncSubRes = syncRegistrantLinkAndQrCellsGS(regSheetSub, createdRegRowNum, newRegId, regStudentName, activeBaseUrlSub, cleanBotUser);
      var createdDirectUrl = String(syncSubRes.directLoginUrl || "").trim();
      var createdQrUrl = String(syncSubRes.qrImageUrl || "").trim();
      var tgDeepLink = String(syncSubRes.telegramDirectUrl || "").trim() || (cleanBotUser ? ("https://t.me/" + cleanBotUser + "?start=" + newRegId) : "");
      var createdTgQrUrl = String(syncSubRes.telegramQrImageUrl || "").trim() || (tgDeepLink ? buildQrImageUrlGS(tgDeepLink) : "");

      // 2. حفظ تفاصيل الطلب في ورقة طلبات_التسجيل مع حماية تنسيق النص لرقم الجوال حتى لا يختفي الصفر الأول
      var stage1StatusLabel = "المرحلة 1 - في القسم الافتراضي (" + stage1ProgramName + ")";
      subSheet.appendRow([
        nowSub,
        newRegId,
        regStudentName,
        stage1ProgramId,
        "stage1_default",
        stage1StatusLabel,
        regTgUser,
        regEmail,
        "",
        JSON.stringify(ansMap),
        JSON.stringify(attList),
        "",
        regDeviceId,
        regLocDisplay
      ]);
      try {
        var appendedSubRow = subSheet.getLastRow();
        subSheet.getRange(appendedSubRow, 2).setNumberFormat("@").setValue(String(newRegId));
        if (regPhone) {
          subSheet.getRange(appendedSubRow, 9).setNumberFormat("@").setValue(String(regPhone));
        }
      } catch (phoneFmtErr) {}

      // 3. فحص تشابه البيانات والجهاز والموقع مع مشتركين أو طلبات سابقة + إشعار الإدارة عبر تيليغرام
      var parseCoordsRegGS = function(locStr) {
        var m = String(locStr || "").match(new RegExp("(-?\\\\d+(?:\\\\.\\\\d+)?)\\\\s*,\\\\s*(-?\\\\d+(?:\\\\.\\\\d+)?)"));
        if (!m) return null;
        var a = Number(m[1]);
        var b = Number(m[2]);
        if (isNaN(a) || isNaN(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
        return { lat: a, lng: b };
      };
      var calcDistMetersRegGS = function(c1, c2) {
        var R = 6371000;
        var toRad = Math.PI / 180;
        var dLat = (c2.lat - c1.lat) * toRad;
        var dLng = (c2.lng - c1.lng) * toRad;
        var sa = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(c1.lat * toRad) * Math.cos(c2.lat * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return R * 2 * Math.atan2(Math.sqrt(sa), Math.sqrt(1 - sa));
      };
      var isLocMatchRegGS = function(locA, locB) {
        var a = String(locA || "").trim();
        var b = String(locB || "").trim();
        if (!a || !b || a === "غير متاح" || b === "غير متاح" || a === "تسجيل جديد" || b === "تسجيل جديد") return false;
        var ca = parseCoordsRegGS(a);
        var cb = parseCoordsRegGS(b);
        if (ca && cb) {
          return calcDistMetersRegGS(ca, cb) <= 150;
        }
        return a.toLowerCase() === b.toLowerCase() && a.length >= 4;
      };
      var simWarningLines = [];
      try {
        var curNameNorm = normNameSimGS(regStudentName);
        var curDevNorm = String(regDeviceId || "").trim().toLowerCase();
        var seenMatchIds = {};
        var prevSubs = readRegistrationSubmissionsGS(ss);
        for (var psIdx = 0; psIdx < prevSubs.length; psIdx++) {
          var ps = prevSubs[psIdx];
          if (!ps || String(ps.registrationId) === String(newRegId)) continue;
          var reasons = [];
          if (curDevNorm && String(ps.deviceId || "").trim().toLowerCase() === curDevNorm) reasons.push("نفس الجهاز");
          if (regLocDisplay && isLocMatchRegGS(regLocDisplay, ps.location)) reasons.push("نفس الموقع الجغرافي");
          if (curPhoneNorm && normPhoneSimGS(ps.phone) === curPhoneNorm) reasons.push("نفس الهاتف");
          if (curEmailNorm && String(ps.email || "").trim().toLowerCase() === curEmailNorm) reasons.push("نفس البريد");
          if (curTgNorm && normSocialSimGS(ps.telegramUsername) === curTgNorm) reasons.push("نفس تيليغرام");
          if (curNameNorm && curNameNorm.length >= 6 && normNameSimGS(ps.studentName) === curNameNorm) reasons.push("تشابه الاسم");
          if (reasons.length > 0 && !seenMatchIds[ps.registrationId]) {
            seenMatchIds[ps.registrationId] = true;
            simWarningLines.push("⚠️ تشابه بيانات مع: " + ps.studentName + " (ID: " + ps.registrationId + ") — " + reasons.join("، "));
            if (simWarningLines.length >= 3) break;
          }
        }
        if (simWarningLines.length < 3) {
          var prevRegs = readAllRegistrantsGS(regSheetSub);
          for (var prIdx = 0; prIdx < prevRegs.length; prIdx++) {
            var pr = prevRegs[prIdx];
            if (!pr || String(pr.id) === String(newRegId) || seenMatchIds[pr.id]) continue;
            var rReasons = [];
            var prDevs = Array.isArray(pr.devices) ? pr.devices : [];
            for (var pdIdx = 0; pdIdx < prDevs.length; pdIdx++) {
              var pDevObj = prDevs[pdIdx] || {};
              if (curDevNorm && String(pDevObj.deviceId || "").trim().toLowerCase() === curDevNorm && rReasons.indexOf("نفس الجهاز") === -1) {
                rReasons.push("نفس الجهاز");
              }
              if (regLocDisplay && isLocMatchRegGS(regLocDisplay, pDevObj.location) && rReasons.indexOf("نفس الموقع الجغرافي") === -1) {
                rReasons.push("نفس الموقع الجغرافي");
              }
            }
            if (curEmailNorm && String(pr.email || "").trim().toLowerCase() === curEmailNorm) rReasons.push("نفس البريد");
            if (curNameNorm && curNameNorm.length >= 6 && normNameSimGS(pr.name) === curNameNorm) rReasons.push("تشابه الاسم");
            if (rReasons.length > 0) {
              seenMatchIds[pr.id] = true;
              simWarningLines.push("⚠️ تشابه بيانات مع مسجّل: " + pr.name + " (ID: " + pr.id + ") — " + rReasons.join("، "));
              if (simWarningLines.length >= 3) break;
            }
          }
        }
      } catch (simErr) {}

      var tgAdminNotified = false;
      if (data.notifyAdminTelegram !== false && tgCfgSub.botToken && tgCfgSub.adminChatId) {
        var ansSummaryLines = [];
        for (var swIdx = 0; swIdx < simWarningLines.length; swIdx++) {
          ansSummaryLines.push(simWarningLines[swIdx]);
        }
        var ansKeys = Object.keys(ansMap);
        for (var ak = 0; ak < Math.min(ansKeys.length, 15); ak++) {
          var kLabel = ansKeys[ak];
          var kVal = String(ansMap[kLabel] || "").trim();
          if (kVal && kVal !== regStudentName && kVal !== regPhone && kVal !== regEmail && kVal !== regTgUser) {
            ansSummaryLines.push("• " + kLabel + ": " + kVal);
          }
        }
        if (attList.length > 0) {
          ansSummaryLines.push("المرفقات (" + attList.length + "):");
          for (var ai = 0; ai < attList.length; ai++) {
            if (attList[ai] && attList[ai].url) {
              ansSummaryLines.push("- " + (attList[ai].questionLabel || "مرفق") + ": " + attList[ai].url);
            }
          }
        }
        var regAdmObj = renderTelegramTemplateGS(ss, tgCfgSub, "admin_new_registration", {
          studentName: regStudentName,
          studentId: newRegId,
          programName: stage1ProgramName,
          phone: regPhone || "—",
          email: regEmail || "—",
          telegramUsername: regTgUser || "—",
          answersSummary: ansSummaryLines.join("\\n")
        });
        if (regAdmObj.enabled) {
          tgAdminNotified = Boolean(sendTelegramBotMessageGS(ss, tgCfgSub.adminChatId, regAdmObj.text, "").ok);
        }
      }

      // 4. إرسال نسخة بريد إلكتروني للإدارة (اختياري) + بريد ترحيبي HTML للمشترك مع روابط ورموز QR
      var portalTitleMail = String(data.academyName || "المنصة التعليمية").trim();
      var notifyEmailAddr = String(data.adminNotificationEmail || "").trim();
      var adminEmailSent = false;
      var adminEmailError = "";
      if (notifyEmailAddr && notifyEmailAddr.indexOf("@") !== -1) {
        try {
          var mailBody = "طلب تسجيل جديد في المنصة:\\n"
            + (simWarningLines.length > 0 ? simWarningLines.join("\\n") + "\\n\\n" : "")
            + "الاسم: " + regStudentName + "\\n"
            + "رقم التسجيل (ID): " + newRegId + "\\n"
            + "القسم الحالي: " + stage1ProgramName + "\\n"
            + "الهاتف: " + regPhone + "\\n"
            + "البريد: " + regEmail + "\\n"
            + "معرف تيليغرام: " + regTgUser + "\\n\\n"
            + "الإجابات:\\n" + JSON.stringify(ansMap, null, 2);
          var admMailOpts = {
            to: notifyEmailAddr,
            name: portalTitleMail,
            subject: "تسجيل مشترك جديد: " + regStudentName + " (ID: " + newRegId + ")",
            body: mailBody
          };
          if (regEmail && regEmail.indexOf("@") !== -1) {
            admMailOpts.replyTo = regEmail;
          }
          MailApp.sendEmail(admMailOpts);
          adminEmailSent = true;
        } catch (mailErr) {
          adminEmailError = String(mailErr && mailErr.message ? mailErr.message : mailErr || "Admin MailApp error");
        }
      }

      var studentEmailSent = false;
      var studentEmailError = "";
      if (data.sendStudentWelcomeEmail !== false && regEmail && regEmail.indexOf("@") !== -1) {
        try {
          var loginHrefMail = createdDirectUrl || activeBaseUrlSub;
          var escHtmlMail = function(txt) {
            return String(txt || "")
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;");
          };
          var mailL10n = regLang === "th" ? {
            dir: "ltr",
            subHeader: "ยืนยันการลงทะเบียนและข้อมูลเข้าสู่ระบบ",
            greeting: "สวัสดีคุณ ",
            intro: "การลงทะเบียนของคุณในระดับเตรียมความพร้อม (<strong>" + escHtmlMail(stage1ProgramName) + "</strong>) เสร็จสมบูรณ์แล้ว โปรดเก็บข้อมูลด้านล่างไว้สำหรับการเข้าสู่ระบบ:",
            idTitle: "รหัสสมาชิกของคุณ (Subscriber ID)",
            nameLbl: "ชื่อที่ลงทะเบียน: ",
            tgTitle: "1 · เชื่อมต่อบอท Telegram เพื่อรับการแจ้งเตือนและผลตรวจ",
            tgDesc: "เปิดลิงก์หรือสแกน QR Code แล้วกด Start ในบอท:",
            tgBtn: "เปิดบอท Telegram ทันที",
            loginTitle: "2 · เข้าสู่หน้าส่วนตัวของคุณโดยตรง",
            loginDesc: "เริ่มต้นบทเรียนและแบบฝึกหัดผ่านลิงก์หรือสแกน QR Code:",
            loginBtn: "เข้าสู่แพลตฟอร์มทันที",
            footer: "ข้อความอัตโนมัติจาก " + escHtmlMail(portalTitleMail) + " — กรุณาเก็บรักษาไว้",
            subj: portalTitleMail + " — ยืนยันการลงทะเบียนและรหัสสมาชิก (" + newRegId + ")",
            txtHi: "ยินดีต้อนรับคุณ " + regStudentName + " สู่ " + portalTitleMail + "!\\n\\nลงทะเบียนสำเร็จในระดับเตรียมความพร้อม (" + stage1ProgramName + ")\\nรหัสสมาชิก (ID): " + newRegId
          } : regLang === "en" ? {
            dir: "ltr",
            subHeader: "Registration Confirmation & Quick Access",
            greeting: "Hello ",
            intro: "Your registration in the introductory stage (<strong>" + escHtmlMail(stage1ProgramName) + "</strong>) is confirmed. Keep your login details below:",
            idTitle: "Your Subscriber ID",
            nameLbl: "Registered Name: ",
            tgTitle: "1 · Link Telegram Bot for Alerts & Teacher Feedback",
            tgDesc: "Open the link or scan the QR code, then tap Start in the bot:",
            tgBtn: "Open Telegram Bot Now",
            loginTitle: "2 · Direct Login to Your Private Page",
            loginDesc: "Access your lessons and exercises via link or QR code:",
            loginBtn: "Enter Platform Now",
            footer: "Automated message from " + escHtmlMail(portalTitleMail) + " — Please keep for your records.",
            subj: portalTitleMail + " — Registration Confirmed & Subscriber ID (" + newRegId + ")",
            txtHi: "Welcome " + regStudentName + " to " + portalTitleMail + "!\\n\\nYour registration is confirmed (" + stage1ProgramName + ").\\nSubscriber ID: " + newRegId
          } : {
            dir: "rtl",
            subHeader: "تأكيد التسجيل وبيانات الدخول السريع",
            greeting: "مرحباً بك يا ",
            intro: "تم اعتماد تسجيلك في المرحلة التمهيدية (<strong>" + escHtmlMail(stage1ProgramName) + "</strong>). احتفظ ببياناتك أدناه للدخول في أي وقت:",
            idTitle: "رقم المشترك الخاص بك (Subscriber ID)",
            nameLbl: "الاسم المسجل: ",
            tgTitle: "١ · ربط تيليغرام لمتابعة المعلم والإشعارات",
            tgDesc: "افتح الرابط أو امسح رمز QR ثم اضغط (بدء / Start) داخل البوت:",
            tgBtn: "فتح بوت تيليغرام الآن",
            loginTitle: "٢ · الدخول المباشر إلى صفحتك الخاصة",
            loginDesc: "ابدأ الإرشادات والنماذج التمهيدية عبر الرابط أو بمسح رمز QR:",
            loginBtn: "الدخول المباشر للمنصة",
            footer: "هذه رسالة آلية من " + escHtmlMail(portalTitleMail) + " — نرجو الاحتفاظ بها.",
            subj: portalTitleMail + " — تأكيد التسجيل ورقم المشترك (" + newRegId + ")",
            txtHi: "مرحباً بك يا " + regStudentName + " في " + portalTitleMail + "!\\n\\nتم تسجيلك بنجاح في المرحلة التمهيدية (" + stage1ProgramName + ").\\n• الاسم المسجل: " + regStudentName + "\\n• رقم التسجيل (ID): " + newRegId
          };

          var stuMailBody = mailL10n.txtHi
            + (tgDeepLink ? ("\\n\\nTelegram: " + tgDeepLink) : "")
            + (loginHrefMail ? ("\\nLogin: " + loginHrefMail) : "");

          var stuHtmlBody = '<div dir="' + mailL10n.dir + '" style="font-family: Tahoma, Arial, sans-serif; background:#f8fafc; padding:24px; color:#0f172a;">'
            + '<div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">'
            + '<div style="background:#064e3b; color:#ffffff; padding:20px 24px;">'
            + '<h2 style="margin:0; font-size:20px;">' + escHtmlMail(portalTitleMail) + '</h2>'
            + '<p style="margin:6px 0 0; font-size:13px; color:#a7f3d0;">' + mailL10n.subHeader + '</p>'
            + '</div>'
            + '<div style="padding:24px;">'
            + '<p style="margin:0 0 12px; font-size:15px;">' + mailL10n.greeting + '<strong>' + escHtmlMail(regStudentName) + '</strong></p>'
            + '<p style="margin:0 0 16px; font-size:13px; color:#475569; line-height:1.7;">' + mailL10n.intro + '</p>'
            + '<div style="background:#ecfdf5; border:1px solid #a7f3d0; border-radius:12px; padding:16px; margin-bottom:18px; text-align:center;">'
            + '<div style="font-size:12px; color:#047857; font-weight:bold;">' + mailL10n.idTitle + '</div>'
            + '<div style="font-size:28px; font-weight:bold; color:#064e3b; letter-spacing:2px; margin-top:4px;">' + escHtmlMail(newRegId) + '</div>'
            + '<div style="font-size:12px; color:#065f46; margin-top:4px;">' + mailL10n.nameLbl + escHtmlMail(regStudentName) + '</div>'
            + '</div>';

          if (tgDeepLink) {
            stuHtmlBody += '<div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:12px; padding:16px; margin-bottom:16px; text-align:center;">'
              + '<div style="font-size:14px; font-weight:bold; color:#0369a1; margin-bottom:6px;">' + mailL10n.tgTitle + '</div>'
              + '<p style="margin:0 0 12px; font-size:12px; color:#0c4a6e;">' + mailL10n.tgDesc + '</p>'
              + (createdTgQrUrl ? '<div style="margin-bottom:12px;"><img src="' + escHtmlMail(createdTgQrUrl) + '" alt="Telegram QR" width="160" height="160" style="border-radius:10px; border:1px solid #bae6fd; background:#ffffff; padding:6px;" /></div>' : '')
              + '<a href="' + escHtmlMail(tgDeepLink) + '" style="display:inline-block; background:#0284c7; color:#ffffff; text-decoration:none; padding:10px 20px; border-radius:10px; font-weight:bold; font-size:13px;">' + mailL10n.tgBtn + '</a>'
              + '</div>';
          }

          if (loginHrefMail) {
            stuHtmlBody += '<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px; margin-bottom:16px; text-align:center;">'
              + '<div style="font-size:14px; font-weight:bold; color:#0f172a; margin-bottom:6px;">' + mailL10n.loginTitle + '</div>'
              + '<p style="margin:0 0 12px; font-size:12px; color:#475569;">' + mailL10n.loginDesc + '</p>'
              + (createdQrUrl ? '<div style="margin-bottom:12px;"><img src="' + escHtmlMail(createdQrUrl) + '" alt="Login QR" width="160" height="160" style="border-radius:10px; border:1px solid #cbd5e1; background:#ffffff; padding:6px;" /></div>' : '')
              + '<a href="' + escHtmlMail(loginHrefMail) + '" style="display:inline-block; background:#059669; color:#ffffff; text-decoration:none; padding:10px 20px; border-radius:10px; font-weight:bold; font-size:13px;">' + mailL10n.loginBtn + '</a>'
              + '</div>';
          }

          stuHtmlBody += '<p style="margin:12px 0 0; font-size:11px; color:#94a3b8; text-align:center;">' + mailL10n.footer + '</p>'
            + '</div></div></div>';

          var stuMailOpts = {
            to: regEmail,
            name: portalTitleMail,
            subject: mailL10n.subj,
            body: stuMailBody,
            htmlBody: stuHtmlBody
          };
          if (notifyEmailAddr && notifyEmailAddr.indexOf("@") !== -1) {
            stuMailOpts.replyTo = notifyEmailAddr;
          }
          MailApp.sendEmail(stuMailOpts);
          studentEmailSent = true;
        } catch (stuMailErr) {
          studentEmailError = String(stuMailErr && stuMailErr.message ? stuMailErr.message : stuMailErr || "MailApp error");
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        registrationId: newRegId,
        telegramDeepLink: tgDeepLink,
        botUsername: cleanBotUser,
        tgAdminNotified: tgAdminNotified,
        adminEmailSent: adminEmailSent,
        adminEmailError: adminEmailError,
        studentEmailSent: studentEmailSent,
        studentEmailError: studentEmailError,
        student: {
          id: newRegId,
          name: regStudentName,
          status: "مفعّل",
          maxDevices: 1,
          devices: initialDevicesList,
          requireLocation: false,
          directLoginUrl: createdDirectUrl,
          qrImageUrl: createdQrUrl,
          programId: stage1ProgramId,
          classroomId: stage1ClassroomId || undefined,
          telegramDirectUrl: tgDeepLink,
          telegramQrImageUrl: createdTgQrUrl,
          email: regEmail,
          preferredLang: regLang
        }
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_registration_submissions") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        submissions: readRegistrationSubmissionsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "transfer_registration_stage") {
      if (data.appBaseUrl) saveAppBaseUrlGS(data.appBaseUrl);
      var tRegId = normRegDigitsGS(data.registrationId || "");
      var tProgId = String(data.targetProgramId || "prog_default").trim();
      var tProgName = String(data.targetProgramName || tProgId).trim();
      var tClsId = data.targetClassroomId !== undefined ? String(data.targetClassroomId || "").trim() : undefined;
      var tClsName = data.targetClassroomName !== undefined ? String(data.targetClassroomName || "").trim() : "";
      var tFullLabel = tClsName ? (tProgName + " (" + tClsName + ")") : tProgName;
      var tStage = String(data.stage || "stage2_assigned").trim();
      var tStatusLabel = String(data.statusLabel || ("تم التحويل إلى: " + tFullLabel)).trim();
      var tAccountStatus = String(data.accountStatus || "مفعّل").trim();
      var tNotes = data.adminNotes !== undefined ? String(data.adminNotes) : undefined;
      var tSheetProgVal = tProgName || tProgId;
      var tSheetClsVal = tClsName || (tClsId !== undefined ? tClsId : "");

      // 1. تحديث ورقة ID registrants بالمسمى الواضح للبرنامج والفصل
      var rSheetT = getIDRegistrantsSheet(ss);
      var allRegsT = readAllRegistrantsGS(rSheetT);
      var matchedStudentNameT = String(data.studentName || "").trim();
      for (var riT = 0; riT < allRegsT.length; riT++) {
        if (allRegsT[riT].id === tRegId) {
          rSheetT.getRange(allRegsT[riT].rowNumber, 3).setValue(tAccountStatus);
          rSheetT.getRange(allRegsT[riT].rowNumber, 9).setValue(tSheetProgVal);
          if (tClsId !== undefined || tClsName) {
            rSheetT.getRange(allRegsT[riT].rowNumber, 12).setValue(tSheetClsVal);
          }
          if (!matchedStudentNameT) matchedStudentNameT = allRegsT[riT].name;
          break;
        }
      }

      // 2. تحديث ورقة طلبات_التسجيل
      var sSheetT = getRegistrationSubmissionsSheetGS(ss);
      if (sSheetT.getLastRow() >= 2) {
        var sRows = sSheetT.getRange(2, 1, sSheetT.getLastRow() - 1, 12).getValues();
        for (var si = 0; si < sRows.length; si++) {
          if (normRegDigitsGS(sRows[si][1]) === tRegId) {
            var rNum = si + 2;
            sSheetT.getRange(rNum, 4).setValue(tProgId);
            sSheetT.getRange(rNum, 5).setValue(tStage);
            sSheetT.getRange(rNum, 6).setValue(tStatusLabel);
            if (tNotes !== undefined) sSheetT.getRange(rNum, 12).setValue(tNotes);
          }
        }
      }

      // 3. إشعار الطالب والإدارة عبر تيليغرام عند الترقية/التحويل
      var tgCfgT = readTelegramConfigGS(ss);
      var tgNotifiedStudent = false;
      if (data.notifyStudentTelegram !== false && tgCfgT.botToken) {
        var sChatIdT = findStudentTelegramChatIdGS(ss, tRegId, matchedStudentNameT);
        if (sChatIdT) {
          var trStuObj = renderTelegramTemplateGS(ss, tgCfgT, "student_stage_transfer", {
            studentName: matchedStudentNameT || "مشتركنا الكريم",
            studentId: tRegId,
            programName: tFullLabel
          });
          if (trStuObj.enabled && sendTelegramBotMessageGS(ss, sChatIdT, trStuObj.text, "").ok) {
            tgNotifiedStudent = true;
          }
        }
      }
      if (tgCfgT.botToken && tgCfgT.adminChatId) {
        sendTelegramBotMessageGS(
          ss,
          tgCfgT.adminChatId,
          "تم تحويل المشترك <b>" + (matchedStudentNameT || tRegId) + "</b> (ID: <code>" + tRegId + "</code>) إلى: <b>" + tFullLabel + "</b>.",
          ""
        );
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        tgNotifiedStudent: tgNotifiedStudent,
        message: "تم تحويل المشترك (" + (matchedStudentNameT || tRegId) + ") إلى (" + tFullLabel + ") بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_registration_submission") {
      var delId = normRegDigitsGS(data.registrationId || "");
      var delRowIdx = Number(data.rowIndex) || 0;
      var sSheetD = getRegistrationSubmissionsSheetGS(ss);
      if (delRowIdx >= 2 && delRowIdx <= sSheetD.getLastRow()) {
        sSheetD.deleteRow(delRowIdx);
      } else if (delId && sSheetD.getLastRow() >= 2) {
        var dRows = sSheetD.getRange(2, 1, sSheetD.getLastRow() - 1, 2).getValues();
        for (var diD = dRows.length - 1; diD >= 0; diD--) {
          if (normRegDigitsGS(dRows[diD][1]) === delId) {
            sSheetD.deleteRow(diD + 2);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        message: "تم حذف سجل الطلب بنجاح."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // طلب الالتحاق ببرنامج معين لمشترك حالي (مع التحقق من الاسم والرقم في ID registrants) -> ورقة "طلبات_البرامج"
    if (data.action === "submit_program_request") {
      var reqNameIn = String(data.studentName || "").trim();
      var reqIdIn = normRegDigitsGS(data.studentId || "");
      var rSheetPr = getIDRegistrantsSheet(ss);
      var allRegsPr = readAllRegistrantsGS(rSheetPr);
      var normReqName = normRegArabicGS(reqNameIn);
      var foundReg = null;
      for (var pi = 0; pi < allRegsPr.length; pi++) {
        if (allRegsPr[pi].id === reqIdIn && normRegArabicGS(allRegsPr[pi].name) === normReqName) {
          foundReg = allRegsPr[pi];
          break;
        }
      }
      if (!foundReg) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          portalHandled: true,
          notFound: true,
          error: "لم نتمكن من مطابقة الاسم ورقم المشترك في السجل. إذا كنت مشتركاً جديداً يرجى تعبئة استمارة التسجيل أولاً."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (isRegistrantDisabledGS(foundReg.status)) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          portalHandled: true,
          disabled: true,
          error: "هذا الحساب موقوف أو معلّق حالياً، يرجى التواصل مع الإدارة."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var prSheet = getProgramRequestsSheetGS(ss);
      var targetCardId = String(data.targetProgramCardId || "").trim();
      var targetTitle = String(data.targetProgramTitle || "").trim();
      var targetProgId = String(data.targetProgramId || "").trim();
      var targetClsId = String(data.targetClassroomId || "").trim();
      var targetClsName = String(data.targetClassroomName || "").trim();
      var stuNote = String(data.studentNote || "").trim();
      var reqSource = String(data.source || "portal").trim();

      // منع إعادة الإرسال إذا كان للمشترك طلب قائم في ورقة طلبات_البرامج لنفس البرنامج
      if (prSheet.getLastRow() >= 2) {
        var existingRowsPr = prSheet.getRange(2, 1, prSheet.getLastRow() - 1, Math.max(12, prSheet.getLastColumn())).getValues();
        for (var ei = existingRowsPr.length - 1; ei >= 0; ei--) {
          var eRow = existingRowsPr[ei];
          var eRegId = normRegDigitsGS(eRow[2]);
          if (!eRegId || eRegId !== foundReg.id) continue;
          var eCardId = String(eRow[5] || "").trim();
          var eProgTitle = String(eRow[6] || "").trim();
          var eProgId = String(eRow[7] || "").trim();
          var matchesSameProgram =
            (targetCardId && eCardId === targetCardId) ||
            (!targetCardId && targetProgId && eProgId === targetProgId) ||
            (!targetCardId && !targetProgId && targetTitle && eProgTitle === targetTitle);
          if (!matchesSameProgram) continue;
          var eStatus = String(eRow[8] || "pending").trim().toLowerCase();
          var eReqId = String(eRow[0] || "").trim();
          if (eStatus === "pending") {
            return ContentService.createTextOutput(JSON.stringify({
              success: false,
              portalHandled: true,
              requestStatus: "pending",
              requestId: eReqId,
              error: "طلبك السابق لهذا البرنامج ما زال قيد الانتظار والمراجعة، وسنتواصل معك قريباً بإذن الله."
            })).setMimeType(ContentService.MimeType.JSON);
          }
          if (eStatus === "approved") {
            return ContentService.createTextOutput(JSON.stringify({
              success: false,
              portalHandled: true,
              requestStatus: "approved",
              requestId: eReqId,
              error: "تم قبول طلبك مسبقاً في هذا البرنامج ✅"
            })).setMimeType(ContentService.MimeType.JSON);
          }
          if (eStatus === "rejected") {
            return ContentService.createTextOutput(JSON.stringify({
              success: false,
              portalHandled: true,
              requestStatus: "rejected",
              requestId: eReqId,
              error: "يرجى التواصل مع الإدارة بخصوص طلبك لهذا البرنامج."
            })).setMimeType(ContentService.MimeType.JSON);
          }
        }
      }

      // جلب بيانات تواصل المشترك (الهاتف + البريد + معرف تيليغرام) من طلبات_التسجيل وتيليغرام_الطلاب
      var foundPhonePr = String(data.phone || "").trim();
      var foundTgUserPr = String(data.telegramUsername || "").trim();
      var foundEmailPr = String(data.email || "").trim();
      try {
        var allSubsPr = readRegistrationSubmissionsGS(ss);
        for (var spIdx = 0; spIdx < allSubsPr.length; spIdx++) {
          if (normRegDigitsGS(allSubsPr[spIdx].registrationId) === foundReg.id) {
            if (!foundPhonePr && allSubsPr[spIdx].phone) foundPhonePr = String(allSubsPr[spIdx].phone).trim();
            if (!foundTgUserPr && allSubsPr[spIdx].telegramUsername) foundTgUserPr = String(allSubsPr[spIdx].telegramUsername).trim();
            if (!foundEmailPr && allSubsPr[spIdx].email) foundEmailPr = String(allSubsPr[spIdx].email).trim();
            break;
          }
        }
      } catch (subLookupErr) {}
      if (!foundTgUserPr) {
        try {
          var tgSheetPr = getTelegramUsersSheet(ss);
          if (tgSheetPr && tgSheetPr.getLastRow() >= 2) {
            var tgRowsPr = tgSheetPr.getRange(2, 1, tgSheetPr.getLastRow() - 1, Math.max(4, tgSheetPr.getLastColumn())).getValues();
            for (var tgi = 0; tgi < tgRowsPr.length; tgi++) {
              if (normRegDigitsGS(tgRowsPr[tgi][0]) === foundReg.id && String(tgRowsPr[tgi][3] || "").trim()) {
                foundTgUserPr = String(tgRowsPr[tgi][3]).trim();
                break;
              }
            }
          }
        } catch (tgLookupErr) {}
      }
      if (foundTgUserPr && foundTgUserPr.charAt(0) !== "@") {
        foundTgUserPr = "@" + foundTgUserPr;
      }

      var prId = "PR-" + new Date().getTime().toString().slice(-6);
      var nowPr = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Riyadh", "yyyy/MM/dd HH:mm");
      var isWaitlistPr = Boolean(data.isWaitlist);
      var extraPrMeta = {
        targetClassroomId: targetClsId,
        targetClassroomName: targetClsName,
        phone: foundPhonePr || undefined,
        telegramUsername: foundTgUserPr || undefined,
        email: foundEmailPr || undefined,
        source: reqSource,
        isWaitlist: isWaitlistPr
      };
      var reqStatusLabelPr = isWaitlistPr ? "قائمة انتظار — قيد المراجعة" : "قيد المراجعة";

      prSheet.appendRow([
        prId,
        nowPr,
        foundReg.id,
        foundReg.name,
        foundReg.programId || "",
        targetCardId,
        targetTitle,
        targetProgId,
        "pending",
        reqStatusLabelPr,
        stuNote,
        "",
        JSON.stringify(extraPrMeta)
      ]);

      var tgCfgPr = readTelegramConfigGS(ss);
      if (tgCfgPr.botToken && tgCfgPr.adminChatId) {
        var admPrTitle = isWaitlistPr ? ("[قائمة انتظار] " + targetTitle) : targetTitle;
        var admPrObj = renderTelegramTemplateGS(ss, tgCfgPr, "admin_program_request", {
          studentName: foundReg.name,
          studentId: foundReg.id,
          programName: admPrTitle,
          phone: foundPhonePr || "غير متوفر",
          telegramUsername: foundTgUserPr || "غير مربوط",
          email: foundEmailPr || "غير متوفر",
          notes: stuNote || "لا توجد ملاحظة"
        });
        if (admPrObj.enabled) {
          var admMsgPr = admPrObj.text;
          var extraContactLines = [];
          if (foundPhonePr && admMsgPr.indexOf(foundPhonePr) === -1) {
            extraContactLines.push("📱 الجوال: <code>" + foundPhonePr + "</code>");
          }
          if (foundTgUserPr && admMsgPr.indexOf(foundTgUserPr) === -1) {
            extraContactLines.push("✈️ تيليغرام: " + foundTgUserPr);
          }
          if (foundEmailPr && admMsgPr.indexOf(foundEmailPr) === -1) {
            extraContactLines.push("✉️ البريد: " + foundEmailPr);
          }
          if (extraContactLines.length > 0) {
            admMsgPr += "\\n" + extraContactLines.join("\\n");
          }
          sendTelegramBotMessageGS(ss, tgCfgPr.adminChatId, admMsgPr, "");
        }
      }

      var tgNotifiedStudentPr = false;
      if (tgCfgPr.botToken) {
        var stuChatPr = findStudentTelegramChatIdGS(ss, foundReg.id, foundReg.name);
        if (stuChatPr) {
          if (isWaitlistPr) {
            var wlMsgText = "📩 <b>تم استقبال تسجيلك في قائمة الانتظار</b>\\nمرحباً يا " + foundReg.name + "، تم تسجيل طلبك في قائمة الانتظار لبرنامج: <b>" + targetTitle + "</b> (رقم الطلب: <code>" + prId + "</code>).\\nسنتواصل معك فور توفر مقعد بإذن الله.";
            if (sendTelegramBotMessageGS(ss, stuChatPr, wlMsgText, "").ok) {
              tgNotifiedStudentPr = true;
            }
          } else {
            var stuRecObj = renderTelegramTemplateGS(ss, tgCfgPr, "student_program_request_received", {
              studentName: foundReg.name,
              studentId: foundReg.id,
              programName: targetTitle,
              requestId: prId
            });
            if (stuRecObj.enabled && sendTelegramBotMessageGS(ss, stuChatPr, stuRecObj.text, "").ok) {
              tgNotifiedStudentPr = true;
            }
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        requestId: prId,
        requestStatus: "pending",
        isWaitlist: isWaitlistPr,
        telegramNotifiedStudent: tgNotifiedStudentPr,
        student: {
          id: foundReg.id,
          name: foundReg.name,
          status: foundReg.status,
          maxDevices: foundReg.maxDevices,
          devices: foundReg.devices,
          requireLocation: foundReg.requireLocation,
          directLoginUrl: foundReg.directLoginUrl,
          qrImageUrl: foundReg.qrImageUrl,
          programId: foundReg.programId
        }
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "get_program_requests") {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        requests: readProgramRequestsGS(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "update_program_request_status") {
      var uReqId = String(data.requestId || "").trim();
      var uRowIdx = Number(data.rowIndex) || 0;
      var rawRegIn = String(data.registrationId || "").trim();
      var uRegId = rawRegIn.toUpperCase() === "NEW" ? "" : normRegDigitsGS(rawRegIn);
      var uStatus = String(data.status || "approved").trim();
      var uStatusLabel = String(data.statusLabel || (uStatus === "approved" ? "تمت الموافقة والترقية" : "مؤجل")).trim();
      var uTargetProgId = String(data.targetProgramId || "").trim();
      var uTargetProgName = String(data.targetProgramName || uTargetProgId).trim();
      var uAdminNotes = data.adminNotes !== undefined ? String(data.adminNotes) : undefined;

      var prSheetU = getProgramRequestsSheetGS(ss);
      var targetPrRow = 0;
      if (uRowIdx >= 2 && uRowIdx <= prSheetU.getLastRow()) {
        targetPrRow = uRowIdx;
      } else if (uReqId && prSheetU.getLastRow() >= 2) {
        var prRowsU = prSheetU.getRange(2, 1, prSheetU.getLastRow() - 1, 1).getValues();
        for (var ui = 0; ui < prRowsU.length; ui++) {
          if (String(prRowsU[ui][0] || "").trim() === uReqId) {
            targetPrRow = ui + 2;
            break;
          }
        }
      }

      var savedExtraClsId = "";
      var savedExtraClsName = "";
      var savedCardId = "";
      if (targetPrRow >= 2) {
        try {
          var rowValsU = prSheetU.getRange(targetPrRow, 1, 1, Math.max(13, prSheetU.getLastColumn())).getValues()[0];
          savedCardId = String(rowValsU[5] || "").trim();
          if (rowValsU[12]) {
            var parsedExU = JSON.parse(String(rowValsU[12])) || {};
            savedExtraClsId = String(parsedExU.targetClassroomId || "").trim();
            savedExtraClsName = String(parsedExU.targetClassroomName || "").trim();
          }
        } catch (exErr) {}
        prSheetU.getRange(targetPrRow, 9).setValue(uStatus);
        prSheetU.getRange(targetPrRow, 10).setValue(uStatusLabel);
        if (uTargetProgId) prSheetU.getRange(targetPrRow, 8).setValue(uTargetProgId);
        if (uAdminNotes !== undefined) prSheetU.getRange(targetPrRow, 12).setValue(uAdminNotes);
      }

      var tgNotifiedU = false;
      var matchedNameU = String(data.studentName || "").trim();
      var finalAssignedRegId = uRegId;

      if (uStatus === "approved" && uTargetProgId) {
        var rSheetU = getIDRegistrantsSheet(ss);
        var allRegsU = readAllRegistrantsGS(rSheetU);
        var uSheetProgVal = uTargetProgName || uTargetProgId;
        var resolvedClsId = String(data.targetClassroomId || savedExtraClsId || "").trim();
        var resolvedClsName = String(data.targetClassroomName || savedExtraClsName || "").trim();
        if (!resolvedClsId && !resolvedClsName && savedCardId) {
          try {
            var pDataLookup = readPortalDataGS(ss);
            if (pDataLookup && Array.isArray(pDataLookup.items)) {
              for (var lk = 0; lk < pDataLookup.items.length; lk++) {
                if (pDataLookup.items[lk].id === savedCardId) {
                  resolvedClsId = String(pDataLookup.items[lk].targetClassroomId || "").trim();
                  resolvedClsName = String(pDataLookup.items[lk].targetClassroomName || "").trim();
                  break;
                }
              }
            }
          } catch (lkErr) {}
        }
        var uSheetClsVal = resolvedClsName || resolvedClsId;
        var foundExistingReg = false;
        if (uRegId) {
          for (var ru = 0; ru < allRegsU.length; ru++) {
            if (allRegsU[ru].id === uRegId) {
              rSheetU.getRange(allRegsU[ru].rowNumber, 3).setValue("مفعّل");
              rSheetU.getRange(allRegsU[ru].rowNumber, 9).setValue(uSheetProgVal);
              if (uSheetClsVal) {
                rSheetU.getRange(allRegsU[ru].rowNumber, 12).setValue(uSheetClsVal);
              }
              if (!matchedNameU) matchedNameU = allRegsU[ru].name;
              foundExistingReg = true;
              break;
            }
          }
        }

        // إذا كان المتقدم عبر المتجر طالباً جديداً (لا يملك ID مسبقاً) -> إنشاء رقم ID عشوائي غير متسلسل وتفعيله على البرنامج
        if (!foundExistingReg && matchedNameU) {
          finalAssignedRegId = generateNextRegistrantIdGS(rSheetU, ss, "random", 7);
          rSheetU.appendRow([finalAssignedRegId, matchedNameU, "مفعّل", 1, "[]", "مسموح", "", "", uSheetProgVal, "", "", uSheetClsVal, "", "", "", "ar"]);
          var newRegRowNum = rSheetU.getLastRow();
          var activeBaseU = String(getAppBaseUrlGS() || "").trim();
          var tgBotApprove = String(readTelegramConfigGS(ss).botUsername || "").replace(/^@/, "").trim();
          syncRegistrantLinkAndQrCellsGS(rSheetU, newRegRowNum, finalAssignedRegId, matchedNameU, activeBaseU, tgBotApprove);
          if (targetPrRow >= 2) {
            prSheetU.getRange(targetPrRow, 3).setValue(finalAssignedRegId);
          }
        }

        if (finalAssignedRegId) {
          var subSheetU = getRegistrationSubmissionsSheetGS(ss);
          if (subSheetU.getLastRow() >= 2) {
            var sRowsU = subSheetU.getRange(2, 1, subSheetU.getLastRow() - 1, 12).getValues();
            for (var su = 0; su < sRowsU.length; su++) {
              if (normRegDigitsGS(sRowsU[su][1]) === finalAssignedRegId) {
                var srNum = su + 2;
                subSheetU.getRange(srNum, 4).setValue(uTargetProgId);
                subSheetU.getRange(srNum, 5).setValue("stage2_assigned");
                subSheetU.getRange(srNum, 6).setValue("تم التحويل إلى: " + uTargetProgName);
              }
            }
          }
          var tgCfgU = readTelegramConfigGS(ss);
          if (data.notifyStudentTelegram !== false && tgCfgU.botToken) {
            var sChatU = findStudentTelegramChatIdGS(ss, finalAssignedRegId, matchedNameU);
            if (sChatU) {
              var appStuObj = renderTelegramTemplateGS(ss, tgCfgU, "student_program_approved", {
                studentName: matchedNameU || "مشتركنا الكريم",
                studentId: finalAssignedRegId,
                programName: uTargetProgName
              });
              if (appStuObj.enabled && sendTelegramBotMessageGS(ss, sChatU, appStuObj.text, "").ok) {
                tgNotifiedU = true;
              }
            }
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        assignedRegistrationId: finalAssignedRegId,
        tgNotifiedStudent: tgNotifiedU,
        message: uStatus === "approved"
          ? ("تمت الموافقة ونقل المشترك (" + (matchedNameU || finalAssignedRegId) + ") برقم ID: " + finalAssignedRegId + " إلى " + uTargetProgName)
          : "تم تحديث حالة طلب البرنامج بنجاح."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_program_request") {
      var delPrRow = Number(data.rowIndex) || 0;
      var delPrId = String(data.requestId || "").trim();
      var prSheetD = getProgramRequestsSheetGS(ss);
      if (delPrRow >= 2 && delPrRow <= prSheetD.getLastRow()) {
        prSheetD.deleteRow(delPrRow);
      } else if (delPrId && prSheetD.getLastRow() >= 2) {
        var prRowsD = prSheetD.getRange(2, 1, prSheetD.getLastRow() - 1, 1).getValues();
        for (var pdi = prRowsD.length - 1; pdi >= 0; pdi--) {
          if (String(prRowsD[pdi][0] || "").trim() === delPrId) {
            prSheetD.deleteRow(pdi + 2);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        portalHandled: true,
        message: "تم حذف طلب البرنامج."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (-1-د) نقاط نهاية المتجر الإلكتروني (متجر_*) + تسويق البرامج الموحد
    if (data.action === "get_store_data") {
      var stIncludeAdmin = Boolean(data.includeAdminData);
      var tgInfoStP = readTelegramConfigGS(ss);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        storeData: readStoreDataGS(ss, stIncludeAdmin),
        telegramConfigured: Boolean(tgInfoStP.botToken && tgInfoStP.adminChatId),
        botUsername: tgInfoStP.botUsername || ""
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "save_store_data") {
      writeStoreDataGS(ss, data.storeData || {});
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        storeData: readStoreDataGS(ss, true),
        message: "تم حفظ ومزامنة كامل بيانات المتجر في أوراق متجر_* بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "verify_store_subscriber") {
      var vIdRaw = normRegDigitsGS(data.studentId || "");
      if (!vIdRaw) {
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          storeHandled: true,
          found: false,
          valid: false,
          message: "يرجى إدخال رقم المشترك أولاً."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var vSheet = getIDRegistrantsSheet(ss);
      var vFound = false;
      var vValid = false;
      var vName = "";
      if (vSheet && vSheet.getLastRow() >= 2) {
        var vRows = vSheet.getRange(2, 1, vSheet.getLastRow() - 1, 3).getValues();
        for (var vi = 0; vi < vRows.length; vi++) {
          var rowId = normRegDigitsGS(vRows[vi][0]);
          if (rowId === vIdRaw) {
            vFound = true;
            vName = String(vRows[vi][1] || "").trim();
            var stRawV = String(vRows[vi][2] || "مفعّل").trim().toLowerCase();
            vValid = !(stRawV === "معطل" || stRawV === "معطّل" || stRawV === "لا" || stRawV === "no" || stRawV === "false" || stRawV === "disabled" || stRawV === "0");
            break;
          }
        }
      }
      var vPhone = "";
      var vTg = "";
      var vLine = "";
      var vSavedCity = "";
      var vSavedAddress = "";
      var vSubUsedCount = 0;
      if (vFound && vValid) {
        try {
          var subSheetV = getRegistrationSubmissionsSheetGS(ss);
          if (subSheetV && subSheetV.getLastRow() >= 2) {
            var sRowsV = subSheetV.getRange(2, 1, subSheetV.getLastRow() - 1, 10).getValues();
            for (var siV = sRowsV.length - 1; siV >= 0; siV--) {
              if (normRegDigitsGS(sRowsV[siV][1]) === vIdRaw) {
                vTg = String(sRowsV[siV][6] || "").trim();
                vPhone = String(sRowsV[siV][8] || "").trim();
                try {
                  var ansV = JSON.parse(String(sRowsV[siV][9] || "{}"));
                  if (ansV && typeof ansV === "object") {
                    var akList = Object.keys(ansV);
                    for (var aki = 0; aki < akList.length; aki++) {
                      var valStr = String(ansV[akList[aki]] || "").trim();
                      if (!vLine && (akList[aki].toLowerCase().indexOf("line") > -1 || valStr.toLowerCase().indexOf("line:") === 0)) {
                        vLine = valStr.replace(new RegExp("^line\\\\s*:\\\\s*", "i"), "").trim();
                      }
                    }
                  }
                } catch (ae) {}
                break;
              }
            }
          }
        } catch (se) {}
        try {
          var addrSheetV = ss.getSheetByName(STORE_SUBSCRIBER_ADDR_SHEET);
          if (addrSheetV && addrSheetV.getLastRow() >= 2) {
            var addrRowsV = addrSheetV.getRange(2, 1, addrSheetV.getLastRow() - 1, 4).getValues();
            for (var aiV = addrRowsV.length - 1; aiV >= 0; aiV--) {
              if (normRegDigitsGS(addrRowsV[aiV][0]) === vIdRaw) {
                vSavedCity = String(addrRowsV[aiV][1] || "").trim();
                vSavedAddress = String(addrRowsV[aiV][2] || "").trim();
                break;
              }
            }
          }
        } catch (addrReadErr) {}
        try {
          var ordSheetV = ss.getSheetByName(STORE_ORDERS_SHEET);
          if (ordSheetV && ordSheetV.getLastRow() >= 2) {
            var ordRowsV = ordSheetV.getRange(2, 1, ordSheetV.getLastRow() - 1, 20).getValues();
            for (var ovi = 0; ovi < ordRowsV.length; ovi++) {
              var oSubId = normRegDigitsGS(ordRowsV[ovi][18]);
              var oStatus = String(ordRowsV[ovi][15] || "").trim().toLowerCase();
              var oSubDisc = Number(ordRowsV[ovi][19]) || 0;
              if (oSubId === vIdRaw && oStatus !== "cancelled" && oSubDisc > 0) {
                vSubUsedCount++;
              }
            }
          }
        } catch (ordCntErr) {}
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        found: vFound,
        valid: vValid,
        studentId: vIdRaw,
        studentName: vName,
        phone: vPhone,
        telegramUsername: vTg,
        lineId: vLine,
        savedCity: vSavedCity,
        savedAddress: vSavedAddress,
        subscriberUsedCount: vSubUsedCount,
        message: !vFound
          ? "رقم المشترك غير موجود في سجلات البرامج التدريبية."
          : !vValid
          ? "حساب المشترك معطّل حالياً."
          : ("مرحباً " + vName + " — تم التحقق من اشتراكك بنجاح.")
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "create_store_order") {
      var ordIn = data.order || {};
      var itemsIn = Array.isArray(ordIn.items) ? ordIn.items : [];
      if (itemsIn.length === 0) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          storeHandled: true,
          error: "السلة فارغة."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var storeLock = LockService.getScriptLock();
      storeLock.waitLock(15000);
      var finalOrder = null;
      var tgNotifiedOrder = false;
      try {
        var curStore = readStoreDataGS(ss, false);
        var prodSheetO = ss.getSheetByName(STORE_PRODUCTS_SHEET);
        var prodListO = (curStore && Array.isArray(curStore.products)) ? curStore.products : [];

        // خصم المخزون (حسب الخيار إن وُجد، مع إعادة حساب المجموع الكلي للمنتج تلقائياً)
        if (prodSheetO && prodSheetO.getLastRow() >= 2 && prodListO.length > 0) {
          var pColCountO = Math.max(14, prodSheetO.getLastColumn());
          var prodHeadersO = prodSheetO.getRange(1, 1, 1, pColCountO).getValues()[0].map(function(h) { return String(h || "").trim(); });
          var stockColIdxO = prodHeadersO.indexOf("stock");
          if (stockColIdxO < 0) stockColIdxO = 7;
          var varsColIdxO = prodHeadersO.indexOf("variants");
          if (varsColIdxO < 0) varsColIdxO = 10;
          var prodRowsO = prodSheetO.getRange(2, 1, prodSheetO.getLastRow() - 1, pColCountO).getValues();
          for (var oi = 0; oi < itemsIn.length; oi++) {
            var oItem = itemsIn[oi];
            var oQty = Math.max(1, Number(oItem.qty) || 1);
            var oVarLabel = String(oItem.variant || "").trim();
            for (var pi = 0; pi < prodRowsO.length; pi++) {
              if (String(prodRowsO[pi][0] || "").trim() === String(oItem.product_id || "").trim()) {
                var rawVarsStr = String(prodRowsO[pi][varsColIdxO] || "").trim();
                var parsedVarsO = [];
                if (rawVarsStr && rawVarsStr.charAt(0) === "[") {
                  try {
                    var pvTmp = JSON.parse(rawVarsStr);
                    if (Array.isArray(pvTmp)) parsedVarsO = pvTmp;
                  } catch (eVar) {}
                }
                var hasVarStocksO = parsedVarsO.some(function(v) {
                  return v && v.stock !== null && v.stock !== undefined && v.stock !== "";
                });
                if (hasVarStocksO && oVarLabel) {
                  var updatedAnyVar = false;
                  for (var vi = 0; vi < parsedVarsO.length; vi++) {
                    var vObj = parsedVarsO[vi];
                    if (vObj && String(vObj.label || "").trim() === oVarLabel && vObj.stock !== null && vObj.stock !== undefined && vObj.stock !== "") {
                      vObj.stock = Math.max(0, Math.floor(Number(vObj.stock) || 0) - oQty);
                      updatedAnyVar = true;
                      break;
                    }
                  }
                  if (updatedAnyVar) {
                    var nextTotalVarStock = parsedVarsO.reduce(function(acc, v) {
                      return acc + ((v && v.stock !== null && v.stock !== undefined && v.stock !== "") ? Math.max(0, Math.floor(Number(v.stock) || 0)) : 0);
                    }, 0);
                    var nextVarsJson = JSON.stringify(parsedVarsO);
                    prodSheetO.getRange(pi + 2, varsColIdxO + 1).setValue(nextVarsJson);
                    prodSheetO.getRange(pi + 2, stockColIdxO + 1).setValue(nextTotalVarStock);
                    prodRowsO[pi][varsColIdxO] = nextVarsJson;
                    prodRowsO[pi][stockColIdxO] = nextTotalVarStock;
                    break;
                  }
                }
                var curStock = Math.max(0, Number(prodRowsO[pi][stockColIdxO]) || 0);
                var newStock = Math.max(0, curStock - oQty);
                prodSheetO.getRange(pi + 2, stockColIdxO + 1).setValue(newStock);
                prodRowsO[pi][stockColIdxO] = newStock;
                break;
              }
            }
          }
        }

        // تحديث عداد استخدام الكوبون إذا طُبّق
        var usedCouponCode = String(ordIn.coupon_code || "").trim().toUpperCase();
        if (usedCouponCode) {
          var coupSheetO = ss.getSheetByName(STORE_COUPONS_SHEET);
          if (coupSheetO && coupSheetO.getLastRow() >= 2) {
            var coupRowsO = coupSheetO.getRange(2, 1, coupSheetO.getLastRow() - 1, 9).getValues();
            for (var ci = 0; ci < coupRowsO.length; ci++) {
              if (String(coupRowsO[ci][1] || "").trim().toUpperCase() === usedCouponCode) {
                coupSheetO.getRange(ci + 2, 7).setValue((Number(coupRowsO[ci][6]) || 0) + 1);
                break;
              }
            }
          }
        }

        // تحديث عداد استخدام خصم المشتركين إن وُجد
        var ordSubId = normRegDigitsGS(ordIn.subscriber_id || "");
        var ordSubDiscount = Math.max(0, Number(ordIn.subscriber_discount) || 0);
        if (ordSubId && ordSubDiscount > 0) {
          try {
            var stSheetSub = ss.getSheetByName(STORE_SETTINGS_SHEET);
            if (stSheetSub && stSheetSub.getLastRow() >= 2) {
              var stRowsSub = stSheetSub.getRange(2, 1, stSheetSub.getLastRow() - 1, 2).getValues();
              for (var sbi = 0; sbi < stRowsSub.length; sbi++) {
                if (String(stRowsSub[sbi][0] || "").trim() === "subscriber_discount_json") {
                  var parsedSubCfg = JSON.parse(String(stRowsSub[sbi][1] || "{}"));
                  parsedSubCfg.used_count = (Number(parsedSubCfg.used_count) || 0) + 1;
                  stSheetSub.getRange(sbi + 2, 2).setNumberFormat("@").setValue(JSON.stringify(parsedSubCfg));
                  break;
                }
              }
            }
          } catch (sbe) {}
        }

        var ordSheet = getStoreOrdersSheetGS(ss);
        var ordItemsSheet = getStoreOrderItemsSheetGS(ss);
        var orderSourceGS = String(ordIn.order_source || "online") === "pos" ? "pos" : "online";
        var idPrefixGS = orderSourceGS === "pos" ? "POS-" : "ORD-";
        var existingOrdIds = {};
        if (ordSheet.getLastRow() >= 2) {
          var existingIdRows = ordSheet.getRange(2, 1, ordSheet.getLastRow() - 1, 1).getValues();
          for (var eii = 0; eii < existingIdRows.length; eii++) {
            var eidStr = String(existingIdRows[eii][0] || "").trim();
            if (eidStr) existingOrdIds[eidStr] = true;
          }
        }
        var seqNum = 1000 + ordSheet.getLastRow() + 1;
        while (existingOrdIds[idPrefixGS + seqNum]) {
          seqNum++;
        }
        var finalOrderId = idPrefixGS + seqNum;
        var createdIso = String(ordIn.created_at || new Date().toISOString());
        var pmInRaw = String(ordIn.payment_method || "direct_contact").trim();
        var pmFinalOrd = (pmInRaw === "bank_transfer" || pmInRaw === "cod" || pmInRaw === "cash") ? pmInRaw : "direct_contact";
        var contactChannelsObj = (ordIn.contact_channels && typeof ordIn.contact_channels === "object") ? ordIn.contact_channels : {};
        var cleanPhoneOrd = String(ordIn.customer_phone || "").trim();
        var allowedStatuses = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
        var rawOrdStatus = String(ordIn.status || "pending").trim();
        var finalOrdStatus = (orderSourceGS === "pos" && allowedStatuses.indexOf(rawOrdStatus) > -1) ? rawOrdStatus : "pending";
        var admDiscVal = Math.max(0, Number(ordIn.admin_discount) || 0);
        var admDiscReason = String(ordIn.admin_discount_reason || "").trim();
        var cashierNameGS = String(ordIn.cashier_name || "").trim();
        var amtPaidGS = (ordIn.amount_paid !== undefined && ordIn.amount_paid !== null && ordIn.amount_paid !== "") ? Number(ordIn.amount_paid) : "";
        var chgGivenGS = (ordIn.change_given !== undefined && ordIn.change_given !== null && ordIn.change_given !== "") ? Number(ordIn.change_given) : "";

        finalOrder = {
          id: finalOrderId,
          created_at: createdIso,
          customer_name: String(ordIn.customer_name || "").trim(),
          customer_phone: cleanPhoneOrd,
          customer_city: String(ordIn.customer_city || "").trim(),
          customer_address: String(ordIn.customer_address || "").trim(),
          telegram_username: String(ordIn.telegram_username || contactChannelsObj.telegram || "").trim(),
          payment_method: pmFinalOrd,
          bank_reference: String(ordIn.bank_reference || "").trim(),
          coupon_code: usedCouponCode,
          discount_amount: Number(ordIn.discount_amount) || 0,
          subscriber_id: ordSubId,
          subscriber_discount: ordSubDiscount,
          admin_discount: admDiscVal,
          admin_discount_reason: admDiscReason,
          order_source: orderSourceGS,
          cashier_name: cashierNameGS,
          amount_paid: amtPaidGS === "" ? undefined : amtPaidGS,
          change_given: chgGivenGS === "" ? undefined : chgGivenGS,
          contact_channels: contactChannelsObj,
          is_hidden: false,
          items: itemsIn,
          subtotal: Number(ordIn.subtotal) || 0,
          delivery_fee: Number(ordIn.delivery_fee) || 0,
          total: Number(ordIn.total) || 0,
          status: finalOrdStatus,
          notes: String(ordIn.notes || "").trim()
        };

        ordSheet.appendRow([
          finalOrder.id, finalOrder.created_at, finalOrder.customer_name, "",
          finalOrder.customer_city, finalOrder.customer_address, finalOrder.telegram_username,
          finalOrder.payment_method, finalOrder.bank_reference, finalOrder.coupon_code,
          finalOrder.discount_amount, JSON.stringify(finalOrder.items), finalOrder.subtotal,
          finalOrder.delivery_fee, finalOrder.total, finalOrder.status, finalOrder.notes,
          "false", finalOrder.subscriber_id, finalOrder.subscriber_discount, JSON.stringify(contactChannelsObj),
          finalOrder.admin_discount, finalOrder.admin_discount_reason, finalOrder.order_source,
          finalOrder.cashier_name, amtPaidGS, chgGivenGS
        ]);
        try {
          var newOrdRow = ordSheet.getLastRow();
          ordSheet.getRange(newOrdRow, 4).setNumberFormat("@").setValue(cleanPhoneOrd);
          if (finalOrder.subscriber_id) {
            ordSheet.getRange(newOrdRow, 19).setNumberFormat("@").setValue(finalOrder.subscriber_id);
          }
        } catch (ordFmtErr) {}

        var itemRowsO = finalOrder.items.map(function(it) {
          var variantWithCustom = (it.variant || "") + (it.custom_text ? (" | نص: " + it.custom_text) : "");
          return [
            finalOrder.id, finalOrder.created_at, it.product_id || "", it.sku || "",
            it.name || "", variantWithCustom, Number(it.qty) || 1, Number(it.unit_price) || 0, Number(it.line_total) || 0
          ];
        });
        if (itemRowsO.length > 0) {
          ordItemsSheet.getRange(ordItemsSheet.getLastRow() + 1, 1, itemRowsO.length, 9).setValues(itemRowsO);
        }

        if (finalOrder.subscriber_id && (finalOrder.customer_city || finalOrder.customer_address)) {
          try {
            var subAddrSheet = ensureStoreSheetGS(ss, STORE_SUBSCRIBER_ADDR_SHEET, ["subscriber_id", "city", "address", "updated_at"], "#0f766e");
            var addrNowIso = new Date().toISOString();
            var foundAddrRow = -1;
            if (subAddrSheet.getLastRow() >= 2) {
              var curAddrRows = subAddrSheet.getRange(2, 1, subAddrSheet.getLastRow() - 1, 1).getValues();
              for (var ari = 0; ari < curAddrRows.length; ari++) {
                if (normRegDigitsGS(curAddrRows[ari][0]) === finalOrder.subscriber_id) {
                  foundAddrRow = ari + 2;
                  break;
                }
              }
            }
            if (foundAddrRow > 0) {
              subAddrSheet.getRange(foundAddrRow, 1, 1, 4).setValues([[finalOrder.subscriber_id, finalOrder.customer_city, finalOrder.customer_address, addrNowIso]]);
              subAddrSheet.getRange(foundAddrRow, 1).setNumberFormat("@");
            } else {
              subAddrSheet.appendRow([finalOrder.subscriber_id, finalOrder.customer_city, finalOrder.customer_address, addrNowIso]);
              subAddrSheet.getRange(subAddrSheet.getLastRow(), 1).setNumberFormat("@");
            }
          } catch (subAddrErr) {}
        }

        var tgCfgO = readTelegramConfigGS(ss);
        if (data.notifyTelegram !== false && tgCfgO.botToken && tgCfgO.adminChatId) {
          var curCode = String(data.currency || "฿");
          var itemsLines = [];
          for (var k = 0; k < finalOrder.items.length; k++) {
            var oi2 = finalOrder.items[k];
            itemsLines.push("• " + oi2.name + (oi2.variant ? " (" + oi2.variant + ")" : "") + (oi2.custom_text ? (" [نص: " + oi2.custom_text + "]") : "") + " × " + oi2.qty + " = " + oi2.line_total + " " + curCode);
          }
          var chParts = [];
          if (contactChannelsObj.line) chParts.push("LINE: " + contactChannelsObj.line);
          if (contactChannelsObj.whatsapp) chParts.push("WhatsApp: " + contactChannelsObj.whatsapp);
          if (contactChannelsObj.telegram) chParts.push("Telegram: " + contactChannelsObj.telegram);
          if (contactChannelsObj.facebook) chParts.push("Facebook: " + contactChannelsObj.facebook);
          var contactChannelsSummary = chParts.length > 0 ? chParts.join(" | ") : (finalOrder.telegram_username ? ("Telegram: " + finalOrder.telegram_username) : "غير محدد");
          var subStatusLabel = (finalOrder.order_source === "pos" ? ("كاشير POS" + (finalOrder.cashier_name ? " (" + finalOrder.cashier_name + ") · " : " · ")) : "") + (finalOrder.subscriber_id ? ("مشترك (#" + finalOrder.subscriber_id + ")") : "مشتري عام");
          var discLines = [];
          if (finalOrder.coupon_code && finalOrder.discount_amount > 0) discLines.push("خصم كوبون " + finalOrder.coupon_code + ": -" + finalOrder.discount_amount + " " + curCode);
          if (finalOrder.subscriber_discount > 0) discLines.push("خصم المشتركين: -" + finalOrder.subscriber_discount + " " + curCode);
          if (finalOrder.admin_discount > 0) discLines.push("خصم إداري" + (finalOrder.admin_discount_reason ? " (" + finalOrder.admin_discount_reason + ")" : "") + ": -" + finalOrder.admin_discount + " " + curCode);
          var discountSummary = discLines.length > 0 ? (discLines.join("\\n") + "\\n") : "";
          var payTxtOrd = finalOrder.payment_method === "bank_transfer"
            ? ("تحويل بنكي" + (finalOrder.bank_reference ? (" — مرجع: " + finalOrder.bank_reference) : ""))
            : finalOrder.payment_method === "cod"
            ? "الدفع عند الاستلام"
            : finalOrder.payment_method === "cash"
            ? "نقداً (كاش)"
            : "تنسيق السداد عبر التواصل المباشر";
          var ordAdmObj = renderTelegramTemplateGS(ss, tgCfgO, "admin_store_order", {
            orderId: finalOrder.id,
            subscriberStatus: subStatusLabel,
            customerName: finalOrder.customer_name,
            phone: finalOrder.customer_phone || "—",
            contactChannels: contactChannelsSummary,
            city: finalOrder.customer_city || "استلام مباشر",
            address: finalOrder.customer_address || "—",
            paymentMethod: payTxtOrd,
            itemsSummary: itemsLines.join("\\n"),
            discountSummary: discountSummary,
            total: finalOrder.total,
            currency: curCode
          });
          if (ordAdmObj.enabled && sendTelegramBotMessageGS(ss, tgCfgO.adminChatId, ordAdmObj.text, "").ok) {
            tgNotifiedOrder = true;
          }
        }
      } finally {
        storeLock.releaseLock();
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        order: finalOrder,
        telegramNotified: tgNotifiedOrder
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "track_store_order") {
      var trOrdId = String(data.orderId || "").trim().toUpperCase();
      var trPhone = normRegDigitsGS(data.phone || "");
      var allOrdsT = readStoreDataGS(ss, true).orders || [];
      var foundOrdT = null;
      for (var ti = 0; ti < allOrdsT.length; ti++) {
        var curO = allOrdsT[ti];
        if (String(curO.id || "").trim().toUpperCase() === trOrdId) {
          var pClean = normRegDigitsGS(curO.customer_phone || "");
          if (!trPhone || pClean.slice(-9) === trPhone.slice(-9)) {
            foundOrdT = curO;
            break;
          }
        }
      }
      if (!foundOrdT) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          storeHandled: true,
          error: "لم يتم العثور على طلب مطابق لرقم الطلب والجوال."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        order: foundOrdT
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "send_store_invoice_telegram") {
      var tgCfgInv = readTelegramConfigGS(ss);
      var botUsernameInv = String(tgCfgInv.botUsername || "").replace(/^@/, "").trim();
      if (!tgCfgInv.botToken) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          storeHandled: true,
          botUsername: botUsernameInv,
          error: "لم يتم ضبط رمز بوت تيليجرام (Bot Token) في إعدادات المنصة."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var invOrd = (data.order && typeof data.order === "object") ? data.order : {};
      var invSubId = normRegDigitsGS(data.subscriberId || invOrd.subscriber_id || "");
      var invCustName = String(data.customerName || invOrd.customer_name || "").trim();
      var invTgUser = String(data.telegramUsername || invOrd.telegram_username || "").trim();
      var explicitChatId = String(data.chatId || "").trim();
      var targetChatIdInv = explicitChatId || findTelegramChatIdByAnyGS(ss, invSubId, invCustName, invTgUser);

      if (!targetChatIdInv) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          storeHandled: true,
          needsBotLink: true,
          botUsername: botUsernameInv,
          message: "لم يتم العثور على ربط تيليجرام لهذا العميل بعد. اطلب من العميل تشغيل البوت مرة واحدة أو أدخل Chat ID يدوياً."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var escHtmlInv = function(v) {
        return String(v === undefined || v === null ? "" : v)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      };
      var invCurrency = String(data.currency || "฿");
      var invStoreName = String(data.storeName || "").trim();
      var invItems = Array.isArray(invOrd.items) ? invOrd.items : [];
      var invItemLines = invItems.map(function(it) {
        return "• " + escHtmlInv(it.name || "") +
          (it.variant ? " (" + escHtmlInv(it.variant) + ")" : "") +
          " × " + (Number(it.qty) || 1) +
          " = <b>" + (Number(it.line_total) || 0) + " " + escHtmlInv(invCurrency) + "</b>";
      });
      var invLines = [
        "🧾 <b>فاتورة رقم #" + escHtmlInv(invOrd.id || "—") + "</b>" + (invStoreName ? (" — " + escHtmlInv(invStoreName)) : ""),
        "العميل: <b>" + escHtmlInv(invCustName || "عميل مباشر") + "</b>",
        invItems.length > 0 ? ("\\n<b>الأصناف:</b>\\n" + invItemLines.join("\\n")) : "",
        "",
        "الإجمالي النهائي: <b>" + (Number(invOrd.total) || 0) + " " + escHtmlInv(invCurrency) + "</b>",
        "شكراً لتعاملكم معنا 🌿"
      ].filter(function(x) { return x !== ""; });
      var invMsgText = invLines.join("\\n");

      var sendInvRes = { ok: false, error: "" };
      var rawPdfB64 = String(data.pdfBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
      var rawPngB64 = String(data.pngBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
      if (rawPdfB64) {
        var pdfBytesInv = Utilities.base64Decode(rawPdfB64);
        var pdfBlobInv = Utilities.newBlob(pdfBytesInv, "application/pdf", "invoice-" + String(invOrd.id || "order") + ".pdf");
        sendInvRes = sendTelegramBotDocumentGS(ss, targetChatIdInv, pdfBlobInv, invMsgText);
      } else if (rawPngB64) {
        var pngBytesInv = Utilities.base64Decode(rawPngB64);
        var pngBlobInv = Utilities.newBlob(pngBytesInv, "image/png", "receipt-" + String(invOrd.id || "order") + ".png");
        sendInvRes = sendTelegramBotDocumentGS(ss, targetChatIdInv, pngBlobInv, invMsgText);
      } else {
        sendInvRes = sendTelegramBotMessageGS(ss, targetChatIdInv, invMsgText, "");
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: Boolean(sendInvRes.ok),
        storeHandled: true,
        botUsername: botUsernameInv,
        message: sendInvRes.ok ? "تم إرسال الفاتورة إلى تيليجرام العميل بنجاح." : "",
        error: sendInvRes.ok ? "" : (sendInvRes.error || "تعذر الإرسال عبر بوت تيليجرام.")
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "update_store_order_status") {
      var uOrdId = String(data.orderId || "").trim();
      var uOrdStatus = String(data.status || "pending").trim();
      var ordSheetU = getStoreOrdersSheetGS(ss);
      if (ordSheetU.getLastRow() >= 2) {
        var oRowsU = ordSheetU.getRange(2, 1, ordSheetU.getLastRow() - 1, 1).getValues();
        for (var oiU = 0; oiU < oRowsU.length; oiU++) {
          if (String(oRowsU[oiU][0] || "").trim() === uOrdId) {
            ordSheetU.getRange(oiU + 2, 16).setValue(uOrdStatus);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        message: "تم تحديث حالة الطلب بنجاح."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "update_store_order_visibility") {
      var vOrdId = String(data.orderId || "").trim();
      var vHidden = Boolean(data.isHidden);
      var ordSheetV = getStoreOrdersSheetGS(ss);
      if (ordSheetV.getLastRow() >= 2) {
        var oRowsV = ordSheetV.getRange(2, 1, ordSheetV.getLastRow() - 1, 1).getValues();
        for (var oiV = 0; oiV < oRowsV.length; oiV++) {
          if (String(oRowsV[oiV][0] || "").trim() === vOrdId) {
            ordSheetV.getRange(oiV + 2, 18).setValue(vHidden ? "true" : "false");
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        message: vHidden ? "تم إخفاء الطلب." : "تم إظهار الطلب."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_store_order") {
      var delOrdId = String(data.orderId || "").trim();
      var ordSheetD = getStoreOrdersSheetGS(ss);
      if (ordSheetD.getLastRow() >= 2) {
        var oRowsD = ordSheetD.getRange(2, 1, ordSheetD.getLastRow() - 1, 1).getValues();
        for (var oiD = oRowsD.length - 1; oiD >= 0; oiD--) {
          if (String(oRowsD[oiD][0] || "").trim() === delOrdId) {
            ordSheetD.deleteRow(oiD + 2);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        message: "تم حذف الطلب من ورقة متجر_الطلبات."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "update_store_order_admin_discount") {
      var adOrdId = String(data.orderId || "").trim();
      var adVal = Math.max(0, Number(data.adminDiscount) || 0);
      var adReason = String(data.adminDiscountReason || "").trim();
      var ordSheetAD = getStoreOrdersSheetGS(ss);
      var updatedOrdAD = null;
      var adLock = LockService.getScriptLock();
      adLock.waitLock(10000);
      try {
        if (ordSheetAD.getLastRow() >= 2) {
          var adRows = ordSheetAD.getRange(2, 1, ordSheetAD.getLastRow() - 1, Math.max(27, ordSheetAD.getLastColumn())).getValues();
          for (var adi = 0; adi < adRows.length; adi++) {
            if (String(adRows[adi][0] || "").trim() === adOrdId) {
              var subA = Number(adRows[adi][12]) || 0;
              var coupDA = Number(adRows[adi][10]) || 0;
              var subDA = Number(adRows[adi][19]) || 0;
              var delivA = Number(adRows[adi][13]) || 0;
              var remA = Math.max(0, subA - coupDA - subDA);
              var appliedA = Math.min(remA, adVal);
              var nextTotA = Math.max(0, remA - appliedA + delivA);
              ordSheetAD.getRange(adi + 2, 15).setValue(nextTotA);
              ordSheetAD.getRange(adi + 2, 22).setValue(appliedA);
              ordSheetAD.getRange(adi + 2, 23).setValue(adReason);
              var allAfter = readStoreDataGS(ss, true).orders || [];
              for (var afi = 0; afi < allAfter.length; afi++) {
                if (allAfter[afi].id === adOrdId) {
                  updatedOrdAD = allAfter[afi];
                  break;
                }
              }
              break;
            }
          }
        }
      } finally {
        adLock.releaseLock();
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        order: updatedOrdAD,
        message: "تم تحديث الخصم الإداري وصافي الفاتورة بنجاح."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "add_store_expense") {
      var expIn = data.expense || {};
      var expSheetA = getStoreExpensesSheetGS(ss);
      var expObjA = {
        id: String(expIn.id || ("EXP-" + (100 + expSheetA.getLastRow() + 1))),
        date: String(expIn.date || "").trim() || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Bangkok", "yyyy-MM-dd"),
        category: String(expIn.category || "مصروفات تشغيلية").trim(),
        description: String(expIn.description || "").trim(),
        amount: Math.max(0, Number(expIn.amount) || 0),
        recorded_by: String(expIn.recorded_by || "").trim(),
        created_at: String(expIn.created_at || new Date().toISOString())
      };
      expSheetA.appendRow([expObjA.id, expObjA.date, expObjA.category, expObjA.description, expObjA.amount, expObjA.recorded_by, expObjA.created_at]);
      try {
        expSheetA.getRange(expSheetA.getLastRow(), 2).setNumberFormat("@");
      } catch (efErr) {}
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        expense: expObjA,
        message: "تم تسجيل المصروف في ورقة متجر_المصروفات."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "delete_store_expense") {
      var delExpId = String(data.expenseId || "").trim();
      var expSheetD = getStoreExpensesSheetGS(ss);
      if (expSheetD.getLastRow() >= 2) {
        var eRowsD = expSheetD.getRange(2, 1, expSheetD.getLastRow() - 1, 1).getValues();
        for (var exdi = eRowsD.length - 1; exdi >= 0; exdi--) {
          if (String(eRowsD[exdi][0] || "").trim() === delExpId) {
            expSheetD.deleteRow(exdi + 2);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        message: "تم حذف المصروف من ورقة متجر_المصروفات."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "submit_store_program_enrollment") {
      var spName = String(data.studentName || "").trim();
      var spPhone = normRegDigitsGS(data.phone || "");
      var spIdInput = normRegDigitsGS(data.studentId || "");
      var spCardId = String(data.programCardId || "").trim();
      var spTitle = String(data.programTitle || "").trim();
      var spTargetProgId = String(data.targetProgramId || "").trim();
      var spPayMethod = String(data.paymentMethod || "free").trim();
      var spBankRef = String(data.bankReference || "").trim();
      var spPricePaid = Number(data.pricePaid) || 0;
      var spCurrency = String(data.currency || "ر.س");
      var spTgUser = String(data.telegramUsername || "").trim();
      var spNote = String(data.notes || "").trim();

      if (!spName || !spPhone) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          storeHandled: true,
          error: "يرجى إدخال الاسم الكامل ورقم الجوال."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var rSheetSP = getIDRegistrantsSheet(ss);
      var allRegsSP = readAllRegistrantsGS(rSheetSP);
      var existingRegSP = null;
      if (spIdInput) {
        for (var rsi = 0; rsi < allRegsSP.length; rsi++) {
          if (allRegsSP[rsi].id === spIdInput) {
            existingRegSP = allRegsSP[rsi];
            break;
          }
        }
      }

      var prSheetSP = getProgramRequestsSheetGS(ss);
      var spReqId = "ENR-" + new Date().getTime().toString().slice(-6);
      var nowSP = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Riyadh", "yyyy/MM/dd HH:mm");
      var extraStoreMeta = {
        phone: spPhone,
        telegramUsername: spTgUser,
        paymentMethod: spPayMethod,
        bankReference: spBankRef,
        pricePaid: spPricePaid,
        source: "store"
      };
      var statusDescSP = spPricePaid > 0
        ? ("تسجيل مدفوع من المتجر (" + spPricePaid + " " + spCurrency + ") · قيد المراجعة")
        : "تسجيل من المتجر · قيد المراجعة";

      prSheetSP.appendRow([
        spReqId,
        nowSP,
        existingRegSP ? existingRegSP.id : "NEW",
        spName,
        existingRegSP ? (existingRegSP.programId || "") : "",
        spCardId,
        spTitle,
        spTargetProgId,
        "pending",
        statusDescSP,
        spNote,
        "",
        JSON.stringify(extraStoreMeta)
      ]);

      // تقليص المقاعد المتبقية بمقدار 1 في ورقة محتوى_البوابة_العامة إن أمكن
      var pDataSP = readPortalDataGS(ss);
      if (pDataSP && Array.isArray(pDataSP.items)) {
        var seatsChanged = false;
        for (var psi = 0; psi < pDataSP.items.length; psi++) {
          if (pDataSP.items[psi].id === spCardId && pDataSP.items[psi].seatsLeft !== undefined && pDataSP.items[psi].seatsLeft > 0) {
            pDataSP.items[psi].seatsLeft = Math.max(0, Number(pDataSP.items[psi].seatsLeft) - 1);
            seatsChanged = true;
            break;
          }
        }
        if (seatsChanged) writePortalDataGS(ss, pDataSP);
      }

      var tgNotifiedSP = false;
      var tgCfgSP = readTelegramConfigGS(ss);
      if (tgCfgSP.botToken && tgCfgSP.adminChatId) {
        var payLabelSP = spPayMethod === "free" ? "مجاني" : (spPayMethod === "bank_transfer" ? "تحويل بنكي" : "الدفع عند الاستلام");
        var priceTxtSP = (spPricePaid > 0 ? (spPricePaid + " " + spCurrency) : "مجاني") + " · " + payLabelSP + (spBankRef ? (" (" + spBankRef + ")") : "");
        var spNoteFull = [spNote, spTgUser ? ("تيليغرام: " + spTgUser) : ""].filter(Boolean).join(" · ") || "لا توجد ملاحظة";
        var spAdmObj = renderTelegramTemplateGS(ss, tgCfgSP, "admin_store_program_enroll", {
          requestId: spReqId,
          programName: spTitle,
          studentName: spName,
          studentId: existingRegSP ? ("ID: " + existingRegSP.id) : "متقدم جديد",
          phone: spPhone,
          priceLabel: priceTxtSP,
          notes: spNoteFull
        });
        if (spAdmObj.enabled && sendTelegramBotMessageGS(ss, tgCfgSP.adminChatId, spAdmObj.text, "").ok) {
          tgNotifiedSP = true;
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        storeHandled: true,
        requestId: spReqId,
        registrationId: existingRegSP ? existingRegSP.id : "NEW",
        student: existingRegSP || undefined,
        telegramNotified: tgNotifiedSP
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0) جلب قائمة المشتركين من ورقة "ID registrants" مع بيانات الحالة والأجهزة وإجبار الموقع والبرنامج والفصل ورابط الدخول
    if (data.action === "get_registrants" || data.action === "verify_student") {
      var regSheet = getIDRegistrantsSheet(ss);
      var rows = readAllRegistrantsGS(regSheet).map(function(r) {
        return {
          id: r.id,
          name: r.name,
          status: r.status,
          maxDevices: r.maxDevices,
          devices: r.devices,
          requireLocation: Boolean(r.requireLocation),
          directLoginUrl: r.directLoginUrl || "",
          qrImageUrl: r.qrImageUrl || "",
          programId: r.programId || "",
          classroomId: r.classroomId || "",
          telegramDirectUrl: r.telegramDirectUrl || "",
          telegramQrImageUrl: r.telegramQrImageUrl || "",
          telegramLinked: Boolean(findStudentTelegramChatIdGS(ss, r.id, r.name)),
          photoUrl: r.photoUrl || "",
          handwrittenNameUrl: r.handwrittenNameUrl || "",
          email: r.email || "",
          preferredLang: r.preferredLang || "ar"
        };
      });
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        supportsDeviceSecurity: true,
        registrants: rows
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-أ) التحقق الآمن من دخول الطالب مع تفعيل الحالة والحد الأقصى للأجهزة وإجبار/تحديد الموقع الجغرافي
    if (data.action === "verify_student_login") {
      var regSheet = getIDRegistrantsSheet(ss);
      var allRegs = readAllRegistrantsGS(regSheet);
      var cleanInId = normRegDigitsGS(data.studentId || data.id || "");
      var normInName = normRegArabicGS(data.studentName || data.name || "");
      var deviceId = String(data.deviceId || "").trim();

      var matchedRow = null;
      var idOnlyMatch = null;
      var nameOnlyMatch = null;
      for (var ri = 0; ri < allRegs.length; ri++) {
        var item = allRegs[ri];
        var sameId = item.id === cleanInId;
        var sameName = normRegArabicGS(item.name) === normInName;
        if (sameId && sameName) {
          matchedRow = item;
          break;
        }
        if (sameId && !idOnlyMatch) idOnlyMatch = item;
        if (sameName && !nameOnlyMatch) nameOnlyMatch = item;
      }

      if (!matchedRow) {
        var errMsg = "عفواً، لم يتم العثور على هذا الاسم والرقم في ورقة (ID registrants). تأكد من صحة البيانات.";
        if (idOnlyMatch) {
          errMsg = "رقم ID موجود ولكن الاسم غير مطابق للاسم المسجل في ورقة ID registrants (" + idOnlyMatch.name + ").";
        } else if (nameOnlyMatch) {
          errMsg = "الاسم مسجل ولكن رقم ID غير مطابق للرقم المسجل له في ورقة (ID registrants).";
        }
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          loginCheckHandled: true,
          errorCode: "INVALID_CREDENTIALS",
          error: errMsg
        })).setMimeType(ContentService.MimeType.JSON);
      }

      if (isRegistrantDisabledGS(matchedRow.status)) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          loginCheckHandled: true,
          errorCode: "ACCOUNT_DISABLED",
          error: "تم تعطيل هذا الحساب. يرجى التواصل مع الإدارة."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var hasCoords = data.lat !== null && data.lat !== undefined && data.lat !== ""
        && data.lng !== null && data.lng !== undefined && data.lng !== ""
        && !isNaN(Number(data.lat)) && !isNaN(Number(data.lng));

      if (matchedRow.requireLocation && !hasCoords) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          loginCheckHandled: true,
          errorCode: "LOCATION_REQUIRED",
          error: "هذا الحساب يتطلب تفعيل وتحديد الموقع الجغرافي (Location) للدخول. يرجى السماح بصلاحية الموقع والمحاولة مرة أخرى."
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var maxDev = Math.max(1, Number(matchedRow.maxDevices) || 1);
      var devList = Array.isArray(matchedRow.devices) ? matchedRow.devices.slice() : [];
      if (deviceId) {
        var locLabel = reverseGeocodeLocGS(data.lat, data.lng);
        var nowStamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || "Asia/Riyadh", "yyyy-MM-dd HH:mm");
        var devIdx = -1;
        for (var di = 0; di < devList.length; di++) {
          if (String(devList[di].deviceId || "") === deviceId) {
            devIdx = di;
            break;
          }
        }
        if (devIdx !== -1) {
          devList[devIdx].lastLogin = nowStamp;
          if (locLabel && locLabel !== "غير متاح") {
            devList[devIdx].location = locLabel;
          } else if (!devList[devIdx].location) {
            devList[devIdx].location = "غير متاح";
          }
        } else {
          if (devList.length >= maxDev) {
            return ContentService.createTextOutput(JSON.stringify({
              success: false,
              loginCheckHandled: true,
              errorCode: "DEVICE_LIMIT_EXCEEDED",
              error: "تم تجاوز الحد الأقصى لعدد الأجهزة المسموحة (" + maxDev + " جهاز/أجهزة). يرجى التواصل مع المعلم لتصفير الأجهزة."
            })).setMimeType(ContentService.MimeType.JSON);
          }
          devList.push({
            deviceId: deviceId,
            location: locLabel,
            lastLogin: nowStamp
          });
        }
        regSheet.getRange(matchedRow.rowNumber, 5).setValue(JSON.stringify(devList));
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        loginCheckHandled: true,
        student: {
          id: matchedRow.id,
          name: matchedRow.name,
          status: matchedRow.status,
          maxDevices: maxDev,
          devices: devList,
          requireLocation: Boolean(matchedRow.requireLocation),
          directLoginUrl: matchedRow.directLoginUrl || "",
          qrImageUrl: matchedRow.qrImageUrl || "",
          programId: matchedRow.programId || "",
          classroomId: matchedRow.classroomId || "",
          telegramDirectUrl: matchedRow.telegramDirectUrl || "",
          telegramQrImageUrl: matchedRow.telegramQrImageUrl || "",
          telegramLinked: Boolean(findStudentTelegramChatIdGS(ss, matchedRow.id, matchedRow.name)),
          photoUrl: matchedRow.photoUrl || "",
          handwrittenNameUrl: matchedRow.handwrittenNameUrl || "",
          email: matchedRow.email || "",
          preferredLang: matchedRow.preferredLang || "ar"
        }
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ب) إنشاء وتجهيز ورقة "ID registrants" أو إضافة مشترك
    if (data.action === "init_registrants_sheet" || data.action === "add_registrant") {
      if (data.appBaseUrl) saveAppBaseUrlGS(data.appBaseUrl);
      var regSheet = getIDRegistrantsSheet(ss);
      var activeBaseUrl = String(data.appBaseUrl || getAppBaseUrlGS() || "").trim();
      var activeBotReg = String(readTelegramConfigGS(ss).botUsername || data.botUsername || "").replace(/^@/, "").trim();

      if (data.id && data.name) {
        var newId = normRegDigitsGS(data.id);
        var newName = String(data.name).trim();
        var newStatus = String(data.status || "مفعّل").trim() || "مفعّل";
        var newMax = Math.max(1, Math.min(10, Number(data.maxDevices) || 1));
        var newReqLoc = isLocationRequiredGS(data.requireLocation) ? "إجبار" : "مسموح";
        var newProgId = String(data.programId || "").trim();
        var newClsId = String(data.classroomId || "").trim();
        var newPhotoUrl = String(data.photoUrl || "").trim();
        var newHwNameUrl = String(data.handwrittenNameUrl || "").trim();
        var newEmailAddr = String(data.email || "").trim();
        var newPrefLang = normPreferredLangGS(data.preferredLang || "ar");
        var existingRows = readAllRegistrantsGS(regSheet);
        var existingRow = null;
        for (var k = 0; k < existingRows.length; k++) {
          if (existingRows[k].id === newId) {
            existingRow = existingRows[k];
            break;
          }
        }
        var targetRowNum;
        if (existingRow) {
          targetRowNum = existingRow.rowNumber;
          regSheet.getRange(targetRowNum, 1, 1, 4).setValues([[newId, newName, newStatus, newMax]]);
          regSheet.getRange(targetRowNum, 6).setValue(newReqLoc);
          regSheet.getRange(targetRowNum, 9).setValue(newProgId);
          regSheet.getRange(targetRowNum, 12).setValue(newClsId);
          if (data.photoUrl !== undefined) regSheet.getRange(targetRowNum, 13).setValue(newPhotoUrl);
          if (data.handwrittenNameUrl !== undefined) regSheet.getRange(targetRowNum, 14).setValue(newHwNameUrl);
          if (data.email !== undefined) regSheet.getRange(targetRowNum, 15).setValue(newEmailAddr);
          if (data.preferredLang !== undefined) regSheet.getRange(targetRowNum, 16).setValue(newPrefLang);
        } else {
          regSheet.appendRow([newId, newName, newStatus, newMax, "[]", newReqLoc, "", "", newProgId, "", "", newClsId, newPhotoUrl, newHwNameUrl, newEmailAddr, newPrefLang]);
          targetRowNum = regSheet.getLastRow();
        }
        syncRegistrantLinkAndQrCellsGS(regSheet, targetRowNum, newId, newName, activeBaseUrl, activeBotReg);
      } else if (data.action === "init_registrants_sheet") {
        // تعبئة الأعمدة الناقصة لجميع الصفوف الحالية
        var allToUpgrade = readAllRegistrantsGS(regSheet);
        for (var ui = 0; ui < allToUpgrade.length; ui++) {
          var uRow = allToUpgrade[ui];
          var curReqVal = String(regSheet.getRange(uRow.rowNumber, 6).getValue() || "").trim();
          if (!curReqVal) {
            regSheet.getRange(uRow.rowNumber, 6).setValue("مسموح");
          }
          var curLangVal = String(regSheet.getRange(uRow.rowNumber, 16).getValue() || "").trim();
          if (!curLangVal) {
            regSheet.getRange(uRow.rowNumber, 16).setValue("ar");
          }
          syncRegistrantLinkAndQrCellsGS(regSheet, uRow.rowNumber, uRow.id, uRow.name, activeBaseUrl, activeBotReg);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        registrantHandled: true,
        message: "تم إعداد وحفظ ورقة ID registrants بالأعمدة الـ 16 بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-د) تعديل بيانات مشترك (ID، الاسم، الحالة، عدد الأجهزة، إجبار الموقع، البرنامج، الفصل، الصور، الإيميل، اللغة المفضلة، الرابط وQR)
    if (data.action === "update_registrant") {
      if (data.appBaseUrl) saveAppBaseUrlGS(data.appBaseUrl);
      var regSheet = getIDRegistrantsSheet(ss);
      var rows = readAllRegistrantsGS(regSheet);
      var origId = normRegDigitsGS(data.originalId || data.id || "");
      var targetRow = null;
      for (var k = 0; k < rows.length; k++) {
        if (rows[k].id === origId) {
          targetRow = rows[k];
          break;
        }
      }
      if (!targetRow) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          registrantHandled: true,
          error: "لم يتم العثور على المشترك لتعديله."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var nextId = normRegDigitsGS(data.id || targetRow.id);
      var nextName = String(data.name || targetRow.name).trim();
      var nextStatus = String(data.status || targetRow.status || "مفعّل").trim();
      var nextMax = Math.max(1, Math.min(10, Number(data.maxDevices) || targetRow.maxDevices || 1));
      var nextReqLoc = data.requireLocation !== undefined
        ? (isLocationRequiredGS(data.requireLocation) ? "إجبار" : "مسموح")
        : (targetRow.requireLocation ? "إجبار" : "مسموح");
      var nextProgId = data.programId !== undefined
        ? String(data.programId || "").trim()
        : (targetRow.programId || "");
      var nextClsId = data.classroomId !== undefined
        ? String(data.classroomId || "").trim()
        : (targetRow.classroomId || "");
      var nextPhotoUrl = data.photoUrl !== undefined
        ? String(data.photoUrl || "").trim()
        : (targetRow.photoUrl || "");
      var nextHwNameUrl = data.handwrittenNameUrl !== undefined
        ? String(data.handwrittenNameUrl || "").trim()
        : (targetRow.handwrittenNameUrl || "");
      var nextEmailVal = data.email !== undefined
        ? String(data.email || "").trim()
        : (targetRow.email || "");
      var nextLangVal = data.preferredLang !== undefined
        ? normPreferredLangGS(data.preferredLang)
        : (targetRow.preferredLang || "ar");
      regSheet.getRange(targetRow.rowNumber, 1, 1, 4).setValues([[nextId, nextName, nextStatus, nextMax]]);
      regSheet.getRange(targetRow.rowNumber, 6).setValue(nextReqLoc);
      regSheet.getRange(targetRow.rowNumber, 9).setValue(nextProgId);
      regSheet.getRange(targetRow.rowNumber, 12).setValue(nextClsId);
      regSheet.getRange(targetRow.rowNumber, 13, 1, 4).setValues([[nextPhotoUrl, nextHwNameUrl, nextEmailVal, nextLangVal]]);
      var activeBaseUrlUpd = String(data.appBaseUrl || getAppBaseUrlGS() || "").trim();
      var activeBotUpd = String(readTelegramConfigGS(ss).botUsername || data.botUsername || "").replace(/^@/, "").trim();
      syncRegistrantLinkAndQrCellsGS(regSheet, targetRow.rowNumber, nextId, nextName, activeBaseUrlUpd, activeBotUpd);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        registrantHandled: true,
        message: "تم تحديث بيانات المشترك بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-د2) تحديث اللغة المفضلة للطالب فقط (عند تغيير لغة الموقع)
    if (data.action === "update_registrant_lang") {
      var regSheetL = getIDRegistrantsSheet(ss);
      var rowsL = readAllRegistrantsGS(regSheetL);
      var tidL = normRegDigitsGS(data.id || data.studentId || "");
      var nextLangOnly = normPreferredLangGS(data.preferredLang || "ar");
      for (var kl = 0; kl < rowsL.length; kl++) {
        if (rowsL[kl].id === tidL) {
          regSheetL.getRange(rowsL[kl].rowNumber, 16).setValue(nextLangOnly);
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            registrantHandled: true,
            preferredLang: nextLangOnly
          })).setMimeType(ContentService.MimeType.JSON);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        registrantHandled: true,
        error: "لم يتم العثور على المشترك."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-هـ) تصفير الأجهزة المسجلة لمشترك
    if (data.action === "reset_registrant_devices") {
      var regSheet = getIDRegistrantsSheet(ss);
      var rows = readAllRegistrantsGS(regSheet);
      var targetId = normRegDigitsGS(data.id || "");
      var targetRow = null;
      for (var k = 0; k < rows.length; k++) {
        if (rows[k].id === targetId) {
          targetRow = rows[k];
          break;
        }
      }
      if (!targetRow) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          registrantHandled: true,
          error: "لم يتم العثور على المشترك."
        })).setMimeType(ContentService.MimeType.JSON);
      }
      regSheet.getRange(targetRow.rowNumber, 5).setValue("[]");
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        registrantHandled: true,
        message: "تم تصفير جميع الأجهزة المسجلة للطالب بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-و) حذف مشترك من ورقة "ID registrants"
    if (data.action === "delete_registrant") {
      var regSheet = getIDRegistrantsSheet(ss);
      var rows = readAllRegistrantsGS(regSheet);
      var targetId = normRegDigitsGS(data.id || "");
      for (var k = rows.length - 1; k >= 0; k--) {
        if (rows[k].id === targetId) {
          regSheet.deleteRow(rows[k].rowNumber);
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            registrantHandled: true,
            message: "تم حذف المشترك من الشيت بنجاح"
          })).setMimeType(ContentService.MimeType.JSON);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        registrantHandled: true,
        error: "لم يتم العثور على المشترك لحذفه."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ج) حفظ الترجمات في ورقة "الترجمة" وتحديث النصوص في ورقة "الرئيسية"
    if (data.action === "save_translations") {
      var tSheet = ss.getSheetByName("الترجمة") || ss.getSheetByName("Translations");
      if (!tSheet) {
        tSheet = ss.insertSheet("الترجمة");
        tSheet.getRange(1, 1, 1, 5).setValues([["المعرف (Key)", "القسم (Category)", "النص العربي (Arabic)", "الترجمة التايلاندية (Thai)", "الترجمة الإنجليزية (English)"]]);
        tSheet.getRange(1, 1, 1, 5).setBackground("#e0e7ff").setFontWeight("bold");
      }
      var tItems = data.items || [];
      if (tItems.length > 0) {
        if (tSheet.getLastRow() > 1) {
          tSheet.getRange(2, 1, tSheet.getLastRow() - 1, 5).clearContent();
        }
        var tRows = tItems.map(function(item) {
          return [item.id, item.category || "", item.ar || "", item.th || "", item.en || ""];
        });
        tSheet.getRange(2, 1, tRows.length, 5).setValues(tRows);

        // مزامنة النصوص مع ورقة "الرئيسية" وورقة "الدروس" (العامود 6 المعنى، والعامود 7 المخرج)
        var hSheet = ss.getSheetByName("الرئيسية");
        var lSheet = ss.getSheetByName("الدروس");
        for (var k = 0; k < tItems.length; k++) {
          var itm = tItems[k];
          if (hSheet) {
            if (itm.id === "nav_platform_title") hSheet.getRange(3, 2).setValue(itm.ar || "");
            if (itm.id === "nav_platform_subtitle") hSheet.getRange(4, 2).setValue(itm.ar || "");
            if (itm.id === "home_card_title") hSheet.getRange(23, 2).setValue(itm.ar || "");
            if (itm.id === "home_card_subtitle") hSheet.getRange(24, 2).setValue(itm.ar || "");
            if (itm.id === "home_card_extra1") hSheet.getRange(25, 2).setValue(itm.ar || "");
            if (itm.id === "home_card_extra2") hSheet.getRange(26, 2).setValue(itm.ar || "");
            if (itm.id === "home_card_extra3") hSheet.getRange(27, 2).setValue(itm.ar || "");
          }
          if (lSheet && itm.id && itm.id.indexOf("lesson_") === 0) {
            var isMeaning = itm.id.indexOf("_meaning") !== -1;
            var isMakhraj = itm.id.indexOf("_makhraj") !== -1;
            var targetWord = itm.id.replace("lesson_", "").replace("_meaning", "").replace("_makhraj", "");
            if (targetWord && (isMeaning || isMakhraj)) {
              var lData = lSheet.getDataRange().getValues();
              for (var lr = 1; lr < lData.length; lr++) {
                var lRow = lData[lr];
                for (var lc = 1; lc < lRow.length; lc += 8) {
                  var wVal = String(lRow[lc + 4] || "").trim();
                  if (wVal && (wVal === targetWord || wVal.replace(/[\u064B-\u065F\u0670]/g, '') === targetWord.replace(/[\u064B-\u065F\u0670]/g, ''))) {
                    if (isMeaning) lSheet.getRange(lr + 1, lc + 5 + 1).setValue(itm.ar || "");
                    if (isMakhraj) lSheet.getRange(lr + 1, lc + 6 + 1).setValue(itm.ar || "");
                  }
                }
              }
            }
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: "تم حفظ الترجمات بنجاح في ورقة الترجمة وتحديث ورقة الرئيسية" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (0-د) تصدير ونقل كافة مواضيع وتمارين وصل الكلمات دفعة واحدة إلى ورقة "وصل" (4 أعمدة لكل تمرين)
    if (data.action === "export_matching_curriculum") {
      var mSheet = getMatchingSheet(ss);
      var subjectsArr = data.subjects || [];
      if (!Array.isArray(subjectsArr)) subjectsArr = [];

      var maxEx = 10;
      for (var s = 0; s < subjectsArr.length; s++) {
        if (subjectsArr[s].exercises && subjectsArr[s].exercises.length > maxEx) {
          maxEx = subjectsArr[s].exercises.length;
        }
      }

      // بناء صف العناوين: A = موضوع الدرس | ثم لكل تمرين 4 أعمدة (السؤال | اليمين | اليسار | الإعدادات)
      var headers = ["موضوع الدرس"];
      for (var ex = 1; ex <= maxEx; ex++) {
        headers.push("السؤال " + ex);
        headers.push("الكلمات في اليمين " + ex + " ( | )");
        headers.push("الكلمات في اليسار " + ex + " ( | )");
        headers.push("إعدادات التمرين " + ex);
      }

      // مسح المحتويات السابقة لإعادة كتابة الهيكل المعتمد بدقة
      mSheet.clearContents();
      mSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      mSheet.getRange(1, 1, 1, headers.length).setBackground("#6b21a8").setFontColor("#ffffff").setFontWeight("bold");

      var dataRows = [];
      var totalExCount = 0;
      for (var i = 0; i < subjectsArr.length; i++) {
        var subj = subjectsArr[i];
        var row = [String(subj.subjectName || "").trim()];
        var exercises = subj.exercises || [];
        for (var e = 0; e < maxEx; e++) {
          if (e < exercises.length) {
            var exItem = exercises[e];
            row.push(String(exItem.questionText || "").trim());
            row.push(String(exItem.rightWords || "").trim());
            row.push(String(exItem.leftWords || "").trim());
            row.push(String(exItem.settingsString || "").trim());
            totalExCount++;
          } else {
            row.push("", "", "", "");
          }
        }
        dataRows.push(row);
      }

      if (dataRows.length > 0) {
        mSheet.getRange(2, 1, dataRows.length, headers.length).setValues(dataRows);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم تصدير " + subjectsArr.length + " مواضيع و " + totalExCount + " تمارين بنجاح إلى ورقة (وصل)",
        count: totalExCount
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-د-2) حفظ أو تحديث تمرين وصل الكلمات في ورقة "وصل" (4 أعمدة لكل تمرين)
    if (data.action === "save_matching_exercise") {
      var mSheet = getMatchingSheet(ss);
      var subjName = String(data.subjectName || data.subject || "").trim();
      var exIdx = parseInt(data.exerciseNumber || data.exerciseIndex || 1);
      var qText = String(data.questionText || "").trim();
      var rWords = String(data.rightWords || "").trim();
      var lWords = String(data.leftWords || "").trim();
      var sStr = String(data.settingsString || data.settings || "").trim();
      
      var lastR = mSheet.getLastRow();
      var targetRow = -1;
      if (lastR > 1) {
        var sVals = mSheet.getRange(2, 1, lastR - 1, 1).getValues();
        for (var i = 0; i < sVals.length; i++) {
          if (String(sVals[i][0] || "").trim() === subjName) {
            targetRow = i + 2;
            break;
          }
        }
      }
      if (targetRow === -1) {
        targetRow = lastR + 1;
        mSheet.getRange(targetRow, 1).setValue(subjName);
      }
      
      var startCol = 2 + (exIdx - 1) * 4;
      mSheet.getRange(targetRow, startCol, 1, 4).setValues([[qText, rWords, lWords, sStr]]);
      
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم حفظ تمرين الوصل في ورقة (وصل) بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-هـ) تسجيل نتائج إجابة تمرين الوصل في ورقة "answers 2"
    if (data.action === "submit_matching_answer") {
      var a2Sheet = getAnswers2Sheet(ss);
      var timestamp = data.timestamp || new Date().toLocaleString("ar-SA");
      var sId = String(data.studentId || "").trim();
      var sName = String(data.studentName || "").trim();
      var subj = String(data.lessonSubject || data.subjectName || data.subject || "").trim();
      var exIdx = parseInt(data.exerciseIndex || data.exerciseNumber || 1);
      var formula = String(data.resultFormula || data.summaryString || "").trim();
      var compStatus = String(data.completionStatus || "").trim();

      var lastR = a2Sheet.getLastRow();
      var foundRow = -1;
      if (lastR > 1) {
        var rows = a2Sheet.getRange(2, 2, lastR - 1, 3).getValues();
        for (var r = 0; r < rows.length; r++) {
          var rId = String(rows[r][0] || "").trim();
          var rName = String(rows[r][1] || "").trim();
          var rSubj = String(rows[r][2] || "").trim();
          if ((sId && rId === sId && rSubj === subj) || (rName === sName && rSubj === subj)) {
            foundRow = r + 2;
            break;
          }
        }
      }

      var exCol = 6 + (exIdx - 1);
      if (foundRow > 0) {
        a2Sheet.getRange(foundRow, 1).setValue(timestamp);
        if (sId) a2Sheet.getRange(foundRow, 2).setValue(sId);
        if (sName) a2Sheet.getRange(foundRow, 3).setValue(sName);
        if (subj) a2Sheet.getRange(foundRow, 4).setValue(subj);
        if (compStatus) a2Sheet.getRange(foundRow, 5).setValue(compStatus);
        a2Sheet.getRange(foundRow, exCol).setValue(formula);
      } else {
        var newRow = [timestamp, sId, sName, subj, compStatus];
        while (newRow.length < 5 + exIdx) {
          newRow.push("");
        }
        newRow[5 + (exIdx - 1)] = formula;
        a2Sheet.appendRow(newRow);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم تسجيل إجابة تمرين الوصل في ورقة (answers 2) بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-و) تصدير كافة مواضيع وتمارين الإملاء دفعة واحدة إلى ورقة "كلمات" (4 أعمدة لكل تمرين)
    if (data.action === "export_dictation_curriculum") {
      var wSheet = getWordsSheet(ss);
      var subjectsArr = data.subjects || [];
      if (!Array.isArray(subjectsArr)) subjectsArr = [];

      var maxEx = 10;
      for (var s = 0; s < subjectsArr.length; s++) {
        if (subjectsArr[s].exercises && subjectsArr[s].exercises.length > maxEx) {
          maxEx = subjectsArr[s].exercises.length;
        }
      }

      var headers = ["موضوع الدرس"];
      for (var ex = 1; ex <= maxEx; ex++) {
        headers.push("السؤال " + ex);
        headers.push("الحروف والكلمات المشتتة " + ex);
        headers.push("الإجابة الصحيحة " + ex);
        headers.push("الإعدادات " + ex);
      }

      wSheet.clearContents();
      wSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      wSheet.getRange(1, 1, 1, headers.length).setBackground("#0f766e").setFontColor("#ffffff").setFontWeight("bold");

      var dataRows = [];
      var totalExCount = 0;
      for (var i = 0; i < subjectsArr.length; i++) {
        var subj = subjectsArr[i];
        var row = [String(subj.subjectName || "").trim()];
        var exercises = subj.exercises || [];
        for (var e = 0; e < maxEx; e++) {
          if (e < exercises.length) {
            var exItem = exercises[e];
            row.push(String(exItem.questionText || "").trim());
            row.push(String(exItem.scrambledPool || "").trim());
            row.push(String(exItem.correctAnswer || "").trim());
            row.push(String(exItem.settingsString || "").trim());
            totalExCount++;
          } else {
            row.push("", "", "", "");
          }
        }
        dataRows.push(row);
      }

      if (dataRows.length > 0) {
        wSheet.getRange(2, 1, dataRows.length, headers.length).setValues(dataRows);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم تصدير " + subjectsArr.length + " مواضيع و " + totalExCount + " تمارين بنجاح إلى ورقة (كلمات)",
        count: totalExCount
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-و-2) حفظ أو تحديث تمرين إملاء واحد في ورقة "كلمات" (4 أعمدة لكل تمرين)
    if (data.action === "save_dictation_exercise") {
      var wSheet = getWordsSheet(ss);
      var subjName = String(data.subjectName || data.subject || "").trim();
      var exIdx = parseInt(data.exerciseNumber || data.exerciseIndex || 1);
      var qText = String(data.questionText || "").trim();
      var poolStr = String(data.scrambledPool || "").trim();
      var ansStr = String(data.correctAnswer || "").trim();
      var setStr = String(data.settingsString || data.settings || "").trim();

      var lastR = wSheet.getLastRow();
      var targetRow = -1;
      if (lastR > 1) {
        var sVals = wSheet.getRange(2, 1, lastR - 1, 1).getValues();
        for (var i = 0; i < sVals.length; i++) {
          if (String(sVals[i][0] || "").trim() === subjName) {
            targetRow = i + 2;
            break;
          }
        }
      }
      if (targetRow === -1) {
        targetRow = lastR + 1;
        wSheet.getRange(targetRow, 1).setValue(subjName);
      }

      var startCol = 2 + (exIdx - 1) * 4;
      wSheet.getRange(targetRow, startCol, 1, 4).setValues([[qText, poolStr, ansStr, setStr]]);

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم حفظ التمرين في ورقة (كلمات) بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ز) تسجيل نتائج إجابة تمرين الإملاء في ورقة "answers 3"
    if (data.action === "submit_dictation_answer") {
      var a3Sheet = getAnswers3Sheet(ss);
      var timestamp = data.timestamp || new Date().toLocaleString("ar-SA");
      var sId = String(data.studentId || "").trim();
      var sName = String(data.studentName || "").trim();
      var subj = String(data.lessonSubject || data.subjectName || data.subject || "").trim();
      var exIdx = parseInt(data.exerciseIndex || data.exerciseNumber || 1);
      var formula = String(data.resultFormula || data.summaryString || "").trim();
      var compStatus = String(data.completionStatus || "").trim();

      var lastR = a3Sheet.getLastRow();
      var foundRow = -1;
      if (lastR > 1) {
        var rows = a3Sheet.getRange(2, 2, lastR - 1, 3).getValues();
        for (var r = 0; r < rows.length; r++) {
          var rId = String(rows[r][0] || "").trim();
          var rName = String(rows[r][1] || "").trim();
          var rSubj = String(rows[r][2] || "").trim();
          if ((sId && rId === sId && rSubj === subj) || (rName === sName && rSubj === subj)) {
            foundRow = r + 2;
            break;
          }
        }
      }

      var exCol = 6 + (exIdx - 1);
      if (foundRow > 0) {
        a3Sheet.getRange(foundRow, 1).setValue(timestamp);
        if (sId) a3Sheet.getRange(foundRow, 2).setValue(sId);
        if (sName) a3Sheet.getRange(foundRow, 3).setValue(sName);
        if (subj) a3Sheet.getRange(foundRow, 4).setValue(subj);
        if (compStatus) a3Sheet.getRange(foundRow, 5).setValue(compStatus);
        a3Sheet.getRange(foundRow, exCol).setValue(formula);
      } else {
        var newRow = [timestamp, sId, sName, subj, compStatus];
        while (newRow.length < 5 + exIdx) {
          newRow.push("");
        }
        newRow[5 + (exIdx - 1)] = formula;
        a3Sheet.appendRow(newRow);
      }

      notifyTeacherOnSubmissionGS(ss, {
        exerciseType: "dictation",
        studentId: sId,
        studentName: sName,
        lessonSubject: subj,
        itemTitle: "تمرين " + exIdx,
        details: formula
      });

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم تسجيل إجابة تمرين الإملاء في ورقة (answers 3) بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ح) تسجيل عدد محاولات الإعادة لطالب معين في ورقة "سجل_المحاولات"
    if (data.action === "record_retry") {
      var rSheet = getRetriesSheet(ss);
      var rSid = String(data.studentId || "").trim();
      var rSname = String(data.studentName || "").trim();
      var rMode = String(data.mode || "").trim();
      var rExKey = String(data.exerciseKey || "").trim();
      var rCount = parseInt(data.retryCount, 10) || 1;
      var rTime = String(data.timestamp || new Date().toLocaleString("ar-SA")).trim();
      var lastR = rSheet.getLastRow();
      var foundRow = -1;
      if (lastR > 1) {
        var rows = rSheet.getRange(2, 1, lastR - 1, 5).getValues();
        for (var i = 0; i < rows.length; i++) {
          var idMatch = rSid && String(rows[i][0] || "").trim() === rSid;
          var nameMatch = (!rSid || !String(rows[i][0] || "").trim()) && rSname && String(rows[i][1] || "").trim() === rSname;
          if ((idMatch || nameMatch) && String(rows[i][2] || "").trim() === rMode && String(rows[i][3] || "").trim() === rExKey) {
            foundRow = i + 2;
            var existingCnt = parseInt(rows[i][4], 10) || 0;
            if (existingCnt > rCount) rCount = existingCnt;
            break;
          }
        }
      }
      if (foundRow > 0) {
        rSheet.getRange(foundRow, 5, 1, 2).setValues([[rCount, rTime]]);
      } else {
        rSheet.appendRow([rSid, rSname, rMode, rExKey, rCount, rTime]);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, retryCount: rCount }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ط) التمرين الرابع (تمرين الكتابة): مزامنة كل الدروس مع ورقة "ArabicLessons"
    if (data.action === "sync_writing_lessons") {
      var wlSheet = getWritingLessonsSheet(ss);
      var lessonsList = data.lessons || [];
      wlSheet.clearContents();
      var topicsMap = {};
      var topicOrder = [];
      for (var li = 0; li < lessonsList.length; li++) {
        var l = lessonsList[li];
        var top = String(l.topic || "خط النسخ").trim();
        if (!topicsMap[top]) {
          topicsMap[top] = [];
          topicOrder.push(top);
        }
        topicsMap[top].push(l);
      }
      var maxPerTopic = 1;
      for (var ti = 0; ti < topicOrder.length; ti++) {
        if (topicsMap[topicOrder[ti]].length > maxPerTopic) {
          maxPerTopic = topicsMap[topicOrder[ti]].length;
        }
      }
      var wHeaders = ["الموضوع"];
      for (var wi = 1; wi <= Math.max(maxPerTopic, 5); wi++) {
        for (var ws = 0; ws < WRITING_SUB_HEADERS.length; ws++) {
          wHeaders.push("الدرس " + wi + " - " + WRITING_SUB_HEADERS[ws]);
        }
      }
      wlSheet.appendRow(wHeaders);
      wlSheet.getRange(1, 1, 1, wHeaders.length).setBackground("#1e293b").setFontColor("#f8fafc").setFontWeight("bold");
      for (var ti2 = 0; ti2 < topicOrder.length; ti2++) {
        var tName = topicOrder[ti2];
        var rowArr = [tName];
        var tLessons = topicsMap[tName] || [];
        for (var k = 0; k < tLessons.length; k++) {
          var item = tLessons[k];
          rowArr.push(
            item.category || "حروف",
            item.imageUrl || "",
            item.title || "",
            item.arabicAudioText || item.title || "",
            Number(item.repeatCount) || 1,
            item.difficulty || "سهل",
            item.stepsData || ""
          );
        }
        wlSheet.appendRow(rowArr);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        count: lessonsList.length
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ط-2) حفظ أو تحديث درس واحد في ورقة "ArabicLessons"
    if (data.action === "save_writing_lesson") {
      var wlSheet = getWritingLessonsSheet(ss);
      var lessonObj = data.lesson || {};
      var targetTopic = String(lessonObj.topic || "خط النسخ").trim();
      var origTitle = String(data.originalTitle || lessonObj.title || "").trim();
      var newTitle = String(lessonObj.title || "").trim();
      var newValues = [
        lessonObj.category || "حروف",
        lessonObj.imageUrl || "",
        newTitle,
        lessonObj.arabicAudioText || newTitle,
        Number(lessonObj.repeatCount) || 1,
        lessonObj.difficulty || "سهل",
        lessonObj.stepsData || ""
      ];
      var allData = wlSheet.getDataRange().getValues();
      var targetRowIdx = -1;
      for (var r = 1; r < allData.length; r++) {
        if (String(allData[r][0] || "").trim() === targetTopic) {
          targetRowIdx = r + 1;
          break;
        }
      }
      if (targetRowIdx === -1) {
        wlSheet.appendRow([targetTopic].concat(newValues));
        return ContentService.createTextOutput(JSON.stringify({ success: true, status: "success", action: "inserted_new_topic" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var rowData = wlSheet.getRange(targetRowIdx, 1, 1, Math.max(wlSheet.getLastColumn(), 2)).getValues()[0];
      var targetColStart = -1;
      var firstEmptyCol = -1;
      for (var c = 1; c < rowData.length; c += WRITING_COLS_PER_LESSON) {
        var existingTitle = String(rowData[c + 2] || "").trim();
        var existingImg = String(rowData[c + 1] || "").trim();
        if (existingTitle === origTitle || (origTitle === newTitle && existingTitle === newTitle)) {
          targetColStart = c + 1;
          break;
        }
        if (firstEmptyCol === -1 && !existingTitle && !existingImg) {
          firstEmptyCol = c + 1;
        }
      }
      if (targetColStart === -1) {
        targetColStart = firstEmptyCol !== -1 ? firstEmptyCol : rowData.length + 1;
      }
      var neededSlot = Math.ceil((targetColStart - 1) / WRITING_COLS_PER_LESSON);
      ensureWritingLessonsHeaderLength(wlSheet, neededSlot);
      wlSheet.getRange(targetRowIdx, targetColStart, 1, WRITING_COLS_PER_LESSON).setValues([newValues]);
      return ContentService.createTextOutput(JSON.stringify({ success: true, status: "success", action: "updated" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ط-3) حذف درس من ورقة "ArabicLessons"
    if (data.action === "delete_writing_lesson") {
      var wlSheet = getWritingLessonsSheet(ss);
      var delTopic = String(data.topic || "").trim();
      var delTitle = String(data.title || "").trim();
      var allData = wlSheet.getDataRange().getValues();
      for (var r = 1; r < allData.length; r++) {
        if (!delTopic || String(allData[r][0] || "").trim() === delTopic) {
          for (var c = 1; c < allData[r].length; c += WRITING_COLS_PER_LESSON) {
            if (String(allData[r][c + 2] || "").trim() === delTitle) {
              wlSheet.getRange(r + 1, c + 1, 1, WRITING_COLS_PER_LESSON).clearContent();
              return ContentService.createTextOutput(JSON.stringify({ success: true, status: "success" }))
                .setMimeType(ContentService.MimeType.JSON);
            }
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, status: "success" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ي) تسجيل إجابة تمرين الكتابة مع رفع صورة الرسم في Google Drive وتخزينها في ورقة "answers 4"
    if (data.action === "submit_writing_answer") {
      var wSid = String(data.studentId || "").trim();
      var wSname = String(data.studentName || "").trim();
      var wTopic = String(data.topic || "خط النسخ").trim();
      var wSlot = Math.max(1, parseInt(data.slotIndex, 10) || 1);
      var wCat = String(data.category || "حروف").trim();
      var wText = String(data.text || "").trim();
      var wScore = Number(data.score) || 0;
      var wDetails = String(data.details || "").trim();
      var wImgB64 = String(data.imageBase64 || "").trim();
      var wTotal = Math.max(wSlot, parseInt(data.totalLessonsInTopic, 10) || wSlot);
      var driveImageUrl = "";
      var driveError = "";
      if (wImgB64) {
        try {
          var folder = getOrCreateAudioFolder(WRITING_DRIVE_FOLDER_ID);
          var markerIdx = wImgB64.indexOf("base64,");
          var cleanBase64 = markerIdx !== -1 ? wImgB64.slice(markerIdx + 7) : wImgB64;
          var decoded = Utilities.base64Decode(cleanBase64);
          var tsStr = Utilities.formatDate(new Date(), "GMT+3", "yyyyMMdd_HHmmss");
          var fName = "إجابة_" + (wSname || wSid) + "_" + (wText || ("تمرين" + wSlot)) + "_" + tsStr + ".png";
          var blob = Utilities.newBlob(decoded, "image/png", fName);
          var file;
          try {
            file = folder.createFile(blob);
          } catch (fErr) {
            file = DriveApp.getRootFolder().createFile(blob);
          }
          try {
            file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (sErr) {}
          driveImageUrl = "https://lh3.googleusercontent.com/d/" + file.getId();
        } catch (driveErr) {
          driveError = driveErr.toString();
          driveImageUrl = "تعذر الرفع لقوقل درايف: " + driveError;
        }
      }
      var a4Sheet = getAnswers4Sheet(ss);
      ensureAnswers4HeaderLength(a4Sheet, wSlot);
      var wTs = Utilities.formatDate(new Date(), "GMT+3", "yyyy-MM-dd HH:mm:ss");
      var a4Data = a4Sheet.getDataRange().getValues();
      var foundRow = -1;
      for (var r = 1; r < a4Data.length; r++) {
        if (String(a4Data[r][1] || "").trim() === wSid && String(a4Data[r][3] || "").trim() === wTopic) {
          foundRow = r + 1;
          break;
        }
      }
      var exColStart = 6 + (wSlot - 1) * 5;
      var exVals = [wCat, wText, driveImageUrl, wScore + "%", wDetails];
      var compText = "";
      if (foundRow === -1) {
        foundRow = a4Sheet.getLastRow() + 1;
        compText = "1/" + wTotal + " مكتمل";
        var fullRow = [wTs, wSid, wSname, wTopic, compText];
        while (fullRow.length < exColStart - 1) fullRow.push("");
        fullRow = fullRow.concat(exVals);
        a4Sheet.getRange(foundRow, 1, 1, fullRow.length).setValues([fullRow]);
      } else {
        a4Sheet.getRange(foundRow, 1, 1, 4).setValues([[wTs, wSid, wSname, wTopic]]);
        a4Sheet.getRange(foundRow, exColStart, 1, 5).setValues([exVals]);
        var rowCells = a4Sheet.getRange(foundRow, 1, 1, a4Sheet.getLastColumn()).getValues()[0];
        var doneCount = 0;
        for (var col = 5; col < rowCells.length; col += 5) {
          if (String(rowCells[col + 1] || "").trim() || String(rowCells[col + 3] || "").trim()) {
            doneCount++;
          }
        }
        compText = doneCount >= wTotal ? ("مكتمل (" + doneCount + "/" + wTotal + ")") : (doneCount + "/" + wTotal + " تمارين مكتملة");
        a4Sheet.getRange(foundRow, 5).setValue(compText);
      }
      notifyTeacherOnSubmissionGS(ss, {
        exerciseType: "writing",
        studentId: wSid,
        studentName: wSname,
        lessonSubject: wTopic,
        itemTitle: wText || ("تمرين " + wSlot),
        score: wScore,
        imageUrl: driveImageUrl && driveImageUrl.indexOf("http") === 0 ? driveImageUrl : ""
      });

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        imageUrl: driveImageUrl,
        driveError: driveError,
        completionStatus: compText,
        studentId: wSid,
        studentName: wSname,
        topic: wTopic,
        slotIndex: wSlot,
        score: wScore
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ك) رفع صورة مكافأة الواقع المعزز AR إلى Google Drive
    if (data.action === "upload_ar_reward_image") {
      var imgB64 = String(data.imageBase64 || "").trim();
      var tierId = String(data.tierId || "ar_reward").trim();
      if (!imgB64) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, status: "error", message: "لم يتم استلام بيانات الصورة" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      var uploaded = saveWritingRewardBase64ToDrive(imgB64, "ar_reward_" + tierId);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        fileId: uploaded.fileId,
        imageUrl: uploaded.imageUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ك-2) حفظ مكافآت الواقع المعزز في ورقة "AR Rewards"
    if (data.action === "save_ar_rewards") {
      var arSheet = getARRewardsSheet(ss);
      var inputRewards = Array.isArray(data.rewards) ? data.rewards : [];
      var savedRewards = [];
      var rowsToWrite = [];
      for (var i = 0; i < inputRewards.length; i++) {
        var item = inputRewards[i] || {};
        var id = String(item.id || ("tier_" + (i + 1))).trim();
        var title = String(item.title || "");
        var minScore = Math.max(0, Math.min(100, Number(item.minScore) || 0));
        var maxScore = Math.max(0, Math.min(100, item.maxScore !== undefined ? Number(item.maxScore) : 100));
        var presetId = String(item.presetId || "").trim();
        var resolvedUrl = String(item.imageUrl || "").trim();
        var scaleRatio = Number(item.scaleRatio) || 1.35;
        var offsetYRatio = item.offsetYRatio !== undefined ? Number(item.offsetYRatio) : -0.45;
        var enabled = item.enabled !== false;
        if (presetId) {
          resolvedUrl = "";
        } else if (resolvedUrl.indexOf("data:image/") === 0) {
          try {
            var uploaded = saveWritingRewardBase64ToDrive(resolvedUrl, "ar_reward_" + id);
            resolvedUrl = uploaded.imageUrl;
          } catch (driveErr) {
            if (resolvedUrl.length > 45000) resolvedUrl = "";
          }
        }
        savedRewards.push({
          id: id,
          title: title,
          minScore: Math.min(minScore, maxScore),
          maxScore: Math.max(minScore, maxScore),
          presetId: presetId || undefined,
          imageUrl: resolvedUrl,
          scaleRatio: scaleRatio,
          offsetYRatio: offsetYRatio,
          enabled: enabled
        });
        rowsToWrite.push([id, title, Math.min(minScore, maxScore), Math.max(minScore, maxScore), presetId, resolvedUrl, scaleRatio, offsetYRatio, enabled ? "true" : "false"]);
      }
      var lastRowAR = arSheet.getLastRow();
      if (lastRowAR > 1) {
        arSheet.getRange(2, 1, lastRowAR - 1, 9).clearContent();
      }
      if (rowsToWrite.length > 0) {
        arSheet.getRange(2, 1, rowsToWrite.length, 9).setValues(rowsToWrite);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        count: rowsToWrite.length,
        rewards: savedRewards
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ل) التمرين الخامس (تحدي الصيد AR): تصدير كافة التمارين دفعة واحدة إلى ورقة "صيد"
    if (data.action === "export_catch_curriculum") {
      var cSheet = getCatchSheet(ss);
      var subjectsArr = data.subjects || [];
      if (!Array.isArray(subjectsArr)) subjectsArr = [];

      var maxEx = 10;
      for (var s = 0; s < subjectsArr.length; s++) {
        if (subjectsArr[s].exercises && subjectsArr[s].exercises.length > maxEx) {
          maxEx = subjectsArr[s].exercises.length;
        }
      }

      var headers = ["موضوع الدرس"];
      for (var ex = 1; ex <= maxEx; ex++) {
        headers.push("السؤال " + ex);
        headers.push("الحروف والكلمات المشتتة " + ex);
        headers.push("الإجابة الصحيحة " + ex);
        headers.push("الإعدادات " + ex);
      }

      cSheet.clearContents();
      cSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      cSheet.getRange(1, 1, 1, headers.length).setBackground("#0284c7").setFontColor("#ffffff").setFontWeight("bold");

      var dataRows = [];
      var totalExCount = 0;
      for (var i = 0; i < subjectsArr.length; i++) {
        var subj = subjectsArr[i];
        var row = [String(subj.subjectName || "").trim()];
        var exercises = subj.exercises || [];
        for (var e = 0; e < maxEx; e++) {
          if (e < exercises.length) {
            var exItem = exercises[e];
            row.push(String(exItem.questionText || "").trim());
            row.push(String(exItem.scrambledPool || "").trim());
            row.push(String(exItem.correctAnswer || "").trim());
            row.push(String(exItem.settingsString || "").trim());
            totalExCount++;
          } else {
            row.push("", "", "", "");
          }
        }
        dataRows.push(row);
      }

      if (dataRows.length > 0) {
        cSheet.getRange(2, 1, dataRows.length, headers.length).setValues(dataRows);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم تصدير " + subjectsArr.length + " مواضيع و " + totalExCount + " تمارين بنجاح إلى ورقة (صيد)",
        count: totalExCount
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ل-2) حفظ أو تحديث تمرين صيد واحد في ورقة "صيد"
    if (data.action === "save_catch_exercise") {
      var cSheet = getCatchSheet(ss);
      var subjName = String(data.subjectName || data.subject || "").trim();
      var exIdx = parseInt(data.exerciseNumber || data.exerciseIndex || 1);
      var qText = String(data.questionText || "").trim();
      var poolStr = String(data.scrambledPool || "").trim();
      var ansStr = String(data.correctAnswer || "").trim();
      var setStr = String(data.settingsString || data.settings || "").trim();

      var lastR = cSheet.getLastRow();
      var targetRow = -1;
      if (lastR > 1) {
        var sVals = cSheet.getRange(2, 1, lastR - 1, 1).getValues();
        for (var i = 0; i < sVals.length; i++) {
          if (String(sVals[i][0] || "").trim() === subjName) {
            targetRow = i + 2;
            break;
          }
        }
      }
      if (targetRow === -1) {
        targetRow = lastR + 1;
        cSheet.getRange(targetRow, 1).setValue(subjName);
      }

      var startCol = 2 + (exIdx - 1) * 4;
      cSheet.getRange(targetRow, startCol, 1, 4).setValues([[qText, poolStr, ansStr, setStr]]);

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم حفظ التمرين في ورقة (صيد) بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ل-3) تسجيل نتائج إجابة التمرين الخامس في ورقة "اجابات صيد"
    if (data.action === "submit_catch_answer") {
      var caSheet = getCatchAnswersSheet(ss);
      var timestamp = data.timestamp || new Date().toLocaleString("ar-SA");
      var sId = String(data.studentId || "").trim();
      var sName = String(data.studentName || "").trim();
      var subj = String(data.lessonSubject || data.subjectName || data.subject || "").trim();
      var exIdx = parseInt(data.exerciseIndex || data.exerciseNumber || 1);
      var formula = String(data.resultFormula || data.summaryString || "").trim();
      var compStatus = String(data.completionStatus || "").trim();

      var lastR = caSheet.getLastRow();
      var foundRow = -1;
      if (lastR > 1) {
        var rows = caSheet.getRange(2, 2, lastR - 1, 3).getValues();
        for (var r = 0; r < rows.length; r++) {
          var rId = String(rows[r][0] || "").trim();
          var rName = String(rows[r][1] || "").trim();
          var rSubj = String(rows[r][2] || "").trim();
          if ((sId && rId === sId && rSubj === subj) || (rName === sName && rSubj === subj)) {
            foundRow = r + 2;
            break;
          }
        }
      }

      var exCol = 6 + (exIdx - 1);
      if (foundRow > 0) {
        caSheet.getRange(foundRow, 1).setValue(timestamp);
        if (sId) caSheet.getRange(foundRow, 2).setValue(sId);
        if (sName) caSheet.getRange(foundRow, 3).setValue(sName);
        if (subj) caSheet.getRange(foundRow, 4).setValue(subj);
        if (compStatus) caSheet.getRange(foundRow, 5).setValue(compStatus);
        caSheet.getRange(foundRow, exCol).setValue(formula);
      } else {
        var newRow = [timestamp, sId, sName, subj, compStatus];
        while (newRow.length < 5 + exIdx) {
          newRow.push("");
        }
        newRow[5 + (exIdx - 1)] = formula;
        caSheet.appendRow(newRow);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: "تم تسجيل إجابة تحدي الصيد في ورقة (اجابات صيد) بنجاح"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (0-ل-4) حفظ مكافآت الواقع المعزز الخاصة بتحدي الصيد في ورقة "مكافآت صيد AR"
    if (data.action === "save_catch_ar_rewards") {
      var carSheet = getCatchARRewardsSheet(ss);
      var inputRewards = Array.isArray(data.rewards) ? data.rewards : [];
      var savedRewards = [];
      var rowsToWrite = [];
      for (var i = 0; i < inputRewards.length; i++) {
        var item = inputRewards[i] || {};
        var id = String(item.id || ("tier_" + (i + 1))).trim();
        var title = String(item.title || "");
        var minScore = Math.max(0, Math.min(100, Number(item.minScore) || 0));
        var maxScore = Math.max(0, Math.min(100, item.maxScore !== undefined ? Number(item.maxScore) : 100));
        var presetId = String(item.presetId || "").trim();
        var resolvedUrl = String(item.imageUrl || "").trim();
        var scaleRatio = Number(item.scaleRatio) || 1.35;
        var offsetYRatio = item.offsetYRatio !== undefined ? Number(item.offsetYRatio) : -0.45;
        var enabled = item.enabled !== false;
        if (presetId) {
          resolvedUrl = "";
        } else if (resolvedUrl.indexOf("data:image/") === 0) {
          try {
            var uploaded = saveWritingRewardBase64ToDrive(resolvedUrl, "catch_ar_reward_" + id);
            resolvedUrl = uploaded.imageUrl;
          } catch (driveErr) {
            if (resolvedUrl.length > 45000) resolvedUrl = "";
          }
        }
        savedRewards.push({
          id: id,
          title: title,
          minScore: Math.min(minScore, maxScore),
          maxScore: Math.max(minScore, maxScore),
          presetId: presetId || undefined,
          imageUrl: resolvedUrl,
          scaleRatio: scaleRatio,
          offsetYRatio: offsetYRatio,
          enabled: enabled
        });
        rowsToWrite.push([id, title, Math.min(minScore, maxScore), Math.max(minScore, maxScore), presetId, resolvedUrl, scaleRatio, offsetYRatio, enabled ? "true" : "false"]);
      }
      var lastRowCAR = carSheet.getLastRow();
      if (lastRowCAR > 1) {
        carSheet.getRange(2, 1, lastRowCAR - 1, 9).clearContent();
      }
      if (rowsToWrite.length > 0) {
        carSheet.getRange(2, 1, rowsToWrite.length, 9).setValues(rowsToWrite);
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        status: "success",
        count: rowsToWrite.length,
        rewards: savedRewards
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ) حفظ صوت المعلم في مجلد الإدارة والشرح (1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t)
    if (data.action === "upload_audio" && data.audioBase64) {
      var teacherFolder = getOrCreateAudioFolder(data.driveFolderId || "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t");
      var cleanBase64 = String(data.audioBase64);
      if (cleanBase64.indexOf("base64,") !== -1) {
        cleanBase64 = cleanBase64.split("base64,")[1];
      }
      var dateForFile = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy-MM-dd_HH-mm");
      var baseName = String(data.customFileName || data.word || data.fileName || "teacher_audio").trim().replace(/[/\\?%*:|"<>]/g, '_');
      var finalTeacherFileName = baseName + "_" + dateForFile + ".mp3";
      var blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), "audio/mp3", finalTeacherFileName);
      var driveFile;
      try {
        driveFile = teacherFolder.createFile(blob);
      } catch (cfErr) {
        driveFile = DriveApp.getRootFolder().createFile(blob);
      }
      try {
        driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (sErr) {}
      var fileId = driveFile.getId();
      var directAudioUrl = "https://drive.google.com/file/d/" + fileId + "/view";
      
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        fileId: fileId,
        audioUrl: directAudioUrl,
        message: "تم حفظ ورفع صوت المعلم في Google Drive بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (أ-2) تسجيل إجابة الطالب الأفقية في ورقة "answers 1" ورفع ملف صوت الطالب إلى مجلد الطلاب (1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA)
    if (data.action === "submit_student_answer") {
      var ansSheet = getAnswers1Sheet(ss);
      var studentId = String(data.studentId || "").trim();
      var studentName = String(data.studentName || "طالب").trim();
      var lessonSubject = String(data.lessonSubject || "الدرس الأول").trim();
      var targetWord = String(data.targetWord || "").trim();
      var detectedWord = String(data.detectedWord || "").trim();
      var scoreVal = data.score !== undefined ? data.score : 0;
      var grade = String(data.feedback || data.grade || "").trim();
      
      // 1. رفع صوت الطالب إلى مجلد صوتيات الطلاب المخصص في Google Drive
      var directAudioUrl = "";
      if (data.audioBase64) {
        try {
          var targetFolderId = String(data.studentDriveFolderId || data.driveFolderId || "").trim();
          if (!targetFolderId || targetFolderId === "1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t") {
            targetFolderId = "1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA";
          }
          var studentFolder = getOrCreateAudioFolder(targetFolderId);
          var cleanBase64 = String(data.audioBase64);
          if (cleanBase64.indexOf("base64,") !== -1) {
            cleanBase64 = cleanBase64.split("base64,")[1];
          }
          var cleanName = studentName.replace(/[/\\?%*:|"<>]/g, '_');
          var cleanId = studentId.replace(/[/\\?%*:|"<>]/g, '_');
          var cleanWord = (targetWord || detectedWord || "تمرين").replace(/[/\\?%*:|"<>]/g, '_');
          var dateForFile = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy-MM-dd_HH-mm");
          var fullFileName = (cleanId ? (cleanId + "_") : "") + cleanName + "_" + cleanWord + "_" + dateForFile + ".mp3";

          var blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), "audio/mp3", fullFileName);
          var driveFile;
          try {
            driveFile = studentFolder.createFile(blob);
          } catch (cfErr) {
            driveFile = DriveApp.getRootFolder().createFile(blob);
          }
          try {
            driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (sErr) {}
          directAudioUrl = "https://drive.google.com/file/d/" + driveFile.getId() + "/view";
        } catch (uploadErr) {
          Logger.log("Drive student audio upload error: " + uploadErr);
        }
      }
      
      // 2. تنسيق الوقت والتاريخ الحالي
      var timeFormatted = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy/MM/dd HH:mm:ss");
      
      // 3. البحث عن صف هذا المشترك لنفس موضوع الدرس
      var lastRow = ansSheet.getLastRow();
      var targetRow = -1;
      var existingRowValues = [];
      
      if (lastRow > 1) {
        var lastCol = Math.max(5, ansSheet.getLastColumn());
        var allRows = ansSheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
        for (var r = 0; r < allRows.length; r++) {
          var rId = String(allRows[r][1] || "").trim();
          var rName = String(allRows[r][2] || "").trim();
          var rSubject = String(allRows[r][3] || "").trim();
          
          var idMatches = studentId && rId === studentId;
          var nameMatches = (!studentId || !rId) && (rName === studentName);
          
          if ((idMatches || nameMatches) && rSubject === lessonSubject) {
            targetRow = r + 2;
            existingRowValues = allRows[r];
            break;
          }
        }
      }
      
      // 4. تحديد الحزمة الأفقية المكونة من 5 أعمدة لهذا التمرين
      // الأعمدة تبدأ من Col F (index 6 في الشيت، index 5 في مصفوفة الجافاسكربت)
      // كل تمرين 5 أعمدة: الكلمة المستهدفة | النص المنطوق | رابط ملف الصوت | الدرجة % | التقدير
      var targetBlockCol = -1;
      
      if (targetRow !== -1 && existingRowValues.length > 5) {
        // أ) هل نفس الكلمة موجودة مسبقاً في أحد البلوكات؟ (لتحديثها بالدرجة والتسجيل الجديد)
        for (var c = 5; c < existingRowValues.length; c += 5) {
          var wordInCell = String(existingRowValues[c] || "").trim();
          if (wordInCell && (wordInCell === targetWord || wordInCell.replace(/[\u064B-\u0652]/g, '') === targetWord.replace(/[\u064B-\u0652]/g, ''))) {
            targetBlockCol = c + 1; // 1-based column
            break;
          }
        }
      }
      
      // ب) إذا لم نجد الكلمة مسبقاً، نستخدم wordIndex إذا توفر
      if (targetBlockCol === -1) {
        var wIdx = (data.wordIndex !== undefined && parseInt(data.wordIndex) >= 0) ? parseInt(data.wordIndex) : -1;
        if (wIdx >= 0) {
          targetBlockCol = 6 + (wIdx * 5); // 1-based (Col 6 is F, 11 is K, 16 is P...)
        }
      }
      
      // ج) كخيار احتياطي: أول حزمة فارغة
      if (targetBlockCol === -1) {
        if (targetRow !== -1 && existingRowValues.length > 5) {
          for (var c = 5; c < existingRowValues.length; c += 5) {
            if (!String(existingRowValues[c] || "").trim()) {
              targetBlockCol = c + 1;
              break;
            }
          }
          if (targetBlockCol === -1) {
            targetBlockCol = existingRowValues.length + 1;
          }
        } else {
          targetBlockCol = 6; // أول تمرين F:J
        }
      }
      
      var blockData = [[
        targetWord,
        detectedWord,
        directAudioUrl,
        scoreVal + "%",
        grade
      ]];
      
      // التأكد من توفر أعمدة كافية في الورقة
      var requiredColMax = targetBlockCol + 4;
      if (ansSheet.getMaxColumns() < requiredColMax) {
        ansSheet.insertColumnsAfter(ansSheet.getMaxColumns(), requiredColMax - ansSheet.getMaxColumns());
      }

      // (تسجيل تلقائي وتأكيد كافة عناوين الأعمدة في ورقة answers 1)
      try {
        ensureAnswersHeaders(ansSheet, requiredColMax);
      } catch (headErr) {
        Logger.log("Headers generation note: " + headErr);
      }
      
      if (targetRow !== -1) {
        // تحديث الصف الحالي
        ansSheet.getRange(targetRow, 1).setValue(timeFormatted);
        if (studentId) ansSheet.getRange(targetRow, 2).setValue(studentId);
        if (studentName) ansSheet.getRange(targetRow, 3).setValue(studentName);
        ansSheet.getRange(targetRow, 4).setValue(lessonSubject);
        ansSheet.getRange(targetRow, targetBlockCol, 1, 5).setValues(blockData);
      } else {
        // إنشاء صف جديد لهذا المشترك في هذا الدرس
        var newRow = [
          timeFormatted,
          studentId,
          studentName,
          lessonSubject,
          "" // العامود E المحجوز
        ];
        // ملء الخانات الفارغة إن وجدت قبل هذه الحزمة
        var padCount = targetBlockCol - 6;
        for (var p = 0; p < padCount; p++) {
          newRow.push("");
        }
        newRow = newRow.concat(blockData[0]);
        if (ansSheet.getMaxColumns() < newRow.length) {
          ansSheet.insertColumnsAfter(ansSheet.getMaxColumns(), newRow.length - ansSheet.getMaxColumns());
        }
        ansSheet.appendRow(newRow);
        targetRow = ansSheet.getLastRow();
      }
      
      notifyTeacherOnSubmissionGS(ss, {
        exerciseType: "pronunciation",
        studentId: studentId,
        studentName: studentName,
        lessonSubject: lessonSubject,
        itemTitle: targetWord,
        score: scoreVal
      });

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        rowIndex: targetRow,
        blockCol: targetBlockCol,
        audioUrl: directAudioUrl,
        message: "تم حفظ وتوثيق إجابتك في ورقة answers 1 بنجاح!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // (ب) حفظ أو تعديل تمرين في الصف الأفقي لموضوع الدرس
    if (data.action === "save_word" && data.wordItem) {
      var sheet = getLessonsSheet(ss);
      var item = data.wordItem;
      var audioUrl = item.audioUrl || "";
      
      // رفع الصوت المسجل أو المرفوع إلى مجلد Google Drive المحدد إن وجد base64
      if (data.audioBase64) {
        try {
          var folder = getOrCreateAudioFolder(data.driveFolderId);
          var cleanBase64 = String(data.audioBase64);
          if (cleanBase64.indexOf("base64,") !== -1) {
            cleanBase64 = cleanBase64.split("base64,")[1];
          }
          var dateForFile = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+3", "yyyy-MM-dd_HH-mm");
          var baseName = String(data.customFileName || item.word || "teacher_audio").trim().replace(/[/\\?%*:|"<>]/g, '_');
          var finalTeacherFileName = baseName + "_" + dateForFile + ".mp3";
          var blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), "audio/mp3", finalTeacherFileName);
          var driveFile;
          try {
            driveFile = folder.createFile(blob);
          } catch (cfErr) {
            driveFile = DriveApp.getRootFolder().createFile(blob);
          }
          try {
            driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (sErr) {}
          audioUrl = "https://drive.google.com/file/d/" + driveFile.getId() + "/view";
        } catch (uploadErr) {
          Logger.log("Drive upload error: " + uploadErr);
        }
      }
      
      var lastRow = sheet.getLastRow();
      var lessonRowIndex = -1;
      var wordColIndex = -1;
      var targetSubject = String(item.lessonSubject || "الدرس الأول").trim();
      
      if (lastRow > 1) {
        var lastCol = Math.max(9, sheet.getLastColumn());
        var allValues = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
        
        for (var r = 0; r < allValues.length; r++) {
          var rSubject = String(allValues[r][0] || "").trim();
          if (rSubject === targetSubject) {
            lessonRowIndex = r + 2;
            
            // 1. هل الكلمة موجودة بالفعل في إحدى حزم الـ 8 أعمدة لتحديثها؟
            for (var c = 1; c < allValues[r].length; c += 8) {
              if (String(allValues[r][c + 4] || "").trim() === String(item.word || "").trim()) {
                wordColIndex = c + 1; // رقم العامود في الشيت (1-based)
                break;
              }
            }
            
            // 2. إذا لم تكن موجودة، يتم إلحاقها دائماً في نهاية الصف بعد آخر تمرين موجود
            if (wordColIndex === -1) {
              var lastOccupiedCol = 1;
              for (var c = 1; c < allValues[r].length; c += 8) {
                if (String(allValues[r][c + 4] || "").trim()) {
                  lastOccupiedCol = c + 8; // بعد نهاية هذا التمرين
                }
              }
              wordColIndex = lastOccupiedCol + 1;
            }
            break;
          }
        }
      }
      
      var blockData = [[
        item.category || "الكلمة",
        item.imageUrl || "",
        audioUrl,
        item.autoReadText || "",
        item.word,
        item.meaning || "",
        item.makhrajTip || "",
        (function() {
          var rep = parseInt(item.repeatCount) || 1;
          var diff = item.difficultyLevel || "medium";
          var diffArabic = diff === "easy" ? "سهل" : (diff === "hard" ? "متقدم" : "متوسط");
          var dur = parseInt(item.recordingDuration) || 5;
          var mr = (item.maxRetries !== undefined && item.maxRetries !== null) ? parseInt(item.maxRetries) : (item.allowRetry === false ? 0 : 3);
          var retryArabic = mr === 0 ? "منع الإعادة" : (mr < 0 ? "إعادة غير محدودة" : ("إعادة " + mr));
          return rep + "," + diffArabic + "," + dur + "," + retryArabic;
        })()
      ]];
      
      if (lessonRowIndex !== -1 && wordColIndex !== -1) {
        var neededCols = wordColIndex + 7;
        if (sheet.getMaxColumns() < neededCols) {
          sheet.insertColumnsAfter(sheet.getMaxColumns(), neededCols - sheet.getMaxColumns());
        }
        sheet.getRange(lessonRowIndex, wordColIndex, 1, 8).setValues(blockData);
      } else {
        // إنشاء صف جديد للدرس يبدأ بـ العامود A ومعه أول تمرين (B:I)
        var newRow = [targetSubject].concat(blockData[0]);
        if (sheet.getMaxColumns() < newRow.length) {
          sheet.insertColumnsAfter(sheet.getMaxColumns(), newRow.length - sheet.getMaxColumns());
        }
        sheet.appendRow(newRow);
      }

      // التحقق وتوليد عناوين الأعمدة التلقائية لورقة الدروس
      try {
        ensureLessonsHeaders(sheet, Math.max(sheet.getLastColumn(), 9));
      } catch (lhErr) {
        Logger.log("Lessons headers note: " + lhErr);
      }
      
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        audioUrl: audioUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // (ج) حذف تمرين معين من الحزمة المخصصة له
    if (data.action === "delete_word" && data.word) {
      var sheet = getLessonsSheet(ss);
      var lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        var lastCol = Math.max(9, sheet.getLastColumn());
        var allValues = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
        for (var r = 0; r < allValues.length; r++) {
          if (!data.lessonSubject || String(allValues[r][0] || "").trim() === String(data.lessonSubject).trim()) {
            for (var c = 1; c < allValues[r].length; c += 8) {
              if (String(allValues[r][c + 4] || "").trim() === String(data.word).trim()) {
                sheet.getRange(r + 2, c + 1, 1, 8).clearContent();
                break;
              }
            }
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    // (د) تصدير وتحديث المنهج كاملاً من النظام إلى ورقة "الدروس" بالهيكل الأفقي
    if (data.action === "sync_full_curriculum" && Array.isArray(data.curriculum)) {
      var sheet = getLessonsSheet(ss);
      
      var maxItemsPerLesson = 1;
      var grouped = {};
      var subjectsOrder = [];
      
      for (var i = 0; i < data.curriculum.length; i++) {
        var itm = data.curriculum[i];
        var s = String(itm.lessonSubject || "الدرس الأول").trim();
        if (!grouped[s]) {
          grouped[s] = [];
          subjectsOrder.push(s);
        }
        grouped[s].push(itm);
        if (grouped[s].length > maxItemsPerLesson) {
          maxItemsPerLesson = grouped[s].length;
        }
      }
      
      // التأكد من توفر جميع الأعمدة وتوسيع الورقة تلقائياً
      var totalColsNeeded = 1 + (Math.max(maxItemsPerLesson, 4) * 8);
      var curMaxCols = sheet.getMaxColumns();
      if (curMaxCols < totalColsNeeded) {
        sheet.insertColumnsAfter(curMaxCols, totalColsNeeded - curMaxCols);
      }
      
      // التأكد من توفر صفوف كافية
      var totalRowsNeeded = Math.max(subjectsOrder.length + 5, 20);
      var curMaxRows = sheet.getMaxRows();
      if (curMaxRows < totalRowsNeeded) {
        sheet.insertRowsAfter(curMaxRows, totalRowsNeeded - curMaxRows);
      }
      
      // تفريغ المحتويات القديمة من الصف 2 فما دون
      var lastR = sheet.getLastRow();
      if (lastR > 1) {
        sheet.getRange(2, 1, lastR - 1, sheet.getMaxColumns()).clearContent();
      }
      
      // عناوين الأعمدة في الصف 1
      var headerRow = ["موضوع الدرس"];
      for (var k = 1; k <= Math.max(maxItemsPerLesson, 4); k++) {
        headerRow.push(
          "الفئة " + k,
          "رابط الصورة " + k,
          "رابط الصوت " + k,
          "نص للقراءة الآلية " + k,
          "نص الدرس " + k,
          "المعنى والتوضيح " + k,
          "إرشادات المخرج " + k,
          "عدد التكرار " + k
        );
      }
      
      sheet.getRange(1, 1, 1, headerRow.length).setValues([headerRow]);
      sheet.getRange(1, 1, 1, headerRow.length).setFontWeight("bold").setBackground("#e6f4ea");
      
      // تجهيز مصفوفة الصفوف وكتابتها دفعة واحدة لسرعة وأمان تامين
      if (subjectsOrder.length > 0) {
        var allRows = [];
        for (var sIdx = 0; sIdx < subjectsOrder.length; sIdx++) {
          var subjectName = subjectsOrder[sIdx];
          var items = grouped[subjectName] || [];
          var rowData = [subjectName];
          
          for (var itemIdx = 0; itemIdx < items.length; itemIdx++) {
            var curItem = items[itemIdx];
            rowData.push(
              curItem.category || "الكلمة",
              curItem.imageUrl || "",
              curItem.audioUrl || "",
              curItem.autoReadText || "",
              curItem.word || "",
              curItem.meaning || "",
              curItem.makhrajTip || "",
              (function() {
                var rep = parseInt(curItem.repeatCount) || 1;
                var diff = curItem.difficultyLevel || "medium";
                var diffArabic = diff === "easy" ? "سهل" : (diff === "hard" ? "متقدم" : "متوسط");
                var dur = parseInt(curItem.recordingDuration) || 5;
                var mr = (curItem.maxRetries !== undefined && curItem.maxRetries !== null) ? parseInt(curItem.maxRetries) : (curItem.allowRetry === false ? 0 : 3);
                var retryArabic = mr === 0 ? "منع الإعادة" : (mr < 0 ? "إعادة غير محدودة" : ("إعادة " + mr));
                return rep + "," + diffArabic + "," + dur + "," + retryArabic;
              })()
            );
          }
          
          while (rowData.length < headerRow.length) {
            rowData.push("");
          }
          allRows.push(rowData);
        }
        
        sheet.getRange(2, 1, allRows.length, headerRow.length).setValues(allRows);
      }
      
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        count: data.curriculum.length,
        lessonsCount: subjectsOrder.length,
        sheetName: sheet.getName(),
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        message: "تم بنجاح رفع " + data.curriculum.length + " تمريناً إلى ورقة [" + sheet.getName() + "] في ملف (" + ss.getName() + ")!"
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // (هـ) تسجيل درجات وتقييم الطلاب في ورقة "سجل_النتائج" (فقط لإجراء record_submission الفعلي)
    if (data.action === "record_submission" || (!data.action && data.word && data.score !== undefined)) {
      var resultSheet = ss.getSheetByName("سجل_النتائج") || ss.getSheetByName("النتائج");
      if (!resultSheet) {
        resultSheet = ss.insertSheet("سجل_النتائج");
        resultSheet.appendRow([
          "التاريخ والوقت",
          "اسم الطالب",
          "الكلمة أو الحرف",
          "الدرجة %",
          "التقدير",
          "ما سُمع من الطالب",
          "نظام التقييم",
          "ملاحظات التقييم"
        ]);
        resultSheet.getRange(1, 1, 1, 8).setBackground("#047857").setFontColor("#ffffff").setFontWeight("bold");
      }

      resultSheet.appendRow([
        data.timestamp || new Date().toLocaleString(),
        data.studentName || "طالب",
        data.word || "",
        data.score || 0,
        data.grade || "",
        data.detectedWord || "",
        data.engineUsed || "داخلي",
        data.feedback || ""
      ]);

      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: "إجراء غير معروف أو يتطلب تحديث نسخة السكربت: " + String(data.action || "none")
    })).setMimeType(ContentService.MimeType.JSON);
      
  } catch (err) {
    var errStr = err.toString();
    var friendlyError = errStr;
    if (errStr.indexOf("DriveApp") !== -1 || errStr.indexOf("permission") !== -1 || errStr.indexOf("drive.readonly") !== -1) {
      friendlyError = "خطأ في أذونات Google Drive: " + errStr + " (تأكد من تشغيل دالة authorizePermissions ثم عمل Deploy -> Manage Deployments -> تعديل واختيار New Version).";
    }
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: friendlyError
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;
