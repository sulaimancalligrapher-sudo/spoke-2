import React, { useEffect, useMemo, useState } from 'react';
import {
  TranslationItem,
  DEFAULT_TRANSLATIONS,
  translateSingleWithAI,
  translateBatchWithAI,
  getDictationSubjectTranslationId,
  getDictationQuestionTranslationId,
  getMatchingSubjectTranslationId,
  getMatchingQuestionTranslationId,
  getWritingTopicTranslationId,
  getWritingCategoryTranslationId,
  getWritingLessonTranslationId,
  getCatchSubjectTranslationId,
  getCatchQuestionTranslationId,
} from '../utils/translations';
import {
  CatchLessonSubject,
  DictationLessonSubject,
  MatchingLessonSubject,
  WordItem,
} from '../types';
import { DrawingTemplate } from '../arWriting/types/drawing';
import { VideoLesson, buildVideoVariableTranslationItems } from '../video/videoSheets';
import { getQuestionPlainText, parseQuestionBlocks } from '../utils/matchingMedia';
import {
  Languages,
  Sparkles,
  Save,
  Check,
  Search,
  RefreshCw,
  Info,
  Loader2,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Calendar,
  Film,
  Target,
  PenTool,
  HelpCircle,
  Layers,
  Volume2,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { ensureTranslationsSheet } from '../utils/googleSheets';
import { CurriculumTranslationManager } from './CurriculumTranslationManager';

export type UnifiedTranslationSubTab =
  | 'all'
  | 'home'
  | 'lessons'
  | 'practice'
  | 'curriculum_sheet'
  | 'matching'
  | 'dictation'
  | 'writing'
  | 'catch'
  | 'video'
  | 'schedule'
  | 'liveBroadcast';

interface TranslationManagerProps {
  translations: TranslationItem[];
  onSaveTranslations: (
    updated: TranslationItem[]
  ) => Promise<{ success: boolean; message: string } | void> | { success: boolean; message: string } | void;
  onUpdateWord?: (word: WordItem) => void;
  geminiApiKey?: string;
  webhookUrl?: string;
  curriculum?: WordItem[];
  dictationSubjects?: DictationLessonSubject[];
  matchingSubjects?: MatchingLessonSubject[];
  writingTemplates?: DrawingTemplate[];
  catchSubjects?: CatchLessonSubject[];
  videoLessons?: VideoLesson[];
  onRefreshFromSheets?: () => Promise<void>;
  initialSubTab?: UnifiedTranslationSubTab;
}

const DEFAULT_CAT_TRANS: Record<string, { th: string; en: string }> = {
  حروف: { th: 'ตัวอักษร', en: 'Letters' },
  الحروف: { th: 'ตัวอักษร', en: 'Letters' },
  كلمات: { th: 'คำศัพท์', en: 'Words' },
  الكلمات: { th: 'คำศัพท์', en: 'Words' },
  رسمة: { th: 'การวาดภาพ', en: 'Drawing' },
  رسم: { th: 'การวาดภาพ', en: 'Drawing' },
  أشكال: { th: 'รูปทรง', en: 'Shapes' },
  أرقام: { th: 'ตัวเลข', en: 'Numbers' },
  جمل: { th: 'ประโยค', en: 'Sentences' },
  freehand: { th: 'วาดอิสระ', en: 'Freehand' },
};

const CATEGORY_BADGE_META: Record<
  TranslationItem['category'],
  { label: string; badgeCls: string }
> = {
  home: {
    label: 'التسجيل / الرئيسية',
    badgeCls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  lessons: {
    label: 'نصوص النظام والدروس',
    badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  practice: {
    label: 'تسجيل الصوت',
    badgeCls: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  },
  matching: {
    label: 'وصل الكلمات (2)',
    badgeCls: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  dictation: {
    label: 'الإملاء (3)',
    badgeCls: 'bg-teal-100 text-teal-800 border-teal-200',
  },
  writing: {
    label: 'تمرين الكتابة (4)',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  catch: {
    label: 'تحدي الصيد AR',
    badgeCls: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  video: {
    label: 'الفيديو التفاعلي (5)',
    badgeCls: 'bg-violet-100 text-violet-800 border-violet-200',
  },
  schedule: {
    label: 'الجدول اليومي (6)',
    badgeCls: 'bg-lime-100 text-lime-900 border-lime-200',
  },
  liveBroadcast: {
    label: 'حضور البث المباشر',
    badgeCls: 'bg-teal-100 text-teal-900 border-teal-200',
  },
};

export const TranslationManager: React.FC<TranslationManagerProps> = ({
  translations,
  onSaveTranslations,
  onUpdateWord,
  geminiApiKey,
  webhookUrl,
  curriculum = [],
  dictationSubjects = [],
  matchingSubjects = [],
  writingTemplates = [],
  catchSubjects = [],
  videoLessons = [],
  onRefreshFromSheets,
  initialSubTab = 'home',
}) => {
  const buildMergedItems = (
    baseList: TranslationItem[],
    words: WordItem[],
    dictSubjects: DictationLessonSubject[],
    matchSubjects: MatchingLessonSubject[],
    templates: DrawingTemplate[],
    cSubjects: CatchLessonSubject[],
    vLessons: VideoLesson[]
  ): TranslationItem[] => {
    const map = new Map<string, TranslationItem>();

    // 1. All DEFAULT_TRANSLATIONS across all categories (home, lessons, practice, matching, dictation, writing, catch, video, schedule)
    DEFAULT_TRANSLATIONS.forEach((d) => {
      map.set(d.id, d);
    });

    // 2. Saved translations overlay (preserving normalized categories)
    baseList.forEach((item) => {
      const def = map.get(item.id);
      if (def) {
        map.set(item.id, {
          ...def,
          ar: item.ar !== undefined ? item.ar : def.ar,
          th: item.th !== undefined ? item.th : def.th,
          en: item.en !== undefined ? item.en : def.en,
        });
      } else {
        let inferredCategory = item.category;
        if (!inferredCategory) {
          if (item.id.startsWith('matching_') || item.id.startsWith('stats_matching_') || item.id === 'stats_tab_matching') {
            inferredCategory = 'matching';
          } else if (item.id.startsWith('writing_')) {
            inferredCategory = 'writing';
          } else if (item.id.startsWith('catch_') || item.id.startsWith('stats_catch_') || item.id === 'stats_tab_catch') {
            inferredCategory = 'catch';
          } else if (
            item.id.startsWith('video_') ||
            item.id === 'nav_video_btn' ||
            item.id === 'stats_tab_video' ||
            item.id.startsWith('stats_video_') ||
            item.id.startsWith('stats_status_') ||
            item.id === 'stats_close_btn' ||
            item.id.startsWith('corr_')
          ) {
            inferredCategory = 'video';
          } else if (item.id.startsWith('schedule_') || item.id.startsWith('attendance_') || item.id === 'nav_schedule_btn') {
            inferredCategory = 'schedule';
          } else if (
            item.id.startsWith('stats_live_') ||
            item.id === 'stats_tab_live_broadcast' ||
            item.id === 'stats_syncing_live_broadcast' ||
            item.id.startsWith('live_phrase_') ||
            item.id.startsWith('live_dyn_')
          ) {
            inferredCategory = 'liveBroadcast';
          } else if (item.id.startsWith('dictation_')) {
            inferredCategory = 'dictation';
          } else {
            inferredCategory = 'lessons';
          }
        }
        map.set(item.id, { ...item, category: inferredCategory });
      }
    });

    // 3. Dynamic items for each word in curriculum (Columns 6 & 7)
    if (words && words.length > 0) {
      words.forEach((w) => {
        if (!w.word) return;
        const meaningKey = `lesson_${w.word}_meaning`;
        const makhrajKey = `lesson_${w.word}_makhraj`;

        const existingMeaning = map.get(meaningKey);
        map.set(meaningKey, {
          ...(existingMeaning || { id: meaningKey, th: '', en: '' }),
          id: meaningKey,
          category: 'lessons',
          categoryLabel: 'تمارين الدروس - المعنى (عامود 6)',
          isSheetLinked: true,
          sheetSourceNote: `[${w.lessonSubject || 'الدرس'}] تمرين: ${w.word} - المعنى (عامود 6)`,
          ar:
            existingMeaning && existingMeaning.ar !== undefined && existingMeaning.ar !== ''
              ? existingMeaning.ar
              : w.meaning || '',
          th: existingMeaning?.th || '',
          en: existingMeaning?.en || '',
        });

        const existingMakhraj = map.get(makhrajKey);
        map.set(makhrajKey, {
          ...(existingMakhraj || { id: makhrajKey, th: '', en: '' }),
          id: makhrajKey,
          category: 'lessons',
          categoryLabel: 'تمارين الدروس - المخرج (عامود 7)',
          isSheetLinked: true,
          sheetSourceNote: `[${w.lessonSubject || 'الدرس'}] تمرين: ${w.word} - المخرج (عامود 7)`,
          ar:
            existingMakhraj && existingMakhraj.ar !== undefined && existingMakhraj.ar !== ''
              ? existingMakhraj.ar
              : w.makhrajTip || '',
          th: existingMakhraj?.th || '',
          en: existingMakhraj?.en || '',
        });
      });
    }

    // 4. Dynamic Subject names & Question texts from sheet "كلمات" (تمرين الإملاء 3)
    if (dictSubjects && dictSubjects.length > 0) {
      dictSubjects.forEach((subj) => {
        const cleanName = (subj.subjectName || '').trim();
        if (!cleanName) return;

        const subjId = getDictationSubjectTranslationId(cleanName);
        const existingSubj = map.get(subjId);
        const subjNote = `موضوع درس إملاء (${subj.exercises.length} تمارين)`;
        map.set(subjId, {
          ...(existingSubj || { id: subjId, th: '', en: '' }),
          id: subjId,
          category: 'dictation',
          categoryLabel: 'أسماء مواضيع دروس الإملاء (3)',
          isSheetLinked: true,
          sheetSourceNote: subjNote,
          ar: existingSubj?.ar?.trim() ? existingSubj.ar : cleanName,
          th: existingSubj?.th || '',
          en: existingSubj?.en || '',
        });

        subj.exercises.forEach((ex) => {
          const plainQ = getQuestionPlainText(ex.questionText);
          const hasTextBlock = parseQuestionBlocks(ex.questionText).some(
            (b) => b.type === 'text' && b.value.trim()
          );
          if (!hasTextBlock || !plainQ) return;

          const qId = getDictationQuestionTranslationId(cleanName, ex.exerciseNumber);
          const existingQ = map.get(qId);
          const qNote = `[${cleanName}] تمرين ${ex.exerciseNumber}`;
          map.set(qId, {
            ...(existingQ || { id: qId, th: '', en: '' }),
            id: qId,
            category: 'dictation',
            categoryLabel: 'نصوص أسئلة تمرين الإملاء (3)',
            isSheetLinked: true,
            sheetSourceNote: qNote,
            ar: existingQ?.ar?.trim() ? existingQ.ar : plainQ,
            th: existingQ?.th || '',
            en: existingQ?.en || '',
          });
        });
      });
    }

    // 5. Dynamic Subject names & Question texts from sheet "وصل" (تمرين الوصل 2)
    if (matchSubjects && matchSubjects.length > 0) {
      matchSubjects.forEach((subj) => {
        const cleanName = (subj.subjectName || '').trim();
        if (!cleanName) return;

        const subjId = getMatchingSubjectTranslationId(cleanName);
        const existingSubj = map.get(subjId);
        const note = `موضوع درس وصل (${subj.exercises.length} تمارين)`;
        map.set(subjId, {
          ...(existingSubj || { id: subjId, th: '', en: '' }),
          id: subjId,
          category: 'matching',
          categoryLabel: 'أسماء مواضيع دروس وصل',
          isSheetLinked: true,
          sheetSourceNote: note,
          ar: existingSubj?.ar?.trim() ? existingSubj.ar : cleanName,
          th: existingSubj?.th || '',
          en: existingSubj?.en || '',
        });

        subj.exercises.forEach((ex) => {
          const plainQ = getQuestionPlainText(ex.questionText);
          const hasTextBlock = parseQuestionBlocks(ex.questionText).some(
            (b) => b.type === 'text' && b.value.trim()
          );
          if (!hasTextBlock || !plainQ) return;

          const qId = getMatchingQuestionTranslationId(cleanName, ex.exerciseNumber);
          const existingQ = map.get(qId);
          const qNote = `[${cleanName}] تمرين ${ex.exerciseNumber}`;
          map.set(qId, {
            ...(existingQ || { id: qId, th: '', en: '' }),
            id: qId,
            category: 'matching',
            categoryLabel: 'نصوص أسئلة تمرين الوصل',
            isSheetLinked: true,
            sheetSourceNote: qNote,
            ar: existingQ?.ar?.trim() ? existingQ.ar : plainQ,
            th: existingQ?.th || '',
            en: existingQ?.en || '',
          });
        });
      });
    }

    // 6. Dynamic Topics, Categories & Lesson Titles from sheet "ArabicLessons" (تمرين الكتابة)
    if (templates && templates.length > 0) {
      const topicCountMap = new Map<string, number>();
      const catCountMap = new Map<string, number>();

      templates.forEach((tpl) => {
        const topic = (tpl.topic || 'خط النسخ (الأساسيات)').trim();
        const cat = (tpl.category || 'حروف').trim();
        if (topic) topicCountMap.set(topic, (topicCountMap.get(topic) || 0) + 1);
        if (cat) catCountMap.set(cat, (catCountMap.get(cat) || 0) + 1);
      });

      topicCountMap.forEach((count, topicName) => {
        const id = getWritingTopicTranslationId(topicName);
        const existing = map.get(id);
        map.set(id, {
          ...(existing || { id, th: '', en: '' }),
          id,
          category: 'writing',
          categoryLabel: 'مواضيع وفئات تمرين الكتابة',
          isSheetLinked: true,
          sheetSourceNote: `موضوع كتابة (${count} درس)`,
          ar: existing?.ar?.trim() ? existing.ar : topicName,
          th: existing?.th || '',
          en: existing?.en || '',
        });
      });

      catCountMap.forEach((count, catName) => {
        const id = getWritingCategoryTranslationId(catName);
        const existing = map.get(id);
        const fallback = DEFAULT_CAT_TRANS[catName];
        map.set(id, {
          ...(existing || { id }),
          id,
          category: 'writing',
          categoryLabel: 'مواضيع وفئات تمرين الكتابة',
          isSheetLinked: true,
          sheetSourceNote: `فئة دروس الكتابة (${count} درس)`,
          ar: existing?.ar?.trim() ? existing.ar : catName,
          th: existing?.th?.trim() ? existing.th : fallback?.th || '',
          en: existing?.en?.trim() ? existing.en : fallback?.en || '',
        });
      });

      templates.forEach((tpl) => {
        const topic = (tpl.topic || 'خط النسخ').trim();
        const title = (tpl.title || '').trim();
        if (!title) return;
        const lessonId = getWritingLessonTranslationId(topic, title, tpl.slotIndex);
        const existing = map.get(lessonId);
        const cat = (tpl.category || 'حروف').trim();
        map.set(lessonId, {
          ...(existing || { id: lessonId, th: '' }),
          id: lessonId,
          category: 'writing',
          categoryLabel: 'عناوين دروس الكتابة (ArabicLessons)',
          isSheetLinked: true,
          sheetSourceNote: `[${topic}] • ${cat}`,
          ar: existing?.ar?.trim() ? existing.ar : title,
          th: existing?.th || '',
          en: existing?.en?.trim() ? existing.en : (tpl.titleEn || '').trim(),
        });
      });
    }

    // 7. Dynamic Subject names & Question texts from sheet "صيد" (تحدي الصيد AR)
    if (cSubjects && cSubjects.length > 0) {
      cSubjects.forEach((subj) => {
        const cleanName = (subj.subjectName || '').trim();
        if (!cleanName) return;

        const subjId = getCatchSubjectTranslationId(cleanName);
        const existingSubj = map.get(subjId);
        map.set(subjId, {
          ...(existingSubj || { id: subjId, th: '', en: '' }),
          id: subjId,
          category: 'catch',
          categoryLabel: 'أسماء مواضيع دروس الصيد (صيد)',
          isSheetLinked: true,
          sheetSourceNote: `موضوع درس صيد (${subj.exercises.length} تمارين)`,
          ar: existingSubj?.ar?.trim() ? existingSubj.ar : cleanName,
          th: existingSubj?.th || '',
          en: existingSubj?.en || '',
        });

        subj.exercises.forEach((ex) => {
          const plainQ = getQuestionPlainText(ex.questionText);
          const hasTextBlock = parseQuestionBlocks(ex.questionText).some(
            (b) => b.type === 'text' && b.value.trim()
          );
          if (!hasTextBlock || !plainQ) return;

          const qId = getCatchQuestionTranslationId(cleanName, ex.exerciseNumber);
          const existingQ = map.get(qId);
          map.set(qId, {
            ...(existingQ || { id: qId, th: '', en: '' }),
            id: qId,
            category: 'catch',
            categoryLabel: 'نصوص أسئلة تحدي الصيد (صيد)',
            isSheetLinked: true,
            sheetSourceNote: `[${cleanName}] تمرين ${ex.exerciseNumber}`,
            ar: existingQ?.ar?.trim() ? existingQ.ar : plainQ,
            th: existingQ?.th || '',
            en: existingQ?.en || '',
          });
        });
      });
    }

    // 8. Dynamic Video Lesson items (فيديو تفاعلي)
    if (vLessons && vLessons.length > 0) {
      buildVideoVariableTranslationItems(vLessons, Array.from(map.values())).forEach((dyn) => {
        map.set(dyn.id, dyn);
      });
    }

    return Array.from(map.values());
  };

  const [items, setItems] = useState<TranslationItem[]>(() =>
    buildMergedItems(
      translations,
      curriculum,
      dictationSubjects,
      matchingSubjects,
      writingTemplates,
      catchSubjects,
      videoLessons
    )
  );
  const [activeTab, setActiveTab] = useState<UnifiedTranslationSubTab>(initialSubTab);

  useEffect(() => {
    setActiveTab(initialSubTab);
  }, [initialSubTab]);

  // Global Search & Cross-Section Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'all' | 'current'>('all');
  const [completionFilter, setCompletionFilter] = useState<'all' | 'incomplete'>('all');
  const [allCategoryFilter, setAllCategoryFilter] = useState<string>('all');

  // Contextual sub-filters per section
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('all');
  const [selectedDictationFilter, setSelectedDictationFilter] = useState<string>('all');
  const [matchingSubFilter, setMatchingSubFilter] = useState<'all' | 'ui' | 'subjects' | 'questions'>('all');
  const [matchingSubjectFilter, setMatchingSubjectFilter] = useState<string>('all');
  const [writingSubFilter, setWritingSubFilter] = useState<'all' | 'ui' | 'topics_categories' | 'lessons'>('all');
  const [writingTopicFilter, setWritingTopicFilter] = useState<string>('all');
  const [catchSubFilter, setCatchSubFilter] = useState<'all' | 'ui' | 'subjects' | 'questions'>('all');
  const [catchSubjectFilter, setCatchSubjectFilter] = useState<string>('all');
  const [videoSubFilter, setVideoSubFilter] = useState<'all' | 'ui' | 'lessons'>('all');

  const availableSubjects = useMemo(() => {
    return Array.from(new Set(curriculum.map((w) => w.lessonSubject).filter(Boolean)));
  }, [curriculum]);

  const availableDictationSubjects = useMemo(() => {
    return Array.from(
      new Set(dictationSubjects.map((s) => (s.subjectName || '').trim()).filter(Boolean))
    );
  }, [dictationSubjects]);

  const uniqueWritingTopics = useMemo(() => {
    return Array.from(
      new Set((writingTemplates || []).map((t) => (t.topic || 'خط النسخ (الأساسيات)').trim()))
    ).filter(Boolean);
  }, [writingTemplates]);

  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [isBatchTranslating, setIsBatchTranslating] = useState(false);
  const [isRefreshingFromSheets, setIsRefreshingFromSheets] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [sheetSyncStatus, setSheetSyncStatus] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  // Sync state if external props change while preserving unsaved local edits
  useEffect(() => {
    setItems((prev) => {
      const merged = buildMergedItems(
        translations,
        curriculum,
        dictationSubjects,
        matchingSubjects,
        writingTemplates,
        catchSubjects,
        videoLessons
      );
      const prevMap = new Map<string, TranslationItem>();
      prev.forEach((p) => prevMap.set(p.id, p));

      return merged.map((m) => {
        const existing = prevMap.get(m.id);
        if (existing) {
          return {
            ...m,
            ar: existing.ar !== undefined ? existing.ar : m.ar,
            th: existing.th !== undefined ? existing.th : m.th,
            en: existing.en !== undefined ? existing.en : m.en,
          };
        }
        return m;
      });
    });
  }, [
    translations,
    curriculum,
    dictationSubjects,
    matchingSubjects,
    writingTemplates,
    catchSubjects,
    videoLessons,
  ]);

  // Global search active across all sections when user selects 'all' tab OR types in search box with scope='all'
  const isGlobalSearchMode =
    activeTab === 'all' || (searchQuery.trim().length > 0 && searchScope === 'all');

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: items.length,
      home: 0,
      lessons: 0,
      practice: 0,
      matching: 0,
      dictation: 0,
      writing: 0,
      catch: 0,
      video: 0,
      schedule: 0,
      liveBroadcast: 0,
    };
    items.forEach((i) => {
      counts[i.category] = (counts[i.category] || 0) + 1;
      if (i.id.startsWith('login_qr_') && i.category !== 'video') {
        counts.video += 1;
      }
    });
    return counts;
  }, [items]);

  const incompleteTotalCount = useMemo(
    () =>
      items.filter((i) => i.ar.trim() && (!i.th.trim() || !i.en.trim())).length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return items.filter((item) => {
      // 1. Category / Tab filter (skipped when global search across all sections is active)
      if (!isGlobalSearchMode) {
        if (activeTab === 'curriculum_sheet') {
          return false;
        }
        if (activeTab === 'video') {
          if (item.category !== 'video' && !item.id.startsWith('login_qr_')) {
            return false;
          }
        } else if (item.category !== activeTab) {
          return false;
        }

        // Contextual sub-filters
        if (activeTab === 'lessons' && selectedSubjectFilter !== 'all') {
          if (selectedSubjectFilter === 'general_ui') {
            if (item.sheetSourceNote && item.sheetSourceNote.includes('[')) return false;
          } else {
            if (!item.sheetSourceNote || !item.sheetSourceNote.includes(`[${selectedSubjectFilter}]`)) {
              return false;
            }
          }
        }

        if (activeTab === 'dictation' && selectedDictationFilter !== 'all') {
          if (selectedDictationFilter === 'general_ui') {
            if (item.id.startsWith('dictation_subj_') || item.id.startsWith('dictation_q_')) {
              return false;
            }
          } else if (selectedDictationFilter === 'subjects_only') {
            if (!item.id.startsWith('dictation_subj_')) return false;
          } else {
            const subjId = getDictationSubjectTranslationId(selectedDictationFilter);
            const matchesSubj =
              item.id === subjId ||
              (item.sheetSourceNote && item.sheetSourceNote.includes(`[${selectedDictationFilter}]`));
            if (!matchesSubj) return false;
          }
        }

        if (activeTab === 'matching') {
          if (matchingSubFilter === 'ui') {
            if (item.id.startsWith('matching_subj_') || item.id.startsWith('matching_q_')) {
              return false;
            }
          } else if (matchingSubFilter === 'subjects') {
            if (!item.id.startsWith('matching_subj_')) return false;
          } else if (matchingSubFilter === 'questions') {
            if (!item.id.startsWith('matching_q_')) return false;
          }
          if (
            (matchingSubFilter === 'questions' || matchingSubFilter === 'all') &&
            matchingSubjectFilter !== 'all'
          ) {
            const subjId = getMatchingSubjectTranslationId(matchingSubjectFilter);
            const matches =
              item.id === subjId ||
              (item.sheetSourceNote && item.sheetSourceNote.includes(`[${matchingSubjectFilter}]`));
            if (!matches) return false;
          }
        }

        if (activeTab === 'writing') {
          if (writingSubFilter === 'ui') {
            if (
              item.id.startsWith('writing_topic_') ||
              item.id.startsWith('writing_cat_') ||
              item.id.startsWith('writing_lesson_')
            ) {
              return false;
            }
          } else if (writingSubFilter === 'topics_categories') {
            if (!item.id.startsWith('writing_topic_') && !item.id.startsWith('writing_cat_')) {
              return false;
            }
          } else if (writingSubFilter === 'lessons') {
            if (!item.id.startsWith('writing_lesson_')) return false;
          }
          if (
            (writingSubFilter === 'lessons' || writingSubFilter === 'all') &&
            writingTopicFilter !== 'all'
          ) {
            const tId = getWritingTopicTranslationId(writingTopicFilter);
            const matches =
              item.id === tId ||
              (item.sheetSourceNote && item.sheetSourceNote.includes(`[${writingTopicFilter}]`));
            if (!matches) return false;
          }
        }

        if (activeTab === 'catch') {
          if (catchSubFilter === 'ui') {
            if (item.id.startsWith('catch_subj_') || item.id.startsWith('catch_q_')) {
              return false;
            }
          } else if (catchSubFilter === 'subjects') {
            if (!item.id.startsWith('catch_subj_')) return false;
          } else if (catchSubFilter === 'questions') {
            if (!item.id.startsWith('catch_q_')) return false;
          }
          if (
            (catchSubFilter === 'questions' || catchSubFilter === 'all') &&
            catchSubjectFilter !== 'all'
          ) {
            const sId = getCatchSubjectTranslationId(catchSubjectFilter);
            const matches =
              item.id === sId ||
              (item.sheetSourceNote && item.sheetSourceNote.includes(`[${catchSubjectFilter}]`));
            if (!matches) return false;
          }
        }

        if (activeTab === 'video' && videoSubFilter !== 'all') {
          const isLessonDyn =
            item.id.startsWith('video_lesson_') || item.id.startsWith('video_q_');
          if (videoSubFilter === 'ui' && isLessonDyn) return false;
          if (videoSubFilter === 'lessons' && !isLessonDyn) return false;
        }
      } else if (allCategoryFilter !== 'all') {
        if (allCategoryFilter === 'video') {
          if (item.category !== 'video' && !item.id.startsWith('login_qr_')) return false;
        } else if (item.category !== allCategoryFilter) {
          return false;
        }
      }

      // 2. Completion filter
      if (completionFilter === 'incomplete') {
        if (!item.ar.trim() || (item.th.trim() && item.en.trim())) {
          return false;
        }
      }

      // 3. Text Search Query
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.ar.toLowerCase().includes(q) ||
        item.th.toLowerCase().includes(q) ||
        item.en.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        (item.sheetSourceNote && item.sheetSourceNote.toLowerCase().includes(q))
      );
    });
  }, [
    items,
    isGlobalSearchMode,
    activeTab,
    allCategoryFilter,
    selectedSubjectFilter,
    selectedDictationFilter,
    matchingSubFilter,
    matchingSubjectFilter,
    writingSubFilter,
    writingTopicFilter,
    catchSubFilter,
    catchSubjectFilter,
    videoSubFilter,
    completionFilter,
    searchQuery,
  ]);

  const handleRefreshFromSheets = async () => {
    if (!onRefreshFromSheets) return;
    setIsRefreshingFromSheets(true);
    setStatusMessage('جاري جلب وتحديث كافة البيانات والنصوص والترجمات من ورقة Google Sheets...');
    try {
      await onRefreshFromSheets();
      setStatusMessage('✨ تم تحديث ومزامنة كافة البيانات والترجمات بنجاح من ورقة الشيت!');
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (e: any) {
      alert('تعذر التحديث من الشيت: ' + (e?.message || 'تأكد من الاتصال بالشيت'));
    } finally {
      setIsRefreshingFromSheets(false);
    }
  };

  const handleUpdateItem = (id: string, updates: Partial<TranslationItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  const handleTranslateSingle = async (item: TranslationItem) => {
    if (!item.ar || !item.ar.trim()) {
      alert('يرجى إدخال النص العربي أولاً ليتم ترجمته بالذكاء الاصطناعي.');
      return;
    }
    setTranslatingId(item.id);
    setStatusMessage('جاري استدعاء نموذج الذكاء الاصطناعي للترجمة...');
    try {
      const result = await translateSingleWithAI(item.ar, geminiApiKey);
      handleUpdateItem(item.id, {
        th: result.th !== undefined ? result.th : item.th,
        en: result.en !== undefined ? result.en : item.en,
      });
      setStatusMessage(`✨ تم ترجمة "${item.ar.slice(0, 25)}" بالذكاء الاصطناعي بنجاح`);
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (e: any) {
      alert('تعذر الترجمة: ' + (e?.message || 'تأكد من الاتصال'));
    } finally {
      setTranslatingId(null);
    }
  };

  const handleTranslateAllInTab = async () => {
    if (activeTab === 'curriculum_sheet' && !isGlobalSearchMode) {
      const batchPayload: { id: string; text: string }[] = [];
      curriculum.forEach((w) => {
        if (!w.word) return;
        const meaningKey = `lesson_${w.word}_meaning`;
        const makhrajKey = `lesson_${w.word}_makhraj`;
        const mItem = items.find((i) => i.id === meaningKey);
        const kItem = items.find((i) => i.id === makhrajKey);

        const mAr = (mItem?.ar !== undefined ? mItem.ar : w.meaning) || '';
        const kAr = (kItem?.ar !== undefined ? kItem.ar : w.makhrajTip) || '';

        if (mAr && (!mItem?.th || !mItem?.en)) {
          batchPayload.push({ id: meaningKey, text: mAr });
        }
        if (kAr && (!kItem?.th || !kItem?.en)) {
          batchPayload.push({ id: makhrajKey, text: kAr });
        }
      });

      if (batchPayload.length === 0) {
        alert('جميع معاني ومخارج تمارين الدروس مكتملة الترجمة!');
        return;
      }

      if (
        !confirm(
          `سيتم استدعاء الذكاء الاصطناعي لترجمة (${batchPayload.length}) حقلاً غير مكتمل في تمارين الدروس. هل تريد المتابعة؟`
        )
      ) {
        return;
      }

      setIsBatchTranslating(true);
      setStatusMessage(`جاري ترجمة ${batchPayload.length} حقلاً بواسطة الذكاء الاصطناعي...`);
      try {
        const results = await translateBatchWithAI(batchPayload, geminiApiKey);
        setItems((prev) => {
          const map = new Map<string, TranslationItem>();
          prev.forEach((p) => map.set(p.id, p));

          Object.entries(results).forEach(([id, trans]) => {
            const ex = map.get(id);
            if (ex) {
              map.set(id, {
                ...ex,
                th: trans.th || ex.th,
                en: trans.en || ex.en,
              });
            }
          });
          return Array.from(map.values());
        });
        setStatusMessage(`🎉 اكتملت الترجمة الجماعية بنجاح! اضغط "حفظ ومزامنة" لتثبيت التعديلات.`);
        setTimeout(() => setStatusMessage(null), 5000);
      } catch (e: any) {
        alert('تعذر إكمال الترجمة الجماعية: ' + (e?.message || 'خطأ في الاتصال'));
      } finally {
        setIsBatchTranslating(false);
      }
      return;
    }

    const targets = filteredItems.filter((i) => i.ar && i.ar.trim());
    if (targets.length === 0) {
      alert('لا توجد نصوص عربية في العرض الحالي لترجمتها.');
      return;
    }

    if (
      !confirm(
        `هل تريد ترجمة النصوص المعروضة حالياً (${targets.length} نصاً) إلى التايلاندية والإنجليزية بالذكاء الاصطناعي دفعة واحدة؟`
      )
    ) {
      return;
    }

    setIsBatchTranslating(true);
    setStatusMessage(`جاري استدعاء الذكاء الاصطناعي لترجمة (${targets.length}) نصاً...`);
    try {
      const targetIds = new Set(targets.map((t) => t.id));
      const batchPayload = targets.map((i) => ({ id: i.id, text: i.ar }));
      const results = await translateBatchWithAI(batchPayload, geminiApiKey);
      setItems((prev) =>
        prev.map((item) => {
          if (targetIds.has(item.id) && results[item.id]) {
            return {
              ...item,
              th:
                results[item.id].th !== undefined && results[item.id].th !== ''
                  ? results[item.id].th
                  : item.th,
              en:
                results[item.id].en !== undefined && results[item.id].en !== ''
                  ? results[item.id].en
                  : item.en,
            };
          }
          return item;
        })
      );
      setStatusMessage(
        `🎉 تمت الترجمة الجماعية بنجاح! لا تنسَ الضغط على "حفظ ومزامنة" لتثبيت النتائج.`
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (e: any) {
      alert('تعذر إكمال الترجمة الجماعية: ' + (e?.message || 'خطأ في الاتصال'));
    } finally {
      setIsBatchTranslating(false);
    }
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    setSheetSyncStatus(null);
    try {
      const result = await onSaveTranslations(items);

      // Sync Arabic edits back to curriculum Columns 6 & 7 if modified directly
      if (onUpdateWord && curriculum.length > 0) {
        curriculum.forEach((w) => {
          const meaningItem = items.find((i) => i.id === `lesson_${w.word}_meaning`);
          const makhrajItem = items.find((i) => i.id === `lesson_${w.word}_makhraj`);
          let hasWordChange = false;
          let newMeaning = w.meaning;
          let newMakhraj = w.makhrajTip;

          if (meaningItem && meaningItem.ar !== undefined && meaningItem.ar !== w.meaning) {
            newMeaning = meaningItem.ar;
            hasWordChange = true;
          }
          if (
            makhrajItem &&
            makhrajItem.ar !== undefined &&
            makhrajItem.ar !== (w.makhrajTip || '')
          ) {
            newMakhraj = makhrajItem.ar;
            hasWordChange = true;
          }

          if (hasWordChange) {
            onUpdateWord({
              ...w,
              meaning: newMeaning,
              makhrajTip: newMakhraj,
            });
          }
        });
      }

      setSaveSuccess(true);
      if (result && typeof result === 'object' && 'success' in result) {
        setSheetSyncStatus(result);
      } else {
        setStatusMessage('✅ تم حفظ كافة الترجمات بنجاح وتفعيلها في واجهة الطلاب!');
        setTimeout(() => setStatusMessage(null), 4000);
      }
      setTimeout(() => setSaveSuccess(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEnsureSheet = async () => {
    if (!webhookUrl) {
      alert('يرجى إدخال رابط Google Sheets Webhook أولاً في الإعدادات.');
      return;
    }
    setIsSaving(true);
    try {
      const res = await ensureTranslationsSheet(webhookUrl, items);
      setSheetSyncStatus(res);
    } finally {
      setIsSaving(false);
    }
  };

  const isSheetReadOnlyArabic = (id: string) =>
    id.startsWith('matching_subj_') ||
    id.startsWith('matching_q_') ||
    id.startsWith('writing_topic_') ||
    id.startsWith('writing_cat_') ||
    id.startsWith('writing_lesson_') ||
    id.startsWith('catch_subj_') ||
    id.startsWith('catch_q_');

  const getDynamicMediaInfo = (item: TranslationItem) => {
    let hasImageMedia = false;
    let hasAudioMedia = false;
    let writingAudioText = '';

    if (item.id.startsWith('matching_q_')) {
      for (const subj of matchingSubjects) {
        for (const ex of subj.exercises) {
          if (getMatchingQuestionTranslationId(subj.subjectName, ex.exerciseNumber) === item.id) {
            const blocks = parseQuestionBlocks(ex.questionText);
            hasImageMedia = blocks.some((b) => b.type === 'image');
            hasAudioMedia = blocks.some((b) => b.type === 'audio');
          }
        }
      }
    } else if (item.id.startsWith('catch_q_') && item.sheetSourceNote) {
      const matchSubj = item.sheetSourceNote.match(/^\[(.+?)\]\s*تمرين\s*(\d+)/);
      if (matchSubj) {
        const subjObj = catchSubjects.find((s) => s.subjectName === matchSubj[1]);
        const exObj = subjObj?.exercises.find((e) => e.exerciseNumber === Number(matchSubj[2]));
        if (exObj) {
          const blocks = parseQuestionBlocks(exObj.questionText);
          hasImageMedia = blocks.some((b) => b.type === 'image');
          hasAudioMedia = blocks.some((b) => b.type === 'audio');
        }
      }
    } else if (item.id.startsWith('writing_lesson_')) {
      const matchedTpl = (writingTemplates || []).find(
        (t) =>
          getWritingLessonTranslationId(t.topic || 'خط النسخ', t.title, t.slotIndex) === item.id
      );
      if (matchedTpl?.arabicAudioText) {
        writingAudioText = matchedTpl.arabicAudioText;
      }
    }

    return { hasImageMedia, hasAudioMedia, writingAudioText };
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-md border border-slate-100 flex flex-col space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold shadow-xs shrink-0">
            <Languages className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>إدارة وتخصيص الترجمة الموحدة</span>
              <span className="text-[11px] font-mono px-2 py-0.5 bg-slate-100 rounded-md text-slate-600 font-bold">
                🇸🇦 العربية | 🇹🇭 ไทย | 🇬🇧 English
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              إدارة مركزية لترجمة واجهات الطلاب عبر جميع الأقسام الستة (مع بحث شامل وترجمة فورية بالذكاء الاصطناعي)
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {onRefreshFromSheets && (
            <button
              type="button"
              onClick={handleRefreshFromSheets}
              disabled={isRefreshingFromSheets || isSaving}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
              title="جلب وتحديث كافة البيانات والنصوص والترجمات من Google Sheets"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-sky-600 ${isRefreshingFromSheets ? 'animate-spin' : ''}`}
              />
              <span>{isRefreshingFromSheets ? 'جاري التحديث...' : 'تحديث من الشيت'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleTranslateAllInTab}
            disabled={isBatchTranslating || (!isGlobalSearchMode && activeTab !== 'curriculum_sheet' && filteredItems.length === 0)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-linear-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
            title="ترجمة جماعية بالذكاء الاصطناعي للنصوص الظاهرة"
          >
            {isBatchTranslating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جاري الترجمة...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  ترجمة بالذكاء الاصطناعي
                  {activeTab !== 'curriculum_sheet' || isGlobalSearchMode
                    ? ` (${filteredItems.length})`
                    : ''}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            className={`flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50 ${
              saveSuccess ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جاري الحفظ...</span>
              </>
            ) : saveSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>تم الحفظ والمزامنة</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>حفظ ومزامنة في الشيت</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status & Sync Notices */}
      {statusMessage && (
        <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {sheetSyncStatus && (
        <div
          className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in ${
            sheetSyncStatus.success
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {sheetSyncStatus.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{sheetSyncStatus.message}</span>
          </div>
          {!sheetSyncStatus.success && webhookUrl && (
            <button
              type="button"
              onClick={handleEnsureSheet}
              className="px-3 py-1 bg-white border border-rose-300 rounded-lg text-[11px] font-bold text-rose-800 hover:bg-rose-100 cursor-pointer flex items-center gap-1 shrink-0"
            >
              <FileSpreadsheet className="w-3 h-3" />
              <span>تجهيز ورقة الترجمة</span>
            </button>
          )}
        </div>
      )}

      {/* Global Search Bar at the Top of the Unified Translation Hub */}
      <div className="p-3.5 bg-linear-to-l from-indigo-50/80 via-slate-50 to-sky-50/70 rounded-2xl border border-indigo-200/70 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-indigo-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 بحث شامل في جميع أقسام الترجمة (اكتب كلمة بالعربية، التايلاندية، الإنجليزية، اسم الدرس، أو ID)..."
              className="w-full pr-10 pl-9 py-2.5 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:border-indigo-500 shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="مسح البحث"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Search Scope Toggle */}
            <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setSearchScope('all')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  searchScope === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                بحث في كل الأقسام
              </button>
              <button
                type="button"
                onClick={() => setSearchScope('current')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  searchScope === 'current'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                هذا التبويب فقط
              </button>
            </div>

            {/* Incomplete Filter Toggle */}
            <button
              type="button"
              onClick={() =>
                setCompletionFilter((prev) => (prev === 'all' ? 'incomplete' : 'all'))
              }
              className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                completionFilter === 'incomplete'
                  ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
              title="إظهار النصوص التي ينقصها الترجمة التايلاندية أو الإنجليزية فقط"
            >
              ناقص ترجمة ({incompleteTotalCount})
            </button>
          </div>
        </div>

        {searchQuery.trim() && searchScope === 'all' && activeTab !== 'all' && (
          <div className="text-[11px] font-bold text-indigo-800 flex items-center justify-between gap-2">
            <span>
              🔎 يعرض البحث الآن النتائج المطابقة عبر <strong>جميع الأقسام الستة</strong> ({filteredItems.length} نتيجة)
            </span>
            <button
              type="button"
              onClick={() => setSearchScope('current')}
              className="underline text-indigo-600 hover:text-indigo-900 cursor-pointer"
            >
              حصر البحث في التبويب الحالي فقط
            </button>
          </div>
        )}
      </div>

      {/* Organization Rules Notice */}
      <div className="p-3 bg-amber-50/80 rounded-2xl border border-amber-200/80 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong>ملاحظة تنظيمية:</strong> كلمات وحروف المنهج والبطاقات العربية تبقى ثابتة بالعربية الفصحى دائماً، وتُخصص هذه الشاشة لترجمة واجهة الطلاب وعناوين الدروس والأسئلة للتايلاندية والإنجليزية.
        </div>
      </div>

      {/* Unified Sub-Tabs (All 5 previous sections + Schedule Section 6 + Global View) */}
      <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'all'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          <span>الكل / بحث شامل ({categoryCounts.all})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'home'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          1. التسجيل / الرئيسية ({categoryCounts.home})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('lessons')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'lessons'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          نصوص النظام والدروس ({categoryCounts.lessons})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('practice')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'practice'
              ? 'bg-cyan-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          تسجيل الصوت ({categoryCounts.practice})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('curriculum_sheet')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'curriculum_sheet'
              ? 'bg-indigo-700 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>ورقة الدرس ({curriculum.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('matching')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'matching'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200/70'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>2. وصل الكلمات ({categoryCounts.matching})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('dictation')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'dictation'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200/70'
          }`}
        >
          3. الإملاء ({categoryCounts.dictation})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('writing')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'writing'
              ? 'bg-amber-500 text-slate-950 shadow-xs'
              : 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200/80'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          <span>4. الكتابة ({categoryCounts.writing})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('catch')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'catch'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-sky-50 text-sky-800 hover:bg-sky-100 border border-sky-200/70'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>5أ. تحدي الصيد ({categoryCounts.catch})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('video')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'video'
              ? 'bg-violet-600 text-white shadow-xs'
              : 'bg-violet-50 text-violet-800 hover:bg-violet-100 border border-violet-200/70'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>5ب. الفيديو التفاعلي ({categoryCounts.video})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'schedule'
              ? 'bg-lime-600 text-white shadow-xs'
              : 'bg-lime-50 text-lime-900 hover:bg-lime-100 border border-lime-200/80'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>6. الجدول اليومي ({categoryCounts.schedule})</span>
        </button>
      </div>

      {/* Contextual Sub-Filters under Tabs */}
      {(isGlobalSearchMode || activeTab !== 'curriculum_sheet') && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50/80 rounded-2xl border border-slate-200/80">
          <div className="flex flex-wrap items-center gap-2">
            {isGlobalSearchMode ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600">🗂️ تصفية بالقسم:</span>
                <select
                  value={allCategoryFilter}
                  onChange={(e) => setAllCategoryFilter(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:border-indigo-500 cursor-pointer shadow-2xs"
                >
                  <option value="all">كل الأقسام ({categoryCounts.all})</option>
                  <option value="home">التسجيل / الرئيسية ({categoryCounts.home})</option>
                  <option value="lessons">نصوص النظام والدروس ({categoryCounts.lessons})</option>
                  <option value="practice">تسجيل الصوت ({categoryCounts.practice})</option>
                  <option value="matching">وصل الكلمات ({categoryCounts.matching})</option>
                  <option value="dictation">الإملاء ({categoryCounts.dictation})</option>
                  <option value="writing">الكتابة ({categoryCounts.writing})</option>
                  <option value="catch">تحدي الصيد AR ({categoryCounts.catch})</option>
                  <option value="video">الفيديو التفاعلي ({categoryCounts.video})</option>
                  <option value="schedule">الجدول اليومي والحضور ({categoryCounts.schedule})</option>
                  <option value="liveBroadcast">حضور البث المباشر ({categoryCounts.liveBroadcast})</option>
                </select>
              </div>
            ) : activeTab === 'lessons' ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
                  📚 تصفية بالدرس:
                </span>
                <select
                  value={selectedSubjectFilter}
                  onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:border-indigo-500 cursor-pointer shadow-2xs"
                >
                  <option value="all">كل نصوص القسم ({categoryCounts.lessons})</option>
                  <option value="general_ui">نصوص النظام العامة فقط (أزرار، عناوين، تنبيهات)</option>
                  {availableSubjects.map((sub) => {
                    const count = items.filter(
                      (i) =>
                        i.category === 'lessons' &&
                        i.sheetSourceNote &&
                        i.sheetSourceNote.includes(`[${sub}]`)
                    ).length;
                    return (
                      <option key={sub} value={sub}>
                        درس: {sub} ({count} نصوص)
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : activeTab === 'dictation' ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
                  ✍️ تصفية الإملاء:
                </span>
                <select
                  value={selectedDictationFilter}
                  onChange={(e) => setSelectedDictationFilter(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:border-teal-500 cursor-pointer shadow-2xs"
                >
                  <option value="all">كل نصوص الإملاء ({categoryCounts.dictation})</option>
                  <option value="general_ui">نصوص واجهة تمرين الإملاء فقط</option>
                  <option value="subjects_only">أسماء مواضيع دروس الإملاء فقط</option>
                  {availableDictationSubjects.map((sub) => {
                    const subjId = getDictationSubjectTranslationId(sub);
                    const count = items.filter(
                      (i) =>
                        i.category === 'dictation' &&
                        (i.id === subjId ||
                          (i.sheetSourceNote && i.sheetSourceNote.includes(`[${sub}]`)))
                    ).length;
                    return (
                      <option key={sub} value={sub}>
                        موضوع: {sub} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : activeTab === 'matching' ? (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'ui', label: 'واجهة التوصيل' },
                    { id: 'subjects', label: 'أسماء الدروس' },
                    { id: 'questions', label: 'نصوص الأسئلة' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setMatchingSubFilter(pill.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                      matchingSubFilter === pill.id
                        ? 'bg-purple-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
                {(matchingSubFilter === 'questions' || matchingSubFilter === 'all') &&
                  matchingSubjects.length > 0 && (
                    <select
                      value={matchingSubjectFilter}
                      onChange={(e) => setMatchingSubjectFilter(e.target.value)}
                      className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer"
                    >
                      <option value="all">جميع مواضيع وصل</option>
                      {matchingSubjects.map((s) => (
                        <option key={s.id} value={s.subjectName}>
                          {s.subjectName}
                        </option>
                      ))}
                    </select>
                  )}
              </div>
            ) : activeTab === 'writing' ? (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'ui', label: 'واجهة السبورة' },
                    { id: 'topics_categories', label: 'المواضيع والفئات' },
                    { id: 'lessons', label: 'عناوين الدروس' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setWritingSubFilter(pill.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                      writingSubFilter === pill.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
                {(writingSubFilter === 'lessons' || writingSubFilter === 'all') &&
                  uniqueWritingTopics.length > 0 && (
                    <select
                      value={writingTopicFilter}
                      onChange={(e) => setWritingTopicFilter(e.target.value)}
                      className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer"
                    >
                      <option value="all">جميع مواضيع الكتابة</option>
                      {uniqueWritingTopics.map((topic) => (
                        <option key={topic} value={topic}>
                          {topic}
                        </option>
                      ))}
                    </select>
                  )}
              </div>
            ) : activeTab === 'catch' ? (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'ui', label: 'واجهة الصيد' },
                    { id: 'subjects', label: 'المواضيع' },
                    { id: 'questions', label: 'الأسئلة' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setCatchSubFilter(pill.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                      catchSubFilter === pill.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
                {(catchSubFilter === 'questions' || catchSubFilter === 'all') &&
                  catchSubjects.length > 0 && (
                    <select
                      value={catchSubjectFilter}
                      onChange={(e) => setCatchSubjectFilter(e.target.value)}
                      className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-800 cursor-pointer"
                    >
                      <option value="all">جميع مواضيع الصيد</option>
                      {catchSubjects.map((s) => (
                        <option key={s.id} value={s.subjectName}>
                          {s.subjectName}
                        </option>
                      ))}
                    </select>
                  )}
              </div>
            ) : activeTab === 'video' ? (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'ui', label: 'واجهة الفيديو و QR' },
                    { id: 'lessons', label: 'عناوين الدروس والأسئلة' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setVideoSubFilter(pill.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                      videoSubFilter === pill.id
                        ? 'bg-violet-600 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-500">
                {activeTab === 'home'
                  ? 'نصوص شاشة تسجيل الدخول والصفحة الرئيسية'
                  : activeTab === 'practice'
                  ? 'نصوص صفحة الميكروفون والتقييم الصوتي'
                  : 'نصوص المجموعات وجدول الدروس اليومي والتقويم وتسجيل الحضور للطلاب'}
              </span>
            )}
          </div>

          <div className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
            المعروض: <span className="text-slate-900">{filteredItems.length}</span> نص
          </div>
        </div>
      )}

      {/* Main Content Area: Curriculum Sheet Editor vs Unified Translations Table */}
      {!isGlobalSearchMode && activeTab === 'curriculum_sheet' ? (
        <CurriculumTranslationManager
          embedded={true}
          curriculum={curriculum}
          translations={items}
          onSaveTranslations={async (updated) => {
            setItems(updated);
            await onSaveTranslations(updated);
          }}
          onUpdateWord={onUpdateWord}
          geminiApiKey={geminiApiKey}
          webhookUrl={webhookUrl}
          onRefreshFromSheets={onRefreshFromSheets}
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="p-3 w-1/4">النص العربي الأصلي 🇸🇦</th>
                  <th className="p-3 w-1/3">الترجمة التايلاندية (ภาษาไทย) 🇹🇭</th>
                  <th className="p-3 w-1/3">الترجمة الإنجليزية (English) 🇬🇧</th>
                  <th className="p-3 text-center w-24">الذكاء الاصطناعي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-10 text-center text-slate-400 text-xs">
                      <div className="flex flex-col items-center gap-2">
                        <HelpCircle className="w-6 h-6 text-slate-300" />
                        <span>لا توجد نصوص مطابقة للبحث أو التصفية الحالية.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const catMeta = CATEGORY_BADGE_META[item.category] || CATEGORY_BADGE_META.lessons;
                    const readOnlyAr = isSheetReadOnlyArabic(item.id);
                    const { hasImageMedia, hasAudioMedia, writingAudioText } =
                      getDynamicMediaInfo(item);
                    const isIncomplete = item.ar.trim() && (!item.th.trim() || !item.en.trim());

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Arabic Column */}
                        <td className="p-3 align-top">
                          <textarea
                            rows={2}
                            value={item.ar}
                            onChange={(e) => handleUpdateItem(item.id, { ar: e.target.value })}
                            readOnly={readOnlyAr}
                            placeholder="اكتب أو عدّل النص العربي..."
                            className={`w-full p-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 transition-colors resize-y leading-relaxed font-cairo ${
                              readOnlyAr
                                ? 'bg-slate-100/80 text-slate-700 cursor-default'
                                : 'bg-slate-50 hover:bg-white focus:bg-white focus:border-indigo-500'
                            }`}
                            dir="rtl"
                          />
                          <div className="flex flex-wrap items-center gap-1 mt-1.5">
                            {/* Section Badge (crucial for Global Search) */}
                            <span
                              className={`px-1.5 py-0.5 border rounded-md text-[9px] font-bold ${catMeta.badgeCls}`}
                            >
                              {catMeta.label}
                            </span>

                            {isIncomplete && (
                              <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded-md text-[9px] font-bold">
                                ناقص ترجمة
                              </span>
                            )}

                            {item.isSheetLinked && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-md text-[9px] font-bold">
                                🔗 {item.sheetSourceNote || 'متصل بالشيت'}
                              </span>
                            )}
                            {item.id.endsWith('_meaning') && (
                              <span className="px-1.5 py-0.5 bg-sky-100 text-sky-800 rounded-md text-[9px] font-bold">
                                🏷️ عامود 6: المعنى
                              </span>
                            )}
                            {item.id.endsWith('_makhraj') && (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded-md text-[9px] font-bold">
                                🎙️ عامود 7: المخرج
                              </span>
                            )}
                            {hasImageMedia && (
                              <span className="px-1.5 py-0.5 bg-sky-50 text-sky-800 rounded-md text-[9px] font-bold inline-flex items-center gap-0.5">
                                <ImageIcon className="w-2.5 h-2.5" />
                                <span>صورة</span>
                              </span>
                            )}
                            {hasAudioMedia && (
                              <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 rounded-md text-[9px] font-bold inline-flex items-center gap-0.5">
                                <Volume2 className="w-2.5 h-2.5" />
                                <span>صوت</span>
                              </span>
                            )}
                            {writingAudioText && (
                              <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 rounded-md text-[9px] font-bold inline-flex items-center gap-0.5">
                                <Volume2 className="w-2.5 h-2.5" />
                                <span>نطق: {writingAudioText}</span>
                              </span>
                            )}
                            <span
                              className="text-[10px] text-slate-400 font-mono truncate max-w-[170px]"
                              title={item.id}
                            >
                              {item.id}
                            </span>
                          </div>
                        </td>

                        {/* Thai Column */}
                        <td className="p-3 align-top">
                          <textarea
                            rows={2}
                            value={item.th}
                            onChange={(e) => handleUpdateItem(item.id, { th: e.target.value })}
                            placeholder="พิมพ์คำแปลภาษาไทย..."
                            className="w-full p-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs text-slate-900 transition-colors resize-y leading-relaxed font-sans"
                            dir="ltr"
                          />
                        </td>

                        {/* English Column */}
                        <td className="p-3 align-top">
                          <textarea
                            rows={2}
                            value={item.en}
                            onChange={(e) => handleUpdateItem(item.id, { en: e.target.value })}
                            placeholder="Type English translation..."
                            className="w-full p-2 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs text-slate-900 transition-colors resize-y leading-relaxed font-sans"
                            dir="ltr"
                          />
                        </td>

                        {/* Single AI Translate Button */}
                        <td className="p-3 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => handleTranslateSingle(item)}
                            disabled={translatingId === item.id || isBatchTranslating}
                            className="p-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 disabled:opacity-50 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer inline-flex items-center justify-center gap-1"
                            title="ترجمة هذا النص منفرداً بالذكاء الاصطناعي للتايلاندية والإنجليزية"
                          >
                            {translatingId === item.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                            ) : (
                              <Sparkles className="w-4 h-4 text-indigo-600" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
            <span>إجمالي النصوص المعروضة: {filteredItems.length} نص</span>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'جاري الحفظ...' : 'حفظ ومزامنة في ورقة الترجمة'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
