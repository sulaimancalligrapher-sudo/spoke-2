import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Trash2,
  RotateCcw,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Eye,
  Download,
  FolderArchive,
  Link2,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Users,
  User,
  Layers,
  X,
  Plus,
  HardDrive,
  Cloud,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  ArchiveBatchSummary,
  ArchiveCohortRule,
  ArchivePortalConfig,
  ArchiveRecordEntry,
  BagAllowedScope,
  DEFAULT_ARCHIVE_PORTAL_CONFIG,
  MODULE_SCOPE_LABELS_AR,
  PURGE_MODE_LABELS_AR,
  PurgeModeType,
  PurgeModuleKey,
  PurgePreviewResult,
  PurgeScopeType,
  buildStudentBagPortalUrl,
  deleteArchiveRecordsPermanently,
  executePurgeOrArchive,
  fetchArchivePortalConfig,
  fetchStudentBagAsAdmin,
  listArchiveRecords,
  previewPurgeScope,
  restoreArchiveRecords,
  saveArchivePortalConfig,
} from '../utils/archiveSheets';
import {
  CourseClassroom,
  CourseProgram,
  createDefaultCourseProgram,
} from '../utils/courseSchedule';
import { fetchIDRegistrantsDetailed, normalizeDigits } from '../utils/googleSheets';
import { StudentRegistrant } from '../types';
import {
  ZipBuildProgress,
  buildCohortBagsZip,
  buildStudentBagZip,
  triggerBlobDownload,
} from '../utils/studentBagZip';

interface ArchivePurgeManagerProps {
  webhookUrl: string;
  coursePrograms?: CourseProgram[];
  courseClassrooms?: CourseClassroom[];
  onRefreshGlobalData?: () => void;
}

type ManagerSubTab = 'purge' | 'archive' | 'bagPortal';

