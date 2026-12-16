import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Layers,
  LayoutGrid,
  LogOut,
  PenTool,
  RefreshCw,
  ScanLine,
  Settings,
  ShoppingCart,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AdminUserRecord,
  CatchLessonSubject,
  DictationLessonSubject,
  GoogleSheetsConfig,
  LiveBroadcastAttendanceRecord,
  MatchingLessonSubject,
  PdfReportSettings,
  PortalPublicData,
  RegistrationQuestion,
  StorePublicData,
  WordItem,
} from '../types';
import { TranslationItem } from '../utils/translations';
import { DrawingTemplate } from '../arWriting/types/drawing';
import { VideoLesson } from '../video/videoSheets';
import {
  CourseScheduleData,
  createEmptyCourseSchedule,
  normalizeCourseScheduleData,
} from '../utils/courseSchedule';
import { getLocalPortalData, getSavedPortalBotUsername } from '../utils/portalSheets';
import { getLocalStoreData, saveLocalStoreData } from '../utils/storeSheets';
import { SubscribersAdminManager } from './SubscribersAdminManager';
import { PortalAdminManager } from './PortalAdminManager';
import { CourseScheduleAdmin } from './CourseScheduleAdmin';
import { MarkingAdminManager } from './marking/MarkingAdminManager';
import { StoreAdminManager } from './store/StoreAdminManager';
import { PdfSettingsAdminPanel } from './StatsModal';

export type QuickControlCardId =
  | 'subscribers'
  | 'programRequests'
  | 'submissions'
  | 'schedule'
  | 'calendar'
  | 'marking'
  | 'storeOrders'
  | 'certificates';

interface QuickControlCardDef {
  id: QuickControlCardId;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  accentClass: string;
  activeBtnClass: string;
}

const QUICK_CARD_DEFS: QuickControlCardDef[] = [
  {
    id: 'subscribers',
    label: 'المشتركون والتشابه',
    subtitle: 'قائمة المشتركين والأجهزة والموقع الجغرافي وكشف تشابه البيانات والمنع',
    icon: <Users className="w-5 h-5" />,
    accentClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    activeBtnClass: 'bg-emerald-700 text-white border-emerald-700 shadow-xs',
  },
  {
    id: 'programRequests',
    label: 'طلبات البرامج',
    subtitle: 'متابعة واعتماد طلبات الالتحاق بالبرامج التدريبية (طلبات_البرامج)',
    icon: <ClipboardCheck className="w-5 h-5" />,
    accentClass: 'bg-teal-50 text-teal-800 border-teal-200',
    activeBtnClass: 'bg-teal-700 text-white border-teal-700 shadow-xs',
  },
  {
    id: 'submissions',
    label: 'طلبات التسجيل والمرحلة',
    subtitle: 'مراجعة المتقدمين الجدد وترقيتهم من المرحلة 1 إلى المرحلة 2',
    icon: <UserCheck className="w-5 h-5" />,
    accentClass: 'bg-sky-50 text-sky-800 border-sky-200',
    activeBtnClass: 'bg-sky-700 text-white border-sky-700 shadow-xs',
  },
  {
    id: 'schedule',
    label: 'الجدول كاملاً',
    subtitle: 'إدارة البرامج والفصول والمجموعات والجدول اليومي وسجل الحضور والخاص',
    icon: <Calendar className="w-5 h-5" />,
    accentClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    activeBtnClass: 'bg-indigo-700 text-white border-indigo-700 shadow-xs',
  },
  {
    id: 'calendar',
    label: 'التقويم الشامل',
    subtitle: 'التقويم الإداري الشامل لجميع البرامج والفصول والجداول الخاصة وتداخلاتها',
    icon: <CalendarDays className="w-5 h-5" />,
    accentClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    activeBtnClass: 'bg-cyan-700 text-white border-cyan-700 shadow-xs',
  },
  {
    id: 'marking',
    label: 'التصحيح كاملاً',
    subtitle: 'استوديو التصحيح المباشر لواجبات الفيديو والكتابة والصوت وملفات Drive',
    icon: <PenTool className="w-5 h-5" />,
    accentClass: 'bg-slate-100 text-slate-900 border-slate-300',
    activeBtnClass: 'bg-slate-900 text-white border-slate-900 shadow-xs',
  },
  {
    id: 'storeOrders',
    label: 'طلبات المتجر',
    subtitle: 'متابعة وتحديث حالات طلبات المتجر الإلكتروني (متجر_الطلبات)',
    icon: <ShoppingCart className="w-5 h-5" />,
    accentClass: 'bg-amber-50 text-amber-900 border-amber-200',
    activeBtnClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
  },
  {
    id: 'certificates',
    label: 'الشهادات',
    subtitle: 'إصدار ومعاينة وإرسال الشهادات والتقارير للفصول أو لمتدرب محدد',
    icon: <Award className="w-5 h-5" />,
    accentClass: 'bg-purple-50 text-purple-800 border-purple-200',
    activeBtnClass: 'bg-purple-700 text-white border-purple-700 shadow-xs',
  },
];

