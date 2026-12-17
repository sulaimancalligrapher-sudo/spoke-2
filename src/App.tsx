import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  WordItem,
  PronunciationEvaluation,
  PracticeHistoryItem,
  AudioSettings,
  GoogleSheetsConfig,
  StudentSubmissionRecord,
  EvaluationMode,
  StudentRegistrant,
  HomeBrandConfig,
  MatchingLessonSubject,
  MatchingHistoryItem,
  DictationLessonSubject,
  DictationHistoryItem,
  CatchLessonSubject,
  CatchHistoryItem,
  WritingHistoryItem,
  HomeContentBlock,
  HomeNavbarControls,
  PdfReportSettings,
  PortalContentItem,
  PortalPublicData,
  RegistrationQuestion,
  StorePublicData,
  TeacherCorrectionRecord,
  LiveBroadcastAttendanceRecord,
} from './types';
import {
  ALL_CURRICULUM,
  INITIAL_CATEGORIES,
  INITIAL_LESSON_SUBJECTS,
} from './data/arabicCurriculum';
import { INITIAL_MATCHING_SUBJECTS } from './data/matchingCurriculum';
import { INITIAL_DICTATION_SUBJECTS } from './data/dictationCurriculum';
import { INITIAL_CATCH_SUBJECTS } from './data/catchCurriculum';
import { Navbar } from './components/Navbar';
import { PracticeCard } from './components/PracticeCard';
import { EvaluationCard } from './components/EvaluationCard';
import { WordMatchingArena } from './components/WordMatchingArena';
import { DictationArena } from './components/DictationArena';
import { CatchArena } from './components/CatchArena';
import { WritingArena } from './arWriting/components/WritingArena';
import { StatsModal } from './components/StatsModal';
import { SettingsModal } from './components/SettingsModal';
import { GuideModal } from './components/GuideModal';
import { AdminPanel } from './components/AdminPanel';
import { LessonsModal } from './components/LessonsModal';
import { MatchingLessonsModal } from './components/MatchingLessonsModal';
import { DictationLessonsModal } from './components/DictationLessonsModal';
import { CatchLessonsModal } from './components/CatchLessonsModal';
import { StudentLoginModal } from './components/StudentLoginModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { SocialIcon, getSocialBrandClasses } from './components/SocialIcon';
import { InteractiveVideoArena } from './video/components/InteractiveVideoArena';
import { VideoLessonsModal } from './video/components/VideoLessonsModal';
import { VideoCorrectionModal } from './video/components/VideoCorrectionModal';
import { CourseScheduleModal } from './components/CourseScheduleModal';
import { HomeContentShowcase } from './components/HomeContentManager';
import { PublicPortalView } from './components/PublicPortalView';
import { StorePortalShell } from './components/store/StorePortalShell';
import { PortalRegistrationModal } from './components/PortalRegistrationModal';
import { UnifiedAccessModal } from './components/UnifiedAccessModal';
import { StoreProgramModal } from './components/store/StoreProgramModal';
import { MarkingWorkspace } from './components/marking/MarkingWorkspace';
import { StudentCorrectionsModal } from './components/marking/StudentCorrectionsModal';
import { StudentBagDownloadPortal } from './components/StudentBagDownloadPortal';
import { LiveQuickControlView } from './components/LiveQuickControlView';
import { PosCashierView } from './components/store/PosCashierView';
import { fetchStudentMarkingCorrections } from './utils/markingSheets';
import {
  fetchPortalDataFromSheets,
  fetchRegistrationQuestionsFromSheets,
  getLocalPortalData,
  getLocalRegistrationQuestions,
  getSavedPortalBotUsername,
  saveLocalPortalData,
  saveLocalRegistrationQuestions,
  buildTelegramBotStartLink,
  getLocalizedPortalSetting,
} from './utils/portalSheets';
import {
  DEFAULT_STORE_SETTINGS,
  fetchStoreDataFromSheets,
  getLocalStoreCart,
  getLocalStoreData,
  saveLocalStoreCart,
  saveLocalStoreData,
} from './utils/storeSheets';
import { getStoreUiText } from './utils/storeI18n';
import {
  AttendanceRecord,
  CourseScheduleData,
  PROGRAM_COLOR_META,
  SCHEDULE_DAY_TYPE_META,
  SCHEDULE_EXERCISE_META,
  ScheduleLessonRef,
  checkInAttendance,
  fetchAttendanceRecordsFromSheets,
  fetchCourseScheduleFromSheets,
  fetchPdfSettingsFromSheets,
  filterLessonsBySchedule,
  formatScheduleDateLabel,
  getAttendanceStatusMeta,
  getLocalAttendanceRecords,
  getLocalCourseSchedule,
  getLocalPdfReportSettings,
  getLocalizedClassroomName,
  getLocalizedProgramName,
  getLocalizedProgramWelcome,
  getScheduleForProgram,
  getTodayLocalISO,
  getTodayScheduleSummary,
  normalizeCourseScheduleData,
  resolveCourseProgram,
  saveLocalCourseSchedule,
  saveLocalPdfReportSettings,
} from './utils/courseSchedule';
import {
  fetchLiveBroadcastAttendanceFromSpokeSheets,
  getLocalLiveBroadcastRecords,
} from './utils/liveBroadcastAttendance';
import {
  VideoLesson,
  VideoStudentProgress,
  fetchTelegramUsers,
  fetchVideoLessonsFromSheets,
  fetchStudentVideoProgress,
  getLocalVideoLessons,
  getLocalVideoProgressMap,
  saveLocalVideoLessons,
} from './video/videoSheets';
import { sheetService as writingSheetService } from './arWriting/services/sheetService';
import { DrawingTemplate, BoardStyle, GuideColor } from './arWriting/types/drawing';
import {
  ARRewardTier,
  getStoredARRewards,
  saveStoredARRewards,
  getStoredARIntroReward,
  saveStoredARIntroReward,
} from './arWriting/services/arRewardsService';
import {
  getStoredCatchARRewards,
  saveStoredCatchARRewards,
  getStoredCatchARIntroReward,
  saveStoredCatchARIntroReward,
} from './utils/catchArRewards';
import {
  fetchCurriculumFromSheets,
  fetchHomeConfigFromSheets,
  fetchHomeContentFromSheets,
  getLocalHomeContentBlocks,
  saveLocalHomeContentBlocks,
  extractHomeNavbarControls,
  extractHomeUiTexts,
  getHomeUiText,
  getLocalHomeUiTexts,
  HomeUiTextsMap,
  saveLocalHomeUiTexts,
  stripSystemHomeBlocks,
  getLocalHomeNavbarControls,
  saveLocalHomeNavbarControls,
  fetchStudentSubmissionsFromSheet,
  fetchStudentMatchingHistory,
  fetchStudentDictationHistory,
  fetchStudentCatchHistory,
  fetchStudentWritingHistory,
  saveLocalWritingSubmission,
  fetchTranslationsFromSheets,
  saveTranslationsToSheets,
  fetchMatchingExercisesFromSheets,
  fetchDictationExercisesFromSheets,
  fetchCatchExercisesFromSheets,
  fetchCatchARRewardsFromSheet,
  verifyStudentLogin,
  fetchIDRegistrants,
  getOrCreateDeviceId,
  getFastOptionalGeolocation,
  requestMandatoryGeolocation,
  normalizeDigits,
  STORAGE_KEY_MATCHING_CURRICULUM,
  STORAGE_KEY_DICTATION_CURRICULUM,
  STORAGE_KEY_CATCH_CURRICULUM,
  DEFAULT_WEBHOOK_URL,
  DEFAULT_DRIVE_AUDIO_FOLDER_ID,
  STUDENT_AUDIO_DRIVE_FOLDER_ID,
  updateIDRegistrantLangInSheet,
} from './utils/googleSheets';
import {
  SupportedLang,
  TranslationItem,
  getStoredLanguage,
  setStoredLanguage,
  getStoredTranslations,
  saveStoredTranslations,
  getTranslatedString,
  getTranslatedMatchingSubject,
  getTranslatedDictationSubject,
  getTranslatedCatchSubject,
} from './utils/translations';
import {
  formatStudentRetryBannerMessage,
  getRetryStatus,
  recordStudentRetryAttempt,
  syncStudentRetriesFromSheets,
} from './utils/retryLimit';
import {
  canAccessFullAdmin,
  canAccessLiveControl,
  canAccessPosCashier,
  clearAdminSession,
  findMatchingAdminUser,
  getStoredAdminSession,
  normalizeAdminAccessLevel,
  saveAdminSession,
} from './utils/adminAuth';
import {
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Sliders,
  BookOpen,
  Play,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Home,
  Layers,
  Award,
  ChevronDown,
  Link2,
  PenTool,
  Mic,
  List,
  Pencil,
  Target,
  Film,
  Calendar,
  UserCheck,
  Clock,
  LogIn,
  Loader2,
  Bot,
  ExternalLink,
  RefreshCw,
  Video,
  Building2,
  Archive,
  ClipboardCheck,
  LayoutGrid,
  ShieldCheck,
  AlertCircle,
  X,
} from 'lucide-react';

const STORAGE_KEY_HISTORY = 'faseeh_pronunciation_history_v1';
const STORAGE_KEY_SCORES = 'faseeh_pronunciation_scores_v1';
const STORAGE_KEY_CUSTOM = 'faseeh_custom_words_v2';
const STORAGE_KEY_SETTINGS = 'faseeh_audio_settings_v1';
const STORAGE_KEY_SHEETS = 'faseeh_sheets_config_v1';
const STORAGE_KEY_SUBMISSIONS = 'faseeh_submissions_v1';
const STORAGE_KEY_CATEGORIES = 'faseeh_categories_v2';
const STORAGE_KEY_SUBJECTS = 'faseeh_subjects_v2';
const STORAGE_KEY_STUDENT = 'faseeh_active_student_v1';

const isMobileDevicePlatform = () => {
  if (typeof navigator === 'undefined') return false;
  return (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  );
};

