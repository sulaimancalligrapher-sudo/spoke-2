import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  Eye,
  FolderPlus,
  Layers,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  X,
  Eraser,
  BookOpen,
  Sparkles,
  UserCheck,
  Search,
  Download,
  MapPin,
  Clock,
  Undo2,
  Edit3,
  Star,
  Shuffle,
  Bell,
  Globe,
  Play,
  Loader2,
  Video,
  Building2,
  Archive,
  Users,
  UserPlus,
  Copy,
  CalendarDays,
  Unlink,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Check,
  Radio,
} from 'lucide-react';
import {
  WordItem,
  MatchingLessonSubject,
  DictationLessonSubject,
  CatchLessonSubject,
  StudentRegistrant,
} from '../types';
import { DrawingTemplate } from '../arWriting/types/drawing';
import { VideoLesson } from '../video/videoSheets';
import {
  fetchIDRegistrants,
  normalizeDigits,
  normalizeStudentLang,
  updateIDRegistrantInSheet,
} from '../utils/googleSheets';
import {
  AttendanceRecord,
  AttendanceSessionMode,
  AttendanceStatus,
  CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
  CourseClassroom,
  CourseCustomSchedulePlan,
  CourseProgram,
  CourseScheduleData,
  CourseGroup,
  CourseScheduleDay,
  DEFAULT_PROGRAM_ID,
  PROGRAM_COLOR_META,
  ProgramColorKey,
  ScheduleDayType,
  ScheduleExerciseType,
  ScheduleLessonRef,
  SCHEDULE_DAY_TYPE_META,
  SCHEDULE_EXERCISE_META,
  buildScheduleLessonKey,
  createDefaultCourseClassroomForProgram,
  deleteAttendanceRecordFromSheets,
  extractAllExerciseTopics,
  fetchAttendanceRecordsFromSheets,
  fetchCourseScheduleFromSheets,
  formatScheduleDateLabel,
  generateCalendarDays,
  getAttendanceStatusMeta,
  getDefaultClassroomIdForProgram,
  getEffectiveDayTiming,
  getLocalAttendanceRecords,
  getLocalDeviceTimezone,
  getTodayLocalISO,
  isCustomOnlyClassroomValue,
  normalizeCourseScheduleData,
  normalizeDateISO,
  normalizeHHmm,
  resolveCourseClassroom,
  resolveCourseProgram,
  runAttendanceSchedulerNow,
  saveCourseScheduleToSheets,
} from '../utils/courseSchedule';

interface CourseScheduleAdminProps {
  schedule: CourseScheduleData;
  onUpdateSchedule: (next: CourseScheduleData) => void;
  webhookUrl: string;
  curriculum: WordItem[];
  subjects: string[];
  matchingSubjects: MatchingLessonSubject[];
  dictationSubjects: DictationLessonSubject[];
  writingTemplates: DrawingTemplate[];
  catchSubjects: CatchLessonSubject[];
  videoLessons: VideoLesson[];
  onOpenStudentPreview: (programId?: string, classroomId?: string, customPlanId?: string) => void;
  quickFocusCalendar?: boolean;
}

const WEEKDAY_BUTTONS: { day: number; label: string }[] = [
  { day: 6, label: 'السبت' },
  { day: 0, label: 'الأحد' },
  { day: 1, label: 'الإثنين' },
  { day: 2, label: 'الثلاثاء' },
  { day: 3, label: 'الأربعاء' },
  { day: 4, label: 'الخميس' },
  { day: 5, label: 'الجمعة' },
];

const EXERCISE_TYPES_ORDER: ScheduleExerciseType[] = [
  'pronunciation',
  'matching',
  'dictation',
  'writing',
  'catch',
  'video',
];

const PROGRAM_COLORS_LIST: ProgramColorKey[] = [
  'emerald',
  'indigo',
  'amber',
  'rose',
  'sky',
  'purple',
];