interface LiveQuickControlViewProps {
  sheetsConfig: GoogleSheetsConfig;
  onRefreshFromSheets?: () => Promise<void>;
  onBackToApp: () => void;
  onSwitchToFullAdmin: () => void;
  onLogout: () => void;
  curriculum: WordItem[];
  subjects: string[];
  matchingSubjects: MatchingLessonSubject[];
  dictationSubjects: DictationLessonSubject[];
  writingTemplates: DrawingTemplate[];
  catchSubjects: CatchLessonSubject[];
  videoLessons: VideoLesson[];
  courseSchedule?: CourseScheduleData;
  onUpdateCourseSchedule?: (next: CourseScheduleData) => void;
  onOpenSchedulePreview?: (progId?: string, clsId?: string, customPlanId?: string) => void;
  portalData?: PortalPublicData;
  onUpdatePortalData?: (next: PortalPublicData) => void;
  registrationQuestions: RegistrationQuestion[];
  onUpdateRegistrationQuestions: (next: RegistrationQuestion[]) => void;
  storeData?: StorePublicData;
  onUpdateStoreData?: (next: StorePublicData) => void;
  pdfSettings?: PdfReportSettings;
  onUpdatePdfSettings?: (next: PdfReportSettings) => void;
  adminUsers?: AdminUserRecord[];
  liveBroadcastAttendance?: LiveBroadcastAttendanceRecord[];
  translations?: TranslationItem[];
  platformTitle?: string;
  homeLogoUrl?: string;
  geminiApiKey?: string;
  canAccessFullAdmin?: boolean;
}

