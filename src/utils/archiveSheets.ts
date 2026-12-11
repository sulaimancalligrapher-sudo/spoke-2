import { DEFAULT_WEBHOOK_URL } from './googleSheets';

export type PurgeScopeType = 'cohort' | 'individual';
export type PurgeModeType = 'results_only' | 'full' | 'module';
export type PurgeModuleKey =
  | 'pronunciation'
  | 'matching'
  | 'dictation'
  | 'writing'
  | 'catch'
  | 'video'
  | 'attendance'
  | 'liveBroadcast';

export type BagAllowedScope = 'all' | 'archived_only' | 'specific_cohorts' | 'specific_ids';

export interface ArchiveCohortRule {
  programId: string;
  programName: string;
  classroomId: string;
  classroomName: string;
}

export interface ArchivePortalConfig {
  bagPortalEnabled: boolean;
  bagAllowedScope: BagAllowedScope;
  bagAllowedCohorts: ArchiveCohortRule[];
  bagAllowedIds: string[];
  bagAllowVideos: boolean;
  bagUpdatedAt?: string;
}

export const DEFAULT_ARCHIVE_PORTAL_CONFIG: ArchivePortalConfig = {
  bagPortalEnabled: false,
  bagAllowedScope: 'archived_only',
  bagAllowedCohorts: [],
  bagAllowedIds: [],
  bagAllowVideos: true,
  bagUpdatedAt: '',
};

export interface PurgeTargetStudent {
  id: string;
  name: string;
  programId: string;
  programName: string;
  classroomId: string;
  classroomName: string;
}

export interface PurgePreviewResult {
  success: boolean;
  archiveHandled?: boolean;
  scopeType: PurgeScopeType;
  programId: string;
  programName: string;
  classroomId: string;
  classroomName: string;
  purgeMode: PurgeModeType;
  moduleKey: string;
  studentsCount: number;
  students: PurgeTargetStudent[];
  totalMatchedRows: number;
  sheetBreakdown: Array<{ sheetName: string; count: number }>;
  driveFilesCount: number;
  cloudinaryFilesCount: number;
  error?: string;
}

export interface CloudinaryDeleteItem {
  url: string;
  publicId: string;
  resourceType: 'video' | 'image' | 'raw';
}

export interface ExecutePurgeResult {
  success: boolean;
  archiveHandled?: boolean;
  deliveryMode?: 'archive' | 'permanent_delete';
  batchId?: string;
  archivedAt?: string;
  studentsCount?: number;
  deletedRowsCount?: number;
  trashedDriveCount?: number;
  cloudinaryToDelete?: CloudinaryDeleteItem[];
  cloudinaryDeletedCount?: number;
  cloudinaryError?: string;
  message?: string;
  error?: string;
}

export interface ArchiveSheetDetail {
  sheetName: string;
  headers: string[];
  rowsCount: number;
  rows: any[][];
}

export interface ArchiveRecordEntry {
  key: string;
  batchId: string;
  archivedAt: string;
  actionType: string;
  purgeMode: string;
  moduleScope: string;
  programId: string;
  programName: string;
  classroomId: string;
  classroomName: string;
  studentId: string;
  studentName: string;
  summaryText: string;
  recordsCount: number;
  mediaUrls: {
    driveUrls: string[];
    cloudinaryItems: CloudinaryDeleteItem[];
  };
  sheetDetails: ArchiveSheetDetail[];
  status: string;
}

export interface ArchiveBatchSummary {
  batchId: string;
  archivedAt: string;
  actionType: string;
  purgeMode: string;
  moduleScope: string;
  programId: string;
  programName: string;
  classroomId: string;
  classroomName: string;
  studentsCount: number;
  totalRecordsCount: number;
}

export interface StudentBagMediaItem {
  category: 'image' | 'audio' | 'video';
  url: string;
  label: string;
  lesson: string;
  date: string;
  source: 'drive' | 'cloudinary' | 'other';
}

export interface StudentBagReportData {
  pronunciation: Array<{ date: string; lesson: string; word: string; score: string; grade: string }>;
  matching: Array<{ date: string; lesson: string; status: string }>;
  dictation: Array<{ date: string; lesson: string; status: string }>;
  writing: Array<{ date: string; lesson: string; item: string; score: string }>;
  catchGame: Array<{ date: string; lesson: string; status: string }>;
  video: Array<{ date: string; lesson: string; status: string; videoScore: number; audioScore: number }>;
  corrections: Array<{
    type: string;
    lesson: string;
    status: string;
    score: number | string;
    rating: string;
    notes: string;
    teacherName: string;
    date: string;
  }>;
  attendance: Array<{ date: string; time: string; session: string; status: string }>;
  liveBroadcast?: Array<{
    date: string;
    program: string;
    classroom: string;
    status: string;
    joinedTime: string;
    solvedCount: number;
    averageScore: number | null;
    finalEvaluation: string;
    finalResultSummary: string;
  }>;
}

