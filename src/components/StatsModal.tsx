import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  CatchHistoryItem,
  CatchLessonSubject,
  DictationHistoryItem,
  DictationLessonSubject,
  MatchingHistoryItem,
  MatchingLessonSubject,
  PdfCertificateConfig,
  PdfCertificateExportMode,
  PdfFontFamily,
  PdfLanguageMode,
  PdfReleaseControlMode,
  PdfReportSectionsConfig,
  PdfReportSettings,
  PdfCustomReportPage,
  PdfTextAlign,
  PracticeHistoryItem,
  StudentRegistrant,
  TeacherCorrectionRecord,
  WordItem,
  LiveBroadcastAttendanceRecord,
} from '../types';
import {
  X,
  Award,
  Play,
  Pause,
  User,
  Loader2,
  Link2,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Target,
  FileText,
  FileArchive,
  Download,
  Save,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Image as ImageIcon,
  Calendar,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Move,
  Upload,
  Mail,
  Send,
  Bot,
  CheckSquare,
  Square,
  Users,
  Layers,
  Copy,
  AlertTriangle,
  Languages,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  SupportedLang,
  TranslationItem,
  translateEvaluationFeedback,
  getTranslatedMatchingSubject,
  getTranslatedDictationSubject,
  getTranslatedCatchSubject,
  translateMatchingCompletionStatus,
  translateMatchingFormulaString,
  getLiveBroadcastPhraseTranslation,
  getTranslatedLiveProgramOrClassroomName,
} from '../utils/translations';
import {
  STUDENT_AUDIO_DRIVE_FOLDER_ID,
  extractPercentageFromMatchingText,
  fetchIDRegistrants,
  fetchStudentCatchHistory,
  fetchStudentDictationHistory,
  fetchStudentMatchingHistory,
  fetchStudentSubmissionsFromSheet,
  fetchStudentWritingHistory,
  normalizeStudentLang,
  translateTextWithPlaceholders,
  updateIDRegistrantInSheet,
} from '../utils/googleSheets';
import { getAlternativeAudioUrls, getDirectImageUrl } from '../utils/mediaUrl';
import {
  CourseScheduleData,
  DEFAULT_PDF_REPORT_SETTINGS,
  REPORT_UI_DICTIONARY,
  buildBatchCertificatesHtml,
  buildBatchReportsAndCertificatesHtml,
  buildBatchReportsHtml,
  buildCertificateHtml,
  buildCertificatePdfItemsForStudent,
  buildFullReportHtml,
  buildStudentFullReportSummary,
  createEmptyCourseSchedule,
  exportStudentPdfFilesViaGAS,
  fetchAttendanceRecordsFromSheets,
  fetchPdfSettingsFromSheets,
  interpolateCertificatePlaceholders,
  normalizeCertificateConfig,
  normalizeCourseScheduleData,
  normalizePdfReportSettings,
  resolveCertificateConfigForStudent,
  resolveCourseClassroom,
  resolveCourseProgram,
  resolveReportUiLabel,
  resolveStudentEffectiveLang,
  savePdfSettingsToSheets,
  sendPdfDocumentEmailToStudent,
  sendStudentPdfTelegramNotice,
} from '../utils/courseSchedule';
import {
  fetchLiveBroadcastAttendanceFromSpokeSheets,
  filterLiveBroadcastForStudent,
} from '../utils/liveBroadcastAttendance';
import {
  fetchRegistrationSubmissionsFromSheets,
  uploadPortalFileToDrive,
} from '../utils/portalSheets';
import { DrawingTemplate } from '../arWriting/types/drawing';
import {
  TelegramConfig,
  TelegramStudentLink,
  VideoLesson,
  VideoStudentProgress,
  fetchStudentVideoProgress,
  fetchTelegramConfig,
  fetchTelegramUsers,
} from '../video/videoSheets';
import { PdfPreviewModal } from './CourseScheduleModal';

