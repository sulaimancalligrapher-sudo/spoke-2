import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Users,
  UserPlus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldAlert,
  Smartphone,
  MapPin,
  Clock,
  RotateCcw,
  Trash2,
  Edit3,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Copy,
  Check,
  Wrench,
  X,
  Plus,
  Ban,
  Download,
  Link2,
  Layers,
  Send,
  ExternalLink,
  Upload,
  Mail,
  Image as ImageIcon,
  PenTool,
  FolderOpen,
  Unlink,
  CalendarDays,
  ShieldOff,
} from 'lucide-react';
import {
  BlockedContactEntry,
  PortalPublicData,
  RegistrationSubmissionRecord,
  StudentRegistrant,
} from '../types';
import {
  CourseClassroom,
  CourseCustomSchedulePlan,
  CourseProgram,
  CUSTOM_ONLY_CLASSROOM_KEY,
  CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
  PROGRAM_COLOR_META,
  createDefaultCourseProgram,
  getDefaultClassroomIdForProgram,
  isCustomOnlyClassroomValue,
} from '../utils/courseSchedule';
import {
  fetchIDRegistrantsDetailed,
  ensureIDRegistrantsSheet,
  addIDRegistrantToSheet,
  updateIDRegistrantInSheet,
  updateIDRegistrantLangInSheet,
  resetRegistrantDevicesInSheet,
  deleteIDRegistrantFromSheet,
  normalizeDigits,
  normalizeStudentLang,
  STUDENT_AUDIO_DRIVE_FOLDER_ID,
} from '../utils/googleSheets';
import { SupportedLang } from '../utils/translations';
import {
  buildTelegramBotStartLink,
  fetchRegistrationSubmissionsFromSheets,
  getLocalPortalData,
  getSavedPortalBotUsername,
  savePortalDataToSheets,
  uploadPortalFileToDrive,
} from '../utils/portalSheets';
import {
  buildDuplicateClusters,
  DuplicateEntityCluster,
  normalizeEmailForMatch,
  normalizePhoneForMatch,
  normalizeSocialForMatch,
} from '../utils/duplicateDetection';
import { getDirectImageUrl } from '../utils/mediaUrl';

async function prepareImageFileForDriveUpload(file: File): Promise<{
  base64Data: string;
  mimeType: string;
  fileName: string;
}> {
  const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  const readDataUrl = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
      reader.readAsDataURL(file);
    });

  const rawDataUrl = await readDataUrl();
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = rawDataUrl;
  });

  if (!img) {
    return {
      base64Data: rawDataUrl.split(',')[1] || rawDataUrl,
      mimeType: file.type || (isPng ? 'image/png' : 'image/jpeg'),
      fileName: file.name,
    };
  }

  const maxSide = 1400;
  const needsResize = img.width > maxSide || img.height > maxSide;

  if (!needsResize && (isPng || file.size <= 1_400_000)) {
    return {
      base64Data: rawDataUrl.split(',')[1] || rawDataUrl,
      mimeType: file.type || (isPng ? 'image/png' : 'image/jpeg'),
      fileName: file.name,
    };
  }

  const scale = needsResize ? Math.min(maxSide / img.width, maxSide / img.height) : 1;
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      base64Data: rawDataUrl.split(',')[1] || rawDataUrl,
      mimeType: file.type || (isPng ? 'image/png' : 'image/jpeg'),
      fileName: file.name,
    };
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const outMime = isPng ? 'image/png' : 'image/jpeg';
  const outDataUrl = isPng
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', 0.88);
  return {
    base64Data: outDataUrl.split(',')[1] || outDataUrl,
    mimeType: outMime,
    fileName: file.name,
  };
}

