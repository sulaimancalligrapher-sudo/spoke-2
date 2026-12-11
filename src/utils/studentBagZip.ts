import JSZip from 'jszip';
import { StudentBagMediaItem, StudentBagPayload } from './archiveSheets';

export interface ZipBuildProgress {
  done: number;
  total: number;
  currentLabel: string;
}

export interface ZipBuildResult {
  blob: Blob;
  fileName: string;
  includedMediaCount: number;
  skippedMediaCount: number;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFilename(raw: string, fallback = 'file'): string {
  const cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 75);
  return cleaned || fallback;
}

function inferExtension(contentType: string, url: string, category: 'image' | 'audio' | 'video'): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('image/png')) return 'png';
  if (ct.includes('image/webp')) return 'webp';
  if (ct.includes('image/gif')) return 'gif';
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return 'jpg';
  if (ct.includes('audio/mpeg') || ct.includes('audio/mp3')) return 'mp3';
  if (ct.includes('audio/wav')) return 'wav';
  if (ct.includes('audio/ogg')) return 'ogg';
  if (ct.includes('audio/mp4') || ct.includes('audio/aac') || ct.includes('audio/m4a')) return 'm4a';
  if (ct.includes('audio/webm')) return 'webm';
  if (ct.includes('video/mp4')) return 'mp4';
  if (ct.includes('video/webm')) return 'webm';
  if (ct.includes('video/quicktime')) return 'mov';

  const cleanUrl = url.split('?')[0].toLowerCase();
  const extMatch = cleanUrl.match(/\.([a-z0-9]{2,5})$/);
  if (extMatch?.[1] && ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp3', 'wav', 'ogg', 'm4a', 'mp4', 'webm', 'mov'].includes(extMatch[1])) {
    return extMatch[1];
  }
  if (category === 'image') return 'jpg';
  if (category === 'audio') return 'webm';
  return 'mp4';
}

