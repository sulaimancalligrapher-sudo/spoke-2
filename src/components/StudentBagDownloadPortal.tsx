import React, { useMemo, useState } from 'react';
import {
  FolderArchive,
  Download,
  Monitor,
  Smartphone,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  Mic,
  Video,
  FileText,
  ArrowRight,
  LogOut,
  Globe,
} from 'lucide-react';
import { StudentBagPayload, verifyAndFetchStudentBag } from '../utils/archiveSheets';
import { ZipBuildProgress, buildStudentBagZip, triggerBlobDownload } from '../utils/studentBagZip';
import { SupportedLang } from '../utils/translations';

interface StudentBagDownloadPortalProps {
  webhookUrl: string;
  platformTitle?: string;
  homeLogoUrl?: string;
  initialLang?: SupportedLang;
  onBackToHome: () => void;
}

const BAG_UI_TEXT: Record<
  SupportedLang,
  {
    title: string;
    subtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    idLabel: string;
    idPlaceholder: string;
    verifyBtn: string;
    verifying: string;
    desktopTipTitle: string;
    desktopTipBody: string;
    mobileWarn: string;
    welcomePrefix: string;
    archivedBadge: string;
    reportLabel: string;
    imagesLabel: string;
    audiosLabel: string;
    videosLabel: string;
    downloadFullBtn: string;
    downloadLiteBtn: string;
    switchAccount: string;
    backHome: string;
    doneMsg: string;
  }
> = {
  ar: {
    title: 'بوابة تحميل حقيبة الطالب المضغوطة',
    subtitle: 'أدخل اسمك المسجل ورقم المشترك (ID) للتحقق وتحميل تقاريرك وملفاتك في ملف واحد مضغوط (ZIP).',
    nameLabel: 'اسم الطالب الكامل',
    namePlaceholder: 'أدخل اسمك كما هو مسجل في المنصة...',
    idLabel: 'رقم المشترك (ID)',
    idPlaceholder: 'مثال: 1001',
    verifyBtn: 'التحقق وفتح الحقيبة',
    verifying: 'جاري التحقق وتجميع السجلات...',
    desktopTipTitle: 'تنبيه هام: يُفضّل التحميل عبر جهاز الكمبيوتر أو اللابتوب',
    desktopTipBody:
      'لأن الحقيبة قد تحتوي على صور وتسجيلات صوتية وفيديوهات كبيرة، فإن التحميل عبر الكمبيوتر يضمن سرعة الضغط وحفظ الملف المضغوط (ZIP) بسهولة دون انقطاع.',
    mobileWarn: 'يبدو أنك تفتح الصفحة من هاتف أو شاشة صغيرة — يمكنك اختيار «التحميل الخفيف» بدون فيديو إذا واجهت بطئاً.',
    welcomePrefix: 'مرحباً',
    archivedBadge: 'سجل مؤرشف',
    reportLabel: 'سجلات التقرير',
    imagesLabel: 'الصور والسبورة',
    audiosLabel: 'التسجيلات الصوتية',
    videosLabel: 'فيديوهات التصحيح',
    downloadFullBtn: 'تحميل الحقيبة الكاملة (ZIP)',
    downloadLiteBtn: 'تحميل خفيف بدون فيديو (ZIP)',
    switchAccount: 'تغيير الطالب',
    backHome: 'العودة للصفحة الرئيسية',
    doneMsg: 'تم تجهيز وتحميل الملف المضغوط بنجاح!',
  },
  th: {
    title: 'พอร์ทัลดาวน์โหลดแฟ้มผลงานนักเรียน (ZIP)',
    subtitle: 'กรอกชื่อที่ลงทะเบียนและรหัสผู้เรียน (ID) เพื่อตรวจสอบสิทธิ์และดาวน์โหลดรายงานพร้อมไฟล์ทั้งหมดเป็นไฟล์ ZIP',
    nameLabel: 'ชื่อ-นามสกุลผู้เรียน',
    namePlaceholder: 'กรอกชื่อตามที่ลงทะเบียน...',
    idLabel: 'รหัสผู้เรียน (ID)',
    idPlaceholder: 'เช่น 1001',
    verifyBtn: 'ตรวจสอบและเปิดแฟ้มผลงาน',
    verifying: 'กำลังตรวจสอบและรวบรวมข้อมูล...',
    desktopTipTitle: 'คำแนะนำ: แนะนำให้ดาวน์โหลดผ่านคอมพิวเตอร์หรือโน้ตบุ๊ก',
    desktopTipBody:
      'เนื่องจากไฟล์ ZIP อาจมีรูปภาพ เสียง และวิดีโอขนาดใหญ่ การดาวน์โหลดบนคอมพิวเตอร์จะเสถียรและรวดเร็วกว่าโทรศัพท์มือถือ',
    mobileWarn: 'คุณกำลังเปิดจากหน้าจอมือถือ — หากไฟล์วิดีโอใหญ่ สามารถเลือก "ดาวน์โหลดแบบเบา (ไม่มีวิดีโอ)" ได้',
    welcomePrefix: 'สวัสดี',
    archivedBadge: 'ข้อมูลที่จัดเก็บถาวร',
    reportLabel: 'รายการในรายงาน',
    imagesLabel: 'รูปภาพและกระดาน',
    audiosLabel: 'ไฟล์เสียง',
    videosLabel: 'วิดีโอตรวจงาน',
    downloadFullBtn: 'ดาวน์โหลดไฟล์ทั้งหมด (ZIP)',
    downloadLiteBtn: 'ดาวน์โหลดแบบเบา ไม่มีวิดีโอ (ZIP)',
    switchAccount: 'เปลี่ยนบัญชีผู้เรียน',
    backHome: 'กลับสู่หน้าหลัก',
    doneMsg: 'สร้างและดาวน์โหลดไฟล์ ZIP เรียบร้อยแล้ว!',
  },
  en: {
    title: 'Student Archive & Portfolio Download (ZIP)',
    subtitle: 'Enter your registered full name and Student ID to verify access and download your reports and media as a single ZIP file.',
    nameLabel: 'Full Student Name',
    namePlaceholder: 'Enter your registered name...',
    idLabel: 'Student ID',
    idPlaceholder: 'e.g. 1001',
    verifyBtn: 'Verify & Open Archive Bag',
    verifying: 'Verifying and gathering records...',
    desktopTipTitle: 'Recommended: Download on a Desktop or Laptop Computer',
    desktopTipBody:
      'Because your archive bag may contain high-resolution images, audio recordings, and videos, downloading via a computer provides better stability and storage handling.',
    mobileWarn: 'You appear to be on a mobile screen — consider choosing the Lightweight download (without videos) if the file is large.',
    welcomePrefix: 'Welcome',
    archivedBadge: 'Archived Record',
    reportLabel: 'Report Entries',
    imagesLabel: 'Images & Board',
    audiosLabel: 'Audio Files',
    videosLabel: 'Correction Videos',
    downloadFullBtn: 'Download Full Archive Bag (ZIP)',
    downloadLiteBtn: 'Lightweight Download without Videos (ZIP)',
    switchAccount: 'Switch Student',
    backHome: 'Back to Home',
    doneMsg: 'Your ZIP archive has been created and downloaded!',
  },
};