export interface StudentBagPayload {
  success: boolean;
  archiveHandled?: boolean;
  code?: string;
  error?: string;
  allowVideos?: boolean;
  student?: {
    id: string;
    name: string;
    programId: string;
    programName: string;
    classroomId: string;
    classroomName: string;
    preferredLang: string;
    isArchived: boolean;
  };
  reportData?: StudentBagReportData;
  mediaItems?: StudentBagMediaItem[];
}

export const MODULE_SCOPE_LABELS_AR: Record<PurgeModuleKey, string> = {
  pronunciation: 'النطق والتلاوة (answers 1 + تصحيح النطق + المحاولات)',
  matching: 'تمرين التوصيل (answers 2 + المحاولات)',
  dictation: 'تمرين الإملاء (answers 3 + تصحيح الإملاء + المحاولات)',
  writing: 'الكتابة والسبورة (answers 4 + تصحيح الكتابة + المحاولات)',
  catch: 'تحدي الصيد AR (اجابات صيد + المحاولات)',
  video: 'الفيديو التفاعلي (فيديو_الإجابات + فيديو_التصحيح + تصحيح_الواجبات + المحاولات)',
  attendance: 'سجل الحضور والغياب (سجل_الحضور)',
  liveBroadcast: 'حضور البث المباشر (حضور البث المباشر)',
};

export const PURGE_MODE_LABELS_AR: Record<PurgeModeType, string> = {
  results_only: 'تصفية النتائج والتصحيح والحضور فقط (إبقاء الحسابات)',
  full: 'تصفية شاملة كاملة (مع حسابات الطلاب وربط تيليغرام)',
  module: 'تصفية قسم أو تمرين محدد فقط (لإتاحة الإعادة)',
};

function resolveWebhook(webhookUrl?: string): string {
  return (webhookUrl || DEFAULT_WEBHOOK_URL || '').trim();
}

async function postArchiveAction<T = any>(
  webhookUrl: string,
  payload: Record<string, any>
): Promise<T | null> {
  const url = resolveWebhook(webhookUrl);
  if (!url.startsWith('http')) return null;

  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(url)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (proxyRes.ok) {
      const parsed = await proxyRes.json().catch(() => null);
      if (parsed) return parsed as T;
    }
  } catch {}

  try {
    const directRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    if (directRes.ok) {
      const parsed = await directRes.json().catch(() => null);
      if (parsed) return parsed as T;
    }
  } catch {}

  return null;
}