function normalizeArabicForFileMatch(text: string): string {
  return String(text || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const DRIVE_SUBFOLDER_PHOTOS = 'صور_الطلاب_الشخصية';
const DRIVE_SUBFOLDER_HANDWRITTEN = 'صور_الأسماء_بالخط_اليدوي';

interface BulkMatchRow {
  uid: string;
  file: File;
  previewUrl: string;
  baseName: string;
  matchedStudentId: string; // '' if unmatched/ignored
  matchReason: 'id' | 'name' | 'manual' | 'none';
  uploadStatus: 'pending' | 'uploading' | 'saved' | 'skipped' | 'error';
  detail?: string;
}

interface SubscribersAdminManagerProps {
  webhookUrl: string;
  coursePrograms?: CourseProgram[];
  courseClassrooms?: CourseClassroom[];
  customSchedules?: CourseCustomSchedulePlan[];
  botUsername?: string;
  portalData?: PortalPublicData;
  onUpdatePortalData?: (next: PortalPublicData) => void;
}

export const SubscribersAdminManager: React.FC<SubscribersAdminManagerProps> = ({
  webhookUrl,
  coursePrograms,
  courseClassrooms,
  customSchedules,
  botUsername,
  portalData,
  onUpdatePortalData,
}) => {
  const programsList = useMemo(() => {
    if (Array.isArray(coursePrograms) && coursePrograms.length > 0) {
      return coursePrograms;
    }
    return [createDefaultCourseProgram()];
  }, [coursePrograms]);
  const defaultProgram = useMemo(
    () => programsList.find((p) => p.isDefault) || programsList[0],
    [programsList]
  );
  const classroomsList = useMemo(
    () => (Array.isArray(courseClassrooms) ? courseClassrooms : []),
    [courseClassrooms]
  );
  const getClassroomsForProgram = (progId?: string) => {
    const targetPid = progId || defaultProgram?.id;
    const list = classroomsList.filter(
      (c) => (c.programId || defaultProgram?.id) === targetPid
    );
    if (list.length > 0) return list;
    const fallbackId = getDefaultClassroomIdForProgram(targetPid);
    return [
      {
        id: fallbackId,
        programId: targetPid || 'prog_default',
        name: 'الفصل الأساسي الافتراضي',
        isDefault: true,
        settings: defaultProgram?.settings,
      } as CourseClassroom,
    ];
  };

  const normalizeLabelMatch = (val?: string) =>
    String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

  const resolveExplicitProgramId = (rawPid?: string) => {
    const trimmed = String(rawPid || '').trim();
    if (trimmed) {
      const exact = programsList.find((p) => p.id === trimmed);
      if (exact) return exact.id;
      const norm = normalizeLabelMatch(trimmed);
      const byName = programsList.find((p) => normalizeLabelMatch(p.name) === norm);
      if (byName) return byName.id;
    }
    return defaultProgram?.id || 'prog_default';
  };

  const resolveExplicitClassroomId = (rawPid?: string, rawCid?: string) => {
    const trimmedCid = String(rawCid || '').trim();
    if (isCustomOnlyClassroomValue(trimmedCid)) {
      return CUSTOM_ONLY_CLASSROOM_KEY;
    }
    const pid = resolveExplicitProgramId(rawPid);
    const clsList = getClassroomsForProgram(pid);
    if (trimmedCid) {
      const exact = clsList.find((c) => c.id === trimmedCid);
      if (exact) return exact.id;
      const norm = normalizeLabelMatch(trimmedCid);
      const byName = clsList.find((c) => normalizeLabelMatch(c.name) === norm);
      if (byName) return byName.id;
    }
    const defCls = clsList.find((c) => c.isDefault) || clsList[0];
    return defCls?.id || getDefaultClassroomIdForProgram(pid);
  };

  const getSheetProgramLabel = (rawPid?: string) => {
    const pid = resolveExplicitProgramId(rawPid);
    const prog = programsList.find((p) => p.id === pid) || defaultProgram;
    return String(prog?.name || rawPid || 'البرنامج الافتراضي').trim();
  };

  const getSheetClassroomLabel = (rawPid?: string, rawCid?: string) => {
    if (isCustomOnlyClassroomValue(rawCid)) {
      return CUSTOM_ONLY_CLASSROOM_SHEET_LABEL;
    }
    const pid = resolveExplicitProgramId(rawPid);
    const cid = resolveExplicitClassroomId(pid, rawCid);
    if (isCustomOnlyClassroomValue(cid)) {
      return CUSTOM_ONLY_CLASSROOM_SHEET_LABEL;
    }
    const clsList = getClassroomsForProgram(pid);
    const cls = clsList.find((c) => c.id === cid) || clsList.find((c) => c.isDefault) || clsList[0];
    return String(cls?.name || rawCid || 'الفصل الأساسي الافتراضي').trim();
  };

  const [registrants, setRegistrants] = useState<StudentRegistrant[]>([]);
  const [submissions, setSubmissions] = useState<RegistrationSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [supportsDeviceSecurity, setSupportsDeviceSecurity] = useState<boolean>(true);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Inner tab & similarity alerts
  const [innerTab, setInnerTab] = useState<'list' | 'similarity'>('list');
  const [showDismissedClusters, setShowDismissedClusters] = useState(false);
  const [savingDismissKey, setSavingDismissKey] = useState<string | null>(null);
  const [localDismissedKeys, setLocalDismissedKeys] = useState<string[]>(() =>
    (portalData || getLocalPortalData()).settings.dismissedSimilarityKeys || []
  );
  const [savingBlockKey, setSavingBlockKey] = useState<string | null>(null);
  const [localBlockedDevices, setLocalBlockedDevices] = useState<string[]>(() =>
    (portalData || getLocalPortalData()).settings.blockedDevices || []
  );
  const [localBlockedContacts, setLocalBlockedContacts] = useState<BlockedContactEntry[]>(() =>
    (portalData || getLocalPortalData()).settings.blockedContacts || []
  );

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled' | 'has_devices'>('all');
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [classroomFilter, setClassroomFilter] = useState<string>('ALL');

  // Add subscriber form
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newMaxDevices, setNewMaxDevices] = useState<number>(1);
  const [newStatus, setNewStatus] = useState<'مفعّل' | 'معطّل'>('مفعّل');
  const [newRequireLocation, setNewRequireLocation] = useState<boolean>(false); // افتراضي مسموح (غير إجباري)
  const [newProgramId, setNewProgramId] = useState<string>(
    () => defaultProgram?.id || 'prog_default'
  );
  const [newClassroomId, setNewClassroomId] = useState<string>(() =>
    getDefaultClassroomIdForProgram(defaultProgram?.id || 'prog_default')
  );
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>('');
  const [newHandwrittenNameUrl, setNewHandwrittenNameUrl] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newPreferredLang, setNewPreferredLang] = useState<SupportedLang>('ar');
  const [isAdding, setIsAdding] = useState(false);
  const [uploadingField, setUploadingField] = useState<
    'add_photo' | 'add_hw' | 'edit_photo' | 'edit_hw' | null
  >(null);

  // Bulk image auto-match modal state
  const [bulkMode, setBulkMode] = useState<'photo' | 'hw' | null>(null);
  const [bulkRows, setBulkRows] = useState<BulkMatchRow[]>([]);
  const [bulkSkipExisting, setBulkSkipExisting] = useState<boolean>(false);
  const [bulkUploading, setBulkUploading] = useState<boolean>(false);
  const [bulkProgressText, setBulkProgressText] = useState<string>('');

  // Row-level busy state
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [isSyncingLabels, setIsSyncingLabels] = useState(false);
  const [syncLabelsProgress, setSyncLabelsProgress] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [expandedDevicesId, setExpandedDevicesId] = useState<string | null>(null);

  // Edit modal
  const [editingRow, setEditingRow] = useState<{
    originalId: string;
    id: string;
    name: string;
    status: 'مفعّل' | 'معطّل';
    maxDevices: number;
    requireLocation: boolean;
    programId: string;
    classroomId: string;
    photoUrl: string;
    handwrittenNameUrl: string;
    email: string;
    preferredLang: SupportedLang;
  } | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // QR Card modal
  const [qrStudent, setQrStudent] = useState<StudentRegistrant | null>(null);
  const [qrTab, setQrTab] = useState<'login' | 'telegram'>('login');
  const [qrImageUrl, setQrImageUrl] = useState<string>('');
  const [tgQrImageUrl, setTgQrImageUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedRowLinkId, setCopiedRowLinkId] = useState<string | null>(null);

  const isDisabledStatus = (status?: string) => {
    const s = String(status || '').trim().toLowerCase();
    return s === 'معطل' || s === 'معطّل' || s === 'لا' || s === 'no' || s === 'false' || s === 'disabled' || s === '0';
  };

  const loadRegistrants = async () => {
    setLoading(true);
    try {
      const [res, subRes] = await Promise.all([
        fetchIDRegistrantsDetailed(webhookUrl),
        fetchRegistrationSubmissionsFromSheets(webhookUrl),
      ]);
      setRegistrants(res.registrants);
      setSupportsDeviceSecurity(res.supportsDeviceSecurity);
      if (Array.isArray(subRes.submissions)) {
        setSubmissions(subRes.submissions);
      }
    } catch {
      setStatusBanner({
        type: 'error',
        text: 'تعذر جلب قائمة المشتركين من Google Sheets.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRegistrants();
  }, [webhookUrl]);

  useEffect(() => {
    if (portalData?.settings?.dismissedSimilarityKeys) {
      setLocalDismissedKeys(portalData.settings.dismissedSimilarityKeys);
    }
    if (portalData?.settings?.blockedDevices) {
      setLocalBlockedDevices(portalData.settings.blockedDevices);
    }
    if (portalData?.settings?.blockedContacts) {
      setLocalBlockedContacts(portalData.settings.blockedContacts);
    }
  }, [
    portalData?.settings?.dismissedSimilarityKeys,
    portalData?.settings?.blockedDevices,
    portalData?.settings?.blockedContacts,
  ]);

  const effectiveDismissedKeys = portalData?.settings?.dismissedSimilarityKeys ?? localDismissedKeys;
  const effectiveBlockedDevices = portalData?.settings?.blockedDevices ?? localBlockedDevices;
  const effectiveBlockedContacts = portalData?.settings?.blockedContacts ?? localBlockedContacts;

  const blockedDevicesSet = useMemo(
    () => new Set(effectiveBlockedDevices.map((d) => String(d || '').trim().toLowerCase()).filter(Boolean)),
    [effectiveBlockedDevices]
  );

  const isMemberContactsBlocked = (m: { phone?: string; email?: string; social?: string }): boolean => {
    const pNorm = normalizePhoneForMatch(m.phone);
    const eNorm = normalizeEmailForMatch(m.email);
    const sNorm = normalizeSocialForMatch(m.social);
    return effectiveBlockedContacts.some(
      (b) =>
        (b.type === 'phone' && pNorm && normalizePhoneForMatch(b.value) === pNorm) ||
        (b.type === 'email' && eNorm && normalizeEmailForMatch(b.value) === eNorm) ||
        (b.type === 'social' && sNorm && normalizeSocialForMatch(b.value) === sNorm)
    );
  };

  const handleToggleBlockDeviceId = async (deviceId: string, labelName?: string) => {
    const clean = String(deviceId || '').trim();
    if (!clean) return;
    setSavingBlockKey(`dev:${clean}`);
    try {
      const basePortal = portalData || getLocalPortalData();
      const prev = basePortal.settings.blockedDevices || localBlockedDevices || [];
      const exists = prev.some((d) => d.trim().toLowerCase() === clean.toLowerCase());
      const nextDevices = exists
        ? prev.filter((d) => d.trim().toLowerCase() !== clean.toLowerCase())
        : Array.from(new Set([...prev, clean]));
      setLocalBlockedDevices(nextDevices);
      const nextPortal: PortalPublicData = {
        ...basePortal,
        settings: {
          ...basePortal.settings,
          blockedDevices: nextDevices,
        },
      };
      onUpdatePortalData?.(nextPortal);
      const res = await savePortalDataToSheets(webhookUrl, nextPortal);
      setStatusBanner({
        type: res.success ? 'success' : 'warning',
        text: exists
          ? `تم إلغاء حظر الجهاز (${clean.slice(0, 12)}) من التسجيل.`
          : `تم منع التسجيل من هذا الجهاز (${labelName || clean.slice(0, 12)}) بصمت وحفظه في الشيت.`,
      });
    } finally {
      setSavingBlockKey(null);
    }
  };

  const handleToggleBlockMemberContacts = async (m: {
    id?: string;
    name?: string;
    phone?: string;
    email?: string;
    social?: string;
  }) => {
    const pNorm = normalizePhoneForMatch(m.phone);
    const eNorm = normalizeEmailForMatch(m.email);
    const sNorm = normalizeSocialForMatch(m.social);
    const nowIso = new Date().toISOString().slice(0, 10);
    const entries: BlockedContactEntry[] = [];
    if (pNorm) entries.push({ type: 'phone', value: pNorm, displayValue: m.phone, studentName: m.name, blockedAt: nowIso });
    if (eNorm) entries.push({ type: 'email', value: eNorm, displayValue: m.email, studentName: m.name, blockedAt: nowIso });
    if (sNorm) entries.push({ type: 'social', value: sNorm, displayValue: m.social, studentName: m.name, blockedAt: nowIso });
    if (entries.length === 0) return;
    setSavingBlockKey(`contacts:${m.id || m.name || ''}`);
    try {
      const basePortal = portalData || getLocalPortalData();
      const prev = basePortal.settings.blockedContacts || localBlockedContacts || [];
      const currentlyBlocked = isMemberContactsBlocked(m);
      const nextContacts = currentlyBlocked
        ? prev.filter(
            (b) =>
              !(
                (b.type === 'phone' && pNorm && normalizePhoneForMatch(b.value) === pNorm) ||
                (b.type === 'email' && eNorm && normalizeEmailForMatch(b.value) === eNorm) ||
                (b.type === 'social' && sNorm && normalizeSocialForMatch(b.value) === sNorm)
              )
          )
        : [
            ...prev,
            ...entries.filter(
              (e) => !prev.some((b) => b.type === e.type && b.value.toLowerCase() === e.value.toLowerCase())
            ),
          ];
      setLocalBlockedContacts(nextContacts);
      const nextPortal: PortalPublicData = {
        ...basePortal,
        settings: {
          ...basePortal.settings,
          blockedContacts: nextContacts,
        },
      };
      onUpdatePortalData?.(nextPortal);
      const res = await savePortalDataToSheets(webhookUrl, nextPortal);
      setStatusBanner({
        type: res.success ? 'success' : 'warning',
        text: currentlyBlocked
          ? `تم إلغاء منع بيانات الاتصال الخاصة بـ «${m.name || 'المشترك'}».`
          : `تم منع التسجيل بهذه البيانات (الهاتف/البريد/التواصل) بصمت وحفظه في الشيت.`,
      });
    } finally {
      setSavingBlockKey(null);
    }
  };

  const handleUnblockSingleContact = async (entry: BlockedContactEntry) => {
    setSavingBlockKey(`unblock:${entry.type}:${entry.value}`);
    try {
      const basePortal = portalData || getLocalPortalData();
      const prev = basePortal.settings.blockedContacts || localBlockedContacts || [];
      const nextContacts = prev.filter(
        (b) => !(b.type === entry.type && b.value.toLowerCase() === entry.value.toLowerCase())
      );
      setLocalBlockedContacts(nextContacts);
      const nextPortal: PortalPublicData = {
        ...basePortal,
        settings: {
          ...basePortal.settings,
          blockedContacts: nextContacts,
        },
      };
      onUpdatePortalData?.(nextPortal);
      const res = await savePortalDataToSheets(webhookUrl, nextPortal);
      setStatusBanner({
        type: res.success ? 'success' : 'warning',
        text: `تم رفع المنع عن (${entry.displayValue || entry.value}) وحفظ الإعدادات.`,
      });
    } finally {
      setSavingBlockKey(null);
    }
  };

  const duplicateClusters: DuplicateEntityCluster[] = useMemo(
    () => buildDuplicateClusters(submissions, registrants, effectiveDismissedKeys),
    [submissions, registrants, effectiveDismissedKeys]
  );

  const activeSimilarityClustersCount = useMemo(
    () => duplicateClusters.filter((c) => !c.isDismissed).length,
    [duplicateClusters]
  );

  const handleToggleDismissSimilarity = async (dismissKey: string, dismiss: boolean) => {
    if (!dismissKey) return;
    setSavingDismissKey(dismissKey);
    try {
      const basePortal = portalData || getLocalPortalData();
      const prevKeys = basePortal.settings.dismissedSimilarityKeys || localDismissedKeys || [];
      const nextKeys = dismiss
        ? Array.from(new Set([...prevKeys, dismissKey]))
        : prevKeys.filter((k) => k !== dismissKey);
      setLocalDismissedKeys(nextKeys);
      const nextPortal: PortalPublicData = {
        ...basePortal,
        settings: {
          ...basePortal.settings,
          dismissedSimilarityKeys: nextKeys,
        },
      };
      onUpdatePortalData?.(nextPortal);
      const res = await savePortalDataToSheets(webhookUrl, nextPortal);
      setStatusBanner({
        type: res.success ? 'success' : 'warning',
        text: dismiss
          ? 'تم تعليم التشابه كـ «تم الاطلاع» ولن يتكرر تنبيهه.'
          : 'تمت استعادة تنبيه التشابه إلى القائمة النشطة.',
      });
    } finally {
      setSavingDismissKey(null);
    }
  };

  const stats = useMemo(() => {
    const total = registrants.length;
    const disabled = registrants.filter((r) => isDisabledStatus(r.status)).length;
    const active = total - disabled;
    const totalDevices = registrants.reduce((sum, r) => sum + (r.devices?.length || 0), 0);
    return { total, active, disabled, totalDevices };
  }, [registrants]);

  const filteredRegistrants = useMemo(() => {
    const q = normalizeDigits(searchQuery).toLowerCase();
    return registrants.filter((r) => {
      if (statusFilter === 'active' && isDisabledStatus(r.status)) return false;
      if (statusFilter === 'disabled' && !isDisabledStatus(r.status)) return false;
      if (statusFilter === 'has_devices' && (!r.devices || r.devices.length === 0)) return false;
      if (programFilter !== 'ALL') {
        const stuPid = resolveExplicitProgramId(r.programId);
        if (stuPid !== programFilter) return false;
      }
      if (classroomFilter !== 'ALL') {
        const isCustomOnly = isCustomOnlyClassroomValue(r.classroomId);
        if (classroomFilter === CUSTOM_ONLY_CLASSROOM_KEY) {
          if (!isCustomOnly) return false;
        } else {
          if (isCustomOnly) return false;
          const stuCid = resolveExplicitClassroomId(r.programId, r.classroomId);
          if (stuCid !== classroomFilter) return false;
        }
      }
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q) ||
        (r.devices || []).some((d) => (d.location || '').toLowerCase().includes(q))
      );
    });
  }, [registrants, searchQuery, statusFilter, programFilter, classroomFilter, programsList, classroomsList]);

  const handleUploadSubscriberImage = async (
    field: 'add_photo' | 'add_hw' | 'edit_photo' | 'edit_hw',
    file?: File | null
  ) => {
    if (!file) return;
    setUploadingField(field);
    setStatusBanner(null);
    try {
      const prepared = await prepareImageFileForDriveUpload(file);
      const isHw = field === 'add_hw' || field === 'edit_hw';
      const targetId =
        field === 'edit_photo' || field === 'edit_hw'
          ? editingRow?.id || 'student'
          : normalizeDigits(newId) || 'new';
      const targetName =
        field === 'edit_photo' || field === 'edit_hw'
          ? editingRow?.name || ''
          : newName.trim();
      const safeNamePart = targetName ? `_${targetName.replace(/\s+/g, '_')}` : '';
      const cleanName = `${targetId}${safeNamePart}${isHw ? '_خط' : ''}`;
      const subFolderName = isHw ? DRIVE_SUBFOLDER_HANDWRITTEN : DRIVE_SUBFOLDER_PHOTOS;

      const res = await uploadPortalFileToDrive(
        webhookUrl,
        prepared.base64Data,
        cleanName,
        prepared.mimeType,
        STUDENT_AUDIO_DRIVE_FOLDER_ID,
        { subFolderName, keepExactName: false }
      );
      if (res.success && res.url) {
        const uploadedUrl = res.url;
        if (field === 'add_photo') setNewPhotoUrl(uploadedUrl);
        else if (field === 'add_hw') setNewHandwrittenNameUrl(uploadedUrl);
        else if (field === 'edit_photo')
          setEditingRow((prev) => (prev ? { ...prev, photoUrl: uploadedUrl } : prev));
        else if (field === 'edit_hw')
          setEditingRow((prev) =>
            prev ? { ...prev, handwrittenNameUrl: uploadedUrl } : prev
          );
        setStatusBanner({
          type: 'success',
          text: isHw
            ? `تم رفع صورة الاسم بالخط اليدوي إلى مجلد «${subFolderName}» في Google Drive وتعبئة الرابط بنجاح!`
            : `تم رفع الصورة الشخصية إلى مجلد «${subFolderName}» في Google Drive وتعبئة الرابط بنجاح!`,
        });
      } else {
        setStatusBanner({
          type: 'error',
          text: res.error || 'تعذر رفع الصورة إلى Google Drive. تأكد من صلاحية رابط Webhook.',
        });
      }
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء تجهيز ورفع الصورة.',
      });
    } finally {
      setUploadingField(null);
    }
  };

  const handleOpenBulkUploadModal = (mode: 'photo' | 'hw', fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name)
    );
    if (files.length === 0) {
      setStatusBanner({
        type: 'warning',
        text: 'يرجى اختيار ملفات صور صالحة (PNG, JPG, WEBP).',
      });
      return;
    }

    const normRegs = registrants.map((r) => ({
      reg: r,
      normId: normalizeDigits(r.id),
      normName: normalizeArabicForFileMatch(r.name),
    }));

    const rows: BulkMatchRow[] = files.map((file, idx) => {
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const previewUrl = URL.createObjectURL(file);
      const fileDigitsFull = normalizeDigits(baseName);
      const digitTokens: string[] = Array.from(fileDigitsFull.match(/\d+/g) || []);
      const normFileName = normalizeArabicForFileMatch(baseName);

      let matchedId = '';
      let matchReason: BulkMatchRow['matchReason'] = 'none';

      // 1. Exact ID match or numeric token match
      for (const item of normRegs) {
        if (!item.normId) continue;
        if (fileDigitsFull === item.normId || digitTokens.includes(item.normId)) {
          matchedId = item.reg.id;
          matchReason = 'id';
          break;
        }
      }

      // 2. Exact normalized Arabic name match
      if (!matchedId && normFileName) {
        const exactNameMatch = normRegs.find((x) => x.normName === normFileName);
        if (exactNameMatch) {
          matchedId = exactNameMatch.reg.id;
          matchReason = 'name';
        } else {
          // Partial unambiguous containment
          const partialMatches = normRegs.filter(
            (x) =>
              x.normName.length >= 3 &&
              (normFileName.includes(x.normName) || x.normName.includes(normFileName))
          );
          if (partialMatches.length === 1) {
            matchedId = partialMatches[0].reg.id;
            matchReason = 'name';
          }
        }
      }

      return {
        uid: `bulk_${Date.now()}_${idx}`,
        file,
        previewUrl,
        baseName,
        matchedStudentId: matchedId,
        matchReason,
        uploadStatus: 'pending',
      };
    });

    setBulkMode(mode);
    setBulkRows(rows);
    setBulkProgressText('');
  };

  const handleCloseBulkModal = () => {
    if (bulkUploading) return;
    bulkRows.forEach((r) => {
      try {
        URL.revokeObjectURL(r.previewUrl);
      } catch {}
    });
    setBulkRows([]);
    setBulkMode(null);
    setBulkProgressText('');
  };

  const handleExecuteBulkUpload = async () => {
    if (!bulkMode || bulkUploading || bulkRows.length === 0) return;
    setBulkUploading(true);
    const isHw = bulkMode === 'hw';
    const subFolderName = isHw ? DRIVE_SUBFOLDER_HANDWRITTEN : DRIVE_SUBFOLDER_PHOTOS;

    let savedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const updatedMap = new Map<string, string>();

    try {
      for (let i = 0; i < bulkRows.length; i++) {
        const row = bulkRows[i];
        if (!row.matchedStudentId) {
          skippedCount++;
          setBulkRows((prev) =>
            prev.map((x, idx) =>
              idx === i ? { ...x, uploadStatus: 'skipped', detail: 'غير مطابق — تم تجاهله' } : x
            )
          );
          continue;
        }

        const stu = registrants.find((r) => r.id === row.matchedStudentId);
        if (!stu) {
          skippedCount++;
          setBulkRows((prev) =>
            prev.map((x, idx) =>
              idx === i ? { ...x, uploadStatus: 'skipped', detail: 'المشترك غير موجود' } : x
            )
          );
          continue;
        }

        const existingVal = isHw ? stu.handwrittenNameUrl : stu.photoUrl;
        if (bulkSkipExisting && existingVal && existingVal.trim()) {
          skippedCount++;
          setBulkRows((prev) =>
            prev.map((x, idx) =>
              idx === i
                ? { ...x, uploadStatus: 'skipped', detail: 'لديه رابط سابق (تم التخطي)' }
                : x
            )
          );
          continue;
        }

        setBulkProgressText(
          `جاري رفع وحفظ (${i + 1} / ${bulkRows.length}): ${stu.name} (#${stu.id})`
        );
        setBulkRows((prev) =>
          prev.map((x, idx) =>
            idx === i ? { ...x, uploadStatus: 'uploading', detail: 'جاري الرفع إلى Drive...' } : x
          )
        );

        try {
          const prepared = await prepareImageFileForDriveUpload(row.file);
          const cleanFileName = `${stu.id}_${stu.name.replace(/\s+/g, '_')}${isHw ? '_خط' : ''}`;
          const uploadRes = await uploadPortalFileToDrive(
            webhookUrl,
            prepared.base64Data,
            cleanFileName,
            prepared.mimeType,
            STUDENT_AUDIO_DRIVE_FOLDER_ID,
            { subFolderName, keepExactName: true }
          );

          if (!uploadRes.success || !uploadRes.url) {
            failedCount++;
            setBulkRows((prev) =>
              prev.map((x, idx) =>
                idx === i
                  ? {
                      ...x,
                      uploadStatus: 'error',
                      detail: uploadRes.error || 'فشل الرفع إلى Drive',
                    }
                  : x
              )
            );
            continue;
          }

          const newUrl = uploadRes.url;
          const sheetProgLabel = getSheetProgramLabel(stu.programId);
          const sheetClsLabel = getSheetClassroomLabel(stu.programId, stu.classroomId);
          const updRes = await updateIDRegistrantInSheet(webhookUrl, {
            originalId: stu.id,
            id: stu.id,
            name: stu.name,
            status: stu.status || 'مفعّل',
            maxDevices: stu.maxDevices || 1,
            requireLocation: Boolean(stu.requireLocation),
            programId: sheetProgLabel,
            classroomId: sheetClsLabel,
            photoUrl: isHw ? stu.photoUrl || '' : newUrl,
            handwrittenNameUrl: isHw ? newUrl : stu.handwrittenNameUrl || '',
            email: stu.email || '',
            preferredLang: normalizeStudentLang(stu.preferredLang),
          });

          if (!updRes.success) {
            failedCount++;
            setBulkRows((prev) =>
              prev.map((x, idx) =>
                idx === i
                  ? { ...x, uploadStatus: 'error', detail: updRes.message || 'فشل حفظ الرابط بالشيت' }
                  : x
              )
            );
            continue;
          }

          updatedMap.set(stu.id, newUrl);
          savedCount++;
          setBulkRows((prev) =>
            prev.map((x, idx) =>
              idx === i
                ? { ...x, uploadStatus: 'saved', detail: `تم الحفظ في ${subFolderName}` }
                : x
            )
          );
        } catch (itemErr: any) {
          failedCount++;
          setBulkRows((prev) =>
            prev.map((x, idx) =>
              idx === i
                ? {
                    ...x,
                    uploadStatus: 'error',
                    detail: itemErr?.message || 'خطأ غير متوقع أثناء الرفع',
                  }
                : x
            )
          );
        }
      }

      if (updatedMap.size > 0) {
        setRegistrants((prev) =>
          prev.map((r) => {
            const url = updatedMap.get(r.id);
            if (!url) return r;
            return isHw ? { ...r, handwrittenNameUrl: url } : { ...r, photoUrl: url };
          })
        );
      }

      setStatusBanner({
        type: failedCount === 0 ? 'success' : savedCount > 0 ? 'warning' : 'error',
        text: `اكتمل الرفع الجماعي إلى مجلد «${subFolderName}»: تم حفظ ${savedCount}، وتخطي ${skippedCount}، وفشل ${failedCount}.`,
      });
    } finally {
      setBulkUploading(false);
      setBulkProgressText('');
    }
  };

  const handleInitOrUpgradeSheet = async () => {
    setLoading(true);
    setStatusBanner(null);
    const res = await ensureIDRegistrantsSheet(webhookUrl);
    if (res.success) {
      setStatusBanner({
        type: res.supportsDeviceSecurity ? 'success' : 'warning',
        text: res.supportsDeviceSecurity
          ? 'تم تجهيز وترقية أعمدة ورقة ID registrants (15 عموداً تشمل الصورة الشخصية، صورة الخط اليدوي، البريد الإلكتروني، البرنامج والفصل، والروابط وQR) بنجاح!'
          : 'تم إرسال الطلب، ولكن يرجى نشر النسخة الجديدة من Google Apps Script (New Version) لتفعيل الأعمدة الخمسة عشر.',
      });
      await loadRegistrants();
    } else {
      setStatusBanner({ type: 'error', text: res.message });
      setLoading(false);
    }
  };

  const handleAddSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = normalizeDigits(newId);
    const cleanName = newName.trim();
    if (!cleanId || !cleanName) return;

    const resolvedProgId = resolveExplicitProgramId(newProgramId);
    const resolvedClsId = resolveExplicitClassroomId(resolvedProgId, newClassroomId);
    const sheetProgLabel = getSheetProgramLabel(resolvedProgId);
    const sheetClsLabel = getSheetClassroomLabel(resolvedProgId, resolvedClsId);

    setIsAdding(true);
    setStatusBanner(null);
    const res = await addIDRegistrantToSheet(webhookUrl, {
      id: cleanId,
      name: cleanName,
      status: newStatus,
      maxDevices: newMaxDevices,
      requireLocation: newRequireLocation,
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
      photoUrl: newPhotoUrl.trim(),
      handwrittenNameUrl: newHandwrittenNameUrl.trim(),
      email: newEmail.trim(),
      preferredLang: newPreferredLang,
    });

    if (res.success) {
      setNewId('');
      setNewName('');
      setNewMaxDevices(1);
      setNewStatus('مفعّل');
      setNewRequireLocation(false);
      const defPid = defaultProgram?.id || 'prog_default';
      setNewProgramId(defPid);
      setNewClassroomId(resolveExplicitClassroomId(defPid, ''));
      setNewPhotoUrl('');
      setNewHandwrittenNameUrl('');
      setNewEmail('');
      setNewPreferredLang('ar');
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'success',
        text: res.needsScriptUpdate
          ? 'تمت إضافة المشترك بالصيغة الأساسية. لتفعيل الأعمدة المحدّثة يرجى نشر New Version من Apps Script.'
          : `تمت إضافة/تحديث المشترك (${cleanName}) مع تسجيل البرنامج والفصل وروابط الدخول وQR في ورقة ID registrants بنجاح.`,
      });
      await loadRegistrants();
    } else {
      setStatusBanner({ type: 'error', text: res.message });
    }
    setIsAdding(false);
  };

  const handleToggleStatus = async (student: StudentRegistrant) => {
    const nextStatus = isDisabledStatus(student.status) ? 'مفعّل' : 'معطّل';
    const sheetProgLabel = getSheetProgramLabel(student.programId);
    const sheetClsLabel = getSheetClassroomLabel(student.programId, student.classroomId);
    setBusyRowId(student.id);
    setStatusBanner(null);
    const res = await updateIDRegistrantInSheet(webhookUrl, {
      originalId: student.id,
      id: student.id,
      name: student.name,
      status: nextStatus,
      maxDevices: student.maxDevices || 1,
      requireLocation: Boolean(student.requireLocation),
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
      photoUrl: student.photoUrl || '',
      handwrittenNameUrl: student.handwrittenNameUrl || '',
      email: student.email || '',
      preferredLang: normalizeStudentLang(student.preferredLang),
    });
    if (res.success) {
      setRegistrants((prev) =>
        prev.map((r) => (r.id === student.id ? { ...r, status: nextStatus } : r))
      );
      setStatusBanner({
        type: 'success',
        text: `تم تغيير حالة حساب (${student.name}) إلى: ${nextStatus}`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleToggleRequireLocation = async (student: StudentRegistrant) => {
    const nextRequireLoc = !Boolean(student.requireLocation);
    const sheetProgLabel = getSheetProgramLabel(student.programId);
    const sheetClsLabel = getSheetClassroomLabel(student.programId, student.classroomId);
    setBusyRowId(student.id);
    setStatusBanner(null);
    const res = await updateIDRegistrantInSheet(webhookUrl, {
      originalId: student.id,
      id: student.id,
      name: student.name,
      status: student.status || 'مفعّل',
      maxDevices: student.maxDevices || 1,
      requireLocation: nextRequireLoc,
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
      photoUrl: student.photoUrl || '',
      handwrittenNameUrl: student.handwrittenNameUrl || '',
      email: student.email || '',
      preferredLang: normalizeStudentLang(student.preferredLang),
    });
    if (res.success) {
      setRegistrants((prev) =>
        prev.map((r) => (r.id === student.id ? { ...r, requireLocation: nextRequireLoc } : r))
      );
      setStatusBanner({
        type: 'success',
        text: `تم تحديث صلاحية الموقع للمشترك (${student.name}) إلى: ${
          nextRequireLoc ? 'إجبار تحديد الموقع عند الدخول' : 'الموقع مسموح (اختياري)'
        }`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleChangeMaxDevices = async (student: StudentRegistrant, nextMax: number) => {
    const sheetProgLabel = getSheetProgramLabel(student.programId);
    const sheetClsLabel = getSheetClassroomLabel(student.programId, student.classroomId);
    setBusyRowId(student.id);
    setStatusBanner(null);
    const res = await updateIDRegistrantInSheet(webhookUrl, {
      originalId: student.id,
      id: student.id,
      name: student.name,
      status: student.status || 'مفعّل',
      maxDevices: nextMax,
      requireLocation: Boolean(student.requireLocation),
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
      photoUrl: student.photoUrl || '',
      handwrittenNameUrl: student.handwrittenNameUrl || '',
      email: student.email || '',
      preferredLang: normalizeStudentLang(student.preferredLang),
    });
    if (res.success) {
      setRegistrants((prev) =>
        prev.map((r) => (r.id === student.id ? { ...r, maxDevices: nextMax } : r))
      );
      setStatusBanner({
        type: 'success',
        text: `تم ضبط الحد الأقصى للأجهزة للطالب (${student.name}) إلى ${nextMax}`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleChangeProgram = async (student: StudentRegistrant, nextProgramIdRaw: string) => {
    setBusyRowId(student.id);
    setStatusBanner(null);
    const nextProgramId = resolveExplicitProgramId(nextProgramIdRaw);
    const wasCustomOnly = isCustomOnlyClassroomValue(student.classroomId);
    const nextClsId = wasCustomOnly
      ? CUSTOM_ONLY_CLASSROOM_KEY
      : resolveExplicitClassroomId(nextProgramId, '');
    const sheetProgLabel = getSheetProgramLabel(nextProgramId);
    const sheetClsLabel = getSheetClassroomLabel(nextProgramId, nextClsId);
    const res = await updateIDRegistrantInSheet(webhookUrl, {
      originalId: student.id,
      id: student.id,
      name: student.name,
      status: student.status || 'مفعّل',
      maxDevices: student.maxDevices || 1,
      requireLocation: Boolean(student.requireLocation),
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
      photoUrl: student.photoUrl || '',
      handwrittenNameUrl: student.handwrittenNameUrl || '',
      email: student.email || '',
      preferredLang: normalizeStudentLang(student.preferredLang),
    });
    if (res.success) {
      setRegistrants((prev) =>
        prev.map((r) =>
          r.id === student.id
            ? { ...r, programId: sheetProgLabel, classroomId: sheetClsLabel }
            : r
        )
      );
      setStatusBanner({
        type: 'success',
        text: `تم تخصيص برنامج «${sheetProgLabel}» للطالب (${student.name}) وحفظ الاسم في العمود I بنجاح.`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleChangeClassroom = async (student: StudentRegistrant, nextClassroomIdRaw: string) => {
    setBusyRowId(student.id);
    setStatusBanner(null);
    const resolvedPid = resolveExplicitProgramId(student.programId);
    const nextClassroomId = resolveExplicitClassroomId(resolvedPid, nextClassroomIdRaw);
    const sheetProgLabel = getSheetProgramLabel(resolvedPid);
    const sheetClsLabel = getSheetClassroomLabel(resolvedPid, nextClassroomId);
    const res = await updateIDRegistrantInSheet(webhookUrl, {
      originalId: student.id,
      id: student.id,
      name: student.name,
      status: student.status || 'مفعّل',
      maxDevices: student.maxDevices || 1,
      requireLocation: Boolean(student.requireLocation),
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
      photoUrl: student.photoUrl || '',
      handwrittenNameUrl: student.handwrittenNameUrl || '',
      email: student.email || '',
      preferredLang: normalizeStudentLang(student.preferredLang),
    });
    if (res.success) {
      setRegistrants((prev) =>
        prev.map((r) =>
          r.id === student.id
            ? { ...r, programId: sheetProgLabel, classroomId: sheetClsLabel }
            : r
        )
      );
      setStatusBanner({
        type: 'success',
        text: `تم تخصيص فصل «${sheetClsLabel}» للطالب (${student.name}) وحفظ الاسم في العمود L بنجاح.`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleChangePreferredLang = async (
    student: StudentRegistrant,
    nextLang: SupportedLang
  ) => {
    setBusyRowId(student.id);
    setStatusBanner(null);
    const ok = await updateIDRegistrantLangInSheet(webhookUrl, student.id, nextLang);
    if (ok) {
      setRegistrants((prev) =>
        prev.map((r) => (r.id === student.id ? { ...r, preferredLang: nextLang } : r))
      );
      const label = nextLang === 'th' ? 'التايلاندية (ไทย)' : nextLang === 'en' ? 'الإنجليزية (English)' : 'العربية';
      setStatusBanner({
        type: 'success',
        text: `تم تحديث اللغة المفضلة للطالب (${student.name}) إلى: ${label} في العمود P.`,
      });
    } else {
      setStatusBanner({
        type: 'error',
        text: 'تعذر حفظ اللغة المفضلة في الشيت.',
      });
    }
    setBusyRowId(null);
  };

  const handleResetDevices = async (student: StudentRegistrant) => {
    setConfirmResetId(null);
    setBusyRowId(student.id);
    setStatusBanner(null);
    const res = await resetRegistrantDevicesInSheet(webhookUrl, student.id);
    if (res.success) {
      setRegistrants((prev) =>
        prev.map((r) => (r.id === student.id ? { ...r, devices: [] } : r))
      );
      setStatusBanner({
        type: 'success',
        text: `تم تصفير جميع الأجهزة المسجلة للطالب (${student.name}) بنجاح. يمكنه الآن الدخول من جهاز جديد.`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleDeleteSubscriber = async (student: StudentRegistrant) => {
    setConfirmDeleteId(null);
    setBusyRowId(student.id);
    setStatusBanner(null);
    const res = await deleteIDRegistrantFromSheet(webhookUrl, student.id);
    if (res.success) {
      setRegistrants((prev) => prev.filter((r) => r.id !== student.id));
      setStatusBanner({
        type: 'success',
        text: `تم حذف المشترك (${student.name}) من ورقة ID registrants.`,
      });
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setBusyRowId(null);
  };

  const handleSyncProgramNamesToSheet = async () => {
    if (!webhookUrl || isSyncingLabels) return;
    const rowsToUpdate = registrants.filter((r) => {
      const targetProg = getSheetProgramLabel(r.programId);
      const targetCls = getSheetClassroomLabel(r.programId, r.classroomId);
      return (
        String(r.programId || '').trim() !== targetProg ||
        String(r.classroomId || '').trim() !== targetCls
      );
    });
    if (rowsToUpdate.length === 0) {
      setStatusBanner({
        type: 'success',
        text: 'جميع صفوف الشيت مسجّلة بالمسميات العربية المقروءة بالفعل في العمود I والعمود L ✓',
      });
      return;
    }
    setIsSyncingLabels(true);
    setStatusBanner(null);
    let updatedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < rowsToUpdate.length; i++) {
        const stu = rowsToUpdate[i];
        const targetProg = getSheetProgramLabel(stu.programId);
        const targetCls = getSheetClassroomLabel(stu.programId, stu.classroomId);
        setSyncLabelsProgress(`تحويل مسميات (${i + 1} / ${rowsToUpdate.length}): ${stu.name}`);
        const res = await updateIDRegistrantInSheet(webhookUrl, {
          originalId: stu.id,
          id: stu.id,
          name: stu.name,
          status: stu.status || 'مفعّل',
          maxDevices: stu.maxDevices || 1,
          requireLocation: Boolean(stu.requireLocation),
          programId: targetProg,
          classroomId: targetCls,
          photoUrl: stu.photoUrl || '',
          handwrittenNameUrl: stu.handwrittenNameUrl || '',
          email: stu.email || '',
          preferredLang: normalizeStudentLang(stu.preferredLang),
        });
        if (res.success) updatedCount++;
        else failedCount++;
      }
      await loadRegistrants();
      setStatusBanner({
        type: failedCount === 0 ? 'success' : 'warning',
        text: `تم تحديث مسميات البرنامج والفصل في الأعمدة I و L لـ ${updatedCount} مشترك${failedCount > 0 ? ` (تعذّر ${failedCount})` : ''} بنجاح!`,
      });
    } finally {
      setIsSyncingLabels(false);
      setSyncLabelsProgress('');
    }
  };

  const handleSaveEditModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setIsSavingEdit(true);
    setStatusBanner(null);
    const cleanProgId = resolveExplicitProgramId(editingRow.programId);
    const cleanClsId = resolveExplicitClassroomId(cleanProgId, editingRow.classroomId);
    const sheetProgLabel = getSheetProgramLabel(cleanProgId);
    const sheetClsLabel = getSheetClassroomLabel(cleanProgId, cleanClsId);
    const res = await updateIDRegistrantInSheet(webhookUrl, {
      ...editingRow,
      programId: sheetProgLabel,
      classroomId: sheetClsLabel,
    });
    if (res.success) {
      setStatusBanner({
        type: 'success',
        text: `تم تحديث بيانات (${editingRow.name}) وحفظ اسم البرنامج والفصل في العمودين I و L بنجاح.`,
      });
      setEditingRow(null);
      await loadRegistrants();
    } else {
      setStatusBanner({
        type: res.needsScriptUpdate ? 'warning' : 'error',
        text: res.message,
      });
    }
    setIsSavingEdit(false);
  };

  const resolvedBotUsername = useMemo(
    () => (botUsername || getSavedPortalBotUsername() || '').replace(/^@/, '').trim(),
    [botUsername]
  );

  const getAutoLoginUrl = (student: StudentRegistrant) =>
    student.directLoginUrl ||
    `${window.location.origin}${window.location.pathname}?student_id=${encodeURIComponent(
      student.id
    )}&student_name=${encodeURIComponent(student.name)}`;

  const getTelegramQuickJoinUrl = (student: StudentRegistrant) =>
    student.telegramDirectUrl ||
    (resolvedBotUsername ? buildTelegramBotStartLink(resolvedBotUsername, student.id) : '');

  const handleOpenQrModal = async (student: StudentRegistrant) => {
    setQrStudent(student);
    setQrTab('login');
    setCopiedLink(false);
    const autoLoginUrl = getAutoLoginUrl(student);
    const tgUrl = getTelegramQuickJoinUrl(student);
    try {
      const [loginDataUrl, tgDataUrl] = await Promise.all([
        QRCode.toDataURL(autoLoginUrl, { width: 280, margin: 2 }),
        tgUrl ? QRCode.toDataURL(tgUrl, { width: 280, margin: 2 }) : Promise.resolve(''),
      ]);
      setQrImageUrl(loginDataUrl);
      setTgQrImageUrl(tgDataUrl);
    } catch {
      setQrImageUrl('');
      setTgQrImageUrl('');
    }
  };

  const handleCopyAutoLoginLink = async (student: StudentRegistrant, customUrl?: string) => {
    try {
      await navigator.clipboard.writeText(customUrl || getAutoLoginUrl(student));
      setCopiedLink(true);
      setCopiedRowLinkId(student.id);
      window.setTimeout(() => {
        setCopiedLink(false);
        setCopiedRowLinkId((prev) => (prev === student.id ? null : prev));
      }, 2000);
    } catch {}
  };

  return (
    <div className="space-y-6 font-cairo" dir="rtl">
      {/* Header Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
              <span>إدارة المشتركين والأجهزة (ID registrants)</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {stats.total} مشترك
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              تحكم مركزي كامل بحسابات الطلاب، التفعيل والتعطيل الفوري، الحد الأقصى للأجهزة المسموحة، تتبع الموقع التقريبي وآخر تسجيل دخول.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSyncProgramNamesToSheet}
            disabled={loading || isSyncingLabels || !webhookUrl || registrants.length === 0}
            title="تحويل الرموز البرمجية القديمة (مثل prog_ و cls_) إلى المسميات العربية المسجلة في العمود I والعمود L"
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold border border-emerald-200 transition-all cursor-pointer disabled:opacity-60"
          >
            {isSyncingLabels ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            ) : (
              <Layers className="w-4 h-4 text-emerald-700" />
            )}
            <span>{syncLabelsProgress || 'تحديث مسميات الشيت (I و L)'}</span>
          </button>

          <button
            type="button"
            onClick={handleInitOrUpgradeSheet}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 transition-all cursor-pointer disabled:opacity-60"
          >
            <Wrench className="w-4 h-4 text-indigo-600" />
            <span>تجهيز / ترقية أعمدة الشيت</span>
          </button>

          <button
            type="button"
            onClick={loadRegistrants}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث من الشيت</span>
          </button>
        </div>
      </div>

      {/* Warning if Apps Script needs New Version */}
      {!loading && !supportsDeviceSecurity && webhookUrl && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 text-xs leading-relaxed">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold">تذكير: لم يتم تفعيل النسخة الجديدة من Google Apps Script بعد</p>
            <p className="mt-0.5 text-amber-800">
              لتفعيل قفل الأجهزة، تعطيل/تفعيل الحسابات، وتسجيل الموقع الجغرافي في ورقة <code className="font-mono font-bold">ID registrants</code>،
              افتح تبويب <strong>إعدادات ربط Google Sheets</strong> ← انسخ الكود المحدّث ← ثم في Apps Script اختر{' '}
              <strong>Deploy ← Manage deployments ← Edit ← New version</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Status Banner */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 animate-in fade-in duration-150 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusBanner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Inner Sub-Tabs: Subscribers List vs Similarity Detection */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setInnerTab('list')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 border cursor-pointer transition-all ${
            innerTab === 'list'
              ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>قائمة المشتركين والأجهزة ({stats.total})</span>
        </button>

        <button
          type="button"
          onClick={() => setInnerTab('similarity')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 border cursor-pointer transition-all ${
            innerTab === 'similarity'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : activeSimilarityClustersCount > 0
              ? 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>تشابه البيانات ({activeSimilarityClustersCount})</span>
        </button>
      </div>

      {innerTab === 'similarity' && (
        <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                فحص تشابه البيانات بين المشتركين وطلبات التسجيل
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يكتشف تلقائياً تشابه الجهاز (Device ID)، الموقع الجغرافي، رقم الهاتف، البريد الإلكتروني، معرف التواصل، أو الاسم الكامل، مع إمكانية الحظر الصامت من التسجيل مستقبلاً أو تعليم الحالة كـ «تم الاطلاع».
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  checked={showDismissedClusters}
                  onChange={(e) => setShowDismissedClusters(e.target.checked)}
                  className="w-3.5 h-3.5 accent-amber-600"
                />
                <span>إظهار الحالات المتجاهلة ({duplicateClusters.filter((c) => c.isDismissed).length})</span>
              </label>
              <button
                type="button"
                disabled={loading}
                onClick={loadRegistrants}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>إعادة الفحص</span>
              </button>
            </div>
          </div>

          {(() => {
            const visibleClusters = showDismissedClusters
              ? duplicateClusters
              : duplicateClusters.filter((c) => !c.isDismissed);
            if (visibleClusters.length === 0) {
              return (
                <div className="p-8 rounded-2xl bg-emerald-50/50 border border-emerald-200 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <div className="text-sm font-extrabold text-emerald-950">
                    لا توجد تنبيهات تشابه نشطة حالياً
                  </div>
                  <p className="text-xs text-emerald-800/80">
                    عند تسجيل مشتركين بنفس الجهاز أو الموقع الجغرافي أو رقم الهاتف أو البريد أو معرف التواصل أو الاسم، ستظهر هنا للمراجعة أو المنع.
                  </p>
                </div>
              );
            }
            return (
              <div className="space-y-3">
                {visibleClusters.map((cluster) => (
                  <div
                    key={cluster.key}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      cluster.isDismissed
                        ? 'bg-slate-50/70 border-slate-200 opacity-80'
                        : 'bg-amber-50/40 border-amber-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                            cluster.matchType === 'phone'
                              ? 'bg-rose-100 text-rose-900 border-rose-200'
                              : cluster.matchType === 'email'
                              ? 'bg-sky-100 text-sky-900 border-sky-200'
                              : cluster.matchType === 'social'
                              ? 'bg-indigo-100 text-indigo-900 border-indigo-200'
                              : cluster.matchType === 'device'
                              ? 'bg-slate-900 text-amber-300 border-slate-700'
                              : cluster.matchType === 'location'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                              : 'bg-amber-100 text-amber-900 border-amber-200'
                          }`}
                        >
                          {cluster.matchTypeLabel}
                        </span>
                        <span dir="ltr" className="font-mono text-xs font-extrabold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                          {cluster.displayValue}
                        </span>
                        <span className="text-xs font-bold text-slate-600">
                          ({cluster.members.length} سجلات متطابقة)
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={savingDismissKey === cluster.dismissKey}
                        onClick={() =>
                          handleToggleDismissSimilarity(cluster.dismissKey, !cluster.isDismissed)
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                          cluster.isDismissed
                            ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {savingDismissKey === cluster.dismissKey
                            ? 'جاري الحفظ...'
                            : cluster.isDismissed
                            ? 'استعادة التنبيه'
                            : 'تم الاطلاع (تجاهل التنبيه)'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {cluster.members.map((m) => {
                        const devBlocked = Boolean(
                          m.deviceId && blockedDevicesSet.has(m.deviceId.trim().toLowerCase())
                        );
                        const hasContacts = Boolean(m.phone || m.email || m.social);
                        const contactsBlocked = hasContacts && isMemberContactsBlocked(m);
                        return (
                          <div
                            key={`${m.kind}_${m.id}`}
                            className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5 text-xs flex flex-col justify-between"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-bold">
                                  ID: {m.id}
                                </span>
                                {m.status && (
                                  <span className="text-[10px] font-bold text-slate-500 truncate">
                                    {m.status}
                                  </span>
                                )}
                              </div>
                              <div className="font-extrabold text-slate-900">{m.name}</div>
                              {m.phone && (
                                <div dir="ltr" className="text-[11px] font-mono text-slate-600">
                                  📱 {m.phone}
                                </div>
                              )}
                              {m.email && (
                                <div dir="ltr" className="text-[11px] font-mono text-slate-600 truncate">
                                  ✉️ {m.email}
                                </div>
                              )}
                              {m.social && (
                                <div dir="ltr" className="text-[11px] font-mono text-sky-800 truncate">
                                  @{m.social.replace(/^@/, '')}
                                </div>
                              )}
                              {m.deviceId && (
                                <div dir="ltr" className="text-[11px] font-mono text-indigo-800 truncate">
                                  💻 {m.deviceId}
                                </div>
                              )}
                              {m.location && (
                                <div className="text-[11px] text-emerald-800 font-semibold truncate">
                                  📍 {m.location}
                                </div>
                              )}
                              {m.createdAt && (
                                <div className="text-[10px] text-slate-400">تاريخ التسجيل: {m.createdAt}</div>
                              )}
                            </div>

                            {(m.deviceId || hasContacts) && (
                              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                                {m.deviceId && (
                                  <button
                                    type="button"
                                    disabled={savingBlockKey === `dev:${m.deviceId}`}
                                    onClick={() => void handleToggleBlockDeviceId(m.deviceId!, m.name)}
                                    className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                                      devBlocked
                                        ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                                        : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                                    }`}
                                  >
                                    <Ban className="w-3 h-3" />
                                    <span>{devBlocked ? 'إلغاء منع الجهاز' : 'منع هذا الجهاز'}</span>
                                  </button>
                                )}
                                {hasContacts && (
                                  <button
                                    type="button"
                                    disabled={savingBlockKey === `contacts:${m.id || m.name || ''}`}
                                    onClick={() => void handleToggleBlockMemberContacts(m)}
                                    className={`px-2 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                                      contactsBlocked
                                        ? 'bg-rose-700 text-white border-rose-700 hover:bg-rose-800'
                                        : 'bg-white text-rose-800 border-rose-200 hover:bg-rose-50'
                                    }`}
                                  >
                                    <ShieldOff className="w-3 h-3" />
                                    <span>{contactsBlocked ? 'إلغاء منع البيانات' : 'منع هذه البيانات'}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Blocked Devices & Contact Data Management Box */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldOff className="w-4 h-4 text-rose-600" />
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  قائمة الأجهزة والبيانات الممنوعة من التسجيل ({effectiveBlockedDevices.length + effectiveBlockedContacts.length})
                </h4>
              </div>
              <span className="text-[11px] text-slate-500">
                يُمنع أي تسجيل جديد يطابق هذه القائمة بصمت مع توجيه الزائر للتواصل مع الإدارة.
              </span>
            </div>

            {effectiveBlockedDevices.length === 0 && effectiveBlockedContacts.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-500 text-center">
                لا توجد أجهزة أو بيانات محظورة من التسجيل حالياً.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {effectiveBlockedDevices.map((devId) => (
                  <div
                    key={`blk_dev_${devId}`}
                    className="p-3 rounded-xl bg-rose-50/60 border border-rose-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold text-rose-700">جهاز ممنوع</div>
                      <div dir="ltr" className="font-mono font-bold text-slate-900 truncate" title={devId}>
                        {devId}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingBlockKey === `dev:${devId}`}
                      onClick={() => void handleToggleBlockDeviceId(devId)}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-rose-200 text-rose-800 text-[11px] font-extrabold cursor-pointer shrink-0"
                    >
                      إلغاء المنع
                    </button>
                  </div>
                ))}

                {effectiveBlockedContacts.map((entry, idx) => (
                  <div
                    key={`blk_ct_${entry.type}_${entry.value}_${idx}`}
                    className="p-3 rounded-xl bg-rose-50/60 border border-rose-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold text-rose-700">
                        {entry.type === 'phone'
                          ? 'هاتف ممنوع'
                          : entry.type === 'email'
                          ? 'بريد ممنوع'
                          : 'معرف تواصل ممنوع'}
                        {entry.studentName ? ` · ${entry.studentName}` : ''}
                      </div>
                      <div dir="ltr" className="font-mono font-bold text-slate-900 truncate">
                        {entry.displayValue || entry.value}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingBlockKey === `unblock:${entry.type}:${entry.value}`}
                      onClick={() => void handleUnblockSingleContact(entry)}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-rose-200 text-rose-800 text-[11px] font-extrabold cursor-pointer shrink-0"
                    >
                      إلغاء المنع
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {innerTab === 'list' && (
        <>
          {/* Stats Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">إجمالي المشتركين</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.total}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/70 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-700">حسابات مفعّلة</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{stats.active}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-rose-200/70 shadow-2xs">
          <div className="text-[11px] font-bold text-rose-700">حسابات معطّلة</div>
          <div className="text-2xl font-black text-rose-700 mt-1">{stats.disabled}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-indigo-200/70 shadow-2xs">
          <div className="text-[11px] font-bold text-indigo-700">الأجهزة الموثقة</div>
          <div className="text-2xl font-black text-indigo-700 mt-1">{stats.totalDevices}</div>
        </div>
      </div>

      {/* Bulk Image Upload & Auto-Match Card */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              الرفع الجماعي للصور ومطابقتها تلقائياً بالاسم أو الـ ID
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              ارفع عشرات الصور دفعة واحدة (مثل <code className="font-mono font-bold">1001.png</code> أو{' '}
              <code className="font-mono font-bold">خالد المنصور.png</code>)؛ تُحفظ تلقائياً في مجلدين منفصلين داخل Google Drive:{' '}
              <strong className="text-indigo-700">{DRIVE_SUBFOLDER_PHOTOS}</strong> و{' '}
              <strong className="text-emerald-700">{DRIVE_SUBFOLDER_HANDWRITTEN}</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="px-3.5 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors">
            <ImageIcon className="w-4 h-4 text-indigo-600" />
            <span>رفع جماعي للصور الشخصية (العمود M)</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const fl = e.target.files;
                handleOpenBulkUploadModal('photo', fl);
                e.target.value = '';
              }}
            />
          </label>

          <label className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors">
            <PenTool className="w-4 h-4 text-emerald-600" />
            <span>رفع جماعي لصور الخط اليدوي (العمود N)</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const fl = e.target.files;
                handleOpenBulkUploadModal('hw', fl);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* Main Content: Add Form + List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: Add New Subscriber */}
        <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200/80 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <UserPlus className="w-5 h-5 text-indigo-600" />
            <h3 className="text-sm font-extrabold text-slate-900">إضافة مشترك جديد</h3>
          </div>

          <form onSubmit={handleAddSubscriber} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رقم المشترك (ID) - العمود A
              </label>
              <input
                type="text"
                required
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="مثال: 1005"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                اسم المشترك - العمود B
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثال: خالد المنصور"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">الحالة - العمود C</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as 'مفعّل' | 'معطّل')}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="مفعّل">مفعّل</option>
                  <option value="معطّل">معطّل</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">أقصى أجهزة - العمود D</label>
                <select
                  value={newMaxDevices}
                  onChange={(e) => setNewMaxDevices(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((num) => (
                    <option key={num} value={num}>
                      {num} {num === 1 ? 'جهاز' : 'أجهزة'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                تحديد الموقع (Location) عند الدخول — العمود F
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewRequireLocation(false)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    !newRequireLocation
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>مسموح (اختياري)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewRequireLocation(true)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    newRequireLocation
                      ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>إجبار تحديد الموقع</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                البرنامج التدريبي المخصص — العمود I
              </label>
              <select
                value={resolveExplicitProgramId(newProgramId)}
                onChange={(e) => {
                  const pid = resolveExplicitProgramId(e.target.value);
                  setNewProgramId(pid);
                  setNewClassroomId(resolveExplicitClassroomId(pid, ''));
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {programsList.map((prog) => (
                  <option key={prog.id} value={prog.id}>
                    {prog.name}
                    {prog.isDefault ? ' (البرنامج الافتراضي)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                الفصل / الدفعة المخصصة — العمود L
              </label>
              <select
                value={resolveExplicitClassroomId(newProgramId, newClassroomId)}
                onChange={(e) => setNewClassroomId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-indigo-50/50 border border-indigo-200 text-xs font-bold text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {getClassroomsForProgram(newProgramId).map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {cls.isDefault ? ' (أساسي)' : ''}
                  </option>
                ))}
                <option value={CUSTOM_ONLY_CLASSROOM_KEY}>
                  جدول خاص فقط (مفصول عن الفصول)
                </option>
              </select>
              <p className="text-[10px] text-slate-400 mt-1">
                يُحفظ اسم البرنامج المقروء في العمود I واسم الفصل في العمود L تلقائياً بدلاً من الرموز البرمجية.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                البريد الإلكتروني للطالب (اختياري) — العمود O
              </label>
              <input
                type="email"
                dir="ltr"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                اللغة المفضلة للشهادة والتقرير والإشعارات — العمود P
              </label>
              <select
                value={newPreferredLang}
                onChange={(e) => setNewPreferredLang(e.target.value as SupportedLang)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ar">🇸🇦 العربية (ar)</option>
                <option value="th">🇹🇭 التايلاندية — ภาษาไทย (th)</option>
                <option value="en">🇬🇧 الإنجليزية — English (en)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رابط الصورة الشخصية للشهادة (اختياري) — العمود M
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={newPhotoUrl}
                  onChange={(e) => setNewPhotoUrl(e.target.value)}
                  placeholder="https://... (Drive أو رابط مباشر)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <label className="px-2.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0">
                  {uploadingField === 'add_photo' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>رفع صورة</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingField !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadSubscriberImage('add_photo', f);
                    }}
                  />
                </label>
                {newPhotoUrl.trim() && (
                  <img
                    src={getDirectImageUrl(newPhotoUrl.trim())}
                    alt=""
                    className="w-9 h-9 rounded-lg border border-slate-200 object-cover bg-white shrink-0"
                  />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                رابط صورة الاسم بالخط اليدوي للشهادة (اختياري) — العمود N
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={newHandwrittenNameUrl}
                  onChange={(e) => setNewHandwrittenNameUrl(e.target.value)}
                  placeholder="https://... (PNG شفاف)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <label className="px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0">
                  {uploadingField === 'add_hw' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>رفع صورة</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingField !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadSubscriberImage('add_hw', f);
                    }}
                  />
                </label>
                {newHandwrittenNameUrl.trim() && (
                  <img
                    src={getDirectImageUrl(newHandwrittenNameUrl.trim())}
                    alt=""
                    className="w-12 h-9 rounded-lg border border-slate-200 object-contain bg-white shrink-0"
                  />
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isAdding}
              className="w-full py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{isAdding ? 'جاري الحفظ...' : 'إضافة إلى ورقة ID registrants'}</span>
            </button>
          </form>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
            <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>آلية حماية الحساب والأجهزة:</span>
            </div>
            <p>• يربط النظام كل متصفح بمعرّف فريد تلقائياً عند دخول الطالب.</p>
            <p>• إذا استبدل الطالب جهازه ووصل للحد الأقصى، اضغط <strong>تصفير الأجهزة</strong> للسماح له بالدخول مجدداً.</p>
            <p>• يتم قبول الأرقام العربية والإنجليزية (١٠٠١ = 1001) تلقائياً.</p>
          </div>
        </div>

        {/* Right: Subscribers List */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-slate-200/80 space-y-3">
          {/* Search + Filter */}
          <div className="space-y-2 pb-2.5 border-b border-slate-100">
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث برقم ID أو اسم المشترك أو المدينة..."
                  className="w-full pr-9 pl-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { key: 'all', label: 'الكل' },
                    { key: 'active', label: 'مفعّل' },
                    { key: 'disabled', label: 'معطّل' },
                    { key: 'has_devices', label: 'بأجهزة مسجلة' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      statusFilter === tab.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={programFilter}
                onChange={(e) => {
                  setProgramFilter(e.target.value);
                  setClassroomFilter('ALL');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">كل البرامج ({programsList.length})</option>
                {programsList.map((prog) => (
                  <option key={prog.id} value={prog.id}>
                    برنامج: {prog.name}
                  </option>
                ))}
              </select>

              <select
                value={classroomFilter}
                onChange={(e) => setClassroomFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-[11px] font-bold text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">كل الفصول</option>
                {(programFilter === 'ALL'
                  ? programsList.flatMap((prog) =>
                      getClassroomsForProgram(prog.id).map((cls) => ({
                        id: cls.id,
                        label: `${prog.name} — ${cls.name}`,
                      }))
                    )
                  : getClassroomsForProgram(programFilter).map((cls) => ({
                      id: cls.id,
                      label: `فصل: ${cls.name}`,
                    }))
                ).map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
                <option value={CUSTOM_ONLY_CLASSROOM_KEY}>
                  جدول خاص فقط (مفصول عن الفصول)
                </option>
              </select>

              <span className="text-[11px] font-bold text-slate-500 mr-auto tabular-nums">
                المعروض: <strong className="text-slate-900">{filteredRegistrants.length}</strong> من{' '}
                {registrants.length}
              </span>

              {(programFilter !== 'ALL' || classroomFilter !== 'ALL' || statusFilter !== 'all' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setProgramFilter('ALL');
                    setClassroomFilter('ALL');
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  تصفير الفلاتر
                </button>
              )}
            </div>
          </div>

          {/* List */}
          {loading && registrants.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span>جاري تحميل قائمة المشتركين...</span>
            </div>
          ) : filteredRegistrants.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              لا توجد نتائج مطابقة لبحثك.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredRegistrants.map((student) => {
                const disabled = isDisabledStatus(student.status);
                const maxDev = student.maxDevices || 1;
                const devices = student.devices || [];
                const isBusy = busyRowId === student.id;
                const isExpanded = expandedDevicesId === student.id;
                const resolvedStuPid = resolveExplicitProgramId(student.programId);
                const resolvedStuCid = resolveExplicitClassroomId(student.programId, student.classroomId);
                const isCustomOnlyStu = isCustomOnlyClassroomValue(student.classroomId);
                const stuProg =
                  programsList.find((p) => p.id === resolvedStuPid) || defaultProgram;
                const pCol = PROGRAM_COLOR_META[stuProg?.color || 'emerald'];

                const stuProgClassrooms = getClassroomsForProgram(stuProg?.id);
                const stuCls = isCustomOnlyStu
                  ? null
                  : stuProgClassrooms.find((c) => c.id === resolvedStuCid) ||
                    stuProgClassrooms.find((c) => c.isDefault) ||
                    stuProgClassrooms[0];

                const stuNormId = normalizeDigits(student.id);
                const stuCustomPlan = (customSchedules || []).find(
                  (p) =>
                    p.enabled !== false &&
                    Array.isArray(p.studentIds) &&
                    p.studentIds.some((id) => normalizeDigits(id) === stuNormId)
                );

                return (
                  <div
                    key={student.id}
                    className={`rounded-xl border px-3 py-2.5 transition-all ${
                      disabled
                        ? 'bg-rose-50/40 border-rose-200/80'
                        : 'bg-slate-50/60 border-slate-200/90 hover:border-indigo-200'
                    }`}
                  >
                    <div className="flex flex-col gap-2">
                      {/* Row 1: Identity, Name, Status & Details */}
                      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          {student.photoUrl && (
                            <img
                              src={getDirectImageUrl(student.photoUrl)}
                              alt={student.name}
                              className="w-7 h-7 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                            />
                          )}
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-amber-300 font-mono font-bold text-[11px] shrink-0">
                            #{student.id}
                          </span>
                          <span className="font-extrabold text-[13px] text-slate-900 leading-snug">
                            {student.name}
                          </span>
                          {student.handwrittenNameUrl && (
                            <span
                              title="توجد صورة اسم بخط اليد للشهادة"
                              className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold"
                            >
                              خط يد ✓
                            </span>
                          )}
                          {student.email && (
                            <span
                              title={student.email}
                              dir="ltr"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-mono"
                            >
                              <Mail className="w-2.5 h-2.5" />
                              <span className="truncate max-w-[140px]">{student.email}</span>
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(student)}
                            title="انقر لتبديل حالة التفعيل"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all disabled:opacity-50 ${
                              disabled
                                ? 'bg-rose-100 text-rose-800 border border-rose-200 hover:bg-rose-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-200'
                            }`}
                          >
                            {disabled ? (
                              <>
                                <Ban className="w-3 h-3" />
                                <span>معطّل</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>مفعّل</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busyRowId === student.id}
                            onClick={() => handleToggleRequireLocation(student)}
                            title={
                              student.requireLocation
                                ? 'اضغط لتحويل الموقع إلى اختياري (مسموح)'
                                : 'اضغط لإجبار المشترك على تحديد الموقع عند الدخول'
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer disabled:opacity-60 ${
                              student.requireLocation
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
                            }`}
                          >
                            <MapPin className="w-3 h-3" />
                            <span>{student.requireLocation ? 'الموقع إجباري' : 'الموقع مسموح'}</span>
                          </button>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${pCol.pillBg} ${pCol.pillText} ${pCol.pillBorder}`}
                          >
                            <Layers className="w-3 h-3" />
                            <span>{stuProg?.name || 'البرنامج الافتراضي'}</span>
                          </span>

                          {isCustomOnlyStu ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-fuchsia-50 text-fuchsia-800 border border-fuchsia-200">
                              <Unlink className="w-3 h-3" />
                              <span>جدول خاص فقط (مفصول عن الفصول)</span>
                            </span>
                          ) : (
                            stuCls && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                <span>فصل: {stuCls.name}</span>
                              </span>
                            )
                          )}

                          {stuCustomPlan && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-purple-100 text-purple-900 border border-purple-300">
                              <CalendarDays className="w-3 h-3" />
                              <span>جدول خاص نشط: {stuCustomPlan.name}</span>
                            </span>
                          )}

                          {(() => {
                            const sLang = normalizeStudentLang(student.preferredLang);
                            return (
                              <span
                                title="اللغة المفضلة المحفوظة في العمود P"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-purple-50 text-purple-800 border border-purple-200"
                              >
                                {sLang === 'th' ? '🇹🇭 ไทย' : sLang === 'en' ? '🇬🇧 EN' : '🇸🇦 عربي'}
                              </span>
                            );
                          })()}
                        </div>

                        {/* Devices & Last Location Summary */}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDevicesId(isExpanded ? null : student.id)
                            }
                            className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline cursor-pointer"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            <span>
                              الأجهزة: {devices.length} / {maxDev}
                            </span>
                          </button>

                          {devices.length > 0 && devices[devices.length - 1]?.location && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <MapPin className="w-3 h-3 text-emerald-600" />
                              <span>{devices[devices.length - 1].location}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Controls & Action Buttons */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/70">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-500">البرنامج:</span>
                            <select
                              disabled={isBusy}
                              value={resolveExplicitProgramId(student.programId)}
                              onChange={(e) =>
                                handleChangeProgram(student, e.target.value)
                              }
                              className="text-[11px] font-extrabold text-indigo-800 bg-transparent focus:outline-none cursor-pointer max-w-[140px]"
                            >
                              {programsList.map((prog) => (
                                <option key={prog.id} value={prog.id}>
                                  {prog.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1 bg-indigo-50/70 px-2 py-1 rounded-lg border border-indigo-200">
                            <span className="text-[10px] font-bold text-indigo-700">الفصل:</span>
                            <select
                              disabled={isBusy}
                              value={resolveExplicitClassroomId(
                                student.programId,
                                student.classroomId
                              )}
                              onChange={(e) =>
                                handleChangeClassroom(student, e.target.value)
                              }
                              className="text-[11px] font-extrabold text-indigo-900 bg-transparent focus:outline-none cursor-pointer max-w-[140px]"
                            >
                              {stuProgClassrooms.map((cls) => (
                                <option key={cls.id} value={cls.id}>
                                  {cls.name}
                                </option>
                              ))}
                              <option value={CUSTOM_ONLY_CLASSROOM_KEY}>
                                جدول خاص فقط (مفصول عن الفصول)
                              </option>
                            </select>
                          </div>

                          {stuCustomPlan && !isCustomOnlyStu && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleChangeClassroom(student, CUSTOM_ONLY_CLASSROOM_KEY)
                              }
                              title="فصل المشترك عن الفصل السابق ليعتمد على جدوله الخاص فقط"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[10px] font-extrabold text-amber-900 cursor-pointer disabled:opacity-50"
                            >
                              <Unlink className="w-3 h-3" />
                              <span>فصل عن الفصل القديم</span>
                            </button>
                          )}

                          <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-200">
                            <span className="text-[10px] font-bold text-slate-500">الأجهزة:</span>
                            <select
                              disabled={isBusy}
                              value={maxDev}
                              onChange={(e) =>
                                handleChangeMaxDevices(student, Number(e.target.value))
                              }
                              className="text-[11px] font-extrabold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                            >
                              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1 bg-purple-50/70 px-2 py-1 rounded-lg border border-purple-200">
                            <span className="text-[10px] font-bold text-purple-700">اللغة:</span>
                            <select
                              disabled={isBusy}
                              value={normalizeStudentLang(student.preferredLang)}
                              onChange={(e) =>
                                handleChangePreferredLang(student, e.target.value as SupportedLang)
                              }
                              className="text-[11px] font-extrabold text-purple-900 bg-transparent focus:outline-none cursor-pointer"
                            >
                              <option value="ar">🇸🇦 عربي</option>
                              <option value="th">🇹🇭 ไทย</option>
                              <option value="en">🇬🇧 EN</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {confirmResetId === student.id ? (
                            <div className="flex items-center gap-1 bg-amber-100 px-2 py-1 rounded-lg border border-amber-300">
                              <button
                                type="button"
                                onClick={() => handleResetDevices(student)}
                                className="text-[11px] font-extrabold text-amber-900 px-1 cursor-pointer"
                              >
                                تأكيد التصفير
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmResetId(null)}
                                className="text-[11px] text-slate-600 px-1 cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmResetId(student.id)}
                              title="تصفير الأجهزة المسجلة للطالب"
                              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>تصفير الأجهزة</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCopyAutoLoginLink(student)}
                            title="نسخ رابط الدخول المباشر"
                            className="p-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 transition-all cursor-pointer"
                          >
                            {copiedRowLinkId === student.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenQrModal(student)}
                            title="بطاقة QR ورابط الدخول المباشر"
                            className="p-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-slate-200 transition-all cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingRow({
                                originalId: student.id,
                                id: student.id,
                                name: student.name,
                                status: disabled ? 'معطّل' : 'مفعّل',
                                maxDevices: maxDev,
                                requireLocation: Boolean(student.requireLocation),
                                programId: resolveExplicitProgramId(student.programId),
                                classroomId: resolveExplicitClassroomId(
                                  student.programId,
                                  student.classroomId
                                ),
                                photoUrl: student.photoUrl || '',
                                handwrittenNameUrl: student.handwrittenNameUrl || '',
                                email: student.email || '',
                                preferredLang: normalizeStudentLang(student.preferredLang),
                              })
                            }
                            title="تعديل البيانات"
                            className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-all cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteId === student.id ? (
                            <div className="flex items-center gap-1 bg-rose-100 px-2 py-1 rounded-lg border border-rose-300">
                              <button
                                type="button"
                                onClick={() => handleDeleteSubscriber(student)}
                                className="text-[11px] font-extrabold text-rose-800 px-1 cursor-pointer"
                              >
                                حذف؟
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[11px] text-slate-600 px-1 cursor-pointer"
                              >
                                لا
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(student.id)}
                              title="حذف المشترك"
                              className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 transition-all cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Devices Detail */}
                    {isExpanded && (
                      <div className="mt-2 pt-2 border-t border-slate-200/80 space-y-1.5">
                        {devices.length === 0 ? (
                          <div className="text-[11px] text-slate-500">
                            لم يقم هذا الطالب بتسجيل الدخول من أي جهاز بعد.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {devices.map((dev, idx) => {
                              const devBlocked = Boolean(
                                dev.deviceId && blockedDevicesSet.has(dev.deviceId.trim().toLowerCase())
                              );
                              return (
                                <div
                                  key={dev.deviceId + '_' + idx}
                                  className={`p-2 rounded-lg border text-[11px] space-y-1 ${
                                    devBlocked
                                      ? 'bg-rose-50/70 border-rose-200'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-slate-800 flex items-center gap-1">
                                      <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                                      <span>جهاز #{idx + 1}</span>
                                      {devBlocked && (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-extrabold">
                                          محظور
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-mono text-[10px] text-slate-500" title={dev.deviceId}>
                                      {dev.deviceId.slice(0, 14)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 text-slate-600">
                                    <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                                    <span>{dev.location || 'غير متاح'}</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    {dev.lastLogin ? (
                                      <div className="flex items-center gap-1 text-slate-500 font-mono text-[10px]">
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span>{dev.lastLogin}</span>
                                      </div>
                                    ) : (
                                      <span />
                                    )}
                                    <button
                                      type="button"
                                      disabled={savingBlockKey === `dev:${dev.deviceId}`}
                                      onClick={() => void handleToggleBlockDeviceId(dev.deviceId, student.name)}
                                      className={`px-2 py-0.5 rounded border text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                                        devBlocked
                                          ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                                          : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                                      }`}
                                    >
                                      <Ban className="w-2.5 h-2.5" />
                                      <span>{devBlocked ? 'إلغاء منع الجهاز' : 'منع هذا الجهاز'}</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* Edit Subscriber Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900">تعديل بيانات المشترك</h3>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditModal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم المشترك (ID)</label>
                <input
                  type="text"
                  required
                  value={editingRow.id}
                  onChange={(e) => setEditingRow({ ...editingRow, id: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المشترك</label>
                <input
                  type="text"
                  required
                  value={editingRow.name}
                  onChange={(e) => setEditingRow({ ...editingRow, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الحالة</label>
                  <select
                    value={editingRow.status}
                    onChange={(e) =>
                      setEditingRow({
                        ...editingRow,
                        status: e.target.value as 'مفعّل' | 'معطّل',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  >
                    <option value="مفعّل">مفعّل</option>
                    <option value="معطّل">معطّل</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الحد الأقصى للأجهزة</label>
                  <select
                    value={editingRow.maxDevices}
                    onChange={(e) =>
                      setEditingRow({
                        ...editingRow,
                        maxDevices: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                  >
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  تحديد الموقع (Location) عند الدخول
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRow({ ...editingRow, requireLocation: false })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      !editingRow.requireLocation
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    مسموح (اختياري)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingRow({ ...editingRow, requireLocation: true })}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      editingRow.requireLocation
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    إجبار تحديد الموقع
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  البرنامج التدريبي المخصص — العمود I
                </label>
                <select
                  value={resolveExplicitProgramId(editingRow.programId)}
                  onChange={(e) => {
                    const pid = resolveExplicitProgramId(e.target.value);
                    setEditingRow({
                      ...editingRow,
                      programId: pid,
                      classroomId: resolveExplicitClassroomId(pid, ''),
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                >
                  {programsList.map((prog) => (
                    <option key={prog.id} value={prog.id}>
                      {prog.name}
                      {prog.isDefault ? ' (البرنامج الافتراضي)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الفصل / الدفعة المخصصة — العمود L
                </label>
                <select
                  value={resolveExplicitClassroomId(
                    editingRow.programId,
                    editingRow.classroomId
                  )}
                  onChange={(e) =>
                    setEditingRow({ ...editingRow, classroomId: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-indigo-200 text-xs font-bold bg-indigo-50/50 text-indigo-950"
                >
                  {getClassroomsForProgram(editingRow.programId).map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                      {cls.isDefault ? ' (أساسي)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  البريد الإلكتروني للطالب (لإرسال التقرير والشهادة) — العمود O
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={editingRow.email}
                  onChange={(e) =>
                    setEditingRow({ ...editingRow, email: e.target.value })
                  }
                  placeholder="student@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  اللغة المفضلة للطالب (الشهادة والتقرير والإشعارات) — العمود P
                </label>
                <select
                  value={editingRow.preferredLang}
                  onChange={(e) =>
                    setEditingRow({
                      ...editingRow,
                      preferredLang: e.target.value as SupportedLang,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-purple-200 text-xs font-bold bg-purple-50/50 text-purple-950"
                >
                  <option value="ar">🇸🇦 العربية (ar)</option>
                  <option value="th">🇹🇭 التايلاندية — ภาษาไทย (th)</option>
                  <option value="en">🇬🇧 الإنجليزية — English (en)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  رابط الصورة الشخصية للطالب (للشهادة) — العمود M
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={editingRow.photoUrl}
                    onChange={(e) =>
                      setEditingRow({ ...editingRow, photoUrl: e.target.value })
                    }
                    placeholder="https://... (Drive أو رابط مباشر)"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-[11px] font-mono"
                  />
                  <label className="px-2.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0">
                    {uploadingField === 'edit_photo' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>رفع صورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingField !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadSubscriberImage('edit_photo', f);
                      }}
                    />
                  </label>
                  {editingRow.photoUrl.trim() && (
                    <img
                      src={getDirectImageUrl(editingRow.photoUrl.trim())}
                      alt=""
                      className="w-9 h-9 rounded-lg border border-slate-200 object-cover bg-slate-50 shrink-0"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  رابط صورة الاسم بخط اليد (لمتغير {'{{صورة_الاسم}}'}) — العمود N
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={editingRow.handwrittenNameUrl}
                    onChange={(e) =>
                      setEditingRow({ ...editingRow, handwrittenNameUrl: e.target.value })
                    }
                    placeholder="https://... (PNG شفاف)"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-[11px] font-mono"
                  />
                  <label className="px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0">
                    {uploadingField === 'edit_hw' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>رفع صورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingField !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadSubscriberImage('edit_hw', f);
                      }}
                    />
                  </label>
                  {editingRow.handwrittenNameUrl.trim() && (
                    <img
                      src={getDirectImageUrl(editingRow.handwrittenNameUrl.trim())}
                      alt=""
                      className="w-12 h-9 rounded-lg border border-slate-200 object-contain bg-slate-50 shrink-0"
                    />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSavingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>حفظ التغييرات</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Card Modal (Direct Login + Telegram Quick-Join QR) */}
      {qrStudent && (() => {
        const activeUrl =
          qrTab === 'telegram' ? getTelegramQuickJoinUrl(qrStudent) : getAutoLoginUrl(qrStudent);
        const activeQr = qrTab === 'telegram' ? tgQrImageUrl : qrImageUrl;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 text-center space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-extrabold text-slate-900">بطاقات دخول الطالب (QR)</h3>
                <button
                  type="button"
                  onClick={() => setQrStudent(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-0.5">
                <div className="text-base font-black text-slate-900">{qrStudent.name}</div>
                <div className="text-xs font-mono font-bold text-indigo-700 tabular-nums">ID: {qrStudent.id}</div>
              </div>

              {/* Dual QR Switcher Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setQrTab('login');
                    setCopiedLink(false);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    qrTab === 'login'
                      ? 'bg-white text-indigo-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  دخول الدروس المباشر
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQrTab('telegram');
                    setCopiedLink(false);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                    qrTab === 'telegram'
                      ? 'bg-white text-sky-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Send className="w-3 h-3" />
                  <span>دخول تيليغرام</span>
                </button>
              </div>

              {activeUrl ? (
                <>
                  {activeQr && (
                    <div className="flex justify-center">
                      <img
                        src={activeQr}
                        alt={qrTab === 'telegram' ? 'Telegram Quick-Join QR' : 'Student Login QR'}
                        className="w-48 h-48 rounded-2xl border border-slate-200 p-2 bg-white shadow-xs"
                      />
                    </div>
                  )}

                  <div
                    className="text-[11px] font-mono text-slate-600 bg-slate-50 p-2 rounded-xl border border-slate-200 break-all select-all"
                    dir="ltr"
                  >
                    {activeUrl}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyAutoLoginLink(qrStudent, activeUrl)}
                      className="flex-1 py-2.5 px-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                    </button>

                    {qrTab === 'telegram' && (
                      <a
                        href={activeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>فتح</span>
                      </a>
                    )}

                    {activeQr && (
                      <a
                        href={activeQr}
                        download={
                          qrTab === 'telegram'
                            ? `Telegram_QR_${qrStudent.id}_${qrStudent.name}.png`
                            : `QR_${qrStudent.id}_${qrStudent.name}.png`
                        }
                        className="flex-1 py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>تنزيل QR</span>
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 leading-relaxed">
                  لم يُضبط اسم بوت تيليغرام بعد. يرجى إدخال معرف البوت في تبويب{' '}
                  <strong>بوت تيليغرام والإشعارات</strong> ليتم إنشاء رابط ورمز QR الدخول السريع تلقائياً.
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Bulk Image Upload & Auto-Match Modal */}
      {bulkMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                  {bulkMode === 'hw' ? (
                    <PenTool className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-indigo-400" />
                  )}
                  <span>
                    {bulkMode === 'hw'
                      ? 'الرفع الجماعي لصور الأسماء بالخط اليدوي (العمود N)'
                      : 'الرفع الجماعي للصور الشخصية (العمود M)'}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  مجلد الحفظ في Google Drive:{' '}
                  <strong className="text-amber-300">
                    {bulkMode === 'hw' ? DRIVE_SUBFOLDER_HANDWRITTEN : DRIVE_SUBFOLDER_PHOTOS}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                disabled={bulkUploading}
                onClick={handleCloseBulkModal}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 font-bold text-slate-700">
                  إجمالي الملفات: {bulkRows.length}
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-800">
                  مطابق تلقائياً/يدوياً: {bulkRows.filter((r) => Boolean(r.matchedStudentId)).length}
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 font-bold text-rose-800">
                  غير مطابق: {bulkRows.filter((r) => !r.matchedStudentId).length}
                </span>
              </div>

              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={bulkUploading}
                  checked={bulkSkipExisting}
                  onChange={(e) => setBulkSkipExisting(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                <span>تخطي المشتركين الذين لديهم صورة مسجلة مسبقاً</span>
              </label>
            </div>

            {bulkProgressText && (
              <div className="px-4 py-2.5 bg-indigo-50 border-b border-indigo-200 text-xs font-bold text-indigo-900 flex items-center gap-2 shrink-0">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{bulkProgressText}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {bulkRows.map((row, idx) => {
                const matchedStu = row.matchedStudentId
                  ? registrants.find((s) => s.id === row.matchedStudentId)
                  : undefined;
                const hasExisting = Boolean(
                  matchedStu &&
                    (bulkMode === 'hw'
                      ? matchedStu.handwrittenNameUrl?.trim()
                      : matchedStu.photoUrl?.trim())
                );
                return (
                  <div
                    key={row.uid}
                    className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      row.uploadStatus === 'saved'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : row.uploadStatus === 'error'
                        ? 'bg-rose-50/70 border-rose-200'
                        : !row.matchedStudentId
                        ? 'bg-amber-50/50 border-amber-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={row.previewUrl}
                        alt={row.baseName}
                        className="w-11 h-11 rounded-xl border border-slate-200 object-contain bg-slate-50 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate" dir="auto">
                          {row.file.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                          {row.matchReason === 'id' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                              مطابقة بالـ ID ✓
                            </span>
                          )}
                          {row.matchReason === 'name' && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">
                              مطابقة بالاسم ✓
                            </span>
                          )}
                          {row.matchReason === 'manual' && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                              اختيار يدوي
                            </span>
                          )}
                          {row.matchReason === 'none' && !row.matchedStudentId && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                              لم يتم التعرف — اختر طالباً أو تجاهل
                            </span>
                          )}
                          {hasExisting && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                              {bulkSkipExisting ? 'لديه رابط (سيُتخطى)' : 'لديه رابط (سيُستبدل)'}
                            </span>
                          )}
                          {row.detail && (
                            <span className="text-slate-600 font-bold">· {row.detail}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="sm:w-64 shrink-0">
                      <select
                        disabled={bulkUploading || row.uploadStatus === 'saved'}
                        value={row.matchedStudentId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setBulkRows((prev) =>
                            prev.map((x, j) =>
                              j === idx
                                ? {
                                    ...x,
                                    matchedStudentId: nextId,
                                    matchReason: nextId ? 'manual' : 'none',
                                  }
                                : x
                            )
                          );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      >
                        <option value="">— تجاهل هذا الملف —</option>
                        {registrants.map((r) => (
                          <option key={r.id} value={r.id}>
                            #{r.id} — {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                disabled={bulkUploading}
                onClick={handleCloseBulkModal}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                إغلاق
              </button>

              <button
                type="button"
                disabled={
                  bulkUploading ||
                  bulkRows.filter((r) => Boolean(r.matchedStudentId) && r.uploadStatus !== 'saved')
                    .length === 0
                }
                onClick={() => void handleExecuteBulkUpload()}
                className="px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
              >
                {bulkUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {bulkUploading
                    ? 'جاري الرفع والحفظ...'
                    : `بدء رفع وحفظ المطابقين (${
                        bulkRows.filter(
                          (r) => Boolean(r.matchedStudentId) && r.uploadStatus !== 'saved'
                        ).length
                      })`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