function buildStudentHtmlReport(payload: StudentBagPayload): string {
  const stu = payload.student!;
  const rpt = payload.reportData!;
  const nowStr = new Date().toLocaleString('ar-EG');

  const renderRows = (rows: Array<Array<string | number>>) =>
    rows
      .map(
        (cols) =>
          `<tr>${cols.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`
      )
      .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>حقيبة إنجاز الطالب - ${escapeHtml(stu.name)}</title>
  <style>
    body { font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; line-height: 1.6; }
    .container { max-width: 980px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 28px; box-shadow: 0 10px 30px rgba(15,23,42,0.06); }
    .header { border-bottom: 2px solid #0c3868; padding-bottom: 16px; margin-bottom: 20px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .title { font-size: 22px; font-weight: 800; color: #0c3868; margin: 0; }
    .meta { font-size: 13px; color: #475569; margin-top: 4px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 22px; }
    .card { background: #f1f5f9; border-radius: 12px; padding: 12px; text-align: center; }
    .card b { display: block; font-size: 20px; color: #0c3868; }
    .card span { font-size: 12px; color: #475569; font-weight: 600; }
    h2 { font-size: 16px; color: #0f172a; background: #eef2ff; padding: 8px 14px; border-radius: 10px; border-right: 4px solid #4f46e5; margin: 22px 0 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: right; }
    th { background: #0f172a; color: #ffffff; font-weight: 700; }
    tr:nth-child(even) td { background: #f8fafc; }
    .empty { font-size: 12.5px; color: #64748b; padding: 8px 12px; background: #f8fafc; border-radius: 8px; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11.5px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1 class="title">سجل وتقرير إنجاز الطالب</h1>
        <div class="meta">
          الاسم: <strong>${escapeHtml(stu.name)}</strong> · رقم المشترك: <strong>${escapeHtml(stu.id)}</strong>
          ${stu.programName ? ` · البرنامج: <strong>${escapeHtml(stu.programName)}</strong>` : ''}
          ${stu.classroomName ? ` · الفصل: <strong>${escapeHtml(stu.classroomName)}</strong>` : ''}
        </div>
      </div>
      <div class="meta">تاريخ الاستخراج: ${escapeHtml(nowStr)}</div>
    </div>

    <div class="cards">
      <div class="card"><b>${rpt.pronunciation.length}</b><span>محاولات النطق</span></div>
      <div class="card"><b>${rpt.matching.length}</b><span>تدريبات التوصيل</span></div>
      <div class="card"><b>${rpt.dictation.length}</b><span>تدريبات الإملاء</span></div>
      <div class="card"><b>${rpt.writing.length}</b><span>واجبات الكتابة</span></div>
      <div class="card"><b>${rpt.catchGame.length}</b><span>تحدي الصيد</span></div>
      <div class="card"><b>${rpt.video.length}</b><span>الدروس التفاعلية</span></div>
      <div class="card"><b>${rpt.corrections.length}</b><span>تصحيحات المعلم</span></div>
      <div class="card"><b>${rpt.attendance.length}</b><span>سجلات الحضور</span></div>
      <div class="card"><b>${(rpt.liveBroadcast || []).length}</b><span>حضور البث المباشر</span></div>
    </div>

    <h2>تصحيحات وتقييمات المعلم</h2>
    ${rpt.corrections.length > 0
      ? `<table><thead><tr><th>الدرس</th><th>النوع</th><th>الحالة</th><th>الدرجة</th><th>التقدير</th><th>ملاحظات المعلم</th><th>المعلم</th><th>التاريخ</th></tr></thead><tbody>${renderRows(
          rpt.corrections.map((c) => [c.lesson, c.type, c.status, c.score, c.rating, c.notes, c.teacherName, c.date])
        )}</tbody></table>`
      : `<div class="empty">لا توجد تصحيحات مسجلة.</div>`}

    <h2>سجل النطق والتلاوة</h2>
    ${rpt.pronunciation.length > 0
      ? `<table><thead><tr><th>الدرس</th><th>الكلمة / العبارة</th><th>الدرجة</th><th>التقدير</th><th>التاريخ</th></tr></thead><tbody>${renderRows(
          rpt.pronunciation.map((p) => [p.lesson, p.word, p.score, p.grade, p.date])
        )}</tbody></table>`
      : `<div class="empty">لا توجد محاولات نطق مسجلة.</div>`}

    <h2>سجل الكتابة والخط</h2>
    ${rpt.writing.length > 0
      ? `<table><thead><tr><th>الدرس</th><th>التمرين</th><th>الدرجة</th><th>التاريخ</th></tr></thead><tbody>${renderRows(
          rpt.writing.map((w) => [w.lesson, w.item, w.score, w.date])
        )}</tbody></table>`
      : `<div class="empty">لا توجد واجبات كتابة مسجلة.</div>`}

    <h2>سجل الإملاء والتوصيل والصيد</h2>
    ${rpt.dictation.length + rpt.matching.length + rpt.catchGame.length > 0
      ? `<table><thead><tr><th>القسم</th><th>الدرس</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${renderRows([
          ...rpt.dictation.map((d) => ['الإملاء', d.lesson, d.status, d.date]),
          ...rpt.matching.map((m) => ['التوصيل', m.lesson, m.status, m.date]),
          ...rpt.catchGame.map((c) => ['الصيد AR', c.lesson, c.status, c.date]),
        ])}</tbody></table>`
      : `<div class="empty">لا توجد نتائج مسجلة.</div>`}

    <h2>الدروس المرئية التفاعلية</h2>
    ${rpt.video.length > 0
      ? `<table><thead><tr><th>الدرس</th><th>حالة الإكمال</th><th>درجة الفيديو</th><th>درجة الصوت</th><th>آخر تحديث</th></tr></thead><tbody>${renderRows(
          rpt.video.map((v) => [v.lesson, v.status, v.videoScore, v.audioScore, v.date])
        )}</tbody></table>`
      : `<div class="empty">لا توجد دروس فيديو مسجلة.</div>`}

    <h2>سجل الحضور والغياب</h2>
    ${rpt.attendance.length > 0
      ? `<table><thead><tr><th>التاريخ</th><th>الوقت</th><th>الحصة</th><th>الحالة</th></tr></thead><tbody>${renderRows(
          rpt.attendance.map((a) => [a.date, a.time, a.session, a.status])
        )}</tbody></table>`
      : `<div class="empty">لا توجد سجلات حضور.</div>`}

    <h2>سجل حضور وتقييمات البث المباشر</h2>
    ${(rpt.liveBroadcast || []).length > 0
      ? `<table><thead><tr><th>التاريخ</th><th>البرنامج</th><th>الفصل</th><th>حالة الحضور</th><th>وقت الحضور</th><th>التمارين المحلولة</th><th>متوسط الدرجة</th><th>التقييم النهائي</th><th>الناتج النهائي</th></tr></thead><tbody>${renderRows(
          (rpt.liveBroadcast || []).map((lb) => [
            lb.date,
            lb.program,
            lb.classroom,
            lb.status,
            lb.joinedTime,
            lb.solvedCount,
            lb.averageScore !== null && lb.averageScore !== undefined ? `${lb.averageScore}%` : '—',
            lb.finalEvaluation,
            lb.finalResultSummary,
          ])
        )}</tbody></table>`
      : `<div class="empty">لا توجد سجلات حضور بث مباشر.</div>`}

    <div class="footer">تم إنشاء هذا التقرير تلقائياً ضمن حقيبة الطالب المضغوطة قبل الأرشفة أو الحذف النهائي.</div>
  </div>
</body>
</html>`;
}

async function fetchMediaBlob(url: string): Promise<{ blob: Blob; contentType: string } | null> {
  try {
    const proxyRes = await fetch(`/api/archive/fetch-media?url=${encodeURIComponent(url)}`);
    if (proxyRes.ok) {
      const contentType = proxyRes.headers.get('content-type') || 'application/octet-stream';
      if (!contentType.toLowerCase().includes('text/html')) {
        const blob = await proxyRes.blob();
        if (blob.size > 0) return { blob, contentType };
      }
    }
  } catch {}

  if (url.includes('res.cloudinary.com')) {
    try {
      const directRes = await fetch(url);
      if (directRes.ok) {
        const contentType = directRes.headers.get('content-type') || 'application/octet-stream';
        const blob = await directRes.blob();
        if (blob.size > 0) return { blob, contentType };
      }
    } catch {}
  }

  return null;
}

async function appendStudentToZip(
  rootFolder: JSZip,
  payload: StudentBagPayload,
  options: {
    includeVideos: boolean;
    onStep?: (label: string) => void;
  }
): Promise<{ included: number; skipped: number }> {
  const rptFolder = rootFolder.folder('01_التقرير_والدرجات')!;
  rptFolder.file('تقرير_الطالب.html', buildStudentHtmlReport(payload));
  rptFolder.file('ملخص_البيانات.json', JSON.stringify(payload, null, 2));

  const allMedia: StudentBagMediaItem[] = Array.isArray(payload.mediaItems) ? payload.mediaItems : [];
  const filteredMedia = options.includeVideos
    ? allMedia
    : allMedia.filter((m) => m.category !== 'video');

  let included = 0;
  let skipped = 0;
  const manifestLines: string[] = [
    `الطالب: ${payload.student?.name || ''} (ID: ${payload.student?.id || ''})`,
    `تاريخ التصدير: ${new Date().toLocaleString('ar-EG')}`,
    `تضمين الفيديو: ${options.includeVideos ? 'نعم' : 'لا (حزمة خفيفة)'}`,
    '------------------------------------------------------------',
  ];

  const folderByCat = {
    image: rootFolder.folder('02_الصور_والسبورة')!,
    audio: rootFolder.folder('03_التسجيلات_الصوتية')!,
    video: rootFolder.folder('04_فيديوهات_التصحيح')!,
  };

  for (let idx = 0; idx < filteredMedia.length; idx++) {
    const item = filteredMedia[idx];
    options.onStep?.(item.label || item.lesson || `ملف ${idx + 1}`);
    const fetched = await fetchMediaBlob(item.url);
    if (!fetched) {
      skipped++;
      manifestLines.push(`[تعذر التحميل] ${item.category} | ${item.label} | ${item.url}`);
      continue;
    }
    const ext = inferExtension(fetched.contentType, item.url, item.category);
    const numPrefix = String(idx + 1).padStart(2, '0');
    const safeLabel = sanitizeFilename(`${numPrefix}_${item.label}`, `media_${numPrefix}`);
    const targetFolder = folderByCat[item.category] || folderByCat.image;
    targetFolder.file(`${safeLabel}.${ext}`, fetched.blob);
    included++;
    manifestLines.push(`[تم التضمين] ${item.category} | ${safeLabel}.${ext} | ${item.lesson}`);
  }

  rptFolder.file('سجل_المرفقات.txt', manifestLines.join('\n'));
  return { included, skipped };
}

export async function buildStudentBagZip(
  payload: StudentBagPayload,
  options: {
    includeVideos: boolean;
    onProgress?: (progress: ZipBuildProgress) => void;
  }
): Promise<ZipBuildResult> {
  if (!payload.student || !payload.reportData) {
    throw new Error('بيانات الطالب غير مكتملة لبناء الملف المضغوط.');
  }

  const allMedia = Array.isArray(payload.mediaItems) ? payload.mediaItems : [];
  const filtered = options.includeVideos
    ? allMedia
    : allMedia.filter((m) => m.category !== 'video');
  const totalSteps = filtered.length + 1;
  let done = 0;

  options.onProgress?.({ done: 0, total: totalSteps, currentLabel: 'جاري تجهيز التقرير...' });

  const zip = new JSZip();
  const safeName = sanitizeFilename(payload.student.name, 'student');
  const safeId = sanitizeFilename(payload.student.id, 'id');
  const rootName = `${safeName}_${safeId}`;
  const rootFolder = zip.folder(rootName)!;

  const { included, skipped } = await appendStudentToZip(rootFolder, payload, {
    includeVideos: options.includeVideos,
    onStep: (label) => {
      done++;
      options.onProgress?.({ done, total: totalSteps, currentLabel: label });
    },
  });

  options.onProgress?.({ done: totalSteps, total: totalSteps, currentLabel: 'جاري ضغط الملف النهائي...' });
  const blob = await zip.generateAsync({ type: 'blob' });
  const todayStr = new Date().toISOString().slice(0, 10);
  const suffix = options.includeVideos ? '' : '_خفيف';
  return {
    blob,
    fileName: `حقيبة_${safeName}_${safeId}${suffix}_${todayStr}.zip`,
    includedMediaCount: included,
    skippedMediaCount: skipped,
  };
}

export async function buildCohortBagsZip(
  payloads: StudentBagPayload[],
  cohortLabel: string,
  options: {
    includeVideos: boolean;
    onProgress?: (progress: ZipBuildProgress) => void;
  }
): Promise<ZipBuildResult> {
  const validPayloads = payloads.filter((p) => p.success && p.student && p.reportData);
  if (validPayloads.length === 0) {
    throw new Error('لا توجد بيانات متاحة للطلاب المختارين.');
  }

  const totalMediaCount = validPayloads.reduce((acc, p) => {
    const items = Array.isArray(p.mediaItems) ? p.mediaItems : [];
    return acc + (options.includeVideos ? items.length : items.filter((m) => m.category !== 'video').length);
  }, 0);
  const totalSteps = Math.max(1, totalMediaCount + validPayloads.length);
  let done = 0;

  const zip = new JSZip();
  let includedTotal = 0;
  let skippedTotal = 0;

  for (const p of validPayloads) {
    const safeName = sanitizeFilename(p.student!.name, 'student');
    const safeId = sanitizeFilename(p.student!.id, 'id');
    const folder = zip.folder(`${safeName}_${safeId}`)!;
    done++;
    options.onProgress?.({
      done,
      total: totalSteps,
      currentLabel: `تجهيز ملفات: ${p.student!.name}`,
    });
    const res = await appendStudentToZip(folder, p, {
      includeVideos: options.includeVideos,
      onStep: (lbl) => {
        done++;
        options.onProgress?.({
          done: Math.min(done, totalSteps),
          total: totalSteps,
          currentLabel: `${p.student!.name}: ${lbl}`,
        });
      },
    });
    includedTotal += res.included;
    skippedTotal += res.skipped;
  }

  options.onProgress?.({ done: totalSteps, total: totalSteps, currentLabel: 'جاري إنشاء الأرشيف المضغوط...' });
  const blob = await zip.generateAsync({ type: 'blob' });
  const todayStr = new Date().toISOString().slice(0, 10);
  const safeCohort = sanitizeFilename(cohortLabel || 'مجموعة', 'cohort');
  return {
    blob,
    fileName: `حقائب_${safeCohort}_${todayStr}.zip`,
    includedMediaCount: includedTotal,
    skippedMediaCount: skippedTotal,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