async function getArchiveAction<T = any>(
  webhookUrl: string,
  action: string
): Promise<T | null> {
  const url = resolveWebhook(webhookUrl);
  if (!url.startsWith('http')) return null;
  const sep = url.includes('?') ? '&' : '?';
  const targetUrl = `${url}${sep}action=${encodeURIComponent(action)}&_t=${Date.now()}`;

  try {
    const proxyRes = await fetch(`/api/google-sheets?url=${encodeURIComponent(targetUrl)}`);
    if (proxyRes.ok) {
      const parsed = await proxyRes.json().catch(() => null);
      if (parsed) return parsed as T;
    }
  } catch {}

  try {
    const directRes = await fetch(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (directRes.ok) {
      const parsed = await directRes.json().catch(() => null);
      if (parsed) return parsed as T;
    }
  } catch {}

  return null;
}

async function batchDeleteCloudinaryItems(
  items: CloudinaryDeleteItem[]
): Promise<{ deletedCount: number; error?: string }> {
  if (!Array.isArray(items) || items.length === 0) {
    return { deletedCount: 0 };
  }
  try {
    const res = await fetch('/api/cloudinary/batch-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      return { deletedCount: Number(data.deletedCount || 0) };
    }
    return {
      deletedCount: 0,
      error: data?.error || 'تعذر حذف ملفات Cloudinary من الخادم.',
    };
  } catch (err: any) {
    return {
      deletedCount: 0,
      error: err?.message || 'تعذر الاتصال بخدمة حذف Cloudinary.',
    };
  }
}

export async function fetchArchivePortalConfig(
  webhookUrl: string
): Promise<{ success: boolean; config: ArchivePortalConfig; archiveHandled?: boolean; error?: string }> {
  const data = await getArchiveAction<any>(webhookUrl, 'get_archive_portal_config');
  if (data?.success && data?.archiveHandled && data?.config) {
    return {
      success: true,
      archiveHandled: true,
      config: {
        ...DEFAULT_ARCHIVE_PORTAL_CONFIG,
        ...data.config,
      },
    };
  }
  return {
    success: false,
    archiveHandled: data?.archiveHandled,
    config: DEFAULT_ARCHIVE_PORTAL_CONFIG,
    error: data?.archiveHandled === false || !data?.archiveHandled
      ? 'يرجى تحديث كود Google Apps Script ونشر إصدار جديد لتفعيل وحدة الأرشفة.'
      : data?.error || 'تعذر قراءة إعدادات الأرشفة.',
  };
}

export async function saveArchivePortalConfig(
  webhookUrl: string,
  config: ArchivePortalConfig
): Promise<{ success: boolean; config?: ArchivePortalConfig; error?: string }> {
  const data = await postArchiveAction<any>(webhookUrl, {
    action: 'save_archive_portal_config',
    config,
  });
  if (data?.success && data?.archiveHandled) {
    return {
      success: true,
      config: { ...DEFAULT_ARCHIVE_PORTAL_CONFIG, ...(data.config || config) },
    };
  }
  return {
    success: false,
    error: data?.error || 'تعذر حفظ إعدادات بوابة تحميل الملفات. تأكد من تحديث كود Apps Script.',
  };
}

export async function previewPurgeScope(
  webhookUrl: string,
  params: {
    scopeType: PurgeScopeType;
    programId?: string;
    programName?: string;
    classroomId?: string;
    classroomName?: string;
    studentId?: string;
    studentName?: string;
    purgeMode: PurgeModeType;
    moduleKey?: PurgeModuleKey;
  }
): Promise<PurgePreviewResult> {
  const data = await postArchiveAction<PurgePreviewResult>(webhookUrl, {
    action: 'preview_purge_scope',
    ...params,
  });
  if (data?.success && data?.archiveHandled) {
    return data;
  }
  return {
    success: false,
    archiveHandled: data?.archiveHandled,
    scopeType: params.scopeType,
    programId: params.programId || '',
    programName: params.programName || '',
    classroomId: params.classroomId || '',
    classroomName: params.classroomName || '',
    purgeMode: params.purgeMode,
    moduleKey: params.moduleKey || '',
    studentsCount: 0,
    students: [],
    totalMatchedRows: 0,
    sheetBreakdown: [],
    driveFilesCount: 0,
    cloudinaryFilesCount: 0,
    error: !data?.archiveHandled
      ? 'يرجى تحديث كود Google Apps Script في الشيت ونشر إصدار جديد لتفعيل معاينة الأرشفة والتصفية.'
      : data?.error || 'تعذر معاينة البيانات.',
  };
}

export async function executePurgeOrArchive(
  webhookUrl: string,
  params: {
    scopeType: PurgeScopeType;
    programId?: string;
    programName?: string;
    classroomId?: string;
    classroomName?: string;
    studentId?: string;
    studentName?: string;
    purgeMode: PurgeModeType;
    moduleKey?: PurgeModuleKey;
    deliveryMode: 'archive' | 'permanent_delete';
    deleteMediaFiles: boolean;
  }
): Promise<ExecutePurgeResult> {
  const data = await postArchiveAction<ExecutePurgeResult>(webhookUrl, {
    action: 'execute_purge_or_archive',
    ...params,
  });
  if (!data?.success || !data?.archiveHandled) {
    return {
      success: false,
      archiveHandled: data?.archiveHandled,
      error: !data?.archiveHandled
        ? 'يرجى تحديث كود Google Apps Script ونشر إصدار جديد لتفعيل الأرشفة والحذف.'
        : data?.error || 'تعذر تنفيذ العملية.',
    };
  }

  let cloudinaryDeletedCount = 0;
  let cloudinaryError: string | undefined;
  if (
    params.deliveryMode === 'permanent_delete' &&
    params.deleteMediaFiles &&
    Array.isArray(data.cloudinaryToDelete) &&
    data.cloudinaryToDelete.length > 0
  ) {
    const cldRes = await batchDeleteCloudinaryItems(data.cloudinaryToDelete);
    cloudinaryDeletedCount = cldRes.deletedCount;
    cloudinaryError = cldRes.error;
  }

  return {
    ...data,
    cloudinaryDeletedCount,
    cloudinaryError,
  };
}

export async function listArchiveRecords(webhookUrl: string): Promise<{
  success: boolean;
  records: ArchiveRecordEntry[];
  batches: ArchiveBatchSummary[];
  archiveHandled?: boolean;
  error?: string;
}> {
  const data = await getArchiveAction<any>(webhookUrl, 'list_archive_records');
  if (data?.success && data?.archiveHandled) {
    return {
      success: true,
      archiveHandled: true,
      records: Array.isArray(data.records) ? data.records : [],
      batches: Array.isArray(data.batches) ? data.batches : [],
    };
  }
  return {
    success: false,
    archiveHandled: data?.archiveHandled,
    records: [],
    batches: [],
    error: !data?.archiveHandled
      ? 'يرجى تحديث كود Google Apps Script ونشر إصدار جديد لقراءة ورقة الأرشيف.'
      : data?.error || 'تعذر جلب سجل الأرشيف.',
  };
}

export async function restoreArchiveRecords(
  webhookUrl: string,
  params: {
    restoreMode: 'individual' | 'batch';
    batchId: string;
    studentId?: string;
    key?: string;
  }
): Promise<{
  success: boolean;
  restoredStudents?: number;
  restoredRows?: number;
  message?: string;
  error?: string;
}> {
  const data = await postArchiveAction<any>(webhookUrl, {
    action: 'restore_archive_records',
    ...params,
  });
  if (data?.success && data?.archiveHandled) {
    return data;
  }
  return {
    success: false,
    error: data?.error || 'تعذر استرجاع البيانات من الأرشيف.',
  };
}

export async function deleteArchiveRecordsPermanently(
  webhookUrl: string,
  params: {
    deleteMode: 'individual' | 'batch';
    batchId: string;
    studentId?: string;
    key?: string;
    deleteMediaFiles: boolean;
  }
): Promise<{
  success: boolean;
  deletedEntriesCount?: number;
  trashedDriveCount?: number;
  cloudinaryDeletedCount?: number;
  cloudinaryError?: string;
  message?: string;
  error?: string;
}> {
  const data = await postArchiveAction<any>(webhookUrl, {
    action: 'delete_archive_records_permanently',
    ...params,
  });
  if (!data?.success || !data?.archiveHandled) {
    return {
      success: false,
      error: data?.error || 'تعذر حذف السجل المؤرشف نهائياً.',
    };
  }

  let cloudinaryDeletedCount = 0;
  let cloudinaryError: string | undefined;
  if (
    params.deleteMediaFiles &&
    Array.isArray(data.cloudinaryToDelete) &&
    data.cloudinaryToDelete.length > 0
  ) {
    const cldRes = await batchDeleteCloudinaryItems(data.cloudinaryToDelete);
    cloudinaryDeletedCount = cldRes.deletedCount;
    cloudinaryError = cldRes.error;
  }

  return {
    ...data,
    cloudinaryDeletedCount,
    cloudinaryError,
  };
}

export async function verifyAndFetchStudentBag(
  webhookUrl: string,
  studentId: string,
  studentName: string
): Promise<StudentBagPayload> {
  const data = await postArchiveAction<StudentBagPayload>(webhookUrl, {
    action: 'student_bag_verify_and_fetch',
    studentId,
    studentName,
  });
  if (!data) {
    return {
      success: false,
      error: 'تعذر الاتصال بالخادم للتحقق من البيانات.',
    };
  }
  if (!data.archiveHandled && !data.success) {
    return {
      success: false,
      error: 'بوابة الحقيبة غير مفعّلة على السيرفر السحابي بعد (يرجى تحديث كود Apps Script).',
    };
  }
  return data;
}

export async function fetchStudentBagAsAdmin(
  webhookUrl: string,
  studentId: string,
  studentName?: string
): Promise<StudentBagPayload> {
  const data = await postArchiveAction<StudentBagPayload>(webhookUrl, {
    action: 'admin_bag_fetch',
    studentId,
    studentName: studentName || '',
  });
  if (!data) {
    return {
      success: false,
      error: 'تعذر الاتصال بالخادم لجلب حقيبة الطالب.',
    };
  }
  return data;
}

export function buildStudentBagPortalUrl(): string {
  if (typeof window === 'undefined') return '?page=archive-download';
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?page=archive-download`;
}