export default function App() {
  const [curriculum, setCurriculum] = useState<WordItem[]>(ALL_CURRICULUM);
  const [categories, setCategories] = useState<string[]>(INITIAL_CATEGORIES);
  const [subjects, setSubjects] = useState<string[]>(INITIAL_LESSON_SUBJECTS);
  const [selectedItem, setSelectedItem] = useState<WordItem>(ALL_CURRICULUM[0]);
  const [evaluation, setEvaluation] = useState<PronunciationEvaluation | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [streak, setStreak] = useState(0);

  // Separate Admin View routing (supports URL: #control / #admin, ?live=control, and ?page=pos)
  const [isAdminView, setIsAdminView] = useState(false);
  const [isLiveQuickControlView, setIsLiveQuickControlView] = useState(false);
  const pendingAdminDestRef = useRef<'full' | 'live' | 'pos'>('full');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    return getStoredAdminSession().authed;
  });
  const [adminAccessLevel, setAdminAccessLevel] = useState<1 | 2 | 3>(() => {
    return getStoredAdminSession().level;
  });
  const [adminAuthNotice, setAdminAuthNotice] = useState<string | null>(null);
  const [showAdminLoginModal, setShowAdminLoginModal] = useState(false);

  // Student View: Active Lesson Subject
  const [studentSubject, setStudentSubject] = useState<string>(
    ALL_CURRICULUM[0]?.lessonSubject || INITIAL_LESSON_SUBJECTS[0]
  );

  // Main UI Mode: 'landing' (الرئيسية التعريفية) or 'practice' (صفحة التدريب والتسجيل)
  const [currentView, setCurrentView] = useState<'landing' | 'practice'>('landing');

  // Exercise Mode: 'pronunciation', 'matching', 'dictation', 'writing', 'catch', or 'video'
  const [appMode, setAppMode] = useState<'pronunciation' | 'matching' | 'dictation' | 'writing' | 'catch' | 'video'>('pronunciation');
  const [adminInitialTab, setAdminInitialTab] = useState<
    'lessons' | 'matching' | 'dictation' | 'writing' | 'catch' | 'video' | 'marking' | 'schedule' | 'liveAttendance' | 'subscribers' | 'archive' | 'telegram' | 'email' | 'homeContent' | 'portal' | 'pdf' | 'submissions' | 'sheets' | 'aiMonitor' | 'translations' | 'translations2' | 'translations3' | 'translations4' | 'translations5'
  >('lessons');

  // Exercise 4: Arabic Writing & AR Whiteboard State
  const [writingTemplates, setWritingTemplates] = useState<DrawingTemplate[]>(() =>
    writingSheetService.getLocalTemplates()
  );
  const [selectedWritingTemplate, setSelectedWritingTemplate] = useState<DrawingTemplate | null>(null);
  const [writingBoardStyle, setWritingBoardStyle] = useState<BoardStyle>('white');
  const [writingGuideColor, setWritingGuideColor] = useState<GuideColor>('yellow');
  const [writingTemplateOpacity, setWritingTemplateOpacity] = useState<number>(0.35);
  const [writingSaveArCameraPhoto, setWritingSaveArCameraPhoto] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('arabic_calligraphy_save_ar_camera_v1');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [writingArRewards, setWritingArRewards] = useState<ARRewardTier[]>(() => getStoredARRewards());
  const [writingArIntroReward, setWritingArIntroReward] = useState<ARRewardTier>(() =>
    getStoredARIntroReward()
  );
  const [writingPreviewRewardRequest, setWritingPreviewRewardRequest] = useState<{
    tier: ARRewardTier;
    nonce: number;
  } | null>(null);

  // Matching Exercises Curriculum (Sheet: "وصل")
  const [matchingSubjects, setMatchingSubjects] = useState<MatchingLessonSubject[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MATCHING_CURRICULUM);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_MATCHING_SUBJECTS;
  });

  // Dictation Exercises Curriculum (Sheet: "كلمات")
  const [dictationSubjects, setDictationSubjects] = useState<DictationLessonSubject[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DICTATION_CURRICULUM);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_DICTATION_SUBJECTS;
  });

  // Exercise 5: AR Catch & Connect Curriculum (Sheet: "صيد") + Independent AR Rewards (Sheet: "مكافآت صيد AR")
  const [catchSubjects, setCatchSubjects] = useState<CatchLessonSubject[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CATCH_CURRICULUM);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_CATCH_SUBJECTS;
  });
  const [catchArRewards, setCatchArRewards] = useState<ARRewardTier[]>(() => getStoredCatchARRewards());
  const [catchArIntroReward, setCatchArIntroReward] = useState<ARRewardTier>(() =>
    getStoredCatchARIntroReward()
  );
  const [catchPreviewRewardRequest, setCatchPreviewRewardRequest] = useState<{
    tier: ARRewardTier;
    nonce: number;
  } | null>(null);

  const [isLessonsModalOpen, setIsLessonsModalOpen] = useState(false);
  const [isMatchingLessonsModalOpen, setIsMatchingLessonsModalOpen] = useState(false);
  const [isDictationLessonsModalOpen, setIsDictationLessonsModalOpen] = useState(false);
  const [isCatchLessonsModalOpen, setIsCatchLessonsModalOpen] = useState(false);
  const [activeMatchingSubjectId, setActiveMatchingSubjectId] = useState<string>('');
  const [activeMatchingExerciseIdx, setActiveMatchingExerciseIdx] = useState<number>(0);
  const [activeDictationSubjectId, setActiveDictationSubjectId] = useState<string>('');
  const [activeDictationExerciseIdx, setActiveDictationExerciseIdx] = useState<number>(0);
  const [activeCatchSubjectId, setActiveCatchSubjectId] = useState<string>('');
  const [activeCatchExerciseIdx, setActiveCatchExerciseIdx] = useState<number>(0);

  // Standalone Interactive Video Module State (فيديو_الأسئلة / فيديو_الإجابات / فيديو_التصحيح)
  const [videoLessons, setVideoLessons] = useState<VideoLesson[]>(() => getLocalVideoLessons());
  const [activeVideoLessonId, setActiveVideoLessonId] = useState<string>(() => getLocalVideoLessons()[0]?.id || '');
  const [videoProgressMap, setVideoProgressMap] = useState<Record<string, VideoStudentProgress>>(() =>
    getLocalVideoProgressMap('')
  );
  const [isVideoResetMode, setIsVideoResetMode] = useState(false);
  const [isVideoLessonsModalOpen, setIsVideoLessonsModalOpen] = useState(false);
  const [isVideoCorrectionModalOpen, setIsVideoCorrectionModalOpen] = useState(false);
  const [selectedVideoCorrectionTitle, setSelectedVideoCorrectionTitle] = useState<string | undefined>(
    undefined
  );

  // Modals & Registration (declared before schedule memos so currentStudent is in scope)
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalPrefill, setLoginModalPrefill] = useState<{
    name: string;
    id: string;
    error: string | null;
  }>({ name: '', id: '', error: null });
  const [currentStudent, setCurrentStudent] = useState<StudentRegistrant | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_STUDENT);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Course Groups & Daily Schedule State (مجموعات_الجدول / الجدول_اليومي)
  const [courseSchedule, setCourseSchedule] = useState<CourseScheduleData>(() =>
    getLocalCourseSchedule()
  );
  const [pdfSettings, setPdfSettings] = useState<PdfReportSettings>(() =>
    getLocalPdfReportSettings()
  );
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [schedulePreviewProgramId, setSchedulePreviewProgramId] = useState<string | undefined>(
    undefined
  );
  const [schedulePreviewClassroomId, setSchedulePreviewClassroomId] = useState<string>('');
  const [schedulePreviewCustomPlanId, setSchedulePreviewCustomPlanId] = useState<string>('');

  // Isolated Public Portal & 2-Stage Registration State (محتوى_البوابة_العامة / أسئلة_التسجيل)
  const [portalData, setPortalData] = useState<PortalPublicData>(() => getLocalPortalData());
  const [registrationQuestions, setRegistrationQuestions] = useState<RegistrationQuestion[]>(() =>
    getLocalRegistrationQuestions()
  );
  const [isRegistrationModalOpen, setIsRegistrationModalOpen] = useState(false);
  const [isUnifiedAccessOpen, setIsUnifiedAccessOpen] = useState(false);
  const [registrationPreselectedProgram, setRegistrationPreselectedProgram] = useState<string | undefined>(
    undefined
  );
  const [registrationPrefilledName, setRegistrationPrefilledName] = useState<string | undefined>(
    undefined
  );
  const [activeProgramRequestItem, setActiveProgramRequestItem] = useState<PortalContentItem | null>(
    null
  );
  const [highlightedProgramSlug, setHighlightedProgramSlug] = useState<string | undefined>(
    undefined
  );
  const handledProgramSlugRef = useRef<string | null>(null);
  const [isPortalPreview, setIsPortalPreview] = useState(false);
  const [isRefreshingStudentStage, setIsRefreshingStudentStage] = useState(false);
  const [storeData, setStoreData] = useState<StorePublicData>(() => getLocalStoreData());
  const [storeRouteMode, setStoreRouteMode] = useState<'none' | 'store' | 'orders'>('none');
  const [storeInitialProductId, setStoreInitialProductId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('product') || null;
    } catch {
      return null;
    }
  });
  const [storeEntryToast, setStoreEntryToast] = useState<string | null>(null);
  const [markingRouteMode, setMarkingRouteMode] = useState<boolean>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('page')?.toLowerCase() === 'marking' || window.location.hash.toLowerCase() === '#marking';
    } catch {
      return false;
    }
  });
  const [markingSubKey, setMarkingSubKey] = useState<string | undefined>(() => {
    try {
      return new URLSearchParams(window.location.search).get('sub') || undefined;
    } catch {
      return undefined;
    }
  });
  const [bagRouteMode, setBagRouteMode] = useState<boolean>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const pg = (sp.get('page') || '').toLowerCase();
      const h = (window.location.hash || '').toLowerCase();
      return (
        pg === 'archive-download' ||
        pg === 'student-bag' ||
        h === '#archive-download' ||
        h === '#student-bag'
      );
    } catch {
      return false;
    }
  });
  const [isPosRouteMode, setIsPosRouteMode] = useState<boolean>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const pg = (sp.get('page') || '').toLowerCase();
      const h = (window.location.hash || '').toLowerCase();
      const p = (window.location.pathname || '').toLowerCase();
      return pg === 'pos' || h === '#pos' || p === '/pos';
    } catch {
      return false;
    }
  });
  const [studentCorrections, setStudentCorrections] = useState<TeacherCorrectionRecord[]>([]);
  const [isStudentCorrectionsModalOpen, setIsStudentCorrectionsModalOpen] = useState(false);
  const [telegramLinkedStudentIds, setTelegramLinkedStudentIds] = useState<Set<string>>(
    () => new Set()
  );
  const [showTodayLessonsInCard, setShowTodayLessonsInCard] = useState(false);

  const activeStudentProgramId = isAdminAuthenticated
    ? schedulePreviewProgramId
    : currentStudent?.programId;

  const activeStudentClassroomId = isAdminAuthenticated
    ? (schedulePreviewClassroomId || undefined)
    : currentStudent?.classroomId;

  const activeScheduleOptions = useMemo(
    () => ({
      studentId: isAdminAuthenticated ? undefined : currentStudent?.id,
      customPlanId: isAdminAuthenticated
        ? schedulePreviewCustomPlanId || undefined
        : undefined,
      includeDisabledCustom: isAdminAuthenticated,
    }),
    [isAdminAuthenticated, currentStudent?.id, schedulePreviewCustomPlanId]
  );

  const activeScopedSchedule = useMemo(
    () =>
      getScheduleForProgram(
        courseSchedule,
        activeStudentProgramId,
        activeStudentClassroomId,
        activeScheduleOptions
      ),
    [courseSchedule, activeStudentProgramId, activeStudentClassroomId, activeScheduleOptions]
  );

  // Daily Class Attendance Check-in State (سجل_الحضور)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() =>
    getLocalAttendanceRecords()
  );
  const [liveBroadcastAttendance, setLiveBroadcastAttendance] = useState<LiveBroadcastAttendanceRecord[]>(() =>
    getLocalLiveBroadcastRecords()
  );
  const [isSyncingLiveBroadcast, setIsSyncingLiveBroadcast] = useState(false);
  const [isCheckingInAttendance, setIsCheckingInAttendance] = useState(false);
  const [attendanceFeedback, setAttendanceFeedback] = useState<{
    type: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);

  const todayScheduleSummary = useMemo(
    () =>
      getTodayScheduleSummary(
        courseSchedule,
        undefined,
        activeStudentProgramId,
        isAdminAuthenticated,
        activeStudentClassroomId,
        activeScheduleOptions.studentId,
        activeScheduleOptions.customPlanId
      ),
    [
      courseSchedule,
      activeStudentProgramId,
      isAdminAuthenticated,
      activeStudentClassroomId,
      activeScheduleOptions,
    ]
  );

  const hasTodayScheduleLesson = useMemo(() => {
    if (todayScheduleSummary.isProgramEnded) return false;
    const tIso = getTodayLocalISO();
    return activeScopedSchedule.scopedSchedule.days.some(
      (d) => d.date === tIso && ((d.groupIds && d.groupIds.length > 0) || Boolean(d.groupId))
    );
  }, [activeScopedSchedule.scopedSchedule.days, todayScheduleSummary.isProgramEnded]);

  const storeCartCount = useMemo(() => {
    return getLocalStoreCart().reduce((sum, item) => sum + (item.qty || 1), 0);
  }, [storeRouteMode, isPortalPreview, currentView]);

  const isStudentTelegramLinked = useMemo(() => {
    if (!currentStudent?.id) return false;
    return (
      Boolean(currentStudent.telegramLinked) ||
      telegramLinkedStudentIds.has(normalizeDigits(currentStudent.id))
    );
  }, [currentStudent, telegramLinkedStudentIds]);

  const [showWelcomeBanner, setShowWelcomeBanner] = useState(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Home Page Branding & Dynamic Social Media Links (Sheet: "الرئيسية")
  const [homeConfig, setHomeConfig] = useState<HomeBrandConfig | null>(() => {
    try {
      const cached = localStorage.getItem('faseeh_cached_home_config');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  // Dynamic Home Page Content Blocks (Sheet: "محتوى_الرئيسية")
  const [homeContentBlocks, setHomeContentBlocks] = useState<HomeContentBlock[]>(() =>
    stripSystemHomeBlocks(getLocalHomeContentBlocks())
  );
  const [homeNavbarControls, setHomeNavbarControls] = useState<HomeNavbarControls>(() =>
    getLocalHomeNavbarControls()
  );
  const [homeUiTexts, setHomeUiTexts] = useState<HomeUiTextsMap>(() => getLocalHomeUiTexts());

  // Dedicated Student Evaluation History (from sheet "answers 1")
  const [studentHistory, setStudentHistory] = useState<PracticeHistoryItem[]>([]);
  const [isSyncingAnswers1, setIsSyncingAnswers1] = useState(false);

  // Student Matching Exercise History (from sheet "answers 2")
  const [matchingHistory, setMatchingHistory] = useState<MatchingHistoryItem[]>([]);
  const [isSyncingMatching, setIsSyncingMatching] = useState(false);

  // Student Dictation Exercise History (from sheet "answers 3")
  const [dictationHistory, setDictationHistory] = useState<DictationHistoryItem[]>([]);
  const [isSyncingDictation, setIsSyncingDictation] = useState(false);

  // Student AR Catch Exercise History (from sheet "اجابات صيد")
  const [catchHistory, setCatchHistory] = useState<CatchHistoryItem[]>([]);
  const [isSyncingCatch, setIsSyncingCatch] = useState(false);

  // Student Writing Exercise History (from sheet "answers 4")
  const [writingHistory, setWritingHistory] = useState<WritingHistoryItem[]>([]);

  // Scores map: wordId -> score
  const [scoresMap, setScoresMap] = useState<Record<string, number>>({});
  // Practice History
  const [history, setHistory] = useState<PracticeHistoryItem[]>([]);

  // Submission status for current exercise
  const [isCurrentAnswerSubmitted, setIsCurrentAnswerSubmitted] = useState(false);
  const [pronunciationRetryNonce, setPronunciationRetryNonce] = useState(0);
  const [matchingRetryNonce, setMatchingRetryNonce] = useState(0);
  const [dictationRetryNonce, setDictationRetryNonce] = useState(0);
  const [catchRetryNonce, setCatchRetryNonce] = useState(0);
  const [pronunciationRetryBanner, setPronunciationRetryBanner] = useState<{ nonce: number; message: string } | null>(null);
  const [matchingRetryBanner, setMatchingRetryBanner] = useState<{ nonce: number; message: string } | null>(null);
  const [dictationRetryBanner, setDictationRetryBanner] = useState<{ nonce: number; message: string } | null>(null);
  const [catchRetryBanner, setCatchRetryBanner] = useState<{ nonce: number; message: string } | null>(null);

  // Google Sheets Config (Defaulted to verified Webhook URL for seamless cross-device sync)
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig>({
    enabled: true,
    webhookUrl: DEFAULT_WEBHOOK_URL,
    autoSync: true,
    syncCurriculumFromSheets: true,
    teacherDriveFolderId: DEFAULT_DRIVE_AUDIO_FOLDER_ID,
    studentDriveFolderId: STUDENT_AUDIO_DRIVE_FOLDER_ID,
    driveFolderId: DEFAULT_DRIVE_AUDIO_FOLDER_ID,
  });

  // Student Submissions Log
  const [submissions, setSubmissions] = useState<StudentSubmissionRecord[]>([]);

  // Translations & Language State (Supported: 'ar' | 'th' | 'en')
  const [currentLang, setCurrentLang] = useState<SupportedLang>(getStoredLanguage);
  const [translations, setTranslations] = useState<TranslationItem[]>(getStoredTranslations);

  const t = (id: string, fallbackAr?: string): string => {
    return getTranslatedString(id, currentLang, translations, fallbackAr);
  };

  const handleSelectLang = (lang: SupportedLang) => {
    setCurrentLang(lang);
    setStoredLanguage(lang);
    if (currentStudent?.id) {
      const updated = { ...currentStudent, preferredLang: lang };
      setCurrentStudent(updated);
      try {
        localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(updated));
      } catch {}
      if (sheetsConfig.webhookUrl) {
        void updateIDRegistrantLangInSheet(
          sheetsConfig.webhookUrl,
          currentStudent.id,
          lang
        );
      }
    }
  };

  const handleUpdateTranslations = async (
    items: TranslationItem[]
  ): Promise<{ success: boolean; message: string }> => {
    setTranslations(items);
    saveStoredTranslations(items);

    // Sync any sheet "الرئيسية" Arabic edits into homeConfig immediately (allowing clean empty strings)
    const titleItem = items.find((i) => i.id === 'nav_platform_title');
    const subtitleItem = items.find((i) => i.id === 'nav_platform_subtitle');
    const cardTitleItem = items.find((i) => i.id === 'home_card_title');
    const cardSubtitleItem = items.find((i) => i.id === 'home_card_subtitle');
    const extra1Item = items.find((i) => i.id === 'home_card_extra1');
    const extra2Item = items.find((i) => i.id === 'home_card_extra2');
    const extra3Item = items.find((i) => i.id === 'home_card_extra3');

    setHomeConfig((prev) => {
      const updated: HomeBrandConfig = {
        title: titleItem !== undefined ? titleItem.ar : (prev?.title || ''),
        subtitle: subtitleItem !== undefined ? subtitleItem.ar : (prev?.subtitle || ''),
        logoUrl: prev?.logoUrl || '',
        card: {
          cardLogoUrl: prev?.card?.cardLogoUrl || '',
          cardBgUrl: prev?.card?.cardBgUrl || '',
          cardTitle: cardTitleItem !== undefined ? cardTitleItem.ar : (prev?.card?.cardTitle || ''),
          cardSubtitle: cardSubtitleItem !== undefined ? cardSubtitleItem.ar : (prev?.card?.cardSubtitle || ''),
          extraText1: extra1Item !== undefined ? extra1Item.ar : prev?.card?.extraText1,
          extraText2: extra2Item !== undefined ? extra2Item.ar : prev?.card?.extraText2,
          extraText3: extra3Item !== undefined ? extra3Item.ar : prev?.card?.extraText3,
        },
        socialLinks: prev?.socialLinks || [],
        adminUsers: prev?.adminUsers || [],
      };
      try {
        localStorage.setItem('faseeh_cached_home_config', JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // Sync any curriculum meaning/makhraj updates (Columns 6 & 7)
    setCurriculum((prev) => {
      let changed = false;
      const next = prev.map((w) => {
        const meaningItem = items.find((i) => i.id === `lesson_${w.word}_meaning`);
        const makhrajItem = items.find((i) => i.id === `lesson_${w.word}_makhraj`);
        const newMeaning = meaningItem && meaningItem.ar !== undefined ? meaningItem.ar : w.meaning;
        const newMakhraj = makhrajItem && makhrajItem.ar !== undefined ? makhrajItem.ar : w.makhrajTip;
        if (newMeaning !== w.meaning || newMakhraj !== w.makhrajTip) {
          changed = true;
          return { ...w, meaning: newMeaning, makhrajTip: newMakhraj };
        }
        return w;
      });
      if (changed) {
        try {
          localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
        } catch {}
      }
      return changed ? next : prev;
    });

    if (sheetsConfig.webhookUrl && sheetsConfig.webhookUrl.trim().startsWith('http')) {
      try {
        const res = await saveTranslationsToSheets(sheetsConfig.webhookUrl, items);
        return res;
      } catch (err: any) {
        console.warn('Error saving translations to Google Sheets:', err);
        return {
          success: false,
          message: 'تم الحفظ محلياً، وتعذرت المزامنة مع ورقة الترجمة: ' + (err?.message || ''),
        };
      }
    }

    return {
      success: true,
      message: 'تم حفظ كافة الترجمات محلياً بنجاح وتفعيلها في واجهة الطلاب!',
    };
  };

  const syncWritingARRewardsFromCloud = async (overrideUrl?: string) => {
    const activeUrl = overrideUrl || sheetsConfig.webhookUrl;
    if (activeUrl) writingSheetService.setOverrideUrl(activeUrl);
    try {
      const rewardRes = await writingSheetService.fetchARRewardsFromSheet();
      if (rewardRes.success) {
        if (rewardRes.rewards && rewardRes.rewards.length > 0) {
          setWritingArRewards(rewardRes.rewards);
          saveStoredARRewards(rewardRes.rewards);
        }
        if (rewardRes.introReward) {
          setWritingArIntroReward(rewardRes.introReward);
          saveStoredARIntroReward(rewardRes.introReward);
        }
      }
    } catch (err) {
      console.warn('AR rewards sync notice:', err);
    }
  };

  // Full Refresh / Pull all latest data from Google Sheets into the Platform
  const handleRefreshAllFromSheets = async (): Promise<void> => {
    const url = sheetsConfig.webhookUrl;
    if (!url) {
      alert('يرجى التأكد من إدخال رابط Google Sheets Webhook أولاً في الإعدادات.');
      return;
    }

    writingSheetService.setOverrideUrl(url);

    const [currRes, homeCfg, homeContentRes, transRes, matchRes, dictRes, catchRes, catchRewardsRes, writingLessons, writingRewards, videoLessonsRes, scheduleRes, pdfRes, portalRes, regQuestionsRes, storeRes] =
      await Promise.all([
        fetchCurriculumFromSheets(url),
        fetchHomeConfigFromSheets(url),
        fetchHomeContentFromSheets(url).catch(() => null),
        fetchTranslationsFromSheets(url),
        fetchMatchingExercisesFromSheets(url),
        fetchDictationExercisesFromSheets(url),
        fetchCatchExercisesFromSheets(url),
        fetchCatchARRewardsFromSheet(url),
        writingSheetService.fetchLessonsFromSheet().catch(() => null),
        writingSheetService.fetchARRewardsFromSheet().catch(() => null),
        fetchVideoLessonsFromSheets(url).catch(() => null),
        fetchCourseScheduleFromSheets(url).catch(() => null),
        fetchPdfSettingsFromSheets(url).catch(() => null),
        fetchPortalDataFromSheets(url).catch(() => null),
        fetchRegistrationQuestionsFromSheets(url).catch(() => null),
        fetchStoreDataFromSheets(url, true).catch(() => null),
      ]);

    fetchLiveBroadcastAttendanceFromSpokeSheets(url)
      .then((lbRes) => {
        if (lbRes.records) setLiveBroadcastAttendance(lbRes.records);
      })
      .catch(() => {});

    // 1. Update curriculum from sheet "الدروس"
    if (currRes.success && currRes.curriculum && currRes.curriculum.length > 0) {
      setCurriculum(currRes.curriculum);
      if (currRes.subjects && currRes.subjects.length > 0) {
        setSubjects(currRes.subjects);
        localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(currRes.subjects));
      }
      if (currRes.categories && currRes.categories.length > 0) {
        setCategories(currRes.categories);
        localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(currRes.categories));
      }
      localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(currRes.curriculum));
    }

    // 2. Update homeConfig from sheet "الرئيسية" & dynamic blocks + navbar controls from "محتوى_الرئيسية"
    if (homeCfg) {
      setHomeConfig(homeCfg);
      localStorage.setItem('faseeh_cached_home_config', JSON.stringify(homeCfg));
      if (Array.isArray(homeCfg.contentBlocks)) {
        const cleanBlocks = stripSystemHomeBlocks(homeCfg.contentBlocks);
        const navCtrls = extractHomeNavbarControls(homeCfg.contentBlocks);
        const uiTx = extractHomeUiTexts(homeCfg.contentBlocks);
        setHomeContentBlocks(cleanBlocks);
        saveLocalHomeContentBlocks(cleanBlocks);
        setHomeNavbarControls(navCtrls);
        saveLocalHomeNavbarControls(navCtrls);
        setHomeUiTexts(uiTx);
        saveLocalHomeUiTexts(uiTx);
      }
    }
    if (homeContentRes && homeContentRes.scriptSupported && Array.isArray(homeContentRes.blocks)) {
      const cleanBlocks = stripSystemHomeBlocks(homeContentRes.blocks);
      const navCtrls = extractHomeNavbarControls(homeContentRes.blocks);
      const uiTx = extractHomeUiTexts(homeContentRes.blocks);
      setHomeContentBlocks(cleanBlocks);
      saveLocalHomeContentBlocks(cleanBlocks);
      setHomeNavbarControls(navCtrls);
      saveLocalHomeNavbarControls(navCtrls);
      setHomeUiTexts(uiTx);
      saveLocalHomeUiTexts(uiTx);
    }

    // 3. Update translations from sheet "الترجمة"
    if (transRes && Array.isArray(transRes) && transRes.length > 0) {
      setTranslations((prev) => {
        const map = new Map<string, TranslationItem>();
        prev.forEach((p) => map.set(p.id, p));
        transRes.forEach((t: any) => {
          const ex = map.get(t.id);
          if (ex) {
            map.set(t.id, {
              ...ex,
              ar: t.ar !== undefined ? t.ar : ex.ar,
              th: t.th !== undefined ? t.th : ex.th,
              en: t.en !== undefined ? t.en : ex.en,
            });
          } else if (t.id) {
            map.set(t.id, t as TranslationItem);
          }
        });
        const merged = Array.from(map.values());
        saveStoredTranslations(merged);
        return merged;
      });
    }

    // 4. Update matching curriculum from sheet "وصل"
    if (matchRes && matchRes.success && matchRes.subjects && matchRes.subjects.length > 0) {
      setMatchingSubjects(matchRes.subjects);
      try {
        localStorage.setItem(STORAGE_KEY_MATCHING_CURRICULUM, JSON.stringify(matchRes.subjects));
      } catch {}
    }

    // 5. Update dictation curriculum from sheet "كلمات"
    if (dictRes && dictRes.success && dictRes.subjects && dictRes.subjects.length > 0) {
      setDictationSubjects(dictRes.subjects);
      try {
        localStorage.setItem(STORAGE_KEY_DICTATION_CURRICULUM, JSON.stringify(dictRes.subjects));
      } catch {}
    }

    // 5B. Update AR Catch curriculum from sheet "صيد" & rewards from "مكافآت صيد AR"
    if (catchRes && catchRes.success && catchRes.subjects && catchRes.subjects.length > 0) {
      setCatchSubjects(catchRes.subjects);
      try {
        localStorage.setItem(STORAGE_KEY_CATCH_CURRICULUM, JSON.stringify(catchRes.subjects));
      } catch {}
    }
    if (catchRewardsRes && catchRewardsRes.success) {
      if (catchRewardsRes.rewards && catchRewardsRes.rewards.length > 0) {
        setCatchArRewards(catchRewardsRes.rewards);
        saveStoredCatchARRewards(catchRewardsRes.rewards);
      }
      if (catchRewardsRes.introReward) {
        setCatchArIntroReward(catchRewardsRes.introReward);
        saveStoredCatchARIntroReward(catchRewardsRes.introReward);
      }
    }

    // 6. Update writing lessons from sheet "ArabicLessons"
    if (writingLessons && writingLessons.success) {
      setWritingTemplates(writingLessons.lessons);
      writingSheetService.saveLocalTemplates(writingLessons.lessons);
      setSelectedWritingTemplate((prev) => {
        if (prev) {
          const updatedMatch = writingLessons.lessons.find((w) => w.id === prev.id);
          return updatedMatch || prev;
        }
        return null;
      });
    }

    // 7. Update AR rewards from sheet "AR Rewards"
    if (writingRewards && writingRewards.success) {
      if (writingRewards.rewards && writingRewards.rewards.length > 0) {
        setWritingArRewards(writingRewards.rewards);
        saveStoredARRewards(writingRewards.rewards);
      }
      if (writingRewards.introReward) {
        setWritingArIntroReward(writingRewards.introReward);
        saveStoredARIntroReward(writingRewards.introReward);
      }
    }

    // 8. Update interactive video lessons from sheet "فيديو_الأسئلة"
    if (videoLessonsRes && videoLessonsRes.length > 0) {
      setVideoLessons(videoLessonsRes);
      saveLocalVideoLessons(videoLessonsRes);
      setActiveVideoLessonId((prev) => prev || videoLessonsRes[0].id);
    }
    // 9. Update course groups & daily schedule from sheets "مجموعات_الجدول" & "الجدول_اليومي"
    if (scheduleRes) {
      setCourseSchedule(scheduleRes);
    }
    if (pdfRes?.settings) {
      setPdfSettings(pdfRes.settings);
    }
    if (portalRes?.data) {
      setPortalData(portalRes.data);
      saveLocalPortalData(portalRes.data);
    }
    if (regQuestionsRes?.questions && regQuestionsRes.questions.length > 0) {
      setRegistrationQuestions(regQuestionsRes.questions);
      saveLocalRegistrationQuestions(regQuestionsRes.questions);
    }
    if (storeRes?.data) {
      setStoreData(storeRes.data);
      saveLocalStoreData(storeRes.data);
    }
    if (currentStudent && url) {
      fetchStudentVideoProgress(url, currentStudent.id, currentStudent.name)
        .then((vp) => {
          if (vp) setVideoProgressMap(vp);
        })
        .catch(() => {});
      fetchIDRegistrants(url)
        .then((regs) => {
          const match = regs.find((r) => normalizeDigits(r.id) === normalizeDigits(currentStudent.id));
          if (
            match &&
            (match.programId !== currentStudent.programId ||
              match.classroomId !== currentStudent.classroomId ||
              match.name !== currentStudent.name ||
              match.status !== currentStudent.status ||
              match.telegramLinked !== currentStudent.telegramLinked ||
              match.photoUrl !== currentStudent.photoUrl ||
              match.handwrittenNameUrl !== currentStudent.handwrittenNameUrl ||
              match.preferredLang !== currentStudent.preferredLang)
          ) {
            const updated = {
              ...currentStudent,
              name: match.name || currentStudent.name,
              status: match.status || currentStudent.status,
              programId: match.programId,
              classroomId: match.classroomId,
              telegramLinked: match.telegramLinked ?? currentStudent.telegramLinked,
              photoUrl: match.photoUrl,
              handwrittenNameUrl: match.handwrittenNameUrl,
              preferredLang: match.preferredLang || currentStudent.preferredLang,
            };
            setCurrentStudent(updated);
            try {
              localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(updated));
            } catch {}
          }
        })
        .catch(() => {});
      fetchTelegramUsers(url)
        .then((users) => {
          if (!Array.isArray(users)) return;
          const next = new Set<string>();
          users.forEach((u) => {
            if (u.studentId && u.chatId && u.notificationsEnabled !== false) {
              next.add(normalizeDigits(u.studentId));
            }
          });
          setTelegramLinkedStudentIds(next);
        })
        .catch(() => {});
    }
  };

  // Settings: Defaults to 'whisper' (In-Browser WebAssembly Whisper) across all devices and browsers
  const [settings, setSettings] = useState<AudioSettings>({
    speed: 0.9,
    engine: 'browser',
    autoPlayTarget: false,
    repeatTargetTwice: false,
    preferredEvaluationMode: 'whisper',
    studentName: '',
  });

  const suppressHashChangeUntilRef = useRef<number>(0);

  // Check URL hash for admin routing and device sync on mount and hashchange
  useEffect(() => {
    const checkHash = () => {
      if (Date.now() < suppressHashChangeUntilRef.current) return;
      const hash = window.location.hash;
      const path = window.location.pathname.toLowerCase();

      // Check for mobile/tablet sync payload (#sync=...)
      if (hash.startsWith('#sync=')) {
        try {
          const raw = decodeURIComponent(hash.substring(6));
          const parsed = JSON.parse(raw);

          // Format 1: Ultra-compact format ({ cw: [...], cs: [...], cc: [...] }) for instant QR & short link
          if (parsed && Array.isArray(parsed.cw)) {
            const restoredCustomWords: WordItem[] = parsed.cw.map((cwItem: any) => ({
              id: cwItem.id || `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              word: cwItem.w || '',
              plainWord: cwItem.p || cwItem.w || '',
              meaning: cwItem.m || '',
              category: cwItem.c || 'أخرى',
              lessonSubject: cwItem.s || 'دروس إضافية',
              audioUrl: cwItem.a || undefined,
              autoReadText: cwItem.t || undefined,
              imageUrl: cwItem.img || undefined,
              makhrajTip: cwItem.tip || undefined,
            }));

            // Merge with ALL_CURRICULUM
            const customIds = new Set(restoredCustomWords.map((w) => w.id));
            const mergedCurriculum = [
              ...ALL_CURRICULUM.filter((item) => !customIds.has(item.id)),
              ...restoredCustomWords,
            ];

            setCurriculum(mergedCurriculum);
            localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(mergedCurriculum));

            if (Array.isArray(parsed.cc) && parsed.cc.length > 0) {
              const mergedCats = Array.from(new Set([...INITIAL_CATEGORIES, ...parsed.cc]));
              setCategories(mergedCats);
              localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(mergedCats));
            }
            if (Array.isArray(parsed.cs) && parsed.cs.length > 0) {
              const mergedSubjs = Array.from(new Set([...INITIAL_LESSON_SUBJECTS, ...parsed.cs]));
              setSubjects(mergedSubjs);
              localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(mergedSubjs));
            }

            if (restoredCustomWords.length > 0) {
              setSelectedItem(restoredCustomWords[0]);
              setStudentSubject(restoredCustomWords[0].lessonSubject || '');
            } else if (mergedCurriculum.length > 0) {
              setSelectedItem(mergedCurriculum[0]);
              setStudentSubject(mergedCurriculum[0].lessonSubject || '');
            }

            setSyncNotice(`🎉 تمت مزامنة ${restoredCustomWords.length} درس وكلمة جديدة بنجاح إلى هذا الجهاز!`);
            window.history.replaceState(null, '', window.location.pathname);
            setTimeout(() => setSyncNotice(null), 6000);
            return;
          }

          // Format 2: Full curriculum array format
          if (parsed && Array.isArray(parsed.curriculum)) {
            setCurriculum(parsed.curriculum);
            localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(parsed.curriculum));

            if (Array.isArray(parsed.categories)) {
              setCategories(parsed.categories);
              localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(parsed.categories));
            }
            if (Array.isArray(parsed.subjects)) {
              setSubjects(parsed.subjects);
              localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(parsed.subjects));
            }
            if (parsed.curriculum.length > 0) {
              setSelectedItem(parsed.curriculum[0]);
              setStudentSubject(parsed.curriculum[0].lessonSubject || parsed.subjects?.[0] || '');
            }

            setSyncNotice(`🎉 تمت مزامنة ${parsed.curriculum.length} كلمة ودرس بنجاح إلى هذا الجهاز!`);
            window.history.replaceState(null, '', window.location.pathname);
            setTimeout(() => setSyncNotice(null), 6000);
            return;
          }
        } catch (e) {
          console.warn('Sync payload parse error:', e);
        }
      }

      const isControlRoute =
        hash.toLowerCase() === '#control' ||
        path === '/control' ||
        hash.toLowerCase() === '#admin' ||
        path === '/admin';

      const searchParams = new URLSearchParams(window.location.search);
      const pageParam = (searchParams.get('page') || '').toLowerCase();
      const isBagRoute =
        pageParam === 'archive-download' ||
        pageParam === 'student-bag' ||
        hash.toLowerCase() === '#archive-download' ||
        hash.toLowerCase() === '#student-bag';
      setBagRouteMode(isBagRoute);

      if (isBagRoute) {
        setMarkingRouteMode(false);
        setIsAdminView(false);
        setIsLiveQuickControlView(false);
        setStoreRouteMode('none');
        return;
      }

      const isMarkingRoute =
        pageParam === 'marking' ||
        hash.toLowerCase() === '#marking' ||
        path === '/marking';
      setMarkingRouteMode(isMarkingRoute);
      const subParam = searchParams.get('sub') || undefined;
      if (subParam) setMarkingSubKey(subParam);

      if (isMarkingRoute) {
        setIsAdminView(false);
        setIsLiveQuickControlView(false);
        setIsPosRouteMode(false);
        setStoreRouteMode('none');
        return;
      }

      const isPosRoute =
        pageParam === 'pos' ||
        hash.toLowerCase() === '#pos' ||
        path === '/pos';
      if (isPosRoute) {
        setStoreRouteMode('none');
        setIsAdminView(false);
        setIsLiveQuickControlView(false);
        setIsPortalPreview(false);
        setIsPosRouteMode(true);
        const session = getStoredAdminSession();
        if (session.authed) {
          setIsAdminAuthenticated(true);
          setAdminAccessLevel(session.level);
        } else {
          pendingAdminDestRef.current = 'pos';
          setShowAdminLoginModal(true);
        }
        return;
      }
      setIsPosRouteMode(false);

      const isLiveQuickRoute =
        (searchParams.get('live') || '').trim().toLowerCase() === 'control' ||
        hash.toLowerCase() === '#live-control';

      if (isLiveQuickRoute) {
        setStoreRouteMode('none');
        setIsAdminView(false);
        setIsPortalPreview(false);
        setIsPosRouteMode(false);
        setIsLiveQuickControlView(true);
        const session = getStoredAdminSession();
        if (session.authed) {
          setIsAdminAuthenticated(true);
          setAdminAccessLevel(session.level);
          if (!canAccessLiveControl(session.level)) {
            setAdminAuthNotice(
              'صلاحية حسابك مخصصة لصفحة الكاشير السريع (POS) فقط — لا يمكنك دخول شاشة التحكم السريع اليومي.'
            );
          }
        } else {
          pendingAdminDestRef.current = 'live';
          setShowAdminLoginModal(true);
        }
        return;
      }

      setIsLiveQuickControlView(false);

      const langQueryParam = (searchParams.get('lang') || '').trim().toLowerCase();
      if (langQueryParam === 'ar' || langQueryParam === 'th' || langQueryParam === 'en') {
        setCurrentLang(langQueryParam);
        setStoredLanguage(langQueryParam);
      }

      if (isControlRoute) {
        setStoreRouteMode('none');
        const session = getStoredAdminSession();
        if (session.authed) {
          setIsAdminAuthenticated(true);
          setAdminAccessLevel(session.level);
          if (!canAccessFullAdmin(session.level)) {
            pendingAdminDestRef.current = 'full';
            setIsAdminView(false);
            setAdminAuthNotice(
              session.level === 3
                ? 'صلاحية حسابك مخصصة لصفحة الكاشير السريع (POS) فقط — لا يمكنك دخول الإدارة الكاملة.'
                : 'صلاحية حسابك مخصصة لشاشة التحكم السريع اليومي فقط — لا يمكنك دخول الإدارة الكاملة.'
            );
          } else {
            setIsAdminView(true);
            setIsPortalPreview(false);
          }
        } else {
          pendingAdminDestRef.current = 'full';
          setIsAdminView(false);
          setShowAdminLoginModal(true);
        }
      } else {
        setIsAdminView(false);
        const lowerHash = hash.toLowerCase();
        const shareParam = (searchParams.get('share') || '').trim().toLowerCase();
        const productParam = (searchParams.get('product') || '').trim();
        if (lowerHash === '#store-orders' || path === '/store-orders') {
          setIsPortalPreview(true);
          setStoreRouteMode('orders');
        } else if (lowerHash === '#store' || path === '/store' || productParam) {
          setIsPortalPreview(true);
          setStoreRouteMode('store');
          if (productParam) {
            setStoreInitialProductId(productParam);
          }
        } else {
          setStoreRouteMode('none');
        }
        if (lowerHash === '#register' || shareParam === 'register') {
          setIsRegistrationModalOpen(true);
        } else if (
          lowerHash === '#access' ||
          searchParams.get('portal')?.toLowerCase() === 'access' ||
          shareParam === 'access'
        ) {
          setStoreRouteMode('none');
          setIsUnifiedAccessOpen(true);
        }
        let slugFromUrl = '';
        if (lowerHash.startsWith('#program=')) {
          slugFromUrl = decodeURIComponent(hash.slice('#program='.length)).trim();
        } else {
          const qp = searchParams.get('program');
          if (qp) slugFromUrl = qp.trim();
        }
        if (slugFromUrl) {
          setStoreRouteMode('none');
          setIsPortalPreview(true);
          handledProgramSlugRef.current = null;
          setHighlightedProgramSlug(slugFromUrl);
        }
      }
    };

    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Resolve standalone #program=<slug> deep link against portalData.items once loaded
  useEffect(() => {
    if (!highlightedProgramSlug) return;
    if (handledProgramSlugRef.current === highlightedProgramSlug) return;
    const targetSlug = highlightedProgramSlug.toLowerCase();
    const matched = (portalData.items || []).find(
      (it) =>
        it.section === 'programs' &&
        it.enabled !== false &&
        ((it.slug || '').toLowerCase() === targetSlug || it.id.toLowerCase() === targetSlug)
    );
    if (!matched) return;

    handledProgramSlugRef.current = highlightedProgramSlug;
    setStoreRouteMode('none');
    setIsUnifiedAccessOpen(false);
    setIsRegistrationModalOpen(false);
    setIsLoginModalOpen(false);
    window.setTimeout(() => {
      const el = document.getElementById(`portal-prog-${matched.slug || matched.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);

    setActiveProgramRequestItem(matched);
  }, [highlightedProgramSlug, portalData.items]);

  // Load from local storage
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(STORAGE_KEY_HISTORY);
      if (savedHistory) setHistory(JSON.parse(savedHistory));

      const savedScores = localStorage.getItem(STORAGE_KEY_SCORES);
      if (savedScores) setScoresMap(JSON.parse(savedScores));

      const savedCustom = localStorage.getItem(STORAGE_KEY_CUSTOM);
      if (savedCustom) {
        const customItems: WordItem[] = JSON.parse(savedCustom);
        setCurriculum(customItems);
        if (customItems.length > 0) {
          setSelectedItem(customItems[0]);
          setStudentSubject(customItems[0].lessonSubject || INITIAL_LESSON_SUBJECTS[0]);
        }
      }

      const savedCategories = localStorage.getItem(STORAGE_KEY_CATEGORIES);
      if (savedCategories) setCategories(JSON.parse(savedCategories));

      const savedSubjects = localStorage.getItem(STORAGE_KEY_SUBJECTS);
      if (savedSubjects) setSubjects(JSON.parse(savedSubjects));

      const savedSettings = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings);
        // Strict isolation: default to 'whisper', reset legacy 'acoustic'/'ai' cached values
        const cleanMode: EvaluationMode =
          parsed.preferredEvaluationMode === 'local' ? 'local' : 'whisper';
        setSettings({
          ...parsed,
          preferredEvaluationMode: cleanMode,
        });
      }

      const savedSheets = localStorage.getItem(STORAGE_KEY_SHEETS);
      let activeConfig: GoogleSheetsConfig = {
        enabled: true,
        webhookUrl: DEFAULT_WEBHOOK_URL,
        autoSync: true,
        syncCurriculumFromSheets: true,
        teacherDriveFolderId: DEFAULT_DRIVE_AUDIO_FOLDER_ID,
        studentDriveFolderId: STUDENT_AUDIO_DRIVE_FOLDER_ID,
        driveFolderId: DEFAULT_DRIVE_AUDIO_FOLDER_ID,
      };

      if (savedSheets) {
        try {
          const parsedSheets: GoogleSheetsConfig = JSON.parse(savedSheets);
          const teacherId =
            parsedSheets.teacherDriveFolderId || parsedSheets.driveFolderId || DEFAULT_DRIVE_AUDIO_FOLDER_ID;
          const studentId = parsedSheets.studentDriveFolderId || STUDENT_AUDIO_DRIVE_FOLDER_ID;
          const sanitizedWebhook =
            !parsedSheets.webhookUrl ||
            parsedSheets.webhookUrl.includes('AKfycbyqkLw2qbPSAEzXgaq') ||
            parsedSheets.webhookUrl.includes('AKfycbxlYR9nhzBvTc63xCSsU') ||
            parsedSheets.webhookUrl.includes('AKfycbxpOZFT1T4lWwuDmK8WYrJ0At10Fj8v4UeWUQCQun9sb90J7PoH2_C8sQNGaN4hbOqslQ') ||
            parsedSheets.webhookUrl.includes('AKfycbzlbWYra1WwqJcXpnsVKBmsZfxgugiELvnJ64gk4ya7KGHkn-H121CRsO3bKKBq3Co_cQ') ||
            parsedSheets.webhookUrl.includes('AKfycbzxrxQzzCvgmAkXqR34tY9P2jT1llG6qnMIixZRrtYl6X1t2SaOFw3IQWuXz2sxGopZ6Q')
              ? DEFAULT_WEBHOOK_URL
              : parsedSheets.webhookUrl;

          activeConfig = {
            ...activeConfig,
            ...parsedSheets,
            webhookUrl: sanitizedWebhook,
            teacherDriveFolderId: teacherId,
            studentDriveFolderId: studentId,
            driveFolderId: teacherId,
          };
        } catch (e) {
          console.warn('Error reading saved sheets config:', e);
        }
      }
      setSheetsConfig(activeConfig);

      // Auto-fetch lessons directly from sheet "الدروس" so mobile & tablet devices always get the latest curriculum
      if (activeConfig.webhookUrl && activeConfig.syncCurriculumFromSheets !== false) {
        fetchCurriculumFromSheets(activeConfig.webhookUrl)
          .then((res) => {
            if (res.success && res.curriculum && res.curriculum.length > 0) {
              setCurriculum(res.curriculum);
              if (res.subjects && res.subjects.length > 0) {
                setSubjects(res.subjects);
                localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(res.subjects));
              }
              if (res.categories && res.categories.length > 0) {
                setCategories(res.categories);
                localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(res.categories));
              }
              localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(res.curriculum));

              // If current item is not in fetched curriculum, update selected item
              setSelectedItem((prev) => {
                const found = res.curriculum!.find((item) => item.id === prev?.id || item.word === prev?.word);
                return found || res.curriculum![0];
              });
              if (res.curriculum[0]?.lessonSubject) {
                setStudentSubject((prev) => {
                  if (res.subjects?.includes(prev)) return prev;
                  return res.curriculum![0].lessonSubject || prev;
                });
              }

              // Silent sync: removed top toast as requested by the user
            }
          })
          .catch((err) => {
            console.warn('Auto-sync from Google Sheets on startup notice:', err);
          });
      }

      // Fetch Home tab configuration in parallel immediately (branding, dynamic social links & content blocks)
      if (activeConfig.webhookUrl) {
        fetchHomeConfigFromSheets(activeConfig.webhookUrl)
          .then((cfg) => {
            if (cfg) {
              setHomeConfig(cfg);
              try {
                localStorage.setItem('faseeh_cached_home_config', JSON.stringify(cfg));
              } catch {}
              if (Array.isArray(cfg.contentBlocks)) {
                const cleanBlocks = stripSystemHomeBlocks(cfg.contentBlocks);
                const navCtrls = extractHomeNavbarControls(cfg.contentBlocks);
                const uiTx = extractHomeUiTexts(cfg.contentBlocks);
                setHomeContentBlocks(cleanBlocks);
                saveLocalHomeContentBlocks(cleanBlocks);
                setHomeNavbarControls(navCtrls);
                saveLocalHomeNavbarControls(navCtrls);
                setHomeUiTexts(uiTx);
                saveLocalHomeUiTexts(uiTx);
              } else {
                fetchHomeContentFromSheets(activeConfig.webhookUrl)
                  .then((res) => {
                    if (res && res.scriptSupported && Array.isArray(res.blocks)) {
                      const cleanBlocks = stripSystemHomeBlocks(res.blocks);
                      const navCtrls = extractHomeNavbarControls(res.blocks);
                      const uiTx = extractHomeUiTexts(res.blocks);
                      setHomeContentBlocks(cleanBlocks);
                      saveLocalHomeContentBlocks(cleanBlocks);
                      setHomeNavbarControls(navCtrls);
                      saveLocalHomeNavbarControls(navCtrls);
                      setHomeUiTexts(uiTx);
                      saveLocalHomeUiTexts(uiTx);
                    }
                  })
                  .catch(() => {});
              }

              // Sync sheet "الرئيسية" Arabic source texts into translations dictionary
              setTranslations((prev) => {
                return prev.map((item) => {
                  if (item.id === 'nav_platform_title' && cfg.title !== undefined) {
                    return { ...item, ar: cfg.title };
                  }
                  if (item.id === 'nav_platform_subtitle' && cfg.subtitle !== undefined) {
                    return { ...item, ar: cfg.subtitle };
                  }
                  if (item.id === 'home_card_title' && cfg.card?.cardTitle !== undefined) {
                    return { ...item, ar: cfg.card.cardTitle };
                  }
                  if (item.id === 'home_card_subtitle' && cfg.card?.cardSubtitle !== undefined) {
                    return { ...item, ar: cfg.card.cardSubtitle };
                  }
                  if (item.id === 'home_card_extra1' && cfg.card?.extraText1 !== undefined) {
                    return { ...item, ar: cfg.card.extraText1 };
                  }
                  if (item.id === 'home_card_extra2' && cfg.card?.extraText2 !== undefined) {
                    return { ...item, ar: cfg.card.extraText2 };
                  }
                  if (item.id === 'home_card_extra3' && cfg.card?.extraText3 !== undefined) {
                    return { ...item, ar: cfg.card.extraText3 };
                  }
                  return item;
                });
              });
            }
          })
          .catch(() => {});
      }

      // Auto-fetch translations from sheet "الترجمة"
      if (activeConfig.webhookUrl) {
        fetchTranslationsFromSheets(activeConfig.webhookUrl)
          .then((fetched) => {
            if (fetched && Array.isArray(fetched) && fetched.length > 0) {
              setTranslations((prev) => {
                const map = new Map<string, TranslationItem>();
                prev.forEach((p) => map.set(p.id, p));
                fetched.forEach((t: any) => {
                  const ex = map.get(t.id);
                  if (ex) {
                    map.set(t.id, {
                      ...ex,
                      ar: t.ar !== undefined ? t.ar : ex.ar,
                      th: t.th !== undefined ? t.th : ex.th,
                      en: t.en !== undefined ? t.en : ex.en,
                    });
                  } else if (t.id) {
                    map.set(t.id, {
                      id: t.id,
                      category: t.category || 'home',
                      categoryLabel: t.categoryLabel || '',
                      ar: t.ar !== undefined ? t.ar : '',
                      th: t.th !== undefined ? t.th : '',
                      en: t.en !== undefined ? t.en : '',
                    });
                  }
                });
                const merged = Array.from(map.values());
                saveStoredTranslations(merged);
                return merged;
              });
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch translations notice:', err);
          });

        // Auto-fetch matching exercises from sheet "وصل"
        fetchMatchingExercisesFromSheets(activeConfig.webhookUrl)
          .then((mRes) => {
            if (mRes && mRes.success && mRes.subjects && mRes.subjects.length > 0) {
              setMatchingSubjects(mRes.subjects);
              try {
                localStorage.setItem(STORAGE_KEY_MATCHING_CURRICULUM, JSON.stringify(mRes.subjects));
              } catch {}
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch matching notice:', err);
          });

        // Auto-fetch dictation exercises from sheet "كلمات"
        fetchDictationExercisesFromSheets(activeConfig.webhookUrl)
          .then((dRes) => {
            if (dRes && dRes.success && dRes.subjects && dRes.subjects.length > 0) {
              setDictationSubjects(dRes.subjects);
              try {
                localStorage.setItem(STORAGE_KEY_DICTATION_CURRICULUM, JSON.stringify(dRes.subjects));
              } catch {}
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch dictation notice:', err);
          });

        // Auto-fetch AR Catch exercises from sheet "صيد" & rewards from "مكافآت صيد AR"
        fetchCatchExercisesFromSheets(activeConfig.webhookUrl)
          .then((cRes) => {
            if (cRes && cRes.success && cRes.subjects && cRes.subjects.length > 0) {
              setCatchSubjects(cRes.subjects);
              try {
                localStorage.setItem(STORAGE_KEY_CATCH_CURRICULUM, JSON.stringify(cRes.subjects));
              } catch {}
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch catch notice:', err);
          });

        fetchCatchARRewardsFromSheet(activeConfig.webhookUrl)
          .then((crRes) => {
            if (crRes && crRes.success) {
              if (crRes.rewards && crRes.rewards.length > 0) {
                setCatchArRewards(crRes.rewards);
                saveStoredCatchARRewards(crRes.rewards);
              }
              if (crRes.introReward) {
                setCatchArIntroReward(crRes.introReward);
                saveStoredCatchARIntroReward(crRes.introReward);
              }
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch catch AR rewards notice:', err);
          });

        // Auto-fetch writing lessons ("ArabicLessons") and AR rewards ("AR Rewards")
        writingSheetService.setOverrideUrl(activeConfig.webhookUrl);
        writingSheetService
          .fetchLessonsFromSheet()
          .then((wRes) => {
            if (wRes && wRes.success) {
              setWritingTemplates(wRes.lessons);
              writingSheetService.saveLocalTemplates(wRes.lessons);
              setSelectedWritingTemplate((prev) => {
                if (prev) {
                  const found = wRes.lessons.find((w) => w.id === prev.id);
                  return found || prev;
                }
                return null;
              });
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch writing lessons notice:', err);
          });

        writingSheetService
          .fetchARRewardsFromSheet()
          .then((rRes) => {
            if (rRes && rRes.success) {
              if (rRes.rewards && rRes.rewards.length > 0) {
                setWritingArRewards(rRes.rewards);
                saveStoredARRewards(rRes.rewards);
              }
              if (rRes.introReward) {
                setWritingArIntroReward(rRes.introReward);
                saveStoredARIntroReward(rRes.introReward);
              }
            }
          })
          .catch((err) => {
            console.warn('Auto-fetch AR rewards notice:', err);
          });

        // Auto-fetch Interactive Video lessons ("فيديو_الأسئلة")
        fetchVideoLessonsFromSheets(activeConfig.webhookUrl)
          .then((vLessons) => {
            if (vLessons && vLessons.length > 0) {
              setVideoLessons(vLessons);
              setActiveVideoLessonId((prev) => prev || vLessons[0].id);
            }
          })
          .catch(() => {});

        // Auto-fetch Course Groups & Daily Schedule ("مجموعات_الجدول" / "الجدول_اليومي")
        fetchCourseScheduleFromSheets(activeConfig.webhookUrl)
          .then((sched) => {
            if (sched) setCourseSchedule(sched);
          })
          .catch(() => {});

        // Auto-fetch End-of-Program PDF & Certificate Settings ("إعدادات_PDF")
        fetchPdfSettingsFromSheets(activeConfig.webhookUrl)
          .then((res) => {
            if (res?.settings) setPdfSettings(res.settings);
          })
          .catch(() => {});

        // Auto-fetch Public Showcase Portal & Registration Questions ("محتوى_البوابة_العامة" & "أسئلة_التسجيل")
        fetchPortalDataFromSheets(activeConfig.webhookUrl)
          .then((pd) => {
            if (pd?.data) {
              setPortalData(pd.data);
              saveLocalPortalData(pd.data);
            }
          })
          .catch(() => {});
        fetchRegistrationQuestionsFromSheets(activeConfig.webhookUrl)
          .then((rq) => {
            if (rq?.questions && rq.questions.length > 0) {
              setRegistrationQuestions(rq.questions);
              saveLocalRegistrationQuestions(rq.questions);
            }
          })
          .catch(() => {});

        // Auto-fetch Storefront Settings, Catalog & Unified Program Data ("متجر_*")
        fetchStoreDataFromSheets(activeConfig.webhookUrl, false)
          .then((st) => {
            if (st?.data) {
              setStoreData(st.data);
              saveLocalStoreData(st.data);
            }
          })
          .catch(() => {});
      }

      const savedSubmissions = localStorage.getItem(STORAGE_KEY_SUBMISSIONS);
      if (savedSubmissions) setSubmissions(JSON.parse(savedSubmissions));

      const savedStudent = localStorage.getItem(STORAGE_KEY_STUDENT);
      if (savedStudent) {
        try {
          const parsed = JSON.parse(savedStudent);
          setCurrentStudent(parsed);
          if (parsed?.name) {
            setSettings((prev) => ({ ...prev, studentName: parsed.name }));
          }
          if (parsed?.id && parsed?.name && activeConfig.webhookUrl) {
            fetchStudentSubmissionsFromSheet(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((sh) => {
                if (sh && sh.length > 0) setStudentHistory(sh);
              })
              .catch(() => {});
            fetchStudentMatchingHistory(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((mh) => {
                if (mh && mh.length > 0) setMatchingHistory(mh);
              })
              .catch(() => {});
            fetchStudentDictationHistory(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((dh) => {
                if (dh && dh.length > 0) setDictationHistory(dh);
              })
              .catch(() => {});
            fetchStudentCatchHistory(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((ch) => {
                if (ch && ch.length > 0) setCatchHistory(ch);
              })
              .catch(() => {});
            fetchStudentWritingHistory(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((wh) => {
                if (wh && wh.length > 0) setWritingHistory(wh);
              })
              .catch(() => {});
            fetchStudentVideoProgress(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((vp) => {
                if (vp) setVideoProgressMap(vp);
              })
              .catch(() => {});
            syncStudentRetriesFromSheets(activeConfig.webhookUrl, parsed).catch(() => {});
            fetchAttendanceRecordsFromSheets(activeConfig.webhookUrl, { studentId: parsed.id })
              .then((attRes) => {
                if (attRes.records) setAttendanceRecords(getLocalAttendanceRecords());
              })
              .catch(() => {});
            setIsSyncingLiveBroadcast(true);
            fetchLiveBroadcastAttendanceFromSpokeSheets(activeConfig.webhookUrl, {
              studentId: parsed.id,
              studentName: parsed.name,
            })
              .then((lbRes) => {
                if (lbRes.records) setLiveBroadcastAttendance(getLocalLiveBroadcastRecords());
              })
              .catch(() => {})
              .finally(() => setIsSyncingLiveBroadcast(false));
            fetchStudentMarkingCorrections(activeConfig.webhookUrl, parsed.id, parsed.name)
              .then((corrs) => {
                setStudentCorrections(corrs);
              })
              .catch(() => {});
            // Silent refresh of student profile (programId / status / name / requireLocation) from ID registrants
            fetchIDRegistrants(activeConfig.webhookUrl)
              .then(async (regs) => {
                const match = regs.find(
                  (r) => normalizeDigits(r.id) === normalizeDigits(parsed.id)
                );
                if (!match) return;

                const rawMatchStatus = String(match.status || '').trim().toLowerCase();
                if (
                  rawMatchStatus === 'معطل' ||
                  rawMatchStatus === 'معطّل' ||
                  rawMatchStatus === 'لا' ||
                  rawMatchStatus === 'no' ||
                  rawMatchStatus === 'false' ||
                  rawMatchStatus === 'disabled'
                ) {
                  setCurrentStudent(null);
                  try {
                    localStorage.removeItem(STORAGE_KEY_STUDENT);
                  } catch {}
                  setLoginModalPrefill({
                    name: match.name || parsed.name,
                    id: match.id || parsed.id,
                    error: 'تم تعطيل هذا الحساب. يرجى التواصل مع الإدارة.',
                  });
                  setIsLoginModalOpen(true);
                  return;
                }

                // Enforce mandatory geolocation on restored sessions too
                if (match.requireLocation) {
                  const sessionVerifiedKey = `faseeh_loc_ok_${normalizeDigits(match.id)}`;
                  let alreadyVerifiedThisTab = false;
                  try {
                    alreadyVerifiedThisTab = sessionStorage.getItem(sessionVerifiedKey) === '1';
                  } catch {}

                  if (!parsed.requireLocation || !alreadyVerifiedThisTab) {
                    const deviceId = getOrCreateDeviceId();
                    let geo = await getFastOptionalGeolocation(1500);
                    if (geo.lat === null || geo.lng === null) {
                      const mandatory = await requestMandatoryGeolocation(7000);
                      geo = { lat: mandatory.lat, lng: mandatory.lng };
                    }
                    if (geo.lat !== null && geo.lng !== null) {
                      const recheck = await verifyStudentLogin(
                        activeConfig.webhookUrl,
                        match.name,
                        match.id,
                        { deviceId, lat: geo.lat, lng: geo.lng }
                      );
                      if (recheck.success && recheck.student) {
                        try {
                          sessionStorage.setItem(sessionVerifiedKey, '1');
                        } catch {}
                        setCurrentStudent(recheck.student);
                        try {
                          localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(recheck.student));
                        } catch {}
                        return;
                      }
                    }

                    // Mandatory location could not be verified -> require fresh login with location prompt
                    setCurrentStudent(null);
                    try {
                      localStorage.removeItem(STORAGE_KEY_STUDENT);
                      sessionStorage.removeItem(sessionVerifiedKey);
                    } catch {}
                    setLoginModalPrefill({
                      name: match.name || parsed.name,
                      id: match.id || parsed.id,
                      error:
                        'تحديد الموقع الجغرافي إجباري لحسابك. يرجى السماح بصلاحية الموقع وإعادة الدخول.',
                    });
                    setIsLoginModalOpen(true);
                    return;
                  }
                }

                if (
                  match.programId !== parsed.programId ||
                  match.classroomId !== parsed.classroomId ||
                  match.name !== parsed.name ||
                  match.status !== parsed.status ||
                  Boolean(match.requireLocation) !== Boolean(parsed.requireLocation) ||
                  match.photoUrl !== parsed.photoUrl ||
                  match.handwrittenNameUrl !== parsed.handwrittenNameUrl
                ) {
                  const updated = {
                    ...parsed,
                    name: match.name || parsed.name,
                    status: match.status || parsed.status,
                    requireLocation: Boolean(match.requireLocation),
                    programId: match.programId,
                    classroomId: match.classroomId,
                    photoUrl: match.photoUrl,
                    handwrittenNameUrl: match.handwrittenNameUrl,
                  };
                  setCurrentStudent(updated);
                  try {
                    localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(updated));
                  } catch {}
                }
              })
              .catch(() => {});
          }
        } catch (e) {}
      } else {
        fetchStudentMatchingHistory('', '', '')
          .then((mh) => {
            if (mh && mh.length > 0) setMatchingHistory(mh);
          })
          .catch(() => {});
        fetchStudentDictationHistory('', '', '')
          .then((dh) => {
            if (dh && dh.length > 0) setDictationHistory(dh);
          })
          .catch(() => {});
        fetchStudentCatchHistory('', '', '')
          .then((ch) => {
            if (ch && ch.length > 0) setCatchHistory(ch);
          })
          .catch(() => {});
        fetchStudentWritingHistory('', '', '')
          .then((wh) => {
            if (wh && wh.length > 0) setWritingHistory(wh);
          })
          .catch(() => {});
        setVideoProgressMap(getLocalVideoProgressMap(''));
      }

      // URL Auto-Login (?student_id=...&student_name=... OR ?username=...&sheet_number=... OR ?name=...&id=...) & Optional ?mode=video
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const urlName = (
          searchParams.get('student_name') ||
          searchParams.get('subscriber_name') ||
          searchParams.get('username') ||
          searchParams.get('name') ||
          searchParams.get('student') ||
          ''
        ).trim();
        const urlId = normalizeDigits(
          searchParams.get('student_id') ||
            searchParams.get('subscriber_id') ||
            searchParams.get('sheet_number') ||
            searchParams.get('sheetNumber') ||
            searchParams.get('id') ||
            ''
        );
        const urlMode = (searchParams.get('mode') || '').trim().toLowerCase();

        if (urlMode === 'video') {
          setAppMode('video');
          setCurrentView('practice');
        }

        if (urlId || urlName) {
          // Clean credential parameters from address bar cleanly
          try {
            const cleanedUrl = new URL(window.location.href);
            [
              'student_id',
              'student_name',
              'subscriber_id',
              'subscriber_name',
              'username',
              'name',
              'student',
              'sheet_number',
              'sheetNumber',
              'id',
            ].forEach((k) => cleanedUrl.searchParams.delete(k));
            window.history.replaceState({}, document.title, cleanedUrl.pathname + cleanedUrl.search + cleanedUrl.hash);
          } catch {}

          (async () => {
            let finalName = urlName;
            if (urlId && !finalName) {
              const registrants = await fetchIDRegistrants(activeConfig.webhookUrl);
              const found = registrants.find((r) => normalizeDigits(r.id) === urlId);
              if (found) finalName = found.name;
            }
            if (finalName && urlId) {
              const deviceId = getOrCreateDeviceId();
              const geo = await getFastOptionalGeolocation(400);
              let check = await verifyStudentLogin(activeConfig.webhookUrl, finalName, urlId, {
                deviceId,
                lat: geo.lat,
                lng: geo.lng,
              });

              if (!check.success && check.errorCode === 'LOCATION_REQUIRED') {
                const mandatoryGeo = await requestMandatoryGeolocation(9500);
                if (mandatoryGeo.lat !== null && mandatoryGeo.lng !== null) {
                  check = await verifyStudentLogin(activeConfig.webhookUrl, finalName, urlId, {
                    deviceId,
                    lat: mandatoryGeo.lat,
                    lng: mandatoryGeo.lng,
                  });
                } else {
                  setLoginModalPrefill({
                    name: finalName,
                    id: urlId,
                    error:
                      mandatoryGeo.denialReason === 'permission_denied'
                        ? 'تحديد الموقع إجباري لحسابك، لكن صلاحية الموقع محظورة في المتصفح. يرجى السماح بالموقع أو فتح الرابط في Chrome/Safari.'
                        : check.error ||
                          'تحديد الموقع الجغرافي إجباري لحسابك. يرجى السماح بالوصول للموقع ثم المتابعة.',
                  });
                  setIsLoginModalOpen(true);
                  return;
                }
              }

              if (check.success && check.student) {
                try {
                  if (check.student.requireLocation) {
                    sessionStorage.setItem(`faseeh_loc_ok_${normalizeDigits(check.student.id)}`, '1');
                  }
                } catch {}
                setCurrentStudent(check.student);
                setLoginModalPrefill({ name: '', id: '', error: null });
                try {
                  localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(check.student));
                } catch {}
                setSettings((prev) => ({ ...prev, studentName: check.student!.name }));
                if (activeConfig.webhookUrl) {
                  fetchStudentVideoProgress(
                    activeConfig.webhookUrl,
                    check.student.id,
                    check.student.name
                  )
                    .then((vp) => {
                      if (vp) setVideoProgressMap(vp);
                    })
                    .catch(() => {});
                  fetchAttendanceRecordsFromSheets(activeConfig.webhookUrl, {
                    studentId: check.student.id,
                  })
                    .then((attRes) => {
                      if (attRes.records) setAttendanceRecords(getLocalAttendanceRecords());
                    })
                    .catch(() => {});
                  setIsSyncingLiveBroadcast(true);
                  fetchLiveBroadcastAttendanceFromSpokeSheets(activeConfig.webhookUrl, {
                    studentId: check.student.id,
                    studentName: check.student.name,
                  })
                    .then((lbRes) => {
                      if (lbRes.records) setLiveBroadcastAttendance(getLocalLiveBroadcastRecords());
                    })
                    .catch(() => {})
                    .finally(() => setIsSyncingLiveBroadcast(false));
                  fetchStudentMarkingCorrections(
                    activeConfig.webhookUrl,
                    check.student.id,
                    check.student.name
                  )
                    .then((corrs) => {
                      setStudentCorrections(corrs);
                    })
                    .catch(() => {});
                }
              } else if (check.error) {
                setLoginModalPrefill({
                  name: finalName,
                  id: urlId,
                  error: check.error,
                });
                setIsLoginModalOpen(true);
                setSyncNotice(check.error);
              }
            } else if (urlId || urlName) {
              setLoginModalPrefill({
                name: urlName,
                id: urlId,
                error: null,
              });
            }
          })();
        }
      } catch {}
    } catch (e) {
      console.warn('LocalStorage load error:', e);
    }
  }, []);

  // Save history and scores
  const saveHistoryItem = (item: PracticeHistoryItem) => {
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, 50);
      try {
        localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    setScoresMap((prev) => {
      const next = { ...prev, [item.wordId]: item.score };
      try {
        localStorage.setItem(STORAGE_KEY_SCORES, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const handleUpdateSettings = (newSettings: Partial<AudioSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...newSettings };
      try {
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const handleLoginSuccess = (student: StudentRegistrant) => {
    setCurrentStudent(student);
    setLoginModalPrefill({ name: '', id: '', error: null });
    setIsLoginModalOpen(false);
    setIsRegistrationModalOpen(false);
    setIsPortalPreview(false);
    try {
      if (student.requireLocation) {
        sessionStorage.setItem(`faseeh_loc_ok_${normalizeDigits(student.id)}`, '1');
      }
      localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(student));
    } catch (e) {}
    setSettings((prev) => ({ ...prev, studentName: student.name }));
    if (student?.id && student?.name && sheetsConfig.webhookUrl) {
      setIsSyncingAnswers1(true);
      fetchStudentSubmissionsFromSheet(sheetsConfig.webhookUrl, student.id, student.name)
        .then((sh) => {
          if (sh && sh.length > 0) setStudentHistory(sh);
        })
        .catch(() => {})
        .finally(() => setIsSyncingAnswers1(false));

      setIsSyncingMatching(true);
      fetchStudentMatchingHistory(sheetsConfig.webhookUrl, student.id, student.name)
        .then((mh) => {
          if (mh) setMatchingHistory(mh);
        })
        .catch(() => {})
        .finally(() => setIsSyncingMatching(false));

      setIsSyncingDictation(true);
      fetchStudentDictationHistory(sheetsConfig.webhookUrl, student.id, student.name)
        .then((dh) => {
          if (dh) setDictationHistory(dh);
        })
        .catch(() => {})
        .finally(() => setIsSyncingDictation(false));

      setIsSyncingCatch(true);
      fetchStudentCatchHistory(sheetsConfig.webhookUrl, student.id, student.name)
        .then((ch) => {
          if (ch) setCatchHistory(ch);
        })
        .catch(() => {})
        .finally(() => setIsSyncingCatch(false));

      fetchStudentWritingHistory(sheetsConfig.webhookUrl, student.id, student.name)
        .then((wh) => {
          if (wh) setWritingHistory(wh);
        })
        .catch(() => {});

      setVideoProgressMap(getLocalVideoProgressMap(student.id));
      fetchStudentVideoProgress(sheetsConfig.webhookUrl, student.id, student.name)
        .then((vp) => {
          if (vp) setVideoProgressMap(vp);
        })
        .catch(() => {});

      syncStudentRetriesFromSheets(sheetsConfig.webhookUrl, student).catch(() => {});
      fetchAttendanceRecordsFromSheets(sheetsConfig.webhookUrl, { studentId: student.id })
        .then((attRes) => {
          if (attRes.records) setAttendanceRecords(getLocalAttendanceRecords());
        })
        .catch(() => {});
      setIsSyncingLiveBroadcast(true);
      fetchLiveBroadcastAttendanceFromSpokeSheets(sheetsConfig.webhookUrl, {
        studentId: student.id,
        studentName: student.name,
      })
        .then((lbRes) => {
          if (lbRes.records) setLiveBroadcastAttendance(getLocalLiveBroadcastRecords());
        })
        .catch(() => {})
        .finally(() => setIsSyncingLiveBroadcast(false));
      fetchStudentMarkingCorrections(sheetsConfig.webhookUrl, student.id, student.name)
        .then((corrs) => {
          setStudentCorrections(corrs);
        })
        .catch(() => {});
    }
    setAttendanceFeedback(null);
  };

  const handleConfirmTodayAttendance = async () => {
    if (!currentStudent) {
      setIsLoginModalOpen(true);
      return;
    }
    if (isCheckingInAttendance) return;
    setIsCheckingInAttendance(true);
    setAttendanceFeedback(null);
    try {
      const deviceId = getOrCreateDeviceId();
      const geo = await getFastOptionalGeolocation(250);
      const progCount = normalizeCourseScheduleData(courseSchedule).programs?.length || 0;
      const fullSessionTitle =
        progCount > 1
          ? `[${todayScheduleSummary.programName}] ${todayScheduleSummary.sessionTitle}`
          : todayScheduleSummary.sessionTitle;
      const res = await checkInAttendance(sheetsConfig.webhookUrl, {
        date: todayScheduleSummary.todayISO,
        studentId: currentStudent.id,
        studentName: currentStudent.name,
        sessionTitle: fullSessionTitle,
        dayType: todayScheduleSummary.dayType,
        deviceId,
        lat: geo.lat ?? undefined,
        lng: geo.lng ?? undefined,
        scheduledTime: todayScheduleSummary.startTime,
        graceMinutes: todayScheduleSummary.graceMinutes,
        timezone: todayScheduleSummary.timezone,
        programId: todayScheduleSummary.programId,
        programName: todayScheduleSummary.programName,
        classroomId: todayScheduleSummary.classroomId || activeScopedSchedule.activeClassroom?.id,
        classroomName:
          todayScheduleSummary.classroomName || activeScopedSchedule.activeClassroom?.name,
      });
      setAttendanceRecords(getLocalAttendanceRecords());
      if (res.success) {
        setAttendanceFeedback({
          type: res.needsScriptUpdate ? 'warn' : 'success',
          text: res.message,
        });
      } else {
        setAttendanceFeedback({
          type: 'error',
          text: res.message,
        });
      }
    } finally {
      setIsCheckingInAttendance(false);
    }
  };

  const todayStudentAttendance = useMemo(() => {
    if (!currentStudent?.id) return null;
    const cleanId = normalizeDigits(currentStudent.id);
    return (
      attendanceRecords.find(
        (r) => r.date === todayScheduleSummary.todayISO && normalizeDigits(r.studentId) === cleanId
      ) || null
    );
  }, [attendanceRecords, currentStudent, todayScheduleSummary.todayISO]);

  const studentAttendanceCount = useMemo(() => {
    if (!currentStudent?.id) return 0;
    const cleanId = normalizeDigits(currentStudent.id);
    return attendanceRecords.filter(
      (r) => normalizeDigits(r.studentId) === cleanId && r.status !== 'absent'
    ).length;
  }, [attendanceRecords, currentStudent]);

  const handleLogout = () => {
    setCurrentStudent(null);
    setIsPortalPreview(false);
    setStudentHistory([]);
    setMatchingHistory([]);
    setDictationHistory([]);
    setCatchHistory([]);
    setWritingHistory([]);
    setVideoProgressMap(getLocalVideoProgressMap(''));
    setStudentCorrections([]);
    setAttendanceFeedback(null);
    try {
      localStorage.removeItem(STORAGE_KEY_STUDENT);
    } catch (e) {}
  };

  const handleRefreshCurrentStudentStage = async () => {
    if (!currentStudent || !sheetsConfig.webhookUrl || isRefreshingStudentStage) return;
    setIsRefreshingStudentStage(true);
    try {
      const regs = await fetchIDRegistrants(sheetsConfig.webhookUrl);
      const match = regs.find((r) => normalizeDigits(r.id) === normalizeDigits(currentStudent.id));
      if (match) {
        const updated: StudentRegistrant = {
          ...currentStudent,
          name: match.name || currentStudent.name,
          status: match.status || currentStudent.status,
          programId: match.programId,
          classroomId: match.classroomId,
          telegramLinked: match.telegramLinked ?? currentStudent.telegramLinked,
          photoUrl: match.photoUrl,
          handwrittenNameUrl: match.handwrittenNameUrl,
        };
        setCurrentStudent(updated);
        try {
          localStorage.setItem(STORAGE_KEY_STUDENT, JSON.stringify(updated));
        } catch {}
        const targetProg = updated.programId
          ? resolveCourseProgram(courseSchedule, updated.programId).activeProgram
          : undefined;
        const stage1CanonicalId = resolveCourseProgram(
          courseSchedule,
          portalData.settings.stage1DefaultProgramId
        ).activeProgram.id;
        if (updated.programId && targetProg && targetProg.id !== stage1CanonicalId) {
          setSyncNotice(
            `🎉 تهانينا! تم تفعيل انتقالك إلى برنامج: ${targetProg.name || updated.programId}`
          );
          setTimeout(() => setSyncNotice(null), 6000);
        } else {
          setSyncNotice('لا تزال عضويتك في القسم التمهيدي الافتراضي بانتظار اعتماد الإدارة.');
          setTimeout(() => setSyncNotice(null), 4000);
        }
      }
    } catch {
      setSyncNotice('تعذر التحقق من الحالة حالياً، يرجى المحاولة بعد قليل.');
      setTimeout(() => setSyncNotice(null), 3500);
    } finally {
      setIsRefreshingStudentStage(false);
    }
  };

  const handleUpdateSheetsConfig = (newConfig: Partial<GoogleSheetsConfig>) => {
    setSheetsConfig((prev) => {
      const next = { ...prev, ...newConfig };
      if (next.webhookUrl) {
        writingSheetService.setOverrideUrl(next.webhookUrl);
      }
      try {
        localStorage.setItem(STORAGE_KEY_SHEETS, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  // Category Management
  const handleAddCategory = (newCategory: string) => {
    setCategories((prev) => {
      if (prev.includes(newCategory)) return prev;
      const next = [...prev, newCategory];
      try {
        localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const handleRenameCategory = (oldCat: string, newCat: string) => {
    setCategories((prev) => {
      const next = prev.map((c) => (c === oldCat ? newCat : c));
      try {
        localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    setCurriculum((prev) => {
      const next = prev.map((item) =>
        item.category === oldCat ? { ...item, category: newCat } : item
      );
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const handleDeleteCategory = (catToDelete: string) => {
    setCategories((prev) => {
      const next = prev.filter((c) => c !== catToDelete);
      try {
        localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    const fallbackCat = categories.find((c) => c !== catToDelete) || 'الكلمة';
    setCurriculum((prev) => {
      const next = prev.map((item) =>
        item.category === catToDelete ? { ...item, category: fallbackCat } : item
      );
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  // Subject Management
  const handleAddSubject = (newSubject: string) => {
    setSubjects((prev) => {
      if (prev.includes(newSubject)) return prev;
      const next = [...prev, newSubject];
      try {
        localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const handleRenameSubject = (oldSubj: string, newSubj: string) => {
    setSubjects((prev) => {
      const next = prev.map((s) => (s === oldSubj ? newSubj : s));
      try {
        localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    setCurriculum((prev) => {
      const next = prev.map((item) =>
        item.lessonSubject === oldSubj ? { ...item, lessonSubject: newSubj } : item
      );
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    if (studentSubject === oldSubj) {
      setStudentSubject(newSubj);
    }
  };

  const handleDeleteSubject = (subjToDelete: string) => {
    setSubjects((prev) => {
      const next = prev.filter((s) => s !== subjToDelete);
      try {
        localStorage.setItem(STORAGE_KEY_SUBJECTS, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    setCurriculum((prev) => {
      const next = prev.filter((item) => item.lessonSubject !== subjToDelete);
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    const remainingSubjects = subjects.filter((s) => s !== subjToDelete);
    if (remainingSubjects.length > 0) {
      setStudentSubject(remainingSubjects[0]);
    }
  };

  // Add word
  const handleAddWord = (newWord: WordItem) => {
    setCurriculum((prev) => {
      const next = [newWord, ...prev];
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    setSelectedItem(newWord);
    setStudentSubject(newWord.lessonSubject);
    handleAddSubject(newWord.lessonSubject);
  };

  // Update existing word
  const handleUpdateWord = (updatedWord: WordItem) => {
    setCurriculum((prev) => {
      const next = prev.map((item) => (item.id === updatedWord.id ? updatedWord : item));
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    if (selectedItem.id === updatedWord.id) {
      setSelectedItem(updatedWord);
    }
    handleAddSubject(updatedWord.lessonSubject);
  };

  // Delete word
  const handleDeleteWord = (id: string) => {
    setCurriculum((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    if (selectedItem.id === id) {
      const remaining = curriculum.filter((item) => item.id !== id);
      if (remaining.length > 0) setSelectedItem(remaining[0]);
    }
  };

  // Reset curriculum to default
  const handleResetCurriculum = () => {
    if (confirm('هل أنت متأكد من استعادة المنهج الافتراضي؟')) {
      setCurriculum(ALL_CURRICULUM);
      setCategories(INITIAL_CATEGORIES);
      setSubjects(INITIAL_LESSON_SUBJECTS);
      setSelectedItem(ALL_CURRICULUM[0]);
      setStudentSubject(ALL_CURRICULUM[0].lessonSubject);
      try {
        localStorage.removeItem(STORAGE_KEY_CUSTOM);
        localStorage.removeItem(STORAGE_KEY_CATEGORIES);
        localStorage.removeItem(STORAGE_KEY_SUBJECTS);
      } catch (e) {}
    }
  };

  // Distinct subjects (full unfiltered list for Admin & CourseScheduleModal)
  const allSubjects = useMemo(
    () =>
      Array.from(
        new Set([
          ...subjects,
          ...curriculum.map((c) => c.lessonSubject || 'دروس عامة'),
        ])
      ),
    [subjects, curriculum]
  );

  // Strict-Hide schedule-filtered lessons across all 6 exercise types for students
  const scheduleFiltered = useMemo(
    () =>
      filterLessonsBySchedule({
        schedule: courseSchedule,
        isAdminAuthenticated,
        curriculum,
        subjects: allSubjects,
        matchingSubjects,
        dictationSubjects,
        writingTemplates,
        catchSubjects,
        videoLessons,
        programId: activeStudentProgramId,
        classroomId: activeStudentClassroomId,
        studentId: activeScheduleOptions.studentId,
        customPlanId: activeScheduleOptions.customPlanId,
      }),
    [
      courseSchedule,
      isAdminAuthenticated,
      curriculum,
      allSubjects,
      matchingSubjects,
      dictationSubjects,
      writingTemplates,
      catchSubjects,
      videoLessons,
      activeStudentProgramId,
      activeStudentClassroomId,
      activeScheduleOptions,
    ]
  );

  const visibleCurriculum = scheduleFiltered.curriculum;
  const visibleSubjects = scheduleFiltered.subjects;
  const visibleMatchingSubjects = scheduleFiltered.matchingSubjects;
  const visibleDictationSubjects = scheduleFiltered.dictationSubjects;
  const visibleWritingTemplates = scheduleFiltered.writingTemplates;
  const visibleCatchSubjects = scheduleFiltered.catchSubjects;
  const visibleVideoLessons = scheduleFiltered.videoLessons;

  const resolvedPronunciationSubject = useMemo(() => {
    if (visibleSubjects.length === 0) return '';
    return visibleSubjects.includes(studentSubject)
      ? studentSubject
      : visibleSubjects[0];
  }, [visibleSubjects, studentSubject]);

  // Words currently available under the student's selected (unlocked) subject
  const currentSubjectWords = useMemo(
    () =>
      visibleCurriculum.filter(
        (item) =>
          !resolvedPronunciationSubject ||
          (item.lessonSubject || 'دروس عامة') === resolvedPronunciationSubject
      ),
    [visibleCurriculum, resolvedPronunciationSubject]
  );
  const activeSubjectWords =
    currentSubjectWords.length > 0 ? currentSubjectWords : visibleCurriculum;

  const activeSelectedItem: WordItem | null = useMemo(() => {
    if (activeSubjectWords.length === 0) return null;
    return (
      activeSubjectWords.find((item) => item.id === selectedItem.id) ||
      activeSubjectWords[0]
    );
  }, [activeSubjectWords, selectedItem]);

  const currentIndex = activeSelectedItem
    ? activeSubjectWords.findIndex((item) => item.id === activeSelectedItem.id)
    : -1;

  const resolvedMatchingSubject = useMemo(
    () =>
      visibleMatchingSubjects.find((s) => s.id === activeMatchingSubjectId) ||
      visibleMatchingSubjects[0] ||
      null,
    [visibleMatchingSubjects, activeMatchingSubjectId]
  );
  const resolvedMatchingSubjectId = resolvedMatchingSubject?.id || '';
  const resolvedMatchingExerciseIdx =
    resolvedMatchingSubject && resolvedMatchingSubject.id === activeMatchingSubjectId
      ? activeMatchingExerciseIdx
      : 0;

  const resolvedDictationSubject = useMemo(
    () =>
      visibleDictationSubjects.find((s) => s.id === activeDictationSubjectId) ||
      visibleDictationSubjects[0] ||
      null,
    [visibleDictationSubjects, activeDictationSubjectId]
  );
  const resolvedDictationSubjectId = resolvedDictationSubject?.id || '';
  const resolvedDictationExerciseIdx =
    resolvedDictationSubject && resolvedDictationSubject.id === activeDictationSubjectId
      ? activeDictationExerciseIdx
      : 0;

  const resolvedCatchSubject = useMemo(
    () =>
      visibleCatchSubjects.find((s) => s.id === activeCatchSubjectId) ||
      visibleCatchSubjects[0] ||
      null,
    [visibleCatchSubjects, activeCatchSubjectId]
  );
  const resolvedCatchSubjectId = resolvedCatchSubject?.id || '';
  const resolvedCatchExerciseIdx =
    resolvedCatchSubject && resolvedCatchSubject.id === activeCatchSubjectId
      ? activeCatchExerciseIdx
      : 0;

  const activeSelectedWritingTemplate: DrawingTemplate | null = useMemo(() => {
    if (!selectedWritingTemplate) return null;
    return (
      visibleWritingTemplates.find((t) => t.id === selectedWritingTemplate.id) ||
      null
    );
  }, [selectedWritingTemplate, visibleWritingTemplates]);

  const resolvedVideoLessonId = useMemo(() => {
    if (visibleVideoLessons.some((l) => l.id === activeVideoLessonId)) {
      return activeVideoLessonId;
    }
    return visibleVideoLessons[0]?.id || '';
  }, [visibleVideoLessons, activeVideoLessonId]);

  // Evaluation completed
  const handleEvaluationComplete = async (
    evalResult: PronunciationEvaluation,
    audioUrl?: string,
    studentName?: string
  ) => {
    const targetWordItem = activeSelectedItem || selectedItem;
    setEvaluation(evalResult);
    if (audioUrl) setRecordedAudioUrl(audioUrl);

    // Update streak
    if (evalResult.score >= 70) {
      setStreak((prev) => prev + 1);
    } else {
      setStreak(0);
    }

    const currentStudentName = currentStudent?.name || studentName || settings.studentName || 'طالب';

    // Save to history
    saveHistoryItem({
      id: `history-${Date.now()}`,
      wordId: targetWordItem.id,
      word: targetWordItem.word,
      score: evalResult.score,
      grade: evalResult.grade,
      timestamp: Date.now(),
      spokenText: evalResult.detectedWord,
      recordedAudioUrl: audioUrl,
      studentName: currentStudentName,
      engineUsed: evalResult.engineUsed,
    });

    // Create Submission Record for Admin & Google Sheets
    const submissionRecord: StudentSubmissionRecord = {
      id: `sub-${Date.now()}`,
      studentName: currentStudentName,
      word: targetWordItem.word,
      score: evalResult.score,
      grade: evalResult.grade,
      detectedWord: evalResult.detectedWord,
      feedback: evalResult.feedback,
      engineUsed: evalResult.engineUsed,
      timestamp: Date.now(),
      syncedToSheets: false,
    };

    setSubmissions((prev) => {
      const next = [submissionRecord, ...prev].slice(0, 200);
      try {
        localStorage.setItem(STORAGE_KEY_SUBMISSIONS, JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    // Official exercise submissions are now stored exclusively in "answers 1"
    // via submitStudentAnswerToSheet when the student or teacher approves the answer.
  };

  // Scores map strictly derived from the current logged-in student's records in "answers 1"
  const studentScoresMap = useMemo(() => {
    if (!currentStudent) return {};
    const map: Record<string, number> = {};
    studentHistory.forEach((h) => {
      if (typeof h.score === 'number' && !isNaN(h.score)) {
        if (h.wordId) map[h.wordId] = h.score;
        if (h.word) {
          map[h.word] = h.score;
          const clean = h.word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim();
          map[clean] = h.score;
        }
      }
    });
    return map;
  }, [currentStudent, studentHistory]);

  const handleSelectWord = (item: WordItem, isRetry = false) => {
    setSelectedItem(item);
    if (item.lessonSubject) {
      setStudentSubject(item.lessonSubject);
    }
    setEvaluation(null);
    setRecordedAudioUrl(null);
    setIsCurrentAnswerSubmitted(false);
    if (isRetry) {
      const wordKey = `${(item.lessonSubject || studentSubject || '').trim()}::${item.word.trim()}`;
      const status = getRetryStatus('pronunciation', currentStudent, wordKey, item);
      if (status.canRetry) {
        const outcome = recordStudentRetryAttempt(
          'pronunciation',
          currentStudent,
          wordKey,
          item,
          sheetsConfig.webhookUrl
        );
        const nextNonce = pronunciationRetryNonce + 1;
        setPronunciationRetryNonce(nextNonce);
        setPronunciationRetryBanner({
          nonce: nextNonce,
          message: formatStudentRetryBannerMessage(outcome, currentStudent, t),
        });
      }
    } else {
      setPronunciationRetryBanner(null);
    }
    setAppMode('pronunciation');
    setCurrentView('practice');
    closeAllLessonModals();
  };

  const closeAllLessonModals = () => {
    setIsLessonsModalOpen(false);
    setIsMatchingLessonsModalOpen(false);
    setIsDictationLessonsModalOpen(false);
    setIsCatchLessonsModalOpen(false);
    setIsVideoLessonsModalOpen(false);
    setIsVideoCorrectionModalOpen(false);
    setIsScheduleModalOpen(false);
  };

  const handleOpenScheduledLesson = (ref: ScheduleLessonRef) => {
    closeAllLessonModals();
    const cleanTopic = (ref.topicName || '').trim();

    if (ref.exerciseType === 'pronunciation') {
      const targetWord =
        visibleCurriculum.find((w) => (w.lessonSubject || '').trim() === cleanTopic) ||
        visibleCurriculum[0];
      if (targetWord) {
        setStudentSubject(cleanTopic || targetWord.lessonSubject || '');
        handleSelectWord(targetWord, false);
        return;
      }
      openPronunciationLessonsModal();
      return;
    }

    if (ref.exerciseType === 'matching') {
      const subj =
        visibleMatchingSubjects.find((s) => (s.subjectName || '').trim() === cleanTopic) ||
        visibleMatchingSubjects[0];
      if (subj) {
        setActiveMatchingSubjectId(subj.id);
        setActiveMatchingExerciseIdx(0);
      }
      setAppMode('matching');
      setCurrentView('practice');
      return;
    }

    if (ref.exerciseType === 'dictation') {
      const subj =
        visibleDictationSubjects.find((s) => (s.subjectName || '').trim() === cleanTopic) ||
        visibleDictationSubjects[0];
      if (subj) {
        setActiveDictationSubjectId(subj.id);
        setActiveDictationExerciseIdx(0);
      }
      setAppMode('dictation');
      setCurrentView('practice');
      return;
    }

    if (ref.exerciseType === 'writing') {
      const tpl =
        visibleWritingTemplates.find(
          (t) => (t.topic || 'خط النسخ (الأساسيات)').trim() === cleanTopic
        ) || visibleWritingTemplates[0] || null;
      setSelectedWritingTemplate(tpl);
      setAppMode('writing');
      setCurrentView('practice');
      return;
    }

    if (ref.exerciseType === 'catch') {
      const subj =
        visibleCatchSubjects.find((s) => (s.subjectName || '').trim() === cleanTopic) ||
        visibleCatchSubjects[0];
      if (subj) {
        setActiveCatchSubjectId(subj.id);
        setActiveCatchExerciseIdx(0);
      }
      setAppMode('catch');
      setCurrentView('practice');
      return;
    }

    if (ref.exerciseType === 'video') {
      const vLesson =
        (ref.lessonId && visibleVideoLessons.find((v) => v.id === ref.lessonId)) ||
        visibleVideoLessons.find(
          (v) =>
            (v.title || '').trim() === cleanTopic ||
            (v.topic || '').trim() === cleanTopic
        ) ||
        visibleVideoLessons[0];
      if (vLesson) {
        setActiveVideoLessonId(vLesson.id);
        setIsVideoResetMode(false);
      }
      setAppMode('video');
      setCurrentView('practice');
    }
  };

  const openPronunciationLessonsModal = () => {
    closeAllLessonModals();
    setIsLessonsModalOpen(true);
  };

  const openMatchingLessonsModal = () => {
    closeAllLessonModals();
    if (currentStudent && sheetsConfig.webhookUrl) {
      fetchStudentMatchingHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
        .then((mh) => {
          if (mh) setMatchingHistory(mh);
        })
        .catch(() => {});
    } else {
      fetchStudentMatchingHistory('', '', '')
        .then((mh) => {
          if (mh) setMatchingHistory(mh);
        })
        .catch(() => {});
    }
    setIsMatchingLessonsModalOpen(true);
  };

  const openDictationLessonsModal = () => {
    closeAllLessonModals();
    if (currentStudent && sheetsConfig.webhookUrl) {
      fetchStudentDictationHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
        .then((dh) => {
          if (dh) setDictationHistory(dh);
        })
        .catch(() => {});
    } else {
      fetchStudentDictationHistory('', '', '')
        .then((dh) => {
          if (dh) setDictationHistory(dh);
        })
        .catch(() => {});
    }
    setIsDictationLessonsModalOpen(true);
  };

  const openCatchLessonsModal = () => {
    closeAllLessonModals();
    if (currentStudent && sheetsConfig.webhookUrl) {
      fetchStudentCatchHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
        .then((ch) => {
          if (ch) setCatchHistory(ch);
        })
        .catch(() => {});
    } else {
      fetchStudentCatchHistory('', '', '')
        .then((ch) => {
          if (ch) setCatchHistory(ch);
        })
        .catch(() => {});
    }
    setIsCatchLessonsModalOpen(true);
  };

  const openWritingExercise = () => {
    closeAllLessonModals();
    setSelectedWritingTemplate(null);
    if (currentStudent && sheetsConfig.webhookUrl) {
      fetchStudentWritingHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
        .then((wh) => {
          if (wh) setWritingHistory(wh);
        })
        .catch(() => {});
    } else {
      fetchStudentWritingHistory('', '', '')
        .then((wh) => {
          if (wh) setWritingHistory(wh);
        })
        .catch(() => {});
    }
    setAppMode('writing');
    setCurrentView('practice');
  };

  const refreshVideoLessons = async () => {
    const list = await fetchVideoLessonsFromSheets(sheetsConfig.webhookUrl);
    if (list && list.length > 0) {
      setVideoLessons(list);
      setActiveVideoLessonId((prev) => prev || list[0].id);
    }
  };

  const refreshAllVideoData = async () => {
    await refreshVideoLessons();
    if (currentStudent && sheetsConfig.webhookUrl) {
      const vp = await fetchStudentVideoProgress(
        sheetsConfig.webhookUrl,
        currentStudent.id,
        currentStudent.name
      );
      if (vp) setVideoProgressMap(vp);
    }
  };

  useEffect(() => {
    if (appMode === 'video') {
      refreshAllVideoData().catch(() => {});
    }
  }, [appMode, currentStudent?.id, sheetsConfig.webhookUrl]);

  useEffect(() => {
    if (!currentStudent?.id || !sheetsConfig.webhookUrl) return;
    let cancelled = false;
    fetchTelegramUsers(sheetsConfig.webhookUrl)
      .then((users) => {
        if (cancelled || !Array.isArray(users)) return;
        const next = new Set<string>();
        users.forEach((u) => {
          if (u.studentId && u.chatId && u.notificationsEnabled !== false) {
            next.add(normalizeDigits(u.studentId));
          }
        });
        setTelegramLinkedStudentIds(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentStudent?.id, sheetsConfig.webhookUrl]);

  const openVideoLessonsModal = () => {
    closeAllLessonModals();
    refreshAllVideoData().catch(() => {});
    setIsVideoLessonsModalOpen(true);
  };

  const handleNextWord = () => {
    if (activeSubjectWords.length === 0) return;
    const baseIdx = currentIndex >= 0 ? currentIndex : 0;
    const nextIdx = (baseIdx + 1) % activeSubjectWords.length;
    setSelectedItem(activeSubjectWords[nextIdx]);
    setEvaluation(null);
    setRecordedAudioUrl(null);
    setIsCurrentAnswerSubmitted(false);
  };

  const handlePrevWord = () => {
    if (activeSubjectWords.length === 0) return;
    const baseIdx = currentIndex >= 0 ? currentIndex : 0;
    const prevIdx = (baseIdx - 1 + activeSubjectWords.length) % activeSubjectWords.length;
    setSelectedItem(activeSubjectWords[prevIdx]);
    setEvaluation(null);
    setRecordedAudioUrl(null);
    setIsCurrentAnswerSubmitted(false);
  };

  const handleClearHistory = () => {
    if (confirm('هل أنت متأكد من مسح سجل التدريب والتقييمات؟')) {
      setHistory([]);
      setScoresMap({});
      setStreak(0);
      try {
        localStorage.removeItem(STORAGE_KEY_HISTORY);
        localStorage.removeItem(STORAGE_KEY_SCORES);
      } catch (e) {}
    }
  };

  const handleClearSubmissions = () => {
    if (confirm('هل أنت متأكد من مسح جميع استجابات ودرجات الطلاب المسجلة؟')) {
      setSubmissions([]);
      try {
        localStorage.removeItem(STORAGE_KEY_SUBMISSIONS);
      } catch (e) {}
    }
  };

  const handleImportCurriculum = (imported: WordItem[]) => {
    setCurriculum(imported);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(imported));
    } catch (e) {}
    if (imported.length > 0) {
      setSelectedItem(imported[0]);
    }
  };

  // Route to Admin or Student View with Authentication
  const handleOpenAdmin = (
    targetTab: 'lessons' | 'matching' | 'dictation' | 'writing' | 'catch' | 'video' | 'marking' | 'schedule' | 'subscribers' | 'archive' | 'telegram' | 'email' | 'homeContent' | 'portal' | 'pdf' | 'submissions' | 'sheets' | 'translations' | 'translations2' | 'translations3' | 'translations4' | 'translations5' = 'lessons'
  ) => {
    pendingAdminDestRef.current = 'full';
    setAdminInitialTab(targetTab);
    const session = getStoredAdminSession();
    if (isAdminAuthenticated || session.authed) {
      const effectiveLevel = isAdminAuthenticated ? adminAccessLevel : session.level;
      if (!canAccessFullAdmin(session.level) || !canAccessFullAdmin(effectiveLevel)) {
        setAdminAuthNotice(
          effectiveLevel === 3 || session.level === 3
            ? 'صلاحية حسابك مخصصة لصفحة الكاشير السريع (POS) فقط — لا يمكنك دخول لوحة الإدارة الكاملة.'
            : 'صلاحية حسابك مخصصة لشاشة التحكم السريع اليومي فقط — لا يمكنك دخول لوحة الإدارة الكاملة.'
        );
        return;
      }
      if (!isAdminAuthenticated) setIsAdminAuthenticated(true);
      setStoreRouteMode('none');
      setIsLiveQuickControlView(false);
      setIsAdminView(true);
      setIsPortalPreview(false);
    } else {
      setShowAdminLoginModal(true);
    }
  };

  const handleAdminLoginSuccess = (_adminName?: string, accessLevel: 1 | 2 | 3 = 2) => {
    setIsAdminAuthenticated(true);
    setAdminAccessLevel(accessLevel);
    setAdminAuthNotice(null);
    setShowAdminLoginModal(false);
    setStoreRouteMode('none');
    setIsPortalPreview(false);
    if ((pendingAdminDestRef.current === 'pos' || isPosRouteMode) && canAccessPosCashier(accessLevel)) {
      pendingAdminDestRef.current = 'full';
      setIsPosRouteMode(true);
      setIsLiveQuickControlView(false);
      setIsAdminView(false);
    } else if (
      (pendingAdminDestRef.current === 'live' || isLiveQuickControlView) &&
      canAccessLiveControl(accessLevel)
    ) {
      pendingAdminDestRef.current = 'full';
      setIsPosRouteMode(false);
      setIsLiveQuickControlView(true);
      setIsAdminView(false);
    } else if (canAccessFullAdmin(accessLevel)) {
      setIsPosRouteMode(false);
      setIsLiveQuickControlView(false);
      setIsAdminView(true);
    } else {
      setIsAdminView(false);
      if (accessLevel === 3) {
        setIsLiveQuickControlView(false);
        setIsPosRouteMode(true);
        setAdminAuthNotice('صلاحية حسابك مخصصة لصفحة الكاشير السريع (POS) فقط.');
      } else {
        setAdminAuthNotice('صلاحية حسابك مخصصة لشاشة التحكم السريع اليومي فقط.');
      }
    }
  };

  const handleAdminLogout = () => {
    setIsAdminAuthenticated(false);
    setAdminAccessLevel(2);
    clearAdminSession();
    setIsPosRouteMode(false);
    setIsLiveQuickControlView(false);
    setIsAdminView(false);
  };

  // Enforce F2:F31 admin roles & auto-evict immediately if changed to "لا" or restricted (1 or 3)
  useEffect(() => {
    if (!isAdminAuthenticated || !homeConfig?.adminUsers || homeConfig.adminUsers.length === 0) {
      return;
    }
    const currentAdminName = getStoredAdminSession().name;
    if (!currentAdminName) return;
    const matched = findMatchingAdminUser(homeConfig.adminUsers, currentAdminName);
    if (!matched) return;
    const nextLevel = normalizeAdminAccessLevel(matched.accessLevel, matched.blocked);
    if (nextLevel === 0) {
      clearAdminSession();
      setIsAdminAuthenticated(false);
      setAdminAccessLevel(2);
      setIsPosRouteMode(false);
      setIsLiveQuickControlView(false);
      setIsAdminView(false);
      setAdminAuthNotice('تم إغلاق الجلسة تلقائياً: تم إيقاف صلاحية الدخول من ورقة الرئيسية.');
      return;
    }
    setAdminAccessLevel(nextLevel);
    saveAdminSession(matched.name, nextLevel);
    if (!canAccessFullAdmin(nextLevel) && isAdminView) {
      setIsAdminView(false);
      setAdminAuthNotice(
        nextLevel === 3
          ? 'تم تحديث صلاحيتك في ورقة الرئيسية إلى صفحة الكاشير السريع (POS) فقط.'
          : 'تم تحديث صلاحيتك في ورقة الرئيسية إلى شاشة التحكم السريع اليومي فقط.'
      );
    }
    if (!canAccessLiveControl(nextLevel) && isLiveQuickControlView) {
      setIsLiveQuickControlView(false);
      setAdminAuthNotice('صلاحية حسابك (رقم 3) مخصصة لصفحة الكاشير السريع (POS) فقط.');
    }
  }, [homeConfig?.adminUsers, isAdminAuthenticated, isAdminView, isLiveQuickControlView, isPosRouteMode]);

  // Background check every 45s while an admin/marking/POS panel is open to force-evict immediately on Sheet changes
  useEffect(() => {
    if (!sheetsConfig.webhookUrl) return;
    if (
      !(
        markingRouteMode ||
        (isAdminAuthenticated && (isAdminView || isLiveQuickControlView || isPosRouteMode))
      )
    ) {
      return;
    }
    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchHomeConfigFromSheets(sheetsConfig.webhookUrl)
        .then((cfg) => {
          if (cfg) setHomeConfig(cfg);
        })
        .catch(() => {});
    }, 45000);
    return () => window.clearInterval(intervalId);
  }, [
    sheetsConfig.webhookUrl,
    isAdminAuthenticated,
    isAdminView,
    isLiveQuickControlView,
    isPosRouteMode,
    markingRouteMode,
  ]);

  // Pull fresh inventory, cost prices, orders & coupons when POS route is opened by an authenticated staff member
  useEffect(() => {
    if (!isPosRouteMode || !isAdminAuthenticated) return;
    const url = (sheetsConfig.webhookUrl || '').trim();
    if (!url.startsWith('http')) return;
    fetchStoreDataFromSheets(url, true)
      .then((res) => {
        if (res.success && res.data) {
          setStoreData(res.data);
          saveLocalStoreData(res.data);
        }
      })
      .catch(() => {});
  }, [isPosRouteMode, isAdminAuthenticated, sheetsConfig.webhookUrl]);

  const handleBackToStudent = () => {
    setIsPosRouteMode(false);
    setIsLiveQuickControlView(false);
    setIsAdminView(false);
  };

  // ==========================================================
  // BROWSER / MOBILE BACK & FORWARD HISTORY SYNC (popstate)
  // ==========================================================
  type AppNavSnapshot = {
    __faseehNav: true;
    screen: 'portal' | 'store' | 'orders' | 'landing' | 'practice' | 'admin' | 'live-control' | 'marking' | 'pos';
    appMode: 'pronunciation' | 'matching' | 'dictation' | 'writing' | 'catch' | 'video';
    adminTab: typeof adminInitialTab;
    isPortalPreview: boolean;
    markingSubKey?: string;
  };

  const currentNavSnapshot = useMemo<AppNavSnapshot>(() => {
    if (markingRouteMode) {
      return {
        __faseehNav: true,
        screen: 'marking',
        appMode,
        adminTab: adminInitialTab,
        isPortalPreview: false,
        markingSubKey,
      };
    }
    if (isPosRouteMode) {
      return {
        __faseehNav: true,
        screen: 'pos',
        appMode,
        adminTab: adminInitialTab,
        isPortalPreview: false,
      };
    }
    if (isLiveQuickControlView) {
      return {
        __faseehNav: true,
        screen: 'live-control',
        appMode,
        adminTab: adminInitialTab,
        isPortalPreview: false,
      };
    }
    if (isAdminView) {
      return {
        __faseehNav: true,
        screen: 'admin',
        appMode,
        adminTab: adminInitialTab,
        isPortalPreview: false,
      };
    }
    if (!currentStudent || isPortalPreview) {
      return {
        __faseehNav: true,
        screen:
          storeRouteMode === 'orders'
            ? 'orders'
            : storeRouteMode === 'store'
            ? 'store'
            : 'portal',
        appMode,
        adminTab: adminInitialTab,
        isPortalPreview: Boolean(currentStudent && isPortalPreview),
      };
    }
    return {
      __faseehNav: true,
      screen: currentView === 'practice' ? 'practice' : 'landing',
      appMode,
      adminTab: adminInitialTab,
      isPortalPreview: false,
    };
  }, [
    markingRouteMode,
    markingSubKey,
    isPosRouteMode,
    isLiveQuickControlView,
    isAdminView,
    adminInitialTab,
    currentStudent,
    isPortalPreview,
    storeRouteMode,
    currentView,
    appMode,
  ]);

  const navInitializedRef = useRef(false);
  const isRestoringNavRef = useRef(false);
  const lastNavSigRef = useRef<string>('');

  const getUrlForNavSnapshot = (snap: AppNavSnapshot): string => {
    try {
      const u = new URL(window.location.href);
      if (snap.screen === 'live-control') {
        u.searchParams.set('live', 'control');
        if (u.searchParams.get('page')?.toLowerCase() === 'pos') u.searchParams.delete('page');
        u.hash = '';
        return `${u.pathname}${u.search}`;
      }
      if (u.searchParams.get('live')?.toLowerCase() === 'control') {
        u.searchParams.delete('live');
      }
      if (snap.screen === 'pos') {
        u.searchParams.set('page', 'pos');
        u.searchParams.delete('sub');
        u.hash = '';
        return `${u.pathname}${u.search}`;
      }
      if (snap.screen === 'marking') {
        u.searchParams.set('page', 'marking');
        if (snap.markingSubKey) u.searchParams.set('sub', snap.markingSubKey);
        else u.searchParams.delete('sub');
        u.hash = '';
        return `${u.pathname}${u.search}`;
      }
      const curPage = u.searchParams.get('page')?.toLowerCase();
      if (curPage === 'marking' || curPage === 'pos') {
        u.searchParams.delete('page');
        u.searchParams.delete('sub');
      }
      if (snap.screen === 'admin') {
        return `${u.pathname}${u.search}#control`;
      }
      if (snap.screen === 'store') {
        return `${u.pathname}${u.search}#store`;
      }
      u.searchParams.delete('product');
      if (snap.screen === 'orders') {
        return `${u.pathname}${u.search}#store-orders`;
      }
      return `${u.pathname}${u.search}`;
    } catch {
      return window.location.pathname + window.location.search;
    }
  };

  useEffect(() => {
    const sig = JSON.stringify(currentNavSnapshot);
    const targetUrl = getUrlForNavSnapshot(currentNavSnapshot);
    if (!navInitializedRef.current) {
      navInitializedRef.current = true;
      lastNavSigRef.current = sig;
      try {
        window.history.replaceState(currentNavSnapshot, '', targetUrl);
      } catch {}
      return;
    }
    if (isRestoringNavRef.current) {
      isRestoringNavRef.current = false;
      lastNavSigRef.current = sig;
      return;
    }
    if (sig === lastNavSigRef.current) return;
    lastNavSigRef.current = sig;
    try {
      const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentFull === targetUrl && !window.history.state?.__faseehNav) {
        window.history.replaceState(currentNavSnapshot, '', targetUrl);
      } else {
        window.history.pushState(currentNavSnapshot, '', targetUrl);
      }
    } catch {}
  }, [currentNavSnapshot]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const snap = e.state as AppNavSnapshot | null;
      if (!snap || !snap.__faseehNav) return;

      suppressHashChangeUntilRef.current = Date.now() + 150;
      isRestoringNavRef.current = true;

      closeAllLessonModals();
      setIsStatsOpen(false);
      setIsSettingsOpen(false);
      setIsGuideOpen(false);
      setIsScheduleModalOpen(false);
      setIsStudentCorrectionsModalOpen(false);
      setIsVideoCorrectionModalOpen(false);
      setIsRegistrationModalOpen(false);
      setIsUnifiedAccessOpen(false);
      setIsLoginModalOpen(false);
      setShowAdminLoginModal(false);
      setActiveProgramRequestItem(null);

      if (snap.screen === 'marking') {
        setMarkingRouteMode(true);
        setMarkingSubKey(snap.markingSubKey);
        setIsAdminView(false);
        setIsLiveQuickControlView(false);
        setStoreRouteMode('none');
        setIsPortalPreview(false);
        return;
      }

      setMarkingRouteMode(false);
      if (snap.screen === 'pos') {
        const session = getStoredAdminSession();
        const authed = isAdminAuthenticated || session.authed;
        setStoreRouteMode('none');
        setIsAdminView(false);
        setIsLiveQuickControlView(false);
        setIsPortalPreview(false);
        setIsPosRouteMode(true);
        if (!authed) {
          pendingAdminDestRef.current = 'pos';
          setShowAdminLoginModal(true);
        } else {
          setIsAdminAuthenticated(true);
        }
        return;
      }

      setIsPosRouteMode(false);
      if (snap.screen === 'live-control') {
        const session = getStoredAdminSession();
        const authed = isAdminAuthenticated || session.authed;
        setStoreRouteMode('none');
        setIsAdminView(false);
        setIsPortalPreview(false);
        setIsLiveQuickControlView(true);
        if (!authed) {
          pendingAdminDestRef.current = 'live';
          setShowAdminLoginModal(true);
        } else {
          setIsAdminAuthenticated(true);
          setAdminAccessLevel(session.level);
        }
        return;
      }

      setIsLiveQuickControlView(false);
      if (snap.screen === 'admin') {
        const session = getStoredAdminSession();
        const authed = isAdminAuthenticated || session.authed;
        if (authed) {
          if (!canAccessFullAdmin(session.level) || !canAccessFullAdmin(adminAccessLevel)) {
            setIsAdminView(false);
            setAdminAuthNotice(
              session.level === 3 || adminAccessLevel === 3
                ? 'صلاحية حسابك مخصصة لصفحة الكاشير السريع (POS) فقط — لا يمكنك دخول لوحة الإدارة الكاملة.'
                : 'صلاحية حسابك مخصصة لشاشة التحكم السريع اليومي فقط — لا يمكنك دخول لوحة الإدارة الكاملة.'
            );
          } else {
            setAdminInitialTab(snap.adminTab || 'lessons');
            setStoreRouteMode('none');
            setIsAdminView(true);
            setIsPortalPreview(false);
          }
        } else {
          pendingAdminDestRef.current = 'full';
          setIsAdminView(false);
          setShowAdminLoginModal(true);
        }
        return;
      }

      setIsAdminView(false);
      if (snap.screen === 'store' || snap.screen === 'orders' || snap.screen === 'portal') {
        setStoreRouteMode(
          snap.screen === 'orders' ? 'orders' : snap.screen === 'store' ? 'store' : 'none'
        );
        setIsPortalPreview(Boolean(currentStudent));
        return;
      }

      setStoreRouteMode('none');
      setIsPortalPreview(Boolean(snap.isPortalPreview));
      if (snap.appMode) setAppMode(snap.appMode);
      setCurrentView(snap.screen === 'practice' ? 'practice' : 'landing');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isAdminAuthenticated, currentStudent]);

  // STANDALONE STUDENT ZIP BAG PORTAL (?page=archive-download or #archive-download)
  if (bagRouteMode) {
    return (
      <StudentBagDownloadPortal
        webhookUrl={sheetsConfig.webhookUrl}
        platformTitle={homeConfig?.title}
        homeLogoUrl={homeConfig?.logoUrl}
        initialLang={currentLang}
        onBackToHome={() => {
          setBagRouteMode(false);
          try {
            window.history.replaceState(null, '', window.location.pathname);
          } catch {}
        }}
      />
    );
  }

  // STANDALONE TEACHER MARKING PORTAL (?page=marking or #marking)
  if (markingRouteMode) {
    return (
      <MarkingWorkspace
        webhookUrl={sheetsConfig.webhookUrl}
        curriculum={curriculum}
        writingTemplates={writingTemplates}
        videoLessons={videoLessons}
        courseSchedule={courseSchedule}
        adminUsers={homeConfig?.adminUsers}
        platformTitle={homeConfig?.title}
        homeLogoUrl={homeConfig?.logoUrl}
        isStandalonePage
        initialSubmissionKey={markingSubKey}
        onBackToHome={() => {
          setMarkingRouteMode(false);
          setMarkingSubKey(undefined);
        }}
        onOpenAdminMarkingSettings={() => {
          const session = getStoredAdminSession();
          if (session.authed && (!canAccessFullAdmin(session.level) || !canAccessFullAdmin(adminAccessLevel))) {
            setAdminAuthNotice(
              'صلاحية حسابك مخصصة لشاشة التحكم السريع اليومي والتصحيح فقط — لا يمكنك دخول الإدارة الكاملة.'
            );
            return;
          }
          setMarkingRouteMode(false);
          setMarkingSubKey(undefined);
          handleOpenAdmin('marking');
        }}
      />
    );
  }

  // STANDALONE PROTECTED POS / QUICK CASHIER PORTAL (?page=pos or #pos)
  if (isPosRouteMode) {
    if (!isAdminAuthenticated) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 text-slate-900 font-cairo flex flex-col items-center justify-center p-6"
        >
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-8 text-center space-y-4">
            {homeConfig?.logoUrl ? (
              <img
                src={homeConfig.logoUrl}
                alt={storeData.settings.store_name || 'شعار المتجر'}
                className="w-12 h-12 rounded-2xl object-cover shadow-md border border-slate-200 mx-auto"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
            )}
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900">
                نقطة البيع والكاشير السريع (POS)
              </h1>
              <p className="text-xs text-slate-500">
                هذه الصفحة محمية — يرجى تسجيل الدخول ببيانات الموظف أو الإدارة المعتمدة في ورقة «الرئيسية».
              </p>
            </div>
            {adminAuthNotice && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{adminAuthNotice}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  pendingAdminDestRef.current = 'pos';
                  setShowAdminLoginModal(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>تسجيل دخول الكاشير / الإدارة</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPosRouteMode(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                العودة للموقع
              </button>
            </div>
          </div>

          <AdminLoginModal
            isOpen={showAdminLoginModal}
            onClose={() => setShowAdminLoginModal(false)}
            onLoginSuccess={handleAdminLoginSuccess}
            adminUsers={homeConfig?.adminUsers}
            requiredAccessLevel={3}
          />
        </div>
      );
    }

    return (
      <PosCashierView
        storeData={storeData}
        onUpdateStoreData={(next) => {
          setStoreData(next);
          saveLocalStoreData(next);
        }}
        webhookUrl={sheetsConfig.webhookUrl}
        registrants={currentStudent ? [currentStudent] : undefined}
        cashierName={getStoredAdminSession().name || 'الكاشير'}
        onRefreshStore={async () => {
          const res = await fetchStoreDataFromSheets(sheetsConfig.webhookUrl, true);
          if (res.data) {
            setStoreData(res.data);
            saveLocalStoreData(res.data);
          }
        }}
        onBackToHome={handleBackToStudent}
        onGoToStore={() => {
          suppressHashChangeUntilRef.current = Date.now() + 250;
          setIsPosRouteMode(false);
          setIsAdminView(false);
          setIsLiveQuickControlView(false);
          setIsPortalPreview(true);
          setStoreRouteMode('store');
        }}
        onLogout={handleAdminLogout}
      />
    );
  }

  // IF ISOLATED QUICK CONTROL VIEW IS ACTIVE (?live=control)
  if (isLiveQuickControlView) {
    if (!isAdminAuthenticated) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 text-slate-900 font-cairo flex flex-col items-center justify-center p-6"
        >
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-8 text-center space-y-4">
            {homeConfig?.logoUrl ? (
              <img
                src={homeConfig.logoUrl}
                alt={homeConfig.title || 'شعار المنصة'}
                className="w-12 h-12 rounded-2xl object-cover shadow-md border border-slate-200 mx-auto"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
            )}
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900">
                شاشة التحكم السريع اليومي
              </h1>
              <p className="text-xs text-slate-500">
                يرجى تسجيل الدخول ببيانات الإدارة المعتمدة من ورقة «الرئيسية» للمتابعة.
              </p>
            </div>
            {adminAuthNotice && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{adminAuthNotice}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  pendingAdminDestRef.current = 'live';
                  setShowAdminLoginModal(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>تسجيل دخول الإدارة</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLiveQuickControlView(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                العودة للموقع
              </button>
            </div>
          </div>

          <AdminLoginModal
            isOpen={showAdminLoginModal}
            onClose={() => setShowAdminLoginModal(false)}
            onLoginSuccess={handleAdminLoginSuccess}
            adminUsers={homeConfig?.adminUsers}
            requiredAccessLevel={1}
          />
        </div>
      );
    }

    if (!canAccessLiveControl(adminAccessLevel)) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 text-slate-900 font-cairo flex flex-col items-center justify-center p-6"
        >
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900">صلاحية غير متاحة لهذه الغرفة</h1>
              <p className="text-xs text-slate-500">
                حسابك مخصص لصفحة الكاشير السريع (رقم 3) فقط ولا يشمل شاشة التحكم السريع اليومي أو الإدارة الكاملة.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsLiveQuickControlView(false);
                  setIsPosRouteMode(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>الانتقال إلى الكاشير (POS)</span>
              </button>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                تسجيل خروج
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <LiveQuickControlView
        sheetsConfig={sheetsConfig}
        onRefreshFromSheets={handleRefreshAllFromSheets}
        onBackToApp={handleBackToStudent}
        onSwitchToFullAdmin={() => {
          if (!canAccessFullAdmin(adminAccessLevel)) {
            setAdminAuthNotice(
              'صلاحية حسابك مخصصة لشاشة التحكم السريع اليومي فقط — لا يمكنك دخول لوحة الإدارة الكاملة.'
            );
            return;
          }
          setIsLiveQuickControlView(false);
          handleOpenAdmin('lessons');
        }}
        onLogout={handleAdminLogout}
        curriculum={curriculum}
        subjects={allSubjects}
        matchingSubjects={matchingSubjects}
        dictationSubjects={dictationSubjects}
        writingTemplates={writingTemplates}
        catchSubjects={catchSubjects}
        videoLessons={videoLessons}
        courseSchedule={courseSchedule}
        onUpdateCourseSchedule={(next) => {
          setCourseSchedule(next);
          saveLocalCourseSchedule(next);
        }}
        onOpenSchedulePreview={(progId, clsId, customPlanId) => {
          setSchedulePreviewProgramId(progId);
          setSchedulePreviewClassroomId(clsId || '');
          setSchedulePreviewCustomPlanId(customPlanId || '');
          handleBackToStudent();
          setIsScheduleModalOpen(true);
        }}
        portalData={portalData}
        onUpdatePortalData={(next) => {
          setPortalData(next);
          saveLocalPortalData(next);
        }}
        registrationQuestions={registrationQuestions}
        onUpdateRegistrationQuestions={(next) => {
          setRegistrationQuestions(next);
          saveLocalRegistrationQuestions(next);
        }}
        storeData={storeData}
        onUpdateStoreData={(next) => {
          setStoreData(next);
          saveLocalStoreData(next);
        }}
        pdfSettings={pdfSettings}
        onUpdatePdfSettings={(next) => {
          setPdfSettings(next);
          saveLocalPdfReportSettings(next);
        }}
        adminUsers={homeConfig?.adminUsers}
        liveBroadcastAttendance={liveBroadcastAttendance}
        translations={translations}
        platformTitle={homeConfig?.title}
        homeLogoUrl={homeConfig?.logoUrl}
        geminiApiKey={settings.geminiApiKey}
        canAccessFullAdmin={canAccessFullAdmin(adminAccessLevel)}
      />
    );
  }

  // IF ADMIN VIEW IS ACTIVE: Render Revamped Admin Section (only for level 2)
  if (isAdminView) {
    if (!canAccessFullAdmin(adminAccessLevel)) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 text-slate-900 font-cairo flex flex-col items-center justify-center p-6"
        >
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900">صلاحية غير متاحة لهذه الغرفة</h1>
              <p className="text-xs text-slate-500">
                {adminAccessLevel === 3
                  ? 'حسابك مخصص لصفحة الكاشير السريع (رقم 3) فقط ولا يشمل لوحة الإدارة الكاملة أو التحكم السريع.'
                  : 'حسابك مخصص لصلاحية شاشة التحكم السريع اليومي (رقم 1) فقط ولا يشمل لوحة الإدارة الكاملة.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {adminAccessLevel === 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminView(false);
                    setIsPosRouteMode(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>الانتقال إلى الكاشير (POS)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminView(false);
                    setIsLiveQuickControlView(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>الانتقال إلى التحكم السريع</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsAdminView(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                العودة للموقع
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <>
        <AdminPanel
          curriculum={curriculum}
          onAddWord={handleAddWord}
          onUpdateWord={handleUpdateWord}
          onDeleteWord={handleDeleteWord}
          sheetsConfig={sheetsConfig}
          onUpdateSheetsConfig={handleUpdateSheetsConfig}
          submissions={submissions}
          onClearSubmissions={handleClearSubmissions}
          onBackToApp={handleBackToStudent}
          defaultEvalMode={settings.preferredEvaluationMode}
          onUpdateDefaultEvalMode={(mode: EvaluationMode) =>
            handleUpdateSettings({ preferredEvaluationMode: mode })
          }
          categories={categories}
          onAddCategory={handleAddCategory}
          onRenameCategory={handleRenameCategory}
          onDeleteCategory={handleDeleteCategory}
          subjects={allSubjects}
          onAddSubject={handleAddSubject}
          onRenameSubject={handleRenameSubject}
          onDeleteSubject={handleDeleteSubject}
          onResetCurriculum={handleResetCurriculum}
          onImportCurriculum={handleImportCurriculum}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenGuide={() => setIsGuideOpen(true)}
          onLogout={handleAdminLogout}
          translations={translations}
          onUpdateTranslations={handleUpdateTranslations}
          geminiApiKey={settings.geminiApiKey}
          onRefreshFromSheets={handleRefreshAllFromSheets}
          matchingSubjects={matchingSubjects}
          onUpdateMatchingSubjects={setMatchingSubjects}
          dictationSubjects={dictationSubjects}
          onUpdateDictationSubjects={(next) => {
            setDictationSubjects(next);
            try {
              localStorage.setItem(STORAGE_KEY_DICTATION_CURRICULUM, JSON.stringify(next));
            } catch {}
          }}
          initialTab={adminInitialTab}
          onTabChange={(nextTab) => setAdminInitialTab(nextTab)}
          writingTemplates={writingTemplates}
          onUpdateWritingTemplates={(updated) => {
            setWritingTemplates(updated);
            writingSheetService.saveLocalTemplates(updated);
            if (selectedWritingTemplate) {
              const refreshed = updated.find((t) => t.id === selectedWritingTemplate.id);
              if (refreshed) {
                setSelectedWritingTemplate(refreshed);
              }
            } else if (updated.length > 0) {
              setSelectedWritingTemplate(updated[0]);
            }
          }}
          writingBoardStyle={writingBoardStyle}
          onSelectWritingBoardStyle={setWritingBoardStyle}
          writingGuideColor={writingGuideColor}
          onSelectWritingGuideColor={setWritingGuideColor}
          writingTemplateOpacity={writingTemplateOpacity}
          onChangeWritingTemplateOpacity={setWritingTemplateOpacity}
          writingSaveArCameraPhoto={writingSaveArCameraPhoto}
          onToggleWritingSaveArCameraPhoto={(val) => {
            setWritingSaveArCameraPhoto(val);
            try {
              localStorage.setItem('arabic_calligraphy_save_ar_camera_v1', String(val));
            } catch {}
          }}
          writingArRewards={writingArRewards}
          onUpdateWritingArRewards={(tiers) => {
            setWritingArRewards(tiers);
            return saveStoredARRewards(tiers);
          }}
          writingArIntroReward={writingArIntroReward}
          onUpdateWritingArIntroReward={(intro) => {
            setWritingArIntroReward(intro);
            return saveStoredARIntroReward(intro);
          }}
          onPreviewWritingArReward={(tier) => {
            setWritingPreviewRewardRequest({ tier, nonce: Date.now() });
            setWritingBoardStyle('ar_camera');
            setAppMode('writing');
            setCurrentView('practice');
            handleBackToStudent();
          }}
          onOpenWritingMode={() => {
            setAppMode('writing');
            setCurrentView('practice');
            handleBackToStudent();
          }}
          catchSubjects={catchSubjects}
          onUpdateCatchSubjects={(next) => {
            setCatchSubjects(next);
            try {
              localStorage.setItem(STORAGE_KEY_CATCH_CURRICULUM, JSON.stringify(next));
            } catch {}
          }}
          catchArRewards={catchArRewards}
          onUpdateCatchArRewards={(tiers) => {
            setCatchArRewards(tiers);
            return saveStoredCatchARRewards(tiers);
          }}
          catchArIntroReward={catchArIntroReward}
          onUpdateCatchArIntroReward={(intro) => {
            setCatchArIntroReward(intro);
            return saveStoredCatchARIntroReward(intro);
          }}
          onPreviewCatchArReward={(tier) => {
            setCatchPreviewRewardRequest({ tier, nonce: Date.now() });
            setAppMode('catch');
            setCurrentView('practice');
            handleBackToStudent();
          }}
          videoLessons={videoLessons}
          onUpdateVideoLessons={(updated) => {
            setVideoLessons(updated);
            saveLocalVideoLessons(updated);
            if (updated.length > 0 && !updated.some((l) => l.id === activeVideoLessonId)) {
              setActiveVideoLessonId(updated[0].id);
            }
          }}
          courseSchedule={courseSchedule}
          onUpdateCourseSchedule={(next) => {
            setCourseSchedule(next);
            saveLocalCourseSchedule(next);
          }}
          onOpenSchedulePreview={(progId, clsId, customPlanId) => {
            setSchedulePreviewProgramId(progId);
            setSchedulePreviewClassroomId(clsId || '');
            setSchedulePreviewCustomPlanId(customPlanId || '');
            handleBackToStudent();
            setIsScheduleModalOpen(true);
          }}
          homeContentBlocks={homeContentBlocks}
          onUpdateHomeContentBlocks={(next) => {
            const clean = stripSystemHomeBlocks(next);
            setHomeContentBlocks(clean);
            saveLocalHomeContentBlocks(clean);
          }}
          homeNavbarControls={homeNavbarControls}
          onUpdateHomeNavbarControls={(next) => {
            setHomeNavbarControls(next);
            saveLocalHomeNavbarControls(next);
          }}
          homeUiTexts={homeUiTexts}
          onUpdateHomeUiTexts={(next) => {
            setHomeUiTexts(next);
            saveLocalHomeUiTexts(next);
          }}
          pdfSettings={pdfSettings}
          onUpdatePdfSettings={(next) => {
            setPdfSettings(next);
            saveLocalPdfReportSettings(next);
          }}
          homeLogoUrl={homeConfig?.logoUrl}
          platformTitle={homeConfig?.title}
          portalData={portalData}
          onUpdatePortalData={(next) => {
            setPortalData(next);
            saveLocalPortalData(next);
          }}
          registrationQuestions={registrationQuestions}
          onUpdateRegistrationQuestions={(next) => {
            setRegistrationQuestions(next);
            saveLocalRegistrationQuestions(next);
          }}
          onPreviewPublicPortal={() => {
            setStoreRouteMode('none');
            setIsAdminView(false);
            setIsPortalPreview(true);
          }}
          storeData={storeData}
          onUpdateStoreData={(next) => {
            setStoreData(next);
            saveLocalStoreData(next);
          }}
          onOpenStorePreview={() => {
            setIsAdminView(false);
            setIsPortalPreview(true);
            setStoreRouteMode('store');
          }}
          adminUsers={homeConfig?.adminUsers}
          liveBroadcastAttendance={liveBroadcastAttendance}
          onUpdateLiveBroadcastAttendance={setLiveBroadcastAttendance}
        />

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
        />

        <GuideModal
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          defaultEvalMode={settings.preferredEvaluationMode}
          onUpdateDefaultEvalMode={(mode) => handleUpdateSettings({ preferredEvaluationMode: mode })}
        />
      </>
    );
  }

  // PUBLIC SHOWCASE & REGISTRATION PORTAL (Isolated from Private Subscriber Area)
  if (!currentStudent || isPortalPreview) {
    const stage1Prog = (normalizeCourseScheduleData(courseSchedule).programs || []).find(
      (p) => p.id === portalData.settings.stage1DefaultProgramId
    );
    return (
      <>
        {adminAuthNotice && (
          <div
            dir="rtl"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] max-w-md w-[92%] bg-rose-700 text-white px-4 py-3 rounded-2xl shadow-2xl border border-rose-500 flex items-center justify-between gap-3 text-xs font-bold font-cairo"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-200" />
              <span>{adminAuthNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setAdminAuthNotice(null)}
              className="p-1 rounded-lg hover:bg-rose-600 cursor-pointer shrink-0"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {storeRouteMode !== 'none' ? (
          <StorePortalShell
            key={storeRouteMode}
            storeData={storeData}
            onUpdateStoreData={(next) => {
              setStoreData(next);
              saveLocalStoreData(next);
            }}
            portalData={portalData}
            onUpdatePortalData={(next) => {
              setPortalData(next);
              saveLocalPortalData(next);
            }}
            initialView={storeRouteMode === 'orders' ? 'orders' : 'store'}
            initialProductId={storeInitialProductId}
            onClearInitialProductId={() => setStoreInitialProductId(null)}
            initialToast={storeEntryToast}
            onClearInitialToast={() => setStoreEntryToast(null)}
            webhookUrl={sheetsConfig.webhookUrl}
            registrants={currentStudent ? [currentStudent] : undefined}
            activeStudent={currentStudent}
            lang={currentLang}
            onSelectLang={handleSelectLang}
            onBackToPortal={() => {
              setStoreEntryToast(null);
              setStoreInitialProductId(null);
              setStoreRouteMode('none');
            }}
            onOpenStage1Registration={(progLabel) => {
              setRegistrationPreselectedProgram(progLabel);
              setIsRegistrationModalOpen(true);
            }}
            onOpenStudentLogin={() => {
              if (currentStudent) {
                setIsPortalPreview(false);
                setStoreRouteMode('none');
              } else {
                setIsLoginModalOpen(true);
              }
            }}
          />
        ) : (
          <PublicPortalView
            portalData={portalData}
            storeData={storeData}
            webhookUrl={sheetsConfig.webhookUrl}
            onUpdatePortalData={(next) => {
              setPortalData(next);
              saveLocalPortalData(next);
            }}
            currentLang={currentLang}
            onSelectLang={handleSelectLang}
            onOpenUnifiedAccess={() => setIsUnifiedAccessOpen(true)}
            onOpenRegistration={(progLabel) => {
              setRegistrationPreselectedProgram(progLabel);
              setIsRegistrationModalOpen(true);
            }}
            onOpenProgramRequest={(item) => setActiveProgramRequestItem(item)}
            onOpenStudentLogin={() => {
              if (currentStudent) {
                setIsPortalPreview(false);
                setStoreRouteMode('none');
              } else {
                setIsLoginModalOpen(true);
              }
            }}
            onOpenStore={(toastMsg) => {
              setStoreEntryToast(toastMsg || null);
              setStoreRouteMode('store');
            }}
            highlightedProgramSlug={highlightedProgramSlug}
          />
        )}

        {currentStudent && isPortalPreview && !isAdminAuthenticated && (
          <button
            type="button"
            onClick={() => {
              setIsPortalPreview(false);
              setStoreRouteMode('none');
              if (window.location.hash.toLowerCase().startsWith('#store')) {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
              }
            }}
            className="fixed bottom-4 left-4 z-[85] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-lg border border-emerald-400 inline-flex items-center gap-2 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>العودة لصفحتي التعليمية</span>
          </button>
        )}

        {isAdminAuthenticated && isPortalPreview && (
          <button
            type="button"
            onClick={() => {
              setIsPortalPreview(false);
              handleOpenAdmin('portal');
            }}
            className="fixed bottom-4 left-4 z-[85] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-lg border border-slate-700 inline-flex items-center gap-2 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-emerald-400" />
            <span>العودة للوحة الإدارة (وضع المعاينة)</span>
          </button>
        )}

        <UnifiedAccessModal
          isOpen={isUnifiedAccessOpen}
          onClose={() => {
            setIsUnifiedAccessOpen(false);
            const sp = new URLSearchParams(window.location.search);
            const hasShare = sp.has('share') || sp.get('portal')?.toLowerCase() === 'access';
            if (window.location.hash.toLowerCase() === '#access' || hasShare) {
              sp.delete('share');
              sp.delete('openExternalBrowser');
              if (sp.get('portal')?.toLowerCase() === 'access') sp.delete('portal');
              const qs = sp.toString();
              window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
            }
          }}
          portalSettings={portalData.settings}
          currentLang={currentLang}
          onSelectLang={handleSelectLang}
          onSelectRegister={() => {
            setIsUnifiedAccessOpen(false);
            setIsRegistrationModalOpen(true);
          }}
          onSelectLogin={() => {
            setIsUnifiedAccessOpen(false);
            setIsLoginModalOpen(true);
          }}
        />

        <PortalRegistrationModal
          isOpen={isRegistrationModalOpen}
          onClose={() => {
            setIsRegistrationModalOpen(false);
            setRegistrationPreselectedProgram(undefined);
            setRegistrationPrefilledName(undefined);
            const sp = new URLSearchParams(window.location.search);
            if (window.location.hash.toLowerCase() === '#register' || sp.has('share')) {
              sp.delete('share');
              sp.delete('openExternalBrowser');
              const qs = sp.toString();
              window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
            }
          }}
          questions={registrationQuestions}
          portalSettings={portalData.settings}
          stage1ProgramName={stage1Prog?.name}
          preselectedProgramLabel={registrationPreselectedProgram}
          initialPrefilledName={registrationPrefilledName}
          webhookUrl={sheetsConfig.webhookUrl}
          currentLang={currentLang}
          onSelectLang={handleSelectLang}
          onInstantEnterStudentPage={(student) => {
            setIsRegistrationModalOpen(false);
            setRegistrationPrefilledName(undefined);
            setIsPortalPreview(false);
            setStoreRouteMode('none');
            setCurrentView('landing');
            handleLoginSuccess(student);
          }}
          onOpenExistingLogin={() => {
            setIsRegistrationModalOpen(false);
            setIsLoginModalOpen(true);
          }}
        />

        {activeProgramRequestItem && (
          <StoreProgramModal
            program={activeProgramRequestItem}
            settings={storeData?.settings || DEFAULT_STORE_SETTINGS}
            recommendedProducts={(storeData?.products || []).filter(
              (p) =>
                p.is_active &&
                Array.isArray(activeProgramRequestItem.recommendedProductIds) &&
                activeProgramRequestItem.recommendedProductIds.includes(p.id)
            )}
            botUsername={portalData.settings.telegramBotUsername || getSavedPortalBotUsername()}
            webhookUrl={sheetsConfig.webhookUrl}
            lang={currentLang}
            onSelectLang={handleSelectLang}
            source="portal"
            onAddToCart={(prod) => {
              if (prod.stock <= 0) return;
              const chosenVariant =
                prod.variants && prod.variants.length > 0 ? prod.variants[0].label : '';
              const key = `${prod.id}::${chosenVariant}`;
              const existingCart = getLocalStoreCart();
              const existing = existingCart.find((x) => x.key === key);
              const nextCart = existing
                ? existingCart.map((x) =>
                    x.key === key ? { ...x, qty: Math.min(prod.stock, x.qty + 1) } : x
                  )
                : [...existingCart, { key, product: prod, variant: chosenVariant, qty: 1 }];
              saveLocalStoreCart(nextCart);
              setActiveProgramRequestItem(null);
              setStoreEntryToast(
                getStoreUiText(storeData?.settings || DEFAULT_STORE_SETTINGS, 'toast_added', currentLang)
              );
              setStoreRouteMode('store');
            }}
            onEnrolled={() => {}}
            onOpenStage1Onboarding={(programTitle) => {
              setActiveProgramRequestItem(null);
              setRegistrationPreselectedProgram(programTitle);
              setIsRegistrationModalOpen(true);
            }}
            onClose={() => {
              setActiveProgramRequestItem(null);
              const sp = new URLSearchParams(window.location.search);
              if (window.location.hash.toLowerCase().startsWith('#program=') || sp.has('program')) {
                sp.delete('program');
                sp.delete('openExternalBrowser');
                const qs = sp.toString();
                window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
                setHighlightedProgramSlug(undefined);
                handledProgramSlugRef.current = null;
              }
            }}
          />
        )}

        <StudentLoginModal
          isOpen={isLoginModalOpen}
          isMandatory={false}
          initialName={loginModalPrefill.name}
          initialId={loginModalPrefill.id}
          initialError={loginModalPrefill.error}
          onClose={() => setIsLoginModalOpen(false)}
          onLoginSuccess={(student) => {
            setStoreRouteMode('none');
            if (window.location.hash.toLowerCase().startsWith('#store')) {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
            handleLoginSuccess(student);
          }}
          onOpenRegistration={() => {
            setIsLoginModalOpen(false);
            setIsRegistrationModalOpen(true);
          }}
          webhookUrl={sheetsConfig.webhookUrl}
          t={t}
          currentLang={currentLang}
          onSelectLang={handleSelectLang}
        />

        <AdminLoginModal
          isOpen={showAdminLoginModal}
          onClose={() => setShowAdminLoginModal(false)}
          onLoginSuccess={handleAdminLoginSuccess}
          adminUsers={homeConfig?.adminUsers}
          requiredAccessLevel={
            pendingAdminDestRef.current === 'live'
              ? 1
              : pendingAdminDestRef.current === 'pos'
              ? 3
              : 2
          }
        />
      </>
    );
  }

  // STANDARD STUDENT PRACTICE VIEW
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-cairo text-slate-800 relative">
      {adminAuthNotice && (
        <div
          dir="rtl"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] max-w-md w-[92%] bg-rose-700 text-white px-4 py-3 rounded-2xl shadow-2xl border border-rose-500 flex items-center justify-between gap-3 text-xs font-bold font-cairo"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-200" />
            <span>{adminAuthNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setAdminAuthNotice(null)}
            className="p-1 rounded-lg hover:bg-rose-600 cursor-pointer shrink-0"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Device Sync Celebratory Notification */}
      {syncNotice && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-400 flex items-center gap-2.5 text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-top-4 duration-300">
          <Sparkles className="w-5 h-5 text-emerald-200 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* Navbar */}
      <Navbar
        streak={streak}
        totalPracticed={currentStudent ? studentHistory.length : 0}
        onOpenStats={() => {
          if (currentStudent && sheetsConfig.webhookUrl) {
            setIsSyncingAnswers1(true);
            fetchStudentSubmissionsFromSheet(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
              .then((sh) => {
                if (sh && sh.length > 0) setStudentHistory(sh);
              })
              .catch(() => {})
              .finally(() => setIsSyncingAnswers1(false));

            setIsSyncingMatching(true);
            fetchStudentMatchingHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
              .then((mh) => {
                if (mh) setMatchingHistory(mh);
              })
              .catch(() => {})
              .finally(() => setIsSyncingMatching(false));

            setIsSyncingDictation(true);
            fetchStudentDictationHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
              .then((dh) => {
                if (dh) setDictationHistory(dh);
              })
              .catch(() => {})
              .finally(() => setIsSyncingDictation(false));

            setIsSyncingCatch(true);
            fetchStudentCatchHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
              .then((ch) => {
                if (ch) setCatchHistory(ch);
              })
              .catch(() => {})
              .finally(() => setIsSyncingCatch(false));

            setIsSyncingLiveBroadcast(true);
            fetchLiveBroadcastAttendanceFromSpokeSheets(sheetsConfig.webhookUrl, {
              studentId: currentStudent.id,
              studentName: currentStudent.name,
            })
              .then((lbRes) => {
                if (lbRes.records) setLiveBroadcastAttendance(getLocalLiveBroadcastRecords());
              })
              .catch(() => {})
              .finally(() => setIsSyncingLiveBroadcast(false));
          } else {
            fetchStudentMatchingHistory('', '', '')
              .then((mh) => {
                if (mh) setMatchingHistory(mh);
              })
              .catch(() => {});
            fetchStudentDictationHistory('', '', '')
              .then((dh) => {
                if (dh) setDictationHistory(dh);
              })
              .catch(() => {});
            fetchStudentCatchHistory('', '', '')
              .then((ch) => {
                if (ch) setCatchHistory(ch);
              })
              .catch(() => {});
          }
          setIsStatsOpen(true);
        }}
        onOpenCustom={() => handleOpenAdmin('lessons')}
        onOpenAdmin={() => handleOpenAdmin('lessons')}
        isAdminAuthenticated={isAdminAuthenticated}
        onAdminLogout={handleAdminLogout}
        isSheetsActive={sheetsConfig.enabled && !!sheetsConfig.webhookUrl}
        onOpenLessons={openPronunciationLessonsModal}
        onGoHome={() => {
          closeAllLessonModals();
          setCurrentView('landing');
        }}
        currentView={currentView}
        currentStudent={currentStudent}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onLogout={handleLogout}
        customLogoUrl={homeConfig?.logoUrl || ''}
        customTitle={homeConfig ? (currentLang === 'ar' ? homeConfig.title : t('nav_platform_title', homeConfig.title)) : ''}
        customSubtitle={homeConfig ? (currentLang === 'ar' ? homeConfig.subtitle : t('nav_platform_subtitle', homeConfig.subtitle)) : ''}
        currentLang={currentLang}
        onSelectLang={handleSelectLang}
        t={t}
        onOpenMatchingLessons={openMatchingLessonsModal}
        onOpenDictationLessons={openDictationLessonsModal}
        onOpenWriting={openWritingExercise}
        onOpenCatchLessons={openCatchLessonsModal}
        onOpenVideoLessons={openVideoLessonsModal}
        onOpenCourseSchedule={() => {
          closeAllLessonModals();
          setIsScheduleModalOpen(true);
        }}
        hasCourseSchedule={!todayScheduleSummary.isProgramEnded && activeScopedSchedule.scopedSchedule.days.length > 0}
        hasTodayScheduleLesson={hasTodayScheduleLesson}
        showLessonsBtn={homeNavbarControls.showLessons}
        showVideoBtn={homeNavbarControls.showVideo}
        showScheduleBtn={homeNavbarControls.showSchedule}
        onBackToPublicPortal={() => {
          closeAllLessonModals();
          setStoreRouteMode('none');
          setIsPortalPreview(true);
        }}
        onOpenStore={() => {
          closeAllLessonModals();
          setStoreRouteMode('store');
          setIsPortalPreview(true);
        }}
        showStoreBtn={storeData.settings.show_in_public_portal !== false}
        storeCartCount={storeCartCount}
        currentMode={appMode}
        onSelectMode={(mode) => {
          closeAllLessonModals();
          if (mode === 'writing') {
            openWritingExercise();
            return;
          }
          setAppMode(mode);
          if (currentView === 'landing') {
            setCurrentView('practice');
          }
        }}
      />

      {/* Main Content Area */}
      <main
        className={
          currentView === 'practice' && (appMode === 'writing' || appMode === 'catch')
            ? 'flex-1 w-full p-0 m-0 flex flex-col'
            : 'flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col'
        }
      >
        {currentView === 'landing' ? (
          /* ========================================================
             1. INTRODUCTORY LANDING PAGE (الصفحة الرئيسية التعريفية)
             ======================================================== */
          <div className="flex flex-col items-center justify-center animate-in fade-in duration-300 py-2 sm:py-6 gap-5">
            {/* Admin Program & Classroom Preview Bar on Home Page */}
            {isAdminAuthenticated &&
              ((activeScopedSchedule.programs?.length || 0) > 1 ||
                (activeScopedSchedule.classrooms?.length || 0) > 1 ||
                (courseSchedule.customSchedules?.length || 0) > 0) && (
              <div className="max-w-4xl w-full mx-auto bg-white rounded-2xl border border-indigo-200 shadow-xs px-4 py-2.5 flex flex-col gap-2">
                {(activeScopedSchedule.programs?.length || 0) > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-indigo-950">
                      معاينة الصفحة الرئيسية حسب البرنامج:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeScopedSchedule.programs.map((prog) => {
                        const isSelected = prog.id === activeScopedSchedule.activeProgram.id;
                        const pMeta = PROGRAM_COLOR_META[prog.color || 'emerald'];
                        return (
                          <button
                            key={prog.id}
                            type="button"
                            onClick={() => {
                              setSchedulePreviewProgramId(prog.id);
                              setSchedulePreviewClassroomId('');
                              setSchedulePreviewCustomPlanId('');
                            }}
                            className={`px-3 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-all flex items-center gap-1.5 ${
                              isSelected
                                ? pMeta.activeBtn
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isSelected ? 'bg-white' : pMeta.dotBg
                              }`}
                            />
                            <span>{prog.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(activeScopedSchedule.classrooms?.length || 0) > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                    <span className="text-[11px] font-extrabold text-teal-900">
                      معاينة الفصل:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeScopedSchedule.classrooms.map((cls) => {
                        const isClsSelected =
                          !activeScopedSchedule.activeCustomPlan &&
                          cls.id === activeScopedSchedule.activeClassroom?.id;
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => {
                              setSchedulePreviewCustomPlanId('');
                              setSchedulePreviewClassroomId(cls.id);
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-all flex items-center gap-1.5 ${
                              isClsSelected
                                ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                                : 'bg-teal-50/60 text-teal-800 border-teal-200 hover:bg-teal-100'
                            }`}
                          >
                            <Building2 className="w-3 h-3" />
                            <span>{cls.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(() => {
                  const progPlans = (courseSchedule.customSchedules || []).filter(
                    (p) => p.programId === activeScopedSchedule.activeProgram.id
                  );
                  if (progPlans.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                      <span className="text-[11px] font-extrabold text-fuchsia-900">
                        معاينة جدول خاص:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {progPlans.map((plan) => {
                          const isPlanSel = activeScopedSchedule.activeCustomPlan?.id === plan.id;
                          return (
                            <button
                              key={plan.id}
                              type="button"
                              onClick={() =>
                                setSchedulePreviewCustomPlanId(isPlanSel ? '' : plan.id)
                              }
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-all flex items-center gap-1.5 ${
                                isPlanSel
                                  ? 'bg-fuchsia-600 text-white border-fuchsia-600 shadow-xs'
                                  : 'bg-fuchsia-50/70 text-fuchsia-800 border-fuchsia-200 hover:bg-fuchsia-100'
                              }`}
                            >
                              <span>
                                {plan.name}
                                {plan.enabled === false ? ' (متوقف)' : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Unified Compact Student Home Card */}
            {(() => {
              const prog = activeScopedSchedule.activeProgram;
              const activeCls = activeScopedSchedule.activeClassroom;
              const activeCustomPlan = activeScopedSchedule.activeCustomPlan;
              const hasMultipleClassrooms = (activeScopedSchedule.classrooms?.length || 0) > 1;
              const pMeta = PROGRAM_COLOR_META[prog.color || 'emerald'];
              const isStage1 = Boolean(
                currentStudent &&
                  (!currentStudent.programId ||
                    resolveCourseProgram(courseSchedule, currentStudent.programId).activeProgram
                      .id ===
                      resolveCourseProgram(
                        courseSchedule,
                        portalData.settings.stage1DefaultProgramId
                      ).activeProgram.id)
              );
              const tgLink =
                currentStudent && !isStudentTelegramLinked
                  ? buildTelegramBotStartLink(
                      portalData.settings.telegramBotUsername || getSavedPortalBotUsername(),
                      currentStudent.id
                    )
                  : '';

              const dateMeta = formatScheduleDateLabel(todayScheduleSummary.todayISO, currentLang);
              const dayTypeMeta = SCHEDULE_DAY_TYPE_META[todayScheduleSummary.dayType];
              const dayTypeLabel =
                todayScheduleSummary.dayType === 'review'
                  ? t('schedule_type_review', dayTypeMeta.labelAr)
                  : todayScheduleSummary.dayType === 'exam'
                  ? t('schedule_type_exam', dayTypeMeta.labelAr)
                  : todayScheduleSummary.dayType === 'attendance'
                  ? t('schedule_type_attendance', dayTypeMeta.labelAr)
                  : t('schedule_type_lesson', dayTypeMeta.labelAr);

              const progWelcome = getLocalizedProgramWelcome(prog, currentLang);
              const progWelcomeTitle = progWelcome.title;
              const progWelcomeBody = progWelcome.message;
              const localizedProgName = getLocalizedProgramName(prog, currentLang);
              const localizedClsName = getLocalizedClassroomName(activeCls, currentLang);
              const stage1BannerTitle = getLocalizedPortalSetting(
                portalData.settings,
                'stage1BannerTitle',
                currentLang
              );
              const stage1BannerBody = getLocalizedPortalSetting(
                portalData.settings,
                'stage1BannerBody',
                currentLang
              );
              const dayNote = (todayScheduleSummary.day?.notes || '').trim();
              const isCheckedIn = Boolean(
                todayStudentAttendance && todayStudentAttendance.status !== 'absent'
              );
              const attStatusMeta =
                isCheckedIn && todayStudentAttendance
                  ? getAttendanceStatusMeta(
                      todayStudentAttendance.status,
                      todayStudentAttendance.minutesDelta
                    )
                  : null;
              const localizedAttStatusLabel =
                isCheckedIn && todayStudentAttendance
                  ? todayStudentAttendance.status === 'late'
                    ? (todayStudentAttendance.minutesDelta || 0) >= 15
                      ? getHomeUiText(homeUiTexts, 'welcome_att_very_late', currentLang)
                      : getHomeUiText(homeUiTexts, 'welcome_att_late', currentLang)
                    : todayStudentAttendance.status === 'absent'
                    ? getHomeUiText(homeUiTexts, 'welcome_att_absent', currentLang)
                    : getHomeUiText(homeUiTexts, 'welcome_att_present', currentLang)
                  : '';

              return (
                <div className="max-w-4xl w-full mx-auto bg-white rounded-3xl border border-slate-200 shadow-lg p-5 sm:p-6 space-y-4">
                  {/* 1. Greeting with subscriber name + Program/Classroom pills + Date/Time */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-100">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                          {currentStudent
                            ? `${getHomeUiText(homeUiTexts, 'welcome_greeting_student', currentLang)} ${currentStudent.name}`
                            : getHomeUiText(homeUiTexts, 'welcome_greeting_guest', currentLang)}
                        </h1>
                        {localizedProgName && (
                          <span
                            className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold border inline-flex items-center gap-1.5 ${pMeta.pillBg} ${pMeta.pillText} ${pMeta.pillBorder}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${pMeta.dotBg}`} />
                            <span>{localizedProgName}</span>
                          </span>
                        )}
                        {activeCustomPlan ? (
                          <span className="px-2.5 py-0.5 rounded-lg bg-fuchsia-50 text-fuchsia-900 border border-fuchsia-200 text-[11px] font-extrabold inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-fuchsia-700" />
                            <span>جدول خاص: {activeCustomPlan.name}</span>
                          </span>
                        ) : (
                          hasMultipleClassrooms &&
                          localizedClsName && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-teal-50 text-teal-900 border border-teal-200 text-[11px] font-extrabold inline-flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-teal-700" />
                              <span>{localizedClsName}</span>
                            </span>
                          )
                        )}
                        {isStage1 && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
                            {getHomeUiText(homeUiTexts, 'welcome_stage1_badge', currentLang)}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-500 font-bold flex flex-wrap items-center gap-2">
                        <span>{dateMeta.weekday}</span>
                        <span>·</span>
                        <span className="font-mono">{dateMeta.formattedDate}</span>
                        {todayScheduleSummary.startTime && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-indigo-700 font-extrabold tabular-nums">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{todayScheduleSummary.startTime}</span>
                            </span>
                          </>
                        )}
                        {!todayScheduleSummary.isProgramEnded && todayScheduleSummary.day && (
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${dayTypeMeta.badgeBg} ${dayTypeMeta.badgeText} ${dayTypeMeta.badgeBorder}`}
                          >
                            {dayTypeLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {isStage1 && (
                      <button
                        type="button"
                        onClick={handleRefreshCurrentStudentStage}
                        disabled={isRefreshingStudentStage}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors shrink-0"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isRefreshingStudentStage ? 'animate-spin' : ''}`}
                        />
                        <span>{getHomeUiText(homeUiTexts, 'welcome_check_upgrade_btn', currentLang)}</span>
                      </button>
                    )}
                  </div>

                  {/* 2. Essential Notes Only (if present) */}
                  {(progWelcomeTitle ||
                    progWelcomeBody ||
                    dayNote ||
                    (isStage1 && (stage1BannerTitle || stage1BannerBody))) && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 space-y-1 text-xs text-slate-700 font-semibold">
                      {(progWelcomeTitle || progWelcomeBody) && (
                        <div>
                          {progWelcomeTitle && (
                            <span className="font-extrabold text-slate-900 ml-1.5">
                              {progWelcomeTitle}:
                            </span>
                          )}
                          {progWelcomeBody && <span className="whitespace-pre-line">{progWelcomeBody}</span>}
                        </div>
                      )}
                      {dayNote && <div className="text-slate-600">{dayNote}</div>}
                      {isStage1 && (stage1BannerTitle || stage1BannerBody) && (
                        <div className="text-amber-900">
                          {stage1BannerTitle && (
                            <span className="font-extrabold ml-1">
                              {stage1BannerTitle}:
                            </span>
                          )}
                          <span>{stage1BannerBody}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Live / In-Person Attendance Info OR Program Ended Notice */}
                  {todayScheduleSummary.isProgramEnded ? (
                    <div className="rounded-2xl bg-slate-100 border border-slate-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-extrabold text-slate-700">
                      <Archive className="w-4 h-4 text-slate-600 shrink-0" />
                      <span>
                        {getHomeUiText(homeUiTexts, 'welcome_program_ended', currentLang)} ({todayScheduleSummary.archiveDate})
                      </span>
                    </div>
                  ) : (
                    todayScheduleSummary.dayType === 'attendance' && (
                      <div className="rounded-2xl bg-purple-50 border border-purple-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        {todayScheduleSummary.attendanceMode === 'in_person' ? (
                          <div className="flex items-center gap-2 text-xs font-extrabold text-purple-950">
                            <Building2 className="w-4 h-4 text-purple-700 shrink-0" />
                            <span>
                              {getHomeUiText(homeUiTexts, 'welcome_live_inperson', currentLang)}
                              {todayScheduleSummary.classroomLocation
                                ? ` — ${todayScheduleSummary.classroomLocation}`
                                : ''}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 text-xs font-extrabold text-purple-950">
                              <Video className="w-4 h-4 text-purple-700 shrink-0" />
                              <span>{getHomeUiText(homeUiTexts, 'welcome_live_online', currentLang)}</span>
                            </div>
                            {todayScheduleSummary.liveUrl && (
                              <a
                                href={todayScheduleSummary.liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold"
                              >
                                <span>{getHomeUiText(homeUiTexts, 'welcome_enter_live_btn', currentLang)}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </>
                        )}
                      </div>
                    )
                  )}

                  {/* 4. Action Buttons Row: Check-in + Today's Lessons + Schedule + Telegram Link (only if unlinked) */}
                  <div className="flex flex-wrap items-center gap-2">
                    {!currentStudent ? (
                      <button
                        type="button"
                        onClick={() => setIsLoginModalOpen(true)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{getHomeUiText(homeUiTexts, 'welcome_login_checkin_btn', currentLang)}</span>
                      </button>
                    ) : isCheckedIn ? (
                      <div className="px-4 py-2 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span>{getHomeUiText(homeUiTexts, 'welcome_checked_in_badge', currentLang)}</span>
                        {(localizedAttStatusLabel || attStatusMeta) && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white/80 text-[10px] font-extrabold text-emerald-800">
                            {localizedAttStatusLabel || attStatusMeta?.shortAr}
                          </span>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleConfirmTodayAttendance}
                        disabled={isCheckingInAttendance}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
                      >
                        {isCheckingInAttendance ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserCheck className="w-4 h-4" />
                        )}
                        <span>
                          {isCheckingInAttendance
                            ? getHomeUiText(homeUiTexts, 'welcome_checkin_saving', currentLang)
                            : todayStudentAttendance?.status === 'absent'
                            ? getHomeUiText(homeUiTexts, 'welcome_checkin_late_btn', currentLang)
                            : getHomeUiText(homeUiTexts, 'welcome_checkin_btn', currentLang)}
                        </span>
                      </button>
                    )}

                    {!todayScheduleSummary.isProgramEnded && (
                      <button
                        type="button"
                        onClick={() => setShowTodayLessonsInCard((prev) => !prev)}
                        className={`px-4 py-2.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          showTodayLessonsInCard
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-200'
                        }`}
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>{getHomeUiText(homeUiTexts, 'welcome_today_lessons_btn', currentLang)}</span>
                        {todayScheduleSummary.totalLessons > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              showTodayLessonsInCard
                                ? 'bg-white/20 text-white'
                                : 'bg-indigo-600 text-white'
                            }`}
                          >
                            {todayScheduleSummary.totalLessons}
                          </span>
                        )}
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            showTodayLessonsInCard ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}

                    {!todayScheduleSummary.isProgramEnded &&
                      activeScopedSchedule.scopedSchedule.days.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllLessonModals();
                            setIsScheduleModalOpen(true);
                          }}
                          className="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Calendar className="w-4 h-4 text-teal-700" />
                          <span>{getHomeUiText(homeUiTexts, 'welcome_schedule_btn', currentLang)}</span>
                        </button>
                      )}

                    {currentStudent && (
                      <button
                        type="button"
                        onClick={() => {
                          fetchStudentMarkingCorrections(
                            sheetsConfig.webhookUrl,
                            currentStudent.id,
                            currentStudent.name
                          )
                            .then((corrs) => setStudentCorrections(corrs))
                            .catch(() => {});
                          setIsStudentCorrectionsModalOpen(true);
                        }}
                        className="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ClipboardCheck className="w-4 h-4 text-emerald-700" />
                        <span>{getHomeUiText(homeUiTexts, 'welcome_teacher_corrections_btn', currentLang)}</span>
                        {studentCorrections.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                            {studentCorrections.length}
                          </span>
                        )}
                      </button>
                    )}

                    {tgLink && (
                      <a
                        href={tgLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                      >
                        <Bot className="w-4 h-4" />
                        <span>{getHomeUiText(homeUiTexts, 'welcome_telegram_link_btn', currentLang)}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* 5. Expandable Today's Lessons Drawer */}
                  {!todayScheduleSummary.isProgramEnded && showTodayLessonsInCard && (
                    <div className="pt-3 border-t border-slate-100 space-y-2.5 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-800">
                        <span>{todayScheduleSummary.sessionTitle}</span>
                        {todayScheduleSummary.totalLessons > 0 && (
                          <span className="text-[11px] font-bold text-slate-500">
                            {todayScheduleSummary.totalLessons}{' '}
                            {getHomeUiText(homeUiTexts, 'welcome_lessons_count_suffix', currentLang)}
                          </span>
                        )}
                      </div>

                      {todayScheduleSummary.allLessonRefs.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {todayScheduleSummary.allLessonRefs.map((ref) => {
                            const exMeta = SCHEDULE_EXERCISE_META[ref.exerciseType];
                            return (
                              <button
                                key={ref.key}
                                type="button"
                                onClick={() => handleOpenScheduledLesson(ref)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-transform hover:scale-[1.02] cursor-pointer ${exMeta.badgeBg} ${exMeta.badgeText} ${exMeta.badgeBorder}`}
                              >
                                <span className="px-1.5 py-0.5 rounded-md bg-white/80 text-[10px] font-extrabold">
                                  {exMeta.shortAr}
                                </span>
                                <span>{ref.topicName}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 font-semibold">
                          {getHomeUiText(homeUiTexts, 'welcome_no_lessons_today', currentLang)}
                        </div>
                      )}
                    </div>
                  )}

                  {attendanceFeedback && (
                    <div
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                        attendanceFeedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : attendanceFeedback.type === 'warn'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {attendanceFeedback.text}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Dynamic Home Content Showcase (filtered by student's active training program) */}
            <HomeContentShowcase
              blocks={homeContentBlocks}
              activeProgramId={activeScopedSchedule.activeProgram.id}
              programsList={activeScopedSchedule.programs}
              lang={currentLang}
              uiTexts={homeUiTexts}
            />
          </div>
        ) : appMode === 'matching' ? (
          /* ========================================================
             3. WORD MATCHING ARENA (تمرين وصل الكلمات)
             ======================================================== */
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            {(() => {
              const resolvedSubject = resolvedMatchingSubject;
              const resolvedSubjectId = resolvedMatchingSubjectId;
              const totalExercises = resolvedSubject?.exercises.length || 0;
              const safeExIdx =
                totalExercises > 0
                  ? Math.min(Math.max(0, resolvedMatchingExerciseIdx), totalExercises - 1)
                  : 0;
              const activeExNumber =
                resolvedSubject?.exercises[safeExIdx]?.exerciseNumber || safeExIdx + 1;

              return (
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                  {/* Start Side: Home + Back to Pronunciation + Matching Lessons Modal */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setCurrentView('landing')}
                      className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all cursor-pointer shadow-2xs"
                      title={currentLang === 'ar' ? 'الصفحة الرئيسية' : currentLang === 'th' ? 'หน้าหลัก' : 'Home'}
                    >
                      <Home className="w-4 h-4 text-slate-700" />
                    </button>

                    <button
                      onClick={() => setAppMode('pronunciation')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                      title={t('matching_back_pronunciation', 'العودة إلى تمرين نطق الكلمات')}
                    >
                      <span>🎙️</span>
                      <span>{t('matching_back_pronunciation', 'العودة لتمرين النطق')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={openMatchingLessonsModal}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                      title={t('matching_lessons_list_btn', 'قائمة الدروس 📑')}
                    >
                      <span>{t('matching_lessons_list_btn', 'قائمة الدروس 📑')}</span>
                    </button>
                  </div>

                  {/* End Side: Subject Selector + Exercise Counter / Pagination */}
                  {resolvedSubject && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                      <div className="px-2.5 py-1 rounded-xl bg-purple-50 text-purple-900 font-bold border border-purple-200/80 flex items-center gap-1.5">
                        <span className="text-purple-700 font-normal">
                          {t('matching_subject_label', 'الموضوع:')}
                        </span>
                        <select
                          value={resolvedSubjectId}
                          onChange={(e) => {
                            setActiveMatchingSubjectId(e.target.value);
                            setActiveMatchingExerciseIdx(0);
                          }}
                          className="bg-transparent font-bold text-purple-950 focus:outline-hidden cursor-pointer max-w-[170px] truncate"
                        >
                          {visibleMatchingSubjects.map((subj) => (
                            <option key={subj.id} value={subj.id}>
                              {getTranslatedMatchingSubject(subj.subjectName, currentLang, translations)} ({subj.exercises.length})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (safeExIdx > 0) {
                              setActiveMatchingSubjectId(resolvedSubjectId);
                              setActiveMatchingExerciseIdx(safeExIdx - 1);
                            }
                          }}
                          disabled={safeExIdx === 0}
                          className="p-0.5 rounded-lg hover:bg-white disabled:opacity-35 text-slate-700 cursor-pointer disabled:cursor-not-allowed transition-all"
                          title={currentLang === 'ar' ? 'التمرين السابق' : 'Previous'}
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>

                        <span className="px-1.5 text-slate-800 font-bold whitespace-nowrap">
                          {t('matching_exercise_label', 'التمرين')} {activeExNumber} {t('matching_of_label', 'من')} {totalExercises}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            if (safeExIdx < totalExercises - 1) {
                              setActiveMatchingSubjectId(resolvedSubjectId);
                              setActiveMatchingExerciseIdx(safeExIdx + 1);
                            }
                          }}
                          disabled={safeExIdx >= totalExercises - 1}
                          className="p-0.5 rounded-lg hover:bg-white disabled:opacity-35 text-slate-700 cursor-pointer disabled:cursor-not-allowed transition-all"
                          title={currentLang === 'ar' ? 'التمرين التالي' : 'Next'}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <WordMatchingArena
              subjects={visibleMatchingSubjects}
              currentStudent={currentStudent}
              webhookUrl={sheetsConfig.webhookUrl}
              currentLang={currentLang}
              translations={translations}
              t={t}
              activeSubjectId={resolvedMatchingSubjectId}
              activeExerciseIndex={resolvedMatchingExerciseIdx}
              onSelectSubjectExercise={(sId, exIdx) => {
                setActiveMatchingSubjectId(sId);
                setActiveMatchingExerciseIdx(exIdx);
              }}
              onOpenMatchingLessonsModal={openMatchingLessonsModal}
              onBackToPronunciation={() => setAppMode('pronunciation')}
              onRequestLogin={() => setIsLoginModalOpen(true)}
              matchingHistory={matchingHistory}
              retryNonce={matchingRetryNonce}
              retryBanner={matchingRetryBanner}
              onMatchingSubmitted={(submitted) => {
                if (!submitted) return;
                const ts = new Date().toLocaleString('ar-SA');
                setMatchingHistory((prev) => {
                  const cleanSubj = submitted.subjectName.trim();
                  const existingIdx = prev.findIndex((item) => (item.lessonSubject || '').trim() === cleanSubj);
                  const newEntry = {
                    exerciseNumber: submitted.exerciseNumber,
                    formulaString: submitted.formulaString,
                    percentage: submitted.percentage,
                  };
                  if (existingIdx >= 0) {
                    const next = [...prev];
                    const existing = next[existingIdx];
                    const filteredEx = (existing.exercises || []).filter(
                      (e) => e.exerciseNumber !== submitted.exerciseNumber
                    );
                    filteredEx.push(newEntry);
                    filteredEx.sort((a, b) => a.exerciseNumber - b.exerciseNumber);
                    next[existingIdx] = {
                      ...existing,
                      timestamp: ts,
                      completionStatus: submitted.completionStatus,
                      exercises: filteredEx,
                    };
                    return next;
                  }
                  return [
                    {
                      id: `local-ans2-${Date.now()}`,
                      timestamp: ts,
                      studentId: currentStudent?.id || '',
                      studentName: currentStudent?.name || '',
                      lessonSubject: cleanSubj,
                      completionStatus: submitted.completionStatus,
                      exercises: [newEntry],
                    },
                    ...prev,
                  ];
                });
              }}
            />
          </div>
        ) : appMode === 'dictation' ? (
          /* ========================================================
             4. DICTATION & WORD BUILDING ARENA (تمرين الإملاء - كلمات)
             ======================================================== */
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            {(() => {
              const resolvedSubject = resolvedDictationSubject;
              const resolvedSubjectId = resolvedDictationSubjectId;
              const totalExercises = resolvedSubject?.exercises.length || 0;
              const safeExIdx =
                totalExercises > 0
                  ? Math.min(Math.max(0, resolvedDictationExerciseIdx), totalExercises - 1)
                  : 0;
              const activeExNumber =
                resolvedSubject?.exercises[safeExIdx]?.exerciseNumber || safeExIdx + 1;

              return (
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setCurrentView('landing')}
                      className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all cursor-pointer shadow-2xs"
                      title={currentLang === 'ar' ? 'الصفحة الرئيسية' : currentLang === 'th' ? 'หน้าหลัก' : 'Home'}
                    >
                      <Home className="w-4 h-4 text-slate-700" />
                    </button>

                    <button
                      type="button"
                      onClick={openDictationLessonsModal}
                      className="p-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200/80 rounded-xl transition-all cursor-pointer shadow-2xs"
                      title={t('dictation_lessons_list_btn', 'قائمة الدروس')}
                      aria-label={t('dictation_lessons_list_btn', 'قائمة الدروس')}
                    >
                      <List className="w-4 h-4 text-teal-700" />
                    </button>
                  </div>

                  {resolvedSubject && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                      <div className="px-2.5 py-1 rounded-xl bg-teal-50 text-teal-900 font-bold border border-teal-200/80 flex items-center">
                        <select
                          value={resolvedSubjectId}
                          onChange={(e) => {
                            setActiveDictationSubjectId(e.target.value);
                            setActiveDictationExerciseIdx(0);
                          }}
                          className="bg-transparent font-bold text-teal-950 focus:outline-hidden cursor-pointer max-w-[190px] truncate"
                        >
                          {visibleDictationSubjects.map((subj) => (
                            <option key={subj.id} value={subj.id}>
                              {getTranslatedDictationSubject(subj.subjectName, currentLang, translations)} ({subj.exercises.length})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (safeExIdx > 0) {
                              setActiveDictationSubjectId(resolvedSubjectId);
                              setActiveDictationExerciseIdx(safeExIdx - 1);
                            }
                          }}
                          disabled={safeExIdx === 0}
                          className="p-0.5 rounded-lg hover:bg-white disabled:opacity-35 text-slate-700 cursor-pointer disabled:cursor-not-allowed transition-all"
                          title={currentLang === 'ar' ? 'التمرين السابق' : 'Previous'}
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>

                        <span className="px-1.5 text-slate-800 font-bold whitespace-nowrap">
                          {t('matching_exercise_label', 'التمرين')} {activeExNumber} {t('matching_of_label', 'من')} {totalExercises}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            if (safeExIdx < totalExercises - 1) {
                              setActiveDictationSubjectId(resolvedSubjectId);
                              setActiveDictationExerciseIdx(safeExIdx + 1);
                            }
                          }}
                          disabled={safeExIdx >= totalExercises - 1}
                          className="p-0.5 rounded-lg hover:bg-white disabled:opacity-35 text-slate-700 cursor-pointer disabled:cursor-not-allowed transition-all"
                          title={currentLang === 'ar' ? 'التمرين التالي' : 'Next'}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <DictationArena
              subjects={visibleDictationSubjects}
              currentStudent={currentStudent}
              webhookUrl={sheetsConfig.webhookUrl}
              currentLang={currentLang}
              translations={translations}
              t={t}
              activeSubjectId={resolvedDictationSubjectId}
              activeExerciseIndex={resolvedDictationExerciseIdx}
              onSelectSubjectExercise={(sId, exIdx) => {
                setActiveDictationSubjectId(sId);
                setActiveDictationExerciseIdx(exIdx);
              }}
              onBackToPronunciation={() => setAppMode('pronunciation')}
              onRequestLogin={() => setIsLoginModalOpen(true)}
              dictationHistory={dictationHistory}
              retryNonce={dictationRetryNonce}
              retryBanner={dictationRetryBanner}
              onDictationSubmitted={(submitted) => {
                if (!submitted) return;
                const ts = new Date().toLocaleString('ar-SA');
                setDictationHistory((prev) => {
                  const cleanSubj = submitted.subjectName.trim();
                  const existingIdx = prev.findIndex((item) => (item.lessonSubject || '').trim() === cleanSubj);
                  const newEntry = {
                    exerciseNumber: submitted.exerciseNumber,
                    formulaString: submitted.formulaString,
                    percentage: submitted.percentage,
                  };
                  if (existingIdx >= 0) {
                    const next = [...prev];
                    const existing = next[existingIdx];
                    const filteredEx = (existing.exercises || []).filter(
                      (e) => e.exerciseNumber !== submitted.exerciseNumber
                    );
                    filteredEx.push(newEntry);
                    filteredEx.sort((a, b) => a.exerciseNumber - b.exerciseNumber);
                    next[existingIdx] = {
                      ...existing,
                      timestamp: ts,
                      completionStatus: submitted.completionStatus,
                      exercises: filteredEx,
                    };
                    return next;
                  }
                  return [
                    {
                      id: `local-ans3-${Date.now()}`,
                      timestamp: ts,
                      studentId: currentStudent?.id || '',
                      studentName: currentStudent?.name || '',
                      lessonSubject: cleanSubj,
                      completionStatus: submitted.completionStatus,
                      exercises: [newEntry],
                    },
                    ...prev,
                  ];
                });
              }}
            />
          </div>
        ) : appMode === 'writing' ? (
          /* ========================================================
             5. WRITING & AR WHITEBOARD ARENA (تمرين الكتابة)
             ======================================================== */
          <div className="w-full animate-in fade-in duration-300">
            <WritingArena
              allTemplates={visibleWritingTemplates}
              isScheduleRestricted={scheduleFiltered.enforceStrictHide}
              onUpdateTemplates={(updated) => {
                const visibleIds = new Set(visibleWritingTemplates.map((t) => t.id));
                const updatedIds = new Set(updated.map((t) => t.id));
                const hiddenTemplates = writingTemplates.filter(
                  (t) => !visibleIds.has(t.id) && !updatedIds.has(t.id)
                );
                const merged = [...updated, ...hiddenTemplates];
                setWritingTemplates(merged);
                writingSheetService.saveLocalTemplates(merged);
              }}
              selectedTemplate={activeSelectedWritingTemplate}
              onSelectTemplate={setSelectedWritingTemplate}
              boardStyle={writingBoardStyle}
              onSelectBoardStyle={setWritingBoardStyle}
              guideColor={writingGuideColor}
              onSelectGuideColor={setWritingGuideColor}
              templateOpacity={writingTemplateOpacity}
              onChangeTemplateOpacity={setWritingTemplateOpacity}
              saveArCameraPhoto={writingSaveArCameraPhoto}
              arRewards={writingArRewards}
              arIntroReward={writingArIntroReward}
              onSyncARRewardsFromCloud={() => syncWritingARRewardsFromCloud()}
              previewRewardRequest={writingPreviewRewardRequest}
              currentStudent={currentStudent}
              onOpenStudentLogin={() => setIsLoginModalOpen(true)}
              onStudentLogout={handleLogout}
              isAdminAuthenticated={isAdminAuthenticated}
              onOpenAdminWriting={() => handleOpenAdmin('writing')}
              onBackToPronunciation={() => setAppMode('pronunciation')}
              webhookUrl={sheetsConfig.webhookUrl}
              writingHistory={writingHistory}
              currentLang={currentLang}
              translations={translations}
              onRefreshWritingHistory={() => {
                if (currentStudent && sheetsConfig.webhookUrl) {
                  fetchStudentWritingHistory(sheetsConfig.webhookUrl, currentStudent.id, currentStudent.name)
                    .then((wh) => {
                      if (wh) setWritingHistory(wh);
                    })
                    .catch(() => {});
                } else {
                  fetchStudentWritingHistory('', '', '')
                    .then((wh) => {
                      if (wh) setWritingHistory(wh);
                    })
                    .catch(() => {});
                }
              }}
              onWritingSubmitted={(submitted) => {
                if (!submitted) return;
                const newEntry = {
                  slotIndex: submitted.slotIndex,
                  category: submitted.category,
                  title: submitted.title,
                  imageUrl: submitted.imageUrl || '',
                  score: submitted.score,
                  details: submitted.details,
                };
                saveLocalWritingSubmission(
                  currentStudent?.id || '',
                  currentStudent?.name || '',
                  submitted.topic,
                  newEntry,
                  submitted.completionStatus
                );
                const ts = new Date().toLocaleString('ar-SA');
                setWritingHistory((prev) => {
                  const cleanTopic = submitted.topic.trim();
                  const existingIdx = prev.findIndex((item) => (item.topic || '').trim() === cleanTopic);
                  if (existingIdx >= 0) {
                    const next = [...prev];
                    const existing = next[existingIdx];
                    const filteredEx = (existing.exercises || []).filter(
                      (e) =>
                        !(
                          e.slotIndex === submitted.slotIndex &&
                          (e.title || '').trim() === submitted.title.trim()
                        ) && (e.title || '').trim() !== submitted.title.trim()
                    );
                    filteredEx.push(newEntry);
                    filteredEx.sort((a, b) => a.slotIndex - b.slotIndex);
                    next[existingIdx] = {
                      ...existing,
                      timestamp: ts,
                      completionStatus: submitted.completionStatus || existing.completionStatus,
                      exercises: filteredEx,
                    };
                    return next;
                  }
                  return [
                    {
                      id: `local-ans4-${Date.now()}`,
                      timestamp: ts,
                      studentId: currentStudent?.id || '',
                      studentName: currentStudent?.name || '',
                      topic: cleanTopic,
                      completionStatus: submitted.completionStatus || '',
                      exercises: [newEntry],
                    },
                    ...prev,
                  ];
                });
              }}
            />
          </div>
        ) : appMode === 'catch' ? (
          /* ========================================================
             6. AR CATCH & CONNECT ARENA (تحدي اصطياد وتوصيل الحروف - صيد)
             ======================================================== */
          <div className="w-full animate-in fade-in duration-300">
            <CatchArena
              subjects={visibleCatchSubjects}
              currentStudent={currentStudent}
              webhookUrl={sheetsConfig.webhookUrl}
              currentLang={currentLang}
              translations={translations}
              t={t}
              activeSubjectId={resolvedCatchSubjectId}
              activeExerciseIndex={resolvedCatchExerciseIdx}
              onSelectSubjectExercise={(sId, exIdx) => {
                setActiveCatchSubjectId(sId);
                setActiveCatchExerciseIdx(exIdx);
              }}
              onBackToPronunciation={() => setAppMode('pronunciation')}
              onOpenLessons={openCatchLessonsModal}
              onGoHome={() => setCurrentView('landing')}
              isAdminAuthenticated={isAdminAuthenticated}
              onOpenAdminCatch={() => handleOpenAdmin('catch')}
              onRequestLogin={() => setIsLoginModalOpen(true)}
              catchHistory={catchHistory}
              retryNonce={catchRetryNonce}
              retryBanner={catchRetryBanner}
              arRewards={catchArRewards}
              arIntroReward={catchArIntroReward}
              previewRewardRequest={catchPreviewRewardRequest}
              onCatchSubmitted={(submitted) => {
                if (!submitted) return;
                const ts = new Date().toLocaleString('ar-SA');
                setCatchHistory((prev) => {
                  const cleanSubj = submitted.subjectName.trim();
                  const existingIdx = prev.findIndex((item) => (item.lessonSubject || '').trim() === cleanSubj);
                  const newEntry = {
                    exerciseNumber: submitted.exerciseNumber,
                    formulaString: submitted.formulaString,
                    percentage: submitted.percentage,
                  };
                  if (existingIdx >= 0) {
                    const next = [...prev];
                    const existing = next[existingIdx];
                    const filteredEx = (existing.exercises || []).filter(
                      (e) => e.exerciseNumber !== submitted.exerciseNumber
                    );
                    filteredEx.push(newEntry);
                    filteredEx.sort((a, b) => a.exerciseNumber - b.exerciseNumber);
                    next[existingIdx] = {
                      ...existing,
                      timestamp: ts,
                      completionStatus: submitted.completionStatus,
                      exercises: filteredEx,
                    };
                    return next;
                  }
                  return [
                    {
                      id: `local-catch-${Date.now()}`,
                      timestamp: ts,
                      studentId: currentStudent?.id || '',
                      studentName: currentStudent?.name || '',
                      lessonSubject: cleanSubj,
                      completionStatus: submitted.completionStatus,
                      exercises: [newEntry],
                    },
                    ...prev,
                  ];
                });
              }}
            />
          </div>
        ) : appMode === 'video' ? (
          /* ========================================================
             7. STANDALONE INTERACTIVE VIDEO MODULE (فيديو_الأسئلة)
             ======================================================== */
          <div className="w-full animate-in fade-in duration-300">
            <InteractiveVideoArena
              lessons={visibleVideoLessons}
              activeLessonId={resolvedVideoLessonId}
              progressMap={videoProgressMap}
              isResetMode={isVideoResetMode}
              currentStudent={currentStudent}
              webhookUrl={sheetsConfig.webhookUrl}
              currentLang={currentLang}
              t={t}
              onSelectLessonId={(id) => {
                setActiveVideoLessonId(id);
                setIsVideoResetMode(false);
              }}
              onOpenLessonsModal={openVideoLessonsModal}
              onOpenCorrectionsModal={() => setIsVideoCorrectionModalOpen(true)}
              onRequestLogin={() => setIsLoginModalOpen(true)}
              onGoHome={() => setCurrentView('landing')}
              onUpdateProgress={(lessonId, nextProg) => {
                setVideoProgressMap((prev) => ({ ...prev, [lessonId]: nextProg }));
              }}
              onRefreshVideo={refreshAllVideoData}
            />
          </div>
        ) : !activeSelectedItem ? (
          /* ========================================================
             2A. STRICT HIDE EMPTY STATE FOR PRONUNCIATION ARENA
             ======================================================== */
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('landing')}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all cursor-pointer shadow-2xs"
                  title={currentLang === 'ar' ? 'الصفحة الرئيسية' : currentLang === 'th' ? 'หน้าหลัก' : 'Home'}
                >
                  <Home className="w-4 h-4 text-slate-700" />
                </button>

                <button
                  onClick={openPronunciationLessonsModal}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  title={t('eval_open_lessons_btn', 'فتح الدروس')}
                >
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                  <span>({t('eval_open_lessons_btn', 'فتح الدروس')})</span>
                </button>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 text-center max-w-lg mx-auto my-6 shadow-sm space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <Calendar className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {t('schedule_no_unlocked_pronunciation_title', 'لا توجد دروس نطق مفتوحة حالياً')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                {t(
                  'schedule_no_unlocked_lessons_desc',
                  'لا توجد دروس مفتوحة حالياً في هذا القسم — تفتح الدروس تلقائياً حسب جدول الدورة اليومي.'
                )}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {activeScopedSchedule.scopedSchedule.days.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAllLessonModals();
                      setIsScheduleModalOpen(true);
                    }}
                    className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>{t('attendance_view_schedule', 'عرض الجدول')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCurrentView('landing')}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {currentLang === 'ar' ? 'العودة للرئيسية' : 'Home'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ========================================================
             2. PRACTICE & RECORDING ARENA (صفحة الدرس والتسجيل)
             ======================================================== */
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            {/* Top Navigation & Fast Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('landing')}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-all cursor-pointer shadow-2xs"
                  title={currentLang === 'ar' ? 'الصفحة الرئيسية' : currentLang === 'th' ? 'หน้าหลัก' : 'Home'}
                >
                  <Home className="w-4 h-4 text-slate-700" />
                </button>

                <button
                  onClick={openPronunciationLessonsModal}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  title={t('eval_open_lessons_btn', 'فتح الدروس')}
                >
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                  <span>({t('eval_open_lessons_btn', 'فتح الدروس')})</span>
                </button>
              </div>

              {/* Lesson Metadata Badge: الموضوع | الفئة | عدد الدروس في الموضوع */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-900 font-bold border border-emerald-200/80 flex items-center gap-1">
                  <span className="text-emerald-700 font-normal">
                    {currentLang === 'ar' ? 'الموضوع:' : currentLang === 'th' ? 'หัวข้อ:' : 'Subject:'}
                  </span>
                  <span>{activeSelectedItem.lessonSubject || resolvedPronunciationSubject}</span>
                </span>
                {activeSelectedItem.category && (
                  <span className="px-2.5 py-1 rounded-xl bg-sky-50 text-sky-900 font-bold border border-sky-200/80 flex items-center gap-1">
                    <span className="text-sky-700 font-normal">
                      {currentLang === 'ar' ? 'الفئة:' : currentLang === 'th' ? 'หมวดหมู่:' : 'Category:'}
                    </span>
                    <span>
                      {activeSelectedItem.category === 'الحرف'
                        ? t('category_letter', 'الحرف')
                        : activeSelectedItem.category === 'الكلمة'
                        ? t('category_word', 'الكلمة')
                        : activeSelectedItem.category === 'الجملة'
                        ? t('category_sentence', 'الجملة')
                        : activeSelectedItem.category}
                    </span>
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 font-bold border border-slate-200 flex items-center gap-1">
                  <span>
                    {currentLang === 'ar'
                      ? `التمرين ${currentIndex + 1} من ${activeSubjectWords.length}`
                      : currentLang === 'th'
                      ? `แบบฝึกหัดที่ ${currentIndex + 1} จาก ${activeSubjectWords.length}`
                      : `Exercise ${currentIndex + 1} of ${activeSubjectWords.length}`}
                  </span>
                </span>
              </div>
            </div>

            {/* Main Practice Arena - Centered Clean Layout */}
            <div className="max-w-2xl mx-auto w-full flex flex-col gap-6">
              {/* Practice Card */}
              <PracticeCard
                wordItem={activeSelectedItem}
                settings={settings}
                currentStudent={currentStudent}
                onEvaluationComplete={handleEvaluationComplete}
                isEvaluating={isEvaluating}
                setIsEvaluating={setIsEvaluating}
                currentIndex={currentIndex}
                totalCount={activeSubjectWords.length}
                onUpdateSettings={handleUpdateSettings}
                onOpenLessons={openPronunciationLessonsModal}
                isSubmitted={isCurrentAnswerSubmitted}
                onReRecord={() => {
                  setIsCurrentAnswerSubmitted(false);
                  setEvaluation(null);
                  setRecordedAudioUrl(null);
                }}
                retryNonce={pronunciationRetryNonce}
                retryBanner={pronunciationRetryBanner}
                webhookUrl={sheetsConfig.webhookUrl}
                recordedHistoryItem={(() => {
                  if (!currentStudent || !studentHistory.length) return null;
                  const cleanSel = activeSelectedItem.word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim();
                  return (
                    studentHistory.find((h) => {
                      if (h.wordId && h.wordId === activeSelectedItem.id) return true;
                      const hClean = (h.word || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim();
                      return h.word === activeSelectedItem.word || hClean === cleanSel;
                    }) || null
                  );
                })()}
                currentLang={currentLang}
                translations={translations}
                t={t}
              />

              {/* Evaluation Results Card */}
              {evaluation && (
                <EvaluationCard
                  evaluation={evaluation}
                  targetWordItem={activeSelectedItem}
                  recordedAudioUrl={recordedAudioUrl}
                  onRetry={() => {
                    if (isCurrentAnswerSubmitted) {
                      const wordKey = `${(activeSelectedItem.lessonSubject || resolvedPronunciationSubject || '').trim()}::${activeSelectedItem.word.trim()}`;
                      const status = getRetryStatus('pronunciation', currentStudent, wordKey, activeSelectedItem);
                      if (!status.canRetry) return;
                      const outcome = recordStudentRetryAttempt(
                        'pronunciation',
                        currentStudent,
                        wordKey,
                        activeSelectedItem,
                        sheetsConfig.webhookUrl
                      );
                      const nextNonce = pronunciationRetryNonce + 1;
                      setPronunciationRetryNonce(nextNonce);
                      setPronunciationRetryBanner({
                        nonce: nextNonce,
                        message: formatStudentRetryBannerMessage(outcome, currentStudent, t),
                      });
                    } else {
                      setPronunciationRetryBanner(null);
                    }
                    setIsCurrentAnswerSubmitted(false);
                    setEvaluation(null);
                    setRecordedAudioUrl(null);
                  }}
                  onNext={handleNextWord}
                  onOpenLessons={openPronunciationLessonsModal}
                  audioEngine={settings.engine}
                  currentStudent={currentStudent}
                  webhookUrl={sheetsConfig.webhookUrl}
                  driveFolderId={sheetsConfig.teacherDriveFolderId || sheetsConfig.driveFolderId}
                  studentDriveFolderId={sheetsConfig.studentDriveFolderId || STUDENT_AUDIO_DRIVE_FOLDER_ID}
                  lessonSubject={activeSelectedItem.lessonSubject || resolvedPronunciationSubject}
                  wordIndex={currentIndex}
                  onRequestLogin={() => setIsLoginModalOpen(true)}
                  onSubmissionSuccess={(submitted) => {
                    setIsCurrentAnswerSubmitted(true);
                    if (submitted) {
                      const cleanSubmittedWord = submitted.word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim();
                      setStudentHistory((prev) => {
                        const filtered = prev.filter((item) => {
                          const itemClean = (item.word || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim();
                          return item.wordId !== submitted.wordId && item.word !== submitted.word && itemClean !== cleanSubmittedWord;
                        });
                        return [
                          {
                            id: `sub-${Date.now()}`,
                            wordId: submitted.wordId,
                            word: submitted.word,
                            score: submitted.score,
                            grade: submitted.grade,
                            timestamp: Date.now(),
                            spokenText: submitted.spokenText,
                            recordedAudioUrl: submitted.audioUrl,
                            studentName: currentStudent?.name,
                          },
                          ...filtered,
                        ];
                      });
                    }
                  }}
                  currentLang={currentLang}
                  translations={translations}
                  t={t}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer: Dynamic Social Media Channels from sheet "الرئيسية" with NO text */}
      <footer
        className={`border-t border-slate-200/80 bg-white py-6 ${
          currentView === 'practice' && (appMode === 'writing' || appMode === 'catch') ? 'mt-0' : 'mt-12'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 flex flex-wrap items-center justify-center gap-3">
          {homeConfig?.socialLinks && homeConfig.socialLinks.length > 0 ? (
            homeConfig.socialLinks
              .filter((link) => link.url && link.iconKey)
              .map((link, idx) => {
                const brand = getSocialBrandClasses(link.iconKey);
                return (
                  <a
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center border transition-all duration-200 shadow-2xs hover:scale-110 active:scale-95 cursor-pointer ${brand.bg} ${brand.text} ${brand.border} ${brand.hover}`}
                    title={link.iconKey}
                  >
                    <SocialIcon iconKey={link.iconKey} className="w-5 h-5" />
                  </a>
                );
              })
          ) : (
            /* Sample Social Icons ready for user links (Line, Facebook, Instagram, YouTube) */
            <div className="flex flex-wrap items-center justify-center gap-3">
              {[
                { key: 'line', label: 'Line' },
                { key: 'facebook', label: 'Facebook' },
                { key: 'instagram', label: 'Instagram' },
                { key: 'youtube', label: 'YouTube' },
              ].map((item) => {
                const brand = getSocialBrandClasses(item.key);
                return (
                  <div
                    key={item.key}
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center border opacity-60 ${brand.bg} ${brand.text} ${brand.border}`}
                    title={`${item.label} (في انتظار إدخال الرابط في ورقة الرئيسية)`}
                  >
                    <SocialIcon iconKey={item.key} className="w-5 h-5" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </footer>

      {/* Modals */}
      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        history={currentStudent ? studentHistory : history}
        matchingHistory={matchingHistory}
        dictationHistory={dictationHistory}
        catchHistory={catchHistory}
        videoLessons={visibleVideoLessons}
        videoProgressMap={videoProgressMap}
        studentCorrections={studentCorrections}
        liveBroadcastAttendance={liveBroadcastAttendance}
        onOpenVideoCorrection={(title) => {
          setSelectedVideoCorrectionTitle(title);
          setIsVideoCorrectionModalOpen(true);
        }}
        onClearHistory={handleClearHistory}
        currentStudent={currentStudent}
        isSyncingFromSheets={isSyncingAnswers1}
        isSyncingMatching={isSyncingMatching}
        isSyncingDictation={isSyncingDictation}
        isSyncingCatch={isSyncingCatch}
        isSyncingLiveBroadcast={isSyncingLiveBroadcast}
        defaultTab={
          appMode === 'video'
            ? 'video'
            : appMode === 'catch'
            ? 'catch'
            : appMode === 'dictation'
            ? 'dictation'
            : appMode === 'matching'
            ? 'matching'
            : 'pronunciation'
        }
        currentLang={currentLang}
        translations={translations}
        courseSchedule={courseSchedule}
        t={t}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />

      <GuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        defaultEvalMode={settings.preferredEvaluationMode}
        onUpdateDefaultEvalMode={(mode) => handleUpdateSettings({ preferredEvaluationMode: mode })}
      />

      {/* Lessons Selector Modal */}
      <LessonsModal
        isOpen={isLessonsModalOpen}
        onClose={() => setIsLessonsModalOpen(false)}
        curriculum={visibleCurriculum}
        selectedItem={activeSelectedItem || selectedItem}
        onSelectItem={handleSelectWord}
        subjectsList={visibleSubjects}
        selectedSubject={resolvedPronunciationSubject}
        onSelectSubject={setStudentSubject}
        scoresMap={studentScoresMap}
        currentStudent={currentStudent}
        isScheduleRestricted={scheduleFiltered.enforceStrictHide}
        t={t}
      />

      {/* Matching Lessons Selector Modal (ورقة وصل) */}
      <MatchingLessonsModal
        isOpen={isMatchingLessonsModalOpen}
        onClose={() => setIsMatchingLessonsModalOpen(false)}
        subjects={visibleMatchingSubjects}
        activeSubjectId={resolvedMatchingSubjectId}
        activeExerciseIndex={resolvedMatchingExerciseIdx}
        onSelectSubjectExercise={(subjId, exIdx, isRetry) => {
          setActiveMatchingSubjectId(subjId);
          setActiveMatchingExerciseIdx(exIdx);
          if (isRetry) {
            const subj = visibleMatchingSubjects.find((s) => s.id === subjId);
            const ex = subj?.exercises[exIdx];
            if (subj && ex) {
              const rKey = `${subj.subjectName.trim()}::ex-${ex.exerciseNumber}`;
              const status = getRetryStatus('matching', currentStudent, rKey, ex);
              if (status.canRetry) {
                const outcome = recordStudentRetryAttempt(
                  'matching',
                  currentStudent,
                  rKey,
                  ex,
                  sheetsConfig.webhookUrl
                );
                const nextNonce = matchingRetryNonce + 1;
                setMatchingRetryNonce(nextNonce);
                setMatchingRetryBanner({
                  nonce: nextNonce,
                  message: formatStudentRetryBannerMessage(outcome, currentStudent, t),
                });
              }
            }
          } else {
            setMatchingRetryBanner(null);
          }
          closeAllLessonModals();
          setAppMode('matching');
          setCurrentView('practice');
        }}
        onOpenAdminMatching={() => {
          closeAllLessonModals();
          handleOpenAdmin();
        }}
        matchingHistory={matchingHistory}
        currentStudent={currentStudent}
        isScheduleRestricted={scheduleFiltered.enforceStrictHide}
        currentLang={currentLang}
        translations={translations}
        t={t}
      />

      {/* Dictation Lessons Selector Modal (ورقة كلمات) */}
      <DictationLessonsModal
        isOpen={isDictationLessonsModalOpen}
        onClose={() => setIsDictationLessonsModalOpen(false)}
        subjects={visibleDictationSubjects}
        activeSubjectId={resolvedDictationSubjectId}
        activeExerciseIndex={resolvedDictationExerciseIdx}
        onSelectSubjectExercise={(subjId, exIdx, isRetry) => {
          setActiveDictationSubjectId(subjId);
          setActiveDictationExerciseIdx(exIdx);
          if (isRetry) {
            const subj = visibleDictationSubjects.find((s) => s.id === subjId);
            const ex = subj?.exercises[exIdx];
            if (subj && ex) {
              const rKey = `${subj.subjectName.trim()}::ex-${ex.exerciseNumber}`;
              const status = getRetryStatus('dictation', currentStudent, rKey, ex);
              if (status.canRetry) {
                const outcome = recordStudentRetryAttempt(
                  'dictation',
                  currentStudent,
                  rKey,
                  ex,
                  sheetsConfig.webhookUrl
                );
                const nextNonce = dictationRetryNonce + 1;
                setDictationRetryNonce(nextNonce);
                setDictationRetryBanner({
                  nonce: nextNonce,
                  message: formatStudentRetryBannerMessage(outcome, currentStudent, t),
                });
              }
            }
          } else {
            setDictationRetryBanner(null);
          }
          closeAllLessonModals();
          setAppMode('dictation');
          setCurrentView('practice');
        }}
        onOpenAdminDictation={() => {
          closeAllLessonModals();
          handleOpenAdmin();
        }}
        dictationHistory={dictationHistory}
        currentStudent={currentStudent}
        isScheduleRestricted={scheduleFiltered.enforceStrictHide}
        currentLang={currentLang}
        translations={translations}
        t={t}
      />

      {/* AR Catch Lessons Selector Modal (ورقة صيد) */}
      <CatchLessonsModal
        isOpen={isCatchLessonsModalOpen}
        onClose={() => setIsCatchLessonsModalOpen(false)}
        subjects={visibleCatchSubjects}
        activeSubjectId={resolvedCatchSubjectId}
        activeExerciseIndex={resolvedCatchExerciseIdx}
        onSelectSubjectExercise={(subjId, exIdx, isRetry) => {
          setActiveCatchSubjectId(subjId);
          setActiveCatchExerciseIdx(exIdx);
          if (isRetry) {
            const subj = visibleCatchSubjects.find((s) => s.id === subjId);
            const ex = subj?.exercises[exIdx];
            if (subj && ex) {
              const rKey = `${subj.subjectName.trim()}::ex-${ex.exerciseNumber}`;
              const status = getRetryStatus('catch', currentStudent, rKey, ex);
              if (status.canRetry) {
                const outcome = recordStudentRetryAttempt(
                  'catch',
                  currentStudent,
                  rKey,
                  ex,
                  sheetsConfig.webhookUrl
                );
                const nextNonce = catchRetryNonce + 1;
                setCatchRetryNonce(nextNonce);
                setCatchRetryBanner({
                  nonce: nextNonce,
                  message: formatStudentRetryBannerMessage(outcome, currentStudent, t),
                });
              }
            }
          } else {
            setCatchRetryBanner(null);
          }
          closeAllLessonModals();
          setAppMode('catch');
          setCurrentView('practice');
        }}
        onOpenAdminCatch={() => {
          closeAllLessonModals();
          handleOpenAdmin('catch');
        }}
        catchHistory={catchHistory}
        currentStudent={currentStudent}
        isScheduleRestricted={scheduleFiltered.enforceStrictHide}
        currentLang={currentLang}
        translations={translations}
        t={t}
      />

      {/* Interactive Video Lessons & Corrections Modals */}
      <VideoLessonsModal
        isOpen={isVideoLessonsModalOpen}
        onClose={() => setIsVideoLessonsModalOpen(false)}
        lessons={visibleVideoLessons}
        activeLessonId={resolvedVideoLessonId}
        progressMap={videoProgressMap}
        currentStudent={currentStudent}
        webhookUrl={sheetsConfig.webhookUrl}
        onSelectLesson={(lessonId, isRetry) => {
          setActiveVideoLessonId(lessonId);
          setIsVideoResetMode(Boolean(isRetry));
          closeAllLessonModals();
          setAppMode('video');
          setCurrentView('practice');
        }}
        onOpenCorrections={() => {
          setSelectedVideoCorrectionTitle(undefined);
          setIsVideoLessonsModalOpen(false);
          setIsVideoCorrectionModalOpen(true);
        }}
        onOpenLessonCorrection={(lessonTitle) => {
          setSelectedVideoCorrectionTitle(lessonTitle);
          setIsVideoLessonsModalOpen(false);
          setIsVideoCorrectionModalOpen(true);
        }}
        onRefreshLessons={refreshAllVideoData}
        onUpdateProgress={(lessonId, nextProg) => {
          setVideoProgressMap((prev) => ({ ...prev, [lessonId]: nextProg }));
        }}
        isScheduleRestricted={scheduleFiltered.enforceStrictHide}
        t={t}
        currentLang={currentLang}
      />

      <VideoCorrectionModal
        isOpen={isVideoCorrectionModalOpen}
        onClose={() => {
          setIsVideoCorrectionModalOpen(false);
          setSelectedVideoCorrectionTitle(undefined);
        }}
        webhookUrl={sheetsConfig.webhookUrl}
        studentId={currentStudent?.id || ''}
        studentName={currentStudent?.name || ''}
        lessons={visibleVideoLessons}
        progressMap={videoProgressMap}
        studentCorrections={studentCorrections}
        selectedLessonTitle={
          selectedVideoCorrectionTitle ??
          (appMode === 'video'
            ? visibleVideoLessons.find((l) => l.id === resolvedVideoLessonId)?.title
            : undefined)
        }
        onRefreshProgress={refreshAllVideoData}
        t={t}
      />

      <StudentCorrectionsModal
        isOpen={isStudentCorrectionsModalOpen}
        onClose={() => setIsStudentCorrectionsModalOpen(false)}
        studentId={currentStudent?.id || ''}
        studentName={currentStudent?.name || ''}
        corrections={studentCorrections}
        currentLang={currentLang}
        translations={translations}
        onRefresh={async () => {
          if (!currentStudent) return;
          const next = await fetchStudentMarkingCorrections(
            sheetsConfig.webhookUrl,
            currentStudent.id,
            currentStudent.name
          );
          setStudentCorrections(next);
        }}
      />

      <CourseScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        schedule={courseSchedule}
        currentStudent={currentStudent}
        isAdminAuthenticated={isAdminAuthenticated}
        initialProgramId={schedulePreviewProgramId}
        initialClassroomId={schedulePreviewClassroomId || undefined}
        initialCustomPlanId={schedulePreviewCustomPlanId || undefined}
        currentLang={currentLang}
        translations={translations}
        t={t}
        curriculum={curriculum}
        studentHistory={studentHistory}
        matchingSubjects={matchingSubjects}
        matchingHistory={matchingHistory}
        dictationSubjects={dictationSubjects}
        dictationHistory={dictationHistory}
        writingTemplates={writingTemplates}
        writingHistory={writingHistory}
        catchSubjects={catchSubjects}
        catchHistory={catchHistory}
        videoLessons={videoLessons}
        videoProgressMap={videoProgressMap}
        onOpenScheduledLesson={handleOpenScheduledLesson}
        pdfSettings={pdfSettings}
        attendanceRecords={attendanceRecords}
        liveBroadcastAttendance={liveBroadcastAttendance}
        homeLogoUrl={homeConfig?.logoUrl}
        platformTitle={homeConfig?.title}
      />

      {/* Student Login & Registration Verification Modal */}
      <StudentLoginModal
        isOpen={isLoginModalOpen}
        isMandatory={false}
        initialName={loginModalPrefill.name}
        initialId={loginModalPrefill.id}
        initialError={loginModalPrefill.error}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        onOpenRegistration={() => {
          setIsLoginModalOpen(false);
          setIsRegistrationModalOpen(true);
        }}
        webhookUrl={sheetsConfig.webhookUrl}
        t={t}
        currentLang={currentLang}
        onSelectLang={handleSelectLang}
      />

      <PortalRegistrationModal
        isOpen={isRegistrationModalOpen}
        onClose={() => {
          setIsRegistrationModalOpen(false);
          setRegistrationPreselectedProgram(undefined);
          setRegistrationPrefilledName(undefined);
          const sp = new URLSearchParams(window.location.search);
          if (window.location.hash.toLowerCase() === '#register' || sp.has('share')) {
            sp.delete('share');
            sp.delete('openExternalBrowser');
            const qs = sp.toString();
            window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
          }
        }}
        questions={registrationQuestions}
        portalSettings={portalData.settings}
        stage1ProgramName={
          (normalizeCourseScheduleData(courseSchedule).programs || []).find(
            (p) => p.id === portalData.settings.stage1DefaultProgramId
          )?.name
        }
        preselectedProgramLabel={registrationPreselectedProgram}
        initialPrefilledName={registrationPrefilledName}
        webhookUrl={sheetsConfig.webhookUrl}
        currentLang={currentLang}
        onSelectLang={handleSelectLang}
        onInstantEnterStudentPage={(student) => {
          setIsRegistrationModalOpen(false);
          setRegistrationPrefilledName(undefined);
          setIsPortalPreview(false);
          setCurrentView('landing');
          handleLoginSuccess(student);
        }}
        onOpenExistingLogin={() => {
          setIsRegistrationModalOpen(false);
          setIsLoginModalOpen(true);
        }}
      />

      {/* Admin Login Verification Modal */}
      <AdminLoginModal
        isOpen={showAdminLoginModal}
        onClose={() => setShowAdminLoginModal(false)}
        onLoginSuccess={handleAdminLoginSuccess}
        adminUsers={homeConfig?.adminUsers}
        requiredAccessLevel={
          pendingAdminDestRef.current === 'live'
            ? 1
            : pendingAdminDestRef.current === 'pos'
            ? 3
            : 2
        }
      />
    </div>
  );
}
