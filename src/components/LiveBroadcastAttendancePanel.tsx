import React, { useEffect, useMemo, useState } from 'react';
import {
  Radio,
  RefreshCw,
  Download,
  Search,
  CheckCircle2,
  XCircle,
  Link2,
  Save,
  CloudDownload,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Calendar,
  Award,
  Users,
  BookOpen,
  Loader2,
  Filter,
  Languages,
  Sparkles,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import { LiveBroadcastAttendanceRecord } from '../types';
import { CourseScheduleData } from '../utils/courseSchedule';
import {
  DEFAULT_TRANSLATIONS,
  TranslationItem,
  getLiveBroadcastDynamicTranslationId,
  getLiveBroadcastPhraseTranslation,
  translateBatchWithAI,
  translateSingleWithAI,
} from '../utils/translations';
import {
  exportLiveBroadcastCsv,
  fetchLiveBroadcastAttendanceFromSpokeSheets,
  fetchLiveTeachSourceAttendance,
  getLocalLiveBroadcastRecords,
  getLocalLiveBroadcastSyncMeta,
  saveLiveBroadcastSourceConfigToSpokeSheets,
  syncLiveBroadcastToSpokeSheets,
} from '../utils/liveBroadcastAttendance';

interface LiveBroadcastAttendancePanelProps {
  webhookUrl: string;
  initialRecords?: LiveBroadcastAttendanceRecord[];
  onRecordsUpdated?: (records: LiveBroadcastAttendanceRecord[]) => void;
  translations?: TranslationItem[];
  onSaveTranslations?: (
    updated: TranslationItem[]
  ) => Promise<{ success: boolean; message: string } | void> | { success: boolean; message: string } | void;
  courseSchedule?: CourseScheduleData;
  geminiApiKey?: string;
}

const isLiveBroadcastTranslationItem = (item: TranslationItem): boolean =>
  item.category === 'liveBroadcast' ||
  item.id.startsWith('stats_live_') ||
  item.id === 'stats_tab_live_broadcast' ||
  item.id === 'stats_syncing_live_broadcast' ||
  item.id.startsWith('live_phrase_') ||
  item.id.startsWith('live_dyn_');

function buildInitialLiveBroadcastTranslations(allTranslations: TranslationItem[] = []): TranslationItem[] {
  const map = new Map<string, TranslationItem>();
  DEFAULT_TRANSLATIONS.filter((d) => d.category === 'liveBroadcast').forEach((d) => {
    map.set(d.id, { ...d });
  });
  allTranslations.forEach((item) => {
    if (!isLiveBroadcastTranslationItem(item)) return;
    const def = map.get(item.id);
    if (def) {
      map.set(item.id, {
        ...def,
        category: 'liveBroadcast',
        ar: item.ar !== undefined ? item.ar : def.ar,
        th: item.th !== undefined ? item.th : def.th,
        en: item.en !== undefined ? item.en : def.en,
      });
    } else {
      map.set(item.id, {
        ...item,
        category: 'liveBroadcast',
        categoryLabel: item.categoryLabel || 'نصوص البث المباشر المخصصة',
      });
    }
  });
  return Array.from(map.values());
}

export const LiveBroadcastAttendancePanel: React.FC<LiveBroadcastAttendancePanelProps> = ({
  webhookUrl,
  initialRecords,
  onRecordsUpdated,
  translations = [],
  onSaveTranslations,
  courseSchedule,
  geminiApiKey,
}) => {
  const [liveTeachUrl, setLiveTeachUrl] = useState<string>(
    () => getLocalLiveBroadcastSyncMeta().liveTeachWebAppUrl || ''
  );
  const [sessionIdFilter, setSessionIdFilter] = useState<string>('');
  const [lastSyncAt, setLastSyncAt] = useState<string | undefined>(
    () => getLocalLiveBroadcastSyncMeta().lastSyncAt
  );
  const [records, setRecords] = useState<LiveBroadcastAttendanceRecord[]>(() =>
    initialRecords && initialRecords.length > 0 ? initialRecords : getLocalLiveBroadcastRecords()
  );

  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isSyncingFromLiveTeach, setIsSyncingFromLiveTeach] = useState(false);
  const [isSavingUrl, setIsSavingUrl] = useState(false);
  const [scriptNeedsUpdate, setScriptNeedsUpdate] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);

  // Panel Sub-Tab ('attendance' | 'translations')
  const [panelSubTab, setPanelSubTab] = useState<'attendance' | 'translations'>('attendance');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('الكل');
  const [selectedClassroom, setSelectedClassroom] = useState('الكل');
  const [selectedStatus, setSelectedStatus] = useState<'الكل' | 'حاضر' | 'غائب'>('الكل');
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  // Live Broadcast Translations State (edited inside this panel)
  const [liveTransItems, setLiveTransItems] = useState<TranslationItem[]>(() =>
    buildInitialLiveBroadcastTranslations(translations)
  );
  const [transSearchQuery, setTransSearchQuery] = useState('');
  const [transFilterMode, setTransFilterMode] = useState<'all' | 'incomplete' | 'dynamic'>('all');
  const [newCustomArabicText, setNewCustomArabicText] = useState('');
  const [translatingRowId, setTranslatingRowId] = useState<string | null>(null);
  const [isBatchTranslating, setIsBatchTranslating] = useState(false);
  const [isSavingTranslations, setIsSavingTranslations] = useState(false);
  const [transFeedback, setTransFeedback] = useState<{
    type: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setLiveTransItems((prev) => {
      const mergedCloud = buildInitialLiveBroadcastTranslations(translations);
      const prevMap = new Map<string, TranslationItem>();
      prev.forEach((p) => prevMap.set(p.id, p));

      const outMap = new Map<string, TranslationItem>();
      mergedCloud.forEach((m) => {
        const existing = prevMap.get(m.id);
        outMap.set(
          m.id,
          existing
            ? {
                ...m,
                ar: existing.ar !== undefined ? existing.ar : m.ar,
                th: existing.th !== undefined ? existing.th : m.th,
                en: existing.en !== undefined ? existing.en : m.en,
              }
            : m
        );
      });
      // Keep unsaved newly extracted live_dyn_ items in local working copy
      prev.forEach((p) => {
        if (!outMap.has(p.id)) outMap.set(p.id, p);
      });
      return Array.from(outMap.values());
    });
  }, [translations]);

  const missingTransCount = useMemo(
    () => liveTransItems.filter((i) => i.ar.trim() && (!i.th.trim() || !i.en.trim())).length,
    [liveTransItems]
  );

  const filteredLiveTransItems = useMemo(() => {
    const q = transSearchQuery.trim().toLowerCase();
    return liveTransItems.filter((item) => {
      if (transFilterMode === 'incomplete') {
        if (!item.ar.trim() || (item.th.trim() && item.en.trim())) return false;
      } else if (transFilterMode === 'dynamic') {
        if (!item.id.startsWith('live_dyn_') && !item.id.startsWith('live_phrase_')) return false;
      }
      if (!q) return true;
      return (
        item.ar.toLowerCase().includes(q) ||
        item.th.toLowerCase().includes(q) ||
        item.en.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.sheetSourceNote || '').toLowerCase().includes(q)
      );
    });
  }, [liveTransItems, transSearchQuery, transFilterMode]);

  const handleUpdateTransItem = (id: string, patch: Partial<TranslationItem>) => {
    setLiveTransItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleExtractTextsFromRecords = () => {
    if (records.length === 0) {
      setTransFeedback({
        type: 'warn',
        text: 'لا توجد سجلات بث مباشر محملة بعد لاستخراج نصوصها.',
      });
      return;
    }

    const existingArSet = new Set(
      liveTransItems.map((it) => it.ar.trim()).filter(Boolean)
    );
    const existingIdSet = new Set(liveTransItems.map((it) => it.id));

    const candidates: Array<{ text: string; note: string; defaultTh?: string; defaultEn?: string }> = [];
    const seen = new Set<string>();

    const pushCandidate = (
      raw: string | undefined,
      note: string,
      kind?: 'program' | 'classroom',
      explicitId?: string
    ) => {
      const clean = String(raw || '').trim().replace(/\s+/g, ' ');
      if (!clean || clean === '—' || clean === '-' || /^\d+(\.\d+)?%?$/.test(clean)) return;
      if (seen.has(clean)) return;
      seen.add(clean);

      const dynId = getLiveBroadcastDynamicTranslationId(clean);
      if (existingArSet.has(clean) || existingIdSet.has(dynId)) return;

      let preTh = '';
      let preEn = '';

      if (kind === 'program' && courseSchedule?.programs) {
        const p =
          (explicitId ? courseSchedule.programs.find((x) => x.id === explicitId) : undefined) ||
          courseSchedule.programs.find((x) => (x.name || '').trim().toLowerCase() === clean.toLowerCase());
        if (p) {
          preTh = (p.nameTh || '').trim();
          preEn = (p.nameEn || '').trim();
        }
      } else if (kind === 'classroom' && courseSchedule?.classrooms) {
        const c =
          (explicitId ? courseSchedule.classrooms.find((x) => x.id === explicitId) : undefined) ||
          courseSchedule.classrooms.find((x) => (x.name || '').trim().toLowerCase() === clean.toLowerCase());
        if (c) {
          preTh = (c.nameTh || '').trim();
          preEn = (c.nameEn || '').trim();
        }
      }

      if (!preTh) {
        const autoTh = getLiveBroadcastPhraseTranslation(clean, 'th', liveTransItems);
        if (autoTh && autoTh !== clean) preTh = autoTh;
      }
      if (!preEn) {
        const autoEn = getLiveBroadcastPhraseTranslation(clean, 'en', liveTransItems);
        if (autoEn && autoEn !== clean) preEn = autoEn;
      }

      candidates.push({ text: clean, note, defaultTh: preTh, defaultEn: preEn });
    };

    records.forEach((rec) => {
      pushCandidate(rec.programName, 'اسم البرنامج من السجلات', 'program', rec.programId);
      pushCandidate(rec.classroomName, 'اسم الفصل من السجلات', 'classroom', rec.classroomId);
      pushCandidate(rec.finalEvaluation, 'التقييم النهائي من السجلات');
      pushCandidate(rec.finalResultSummary, 'الناتج النهائي من السجلات');
      pushCandidate(rec.quizSummary, 'تحدي الكويز من السجلات');
      pushCandidate(rec.directQuestionsSummary, 'الأسئلة المباشرة من السجلات');
      pushCandidate(rec.videoQuestionsSummary, 'أسئلة الفيديو من السجلات');
    });

    if (candidates.length === 0) {
      setTransFeedback({
        type: 'success',
        text: 'جميع نصوص البرامج والفصول والتقييمات الموجودة في السجلات مضافة بالفعل في قائمة الترجمة.',
      });
      return;
    }

    const additions: TranslationItem[] = candidates.map((c) => ({
      id: getLiveBroadcastDynamicTranslationId(c.text),
      category: 'liveBroadcast',
      categoryLabel: 'نصوص مستخرجة من سجلات البث المباشر',
      isSheetLinked: true,
      sheetSourceNote: c.note,
      ar: c.text,
      th: c.defaultTh || '',
      en: c.defaultEn || '',
    }));

    setLiveTransItems((prev) => [...prev, ...additions]);
    setTransFilterMode('all');
    setTransFeedback({
      type: 'success',
      text: `تم استخراج (${additions.length}) نصاً جديداً من السجلات المجلوبة. يمكنك ترجمتها يدوياً أو بالذكاء الاصطناعي ثم حفظها.`,
    });
  };

  const handleAddCustomPhrase = () => {
    const clean = newCustomArabicText.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    const dynId = getLiveBroadcastDynamicTranslationId(clean);
    if (liveTransItems.some((i) => i.id === dynId || i.ar.trim() === clean)) {
      setTransFeedback({ type: 'warn', text: 'هذا النص موجود بالفعل في قائمة الترجمة.' });
      return;
    }
    const newItem: TranslationItem = {
      id: dynId,
      category: 'liveBroadcast',
      categoryLabel: 'نص مخصص للبث المباشر',
      isSheetLinked: true,
      sheetSourceNote: 'مضاف يدوياً من لوحة البث المباشر',
      ar: clean,
      th: '',
      en: '',
    };
    setLiveTransItems((prev) => [newItem, ...prev]);
    setNewCustomArabicText('');
    setTransFeedback({
      type: 'success',
      text: `تمت إضافة "${clean}" لقائمة الترجمة. ترجمها ثم اضغط حفظ ومزامنة.`,
    });
  };

  const handleRemoveDynamicTransItem = (id: string) => {
    if (!id.startsWith('live_dyn_')) return;
    setLiveTransItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleTranslateSingleItem = async (item: TranslationItem) => {
    if (!item.ar?.trim()) {
      setTransFeedback({ type: 'warn', text: 'يرجى إدخال النص العربي أولاً.' });
      return;
    }
    setTranslatingRowId(item.id);
    setTransFeedback(null);
    try {
      const res = await translateSingleWithAI(item.ar, geminiApiKey);
      handleUpdateTransItem(item.id, {
        th: res.th || item.th,
        en: res.en || item.en,
      });
      setTransFeedback({
        type: 'success',
        text: `تمت ترجمة "${item.ar.slice(0, 30)}" بنجاح — اضغط «حفظ ومزامنة في الشيت» لتثبيتها.`,
      });
    } catch (err: any) {
      setTransFeedback({
        type: 'error',
        text: err?.message || 'تعذر الاتصال بمحرك الترجمة الذكية.',
      });
    } finally {
      setTranslatingRowId(null);
    }
  };

  const handleBatchTranslateMissing = async () => {
    const targets = filteredLiveTransItems.filter(
      (i) => i.ar?.trim() && (!i.th?.trim() || !i.en?.trim())
    );
    const effectiveTargets =
      targets.length > 0 ? targets : filteredLiveTransItems.filter((i) => i.ar?.trim());
    if (effectiveTargets.length === 0) {
      setTransFeedback({ type: 'warn', text: 'لا توجد نصوص مطابقة للترجمة.' });
      return;
    }
    setIsBatchTranslating(true);
    setTransFeedback(null);
    try {
      const payload = effectiveTargets.map((i) => ({ id: i.id, text: i.ar }));
      const results = await translateBatchWithAI(payload, geminiApiKey);
      setLiveTransItems((prev) =>
        prev.map((it) => {
          const trRes = results[it.id];
          if (!trRes) return it;
          return {
            ...it,
            th: trRes.th || it.th,
            en: trRes.en || it.en,
          };
        })
      );
      setTransFeedback({
        type: 'success',
        text: `تمت ترجمة (${effectiveTargets.length}) نصاً إلى التايلاندية والإنجليزية. اضغط «حفظ ومزامنة في الشيت» للحفظ السحابي.`,
      });
    } catch (err: any) {
      setTransFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء الترجمة الجماعية بالذكاء الاصطناعي.',
      });
    } finally {
      setIsBatchTranslating(false);
    }
  };

  const handleSaveLiveTranslations = async () => {
    if (!onSaveTranslations) {
      setTransFeedback({ type: 'error', text: 'تعذر الوصول لوظيفة حفظ الترجمات.' });
      return;
    }
    setIsSavingTranslations(true);
    setTransFeedback(null);
    try {
      const map = new Map<string, TranslationItem>();
      // Preserve all non-liveBroadcast categories from existing translations first
      translations.forEach((t) => {
        if (!isLiveBroadcastTranslationItem(t)) {
          map.set(t.id, t);
        }
      });
      // Apply all liveBroadcast items from this panel
      liveTransItems.forEach((item) => {
        map.set(item.id, { ...item, category: 'liveBroadcast' });
      });

      const mergedFull = Array.from(map.values());
      const res = await onSaveTranslations(mergedFull);
      if (res && typeof res === 'object' && 'success' in res) {
        setTransFeedback({
          type: res.success ? 'success' : 'warn',
          text: res.message,
        });
      } else {
        setTransFeedback({
          type: 'success',
          text: 'تم حفظ ومزامنة جميع ترجمات «حضور البث المباشر» بنجاح وتفعيلها فوراً للطلاب وتقارير PDF!',
        });
      }
    } catch (err: any) {
      setTransFeedback({
        type: 'error',
        text: err?.message || 'تعذر حفظ الترجمات في ورقة «الترجمة».',
      });
    } finally {
      setIsSavingTranslations(false);
    }
  };

  const loadFromSpokeSheet = async () => {
    setIsLoadingSheet(true);
    try {
      const res = await fetchLiveBroadcastAttendanceFromSpokeSheets(webhookUrl);
      setRecords(res.records);
      if (onRecordsUpdated) onRecordsUpdated(res.records);
      if (res.settings?.liveTeachWebAppUrl && !liveTeachUrl) {
        setLiveTeachUrl(res.settings.liveTeachWebAppUrl);
      }
      if (res.settings?.lastSyncAt) {
        setLastSyncAt(res.settings.lastSyncAt);
      }
      setScriptNeedsUpdate(!res.scriptSupported);
    } finally {
      setIsLoadingSheet(false);
    }
  };

  useEffect(() => {
    loadFromSpokeSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webhookUrl]);

  const handleSaveSourceUrl = async () => {
    setIsSavingUrl(true);
    setFeedback(null);
    try {
      const res = await saveLiveBroadcastSourceConfigToSpokeSheets(webhookUrl, liveTeachUrl);
      setScriptNeedsUpdate(!res.scriptSupported);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'تعذر حفظ رابط Live-teach.' });
      } else if (!res.scriptSupported) {
        setFeedback({
          type: 'warn',
          text:
            res.error ||
            'تم حفظ الرابط محلياً. يرجى إعادة نشر Google Apps Script في spoke-2 لحفظه سحابياً.',
        });
      } else {
        setFeedback({ type: 'success', text: 'تم حفظ رابط Live-teach Web App بنجاح.' });
      }
    } finally {
      setIsSavingUrl(false);
    }
  };

  const handlePullAndSyncFromLiveTeach = async () => {
    const cleanUrl = liveTeachUrl.trim();
    if (!cleanUrl || !cleanUrl.startsWith('http')) {
      setFeedback({
        type: 'error',
        text: 'يرجى إدخال رابط Web App الخاص بمشروع Live-teach أولاً.',
      });
      return;
    }

    setIsSyncingFromLiveTeach(true);
    setFeedback(null);
    try {
      // 1) Fetch directly from Live-teach Web App
      const sourceRes = await fetchLiveTeachSourceAttendance(cleanUrl, sessionIdFilter.trim() || undefined);
      if (!sourceRes.success) {
        setFeedback({
          type: 'error',
          text: sourceRes.error || 'فشل جلب السجلات من مشروع Live-teach.',
        });
        return;
      }

      if (sourceRes.sheetMissing || sourceRes.records.length === 0) {
        await saveLiveBroadcastSourceConfigToSpokeSheets(webhookUrl, cleanUrl);
        setFeedback({
          type: 'warn',
          text: sourceRes.sheetMissing
            ? 'ورقة «الحضور» غير موجودة بعد في ملف Live-teach أو لا تحتوي على سجلات.'
            : 'تم الاتصال بـ Live-teach بنجاح، ولا توجد سجلات حضور مطابقة حالياً.',
        });
        return;
      }

      // 2) Deduplicate & save into spoke-2's "حضور البث المباشر" sheet
      const syncRes = await syncLiveBroadcastToSpokeSheets(webhookUrl, sourceRes.records, cleanUrl);
      setRecords(syncRes.records);
      if (onRecordsUpdated) onRecordsUpdated(syncRes.records);
      setLastSyncAt(new Date().toISOString());
      setScriptNeedsUpdate(!syncRes.scriptSupported);

      setFeedback({
        type: syncRes.scriptSupported ? (syncRes.success ? 'success' : 'error') : 'warn',
        text: syncRes.message,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ غير متوقع أثناء المزامنة مع Live-teach.',
      });
    } finally {
      setIsSyncingFromLiveTeach(false);
    }
  };

  // Distinct dropdown options
  const distinctDates = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.dateStr) set.add(r.dateStr);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records]);

  const distinctPrograms = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.programName) set.add(r.programName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [records]);

  const distinctClassrooms = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.classroomName) set.add(r.classroomName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedDate && r.dateStr !== selectedDate) return false;
      if (selectedProgram !== 'الكل' && (r.programName || '') !== selectedProgram) return false;
      if (selectedClassroom !== 'الكل' && (r.classroomName || '') !== selectedClassroom) return false;
      if (selectedStatus !== 'الكل' && (r.status || '') !== selectedStatus) return false;
      if (q) {
        const hay = [
          r.studentName,
          r.studentId,
          r.sessionId,
          r.programName,
          r.classroomName,
          r.finalEvaluation,
          r.finalResultSummary,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, searchQuery, selectedDate, selectedProgram, selectedClassroom, selectedStatus]);

  const stats = useMemo(() => {
    const total = filteredRecords.length;
    const present = filteredRecords.filter((r) => r.status === 'حاضر').length;
    const absent = filteredRecords.filter((r) => r.status === 'غائب').length;
    const sessions = new Set(filteredRecords.map((r) => r.sessionId).filter(Boolean)).size;
    const scored = filteredRecords.filter(
      (r) => typeof r.averageScore === 'number' && Number.isFinite(r.averageScore)
    );
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((s, r) => s + (r.averageScore || 0), 0) / scored.length)
        : 0;
    return { total, present, absent, sessions, avgScore };
  }, [filteredRecords]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header & Actions */}
      <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  حضور ودرجات البث المباشر (Live-teach)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                  ورقة الشيت: حضور البث المباشر
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                جلب سجلات ورقة «الحضور» من منصة Live-teach وحفظها دون تكرار بمفتاح (معرف الجلسة + رقم الطالب)،
                مع إظهار النتائج تلقائياً في إنجازات الطالب وتقرير PDF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadFromSpokeSheet}
              disabled={isLoadingSheet}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`} />
              <span>تحديث من الشيت</span>
            </button>

            <button
              type="button"
              onClick={() => exportLiveBroadcastCsv(filteredRecords)}
              disabled={filteredRecords.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير CSV ({filteredRecords.length})</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs inside Live Broadcast Section: Attendance Logs vs Inline Translations */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setPanelSubTab('attendance')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              panelSubTab === 'attendance'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>سجل الحضور والمزامنة ({records.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelSubTab('translations')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              panelSubTab === 'translations'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-200/70'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>ترجمة نصوص البث المباشر ({liveTransItems.length})</span>
            {missingTransCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  panelSubTab === 'translations'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-200 text-amber-950'
                }`}
              >
                ناقص {missingTransCount}
              </span>
            )}
          </button>
        </div>

        {panelSubTab === 'attendance' && (
          <>
            {/* Live-teach Web App Connection & Sync Box */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
              <Link2 className="w-4 h-4 text-teal-600" />
              <span>رابط Web App لمستودع Live-teach</span>
            </div>
            {lastSyncAt && (
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                <span>
                  آخر مزامنة:{' '}
                  {(() => {
                    try {
                      return new Date(lastSyncAt).toLocaleString('ar-EG');
                    } catch {
                      return lastSyncAt;
                    }
                  })()}
                </span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            <div className="lg:col-span-6">
              <input
                type="url"
                dir="ltr"
                value={liveTeachUrl}
                onChange={(e) => setLiveTeachUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-mono text-left focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="lg:col-span-2">
              <input
                type="text"
                value={sessionIdFilter}
                onChange={(e) => setSessionIdFilter(e.target.value)}
                placeholder="معرف جلسة (اختياري)"
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveSourceUrl}
                disabled={isSavingUrl}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSavingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>حفظ الرابط</span>
              </button>

              <button
                type="button"
                onClick={handlePullAndSyncFromLiveTeach}
                disabled={isSyncingFromLiveTeach}
                className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {isSyncingFromLiveTeach ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CloudDownload className="w-4 h-4" />
                )}
                <span>جلب وحفظ في «حضور البث المباشر»</span>
              </button>
            </div>
          </div>

          {scriptNeedsUpdate && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>تنبيه تحديث سكربت spoke-2:</strong> سكربت Google Apps Script المنشور حالياً لـ spoke-2
                لا يتعرف على أوامر <code className="bg-amber-100 px-1 rounded">حضور البث المباشر</code> بعد. يرجى فتح
                تبويب <strong>«إعدادات ربط Google Sheets»</strong> ونسخ الكود المحدّث وإعادة نشر{' '}
                <strong>New Version</strong> لإنشاء الورقة وحفظ البيانات سحابياً.
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : feedback.type === 'warn'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
            </div>
          </>
        )}
      </div>

      {panelSubTab === 'translations' ? (
        <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Languages className="w-4 h-4 text-indigo-600" />
                <span>ترجمة نصوص وعبارات «حضور البث المباشر» (🇸🇦 | 🇹🇭 | 🇬🇧)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                جميع نصوص تبويب البث المباشر في إنجازات الطالب وتقرير PDF، بالإضافة لاستخراج أسماء البرامج والفصول
                وعبارات التقييم من سجلات Live-teach وحفظها في ورقة «الترجمة».
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExtractTextsFromRecords}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors cursor-pointer"
                title="فحص السجلات المجلوبة واستخراج أسماء البرامج والفصول والتقييمات غير المترجمة"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>استخراج النصوص من السجلات ({records.length})</span>
              </button>

              <button
                type="button"
                onClick={handleBatchTranslateMissing}
                disabled={isBatchTranslating || filteredLiveTransItems.length === 0}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-linear-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white transition-all cursor-pointer disabled:opacity-50"
              >
                {isBatchTranslating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isBatchTranslating ? 'جاري الترجمة...' : 'ترجمة بالذكاء الاصطناعي'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveLiveTranslations}
                disabled={isSavingTranslations}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSavingTranslations ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{isSavingTranslations ? 'جاري الحفظ...' : 'حفظ ومزامنة في ورقة «الترجمة»'}</span>
              </button>
            </div>
          </div>

          {transFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                transFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : transFeedback.type === 'warn'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {transFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{transFeedback.text}</span>
            </div>
          )}

          {/* Search, Filter & Add Custom Phrase */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="lg:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={transSearchQuery}
                onChange={(e) => setTransSearchQuery(e.target.value)}
                placeholder="بحث في نصوص البث المباشر (عربي / تايلاندي / إنجليزي)..."
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="lg:col-span-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTransFilterMode('all')}
                className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                  transFilterMode === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                الكل ({liveTransItems.length})
              </button>
              <button
                type="button"
                onClick={() => setTransFilterMode('incomplete')}
                className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                  transFilterMode === 'incomplete'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                ناقص ({missingTransCount})
              </button>
              <button
                type="button"
                onClick={() => setTransFilterMode('dynamic')}
                className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-bold cursor-pointer ${
                  transFilterMode === 'dynamic'
                    ? 'bg-teal-600 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                العبارات
              </button>
            </div>

            <div className="lg:col-span-4 flex items-center gap-1.5">
              <input
                type="text"
                value={newCustomArabicText}
                onChange={(e) => setNewCustomArabicText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomPhrase();
                  }
                }}
                placeholder="إضافة عبارة/برنامج جديد للترجمة..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddCustomPhrase}
                disabled={!newCustomArabicText.trim()}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100/90 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="p-3 font-extrabold w-1/4">النص العربي 🇸🇦</th>
                  <th className="p-3 font-extrabold w-1/3">التايلاندية (ภาษาไทย) 🇹🇭</th>
                  <th className="p-3 font-extrabold w-1/3">الإنجليزية (English) 🇬🇧</th>
                  <th className="p-3 font-extrabold text-center w-20">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLiveTransItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-10 text-center text-slate-400 text-xs">
                      لا توجد نصوص مطابقة للبحث الحالي.
                    </td>
                  </tr>
                ) : (
                  filteredLiveTransItems.map((item) => {
                    const isIncomplete = item.ar.trim() && (!item.th.trim() || !item.en.trim());
                    const isDynamic = item.id.startsWith('live_dyn_');
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-2.5 align-top">
                          <textarea
                            rows={2}
                            value={item.ar}
                            onChange={(e) => handleUpdateTransItem(item.id, { ar: e.target.value })}
                            readOnly={isDynamic}
                            className={`w-full p-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 resize-y ${
                              isDynamic ? 'bg-slate-100/80' : 'bg-slate-50 focus:bg-white focus:border-indigo-500'
                            }`}
                            dir="rtl"
                          />
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <span className="px-1.5 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 text-[9px] font-bold">
                              {item.categoryLabel || 'البث المباشر'}
                            </span>
                            {isIncomplete && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[9px] font-bold">
                                ناقص ترجمة
                              </span>
                            )}
                            {item.sheetSourceNote && (
                              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[9px] font-bold">
                                {item.sheetSourceNote}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-2.5 align-top">
                          <textarea
                            rows={2}
                            value={item.th}
                            onChange={(e) => handleUpdateTransItem(item.id, { th: e.target.value })}
                            placeholder="พิมพ์คำแปลภาษาไทย..."
                            className="w-full p-2 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs text-slate-900 resize-y"
                            dir="ltr"
                          />
                        </td>
                        <td className="p-2.5 align-top">
                          <textarea
                            rows={2}
                            value={item.en}
                            onChange={(e) => handleUpdateTransItem(item.id, { en: e.target.value })}
                            placeholder="Type English translation..."
                            className="w-full p-2 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-500 rounded-xl text-xs text-slate-900 resize-y"
                            dir="ltr"
                          />
                        </td>
                        <td className="p-2.5 align-middle text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleTranslateSingleItem(item)}
                              disabled={translatingRowId === item.id || isBatchTranslating}
                              className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer disabled:opacity-50"
                              title="ترجمة بالذكاء الاصطناعي"
                            >
                              {translatingRowId === item.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Sparkles className="w-4 h-4" />
                              )}
                            </button>
                            {isDynamic && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDynamicTransItem(item.id)}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                title="حذف النص المضاف"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs text-center">
          <div className="text-[11px] font-bold text-slate-500 flex items-center justify-center gap-1">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <span>إجمالي السجلات</span>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
        </div>

        <div className="bg-emerald-50/70 rounded-2xl p-3.5 border border-emerald-200/80 text-center">
          <div className="text-[11px] font-bold text-emerald-700 flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>حاضر</span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-800 mt-1 tabular-nums">{stats.present}</div>
        </div>

        <div className="bg-rose-50/70 rounded-2xl p-3.5 border border-rose-200/80 text-center">
          <div className="text-[11px] font-bold text-rose-700 flex items-center justify-center gap-1">
            <XCircle className="w-3.5 h-3.5" />
            <span>غائب</span>
          </div>
          <div className="text-2xl font-extrabold text-rose-800 mt-1 tabular-nums">{stats.absent}</div>
        </div>

        <div className="bg-indigo-50/70 rounded-2xl p-3.5 border border-indigo-200/80 text-center">
          <div className="text-[11px] font-bold text-indigo-700 flex items-center justify-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>عدد الجلسات</span>
          </div>
          <div className="text-2xl font-extrabold text-indigo-900 mt-1 tabular-nums">{stats.sessions}</div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-amber-50/70 rounded-2xl p-3.5 border border-amber-200/80 text-center">
          <div className="text-[11px] font-bold text-amber-800 flex items-center justify-center gap-1">
            <Award className="w-3.5 h-3.5" />
            <span>متوسط الدرجة</span>
          </div>
          <div className="text-2xl font-extrabold text-amber-900 mt-1 tabular-nums">{stats.avgScore}%</div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/80 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الطالب، رقم الطالب ID، أو الجلسة..."
              className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700"
            >
              <option value="">كل التواريخ ({distinctDates.length})</option>
              {distinctDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700"
            >
              <option value="الكل">كل البرامج ({distinctPrograms.length})</option>
              {distinctPrograms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as 'الكل' | 'حاضر' | 'غائب')}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700"
            >
              <option value="الكل">كل الحالات</option>
              <option value="حاضر">حاضر فقط</option>
              <option value="غائب">غائب فقط</option>
            </select>
          </div>
        </div>

        {distinctClassrooms.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-bold text-slate-500">الفصل:</span>
            <button
              type="button"
              onClick={() => setSelectedClassroom('الكل')}
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                selectedClassroom === 'الكل'
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              الكل
            </button>
            {distinctClassrooms.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedClassroom(c)}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  selectedClassroom === c
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {filteredRecords.length === 0 ? (
          <div className="py-14 text-center text-slate-400 text-xs space-y-2">
            <Radio className="w-8 h-8 mx-auto text-slate-300" />
            <p className="font-bold text-slate-600">لا توجد سجلات حضور بث مباشر محفوظة بعد</p>
            <p>
              أدخل رابط Web App الخاص بمشروع Live-teach بالأعلى ثم اضغط{' '}
              <strong>«جلب وحفظ في حضور البث المباشر»</strong>.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-100/90 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-extrabold">#</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">التاريخ / الجلسة</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">البرنامج / الفصل</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">الطالب / ID</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">الحضور</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">التمارين</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">المتوسط %</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">التقييم النهائي</th>
                  <th className="py-2.5 px-3 font-extrabold whitespace-nowrap">تيليغرام</th>
                  <th className="py-2.5 px-3 font-extrabold text-center">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((rec, idx) => {
                  const rowKey = rec.id || `${rec.sessionId}_${rec.studentId}_${idx}`;
                  const isExpanded = expandedRowKey === rowKey;
                  const isPresent = rec.status === 'حاضر';
                  return (
                    <React.Fragment key={rowKey}>
                      <tr className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-800">{rec.dateStr || '—'}</div>
                          <div className="text-[10px] text-slate-400 font-mono truncate max-w-[140px]">
                            {rec.sessionId || '—'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-800">{rec.programName || '—'}</div>
                          <div className="text-[10px] text-slate-500">{rec.classroomName || '—'}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-extrabold text-slate-900">{rec.studentName || '—'}</div>
                          <div className="text-[10px] font-mono text-slate-500">ID: {rec.studentId || '—'}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                              isPresent
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {isPresent ? 'حاضر' : rec.status || 'غائب'}
                          </span>
                          {rec.joinedTimeStr && (
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {rec.joinedTimeStr}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-700 text-center">
                          {rec.exercisesSolvedCount ?? 0}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {rec.averageScore !== null && rec.averageScore !== undefined ? (
                            <span
                              className={`px-2 py-0.5 rounded-lg font-mono font-extrabold ${
                                rec.averageScore >= 80
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : rec.averageScore >= 50
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {rec.averageScore}%
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-[180px]">
                          <div className="font-bold text-slate-800 truncate">
                            {rec.finalEvaluation || '—'}
                          </div>
                          {rec.finalResultSummary && (
                            <div className="text-[10px] text-slate-500 truncate">
                              {rec.finalResultSummary}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                          {rec.telegramStatus || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setExpandedRowKey(isExpanded ? null : rowKey)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="عرض تفاصيل الأنشطة والإجابات"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={10} className="p-3.5 border-t border-slate-200/80">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px] mb-2.5">
                              <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                                <div className="font-bold text-slate-400 mb-0.5">الأسئلة المباشرة</div>
                                <div className="font-bold text-slate-800">
                                  {rec.directQuestionsSummary || '—'}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                                <div className="font-bold text-slate-400 mb-0.5">أسئلة الفيديو</div>
                                <div className="font-bold text-slate-800">
                                  {rec.videoQuestionsSummary || '—'}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                                <div className="font-bold text-slate-400 mb-0.5">تحدي الكويز</div>
                                <div className="font-bold text-slate-800">
                                  {rec.quizSummary || '—'}
                                </div>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                                <div className="font-bold text-slate-400 mb-0.5">الناتج النهائي / المصدر</div>
                                <div className="font-bold text-slate-800">
                                  {rec.finalResultSummary || '—'}
                                  {rec.rosterSource ? ` (${rec.rosterSource})` : ''}
                                </div>
                              </div>
                            </div>
                            {rec.answersDetails && (
                              <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[11px]">
                                <div className="font-bold text-slate-500 mb-1">تفاصيل الدرجات والإجابات:</div>
                                <div className="text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                                  {rec.answersDetails}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};