export const LiveQuickControlView: React.FC<LiveQuickControlViewProps> = ({
  sheetsConfig,
  onRefreshFromSheets,
  onBackToApp,
  onSwitchToFullAdmin,
  onLogout,
  curriculum,
  subjects,
  matchingSubjects,
  dictationSubjects,
  writingTemplates,
  catchSubjects,
  videoLessons,
  courseSchedule,
  onUpdateCourseSchedule,
  onOpenSchedulePreview,
  portalData,
  onUpdatePortalData,
  registrationQuestions,
  onUpdateRegistrationQuestions,
  storeData,
  onUpdateStoreData,
  pdfSettings,
  onUpdatePdfSettings,
  adminUsers = [],
  liveBroadcastAttendance = [],
  translations = [],
  platformTitle,
  homeLogoUrl,
  geminiApiKey,
  canAccessFullAdmin = true,
}) => {
  const [openCards, setOpenCards] = useState<QuickControlCardId[]>([]);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [isRefreshingAll, setIsRefreshingAll] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [localStoreFallback, setLocalStoreFallback] = useState<StorePublicData>(() =>
    getLocalStoreData()
  );
  const cardRefs = useRef<Partial<Record<QuickControlCardId, HTMLElement | null>>>({});

  const normalizedSchedule = useMemo(
    () => normalizeCourseScheduleData(courseSchedule || createEmptyCourseSchedule()),
    [courseSchedule]
  );
  const resolvedPortalData = useMemo(
    () => portalData || getLocalPortalData(),
    [portalData]
  );
  const resolvedStoreData = storeData || localStoreFallback;

  const handleStoreChange = (next: StorePublicData) => {
    setLocalStoreFallback(next);
    saveLocalStoreData(next);
    onUpdateStoreData?.(next);
  };

  const handleOpenOrFocusCard = (id: QuickControlCardId) => {
    if (openCards.includes(id)) {
      handleCloseCard(id);
      return;
    }
    setCollapsedMap((prev) => ({ ...prev, [id]: false }));
    setOpenCards((prev) => [id, ...prev]);
    window.setTimeout(() => {
      cardRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleToggleCollapse = (id: QuickControlCardId) => {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCloseCard = (id: QuickControlCardId) => {
    setOpenCards((prev) => prev.filter((item) => item !== id));
    setCollapsedMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const allCollapsed =
    openCards.length > 0 && openCards.every((id) => Boolean(collapsedMap[id]));

  const handleToggleCollapseAll = () => {
    if (openCards.length === 0) return;
    const targetState = !allCollapsed;
    const next: Record<string, boolean> = {};
    openCards.forEach((id) => {
      next[id] = targetState;
    });
    setCollapsedMap(next);
  };

  const handleRefreshAll = async () => {
    if (!onRefreshFromSheets || isRefreshingAll) return;
    setIsRefreshingAll(true);
    setRefreshMsg(null);
    try {
      await onRefreshFromSheets();
      setRefreshMsg('تم تحديث البيانات من Google Sheets');
      window.setTimeout(() => setRefreshMsg(null), 3000);
    } catch (err: any) {
      setRefreshMsg(err?.message || 'تعذر التحديث حالياً');
    } finally {
      setIsRefreshingAll(false);
    }
  };

  const renderCardBody = (id: QuickControlCardId) => {
    switch (id) {
      case 'subscribers':
        return (
          <SubscribersAdminManager
            webhookUrl={sheetsConfig.webhookUrl}
            botUsername={
              resolvedPortalData.settings.telegramBotUsername || getSavedPortalBotUsername()
            }
            portalData={resolvedPortalData}
            onUpdatePortalData={(next) => onUpdatePortalData?.(next)}
            coursePrograms={normalizedSchedule.programs}
            courseClassrooms={normalizedSchedule.classrooms}
            customSchedules={normalizedSchedule.customSchedules || []}
          />
        );

      case 'programRequests':
        return (
          <PortalAdminManager
            portalData={resolvedPortalData}
            onUpdatePortalData={(next) => onUpdatePortalData?.(next)}
            questions={registrationQuestions}
            onUpdateQuestions={onUpdateRegistrationQuestions}
            programs={normalizedSchedule.programs || []}
            courseClassrooms={normalizedSchedule.classrooms || []}
            webhookUrl={sheetsConfig.webhookUrl}
            geminiApiKey={geminiApiKey}
            onRefreshRegistrants={() => {
              void onRefreshFromSheets?.();
            }}
            storeData={resolvedStoreData}
            onUpdateStoreData={handleStoreChange}
            quickFocusSection="programRequests"
          />
        );

      case 'submissions':
        return (
          <PortalAdminManager
            portalData={resolvedPortalData}
            onUpdatePortalData={(next) => onUpdatePortalData?.(next)}
            questions={registrationQuestions}
            onUpdateQuestions={onUpdateRegistrationQuestions}
            programs={normalizedSchedule.programs || []}
            courseClassrooms={normalizedSchedule.classrooms || []}
            webhookUrl={sheetsConfig.webhookUrl}
            geminiApiKey={geminiApiKey}
            onRefreshRegistrants={() => {
              void onRefreshFromSheets?.();
            }}
            storeData={resolvedStoreData}
            onUpdateStoreData={handleStoreChange}
            quickFocusSection="submissions"
          />
        );

      case 'schedule':
        return (
          <CourseScheduleAdmin
            schedule={normalizedSchedule}
            onUpdateSchedule={onUpdateCourseSchedule || (() => {})}
            webhookUrl={sheetsConfig.webhookUrl}
            curriculum={curriculum}
            subjects={subjects}
            matchingSubjects={matchingSubjects}
            dictationSubjects={dictationSubjects}
            writingTemplates={writingTemplates}
            catchSubjects={catchSubjects}
            videoLessons={videoLessons}
            onOpenStudentPreview={(progId, clsId, customPlanId) =>
              onOpenSchedulePreview
                ? onOpenSchedulePreview(progId, clsId, customPlanId)
                : onBackToApp()
            }
          />
        );

      case 'calendar':
        return (
          <CourseScheduleAdmin
            schedule={normalizedSchedule}
            onUpdateSchedule={onUpdateCourseSchedule || (() => {})}
            webhookUrl={sheetsConfig.webhookUrl}
            curriculum={curriculum}
            subjects={subjects}
            matchingSubjects={matchingSubjects}
            dictationSubjects={dictationSubjects}
            writingTemplates={writingTemplates}
            catchSubjects={catchSubjects}
            videoLessons={videoLessons}
            onOpenStudentPreview={(progId, clsId, customPlanId) =>
              onOpenSchedulePreview
                ? onOpenSchedulePreview(progId, clsId, customPlanId)
                : onBackToApp()
            }
            quickFocusCalendar
          />
        );

      case 'marking':
        return (
          <MarkingAdminManager
            webhookUrl={sheetsConfig.webhookUrl}
            curriculum={curriculum}
            writingTemplates={writingTemplates}
            videoLessons={videoLessons}
            courseSchedule={normalizedSchedule}
            adminUsers={adminUsers}
            platformTitle={platformTitle}
            homeLogoUrl={homeLogoUrl}
            quickWorkspaceOnly
          />
        );

      case 'storeOrders':
        return (
          <StoreAdminManager
            storeData={resolvedStoreData}
            onUpdateStoreData={handleStoreChange}
            portalData={resolvedPortalData}
            onUpdatePortalData={(next) => onUpdatePortalData?.(next)}
            programs={normalizedSchedule.programs || []}
            courseClassrooms={normalizedSchedule.classrooms || []}
            programRequests={[]}
            onRefreshProgramRequests={() => {}}
            onRefreshRegistrants={() => {
              void onRefreshFromSheets?.();
            }}
            webhookUrl={sheetsConfig.webhookUrl}
            geminiApiKey={geminiApiKey}
            quickFocusOrdersOnly
          />
        );

      case 'certificates':
        return (
          <PdfSettingsAdminPanel
            settings={pdfSettings}
            onUpdateSettings={(next) => onUpdatePdfSettings?.(next)}
            webhookUrl={sheetsConfig.webhookUrl}
            courseSchedule={normalizedSchedule}
            curriculum={curriculum}
            matchingSubjects={matchingSubjects}
            dictationSubjects={dictationSubjects}
            writingTemplates={writingTemplates}
            catchSubjects={catchSubjects}
            videoLessons={videoLessons}
            liveBroadcastAttendance={liveBroadcastAttendance}
            homeLogoUrl={homeLogoUrl}
            platformTitle={platformTitle}
            translations={translations}
            quickCertificatesMode
          />
        );
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 font-cairo flex flex-col">
      {/* Sticky Quick-Control Top Header + Action Bar */}
      <header className="sticky top-0 z-40 bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {homeLogoUrl && !logoFailed ? (
              <img
                src={homeLogoUrl}
                alt={platformTitle || 'شعار المنصة'}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl object-cover shadow-md shadow-emerald-500/20 border border-slate-700 bg-white shrink-0"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                <LayoutGrid className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                شاشة التحكم السريع اليومي
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                متابعة المهام اليومية مباشرة في بطاقات مستقلة قابلة للفتح والطي والتكديس
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {refreshMsg && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold">
                {refreshMsg}
              </span>
            )}
            {onRefreshFromSheets && (
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={isRefreshingAll}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAll ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            )}
            <a
              href="?page=pos"
              className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">الكاشير السريع (POS)</span>
              <span className="sm:hidden">POS</span>
            </a>
            {canAccessFullAdmin !== false && (
              <button
                type="button"
                onClick={onSwitchToFullAdmin}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">الإدارة الكاملة</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToApp}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">الواجهة</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* Quick-Control Bar (8 Daily Operational Icon Buttons + Same-Row Open Controls) */}
        <div className="bg-white text-slate-800 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1.5 shrink-0">
              {QUICK_CARD_DEFS.map((card) => {
                const isOpen = openCards.includes(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleOpenOrFocusCard(card.id)}
                    title={card.label}
                    aria-label={card.label}
                    aria-pressed={isOpen}
                    className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl border inline-flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                      isOpen
                        ? card.activeBtnClass
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {card.icon}
                  </button>
                );
              })}
            </div>

            {openCards.length > 0 && (
              <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-slate-200">
                <span
                  title={`عدد التبويبات المفتوحة: ${openCards.length}`}
                  aria-label={`عدد التبويبات المفتوحة: ${openCards.length}`}
                  className="inline-flex items-center justify-center min-w-[28px] h-9 sm:h-10 px-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums shrink-0"
                >
                  {openCards.length}
                </span>
                <button
                  type="button"
                  onClick={handleToggleCollapseAll}
                  title={allCollapsed ? 'توسيع الكل' : 'طي الكل'}
                  aria-label={allCollapsed ? 'توسيع الكل' : 'طي الكل'}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenCards([])}
                  title="إغلاق الكل"
                  aria-label="إغلاق الكل"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-600 inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Stacked Collapsible Cards Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 space-y-4">
        {openCards.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
              <LayoutGrid className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-slate-900">
                اختر بطاقة من الشريط العلوي للبدء
              </h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                يمكنك فتح أكثر من بطاقة معاً وطيّها أو تكديسها لمتابعة العمل اليومي بسرعة دون أي إعدادات معقدة.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-3xl mx-auto pt-2 text-right">
              {QUICK_CARD_DEFS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleOpenOrFocusCard(card.id)}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-emerald-300 transition-colors text-right flex items-center gap-2.5 cursor-pointer"
                >
                  <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${card.accentClass}`}>
                    {card.icon}
                  </span>
                  <span className="text-xs font-extrabold text-slate-800">{card.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          openCards.map((cardId) => {
            const meta = QUICK_CARD_DEFS.find((d) => d.id === cardId);
            if (!meta) return null;
            const isCollapsed = Boolean(collapsedMap[cardId]);

            return (
              <section
                key={cardId}
                ref={(el) => {
                  cardRefs.current[cardId] = el;
                }}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden scroll-mt-32"
              >
                {/* Independent Collapsible Card Header */}
                <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 bg-white">
                  <button
                    type="button"
                    onClick={() => handleToggleCollapse(cardId)}
                    className="flex items-center gap-3 min-w-0 text-right flex-1 cursor-pointer"
                  >
                    <span
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.accentClass}`}
                    >
                      {meta.icon}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-extrabold text-slate-900 truncate">
                        {meta.label}
                      </h2>
                      <p className="text-[11px] text-slate-500 truncate">{meta.subtitle}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleCollapse(cardId)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title={isCollapsed ? 'فتح البطاقة' : 'طي البطاقة'}
                    >
                      {isCollapsed ? (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span className="hidden sm:inline">فتح</span>
                        </>
                      ) : (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span className="hidden sm:inline">طي</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCloseCard(cardId)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-500 cursor-pointer"
                      title="إغلاق البطاقة"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Card Content (kept mounted on collapse to preserve loaded state & filters) */}
                <div
                  className={
                    isCollapsed
                      ? 'hidden'
                      : 'p-3 sm:p-5 bg-slate-50/60 border-t border-slate-200/80'
                  }
                >
                  {renderCardBody(cardId)}
                </div>
              </section>
            );
          })
        )}
      </main>
    </div>
  );
};