async function prepareCertImageForDriveUpload(file: File): Promise<{
  base64Data: string;
  mimeType: string;
  fileName: string;
}> {
  const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.readAsDataURL(file);
  });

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

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: PracticeHistoryItem[];
  matchingHistory?: MatchingHistoryItem[];
  dictationHistory?: DictationHistoryItem[];
  catchHistory?: CatchHistoryItem[];
  videoLessons?: VideoLesson[];
  videoProgressMap?: Record<string, VideoStudentProgress>;
  studentCorrections?: TeacherCorrectionRecord[];
  liveBroadcastAttendance?: LiveBroadcastAttendanceRecord[];
  onOpenVideoCorrection?: (lessonTitle?: string) => void;
  onClearHistory?: () => void;
  currentStudent?: StudentRegistrant | null;
  isSyncingFromSheets?: boolean;
  isSyncingMatching?: boolean;
  isSyncingDictation?: boolean;
  isSyncingCatch?: boolean;
  isSyncingLiveBroadcast?: boolean;
  defaultTab?: 'pronunciation' | 'matching' | 'dictation' | 'catch' | 'video' | 'liveBroadcast';
  currentLang?: SupportedLang;
  translations?: TranslationItem[];
  courseSchedule?: CourseScheduleData;
  t?: (id: string, fallback?: string) => string;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  isOpen,
  onClose,
  history,
  matchingHistory = [],
  dictationHistory = [],
  catchHistory = [],
  videoLessons = [],
  videoProgressMap = {},
  studentCorrections = [],
  liveBroadcastAttendance = [],
  onOpenVideoCorrection,
  currentStudent,
  isSyncingFromSheets = false,
  isSyncingMatching = false,
  isSyncingDictation = false,
  isSyncingCatch = false,
  isSyncingLiveBroadcast = false,
  defaultTab = 'pronunciation',
  currentLang = 'ar',
  translations,
  courseSchedule,
  t,
}) => {
  const tr = (id: string, fallback: string) => (t ? t(id, fallback) : fallback);
  const [activeTab, setActiveTab] = useState<'pronunciation' | 'matching' | 'dictation' | 'catch' | 'video' | 'liveBroadcast'>(defaultTab);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
    }
  }, [isOpen, defaultTab]);

  if (!isOpen) return null;

  // Pronunciation stats
  const totalPractices = history.length;
  const avgScore =
    totalPractices > 0
      ? Math.round(history.reduce((acc, curr) => acc + curr.score, 0) / totalPractices)
      : 0;
  const masteredCount = history.filter((h) => h.score >= 85).length;

  // Matching stats: resolve each exercise percentage robustly from formulaString / raw percentage
  const totalMatchingSubjects = matchingHistory.length;
  const allMatchingExercises = matchingHistory.flatMap((m) =>
    (m.exercises || []).map((ex) => ({
      ...ex,
      resolvedPercentage: extractPercentageFromMatchingText(ex.formulaString, ex.percentage),
    }))
  );
  const totalMatchingExercises = allMatchingExercises.length;
  const avgMatchingScore =
    totalMatchingExercises > 0
      ? Math.round(
          allMatchingExercises.reduce((acc, ex) => acc + ex.resolvedPercentage, 0) /
            totalMatchingExercises
        )
      : totalMatchingSubjects > 0
      ? Math.round(
          matchingHistory.reduce(
            (acc, m) => acc + extractPercentageFromMatchingText(m.completionStatus || '', 0),
            0
          ) / totalMatchingSubjects
        )
      : 0;

  // Dictation stats (answers 3)
  const totalDictationSubjects = dictationHistory.length;
  const allDictationExercises = dictationHistory.flatMap((d) =>
    (d.exercises || []).map((ex) => ({
      ...ex,
      resolvedPercentage: extractPercentageFromMatchingText(ex.formulaString, ex.percentage),
    }))
  );
  const totalDictationExercises = allDictationExercises.length;
  const avgDictationScore =
    totalDictationExercises > 0
      ? Math.round(
          allDictationExercises.reduce((acc, ex) => acc + ex.resolvedPercentage, 0) /
            totalDictationExercises
        )
      : totalDictationSubjects > 0
      ? Math.round(
          dictationHistory.reduce(
            (acc, d) => acc + extractPercentageFromMatchingText(d.completionStatus || '', 0),
            0
          ) / totalDictationSubjects
        )
      : 0;

  // AR Catch stats (اجابات صيد)
  const totalCatchSubjects = catchHistory.length;
  const allCatchExercises = catchHistory.flatMap((c) =>
    (c.exercises || []).map((ex) => ({
      ...ex,
      resolvedPercentage: extractPercentageFromMatchingText(ex.formulaString, ex.percentage),
    }))
  );
  const totalCatchExercises = allCatchExercises.length;
  const avgCatchScore =
    totalCatchExercises > 0
      ? Math.round(
          allCatchExercises.reduce((acc, ex) => acc + ex.resolvedPercentage, 0) /
            totalCatchExercises
        )
      : totalCatchSubjects > 0
      ? Math.round(
          catchHistory.reduce(
            (acc, c) => acc + extractPercentageFromMatchingText(c.completionStatus || '', 0),
            0
          ) / totalCatchSubjects
        )
      : 0;

  const handlePlayVoice = (url: string) => {
    if (activeAudioUrl === url && isPlaying) {
      if (audioRef.current) audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const candidateUrls = getAlternativeAudioUrls(url);
    if (candidateUrls.length === 0) candidateUrls.push(url);

    setActiveAudioUrl(url);
    setIsPlaying(true);

    let candidateIndex = 0;
    const tryPlayNext = () => {
      if (candidateIndex >= candidateUrls.length) {
        setIsPlaying(false);
        return;
      }
      const targetSrc = candidateUrls[candidateIndex];
      candidateIndex++;
      const audio = new Audio(targetSrc);
      audioRef.current = audio;
      audio.onended = () => setIsPlaying(false);
      audio.onerror = () => {
        tryPlayNext();
      };
      audio.play().catch(() => {
        tryPlayNext();
      });
    };

    tryPlayNext();
  };

  // Interactive Video & Corrections stats
  const videoCorrectionRows = (() => {
    const map = new Map<
      string,
      {
        title: string;
        quizScore?: number;
        completed: boolean;
        correction?: TeacherCorrectionRecord;
      }
    >();

    videoLessons.forEach((l) => {
      const prog = videoProgressMap[l.id];
      const corr = studentCorrections.find(
        (c) => (c.itemTitle || '').trim().toLowerCase() === l.title.trim().toLowerCase()
      );
      if (prog || corr) {
        map.set(l.title.trim().toLowerCase(), {
          title: l.title,
          quizScore: prog?.videoScore,
          completed: Boolean(prog?.completed),
          correction: corr,
        });
      }
    });

    Object.values(videoProgressMap).forEach((prog) => {
      const key = (prog.title || '').trim().toLowerCase();
      if (!key || map.has(key)) return;
      const corr = studentCorrections.find(
        (c) => (c.itemTitle || '').trim().toLowerCase() === key
      );
      map.set(key, {
        title: prog.title,
        quizScore: prog.videoScore,
        completed: Boolean(prog.completed),
        correction: corr,
      });
    });

    studentCorrections.forEach((corr) => {
      const key = (corr.itemTitle || '').trim().toLowerCase();
      if (!key || map.has(key)) return;
      map.set(key, {
        title: corr.itemTitle,
        completed: true,
        correction: corr,
      });
    });

    return Array.from(map.values());
  })();

  const totalVideoDone = videoCorrectionRows.length;
  const totalVideoGraded = videoCorrectionRows.filter((r) => Boolean(r.correction)).length;
  const avgVideoQuiz =
    videoCorrectionRows.filter((r) => typeof r.quizScore === 'number').length > 0
      ? Math.round(
          videoCorrectionRows
            .filter((r) => typeof r.quizScore === 'number')
            .reduce((acc, r) => acc + (r.quizScore || 0), 0) /
            videoCorrectionRows.filter((r) => typeof r.quizScore === 'number').length
        )
      : 0;

  // Live broadcast attendance & grades (ورقة حضور البث المباشر)
  const studentLiveBroadcastRows = currentStudent
    ? filterLiveBroadcastForStudent(liveBroadcastAttendance, currentStudent)
    : liveBroadcastAttendance;
  const totalLiveSessions = studentLiveBroadcastRows.length;
  const totalLivePresent = studentLiveBroadcastRows.filter((r) => r.status === 'حاضر').length;
  const scoredLiveRows = studentLiveBroadcastRows.filter(
    (r) => typeof r.averageScore === 'number' && Number.isFinite(r.averageScore)
  );
  const avgLiveScore =
    scoredLiveRows.length > 0
      ? Math.round(
          scoredLiveRows.reduce((acc, r) => acc + (r.averageScore || 0), 0) /
            scoredLiveRows.length
        )
      : 0;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-xs overflow-y-auto flex items-start sm:items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-200"
    >
      <div className="my-auto bg-white rounded-3xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl border border-slate-100 max-h-[calc(100dvh-16px)] sm:max-h-[90dvh] flex flex-col overflow-hidden">
        {/* Header & Close Button */}
        <div className="flex items-start justify-between gap-3 mb-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 shadow-xs">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                {tr('stats_modal_title', 'سجل التقييمات والإنجاز')}
              </h3>
              {currentStudent ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-bold mt-0.5">
                  <span className="text-emerald-700 font-extrabold flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    <span>{currentStudent.name}</span>
                  </span>
                  <span className="text-[10px] bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md text-slate-700 font-mono">
                    ID: {currentStudent.id}
                  </span>
                  <span className="text-[10px] text-emerald-600 font-normal">
                    {activeTab === 'liveBroadcast'
                      ? tr('stats_live_verified_sheet', '(موثق في ورقة حضور البث المباشر)')
                      : activeTab === 'video'
                      ? '(موثق في ورقة تصحيح_الواجبات)'
                      : activeTab === 'catch'
                      ? tr('stats_catch_verified_sheet', '(موثق في ورقة اجابات صيد)')
                      : activeTab === 'dictation'
                      ? tr('stats_dictation_verified_sheet', '(موثق في ورقة answers 3)')
                      : activeTab === 'matching'
                      ? tr('stats_matching_verified_sheet', '(موثق في ورقة answers 2)')
                      : tr('stats_verified_in_sheet', '(موثق في ورقة answers 1)')}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {tr('nav_platform_subtitle', 'متابعة إتقان مخارج الحروف والكلمات')}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Six Tabs: [ 🎙️ سجل النطق ] | [ 🔗 سجل التوصيل ] | [ 📝 سجل الإملاء ] | [ 🎯 سجل الصيد ] | [ 🎬 الفيديو والتصحيح ] | [ 📡 البث المباشر ] */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 p-1.5 bg-slate-100 rounded-2xl mb-4 border border-slate-200/80 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('pronunciation')}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'pronunciation'
                ? 'bg-white text-emerald-800 shadow-xs border border-emerald-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>🎙️</span>
            <span className="truncate">{tr('stats_tab_pronunciation', 'سجل النطق')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('matching')}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'matching'
                ? 'bg-white text-purple-800 shadow-xs border border-purple-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>🔗</span>
            <span className="truncate">{tr('stats_tab_matching', 'سجل التوصيل')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('dictation')}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'dictation'
                ? 'bg-white text-teal-800 shadow-xs border border-teal-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>📝</span>
            <span className="truncate">{tr('stats_tab_dictation', 'سجل الإملاء')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catch')}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'catch'
                ? 'bg-white text-sky-800 shadow-xs border border-sky-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>🎯</span>
            <span className="truncate">{tr('stats_tab_catch', 'سجل الصيد')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'video'
                ? 'bg-white text-indigo-800 shadow-xs border border-indigo-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>🎬</span>
            <span className="truncate">{tr('stats_tab_video', 'الفيديو والتصحيح')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('liveBroadcast')}
            className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
              activeTab === 'liveBroadcast'
                ? 'bg-white text-teal-800 shadow-xs border border-teal-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>📡</span>
            <span className="truncate">{tr('stats_tab_live_broadcast', 'البث المباشر')}</span>
          </button>
        </div>

        {activeTab === 'pronunciation' ? (
          <>
            {/* Live Sync Banner if syncing pronunciation */}
            {isSyncingFromSheets && (
              <div className="mb-4 py-2 px-3 bg-amber-50/90 border border-amber-200 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-amber-900 animate-pulse">
                <Loader2 className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
                <span>{tr('stats_syncing_answers1', 'جاري مزامنة الإنجازات مباشرة من ورقة answers 1...')}</span>
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-400 font-medium block mb-1">
                  {tr('stats_total_practices', 'إجمالي التدريبات')}
                </span>
                <span className="text-2xl font-bold font-cairo text-slate-800">
                  {totalPractices}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-emerald-700 font-medium block mb-1">
                  {tr('stats_accuracy_rate', 'معدل الدقة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-emerald-800">
                  {avgScore}%
                </span>
              </div>

              <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-indigo-700 font-medium block mb-1">
                  {tr('stats_mastered_words', 'كلمات متقنة (ممتاز)')}
                </span>
                <span className="text-2xl font-bold font-cairo text-indigo-800">
                  {masteredCount}
                </span>
              </div>
            </div>

            {/* History list */}
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-700">
                {tr('stats_recent_attempts', 'آخر المحاولات الصوتية:')}
              </h4>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
              {history.length === 0 ? (
                isSyncingFromSheets ? (
                  <div className="text-center py-12 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-amber-500 animate-spin" />
                    <span>{tr('stats_syncing_answers1', 'جاري مزامنة الإنجازات مباشرة من ورقة answers 1...')}</span>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    {tr('stats_empty_note', 'لم تقم بأي تسجيل صوتي بعد. ابدأ بنطق الكلمات لترى تقييماتك هنا!')}
                  </div>
                )
              ) : (
                history.map((item) => {
                  const translatedGrade = translateEvaluationFeedback(item.grade, currentLang, translations);
                  return (
                    <div
                      key={item.id}
                      className="p-3 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            item.score >= 85
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.score >= 70
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.score}%
                        </div>
                        <div className="min-w-0">
                          <div className="font-amiri text-base font-bold text-slate-900 leading-tight">
                            {item.word}
                          </div>
                          {translatedGrade && (
                            <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 leading-snug truncate" title={translatedGrade}>
                              {translatedGrade}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400">
                            {tr('stats_detected_label', 'سُمع:')} {item.spokenText || tr('practice_recording_active', 'تسجيل صوتي')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.timestamp).toLocaleTimeString('ar-SA', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {item.recordedAudioUrl && (
                          <button
                            onClick={() => handlePlayVoice(item.recordedAudioUrl!)}
                            className={`p-1.5 rounded-lg border transition-all ${
                              activeAudioUrl === item.recordedAudioUrl && isPlaying
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white hover:bg-emerald-50 text-emerald-700 border-slate-200'
                            }`}
                            title="استمع لصوتك"
                          >
                            {activeAudioUrl === item.recordedAudioUrl && isPlaying ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : activeTab === 'matching' ? (
          <>
            {/* Live Sync Banner if syncing matching */}
            {isSyncingMatching && (
              <div className="mb-4 py-2 px-3 bg-purple-50/90 border border-purple-200 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-purple-900 animate-pulse">
                <Loader2 className="w-4 h-4 text-purple-600 animate-spin shrink-0" />
                <span>{tr('stats_matching_syncing', 'جاري مزامنة درجات تمرين التوصيل...')}</span>
              </div>
            )}

            {/* Matching KPI Cards */}
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-400 font-medium block mb-1">
                  {tr('stats_matching_subjects', 'المواضيع المسجلة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-slate-800">
                  {totalMatchingSubjects}
                </span>
              </div>

              <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-purple-700 font-medium block mb-1">
                  {tr('stats_matching_completed', 'التمارين المنجزة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-purple-800">
                  {totalMatchingExercises}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-emerald-700 font-medium block mb-1">
                  {tr('stats_matching_avg', 'معدل الإتقان')}
                </span>
                <span className="text-2xl font-bold font-cairo text-emerald-800">
                  {avgMatchingScore}%
                </span>
              </div>
            </div>

            {/* Matching History List */}
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-700">
                {tr('stats_matching_history_title', 'نتائج تمارين وصل الكلمات حسب الموضوع:')}
              </h4>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
              {matchingHistory.length === 0 ? (
                isSyncingMatching ? (
                  <div className="text-center py-12 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-purple-500 animate-spin" />
                    <span>{tr('matching_syncing_answers2', 'جاري جلب درجات تمرين التوصيل...')}</span>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    {tr('stats_matching_empty', 'لم تكمل أي تمرين وصل كلمات بعد. أتمم تمريناً في «تمرين الوصل» لتظهر نتيجتك هنا!')}
                  </div>
                )
              ) : (
                matchingHistory.map((subjItem) => {
                  const isDoneAll = subjItem.completionStatus?.includes('مكتمل');
                  return (
                    <div
                      key={subjItem.id || subjItem.lessonSubject}
                      className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5 text-xs"
                    >
                      {/* Subject Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                            <Link2 className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h5 className="font-extrabold text-slate-900 text-sm truncate">
                              {getTranslatedMatchingSubject(subjItem.lessonSubject, currentLang, translations)}
                            </h5>
                            {subjItem.timestamp && (
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3" />
                                <span>{subjItem.timestamp}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {subjItem.completionStatus && (
                          <span
                            className={`px-2 py-1 rounded-xl text-[10px] font-bold flex items-center gap-1 shrink-0 border ${
                              isDoneAll
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-purple-50 text-purple-800 border-purple-200'
                            }`}
                          >
                            {isDoneAll && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                            <span>
                              {translateMatchingCompletionStatus(
                                subjItem.completionStatus,
                                currentLang,
                                translations
                              )}
                            </span>
                          </span>
                        )}
                      </div>

                      {/* Exercises List */}
                      {subjItem.exercises && subjItem.exercises.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                          {subjItem.exercises.map((ex) => {
                            const resolvedPct = extractPercentageFromMatchingText(
                              ex.formulaString,
                              ex.percentage
                            );
                            const translatedFormula = translateMatchingFormulaString(
                              ex.formulaString,
                              currentLang,
                              translations
                            );
                            return (
                              <div
                                key={`${subjItem.lessonSubject}-ex-${ex.exerciseNumber}`}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white rounded-xl border border-slate-200/70"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px] shrink-0">
                                    {tr('matching_modal_exercise_word', 'تمرين')} {ex.exerciseNumber}
                                  </span>
                                  <span
                                    className="text-[11px] text-slate-700 font-semibold truncate"
                                    dir={currentLang === 'ar' ? 'rtl' : 'ltr'}
                                    title={translatedFormula}
                                  >
                                    {translatedFormula}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-lg font-extrabold text-[11px] shrink-0 ${
                                    resolvedPct >= 85
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : resolvedPct >= 70
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {resolvedPct}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : activeTab === 'dictation' ? (
          <>
            {/* Live Sync Banner if syncing dictation (answers 3) */}
            {isSyncingDictation && (
              <div className="mb-4 py-2 px-3 bg-teal-50/90 border border-teal-200 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-teal-900 animate-pulse">
                <Loader2 className="w-4 h-4 text-teal-600 animate-spin shrink-0" />
                <span>{tr('stats_dictation_syncing', 'جاري مزامنة درجات تمرين الإملاء...')}</span>
              </div>
            )}

            {/* Dictation KPI Cards */}
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-400 font-medium block mb-1">
                  {tr('stats_matching_subjects', 'المواضيع المسجلة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-slate-800">
                  {totalDictationSubjects}
                </span>
              </div>

              <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-teal-700 font-medium block mb-1">
                  {tr('stats_matching_completed', 'التمارين المنجزة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-teal-800">
                  {totalDictationExercises}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-emerald-700 font-medium block mb-1">
                  {tr('stats_matching_avg', 'معدل الإتقان')}
                </span>
                <span className="text-2xl font-bold font-cairo text-emerald-800">
                  {avgDictationScore}%
                </span>
              </div>
            </div>

            {/* Dictation History List */}
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-700">
                {tr('stats_dictation_history_title', 'نتائج تمارين الإملاء وترتيب الكلمات حسب الموضوع:')}
              </h4>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
              {dictationHistory.length === 0 ? (
                isSyncingDictation ? (
                  <div className="text-center py-12 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-teal-500 animate-spin" />
                    <span>{tr('stats_dictation_syncing', 'جاري مزامنة درجات تمرين الإملاء...')}</span>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    {tr('stats_dictation_empty', 'لم تكمل أي تمرين إملاء بعد. أتمم تمريناً في «تمرين الإملاء» لتظهر نتيجتك هنا!')}
                  </div>
                )
              ) : (
                dictationHistory.map((subjItem) => {
                  const isDoneAll = subjItem.completionStatus?.includes('مكتمل');
                  return (
                    <div
                      key={subjItem.id || subjItem.lessonSubject}
                      className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h5 className="font-extrabold text-slate-900 text-sm truncate">
                              {getTranslatedDictationSubject(subjItem.lessonSubject, currentLang, translations)}
                            </h5>
                            {subjItem.timestamp && (
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3" />
                                <span>{subjItem.timestamp}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {subjItem.completionStatus && (
                          <span
                            className={`px-2 py-1 rounded-xl text-[10px] font-bold flex items-center gap-1 shrink-0 border ${
                              isDoneAll
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-teal-50 text-teal-800 border-teal-200'
                            }`}
                          >
                            {isDoneAll && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                            <span>
                              {translateMatchingCompletionStatus(
                                subjItem.completionStatus,
                                currentLang,
                                translations
                              )}
                            </span>
                          </span>
                        )}
                      </div>

                      {subjItem.exercises && subjItem.exercises.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                          {subjItem.exercises.map((ex) => {
                            const resolvedPct = extractPercentageFromMatchingText(
                              ex.formulaString,
                              ex.percentage
                            );
                            const translatedFormula = translateMatchingFormulaString(
                              ex.formulaString,
                              currentLang,
                              translations
                            );
                            return (
                              <div
                                key={`${subjItem.lessonSubject}-dict-ex-${ex.exerciseNumber}`}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white rounded-xl border border-slate-200/70"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px] shrink-0">
                                    {tr('matching_modal_exercise_word', 'تمرين')} {ex.exerciseNumber}
                                  </span>
                                  <span
                                    className="text-[11px] text-slate-700 font-semibold truncate"
                                    dir={currentLang === 'ar' ? 'rtl' : 'ltr'}
                                    title={translatedFormula}
                                  >
                                    {translatedFormula}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-lg font-extrabold text-[11px] shrink-0 ${
                                    resolvedPct >= 85
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : resolvedPct >= 70
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {resolvedPct}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : activeTab === 'catch' ? (
          <>
            {/* Live Sync Banner if syncing AR Catch (اجابات صيد) */}
            {isSyncingCatch && (
              <div className="mb-4 py-2 px-3 bg-sky-50/90 border border-sky-200 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-sky-900 animate-pulse">
                <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
                <span>{tr('stats_catch_syncing', 'جاري مزامنة درجات تحدي الصيد...')}</span>
              </div>
            )}

            {/* Catch KPI Cards */}
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-400 font-medium block mb-1">
                  {tr('stats_matching_subjects', 'المواضيع المسجلة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-slate-800">
                  {totalCatchSubjects}
                </span>
              </div>

              <div className="bg-sky-50/70 border border-sky-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-sky-700 font-medium block mb-1">
                  {tr('stats_matching_completed', 'التمارين المنجزة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-sky-800">
                  {totalCatchExercises}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-emerald-700 font-medium block mb-1">
                  {tr('stats_matching_avg', 'معدل الإتقان')}
                </span>
                <span className="text-2xl font-bold font-cairo text-emerald-800">
                  {avgCatchScore}%
                </span>
              </div>
            </div>

            {/* Catch History List */}
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-700">
                {tr('stats_catch_history_title', 'نتائج تمارين تحدي اصطياد الحروف حسب الموضوع:')}
              </h4>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
              {catchHistory.length === 0 ? (
                isSyncingCatch ? (
                  <div className="text-center py-12 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-sky-500 animate-spin" />
                    <span>{tr('stats_catch_syncing', 'جاري مزامنة درجات تحدي الصيد...')}</span>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    {tr('stats_catch_empty', 'لم تكمل أي تحدي في «تحدي الصيد (AR)» بعد. أتمم تحدياً لتظهر نتيجتك هنا!')}
                  </div>
                )
              ) : (
                catchHistory.map((subjItem) => {
                  const isDoneAll = subjItem.completionStatus?.includes('مكتمل');
                  return (
                    <div
                      key={subjItem.id || subjItem.lessonSubject}
                      className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                            <Target className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h5 className="font-extrabold text-slate-900 text-sm truncate">
                              {getTranslatedCatchSubject(subjItem.lessonSubject, currentLang, translations)}
                            </h5>
                            {subjItem.timestamp && (
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3" />
                                <span>{subjItem.timestamp}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {subjItem.completionStatus && (
                          <span
                            className={`px-2 py-1 rounded-xl text-[10px] font-bold flex items-center gap-1 shrink-0 border ${
                              isDoneAll
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-sky-50 text-sky-800 border-sky-200'
                            }`}
                          >
                            {isDoneAll && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                            <span>
                              {translateMatchingCompletionStatus(
                                subjItem.completionStatus,
                                currentLang,
                                translations
                              )}
                            </span>
                          </span>
                        )}
                      </div>

                      {subjItem.exercises && subjItem.exercises.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                          {subjItem.exercises.map((ex) => {
                            const resolvedPct = extractPercentageFromMatchingText(
                              ex.formulaString,
                              ex.percentage
                            );
                            const translatedFormula = translateMatchingFormulaString(
                              ex.formulaString,
                              currentLang,
                              translations
                            );
                            return (
                              <div
                                key={`${subjItem.lessonSubject}-catch-ex-${ex.exerciseNumber}`}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 bg-white rounded-xl border border-slate-200/70"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[11px] shrink-0">
                                    {tr('matching_modal_exercise_word', 'تمرين')} {ex.exerciseNumber}
                                  </span>
                                  <span
                                    className="text-[11px] text-slate-700 font-semibold truncate"
                                    dir={currentLang === 'ar' ? 'rtl' : 'ltr'}
                                    title={translatedFormula}
                                  >
                                    {translatedFormula}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-lg font-extrabold text-[11px] shrink-0 ${
                                    resolvedPct >= 85
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : resolvedPct >= 70
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {resolvedPct}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : activeTab === 'video' ? (
          /* TAB 5: INTERACTIVE VIDEO & TEACHER CORRECTIONS SUMMARY */
          <>
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-400 font-medium block mb-1">
                  {tr('stats_video_done', 'الدروس المنجزة')}
                </span>
                <span className="text-2xl font-bold font-cairo text-slate-800 tabular-nums">
                  {totalVideoDone}
                </span>
              </div>

              <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-indigo-700 font-medium block mb-1">
                  {tr('stats_video_graded', 'تم تصحيحها')}
                </span>
                <span className="text-2xl font-bold font-cairo text-indigo-800 tabular-nums">
                  {totalVideoGraded}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-emerald-700 font-medium block mb-1">
                  {tr('stats_video_quiz_avg', 'معدل أسئلة الفيديو')}
                </span>
                <span className="text-2xl font-bold font-cairo text-emerald-800 tabular-nums">
                  {avgVideoQuiz}%
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-700">
                {tr('stats_video_details_title', 'تفاصيل درجات الفيديو وتصحيح المعلم (الصورة والصوت):')}
              </h4>
              {onOpenVideoCorrection && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVideoCorrection();
                  }}
                  className="text-xs font-extrabold text-indigo-700 hover:underline cursor-pointer"
                >
                  {tr('stats_video_open_full_btn', 'فتح سجل التصحيحات الكامل')}
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
              {videoCorrectionRows.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  {tr('stats_video_empty', 'لا توجد دروس فيديو تفاعلي مكتملة أو مصحّحة حتى الآن.')}
                </div>
              ) : (
                videoCorrectionRows.map((row) => {
                  const c = row.correction;
                  const imgSt = c?.imageStatus || (c?.correctedImageUrl ? c?.status : undefined);
                  const imgScore = c?.imageScore ?? (c?.correctedImageUrl ? c?.score : undefined);
                  const audSt = c?.audioStatus || (c?.teacherAudioUrl ? c?.status : undefined);
                  const audScore = c?.audioScore ?? (c?.teacherAudioUrl ? c?.score : undefined);

                  return (
                    <div
                      key={row.title}
                      className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h5 className="font-extrabold text-slate-900 text-sm">{row.title}</h5>
                        {onOpenVideoCorrection && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenVideoCorrection(row.title);
                            }}
                            className="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {tr('stats_video_view_files_btn', 'عرض التصحيح والملفات')}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <div className="text-[10px] text-slate-400 font-bold">
                            {tr('stats_video_quiz_label', 'أسئلة الفيديو')}
                          </div>
                          <div className="font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
                            {row.quizScore !== undefined
                              ? `${row.quizScore}%`
                              : row.completed
                              ? tr('stats_video_completed_label', 'مكتمل')
                              : '—'}
                          </div>
                        </div>

                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <div className="text-[10px] text-emerald-700 font-bold">
                            {tr('stats_video_img_label', 'تصحيح الصورة')}
                          </div>
                          <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                            {imgScore !== undefined ? `${imgScore}/100` : '—'}{' '}
                            {imgSt && (
                              <span className="text-[10px] text-emerald-700">
                                ({imgSt === 'corrected'
                                  ? tr('stats_status_corrected', 'مصحّح')
                                  : imgSt === 'retry'
                                  ? tr('stats_status_retry', 'إعادة')
                                  : tr('stats_status_pending', 'انتظار')})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <div className="text-[10px] text-indigo-700 font-bold">
                            {tr('stats_video_audio_label', 'تصحيح الصوت')}
                          </div>
                          <div className="font-extrabold text-slate-900 tabular-nums mt-0.5">
                            {audScore !== undefined ? `${audScore}/100` : '—'}{' '}
                            {audSt && (
                              <span className="text-[10px] text-indigo-700">
                                ({audSt === 'corrected'
                                  ? tr('stats_status_corrected', 'مصحّح')
                                  : audSt === 'retry'
                                  ? tr('stats_status_retry', 'إعادة')
                                  : tr('stats_status_pending', 'انتظار')})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {(c?.imageNotes || c?.audioNotes || c?.notes) && (
                        <div className="text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200/80 line-clamp-2">
                          {c?.imageNotes || c?.audioNotes || c?.notes}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          /* TAB 6: LIVE BROADCAST ATTENDANCE & GRADES (Live-teach) */
          <>
            {isSyncingLiveBroadcast && (
              <div className="mb-4 py-2 px-3 bg-teal-50/90 border border-teal-200 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-teal-900 animate-pulse">
                <Loader2 className="w-4 h-4 text-teal-600 animate-spin shrink-0" />
                <span>{tr('stats_syncing_live_broadcast', 'جاري مزامنة حضور ودرجات البث المباشر...')}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-400 font-medium block mb-1">
                  {tr('stats_live_total_sessions', 'جلسات البث')}
                </span>
                <span className="text-2xl font-bold font-cairo text-slate-800 tabular-nums">
                  {totalLiveSessions}
                </span>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-emerald-700 font-medium block mb-1">
                  {tr('stats_live_present_count', 'مرات الحضور')}
                </span>
                <span className="text-2xl font-bold font-cairo text-emerald-800 tabular-nums">
                  {totalLivePresent}
                </span>
              </div>

              <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-teal-700 font-medium block mb-1">
                  {tr('stats_live_avg_score', 'متوسط الدرجات')}
                </span>
                <span className="text-2xl font-bold font-cairo text-teal-800 tabular-nums">
                  {avgLiveScore}%
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
              {studentLiveBroadcastRows.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  {tr('stats_live_empty', 'لا توجد جلسات بث مباشر مسجلة لك حتى الآن.')}
                </div>
              ) : (
                studentLiveBroadcastRows.map((rec, idx) => {
                  const isPresent = rec.status === 'حاضر';
                  const localizedProgram = getTranslatedLiveProgramOrClassroomName(
                    rec.programName,
                    'program',
                    currentLang,
                    translations,
                    courseSchedule?.programs,
                    courseSchedule?.classrooms,
                    rec.programId
                  );
                  const localizedClassroom = getTranslatedLiveProgramOrClassroomName(
                    rec.classroomName,
                    'classroom',
                    currentLang,
                    translations,
                    courseSchedule?.programs,
                    courseSchedule?.classrooms,
                    rec.classroomId
                  );
                  const localizedStatus = isPresent
                    ? tr('stats_live_status_present', 'حاضر')
                    : rec.status === 'غائب' || !rec.status
                    ? tr('stats_live_status_absent', 'غائب')
                    : getLiveBroadcastPhraseTranslation(rec.status, currentLang, translations);
                  const localizedFinalEval = getLiveBroadcastPhraseTranslation(
                    rec.finalEvaluation,
                    currentLang,
                    translations
                  );
                  const localizedQuizSummary = getLiveBroadcastPhraseTranslation(
                    rec.quizSummary,
                    currentLang,
                    translations
                  );
                  const localizedFinalResult = getLiveBroadcastPhraseTranslation(
                    rec.finalResultSummary,
                    currentLang,
                    translations
                  );
                  const localizedDirectQ = getLiveBroadcastPhraseTranslation(
                    rec.directQuestionsSummary,
                    currentLang,
                    translations
                  );
                  const localizedVideoQ = getLiveBroadcastPhraseTranslation(
                    rec.videoQuestionsSummary,
                    currentLang,
                    translations
                  );
                  const localizedAnswersDetails = getLiveBroadcastPhraseTranslation(
                    rec.answersDetails,
                    currentLang,
                    translations
                  );

                  return (
                    <div
                      key={rec.id || `${rec.sessionId}_${idx}`}
                      dir={currentLang === 'ar' ? 'rtl' : 'ltr'}
                      className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 truncate">
                            {[localizedProgram, localizedClassroom].filter(Boolean).join(' · ') ||
                              tr('stats_live_default_title', 'جلسة بث مباشر')}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {rec.dateStr || '—'}
                            {rec.joinedTimeStr ? ` • ${rec.joinedTimeStr}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                              isPresent
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {localizedStatus}
                          </span>
                          {rec.averageScore !== null && rec.averageScore !== undefined && (
                            <span className="px-2.5 py-1 rounded-xl bg-teal-600 text-white font-mono font-extrabold">
                              {rec.averageScore}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-400 block">
                            {tr('stats_live_solved_label', 'التمارين المحلولة')}
                          </span>
                          <span className="font-mono font-bold text-slate-800">
                            {rec.exercisesSolvedCount ?? 0}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-400 block">
                            {tr('stats_live_eval_label', 'التقييم النهائي')}
                          </span>
                          <span className="font-bold text-slate-800">
                            {localizedFinalEval || '—'}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-400 block">
                            {tr('stats_live_quiz_label', 'تحدي الكويز')}
                          </span>
                          <span className="font-bold text-slate-800 truncate block" title={localizedQuizSummary}>
                            {localizedQuizSummary || '—'}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-slate-400 block">
                            {tr('stats_live_result_label', 'الناتج النهائي')}
                          </span>
                          <span className="font-bold text-slate-800 truncate block" title={localizedFinalResult}>
                            {localizedFinalResult || '—'}
                          </span>
                        </div>
                      </div>

                      {(localizedDirectQ || localizedVideoQ || localizedAnswersDetails) && (
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[11px] text-slate-600 space-y-1">
                          {localizedDirectQ && (
                            <div>
                              <strong className="text-slate-700">
                                {tr('stats_live_direct_q_label', 'الأسئلة المباشرة')}:
                              </strong>{' '}
                              {localizedDirectQ}
                            </div>
                          )}
                          {localizedVideoQ && (
                            <div>
                              <strong className="text-slate-700">
                                {tr('stats_live_video_q_label', 'أسئلة الفيديو')}:
                              </strong>{' '}
                              {localizedVideoQ}
                            </div>
                          )}
                          {localizedAnswersDetails && (
                            <div className="whitespace-pre-wrap break-words leading-relaxed">
                              <strong className="text-slate-700">
                                {tr('stats_live_details_label', 'تفاصيل الدرجات')}:
                              </strong>{' '}
                              {localizedAnswersDetails}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        <div className="pt-3 mt-3 border-t border-slate-100 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
          >
            {tr('stats_close_btn', 'إغلاق')}
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// لوحة تحكم تقارير نهاية البرنامج والشهادات التفاعلية (PDF) في لوحة الإدارة
// =========================================================================

export interface PdfSettingsAdminPanelProps {
  settings?: PdfReportSettings;
  onUpdateSettings: (next: PdfReportSettings) => void;
  webhookUrl: string;
  courseSchedule?: CourseScheduleData;
  curriculum?: WordItem[];
  matchingSubjects?: MatchingLessonSubject[];
  dictationSubjects?: DictationLessonSubject[];
  writingTemplates?: DrawingTemplate[];
  catchSubjects?: CatchLessonSubject[];
  videoLessons?: VideoLesson[];
  liveBroadcastAttendance?: LiveBroadcastAttendanceRecord[];
  homeLogoUrl?: string;
  platformTitle?: string;
  translations?: TranslationItem[];
  quickCertificatesMode?: boolean;
}

type PdfAdminSubTab = 'access' | 'report' | 'certificate' | 'batch_email';

const RELEASE_MODE_OPTIONS: { value: PdfReleaseControlMode; label: string }[] = [
  { value: 'always_on', label: 'مفتوح دائماً للطلاب' },
  { value: 'always_off', label: 'مغلق حالياً عن الطلاب' },
  { value: 'after_date', label: 'يُفتح بدءاً من تاريخ محدد' },
  { value: 'on_completion', label: 'يُفتح عند إتمام 100% من خطة البرنامج' },
];

const PDF_SECTION_LABELS: { key: keyof PdfReportSectionsConfig; label: string }[] = [
  { key: 'overallSummary', label: 'الملخص العام والنجوم (من 10)' },
  { key: 'encouragement', label: 'رسالة التشجيع والتقدير' },
  { key: 'attendance', label: 'سجل حضور الحصص اليومية' },
  { key: 'scheduleProgress', label: 'التقدم حسب أيام الجدول الدراسي' },
  { key: 'pronunciation', label: 'نتائج تدريب النطق (answers 1)' },
  { key: 'matching', label: 'نتائج تمارين الوصل (answers 2)' },
  { key: 'dictation', label: 'نتائج تمرين الإملاء (answers 3)' },
  { key: 'writing', label: 'نتائج الخط والكتابة (answers 4)' },
  { key: 'catchAr', label: 'نتائج تحدي الصيد AR (اجابات صيد)' },
  { key: 'video', label: 'نتائج الفيديو التفاعلي والواجبات' },
  { key: 'liveBroadcast', label: 'حضور ودرجات البث المباشر (Live-teach)' },
];

const CERT_PLACEHOLDERS: { token: string; label: string }[] = [
  { token: '{{اسم_الطالب}}', label: 'اسم الطالب' },
  { token: '{{صورة_الاسم}}', label: 'صورة الاسم بالخط' },
  { token: '{{رقم_الطالب}}', label: 'رقم المشترك' },
  { token: '{{اسم_البرنامج}}', label: 'اسم البرنامج' },
  { token: '{{اسم_الفصل}}', label: 'اسم الفصل' },
  { token: '{{النسبة_العامة}}', label: 'النسبة العامة' },
  { token: '{{التقدير}}', label: 'التقدير' },
  { token: '{{تاريخ_الاصدار}}', label: 'تاريخ الإصدار' },
  { token: '{{ايام_الحضور}}', label: 'أيام الحضور' },
  { token: '{{عدد_الدروس_المكتملة}}', label: 'الدروس المكتملة' },
];

export const PdfSettingsAdminPanel: React.FC<PdfSettingsAdminPanelProps> = ({
  settings,
  onUpdateSettings,
  webhookUrl,
  courseSchedule,
  curriculum = [],
  matchingSubjects = [],
  dictationSubjects = [],
  writingTemplates = [],
  catchSubjects = [],
  videoLessons = [],
  liveBroadcastAttendance = [],
  homeLogoUrl,
  platformTitle,
  translations = [],
  quickCertificatesMode = false,
}) => {
  const [draft, setDraft] = useState<PdfReportSettings>(() =>
    normalizePdfReportSettings(settings || DEFAULT_PDF_REPORT_SETTINGS)
  );
  const [subTab, setSubTab] = useState<PdfAdminSubTab>(
    quickCertificatesMode ? 'batch_email' : 'access'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);

  // Translation & Multi-language Admin Controls
  const [reportDesignLang, setReportDesignLang] = useState<SupportedLang>('ar');
  const [customPageLangTabs, setCustomPageLangTabs] = useState<Record<string, SupportedLang>>({});
  const [showUiDictEditor, setShowUiDictEditor] = useState<boolean>(false);
  const [uiDictSearch, setUiDictSearch] = useState<string>('');
  const [translatingAdminKey, setTranslatingAdminKey] = useState<string | null>(null);
  const [certDesignerTab, setCertDesignerTab] = useState<SupportedLang | 'bilingual'>('ar');
  const [emailTplLangTab, setEmailTplLangTab] = useState<SupportedLang>('ar');

  const [exportLangMode, setExportLangMode] = useState<PdfLanguageMode>(
    () => draft.emailConfig?.defaultExportLangMode || 'auto'
  );
  const [certExportMode, setCertExportMode] = useState<PdfCertificateExportMode>(
    () => draft.emailConfig?.defaultCertExportMode || 'single'
  );
  const [certDualSecondLang, setCertDualSecondLang] = useState<'th' | 'en'>(
    () => draft.emailConfig?.defaultCertDualLang || 'th'
  );

  const [registrants, setRegistrants] = useState<StudentRegistrant[]>([]);
  const [submissionEmailMap, setSubmissionEmailMap] = useState<Record<string, string>>({});
  const [selectedStudentId, setSelectedStudentId] = useState<string>('__sample__');
  const [quickEmailTo, setQuickEmailTo] = useState<string>('');
  const [isSendingQuickEmail, setIsSendingQuickEmail] = useState<'report' | 'certificate' | null>(null);

  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    html: string;
    orientation: 'portrait' | 'landscape';
  } | null>(null);

  const [overrideStudentIdInput, setOverrideStudentIdInput] = useState('');
  const [overrideStudentAction, setOverrideStudentAction] = useState<'allow' | 'deny'>('allow');

  // Certificate scope ('__default__' | 'program:${id}' | 'classroom:${id}') & positioning state
  const [certScopeKey, setCertScopeKey] = useState<string>('__default__');
  const [selectedCanvasTarget, setSelectedCanvasTarget] = useState<string>('photo'); // 'photo' | 'sig:...' | 'stamp:...'
  const [photoMoveStep, setPhotoMoveStep] = useState<number>(2);
  const [isSavingStudentMedia, setIsSavingStudentMedia] = useState(false);
  const [uploadingCertField, setUploadingCertField] = useState<'photo' | 'hw' | null>(null);
  const [uploadingReportAssetKey, setUploadingReportAssetKey] = useState<string | null>(null);
  const certCanvasRef = useRef<HTMLDivElement | null>(null);
  const draggingTargetRef = useRef<string | null>(null);

  // Batch & Email classroom export state
  const [batchProgramFilter, setBatchProgramFilter] = useState<string>('__ALL__');
  const [batchClassroomFilter, setBatchClassroomFilter] = useState<string>('__ALL__');
  const [batchSearch, setBatchSearch] = useState<string>('');
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchEmailOverrides, setBatchEmailOverrides] = useState<Record<string, string>>({});
  const [savingEmailStudentId, setSavingEmailStudentId] = useState<string | null>(null);
  const [batchEmailDocMode, setBatchEmailDocMode] = useState<'certificate' | 'report' | 'both'>('certificate');
  const [batchBusy, setBatchBusy] = useState<'pdf' | 'zip' | 'email' | 'telegram' | null>(null);
  const [batchProgressText, setBatchProgressText] = useState<string>('');
  const [skipAlreadyDispatched, setSkipAlreadyDispatched] = useState<boolean>(true);
  const [rowBusyAction, setRowBusyAction] = useState<string | null>(null);
  const [telegramUsers, setTelegramUsers] = useState<TelegramStudentLink[]>([]);
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig | null>(null);

  const STORAGE_KEY_DISPATCH_LOG = 'faseeh_pdf_dispatch_log_v1';
  type DispatchChannelStatus = {
    status: 'done' | 'error';
    at: string;
    detail?: string;
  };
  type StudentDispatchLogEntry = {
    pdf?: DispatchChannelStatus;
    email?: DispatchChannelStatus;
    telegram?: DispatchChannelStatus;
  };
  const [dispatchLog, setDispatchLog] = useState<Record<string, StudentDispatchLogEntry>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_DISPATCH_LOG);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });

  const recordDispatchStatus = (
    studentId: string,
    channel: 'pdf' | 'email' | 'telegram',
    status: 'done' | 'error',
    detail?: string
  ) => {
    const cleanSid = String(studentId || '').trim();
    if (!cleanSid) return;
    const at = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    setDispatchLog((prev) => {
      const next: Record<string, StudentDispatchLogEntry> = {
        ...prev,
        [cleanSid]: {
          ...(prev[cleanSid] || {}),
          [channel]: { status, at, detail },
        },
      };
      try {
        localStorage.setItem(STORAGE_KEY_DISPATCH_LOG, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const clearDispatchLog = () => {
    setDispatchLog({});
    try {
      localStorage.removeItem(STORAGE_KEY_DISPATCH_LOG);
    } catch {}
  };

  const [batchResults, setBatchResults] = useState<
    Array<{
      studentId: string;
      name: string;
      email: string;
      ok: boolean;
      detail: string;
      telegramNote?: string;
    }>
  >([]);

  useEffect(() => {
    if (settings) {
      const norm = normalizePdfReportSettings(settings);
      setDraft(norm);
      if (norm.emailConfig?.defaultExportLangMode) {
        setExportLangMode(norm.emailConfig.defaultExportLangMode);
      }
      if (norm.emailConfig?.defaultCertExportMode) {
        setCertExportMode(norm.emailConfig.defaultCertExportMode);
      }
      if (norm.emailConfig?.defaultCertDualLang) {
        setCertDualSecondLang(norm.emailConfig.defaultCertDualLang);
      }
    }
  }, [settings]);

  useEffect(() => {
    if (!webhookUrl) return;
    fetchIDRegistrants(webhookUrl)
      .then((list) => {
        if (Array.isArray(list)) setRegistrants(list);
      })
      .catch(() => {});
    fetchRegistrationSubmissionsFromSheets(webhookUrl)
      .then((res) => {
        if (res?.submissions && Array.isArray(res.submissions)) {
          const map: Record<string, string> = {};
          for (const sub of res.submissions) {
            const rid = String(sub.registrationId || '').trim();
            const em = String(sub.email || '').trim();
            if (rid && em && !map[rid]) map[rid] = em;
          }
          setSubmissionEmailMap(map);
        }
      })
      .catch(() => {});
    fetchTelegramUsers(webhookUrl)
      .then((users) => {
        if (Array.isArray(users)) setTelegramUsers(users);
      })
      .catch(() => {});
    fetchTelegramConfig(webhookUrl)
      .then((cfg) => {
        if (cfg) setTelegramConfig(cfg);
      })
      .catch(() => {});
  }, [webhookUrl]);

  const normalizedSchedule = normalizeCourseScheduleData(
    courseSchedule || createEmptyCourseSchedule()
  );
  const programs = normalizedSchedule.programs || [];
  const classrooms = normalizedSchedule.classrooms || [];

  const getEffectiveEmail = (reg?: StudentRegistrant | null): string => {
    if (!reg) return '';
    if (batchEmailOverrides[reg.id] !== undefined) return batchEmailOverrides[reg.id].trim();
    return String(reg.email || submissionEmailMap[reg.id] || '').trim();
  };

  useEffect(() => {
    if (selectedStudentId === '__sample__') {
      setQuickEmailTo('');
      return;
    }
    const reg = registrants.find((r) => r.id === selectedStudentId);
    setQuickEmailTo(String(reg?.email || submissionEmailMap[selectedStudentId] || '').trim());
  }, [selectedStudentId, registrants, submissionEmailMap]);

  const updateDraft = (updater: (prev: PdfReportSettings) => PdfReportSettings) => {
    setDraft((prev) => {
      const next = updater(prev);
      onUpdateSettings(next);
      return next;
    });
  };

  const handleSetExportLangMode = (mode: PdfLanguageMode) => {
    setExportLangMode(mode);
    updateDraft((p) => ({
      ...p,
      emailConfig: {
        ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
        defaultExportLangMode: mode,
      },
    }));
  };

  const handleSetCertExportMode = (mode: PdfCertificateExportMode) => {
    setCertExportMode(mode);
    updateDraft((p) => ({
      ...p,
      emailConfig: {
        ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
        defaultCertExportMode: mode,
      },
    }));
  };

  const handleSetCertDualSecondLang = (lang: 'th' | 'en') => {
    setCertDualSecondLang(lang);
    updateDraft((p) => ({
      ...p,
      emailConfig: {
        ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
        defaultCertDualLang: lang,
      },
    }));
  };

  const resolveEmailTemplateForLang = (
    emailCfg: NonNullable<PdfReportSettings['emailConfig']>,
    docMode: 'certificate' | 'report' | 'both',
    lang: SupportedLang
  ): { subject: string; body: string } => {
    const defCfg = DEFAULT_PDF_REPORT_SETTINGS.emailConfig!;
    if (docMode === 'both') {
      if (lang === 'th') {
        return {
          subject: (emailCfg.bothSubjectTh || '').trim() || defCfg.bothSubjectTh || emailCfg.bothSubject || defCfg.bothSubject!,
          body: (emailCfg.bothBodyTh || '').trim() || defCfg.bothBodyTh || emailCfg.bothBody || defCfg.bothBody!,
        };
      }
      if (lang === 'en') {
        return {
          subject: (emailCfg.bothSubjectEn || '').trim() || defCfg.bothSubjectEn || emailCfg.bothSubject || defCfg.bothSubject!,
          body: (emailCfg.bothBodyEn || '').trim() || defCfg.bothBodyEn || emailCfg.bothBody || defCfg.bothBody!,
        };
      }
      return {
        subject: emailCfg.bothSubject || defCfg.bothSubject!,
        body: emailCfg.bothBody || defCfg.bothBody!,
      };
    }
    if (docMode === 'report') {
      if (lang === 'th') {
        return {
          subject: (emailCfg.reportSubjectTh || '').trim() || defCfg.reportSubjectTh || emailCfg.reportSubject,
          body: (emailCfg.reportBodyTh || '').trim() || defCfg.reportBodyTh || emailCfg.reportBody,
        };
      }
      if (lang === 'en') {
        return {
          subject: (emailCfg.reportSubjectEn || '').trim() || defCfg.reportSubjectEn || emailCfg.reportSubject,
          body: (emailCfg.reportBodyEn || '').trim() || defCfg.reportBodyEn || emailCfg.reportBody,
        };
      }
      return {
        subject: emailCfg.reportSubject,
        body: emailCfg.reportBody,
      };
    }
    // certificate
    if (lang === 'th') {
      return {
        subject: (emailCfg.certSubjectTh || '').trim() || defCfg.certSubjectTh || emailCfg.certSubject,
        body: (emailCfg.certBodyTh || '').trim() || defCfg.certBodyTh || emailCfg.certBody,
      };
    }
    if (lang === 'en') {
      return {
        subject: (emailCfg.certSubjectEn || '').trim() || defCfg.certSubjectEn || emailCfg.certSubject,
        body: (emailCfg.certBodyEn || '').trim() || defCfg.certBodyEn || emailCfg.certBody,
      };
    }
    return {
      subject: emailCfg.certSubject,
      body: emailCfg.certBody,
    };
  };

  const resolveLocalizedDocTypeLabel = (
    docMode: 'certificate' | 'report' | 'both',
    lang: SupportedLang
  ): string => {
    if (lang === 'th') {
      if (docMode === 'both') return 'รายงานผลการประเมินฉบับสมบูรณ์และประกาศนียบัตร';
      if (docMode === 'report') return 'รายงานผลการประเมินฉบับสมบูรณ์';
      return 'ประกาศนียบัตรจบหลักสูตร';
    }
    if (lang === 'en') {
      if (docMode === 'both') return 'Comprehensive Performance Report & Completion Certificate';
      if (docMode === 'report') return 'Comprehensive Performance Report';
      return 'Program Completion Certificate';
    }
    if (docMode === 'both') return 'تقرير الأداء الشامل وشهادة الإتمام';
    if (docMode === 'report') return 'تقرير الأداء الشامل';
    return 'شهادة إتمام البرنامج';
  };

  // Resolve currently inspected certificate configuration inside مصمم الشهادات
  const resolveScopeDisplayCert = (
    settingsObj: PdfReportSettings,
    scopeKey: string
  ): {
    cert: PdfCertificateConfig;
    isCustomized: boolean;
    scopeLabel: string;
    programIdForScope?: string;
    classroomIdForScope?: string;
  } => {
    const overrides = settingsObj.certificateOverrides || {};
    if (scopeKey === '__default__') {
      return {
        cert: settingsObj.certificate,
        isCustomized: true,
        scopeLabel: 'التصميم العام الافتراضي (لجميع البرامج والفصول)',
      };
    }
    if (scopeKey.startsWith('program:')) {
      const pid = scopeKey.slice('program:'.length);
      const prog = programs.find((p) => p.id === pid);
      const custom = overrides[scopeKey];
      return {
        cert: custom || settingsObj.certificate,
        isCustomized: Boolean(custom),
        scopeLabel: `برنامج: ${prog?.name || pid}`,
        programIdForScope: pid,
      };
    }
    if (scopeKey.startsWith('classroom:')) {
      const cid = scopeKey.slice('classroom:'.length);
      const cls = classrooms.find((c) => c.id === cid);
      const prog = cls ? programs.find((p) => p.id === cls.programId) : undefined;
      const custom = overrides[scopeKey];
      const inherited =
        custom ||
        (cls?.programId ? overrides[`program:${cls.programId}`] : undefined) ||
        settingsObj.certificate;
      return {
        cert: inherited,
        isCustomized: Boolean(custom),
        scopeLabel: `فصل: ${prog?.name ? `${prog.name} ← ` : ''}${cls?.name || cid}`,
        programIdForScope: cls?.programId,
        classroomIdForScope: cid,
      };
    }
    return {
      cert: settingsObj.certificate,
      isCustomized: true,
      scopeLabel: 'التصميم العام الافتراضي',
    };
  };

  const activeScopeMeta = resolveScopeDisplayCert(draft, certScopeKey);
  const activeCert = activeScopeMeta.cert;

  const updateActiveCert = (updater: (prevCert: PdfCertificateConfig) => PdfCertificateConfig) => {
    updateDraft((p) => {
      if (certScopeKey === '__default__') {
        return { ...p, certificate: updater(p.certificate) };
      }
      const { cert: seedCert } = resolveScopeDisplayCert(p, certScopeKey);
      const nextOverrides = { ...(p.certificateOverrides || {}) };
      nextOverrides[certScopeKey] = normalizeCertificateConfig(updater(seedCert));
      return { ...p, certificateOverrides: nextOverrides };
    });
  };

  const handleUploadReportImage = async (
    assetKey: string,
    file: File,
    filePrefix: string,
    onSuccessUrl: (url: string) => void
  ) => {
    if (!webhookUrl) {
      setStatusMsg({
        type: 'warn',
        text: 'يرجى ربط رابط Google Apps Script أولاً للتمكن من رفع الصور إلى Google Drive.',
      });
      return;
    }
    setUploadingReportAssetKey(assetKey);
    setStatusMsg(null);
    try {
      const prepared = await prepareCertImageForDriveUpload(file);
      const cleanName = `${filePrefix}_${Date.now()}`;
      const res = await uploadPortalFileToDrive(
        webhookUrl,
        prepared.base64Data,
        cleanName,
        prepared.mimeType,
        STUDENT_AUDIO_DRIVE_FOLDER_ID,
        { subFolderName: 'تصاميم_تقارير_PDF', keepExactName: false }
      );
      if (res.success && res.url) {
        onSuccessUrl(res.url);
        setStatusMsg({
          type: 'success',
          text: 'تم رفع الصورة إلى Google Drive وربطها بالتقرير! اضغط «حفظ ومزامنة للشيت» لتثبيت الإعدادات.',
        });
      } else {
        setStatusMsg({
          type: 'error',
          text: res.error || 'تعذر رفع الصورة إلى Google Drive.',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء رفع الصورة.',
      });
    } finally {
      setUploadingReportAssetKey(null);
    }
  };

  const handleAddCustomReportPage = (
    position: 'before' | 'after',
    pageType: 'text_and_image' | 'image_only' | 'certificate' = 'text_and_image'
  ) => {
    const isBefore = position === 'before';
    const newPage: PdfCustomReportPage = {
      id: `cpage_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      position,
      enabled: true,
      pageType,
      title:
        pageType === 'image_only'
          ? ''
          : pageType === 'certificate'
          ? 'شهادة إتمام البرنامج — {{اسم_الطالب}}'
          : isBefore
          ? 'مقدمة تقرير الأداء — {{اسم_البرنامج}}'
          : 'كلمة ختامية وتوجيهات — {{اسم_الطالب}}',
      bodyText:
        pageType !== 'text_and_image'
          ? ''
          : isBefore
          ? 'بسم الله الرحمن الرحيم\nيسعدنا أن نقدم لكم تقرير الأداء الشامل للطالب/ة ({{اسم_الطالب}}) في برنامج «{{اسم_البرنامج}}» ({{اسم_الفصل}}).\nتاريخ الإصدار: {{تاريخ_الاصدار}}'
          : 'نشكر للطالب/ة ({{اسم_الطالب}}) التزامه وجهده المميز خلال فترة التدريب، ونسأل الله له دوام التوفيق والنجاح.\nالنسبة العامة: {{النسبة_العامة}} — التقدير: {{التقدير}}.',
      imageUrl: '',
      backgroundUrl: '',
      imageLayout: pageType === 'image_only' ? 'full' : 'top',
      imageFit: 'contain',
      titleColor: '#065f46',
      textColor: '#1e293b',
      textAlign: 'center',
      fontFamily: 'Cairo',
    };
    updateDraft((p) => ({
      ...p,
      customPages: [...(p.customPages || []), newPage],
    }));
  };

  const handleUpdateCustomReportPage = (
    pageId: string,
    patch: Partial<PdfCustomReportPage>
  ) => {
    updateDraft((p) => ({
      ...p,
      customPages: (p.customPages || []).map((pg) =>
        pg.id === pageId ? { ...pg, ...patch } : pg
      ),
    }));
  };

  const handleRemoveCustomReportPage = (pageId: string) => {
    updateDraft((p) => ({
      ...p,
      customPages: (p.customPages || []).filter((pg) => pg.id !== pageId),
    }));
  };

  const handleMoveCustomReportPage = (pageId: string, direction: -1 | 1) => {
    updateDraft((p) => {
      const list = [...(p.customPages || [])];
      const idx = list.findIndex((pg) => pg.id === pageId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return p;
      const [item] = list.splice(idx, 1);
      list.splice(targetIdx, 0, item);
      return { ...p, customPages: list };
    });
  };

  const handleSaveToSheets = async () => {
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const normalized = normalizePdfReportSettings(draft);
      onUpdateSettings(normalized);
      const res = await savePdfSettingsToSheets(webhookUrl, normalized);
      setStatusMsg({
        type: res.cloudSaved ? 'success' : res.needsScriptUpdate ? 'warn' : 'error',
        text: res.message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePullFromSheets = async () => {
    if (!webhookUrl) return;
    setIsPulling(true);
    setStatusMsg(null);
    try {
      const res = await fetchPdfSettingsFromSheets(webhookUrl);
      if (!res.scriptSupported) {
        setStatusMsg({
          type: 'warn',
          text: 'كود Google Apps Script المنشور قديم ولا يدعم إعدادات_PDF بعد. انسخ الكود المحدث وانشر إصداراً جديداً.',
        });
      } else if (res.settings) {
        setDraft(res.settings);
        onUpdateSettings(res.settings);
        setStatusMsg({
          type: 'success',
          text: 'تم جلب إعدادات تقارير PDF والشهادات من Google Sheets بنجاح!',
        });
      } else {
        setStatusMsg({
          type: 'warn',
          text: 'لا توجد إعدادات محفوظة في ورقة إعدادات_PDF بعد — اضغط حفظ لرفع الإعدادات الحالية.',
        });
      }
    } finally {
      setIsPulling(false);
    }
  };

  const handleResetDefaults = () => {
    const def = normalizePdfReportSettings(DEFAULT_PDF_REPORT_SETTINGS);
    setDraft(def);
    onUpdateSettings(def);
    setStatusMsg({
      type: 'warn',
      text: 'تمت استعادة الإعدادات الافتراضية محلياً. اضغط «حفظ ومزامنة» لتثبيتها في الشيت.',
    });
  };

  const loadStudentSummaryForAdmin = async (
    targetReg: StudentRegistrant | null,
    langOverride?: SupportedLang
  ) => {
    const effectiveLang =
      langOverride || resolveStudentEffectiveLang(targetReg?.preferredLang, exportLangMode);
    let studentObj: {
      id: string;
      name: string;
      programId?: string;
      classroomId?: string;
      photoUrl?: string;
      handwrittenNameUrl?: string;
      preferredLang?: SupportedLang;
    } = {
      id: '1001',
      name: 'أحمد بن سالم النموذجي',
      programId: activeScopeMeta.programIdForScope || programs[0]?.id,
      classroomId: activeScopeMeta.classroomIdForScope,
      photoUrl: activeCert.samplePhotoUrl || draft.certificate.samplePhotoUrl || '',
      handwrittenNameUrl:
        activeCert.sampleHandwrittenNameUrl || draft.certificate.sampleHandwrittenNameUrl || '',
      preferredLang: effectiveLang,
    };
    let stuPron: PracticeHistoryItem[] = [
      {
        id: 'p1',
        wordId: 'w1',
        word: 'مَدْرَسَةٌ',
        score: 94,
        grade: 'ممتاز',
        timestamp: Date.now(),
        spokenText: 'مَدْرَسَةٌ',
      },
      {
        id: 'p2',
        wordId: 'w2',
        word: 'قَلَمٌ',
        score: 88,
        grade: 'جيد جداً',
        timestamp: Date.now(),
        spokenText: 'قَلَمٌ',
      },
    ];
    let stuMatch: MatchingHistoryItem[] = [
      {
        id: 'm1',
        timestamp: '2026/01/10',
        studentId: '1001',
        studentName: studentObj.name,
        lessonSubject: matchingSubjects[0]?.subjectName || 'الدرس الأول',
        completionStatus: 'مكتمل (92%)',
        exercises: [{ exerciseNumber: 1, formulaString: '(5 - 5 صحيح - 0 خطأ = 100%)', percentage: 100 }],
      },
    ];
    let stuDict: DictationHistoryItem[] = [];
    let stuWrite: any[] = [];
    let stuCatch: CatchHistoryItem[] = [];
    let stuVideo: Record<string, any> = {};
    let stuAtt: any[] = [
      {
        date: new Date().toISOString().slice(0, 10),
        time: '09:00',
        studentId: '1001',
        studentName: studentObj.name,
        sessionTitle: 'الحصة التأسيسية الأولى',
      },
    ];

    let stuLiveBroadcast: LiveBroadcastAttendanceRecord[] = [
      {
        sessionId: 'sample-live-1',
        dateStr: new Date().toISOString().slice(0, 10),
        rosterSource: 'النظام',
        programName: normalizedSchedule.programs?.[0]?.name || 'البرنامج التأسيسي',
        classroomName: normalizedSchedule.classrooms?.[0]?.name || 'الفصل الأول',
        studentId: '1001',
        studentName: studentObj.name,
        status: 'حاضر',
        joinedTimeStr: '09:05:00',
        exercisesSolvedCount: 4,
        averageScore: 92,
        finalEvaluation: 'ممتاز',
        answersDetails: '',
        telegramStatus: 'تم الإرسال',
        directQuestionsSummary: '2/2',
        videoQuestionsSummary: '1/1',
        quizSummary: '1/1',
        finalResultSummary: 'مشارك متميز',
      },
    ];

    if (targetReg) {
      studentObj = {
        id: targetReg.id,
        name: targetReg.name,
        programId: targetReg.programId,
        classroomId: targetReg.classroomId,
        photoUrl: targetReg.photoUrl,
        handwrittenNameUrl: targetReg.handwrittenNameUrl,
        preferredLang: effectiveLang,
      };
      if (webhookUrl) {
        const [sh, mh, dh, wh, ch, vp, att, lb] = await Promise.all([
          fetchStudentSubmissionsFromSheet(webhookUrl, targetReg.id, targetReg.name).catch(() => []),
          fetchStudentMatchingHistory(webhookUrl, targetReg.id, targetReg.name).catch(() => []),
          fetchStudentDictationHistory(webhookUrl, targetReg.id, targetReg.name).catch(() => []),
          fetchStudentWritingHistory(webhookUrl, targetReg.id, targetReg.name).catch(() => []),
          fetchStudentCatchHistory(webhookUrl, targetReg.id, targetReg.name).catch(() => []),
          fetchStudentVideoProgress(webhookUrl, targetReg.id, targetReg.name).catch(() => ({})),
          fetchAttendanceRecordsFromSheets(webhookUrl, { studentId: targetReg.id }).catch(() => ({
            records: [],
          })),
          fetchLiveBroadcastAttendanceFromSpokeSheets(webhookUrl, {
            studentId: targetReg.id,
            studentName: targetReg.name,
          }).catch(() => ({ records: [] })),
        ]);
        stuPron = sh || [];
        stuMatch = mh || [];
        stuDict = dh || [];
        stuWrite = wh || [];
        stuCatch = ch || [];
        stuVideo = vp || {};
        stuAtt = att?.records || [];
        stuLiveBroadcast =
          lb?.records && lb.records.length > 0
            ? lb.records
            : filterLiveBroadcastForStudent(liveBroadcastAttendance, targetReg);
      } else {
        stuPron = [];
        stuMatch = [];
        stuAtt = [];
        stuLiveBroadcast = filterLiveBroadcastForStudent(liveBroadcastAttendance, targetReg);
      }
    }

    return buildStudentFullReportSummary({
      student: studentObj,
      schedule: normalizedSchedule,
      attendanceRecords: stuAtt,
      curriculum,
      studentHistory: stuPron,
      matchingSubjects,
      matchingHistory: stuMatch,
      dictationSubjects,
      dictationHistory: stuDict,
      writingTemplates,
      writingHistory: stuWrite,
      catchSubjects,
      catchHistory: stuCatch,
      videoLessons,
      videoProgressMap: stuVideo,
      liveBroadcastAttendance: stuLiveBroadcast,
      lang: effectiveLang,
      pdfSettings: draft,
      translations,
    });
  };

  const handleOpenPreview = async (kind: 'report' | 'certificate') => {
    setIsPreviewLoading(true);
    try {
      const targetReg =
        selectedStudentId !== '__sample__'
          ? registrants.find((r) => r.id === selectedStudentId) || null
          : null;
      const previewLang: SupportedLang =
        exportLangMode !== 'auto'
          ? exportLangMode
          : subTab === 'report'
          ? reportDesignLang !== 'ar' || !targetReg
            ? reportDesignLang
            : resolveStudentEffectiveLang(targetReg?.preferredLang, 'auto')
          : subTab === 'certificate'
          ? certDesignerTab === 'bilingual'
            ? 'ar'
            : certDesignerTab !== 'ar' || !targetReg
            ? certDesignerTab
            : resolveStudentEffectiveLang(targetReg?.preferredLang, 'auto')
          : resolveStudentEffectiveLang(targetReg?.preferredLang, exportLangMode);
      const effectiveCertMode: PdfCertificateExportMode =
        subTab === 'certificate' && certDesignerTab === 'bilingual'
          ? 'bilingual_one_page'
          : certExportMode;

      const summary = await loadStudentSummaryForAdmin(targetReg, previewLang);

      if (kind === 'report') {
        setPreviewDoc({
          title: `معاينة التقرير الشامل - ${summary.studentName}`,
          orientation: 'portrait',
          html: buildFullReportHtml({
            summary,
            pdfSettings: draft,
            platformTitle,
            homeLogoUrl,
            lang: previewLang,
            certExportMode: effectiveCertMode,
            bilingualLang: certDualSecondLang,
          }),
        });
      } else {
        const effectiveCert =
          subTab === 'certificate'
            ? activeCert
            : resolveCertificateConfigForStudent(
                draft,
                summary.programId,
                summary.classroomId
              );
        setPreviewDoc({
          title: `معاينة الشهادة - ${summary.studentName}`,
          orientation: effectiveCert.orientation,
          html: buildCertificateHtml({
            summary,
            pdfSettings: draft,
            platformTitle,
            homeLogoUrl,
            certConfigOverride: subTab === 'certificate' ? activeCert : undefined,
            lang: previewLang,
            certExportMode: effectiveCertMode,
            dualSecondLang: certDualSecondLang,
          }),
        });
      }
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleQuickSendEmail = async (kind: 'report' | 'certificate') => {
    const cleanEmail = quickEmailTo.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setStatusMsg({
        type: 'warn',
        text: 'يرجى إدخال بريد إلكتروني صالح أولاً قبل الإرسال.',
      });
      return;
    }
    setIsSendingQuickEmail(kind);
    setStatusMsg(null);
    try {
      const targetReg =
        selectedStudentId !== '__sample__'
          ? registrants.find((r) => r.id === selectedStudentId) || null
          : null;
      const effLang = resolveStudentEffectiveLang(targetReg?.preferredLang, exportLangMode);
      const summary = await loadStudentSummaryForAdmin(targetReg, effLang);
      const emailCfg =
        draft.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!;

      const pdfAttachments =
        kind === 'report'
          ? [
              {
                pdfHtml: buildFullReportHtml({
                  summary,
                  pdfSettings: draft,
                  platformTitle,
                  homeLogoUrl,
                  lang: effLang,
                  certExportMode,
                  bilingualLang: certDualSecondLang,
                }),
                fileName: `${resolveReportUiLabel(draft, 'report_title_prefix', effLang)}_${summary.studentName}_${summary.studentId}`,
                docKind: 'report' as const,
                docLang: effLang,
              },
            ]
          : buildCertificatePdfItemsForStudent({
              summary,
              pdfSettings: draft,
              platformTitle,
              homeLogoUrl,
              certConfigOverride: subTab === 'certificate' ? activeCert : undefined,
              lang: effLang,
              certExportMode,
              dualSecondLang: certDualSecondLang,
            }).map((item) => ({
              pdfHtml: item.pdfHtml,
              fileName: item.fileName,
              docKind: 'certificate' as const,
              docLang: item.lang,
            }));

      const tpl = resolveEmailTemplateForLang(emailCfg, kind, effLang);
      const subject = interpolateCertificatePlaceholders(tpl.subject, summary);
      const bodyText = interpolateCertificatePlaceholders(tpl.body, summary);
      const docTypeLabel = resolveLocalizedDocTypeLabel(kind, effLang);
      const rawTgTpl =
        effLang === 'th'
          ? emailCfg.telegramMessageTemplateTh ||
            DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplateTh!
          : effLang === 'en'
          ? emailCfg.telegramMessageTemplateEn ||
            DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplateEn!
          : emailCfg.telegramMessageTemplate ||
            DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplate!;
      const tgText = emailCfg.sendTelegramNotification
        ? interpolateCertificatePlaceholders(rawTgTpl, summary).replace(
            /\{\{نوع_المستند\}\}/g,
            docTypeLabel
          )
        : '';

      const res = await sendPdfDocumentEmailToStudent(webhookUrl, {
        toEmail: cleanEmail,
        subject,
        bodyText,
        pdfAttachments,
        attachPdf: emailCfg.attachPdf !== false,
        academyName: platformTitle || 'المنصة التعليمية',
        sendTelegram: Boolean(emailCfg.sendTelegramNotification && targetReg),
        telegramText: tgText,
        useBotTemplate: emailCfg.useTelegramBotTemplate !== false,
        tgVars: {
          studentName: summary.studentName,
          studentId: summary.studentId,
          docType: docTypeLabel,
          programName: summary.programName,
          classroomName: summary.classroomName || 'الأساسي',
          overallPct: `${summary.overallPct}%`,
          grade: summary.gradeLabelAr,
          issuedDate: summary.issuedDateFormatted,
        },
        attachPdfInTelegram: Boolean(emailCfg.attachPdfInTelegram),
        studentId: summary.studentId,
        studentName: summary.studentName,
        docLang: effLang,
      });

      setStatusMsg({
        type: res.success ? 'success' : res.needsScriptUpdate ? 'warn' : 'error',
        text: res.success
          ? `تم إرسال ${kind === 'report' ? 'تقرير التقييم الشامل' : 'شهادة إتمام البرنامج'} (${effLang.toUpperCase()}) إلى (${cleanEmail}) ${res.pdfAttached ? `مع ${res.pdfAttachedCount || 1} مرفق PDF` : ''}! ${
              typeof res.remainingQuota === 'number'
                ? `(المتبقي من حصة الإرسال اليومية: ${res.remainingQuota})`
                : ''
            }`
          : res.error || 'تعذر إرسال البريد الإلكتروني.',
      });
    } finally {
      setIsSendingQuickEmail(null);
    }
  };

  const appendCertToken = (token: string) => {
    updateActiveCert((prevCert) => {
      if (certDesignerTab === 'bilingual') {
        return {
          ...prevCert,
          bilingualSecondBodyText: prevCert.bilingualSecondBodyText
            ? `${prevCert.bilingualSecondBodyText} ${token}`
            : token,
        };
      }
      if (certDesignerTab === 'th') {
        const cur = prevCert.bodyTextTh || '';
        return { ...prevCert, bodyTextTh: cur ? `${cur} ${token}` : token };
      }
      if (certDesignerTab === 'en') {
        const cur = prevCert.bodyTextEn || '';
        return { ...prevCert, bodyTextEn: cur ? `${cur} ${token}` : token };
      }
      return {
        ...prevCert,
        bodyText: prevCert.bodyText ? `${prevCert.bodyText} ${token}` : token,
      };
    });
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Top Toolbar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                نظام تقارير نهاية البرنامج والشهادات التفاعلية (PDF)
              </h2>
              <p className="text-xs text-slate-500">
                تحكم كامل في تصميم التقرير والشهادات (عام أو مخصص لكل برنامج/فصل)، التصدير الجماعي وإرسال PDF بالإيميل
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveToSheets}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isSaving ? 'جاري الحفظ...' : 'حفظ ومزامنة للشيت'}</span>
            </button>
            <button
              type="button"
              onClick={handlePullFromSheets}
              disabled={isPulling || !webhookUrl}
              className="px-3.5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-800 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPulling ? 'animate-spin' : ''}`} />
              <span>جلب من الشيت</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>افتراضي</span>
            </button>
          </div>
        </div>

        {/* Live Student Picker + Admin Export Language/Cert Mode + Preview + Quick Email */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <span className="text-xs font-extrabold text-slate-700 shrink-0">
                معاينة وتصدير لطالب:
              </span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 min-w-[200px] flex-1 sm:flex-initial"
              >
                <option value="__sample__">طالب تجريبي (بيانات نموذجية للمعاينة)</option>
                {registrants.map((reg) => {
                  const sLang = normalizeStudentLang(reg.preferredLang);
                  return (
                    <option key={reg.id} value={reg.id}>
                      {reg.name} (#{reg.id}) [{sLang === 'th' ? 'ไทย' : sLang === 'en' ? 'EN' : 'عربي'}]
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenPreview('report')}
                disabled={isPreviewLoading}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                {isPreviewLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                <span>معاينة التقرير (PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenPreview('certificate')}
                disabled={isPreviewLoading}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                {isPreviewLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                <span>معاينة الشهادة (PDF)</span>
              </button>
            </div>
          </div>

          {/* Admin-Exclusive Language & 3-Mode Certificate Export Controls Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-extrabold text-purple-900 flex items-center gap-1">
                <Languages className="w-3.5 h-3.5 text-purple-600" />
                <span>لغة التصدير والإرسال:</span>
              </span>
              {(
                [
                  { id: 'auto', label: 'تلقائي (لغة الطالب)' },
                  { id: 'ar', label: '🇸🇦 العربية' },
                  { id: 'th', label: '🇹🇭 ไทย' },
                  { id: 'en', label: '🇬🇧 English' },
                ] as { id: PdfLanguageMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSetExportLangMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-extrabold border cursor-pointer transition-colors ${
                    exportLangMode === m.id
                      ? 'bg-purple-700 text-white border-purple-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-extrabold text-amber-900 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-600" />
                <span>نمط الشهادة (للإدارة):</span>
              </span>
              {(
                [
                  { id: 'single', label: 'لغة واحدة' },
                  { id: 'dual_separate', label: 'شهادتان (عربية أصل + لغة ثانية)' },
                  { id: 'bilingual_one_page', label: 'صفحة واحدة بلغتين' },
                ] as { id: PdfCertificateExportMode; label: string }[]
              ).map((cm) => (
                <button
                  key={cm.id}
                  type="button"
                  onClick={() => handleSetCertExportMode(cm.id)}
                  className={`px-2.5 py-1 rounded-lg font-extrabold border cursor-pointer transition-colors ${
                    certExportMode === cm.id
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                  }`}
                >
                  {cm.label}
                </button>
              ))}
              {certExportMode === 'dual_separate' && (
                <select
                  value={certDualSecondLang}
                  onChange={(e) => handleSetCertDualSecondLang(e.target.value as 'th' | 'en')}
                  title="اللغة الثانية الافتراضية للشهادة المرافقة للعربية"
                  className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-slate-800"
                >
                  <option value="th">الثانية: 🇹🇭 التايلاندية</option>
                  <option value="en">الثانية: 🇬🇧 الإنجليزية</option>
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
            <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1 shrink-0">
              <Mail className="w-3.5 h-3.5 text-sky-600" />
              <span>إرسال فوري بالبريد الإلكتروني:</span>
            </span>
            <input
              type="email"
              dir="ltr"
              value={quickEmailTo}
              onChange={(e) => setQuickEmailTo(e.target.value)}
              placeholder="student@example.com"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-mono"
            />
            <button
              type="button"
              disabled={isSendingQuickEmail !== null || !webhookUrl}
              onClick={() => handleQuickSendEmail('report')}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
            >
              {isSendingQuickEmail === 'report' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>إرسال التقرير (PDF)</span>
            </button>
            <button
              type="button"
              disabled={isSendingQuickEmail !== null || !webhookUrl}
              onClick={() => handleQuickSendEmail('certificate')}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
            >
              {isSendingQuickEmail === 'certificate' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>إرسال الشهادة (PDF)</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
              statusMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : statusMsg.type === 'warn'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Sub-tabs */}
        <div
          className={`grid gap-2 pt-1 ${
            quickCertificatesMode ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          {!quickCertificatesMode && (
            <>
              <button
                type="button"
                onClick={() => setSubTab('access')}
                className={`py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  subTab === 'access'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>الصلاحيات والإتاحة</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('report')}
                className={`py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  subTab === 'report'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Sliders className="w-4 h-4" />
                <span>تصميم التقرير (A4)</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setSubTab('batch_email')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'batch_email'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Mail className="w-4 h-4" />
            <span>إصدار الفصول والإيميل</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('certificate')}
            className={`py-2.5 px-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'certificate'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>مصمم الشهادات</span>
          </button>
        </div>
      </div>

      {/* ============================================================
          SUB-TAB 1: ACCESS & RELEASE CONTROLS
         ============================================================ */}
      {subTab === 'access' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-indigo-600" />
              <span>الضوابط العامة لفتح التقرير والشهادة للطلاب</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-extrabold text-slate-800">
                  السماح للطلاب بتصدير التقرير الشامل (PDF)
                </span>
                <input
                  type="checkbox"
                  checked={draft.allowStudentFullReport}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, allowStudentFullReport: e.target.checked }))
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-extrabold text-slate-800">
                  السماح للطلاب بتصدير شهادة إتمام البرنامج
                </span>
                <input
                  type="checkbox"
                  checked={draft.allowStudentCertificate}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, allowStudentCertificate: e.target.checked }))
                  }
                  className="w-4 h-4 accent-amber-500"
                />
              </label>
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/90 space-y-2.5">
              <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-indigo-600" />
                <span>إظهار / إخفاء الأزرار في نافذة انتهاء البرنامج</span>
              </div>
              <p className="text-[11px] text-slate-500">
                عند انتهاء البرنامج وظهور شاشة «تم إنهاء البرنامج وإخفاء الجدول»، تحكم بظهور زر التقرير (PDF) وزر الشهادة (PDF) فيها:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      showReportButtonWhenEnded: p.showReportButtonWhenEnded === false,
                    }))
                  }
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-extrabold transition-all cursor-pointer ${
                    draft.showReportButtonWhenEnded !== false
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-white border-slate-300 text-slate-500'
                  }`}
                >
                  <span>زر التقرير الشامل (PDF)</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px]">
                    {draft.showReportButtonWhenEnded !== false ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>ظاهر</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                        <span>مخفي</span>
                      </>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      showCertificateButtonWhenEnded: p.showCertificateButtonWhenEnded === false,
                    }))
                  }
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-extrabold transition-all cursor-pointer ${
                    draft.showCertificateButtonWhenEnded !== false
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-white border-slate-300 text-slate-500'
                  }`}
                >
                  <span>زر شهادة الإتمام (PDF)</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px]">
                    {draft.showCertificateButtonWhenEnded !== false ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-amber-600" />
                        <span>ظاهر</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                        <span>مخفي</span>
                      </>
                    )}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">قاعدة التفعيل الافتراضية</label>
                <select
                  value={draft.releaseMode}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      releaseMode: e.target.value as PdfReleaseControlMode,
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-900"
                >
                  {RELEASE_MODE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {draft.releaseMode === 'after_date' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    <span>تاريخ فتح التقرير والشهادة</span>
                  </label>
                  <input
                    type="date"
                    value={draft.releaseDate}
                    onChange={(e) =>
                      updateDraft((p) => ({ ...p, releaseDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-mono"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Per-program rules */}
          {programs.length > 0 && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                تخصيص موعد الفتح لكل برنامج تدريبي (اختياري)
              </h3>
              <div className="space-y-2.5">
                {programs.map((prog) => {
                  const rule = draft.programReleaseOverrides?.[prog.id];
                  return (
                    <div
                      key={prog.id}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="text-xs font-extrabold text-slate-800">{prog.name}</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={rule?.releaseMode || '__inherit__'}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDraft((p) => {
                              const nextMap = { ...(p.programReleaseOverrides || {}) };
                              if (val === '__inherit__') {
                                delete nextMap[prog.id];
                              } else {
                                nextMap[prog.id] = {
                                  releaseMode: val as PdfReleaseControlMode,
                                  releaseDate: rule?.releaseDate || '',
                                };
                              }
                              return { ...p, programReleaseOverrides: nextMap };
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                        >
                          <option value="__inherit__">اتباع الإعداد العام</option>
                          {RELEASE_MODE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {rule?.releaseMode === 'after_date' && (
                          <input
                            type="date"
                            value={rule.releaseDate || ''}
                            onChange={(e) =>
                              updateDraft((p) => ({
                                ...p,
                                programReleaseOverrides: {
                                  ...(p.programReleaseOverrides || {}),
                                  [prog.id]: {
                                    releaseMode: 'after_date',
                                    releaseDate: e.target.value,
                                  },
                                },
                              }))
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-mono"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Per-student allow / deny overrides */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              استثناءات مخصصة لرقم المشترك (ID)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                list="pdf_registrant_ids_list"
                value={overrideStudentIdInput}
                onChange={(e) => setOverrideStudentIdInput(e.target.value)}
                placeholder="أدخل أو اختر رقم المشترك ID"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono min-w-[190px]"
              />
              <datalist id="pdf_registrant_ids_list">
                {registrants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </datalist>

              <select
                value={overrideStudentAction}
                onChange={(e) => setOverrideStudentAction(e.target.value as 'allow' | 'deny')}
                className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
              >
                <option value="allow">فتح فوري لهذا الطالب</option>
                <option value="deny">منع التقرير عن هذا الطالب</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  const clean = overrideStudentIdInput.trim();
                  if (!clean) return;
                  updateDraft((p) => ({
                    ...p,
                    studentAllowOverrides: {
                      ...(p.studentAllowOverrides || {}),
                      [clean]: overrideStudentAction,
                    },
                  }));
                  setOverrideStudentIdInput('');
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة استثناء</span>
              </button>
            </div>

            {Object.keys(draft.studentAllowOverrides || {}).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(draft.studentAllowOverrides).map(([sid, mode]) => {
                  const stuName = registrants.find((r) => r.id === sid)?.name;
                  return (
                    <div
                      key={sid}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                        mode === 'allow'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-rose-50 border-rose-300 text-rose-900'
                      }`}
                    >
                      <span>
                        #{sid} {stuName ? `(${stuName})` : ''} — {mode === 'allow' ? 'مفتوح' : 'مغلق'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => {
                            const next = { ...(p.studentAllowOverrides || {}) };
                            delete next[sid];
                            return { ...p, studentAllowOverrides: next };
                          })
                        }
                        className="text-slate-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          SUB-TAB 2: GENERAL A4 REPORT DESIGN & SECTIONS
         ============================================================ */}
      {subTab === 'report' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                النصوص والهوية البصرية للتقرير الشامل (A4)
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ar', label: '🇸🇦 العربية' },
                    { id: 'th', label: '🇹🇭 التايلاندية' },
                    { id: 'en', label: '🇬🇧 الإنجليزية' },
                  ] as { id: SupportedLang; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setReportDesignLang(t.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-colors ${
                      reportDesignLang === t.id
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={translatingAdminKey === 'report_headers' || !webhookUrl}
                  onClick={async () => {
                    setTranslatingAdminKey('report_headers');
                    try {
                      const [h1, h2, f1] = await Promise.all([
                        translateTextWithPlaceholders(webhookUrl, draft.headerTitle, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, draft.headerSubtitle, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, draft.footerNote, ['th', 'en'], 'ar'),
                      ]);
                      updateDraft((p) => ({
                        ...p,
                        ...(h1.translations?.th ? { headerTitleTh: h1.translations.th } : {}),
                        ...(h1.translations?.en ? { headerTitleEn: h1.translations.en } : {}),
                        ...(h2.translations?.th ? { headerSubtitleTh: h2.translations.th } : {}),
                        ...(h2.translations?.en ? { headerSubtitleEn: h2.translations.en } : {}),
                        ...(f1.translations?.th ? { footerNoteTh: f1.translations.th } : {}),
                        ...(f1.translations?.en ? { footerNoteEn: f1.translations.en } : {}),
                      }));
                      setStatusMsg({
                        type: 'success',
                        text: 'تمت ترجمة عنوان التقرير والوصف والتذييل للتايلاندية والإنجليزية بنجاح!',
                      });
                    } finally {
                      setTranslatingAdminKey(null);
                    }
                  }}
                  className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {translatingAdminKey === 'report_headers' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Languages className="w-3.5 h-3.5" />
                  )}
                  <span>ترجمة تلقائية</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  العنوان الرئيسي للتقرير ({reportDesignLang.toUpperCase()})
                </label>
                <input
                  type="text"
                  dir={reportDesignLang === 'ar' ? 'rtl' : 'ltr'}
                  value={
                    reportDesignLang === 'th'
                      ? draft.headerTitleTh || ''
                      : reportDesignLang === 'en'
                      ? draft.headerTitleEn || ''
                      : draft.headerTitle
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    updateDraft((p) =>
                      reportDesignLang === 'th'
                        ? { ...p, headerTitleTh: val }
                        : reportDesignLang === 'en'
                        ? { ...p, headerTitleEn: val }
                        : { ...p, headerTitle: val }
                    );
                  }}
                  placeholder={draft.headerTitle}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  العنوان الفرعي / الوصف ({reportDesignLang.toUpperCase()})
                </label>
                <input
                  type="text"
                  dir={reportDesignLang === 'ar' ? 'rtl' : 'ltr'}
                  value={
                    reportDesignLang === 'th'
                      ? draft.headerSubtitleTh || ''
                      : reportDesignLang === 'en'
                      ? draft.headerSubtitleEn || ''
                      : draft.headerSubtitle
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    updateDraft((p) =>
                      reportDesignLang === 'th'
                        ? { ...p, headerSubtitleTh: val }
                        : reportDesignLang === 'en'
                        ? { ...p, headerSubtitleEn: val }
                        : { ...p, headerSubtitle: val }
                    );
                  }}
                  placeholder={draft.headerSubtitle}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  تذييل الصفحة (Footer — {reportDesignLang.toUpperCase()})
                </label>
                <input
                  type="text"
                  dir={reportDesignLang === 'ar' ? 'rtl' : 'ltr'}
                  value={
                    reportDesignLang === 'th'
                      ? draft.footerNoteTh || ''
                      : reportDesignLang === 'en'
                      ? draft.footerNoteEn || ''
                      : draft.footerNote
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    updateDraft((p) =>
                      reportDesignLang === 'th'
                        ? { ...p, footerNoteTh: val }
                        : reportDesignLang === 'en'
                        ? { ...p, footerNoteEn: val }
                        : { ...p, footerNote: val }
                    );
                  }}
                  placeholder={draft.footerNote}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">لون التقرير</label>
                <select
                  value={draft.accentColor}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      accentColor: e.target.value as PdfReportSettings['accentColor'],
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                >
                  <option value="emerald">أخضر زمردي</option>
                  <option value="indigo">أزرق نيلي</option>
                  <option value="amber">ذهبي كهرماني</option>
                  <option value="slate">رمادي رسمي داكن</option>
                </select>
              </div>
            </div>

            {/* Dedicated Translation Tab for Fixed Report UI Dictionary Strings */}
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowUiDictEditor((v) => !v)}
                className="w-full p-3.5 flex items-center justify-between gap-2 text-right hover:bg-indigo-50/80 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Languages className="w-4 h-4 text-indigo-700 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-indigo-950">
                      تبويب الترجمة الخاصة (عناوين الجداول والنصوص الثابتة داخل تقرير PDF)
                    </div>
                    <div className="text-[11px] text-indigo-800/80">
                      مترجمة تلقائياً للتايلاندية والإنجليزية ({Object.keys(REPORT_UI_DICTIONARY).length} عبارة) — يمكنك تعديل أي مصطلح يدوياً من هنا.
                    </div>
                  </div>
                </div>
                {showUiDictEditor ? (
                  <ChevronUp className="w-4 h-4 text-indigo-700 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-indigo-700 shrink-0" />
                )}
              </button>

              {showUiDictEditor && (
                <div className="p-3.5 pt-2 border-t border-indigo-200/80 bg-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={uiDictSearch}
                      onChange={(e) => setUiDictSearch(e.target.value)}
                      placeholder="بحث في العبارات الثابتة..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={translatingAdminKey === 'ui_dict' || !webhookUrl}
                        onClick={async () => {
                          const entries = Object.entries(REPORT_UI_DICTIONARY);
                          setTranslatingAdminKey('ui_dict');
                          try {
                            const updated: Record<string, { ar?: string; th?: string; en?: string }> = {
                              ...(draft.reportUiTranslations || {}),
                            };
                            for (let i = 0; i < entries.length; i += 6) {
                              const slice = entries.slice(i, i + 6);
                              await Promise.all(
                                slice.map(async ([k, def]) => {
                                  const srcAr = (updated[k]?.ar || '').trim() || def.ar;
                                  const res = await translateTextWithPlaceholders(webhookUrl, srcAr, ['th', 'en'], 'ar');
                                  if (res.success && res.translations) {
                                    updated[k] = {
                                      ...(updated[k] || {}),
                                      ar: srcAr,
                                      th: res.translations.th || updated[k]?.th || def.th,
                                      en: res.translations.en || updated[k]?.en || def.en,
                                    };
                                  }
                                })
                              );
                            }
                            updateDraft((p) => ({ ...p, reportUiTranslations: updated }));
                            setStatusMsg({
                              type: 'success',
                              text: 'تم تحديث جميع ترجمات عبارات التقرير عبر الترجمة الآلية بنجاح!',
                            });
                          } finally {
                            setTranslatingAdminKey(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {translatingAdminKey === 'ui_dict' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Languages className="w-3.5 h-3.5" />
                        )}
                        <span>إعادة ترجمة القاموس تلقائياً</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, reportUiTranslations: {} }))}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>استعادة القاموس الافتراضي</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                    {Object.entries(REPORT_UI_DICTIONARY)
                      .filter(([k, def]) => {
                        const q = uiDictSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          k.toLowerCase().includes(q) ||
                          def.ar.toLowerCase().includes(q) ||
                          def.th.toLowerCase().includes(q) ||
                          def.en.toLowerCase().includes(q) ||
                          def.label.toLowerCase().includes(q)
                        );
                      })
                      .map(([k, def]) => {
                        const ov = draft.reportUiTranslations?.[k] || {};
                        return (
                          <div key={k} className="p-2.5 grid grid-cols-1 md:grid-cols-3 gap-2 items-center text-xs">
                            <div>
                              <div className="text-[10px] text-slate-400 font-mono">{def.label}</div>
                              <input
                                type="text"
                                value={ov.ar ?? def.ar}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  updateDraft((p) => ({
                                    ...p,
                                    reportUiTranslations: {
                                      ...(p.reportUiTranslations || {}),
                                      [k]: { ...(p.reportUiTranslations?.[k] || {}), ar: v },
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold bg-slate-50"
                              />
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400">🇹🇭 ภาษาไทย</div>
                              <input
                                type="text"
                                dir="ltr"
                                value={ov.th ?? def.th}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  updateDraft((p) => ({
                                    ...p,
                                    reportUiTranslations: {
                                      ...(p.reportUiTranslations || {}),
                                      [k]: { ...(p.reportUiTranslations?.[k] || {}), th: v },
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1 rounded-lg border border-indigo-200 text-[11px] bg-white"
                              />
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400">🇬🇧 English</div>
                              <input
                                type="text"
                                dir="ltr"
                                value={ov.en ?? def.en}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  updateDraft((p) => ({
                                    ...p,
                                    reportUiTranslations: {
                                      ...(p.reportUiTranslations || {}),
                                      [k]: { ...(p.reportUiTranslations?.[k] || {}), en: v },
                                    },
                                  }));
                                }}
                                className="w-full px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] bg-white"
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {[
                { key: 'logoUrl' as const, label: 'رابط الشعار (يدعم Google Drive)', prefix: 'report_logo', hint: '' },
                { key: 'backgroundUrl' as const, label: 'رابط صورة خلفية شفافة عبر صفحات التقرير (Watermark)', prefix: 'report_bg', hint: 'تظهر كعلامة مائية شفافة في خلفية جميع صفحات التقرير' },
                { key: 'tableBackgroundUrl' as const, label: 'صورة خلفية جدول التقييم والبطاقات', prefix: 'report_table_bg', hint: 'تظهر مباشرة خلف جداول التقييم والبطاقات داخل التقرير' },
                { key: 'coverImageBeforeUrl' as const, label: 'صورة غلاف سريعة قبل التقرير (بدون نصوص)', prefix: 'report_cover', hint: '' },
                { key: 'closingImageAfterUrl' as const, label: 'صورة خاتمة سريعة (تظهر في آخر صفحة بعد كل الصفحات المضافة)', prefix: 'report_closing', hint: 'تظهر دائماً في الصفحة الأخيرة حتى مع وجود صفحات ختامية مضافة' },
              ].map((fld) => {
                const rawVal = String(draft[fld.key] || '');
                const previewSrc = rawVal ? getDirectImageUrl(rawVal) : '';
                const isUploadingThis = uploadingReportAssetKey === fld.key;
                return (
                  <div key={fld.key} className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{fld.label}</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={rawVal}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, [fld.key]: e.target.value }))
                        }
                        placeholder="https://..."
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                      />
                      <label
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer transition-all ${
                          isUploadingThis || !webhookUrl
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {isUploadingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>رفع</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingThis || !webhookUrl}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) {
                              handleUploadReportImage(fld.key, f, fld.prefix, (url) =>
                                updateDraft((p) => ({ ...p, [fld.key]: url }))
                              );
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                      {previewSrc && (
                        <img
                          src={previewSrc}
                          alt=""
                          className="w-9 h-9 rounded-lg border border-slate-200 object-contain bg-slate-50 shrink-0"
                        />
                      )}
                    </div>
                    {fld.hint && (
                      <p className="text-[10px] text-slate-500">{fld.hint}</p>
                    )}
                    {fld.key === 'backgroundUrl' && rawVal.trim() && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-[10px] font-bold text-slate-600 shrink-0">
                          شفافية العلامة المائية: {Math.round((draft.watermarkOpacity ?? 0.15) * 100)}%
                        </span>
                        <input
                          type="range"
                          min={5}
                          max={60}
                          value={Math.round((draft.watermarkOpacity ?? 0.15) * 100)}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              watermarkOpacity: Number(e.target.value) / 100,
                            }))
                          }
                          className="flex-1 accent-emerald-600 h-1.5"
                        />
                      </div>
                    )}
                    {fld.key === 'tableBackgroundUrl' && rawVal.trim() && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-[10px] font-bold text-slate-600 shrink-0">
                          شفافية خلفية الجدول: {Math.round((draft.tableBackgroundOpacity ?? 0.2) * 100)}%
                        </span>
                        <input
                          type="range"
                          min={5}
                          max={65}
                          value={Math.round((draft.tableBackgroundOpacity ?? 0.2) * 100)}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              tableBackgroundOpacity: Number(e.target.value) / 100,
                            }))
                          }
                          className="flex-1 accent-indigo-600 h-1.5"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Intro / Cover & Closing Pages Builder */}
          <div className="bg-white rounded-3xl p-5 border border-emerald-200/80 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>صفحات إضافية مخصصة في التقرير (مقدمة / خاتمة / صورة فقط / الشهادة)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  أضف صفحات بنص وصورة، أو <strong>صفحة صورة فقط بدون أي نص</strong>، أو <strong>تضمين شهادة الطالب داخل التقرير</strong> مباشرة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAddCustomReportPage('before', 'text_and_image')}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>مقدمة (نص+صورة)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCustomReportPage('after', 'text_and_image')}
                  className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>خاتمة (نص+صورة)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCustomReportPage('after', 'image_only')}
                  className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>+ صفحة صورة فقط (بدون نص)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCustomReportPage('after', 'certificate')}
                  className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>+ تضمين الشهادة داخل التقرير</span>
                </button>
              </div>
            </div>

            {(!draft.customPages || draft.customPages.length === 0) ? (
              <div className="p-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500 font-bold">
                لا توجد صفحات مخصصة حالياً. يمكنك إضافة صفحة مقدمة أو خاتمة بنص، أو صفحة صورة فقط بدون نصوص، أو تضمين الشهادة داخل التقرير ثم الضغط على «معاينة التقرير (PDF)».
              </div>
            ) : (
              <div className="space-y-3">
                {(draft.customPages || []).map((pg, idx, arr) => {
                  const isBefore = pg.position === 'before';
                  const pType = pg.pageType || 'text_and_image';
                  const isImageOnly = pType === 'image_only';
                  const isCertPage = pType === 'certificate';
                  const imgUploadKey = `cpage_img_${pg.id}`;
                  const bgUploadKey = `cpage_bg_${pg.id}`;
                  const imgPreview = pg.imageUrl ? getDirectImageUrl(pg.imageUrl) : '';
                  const bgPreview = pg.backgroundUrl ? getDirectImageUrl(pg.backgroundUrl) : '';
                  return (
                    <div
                      key={pg.id}
                      className={`p-4 rounded-2xl border space-y-3 transition-all ${
                        pg.enabled
                          ? isCertPage
                            ? 'bg-amber-50/50 border-amber-300'
                            : isBefore
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-indigo-50/40 border-indigo-200'
                          : 'bg-slate-50 border-slate-200 opacity-70'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                              isCertPage
                                ? 'bg-amber-500 text-slate-950'
                                : isImageOnly
                                ? 'bg-sky-600 text-white'
                                : isBefore
                                ? 'bg-emerald-600 text-white'
                                : 'bg-indigo-600 text-white'
                            }`}
                          >
                            {idx + 1}. {isCertPage ? 'شهادة الطالب المضمّنة' : isImageOnly ? 'صفحة صورة فقط (بدون نص)' : isBefore ? 'قبل التقرير (مقدمة)' : 'بعد التقرير (خاتمة)'}
                          </span>
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pg.enabled !== false}
                              onChange={(e) =>
                                handleUpdateCustomReportPage(pg.id, {
                                  enabled: e.target.checked,
                                })
                              }
                              className="w-4 h-4 accent-emerald-600"
                            />
                            <span>مفعّلة</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={pType}
                            onChange={(e) => {
                              const nextType = e.target.value as 'text_and_image' | 'image_only' | 'certificate';
                              handleUpdateCustomReportPage(pg.id, {
                                pageType: nextType,
                                ...(nextType === 'image_only' ? { imageLayout: 'full' } : {}),
                              });
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold"
                          >
                            <option value="text_and_image">نوع: نص + صورة</option>
                            <option value="image_only">نوع: صورة فقط (بدون نص)</option>
                            <option value="certificate">نوع: إظهار شهادة الطالب</option>
                          </select>
                          <select
                            value={pg.position}
                            onChange={(e) =>
                              handleUpdateCustomReportPage(pg.id, {
                                position: e.target.value === 'after' ? 'after' : 'before',
                              })
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold"
                          >
                            <option value="before">موضع: قبل التقرير</option>
                            <option value="after">موضع: بعد التقرير</option>
                          </select>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveCustomReportPage(pg.id, -1)}
                            title="نقل لأعلى"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5 text-slate-700" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => handleMoveCustomReportPage(pg.id, 1)}
                            title="نقل لأسفل"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5 text-slate-700" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomReportPage(pg.id)}
                            title="حذف الصفحة"
                            className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Quick toggle between Image-Only and Embedded Student Certificate */}
                      {(isImageOnly || isCertPage) && (
                        <div className="p-3 rounded-xl bg-white border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <Award className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>خيار إظهار شهادة الطالب المخصصة تلقائياً في هذه الصفحة</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateCustomReportPage(pg.id, {
                                pageType: isCertPage ? 'image_only' : 'certificate',
                                imageLayout: 'full',
                              })
                            }
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                              isCertPage
                                ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                                : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-amber-50'
                            }`}
                          >
                            {isCertPage ? '✓ الشهادة مُفعّلة في هذه الصفحة (انقر لإلغائها)' : 'تفعيل إظهار الشهادة في هذه الصفحة'}
                          </button>
                        </div>
                      )}

                      {isCertPage ? (
                        <div className="p-3.5 rounded-2xl bg-amber-100/60 border border-amber-300 text-xs text-amber-950 leading-relaxed font-bold flex flex-wrap items-center justify-between gap-2">
                          <span>
                            سيتم في هذه الصفحة إدراج <strong>شهادة إتمام البرنامج</strong> الخاصة بالطالب تلقائياً وفق تصميم البرنامج أو الفصل المسجل له في «مصمم الشهادات» وبنفس لغة ونمط التصدير المحدد في الأعلى ({exportLangMode === 'auto' ? 'تلقائي حسب لغة الطالب/المعاينة' : exportLangMode.toUpperCase()} · {certExportMode === 'dual_separate' ? 'شهادتان' : certExportMode === 'bilingual_one_page' ? 'صفحة واحدة بلغتين' : 'لغة واحدة'}).
                          </span>
                          <button
                            type="button"
                            onClick={() => setSubTab('certificate')}
                            className="px-2.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer shrink-0"
                          >
                            فتح مصمم الشهادات ←
                          </button>
                        </div>
                      ) : isImageOnly ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[11px] font-bold text-slate-700">
                              رابط الصورة (تُعرض الصفحة كاملة بالصورة فقط بدون أي عنوان أو نص)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                dir="ltr"
                                value={pg.imageUrl}
                                onChange={(e) =>
                                  handleUpdateCustomReportPage(pg.id, { imageUrl: e.target.value })
                                }
                                placeholder="https://..."
                                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                              />
                              <label
                                className={`px-2.5 py-2 rounded-xl border text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer ${
                                  uploadingReportAssetKey === imgUploadKey || !webhookUrl
                                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                    : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800'
                                }`}
                              >
                                {uploadingReportAssetKey === imgUploadKey ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>رفع</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={uploadingReportAssetKey === imgUploadKey || !webhookUrl}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (f) {
                                      handleUploadReportImage(
                                        imgUploadKey,
                                        f,
                                        `cpage_pure_img_${idx + 1}`,
                                        (url) =>
                                          handleUpdateCustomReportPage(pg.id, { imageUrl: url })
                                      );
                                    }
                                  }}
                                  className="hidden"
                                />
                              </label>
                              {imgPreview && (
                                <img
                                  src={imgPreview}
                                  alt=""
                                  className="w-9 h-9 rounded-lg border border-slate-200 object-contain bg-white shrink-0"
                                />
                              )}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-700">ملاءمة الصورة في الورقة</label>
                            <select
                              value={pg.imageFit || 'contain'}
                              onChange={(e) =>
                                handleUpdateCustomReportPage(pg.id, {
                                  imageFit: e.target.value === 'cover' ? 'cover' : 'contain',
                                })
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                            >
                              <option value="contain">احتواء كامل بدون قص (Contain)</option>
                              <option value="cover">تغطية كامل الصفحة (Cover)</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <>
                          {(() => {
                            const pgLang: SupportedLang = customPageLangTabs[pg.id] || 'ar';
                            const isTransPg = translatingAdminKey === `cpage_${pg.id}`;
                            return (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                                  <div className="flex items-center gap-1">
                                    <span className="text-[10px] font-bold text-slate-500 ml-1">لغة الصفحة:</span>
                                    {(
                                      [
                                        { id: 'ar', label: '🇸🇦 عربي' },
                                        { id: 'th', label: '🇹🇭 ไทย' },
                                        { id: 'en', label: '🇬🇧 EN' },
                                      ] as { id: SupportedLang; label: string }[]
                                    ).map((lTab) => (
                                      <button
                                        key={lTab.id}
                                        type="button"
                                        onClick={() =>
                                          setCustomPageLangTabs((prev) => ({
                                            ...prev,
                                            [pg.id]: lTab.id,
                                          }))
                                        }
                                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                                          pgLang === lTab.id
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {lTab.label}
                                      </button>
                                    ))}
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isTransPg || !webhookUrl}
                                    onClick={async () => {
                                      setTranslatingAdminKey(`cpage_${pg.id}`);
                                      try {
                                        const [tRes, bRes] = await Promise.all([
                                          pg.title?.trim()
                                            ? translateTextWithPlaceholders(webhookUrl, pg.title, ['th', 'en'], 'ar')
                                            : Promise.resolve({ success: true, translations: {} as Record<string, string> }),
                                          pg.bodyText?.trim()
                                            ? translateTextWithPlaceholders(webhookUrl, pg.bodyText, ['th', 'en'], 'ar')
                                            : Promise.resolve({ success: true, translations: {} as Record<string, string> }),
                                        ]);
                                        handleUpdateCustomReportPage(pg.id, {
                                          ...(tRes.translations?.th ? { titleTh: tRes.translations.th } : {}),
                                          ...(tRes.translations?.en ? { titleEn: tRes.translations.en } : {}),
                                          ...(bRes.translations?.th ? { bodyTextTh: bRes.translations.th } : {}),
                                          ...(bRes.translations?.en ? { bodyTextEn: bRes.translations.en } : {}),
                                        });
                                        setStatusMsg({
                                          type: 'success',
                                          text: 'تمت ترجمة عنوان ومحتوى الصفحة المخصصة مع الحفاظ على المتغيرات!',
                                        });
                                      } finally {
                                        setTranslatingAdminKey(null);
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    {isTransPg ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Languages className="w-3 h-3" />
                                    )}
                                    <span>ترجمة تلقائية</span>
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-slate-700">
                                      عنوان الصفحة ({pgLang.toUpperCase()})
                                    </label>
                                    <input
                                      type="text"
                                      dir={pgLang === 'ar' ? 'rtl' : 'ltr'}
                                      value={
                                        pgLang === 'th'
                                          ? pg.titleTh || ''
                                          : pgLang === 'en'
                                          ? pg.titleEn || ''
                                          : pg.title
                                      }
                                      onChange={(e) =>
                                        handleUpdateCustomReportPage(
                                          pg.id,
                                          pgLang === 'th'
                                            ? { titleTh: e.target.value }
                                            : pgLang === 'en'
                                            ? { titleEn: e.target.value }
                                            : { title: e.target.value }
                                        )
                                      }
                                      placeholder={pg.title || 'مثال: مقدمة تقرير الأداء...'}
                                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-slate-700">تخطيط الصورة في الصفحة</label>
                                    <select
                                      value={pg.imageLayout || 'top'}
                                      onChange={(e) =>
                                        handleUpdateCustomReportPage(pg.id, {
                                          imageLayout: e.target.value as PdfCustomReportPage['imageLayout'],
                                        })
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                                    >
                                      <option value="top">صورة أعلى الصفحة + نص أسفلها</option>
                                      <option value="background">الصورة كخلفية كاملة والنص فوقها</option>
                                      <option value="full">صورة بملء الصفحة (تصميم غلاف/خاتمة جاهز)</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-bold text-slate-700">
                                    محتوى النص في الصفحة ({pgLang.toUpperCase()} — يمكن تركه فارغاً إذا كانت صورة غلاف جاهزة)
                                  </label>
                                  <textarea
                                    rows={3}
                                    dir={pgLang === 'ar' ? 'rtl' : 'ltr'}
                                    value={
                                      pgLang === 'th'
                                        ? pg.bodyTextTh || ''
                                        : pgLang === 'en'
                                        ? pg.bodyTextEn || ''
                                        : pg.bodyText
                                    }
                                    onChange={(e) =>
                                      handleUpdateCustomReportPage(
                                        pg.id,
                                        pgLang === 'th'
                                          ? { bodyTextTh: e.target.value }
                                          : pgLang === 'en'
                                          ? { bodyTextEn: e.target.value }
                                          : { bodyText: e.target.value }
                                      )
                                    }
                                    placeholder={pg.bodyText || 'اكتب المقدمة أو الكلمة الختامية هنا...'}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs leading-relaxed"
                                  />
                                </div>
                              </>
                            );
                          })()}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                صورة الصفحة الرئيسية (غلاف / شعار / صورة توضيحية)
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={pg.imageUrl}
                                  onChange={(e) =>
                                    handleUpdateCustomReportPage(pg.id, { imageUrl: e.target.value })
                                  }
                                  placeholder="https://..."
                                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                                />
                                <label
                                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer ${
                                    uploadingReportAssetKey === imgUploadKey || !webhookUrl
                                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                      : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                                  }`}
                                >
                                  {uploadingReportAssetKey === imgUploadKey ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5" />
                                  )}
                                  <span>رفع</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={uploadingReportAssetKey === imgUploadKey || !webhookUrl}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (f) {
                                        handleUploadReportImage(
                                          imgUploadKey,
                                          f,
                                          `cpage_img_${idx + 1}`,
                                          (url) =>
                                            handleUpdateCustomReportPage(pg.id, { imageUrl: url })
                                        );
                                      }
                                    }}
                                    className="hidden"
                                  />
                                </label>
                                {imgPreview && (
                                  <img
                                    src={imgPreview}
                                    alt=""
                                    className="w-8 h-8 rounded-lg border border-slate-200 object-contain bg-white shrink-0"
                                  />
                                )}
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                صورة خلفية الصفحة (اختياري)
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={pg.backgroundUrl || ''}
                                  onChange={(e) =>
                                    handleUpdateCustomReportPage(pg.id, {
                                      backgroundUrl: e.target.value,
                                    })
                                  }
                                  placeholder="https://..."
                                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                                />
                                <label
                                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer ${
                                    uploadingReportAssetKey === bgUploadKey || !webhookUrl
                                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                      : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800'
                                  }`}
                                >
                                  {uploadingReportAssetKey === bgUploadKey ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5" />
                                  )}
                                  <span>رفع</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={uploadingReportAssetKey === bgUploadKey || !webhookUrl}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (f) {
                                        handleUploadReportImage(
                                          bgUploadKey,
                                          f,
                                          `cpage_bg_${idx + 1}`,
                                          (url) =>
                                            handleUpdateCustomReportPage(pg.id, {
                                              backgroundUrl: url,
                                            })
                                        );
                                      }
                                    }}
                                    className="hidden"
                                  />
                                </label>
                                {bgPreview && (
                                  <img
                                    src={bgPreview}
                                    alt=""
                                    className="w-8 h-8 rounded-lg border border-slate-200 object-contain bg-white shrink-0"
                                  />
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-600">نوع الخط</label>
                              <select
                                value={pg.fontFamily || 'Cairo'}
                                onChange={(e) =>
                                  handleUpdateCustomReportPage(pg.id, {
                                    fontFamily: e.target.value as PdfFontFamily,
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold"
                              >
                                <option value="Cairo">Cairo</option>
                                <option value="Amiri">Amiri</option>
                                <option value="Aref Ruqaa">Aref Ruqaa</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-600">المحاذاة</label>
                              <select
                                value={pg.textAlign || 'right'}
                                onChange={(e) =>
                                  handleUpdateCustomReportPage(pg.id, {
                                    textAlign: e.target.value as PdfTextAlign,
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold"
                              >
                                <option value="right">يمين</option>
                                <option value="center">وسط</option>
                                <option value="left">يسار</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-600">لون العنوان</label>
                              <input
                                type="color"
                                value={pg.titleColor || '#0f172a'}
                                onChange={(e) =>
                                  handleUpdateCustomReportPage(pg.id, { titleColor: e.target.value })
                                }
                                className="w-full h-8 rounded-lg border border-slate-300 bg-white cursor-pointer"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-600">لون النص</label>
                              <input
                                type="color"
                                value={pg.textColor || '#334155'}
                                onChange={(e) =>
                                  handleUpdateCustomReportPage(pg.id, { textColor: e.target.value })
                                }
                                className="w-full h-8 rounded-lg border border-slate-300 bg-white cursor-pointer"
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              الأقسام المضمّنة في التقرير الشامل
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PDF_SECTION_LABELS.map((sec) => (
                <label
                  key={sec.key}
                  className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-xs font-bold text-slate-800">{sec.label}</span>
                  <input
                    type="checkbox"
                    checked={draft.includeSections[sec.key]}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        includeSections: {
                          ...p.includeSections,
                          [sec.key]: e.target.checked,
                        },
                      }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SUB-TAB 3: CERTIFICATE DESIGNER
         ============================================================ */}
      {subTab === 'certificate' && (() => {
        const selectedReg =
          selectedStudentId !== '__sample__'
            ? registrants.find((r) => r.id === selectedStudentId) || null
            : null;
        const activePhotoUrlRaw = selectedReg
          ? selectedReg.photoUrl || ''
          : activeCert.samplePhotoUrl || '';
        const activeHwNameUrlRaw = selectedReg
          ? selectedReg.handwrittenNameUrl || ''
          : activeCert.sampleHandwrittenNameUrl || '';
        const activePhotoPreview = activePhotoUrlRaw
          ? getDirectImageUrl(activePhotoUrlRaw)
          : '';
        const activeHwNamePreview = activeHwNameUrlRaw
          ? getDirectImageUrl(activeHwNameUrlRaw)
          : '';

        const sp =
          activeCert.studentPhoto ||
          DEFAULT_PDF_REPORT_SETTINGS.certificate.studentPhoto;

        // Determine currently selected canvas target ('photo' | 'sig:id' | 'stamp:id')
        const activeSigTarget = selectedCanvasTarget.startsWith('sig:')
          ? activeCert.signatures.find((s) => s.id === selectedCanvasTarget.slice(4)) || null
          : null;
        const activeStampTarget = selectedCanvasTarget.startsWith('stamp:')
          ? activeCert.stamps.find((s) => s.id === selectedCanvasTarget.slice(6)) || null
          : null;

        const targetPosX = activeSigTarget
          ? Number(activeSigTarget.posX ?? 50)
          : activeStampTarget
          ? Number(activeStampTarget.posX ?? 20)
          : Number(sp.posX);
        const targetPosY = activeSigTarget
          ? Number(activeSigTarget.posY ?? 82)
          : activeStampTarget
          ? Number(activeStampTarget.posY ?? 80)
          : Number(sp.posY);

        const setCanvasTargetPosition = (
          targetKey: string,
          nextX: number,
          nextY: number
        ) => {
          const clampedX = Math.max(0, Math.min(100, Number(nextX.toFixed(1))));
          const clampedY = Math.max(0, Math.min(100, Number(nextY.toFixed(1))));
          if (targetKey.startsWith('sig:')) {
            const sid = targetKey.slice(4);
            updateActiveCert((c) => ({
              ...c,
              signatures: c.signatures.map((s) =>
                s.id === sid
                  ? { ...s, freePosition: true, posX: clampedX, posY: clampedY }
                  : s
              ),
            }));
          } else if (targetKey.startsWith('stamp:')) {
            const stid = targetKey.slice(6);
            updateActiveCert((c) => ({
              ...c,
              stamps: c.stamps.map((st) =>
                st.id === stid
                  ? { ...st, freePosition: true, posX: clampedX, posY: clampedY }
                  : st
              ),
            }));
          } else {
            updateActiveCert((c) => ({
              ...c,
              studentPhoto: {
                ...(c.studentPhoto || DEFAULT_PDF_REPORT_SETTINGS.certificate.studentPhoto),
                posX: clampedX,
                posY: clampedY,
              },
            }));
          }
        };

        const moveCanvasTarget = (dx: number, dy: number) => {
          setCanvasTargetPosition(
            selectedCanvasTarget,
            targetPosX + dx,
            targetPosY + dy
          );
        };

        const handlePointerMoveOnCanvas = (clientX: number, clientY: number) => {
          const dragKey = draggingTargetRef.current;
          if (!dragKey || !certCanvasRef.current) return;
          const rect = certCanvasRef.current.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const xPct = ((clientX - rect.left) / rect.width) * 100;
          const yPct = ((clientY - rect.top) / rect.height) * 100;
          setCanvasTargetPosition(dragKey, xPct, yPct);
        };

        const handleUploadSelectedStudentImage = async (
          field: 'photo' | 'hw',
          file?: File | null
        ) => {
          if (!file) return;
          setUploadingCertField(field);
          setStatusMsg(null);
          try {
            const prepared = await prepareCertImageForDriveUpload(file);
            const isHw = field === 'hw';
            const stuIdPart = selectedReg?.id || 'sample';
            const stuNamePart = selectedReg?.name ? `_${selectedReg.name.replace(/\s+/g, '_')}` : '';
            const cleanName = `${stuIdPart}${stuNamePart}${isHw ? '_خط' : ''}`;
            const subFolderName = isHw
              ? 'صور_الأسماء_بالخط_اليدوي'
              : 'صور_الطلاب_الشخصية';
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
              if (selectedReg) {
                setRegistrants((prev) =>
                  prev.map((r) =>
                    r.id === selectedReg.id
                      ? field === 'photo'
                        ? { ...r, photoUrl: uploadedUrl }
                        : { ...r, handwrittenNameUrl: uploadedUrl }
                      : r
                  )
                );
              } else {
                updateActiveCert((c) =>
                  field === 'photo'
                    ? { ...c, samplePhotoUrl: uploadedUrl }
                    : { ...c, sampleHandwrittenNameUrl: uploadedUrl }
                );
              }
              setStatusMsg({
                type: 'success',
                text:
                  field === 'hw'
                    ? 'تم رفع صورة الخط اليدوي إلى Drive! اضغط «حفظ للطالب» لتثبيتها في الشيت.'
                    : 'تم رفع الصورة الشخصية إلى Drive! اضغط «حفظ للطالب» لتثبيتها في الشيت.',
              });
            } else {
              setStatusMsg({
                type: 'error',
                text: res.error || 'تعذر رفع الصورة إلى Google Drive.',
              });
            }
          } catch (err: any) {
            setStatusMsg({
              type: 'error',
              text: err?.message || 'حدث خطأ أثناء رفع الصورة.',
            });
          } finally {
            setUploadingCertField(null);
          }
        };

        const handleSaveSelectedStudentPhotos = async () => {
          if (!selectedReg || !webhookUrl) return;
          setIsSavingStudentMedia(true);
          setStatusMsg(null);
          try {
            const pObj = resolveCourseProgram(normalizedSchedule, selectedReg.programId).activeProgram;
            const cObj = resolveCourseClassroom(
              normalizedSchedule,
              pObj.id,
              selectedReg.classroomId
            ).activeClassroom;
            const res = await updateIDRegistrantInSheet(webhookUrl, {
              originalId: selectedReg.id,
              id: selectedReg.id,
              name: selectedReg.name,
              status: selectedReg.status || 'مفعّل',
              maxDevices: selectedReg.maxDevices || 1,
              requireLocation: Boolean(selectedReg.requireLocation),
              programId: pObj.name || selectedReg.programId || '',
              classroomId: cObj.name || selectedReg.classroomId || '',
              photoUrl: selectedReg.photoUrl || '',
              handwrittenNameUrl: selectedReg.handwrittenNameUrl || '',
              email: selectedReg.email || '',
              preferredLang: normalizeStudentLang(selectedReg.preferredLang),
            });
            setStatusMsg({
              type: res.success ? 'success' : res.needsScriptUpdate ? 'warn' : 'error',
              text: res.success
                ? `تم حفظ رابط الصورة الشخصية وصورة الاسم بالخط للطالب (${selectedReg.name}) في الشيت بنجاح!`
                : res.message,
            });
          } finally {
            setIsSavingStudentMedia(false);
          }
        };

        const previewBgSrc = activeCert.backgroundUrl
          ? getDirectImageUrl(activeCert.backgroundUrl)
          : '';
        const previewFrameSrc = activeCert.frameUrl
          ? getDirectImageUrl(activeCert.frameUrl)
          : '';
        const previewFooterSrc = activeCert.footerImageUrl
          ? getDirectImageUrl(activeCert.footerImageUrl)
          : '';
        const hasCustomArtworkPreview = Boolean(previewBgSrc || previewFrameSrc);
        const showClassicBorderPreview =
          activeCert.showDefaultBorder !== undefined
            ? activeCert.showDefaultBorder
            : !hasCustomArtworkPreview;

        const scopedProgObj = resolveCourseProgram(
          normalizedSchedule,
          activeScopeMeta.programIdForScope || selectedReg?.programId
        ).activeProgram;
        const scopedClsObj = resolveCourseClassroom(
          normalizedSchedule,
          scopedProgObj.id,
          activeScopeMeta.classroomIdForScope || selectedReg?.classroomId
        ).activeClassroom;

        const previewDisplayLang: SupportedLang =
          certDesignerTab === 'bilingual' ? 'ar' : certDesignerTab;
        const previewProgName =
          previewDisplayLang === 'th'
            ? scopedProgObj?.nameTh || scopedProgObj?.name || 'Program'
            : previewDisplayLang === 'en'
            ? scopedProgObj?.nameEn || scopedProgObj?.name || 'Program'
            : scopedProgObj?.name || 'البرنامج التدريبي';
        const previewClsName =
          previewDisplayLang === 'th'
            ? scopedClsObj?.nameTh || scopedClsObj?.name || 'Classroom'
            : previewDisplayLang === 'en'
            ? scopedClsObj?.nameEn || scopedClsObj?.name || 'Classroom'
            : scopedClsObj?.name || 'الفصل الأساسي';

        const miniSummary = {
          studentId: selectedReg?.id || '1001',
          studentName: selectedReg?.name || 'أحمد بن سالم النموذجي',
          programName: previewProgName,
          classroomName: previewClsName,
          overallPct: 94,
          gradeLabelAr:
            previewDisplayLang === 'th'
              ? 'ดีเยี่ยม'
              : previewDisplayLang === 'en'
              ? 'Excellent'
              : 'ممتاز',
          issuedDateFormatted: new Date().toLocaleDateString(
            previewDisplayLang === 'th' ? 'th-TH' : previewDisplayLang === 'en' ? 'en-US' : 'ar-SA'
          ),
          attendanceList: Array(12).fill({}),
          completedScheduledLessons: 24,
        };

        const renderMiniLineSegments = (rawTpl: string) =>
          String(rawTpl || '')
            .split('{{صورة_الاسم}}')
            .map((part, idx, arr) => (
              <React.Fragment key={idx}>
                <span>{interpolateCertificatePlaceholders(part, miniSummary)}</span>
                {idx < arr.length - 1 &&
                  (activeHwNamePreview ? (
                    <img
                      src={activeHwNamePreview}
                      alt={miniSummary.studentName}
                      style={{
                        height: `${Math.max(12, Math.round((activeCert.handwrittenNameHeight || 74) * 0.52))}px`,
                        maxWidth: `${Math.max(40, Math.round((activeCert.handwrittenNameMaxWidth || 320) * 0.52))}px`,
                      }}
                      className="inline-block object-contain align-middle mx-1"
                    />
                  ) : (
                    <span className="inline-block px-1.5 py-0.5 mx-1 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-bold align-middle">
                      [صورة الاسم: {miniSummary.studentName}]
                    </span>
                  ))}
              </React.Fragment>
            ));

        const activeCertSubjectForTab =
          certDesignerTab === 'th'
            ? activeCert.subjectTextTh ?? DEFAULT_PDF_REPORT_SETTINGS.certificate.subjectTextTh ?? activeCert.subjectText
            : certDesignerTab === 'en'
            ? activeCert.subjectTextEn ?? DEFAULT_PDF_REPORT_SETTINGS.certificate.subjectTextEn ?? activeCert.subjectText
            : activeCert.subjectText;
        const activeCertBodyForTab =
          certDesignerTab === 'th'
            ? activeCert.bodyTextTh ?? DEFAULT_PDF_REPORT_SETTINGS.certificate.bodyTextTh ?? activeCert.bodyText
            : certDesignerTab === 'en'
            ? activeCert.bodyTextEn ?? DEFAULT_PDF_REPORT_SETTINGS.certificate.bodyTextEn ?? activeCert.bodyText
            : activeCert.bodyText;
        const activeCertSubjectSizeForTab =
          certDesignerTab === 'th'
            ? activeCert.subjectFontSizeTh ?? activeCert.subjectFontSize
            : certDesignerTab === 'en'
            ? activeCert.subjectFontSizeEn ?? activeCert.subjectFontSize
            : activeCert.subjectFontSize;
        const activeCertSubjectAlignForTab: PdfTextAlign =
          certDesignerTab === 'th'
            ? activeCert.subjectAlignTh ?? 'center'
            : certDesignerTab === 'en'
            ? activeCert.subjectAlignEn ?? 'center'
            : activeCert.subjectAlign;
        const activeCertBodySizeForTab =
          certDesignerTab === 'th'
            ? activeCert.bodyFontSizeTh ?? activeCert.bodyFontSize
            : certDesignerTab === 'en'
            ? activeCert.bodyFontSizeEn ?? activeCert.bodyFontSize
            : activeCert.bodyFontSize;
        const activeCertBodyAlignForTab: PdfTextAlign =
          certDesignerTab === 'th'
            ? activeCert.bodyAlignTh ?? 'center'
            : certDesignerTab === 'en'
            ? activeCert.bodyAlignEn ?? 'center'
            : activeCert.bodyAlign;

        const bilingualSecondLangCur: 'th' | 'en' = activeCert.bilingualSecondLang || 'th';
        const bilingualSecondSubjectPreview =
          (activeCert.bilingualSecondSubjectText || '').trim() ||
          (bilingualSecondLangCur === 'en'
            ? activeCert.subjectTextEn || DEFAULT_PDF_REPORT_SETTINGS.certificate.subjectTextEn || ''
            : activeCert.subjectTextTh || DEFAULT_PDF_REPORT_SETTINGS.certificate.subjectTextTh || '');
        const bilingualSecondBodyPreview =
          (activeCert.bilingualSecondBodyText || '').trim() ||
          (bilingualSecondLangCur === 'en'
            ? activeCert.bodyTextEn || DEFAULT_PDF_REPORT_SETTINGS.certificate.bodyTextEn || ''
            : activeCert.bodyTextTh || DEFAULT_PDF_REPORT_SETTINGS.certificate.bodyTextTh || '');

        const flowSignatures = activeCert.signatures.filter((s) => !s.freePosition);
        const freeSignatures = activeCert.signatures.filter((s) => Boolean(s.freePosition));
        const flowStamps = activeCert.stamps.filter((s) => !s.freePosition);
        const freeStamps = activeCert.stamps.filter((s) => Boolean(s.freePosition));

        return (
        <div className="space-y-4">
          {/* Scope Switcher Banner: Default vs Per-Program vs Per-Classroom */}
          <div className="bg-gradient-to-l from-amber-50 via-white to-indigo-50/70 rounded-3xl p-4 sm:p-5 border border-amber-200 shadow-2xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-amber-600" />
                  <span>نطاق تصميم الشهادة (عام أو مخصص لكل برنامج / فصل)</span>
                </div>
                <p className="text-[11px] text-slate-600">
                  أولوية التطبيق التلقائية للطالب: <strong>تصميم الفصل</strong> ← ثم <strong>تصميم البرنامج</strong> ← ثم <strong>التصميم العام الافتراضي</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={certScopeKey}
                  onChange={(e) => {
                    setCertScopeKey(e.target.value);
                    setSelectedCanvasTarget('photo');
                  }}
                  className="px-3 py-2 rounded-xl bg-white border border-amber-300 text-xs font-extrabold text-slate-900 min-w-[240px]"
                >
                  <option value="__default__">التصميم العام الافتراضي (لجميع البرامج والفصول)</option>
                  <optgroup label="── البرامج التدريبية ──">
                    {programs.map((prog) => {
                      const key = `program:${prog.id}`;
                      const hasCustom = Boolean(draft.certificateOverrides?.[key]);
                      return (
                        <option key={key} value={key}>
                          برنامج: {prog.name} {hasCustom ? '✓ (تصميم مخصص)' : '(يرث العام)'}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="── الفصول / الدفعات ──">
                    {classrooms.map((cls) => {
                      const key = `classroom:${cls.id}`;
                      const pName = programs.find((p) => p.id === cls.programId)?.name;
                      const hasCustom = Boolean(draft.certificateOverrides?.[key]);
                      return (
                        <option key={key} value={key}>
                          فصل: {cls.name} {pName ? `(${pName})` : ''}{' '}
                          {hasCustom ? '✓ (تصميم مخصص)' : '(يرث البرنامج/العام)'}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
              </div>
            </div>

            {certScopeKey !== '__default__' && (
              <div className="p-3 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-slate-700">
                  {activeScopeMeta.isCustomized ? (
                    <span className="text-emerald-700">
                      ✓ يوجد تصميم مستقل ومخصص لـ <strong>{activeScopeMeta.scopeLabel}</strong> (أي تعديل أدناه يحفظ لهذا النطاق فقط).
                    </span>
                  ) : (
                    <span className="text-amber-800">
                      ℹ <strong>{activeScopeMeta.scopeLabel}</strong> يرث التصميم العام حالياً. ابدأ التعديل أدناه أو اضغط «إنشاء تصميم مستقل» لتخصيصه بخلفية ونص مختلفين.
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {!activeScopeMeta.isCustomized ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          certificateOverrides: {
                            ...(p.certificateOverrides || {}),
                            [certScopeKey]: normalizeCertificateConfig(
                              JSON.parse(JSON.stringify(activeCert))
                            ),
                          },
                        }))
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                    >
                      إنشاء تصميم مستقل (نسخ من الحالي)
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            certificateOverrides: {
                              ...(p.certificateOverrides || {}),
                              [certScopeKey]: normalizeCertificateConfig(
                                JSON.parse(JSON.stringify(p.certificate))
                              ),
                            },
                          }))
                        }
                        className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[11px] cursor-pointer"
                      >
                        نسخ من التصميم العام
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => {
                            const nextOverrides = { ...(p.certificateOverrides || {}) };
                            delete nextOverrides[certScopeKey];
                            return { ...p, certificateOverrides: nextOverrides };
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] cursor-pointer"
                      >
                        إلغاء التخصيص والعودة للموروث
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  إعدادات تصميم شهادة إتمام البرنامج ({activeScopeMeta.scopeLabel})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  تمت إزالة الشعار التلقائي من أعلى الشهادة لتتمكن من استخدام تصميم خلفية جاهز بكامل الصفحة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showClassicBorderPreview}
                    onChange={(e) =>
                      updateActiveCert((c) => ({
                        ...c,
                        showDefaultBorder: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>إظهار الإطار الكلاسيكي الافتراضي</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeCert.enabled}
                    onChange={(e) =>
                      updateActiveCert((c) => ({ ...c, enabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span>تفعيل الشهادة</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">اتجاه الصفحة</label>
                <select
                  value={activeCert.orientation}
                  onChange={(e) =>
                    updateActiveCert((c) => ({
                      ...c,
                      orientation: e.target.value === 'portrait' ? 'portrait' : 'landscape',
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                >
                  <option value="landscape">أفقي (Landscape - الأفضل للشهادات)</option>
                  <option value="portrait">عمودي (Portrait)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">الهامش العلوي (px)</label>
                <input
                  type="number"
                  value={activeCert.marginTop}
                  onChange={(e) =>
                    updateActiveCert((c) => ({
                      ...c,
                      marginTop: Number(e.target.value) || 40,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">الهوامش الجانبية (px)</label>
                <input
                  type="number"
                  value={activeCert.marginSide}
                  onChange={(e) =>
                    updateActiveCert((c) => ({
                      ...c,
                      marginSide: Number(e.target.value) || 50,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">الهامش السفلي (px)</label>
                <input
                  type="number"
                  value={activeCert.marginBottom}
                  onChange={(e) =>
                    updateActiveCert((c) => ({
                      ...c,
                      marginBottom: Number(e.target.value) || 40,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
            </div>

            {/* Certificate Designer Language & Bilingual Mode Tabs */}
            <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold text-indigo-950 flex items-center gap-1 ml-1">
                  <Languages className="w-4 h-4 text-indigo-600" />
                  <span>لغة تصميم الشهادة:</span>
                </span>
                {(
                  [
                    { id: 'ar', label: '🇸🇦 العربية (الأصل)' },
                    { id: 'th', label: '🇹🇭 التايلاندية' },
                    { id: 'en', label: '🇬🇧 الإنجليزية' },
                    { id: 'bilingual', label: '🌐 ثنائية اللغة (صفحة واحدة)' },
                  ] as { id: SupportedLang | 'bilingual'; label: string }[]
                ).map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => setCertDesignerTab(ct.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                      certDesignerTab === ct.id
                        ? ct.id === 'bilingual'
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-2xs'
                          : 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={translatingAdminKey === 'cert_texts' || !webhookUrl}
                onClick={async () => {
                  setTranslatingAdminKey('cert_texts');
                  try {
                    const [sRes, bRes] = await Promise.all([
                      translateTextWithPlaceholders(webhookUrl, activeCert.subjectText, ['th', 'en'], 'ar'),
                      translateTextWithPlaceholders(webhookUrl, activeCert.bodyText, ['th', 'en'], 'ar'),
                    ]);
                    updateActiveCert((c) => ({
                      ...c,
                      ...(sRes.translations?.th ? { subjectTextTh: sRes.translations.th } : {}),
                      ...(sRes.translations?.en ? { subjectTextEn: sRes.translations.en } : {}),
                      ...(bRes.translations?.th ? { bodyTextTh: bRes.translations.th } : {}),
                      ...(bRes.translations?.en ? { bodyTextEn: bRes.translations.en } : {}),
                    }));
                    setStatusMsg({
                      type: 'success',
                      text: 'تمت ترجمة عنوان ونص الشهادة إلى التايلاندية والإنجليزية مع الحفاظ على المتغيرات {{...}}!',
                    });
                  } finally {
                    setTranslatingAdminKey(null);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {translatingAdminKey === 'cert_texts' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
                <span>ترجمة تلقائية للتايلاندية والإنجليزية</span>
              </button>
            </div>

            {certDesignerTab === 'bilingual' ? (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs sm:text-sm font-extrabold text-amber-950">
                      إعدادات الشهادة ثنائية اللغة في صفحة واحدة (العربية + اللغة الثانية أسفلها)
                    </div>
                    <p className="text-[11px] text-amber-900/80 mt-0.5">
                      النصف العلوي يعرض النص العربي الأصلي، والنصف السفلي يعرض نص اللغة الثانية على نفس الخلفية والأختام.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-amber-950">اللغة الثانية:</span>
                    <select
                      value={bilingualSecondLangCur}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          bilingualSecondLang: e.target.value as 'th' | 'en',
                        }))
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-extrabold"
                    >
                      <option value="th">🇹🇭 التايلاندية (ภาษาไทย)</option>
                      <option value="en">🇬🇧 الإنجليزية (English)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">
                      عنوان اللغة الثانية (يترك فارغاً لاستخدام عنوان {bilingualSecondLangCur.toUpperCase()} تلقائياً)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={activeCert.bilingualSecondSubjectText || ''}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          bilingualSecondSubjectText: e.target.value,
                        }))
                      }
                      placeholder={bilingualSecondSubjectPreview}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">حجم خط النص الثاني (px)</label>
                      <input
                        type="number"
                        min={10}
                        max={28}
                        value={activeCert.bilingualSecondFontSize ?? 14}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            bilingualSecondFontSize: Number(e.target.value) || 14,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">الإزاحة العمودية (px)</label>
                      <input
                        type="number"
                        value={activeCert.bilingualSecondOffsetY ?? 0}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            bilingualSecondOffsetY: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {CERT_PLACEHOLDERS.map((tok) => (
                      <button
                        key={tok.token}
                        type="button"
                        onClick={() => appendCertToken(tok.token)}
                        className="px-2 py-0.5 rounded-lg border bg-white hover:bg-amber-100 text-amber-950 border-amber-300 text-[10px] font-bold cursor-pointer"
                      >
                        + {tok.label}
                      </button>
                    ))}
                  </div>
                  <label className="text-xs font-bold text-slate-700 block">
                    نص اللغة الثانية (يترك فارغاً لاستخدام نص {bilingualSecondLangCur.toUpperCase()} تلقائياً)
                  </label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={activeCert.bilingualSecondBodyText || ''}
                    onChange={(e) =>
                      updateActiveCert((c) => ({
                        ...c,
                        bilingualSecondBodyText: e.target.value,
                      }))
                    }
                    placeholder={bilingualSecondBodyPreview}
                    className="w-full p-3 rounded-xl bg-white border border-slate-300 text-xs leading-relaxed"
                  />
                </div>
              </div>
            ) : (
              <>
                {/* Subject Title Controls + Vertical Shift */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800">
                      عنوان الشهادة ({certDesignerTab === 'th' ? 'التايلاندية' : certDesignerTab === 'en' ? 'الإنجليزية' : 'العربية'})
                    </span>
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-600">موضع العنوان (عمودي):</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCert((c) => ({
                            ...c,
                            subjectOffsetY: (c.subjectOffsetY || 0) - 6,
                          }))
                        }
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                        <span>أعلى</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCert((c) => ({
                            ...c,
                            subjectOffsetY: (c.subjectOffsetY || 0) + 6,
                          }))
                        }
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                        <span>أسفل</span>
                      </button>
                      <input
                        type="number"
                        value={activeCert.subjectOffsetY || 0}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            subjectOffsetY: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-14 px-1.5 py-0.5 rounded border border-slate-300 text-[11px] font-mono text-center"
                        title="إزاحة العنوان بالبكسل (px)"
                      />
                      {(activeCert.subjectOffsetY || 0) !== 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveCert((c) => ({ ...c, subjectOffsetY: 0 }))
                          }
                          className="text-[10px] font-bold text-rose-600 hover:underline px-1 cursor-pointer"
                        >
                          تصفير
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    dir={certDesignerTab === 'ar' ? 'rtl' : 'ltr'}
                    value={activeCertSubjectForTab}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateActiveCert((c) =>
                        certDesignerTab === 'th'
                          ? { ...c, subjectTextTh: v }
                          : certDesignerTab === 'en'
                          ? { ...c, subjectTextEn: v }
                          : { ...c, subjectText: v }
                      );
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <select
                      value={activeCert.subjectFontFamily}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          subjectFontFamily: e.target.value as PdfFontFamily,
                        }))
                      }
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                    >
                      <option value="Amiri">خط Amiri (نسخ كلاسيكي)</option>
                      <option value="Aref Ruqaa">خط Aref Ruqaa (رقعة)</option>
                      <option value="Cairo">خط Cairo (حديث)</option>
                    </select>
                    <input
                      type="number"
                      value={activeCertSubjectSizeForTab}
                      onChange={(e) => {
                        const sz = Number(e.target.value) || 32;
                        updateActiveCert((c) =>
                          certDesignerTab === 'th'
                            ? { ...c, subjectFontSizeTh: sz }
                            : certDesignerTab === 'en'
                            ? { ...c, subjectFontSizeEn: sz }
                            : { ...c, subjectFontSize: sz }
                        );
                      }}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-mono"
                      title="حجم الخط"
                    />
                    <select
                      value={activeCertSubjectAlignForTab}
                      onChange={(e) => {
                        const al = e.target.value as PdfTextAlign;
                        updateActiveCert((c) =>
                          certDesignerTab === 'th'
                            ? { ...c, subjectAlignTh: al }
                            : certDesignerTab === 'en'
                            ? { ...c, subjectAlignEn: al }
                            : { ...c, subjectAlign: al }
                        );
                      }}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                    >
                      <option value="center">توسيط</option>
                      <option value="right">محاذاة لليمين</option>
                      <option value="left">محاذاة لليسار</option>
                    </select>
                    <input
                      type="color"
                      value={activeCert.subjectColor}
                      onChange={(e) =>
                        updateActiveCert((c) => ({ ...c, subjectColor: e.target.value }))
                      }
                      className="w-full h-9 rounded-xl border border-slate-300 bg-white cursor-pointer"
                    />
                  </div>
                </div>

                {/* Body Text Controls + Vertical Shift + Placeholders + Handwritten Name Image Size */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800">
                      نص الشهادة التلقائي ({certDesignerTab === 'th' ? 'التايلاندية' : certDesignerTab === 'en' ? 'الإنجليزية' : 'العربية'})
                    </span>
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-600">موضع النص (عمودي):</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCert((c) => ({
                            ...c,
                            bodyOffsetY: (c.bodyOffsetY || 0) - 6,
                          }))
                        }
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                        <span>أعلى</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCert((c) => ({
                            ...c,
                            bodyOffsetY: (c.bodyOffsetY || 0) + 6,
                          }))
                        }
                        className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                        <span>أسفل</span>
                      </button>
                      <input
                        type="number"
                        value={activeCert.bodyOffsetY || 0}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            bodyOffsetY: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-14 px-1.5 py-0.5 rounded border border-slate-300 text-[11px] font-mono text-center"
                        title="إزاحة النص بالبكسل (px)"
                      />
                      {(activeCert.bodyOffsetY || 0) !== 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveCert((c) => ({ ...c, bodyOffsetY: 0 }))
                          }
                          className="text-[10px] font-bold text-rose-600 hover:underline px-1 cursor-pointer"
                        >
                          تصفير
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CERT_PLACEHOLDERS.map((tok) => (
                      <button
                        key={tok.token}
                        type="button"
                        onClick={() => appendCertToken(tok.token)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          tok.token === '{{صورة_الاسم}}'
                            ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-300'
                            : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300'
                        }`}
                      >
                        + {tok.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={4}
                    dir={certDesignerTab === 'ar' ? 'rtl' : 'ltr'}
                    value={activeCertBodyForTab}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateActiveCert((c) =>
                        certDesignerTab === 'th'
                          ? { ...c, bodyTextTh: v }
                          : certDesignerTab === 'en'
                          ? { ...c, bodyTextEn: v }
                          : { ...c, bodyText: v }
                      );
                    }}
                    className="w-full p-3 rounded-xl bg-white border border-slate-300 text-xs leading-relaxed"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <select
                      value={activeCert.bodyFontFamily}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          bodyFontFamily: e.target.value as PdfFontFamily,
                        }))
                      }
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                    >
                      <option value="Cairo">خط Cairo</option>
                      <option value="Amiri">خط Amiri</option>
                      <option value="Aref Ruqaa">خط Aref Ruqaa</option>
                    </select>
                    <input
                      type="number"
                      value={activeCertBodySizeForTab}
                      onChange={(e) => {
                        const sz = Number(e.target.value) || 18;
                        updateActiveCert((c) =>
                          certDesignerTab === 'th'
                            ? { ...c, bodyFontSizeTh: sz }
                            : certDesignerTab === 'en'
                            ? { ...c, bodyFontSizeEn: sz }
                            : { ...c, bodyFontSize: sz }
                        );
                      }}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-mono"
                    />
                    <select
                      value={activeCertBodyAlignForTab}
                      onChange={(e) => {
                        const al = e.target.value as PdfTextAlign;
                        updateActiveCert((c) =>
                          certDesignerTab === 'th'
                            ? { ...c, bodyAlignTh: al }
                            : certDesignerTab === 'en'
                            ? { ...c, bodyAlignEn: al }
                            : { ...c, bodyAlign: al }
                        );
                      }}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                    >
                      <option value="center">توسيط</option>
                      <option value="right">محاذاة لليمين</option>
                      <option value="left">محاذاة لليسار</option>
                    </select>
                    <input
                      type="color"
                      value={activeCert.bodyColor}
                      onChange={(e) =>
                        updateActiveCert((c) => ({ ...c, bodyColor: e.target.value }))
                      }
                      className="w-full h-9 rounded-xl border border-slate-300 bg-white cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">

              {/* Handwritten Name Image Size Controls */}
              <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-950">
                    حجم صورة الاسم بالخط اليدوي داخل النص ({'{{صورة_الاسم}}'})
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { label: 'صغير', h: 44, w: 200 },
                      { label: 'متوسط', h: 74, w: 320 },
                      { label: 'كبير', h: 110, w: 420 },
                      { label: 'ضخم', h: 150, w: 520 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          updateActiveCert((c) => ({
                            ...c,
                            handwrittenNameHeight: preset.h,
                            handwrittenNameMaxWidth: preset.w,
                          }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          activeCert.handwrittenNameHeight === preset.h
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-600 shrink-0">الارتفاع (px):</span>
                    <input
                      type="range"
                      min={24}
                      max={220}
                      value={activeCert.handwrittenNameHeight || 74}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          handwrittenNameHeight: Number(e.target.value) || 74,
                        }))
                      }
                      className="flex-1 accent-emerald-600 cursor-pointer"
                    />
                    <input
                      type="number"
                      min={24}
                      max={260}
                      value={activeCert.handwrittenNameHeight || 74}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          handwrittenNameHeight: Number(e.target.value) || 74,
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono text-center"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-600 shrink-0">أقصى عرض (px):</span>
                    <input
                      type="range"
                      min={80}
                      max={600}
                      value={activeCert.handwrittenNameMaxWidth || 320}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          handwrittenNameMaxWidth: Number(e.target.value) || 320,
                        }))
                      }
                      className="flex-1 accent-emerald-600 cursor-pointer"
                    />
                    <input
                      type="number"
                      min={80}
                      max={600}
                      value={activeCert.handwrittenNameMaxWidth || 320}
                      onChange={(e) =>
                        updateActiveCert((c) => ({
                          ...c,
                          handwrittenNameMaxWidth: Number(e.target.value) || 320,
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono text-center"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">
                  ملاحظة: في حال لم يُرفع رابط صورة خط يد لطالب معين، سيظهر اسمه النصي تلقائياً مكان المتغير.
                </p>
              </div>
            </div>

            {/* Interactive Live Canvas & Multi-Target Positioning (Photo + Free Signatures + Free Stamps) */}
            <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-indigo-950 flex items-center gap-1.5">
                    <Move className="w-4 h-4 text-indigo-600" />
                    <span>المعاينة الحية وتحريك العناصر (الصورة الشخصية، التواقيع، والأختام)</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    اختر العنصر المراد تحريكه أو اسحبه مباشرة بالماوس فوق المعاينة — ويمكن وضع الختم فوق التوقيع مباشرة!
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sp.enabled !== false}
                    onChange={(e) =>
                      updateActiveCert((c) => ({
                        ...c,
                        studentPhoto: {
                          ...(c.studentPhoto ||
                            DEFAULT_PDF_REPORT_SETTINGS.certificate.studentPhoto),
                          enabled: e.target.checked,
                        },
                      }))
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>إظهار الصورة الشخصية في الشهادة</span>
                </label>
              </div>

              {/* Active Target Selector Strip */}
              <div className="flex flex-wrap items-center gap-1.5 bg-white p-2 rounded-2xl border border-indigo-200/80">
                <span className="text-[11px] font-extrabold text-slate-700 px-1">
                  العنصر المحدد للتحريك:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCanvasTarget('photo')}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-all ${
                    selectedCanvasTarget === 'photo'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                  }`}
                >
                  الصورة الشخصية
                </button>
                {activeCert.signatures.map((sig) => {
                  const key = `sig:${sig.id}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (!sig.freePosition) {
                          updateActiveCert((c) => ({
                            ...c,
                            signatures: c.signatures.map((s) =>
                              s.id === sig.id
                                ? { ...s, freePosition: true, posX: s.posX ?? 75, posY: s.posY ?? 82 }
                                : s
                            ),
                          }));
                        }
                        setSelectedCanvasTarget(key);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                        selectedCanvasTarget === key
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      توقيع: {sig.title || 'توقيع'} {sig.freePosition ? '📌' : ''}
                    </button>
                  );
                })}
                {activeCert.stamps.map((stp) => {
                  const key = `stamp:${stp.id}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (!stp.freePosition) {
                          updateActiveCert((c) => ({
                            ...c,
                            stamps: c.stamps.map((st) =>
                              st.id === stp.id
                                ? { ...st, freePosition: true, posX: st.posX ?? 25, posY: st.posY ?? 80 }
                                : st
                            ),
                          }));
                        }
                        setSelectedCanvasTarget(key);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                        selectedCanvasTarget === key
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50'
                      }`}
                    >
                      ختم: {stp.title || 'ختم'} {stp.freePosition ? '📌' : ''}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Controls Column */}
                <div className="lg:col-span-5 space-y-3">
                  {/* 4-Way Movement Pad */}
                  <div className="p-3 rounded-2xl bg-white border border-indigo-200/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800">
                        تحريك بالاتجاهات الأربعة (
                        {activeSigTarget
                          ? `توقيع: ${activeSigTarget.title}`
                          : activeStampTarget
                          ? `ختم: ${activeStampTarget.title}`
                          : 'الصورة الشخصية'}
                        )
                      </span>
                      <div className="flex items-center gap-1 text-[10px]">
                        <span className="font-bold text-slate-500">الخطوة:</span>
                        {[1, 2, 5].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setPhotoMoveStep(st)}
                            className={`px-2 py-0.5 rounded font-mono font-bold border cursor-pointer ${
                              photoMoveStep === st
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {st}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="grid grid-cols-3 gap-1.5 w-32 shrink-0" dir="ltr">
                        <div />
                        <button
                          type="button"
                          onClick={() => moveCanvasTarget(0, -photoMoveStep)}
                          title="تحريك للأعلى"
                          className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <div />
                        <button
                          type="button"
                          onClick={() => moveCanvasTarget(-photoMoveStep, 0)}
                          title="تحريك لليسار"
                          className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="p-1.5 rounded-xl bg-slate-100 text-[10px] font-mono font-bold text-slate-600 flex items-center justify-center">
                          {Math.round(targetPosX)},{Math.round(targetPosY)}
                        </div>
                        <button
                          type="button"
                          onClick={() => moveCanvasTarget(photoMoveStep, 0)}
                          title="تحريك لليمين"
                          className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <div />
                        <button
                          type="button"
                          onClick={() => moveCanvasTarget(0, photoMoveStep)}
                          title="تحريك للأسفل"
                          className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <div />
                      </div>

                      <div className="flex-1 space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 block">أفقي X (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={targetPosX}
                              onChange={(e) =>
                                setCanvasTargetPosition(
                                  selectedCanvasTarget,
                                  Number(e.target.value) || 0,
                                  targetPosY
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 block">عمودي Y (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={targetPosY}
                              onChange={(e) =>
                                setCanvasTargetPosition(
                                  selectedCanvasTarget,
                                  targetPosX,
                                  Number(e.target.value) || 0
                                )
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {[
                            { label: 'أعلى يمين', x: 85, y: 20 },
                            { label: 'أعلى يسار', x: 15, y: 20 },
                            { label: 'أسفل يمين', x: 80, y: 80 },
                            { label: 'أسفل وسط', x: 50, y: 82 },
                            { label: 'أسفل يسار', x: 20, y: 80 },
                          ].map((q) => (
                            <button
                              key={q.label}
                              type="button"
                              onClick={() =>
                                setCanvasTargetPosition(selectedCanvasTarget, q.x, q.y)
                              }
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                            >
                              {q.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Size, Shape & Border (for Student Photo) */}
                  <div className="p-3 rounded-2xl bg-white border border-indigo-200/80 space-y-2.5">
                    <div className="text-[11px] font-extrabold text-slate-800">
                      حجم وشكل الصورة الشخصية للطالب
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">العرض (px)</label>
                        <input
                          type="number"
                          min={36}
                          max={260}
                          value={sp.width}
                          onChange={(e) =>
                            updateActiveCert((c) => ({
                              ...c,
                              studentPhoto: { ...sp, width: Number(e.target.value) || 96 },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">الارتفاع (px)</label>
                        <input
                          type="number"
                          min={36}
                          max={300}
                          value={sp.height}
                          onChange={(e) =>
                            updateActiveCert((c) => ({
                              ...c,
                              studentPhoto: { ...sp, height: Number(e.target.value) || 112 },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={sp.shape}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            studentPhoto: {
                              ...sp,
                              shape: e.target.value as 'rounded' | 'circle' | 'square',
                            },
                          }))
                        }
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold bg-white"
                      >
                        <option value="rounded">حواف ناعمة</option>
                        <option value="circle">دائرية</option>
                        <option value="square">مربعة</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={sp.borderWidth}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            studentPhoto: { ...sp, borderWidth: Number(e.target.value) || 0 },
                          }))
                        }
                        title="سُمك الإطار px"
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                      />
                      <input
                        type="color"
                        value={sp.borderColor}
                        onChange={(e) =>
                          updateActiveCert((c) => ({
                            ...c,
                            studentPhoto: { ...sp, borderColor: e.target.value },
                          }))
                        }
                        title="لون الإطار"
                        className="w-full h-8 rounded-lg border border-slate-300 bg-white cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Quick Photo & Handwritten Name URL + Upload for Selected / Sample Student */}
                  <div className="p-3 rounded-2xl bg-white border border-indigo-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-slate-900">
                        {selectedReg
                          ? `صور الطالب المحدد: ${selectedReg.name}`
                          : 'صور تجريبية للمعاينة (طالب تجريبي)'}
                      </span>
                      {selectedReg && webhookUrl && (
                        <button
                          type="button"
                          disabled={isSavingStudentMedia}
                          onClick={handleSaveSelectedStudentPhotos}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isSavingStudentMedia ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3" />
                          )}
                          <span>حفظ للطالب</span>
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          dir="ltr"
                          value={activePhotoUrlRaw}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (selectedReg) {
                              setRegistrants((prev) =>
                                prev.map((r) =>
                                  r.id === selectedReg.id ? { ...r, photoUrl: val } : r
                                )
                              );
                            } else {
                              updateActiveCert((c) => ({ ...c, samplePhotoUrl: val }));
                            }
                          }}
                          placeholder="رابط الصورة الشخصية للطالب (https://...)"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-mono"
                        />
                        <label className="px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0">
                          {uploadingCertField === 'photo' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>رفع</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingCertField !== null}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              void handleUploadSelectedStudentImage('photo', f);
                            }}
                          />
                        </label>
                        {activePhotoPreview && (
                          <img
                            src={activePhotoPreview}
                            alt=""
                            className="w-8 h-8 rounded object-cover border border-slate-200 shrink-0"
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          dir="ltr"
                          value={activeHwNameUrlRaw}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (selectedReg) {
                              setRegistrants((prev) =>
                                prev.map((r) =>
                                  r.id === selectedReg.id
                                    ? { ...r, handwrittenNameUrl: val }
                                    : r
                                )
                              );
                            } else {
                              updateActiveCert((c) => ({
                                ...c,
                                sampleHandwrittenNameUrl: val,
                              }));
                            }
                          }}
                          placeholder="رابط صورة الاسم بخط اليد (https://...)"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-mono"
                        />
                        <label className="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0">
                          {uploadingCertField === 'hw' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>رفع</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingCertField !== null}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              void handleUploadSelectedStudentImage('hw', f);
                            }}
                          />
                        </label>
                        {activeHwNamePreview && (
                          <img
                            src={activeHwNamePreview}
                            alt=""
                            className="w-10 h-8 rounded object-contain border border-slate-200 bg-slate-50 shrink-0"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Interactive Certificate Preview Canvas */}
                <div className="lg:col-span-7 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>معاينة حيّة لموضع الصور والختم والتوقيع والتذييل (اسحب العناصر أو استخدم الأسهم)</span>
                    <span className="font-mono text-indigo-700">
                      X:{Math.round(targetPosX)}% · Y:{Math.round(targetPosY)}%
                    </span>
                  </div>
                  <div
                    ref={certCanvasRef}
                    onPointerMove={(e) => handlePointerMoveOnCanvas(e.clientX, e.clientY)}
                    onPointerUp={() => {
                      draggingTargetRef.current = null;
                    }}
                    onPointerLeave={() => {
                      draggingTargetRef.current = null;
                    }}
                    className={`relative w-full mx-auto overflow-hidden bg-[#fffdf8] rounded-xl shadow-md select-none border border-slate-300 ${
                      activeCert.orientation === 'portrait'
                        ? 'aspect-[210/297] max-w-[380px]'
                        : 'aspect-[297/210]'
                    }`}
                    style={{
                      padding: `${Math.round(activeCert.marginTop * 0.45)}px ${Math.round(
                        activeCert.marginSide * 0.45
                      )}px ${Math.round(activeCert.marginBottom * 0.45)}px`,
                    }}
                  >
                    {previewBgSrc && (
                      <img
                        src={previewBgSrc}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                      />
                    )}
                    {previewFrameSrc && (
                      <img
                        src={previewFrameSrc}
                        alt=""
                        className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                      />
                    )}
                    {showClassicBorderPreview && (
                      <div className="absolute inset-2 border-4 border-double border-amber-700 outline outline-1 outline-emerald-800 pointer-events-none" />
                    )}

                    <div
                      dir={previewDisplayLang === 'ar' ? 'rtl' : 'ltr'}
                      className="relative z-10 h-full flex flex-col justify-between gap-1 pointer-events-none"
                    >
                      <div
                        style={{
                          fontFamily:
                            previewDisplayLang === 'th'
                              ? `'Noto Sans Thai', ${activeCert.subjectFontFamily}`
                              : activeCert.subjectFontFamily,
                          fontSize: `${Math.max(10, Math.round(activeCertSubjectSizeForTab * 0.5))}px`,
                          textAlign: activeCertSubjectAlignForTab,
                          color: activeCert.subjectColor,
                          transform: `translateY(${Math.round((activeCert.subjectOffsetY || 0) * 0.5)}px)`,
                        }}
                        className="font-bold leading-tight shrink-0"
                      >
                        {renderMiniLineSegments(activeCertSubjectForTab)}
                      </div>
                      <div
                        style={{
                          fontFamily:
                            previewDisplayLang === 'th'
                              ? `'Noto Sans Thai', ${activeCert.bodyFontFamily}`
                              : activeCert.bodyFontFamily,
                          fontSize: `${Math.max(7, Math.round(activeCertBodySizeForTab * 0.52))}px`,
                          textAlign: activeCertBodyAlignForTab,
                          color: activeCert.bodyColor,
                          transform: `translateY(${Math.round((activeCert.bodyOffsetY || 0) * 0.5)}px)`,
                        }}
                        className="whitespace-pre-line font-semibold leading-relaxed my-auto"
                      >
                        {renderMiniLineSegments(activeCertBodyForTab)}
                        {certDesignerTab === 'bilingual' && (
                          <div
                            dir="ltr"
                            style={{
                              fontFamily: `'Noto Sans Thai', 'Cairo', sans-serif`,
                              fontSize: `${Math.max(6, Math.round((activeCert.bilingualSecondFontSize ?? 14) * 0.5))}px`,
                              transform: `translateY(${Math.round((activeCert.bilingualSecondOffsetY ?? 0) * 0.5)}px)`,
                            }}
                            className="mt-1.5 pt-1 border-t border-amber-400/50 text-center text-slate-700"
                          >
                            <div className="font-extrabold text-amber-900">
                              {renderMiniLineSegments(bilingualSecondSubjectPreview)}
                            </div>
                            <div className="whitespace-pre-line">
                              {renderMiniLineSegments(bilingualSecondBodyPreview)}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Bottom Row: Flow Signatures & Flow Stamps */}
                      {(flowSignatures.length > 0 || flowStamps.length > 0) && (
                        <div className="flex items-end justify-around gap-2 text-[8px] font-bold text-slate-600 shrink-0">
                          {flowSignatures.map((sig) => (
                            <div key={sig.id} className="text-center flex flex-col items-center gap-0.5">
                              {sig.url ? (
                                <img
                                  src={getDirectImageUrl(sig.url)}
                                  alt=""
                                  style={{ maxWidth: `${Math.max(36, Math.round((sig.width || 120) * 0.5))}px`, maxHeight: '26px' }}
                                  className="object-contain"
                                />
                              ) : (
                                <div className="w-14 h-3 border-b border-dashed border-slate-400" />
                              )}
                              <span>{sig.title}</span>
                            </div>
                          ))}
                          {flowStamps.map((stp) => (
                            <div key={stp.id} className="text-center flex flex-col items-center gap-0.5">
                              {stp.url && (
                                <img
                                  src={getDirectImageUrl(stp.url)}
                                  alt=""
                                  style={{ maxWidth: `${Math.max(28, Math.round((stp.width || 95) * 0.5))}px`, maxHeight: '32px' }}
                                  className="object-contain"
                                />
                              )}
                              <span>{stp.title}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Footer Image in Live Preview */}
                      {previewFooterSrc && (
                        <div className="text-center shrink-0 mt-0.5">
                          <img
                            src={previewFooterSrc}
                            alt=""
                            style={{
                              maxHeight: `${Math.max(14, Math.round((activeCert.footerImageHeight || 46) * 0.5))}px`,
                              maxWidth: '100%',
                            }}
                            className="mx-auto object-contain"
                          />
                        </div>
                      )}
                    </div>

                    {/* Draggable Student Photo Marker */}
                    {sp.enabled !== false && (
                      <div
                        onPointerDown={(e) => {
                          e.preventDefault();
                          setSelectedCanvasTarget('photo');
                          draggingTargetRef.current = 'photo';
                        }}
                        title="اسحب لتغيير موضع الصورة الشخصية"
                        style={{
                          left: `${sp.posX}%`,
                          top: `${sp.posY}%`,
                          width: `${Math.max(22, Math.round(sp.width * 0.5))}px`,
                          height: `${Math.max(22, Math.round(sp.height * 0.5))}px`,
                          borderRadius:
                            sp.shape === 'circle'
                              ? '9999px'
                              : sp.shape === 'rounded'
                              ? '8px'
                              : '0px',
                          border:
                            sp.borderWidth > 0
                              ? `${Math.max(1, Math.round(sp.borderWidth * 0.7))}px solid ${sp.borderColor}`
                              : 'none',
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 overflow-hidden bg-white shadow-md cursor-grab active:cursor-grabbing flex items-center justify-center ${
                          selectedCanvasTarget === 'photo'
                            ? 'ring-2 ring-indigo-600'
                            : 'ring-1 ring-indigo-400/50'
                        }`}
                      >
                        {activePhotoPreview ? (
                          <img
                            src={activePhotoPreview}
                            alt=""
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-indigo-700 bg-indigo-50 w-full h-full p-1 text-center">
                            <User className="w-4 h-4" />
                            <span className="text-[7px] font-extrabold leading-tight">صورة الطالب</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Draggable Free-Positioned Signatures (z-20) */}
                    {freeSignatures.map((sig) => {
                      const tKey = `sig:${sig.id}`;
                      const sx = Number(sig.posX ?? 75);
                      const sy = Number(sig.posY ?? 82);
                      return (
                        <div
                          key={tKey}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            setSelectedCanvasTarget(tKey);
                            draggingTargetRef.current = tKey;
                          }}
                          title={`اسحب لتحريك توقيع: ${sig.title}`}
                          style={{ left: `${sx}%`, top: `${sy}%` }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 cursor-grab active:cursor-grabbing px-1 py-0.5 rounded flex flex-col items-center gap-0.5 ${
                            selectedCanvasTarget === tKey
                              ? 'ring-2 ring-emerald-500 bg-emerald-50/40'
                              : 'hover:ring-1 hover:ring-emerald-400'
                          }`}
                        >
                          {sig.url ? (
                            <img
                              src={getDirectImageUrl(sig.url)}
                              alt={sig.title}
                              style={{
                                maxWidth: `${Math.max(36, Math.round((sig.width || 120) * 0.5))}px`,
                                maxHeight: '34px',
                              }}
                              className="object-contain pointer-events-none"
                            />
                          ) : (
                            <div className="w-14 h-3 border-b border-dashed border-slate-500 pointer-events-none" />
                          )}
                          <span className="text-[7px] font-extrabold text-slate-700 whitespace-nowrap pointer-events-none">
                            {sig.title}
                          </span>
                        </div>
                      );
                    })}

                    {/* Draggable Free-Positioned Stamps (z-30 so stamp overlaps signature cleanly) */}
                    {freeStamps.map((stp) => {
                      const tKey = `stamp:${stp.id}`;
                      const stx = Number(stp.posX ?? 25);
                      const sty = Number(stp.posY ?? 80);
                      return (
                        <div
                          key={tKey}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            setSelectedCanvasTarget(tKey);
                            draggingTargetRef.current = tKey;
                          }}
                          title={`اسحب لتحريك ختم: ${stp.title}`}
                          style={{ left: `${stx}%`, top: `${sty}%` }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 z-30 cursor-grab active:cursor-grabbing p-0.5 rounded-full flex flex-col items-center ${
                            selectedCanvasTarget === tKey
                              ? 'ring-2 ring-amber-500 bg-amber-50/30'
                              : 'hover:ring-1 hover:ring-amber-400'
                          }`}
                        >
                          {stp.url ? (
                            <img
                              src={getDirectImageUrl(stp.url)}
                              alt={stp.title}
                              style={{
                                maxWidth: `${Math.max(28, Math.round((stp.width || 95) * 0.5))}px`,
                                maxHeight: '44px',
                              }}
                              className="object-contain pointer-events-none"
                            />
                          ) : (
                            <div className="px-2 py-1 rounded-full border border-dashed border-amber-600 text-[7px] font-extrabold text-amber-800 bg-amber-50/70 pointer-events-none">
                              {stp.title || 'ختم'}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Frame, Background, Footer Images */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { key: 'backgroundUrl' as const, label: 'رابط تصميم خلفية الشهادة الجاهزة (A4)' },
                { key: 'frameUrl' as const, label: 'رابط إطار الشهادة المزخرف (اختياري PNG شفاف)' },
                { key: 'footerImageUrl' as const, label: 'رابط صورة تذييل الشهادة (اختياري)' },
              ].map((fld) => {
                const rawVal = activeCert[fld.key];
                const previewSrc = rawVal ? getDirectImageUrl(rawVal) : '';
                return (
                  <div key={fld.key} className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">{fld.label}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={rawVal}
                        onChange={(e) =>
                          updateActiveCert((c) => ({ ...c, [fld.key]: e.target.value }))
                        }
                        placeholder="https://..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                      />
                      {previewSrc && (
                        <img
                          src={previewSrc}
                          alt=""
                          className="w-9 h-9 rounded-lg border border-slate-200 object-contain bg-slate-50 shrink-0"
                        />
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">ارتفاع صورة التذييل (px)</label>
                <input
                  type="number"
                  value={activeCert.footerImageHeight}
                  onChange={(e) =>
                    updateActiveCert((c) => ({
                      ...c,
                      footerImageHeight: Number(e.target.value) || 46,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
            </div>

            {/* Signatures & Stamps Managers (with Free-Position / Move on Canvas Toggle) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
              {/* Signatures */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">التواقيع المعتمدة</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveCert((c) => ({
                        ...c,
                        signatures: [
                          ...c.signatures,
                          {
                            id: `sig_${Date.now()}`,
                            title: 'توقيع جديد',
                            url: '',
                            width: 120,
                            freePosition: false,
                            posX: 75,
                            posY: 82,
                          },
                        ],
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة توقيع</span>
                  </button>
                </div>

                {activeCert.signatures.map((sig, sIdx) => (
                  <div
                    key={sig.id}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sig.title}
                        onChange={(e) =>
                          updateActiveCert((c) => {
                            const next = c.signatures.slice();
                            next[sIdx] = { ...sig, title: e.target.value };
                            return { ...c, signatures: next };
                          })
                        }
                        placeholder="المسمى (مثال: المعلم المشرف)"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                      />
                      <input
                        type="number"
                        value={sig.width}
                        onChange={(e) =>
                          updateActiveCert((c) => {
                            const next = c.signatures.slice();
                            next[sIdx] = { ...sig, width: Number(e.target.value) || 120 };
                            return { ...c, signatures: next };
                          })
                        }
                        className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                        title="العرض px"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedCanvasTarget === `sig:${sig.id}`) {
                            setSelectedCanvasTarget('photo');
                          }
                          updateActiveCert((c) => ({
                            ...c,
                            signatures: c.signatures.filter((_, i) => i !== sIdx),
                          }));
                        }}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={sig.url}
                      onChange={(e) =>
                        updateActiveCert((c) => {
                          const next = c.signatures.slice();
                          next[sIdx] = { ...sig, url: e.target.value };
                          return { ...c, signatures: next };
                        })
                      }
                      placeholder="رابط صورة التوقيع (PNG/Drive)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-mono"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextFree = !sig.freePosition;
                          updateActiveCert((c) => {
                            const next = c.signatures.slice();
                            next[sIdx] = {
                              ...sig,
                              freePosition: nextFree,
                              posX: sig.posX ?? 75,
                              posY: sig.posY ?? 82,
                            };
                            return { ...c, signatures: next };
                          });
                          if (nextFree) setSelectedCanvasTarget(`sig:${sig.id}`);
                          else if (selectedCanvasTarget === `sig:${sig.id}`) {
                            setSelectedCanvasTarget('photo');
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                          sig.freePosition
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        <Move className="w-3 h-3" />
                        <span>
                          {sig.freePosition
                            ? `تحريك حر (${Math.round(sig.posX ?? 75)}%, ${Math.round(sig.posY ?? 82)}%)`
                            : 'تفعيل التحريك الحر بالمعاينة'}
                        </span>
                      </button>
                      {sig.freePosition && (
                        <button
                          type="button"
                          onClick={() => setSelectedCanvasTarget(`sig:${sig.id}`)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                            selectedCanvasTarget === `sig:${sig.id}`
                              ? 'bg-indigo-600 text-white'
                              : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          }`}
                        >
                          تحديد للتحريك الآن
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Stamps */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">الأختام الرسمية</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveCert((c) => ({
                        ...c,
                        stamps: [
                          ...c.stamps,
                          {
                            id: `stp_${Date.now()}`,
                            title: 'الختم الرسمي',
                            url: '',
                            width: 95,
                            freePosition: false,
                            posX: 25,
                            posY: 80,
                          },
                        ],
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة ختم</span>
                  </button>
                </div>

                {activeCert.stamps.map((stp, stIdx) => (
                  <div
                    key={stp.id}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={stp.title}
                        onChange={(e) =>
                          updateActiveCert((c) => {
                            const next = c.stamps.slice();
                            next[stIdx] = { ...stp, title: e.target.value };
                            return { ...c, stamps: next };
                          })
                        }
                        placeholder="عنوان الختم"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                      />
                      <input
                        type="number"
                        value={stp.width}
                        onChange={(e) =>
                          updateActiveCert((c) => {
                            const next = c.stamps.slice();
                            next[stIdx] = { ...stp, width: Number(e.target.value) || 95 };
                            return { ...c, stamps: next };
                          })
                        }
                        className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                        title="العرض px"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedCanvasTarget === `stamp:${stp.id}`) {
                            setSelectedCanvasTarget('photo');
                          }
                          updateActiveCert((c) => ({
                            ...c,
                            stamps: c.stamps.filter((_, i) => i !== stIdx),
                          }));
                        }}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={stp.url}
                      onChange={(e) =>
                        updateActiveCert((c) => {
                          const next = c.stamps.slice();
                          next[stIdx] = { ...stp, url: e.target.value };
                          return { ...c, stamps: next };
                        })
                      }
                      placeholder="رابط صورة الختم (PNG/Drive)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-mono"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextFree = !stp.freePosition;
                          updateActiveCert((c) => {
                            const next = c.stamps.slice();
                            next[stIdx] = {
                              ...stp,
                              freePosition: nextFree,
                              posX: stp.posX ?? 25,
                              posY: stp.posY ?? 80,
                            };
                            return { ...c, stamps: next };
                          });
                          if (nextFree) setSelectedCanvasTarget(`stamp:${stp.id}`);
                          else if (selectedCanvasTarget === `stamp:${stp.id}`) {
                            setSelectedCanvasTarget('photo');
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                          stp.freePosition
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50'
                        }`}
                      >
                        <Move className="w-3 h-3" />
                        <span>
                          {stp.freePosition
                            ? `تحريك حر فوق التوقيع (${Math.round(stp.posX ?? 25)}%, ${Math.round(stp.posY ?? 80)}%)`
                            : 'تفعيل التحريك الحر (لوضع الختم فوق التوقيع)'}
                        </span>
                      </button>
                      {stp.freePosition && (
                        <button
                          type="button"
                          onClick={() => setSelectedCanvasTarget(`stamp:${stp.id}`)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                            selectedCanvasTarget === `stamp:${stp.id}`
                              ? 'bg-indigo-600 text-white'
                              : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          }`}
                        >
                          تحديد للتحريك الآن
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ============================================================
          SUB-TAB 4: CLASSROOM BATCH CERTIFICATES & EMAIL PDF EXPORT
         ============================================================ */}
      {subTab === 'batch_email' && (() => {
        const defaultProg = programs.find((p) => p.isDefault) || programs[0];
        const resolveStuProgramObj = (r: StudentRegistrant) =>
          resolveCourseProgram(normalizedSchedule, r.programId).activeProgram;
        const resolveStuClassroomObj = (r: StudentRegistrant) =>
          resolveCourseClassroom(normalizedSchedule, r.programId, r.classroomId).activeClassroom;
        const resolveStuProgramId = (r: StudentRegistrant) => resolveStuProgramObj(r).id;
        const resolveStuClassroomId = (r: StudentRegistrant) => resolveStuClassroomObj(r).id;

        const normTgKey = (val?: string) =>
          String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();
        const tgLinkedIds = new Set<string>();
        const tgLinkedNames = new Set<string>();
        telegramUsers.forEach((u) => {
          if (u && u.chatId && u.notificationsEnabled !== false) {
            if (u.studentId) tgLinkedIds.add(normTgKey(u.studentId));
            if (u.studentName) tgLinkedNames.add(normTgKey(u.studentName));
          }
        });
        const isStuTgLinked = (r: StudentRegistrant) =>
          Boolean(
            r.telegramLinked ||
              tgLinkedIds.has(normTgKey(r.id)) ||
              (r.name && tgLinkedNames.has(normTgKey(r.name)))
          );

        const availableClassroomsForFilter =
          batchProgramFilter === '__ALL__'
            ? classrooms
            : classrooms.filter(
                (c) => (c.programId || defaultProg?.id) === batchProgramFilter
              );

        const filteredBatchStudents = registrants.filter((r) => {
          const rProgId = resolveStuProgramId(r);
          if (batchProgramFilter !== '__ALL__' && rProgId !== batchProgramFilter) {
            return false;
          }
          const rClsId = resolveStuClassroomId(r);
          if (
            batchClassroomFilter !== '__ALL__' &&
            rClsId !== batchClassroomFilter
          ) {
            return false;
          }
          if (batchSearch.trim()) {
            const q = batchSearch.trim().toLowerCase();
            return (
              r.name.toLowerCase().includes(q) ||
              r.id.toLowerCase().includes(q) ||
              getEffectiveEmail(r).toLowerCase().includes(q)
            );
          }
          return true;
        });

        const selectedSet = new Set(batchSelectedIds);
        const visibleSelectedStudents = filteredBatchStudents.filter((r) =>
          selectedSet.has(r.id)
        );
        const emailCfg =
          draft.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!;

        const countForProgram = (pid: string) =>
          registrants.filter((r) => resolveStuProgramId(r) === pid).length;
        const countForClassroom = (cid: string) =>
          registrants.filter((r) => resolveStuClassroomId(r) === cid).length;

        const docModeLabelAr =
          batchEmailDocMode === 'both'
            ? 'تقرير الأداء الشامل وشهادة الإتمام'
            : batchEmailDocMode === 'report'
            ? 'تقرير الأداء الشامل'
            : 'شهادة إتمام البرنامج';

        const linkedVisibleCount = filteredBatchStudents.filter((r) => isStuTgLinked(r)).length;
        const botTplMeta = telegramConfig?.templates?.student_pdf_issued;

        const buildStudentDispatchPayload = async (stu: StudentRegistrant) => {
          const effLang = resolveStudentEffectiveLang(stu.preferredLang, exportLangMode);
          const summary = await loadStudentSummaryForAdmin(stu, effLang);
          const sanitizePart = (s: string) =>
            String(s || '')
              .trim()
              .replace(/[\\/?%*:|"<>]/g, '_')
              .replace(/\s+/g, '_');

          const reportAttachment =
            batchEmailDocMode === 'report' || batchEmailDocMode === 'both'
              ? {
                  pdfHtml: buildFullReportHtml({
                    summary,
                    pdfSettings: draft,
                    platformTitle,
                    homeLogoUrl,
                    lang: effLang,
                    certExportMode,
                    bilingualLang: certDualSecondLang,
                  }),
                  fileName: sanitizePart(
                    `${resolveReportUiLabel(draft, 'report_title_prefix', effLang)}_${summary.studentName}_${summary.studentId}_${effLang.toUpperCase()}`
                  ),
                  docKind: 'report' as const,
                  docLang: effLang,
                }
              : null;

          const certAttachments =
            batchEmailDocMode === 'certificate' || batchEmailDocMode === 'both'
              ? buildCertificatePdfItemsForStudent({
                  summary,
                  pdfSettings: draft,
                  platformTitle,
                  homeLogoUrl,
                  lang: effLang,
                  certExportMode,
                  dualSecondLang: certDualSecondLang,
                }).map((item) => ({
                  pdfHtml: item.pdfHtml,
                  fileName: sanitizePart(item.fileName),
                  docKind: 'certificate' as const,
                  docLang: item.lang,
                }))
              : [];

          const pdfAttachments = [
            ...(reportAttachment ? [reportAttachment] : []),
            ...certAttachments,
          ];

          const tpl = resolveEmailTemplateForLang(emailCfg, batchEmailDocMode, effLang);
          const subject = interpolateCertificatePlaceholders(tpl.subject, summary);
          const bodyText = interpolateCertificatePlaceholders(tpl.body, summary);
          const localizedDocLabel = resolveLocalizedDocTypeLabel(batchEmailDocMode, effLang);

          const tgVars = {
            studentName: summary.studentName,
            studentId: summary.studentId,
            docType: localizedDocLabel,
            programName: summary.programName,
            classroomName: summary.classroomName || 'الأساسي',
            overallPct: `${summary.overallPct}%`,
            grade: summary.gradeLabelAr,
            issuedDate: summary.issuedDateFormatted,
          };
          const rawCustomTg =
            effLang === 'th'
              ? emailCfg.telegramMessageTemplateTh ||
                DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplateTh!
              : effLang === 'en'
              ? emailCfg.telegramMessageTemplateEn ||
                DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplateEn!
              : emailCfg.telegramMessageTemplate ||
                DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplate!;
          const tgText = interpolateCertificatePlaceholders(rawCustomTg, summary).replace(
            /\{\{نوع_المستند\}\}/g,
            localizedDocLabel
          );

          return {
            effLang,
            summary,
            pdfAttachments,
            subject,
            bodyText,
            tgVars,
            tgText,
          };
        };

        const handleSaveRowEmail = async (reg: StudentRegistrant) => {
          if (!webhookUrl) return;
          const nextEmail = getEffectiveEmail(reg);
          setSavingEmailStudentId(reg.id);
          try {
            const pObj = resolveStuProgramObj(reg);
            const cObj = resolveStuClassroomObj(reg);
            const res = await updateIDRegistrantInSheet(webhookUrl, {
              originalId: reg.id,
              id: reg.id,
              name: reg.name,
              status: reg.status || 'مفعّل',
              maxDevices: reg.maxDevices || 1,
              requireLocation: Boolean(reg.requireLocation),
              programId: pObj.name || reg.programId || '',
              classroomId: cObj.name || reg.classroomId || '',
              photoUrl: reg.photoUrl || '',
              handwrittenNameUrl: reg.handwrittenNameUrl || '',
              email: nextEmail,
              preferredLang: normalizeStudentLang(reg.preferredLang),
            });
            if (res.success) {
              setRegistrants((prev) =>
                prev.map((x) =>
                  x.id === reg.id
                    ? {
                        ...x,
                        email: nextEmail,
                        programId: pObj.name || x.programId,
                        classroomId: cObj.name || x.classroomId,
                      }
                    : x
                )
              );
              setStatusMsg({
                type: 'success',
                text: `تم حفظ البريد الإلكتروني للطالب (${reg.name}) في العمود O بنجاح.`,
              });
            } else {
              setStatusMsg({
                type: res.needsScriptUpdate ? 'warn' : 'error',
                text: res.message,
              });
            }
          } finally {
            setSavingEmailStudentId(null);
          }
        };

        const handleBatchExportDocumentsPdf = async () => {
          if (visibleSelectedStudents.length === 0) {
            setStatusMsg({
              type: 'warn',
              text: 'يرجى تحديد طالب واحد على الأقل من الجدول لتصدير ملف PDF.',
            });
            return;
          }
          setBatchBusy('pdf');
          setBatchResults([]);
          try {
            const items: Array<{
              summary: ReturnType<typeof buildStudentFullReportSummary>;
              lang: SupportedLang;
              certExportMode: PdfCertificateExportMode;
              bilingualLang: 'th' | 'en';
              dualSecondLang: 'th' | 'en';
            }> = [];
            for (let i = 0; i < visibleSelectedStudents.length; i++) {
              const stu = visibleSelectedStudents[i];
              const effLang = resolveStudentEffectiveLang(stu.preferredLang, exportLangMode);
              setBatchProgressText(
                `جاري تجهيز المعاينة المجمّعة (${i + 1} / ${visibleSelectedStudents.length}): ${stu.name} (${effLang.toUpperCase()})`
              );
              const summary = await loadStudentSummaryForAdmin(stu, effLang);
              items.push({
                summary,
                lang: effLang,
                certExportMode,
                bilingualLang: certDualSecondLang,
                dualSecondLang: certDualSecondLang,
              });
              recordDispatchStatus(stu.id, 'pdf', 'done', 'تم تضمينه في الطباعة المجمعة');
            }
            const firstCert = resolveCertificateConfigForStudent(
              draft,
              items[0].summary.programId,
              items[0].summary.classroomId
            );
            const progLabel =
              batchProgramFilter === '__ALL__'
                ? 'كل البرامج'
                : programs.find((p) => p.id === batchProgramFilter)?.name || '';
            const clsLabel =
              batchClassroomFilter === '__ALL__'
                ? 'كل الفصول'
                : classrooms.find((c) => c.id === batchClassroomFilter)?.name || '';
            const scopeSuffix = [progLabel, clsLabel].filter(Boolean).join(' - ');

            let html = '';
            let orientation: 'portrait' | 'landscape' = 'portrait';
            let titlePrefix = '';

            if (batchEmailDocMode === 'certificate') {
              titlePrefix =
                items.length === 1
                  ? `شهادة_${items[0].summary.studentName}_${items[0].summary.studentId}`
                  : `شهادات ${scopeSuffix} (${items.length})`;
              orientation = firstCert.orientation;
              html = buildBatchCertificatesHtml({
                items,
                pdfSettings: draft,
                batchTitle: titlePrefix,
                defaultOrientation: firstCert.orientation,
                certExportMode,
                dualSecondLang: certDualSecondLang,
              });
            } else if (batchEmailDocMode === 'report') {
              titlePrefix =
                items.length === 1
                  ? `تقرير_${items[0].summary.studentName}_${items[0].summary.studentId}`
                  : `تقارير ${scopeSuffix} (${items.length})`;
              orientation = 'portrait';
              html = buildBatchReportsHtml({
                items,
                pdfSettings: draft,
                platformTitle,
                homeLogoUrl,
                batchTitle: titlePrefix,
              });
            } else {
              titlePrefix =
                items.length === 1
                  ? `تقرير_وشهادة_${items[0].summary.studentName}_${items[0].summary.studentId}`
                  : `تقارير وشهادات ${scopeSuffix} (${items.length})`;
              orientation = firstCert.orientation;
              html = buildBatchReportsAndCertificatesHtml({
                items,
                pdfSettings: draft,
                platformTitle,
                homeLogoUrl,
                batchTitle: titlePrefix,
                certExportMode,
                dualSecondLang: certDualSecondLang,
              });
            }

            setPreviewDoc({
              title: titlePrefix,
              orientation,
              html,
            });
          } finally {
            setBatchBusy(null);
            setBatchProgressText('');
          }
        };

        const handleBatchExportZipPdf = async (overrideTargets?: StudentRegistrant[]) => {
          const baseList = overrideTargets || visibleSelectedStudents;
          if (baseList.length === 0) {
            setStatusMsg({
              type: 'warn',
              text: 'يرجى تحديد طالب واحد على الأقل لتصدير ملفات PDF مستقلة في ملف مضغوط (ZIP).',
            });
            return;
          }
          if (!webhookUrl) {
            setStatusMsg({
              type: 'error',
              text: 'يتطلب استخراج ملفات PDF الحقيقية المستقلة للـ ZIP ربط Google Sheets Webhook.',
            });
            return;
          }
          const targets =
            !overrideTargets && skipAlreadyDispatched
              ? baseList.filter((s) => dispatchLog[s.id]?.pdf?.status !== 'done')
              : baseList;
          if (targets.length === 0) {
            setStatusMsg({
              type: 'warn',
              text: 'جميع الطلاب المحددين تم تصدير PDF لهم مسبقاً. يمكنك إلغاء خيار «تخطي المُصدّر لهم مسبقاً» لإعادة التصدير.',
            });
            return;
          }

          setBatchBusy('zip');
          setBatchResults([]);
          const zip = new JSZip();
          const results: Array<{
            studentId: string;
            name: string;
            email: string;
            ok: boolean;
            detail: string;
          }> = [];
          let addedPdfCount = 0;
          let scriptNeedsUpgrade = false;

          try {
            for (let i = 0; i < targets.length; i++) {
              const stu = targets[i];
              setBatchProgressText(
                `جاري تحويل وتجميع ملف PDF للطالب (${i + 1} / ${targets.length}): ${stu.name}`
              );
              const { pdfAttachments } = await buildStudentDispatchPayload(stu);
              const gasRes = await exportStudentPdfFilesViaGAS(webhookUrl, pdfAttachments);

              if (gasRes.needsScriptUpdate) {
                scriptNeedsUpgrade = true;
                recordDispatchStatus(stu.id, 'pdf', 'error', gasRes.error || 'تحديث Apps Script');
                results.push({
                  studentId: stu.id,
                  name: stu.name,
                  email: getEffectiveEmail(stu) || 'PDF',
                  ok: false,
                  detail: gasRes.error || 'يلزم تحديث كود Google Apps Script',
                });
                setBatchResults([...results]);
                break;
              }

              if (gasRes.success && gasRes.files && gasRes.files.length > 0) {
                gasRes.files.forEach((f) => {
                  zip.file(f.fileName, f.base64, { base64: true });
                  addedPdfCount++;
                });
                recordDispatchStatus(
                  stu.id,
                  'pdf',
                  'done',
                  `${gasRes.files.length} ملف PDF`
                );
                results.push({
                  studentId: stu.id,
                  name: stu.name,
                  email: getEffectiveEmail(stu) || 'PDF',
                  ok: true,
                  detail: `تم تجهيز ${gasRes.files.length} ملف (${gasRes.files.map((x) => x.fileName).join(' + ')})`,
                });
              } else {
                recordDispatchStatus(stu.id, 'pdf', 'error', gasRes.error || 'تعذر التحويل');
                results.push({
                  studentId: stu.id,
                  name: stu.name,
                  email: getEffectiveEmail(stu) || 'PDF',
                  ok: false,
                  detail: gasRes.error || 'تعذر تحويل الملف إلى PDF',
                });
              }
              setBatchResults([...results]);
            }

            if (addedPdfCount > 0) {
              setBatchProgressText('جاري ضغط ملفات PDF وتنزيل الأرشيف (ZIP)...');
              const zipBlob = await zip.generateAsync({ type: 'blob' });
              const progLabel =
                batchProgramFilter === '__ALL__'
                  ? 'كل_البرامج'
                  : (programs.find((p) => p.id === batchProgramFilter)?.name || 'برنامج').replace(
                      /\s+/g,
                      '_'
                    );
              const todayStr = new Date().toISOString().slice(0, 10);
              const zipFilename =
                targets.length === 1 && addedPdfCount === 1 && results[0]?.ok
                  ? `${results[0].name}_${targets[0].id}_${todayStr}.zip`
                  : `ملفات_PDF_${progLabel}_${todayStr}.zip`;

              const dlUrl = URL.createObjectURL(zipBlob);
              const linkEl = document.createElement('a');
              linkEl.href = dlUrl;
              linkEl.download = zipFilename;
              document.body.appendChild(linkEl);
              linkEl.click();
              document.body.removeChild(linkEl);
              setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);

              setStatusMsg({
                type: results.every((r) => r.ok) ? 'success' : 'warn',
                text: `تم تحميل الملف المضغوط (${zipFilename}) ويحتوي على ${addedPdfCount} ملف PDF مستقل بأسماء الطلاب!`,
              });
            } else if (scriptNeedsUpgrade) {
              setStatusMsg({
                type: 'warn',
                text: 'يلزم تحديث ونشر نسخة جديدة (New Version) من كود Google Apps Script لتفعيل استخراج ملفات PDF المستقلة للـ ZIP.',
              });
            } else {
              setStatusMsg({
                type: 'error',
                text: 'لم يتم إنشاء أي ملف PDF مضغوط. راجع تفاصيل الأخطاء أدناه.',
              });
            }
          } finally {
            setBatchBusy(null);
            setBatchProgressText('');
          }
        };

        const handleBatchSendTelegramOnly = async (overrideTargets?: StudentRegistrant[]) => {
          const baseList = overrideTargets || visibleSelectedStudents;
          if (baseList.length === 0 || !webhookUrl) return;
          const targets =
            !overrideTargets && skipAlreadyDispatched
              ? baseList.filter((s) => dispatchLog[s.id]?.telegram?.status !== 'done')
              : baseList;
          if (targets.length === 0) {
            setStatusMsg({
              type: 'warn',
              text: 'جميع الطلاب المحددين تم إرسال إشعار تيليغرام لهم مسبقاً. يمكنك إلغاء خيار منع التكرار أو الضغط على زر إعادة الإرسال بجانب الطالب.',
            });
            return;
          }

          setBatchBusy('telegram');
          const results: Array<{
            studentId: string;
            name: string;
            email: string;
            ok: boolean;
            detail: string;
          }> = [];
          setBatchResults([]);
          try {
            const useBotTpl = emailCfg.useTelegramBotTemplate !== false;
            const attachPdfTg = Boolean(emailCfg.attachPdfInTelegram);
            for (let i = 0; i < targets.length; i++) {
              const stu = targets[i];
              setBatchProgressText(
                `جاري إرسال ${attachPdfTg ? 'ملف PDF وإشعار' : 'إشعار'} تيليغرام (${i + 1} / ${targets.length}): ${stu.name}`
              );
              const { effLang, pdfAttachments, tgVars, tgText } = await buildStudentDispatchPayload(stu);
              const tgRes = await sendStudentPdfTelegramNotice(webhookUrl, {
                studentId: stu.id,
                studentName: stu.name,
                telegramText: tgText,
                useBotTemplate: useBotTpl,
                tgVars,
                attachPdfInTelegram: attachPdfTg,
                pdfAttachments: attachPdfTg ? pdfAttachments : [],
                docLang: effLang,
              });
              const detailText = tgRes.success
                ? tgRes.telegramPdfCount && tgRes.telegramPdfCount > 0
                  ? `تم إرسال ${tgRes.telegramPdfCount} ملف PDF عبر تيليغرام (${effLang.toUpperCase()}) ✓`
                  : `تم إرسال إشعار تيليغرام (${effLang.toUpperCase()}) ✓`
                : tgRes.error || 'تعذر الإرسال على تيليغرام';
              recordDispatchStatus(stu.id, 'telegram', tgRes.success ? 'done' : 'error', detailText);
              results.push({
                studentId: stu.id,
                name: stu.name,
                email: getEffectiveEmail(stu) || 'تيليغرام',
                ok: tgRes.success,
                detail: detailText,
              });
              setBatchResults([...results]);
            }
            const okCount = results.filter((r) => r.ok).length;
            setStatusMsg({
              type: okCount === results.length ? 'success' : okCount > 0 ? 'warn' : 'error',
              text: `إرسال تيليغرام: نجح ${okCount} من ${results.length}.`,
            });
          } finally {
            setBatchBusy(null);
            setBatchProgressText('');
          }
        };

        const handleBatchSendEmails = async (overrideTargets?: StudentRegistrant[]) => {
          const baseList = overrideTargets || visibleSelectedStudents;
          if (baseList.length === 0) {
            setStatusMsg({
              type: 'warn',
              text: 'يرجى تحديد طالب واحد على الأقل لإرسال المستندات عبر البريد الإلكتروني.',
            });
            return;
          }
          if (!webhookUrl) {
            setStatusMsg({
              type: 'error',
              text: 'رابط Google Sheets Webhook غير مضبوط.',
            });
            return;
          }
          const targets =
            !overrideTargets && skipAlreadyDispatched
              ? baseList.filter((s) => dispatchLog[s.id]?.email?.status !== 'done')
              : baseList;
          if (targets.length === 0) {
            setStatusMsg({
              type: 'warn',
              text: 'جميع الطلاب المحددين تم الإرسال لهم بالإيميل بنجاح مسبقاً (لمنع التكرار). استخدم زر «إعادة إرسال» بجانب أي طالب أو عطّل خيار التخطي.',
            });
            return;
          }

          setBatchBusy('email');
          const results: Array<{
            studentId: string;
            name: string;
            email: string;
            ok: boolean;
            detail: string;
            telegramNote?: string;
          }> = [];
          setBatchResults([]);
          let lastQuota: number | undefined;
          const skippedCount = baseList.length - targets.length;

          try {
            const useBotTpl = emailCfg.useTelegramBotTemplate !== false;
            const attachPdfTg = Boolean(emailCfg.attachPdfInTelegram);
            for (let i = 0; i < targets.length; i++) {
              const stu = targets[i];
              const toEmail = getEffectiveEmail(stu);
              if (!toEmail || !toEmail.includes('@')) {
                const errText = 'لا يوجد بريد إلكتروني مسجل للطالب';
                recordDispatchStatus(stu.id, 'email', 'error', errText);
                results.push({
                  studentId: stu.id,
                  name: stu.name,
                  email: toEmail || '—',
                  ok: false,
                  detail: errText,
                });
                setBatchResults([...results]);
                continue;
              }

              setBatchProgressText(
                `جاري تجهيز وإرسال بريد (${i + 1} / ${targets.length}): ${stu.name}`
              );
              const { effLang, pdfAttachments, subject, bodyText, tgVars, tgText } =
                await buildStudentDispatchPayload(stu);

              const res = await sendPdfDocumentEmailToStudent(webhookUrl, {
                toEmail,
                subject,
                bodyText,
                pdfAttachments,
                attachPdf: emailCfg.attachPdf !== false,
                academyName: platformTitle || 'المنصة التعليمية',
                sendTelegram: Boolean(emailCfg.sendTelegramNotification),
                telegramText: tgText,
                useBotTemplate: useBotTpl,
                tgVars,
                attachPdfInTelegram: attachPdfTg,
                studentId: stu.id,
                studentName: stu.name,
                docLang: effLang,
              });

              if (typeof res.remainingQuota === 'number') {
                lastQuota = res.remainingQuota;
              }
              const attCount = res.pdfAttachedCount ?? (res.pdfAttached ? 1 : 0);
              const detailText = res.success
                ? attCount > 1
                  ? `تم الإرسال مع ${attCount} مرفقات PDF (${effLang.toUpperCase()})`
                  : attCount === 1
                  ? `تم الإرسال مع ملف PDF (${batchEmailDocMode === 'report' ? 'التقرير' : 'الشهادة'} · ${effLang.toUpperCase()})`
                  : `تم إرسال الرسالة (${effLang.toUpperCase()})`
                : res.error || 'فشل الإرسال';

              recordDispatchStatus(stu.id, 'email', res.success ? 'done' : 'error', detailText);
              if (emailCfg.sendTelegramNotification) {
                recordDispatchStatus(
                  stu.id,
                  'telegram',
                  res.telegramSent ? 'done' : 'error',
                  res.telegramSent
                    ? res.telegramPdfCount && res.telegramPdfCount > 0
                      ? `PDF عبر تيليغرام (${res.telegramPdfCount})`
                      : 'إشعار تيليغرام ✓'
                    : res.telegramError || 'غير مربوط'
                );
              }

              const telegramNote = emailCfg.sendTelegramNotification
                ? res.telegramSent
                  ? res.telegramPdfCount && res.telegramPdfCount > 0
                    ? `تيليغرام: تم إرسال ${res.telegramPdfCount} PDF ✓`
                    : 'تيليغرام: تم الإشعار ✓'
                  : res.telegramError || 'تيليغرام: غير مربوط'
                : undefined;

              results.push({
                studentId: stu.id,
                name: stu.name,
                email: toEmail,
                ok: res.success,
                detail: detailText,
                telegramNote,
              });
              setBatchResults([...results]);
            }

            const okCount = results.filter((r) => r.ok).length;
            const failCount = results.length - okCount;
            setStatusMsg({
              type: failCount === 0 ? 'success' : okCount > 0 ? 'warn' : 'error',
              text: `اكتمل الإرسال: نجح ${okCount} من ${results.length}${
                skippedCount > 0 ? ` (تم تخطي ${skippedCount} سبق إرسالهم بنجاح)` : ''
              }${failCount > 0 ? ` · تعذّر لـ ${failCount}` : ''}.${
                typeof lastQuota === 'number'
                  ? ` المتبقي من حصة Gmail اليومية: ${lastQuota}.`
                  : ''
              }`,
            });
          } finally {
            setBatchBusy(null);
            setBatchProgressText('');
          }
        };

        const handleSingleStudentAction = async (
          stu: StudentRegistrant,
          channel: 'email' | 'telegram' | 'pdf'
        ) => {
          if (batchBusy || rowBusyAction) return;
          setRowBusyAction(`${channel}:${stu.id}`);
          try {
            if (channel === 'email') {
              await handleBatchSendEmails([stu]);
            } else if (channel === 'telegram') {
              await handleBatchSendTelegramOnly([stu]);
            } else {
              await handleBatchExportZipPdf([stu]);
            }
          } finally {
            setRowBusyAction(null);
          }
        };

        const failedBatchResults = batchResults.filter((r) => !r.ok);
        const succeededBatchResults = batchResults.filter((r) => r.ok);

        const notEmailedFiltered = filteredBatchStudents.filter(
          (r) => dispatchLog[r.id]?.email?.status !== 'done'
        );
        const failedAnyFiltered = filteredBatchStudents.filter((r) => {
          const d = dispatchLog[r.id];
          return d?.email?.status === 'error' || d?.telegram?.status === 'error' || d?.pdf?.status === 'error';
        });

        return (
          <div className="space-y-4">
            {/* Program & Classroom Filter + Students Table */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-600" />
                    <span>اختيار البرنامج والفصل والطلاب ومتابعة حالة الإرسال</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    يُفصل اختيار <strong>البرنامج (العمود I)</strong> عن <strong>الفصل (العمود L)</strong>؛ وتظهر حالة كل طالب (PDF / الإيميل / تيليغرام) مع زر إعادة إرسال مباشر ومنع التكرار.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setBatchSelectedIds(filteredBatchStudents.map((r) => r.id))
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold cursor-pointer"
                  >
                    تحديد الكل ({filteredBatchStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBatchSelectedIds(notEmailedFiltered.map((r) => r.id))
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-extrabold cursor-pointer"
                  >
                    غير المُرسَل لهم إيميل ({notEmailedFiltered.length})
                  </button>
                  {failedAnyFiltered.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBatchSelectedIds(failedAnyFiltered.map((r) => r.id))
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-extrabold cursor-pointer"
                    >
                      المتعذر إرسالهم ({failedAnyFiltered.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setBatchSelectedIds(
                        filteredBatchStudents.filter((r) => isStuTgLinked(r)).map((r) => r.id)
                      )
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-[11px] font-extrabold cursor-pointer"
                  >
                    المربوطين بتيليغرام ({linkedVisibleCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchSelectedIds([])}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    إلغاء التحديد
                  </button>
                  {Object.keys(dispatchLog).length > 0 && (
                    <button
                      type="button"
                      onClick={clearDispatchLog}
                      title="تصفير سجل حالات التصدير والإرسال المحفوظة"
                      className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>تصفير السجل</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-purple-900 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-purple-600" />
                    <span>1) البرنامج التدريبي (العمود I)</span>
                  </label>
                  <select
                    value={batchProgramFilter}
                    onChange={(e) => {
                      setBatchProgramFilter(e.target.value);
                      setBatchClassroomFilter('__ALL__');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-purple-200 text-xs font-bold bg-purple-50/40 text-slate-900"
                  >
                    <option value="__ALL__">
                      جميع البرامج ({programs.length} برامج — {registrants.length} طالب)
                    </option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({countForProgram(p.id)} طالب)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-indigo-900 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    <span>2) الفصل / الدفعة (العمود L)</span>
                  </label>
                  <select
                    value={batchClassroomFilter}
                    onChange={(e) => setBatchClassroomFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-indigo-200 text-xs font-bold bg-indigo-50/40 text-slate-900"
                  >
                    <option value="__ALL__">
                      {batchProgramFilter === '__ALL__'
                        ? `جميع الفصول (${availableClassroomsForFilter.length})`
                        : `كل فصول هذا البرنامج (${availableClassroomsForFilter.length})`}
                    </option>
                    {availableClassroomsForFilter.map((c) => {
                      const pName = programs.find((p) => p.id === c.programId)?.name;
                      return (
                        <option key={c.id} value={c.id}>
                          {batchProgramFilter === '__ALL__' && pName ? `[${pName}] ` : ''}
                          {c.name} ({countForClassroom(c.id)} طالب)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">3) بحث سريع</label>
                  <input
                    type="text"
                    value={batchSearch}
                    onChange={(e) => setBatchSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو ID أو الإيميل..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                </div>
              </div>

              {/* Students Table with 3-Channel Status + Direct Retry */}
              <div className="max-h-96 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {filteredBatchStudents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    لا يوجد طلاب مطابقون لهذه التصفية.
                  </div>
                ) : (
                  filteredBatchStudents.map((stu) => {
                    const checked = selectedSet.has(stu.id);
                    const effEmail = getEffectiveEmail(stu);
                    const stuProg = resolveStuProgramObj(stu);
                    const stuCls = resolveStuClassroomObj(stu);
                    const isDirtyEmail =
                      batchEmailOverrides[stu.id] !== undefined &&
                      batchEmailOverrides[stu.id].trim() !== (stu.email || '').trim();
                    const tgLinked = isStuTgLinked(stu);
                    const dLog = dispatchLog[stu.id];

                    const renderChannelPill = (
                      label: string,
                      entry?: DispatchChannelStatus
                    ) => {
                      if (!entry) {
                        return (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 text-[9px] font-bold">
                            {label}: لم يُنفذ
                          </span>
                        );
                      }
                      if (entry.status === 'done') {
                        return (
                          <span
                            title={`${entry.detail || 'تم بنجاح'} (${entry.at})`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200 text-[9px] font-extrabold"
                          >
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                            <span>{label} ({entry.at})</span>
                          </span>
                        );
                      }
                      return (
                        <span
                          title={`${entry.detail || 'تعذر'} (${entry.at})`}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-200 text-[9px] font-extrabold"
                        >
                          <XCircle className="w-2.5 h-2.5 text-rose-600" />
                          <span>{label}: تعذر</span>
                        </span>
                      );
                    };

                    return (
                      <div
                        key={stu.id}
                        className={`p-2.5 flex flex-col gap-2 transition-colors ${
                          checked ? 'bg-sky-50/70' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                setBatchSelectedIds((prev) =>
                                  prev.includes(stu.id)
                                    ? prev.filter((x) => x !== stu.id)
                                    : [...prev, stu.id]
                                )
                              }
                              className="p-1 text-indigo-700 cursor-pointer shrink-0"
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-sky-600" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-mono font-bold shrink-0">
                              #{stu.id}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {stu.name}
                            </span>
                            {stuProg && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold shrink-0">
                                {stuProg.name}
                              </span>
                            )}
                            {stuCls && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold shrink-0">
                                فصل: {stuCls.name}
                              </span>
                            )}
                            {(() => {
                              const sLang = normalizeStudentLang(stu.preferredLang);
                              const targetLang = resolveStudentEffectiveLang(stu.preferredLang, exportLangMode);
                              return (
                                <span
                                  title={`اللغة المحفوظة: ${sLang.toUpperCase()} · لغة التصدير الفعلية: ${targetLang.toUpperCase()}`}
                                  className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-900 border border-purple-200 text-[9px] font-extrabold shrink-0"
                                >
                                  {sLang === 'th' ? '🇹🇭 ไทย' : sLang === 'en' ? '🇬🇧 EN' : '🇸🇦 عربي'}
                                  {exportLangMode !== 'auto' && targetLang !== sLang
                                    ? ` ← ${targetLang.toUpperCase()}`
                                    : ''}
                                </span>
                              );
                            })()}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border shrink-0 ${
                                tgLinked
                                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {tgLinked ? 'تيليغرام مربوط ✓' : 'تيليغرام غير مربوط'}
                            </span>
                            {stu.photoUrl && (
                              <span className="px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold shrink-0">
                                صورة ✓
                              </span>
                            )}
                            {stu.handwrittenNameUrl && (
                              <span className="px-1 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold shrink-0">
                                خط يد ✓
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <div className="flex items-center gap-1 w-56 sm:w-64">
                              <input
                                type="email"
                                dir="ltr"
                                value={effEmail}
                                onChange={(e) =>
                                  setBatchEmailOverrides((prev) => ({
                                    ...prev,
                                    [stu.id]: e.target.value,
                                  }))
                                }
                                placeholder="student@example.com"
                                className={`flex-1 min-w-0 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
                                  effEmail && effEmail.includes('@')
                                    ? 'border-slate-300 bg-white'
                                    : 'border-amber-300 bg-amber-50/50'
                                }`}
                              />
                              {isDirtyEmail && webhookUrl && (
                                <button
                                  type="button"
                                  disabled={savingEmailStudentId === stu.id}
                                  onClick={() => handleSaveRowEmail(stu)}
                                  title="حفظ البريد في ورقة ID registrants"
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer shrink-0 flex items-center gap-1"
                                >
                                  {savingEmailStudentId === stu.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Save className="w-3 h-3" />
                                  )}
                                  <span>حفظ</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Status Row + Direct Per-Student Action / Retry Buttons */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderChannelPill('PDF', dLog?.pdf)}
                            {renderChannelPill('إيميل', dLog?.email)}
                            {renderChannelPill('تيليغرام', dLog?.telegram)}
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              disabled={!webhookUrl || batchBusy !== null || rowBusyAction !== null}
                              onClick={() => handleSingleStudentAction(stu, 'pdf')}
                              title="تنزيل ملف PDF مستقل لهذا الطالب (ZIP)"
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              {rowBusyAction === `pdf:${stu.id}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>{dLog?.pdf?.status === 'done' ? 'إعادة PDF' : 'تنزيل PDF'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!webhookUrl || batchBusy !== null || rowBusyAction !== null}
                              onClick={() => handleSingleStudentAction(stu, 'email')}
                              title="إرسال أو إعادة إرسال البريد الإلكتروني لهذا الطالب"
                              className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              {rowBusyAction === `email:${stu.id}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Mail className="w-3 h-3" />
                              )}
                              <span>{dLog?.email?.status ? 'إعادة إيميل' : 'إرسال إيميل'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!webhookUrl || batchBusy !== null || rowBusyAction !== null}
                              onClick={() => handleSingleStudentAction(stu, 'telegram')}
                              title="إرسال أو إعادة إرسال عبر تيليغرام لهذا الطالب"
                              className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              {rowBusyAction === `telegram:${stu.id}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Send className="w-3 h-3" />
                              )}
                              <span>{dLog?.telegram?.status ? 'إعادة تيليغرام' : 'إرسال تيليغرام'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-extrabold text-slate-700">
                  تم تحديد <span className="text-sky-700 font-mono">{visibleSelectedStudents.length}</span> طالب من أصل {filteredBatchStudents.length}
                </div>
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipAlreadyDispatched}
                    onChange={(e) => setSkipAlreadyDispatched(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>تخطي الطلاب المُرسَل لهم بنجاح مسبقاً عند التنفيذ الجماعي (منع التكرار)</span>
                </label>
              </div>
            </div>

            {/* Email Templates, Telegram Bot Integration & Action Bar */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Mail className="w-4 h-4 text-sky-600" />
                    <span>قوالب البريد الإلكتروني، ربط بوت تيليغرام، وأزرار الإصدار والتصدير</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    عند اختيار «كلاهما»، يُرسل التقرير والشهادة معاً كملفين PDF مرفقين في <strong>رسالة واحدة</strong> (بأسماء تحتوي على اسم الطالب ورقمه).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailCfg.attachPdf !== false}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          emailConfig: {
                            ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                            attachPdf: e.target.checked,
                          },
                        }))
                      }
                      className="w-4 h-4 accent-sky-600"
                    />
                    <span>إرفاق ملفات PDF مع الإيميل</span>
                  </label>
                </div>
              </div>

              {/* Language Tabs & AI Auto-Translate for Email Templates */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold text-slate-700 ml-1">تحرير قوالب الإيميل بلغة:</span>
                  {(
                    [
                      { id: 'ar', label: '🇸🇦 العربية' },
                      { id: 'th', label: '🇹🇭 التايلاندية' },
                      { id: 'en', label: '🇬🇧 الإنجليزية' },
                    ] as { id: SupportedLang; label: string }[]
                  ).map((lt) => (
                    <button
                      key={lt.id}
                      type="button"
                      onClick={() => setEmailTplLangTab(lt.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                        emailTplLangTab === lt.id
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-sky-50'
                      }`}
                    >
                      {lt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={translatingAdminKey === 'email_templates' || !webhookUrl}
                  onClick={async () => {
                    setTranslatingAdminKey('email_templates');
                    try {
                      const defCfg = DEFAULT_PDF_REPORT_SETTINGS.emailConfig!;
                      const [rSub, rBody, cSub, cBody, bSub, bBody, tgC] = await Promise.all([
                        translateTextWithPlaceholders(webhookUrl, emailCfg.reportSubject, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, emailCfg.reportBody, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, emailCfg.certSubject, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, emailCfg.certBody, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, emailCfg.bothSubject || defCfg.bothSubject!, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(webhookUrl, emailCfg.bothBody || defCfg.bothBody!, ['th', 'en'], 'ar'),
                        translateTextWithPlaceholders(
                          webhookUrl,
                          emailCfg.telegramMessageTemplate || defCfg.telegramMessageTemplate!,
                          ['th', 'en'],
                          'ar'
                        ),
                      ]);
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || defCfg),
                          ...(rSub.translations?.th ? { reportSubjectTh: rSub.translations.th } : {}),
                          ...(rSub.translations?.en ? { reportSubjectEn: rSub.translations.en } : {}),
                          ...(rBody.translations?.th ? { reportBodyTh: rBody.translations.th } : {}),
                          ...(rBody.translations?.en ? { reportBodyEn: rBody.translations.en } : {}),
                          ...(cSub.translations?.th ? { certSubjectTh: cSub.translations.th } : {}),
                          ...(cSub.translations?.en ? { certSubjectEn: cSub.translations.en } : {}),
                          ...(cBody.translations?.th ? { certBodyTh: cBody.translations.th } : {}),
                          ...(cBody.translations?.en ? { certBodyEn: cBody.translations.en } : {}),
                          ...(bSub.translations?.th ? { bothSubjectTh: bSub.translations.th } : {}),
                          ...(bSub.translations?.en ? { bothSubjectEn: bSub.translations.en } : {}),
                          ...(bBody.translations?.th ? { bothBodyTh: bBody.translations.th } : {}),
                          ...(bBody.translations?.en ? { bothBodyEn: bBody.translations.en } : {}),
                          ...(tgC.translations?.th ? { telegramMessageTemplateTh: tgC.translations.th } : {}),
                          ...(tgC.translations?.en ? { telegramMessageTemplateEn: tgC.translations.en } : {}),
                        },
                      }));
                      setStatusMsg({
                        type: 'success',
                        text: 'تمت ترجمة جميع قوالب الإيميل وإشعار تيليغرام للتايلاندية والإنجليزية مع الحفاظ على المتغيرات!',
                      });
                    } finally {
                      setTranslatingAdminKey(null);
                    }
                  }}
                  className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {translatingAdminKey === 'email_templates' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Languages className="w-3.5 h-3.5" />
                  )}
                  <span>ترجمة تلقائية للتايلاندية والإنجليزية</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-extrabold text-slate-800">
                    1) قالب التقرير الشامل فقط ({emailTplLangTab.toUpperCase()})
                  </div>
                  <input
                    type="text"
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.reportSubjectTh || ''
                        : emailTplLangTab === 'en'
                        ? emailCfg.reportSubjectEn || ''
                        : emailCfg.reportSubject
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { reportSubjectTh: v }
                            : emailTplLangTab === 'en'
                            ? { reportSubjectEn: v }
                            : { reportSubject: v }),
                        },
                      }));
                    }}
                    placeholder="عنوان رسالة التقرير"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                  />
                  <textarea
                    rows={3}
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.reportBodyTh || ''
                        : emailTplLangTab === 'en'
                        ? emailCfg.reportBodyEn || ''
                        : emailCfg.reportBody
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { reportBodyTh: v }
                            : emailTplLangTab === 'en'
                            ? { reportBodyEn: v }
                            : { reportBody: v }),
                        },
                      }));
                    }}
                    className="w-full p-2.5 rounded-xl bg-white border border-slate-300 text-xs leading-relaxed"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-extrabold text-slate-800">
                    2) قالب الشهادة فقط ({emailTplLangTab.toUpperCase()})
                  </div>
                  <input
                    type="text"
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.certSubjectTh || ''
                        : emailTplLangTab === 'en'
                        ? emailCfg.certSubjectEn || ''
                        : emailCfg.certSubject
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { certSubjectTh: v }
                            : emailTplLangTab === 'en'
                            ? { certSubjectEn: v }
                            : { certSubject: v }),
                        },
                      }));
                    }}
                    placeholder="عنوان رسالة الشهادة"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                  />
                  <textarea
                    rows={3}
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.certBodyTh || ''
                        : emailTplLangTab === 'en'
                        ? emailCfg.certBodyEn || ''
                        : emailCfg.certBody
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { certBodyTh: v }
                            : emailTplLangTab === 'en'
                            ? { certBodyEn: v }
                            : { certBody: v }),
                        },
                      }));
                    }}
                    className="w-full p-2.5 rounded-xl bg-white border border-slate-300 text-xs leading-relaxed"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-2">
                  <div className="text-xs font-extrabold text-sky-950">
                    3) قالب كلاهما معاً ({emailTplLangTab.toUpperCase()})
                  </div>
                  <input
                    type="text"
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.bothSubjectTh || ''
                        : emailTplLangTab === 'en'
                        ? emailCfg.bothSubjectEn || ''
                        : emailCfg.bothSubject ??
                          DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.bothSubject!
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { bothSubjectTh: v }
                            : emailTplLangTab === 'en'
                            ? { bothSubjectEn: v }
                            : { bothSubject: v }),
                        },
                      }));
                    }}
                    placeholder="عنوان رسالة التقرير + الشهادة"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-sky-300 text-xs font-bold"
                  />
                  <textarea
                    rows={3}
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.bothBodyTh || ''
                        : emailTplLangTab === 'en'
                        ? emailCfg.bothBodyEn || ''
                        : emailCfg.bothBody ??
                          DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.bothBody!
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { bothBodyTh: v }
                            : emailTplLangTab === 'en'
                            ? { bothBodyEn: v }
                            : { bothBody: v }),
                        },
                      }));
                    }}
                    className="w-full p-2.5 rounded-xl bg-white border border-sky-300 text-xs leading-relaxed"
                  />
                </div>
              </div>

              {/* Telegram Bot Integration Section */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-indigo-700" />
                    <span className="text-xs font-extrabold text-indigo-950">
                      التكامل الكامل مع «بوت تيليغرام والإشعارات»
                    </span>
                    {telegramConfig?.botUsername ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                        متصل (@{telegramConfig.botUsername.replace(/^@/, '')}) · {linkedVisibleCount} مربوط
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                        {linkedVisibleCount} طالب مربوط في هذه القائمة
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={batchBusy !== null || visibleSelectedStudents.length === 0 || !webhookUrl}
                    onClick={() => handleBatchSendTelegramOnly()}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    {batchBusy === 'telegram' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>
                      إرسال عبر تيليغرام للمحددين ({visibleSelectedStudents.length})
                      {emailCfg.attachPdfInTelegram ? ' + إرفاق PDF' : ''}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <label className="p-2.5 rounded-xl bg-white border border-indigo-200 flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(emailCfg.sendTelegramNotification)}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          emailConfig: {
                            ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                            sendTelegramNotification: e.target.checked,
                          },
                        }))
                      }
                      className="w-4 h-4 accent-indigo-600 shrink-0"
                    />
                    <span>إرسال إشعار تيليغرام تلقائياً مع كل إيميل</span>
                  </label>

                  <label className="p-2.5 rounded-xl bg-white border border-indigo-200 flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailCfg.useTelegramBotTemplate !== false}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          emailConfig: {
                            ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                            useTelegramBotTemplate: e.target.checked,
                          },
                        }))
                      }
                      className="w-4 h-4 accent-indigo-600 shrink-0"
                    />
                    <span>استخدام قالب «إصدار الشهادة/التقييم» من تبويب بوت تيليغرام</span>
                  </label>

                  <label className="p-2.5 rounded-xl bg-white border border-indigo-200 flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(emailCfg.attachPdfInTelegram)}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          emailConfig: {
                            ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                            attachPdfInTelegram: e.target.checked,
                          },
                        }))
                      }
                      className="w-4 h-4 accent-emerald-600 shrink-0"
                    />
                    <span>إرسال ملف الـ PDF نفسه للطالب داخل تيليغرام</span>
                  </label>
                </div>

                {emailCfg.useTelegramBotTemplate !== false ? (
                  <div className="p-2.5 rounded-xl bg-white/80 border border-indigo-200 text-[11px] text-indigo-950 space-y-1">
                    <div className="font-extrabold flex items-center justify-between gap-2">
                      <span>القالب المرتبط في قسم «بوت تيليغرام والإشعارات»: قالب #19 (عربي + تايلاندي + إنجليزي)</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          botTplMeta?.enabled === false
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {botTplMeta?.enabled === false ? 'معطّل في إعدادات البوت' : 'مفعّل ✓'}
                      </span>
                    </div>
                    {(botTplMeta?.text || botTplMeta?.textTh || botTplMeta?.textEn) && (
                      <div
                        dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                        className="text-[10px] text-slate-600 whitespace-pre-line bg-slate-50 p-2 rounded-lg border border-slate-200"
                      >
                        {emailTplLangTab === 'th'
                          ? botTplMeta?.textTh || botTplMeta?.text
                          : emailTplLangTab === 'en'
                          ? botTplMeta?.textEn || botTplMeta?.text
                          : botTplMeta?.text}
                      </div>
                    )}
                  </div>
                ) : (
                  <textarea
                    rows={2}
                    dir={emailTplLangTab === 'ar' ? 'rtl' : 'ltr'}
                    value={
                      emailTplLangTab === 'th'
                        ? emailCfg.telegramMessageTemplateTh ??
                          DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplateTh!
                        : emailTplLangTab === 'en'
                        ? emailCfg.telegramMessageTemplateEn ??
                          DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplateEn!
                        : emailCfg.telegramMessageTemplate ??
                          DEFAULT_PDF_REPORT_SETTINGS.emailConfig!.telegramMessageTemplate!
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        emailConfig: {
                          ...(p.emailConfig || DEFAULT_PDF_REPORT_SETTINGS.emailConfig!),
                          ...(emailTplLangTab === 'th'
                            ? { telegramMessageTemplateTh: v }
                            : emailTplLangTab === 'en'
                            ? { telegramMessageTemplateEn: v }
                            : { telegramMessageTemplate: v }),
                        },
                      }));
                    }}
                    className="w-full p-2.5 rounded-xl bg-white border border-indigo-200 text-xs leading-relaxed"
                    placeholder="نص إشعار تيليغرام المخصص..."
                  />
                )}
              </div>

              <div className="text-[11px] text-slate-500">
                المتغيرات المدعومة:{' '}
                <code className="font-mono text-slate-700">
                  {'{{اسم_الطالب}}'} · {'{{رقم_الطالب}}'} · {'{{اسم_البرنامج}}'} · {'{{اسم_الفصل}}'} · {'{{النسبة_العامة}}'} · {'{{التقدير}}'} · {'{{تاريخ_الاصدار}}'} · {'{{نوع_المستند}}'}
                </code>
              </div>

              {/* Unified Document Mode + Language Mode + 3-Mode Certificate Switcher + Action Bar */}
              <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-200 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-sky-950">المستند المراد إصداره / إرساله:</span>
                  {(
                    [
                      { key: 'certificate', label: 'الشهادة فقط' },
                      { key: 'report', label: 'تقرير التقييم الشامل فقط' },
                      { key: 'both', label: 'كلاهما معاً (التقرير + الشهادة)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setBatchEmailDocMode(opt.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        batchEmailDocMode === opt.key
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Admin-Only Language Mode & 3-Mode Certificate Selector inside Batch Export */}
                <div className="p-3 rounded-xl bg-white/90 border border-sky-200/80 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-purple-950 ml-1">لغة التصدير والإرسال الجماعي:</span>
                    {(
                      [
                        { id: 'auto', label: 'تلقائي حسب لغة كل طالب (العمود P)' },
                        { id: 'ar', label: '🇸🇦 موحد: العربية' },
                        { id: 'th', label: '🇹🇭 موحد: التايلاندية' },
                        { id: 'en', label: '🇬🇧 موحد: الإنجليزية' },
                      ] as { id: PdfLanguageMode; label: string }[]
                    ).map((lm) => (
                      <button
                        key={lm.id}
                        type="button"
                        onClick={() => handleSetExportLangMode(lm.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                          exportLangMode === lm.id
                            ? 'bg-purple-700 text-white border-purple-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-purple-50'
                        }`}
                      >
                        {lm.label}
                      </button>
                    ))}
                  </div>

                  {(batchEmailDocMode === 'certificate' || batchEmailDocMode === 'both') && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
                      <span className="font-extrabold text-amber-950 ml-1">وضع تصدير الشهادة (حصري للإدارة):</span>
                      {(
                        [
                          { id: 'single', label: '1) شهادة واحدة بلغة واحدة' },
                          { id: 'dual_separate', label: '2) شهادتان منفصلتان (عربية أصل + لغة أخرى)' },
                          { id: 'bilingual_one_page', label: '3) شهادة واحدة داخلها لغتان (العربية + لغة أخرى)' },
                        ] as { id: PdfCertificateExportMode; label: string }[]
                      ).map((cm) => (
                        <button
                          key={cm.id}
                          type="button"
                          onClick={() => handleSetCertExportMode(cm.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                            certExportMode === cm.id
                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50'
                          }`}
                        >
                          {cm.label}
                        </button>
                      ))}
                      {certExportMode === 'dual_separate' && (
                        <select
                          value={certDualSecondLang}
                          onChange={(e) => handleSetCertDualSecondLang(e.target.value as 'th' | 'en')}
                          className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-bold text-amber-950"
                        >
                          <option value="th">اللغة الثانية الافتراضية: 🇹🇭 تايلاندية</option>
                          <option value="en">اللغة الثانية الافتراضية: 🇬🇧 إنجليزية</option>
                        </select>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={batchBusy !== null || visibleSelectedStudents.length === 0 || !webhookUrl}
                    onClick={() => handleBatchExportZipPdf()}
                    className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    {batchBusy === 'zip' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileArchive className="w-4 h-4" />
                    )}
                    <span>
                      تصدير ملفات PDF مستقلة بملف مضغوط ZIP ({visibleSelectedStudents.length})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={batchBusy !== null || visibleSelectedStudents.length === 0}
                    onClick={handleBatchExportDocumentsPdf}
                    className="px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    {batchBusy === 'pdf' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                    <span>
                      معاينة وطباعة مجمّعة ({visibleSelectedStudents.length})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={batchBusy !== null || visibleSelectedStudents.length === 0 || !webhookUrl}
                    onClick={() => handleBatchSendEmails()}
                    className="px-5 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    {batchBusy === 'email' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      إرسال بالإيميل للمحددين ({visibleSelectedStudents.length})
                      {batchEmailDocMode === 'both' ? ' (مرفقان في رسالة واحدة)' : ''}
                    </span>
                  </button>
                </div>
              </div>

              {batchProgressText && (
                <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-900 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{batchProgressText}</span>
                </div>
              )}

              {/* Results Summary + Dedicated Failed List */}
              {batchResults.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-900 font-extrabold">
                        نجح: {succeededBatchResults.length}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-xl font-extrabold ${
                          failedBatchResults.length > 0
                            ? 'bg-rose-100 text-rose-900'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        تعذّر: {failedBatchResults.length}
                      </span>
                    </div>

                    {failedBatchResults.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const failIds = Array.from(
                              new Set(failedBatchResults.map((f) => f.studentId))
                            );
                            setBatchSelectedIds(failIds);
                            setStatusMsg({
                              type: 'warn',
                              text: `تم تحديد ${failIds.length} طالب من المتعذر إرسالهم فقط لتعديل بريدهم أو إعادة المحاولة.`,
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          تحديد المتعذر إرسالهم فقط ({failedBatchResults.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const txt = failedBatchResults
                              .map((f) => `#${f.studentId} | ${f.name} | ${f.email} | ${f.detail}`)
                              .join('\n');
                            void navigator.clipboard.writeText(txt);
                            setStatusMsg({
                              type: 'success',
                              text: 'تم نسخ قائمة الطلاب الذين تعذّر الإرسال لهم.',
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-800 border border-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>نسخ المتعذرين</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {failedBatchResults.length > 0 && (
                    <div className="rounded-2xl border border-rose-300 bg-rose-50/70 p-3 space-y-1.5">
                      <div className="text-xs font-extrabold text-rose-900 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        <span>الطلاب الذين تعذّر التنفيذ لهم ({failedBatchResults.length}):</span>
                      </div>
                      <div className="max-h-40 overflow-y-auto divide-y divide-rose-200/70 text-xs">
                        {failedBatchResults.map((res, idx) => (
                          <div
                            key={`fail_${res.studentId}_${idx}`}
                            className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-rose-950"
                          >
                            <div className="font-bold">
                              #{res.studentId} — {res.name}{' '}
                              <span className="font-mono text-[11px] text-rose-700" dir="ltr">
                                ({res.email})
                              </span>
                            </div>
                            <div className="font-extrabold text-rose-700">✗ {res.detail}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {succeededBatchResults.length > 0 && (
                    <div className="max-h-44 overflow-y-auto rounded-2xl border border-emerald-200 divide-y divide-emerald-100 text-xs">
                      {succeededBatchResults.map((res, idx) => (
                        <div
                          key={`ok_${res.studentId}_${idx}`}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-emerald-50/40 text-emerald-950"
                        >
                          <div className="font-bold">
                            #{res.studentId} — {res.name}{' '}
                            <span className="font-mono text-[11px] text-slate-600" dir="ltr">
                              ({res.email})
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 font-extrabold text-emerald-800">
                            <span>✓ {res.detail}</span>
                            {res.telegramNote && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px]">
                                {res.telegramNote}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      <PdfPreviewModal
        isOpen={Boolean(previewDoc)}
        title={previewDoc?.title || ''}
        html={previewDoc?.html || ''}
        orientation={previewDoc?.orientation || 'portrait'}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
};