export const StudentBagDownloadPortal: React.FC<StudentBagDownloadPortalProps> = ({
  webhookUrl,
  platformTitle,
  homeLogoUrl,
  initialLang = 'ar',
  onBackToHome,
}) => {
  const [lang, setLang] = useState<SupportedLang>(initialLang);
  const [studentName, setStudentName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bagPayload, setBagPayload] = useState<StudentBagPayload | null>(null);

  const [zipBusy, setZipBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState<ZipBuildProgress | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  const isMobileViewport = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || window.innerWidth < 768;
  }, []);

  const t = BAG_UI_TEXT[lang] || BAG_UI_TEXT.ar;
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDownloadFeedback(null);
    if (!studentName.trim() || !studentId.trim()) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى إدخال اسم الطالب ورقم المشترك (ID).'
          : lang === 'th'
          ? 'กรุณากรอกทั้งชื่อผู้เรียนและรหัส ID'
          : 'Please enter both your student name and ID.'
      );
      return;
    }

    setVerifying(true);
    try {
      const res = await verifyAndFetchStudentBag(webhookUrl, studentId.trim(), studentName.trim());
      if (!res.success) {
        setErrorMsg(res.error || 'تعذر التحقق من البيانات.');
        setBagPayload(null);
      } else {
        setBagPayload(res);
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleBuildDownload = async (includeVideos: boolean) => {
    if (!bagPayload) return;
    setZipBusy(true);
    setErrorMsg(null);
    setDownloadFeedback(null);
    try {
      const result = await buildStudentBagZip(bagPayload, {
        includeVideos,
        onProgress: setZipProgress,
      });
      triggerBlobDownload(result.blob, result.fileName);
      setDownloadFeedback(
        `${t.doneMsg} (${result.fileName})`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ أثناء تجهيز الملف المضغوط.');
    } finally {
      setZipBusy(false);
      setZipProgress(null);
    }
  };

  const mediaCounts = useMemo(() => {
    const items = bagPayload?.mediaItems || [];
    return {
      images: items.filter((m) => m.category === 'image').length,
      audios: items.filter((m) => m.category === 'audio').length,
      videos: items.filter((m) => m.category === 'video').length,
    };
  }, [bagPayload]);

  const reportEntriesCount = useMemo(() => {
    const r = bagPayload?.reportData;
    if (!r) return 0;
    return (
      r.pronunciation.length +
      r.matching.length +
      r.dictation.length +
      r.writing.length +
      r.catchGame.length +
      r.video.length +
      r.corrections.length +
      r.attendance.length +
      (r.liveBroadcast?.length || 0)
    );
  }, [bagPayload]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col" dir={dir}>
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {homeLogoUrl ? (
              <img
                src={homeLogoUrl}
                alt={platformTitle || 'Logo'}
                className="w-9 h-9 rounded-xl object-contain bg-slate-50 border border-slate-200"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <FolderArchive className="w-5 h-5" />
              </div>
            )}
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                {platformTitle || 'منصة التدريب'}
              </div>
              <div className="text-[11px] font-bold text-indigo-600">{t.title}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 rounded-xl p-1 border border-slate-200">
              <Globe className="w-3.5 h-3.5 text-slate-500 mx-1" />
              {(['ar', 'th', 'en'] as SupportedLang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-extrabold uppercase cursor-pointer ${
                    lang === l ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onBackToHome}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <ArrowRight className={`w-3.5 h-3.5 ${dir === 'ltr' ? 'rotate-180' : ''}`} />
              <span className="hidden sm:inline">{t.backHome}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-2xl w-full space-y-4">
          {/* Advisory Desktop Banner */}
          <div className="bg-amber-50 border-2 border-amber-200 rounded-3xl p-4 sm:p-5 flex items-start gap-3.5 shadow-xs">
            <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-800 shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xs sm:text-sm font-extrabold text-amber-950">
                {t.desktopTipTitle}
              </h2>
              <p className="text-xs text-amber-900 leading-relaxed">{t.desktopTipBody}</p>
              {isMobileViewport && (
                <p className="text-[11px] font-bold text-rose-700 flex items-center gap-1.5 pt-1">
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.mobileWarn}</span>
                </p>
              )}
            </div>
          </div>

          {/* Step 1: Verification Form */}
          {!bagPayload?.student ? (
            <form
              onSubmit={handleVerify}
              className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-5"
            >
              <div className="space-y-1">
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <FolderArchive className="w-5 h-5 text-indigo-600" />
                  <span>{t.title}</span>
                </h1>
                <p className="text-xs text-slate-500 leading-relaxed">{t.subtitle}</p>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-800 block">{t.nameLabel}</label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder={t.namePlaceholder}
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-800 block">{t.idLabel}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder={t.idPlaceholder}
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    dir="ltr"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {verifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.verifying}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{t.verifyBtn}</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Step 2: Verified Student Archive Bag */
            <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                      {t.welcomePrefix}: {bagPayload.student.name}
                    </h2>
                    {bagPayload.student.isArchived && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-200">
                        {t.archivedBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 font-bold">
                    ID: <span className="font-mono">{bagPayload.student.id}</span>
                    {bagPayload.student.programName ? ` · ${bagPayload.student.programName}` : ''}
                    {bagPayload.student.classroomName ? ` · ${bagPayload.student.classroomName}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBagPayload(null);
                    setErrorMsg(null);
                    setDownloadFeedback(null);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer self-start"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.switchAccount}</span>
                </button>
              </div>

              {/* Bag Contents Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <FileText className="w-5 h-5 text-indigo-600 mx-auto" />
                  <div className="text-lg font-extrabold text-slate-900 font-mono">
                    {reportEntriesCount}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">{t.reportLabel}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <ImageIcon className="w-5 h-5 text-emerald-600 mx-auto" />
                  <div className="text-lg font-extrabold text-slate-900 font-mono">
                    {mediaCounts.images}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">{t.imagesLabel}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <Mic className="w-5 h-5 text-sky-600 mx-auto" />
                  <div className="text-lg font-extrabold text-slate-900 font-mono">
                    {mediaCounts.audios}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">{t.audiosLabel}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <Video className="w-5 h-5 text-purple-600 mx-auto" />
                  <div className="text-lg font-extrabold text-slate-900 font-mono">
                    {mediaCounts.videos}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">{t.videosLabel}</div>
                </div>
              </div>

              {/* Feedback or Error */}
              {errorMsg && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {downloadFeedback && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{downloadFeedback}</span>
                </div>
              )}

              {/* Live Progress */}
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

              {/* Download Buttons */}
              <div className="space-y-2.5 pt-2">
                {mediaCounts.videos > 0 && bagPayload.allowVideos !== false ? (
                  <>
                    <button
                      type="button"
                      disabled={zipBusy}
                      onClick={() => handleBuildDownload(true)}
                      className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.downloadFullBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={zipBusy}
                      onClick={() => handleBuildDownload(false)}
                      className="w-full py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer border border-slate-200"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.downloadLiteBtn}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={zipBusy}
                    onClick={() => handleBuildDownload(false)}
                    className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.downloadFullBtn}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