const ADMIN_CAL_ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const ADMIN_CAL_WEEK_HEADERS = [
  'السبت',
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

function parseHHmmMinutesAdmin(hhmm?: string): number | null {
  const clean = normalizeHHmm(hhmm || '');
  const m = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
}

function formatMinToHHmmAdmin(totalMin: number): string {
  const wrapped = ((Math.floor(totalMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

interface MasterCalendarEvent {
  uid: string;
  sourceType: 'cohort' | 'custom';
  date: string;
  programId: string;
  programName: string;
  programColor: ProgramColorKey;
  classroomId?: string;
  classroomName?: string;
  customPlanId?: string;
  customPlanName?: string;
  customPlanEnabled?: boolean;
  studentLabels?: string[];
  dayType: ScheduleDayType;
  sessionTitle: string;
  startTime: string;
  durationMinutes: number;
  startMin: number | null;
  endMin: number | null;
  attendanceMode?: AttendanceSessionMode;
  liveUrl?: string;
  classroomLocation?: string;
  notes?: string;
  groupNames?: string[];
}

export const CourseScheduleAdmin: React.FC<CourseScheduleAdminProps> = ({
  schedule,
  onUpdateSchedule,
  webhookUrl,
  curriculum,
  subjects,
  matchingSubjects,
  dictationSubjects,
  writingTemplates,
  catchSubjects,
  videoLessons,
  onOpenStudentPreview,
  quickFocusCalendar = false,
}) => {
  const normalizedSchedule = useMemo(
    () => normalizeCourseScheduleData(schedule),
    [schedule]
  );
  const programs = normalizedSchedule.programs || [];
  const defaultProgram =
    programs.find((p) => p.isDefault) || programs[0];
  const defaultProgramId = defaultProgram?.id || DEFAULT_PROGRAM_ID;

  const [activeProgramId, setActiveProgramId] = useState<string>(defaultProgramId);
  const activeProgram: CourseProgram = useMemo(
    () =>
      programs.find((p) => p.id === activeProgramId) ||
      defaultProgram,
    [programs, activeProgramId, defaultProgram]
  );

  const allClassrooms = normalizedSchedule.classrooms || [];
  const activeProgramClassrooms = useMemo(
    () =>
      allClassrooms.filter(
        (c) => (c.programId || defaultProgramId) === activeProgram.id
      ),
    [allClassrooms, defaultProgramId, activeProgram.id]
  );
  const defaultClassroomForActiveProgram = useMemo(
    () =>
      activeProgramClassrooms.find((c) => c.isDefault) ||
      activeProgramClassrooms[0] ||
      createDefaultCourseClassroomForProgram(activeProgram),
    [activeProgramClassrooms, activeProgram]
  );

  const [activeClassroomId, setActiveClassroomId] = useState<string>(() =>
    getDefaultClassroomIdForProgram(activeProgram.id)
  );

  useEffect(() => {
    if (
      activeProgramClassrooms.length > 0 &&
      !activeProgramClassrooms.some((c) => c.id === activeClassroomId)
    ) {
      setActiveClassroomId(defaultClassroomForActiveProgram.id);
    }
  }, [
    activeProgram.id,
    activeProgramClassrooms,
    activeClassroomId,
    defaultClassroomForActiveProgram.id,
  ]);

  const activeClassroom: CourseClassroom = useMemo(
    () =>
      activeProgramClassrooms.find((c) => c.id === activeClassroomId) ||
      defaultClassroomForActiveProgram,
    [activeProgramClassrooms, activeClassroomId, defaultClassroomForActiveProgram]
  );

  // Program creation / editing UI state
  const [showNewProgramForm, setShowNewProgramForm] = useState(false);
  const [newProgName, setNewProgName] = useState('');
  const [newProgDesc, setNewProgDesc] = useState('');
  const [newProgColor, setNewProgColor] = useState<ProgramColorKey>('indigo');
  const [cloneFromProgramId, setCloneFromProgramId] = useState<string>('');
  const [confirmDeleteProgramId, setConfirmDeleteProgramId] = useState<string | null>(null);
  const [editingProgramMeta, setEditingProgramMeta] = useState(false);

  // Classroom creation / editing UI state
  const [showNewClassroomForm, setShowNewClassroomForm] = useState(false);
  const [newClassroomName, setNewClassroomName] = useState('');
  const [newClassroomDesc, setNewClassroomDesc] = useState('');
  const [cloneFromClassroomId, setCloneFromClassroomId] = useState<string>('');
  const [editingClassroomMeta, setEditingClassroomMeta] = useState(false);
  const [confirmDeleteClassroomId, setConfirmDeleteClassroomId] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<'groups' | 'days' | 'attendance' | 'custom' | 'calendar'>(
    quickFocusCalendar ? 'calendar' : 'groups'
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  // Private / Custom Schedules state (الجداول الخاصة للمشتركين أو الإخوة)
  const customSchedules = normalizedSchedule.customSchedules || [];
  const [selectedCustomPlanId, setSelectedCustomPlanId] = useState<string>('');
  const [customFilterProgId, setCustomFilterProgId] = useState<string>('ALL');
  const [showNewCustomForm, setShowNewCustomForm] = useState(false);
  const [newCustomName, setNewCustomName] = useState('');
  const [newCustomProgramId, setNewCustomProgramId] = useState<string>('');
  const [newCustomCloneClassroomId, setNewCustomCloneClassroomId] = useState<string>('');
  const [newCustomStudentIds, setNewCustomStudentIds] = useState<string[]>([]);
  const [newCustomRegSearch, setNewCustomRegSearch] = useState('');
  const [customRegSearch, setCustomRegSearch] = useState('');
  const [manualCustomStudentId, setManualCustomStudentId] = useState('');
  const [customCloneSourceClassroomId, setCustomCloneSourceClassroomId] = useState('');
  const [customSingleDayDate, setCustomSingleDayDate] = useState<string>(() => getTodayLocalISO());
  const [customDaysUndoSnapshot, setCustomDaysUndoSnapshot] = useState<CourseScheduleDay[] | null>(null);
  const [confirmDeleteCustomPlanId, setConfirmDeleteCustomPlanId] = useState<string | null>(null);
  const [confirmDeleteAllCustomDays, setConfirmDeleteAllCustomDays] = useState(false);
  const [detachingStudentId, setDetachingStudentId] = useState<string | null>(null);
  const [isDetachingAllInPlan, setIsDetachingAllInPlan] = useState(false);

  // Registrants list for multi-subscriber selection & classroom roster
  const [registrants, setRegistrants] = useState<StudentRegistrant[]>([]);
  const [isLoadingRegistrants, setIsLoadingRegistrants] = useState(false);
  const [registrantsLoadedOnce, setRegistrantsLoadedOnce] = useState(false);
  const [showClassroomMembersDrawer, setShowClassroomMembersDrawer] = useState(false);
  const [classroomMembersSearch, setClassroomMembersSearch] = useState('');

  // Master Administrative Calendar state (التقويم الإداري الشامل)
  const [adminCalMonth, setAdminCalMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [adminCalSelectedDate, setAdminCalSelectedDate] = useState<string>(() => getTodayLocalISO());
  const [adminCalSourceFilter, setAdminCalSourceFilter] = useState<'all' | 'cohort' | 'custom'>('all');
  const [adminCalTypeFilter, setAdminCalTypeFilter] = useState<
    'all' | 'live' | 'exam' | 'review' | 'attendance' | 'lesson'
  >('all');
  const [adminCalProgramFilter, setAdminCalProgramFilter] = useState<string>('ALL');
  const [adminCalIncludeDisabledCustom, setAdminCalIncludeDisabledCustom] = useState(false);
  const [adminCalCopiedUid, setAdminCalCopiedUid] = useState<string | null>(null);

  // Calendar generator defaults & undo state (actual generator inputs persist per classroom in activeClassroom.settings)
  const todayISO = getTodayLocalISO();
  const defaultTwoWeeksEndISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const activeClassroomRawDays = useMemo(
    () =>
      normalizedSchedule.days
        .filter(
          (d) =>
            (d.programId || defaultProgramId) === activeProgram.id &&
            (d.classroomId
              ? d.classroomId === activeClassroom.id
              : Boolean(activeClassroom.isDefault))
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [
      normalizedSchedule.days,
      defaultProgramId,
      activeProgram.id,
      activeClassroom.id,
      activeClassroom.isDefault,
    ]
  );

  const inferredStartDate = activeClassroomRawDays[0]?.date;
  const inferredEndDate =
    activeClassroomRawDays.length > 0
      ? activeClassroomRawDays[activeClassroomRawDays.length - 1].date
      : undefined;

  const genStartDate =
    activeClassroom.settings.programStartDate || inferredStartDate || todayISO;
  const genEndDate =
    activeClassroom.settings.programEndDate ||
    inferredEndDate ||
    defaultTwoWeeksEndISO;
  const archiveDate = activeClassroom.settings.archiveDate || '';
  const genWeekdays = activeClassroom.settings.genWeekdays ?? [0, 1, 2, 3, 4];
  const genDayType: ScheduleDayType = activeClassroom.settings.genDayType || 'lesson';
  const genGroupsPerDay = activeClassroom.settings.genGroupsPerDay ?? '';
  const genMode: 'replace' | 'append' = activeClassroom.settings.genMode || 'replace';
  const genAttendanceMode: AttendanceSessionMode =
    activeClassroom.settings.defaultAttendanceMode || 'live';
  const genLiveUrl = activeClassroom.settings.defaultLiveUrl || '';
  const genClassroomLocation =
    activeClassroom.settings.defaultClassroomLocation || '';

  const [singleDayDate, setSingleDayDate] = useState<string>(todayISO);
  const [daysUndoSnapshot, setDaysUndoSnapshot] = useState<CourseScheduleDay[] | null>(null);
  const [confirmDeleteAllDays, setConfirmDeleteAllDays] = useState(false);

  // Cloud sync status
  const [isSaving, setIsSaving] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'warn' | 'error';
    message: string;
  } | null>(null);

  // Attendance log states (سجل_الحضور)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() =>
    getLocalAttendanceRecords()
  );
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [attendanceScriptSupported, setAttendanceScriptSupported] = useState(true);
  const [attDateFilter, setAttDateFilter] = useState<string>('');
  const [attStatusFilter, setAttStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [attClassroomFilter, setAttClassroomFilter] = useState<string>('ALL');
  const [attSearch, setAttSearch] = useState<string>('');
  const [confirmDeleteAttKey, setConfirmDeleteAttKey] = useState<string | null>(null);
  const [isRunningScheduler, setIsRunningScheduler] = useState(false);

  const loadAttendanceLog = async () => {
    setIsLoadingAttendance(true);
    try {
      const res = await fetchAttendanceRecordsFromSheets(webhookUrl);
      setAttendanceRecords(res.records);
      setAttendanceScriptSupported(res.scriptSupported);
    } finally {
      setIsLoadingAttendance(false);
    }
  };

  const loadRegistrantsForCustom = async () => {
    setIsLoadingRegistrants(true);
    try {
      const list = await fetchIDRegistrants(webhookUrl);
      setRegistrants(Array.isArray(list) ? list : []);
      setRegistrantsLoadedOnce(true);
    } finally {
      setIsLoadingRegistrants(false);
    }
  };

  useEffect(() => {
    if (subTab === 'attendance') {
      loadAttendanceLog();
    }
    if ((subTab === 'custom' || subTab === 'calendar') && !registrantsLoadedOnce) {
      loadRegistrantsForCustom();
    }
  }, [subTab, webhookUrl]);

  useEffect(() => {
    if (customSchedules.length === 0) {
      if (selectedCustomPlanId) setSelectedCustomPlanId('');
    } else if (!customSchedules.some((p) => p.id === selectedCustomPlanId)) {
      setSelectedCustomPlanId(customSchedules[0].id);
    }
  }, [customSchedules, selectedCustomPlanId]);

  const activeCustomPlan: CourseCustomSchedulePlan | null = useMemo(
    () => customSchedules.find((p) => p.id === selectedCustomPlanId) || customSchedules[0] || null,
    [customSchedules, selectedCustomPlanId]
  );

  const registrantsByIdMap = useMemo(() => {
    const map = new Map<string, StudentRegistrant>();
    for (const r of registrants) {
      const cid = normalizeDigits(r.id);
      if (cid) map.set(cid, r);
    }
    return map;
  }, [registrants]);

  const activeClassroomMembers = useMemo(() => {
    const q = normalizeDigits(classroomMembersSearch).toLowerCase();
    return registrants.filter((r) => {
      if (isCustomOnlyClassroomValue(r.classroomId)) return false;
      const { activeProgram: stuProg } = resolveCourseProgram(normalizedSchedule, r.programId);
      if (stuProg.id !== activeProgram.id) return false;
      const { activeClassroom: stuCls } = resolveCourseClassroom(
        normalizedSchedule,
        stuProg.id,
        r.classroomId
      );
      if (stuCls.id !== activeClassroom.id) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q)
      );
    });
  }, [registrants, normalizedSchedule, activeProgram.id, activeClassroom.id, classroomMembersSearch]);

  const filteredCustomPlans = useMemo(() => {
    if (customFilterProgId === 'ALL') return customSchedules;
    return customSchedules.filter((p) => p.programId === customFilterProgId);
  }, [customSchedules, customFilterProgId]);

  const activeCustomPlanProgram: CourseProgram = useMemo(() => {
    if (!activeCustomPlan) return activeProgram;
    return programs.find((p) => p.id === activeCustomPlan.programId) || activeProgram;
  }, [activeCustomPlan, programs, activeProgram]);

  const activeCustomPlanGroups = useMemo(() => {
    return normalizedSchedule.groups.filter(
      (g) => (g.programId || defaultProgramId) === activeCustomPlanProgram.id
    );
  }, [normalizedSchedule.groups, defaultProgramId, activeCustomPlanProgram.id]);

  const activeCustomPlanClassrooms = useMemo(() => {
    return allClassrooms.filter(
      (c) => (c.programId || defaultProgramId) === activeCustomPlanProgram.id
    );
  }, [allClassrooms, defaultProgramId, activeCustomPlanProgram.id]);

  const activeCustomPlanDays = useMemo(() => {
    if (!activeCustomPlan) return [];
    return (activeCustomPlan.days || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  }, [activeCustomPlan]);

  const customGroupDayUsageCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of activeCustomPlanDays) {
      const ids = d.groupIds?.length ? d.groupIds : d.groupId ? [d.groupId] : [];
      ids.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
    }
    return counts;
  }, [activeCustomPlanDays]);

  const getRegistrantCohortConnection = (reg?: StudentRegistrant | null) => {
    if (!reg) {
      return {
        known: false,
        isDetached: false,
        programId: '',
        programName: '',
        classroomName: '',
      };
    }
    const { activeProgram: regProg } = resolveCourseProgram(normalizedSchedule, reg.programId);
    if (isCustomOnlyClassroomValue(reg.classroomId)) {
      return {
        known: true,
        isDetached: true,
        programId: regProg.id,
        programName: regProg.name,
        classroomName: CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
      };
    }
    const { activeClassroom: regCls } = resolveCourseClassroom(
      normalizedSchedule,
      regProg.id,
      reg.classroomId
    );
    return {
      known: true,
      isDetached: false,
      programId: regProg.id,
      programName: regProg.name,
      classroomName: regCls.name,
    };
  };

  // Master Administrative Calendar: aggregate all cohort & custom schedule events across all programs
  const masterCalendarEventsByDate = useMemo(() => {
    const map = new Map<string, MasterCalendarEvent[]>();
    const groupNameById = new Map<string, string>();
    for (const g of normalizedSchedule.groups) {
      groupNameById.set(g.id, g.name);
    }
    const progById = new Map<string, CourseProgram>();
    for (const p of programs) {
      progById.set(p.id, p);
    }
    const clsById = new Map<string, CourseClassroom>();
    const defClsByProg = new Map<string, CourseClassroom>();
    for (const c of allClassrooms) {
      clsById.set(c.id, c);
      if (c.isDefault || !defClsByProg.has(c.programId)) {
        defClsByProg.set(c.programId, c);
      }
    }

    const pushEvent = (ev: MasterCalendarEvent) => {
      if (adminCalProgramFilter !== 'ALL' && ev.programId !== adminCalProgramFilter) return;
      if (adminCalSourceFilter !== 'all' && ev.sourceType !== adminCalSourceFilter) return;
      if (adminCalTypeFilter === 'live' && ev.attendanceMode !== 'live' && !ev.liveUrl) return;
      if (adminCalTypeFilter === 'exam' && ev.dayType !== 'exam') return;
      if (adminCalTypeFilter === 'review' && ev.dayType !== 'review') return;
      if (
        adminCalTypeFilter === 'attendance' &&
        ev.attendanceMode !== 'in_person' &&
        ev.dayType !== 'attendance'
      ) {
        return;
      }
      if (adminCalTypeFilter === 'lesson' && ev.dayType !== 'lesson') return;
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    };

    for (const d of normalizedSchedule.days) {
      const dateIso = normalizeDateISO(d.date);
      if (!dateIso) continue;
      const pid = String(d.programId || defaultProgramId).trim() || defaultProgramId;
      const prog = progById.get(pid) || defaultProgram;
      const cid = String(d.classroomId || '').trim();
      const cls = (cid ? clsById.get(cid) : undefined) || defClsByProg.get(prog.id);
      const baseSettings = cls?.settings || prog.settings;
      const effTiming = getEffectiveDayTiming(d, baseSettings);
      const gIds = d.groupIds?.length ? d.groupIds : d.groupId ? [d.groupId] : [];
      const gNames = gIds.map((gid) => groupNameById.get(gid) || '').filter(Boolean);
      const gTitle = gNames.join(' + ');
      const startMin = parseHHmmMinutesAdmin(effTiming.startTime);
      const dur = Math.max(5, effTiming.durationMinutes || 60);
      const attendanceMode: AttendanceSessionMode =
        d.attendanceMode || baseSettings?.defaultAttendanceMode || 'live';
      const liveUrl = (d.liveUrl || baseSettings?.defaultLiveUrl || '').trim();
      const classroomLocation = (
        d.classroomLocation ||
        baseSettings?.defaultClassroomLocation ||
        ''
      ).trim();
      pushEvent({
        uid: `cohort_${prog.id}_${cls?.id || 'def'}_${d.id}_${dateIso}`,
        sourceType: 'cohort',
        date: dateIso,
        programId: prog.id,
        programName: prog.name,
        programColor: prog.color || 'emerald',
        classroomId: cls?.id,
        classroomName: cls?.name || 'الفصل الأساسي',
        dayType: d.dayType || 'lesson',
        sessionTitle: (d.customTitle || '').trim() || gTitle || 'حصة فصل',
        startTime: effTiming.startTime || '',
        durationMinutes: dur,
        startMin,
        endMin: startMin !== null ? startMin + dur : null,
        attendanceMode,
        liveUrl,
        classroomLocation,
        notes: (d.notes || '').trim(),
        groupNames: gNames,
      });
    }

    for (const plan of customSchedules) {
      if (plan.enabled === false && !adminCalIncludeDisabledCustom) continue;
      const prog = progById.get(plan.programId) || defaultProgram;
      const planBaseSettings = plan.settings || prog.settings;
      const sLabels = (plan.studentIds || []).map((sid) => {
        const r = registrantsByIdMap.get(sid);
        return r?.name || plan.studentNames?.[sid] || sid;
      });
      for (const d of plan.days || []) {
        const dateIso = normalizeDateISO(d.date);
        if (!dateIso) continue;
        const effTiming = getEffectiveDayTiming(d, planBaseSettings);
        const gIds = d.groupIds?.length ? d.groupIds : d.groupId ? [d.groupId] : [];
        const gNames = gIds.map((gid) => groupNameById.get(gid) || '').filter(Boolean);
        const gTitle = gNames.join(' + ');
        const startMin = parseHHmmMinutesAdmin(effTiming.startTime);
        const dur = Math.max(5, effTiming.durationMinutes || 60);
        const attendanceMode: AttendanceSessionMode =
          d.attendanceMode || planBaseSettings?.defaultAttendanceMode || 'live';
        const liveUrl = (d.liveUrl || planBaseSettings?.defaultLiveUrl || '').trim();
        const classroomLocation = (
          d.classroomLocation ||
          planBaseSettings?.defaultClassroomLocation ||
          ''
        ).trim();
        pushEvent({
          uid: `custom_${plan.id}_${d.id}_${dateIso}`,
          sourceType: 'custom',
          date: dateIso,
          programId: prog.id,
          programName: prog.name,
          programColor: prog.color || 'emerald',
          customPlanId: plan.id,
          customPlanName: plan.name,
          customPlanEnabled: plan.enabled !== false,
          studentLabels: sLabels,
          dayType: d.dayType || 'lesson',
          sessionTitle: (d.customTitle || '').trim() || gTitle || 'حصة خاصة',
          startTime: effTiming.startTime || '',
          durationMinutes: dur,
          startMin,
          endMin: startMin !== null ? startMin + dur : null,
          attendanceMode,
          liveUrl,
          classroomLocation,
          notes: (d.notes || '').trim(),
          groupNames: gNames,
        });
      }
    }

    for (const [dt, list] of map.entries()) {
      list.sort((a, b) => {
        if (a.startMin !== null && b.startMin !== null) {
          if (a.startMin !== b.startMin) return a.startMin - b.startMin;
        } else if (a.startMin !== null) {
          return -1;
        } else if (b.startMin !== null) {
          return 1;
        }
        return a.programName.localeCompare(b.programName, 'ar');
      });
      map.set(dt, list);
    }
    return map;
  }, [
    normalizedSchedule.days,
    normalizedSchedule.groups,
    programs,
    allClassrooms,
    defaultProgramId,
    defaultProgram,
    customSchedules,
    registrantsByIdMap,
    adminCalProgramFilter,
    adminCalSourceFilter,
    adminCalTypeFilter,
    adminCalIncludeDisabledCustom,
  ]);

  const adminCalActiveMonths = useMemo(() => {
    const counts = new Map<
      string,
      { key: string; year: number; month: number; total: number; firstDate: string }
    >();
    const [ty, tm] = todayISO.split('-').map(Number);
    if (ty && tm) {
      const tKey = `${ty}-${String(tm).padStart(2, '0')}`;
      counts.set(tKey, { key: tKey, year: ty, month: tm - 1, total: 0, firstDate: todayISO });
    }
    for (const [dt, list] of masterCalendarEventsByDate.entries()) {
      const m = dt.match(/^(\d{4})-(\d{2})-\d{2}$/);
      if (!m || list.length === 0) continue;
      const year = Number(m[1]);
      const monthIdx = Number(m[2]) - 1;
      const ym = `${m[1]}-${m[2]}`;
      const prev = counts.get(ym);
      if (!prev) {
        counts.set(ym, {
          key: ym,
          year,
          month: monthIdx,
          total: list.length,
          firstDate: dt,
        });
      } else {
        prev.total += list.length;
        if (!prev.firstDate || dt < prev.firstDate || prev.total === list.length) {
          prev.firstDate = dt;
        }
      }
    }
    return Array.from(counts.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [masterCalendarEventsByDate, todayISO]);

  const handleRunSchedulerNow = async () => {
    setIsRunningScheduler(true);
    setStatusBanner(null);
    try {
      const tz = activeClassroom.settings.timezone || activeProgram.settings.timezone || getLocalDeviceTimezone();
      const res = await runAttendanceSchedulerNow(webhookUrl, tz);
      setStatusBanner({
        type: res.success ? 'success' : 'warn',
        message: res.message,
      });
      if (res.success) {
        await loadAttendanceLog();
      }
    } finally {
      setIsRunningScheduler(false);
    }
  };

  const filteredAttendance = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return attendanceRecords.filter((rec) => {
      if (attDateFilter && rec.date !== attDateFilter) return false;
      const recStatus: AttendanceStatus = rec.status || 'on_time';
      if (attStatusFilter !== 'all' && recStatus !== attStatusFilter) return false;
      if (attClassroomFilter !== 'ALL' && (rec.classroomId || '') !== attClassroomFilter) return false;
      if (!q) return true;
      return (
        rec.studentId.toLowerCase().includes(q) ||
        rec.studentName.toLowerCase().includes(q) ||
        rec.sessionTitle.toLowerCase().includes(q) ||
        (rec.location || '').toLowerCase().includes(q)
      );
    });
  }, [attendanceRecords, attDateFilter, attStatusFilter, attClassroomFilter, attSearch]);

  const attendanceStats = useMemo(() => {
    const todayRows = attendanceRecords.filter((r) => r.date === todayISO);
    const todayPresentCount = todayRows.filter((r) => r.status !== 'absent').length;
    const todayLateCount = todayRows.filter((r) => r.status === 'late').length;
    const todayAbsentCount = todayRows.filter((r) => r.status === 'absent').length;
    const uniqueStudents = new Set(attendanceRecords.map((r) => r.studentId)).size;
    return {
      todayCount: todayPresentCount,
      todayLateCount,
      todayAbsentCount,
      totalCount: attendanceRecords.length,
      uniqueStudents,
    };
  }, [attendanceRecords, todayISO]);

  const handleDeleteAttendanceRow = async (date: string, studentId: string) => {
    const res = await deleteAttendanceRecordFromSheets(webhookUrl, date, studentId);
    setAttendanceRecords(getLocalAttendanceRecords());
    setConfirmDeleteAttKey(null);
    if (res.needsScriptUpdate) {
      setAttendanceScriptSupported(false);
    }
    setStatusBanner({
      type: res.cloudDeleted ? 'success' : res.needsScriptUpdate ? 'warn' : 'error',
      message: res.message || 'تمت العملية.',
    });
  };

  const handleExportAttendanceCsv = () => {
    if (filteredAttendance.length === 0) return;
    const headers = [
      'التاريخ',
      'وقت الدخول',
      'موعد الحصة',
      'الحالة',
      'ID المشترك',
      'اسم المشترك',
      'الحصة / المجموعات',
      'نوع اليوم',
      'الموقع',
    ];
    const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = filteredAttendance.map((r) => {
      const sMeta = getAttendanceStatusMeta(r.status, r.minutesDelta);
      return [
        esc(r.date),
        esc(r.time),
        esc(r.scheduledTime || '—'),
        esc(sMeta.labelAr),
        esc(r.studentId),
        esc(r.studentName),
        esc(r.sessionTitle),
        esc(
          r.dayType === 'review'
            ? 'مراجعة'
            : r.dayType === 'exam'
            ? 'امتحان'
            : r.dayType === 'attendance'
            ? 'حصة حضور'
            : 'درس عادي'
        ),
        esc(r.location || 'غير متاح'),
      ];
    });
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_${attDateFilter || todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const catalog = useMemo(
    () =>
      extractAllExerciseTopics({
        curriculum,
        subjects,
        matchingSubjects,
        dictationSubjects,
        writingTemplates,
        catchSubjects,
        videoLessons,
      }),
    [
      curriculum,
      subjects,
      matchingSubjects,
      dictationSubjects,
      writingTemplates,
      catchSubjects,
      videoLessons,
    ]
  );

  // Scoped groups & days for the currently selected program
  const activeProgramGroups = useMemo(
    () =>
      normalizedSchedule.groups.filter(
        (g) => (g.programId || defaultProgramId) === activeProgram.id
      ),
    [normalizedSchedule.groups, defaultProgramId, activeProgram.id]
  );

  const activeProgramDays = activeClassroomRawDays;

  // Sync selectedGroupId when switching programs
  useEffect(() => {
    if (
      activeProgramGroups.length > 0 &&
      !activeProgramGroups.some((g) => g.id === selectedGroupId)
    ) {
      setSelectedGroupId(activeProgramGroups[0].id);
    } else if (activeProgramGroups.length === 0 && selectedGroupId) {
      setSelectedGroupId('');
    }
  }, [activeProgram.id, activeProgramGroups, selectedGroupId]);

  const activeGroup = useMemo(
    () =>
      activeProgramGroups.find((g) => g.id === selectedGroupId) ||
      activeProgramGroups[0] ||
      null,
    [activeProgramGroups, selectedGroupId]
  );

  // Per-program duplicate check: same topic cannot repeat across groups in the SAME program,
  // but CAN be used in different programs (e.g., Beginner vs Advanced).
  const topicAssignmentMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const grp of activeProgramGroups) {
      for (const l of grp.lessons) {
        const list = map.get(l.key) || [];
        if (!list.includes(grp.name)) {
          list.push(grp.name);
        }
        map.set(l.key, list);
      }
    }
    return map;
  }, [activeProgramGroups]);

  // Count how many days each group is assigned to within the active program
  const groupDayUsageCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of activeProgramDays) {
      const ids = d.groupIds?.length ? d.groupIds : d.groupId ? [d.groupId] : [];
      for (const gid of ids) {
        counts.set(gid, (counts.get(gid) || 0) + 1);
      }
    }
    return counts;
  }, [activeProgramDays]);

  // Helper to commit updated schedule preserving normalized structure
  const commitScheduleUpdate = (next: CourseScheduleData) => {
    onUpdateSchedule(normalizeCourseScheduleData(next));
  };

  // Program Management Handlers
  const handleUpdateActiveProgram = (
    patch: Partial<CourseProgram> & { settingsPatch?: Partial<CourseProgram['settings']> }
  ) => {
    const nextPrograms = programs.map((p) => {
      if (p.id !== activeProgram.id) return p;
      const nextSettings = patch.settingsPatch
        ? { ...p.settings, ...patch.settingsPatch }
        : patch.settings || p.settings;
      return {
        ...p,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.welcomeTitle !== undefined ? { welcomeTitle: patch.welcomeTitle } : {}),
        ...(patch.welcomeMessage !== undefined ? { welcomeMessage: patch.welcomeMessage } : {}),
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        settings: nextSettings,
      };
    });
    const updatedDefault =
      nextPrograms.find((p) => p.isDefault) || nextPrograms[0];
    commitScheduleUpdate({
      ...normalizedSchedule,
      programs: nextPrograms,
      settings: updatedDefault?.settings || normalizedSchedule.settings,
    });
  };

  const handleSetDefaultProgram = (progId: string) => {
    const nextPrograms = programs.map((p) => ({
      ...p,
      isDefault: p.id === progId,
    }));
    const nextDef = nextPrograms.find((p) => p.isDefault) || nextPrograms[0];
    commitScheduleUpdate({
      ...normalizedSchedule,
      programs: nextPrograms,
      settings: nextDef?.settings || normalizedSchedule.settings,
    });
    setStatusBanner({
      type: 'success',
      message: `تم تعيين «${nextDef?.name}» كبرنامج افتراضي للمنصة.`,
    });
  };

  const handleUpdateActiveClassroomSettings = (
    settingsPatch: Partial<CourseClassroom['settings']>
  ) => {
    const mergedClsSettings = {
      ...activeClassroom.settings,
      ...settingsPatch,
    };
    const nextClassrooms = allClassrooms.map((c) =>
      c.id === activeClassroom.id ? { ...c, settings: mergedClsSettings } : c
    );
    const nextPrograms = activeClassroom.isDefault
      ? programs.map((p) =>
          p.id === activeProgram.id ? { ...p, settings: mergedClsSettings } : p
        )
      : programs;
    const updatedDefaultProg =
      nextPrograms.find((p) => p.isDefault) || nextPrograms[0];
    commitScheduleUpdate({
      ...normalizedSchedule,
      programs: nextPrograms,
      classrooms: nextClassrooms,
      settings: updatedDefaultProg?.settings || normalizedSchedule.settings,
    });
  };

  // Classroom Management Handlers
  const handleCreateClassroom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName =
      newClassroomName.trim() || `الفصل ${activeProgramClassrooms.length + 1}`;
    const newClsId = `cls_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const sourceCls = cloneFromClassroomId
      ? activeProgramClassrooms.find((c) => c.id === cloneFromClassroomId)
      : undefined;

    const newCls: CourseClassroom = {
      id: newClsId,
      programId: activeProgram.id,
      name: cleanName,
      description: newClassroomDesc.trim(),
      isDefault: false,
      settings: sourceCls
        ? { ...sourceCls.settings }
        : {
            lockFutureDays: activeProgram.settings.lockFutureDays,
            courseTitle: `${activeProgram.name} — ${cleanName}`,
            timezone: activeClassroom.settings.timezone,
            defaultStartTime: activeClassroom.settings.defaultStartTime,
            durationMinutes: activeClassroom.settings.durationMinutes,
            graceMinutes: activeClassroom.settings.graceMinutes,
            reminderMinutesBefore: activeClassroom.settings.reminderMinutesBefore,
            absenceGraceMinutes: activeClassroom.settings.absenceGraceMinutes,
            genWeekdays: activeClassroom.settings.genWeekdays || [0, 1, 2, 3, 4],
            genDayType: activeClassroom.settings.genDayType || 'lesson',
            genGroupsPerDay: activeClassroom.settings.genGroupsPerDay || '',
            genMode: activeClassroom.settings.genMode || 'replace',
          },
      createdAt: todayISO,
    };

    let clonedDays: CourseScheduleDay[] = [];
    if (sourceCls) {
      const srcDays = normalizedSchedule.days.filter(
        (d) =>
          (d.programId || defaultProgramId) === activeProgram.id &&
          (d.classroomId ? d.classroomId === sourceCls.id : Boolean(sourceCls.isDefault))
      );
      clonedDays = srcDays.map((d, idx) => ({
        ...d,
        id: `day_${d.date}_${newClsId}_${idx}`,
        programId: activeProgram.id,
        classroomId: newClsId,
      }));
    }

    commitScheduleUpdate({
      ...normalizedSchedule,
      classrooms: [...allClassrooms, newCls],
      days: [...normalizedSchedule.days, ...clonedDays].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    });
    setActiveClassroomId(newClsId);
    setNewClassroomName('');
    setNewClassroomDesc('');
    setCloneFromClassroomId('');
    setShowNewClassroomForm(false);
    setStatusBanner({
      type: 'success',
      message:
        clonedDays.length > 0
          ? `تم إنشاء فصل «${cleanName}» مع نسخ ${clonedDays.length} يوماً وإعداداته.`
          : `تم إنشاء فصل «${cleanName}» بنجاح داخل برنامج «${activeProgram.name}».`,
    });
  };

  const handleUpdateActiveClassroomMeta = (patch: Partial<CourseClassroom>) => {
    const nextClassrooms = allClassrooms.map((c) =>
      c.id === activeClassroom.id ? { ...c, ...patch } : c
    );
    commitScheduleUpdate({
      ...normalizedSchedule,
      classrooms: nextClassrooms,
    });
  };

  const handleSetDefaultClassroom = (clsId: string) => {
    const nextClassrooms = allClassrooms.map((c) => {
      if ((c.programId || defaultProgramId) !== activeProgram.id) return c;
      return { ...c, isDefault: c.id === clsId };
    });
    const newDefCls = nextClassrooms.find((c) => c.id === clsId);
    const nextPrograms = newDefCls
      ? programs.map((p) =>
          p.id === activeProgram.id ? { ...p, settings: newDefCls.settings } : p
        )
      : programs;
    const defProg = nextPrograms.find((p) => p.isDefault) || nextPrograms[0];
    commitScheduleUpdate({
      ...normalizedSchedule,
      programs: nextPrograms,
      classrooms: nextClassrooms,
      settings: defProg?.settings || normalizedSchedule.settings,
    });
    setStatusBanner({
      type: 'success',
      message: `تم تعيين «${newDefCls?.name || ''}» كفصل افتراضي لبرنامج «${activeProgram.name}».`,
    });
  };

  const handleDeleteClassroom = (clsId: string) => {
    if (activeProgramClassrooms.length <= 1) return;
    const target = activeProgramClassrooms.find((c) => c.id === clsId);
    const nextClassroomsRaw = allClassrooms.filter((c) => c.id !== clsId);
    const remainingInProg = nextClassroomsRaw.filter(
      (c) => (c.programId || defaultProgramId) === activeProgram.id
    );
    const fallbackDefId =
      remainingInProg.find((c) => c.isDefault)?.id || remainingInProg[0]?.id;
    const nextClassrooms = nextClassroomsRaw.map((c) => {
      if ((c.programId || defaultProgramId) !== activeProgram.id) return c;
      return { ...c, isDefault: c.id === fallbackDefId };
    });
    const nextDays = normalizedSchedule.days.filter(
      (d) =>
        !(
          (d.programId || defaultProgramId) === activeProgram.id &&
          (d.classroomId ? d.classroomId === clsId : Boolean(target?.isDefault))
        )
    );
    commitScheduleUpdate({
      ...normalizedSchedule,
      classrooms: nextClassrooms,
      days: nextDays,
    });
    setConfirmDeleteClassroomId(null);
    if (fallbackDefId) setActiveClassroomId(fallbackDefId);
    setStatusBanner({
      type: 'warn',
      message: `تم حذف فصل «${target?.name || ''}» وجدوله. اضغط «حفظ ومزامنة إلى الشيت» لتثبيت التغيير.`,
    });
  };

  const handleCreateProgram = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProgName.trim() || `برنامج تدريبي ${programs.length + 1}`;
    const newId = `prog_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newProg: CourseProgram = {
      id: newId,
      name: cleanName,
      description: newProgDesc.trim(),
      color: newProgColor,
      isDefault: false,
      settings: {
        lockFutureDays: true,
        courseTitle: cleanName,
      },
      createdAt: todayISO,
    };
    const newDefaultCls = createDefaultCourseClassroomForProgram(newProg);

    let clonedGroups: CourseGroup[] = [];
    if (cloneFromProgramId) {
      const srcGroups = normalizedSchedule.groups.filter(
        (g) => (g.programId || defaultProgramId) === cloneFromProgramId
      );
      clonedGroups = srcGroups.map((g, idx) => ({
        ...g,
        id: `grp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        programId: newId,
        lessons: g.lessons.map((l) => ({ ...l })),
        createdAt: todayISO,
      }));
    }

    commitScheduleUpdate({
      ...normalizedSchedule,
      programs: [...programs, newProg],
      classrooms: [...allClassrooms, newDefaultCls],
      groups: [...normalizedSchedule.groups, ...clonedGroups],
    });
    setActiveProgramId(newId);
    setActiveClassroomId(newDefaultCls.id);
    setSelectedGroupId(clonedGroups[0]?.id || '');
    setNewProgName('');
    setNewProgDesc('');
    setCloneFromProgramId('');
    setShowNewProgramForm(false);
    setStatusBanner({
      type: 'success',
      message: clonedGroups.length > 0
        ? `تم إنشاء برنامج «${cleanName}» مع نسخ ${clonedGroups.length} مجموعة بنجاح.`
        : `تم إنشاء برنامج «${cleanName}» بنجاح. يمكنك الآن إضافة مجموعاته وتوليد جدوله.`,
    });
  };

  const handleDeleteProgram = (progId: string) => {
    if (programs.length <= 1) return;
    const target = programs.find((p) => p.id === progId);
    let nextPrograms = programs.filter((p) => p.id !== progId);
    if (!nextPrograms.some((p) => p.isDefault) && nextPrograms[0]) {
      nextPrograms = nextPrograms.map((p, idx) => ({ ...p, isDefault: idx === 0 }));
    }
    const nextClassrooms = allClassrooms.filter(
      (c) => (c.programId || defaultProgramId) !== progId
    );
    const nextGroups = normalizedSchedule.groups.filter(
      (g) => (g.programId || defaultProgramId) !== progId
    );
    const nextDays = normalizedSchedule.days.filter(
      (d) => (d.programId || defaultProgramId) !== progId
    );
    const nextDefault = nextPrograms.find((p) => p.isDefault) || nextPrograms[0];

    commitScheduleUpdate({
      ...normalizedSchedule,
      programs: nextPrograms,
      classrooms: nextClassrooms,
      groups: nextGroups,
      days: nextDays,
      settings: nextDefault.settings,
    });
    setConfirmDeleteProgramId(null);
    setActiveProgramId(nextDefault.id);
    setStatusBanner({
      type: 'warn',
      message: `تم حذف برنامج «${target?.name || ''}» ومجموعاته وفصوله وأيامه. اضغط «حفظ ومزامنة إلى الشيت» لتثبيت التغيير.`,
    });
  };

  // Create a new group inside the active program
  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName =
      newGroupName.trim() || `مجموعة ${activeProgramGroups.length + 1}`;
    const newGrp: CourseGroup = {
      id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      description: newGroupDesc.trim(),
      lessons: [],
      createdAt: new Date().toISOString().slice(0, 10),
      programId: activeProgram.id,
    };
    const nextGroups = [...normalizedSchedule.groups, newGrp];
    commitScheduleUpdate({ ...normalizedSchedule, groups: nextGroups });
    setSelectedGroupId(newGrp.id);
    setNewGroupName('');
    setNewGroupDesc('');
  };

  const handleUpdateGroupField = (
    groupId: string,
    patch: Partial<CourseGroup>
  ) => {
    commitScheduleUpdate({
      ...normalizedSchedule,
      groups: normalizedSchedule.groups.map((g) =>
        g.id === groupId ? { ...g, ...patch } : g
      ),
    });
  };

  const handleDeleteGroup = (groupId: string) => {
    const nextGroups = normalizedSchedule.groups.filter((g) => g.id !== groupId);
    const nextDays = normalizedSchedule.days.map((d) => {
      const filtered = (d.groupIds || (d.groupId ? [d.groupId] : [])).filter(
        (id) => id !== groupId
      );
      return {
        ...d,
        groupIds: filtered,
        groupId: filtered[0] || '',
      };
    });
    commitScheduleUpdate({ ...normalizedSchedule, groups: nextGroups, days: nextDays });
    setConfirmDeleteGroupId(null);
    if (selectedGroupId === groupId) {
      const remainingInProg = nextGroups.filter(
        (g) => (g.programId || defaultProgramId) === activeProgram.id
      );
      setSelectedGroupId(remainingInProg[0]?.id || '');
    }
  };

  const handleToggleLessonInGroup = (
    groupId: string,
    ref: ScheduleLessonRef
  ) => {
    const grp = activeProgramGroups.find((g) => g.id === groupId);
    if (!grp) return;
    const exists = grp.lessons.some((l) => l.key === ref.key);
    if (!exists) {
      const otherOwner = activeProgramGroups.find(
        (g) => g.id !== groupId && g.lessons.some((l) => l.key === ref.key)
      );
      if (otherOwner) {
        setStatusBanner({
          type: 'warn',
          message: `الموضوع "${ref.topicName}" مختار مسبقاً في «${otherOwner.name}» ضمن برنامج «${activeProgram.name}».`,
        });
        return;
      }
    }
    const nextLessons = exists
      ? grp.lessons.filter((l) => l.key !== ref.key)
      : [...grp.lessons, ref];
    handleUpdateGroupField(groupId, { lessons: nextLessons });
  };

  const handleRemoveLessonFromGroup = (groupId: string, lessonKey: string) => {
    const grp = activeProgramGroups.find((g) => g.id === groupId);
    if (!grp) return;
    handleUpdateGroupField(groupId, {
      lessons: grp.lessons.filter((l) => l.key !== lessonKey),
    });
  };

  // Calendar Generator (persists per activeClassroom.settings)
  const handleToggleWeekday = (dayIdx: number) => {
    const next = genWeekdays.includes(dayIdx)
      ? genWeekdays.filter((d) => d !== dayIdx)
      : [...genWeekdays, dayIdx];
    handleUpdateActiveClassroomSettings({ genWeekdays: next });
  };

  const handleGenerateDays = () => {
    if (!genStartDate || !genEndDate || genStartDate > genEndDate) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى تحديد تاريخ بداية ونهاية صحيحين.',
      });
      return;
    }
    if (genWeekdays.length === 0) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى اختيار يوم واحد على الأقل من أيام الأسبوع.',
      });
      return;
    }

    const perDay =
      genGroupsPerDay.trim() === ''
        ? 0
        : Math.max(0, Math.min(99, Math.floor(Number(genGroupsPerDay) || 0)));
    const otherDays = normalizedSchedule.days.filter(
      (d) =>
        !(
          (d.programId || defaultProgramId) === activeProgram.id &&
          (d.classroomId
            ? d.classroomId === activeClassroom.id
            : Boolean(activeClassroom.isDefault))
        )
    );

    // Save undo snapshot of all days before mutating
    setDaysUndoSnapshot(normalizedSchedule.days);

    const updatedClsSettings = {
      ...activeClassroom.settings,
      programStartDate: genStartDate,
      programEndDate: genEndDate,
      genWeekdays,
      genDayType,
      genGroupsPerDay,
      genMode,
    };
    const updatedClassrooms = allClassrooms.map((c) =>
      c.id === activeClassroom.id ? { ...c, settings: updatedClsSettings } : c
    );
    const updatedPrograms = activeClassroom.isDefault
      ? programs.map((p) =>
          p.id === activeProgram.id ? { ...p, settings: updatedClsSettings } : p
        )
      : programs;

    const genOptions = {
      programId: activeProgram.id,
      classroomId: activeClassroom.id,
      attendanceMode: genDayType === 'attendance' ? genAttendanceMode : undefined,
      liveUrl: genDayType === 'attendance' ? genLiveUrl : undefined,
      classroomLocation: genDayType === 'attendance' ? genClassroomLocation : undefined,
    };

    if (genMode === 'replace') {
      const generated = generateCalendarDays(
        genStartDate,
        genEndDate,
        genWeekdays,
        genDayType,
        activeProgramGroups,
        perDay,
        genOptions
      );
      const nextDays = [...otherDays, ...generated].sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      commitScheduleUpdate({
        ...normalizedSchedule,
        programs: updatedPrograms,
        classrooms: updatedClassrooms,
        days: nextDays,
      });
      const withGroupsCount = generated.filter((d) => d.groupIds.length > 0).length;
      setStatusBanner({
        type: 'success',
        message:
          perDay === 0
            ? `تم استبدال وتوليد ${generated.length} يوماً لفصل «${activeClassroom.name}» بدون توزيع تلقائي للمجموعات (يمكنك إضافتها يدوياً).`
            : `تم استبدال وتوليد ${generated.length} يوماً لفصل «${activeClassroom.name}» وفق الأيام المختارة (توزيع ${withGroupsCount} يوماً بالمجموعات).`,
      });
    } else {
      // Append mode: only new dates, distributing unassigned groups so nothing duplicates!
      const usedGroupIds = new Set<string>();
      for (const d of activeProgramDays) {
        const ids = d.groupIds?.length ? d.groupIds : d.groupId ? [d.groupId] : [];
        ids.forEach((id) => usedGroupIds.add(id));
      }
      const unassignedGroups = activeProgramGroups.filter(
        (g) => !usedGroupIds.has(g.id)
      );

      const generated = generateCalendarDays(
        genStartDate,
        genEndDate,
        genWeekdays,
        genDayType,
        unassignedGroups,
        perDay,
        genOptions
      );
      const existingDates = new Set(activeProgramDays.map((d) => d.date));
      const additions = generated.filter((d) => !existingDates.has(d.date));
      const nextDays = [
        ...otherDays,
        ...activeProgramDays,
        ...additions,
      ].sort((a, b) => a.date.localeCompare(b.date));
      commitScheduleUpdate({
        ...normalizedSchedule,
        programs: updatedPrograms,
        classrooms: updatedClassrooms,
        days: nextDays,
      });
      const withGroupsCount = additions.filter((d) => d.groupIds.length > 0).length;
      setStatusBanner({
        type: 'success',
        message:
          perDay === 0
            ? `تمت إضافة ${additions.length} يوماً جديداً لفصل «${activeClassroom.name}» (بدون توزيع تلقائي).`
            : `تمت إضافة ${additions.length} يوماً جديداً لفصل «${activeClassroom.name}» (استكمال توزيع ${withGroupsCount} يوماً من المجموعات المتبقية).`,
      });
    }
  };

  const handleRedistributeGroupsOnCurrentDays = () => {
    if (activeProgramDays.length === 0) {
      setStatusBanner({
        type: 'warn',
        message: 'لا توجد أيام حالية في هذا البرنامج لإعادة توزيع المجموعات عليها.',
      });
      return;
    }
    const perDay =
      genGroupsPerDay.trim() === '' || Number(genGroupsPerDay) <= 0
        ? 1
        : Math.max(1, Math.min(99, Math.floor(Number(genGroupsPerDay) || 1)));
    setDaysUndoSnapshot(normalizedSchedule.days);

    let cursor = 0;
    const sortedProgramDays = [...activeProgramDays].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const updatedProgramDaysMap = new Map<string, CourseScheduleDay>();
    for (const day of sortedProgramDays) {
      const assignedIds =
        cursor < activeProgramGroups.length
          ? activeProgramGroups.slice(cursor, cursor + perDay).map((g) => g.id)
          : [];
      cursor += perDay;
      updatedProgramDaysMap.set(day.id, {
        ...day,
        groupIds: assignedIds,
        groupId: assignedIds[0] || '',
      });
    }

    const nextDays = normalizedSchedule.days.map(
      (d) => updatedProgramDaysMap.get(d.id) || d
    );
    commitScheduleUpdate({ ...normalizedSchedule, days: nextDays });
    setStatusBanner({
      type: 'success',
      message: `تمت إعادة توزيع ${activeProgramGroups.length} مجموعة بانتظام على ${sortedProgramDays.length} يوماً بمعدل ${perDay} مجموعة/يوم.`,
    });
  };

  const handleUndoDaysChange = () => {
    if (!daysUndoSnapshot) return;
    commitScheduleUpdate({ ...normalizedSchedule, days: daysUndoSnapshot });
    setDaysUndoSnapshot(null);
    setStatusBanner({
      type: 'success',
      message: 'تم التراجع واستعادة الأيام السابقة بنجاح.',
    });
  };

  const handleAddSingleDay = () => {
    if (!singleDayDate) return;
    if (activeProgramDays.some((d) => d.date === singleDayDate)) {
      setStatusBanner({
        type: 'warn',
        message: `التاريخ ${singleDayDate} موجود مسبقاً في فصل «${activeClassroom.name}».`,
      });
      return;
    }
    const nextDay: CourseScheduleDay = {
      id: `day_${singleDayDate}_${Date.now()}`,
      date: singleDayDate,
      dayType: 'lesson',
      groupIds: [],
      groupId: '',
      customTitle: '',
      notes: '',
      programId: activeProgram.id,
      classroomId: activeClassroom.id,
    };
    const merged = [...normalizedSchedule.days, nextDay].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    commitScheduleUpdate({ ...normalizedSchedule, days: merged });
    setStatusBanner(null);
  };

  const handleChangeDayDate = (dayId: string, rawNextDate: string) => {
    const cleanISO = normalizeDateISO(rawNextDate);
    if (!cleanISO) return;
    const duplicate = activeProgramDays.find(
      (d) => d.id !== dayId && d.date === cleanISO
    );
    if (duplicate) {
      setStatusBanner({
        type: 'warn',
        message: `التاريخ ${cleanISO} مستخدم بالفعل في يوم آخر ضمن برنامج «${activeProgram.name}».`,
      });
      return;
    }
    const nextDays = normalizedSchedule.days
      .map((d) => (d.id === dayId ? { ...d, date: cleanISO } : d))
      .sort((a, b) => a.date.localeCompare(b.date));
    commitScheduleUpdate({ ...normalizedSchedule, days: nextDays });
    setStatusBanner(null);
  };

  const handleUpdateDay = (
    dayId: string,
    patch: Partial<CourseScheduleDay>
  ) => {
    commitScheduleUpdate({
      ...normalizedSchedule,
      days: normalizedSchedule.days.map((d) =>
        d.id === dayId ? { ...d, ...patch } : d
      ),
    });
  };

  const handleAddGroupToDay = (dayId: string, groupId: string) => {
    if (!groupId) return;
    const day = activeProgramDays.find((d) => d.id === dayId);
    if (!day) return;
    const current = day.groupIds?.length ? day.groupIds : day.groupId ? [day.groupId] : [];
    if (current.includes(groupId)) return;
    const nextIds = [...current, groupId];
    handleUpdateDay(dayId, { groupIds: nextIds, groupId: nextIds[0] || '' });
  };

  const handleRemoveGroupFromDay = (dayId: string, groupId: string) => {
    const day = activeProgramDays.find((d) => d.id === dayId);
    if (!day) return;
    const current = day.groupIds?.length ? day.groupIds : day.groupId ? [day.groupId] : [];
    const nextIds = current.filter((id) => id !== groupId);
    handleUpdateDay(dayId, { groupIds: nextIds, groupId: nextIds[0] || '' });
  };

  const handleClearDay = (dayId: string) => {
    handleUpdateDay(dayId, {
      groupIds: [],
      groupId: '',
      customTitle: '',
      notes: '',
    });
  };

  const handleDeleteDay = (dayId: string) => {
    commitScheduleUpdate({
      ...normalizedSchedule,
      days: normalizedSchedule.days.filter((d) => d.id !== dayId),
    });
  };

  const handleDeleteAllDays = () => {
    if (activeProgramDays.length === 0) return;
    setDaysUndoSnapshot(normalizedSchedule.days);
    const remainingOtherDays = normalizedSchedule.days.filter(
      (d) =>
        !(
          (d.programId || defaultProgramId) === activeProgram.id &&
          (d.classroomId
            ? d.classroomId === activeClassroom.id
            : Boolean(activeClassroom.isDefault))
        )
    );
    commitScheduleUpdate({
      ...normalizedSchedule,
      days: remainingOtherDays,
    });
    setConfirmDeleteAllDays(false);
    setStatusBanner({
      type: 'warn',
      message: `تم حذف جميع أيام فصل «${activeClassroom.name}» (${activeProgramDays.length} يوم). يمكنك التراجع الآن أو الضغط على «حفظ ومزامنة إلى الشيت».`,
    });
  };

  const handleSaveToCloud = async () => {
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const res = await saveCourseScheduleToSheets(webhookUrl, normalizedSchedule);
      if (res.cloudSaved) {
        setStatusBanner({
          type: 'success',
          message:
            res.message ||
            'تم حفظ البرامج والمجموعات والجدول اليومي في Google Sheets بنجاح!',
        });
      } else if (res.needsScriptUpdate) {
        setStatusBanner({
          type: 'warn',
          message:
            res.message ||
            'تم الحفظ محلياً، يرجى تحديث كود Google Apps Script وإعادة نشره.',
        });
      } else {
        setStatusBanner({
          type: res.success ? 'warn' : 'error',
          message: res.message || 'تعذر الحفظ في الشيت.',
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handlePullFromCloud = async () => {
    if (!webhookUrl) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى ضبط رابط Google Sheets Webhook أولاً.',
      });
      return;
    }
    setIsPulling(true);
    setStatusBanner(null);
    try {
      const fetched = await fetchCourseScheduleFromSheets(webhookUrl);
      if (fetched) {
        onUpdateSchedule(fetched);
        const fetchedPrograms = fetched.programs || [];
        if (
          fetchedPrograms.length > 0 &&
          !fetchedPrograms.some((p) => p.id === activeProgramId)
        ) {
          setActiveProgramId(fetchedPrograms[0].id);
        }
        setStatusBanner({
          type: 'success',
          message: `تم جلب ${fetchedPrograms.length} برنامج، ${fetched.groups.length} مجموعة و ${fetched.days.length} يوماً من الشيت بنجاح!`,
        });
      } else {
        setStatusBanner({
          type: 'warn',
          message:
            'لا توجد بيانات جدول محفوظة في الشيت بعد (أو لم يُحدّث Apps Script).',
        });
      }
    } finally {
      setIsPulling(false);
    }
  };

  // =========================================================================
  // Custom / Private Schedule Plan Handlers (الجداول الخاصة للمشتركين / الإخوة)
  // =========================================================================
  const handleUpdateCustomPlan = (
    planId: string,
    patch: Partial<CourseCustomSchedulePlan>
  ) => {
    const nextPlans = customSchedules.map((p) =>
      p.id === planId
        ? { ...p, ...patch, updatedAt: new Date().toISOString() }
        : p
    );
    commitScheduleUpdate({
      ...normalizedSchedule,
      customSchedules: nextPlans,
    });
  };

  const handleUpdateCustomPlanSettings = (
    planId: string,
    patch: Partial<CourseCustomSchedulePlan['settings']>
  ) => {
    const target = customSchedules.find((p) => p.id === planId);
    if (!target) return;
    handleUpdateCustomPlan(planId, {
      settings: {
        ...target.settings,
        ...patch,
      },
    });
  };

  const handleCreateCustomPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const progId = newCustomProgramId || activeProgram.id;
    const prog = programs.find((p) => p.id === progId) || activeProgram;
    const cleanIds = Array.from(
      new Set(newCustomStudentIds.map((id) => normalizeDigits(id)).filter(Boolean))
    );
    const namesMap: Record<string, string> = {};
    for (const sid of cleanIds) {
      const reg = registrantsByIdMap.get(sid);
      if (reg?.name) namesMap[sid] = reg.name;
    }

    let initialDays: CourseScheduleDay[] = [];
    let initialSettings = {
      ...prog.settings,
      courseTitle: newCustomName.trim() || `جدول خاص — ${prog.name}`,
    };

    if (newCustomCloneClassroomId) {
      const srcCls = allClassrooms.find((c) => c.id === newCustomCloneClassroomId);
      if (srcCls) {
        initialSettings = {
          ...srcCls.settings,
          courseTitle:
            newCustomName.trim() || `جدول خاص (${srcCls.name}) — ${prog.name}`,
        };
        const srcDays = normalizedSchedule.days.filter(
          (d) =>
            (d.programId || defaultProgramId) === progId &&
            (d.classroomId ? d.classroomId === srcCls.id : Boolean(srcCls.isDefault))
        );
        initialDays = srcDays.map((d, idx) => ({
          ...d,
          id: `cday_${Date.now()}_${idx}`,
          programId: progId,
          classroomId: '',
        }));
      }
    }

    const autoNameFromStudents =
      cleanIds.length > 0
        ? `جدول خاص: ${cleanIds
            .map((id) => namesMap[id] || id)
            .slice(0, 2)
            .join(' + ')}${cleanIds.length > 2 ? ` (+${cleanIds.length - 2})` : ''}`
        : `جدول خاص (${customSchedules.length + 1})`;
    const finalName = newCustomName.trim() || autoNameFromStudents;
    const newId = `custom_${Date.now()}`;

    const newPlan: CourseCustomSchedulePlan = {
      id: newId,
      name: finalName,
      programId: progId,
      studentIds: cleanIds,
      studentNames: namesMap,
      notes: '',
      enabled: true,
      settings: {
        ...initialSettings,
        courseTitle: finalName,
      },
      days: initialDays.map((d) => ({ ...d, classroomId: newId })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    commitScheduleUpdate({
      ...normalizedSchedule,
      customSchedules: [...customSchedules, newPlan],
    });
    setSelectedCustomPlanId(newId);
    setShowNewCustomForm(false);
    setNewCustomName('');
    setNewCustomCloneClassroomId('');
    setNewCustomStudentIds([]);
    setNewCustomRegSearch('');
    setCustomDaysUndoSnapshot(null);
    setStatusBanner({
      type: 'success',
      message: `تم إنشاء الجدول الخاص «${finalName}» (${initialDays.length} يوم). لا تنسَ الضغط على «حفظ ومزامنة إلى الشيت».`,
    });
  };

  const handleDeleteCustomPlan = (planId: string) => {
    const target = customSchedules.find((p) => p.id === planId);
    const nextPlans = customSchedules.filter((p) => p.id !== planId);
    commitScheduleUpdate({
      ...normalizedSchedule,
      customSchedules: nextPlans,
    });
    setConfirmDeleteCustomPlanId(null);
    setCustomDaysUndoSnapshot(null);
    setStatusBanner({
      type: 'warn',
      message: `تم حذف الجدول الخاص «${target?.name || planId}». اضغط «حفظ ومزامنة إلى الشيت» لتثبيت الحذف.`,
    });
  };

  const handleToggleStudentInCustomPlan = (
    plan: CourseCustomSchedulePlan,
    student: StudentRegistrant
  ) => {
    const sid = normalizeDigits(student.id);
    if (!sid) return;
    const exists = plan.studentIds.includes(sid);
    const nextIds = exists
      ? plan.studentIds.filter((x) => x !== sid)
      : [...plan.studentIds, sid];
    const nextNames = { ...(plan.studentNames || {}) };
    if (exists) {
      delete nextNames[sid];
    } else if (student.name) {
      nextNames[sid] = student.name;
    }
    handleUpdateCustomPlan(plan.id, {
      studentIds: nextIds,
      studentNames: nextNames,
    });
  };

  const handleAddManualStudentIdToCustomPlan = (plan: CourseCustomSchedulePlan) => {
    const clean = normalizeDigits(manualCustomStudentId);
    if (!clean) return;
    if (plan.studentIds.includes(clean)) {
      setManualCustomStudentId('');
      return;
    }
    const matchedReg = registrantsByIdMap.get(clean);
    const nextNames = { ...(plan.studentNames || {}) };
    if (matchedReg?.name) nextNames[clean] = matchedReg.name;
    handleUpdateCustomPlan(plan.id, {
      studentIds: [...plan.studentIds, clean],
      studentNames: nextNames,
    });
    setManualCustomStudentId('');
  };

  const handleDetachStudentFromCohort = async (
    studentId: string,
    targetProgramId: string
  ) => {
    const sid = normalizeDigits(studentId);
    const reg = registrantsByIdMap.get(sid);
    if (!reg) {
      setStatusBanner({
        type: 'warn',
        message: `تعذر العثور على ملف المشترك (${sid}) في ورقة ID registrants. اضغط «تحديث قائمة المشتركين» أو افصله من تبويب «المشتركون والأجهزة».`,
      });
      return;
    }
    if (!webhookUrl) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى ضبط رابط Google Sheets Webhook أولاً.',
      });
      return;
    }
    const { activeProgram: targetProg } = resolveCourseProgram(
      normalizedSchedule,
      targetProgramId
    );
    setDetachingStudentId(sid);
    setStatusBanner(null);
    try {
      const res = await updateIDRegistrantInSheet(webhookUrl, {
        originalId: reg.id,
        id: reg.id,
        name: reg.name,
        status: reg.status || 'مفعّل',
        maxDevices: reg.maxDevices || 1,
        requireLocation: Boolean(reg.requireLocation),
        programId: targetProg.name,
        classroomId: CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
        photoUrl: reg.photoUrl || '',
        handwrittenNameUrl: reg.handwrittenNameUrl || '',
        email: reg.email || '',
        preferredLang: normalizeStudentLang(reg.preferredLang),
      });
      if (res.success) {
        setRegistrants((prev) =>
          prev.map((r) =>
            normalizeDigits(r.id) === sid
              ? {
                  ...r,
                  programId: targetProg.name,
                  classroomId: CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
                }
              : r
          )
        );
        setStatusBanner({
          type: 'success',
          message: `تم إلغاء ارتباط «${reg.name}» بالفصل السابق وتحويل ملفه إلى «${CUSTOM_ONLY_CLASSROOM_SHEET_LABEL}» ضمن برنامج «${targetProg.name}».`,
        });
      } else {
        setStatusBanner({
          type: res.needsScriptUpdate ? 'warn' : 'error',
          message: res.message,
        });
      }
    } finally {
      setDetachingStudentId(null);
    }
  };

  const handleDetachAllStudentsInPlan = async (plan: CourseCustomSchedulePlan) => {
    if (!webhookUrl) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى ضبط رابط Google Sheets Webhook أولاً.',
      });
      return;
    }
    const toDetach = plan.studentIds
      .map((sid) => registrantsByIdMap.get(normalizeDigits(sid)))
      .filter((reg): reg is StudentRegistrant => {
        if (!reg) return false;
        return !isCustomOnlyClassroomValue(reg.classroomId);
      });
    if (toDetach.length === 0) return;

    const { activeProgram: targetProg } = resolveCourseProgram(
      normalizedSchedule,
      plan.programId
    );
    setIsDetachingAllInPlan(true);
    setStatusBanner(null);
    let okCount = 0;
    const updatedIds = new Set<string>();
    try {
      for (const reg of toDetach) {
        const res = await updateIDRegistrantInSheet(webhookUrl, {
          originalId: reg.id,
          id: reg.id,
          name: reg.name,
          status: reg.status || 'مفعّل',
          maxDevices: reg.maxDevices || 1,
          requireLocation: Boolean(reg.requireLocation),
          programId: targetProg.name,
          classroomId: CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
          photoUrl: reg.photoUrl || '',
          handwrittenNameUrl: reg.handwrittenNameUrl || '',
          email: reg.email || '',
          preferredLang: normalizeStudentLang(reg.preferredLang),
        });
        if (res.success) {
          okCount++;
          updatedIds.add(normalizeDigits(reg.id));
        }
      }
      if (updatedIds.size > 0) {
        setRegistrants((prev) =>
          prev.map((r) =>
            updatedIds.has(normalizeDigits(r.id))
              ? {
                  ...r,
                  programId: targetProg.name,
                  classroomId: CUSTOM_ONLY_CLASSROOM_SHEET_LABEL,
                }
              : r
          )
        );
      }
      setStatusBanner({
        type: okCount === toDetach.length ? 'success' : 'warn',
        message: `تم فصل ${okCount} من ${toDetach.length} مشتركين عن فصولهم السابقة وتحويلهم إلى «${CUSTOM_ONLY_CLASSROOM_SHEET_LABEL}».`,
      });
    } finally {
      setIsDetachingAllInPlan(false);
    }
  };

  const handleCloneClassroomIntoCustomPlan = (
    plan: CourseCustomSchedulePlan,
    classroomId: string
  ) => {
    const srcCls = activeCustomPlanClassrooms.find((c) => c.id === classroomId);
    if (!srcCls) return;
    const srcDays = normalizedSchedule.days.filter(
      (d) =>
        (d.programId || defaultProgramId) === plan.programId &&
        (d.classroomId ? d.classroomId === srcCls.id : Boolean(srcCls.isDefault))
    );
    setCustomDaysUndoSnapshot(plan.days || []);
    const clonedDays: CourseScheduleDay[] = srcDays.map((d, idx) => ({
      ...d,
      id: `cday_${plan.id}_${Date.now()}_${idx}`,
      programId: plan.programId,
      classroomId: plan.id,
    }));
    handleUpdateCustomPlan(plan.id, {
      days: clonedDays,
      settings: {
        ...srcCls.settings,
        courseTitle: plan.settings.courseTitle || plan.name,
      },
    });
    setStatusBanner({
      type: 'success',
      message: `تم نسخ ${clonedDays.length} يوماً وإعدادات التوقيت من فصل «${srcCls.name}» إلى «${plan.name}». يمكنك الآن تعديل التواريخ والأوقات.`,
    });
  };

  const handleGenerateCustomDays = () => {
    if (!activeCustomPlan) return;
    const cStart =
      activeCustomPlan.settings.programStartDate ||
      activeCustomPlanDays[0]?.date ||
      todayISO;
    const cEnd =
      activeCustomPlan.settings.programEndDate ||
      (activeCustomPlanDays.length > 0
        ? activeCustomPlanDays[activeCustomPlanDays.length - 1].date
        : defaultTwoWeeksEndISO);
    if (!cStart || !cEnd || cEnd < cStart) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى تحديد تاريخ بداية ونهاية صحيحين للجدول الخاص.',
      });
      return;
    }
    const cWeekdays = activeCustomPlan.settings.genWeekdays ?? [0, 1, 2, 3, 4];
    if (cWeekdays.length === 0) {
      setStatusBanner({
        type: 'error',
        message: 'يرجى اختيار يوم واحد على الأقل من أيام الأسبوع.',
      });
      return;
    }
    const rawPerDay = activeCustomPlan.settings.genGroupsPerDay ?? '';
    const perDay =
      rawPerDay.trim() === '' || Number(rawPerDay) <= 0
        ? 0
        : Math.max(1, Math.min(99, Math.floor(Number(rawPerDay) || 1)));
    const cDayType: ScheduleDayType = activeCustomPlan.settings.genDayType || 'lesson';
    const cMode: 'replace' | 'append' = activeCustomPlan.settings.genMode || 'replace';
    const cAttMode: AttendanceSessionMode =
      activeCustomPlan.settings.defaultAttendanceMode || 'live';
    const cLiveUrl = activeCustomPlan.settings.defaultLiveUrl || '';
    const cLoc = activeCustomPlan.settings.defaultClassroomLocation || '';

    setCustomDaysUndoSnapshot(activeCustomPlan.days || []);

    const genOptions = {
      programId: activeCustomPlan.programId,
      classroomId: activeCustomPlan.id,
      attendanceMode: cDayType === 'attendance' ? cAttMode : undefined,
      liveUrl: cDayType === 'attendance' ? cLiveUrl : undefined,
      classroomLocation: cDayType === 'attendance' ? cLoc : undefined,
    };

    if (cMode === 'replace') {
      const generated = generateCalendarDays(
        cStart,
        cEnd,
        cWeekdays,
        cDayType,
        activeCustomPlanGroups,
        perDay,
        genOptions
      ).map((d, idx) => ({
        ...d,
        id: `cday_${activeCustomPlan.id}_${d.date}_${idx}`,
        classroomId: activeCustomPlan.id,
      }));
      handleUpdateCustomPlan(activeCustomPlan.id, {
        days: generated,
        settings: {
          ...activeCustomPlan.settings,
          programStartDate: cStart,
          programEndDate: cEnd,
        },
      });
      setStatusBanner({
        type: 'success',
        message: `تم استبدال وتوليد ${generated.length} يوماً في الجدول الخاص «${activeCustomPlan.name}».`,
      });
    } else {
      const usedGroupIds = new Set<string>();
      for (const d of activeCustomPlanDays) {
        const ids = d.groupIds?.length ? d.groupIds : d.groupId ? [d.groupId] : [];
        ids.forEach((id) => usedGroupIds.add(id));
      }
      const unassignedGroups = activeCustomPlanGroups.filter(
        (g) => !usedGroupIds.has(g.id)
      );
      const generated = generateCalendarDays(
        cStart,
        cEnd,
        cWeekdays,
        cDayType,
        unassignedGroups,
        perDay,
        genOptions
      ).map((d, idx) => ({
        ...d,
        id: `cday_${activeCustomPlan.id}_${d.date}_${idx}_${Date.now()}`,
        classroomId: activeCustomPlan.id,
      }));
      const existingDates = new Set(activeCustomPlanDays.map((d) => d.date));
      const additions = generated.filter((d) => !existingDates.has(d.date));
      const merged = [...activeCustomPlanDays, ...additions].sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      handleUpdateCustomPlan(activeCustomPlan.id, {
        days: merged,
        settings: {
          ...activeCustomPlan.settings,
          programStartDate: cStart,
          programEndDate: cEnd,
        },
      });
      setStatusBanner({
        type: 'success',
        message: `تمت إضافة ${additions.length} يوماً جديداً إلى الجدول الخاص «${activeCustomPlan.name}».`,
      });
    }
  };

  const handleRedistributeCustomGroups = () => {
    if (!activeCustomPlan || activeCustomPlanDays.length === 0) return;
    const rawPerDay = activeCustomPlan.settings.genGroupsPerDay ?? '';
    const perDay =
      rawPerDay.trim() === '' || Number(rawPerDay) <= 0
        ? 1
        : Math.max(1, Math.min(99, Math.floor(Number(rawPerDay) || 1)));
    setCustomDaysUndoSnapshot(activeCustomPlan.days || []);
    let cursor = 0;
    const nextDays = activeCustomPlanDays.map((day) => {
      const assignedIds =
        cursor < activeCustomPlanGroups.length
          ? activeCustomPlanGroups.slice(cursor, cursor + perDay).map((g) => g.id)
          : [];
      cursor += perDay;
      return {
        ...day,
        groupIds: assignedIds,
        groupId: assignedIds[0] || '',
      };
    });
    handleUpdateCustomPlan(activeCustomPlan.id, { days: nextDays });
    setStatusBanner({
      type: 'success',
      message: `تمت إعادة توزيع ${activeCustomPlanGroups.length} مجموعة على ${nextDays.length} يوماً في الجدول الخاص.`,
    });
  };

  const handleUndoCustomDays = () => {
    if (!activeCustomPlan || !customDaysUndoSnapshot) return;
    handleUpdateCustomPlan(activeCustomPlan.id, { days: customDaysUndoSnapshot });
    setCustomDaysUndoSnapshot(null);
    setStatusBanner({
      type: 'success',
      message: 'تم التراجع واستعادة أيام الجدول الخاص السابقة بنجاح.',
    });
  };

  const handleAddSingleCustomDay = () => {
    if (!activeCustomPlan || !customSingleDayDate) return;
    if (activeCustomPlanDays.some((d) => d.date === customSingleDayDate)) {
      setStatusBanner({
        type: 'warn',
        message: `التاريخ ${customSingleDayDate} موجود مسبقاً في هذا الجدول الخاص.`,
      });
      return;
    }
    const nextDay: CourseScheduleDay = {
      id: `cday_${activeCustomPlan.id}_${customSingleDayDate}_${Date.now()}`,
      date: customSingleDayDate,
      dayType: 'lesson',
      groupIds: [],
      groupId: '',
      customTitle: '',
      notes: '',
      programId: activeCustomPlan.programId,
      classroomId: activeCustomPlan.id,
    };
    const merged = [...activeCustomPlanDays, nextDay].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    handleUpdateCustomPlan(activeCustomPlan.id, { days: merged });
    setStatusBanner(null);
  };

  const handleUpdateCustomDay = (
    dayId: string,
    patch: Partial<CourseScheduleDay>
  ) => {
    if (!activeCustomPlan) return;
    handleUpdateCustomPlan(activeCustomPlan.id, {
      days: activeCustomPlanDays.map((d) =>
        d.id === dayId ? { ...d, ...patch } : d
      ),
    });
  };

  const handleChangeCustomDayDate = (dayId: string, rawNextDate: string) => {
    if (!activeCustomPlan) return;
    const cleanISO = normalizeDateISO(rawNextDate);
    if (!cleanISO) return;
    if (activeCustomPlanDays.some((d) => d.id !== dayId && d.date === cleanISO)) {
      setStatusBanner({
        type: 'warn',
        message: `التاريخ ${cleanISO} مستخدم بالفعل في هذا الجدول الخاص.`,
      });
      return;
    }
    const nextDays = activeCustomPlanDays
      .map((d) => (d.id === dayId ? { ...d, date: cleanISO } : d))
      .sort((a, b) => a.date.localeCompare(b.date));
    handleUpdateCustomPlan(activeCustomPlan.id, { days: nextDays });
    setStatusBanner(null);
  };

  const handleAddGroupToCustomDay = (dayId: string, groupId: string) => {
    if (!groupId || !activeCustomPlan) return;
    const day = activeCustomPlanDays.find((d) => d.id === dayId);
    if (!day) return;
    const current = day.groupIds?.length ? day.groupIds : day.groupId ? [day.groupId] : [];
    if (current.includes(groupId)) return;
    const nextIds = [...current, groupId];
    handleUpdateCustomDay(dayId, { groupIds: nextIds, groupId: nextIds[0] || '' });
  };

  const handleRemoveGroupFromCustomDay = (dayId: string, groupId: string) => {
    if (!activeCustomPlan) return;
    const day = activeCustomPlanDays.find((d) => d.id === dayId);
    if (!day) return;
    const current = day.groupIds?.length ? day.groupIds : day.groupId ? [day.groupId] : [];
    const nextIds = current.filter((id) => id !== groupId);
    handleUpdateCustomDay(dayId, { groupIds: nextIds, groupId: nextIds[0] || '' });
  };

  const handleDeleteCustomDay = (dayId: string) => {
    if (!activeCustomPlan) return;
    handleUpdateCustomPlan(activeCustomPlan.id, {
      days: activeCustomPlanDays.filter((d) => d.id !== dayId),
    });
  };

  const handleDeleteAllCustomDays = () => {
    if (!activeCustomPlan || activeCustomPlanDays.length === 0) return;
    setCustomDaysUndoSnapshot(activeCustomPlan.days || []);
    handleUpdateCustomPlan(activeCustomPlan.id, { days: [] });
    setConfirmDeleteAllCustomDays(false);
    setStatusBanner({
      type: 'warn',
      message: `تم حذف جميع أيام الجدول الخاص «${activeCustomPlan.name}». يمكنك التراجع الآن أو الضغط على «حفظ ومزامنة إلى الشيت».`,
    });
  };

  return (
    <div className="space-y-4 font-cairo">
      {/* Top Control & Sync Header (hidden in Quick-Control calendar-only mode) */}
      {!quickFocusCalendar && (
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                المجموعات والجدول اليومي للدورة
              </h2>
              <p className="text-xs text-slate-500">
                جمّع دروسك من التمارين الستة في مجموعات مسمّاة، ثم وزّعها على تقويم الدورة اليومي.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenStudentPreview(activeProgram.id, activeClassroom.id)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-indigo-600" />
              <span>
                معاينة: {activeProgram.name}
                {activeProgramClassrooms.length > 1 ? ` — ${activeClassroom.name}` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePullFromCloud}
              disabled={isPulling}
              className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isPulling ? 'animate-spin' : ''}`}
              />
              <span>جلب من الشيت</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToCloud}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSaving ? 'جاري الحفظ...' : 'حفظ ومزامنة إلى الشيت'}
              </span>
            </button>
          </div>
        </div>

        {/* Programs Switcher & Management Bar */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-800">
                البرامج التدريبية ({programs.length}):
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">
                اختر برنامجاً لتعديل مجموعاته وجدوله الخاص، وخصص لكل طالب برنامجه من قسم «المشتركون».
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNewProgramForm((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة برنامج جديد</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {programs.map((prog) => {
              const isActive = prog.id === activeProgram.id;
              const pColor = PROGRAM_COLOR_META[prog.color || 'emerald'];
              const progGroupsCount = normalizedSchedule.groups.filter(
                (g) => (g.programId || defaultProgramId) === prog.id
              ).length;
              const progDaysCount = normalizedSchedule.days.filter(
                (d) => (d.programId || defaultProgramId) === prog.id
              ).length;
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => {
                    setActiveProgramId(prog.id);
                    setConfirmDeleteProgramId(null);
                    setConfirmDeleteGroupId(null);
                    setConfirmDeleteAllDays(false);
                    setDaysUndoSnapshot(null);
                  }}
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
                    isActive
                      ? `${pColor.activeBtn} shadow-sm`
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isActive ? 'bg-white' : pColor.dotBg
                    }`}
                  />
                  <span>{prog.name}</span>
                  {prog.isDefault && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      افتراضي
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-mono ${
                      isActive ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    ({progGroupsCount}م / {progDaysCount}ي)
                  </span>
                </button>
              );
            })}
          </div>

          {/* Inline Create New Program Form */}
          {showNewProgramForm && (
            <form
              onSubmit={handleCreateProgram}
              className="p-4 rounded-2xl bg-white border border-indigo-200 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-indigo-900">
                  إنشاء برنامج تدريبي جديد (مثل: مبتدئ / متوسط / متقدم)
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewProgramForm(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={newProgName}
                  onChange={(e) => setNewProgName(e.target.value)}
                  placeholder="اسم البرنامج (مثال: المستوى المتقدم)"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                />
                <input
                  type="text"
                  value={newProgDesc}
                  onChange={(e) => setNewProgDesc(e.target.value)}
                  placeholder="وصف مختصر (اختياري)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <select
                  value={cloneFromProgramId}
                  onChange={(e) => setCloneFromProgramId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold"
                >
                  <option value="">بدء البرنامج فارغاً (بدون نسخ)</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      نسخ مجموعات من: {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600">اللون:</span>
                  {PROGRAM_COLORS_LIST.map((ck) => (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => setNewProgColor(ck)}
                      className={`w-6 h-6 rounded-lg border-2 cursor-pointer transition-transform ${
                        PROGRAM_COLOR_META[ck].dotBg
                      } ${
                        newProgColor === ck
                          ? 'border-slate-900 scale-110'
                          : 'border-white opacity-70 hover:opacity-100'
                      }`}
                      title={PROGRAM_COLOR_META[ck].labelAr}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إنشاء البرنامج</span>
                </button>
              </div>
            </form>
          )}

          {/* Active Program Metadata & Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingProgramMeta((v) => !v)}
                className="px-2.5 py-1 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>{editingProgramMeta ? 'إخفاء تعديل البرنامج' : 'تعديل اسم ولون البرنامج'}</span>
              </button>

              {!activeProgram.isDefault && (
                <button
                  type="button"
                  onClick={() => handleSetDefaultProgram(activeProgram.id)}
                  className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Star className="w-3 h-3" />
                  <span>تعيين كافتراضي</span>
                </button>
              )}
            </div>

            {programs.length > 1 && (
              <div>
                {confirmDeleteProgramId === activeProgram.id ? (
                  <div className="flex items-center gap-1.5 bg-rose-100 px-2.5 py-1 rounded-xl border border-rose-300">
                    <span className="text-[11px] font-extrabold text-rose-900">
                      حذف «{activeProgram.name}» ومجموعاته؟
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteProgram(activeProgram.id)}
                      className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      تأكيد
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProgramId(null)}
                      className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[10px] font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProgramId(activeProgram.id)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف هذا البرنامج</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {editingProgramMeta && (
            <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-600 block">
                    اسم البرنامج (عربي / افتراضي)
                  </label>
                  <input
                    type="text"
                    value={activeProgram.name}
                    onChange={(e) =>
                      handleUpdateActiveProgram({ name: e.target.value })
                    }
                    placeholder="اسم البرنامج"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-extrabold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 block">
                    اسم البرنامج (بالتايلاندية — اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={activeProgram.nameTh || ''}
                    onChange={(e) =>
                      handleUpdateActiveProgram({ nameTh: e.target.value })
                    }
                    placeholder="ชื่อหลักสูตร (ภาษาไทย)"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 block">
                    اسم البرنامج (بالإنجليزية — اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={activeProgram.nameEn || ''}
                    onChange={(e) =>
                      handleUpdateActiveProgram({ nameEn: e.target.value })
                    }
                    placeholder="Program Name (English)"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 block">
                    ملاحظة داخلية للإدارة (لا تظهر للطالب)
                  </label>
                  <input
                    type="text"
                    value={activeProgram.description || ''}
                    onChange={(e) =>
                      handleUpdateActiveProgram({ description: e.target.value })
                    }
                    placeholder="ملاحظة إدارية داخلية (اختياري)"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5 pb-1">
                  <span className="text-[11px] font-bold text-slate-600">اللون:</span>
                  {PROGRAM_COLORS_LIST.map((ck) => (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => handleUpdateActiveProgram({ color: ck })}
                      className={`w-5 h-5 rounded-lg border-2 cursor-pointer ${
                        PROGRAM_COLOR_META[ck].dotBg
                      } ${
                        (activeProgram.color || 'emerald') === ck
                          ? 'border-slate-900 scale-110'
                          : 'border-white opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Classrooms / Cohorts Switcher & Management Bar (hidden in Custom Schedules & Master Calendar sub-tabs) */}
        {subTab !== 'custom' && subTab !== 'calendar' && (
        <>
        <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Users className="w-4 h-4 text-indigo-700 shrink-0" />
              <span className="text-xs font-extrabold text-indigo-950">
                الفصول / الدفعات في «{activeProgram.name}» ({activeProgramClassrooms.length}):
              </span>
              <span className="text-[11px] text-indigo-800/80 font-semibold">
                المجموعات والدروس مشتركة للبرنامج، بينما كل فصل يملك تقويمه وتواريخه وأوقات حصصه المستقلة.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowNewClassroomForm((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة فصل جديد</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeProgramClassrooms.map((cls) => {
              const isAct = cls.id === activeClassroom.id;
              const clsDaysCount = normalizedSchedule.days.filter(
                (d) =>
                  (d.programId || defaultProgramId) === activeProgram.id &&
                  (d.classroomId ? d.classroomId === cls.id : Boolean(cls.isDefault))
              ).length;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => {
                    setActiveClassroomId(cls.id);
                    setConfirmDeleteClassroomId(null);
                    setConfirmDeleteAllDays(false);
                    setDaysUndoSnapshot(null);
                  }}
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
                    isAct
                      ? 'bg-indigo-700 text-white border-indigo-700 shadow-sm'
                      : 'bg-white text-slate-700 border-indigo-200 hover:border-indigo-400'
                  }`}
                >
                  <span>{cls.name}</span>
                  {cls.isDefault && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                        isAct
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      أساسي
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-mono ${
                      isAct ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    ({clsDaysCount}ي)
                  </span>
                </button>
              );
            })}
          </div>

          {showNewClassroomForm && (
            <form
              onSubmit={handleCreateClassroom}
              className="p-3.5 rounded-2xl bg-white border border-indigo-200 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-indigo-950">
                  إنشاء فصل / دفعة جديدة داخل «{activeProgram.name}» (مثال: دفعة رمضان / الفصل المسائي)
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewClassroomForm(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={newClassroomName}
                  onChange={(e) => setNewClassroomName(e.target.value)}
                  placeholder="اسم الفصل (مثال: الدفعة الثانية — مارس)"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                />
                <input
                  type="text"
                  value={newClassroomDesc}
                  onChange={(e) => setNewClassroomDesc(e.target.value)}
                  placeholder="وصف مختصر (اختياري)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <select
                  value={cloneFromClassroomId}
                  onChange={(e) => setCloneFromClassroomId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold"
                >
                  <option value="">بدء التقويم فارغاً (بدون نسخ أيام)</option>
                  {activeProgramClassrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      نسخ تقويم وإعدادات: {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إنشاء الفصل</span>
                </button>
              </div>
            </form>
          )}

          {/* Classroom Metadata & Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200/70">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingClassroomMeta((v) => !v)}
                className="px-2.5 py-1 rounded-xl bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>{editingClassroomMeta ? 'إخفاء تعديل الفصل' : 'تعديل اسم ووصف الفصل'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !showClassroomMembersDrawer;
                  setShowClassroomMembersDrawer(next);
                  if (next && !registrantsLoadedOnce) {
                    void loadRegistrantsForCustom();
                  }
                }}
                className={`px-2.5 py-1 rounded-xl border text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
                  showClassroomMembersDrawer
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-white hover:bg-indigo-50 text-indigo-900 border-indigo-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  عرض مشتركي هذا الفصل
                  {registrantsLoadedOnce ? ` (${activeClassroomMembers.length})` : ''}
                </span>
              </button>

              {!activeClassroom.isDefault && (
                <button
                  type="button"
                  onClick={() => handleSetDefaultClassroom(activeClassroom.id)}
                  className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Star className="w-3 h-3" />
                  <span>تعيين كفصل أساسي</span>
                </button>
              )}
            </div>

            {activeProgramClassrooms.length > 1 && (
              <div>
                {confirmDeleteClassroomId === activeClassroom.id ? (
                  <div className="flex items-center gap-1.5 bg-rose-100 px-2.5 py-1 rounded-xl border border-rose-300">
                    <span className="text-[11px] font-extrabold text-rose-900">
                      حذف «{activeClassroom.name}» وأيامه؟
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteClassroom(activeClassroom.id)}
                      className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      تأكيد
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteClassroomId(null)}
                      className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[10px] font-bold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteClassroomId(activeClassroom.id)}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف هذا الفصل</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {editingClassroomMeta && (
            <div className="p-3 rounded-2xl bg-white border border-indigo-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-600 block">
                  اسم الفصل (عربي / افتراضي)
                </label>
                <input
                  type="text"
                  value={activeClassroom.name}
                  onChange={(e) =>
                    handleUpdateActiveClassroomMeta({ name: e.target.value })
                  }
                  placeholder="اسم الفصل"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-extrabold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 block">
                  اسم الفصل (بالتايلاندية — اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={activeClassroom.nameTh || ''}
                  onChange={(e) =>
                    handleUpdateActiveClassroomMeta({ nameTh: e.target.value })
                  }
                  placeholder="ชื่อรุ่น / ห้องเรียน (ไทย)"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 block">
                  اسم الفصل (بالإنجليزية — اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={activeClassroom.nameEn || ''}
                  onChange={(e) =>
                    handleUpdateActiveClassroomMeta({ nameEn: e.target.value })
                  }
                  placeholder="Classroom Name (English)"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 block">
                  وصف الفصل (اختياري)
                </label>
                <input
                  type="text"
                  value={activeClassroom.description || ''}
                  onChange={(e) =>
                    handleUpdateActiveClassroomMeta({ description: e.target.value })
                  }
                  placeholder="ملاحظة إدارية للفصل (اختياري)"
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
          )}

          {showClassroomMembersDrawer && (
            <div className="p-3.5 rounded-2xl bg-white border border-indigo-200 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-700" />
                  <span className="text-xs font-extrabold text-slate-900">
                    مشتركو فصل «{activeClassroom.name}» ({activeProgram.name})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[11px] font-extrabold tabular-nums">
                    {activeClassroomMembers.length} مشترك
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={classroomMembersSearch}
                      onChange={(e) => setClassroomMembersSearch(e.target.value)}
                      placeholder="بحث بالاسم أو ID..."
                      className="pr-8 pl-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 text-[11px] w-44"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isLoadingRegistrants}
                    onClick={loadRegistrantsForCustom}
                    className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingRegistrants ? 'animate-spin' : ''}`} />
                    <span>تحديث</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowClassroomMembersDrawer(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isLoadingRegistrants ? (
                <div className="py-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>جاري جلب قائمة مشتركي الفصل...</span>
                </div>
              ) : activeClassroomMembers.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                  لا يوجد مشتركون مسجلون حالياً في هذا الفصل (أو تم فصلهم إلى جدول خاص فقط).
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-0.5">
                  {activeClassroomMembers.map((stu) => {
                    const stuNorm = normalizeDigits(stu.id);
                    const hasActiveCustom = customSchedules.some(
                      (p) =>
                        p.enabled !== false &&
                        Array.isArray(p.studentIds) &&
                        p.studentIds.some((id) => normalizeDigits(id) === stuNorm)
                    );
                    const isDisabled = String(stu.status || '').trim() === 'معطّل' || String(stu.status || '').trim() === 'معطل';
                    return (
                      <div
                        key={stu.id}
                        className={`p-2.5 rounded-xl border text-xs flex flex-col gap-1 ${
                          isDisabled ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-50/80 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-bold shrink-0">
                              #{stu.id}
                            </span>
                            <span className="font-extrabold text-slate-900 truncate">{stu.name}</span>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              isDisabled ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isDisabled ? 'معطّل' : 'مفعّل'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                          <span>أجهزة: {stu.devices?.length || 0}/{stu.maxDevices || 1}</span>
                          {stu.preferredLang && <span className="uppercase font-mono">· {stu.preferredLang}</span>}
                          {hasActiveCustom && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-bold border border-purple-200">
                              جدول خاص نشط
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active Classroom Settings Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600">
              عنوان الجدول لفصل «{activeClassroom.name}» (يظهر للطالب):
            </label>
            <input
              type="text"
              value={activeClassroom.settings.courseTitle}
              onChange={(e) =>
                handleUpdateActiveClassroomSettings({ courseTitle: e.target.value })
              }
              placeholder="جدول الدورة اليومي"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm font-bold text-slate-900"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl border border-amber-200 bg-amber-50/70">
            <div className="flex items-center gap-2.5">
              {activeClassroom.settings.lockFutureDays ? (
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              ) : (
                <Unlock className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <div>
                <div className="text-xs font-extrabold text-slate-900">
                  قفل دخول التمارين المستقبلية في هذا الفصل
                </div>
                <div className="text-[11px] text-slate-600">
                  عند التفعيل: لا تظهر في «قائمة الدروس» لطلاب هذا الفصل إلا الدروس التي حلّ تاريخها، وتُخفى المستقبلية وغير المدرجة.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={activeClassroom.settings.lockFutureDays}
              onChange={(e) =>
                handleUpdateActiveClassroomSettings({ lockFutureDays: e.target.checked })
              }
              className="w-5 h-5 text-amber-600 rounded cursor-pointer shrink-0"
            />
          </div>
        </div>

        {/* Program Home Page Welcome Message & Guidelines */}
        <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-indigo-950">
              رسالة ونبذة الترحيب الخاصة ببرنامج «{activeProgram.name}» في الصفحة الرئيسية
            </div>
            <span className="text-[10px] font-bold text-indigo-700">
              تظهر تلقائياً لطلاب هذا البرنامج أعلى الصفحة الرئيسية عند الدخول
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={activeProgram.welcomeTitle || ''}
              onChange={(e) =>
                handleUpdateActiveProgram({ welcomeTitle: e.target.value })
              }
              placeholder="عنوان ترحيبي للبرنامج (مثال: أهلاً بك في مسار المبتدئين)"
              className="px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-bold text-slate-900"
            />
            <textarea
              rows={2}
              value={activeProgram.welcomeMessage || ''}
              onChange={(e) =>
                handleUpdateActiveProgram({ welcomeMessage: e.target.value })
              }
              placeholder="تفصيل البرنامج، أهدافه، وإرشادات المتابعة الخاصة بطلاب هذا البرنامج..."
              className="md:col-span-2 px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-semibold text-slate-800 resize-y"
            />
          </div>
        </div>

        {/* Classroom Timing, Timezone & Auto Absence / Reminder Settings */}
        <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-700" />
              <span>توقيت الحصص والحضور الآلي والتنبيهات — فصل «{activeClassroom.name}»</span>
            </div>
            <button
              type="button"
              onClick={() =>
                handleUpdateActiveClassroomSettings({ timezone: getLocalDeviceTimezone() })
              }
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>كشف منطقة الجهاز ({getLocalDeviceTimezone()})</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">وقت بداية الحصة:</label>
              <input
                type="time"
                dir="ltr"
                value={activeClassroom.settings.defaultStartTime || ''}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({
                    defaultStartTime: normalizeHHmm(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">مدة الحصة (دقيقة):</label>
              <input
                type="number"
                min={5}
                max={480}
                value={activeClassroom.settings.durationMinutes ?? 60}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({
                    durationMinutes: Math.max(5, Number(e.target.value) || 60),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">سماح التأخير (دقيقة):</label>
              <input
                type="number"
                min={0}
                max={120}
                value={activeClassroom.settings.graceMinutes ?? 10}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({
                    graceMinutes: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">تذكير قبل البدء (د):</label>
              <input
                type="number"
                min={0}
                max={240}
                value={activeClassroom.settings.reminderMinutesBefore ?? 15}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({
                    reminderMinutesBefore: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">مهلة الغياب بعد الانتهاء:</label>
              <input
                type="number"
                min={0}
                max={360}
                value={activeClassroom.settings.absenceGraceMinutes ?? 30}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({
                    absenceGraceMinutes: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">المنطقة الزمنية:</label>
              <input
                type="text"
                dir="ltr"
                value={activeClassroom.settings.timezone || ''}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({ timezone: e.target.value })
                }
                placeholder="Asia/Bangkok"
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-bold text-slate-800">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeClassroom.settings.autoSendReminders)}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({ autoSendReminders: e.target.checked })
                }
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <span>إرسال تذكير تلقائي عبر تيليغرام قبل الحصة</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeClassroom.settings.autoMarkAbsent)}
                onChange={(e) =>
                  handleUpdateActiveClassroomSettings({ autoMarkAbsent: e.target.checked })
                }
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <span>تسجيل الغياب تلقائياً وإبلاغ الطالب والإدارة عند انتهاء الحصة</span>
            </label>
          </div>
        </div>
        </>
        )}

        {statusBanner && (
          <div
            className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : statusBanner.type === 'warn'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {statusBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>{statusBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 p-1.5 bg-slate-100 rounded-2xl">
          <button
            type="button"
            onClick={() => setSubTab('groups')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              subTab === 'groups'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>1. مجموعات البرنامج ({activeProgramGroups.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('days')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              subTab === 'days'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>2. التقويم والجدول اليومي ({activeProgramDays.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              subTab === 'attendance'
                ? 'bg-white text-teal-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>3. سجل الحضور اليومي ({attendanceStats.todayCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('custom')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              subTab === 'custom'
                ? 'bg-white text-purple-700 shadow-xs ring-1 ring-purple-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>4. تخصيص جدول خاص ({customSchedules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('calendar')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              subTab === 'calendar'
                ? 'bg-white text-sky-700 shadow-xs ring-1 ring-sky-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>5. التقويم الإداري الشامل</span>
          </button>
        </div>
      </div>
      )}

      {/* ============================================================
          SUB-TAB 1: GROUPS BUILDER
         ============================================================ */}
      {subTab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Groups Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <form
              onSubmit={handleCreateGroup}
              className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3"
            >
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <FolderPlus className="w-4 h-4 text-emerald-600" />
                <span>إنشاء مجموعة في «{activeProgram.name}»</span>
              </h3>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder={`اسم المجموعة (مثال: مجموعة ${
                  activeProgramGroups.length + 1
                })`}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
              />
              <input
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="وصف مختصر (اختياري)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مجموعة</span>
              </button>
            </form>

            <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-2">
              <h4 className="text-xs font-extrabold text-slate-700 mb-2">
                مجموعات البرنامج ({activeProgramGroups.length})
              </h4>
              {activeProgramGroups.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400 font-semibold">
                  لا توجد مجموعات في هذا البرنامج بعد. أضف أول مجموعة من الأعلى.
                </div>
              ) : (
                activeProgramGroups.map((grp) => {
                  const isActive = activeGroup?.id === grp.id;
                  const isConfirmingDel = confirmDeleteGroupId === grp.id;
                  return (
                    <div
                      key={grp.id}
                      onClick={() => setSelectedGroupId(grp.id)}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 cursor-pointer transition-all ${
                        isActive
                          ? 'bg-emerald-50 border-emerald-400 shadow-2xs'
                          : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                          {grp.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {grp.lessons.length} دروس مضافة
                        </div>
                      </div>
                      {isConfirmingDel ? (
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(grp.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                          >
                            حذف؟
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGroupId(null)}
                            className="px-1.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                          >
                            لا
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteGroupId(grp.id);
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 cursor-pointer shrink-0"
                          title="حذف المجموعة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Group Editor */}
          <div className="lg:col-span-8">
            {!activeGroup ? (
              <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center space-y-2">
                <Sparkles className="w-10 h-10 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-slate-700">
                  أنشئ مجموعة أو اختر مجموعة من القائمة لبدء إضافة الدروس إليها.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      اسم المجموعة
                    </label>
                    <input
                      type="text"
                      value={activeGroup.name}
                      onChange={(e) =>
                        handleUpdateGroupField(activeGroup.id, {
                          name: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-extrabold text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      وصف المجموعة (اختياري)
                    </label>
                    <input
                      type="text"
                      value={activeGroup.description || ''}
                      onChange={(e) =>
                        handleUpdateGroupField(activeGroup.id, {
                          description: e.target.value,
                        })
                      }
                      placeholder="مثال: مراجعة الحروف الأساسية والكتابة"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                    />
                  </div>
                </div>

                {/* Selected Lessons Chips inside this Group */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    <span>
                      الدروس المضافة في «{activeGroup.name}» ({activeGroup.lessons.length})
                    </span>
                  </div>
                  {activeGroup.lessons.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 text-center font-semibold">
                      اختر المواضيع من القوائم المنسدلة بالأسفل لإضافتها إلى هذه المجموعة.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {activeGroup.lessons.map((ref) => {
                        const meta = SCHEDULE_EXERCISE_META[ref.exerciseType];
                        return (
                          <span
                            key={ref.key}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                          >
                            <span className="px-1.5 py-0.5 rounded-md bg-white/80 text-[10px] font-extrabold">
                              {meta.shortAr}
                            </span>
                            <span>{ref.topicName}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveLessonFromGroup(
                                  activeGroup.id,
                                  ref.key
                                )
                              }
                              className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"
                              title="إزالة من المجموعة"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 6 Exercise Dropdowns */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-800">
                    <span>
                      إضافة أو إزالة مواضيع من التمارين الستة:
                    </span>
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                        ✓ مضاف لهذه المجموعة
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                        🔒 مضاف لمجموعة أخرى (غير متاح للتكرار)
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {EXERCISE_TYPES_ORDER.map((exType) => {
                      const meta = SCHEDULE_EXERCISE_META[exType];
                      const selectedKeys = new Set(
                        activeGroup.lessons.map((l) => l.key)
                      );

                      if (exType === 'video') {
                        return (
                          <div
                            key={exType}
                            className={`p-3 rounded-2xl border ${meta.badgeBg} ${meta.badgeBorder} space-y-1.5`}
                          >
                            <label
                              className={`text-xs font-extrabold block ${meta.badgeText}`}
                            >
                              {meta.labelAr} ({catalog.video.length})
                            </label>
                            <select
                              value=""
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                const found = catalog.video.find(
                                  (v) => v.lessonId === val
                                );
                                if (!found) return;
                                handleToggleLessonInGroup(activeGroup.id, {
                                  key: buildScheduleLessonKey(
                                    'video',
                                    found.topicName,
                                    found.lessonId
                                  ),
                                  exerciseType: 'video',
                                  topicName: found.topicName,
                                  lessonId: found.lessonId,
                                });
                              }}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                            >
                              <option value="">
                                + اختر درس فيديو للإضافة / الإزالة...
                              </option>
                              {catalog.video.map((v) => {
                                const k = buildScheduleLessonKey(
                                  'video',
                                  v.topicName,
                                  v.lessonId
                                );
                                const isSel = selectedKeys.has(k);
                                const assignedGroups = topicAssignmentMap.get(k) || [];
                                const inOtherGroup = !isSel && assignedGroups.length > 0;
                                const labelBase = v.videoTopic
                                  ? `${v.videoTopic} — ${v.topicName}`
                                  : v.topicName;
                                return (
                                  <option
                                    key={v.lessonId}
                                    value={v.lessonId}
                                    disabled={inOtherGroup}
                                    style={
                                      isSel
                                        ? {
                                            backgroundColor: '#d1fae5',
                                            color: '#065f46',
                                            fontWeight: 'bold',
                                          }
                                        : inOtherGroup
                                        ? {
                                            backgroundColor: '#f1f5f9',
                                            color: '#94a3b8',
                                          }
                                        : undefined
                                    }
                                  >
                                    {isSel
                                      ? `✓ [${assignedGroups.join('، ')}] `
                                      : inOtherGroup
                                      ? `🔒 [${assignedGroups.join('، ')}] `
                                      : ''}
                                    {labelBase}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        );
                      }

                      const items = catalog[exType];
                      return (
                        <div
                          key={exType}
                          className={`p-3 rounded-2xl border ${meta.badgeBg} ${meta.badgeBorder} space-y-1.5`}
                        >
                          <label
                            className={`text-xs font-extrabold block ${meta.badgeText}`}
                          >
                            {meta.labelAr} ({items.length})
                          </label>
                          <select
                            value=""
                            onChange={(e) => {
                              const topicName = e.target.value;
                              if (!topicName) return;
                              handleToggleLessonInGroup(activeGroup.id, {
                                key: buildScheduleLessonKey(exType, topicName),
                                exerciseType: exType,
                                topicName,
                              });
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
                          >
                            <option value="">
                              + اختر موضوعاً للإضافة / الإزالة...
                            </option>
                            {items.map((item) => {
                              const k = buildScheduleLessonKey(
                                exType,
                                item.topicName
                              );
                              const isSel = selectedKeys.has(k);
                              const assignedGroups = topicAssignmentMap.get(k) || [];
                              const inOtherGroup = !isSel && assignedGroups.length > 0;
                              return (
                                <option
                                  key={item.topicName}
                                  value={item.topicName}
                                  disabled={inOtherGroup}
                                  style={
                                    isSel
                                      ? {
                                          backgroundColor: '#d1fae5',
                                          color: '#065f46',
                                          fontWeight: 'bold',
                                        }
                                      : inOtherGroup
                                      ? {
                                          backgroundColor: '#f1f5f9',
                                          color: '#94a3b8',
                                        }
                                      : undefined
                                  }
                                >
                                  {isSel
                                    ? `✓ [${assignedGroups.join('، ')}] `
                                    : inOtherGroup
                                    ? `🔒 [${assignedGroups.join('، ')}] `
                                    : ''}
                                  {item.topicName} ({item.count})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          SUB-TAB 2: CALENDAR GENERATOR & DAILY SCHEDULE
         ============================================================ */}
      {subTab === 'days' && (
        <div className="space-y-5">
          {/* Calendar Auto-Generator */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              <span>مولّد أيام وتواريخ الدورة التلقائي</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">
                  1. تاريخ البداية
                </label>
                <input
                  type="date"
                  value={genStartDate}
                  onChange={(e) =>
                    handleUpdateActiveClassroomSettings({ programStartDate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">
                  2. تاريخ النهاية
                </label>
                <input
                  type="date"
                  value={genEndDate}
                  onChange={(e) =>
                    handleUpdateActiveClassroomSettings({ programEndDate: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                  <Archive className="w-3.5 h-3.5 shrink-0" />
                  <span>3. تاريخ إخفاء الجدول والدروس (إنهاء الفصل)</span>
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    value={archiveDate}
                    onChange={(e) =>
                      handleUpdateActiveClassroomSettings({ archiveDate: e.target.value })
                    }
                    title="عند وصول هذا التاريخ يتم إخفاء الجدول وإغلاق جميع الدروس والمراجعة تلقائياً لطلاب هذا الفصل"
                    className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-rose-50/40 text-xs font-mono font-bold text-rose-950"
                  />
                  {archiveDate && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActiveClassroomSettings({ archiveDate: '' })
                      }
                      className="p-2 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      title="إلغاء تاريخ الإخفاء"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">
                  نوع الأيام المولدة افتراضياً
                </label>
                <select
                  value={genDayType}
                  onChange={(e) =>
                    handleUpdateActiveClassroomSettings({
                      genDayType: e.target.value as ScheduleDayType,
                    })
                  }
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-extrabold ${
                    SCHEDULE_DAY_TYPE_META[genDayType].selectCls
                  }`}
                >
                  <option value="lesson">درس عادي</option>
                  <option value="review">مراجعة</option>
                  <option value="exam">امتحان</option>
                  <option value="attendance">حصة حضور</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 block whitespace-nowrap">
                  عدد المجموعات في اليوم
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={genGroupsPerDay}
                  onChange={(e) => {
                    const ascii = e.target.value
                      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                      .replace(/\D/g, '')
                      .slice(0, 2);
                    handleUpdateActiveClassroomSettings({ genGroupsPerDay: ascii });
                  }}
                  placeholder="0"
                  title="عدد المجموعات في اليوم الواحد (فارغ أو 0 = إضافة المجموعات يدوياً)"
                  className="w-16 px-2 py-2 rounded-xl border border-slate-300 text-xs font-mono font-extrabold text-center bg-indigo-50/40 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {archiveDate && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-900 flex items-center gap-2">
                <Archive className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>
                  بدءاً من تاريخ <span className="font-mono">{archiveDate}</span> سيتم إخفاء الجدول اليومي وإغلاق جميع الدروس والمراجعة لطلاب فصل «{activeClassroom.name}» تلقائياً.
                </span>
              </div>
            )}

            {genDayType === 'attendance' && (
              <div className="p-3 rounded-2xl bg-purple-50/70 border border-purple-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                <div className="space-y-1">
                  <label className="text-[11px] font-extrabold text-purple-900 block">
                    نمط حصة الحضور الافتراضي:
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActiveClassroomSettings({ defaultAttendanceMode: 'live' })
                      }
                      className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                        genAttendanceMode === 'live'
                          ? 'bg-purple-700 text-white border-purple-700'
                          : 'bg-white text-purple-900 border-purple-200'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>بث مباشر</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActiveClassroomSettings({ defaultAttendanceMode: 'in_person' })
                      }
                      className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                        genAttendanceMode === 'in_person'
                          ? 'bg-purple-700 text-white border-purple-700'
                          : 'bg-white text-purple-900 border-purple-200'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>حضوري في الفصل</span>
                    </button>
                  </div>
                </div>

                {genAttendanceMode === 'live' ? (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] font-bold text-purple-900 block">
                      رابط البث المباشر (Zoom / Google Meet / YouTube):
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={genLiveUrl}
                      onChange={(e) =>
                        handleUpdateActiveClassroomSettings({ defaultLiveUrl: e.target.value })
                      }
                      placeholder="https://meet.google.com/... أو https://zoom.us/..."
                      className="w-full px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-mono"
                    />
                  </div>
                ) : (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] font-bold text-purple-900 block">
                      مكان / قاعة الفصل الحضوري:
                    </label>
                    <input
                      type="text"
                      value={genClassroomLocation}
                      onChange={(e) =>
                        handleUpdateActiveClassroomSettings({
                          defaultClassroomLocation: e.target.value,
                        })
                      }
                      placeholder="مثال: قاعة رقم 2 — الدور الأرضي / مبنى المركز"
                      className="w-full px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-bold"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 block">
                أيام الدراسة المتكررة في الأسبوع:
              </label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_BUTTONS.map((w) => {
                  const active = genWeekdays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => handleToggleWeekday(w.day)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="text-[11px] font-bold text-slate-600 block">
                طريقة التوليد وتوزيع المجموعات:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateActiveClassroomSettings({ genMode: 'replace' })
                  }
                  className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                    genMode === 'replace'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold">
                    استبدال وإعادة توليد جدول «{activeClassroom.name}»
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      genMode === 'replace' ? 'text-indigo-100' : 'text-slate-500'
                    }`}
                  >
                    يحذف الأيام السابقة غير المختارة ويعيد ترتيب المجموعات على الأيام الجديدة فقط (مثالي عند تعديل أيام الأسبوع)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateActiveClassroomSettings({ genMode: 'append' })
                  }
                  className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                    genMode === 'append'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-extrabold">
                    إضافة الأيام الجديدة فقط دون حذف السابق
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      genMode === 'append' ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    يُبقي الأيام الحالية كما هي، ويستكمل توزيع المجموعات المتبقية على التواريخ الجديدة فقط
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateDays}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {genMode === 'replace'
                      ? 'توليد (استبدال وإعادة توزيع الجدول)'
                      : 'إضافة التواريخ الجديدة وتوزيع المتبقي'}
                  </span>
                </button>

                {activeProgramDays.length > 0 && activeProgramGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRedistributeGroupsOnCurrentDays}
                    className="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    title="إعادة توزيع المجموعات بالترتيب على الأيام الموجودة دون تغيير التواريخ"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>إعادة توزيع المجموعات على الأيام الحالية</span>
                  </button>
                )}

                {daysUndoSnapshot && (
                  <button
                    type="button"
                    onClick={handleUndoDaysChange}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Undo2 className="w-4 h-4" />
                    <span>تراجع عن آخر تعديل</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={singleDayDate}
                  onChange={(e) => setSingleDayDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={handleAddSingleDay}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ إضافة يوم مفرد</span>
                </button>
              </div>
            </div>
          </div>

          {/* Days List */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-sm font-extrabold text-slate-900">
                  أيام فصل «{activeClassroom.name}» — {activeProgram.name} ({activeProgramDays.length})
                </h3>
                {/* Distinct Color Legend */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300">
                    درس عادي
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 border border-sky-300">
                    مراجعة
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 border border-rose-300">
                    امتحان
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 border border-purple-300">
                    حصة حضور
                  </span>
                </div>
              </div>

              {activeProgramDays.length > 0 && (
                <div>
                  {confirmDeleteAllDays ? (
                    <div className="flex items-center gap-1.5 bg-rose-100 px-3 py-1.5 rounded-xl border border-rose-300">
                      <span className="text-[11px] font-extrabold text-rose-900">
                        تأكيد حذف ({activeProgramDays.length} يوم)؟
                      </span>
                      <button
                        type="button"
                        onClick={handleDeleteAllDays}
                        className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                      >
                        نعم، احذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAllDays(false)}
                        className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[10px] font-bold cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAllDays(true)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف الكل</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeProgramDays.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400 font-bold bg-slate-50 rounded-2xl border border-slate-200">
                لا توجد أيام في جدول فصل «{activeClassroom.name}» حالياً. استخدم المولّد بالأعلى أو أضف يوماً مفرداً.
              </div>
            ) : (
              <div className="space-y-3">
                {activeProgramDays.map((day) => {
                  const dateInfo = formatScheduleDateLabel(day.date, 'ar');
                  const isToday = day.date === todayISO;
                  const typeMeta = SCHEDULE_DAY_TYPE_META[day.dayType];
                  const dayGroupIds = day.groupIds?.length
                    ? day.groupIds
                    : day.groupId
                    ? [day.groupId]
                    : [];
                  const dayGroups = dayGroupIds
                    .map((gid) => activeProgramGroups.find((g) => g.id === gid))
                    .filter((g): g is CourseGroup => Boolean(g));

                  return (
                    <div
                      key={day.id}
                      className={`p-4 rounded-2xl border-2 space-y-3 transition-all ${typeMeta.cardBg} ${typeMeta.cardBorder} ${
                        isToday ? 'ring-2 ring-emerald-500 ring-offset-1' : ''
                      }`}
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
                        {/* Editable Date & Live Weekday */}
                        <div className="lg:col-span-3 flex flex-wrap items-center gap-2">
                          <div className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 shadow-2xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold text-indigo-700">
                                {dateInfo.weekday}
                              </span>
                              {isToday && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9px] font-extrabold">
                                  اليوم
                                </span>
                              )}
                            </div>
                            <input
                              type="date"
                              value={day.date}
                              onChange={(e) =>
                                handleChangeDayDate(day.id, e.target.value)
                              }
                              className="text-xs font-mono font-bold text-slate-900 bg-slate-50 px-1.5 py-0.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer"
                              title="انقر لتعديل تاريخ هذا اليوم"
                            />
                          </div>
                        </div>

                        {/* Day Type with Distinct Color */}
                        <div className="lg:col-span-2">
                          <select
                            value={day.dayType}
                            onChange={(e) => {
                              const nextType = e.target.value as ScheduleDayType;
                              handleUpdateDay(day.id, {
                                dayType: nextType,
                                ...(nextType === 'attendance' && !day.attendanceMode
                                  ? {
                                      attendanceMode: genAttendanceMode,
                                      liveUrl: day.liveUrl ?? genLiveUrl,
                                      classroomLocation:
                                        day.classroomLocation ?? genClassroomLocation,
                                    }
                                  : {}),
                              });
                            }}
                            className={`w-full px-2.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${typeMeta.selectCls}`}
                          >
                            <option value="lesson">درس عادي</option>
                            <option value="review">مراجعة</option>
                            <option value="exam">امتحان</option>
                            <option value="attendance">حصة حضور</option>
                          </select>
                        </div>

                        {/* Multiple Assigned Groups + Add Group Dropdown */}
                        <div className="lg:col-span-5 space-y-2">
                          {dayGroups.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {dayGroups.map((grp) => (
                                <span
                                  key={grp.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-slate-900 shadow-2xs"
                                >
                                  <span>{grp.name}</span>
                                  <span className="text-[10px] text-slate-500 font-semibold">
                                    ({grp.lessons.length})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveGroupFromDay(day.id, grp.id)
                                    }
                                    className="p-0.5 rounded-full hover:bg-rose-100 text-rose-600 cursor-pointer"
                                    title="إزالة هذه المجموعة من اليوم"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                          <select
                            value=""
                            onChange={(e) => {
                              const gid = e.target.value;
                              if (gid) handleAddGroupToDay(day.id, gid);
                            }}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-extrabold text-slate-700 cursor-pointer"
                          >
                            <option value="">
                              {dayGroups.length === 0
                                ? '+ إضافة مجموعة لهذا اليوم (أو يترك يوماً حراً)...'
                                : '+ إضافة مجموعة إضافية لهذا اليوم...'}
                            </option>
                            {activeProgramGroups.map((grp) => {
                              const alreadyOnThisDay = dayGroupIds.includes(grp.id);
                              const usedCount = groupDayUsageCount.get(grp.id) || 0;
                              const usedElsewhere =
                                !alreadyOnThisDay && usedCount > 0;
                              return (
                                <option
                                  key={grp.id}
                                  value={grp.id}
                                  disabled={alreadyOnThisDay}
                                  style={
                                    alreadyOnThisDay
                                      ? {
                                          backgroundColor: '#e2e8f0',
                                          color: '#64748b',
                                          fontWeight: 'bold',
                                        }
                                      : usedElsewhere
                                      ? {
                                          backgroundColor: '#fef3c7',
                                          color: '#92400e',
                                        }
                                      : undefined
                                  }
                                >
                                  {alreadyOnThisDay
                                    ? `✓ ${grp.name} (مختارة في هذا اليوم)`
                                    : usedElsewhere
                                    ? `● ${grp.name} (${grp.lessons.length} دروس) — مستخدمة في الجدول`
                                    : `${grp.name} (${grp.lessons.length} دروس)`}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {/* Day Row Actions */}
                        <div className="lg:col-span-2 flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleClearDay(day.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="تفريغ اليوم"
                          >
                            <Eraser className="w-3.5 h-3.5" />
                            <span>تفريغ اليوم</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDay(day.id)}
                            className="p-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 cursor-pointer"
                            title="حذف اليوم"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Optional Custom Title, Per-Day Start Time, Duration & Notes */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={day.customTitle || ''}
                          onChange={(e) =>
                            handleUpdateDay(day.id, {
                              customTitle: e.target.value,
                            })
                          }
                          placeholder="عنوان مخصص لليوم (اختياري)..."
                          className="sm:col-span-4 w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                        <div className="sm:col-span-2 flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <input
                            type="time"
                            dir="ltr"
                            value={day.startTime || ''}
                            onChange={(e) =>
                              handleUpdateDay(day.id, {
                                startTime: normalizeHHmm(e.target.value) || undefined,
                              })
                            }
                            title="تخصيص وقت هذه الحصة (اتركه فارغاً لاستخدام وقت البرنامج الافتراضي)"
                            className="w-full text-[11px] font-mono font-bold text-slate-800 bg-transparent focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1">
                          <input
                            type="number"
                            min={5}
                            max={480}
                            value={day.durationMinutes ?? ''}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              handleUpdateDay(day.id, {
                                durationMinutes: v > 0 ? v : undefined,
                              });
                            }}
                            placeholder={`${activeClassroom.settings.durationMinutes || 60} د`}
                            title="مدة الحصة بالدقائق"
                            className="w-full text-[11px] font-mono font-bold text-slate-800 bg-transparent focus:outline-none"
                          />
                          <span className="text-[10px] text-slate-400 font-bold shrink-0">د</span>
                        </div>
                        <input
                          type="text"
                          value={day.notes || ''}
                          onChange={(e) =>
                            handleUpdateDay(day.id, { notes: e.target.value })
                          }
                          placeholder="ملاحظات أو توجيهات للطالب لهذا اليوم (اختياري)..."
                          className="sm:col-span-4 w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                      </div>

                      {day.dayType === 'attendance' && (
                        <div className="p-2.5 rounded-xl bg-white/90 border border-purple-200 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateDay(day.id, { attendanceMode: 'live' })
                              }
                              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                                (day.attendanceMode || 'live') === 'live'
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : 'bg-slate-50 text-purple-900 border-purple-200'
                              }`}
                            >
                              <Video className="w-3.5 h-3.5" />
                              <span>بث مباشر</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateDay(day.id, { attendanceMode: 'in_person' })
                              }
                              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                                day.attendanceMode === 'in_person'
                                  ? 'bg-purple-700 text-white border-purple-700'
                                  : 'bg-slate-50 text-purple-900 border-purple-200'
                              }`}
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              <span>حضوري في الفصل</span>
                            </button>
                          </div>
                          {(day.attendanceMode || 'live') === 'live' ? (
                            <input
                              type="url"
                              dir="ltr"
                              value={day.liveUrl || ''}
                              onChange={(e) =>
                                handleUpdateDay(day.id, { liveUrl: e.target.value })
                              }
                              placeholder="رابط البث المباشر للحصة (Zoom / Meet)..."
                              className="sm:col-span-2 w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white text-xs font-mono"
                            />
                          ) : (
                            <input
                              type="text"
                              value={day.classroomLocation || ''}
                              onChange={(e) =>
                                handleUpdateDay(day.id, {
                                  classroomLocation: e.target.value,
                                })
                              }
                              placeholder="مكان / قاعة الفصل الحضوري..."
                              className="sm:col-span-2 w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white text-xs font-bold"
                            />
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
      )}

      {/* ============================================================
          SUB-TAB 3: DAILY ATTENDANCE LOG (سجل_الحضور)
         ============================================================ */}
      {subTab === 'attendance' && (
        <div className="space-y-5">
          {!attendanceScriptSupported && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                كود Google Apps Script المنشور حالياً لم يُحدَّث بعد لدعم ورقة «سجل_الحضور». انسخ الكود المحدّث من تبويب إعدادات Google Sheets ثم انشر إصداراً جديداً (New version).
              </div>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-2xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500">حضور اليوم ({todayISO})</div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                  {attendanceStats.todayCount}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-amber-200 shadow-2xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500">تأخر / غياب اليوم</div>
                <div className="text-2xl font-extrabold text-amber-700 mt-0.5 tabular-nums">
                  {attendanceStats.todayLateCount} / {attendanceStats.todayAbsentCount}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-indigo-200 shadow-2xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500">إجمالي سجلات الحضور</div>
                <div className="text-2xl font-extrabold text-indigo-700 mt-0.5 tabular-nums">
                  {attendanceStats.totalCount}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-teal-200 shadow-2xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-500">طلاب مسجلون بالحضور</div>
                <div className="text-2xl font-extrabold text-teal-700 mt-0.5 tabular-nums">
                  {attendanceStats.uniqueStudents}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Scheduler 24/7 Trigger Info + Manual Trigger */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-indigo-700" />
                <span>المجدول الآلي لتذكيرات الحصص والغياب التلقائي</span>
              </div>
              <p className="text-[11px] text-indigo-900/80 leading-relaxed">
                للتشغيل الآلي على مدار الساعة حتى عند إغلاق المتصفح: شغّل دالة{' '}
                <code className="font-mono bg-white px-1 rounded">setupAttendanceTriggersGS</code> مرة واحدة من{' '}
                <strong>Extensions → Apps Script</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunSchedulerNow}
              disabled={isRunningScheduler}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isRunningScheduler ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>فحص التذكيرات والغياب الآن</span>
            </button>
          </div>

          {/* Filter & Actions Bar */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAttDateFilter('')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    attDateFilter === ''
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  كل التواريخ
                </button>
                <button
                  type="button"
                  onClick={() => setAttDateFilter(todayISO)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    attDateFilter === todayISO
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  حضور اليوم فقط
                </button>
                <input
                  type="date"
                  value={attDateFilter}
                  onChange={(e) => setAttDateFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportAttendanceCsv}
                  disabled={filteredAttendance.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير CSV</span>
                </button>
                <button
                  type="button"
                  onClick={loadAttendanceLog}
                  disabled={isLoadingAttendance}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAttendance ? 'animate-spin' : ''}`} />
                  <span>تحديث السجل</span>
                </button>
              </div>
            </div>

            {/* Status & Classroom Filter Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'كل الحالات' },
                    { id: 'early', label: 'حاضر مبكراً' },
                    { id: 'on_time', label: 'بالموعد' },
                    { id: 'late', label: 'متأخر' },
                    { id: 'absent', label: 'غائب' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setAttStatusFilter(st.id)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-colors ${
                      attStatusFilter === st.id
                        ? 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {allClassrooms.length > 1 && (
                <select
                  value={attClassroomFilter}
                  onChange={(e) => setAttClassroomFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/50 text-xs font-extrabold text-indigo-950"
                >
                  <option value="ALL">كل الفصول ({attendanceRecords.length})</option>
                  {allClassrooms.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={attSearch}
                onChange={(e) => setAttSearch(e.target.value)}
                placeholder="ابحث باسم الطالب، رقم ID، اسم الحصة، أو المدينة..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
              />
            </div>

            {isLoadingAttendance && attendanceRecords.length === 0 ? (
              <div className="py-12 text-center text-xs font-bold text-slate-400">
                جاري تحميل سجل الحضور من ورقة سجل_الحضور...
              </div>
            ) : filteredAttendance.length === 0 ? (
              <div className="py-12 text-center text-xs font-bold text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                لا توجد سجلات حضور مطابقة للبحث أو التاريخ المحدد.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white font-extrabold">
                      <th className="py-3 px-3 whitespace-nowrap">التاريخ</th>
                      <th className="py-3 px-3 whitespace-nowrap">الوقت / الموعد</th>
                      <th className="py-3 px-3 whitespace-nowrap">الحالة</th>
                      <th className="py-3 px-3 whitespace-nowrap">ID المشترك</th>
                      <th className="py-3 px-3 whitespace-nowrap">اسم الطالب</th>
                      <th className="py-3 px-3">الحصة / المجموعات</th>
                      <th className="py-3 px-3 whitespace-nowrap">نوع اليوم</th>
                      <th className="py-3 px-3 whitespace-nowrap">الموقع</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAttendance.map((rec) => {
                      const rowKey = `${rec.date}::${rec.studentId}`;
                      const isConfirming = confirmDeleteAttKey === rowKey;
                      const dMeta =
                        SCHEDULE_DAY_TYPE_META[
                          (rec.dayType === 'review' ||
                          rec.dayType === 'exam' ||
                          rec.dayType === 'attendance'
                            ? rec.dayType
                            : 'lesson') as ScheduleDayType
                        ];
                      const statusMeta = getAttendanceStatusMeta(rec.status, rec.minutesDelta);
                      return (
                        <tr key={rowKey} className="hover:bg-slate-50/90 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap tabular-nums">
                            {rec.date}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                            <div className="inline-flex items-center gap-1 font-bold">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {rec.time || '—'}
                            </div>
                            {rec.scheduledTime && (
                              <div className="text-[10px] text-slate-400">
                                الموعد: {rec.scheduledTime}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${statusMeta.badgeCls}`}
                            >
                              {statusMeta.labelAr}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-extrabold text-indigo-700 whitespace-nowrap">
                            {rec.studentId}
                          </td>
                          <td className="py-2.5 px-3 font-extrabold text-slate-900 whitespace-nowrap">
                            {rec.studentName}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-700">
                            <div>{rec.sessionTitle || 'حصة اليوم'}</div>
                            {rec.classroomId && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold">
                                {allClassrooms.find((c) => c.id === rec.classroomId)?.name || rec.classroomId}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${dMeta.badgeBg} ${dMeta.badgeText} ${dMeta.badgeBorder}`}
                            >
                              {dMeta.labelAr}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                            {rec.location && rec.location !== 'غير متاح' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                                <MapPin className="w-3 h-3 text-emerald-600" />
                                {rec.location}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            {isConfirming ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteAttendanceRow(rec.date, rec.studentId)
                                  }
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                                >
                                  تأكيد الحذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAttKey(null)}
                                  className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAttKey(rowKey)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                title="حذف سجل الحضور"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          SUB-TAB 4: CUSTOM / PRIVATE SCHEDULES (تخصيص جدول خاص لمشترك أو إخوة)
         ============================================================ */}
      {subTab === 'custom' && (
        <div className="space-y-5">
          {/* Top Overview + Create Button */}
          <div className="bg-white rounded-3xl p-5 border border-purple-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-purple-950 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-purple-600" />
                  <span>الجداول الخاصة المخصصة (لمشترك واحد أو إخوة خارج أوقات الفصل)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  أنشئ جدولاً خاصاً بأيام وأوقات مختلفة لمشترك أو مجموعة صغيرة (مثل الإخوة). بمجرد ربط المشترك هنا، يعتمد نظامه وتنبيهاته وحضوره هذا الجدول تلقائياً بدلاً من جدول الفصل العام لهذا البرنامج.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadRegistrantsForCustom}
                  disabled={isLoadingRegistrants}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRegistrants ? 'animate-spin' : ''}`} />
                  <span>تحديث قائمة المشتركين ({registrants.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!newCustomProgramId) setNewCustomProgramId(activeProgram.id);
                    setShowNewCustomForm((v) => !v);
                  }}
                  className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إنشاء جدول خاص جديد</span>
                </button>
              </div>
            </div>

            {showNewCustomForm && (
              <form
                onSubmit={handleCreateCustomPlan}
                className="p-4 rounded-2xl bg-purple-50/60 border border-purple-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-purple-950">
                    إعداد جدول خاص جديد لمشترك أو أكثر (مثلاً إخوة)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomForm(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 block">
                      اسم التخصيص / الخطة (اختياري — يُنشأ تلقائياً إذا تُرك فارغاً):
                    </label>
                    <input
                      type="text"
                      value={newCustomName}
                      onChange={(e) => setNewCustomName(e.target.value)}
                      placeholder="مثال: جدول الإخوة أحمد وخالد — الفترة المسائية"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 block">
                      البرنامج التدريبي:
                    </label>
                    <select
                      value={newCustomProgramId || activeProgram.id}
                      onChange={(e) => {
                        setNewCustomProgramId(e.target.value);
                        setNewCustomCloneClassroomId('');
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-extrabold"
                    >
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 block">
                      نسخ أيام وإعدادات من فصل جاهز (اختياري):
                    </label>
                    <select
                      value={newCustomCloneClassroomId}
                      onChange={(e) => setNewCustomCloneClassroomId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                    >
                      <option value="">بدء الجدول فارغاً (بدون نسخ)</option>
                      {allClassrooms
                        .filter(
                          (c) =>
                            (c.programId || defaultProgramId) ===
                            (newCustomProgramId || activeProgram.id)
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            نسخ تقويم وإعدادات: {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Multi-subscriber Picker inside Create Form */}
                <div className="p-3 rounded-2xl bg-white border border-purple-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-extrabold text-purple-950">
                      اختر المشترك أو المشتركين ({newCustomStudentIds.length} محدد):
                    </label>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                      <input
                        type="text"
                        value={newCustomRegSearch}
                        onChange={(e) => setNewCustomRegSearch(e.target.value)}
                        placeholder="بحث بالاسم أو رقم ID..."
                        className="w-full pr-8 pl-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>

                  {isLoadingRegistrants ? (
                    <div className="py-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                      <span>جاري تحميل قائمة المشتركين من الشيت...</span>
                    </div>
                  ) : registrants.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-400">
                      لم يتم العثور على مشتركين في ورقة ID registrants بعد (يمكنك إضافة الرقم لاحقاً بعد الإنشاء).
                    </div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-1">
                      {registrants
                        .filter((r) => {
                          const q = newCustomRegSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            r.name.toLowerCase().includes(q) ||
                            normalizeDigits(r.id).includes(normalizeDigits(q)) ||
                            (r.programId || '').toLowerCase().includes(q)
                          );
                        })
                        .map((reg) => {
                          const cid = normalizeDigits(reg.id);
                          const checked = newCustomStudentIds.includes(cid);
                          const conn = getRegistrantCohortConnection(reg);
                          const otherCustomPlan = customSchedules.find(
                            (op) => op.enabled !== false && op.studentIds.includes(cid)
                          );
                          return (
                            <label
                              key={cid}
                              className={`flex items-start gap-2 p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-purple-50 border-purple-400 text-purple-950 font-extrabold'
                                  : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setNewCustomStudentIds((prev) =>
                                    prev.includes(cid)
                                      ? prev.filter((x) => x !== cid)
                                      : [...prev, cid]
                                  );
                                }}
                                className="w-4 h-4 accent-purple-700 rounded shrink-0 mt-0.5"
                              />
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="truncate font-bold">{reg.name}</div>
                                <div className="text-[10px] font-mono text-slate-500 truncate">
                                  ID: {cid}
                                </div>
                                <div
                                  className={`text-[10px] font-bold truncate ${
                                    conn.isDetached ? 'text-purple-700' : 'text-amber-700'
                                  }`}
                                >
                                  {conn.isDetached
                                    ? `${conn.programName} · جدول خاص فقط`
                                    : `متصل سابقاً: ${conn.programName} · ${conn.classroomName}`}
                                </div>
                                {otherCustomPlan && (
                                  <div className="text-[10px] text-indigo-700 font-bold truncate">
                                    في خطة خاصة: {otherCustomPlan.name}
                                  </div>
                                )}
                              </div>
                            </label>
                          );
                        })}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCustomForm(false)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إنشاء وحفظ الخطة</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Plans Selector + Active Plan Editor */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Sidebar: Custom Plans List */}
            <div className="lg:col-span-4 bg-white rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  الخطط الخاصة ({filteredCustomPlans.length})
                </h4>
                <select
                  value={customFilterProgId}
                  onChange={(e) => setCustomFilterProgId(e.target.value)}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-bold"
                >
                  <option value="ALL">كل البرامج</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {filteredCustomPlans.length === 0 ? (
                <div className="py-8 px-3 text-center text-xs text-slate-400 font-bold bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  لا توجد جداول خاصة بعد. اضغط «إنشاء جدول خاص جديد» بالأعلى لبدء تخصيص جدول لمشترك أو إخوة.
                </div>
              ) : (
                <div className="space-y-2 max-h-[600px] overflow-y-auto pr-0.5">
                  {filteredCustomPlans.map((plan) => {
                    const isSel = activeCustomPlan?.id === plan.id;
                    const pProg = programs.find((p) => p.id === plan.programId);
                    const pColor = PROGRAM_COLOR_META[pProg?.color || 'emerald'];
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomPlanId(plan.id);
                          setConfirmDeleteCustomPlanId(null);
                          setConfirmDeleteAllCustomDays(false);
                          setCustomDaysUndoSnapshot(null);
                        }}
                        className={`w-full text-right p-3.5 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                          isSel
                            ? 'bg-purple-50 border-purple-500 ring-2 ring-purple-200 shadow-xs'
                            : 'bg-slate-50/70 border-slate-200 hover:border-purple-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug">
                            {plan.name}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0 ${
                              plan.enabled !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {plan.enabled !== false ? 'مفعّل' : 'متوقف'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span
                            className={`px-2 py-0.5 rounded-md border font-extrabold ${pColor.pillBg} ${pColor.pillText} ${pColor.pillBorder}`}
                          >
                            {pProg?.name || plan.programId}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-bold text-slate-700">
                            {plan.days.length} يوم
                          </span>
                          {plan.settings.defaultStartTime && (
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono font-bold text-indigo-700">
                              {plan.settings.defaultStartTime}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {plan.studentIds.length === 0 ? (
                            <span className="text-[10px] text-rose-600 font-bold">
                              ⚠ لم يتم ربط مشتركين بعد
                            </span>
                          ) : (
                            plan.studentIds.map((sid) => {
                              const r = registrantsByIdMap.get(sid);
                              const nm = r?.name || plan.studentNames?.[sid] || `ID: ${sid}`;
                              return (
                                <span
                                  key={sid}
                                  className="px-2 py-0.5 rounded-md bg-purple-100/80 text-purple-900 text-[10px] font-bold"
                                >
                                  {nm} ({sid})
                                </span>
                              );
                            })
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Main Editor Panel for Active Custom Plan */}
            <div className="lg:col-span-8 space-y-5">
              {!activeCustomPlan ? (
                <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center text-xs text-slate-400 font-bold">
                  اختر جدولاً خاصاً من القائمة الجانبية أو أنشئ جدولاً جديداً لتعديله هنا.
                </div>
              ) : (
                <>
                  {/* 1. Plan Header, Program, Status, Subscribers Picker */}
                  <div className="bg-white rounded-3xl p-5 border border-purple-200 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-1 rounded-xl bg-purple-100 text-purple-900 text-xs font-extrabold">
                          تخصيص نشط
                        </span>
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                          {activeCustomPlan.name}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-extrabold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeCustomPlan.enabled !== false}
                            onChange={(e) =>
                              handleUpdateCustomPlan(activeCustomPlan.id, {
                                enabled: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-purple-700 rounded"
                          />
                          <span>تفعيل الجدول الخاص</span>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            onOpenStudentPreview(
                              activeCustomPlan.programId,
                              undefined,
                              activeCustomPlan.id
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>معاينة الجدول الخاص</span>
                        </button>

                        {confirmDeleteCustomPlanId === activeCustomPlan.id ? (
                          <div className="flex items-center gap-1 bg-rose-100 px-2.5 py-1 rounded-xl border border-rose-300">
                            <span className="text-[11px] font-extrabold text-rose-900">
                              حذف الخطة؟
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomPlan(activeCustomPlan.id)}
                              className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCustomPlanId(null)}
                              className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[10px] font-bold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCustomPlanId(activeCustomPlan.id)}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف الخطة</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Metadata & Program */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 block">
                          اسم الخطة (يظهر في لوحة الإدارة والتقرير):
                        </label>
                        <input
                          type="text"
                          value={activeCustomPlan.name}
                          onChange={(e) =>
                            handleUpdateCustomPlan(activeCustomPlan.id, {
                              name: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-extrabold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 block">
                          البرنامج التدريبي المرتبط:
                        </label>
                        <select
                          value={activeCustomPlan.programId}
                          onChange={(e) =>
                            handleUpdateCustomPlan(activeCustomPlan.id, {
                              programId: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-extrabold"
                        >
                          {programs.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 block">
                          عنوان الجدول الظاهر للمشترك:
                        </label>
                        <input
                          type="text"
                          value={activeCustomPlan.settings.courseTitle || ''}
                          onChange={(e) =>
                            handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                              courseTitle: e.target.value,
                            })
                          }
                          placeholder={activeCustomPlan.name}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                        />
                      </div>
                    </div>

                    {/* Subscribers Assignment Box */}
                    <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5">
                            <Users className="w-4 h-4 text-purple-700" />
                            <span>
                              المشتركون المشمولون في هذا الجدول الخاص ({activeCustomPlan.studentIds.length})
                            </span>
                          </div>
                          <div className="text-[11px] text-purple-900/80">
                            أي مشترك محدد هنا ينتقل تلقائياً لهذا الجدول الخاص (حتى لو كان في برنامج/فصل سابق). يمكنك أيضاً فصله نهائياً عن فصله السابق بالزر المرفق، ولا تنسَ «حفظ ومزامنة إلى الشيت».
                          </div>
                        </div>

                        {activeCustomPlan.studentIds.some((sid) => {
                          const r = registrantsByIdMap.get(normalizeDigits(sid));
                          return r && !isCustomOnlyClassroomValue(r.classroomId);
                        }) && (
                          <button
                            type="button"
                            disabled={isDetachingAllInPlan}
                            onClick={() => handleDetachAllStudentsInPlan(activeCustomPlan)}
                            className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {isDetachingAllInPlan ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Unlink className="w-3.5 h-3.5" />
                            )}
                            <span>إلغاء ربط المحددين بالفصول السابقة</span>
                          </button>
                        )}
                      </div>

                      {/* Selected Subscriber Chips */}
                      {activeCustomPlan.studentIds.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {activeCustomPlan.studentIds.map((sid) => {
                            const reg = registrantsByIdMap.get(sid);
                            const displayName =
                              reg?.name || activeCustomPlan.studentNames?.[sid] || `مشترك`;
                            const conn = getRegistrantCohortConnection(reg);
                            const isBusyDetach = detachingStudentId === sid;
                            return (
                              <div
                                key={sid}
                                className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-purple-300 text-xs font-extrabold text-purple-950 shadow-2xs"
                              >
                                <span>{displayName}</span>
                                <span className="text-[10px] font-mono text-purple-600">
                                  ({sid})
                                </span>
                                {conn.known && (
                                  <span
                                    className={`text-[10px] font-bold ${
                                      conn.isDetached ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {conn.isDetached
                                      ? `· مفصول (جدول خاص فقط)`
                                      : `· مرتبط بـ: ${conn.programName} / ${conn.classroomName}`}
                                  </span>
                                )}
                                {conn.known && !conn.isDetached && (
                                  <button
                                    type="button"
                                    disabled={isBusyDetach}
                                    onClick={() =>
                                      handleDetachStudentFromCohort(sid, activeCustomPlan.programId)
                                    }
                                    className="px-2 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    title="فصل المشترك عن فصله السابق وتحويل ملفه إلى جدول خاص فقط في Google Sheets"
                                  >
                                    {isBusyDetach ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Unlink className="w-3 h-3" />
                                    )}
                                    <span>فصل عن الفصل السابق</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIds = activeCustomPlan.studentIds.filter(
                                      (x) => x !== sid
                                    );
                                    const nextNames = { ...(activeCustomPlan.studentNames || {}) };
                                    delete nextNames[sid];
                                    handleUpdateCustomPlan(activeCustomPlan.id, {
                                      studentIds: nextIds,
                                      studentNames: nextNames,
                                    });
                                  }}
                                  className="p-0.5 rounded-full hover:bg-rose-100 text-rose-600 cursor-pointer"
                                  title="إزالة المشترك من الجدول الخاص"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Search & Pick from ID registrants + Manual ID entry */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-7 relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                          <input
                            type="text"
                            value={customRegSearch}
                            onChange={(e) => setCustomRegSearch(e.target.value)}
                            placeholder="ابحث عن مشترك بالاسم أو رقم ID لإضافته أو إزالته..."
                            className="w-full pr-8 pl-3 py-2 rounded-xl border border-purple-200 bg-white text-xs"
                          />
                        </div>
                        <div className="sm:col-span-5 flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={manualCustomStudentId}
                            onChange={(e) => setManualCustomStudentId(e.target.value)}
                            placeholder="أو أضف رقم ID يدوياً..."
                            className="flex-1 px-3 py-2 rounded-xl border border-purple-200 bg-white text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddManualStudentIdToCustomPlan(activeCustomPlan)}
                            className="px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold cursor-pointer shrink-0"
                          >
                            إضافة ID
                          </button>
                        </div>
                      </div>

                      {registrants.length > 0 && (
                        <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-1 bg-white/80 rounded-xl border border-purple-100">
                          {registrants
                            .filter((r) => {
                              const q = customRegSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                r.name.toLowerCase().includes(q) ||
                                normalizeDigits(r.id).includes(normalizeDigits(q)) ||
                                (r.programId || '').toLowerCase().includes(q)
                              );
                            })
                            .map((reg) => {
                              const cid = normalizeDigits(reg.id);
                              const isInPlan = activeCustomPlan.studentIds.includes(cid);
                              const conn = getRegistrantCohortConnection(reg);
                              const otherPlan = customSchedules.find(
                                (op) =>
                                  op.id !== activeCustomPlan.id &&
                                  op.enabled !== false &&
                                  op.studentIds.includes(cid)
                              );
                              return (
                                <label
                                  key={cid}
                                  className={`flex items-start gap-2 p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                                    isInPlan
                                      ? 'bg-purple-100/80 border-purple-400 text-purple-950 font-extrabold'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isInPlan}
                                    onChange={() =>
                                      handleToggleStudentInCustomPlan(activeCustomPlan, reg)
                                    }
                                    className="w-4 h-4 accent-purple-700 rounded shrink-0 mt-0.5"
                                  />
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="truncate font-bold">{reg.name}</div>
                                    <div className="text-[10px] font-mono text-slate-500 truncate">
                                      ID: {cid}
                                    </div>
                                    <div
                                      className={`text-[10px] font-bold truncate ${
                                        conn.isDetached ? 'text-emerald-700' : 'text-amber-700'
                                      }`}
                                    >
                                      {conn.isDetached
                                        ? `${conn.programName} · جدول خاص فقط`
                                        : `متصل سابقاً: ${conn.programName} · ${conn.classroomName}`}
                                    </div>
                                    {otherPlan && (
                                      <div className="text-[10px] text-indigo-700 font-bold truncate">
                                        في خطة أخرى: {otherPlan.name}
                                      </div>
                                    )}
                                  </div>
                                </label>
                              );
                            })}
                        </div>
                      )}
                    </div>

                    {/* Timing, Reminders, Lock & Clone Helper */}
                    <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-emerald-700" />
                          <span>أوقات الحصص والتذكير التلقائي والحضور للجدول الخاص</span>
                        </div>

                        {/* Quick Clone from Classroom */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={customCloneSourceClassroomId}
                            onChange={(e) => setCustomCloneSourceClassroomId(e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white text-[11px] font-bold"
                          >
                            <option value="">نسخ جدول فصل جاهز إلى هذه الخطة...</option>
                            {activeCustomPlanClassrooms.map((c) => (
                              <option key={c.id} value={c.id}>
                                فصل: {c.name}
                              </option>
                            ))}
                          </select>
                          {customCloneSourceClassroomId && (
                            <button
                              type="button"
                              onClick={() => {
                                handleCloneClassroomIntoCustomPlan(
                                  activeCustomPlan,
                                  customCloneSourceClassroomId
                                );
                                setCustomCloneSourceClassroomId('');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>استيراد الأيام</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700">وقت البداية:</label>
                          <input
                            type="time"
                            dir="ltr"
                            value={activeCustomPlan.settings.defaultStartTime || ''}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                defaultStartTime: normalizeHHmm(e.target.value),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700">المدة (دقيقة):</label>
                          <input
                            type="number"
                            min={5}
                            max={480}
                            value={activeCustomPlan.settings.durationMinutes ?? 60}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                durationMinutes: Math.max(5, Number(e.target.value) || 60),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700">سماح التأخير (د):</label>
                          <input
                            type="number"
                            min={0}
                            max={120}
                            value={activeCustomPlan.settings.graceMinutes ?? 10}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                graceMinutes: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700">تذكير قبل (د):</label>
                          <input
                            type="number"
                            min={0}
                            max={240}
                            value={activeCustomPlan.settings.reminderMinutesBefore ?? 15}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                reminderMinutesBefore: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700">مهلة الغياب (د):</label>
                          <input
                            type="number"
                            min={0}
                            max={360}
                            value={activeCustomPlan.settings.absenceGraceMinutes ?? 30}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                absenceGraceMinutes: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700">المنطقة الزمنية:</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={activeCustomPlan.settings.timezone || ''}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                timezone: e.target.value,
                              })
                            }
                            placeholder="Asia/Bangkok"
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-bold text-slate-800">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeCustomPlan.settings.lockFutureDays !== false}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                lockFutureDays: e.target.checked,
                              })
                            }
                            className="w-4 h-4 rounded accent-amber-600"
                          />
                          <span>قفل الدروس المستقبلية</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(activeCustomPlan.settings.autoSendReminders)}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                autoSendReminders: e.target.checked,
                              })
                            }
                            className="w-4 h-4 rounded accent-emerald-600"
                          />
                          <span>تذكير تيليغرام تلقائي قبل الحصة</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(activeCustomPlan.settings.autoMarkAbsent)}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                autoMarkAbsent: e.target.checked,
                              })
                            }
                            className="w-4 h-4 rounded accent-emerald-600"
                          />
                          <span>تسجيل الغياب التلقائي</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* 2. Calendar Generator for Active Custom Plan */}
                  <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4">
                    <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-purple-600" />
                      <span>مولّد الأيام التلقائي للجدول الخاص «{activeCustomPlan.name}»</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-3 items-end">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600">1. تاريخ البداية</label>
                        <input
                          type="date"
                          value={
                            activeCustomPlan.settings.programStartDate ||
                            activeCustomPlanDays[0]?.date ||
                            todayISO
                          }
                          onChange={(e) =>
                            handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                              programStartDate: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600">2. تاريخ النهاية</label>
                        <input
                          type="date"
                          value={
                            activeCustomPlan.settings.programEndDate ||
                            (activeCustomPlanDays.length > 0
                              ? activeCustomPlanDays[activeCustomPlanDays.length - 1].date
                              : defaultTwoWeeksEndISO)
                          }
                          onChange={(e) =>
                            handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                              programEndDate: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                          <Archive className="w-3.5 h-3.5 shrink-0" />
                          <span>3. تاريخ إنهاء الخطة</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="date"
                            value={activeCustomPlan.settings.archiveDate || ''}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                archiveDate: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-rose-50/40 text-xs font-mono font-bold text-rose-950"
                          />
                          {activeCustomPlan.settings.archiveDate && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                  archiveDate: '',
                                })
                              }
                              className="p-2 rounded-xl border border-rose-200 bg-white text-rose-600 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600">نوع الأيام</label>
                        <select
                          value={activeCustomPlan.settings.genDayType || 'lesson'}
                          onChange={(e) =>
                            handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                              genDayType: e.target.value as ScheduleDayType,
                            })
                          }
                          className={`w-full px-3 py-2 rounded-xl border text-xs font-extrabold ${
                            SCHEDULE_DAY_TYPE_META[activeCustomPlan.settings.genDayType || 'lesson']
                              .selectCls
                          }`}
                        >
                          <option value="lesson">درس عادي</option>
                          <option value="review">مراجعة</option>
                          <option value="exam">امتحان</option>
                          <option value="attendance">حصة حضور</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 block whitespace-nowrap">
                          مجموعات/يوم
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={2}
                          value={activeCustomPlan.settings.genGroupsPerDay ?? ''}
                          onChange={(e) => {
                            const ascii = e.target.value
                              .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                              .replace(/\D/g, '')
                              .slice(0, 2);
                            handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                              genGroupsPerDay: ascii,
                            });
                          }}
                          placeholder="0"
                          className="w-16 px-2 py-2 rounded-xl border border-slate-300 text-xs font-mono font-extrabold text-center bg-purple-50/40"
                        />
                      </div>
                    </div>

                    {(activeCustomPlan.settings.genDayType || 'lesson') === 'attendance' && (
                      <div className="p-3 rounded-2xl bg-purple-50/70 border border-purple-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                defaultAttendanceMode: 'live',
                              })
                            }
                            className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                              (activeCustomPlan.settings.defaultAttendanceMode || 'live') === 'live'
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white text-purple-900 border-purple-200'
                            }`}
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span>بث مباشر</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                defaultAttendanceMode: 'in_person',
                              })
                            }
                            className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                              activeCustomPlan.settings.defaultAttendanceMode === 'in_person'
                                ? 'bg-purple-700 text-white border-purple-700'
                                : 'bg-white text-purple-900 border-purple-200'
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            <span>حضوري</span>
                          </button>
                        </div>
                        {(activeCustomPlan.settings.defaultAttendanceMode || 'live') === 'live' ? (
                          <input
                            type="url"
                            dir="ltr"
                            value={activeCustomPlan.settings.defaultLiveUrl || ''}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                defaultLiveUrl: e.target.value,
                              })
                            }
                            placeholder="رابط البث المباشر الخاص (Zoom / Google Meet)..."
                            className="sm:col-span-2 w-full px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-mono"
                          />
                        ) : (
                          <input
                            type="text"
                            value={activeCustomPlan.settings.defaultClassroomLocation || ''}
                            onChange={(e) =>
                              handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                defaultClassroomLocation: e.target.value,
                              })
                            }
                            placeholder="مكان الحصة الحضورية..."
                            className="sm:col-span-2 w-full px-3 py-1.5 rounded-xl border border-purple-200 bg-white text-xs font-bold"
                          />
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-600 block">
                        أيام الدراسة الخاصة في الأسبوع:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAY_BUTTONS.map((w) => {
                          const cWeekdays = activeCustomPlan.settings.genWeekdays ?? [0, 1, 2, 3, 4];
                          const active = cWeekdays.includes(w.day);
                          return (
                            <button
                              key={w.day}
                              type="button"
                              onClick={() => {
                                const exists = cWeekdays.includes(w.day);
                                const nextW = exists
                                  ? cWeekdays.filter((x) => x !== w.day)
                                  : [...cWeekdays, w.day];
                                handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                                  genWeekdays: nextW,
                                });
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                                active
                                  ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {w.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                            genMode: 'replace',
                          })
                        }
                        className={`p-2.5 rounded-xl border text-right text-xs font-extrabold cursor-pointer ${
                          (activeCustomPlan.settings.genMode || 'replace') === 'replace'
                            ? 'bg-purple-700 text-white border-purple-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        استبدال وإعادة توليد أيام الخطة
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateCustomPlanSettings(activeCustomPlan.id, {
                            genMode: 'append',
                          })
                        }
                        className={`p-2.5 rounded-xl border text-right text-xs font-extrabold cursor-pointer ${
                          activeCustomPlan.settings.genMode === 'append'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        إضافة الأيام الجديدة فقط دون حذف السابق
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleGenerateCustomDays}
                          className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>
                            {(activeCustomPlan.settings.genMode || 'replace') === 'replace'
                              ? 'توليد أيام الجدول الخاص'
                              : 'إضافة التواريخ الجديدة'}
                          </span>
                        </button>
                        {activeCustomPlanDays.length > 0 && activeCustomPlanGroups.length > 0 && (
                          <button
                            type="button"
                            onClick={handleRedistributeCustomGroups}
                            className="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Shuffle className="w-4 h-4" />
                            <span>إعادة توزيع المجموعات</span>
                          </button>
                        )}
                        {customDaysUndoSnapshot && (
                          <button
                            type="button"
                            onClick={handleUndoCustomDays}
                            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Undo2 className="w-4 h-4" />
                            <span>تراجع</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          value={customSingleDayDate}
                          onChange={(e) => setCustomSingleDayDate(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                        />
                        <button
                          type="button"
                          onClick={handleAddSingleCustomDay}
                          className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ إضافة يوم مفرد</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 3. Custom Plan Days List */}
                  <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        أيام الجدول الخاص «{activeCustomPlan.name}» ({activeCustomPlanDays.length})
                      </h4>
                      {activeCustomPlanDays.length > 0 && (
                        <div>
                          {confirmDeleteAllCustomDays ? (
                            <div className="flex items-center gap-1.5 bg-rose-100 px-3 py-1.5 rounded-xl border border-rose-300">
                              <span className="text-[11px] font-extrabold text-rose-900">
                                تأكيد حذف ({activeCustomPlanDays.length} يوم)؟
                              </span>
                              <button
                                type="button"
                                onClick={handleDeleteAllCustomDays}
                                className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                              >
                                نعم، احذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAllCustomDays(false)}
                                className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[10px] font-bold cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAllCustomDays(true)}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف الكل</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {activeCustomPlanDays.length === 0 ? (
                      <div className="text-center py-10 text-xs text-slate-400 font-bold bg-slate-50 rounded-2xl border border-slate-200">
                        لا توجد أيام في هذا الجدول الخاص بعد. استخدم المولّد بالأعلى أو انسخ من فصل جاهز أو أضف يوماً مفرداً.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeCustomPlanDays.map((day) => {
                          const dateInfo = formatScheduleDateLabel(day.date, 'ar');
                          const isToday = day.date === todayISO;
                          const typeMeta = SCHEDULE_DAY_TYPE_META[day.dayType];
                          const dayGroupIds = day.groupIds?.length
                            ? day.groupIds
                            : day.groupId
                            ? [day.groupId]
                            : [];
                          const dayGroups = dayGroupIds
                            .map((gid) => activeCustomPlanGroups.find((g) => g.id === gid))
                            .filter((g): g is CourseGroup => Boolean(g));

                          return (
                            <div
                              key={day.id}
                              className={`p-4 rounded-2xl border-2 space-y-3 transition-all ${typeMeta.cardBg} ${typeMeta.cardBorder} ${
                                isToday ? 'ring-2 ring-emerald-500 ring-offset-1' : ''
                              }`}
                            >
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
                                <div className="lg:col-span-3 flex flex-wrap items-center gap-2">
                                  <div className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 shadow-2xs space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-extrabold text-purple-700">
                                        {dateInfo.weekday}
                                      </span>
                                      {isToday && (
                                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[9px] font-extrabold">
                                          اليوم
                                        </span>
                                      )}
                                    </div>
                                    <input
                                      type="date"
                                      value={day.date}
                                      onChange={(e) =>
                                        handleChangeCustomDayDate(day.id, e.target.value)
                                      }
                                      className="text-xs font-mono font-bold text-slate-900 bg-slate-50 px-1.5 py-0.5 rounded-lg border border-slate-200 cursor-pointer"
                                    />
                                  </div>
                                </div>

                                <div className="lg:col-span-2">
                                  <select
                                    value={day.dayType}
                                    onChange={(e) => {
                                      const nextType = e.target.value as ScheduleDayType;
                                      handleUpdateCustomDay(day.id, {
                                        dayType: nextType,
                                        ...(nextType === 'attendance' && !day.attendanceMode
                                          ? {
                                              attendanceMode:
                                                activeCustomPlan.settings.defaultAttendanceMode ||
                                                'live',
                                              liveUrl:
                                                day.liveUrl ??
                                                activeCustomPlan.settings.defaultLiveUrl,
                                              classroomLocation:
                                                day.classroomLocation ??
                                                activeCustomPlan.settings.defaultClassroomLocation,
                                            }
                                          : {}),
                                      });
                                    }}
                                    className={`w-full px-2.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${typeMeta.selectCls}`}
                                  >
                                    <option value="lesson">درس عادي</option>
                                    <option value="review">مراجعة</option>
                                    <option value="exam">امتحان</option>
                                    <option value="attendance">حصة حضور</option>
                                  </select>
                                </div>

                                <div className="lg:col-span-5 space-y-2">
                                  {dayGroups.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {dayGroups.map((grp) => (
                                        <span
                                          key={grp.id}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-slate-900 shadow-2xs"
                                        >
                                          <span>{grp.name}</span>
                                          <span className="text-[10px] text-slate-500 font-semibold">
                                            ({grp.lessons.length})
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRemoveGroupFromCustomDay(day.id, grp.id)
                                            }
                                            className="p-0.5 rounded-full hover:bg-rose-100 text-rose-600 cursor-pointer"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  <select
                                    value=""
                                    onChange={(e) => {
                                      const gid = e.target.value;
                                      if (gid) handleAddGroupToCustomDay(day.id, gid);
                                    }}
                                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-extrabold text-slate-700 cursor-pointer"
                                  >
                                    <option value="">
                                      {dayGroups.length === 0
                                        ? '+ إضافة مجموعة لهذا اليوم...'
                                        : '+ إضافة مجموعة إضافية...'}
                                    </option>
                                    {activeCustomPlanGroups.map((grp) => {
                                      const alreadyOnThisDay = dayGroupIds.includes(grp.id);
                                      const usedCount = customGroupDayUsageCount.get(grp.id) || 0;
                                      const usedElsewhere = !alreadyOnThisDay && usedCount > 0;
                                      return (
                                        <option
                                          key={grp.id}
                                          value={grp.id}
                                          disabled={alreadyOnThisDay}
                                        >
                                          {alreadyOnThisDay
                                            ? `✓ ${grp.name} (مختارة)`
                                            : usedElsewhere
                                            ? `● ${grp.name} (${grp.lessons.length} دروس) — مستخدمة`
                                            : `${grp.name} (${grp.lessons.length} دروس)`}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>

                                <div className="lg:col-span-2 flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateCustomDay(day.id, {
                                        groupIds: [],
                                        groupId: '',
                                        customTitle: '',
                                        notes: '',
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eraser className="w-3.5 h-3.5" />
                                    <span>تفريغ</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomDay(day.id)}
                                    className="p-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <input
                                  type="text"
                                  value={day.customTitle || ''}
                                  onChange={(e) =>
                                    handleUpdateCustomDay(day.id, { customTitle: e.target.value })
                                  }
                                  placeholder="عنوان مخصص لليوم (اختياري)..."
                                  className="sm:col-span-4 w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                                />
                                <div className="sm:col-span-2 flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1">
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <input
                                    type="time"
                                    dir="ltr"
                                    value={day.startTime || ''}
                                    onChange={(e) =>
                                      handleUpdateCustomDay(day.id, {
                                        startTime: normalizeHHmm(e.target.value) || undefined,
                                      })
                                    }
                                    className="w-full text-[11px] font-mono font-bold text-slate-800 bg-transparent focus:outline-none"
                                  />
                                </div>
                                <div className="sm:col-span-2 flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1">
                                  <input
                                    type="number"
                                    min={5}
                                    max={480}
                                    value={day.durationMinutes ?? ''}
                                    onChange={(e) => {
                                      const v = Number(e.target.value);
                                      handleUpdateCustomDay(day.id, {
                                        durationMinutes: v > 0 ? v : undefined,
                                      });
                                    }}
                                    placeholder={`${activeCustomPlan.settings.durationMinutes || 60} د`}
                                    className="w-full text-[11px] font-mono font-bold text-slate-800 bg-transparent focus:outline-none"
                                  />
                                  <span className="text-[10px] text-slate-400 font-bold shrink-0">د</span>
                                </div>
                                <input
                                  type="text"
                                  value={day.notes || ''}
                                  onChange={(e) =>
                                    handleUpdateCustomDay(day.id, { notes: e.target.value })
                                  }
                                  placeholder="ملاحظات خاصة لهذا اليوم (اختياري)..."
                                  className="sm:col-span-4 w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                                />
                              </div>

                              {day.dayType === 'attendance' && (
                                <div className="p-2.5 rounded-xl bg-white/90 border border-purple-200 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateCustomDay(day.id, { attendanceMode: 'live' })
                                      }
                                      className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                                        (day.attendanceMode || 'live') === 'live'
                                          ? 'bg-purple-700 text-white border-purple-700'
                                          : 'bg-slate-50 text-purple-900 border-purple-200'
                                      }`}
                                    >
                                      <Video className="w-3.5 h-3.5" />
                                      <span>بث مباشر</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateCustomDay(day.id, {
                                          attendanceMode: 'in_person',
                                        })
                                      }
                                      className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold border flex items-center justify-center gap-1 cursor-pointer ${
                                        day.attendanceMode === 'in_person'
                                          ? 'bg-purple-700 text-white border-purple-700'
                                          : 'bg-slate-50 text-purple-900 border-purple-200'
                                      }`}
                                    >
                                      <Building2 className="w-3.5 h-3.5" />
                                      <span>حضوري</span>
                                    </button>
                                  </div>
                                  {(day.attendanceMode || 'live') === 'live' ? (
                                    <input
                                      type="url"
                                      dir="ltr"
                                      value={day.liveUrl || ''}
                                      onChange={(e) =>
                                        handleUpdateCustomDay(day.id, { liveUrl: e.target.value })
                                      }
                                      placeholder="رابط البث المباشر الخاص للحصة..."
                                      className="sm:col-span-2 w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white text-xs font-mono"
                                    />
                                  ) : (
                                    <input
                                      type="text"
                                      value={day.classroomLocation || ''}
                                      onChange={(e) =>
                                        handleUpdateCustomDay(day.id, {
                                          classroomLocation: e.target.value,
                                        })
                                      }
                                      placeholder="مكان الحصة الحضورية..."
                                      className="sm:col-span-2 w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white text-xs font-bold"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SUB-TAB 5: MASTER ADMINISTRATIVE CALENDAR (التقويم الإداري الشامل)
         ============================================================ */}
      {subTab === 'calendar' && (() => {
        const calMonthTitle = `${ADMIN_CAL_ARABIC_MONTHS[adminCalMonth.month]} ${adminCalMonth.year}`;
        const firstDayDate = new Date(adminCalMonth.year, adminCalMonth.month, 1, 12, 0, 0);
        const daysInMonth = new Date(adminCalMonth.year, adminCalMonth.month + 1, 0, 12, 0, 0).getDate();
        // Saturday-first grid offset: Sat(6)->0, Sun(0)->1, Mon(1)->2 ... Fri(5)->6
        const leadingEmptyCells = (firstDayDate.getDay() + 1) % 7;
        const monthPrefix = `${adminCalMonth.year}-${String(adminCalMonth.month + 1).padStart(2, '0')}-`;

        const analyzeDayEvents = (events: MasterCalendarEvent[]) => {
          const timed = events.filter((e) => e.startMin !== null && e.endMin !== null);
          let hasOverlap = false;
          const overlappingIds = new Set<string>();
          for (let a = 0; a < timed.length; a++) {
            for (let b = a + 1; b < timed.length; b++) {
              const evA = timed[a];
              const evB = timed[b];
              if (
                evA.startMin! < evB.endMin! &&
                evB.startMin! < evA.endMin!
              ) {
                hasOverlap = true;
                overlappingIds.add(evA.uid);
                overlappingIds.add(evB.uid);
              }
            }
          }
          const isBusy = events.length >= 3 || hasOverlap;
          return { hasOverlap, overlappingIds, isBusy };
        };

        let monthTotalSessions = 0;
        let monthCustomSessions = 0;
        let monthEmptyDays = 0;
        let monthBusyDays = 0;

        const dayCells: {
          dayNum: number;
          dateISO: string;
          events: MasterCalendarEvent[];
          hasOverlap: boolean;
          isBusy: boolean;
        }[] = [];

        for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
          const dateISO = `${monthPrefix}${String(dayNum).padStart(2, '0')}`;
          const events = masterCalendarEventsByDate.get(dateISO) || [];
          const { hasOverlap, isBusy } = analyzeDayEvents(events);
          monthTotalSessions += events.length;
          monthCustomSessions += events.filter((e) => e.sourceType === 'custom').length;
          if (events.length === 0) monthEmptyDays++;
          if (isBusy) monthBusyDays++;
          dayCells.push({ dayNum, dateISO, events, hasOverlap, isBusy });
        }

        const selectedDayEvents = masterCalendarEventsByDate.get(adminCalSelectedDate) || [];
        const selectedDayAnalysis = analyzeDayEvents(selectedDayEvents);
        const selectedDateMeta = formatScheduleDateLabel(adminCalSelectedDate, 'ar');

        const shiftAdminCalMonth = (delta: number) => {
          const dt = new Date(adminCalMonth.year, adminCalMonth.month + delta, 1, 12, 0, 0);
          setAdminCalMonth({ year: dt.getFullYear(), month: dt.getMonth() });
        };

        return (
          <div className="space-y-4">
            {/* Top Toolbar & Filters */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <CalendarDays className="w-5 h-5 text-sky-600" />
                    <span>التقويم الإداري الشامل لجميع البرامج والفصول والجداول الخاصة</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    اعرف فوراً الأيام الخالية والمزدحمة وتداخل الأوقات عبر المنصة بالكامل قبل تحديد مواعيد جديدة.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => shiftAdminCalMonth(-1)}
                    className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    title="الشهر السابق"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-extrabold min-w-[140px] text-center">
                    {calMonthTitle}
                  </div>
                  <button
                    type="button"
                    onClick={() => shiftAdminCalMonth(1)}
                    className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    title="الشهر التالي"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m] = todayISO.split('-').map(Number);
                      if (y && m) setAdminCalMonth({ year: y, month: m - 1 });
                      setAdminCalSelectedDate(todayISO);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    اليوم
                  </button>
                </div>
              </div>

              {/* Filters + Color Legend */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1">
                      {(
                        [
                          { key: 'all', label: 'الكل' },
                          { key: 'cohort', label: 'الفصول العامة' },
                          { key: 'custom', label: 'الجداول الخاصة' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setAdminCalSourceFilter(opt.key)}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                            adminCalSourceFilter === opt.key
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={adminCalProgramFilter}
                      onChange={(e) => setAdminCalProgramFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-800"
                    >
                      <option value="ALL">جميع البرامج ({programs.length})</option>
                      {programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer px-2">
                      <input
                        type="checkbox"
                        checked={adminCalIncludeDisabledCustom}
                        onChange={(e) => setAdminCalIncludeDisabledCustom(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-purple-600"
                      />
                      <span>إظهار الجداول الخاصة المتوقفة</span>
                    </label>
                  </div>

                  {/* Program Color Legend */}
                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
                    {programs.map((p) => {
                      const col = PROGRAM_COLOR_META[p.color || 'emerald'];
                      return (
                        <span key={p.id} className="inline-flex items-center gap-1.5">
                          <span className={`w-2.5 h-2.5 rounded-xs ${col.dotBg}`} />
                          <span>{p.name}</span>
                        </span>
                      );
                    })}
                    <span className="inline-flex items-center gap-1.5 text-purple-800">
                      <span className="w-2.5 h-2.5 rounded-xs bg-purple-600" />
                      <span>جدول خاص</span>
                    </span>
                  </div>
                </div>

                {/* Broadcast & Session Type Filter Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-extrabold text-slate-500 ml-1">تصفية بالنوع والبث:</span>
                  {(
                    [
                      { key: 'all', label: 'كل الأنواع', activeCls: 'bg-slate-900 text-white border-slate-900', idleCls: 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100' },
                      { key: 'live', label: '📡 بث مباشر', activeCls: 'bg-cyan-700 text-white border-cyan-700', idleCls: 'bg-cyan-50/70 text-cyan-900 border-cyan-200 hover:bg-cyan-100' },
                      { key: 'exam', label: '📝 امتحانات', activeCls: 'bg-rose-700 text-white border-rose-700', idleCls: 'bg-rose-50/70 text-rose-900 border-rose-200 hover:bg-rose-100' },
                      { key: 'review', label: '🔁 مراجعة', activeCls: 'bg-amber-600 text-white border-amber-600', idleCls: 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100' },
                      { key: 'attendance', label: '🏫 حضور قاعة', activeCls: 'bg-indigo-700 text-white border-indigo-700', idleCls: 'bg-indigo-50/70 text-indigo-900 border-indigo-200 hover:bg-indigo-100' },
                      { key: 'lesson', label: '📖 دروس', activeCls: 'bg-emerald-700 text-white border-emerald-700', idleCls: 'bg-emerald-50/70 text-emerald-900 border-emerald-200 hover:bg-emerald-100' },
                    ] as const
                  ).map((tf) => (
                    <button
                      key={tf.key}
                      type="button"
                      onClick={() => setAdminCalTypeFilter(tf.key)}
                      className={`px-3 py-1 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-colors ${
                        adminCalTypeFilter === tf.key ? tf.activeCls : tf.idleCls
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>

                {/* Active Months Quick-Jump Strip */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-extrabold text-slate-500 ml-1">
                    الشهور النشطة ({adminCalActiveMonths.length}):
                  </span>
                  {adminCalActiveMonths.map((am) => {
                    const isViewing =
                      am.year === adminCalMonth.year && am.month === adminCalMonth.month;
                    return (
                      <button
                        key={am.key}
                        type="button"
                        onClick={() => {
                          setAdminCalMonth({ year: am.year, month: am.month });
                          if (am.firstDate && (!am.firstDate.startsWith(monthPrefix) || am.year !== adminCalMonth.year || am.month !== adminCalMonth.month)) {
                            setAdminCalSelectedDate(am.firstDate);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                          isViewing
                            ? 'bg-sky-700 text-white border-sky-700 shadow-2xs'
                            : am.total > 0
                            ? 'bg-sky-50/70 hover:bg-sky-100 text-sky-950 border-sky-200'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        <span>
                          {ADMIN_CAL_ARABIC_MONTHS[am.month]} {am.year}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] tabular-nums ${
                            isViewing ? 'bg-white/20 text-white' : 'bg-white text-sky-900 border border-sky-200'
                          }`}
                        >
                          {am.total}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Monthly KPI Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500">إجمالي حصص الشهر</div>
                  <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                    {monthTotalSessions}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-800">أيام خالية ومتاحة</div>
                  <div className="text-lg font-extrabold text-emerald-900 font-mono tabular-nums mt-0.5">
                    {monthEmptyDays}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
                  <div className="text-[11px] font-bold text-amber-900">أيام مزدحمة / تعارض وقت</div>
                  <div className="text-lg font-extrabold text-amber-950 font-mono tabular-nums mt-0.5">
                    {monthBusyDays}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-purple-50/60 border border-purple-200">
                  <div className="text-[11px] font-bold text-purple-800">حصص الجداول الخاصة</div>
                  <div className="text-lg font-extrabold text-purple-950 font-mono tabular-nums mt-0.5">
                    {monthCustomSessions}
                  </div>
                </div>
              </div>
            </div>

            {/* Calendar Grid + Selected Day Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* 7-Column Calendar Grid */}
              <div className="lg:col-span-8 bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 overflow-x-auto">
                <div className="min-w-[640px]">
                  <div className="grid grid-cols-7 gap-1.5 mb-2">
                    {ADMIN_CAL_WEEK_HEADERS.map((wd) => (
                      <div
                        key={wd}
                        className="text-center text-xs font-extrabold text-slate-500 py-1.5 bg-slate-50 rounded-xl"
                      >
                        {wd}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
                      <div
                        key={`empty_${idx}`}
                        className="min-h-[108px] rounded-2xl bg-slate-50/40 border border-slate-100/70"
                      />
                    ))}

                    {dayCells.map(({ dayNum, dateISO, events, hasOverlap, isBusy }) => {
                      const isSelected = dateISO === adminCalSelectedDate;
                      const isTodayCell = dateISO === todayISO;
                      const isEmptyDay = events.length === 0;
                      const surfaceCls = hasOverlap
                        ? 'bg-rose-50/70 border-rose-300'
                        : isBusy
                        ? 'bg-amber-50/70 border-amber-300'
                        : isEmptyDay
                        ? 'bg-slate-50/60 border-slate-200/70 hover:bg-slate-100/70'
                        : 'bg-white border-slate-200 hover:border-sky-300';

                      return (
                        <button
                          key={dateISO}
                          type="button"
                          onClick={() => setAdminCalSelectedDate(dateISO)}
                          className={`min-h-[108px] p-2 rounded-2xl border text-right flex flex-col justify-between gap-1.5 transition-all cursor-pointer ${surfaceCls} ${
                            isSelected ? 'ring-2 ring-sky-600 border-sky-600 shadow-xs' : ''
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-1">
                            <span
                              className={`text-xs font-mono font-extrabold tabular-nums w-6 h-6 rounded-lg flex items-center justify-center ${
                                isTodayCell
                                  ? 'bg-sky-600 text-white'
                                  : isSelected
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-800'
                              }`}
                            >
                              {dayNum}
                            </span>

                            {hasOverlap ? (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-rose-700"
                                title="تداخل في الأوقات في هذا اليوم"
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span>تعارض</span>
                              </span>
                            ) : isBusy ? (
                              <span className="text-[10px] font-extrabold text-amber-800 font-mono tabular-nums">
                                مزدحم ({events.length})
                              </span>
                            ) : isEmptyDay ? (
                              <span className="text-[10px] font-semibold text-slate-400">
                                خالٍ
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono font-bold text-slate-400 tabular-nums">
                                {events.length}
                              </span>
                            )}
                          </div>

                          <div className="w-full space-y-1 flex-1">
                            {events.slice(0, 3).map((ev) => {
                              const pCol = PROGRAM_COLOR_META[ev.programColor || 'emerald'];
                              const rowCls =
                                ev.sourceType === 'custom'
                                  ? 'bg-purple-50 text-purple-900 border-purple-300'
                                  : ev.dayType === 'exam'
                                  ? 'bg-rose-50 text-rose-900 border-rose-300'
                                  : `${pCol.pillBg} ${pCol.pillText} ${pCol.pillBorder}`;
                              const typeBadge =
                                ev.dayType === 'exam'
                                  ? '📝'
                                  : ev.dayType === 'review'
                                  ? '🔁'
                                  : ev.attendanceMode === 'live' || ev.liveUrl
                                  ? '📡'
                                  : '🏫';
                              return (
                                <div
                                  key={ev.uid}
                                  className={`px-1.5 py-0.5 rounded-md border text-[10px] leading-tight truncate flex items-center gap-1 ${rowCls}`}
                                  title={`${ev.startTime || '—'} · ${ev.programName} · ${
                                    ev.sourceType === 'custom'
                                      ? `خاص: ${ev.customPlanName}`
                                      : ev.classroomName
                                  }${ev.liveUrl ? ' · رابط بث مباشر' : ''}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                      ev.sourceType === 'custom' ? 'bg-purple-600' : pCol.dotBg
                                    }`}
                                  />
                                  <span className="shrink-0 text-[9px]">{typeBadge}</span>
                                  {ev.startTime && (
                                    <span className="font-mono tabular-nums font-extrabold shrink-0">
                                      {ev.startTime}
                                    </span>
                                  )}
                                  <span className="truncate font-bold">
                                    {ev.sourceType === 'custom'
                                      ? `خاص: ${ev.customPlanName}`
                                      : ev.programName}
                                  </span>
                                </div>
                              );
                            })}
                            {events.length > 3 && (
                              <div className="text-[10px] font-extrabold text-slate-600 px-1">
                                +{events.length - 3} حصص أخرى
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Selected Day Inspector */}
              <div className="lg:col-span-4 bg-white rounded-3xl p-5 border border-slate-200 space-y-4">
                <div className="pb-3 border-b border-slate-100 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-sky-700">تفاصيل اليوم المحدد</div>
                    <h4 className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
                      {selectedDateMeta.weekday} ·{' '}
                      <span className="font-mono tabular-nums">{adminCalSelectedDate}</span>
                    </h4>
                  </div>
                  <span className="text-xs font-mono font-extrabold tabular-nums text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                    {selectedDayEvents.length} حصة
                  </span>
                </div>

                {selectedDayAnalysis.hasOverlap && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      يوجد تداخل في أوقات الحصص في هذا اليوم. راجع الساعات أدناه لتفادي تعارض مواعيد المعلم أو القاعات.
                    </span>
                  </div>
                )}

                {selectedDayEvents.length === 0 ? (
                  <div className="py-6 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-3">
                    <div className="text-xs font-bold text-slate-600">
                      هذا اليوم خالٍ تماماً من الحصص في جميع البرامج والجداول الخاصة.
                    </div>
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCustomSingleDayDate(adminCalSelectedDate);
                          setSubTab('custom');
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>تخصيص في جدول خاص بهذا التاريخ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSingleDayDate(adminCalSelectedDate);
                          setSubTab('days');
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة يوم لفصل «{activeClassroom.name}»</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
                    {selectedDayEvents.map((ev) => {
                      const pCol = PROGRAM_COLOR_META[ev.programColor || 'emerald'];
                      const dTypeMeta = SCHEDULE_DAY_TYPE_META[ev.dayType || 'lesson'];
                      const isConflict = selectedDayAnalysis.overlappingIds.has(ev.uid);
                      const timeRangeLabel =
                        ev.startMin !== null && ev.endMin !== null
                          ? `${formatMinToHHmmAdmin(ev.startMin)} – ${formatMinToHHmmAdmin(ev.endMin)}`
                          : ev.startTime || 'بدون وقت محدد';

                      return (
                        <div
                          key={ev.uid}
                          className={`p-3.5 rounded-2xl border space-y-2 ${
                            isConflict
                              ? 'bg-rose-50/50 border-rose-300'
                              : 'bg-slate-50/70 border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                  ev.sourceType === 'custom' ? 'bg-purple-600' : pCol.dotBg
                                }`}
                              />
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {ev.programName}
                              </span>
                            </div>

                            <span className="text-[11px] font-mono font-extrabold tabular-nums text-indigo-800 shrink-0">
                              {timeRangeLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700 font-bold">
                            {ev.sourceType === 'custom' ? (
                              <span className="text-purple-900">
                                جدول خاص: {ev.customPlanName}
                                {ev.customPlanEnabled === false ? ' (متوقف)' : ''}
                              </span>
                            ) : (
                              <span>الفصل: {ev.classroomName}</span>
                            )}
                            <span className="text-slate-400">·</span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                ev.dayType === 'exam'
                                  ? 'bg-rose-100 text-rose-900'
                                  : ev.dayType === 'review'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-200/70 text-slate-700'
                              }`}
                            >
                              {dTypeMeta.labelAr}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                ev.attendanceMode === 'in_person'
                                  ? 'bg-indigo-100 text-indigo-900'
                                  : 'bg-cyan-100 text-cyan-900'
                              }`}
                            >
                              {ev.attendanceMode === 'in_person' ? (
                                <>
                                  <Building2 className="w-3 h-3" />
                                  <span>حضور قاعة</span>
                                </>
                              ) : (
                                <>
                                  <Radio className="w-3 h-3" />
                                  <span>بث مباشر</span>
                                </>
                              )}
                            </span>
                          </div>

                          {ev.sessionTitle && (
                            <div className="text-[11px] text-slate-700 font-semibold">
                              المحتوى / المجموعة: {ev.sessionTitle}
                            </div>
                          )}

                          {ev.classroomLocation && (
                            <div className="text-[11px] text-indigo-800 font-semibold flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span>القاعة / المكان: {ev.classroomLocation}</span>
                            </div>
                          )}

                          {ev.liveUrl && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {/^https?:\/\//i.test(ev.liveUrl) && (
                                <a
                                  href={ev.liveUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[10px] font-extrabold"
                                >
                                  <Video className="w-3 h-3" />
                                  <span>رابط البث المباشر</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(ev.liveUrl || '');
                                  setAdminCalCopiedUid(ev.uid);
                                  setTimeout(() => setAdminCalCopiedUid(null), 1800);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                              >
                                {adminCalCopiedUid === ev.uid ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>تم النسخ</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>نسخ الرابط</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {ev.notes && (
                            <div className="text-[11px] text-slate-600 bg-white/80 px-2.5 py-1.5 rounded-lg border border-slate-200">
                              ملاحظات: {ev.notes}
                            </div>
                          )}

                          {ev.studentLabels && ev.studentLabels.length > 0 && (
                            <div className="text-[11px] text-purple-800 font-semibold">
                              المشتركون: {ev.studentLabels.join('، ')}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                            {isConflict ? (
                              <span className="text-[10px] font-extrabold text-rose-700 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                <span>متداخل زمنياً مع حصة أخرى</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                                المدة: {ev.durationMinutes} د
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (ev.sourceType === 'custom' && ev.customPlanId) {
                                  setSelectedCustomPlanId(ev.customPlanId);
                                  setSubTab('custom');
                                } else {
                                  setActiveProgramId(ev.programId);
                                  if (ev.classroomId) setActiveClassroomId(ev.classroomId);
                                  setSubTab('days');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-extrabold text-slate-800 cursor-pointer"
                            >
                              تعديل الحصة
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCustomSingleDayDate(adminCalSelectedDate);
                          setSubTab('custom');
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 text-[11px] font-extrabold cursor-pointer"
                      >
                        + يوم لجدول خاص
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSingleDayDate(adminCalSelectedDate);
                          setSubTab('days');
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-extrabold cursor-pointer"
                      >
                        + يوم للفصل الحالي
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