export const ArchivePurgeManager: React.FC<ArchivePurgeManagerProps> = ({
  webhookUrl,
  coursePrograms,
  courseClassrooms,
  onRefreshGlobalData,
}) => {
  const programsList = useMemo(() => {
    if (Array.isArray(coursePrograms) && coursePrograms.length > 0) return coursePrograms;
    return [createDefaultCourseProgram()];
  }, [coursePrograms]);

  const classroomsList = useMemo(
    () => (Array.isArray(courseClassrooms) ? courseClassrooms : []),
    [courseClassrooms]
  );

  const getClassroomsForProgram = (pid: string) => {
    const defId = programsList.find((p) => p.isDefault)?.id || programsList[0]?.id || 'prog_default';
    return classroomsList.filter((c) => (c.programId || defId) === pid);
  };

  const [subTab, setSubTab] = useState<ManagerSubTab>('purge');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  // Registrants list for individual picker
  const [registrants, setRegistrants] = useState<StudentRegistrant[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);

  // Sub-tab 1: Purge / Archive state
  const [scopeType, setScopeType] = useState<PurgeScopeType>('cohort');
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    () => programsList[0]?.id || 'prog_default'
  );
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('__ALL__');
  const [individualQuery, setIndividualQuery] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [purgeMode, setPurgeMode] = useState<PurgeModeType>('results_only');
  const [moduleKey, setModuleKey] = useState<PurgeModuleKey>('pronunciation');
  const [deliveryMode, setDeliveryMode] = useState<'archive' | 'permanent_delete'>('archive');
  const [deleteMediaFiles, setDeleteMediaFiles] = useState<boolean>(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResult, setPreviewResult] = useState<PurgePreviewResult | null>(null);
  const [executingPurge, setExecutingPurge] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    description: string;
    requireWord?: string;
    onConfirm: () => void;
  } | null>(null);
  const [confirmInputWord, setConfirmInputWord] = useState('');

  // ZIP Download state
  const [zipBusy, setZipBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState<ZipBuildProgress | null>(null);
  const [zipIncludeVideos, setZipIncludeVideos] = useState(true);

  // Sub-tab 2: Archive records & restore state
  const [loadingArchive, setLoadingArchive] = useState(false);
  const [archiveRecords, setArchiveRecords] = useState<ArchiveRecordEntry[]>([]);
  const [archiveBatches, setArchiveBatches] = useState<ArchiveBatchSummary[]>([]);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveBatchFilter, setArchiveBatchFilter] = useState('ALL');
  const [archiveProgramFilter, setArchiveProgramFilter] = useState('ALL');
  const [inspectedRecord, setInspectedRecord] = useState<ArchiveRecordEntry | null>(null);
  const [archiveBusyKey, setArchiveBusyKey] = useState<string | null>(null);
  const [archivePermDeleteMedia, setArchivePermDeleteMedia] = useState<boolean>(false);

  // Sub-tab 3: Student Bag Portal config
  const [bagConfig, setBagConfig] = useState<ArchivePortalConfig>(DEFAULT_ARCHIVE_PORTAL_CONFIG);
  const [loadingBagCfg, setLoadingBagCfg] = useState(false);
  const [savingBagCfg, setSavingBagCfg] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [newRuleProgramId, setNewRuleProgramId] = useState<string>(
    () => programsList[0]?.id || 'prog_default'
  );
  const [newRuleClassroomId, setNewRuleClassroomId] = useState<string>('__ALL__');
  const [idsTextarea, setIdsTextarea] = useState<string>('');

  const bagPortalUrl = useMemo(() => buildStudentBagPortalUrl(), []);

  useEffect(() => {
    if (!webhookUrl) return;
    setLoadingRegs(true);
    fetchIDRegistrantsDetailed(webhookUrl)
      .then((res) => {
        if (Array.isArray(res.registrants)) setRegistrants(res.registrants);
      })
      .finally(() => setLoadingRegs(false));
  }, [webhookUrl]);

  const loadArchiveList = async () => {
    if (!webhookUrl) return;
    setLoadingArchive(true);
    try {
      const res = await listArchiveRecords(webhookUrl);
      if (res.success) {
        setArchiveRecords(res.records);
        setArchiveBatches(res.batches);
      } else if (res.error) {
        setStatusBanner({ type: 'error', text: res.error });
      }
    } finally {
      setLoadingArchive(false);
    }
  };

  const loadBagConfig = async () => {
    if (!webhookUrl) return;
    setLoadingBagCfg(true);
    try {
      const res = await fetchArchivePortalConfig(webhookUrl);
      if (res.success) {
        setBagConfig(res.config);
        setIdsTextarea((res.config.bagAllowedIds || []).join(', '));
      } else if (res.error) {
        setStatusBanner({ type: 'warning', text: res.error });
      }
    } finally {
      setLoadingBagCfg(false);
    }
  };

  useEffect(() => {
    if (subTab === 'archive') {
      loadArchiveList();
    } else if (subTab === 'bagPortal') {
      loadBagConfig();
    }
  }, [subTab, webhookUrl]);

  // Reset media delete check whenever delivery mode changes away from permanent_delete
  useEffect(() => {
    if (deliveryMode !== 'permanent_delete') {
      setDeleteMediaFiles(false);
    }
  }, [deliveryMode]);

  const selectedProgram = programsList.find((p) => p.id === selectedProgramId) || programsList[0];
  const programClassrooms = getClassroomsForProgram(selectedProgram?.id || '');
  const selectedClassroom =
    selectedClassroomId === '__ALL__'
      ? null
      : programClassrooms.find((c) => c.id === selectedClassroomId) || null;

  const filteredRegistrants = useMemo(() => {
    const q = individualQuery.trim().toLowerCase();
    if (!q) return registrants.slice(0, 60);
    return registrants
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          normalizeDigits(r.id).includes(normalizeDigits(q))
      )
      .slice(0, 60);
  }, [registrants, individualQuery]);

  const handlePreview = async () => {
    setStatusBanner(null);
    setPreviewResult(null);

    if (scopeType === 'individual' && !selectedStudentId.trim() && !individualQuery.trim()) {
      setStatusBanner({ type: 'error', text: 'يرجى اختيار طالب أو إدخال رقم المشترك (ID) أولاً.' });
      return;
    }

    setPreviewLoading(true);
    try {
      const targetSid = selectedStudentId || normalizeDigits(individualQuery);
      const matchedStu = registrants.find((r) => r.id === targetSid);
      const res = await previewPurgeScope(webhookUrl, {
        scopeType,
        programId: selectedProgram?.id || '',
        programName: selectedProgram?.name || '',
        classroomId: selectedClassroomId,
        classroomName: selectedClassroom ? selectedClassroom.name : '__ALL__',
        studentId: scopeType === 'individual' ? targetSid : '',
        studentName: scopeType === 'individual' ? matchedStu?.name || '' : '',
        purgeMode,
        moduleKey: purgeMode === 'module' ? moduleKey : undefined,
      });
      if (!res.success) {
        setStatusBanner({ type: 'error', text: res.error || 'تعذر معاينة النطاق المختار.' });
      } else {
        setPreviewResult(res);
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const runExecutePurge = async () => {
    if (!previewResult) return;
    setExecutingPurge(true);
    setStatusBanner(null);
    try {
      const res = await executePurgeOrArchive(webhookUrl, {
        scopeType,
        programId: previewResult.programId,
        programName: previewResult.programName,
        classroomId: previewResult.classroomId,
        classroomName: previewResult.classroomName,
        studentId:
          scopeType === 'individual'
            ? previewResult.students[0]?.id || selectedStudentId || normalizeDigits(individualQuery)
            : '',
        studentName:
          scopeType === 'individual' ? previewResult.students[0]?.name || '' : '',
        purgeMode,
        moduleKey: purgeMode === 'module' ? moduleKey : undefined,
        deliveryMode,
        deleteMediaFiles: deliveryMode === 'permanent_delete' && deleteMediaFiles,
      });

      if (!res.success) {
        setStatusBanner({ type: 'error', text: res.error || 'فشل تنفيذ العملية.' });
      } else {
        const extraParts: string[] = [];
        if (res.trashedDriveCount && res.trashedDriveCount > 0) {
          extraParts.push(`تم نقل ${res.trashedDriveCount} ملفاً في Google Drive إلى سلة المهملات`);
        }
        if (res.cloudinaryDeletedCount && res.cloudinaryDeletedCount > 0) {
          extraParts.push(`تم حذف ${res.cloudinaryDeletedCount} ملفاً من Cloudinary`);
        }
        if (res.cloudinaryError) {
          extraParts.push(`تنبيه Cloudinary: ${res.cloudinaryError}`);
        }
        setStatusBanner({
          type: res.cloudinaryError ? 'warning' : 'success',
          text: [res.message || 'تمت العملية بنجاح.', ...extraParts].join(' · '),
        });
        setPreviewResult(null);
        setDeleteMediaFiles(false);
        onRefreshGlobalData?.();
        if (deliveryMode === 'archive') {
          loadArchiveList();
        }
      }
    } finally {
      setExecutingPurge(false);
    }
  };

  const handleRequestExecute = () => {
    if (!previewResult || previewResult.totalMatchedRows === 0) return;
    if (deliveryMode === 'archive') {
      setConfirmInputWord('');
      setConfirmModal({
        open: true,
        title: 'تأكيد النقل إلى الأرشيف',
        description: `سيتم نقل ${previewResult.totalMatchedRows} صفاً (لـ ${previewResult.studentsCount} طالب) إلى ورقة "أرشيف_السجلات" وإزالتها من الأوراق النشطة. ملفات Drive و Cloudinary ستبقى سليمة ويمكنك استرجاع البيانات في أي وقت.`,
        onConfirm: () => {
          setConfirmModal(null);
          runExecutePurge();
        },
      });
    } else {
      setConfirmInputWord('');
      setConfirmModal({
        open: true,
        title: 'تحذير: تأكيد الحذف النهائي المباشر',
        description: `سيتم حذف ${previewResult.totalMatchedRows} صفاً نهائياً من الشيت بدون حفظها في الأرشيف! ${
          deleteMediaFiles
            ? `وسيتم أيضاً حذف ${previewResult.driveFilesCount} ملف Drive (إلى سلة المهملات) و ${previewResult.cloudinaryFilesCount} ملف Cloudinary.`
            : 'ملفات الوسائط في Drive و Cloudinary لن تُحذف.'
        }`,
        requireWord: 'حذف',
        onConfirm: () => {
          setConfirmModal(null);
          runExecutePurge();
        },
      });
    }
  };

  const handleDownloadPreviewZip = async () => {
    if (!previewResult || previewResult.students.length === 0) return;
    setZipBusy(true);
    setStatusBanner(null);
    try {
      const payloads = [];
      for (let i = 0; i < previewResult.students.length; i++) {
        const st = previewResult.students[i];
        setZipProgress({
          done: i,
          total: previewResult.students.length,
          currentLabel: `جلب بيانات: ${st.name}`,
        });
        const bag = await fetchStudentBagAsAdmin(webhookUrl, st.id, st.name);
        if (bag.success) payloads.push(bag);
      }
      if (payloads.length === 0) {
        setStatusBanner({ type: 'error', text: 'تعذر تجهيز ملفات الطلاب للضغط.' });
        return;
      }
      if (payloads.length === 1) {
        const res = await buildStudentBagZip(payloads[0], {
          includeVideos: zipIncludeVideos,
          onProgress: setZipProgress,
        });
        triggerBlobDownload(res.blob, res.fileName);
        setStatusBanner({
          type: 'success',
          text: `تم تحميل حقيبة الطالب (${res.fileName}) متضمنة ${res.includedMediaCount} ملف وسائط.`,
        });
      } else {
        const label =
          previewResult.classroomName && previewResult.classroomName !== '__ALL__'
            ? `${previewResult.programName}_${previewResult.classroomName}`
            : previewResult.programName || 'المجموعة';
        const res = await buildCohortBagsZip(payloads, label, {
          includeVideos: zipIncludeVideos,
          onProgress: setZipProgress,
        });
        triggerBlobDownload(res.blob, res.fileName);
        setStatusBanner({
          type: 'success',
          text: `تم تحميل حقائب المجموعة (${res.fileName}) لـ ${payloads.length} طالب (${res.includedMediaCount} ملف وسائط).`,
        });
      }
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || 'تعذر إنشاء الملف المضغوط.' });
    } finally {
      setZipBusy(false);
      setZipProgress(null);
    }
  };

  const handleDownloadSingleArchiveZip = async (rec: ArchiveRecordEntry) => {
    setZipBusy(true);
    setStatusBanner(null);
    try {
      setZipProgress({ done: 0, total: 1, currentLabel: `جلب بيانات: ${rec.studentName}` });
      const bag = await fetchStudentBagAsAdmin(webhookUrl, rec.studentId, rec.studentName);
      if (!bag.success) {
        setStatusBanner({ type: 'error', text: bag.error || 'تعذر جلب حقيبة الطالب المؤرشف.' });
        return;
      }
      const res = await buildStudentBagZip(bag, {
        includeVideos: zipIncludeVideos,
        onProgress: setZipProgress,
      });
      triggerBlobDownload(res.blob, res.fileName);
      setStatusBanner({
        type: 'success',
        text: `تم تحميل حقيبة الطالب (${res.fileName}) بنجاح.`,
      });
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || 'تعذر ضغط حقيبة الطالب.' });
    } finally {
      setZipBusy(false);
      setZipProgress(null);
    }
  };

  const handleRestoreRecord = async (rec: ArchiveRecordEntry) => {
    setArchiveBusyKey(rec.key);
    setStatusBanner(null);
    try {
      const res = await restoreArchiveRecords(webhookUrl, {
        restoreMode: 'individual',
        batchId: rec.batchId,
        studentId: rec.studentId,
        key: rec.key,
      });
      if (res.success) {
        setStatusBanner({ type: 'success', text: res.message || 'تم استرجاع سجل الطالب بنجاح.' });
        await loadArchiveList();
        onRefreshGlobalData?.();
      } else {
        setStatusBanner({ type: 'error', text: res.error || 'تعذر الاسترجاع.' });
      }
    } finally {
      setArchiveBusyKey(null);
    }
  };

  const handleRestoreBatch = (batch: ArchiveBatchSummary) => {
    setConfirmInputWord('');
    setConfirmModal({
      open: true,
      title: 'استرجاع مجموعة كاملة من الأرشيف',
      description: `سيتم إعادة بيانات ${batch.studentsCount} طالب (${batch.totalRecordsCount} صف) من دفعة «${
        batch.programName || 'البرنامج'
      }${batch.classroomName && batch.classroomName !== '__ALL__' ? ` · ${batch.classroomName}` : ''}» إلى الأوراق النشطة الأصلية.`,
      onConfirm: async () => {
        setConfirmModal(null);
        setArchiveBusyKey(batch.batchId);
        try {
          const res = await restoreArchiveRecords(webhookUrl, {
            restoreMode: 'batch',
            batchId: batch.batchId,
          });
          if (res.success) {
            setStatusBanner({ type: 'success', text: res.message || 'تم استرجاع الدفعة بنجاح.' });
            await loadArchiveList();
            onRefreshGlobalData?.();
          } else {
            setStatusBanner({ type: 'error', text: res.error || 'تعذر استرجاع الدفعة.' });
          }
        } finally {
          setArchiveBusyKey(null);
        }
      },
    });
  };

  const handlePermanentDeleteArchive = (
    target: { mode: 'individual'; rec: ArchiveRecordEntry } | { mode: 'batch'; batch: ArchiveBatchSummary }
  ) => {
    const isBatch = target.mode === 'batch';
    const label = isBatch
      ? `دفعة (${target.batch.programName} · ${target.batch.studentsCount} طالب)`
      : `سجل الطالب ${target.rec.studentName} (${target.rec.studentId})`;

    setConfirmInputWord('');
    setConfirmModal({
      open: true,
      title: 'حذف نهائي من الأرشيف',
      description: `هل أنت متأكد من الحذف النهائي لـ ${label} من ورقة الأرشيف؟ ${
        archivePermDeleteMedia
          ? 'سيتم أيضاً نقل ملفات Google Drive إلى سلة المهملات وحذف ملفات Cloudinary المرتبطة!'
          : 'ملفات Drive و Cloudinary لن تُحذف (لأمان الملفات).'
      }`,
      requireWord: 'حذف',
      onConfirm: async () => {
        setConfirmModal(null);
        const busyId = isBatch ? target.batch.batchId : target.rec.key;
        setArchiveBusyKey(busyId);
        try {
          const res = await deleteArchiveRecordsPermanently(
            webhookUrl,
            isBatch
              ? {
                  deleteMode: 'batch',
                  batchId: target.batch.batchId,
                  deleteMediaFiles: archivePermDeleteMedia,
                }
              : {
                  deleteMode: 'individual',
                  batchId: target.rec.batchId,
                  studentId: target.rec.studentId,
                  key: target.rec.key,
                  deleteMediaFiles: archivePermDeleteMedia,
                }
          );
          if (res.success) {
            const notes: string[] = [res.message || 'تم الحذف من الأرشيف نهائياً.'];
            if (res.trashedDriveCount) notes.push(`Drive إلى سلة المهملات: ${res.trashedDriveCount}`);
            if (res.cloudinaryDeletedCount) notes.push(`محذوف من Cloudinary: ${res.cloudinaryDeletedCount}`);
            if (res.cloudinaryError) notes.push(`Cloudinary: ${res.cloudinaryError}`);
            setStatusBanner({ type: res.cloudinaryError ? 'warning' : 'success', text: notes.join(' · ') });
            await loadArchiveList();
          } else {
            setStatusBanner({ type: 'error', text: res.error || 'تعذر الحذف النهائي.' });
          }
        } finally {
          setArchiveBusyKey(null);
        }
      },
    });
  };

  const handleSaveBagConfig = async () => {
    setSavingBagCfg(true);
    setStatusBanner(null);
    try {
      const parsedIds = idsTextarea
        .split(/[\s,،\n]+/)
        .map((x) => normalizeDigits(x.trim()))
        .filter(Boolean);
      const nextCfg: ArchivePortalConfig = {
        ...bagConfig,
        bagAllowedIds: Array.from(new Set(parsedIds)),
      };
      const res = await saveArchivePortalConfig(webhookUrl, nextCfg);
      if (res.success && res.config) {
        setBagConfig(res.config);
        setStatusBanner({ type: 'success', text: 'تم حفظ إعدادات بوابة تحميل حقيبة الطالب بنجاح.' });
      } else {
        setStatusBanner({ type: 'error', text: res.error || 'تعذر حفظ الإعدادات.' });
      }
    } finally {
      setSavingBagCfg(false);
    }
  };

  const handleAddCohortRule = () => {
    const prog = programsList.find((p) => p.id === newRuleProgramId) || programsList[0];
    if (!prog) return;
    const clsList = getClassroomsForProgram(prog.id);
    const cls =
      newRuleClassroomId === '__ALL__'
        ? null
        : clsList.find((c) => c.id === newRuleClassroomId) || null;
    const rule: ArchiveCohortRule = {
      programId: prog.id,
      programName: prog.name,
      classroomId: cls ? cls.id : '__ALL__',
      classroomName: cls ? cls.name : 'جميع الفصول',
    };
    const exists = bagConfig.bagAllowedCohorts.some(
      (r) => r.programId === rule.programId && r.classroomId === rule.classroomId
    );
    if (exists) return;
    setBagConfig((prev) => ({
      ...prev,
      bagAllowedCohorts: [...prev.bagAllowedCohorts, rule],
    }));
  };

  const filteredArchiveRecords = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    return archiveRecords.filter((rec) => {
      if (archiveBatchFilter !== 'ALL' && rec.batchId !== archiveBatchFilter) return false;
      if (
        archiveProgramFilter !== 'ALL' &&
        rec.programId !== archiveProgramFilter &&
        rec.programName !== archiveProgramFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.studentName.toLowerCase().includes(q) ||
        rec.studentId.toLowerCase().includes(q) ||
        rec.programName.toLowerCase().includes(q) ||
        rec.classroomName.toLowerCase().includes(q)
      );
    });
  }, [archiveRecords, archiveSearch, archiveBatchFilter, archiveProgramFilter]);

  const uniqueArchivePrograms = useMemo(() => {
    const map = new Map<string, string>();
    archiveRecords.forEach((r) => {
      const key = r.programId || r.programName;
      if (key) map.set(key, r.programName || key);
    });
    return Array.from(map.entries());
  }, [archiveRecords]);

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header & Sub-tabs */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Archive className="w-5 h-5 text-indigo-600" />
              <span>الأرشيف وتصفية المجموعات وحقيبة الطالب</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              تصفية وأرشفة فصل أو طالب بدون التأثير على بقية المجموعات، مع استرجاع البيانات وإدارة رابط تحميل ملفات الطالب (ZIP).
            </p>
          </div>
          {!webhookUrl && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              يرجى ربط Google Sheets أولاً
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setSubTab('purge')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              subTab === 'purge'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>1. تصفية وأرشفة مجموعة / طالب</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('archive')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              subTab === 'archive'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FolderArchive className="w-4 h-4" />
            <span>2. سجل الأرشيف والاسترجاع ({archiveRecords.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('bagPortal')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              subTab === 'bagPortal'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>3. رابط حقيبة الطالب المضغوطة (ZIP)</span>
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 text-xs font-bold ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : statusBanner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ZIP Progress Bar */}
      {zipBusy && zipProgress && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>{zipProgress.currentLabel}</span>
            </span>
            <span className="font-mono">
              {zipProgress.done} / {zipProgress.total}
            </span>
          </div>
          <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-indigo-200">
            <div
              className="h-full bg-indigo-600 transition-all duration-200"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((zipProgress.done / Math.max(1, zipProgress.total)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* SUB-TAB 1: PURGE & ARCHIVE TOOL */}
      {subTab === 'purge' && (
        <div className="space-y-5">
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-5">
            {/* Step 1: Scope */}
            <div className="space-y-3">
              <label className="text-xs font-extrabold text-slate-800 block">
                أولاً: تحديد النطاق المستهدف (اعتماداً على ورقة ID registrants)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setScopeType('cohort');
                    setPreviewResult(null);
                  }}
                  className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-center gap-3 ${
                    scopeType === 'cohort'
                      ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <Users className="w-5 h-5 text-indigo-600 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold">مجموعة كاملة (برنامج + فصل)</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      يعزل طلاب الفصل المحدد فقط دون المساس ببقية الفصول
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setScopeType('individual');
                    setPreviewResult(null);
                  }}
                  className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-center gap-3 ${
                    scopeType === 'individual'
                      ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <User className="w-5 h-5 text-indigo-600 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold">طالب فردي (اسم / ID)</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      تصفية أو أرشفة سجلات أو تمرين لطالب واحد فقط
                    </div>
                  </div>
                </button>
              </div>

              {scopeType === 'cohort' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-700">البرنامج التدريبي</label>
                    <select
                      value={selectedProgram?.id || ''}
                      onChange={(e) => {
                        setSelectedProgramId(e.target.value);
                        setSelectedClassroomId('__ALL__');
                        setPreviewResult(null);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                    >
                      {programsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-700">الفصل الدراسي</label>
                    <select
                      value={selectedClassroomId}
                      onChange={(e) => {
                        setSelectedClassroomId(e.target.value);
                        setPreviewResult(null);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                    >
                      <option value="__ALL__">جميع فصول هذا البرنامج</option>
                      {programClassrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-700">
                        بحث بالاسم أو كتابة رقم المشترك (ID)
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={individualQuery}
                          onChange={(e) => {
                            setIndividualQuery(e.target.value);
                            setSelectedStudentId('');
                            setPreviewResult(null);
                          }}
                          placeholder="مثال: 1001 أو اسم الطالب..."
                          className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-700">
                        اختيار من المسجلين {loadingRegs ? '(جاري التحميل...)' : `(${registrants.length})`}
                      </label>
                      <select
                        value={selectedStudentId}
                        onChange={(e) => {
                          setSelectedStudentId(e.target.value);
                          setPreviewResult(null);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      >
                        <option value="">-- اختر طالباً أو أدخل الـ ID يميناً --</option>
                        {filteredRegistrants.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} (ID: {r.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Purge Mode */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <label className="text-xs font-extrabold text-slate-800 block">
                ثانياً: نوع التصفية المطلوب
              </label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(['results_only', 'full', 'module'] as PurgeModeType[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setPurgeMode(m);
                      setPreviewResult(null);
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer ${
                      purgeMode === m
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{PURGE_MODE_LABELS_AR[m]}</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {m === 'results_only' &&
                        'يبقي الطالب مسجلاً في ID registrants وتيليغرام، ويصفي الإجابات والتصحيحات والحضور (بما فيها حضور البث المباشر).'}
                      {m === 'full' &&
                        'ينقل أو يحذف حساب الطالب من ID registrants وربط تيليغرام وجميع أوراق التمارين والحضور والبث المباشر.'}
                      {m === 'module' &&
                        'يستهدف تمريناً واحداً مع سجل محاولاته لإتاحة الإعادة أو تخفيف البيانات.'}
                    </div>
                  </button>
                ))}
              </div>

              {purgeMode === 'module' && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2">
                  <label className="text-[11px] font-extrabold text-amber-950 block">
                    اختر القسم أو التمرين المستهدف (يتم تضمين «سجل_المحاولات» وأوراق التصحيح المرتبطة تلقائياً):
                  </label>
                  <select
                    value={moduleKey}
                    onChange={(e) => {
                      setModuleKey(e.target.value as PurgeModuleKey);
                      setPreviewResult(null);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-amber-300 bg-white text-xs font-bold text-slate-900"
                  >
                    {(Object.keys(MODULE_SCOPE_LABELS_AR) as PurgeModuleKey[]).map((k) => (
                      <option key={k} value={k}>
                        {MODULE_SCOPE_LABELS_AR[k]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Preview Action Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handlePreview}
                disabled={previewLoading || !webhookUrl}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                {previewLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
                <span>معاينة البيانات المتأثرة بالأرقام</span>
              </button>

              <span className="text-[11px] text-slate-500">
                المعاينة تقرأ من الشيت مباشرة دون تعديل أي بيانات
              </span>
            </div>
          </div>

          {/* Step 3: Preview Summary + Execution Controls */}
          {previewResult && (
            <div className="bg-white rounded-3xl p-5 border-2 border-indigo-200 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    نتيجة المعاينة: {previewResult.studentsCount} طالب · {previewResult.totalMatchedRows} صف بيانات
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {previewResult.programName}
                    {previewResult.classroomName && previewResult.classroomName !== '__ALL__'
                      ? ` · ${previewResult.classroomName}`
                      : ''}
                  </p>
                </div>

                {/* ZIP backup before purge */}
                {previewResult.studentsCount > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={zipIncludeVideos}
                        onChange={(e) => setZipIncludeVideos(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>تضمين الفيديوهات</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleDownloadPreviewZip}
                      disabled={zipBusy}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>تحميل حقيبة ZIP قبل التصفية</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Sheet breakdown grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {previewResult.sheetBreakdown.map((item) => (
                  <div
                    key={item.sheetName}
                    className={`p-3 rounded-xl border text-xs ${
                      item.count > 0
                        ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="font-bold truncate">{item.sheetName}</div>
                    <div className="text-base font-extrabold font-mono mt-0.5">{item.count}</div>
                  </div>
                ))}
              </div>

              {/* Media count summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-bold">
                  <HardDrive className="w-4 h-4 text-sky-600" />
                  <span>روابط ملفات Google Drive المكتشفة:</span>
                  <span className="font-mono font-extrabold text-slate-900">
                    {previewResult.driveFilesCount}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 font-bold">
                  <Cloud className="w-4 h-4 text-indigo-600" />
                  <span>روابط ملفات Cloudinary المكتشفة:</span>
                  <span className="font-mono font-extrabold text-slate-900">
                    {previewResult.cloudinaryFilesCount}
                  </span>
                </div>
              </div>

              {/* Target students preview */}
              {previewResult.students.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">
                    الطلاب المشمولون ({previewResult.students.length}):
                  </div>
                  <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    {previewResult.students.map((st) => (
                      <span
                        key={st.id}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700"
                      >
                        {st.name} <span className="text-slate-400 font-mono">({st.id})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Execution choice: Archive vs Permanent Delete */}
              {previewResult.totalMatchedRows > 0 ? (
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('archive')}
                      className={`p-3.5 rounded-2xl border-2 text-right cursor-pointer transition-all ${
                        deliveryMode === 'archive'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center gap-2">
                        <Archive className="w-4 h-4 text-indigo-600" />
                        <span>نقل إلى ورقة الأرشيف (آمن وقابل للاسترجاع)</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        ينظف الأوراق النشطة ويحفظ البيانات الخام في «أرشيف_السجلات» مع بقاء ملفات Drive و Cloudinary سليمة.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMode('permanent_delete')}
                      className={`p-3.5 rounded-2xl border-2 text-right cursor-pointer transition-all ${
                        deliveryMode === 'permanent_delete'
                          ? 'border-rose-600 bg-rose-50 text-rose-950'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center gap-2">
                        <Trash2 className="w-4 h-4 text-rose-600" />
                        <span>حذف نهائي مباشر (بدون أرشفة)</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        يحذف الصفوف مباشرة من الأوراق النشطة ولا يمكن التراجع عنه بعد التأكيد.
                      </div>
                    </button>
                  </div>

                  {deliveryMode === 'permanent_delete' && (
                    <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deleteMediaFiles}
                        onChange={(e) => setDeleteMediaFiles(e.target.checked)}
                        className="mt-0.5 rounded border-rose-300 text-rose-600"
                      />
                      <div className="text-xs">
                        <div className="font-extrabold text-rose-900">
                          حذف الملفات المرفقة من Google Drive و Cloudinary أيضاً (اختياري)
                        </div>
                        <div className="text-[11px] text-rose-700 mt-0.5">
                          ملفات Drive تُنقل إلى سلة المهملات (Trash) لمدة 30 يوماً، وملفات Cloudinary تُحذف عبر الخادم إذا كانت مفاتيح الإدارة مضبوطة.
                        </div>
                      </div>
                    </label>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleRequestExecute}
                      disabled={executingPurge}
                      className={`flex items-center gap-2 px-6 py-3 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                        deliveryMode === 'archive'
                          ? 'bg-indigo-600 hover:bg-indigo-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {executingPurge ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : deliveryMode === 'archive' ? (
                        <Archive className="w-4 h-4" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                      <span>
                        {deliveryMode === 'archive'
                          ? 'تنفيذ النقل إلى الأرشيف الآن'
                          : 'تنفيذ الحذف النهائي الآن'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600 text-center">
                  لا توجد سجلات مطابقة لهذا النطاق في الأوراق المحددة.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: ARCHIVE VIEWER & RESTORE */}
      {subTab === 'archive' && (
        <div className="space-y-4">
          {/* Controls & Batch Bar */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={archiveSearch}
                    onChange={(e) => setArchiveSearch(e.target.value)}
                    placeholder="ابحث باسم الطالب أو رقم الـ ID..."
                    className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <select
                  value={archiveProgramFilter}
                  onChange={(e) => setArchiveProgramFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                >
                  <option value="ALL">جميع البرامج</option>
                  {uniqueArchivePrograms.map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  value={archiveBatchFilter}
                  onChange={(e) => setArchiveBatchFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                >
                  <option value="ALL">جميع دفعات الأرشفة</option>
                  {archiveBatches.map((b) => (
                    <option key={b.batchId} value={b.batchId}>
                      {b.archivedAt} · {b.programName} ({b.studentsCount} طالب)
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={loadArchiveList}
                disabled={loadingArchive}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingArchive ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2 text-xs font-bold text-rose-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={archivePermDeleteMedia}
                  onChange={(e) => setArchivePermDeleteMedia(e.target.checked)}
                  className="rounded border-rose-300 text-rose-600"
                />
                <span>عند الحذف النهائي من الأرشيف: احذف ملفات Drive (سلة المهملات) و Cloudinary أيضاً</span>
              </label>

              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={zipIncludeVideos}
                  onChange={(e) => setZipIncludeVideos(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>تضمين الفيديوهات في حقيبة ZIP</span>
              </label>
            </div>
          </div>

          {/* Batches Quick Restore Cards */}
          {archiveBatches.length > 0 && (
            <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-xs font-extrabold text-slate-800">
                دفعات الأرشفة المحفوظة ({archiveBatches.length}) — استرجاع أو حذف مجموعة كاملة
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {archiveBatches.map((b) => (
                  <div
                    key={b.batchId}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {b.programName || 'برنامج'}
                          {b.classroomName && b.classroomName !== '__ALL__' ? ` · ${b.classroomName}` : ''}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">{b.archivedAt}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        {b.studentsCount} طالب · {b.totalRecordsCount} صف ·{' '}
                        {PURGE_MODE_LABELS_AR[b.purgeMode as PurgeModeType] || b.purgeMode}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestoreBatch(b)}
                        disabled={archiveBusyKey === b.batchId}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استرجاع المجموعة كاملة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePermanentDeleteArchive({ mode: 'batch', batch: b })}
                        disabled={archiveBusyKey === b.batchId}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف نهائي</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Individual Archived Records */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
            <h3 className="text-xs font-extrabold text-slate-800">
              سجلات الطلاب المؤرشفة ({filteredArchiveRecords.length})
            </h3>

            {loadingArchive ? (
              <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>جاري تحميل ورقة الأرشيف...</span>
              </div>
            ) : filteredArchiveRecords.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                لا توجد سجلات مؤرشفة مطابقة حالياً.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredArchiveRecords.map((rec) => (
                  <div
                    key={rec.key}
                    className="p-3.5 rounded-2xl border border-slate-200 hover:border-indigo-200 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {rec.studentName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                          ID: {rec.studentId}
                        </span>
                        {rec.programName && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                            {rec.programName}
                            {rec.classroomName && rec.classroomName !== '__ALL__'
                              ? ` · ${rec.classroomName}`
                              : ''}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400 font-mono">{rec.archivedAt}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {rec.summaryText} ({rec.recordsCount} صف)
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectedRecord(rec)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadSingleArchiveZip(rec)}
                        disabled={zipBusy}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>ZIP</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRestoreRecord(rec)}
                        disabled={archiveBusyKey === rec.key}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {archiveBusyKey === rec.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>استرجاع</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePermanentDeleteArchive({ mode: 'individual', rec })}
                        disabled={archiveBusyKey === rec.key}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: STUDENT ZIP BAG PORTAL SETTINGS */}
      {subTab === 'bagPortal' && (
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-5">
          {/* Private URL Box */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-indigo-950">
                  الرابط المستقل الخاص لتحميل حقيبة الطالب (ZIP)
                </div>
                <div className="text-[11px] text-indigo-700 mt-0.5">
                  لا يظهر في صفحة الطالب العادية؛ ترسله أنت للطلاب عند انتهاء الفصل قبل الحذف النهائي.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(bagPortalUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                </button>
                <a
                  href={bagPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>فتح</span>
                </a>
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white border border-indigo-200 font-mono text-[11px] text-slate-700 break-all" dir="ltr">
              {bagPortalUrl}
            </div>
          </div>

          {loadingBagCfg ? (
            <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>جاري تحميل إعدادات البوابة...</span>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Toggle portal on/off */}
              <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-3">
                  {bagConfig.bagPortalEnabled ? (
                    <Unlock className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <Lock className="w-5 h-5 text-rose-600" />
                  )}
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      حالة بوابة التحميل للطلاب: {bagConfig.bagPortalEnabled ? 'مفتوحة الآن' : 'مغلقة'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      عند الإغلاق، لن يتمكن أي طالب من سحب ملفاته حتى لو كان لديه الرابط.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setBagConfig((prev) => ({ ...prev, bagPortalEnabled: !prev.bagPortalEnabled }))
                  }
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                    bagConfig.bagPortalEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {bagConfig.bagPortalEnabled ? 'مفعّلة (اضغط للإغلاق)' : 'معطّلة (اضغط للفتح)'}
                </button>
              </div>

              {/* Allowed Scope */}
              <div className="space-y-3">
                <label className="text-xs font-extrabold text-slate-800 block">
                  من يُسمح له بالتحميل عبر الرابط؟
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      ['archived_only', 'الطلاب المؤرشفون فقط (في ورقة الأرشيف)'],
                      ['specific_cohorts', 'برامج وفصول محددة تختارها أنت'],
                      ['specific_ids', 'أرقام مشتركين محددة (IDs)'],
                      ['all', 'جميع الطلاب المسجلين (النشطين والمؤرشفين)'],
                    ] as Array<[BagAllowedScope, string]>
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBagConfig((prev) => ({ ...prev, bagAllowedScope: val }))}
                      className={`p-3 rounded-2xl border-2 text-right text-xs font-bold cursor-pointer ${
                        bagConfig.bagAllowedScope === val
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Specific Cohorts Configurator */}
              {bagConfig.bagAllowedScope === 'specific_cohorts' && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="text-xs font-extrabold text-slate-800">
                    البرامج والفصول المصرح لها بالتحميل:
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={newRuleProgramId}
                      onChange={(e) => {
                        setNewRuleProgramId(e.target.value);
                        setNewRuleClassroomId('__ALL__');
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                    >
                      {programsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newRuleClassroomId}
                      onChange={(e) => setNewRuleClassroomId(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                    >
                      <option value="__ALL__">جميع الفصول</option>
                      {getClassroomsForProgram(newRuleProgramId).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCohortRule}
                      className="flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة للقائمة</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {bagConfig.bagAllowedCohorts.length === 0 ? (
                      <span className="text-[11px] text-slate-500">لم تُضف أي مجموعة بعد.</span>
                    ) : (
                      bagConfig.bagAllowedCohorts.map((r, idx) => (
                        <span
                          key={`${r.programId}-${r.classroomId}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-xs font-bold text-indigo-900"
                        >
                          <span>
                            {r.programName} · {r.classroomName}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setBagConfig((prev) => ({
                                ...prev,
                                bagAllowedCohorts: prev.bagAllowedCohorts.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Specific IDs Configurator */}
              {bagConfig.bagAllowedScope === 'specific_ids' && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="text-xs font-extrabold text-slate-800 block">
                    أرقام المشتركين المسموح لهم (افصل بينها بفاصلة أو سطر جديد):
                  </label>
                  <textarea
                    rows={3}
                    value={idsTextarea}
                    onChange={(e) => setIdsTextarea(e.target.value)}
                    placeholder="1001, 1002, 1003"
                    className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                    dir="ltr"
                  />
                </div>
              )}

              {/* Allow videos option */}
              <label className="flex items-center gap-2.5 p-3.5 rounded-2xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bagConfig.bagAllowVideos}
                  onChange={(e) =>
                    setBagConfig((prev) => ({ ...prev, bagAllowVideos: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                <div className="text-xs">
                  <div className="font-extrabold text-slate-900">
                    السماح بتضمين فيديوهات التصحيح داخل الحقيبة
                  </div>
                  <div className="text-[11px] text-slate-500">
                    إذا أغلقت هذا الخيار فسيحصل الطالب على التقرير والصور والصوتيات فقط (حجم أخف).
                  </div>
                </div>
              </label>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleSaveBagConfig}
                  disabled={savingBagCfg}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingBagCfg ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>حفظ إعدادات بوابة التحميل</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inspect Archived Student Record Modal */}
      {inspectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  معاينة السجل المؤرشف: {inspectedRecord.studentName} (ID: {inspectedRecord.studentId})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {inspectedRecord.programName}
                  {inspectedRecord.classroomName && inspectedRecord.classroomName !== '__ALL__'
                    ? ` · ${inspectedRecord.classroomName}`
                    : ''}{' '}
                  · أُرشف بتاريخ {inspectedRecord.archivedAt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRecord(null)}
                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {inspectedRecord.sheetDetails.map((sd) => (
                <div key={sd.sheetName} className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-indigo-50 border-b border-indigo-100 text-xs font-extrabold text-indigo-950 flex items-center justify-between">
                    <span>ورقة: {sd.sheetName}</span>
                    <span>{sd.rowsCount} صف</span>
                  </div>
                  <div className="overflow-x-auto max-h-60">
                    <table className="w-full text-[11px] text-right border-collapse">
                      <thead className="bg-slate-100 sticky top-0">
                        <tr>
                          {sd.headers.slice(0, 12).map((h, hi) => (
                            <th key={hi} className="p-2 border-b border-slate-200 font-bold whitespace-nowrap">
                              {h || `عمود ${hi + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sd.rows.map((row, ri) => (
                          <tr key={ri} className="odd:bg-white even:bg-slate-50/70">
                            {row.slice(0, 12).map((cell, ci) => {
                              const str = String(cell ?? '');
                              const isUrl = str.startsWith('http://') || str.startsWith('https://');
                              return (
                                <td key={ci} className="p-2 border-b border-slate-100 max-w-[200px] truncate">
                                  {isUrl ? (
                                    <a
                                      href={str}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-indigo-600 underline"
                                    >
                                      فتح الرابط
                                    </a>
                                  ) : (
                                    str || '—'
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal (replaces native confirm/alert) */}
      {confirmModal?.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-5 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-700 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">{confirmModal.title}</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{confirmModal.description}</p>
              </div>
            </div>

            {confirmModal.requireWord && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-rose-700 block">
                  للتأكيد، اكتب كلمة «{confirmModal.requireWord}» في الحقل التالي:
                </label>
                <input
                  type="text"
                  value={confirmInputWord}
                  onChange={(e) => setConfirmInputWord(e.target.value)}
                  placeholder={confirmModal.requireWord}
                  className="w-full px-3 py-2 rounded-xl border border-rose-300 text-xs font-bold"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={
                  Boolean(confirmModal.requireWord) &&
                  confirmInputWord.trim() !== confirmModal.requireWord
                }
                onClick={confirmModal.onConfirm}
                className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-40 ${
                  confirmModal.requireWord
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                تأكيد التنفيذ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
