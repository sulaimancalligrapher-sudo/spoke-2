export type EvaluationMode = 'acoustic' | 'ai' | 'local' | 'whisper';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface AcousticWaveformMetrics {
  speechDuration: number;
  expectedDuration: number;
  durationMatchPercent: number;
  energyLevel: number; // 0-100
  voiceActivityDetected: boolean;
  rhythmScore: number; // 0-100
  spectralClarityScore: number; // 0-100
}

export interface WordItem {
  id: string;
  word: string; // with Tashkeel
  plainWord: string; // stripped of Tashkeel
  meaning: string; // المعنى والتوضيح
  category: string; // 'الحرف' | 'الكلمة' | 'الجملة' أو أي فئة مخصصة
  lessonSubject: string; // موضوع الدرس
  level?: number;
  imageUrl?: string; // رابط الصورة
  audioUrl?: string; // رابط الصوت
  autoReadText?: string; // نص مخصص للقراءة الآلية في حال عدم وجود ملف صوتي
  makhrajTip: string; // إرشادات المخرج الصوتي
  letterFocus?: string;
  harakat?: string;
  transliteration?: string;
  repeatCount?: number; // عدد مرات التكرار المطلوبة (افتراضي 1)
  difficultyLevel?: DifficultyLevel; // مستوى تدقيق النطق: 'easy' (سهل) | 'medium' (متوسط) | 'hard' (متقدم)
  recordingDuration?: number; // مدة التسجيل المخصصة بالثواني (افتراضي 5 ثوانٍ)
  allowRetry?: boolean; // السماح بإعادة التمرين بعد تسجيل الإجابة (افتراضي true)
  maxRetries?: number; // الحد الأقصى لعدد محاولات الإعادة بعد تسجيل الإجابة (افتراضي 3، 0 = منع الإعادة، -1 = غير محدود)
}

export interface LetterPhoneme {
  letter: string;
  status: 'صحيح' | 'يحتاج تحسين' | 'مفقود';
  comment?: string;
}

export interface PronunciationEvaluation {
  score: number;
  grade: string;
  isMatch: boolean;
  feedback: string;
  makhrajAdvice: string;
  vowelAccuracy: string;
  detectedWord: string;
  letterBreakdown: LetterPhoneme[];
  timestamp: number;
  recordedAudioUrl?: string;
  engineUsed: EvaluationMode;
  engineNotice?: string;
  acousticMetrics?: AcousticWaveformMetrics;
  repetitionsDetected?: number; // عدد التكرارات التي رصدها النظام
  requiredRepetitions?: number; // عدد التكرارات المطلوبة
  repetitionsVerifiedByEnergy?: boolean; // هل تم التحقق من التكرار عبر نبضات الطاقة الفيزيائية
  difficultyLevel?: DifficultyLevel; // مستوى التدقيق المطبق
  textMatchScore?: number; // نسبة مطابقة النص مع النموذج
  acousticMatchScore?: number; // نسبة مطابقة البصمة الصوتية مع تسجيل المعلم
  acousticComparison?: {
    similarityScore: number;
    durationRatio: number;
    teacherDuration: number;
    studentDuration: number;
    feedback: string;
  };
}

export interface PracticeHistoryItem {
  id: string;
  wordId: string;
  word: string;
  score: number;
  grade: string;
  timestamp: number;
  spokenText: string;
  recordedAudioUrl?: string;
  studentName?: string;
  engineUsed?: EvaluationMode;
}

export interface AudioSettings {
  speed: number;
  engine: 'browser' | 'gemini';
  autoPlayTarget: boolean;
  repeatTargetTwice: boolean;
  preferredEvaluationMode: EvaluationMode;
  studentName: string;
  geminiApiKey?: string;
}

export interface GoogleSheetsConfig {
  enabled: boolean;
  webhookUrl: string;
  autoSync: boolean;
  lastSyncTime?: number;
  driveFolderId?: string; // معرف مجلد أصوات المعلم للتوافق
  teacherDriveFolderId?: string; // معرف مجلد أصوات المعلم والإدارة (الافتراضي: 1YuCKWxGjQn9E2EAKqoKN-7-Kl_UeDC4t)
  studentDriveFolderId?: string; // معرف مجلد تسجيلات أصوات الطلاب (الافتراضي: 1o80NgUVp64TwTt_yRn3I83c6gy8Ce1iA)
  syncCurriculumFromSheets?: boolean; // مزامنة الدروس من ورقة "الدروس"
}

export interface StudentSubmissionRecord {
  id: string;
  studentName: string;
  word: string;
  score: number;
  grade: string;
  detectedWord: string;
  feedback: string;
  engineUsed: EvaluationMode;
  timestamp: number;
  syncedToSheets: boolean;
}

export interface StudentDeviceInfo {
  deviceId: string;
  location?: string;
  lastLogin?: string;
}

export interface StudentRegistrant {
  id: string; // رقم المشترك ID
  name: string; // اسم المشترك
  registeredAt?: number;
  status?: 'مفعّل' | 'معطّل' | string; // حالة الحساب
  maxDevices?: number; // الحد الأقصى للأجهزة المسموحة (افتراضي 1)
  devices?: StudentDeviceInfo[]; // الأجهزة المسجلة مع الموقع وتاريخ آخر دخول
  requireLocation?: boolean; // إجبار تحديد الموقع عند الدخول (افتراضي false = مسموح)
  directLoginUrl?: string; // رابط الدخول المباشر
  qrImageUrl?: string; // رابط/صيغة صورة QR
  programId?: string; // معرف البرنامج التدريبي المخصص للطالب
  classroomId?: string; // معرف الفصل / الدفعة المخصصة للطالب داخل البرنامج
  telegramDirectUrl?: string; // رابط الدخول السريع لتيليغرام
  telegramQrImageUrl?: string; // رابط صورة QR للدخول السريع لتيليغرام
  telegramLinked?: boolean; // هل قام الطالب بربط حسابه ببوت تيليغرام
  photoUrl?: string; // رابط الصورة الشخصية للطالب (تظهر في الشهادة)
  handwrittenNameUrl?: string; // رابط صورة اسم الطالب بخط اليد (لإدراجها في نص الشهادة عبر {{صورة_الاسم}})
  email?: string; // البريد الإلكتروني للمشترك (العمود O)
  preferredLang?: 'ar' | 'th' | 'en'; // اللغة المفضلة للطالب (العمود P)
}

export interface SocialLinkItem {
  url: string;
  iconKey: string; // 'line' | 'facebook' | 'instagram' | 'youtube' | 'x' | 'whatsapp' | 'telegram' | 'tiktok' | 'web'
  label?: string;
}

export interface HomeCardConfig {
  cardLogoUrl?: string; // B21: رابط صورة الشعار
  cardBgUrl?: string; // B22: رابط صورة خلفية للبطاقة
  cardTitle?: string; // B23: نص العنوان
  cardSubtitle?: string; // B24: نص وصف العنوان
  extraText1?: string; // B25: نص إضافي 1
  extraText2?: string; // B26: نص إضافي 2
  extraText3?: string; // B27: نص إضافي 3
}

export interface AdminUserRecord {
  name: string;
  pin: string;
  blocked: boolean; // if cell contains 'لا' -> blocked from entering
  accessLevel?: 0 | 1 | 2 | 3; // F2:F31: 1 = ?live=control و POS، 2 = الإدارة الكاملة، 3 = ?page=pos فقط، 0 = ممنوع ('لا')
}

export interface Answers1ExerciseDetail {
  word: string;
  spokenText: string;
  audioUrl?: string;
  score: number;
  grade: string;
}

export interface Answers1SubmissionRow {
  rowIndex: number;
  timestamp: string;
  studentId: string;
  studentName: string;
  lessonSubject: string;
  status: string;
  totalExercises: number;
  exercises: Answers1ExerciseDetail[];
}

export type HomeBlockType = 'announcement' | 'slideshow' | 'video' | 'link';

export interface HomeSlideItem {
  imageUrl: string;
  caption?: string;
  captionTh?: string;
  captionEn?: string;
  linkUrl?: string;
}

export interface HomeContentBlock {
  id: string;
  type: HomeBlockType;
  title: string;
  titleTh?: string;
  titleEn?: string;
  body?: string;
  bodyTh?: string;
  bodyEn?: string;
  mediaUrl?: string;
  linkUrl?: string;
  buttonLabel?: string;
  buttonLabelTh?: string;
  buttonLabelEn?: string;
  badgeText?: string;
  badgeTextTh?: string;
  badgeTextEn?: string;
  accentColor?: 'emerald' | 'indigo' | 'amber' | 'rose' | 'sky';
  slides?: HomeSlideItem[];
  enabled: boolean;
  sortOrder: number;
  programIds?: string[]; // فارغ أو ['all'] = جميع البرامج؛ أو مصفوفة معرفات برامج محددة
}

export interface HomeNavbarControls {
  showLessons: boolean; // افتراضي false (مخفي)
  showVideo: boolean; // افتراضي false (مخفي)
  showSchedule: boolean; // افتراضي true (مسموح)
}

export interface HomeBrandConfig {
  logoUrl?: string; // B2: شعار الشريط العلوي
  title?: string; // B3: عنوان المنصة في الشريط العلوي
  subtitle?: string; // B4: وصف الشريط العلوي
  socialLinks: SocialLinkItem[]; // B8:C17
  card?: HomeCardConfig; // B21:B27: بطاقة الصفحة الرئيسية
  adminUsers?: AdminUserRecord[]; // D2:F31: أسماء الإداريين وأرقام الدخول وحالة المنع
  contentBlocks?: HomeContentBlock[]; // من ورقة "محتوى_الرئيسية"
}

export interface MatchingPair {
  id: string;
  rightText: string;
  leftText: string;
}

export interface MatchingExercise {
  id: string;
  exerciseNumber: number; // 1, 2, 3...
  questionText: string;
  pairs: MatchingPair[];
  inputMode?: 'voice_only' | 'both'; // صوت فقط أو كلاهما (فأرة وصوت)
  durationSeconds?: number; // مدة تسجيل الصوت بالثواني (افتراضياً 4 ثوانٍ)
  lockOnMistake?: boolean; // لا يمكن التراجع عن الإجابة عند الخطأ (تثبيت الخطأ)
  showMistakeFeedback?: boolean; // إظهار الخطأ فوراً (افتراضياً true) أو إخفاؤه حتى النهاية (false)
  allowSmartReassign?: boolean; // فك وتصحيح الخطأ الذكي (السماح بتبديل الإجابة وفك الربط السابق تلقائياً)
  allowRetry?: boolean; // السماح بإعادة التمرين بعد تسجيل الإجابة (افتراضي true)
  maxRetries?: number; // الحد الأقصى لعدد محاولات الإعادة بعد تسجيل الإجابة (افتراضي 3، 0 = منع الإعادة، -1 = غير محدود)
}

export interface MatchingLessonSubject {
  id: string;
  subjectName: string;
  exercises: MatchingExercise[];
}

export interface MatchingSubmissionResult {
  exerciseNumber: number;
  totalPairs: number;
  correctCount: number;
  wrongCount: number;
  percentage: number;
  summaryString: string; // e.g. "(5 - الصحيح 4 - الخطأ 1 = 80%)"
}

export interface MatchingExerciseHistoryEntry {
  exerciseNumber: number;
  formulaString: string; // e.g. "(5 - 4 صحيح - 1 خطأ = 80%)"
  percentage: number;
}

export interface MatchingHistoryItem {
  id: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  lessonSubject: string;
  completionStatus: string;
  exercises: MatchingExerciseHistoryEntry[];
}

export type DictationQuestionType =
  | 'letters_word'
  | 'letters_sentence'
  | 'words_sentence'
  | 'fill_letter'
  | 'fill_word';

export interface DictationExercise {
  id: string;
  exerciseNumber: number;
  questionText: string; // Col 1: نص | صورة:رابط | صوت:رابط
  scrambledPool: string; // Col 2: الحروف / الحروف المتصلة / الكلمات المشتتة
  correctAnswer: string; // Col 3: الإجابة الصحيحة (تقبل |...| للفراغ الناقص)
  settingsString?: string; // Col 4: الإعدادات
  inputMode?: 'voice_only' | 'both'; // صوت فقط أو صوت وفأرة
  lockOnMistake?: boolean; // لا يمكن التراجع (true) أو إتاحة المحاولة (false)
  durationSeconds?: number; // مدة تسجيل الصوت بالثواني (افتراضياً 5)
  allowRetry?: boolean; // السماح بإعادة التمرين بعد التسجيل (افتراضي true)
  maxRetries?: number; // الحد الأقصى لعدد محاولات الإعادة بعد التسجيل (افتراضي 3، 0 = منع الإعادة، -1 = غير محدود)
}

export interface DictationLessonSubject {
  id: string;
  subjectName: string;
  exercises: DictationExercise[];
}

export interface DictationExerciseHistoryEntry {
  exerciseNumber: number;
  formulaString: string;
  percentage: number;
}

export interface DictationHistoryItem {
  id: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  lessonSubject: string;
  completionStatus: string;
  exercises: DictationExerciseHistoryEntry[];
}

export interface WritingExerciseHistoryEntry {
  slotIndex: number;
  category: string;
  title: string;
  imageUrl?: string;
  score: number;
  details?: string;
}

export interface WritingHistoryItem {
  id: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  topic: string;
  completionStatus: string;
  exercises: WritingExerciseHistoryEntry[];
}

export type CatchQuestionType = DictationQuestionType;

export interface CatchExercise {
  id: string;
  exerciseNumber: number;
  questionText: string; // Col 1: نص | صورة:رابط | صوت:رابط
  scrambledPool: string; // Col 2: الحروف / الحروف المتصلة / الكلمات المشتتة
  correctAnswer: string; // Col 3: الإجابة الصحيحة (تقبل |...| للفراغ الناقص)
  settingsString?: string; // Col 4: الإعدادات (تراجع / إعادة ...)
  lockOnMistake?: boolean; // لا يمكن التراجع (true) أو إتاحة المحاولة (false)
  allowRetry?: boolean; // السماح بإعادة التمرين بعد التسجيل (افتراضي true)
  maxRetries?: number; // الحد الأقصى لمحاولات الإعادة (افتراضي 3، 0 = منع، -1 = غير محدود)
}

export interface CatchLessonSubject {
  id: string;
  subjectName: string;
  exercises: CatchExercise[];
}

export interface CatchExerciseHistoryEntry {
  exerciseNumber: number;
  formulaString: string;
  percentage: number;
}

export interface CatchHistoryItem {
  id: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  lessonSubject: string;
  completionStatus: string;
  exercises: CatchExerciseHistoryEntry[];
}

export type PdfReleaseControlMode =
  | 'always_on'
  | 'always_off'
  | 'after_date'
  | 'on_completion';

export type PdfFontFamily = 'Cairo' | 'Amiri' | 'Aref Ruqaa';
export type PdfTextAlign = 'right' | 'center' | 'left';
export type PdfLanguageMode = 'auto' | 'ar' | 'th' | 'en';
export type PdfCertificateExportMode = 'single' | 'dual_separate' | 'bilingual_one_page';

export interface PdfSignatureConfig {
  id: string;
  title: string;
  url: string;
  width: number;
  freePosition?: boolean;
  posX?: number;
  posY?: number;
}

export interface PdfStampConfig {
  id: string;
  title: string;
  url: string;
  width: number;
  freePosition?: boolean;
  posX?: number;
  posY?: number;
}

export interface PdfProgramReleaseOverride {
  releaseMode: PdfReleaseControlMode;
  releaseDate?: string;
}

export interface PdfReportSectionsConfig {
  overallSummary: boolean;
  encouragement: boolean;
  attendance: boolean;
  scheduleProgress: boolean;
  pronunciation: boolean;
  matching: boolean;
  dictation: boolean;
  writing: boolean;
  catchAr: boolean;
  video: boolean;
  liveBroadcast?: boolean;
}

export interface PdfCertStudentPhotoConfig {
  enabled: boolean;
  posX: number; // % from left (0 - 100)
  posY: number; // % from top (0 - 100)
  width: number; // px
  height: number; // px
  shape: 'rounded' | 'circle' | 'square';
  borderWidth: number; // px
  borderColor: string;
}

export interface PdfCertificateConfig {
  enabled: boolean;
  orientation: 'landscape' | 'portrait';
  backgroundUrl: string;
  frameUrl: string;
  showDefaultBorder?: boolean;
  footerImageUrl: string;
  footerImageHeight: number;
  subjectText: string;
  subjectTextTh?: string;
  subjectTextEn?: string;
  subjectFontSize: number;
  subjectFontSizeTh?: number;
  subjectFontSizeEn?: number;
  subjectAlign: PdfTextAlign;
  subjectAlignTh?: PdfTextAlign;
  subjectAlignEn?: PdfTextAlign;
  subjectFontFamily: PdfFontFamily;
  subjectColor: string;
  subjectOffsetY?: number;
  bodyText: string;
  bodyTextTh?: string;
  bodyTextEn?: string;
  bodyFontSize: number;
  bodyFontSizeTh?: number;
  bodyFontSizeEn?: number;
  bodyAlign: PdfTextAlign;
  bodyAlignTh?: PdfTextAlign;
  bodyAlignEn?: PdfTextAlign;
  bodyFontFamily: PdfFontFamily;
  bodyColor: string;
  bodyOffsetY?: number;
  bilingualSecondLang?: 'th' | 'en';
  bilingualSecondSubjectText?: string;
  bilingualSecondBodyText?: string;
  bilingualSecondOffsetY?: number;
  bilingualSecondFontSize?: number;
  marginTop: number;
  marginSide: number;
  marginBottom: number;
  signatures: PdfSignatureConfig[];
  stamps: PdfStampConfig[];
  studentPhoto: PdfCertStudentPhotoConfig;
  handwrittenNameHeight: number;
  handwrittenNameMaxWidth: number;
  samplePhotoUrl?: string;
  sampleHandwrittenNameUrl?: string;
}

export interface PdfEmailExportConfig {
  reportSubject: string;
  reportSubjectTh?: string;
  reportSubjectEn?: string;
  reportBody: string;
  reportBodyTh?: string;
  reportBodyEn?: string;
  certSubject: string;
  certSubjectTh?: string;
  certSubjectEn?: string;
  certBody: string;
  certBodyTh?: string;
  certBodyEn?: string;
  bothSubject?: string;
  bothSubjectTh?: string;
  bothSubjectEn?: string;
  bothBody?: string;
  bothBodyTh?: string;
  bothBodyEn?: string;
  attachPdf: boolean;
  sendTelegramNotification?: boolean;
  telegramMessageTemplate?: string;
  telegramMessageTemplateTh?: string;
  telegramMessageTemplateEn?: string;
  useTelegramBotTemplate?: boolean;
  attachPdfInTelegram?: boolean;
  defaultExportLangMode?: PdfLanguageMode;
  defaultCertExportMode?: PdfCertificateExportMode;
  defaultCertDualLang?: 'th' | 'en';
}

export interface PdfCustomReportPage {
  id: string;
  position: 'before' | 'after';
  enabled: boolean;
  pageType?: 'text_and_image' | 'image_only' | 'certificate';
  title: string;
  titleTh?: string;
  titleEn?: string;
  bodyText: string;
  bodyTextTh?: string;
  bodyTextEn?: string;
  imageUrl: string;
  backgroundUrl?: string;
  imageLayout?: 'top' | 'background' | 'full';
  imageFit?: 'contain' | 'cover';
  titleColor?: string;
  textColor?: string;
  textAlign?: PdfTextAlign;
  fontFamily?: PdfFontFamily;
}

export interface PdfReportSettings {
  allowStudentFullReport: boolean;
  allowStudentCertificate: boolean;
  showReportButtonWhenEnded?: boolean;
  showCertificateButtonWhenEnded?: boolean;
  releaseMode: PdfReleaseControlMode;
  releaseDate: string;
  programReleaseOverrides: Record<string, PdfProgramReleaseOverride>;
  studentAllowOverrides: Record<string, 'allow' | 'deny'>;
  backgroundUrl: string;
  watermarkOpacity?: number;
  tableBackgroundUrl?: string;
  tableBackgroundOpacity?: number;
  logoUrl: string;
  headerTitle: string;
  headerTitleTh?: string;
  headerTitleEn?: string;
  headerSubtitle: string;
  headerSubtitleTh?: string;
  headerSubtitleEn?: string;
  footerNote: string;
  footerNoteTh?: string;
  footerNoteEn?: string;
  reportUiTranslations?: Record<string, { ar?: string; th?: string; en?: string }>;
  coverImageBeforeUrl: string;
  closingImageAfterUrl: string;
  customPages?: PdfCustomReportPage[];
  accentColor: 'emerald' | 'indigo' | 'amber' | 'slate';
  includeSections: PdfReportSectionsConfig;
  certificate: PdfCertificateConfig;
  certificateOverrides?: Record<string, PdfCertificateConfig>;
  emailConfig?: PdfEmailExportConfig;
}

export type PortalSectionType =
  | 'announcement'
  | 'hero'
  | 'about'
  | 'programs'
  | 'gallery'
  | 'videos'
  | 'contact'
  | 'store_slot';

export type PortalSocialIconKey =
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'line'
  | 'whatsapp'
  | 'telegram'
  | 'tiktok'
  | 'x'
  | 'globe'
  | 'custom';

export interface PortalSocialChannel {
  id: string;
  appName: string;
  iconKey: PortalSocialIconKey;
  iconUrl?: string;
  url: string;
  enabled: boolean;
  sortOrder: number;
  showInContact?: boolean;
  showInFooter?: boolean;
}

export interface PortalUiTextEntry {
  ar: string;
  en: string;
  th: string;
  visible?: boolean;
}

export type PortalItemActionType =
  | 'none'
  | 'scroll_section'
  | 'external_url'
  | 'open_register'
  | 'open_program_request';

export type PortalProgramCardColorTheme =
  | 'white'
  | 'emerald'
  | 'blue'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'teal'
  | 'orange'
  | 'slate_dark'
  | (string & {});

export interface PortalCustomCardColor {
  id: string;
  label: string;
  bgHex: string;
  accentHex?: string;
  isDark?: boolean;
}

export type PortalProgramEnrollmentMode = 'open' | 'announcement' | 'waitlist';
export type PortalProgramPostStartAction = 'announcement_ended' | 'waitlist_next' | 'keep_open';
export type PortalProgramDurationUnit = 'days' | 'weeks' | 'months';
export type PortalProgramFilterRule =
  | 'all'
  | 'online_live'
  | 'in_person'
  | 'recorded'
  | 'free'
  | 'offers'
  | 'custom';

export interface PortalProgramFilterTab {
  id: string;
  label: string;
  labelEn?: string;
  labelTh?: string;
  rule: PortalProgramFilterRule;
  enabled: boolean;
  sortOrder: number;
}

export interface PortalSectionConfig {
  key: PortalSectionType;
  label: string;
  labelEn?: string;
  labelTh?: string;
  enabled: boolean;
  sortOrder: number;
}

export interface PortalContentItem {
  id: string;
  section: PortalSectionType;
  title: string;
  titleEn?: string;
  titleTh?: string;
  subtitle?: string;
  subtitleEn?: string;
  subtitleTh?: string;
  description: string;
  descriptionEn?: string;
  descriptionTh?: string;
  mediaUrl?: string;
  galleryImages?: string[];
  thumbnailUrl?: string;
  chatThumbnailUrl?: string;
  linkUrl?: string;
  linkLabel?: string;
  linkLabelEn?: string;
  linkLabelTh?: string;
  badgeText?: string;
  badgeTextEn?: string;
  badgeTextTh?: string;
  metaPrimary?: string;
  metaPrimaryEn?: string;
  metaPrimaryTh?: string;
  metaSecondary?: string;
  metaSecondaryEn?: string;
  metaSecondaryTh?: string;
  actionType?: PortalItemActionType;
  slug?: string;
  targetProgramId?: string;
  targetClassroomId?: string;
  targetClassroomName?: string;
  enabled: boolean;
  sortOrder: number;
  // حقول التسويق داخل المتجر والصفحة العامة (تطبق على بطاقات البرامج section === 'programs' كمصدر حقيقة موحد)
  showOnHome?: boolean;
  showInStore?: boolean;
  cardColorTheme?: PortalProgramCardColorTheme;
  price?: number;
  compareAtPrice?: number | null;
  format?: StoreTrainingFormat;
  duration?: string;
  durationEn?: string;
  durationTh?: string;
  durationValue?: string;
  durationUnit?: PortalProgramDurationUnit;
  startDate?: string;
  startDateEn?: string;
  startDateTh?: string;
  instructor?: string;
  instructorEn?: string;
  instructorTh?: string;
  seatsTotal?: number;
  seatsLeft?: number;
  showSeats?: boolean;
  enrollmentMode?: PortalProgramEnrollmentMode;
  postStartAction?: PortalProgramPostStartAction;
  announcementMessage?: string;
  announcementMessageEn?: string;
  announcementMessageTh?: string;
  filterTabIds?: string[];
  syllabus?: string[];
  syllabusEn?: string[];
  syllabusTh?: string[];
  recommendedProductIds?: string[];
}

export interface PortalSettingsConfig {
  academyName: string;
  academyNameEn?: string;
  academyNameTh?: string;
  academyTagline: string;
  academyTaglineEn?: string;
  academyTaglineTh?: string;
  showHeroOverlay?: boolean;
  logoUrl?: string;
  heroTitle: string;
  heroTitleEn?: string;
  heroTitleTh?: string;
  heroSubtitle: string;
  heroSubtitleEn?: string;
  heroSubtitleTh?: string;
  heroMediaUrl?: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementTextEn?: string;
  announcementTextTh?: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  contactHours: string;
  telegramBotUsername: string;
  whatsappUrl?: string;
  socialChannels: PortalSocialChannel[];
  stage1DefaultProgramId: string;
  stage1BannerTitle: string;
  stage1BannerTitleEn?: string;
  stage1BannerTitleTh?: string;
  stage1BannerBody: string;
  stage1BannerBodyEn?: string;
  stage1BannerBodyTh?: string;
  adminNotificationEmail?: string;
  sendStudentWelcomeEmail?: boolean;
  notifyAdminTelegramOnRegister: boolean;
  notifyStudentTelegramOnTransfer: boolean;
  registrationIdMode?: 'random' | 'sequential';
  registrationIdLength?: number;
  showStoreNavSlot: boolean;
  storeSlotTitle: string;
  storeSlotTitleEn?: string;
  storeSlotTitleTh?: string;
  storeSlotNote: string;
  storeSlotNoteEn?: string;
  storeSlotNoteTh?: string;
  uiTexts: Record<string, PortalUiTextEntry>;
  sections: PortalSectionConfig[];
  programFilterTabs?: PortalProgramFilterTab[];
  customCardColors?: PortalCustomCardColor[];
  hiddenPresetCardColors?: string[];
  dismissedSimilarityKeys?: string[];
  blockedDevices?: string[];
  blockedContacts?: BlockedContactEntry[];
  accessShareImageUrl?: string;
  registerShareImageUrl?: string;
}

export interface BlockedContactEntry {
  type: 'phone' | 'email' | 'social';
  value: string;
  displayValue?: string;
  studentName?: string;
  blockedAt?: string;
}

export interface PortalPublicData {
  settings: PortalSettingsConfig;
  items: PortalContentItem[];
}

export type RegistrationQuestionType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'phone'
  | 'email'
  | 'select'
  | 'file'
  | 'social_channels';

export interface RegistrationQuestion {
  id: string;
  label: string;
  labelEn?: string;
  labelTh?: string;
  description?: string;
  descriptionEn?: string;
  descriptionTh?: string;
  type: RegistrationQuestionType;
  required: boolean;
  options?: string[];
  optionsEn?: string[];
  optionsTh?: string[];
  placeholder?: string;
  placeholderEn?: string;
  placeholderTh?: string;
  guideUrl?: string;
  enabled: boolean;
  sortOrder: number;
}

export type RegistrationStage = 'stage1_default' | 'stage2_assigned' | 'paused';

export interface RegistrationAttachment {
  questionId: string;
  questionLabel: string;
  url: string;
}

export interface RegistrationSubmissionRecord {
  rowIndex?: number;
  submittedAt: string;
  registrationId: string;
  studentName: string;
  programId: string;
  programName?: string;
  classroomId?: string;
  classroomName?: string;
  stage: RegistrationStage;
  status: string;
  telegramUsername?: string;
  email?: string;
  phone?: string;
  preferredLang?: 'ar' | 'th' | 'en';
  answers: Record<string, string>;
  attachments: RegistrationAttachment[];
  adminNotes?: string;
  deviceId?: string;
  location?: string;
}

export type ProgramRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ProgramRequestRecord {
  rowIndex?: number;
  requestId: string;
  requestedAt: string;
  registrationId: string;
  studentName: string;
  currentProgramId?: string;
  targetProgramCardId: string;
  targetProgramTitle: string;
  targetProgramId?: string;
  targetClassroomId?: string;
  targetClassroomName?: string;
  status: ProgramRequestStatus;
  statusLabel: string;
  studentNote?: string;
  adminNotes?: string;
  // بيانات إضافية عند التسجيل من المتجر (مدفوع أو مجاني)
  phone?: string;
  telegramUsername?: string;
  email?: string;
  paymentMethod?: 'cod' | 'bank_transfer' | 'free';
  bankReference?: string;
  pricePaid?: number;
  source?: 'portal' | 'store';
  isWaitlist?: boolean;
}

// =========================================================================
// أنواع المتجر الإلكتروني (Storefront & Store Admin - متجر_*)
// =========================================================================

export type StoreOrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type StorePaymentMethod = 'direct_contact' | 'cod' | 'bank_transfer' | 'cash';
export type StoreCouponDiscountType = 'percent' | 'fixed';
export type StoreTrainingFormat = 'online_live' | 'in_person' | 'recorded';

export type StoreOrderContactChannelType = 'line' | 'whatsapp' | 'telegram' | 'facebook';
export type StoreFeatureCardIcon =
  | 'truck'
  | 'graduation'
  | 'message'
  | 'sparkles'
  | 'shield'
  | 'award'
  | 'clock'
  | 'package'
  | 'star'
  | 'globe';

export interface StoreFeatureCard {
  id: string;
  icon: StoreFeatureCardIcon;
  title: string;
  title_th?: string;
  title_en?: string;
  description: string;
  description_th?: string;
  description_en?: string;
  is_active?: boolean;
}

export interface StoreSubscriberDiscountConfig {
  enabled: boolean;
  discount_type: StoreCouponDiscountType;
  discount_value: number;
  min_order: number;
  min_order_scope?: 'eligible_items' | 'order_subtotal';
  product_ids?: string[];
  free_shipping?: boolean;
  max_uses: number;
  used_count: number;
  expires_at: string;
}

export interface StoreProductVariantOption {
  label: string;
  label_th?: string;
  label_en?: string;
  price?: number | null;
  stock?: number | null;
  image_url?: string;
}

export interface StoreProductCustomOption {
  id: string;
  label: string;
  label_th?: string;
  label_en?: string;
  fee: number;
  note?: string;
  note_th?: string;
  note_en?: string;
  requires_input?: boolean;
  required?: boolean;
  max_length?: number;
}

export interface StoreCartCustomSelection {
  id: string;
  label: string;
  fee: number;
  input_text?: string;
}

export interface StoreSettings {
  store_name: string;
  store_name_th?: string;
  store_name_en?: string;
  store_logo_url?: string;
  store_tagline?: string;
  store_tagline_th?: string;
  store_tagline_en?: string;
  currency: string;
  default_delivery_fee: number;
  free_shipping_min: number;
  whatsapp: string;
  telegram_username: string;
  line_url?: string;
  bank_name: string;
  bank_account_name: string;
  bank_iban: string;
  cod_enabled: boolean;
  bank_transfer_enabled: boolean;
  announcement_text: string;
  announcement_text_th?: string;
  announcement_text_en?: string;
  ui_translations_json?: string;
  feature_cards_json?: string;
  subscriber_discount_json?: string;
  privacy_policy_text?: string;
  privacy_policy_text_th?: string;
  privacy_policy_text_en?: string;
  notify_telegram_on_order: boolean;
  show_in_public_portal?: boolean;
}

export interface StoreCategory {
  id: string;
  name: string;
  name_th?: string;
  name_en?: string;
  slug: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
}

export interface StoreProduct {
  id: string;
  category_id: string;
  name: string;
  name_th?: string;
  name_en?: string;
  sku: string;
  description: string;
  description_th?: string;
  description_en?: string;
  price: number;
  cost_price?: number | null;
  compare_at_price: number | null;
  stock: number;
  image_url: string;
  gallery_urls: string[];
  video_url?: string;
  variants: StoreProductVariantOption[];
  custom_text_enabled?: boolean;
  custom_text_label?: string;
  custom_text_label_th?: string;
  custom_text_label_en?: string;
  custom_text_required?: boolean;
  custom_text_max_length?: number;
  custom_text_fee?: number;
  custom_options?: StoreProductCustomOption[];
  sort_order?: number;
  promo_enabled?: boolean;
  promo_price?: number | null;
  promo_starts_at?: string;
  promo_ends_at?: string;
  promo_show_countdown?: boolean;
  promo_label?: string;
  promo_label_th?: string;
  promo_label_en?: string;
  is_featured: boolean;
  show_on_home?: boolean;
  free_shipping?: boolean;
  animate_image?: boolean;
  is_active: boolean;
  created_at: string;
}

export interface StoreBanner {
  id: string;
  title: string;
  title_th?: string;
  title_en?: string;
  subtitle: string;
  subtitle_th?: string;
  subtitle_en?: string;
  image_url: string;
  slides?: string[];
  animate_slides?: boolean;
  starts_at?: string;
  ends_at?: string;
  primary_btn_label?: string;
  primary_btn_label_th?: string;
  primary_btn_label_en?: string;
  secondary_btn_label?: string;
  secondary_btn_label_th?: string;
  secondary_btn_label_en?: string;
  link_url: string;
  sort_order: number;
  is_primary?: boolean;
  is_active: boolean;
}

export interface StoreCityZone {
  id: string;
  name: string;
  name_th?: string;
  name_en?: string;
  delivery_fee: number;
  estimated_days: string;
  estimated_days_th?: string;
  estimated_days_en?: string;
  free_shipping_min: number;
  is_active: boolean;
}

export interface StoreCoupon {
  id: string;
  code: string;
  discount_type: StoreCouponDiscountType;
  discount_value: number;
  min_order: number;
  min_order_scope?: 'eligible_items' | 'order_subtotal';
  product_ids?: string[];
  free_shipping?: boolean;
  max_uses: number;
  used_count: number;
  expires_at: string;
  is_active: boolean;
}

export interface StoreOrderItem {
  product_id: string;
  name: string;
  sku: string;
  variant: string;
  custom_text?: string;
  custom_fee?: number;
  qty: number;
  unit_price: number;
  cost_price?: number | null;
  line_total: number;
}

export interface StoreOrder {
  id: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_city: string;
  customer_address: string;
  telegram_username: string;
  payment_method: StorePaymentMethod;
  bank_reference: string;
  coupon_code: string;
  discount_amount: number;
  subscriber_id?: string;
  subscriber_discount?: number;
  admin_discount?: number;
  admin_discount_reason?: string;
  order_source?: 'online' | 'pos';
  cashier_name?: string;
  amount_paid?: number;
  change_given?: number;
  contact_channels?: Partial<Record<StoreOrderContactChannelType, string>>;
  is_hidden?: boolean;
  items: StoreOrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: StoreOrderStatus;
  notes: string;
}

export interface StoreExpense {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  recorded_by?: string;
  created_at: string;
}

export interface StoreCartEntry {
  key: string;
  product: StoreProduct;
  variant: string;
  custom_text?: string;
  custom_fee?: number;
  custom_selections?: StoreCartCustomSelection[];
  qty: number;
}

export interface StorePublicData {
  settings: StoreSettings;
  categories: StoreCategory[];
  products: StoreProduct[];
  banners: StoreBanner[];
  cities: StoreCityZone[];
  coupons: StoreCoupon[];
  orders: StoreOrder[];
  expenses?: StoreExpense[];
}

// =========================
// TEACHER MARKING & BATCH CORRECTION MODULE (التصحيح والمتابعة)
// =========================
export type MarkingExerciseType = 'writing' | 'pronunciation' | 'video' | 'dictation';
export type MarkingStatus = 'pending' | 'corrected' | 'retry';

export type MarkingPresetScope = 'board' | 'audio' | 'both';
export type MarkingSaveMode =
  | 'full'
  | 'image_only'
  | 'audio_only'
  | 'append_image'
  | 'append_audio'
  | 'append_both';

export type MarkingTargetLang = 'ar' | 'th' | 'en';
export type CloudinaryVideoQuality = 'standard' | 'high' | 'fhd';
export type CloudinaryPlaybackQuality = 'best' | 'good';

export interface MarkingPresetText {
  id: string;
  text: string;
  textTh?: string;
  textEn?: string;
  category?: 'positive' | 'correction' | 'general';
  scope?: MarkingPresetScope;
}

export interface MarkingSticker {
  id: string;
  label: string;
  labelTh?: string;
  labelEn?: string;
  symbol: string;
  imageUrl?: string;
  color?: string;
  kind?: 'positive' | 'correction' | 'stamp';
  scope?: MarkingPresetScope;
}

export interface WatermarkSettings {
  enabled: boolean;
  logoUrl: string;
  opacity: number;
  sizeFactor: number;
  logoPosition: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'center';
  textPrefix: string;
  fontSize: number;
  textPosition: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'center';
  textBgOpacity: number;
}

export type VideoStorageProvider = 'drive' | 'cloudinary';

export interface MarkingConfig {
  videoStorageProvider?: VideoStorageProvider;
  driveRecordQuality?: CloudinaryVideoQuality;
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
  cloudinaryFolder: string;
  cloudinaryRecordQuality?: CloudinaryVideoQuality;
  cloudinaryPlaybackQuality?: CloudinaryPlaybackQuality;
  teacherTelegramChatId: string;
  notifyTeacherOnSubmission: boolean;
  notifyStudentOnCorrection: boolean;
  portalBaseUrl?: string;
  teacherSubmissionTemplate?: string;
  studentCorrectionTemplate?: string;
  presetTexts?: MarkingPresetText[];
  stickers?: MarkingSticker[];
  watermark?: WatermarkSettings;
}

export interface MarkingMediaFileItem {
  id: string;
  name: string;
  url: string;
  mimeType?: string;
  size?: number;
  createdAt?: string;
  source: 'drive' | 'cloudinary' | 'sheet';
  folderKind?: 'teacher' | 'student';
  mediaKind: 'video' | 'audio' | 'image' | 'pdf' | 'other';
  publicId?: string;
  cloudinaryResourceType?: 'video' | 'image' | 'raw';
  referencedIn?: Array<{
    submissionKey: string;
    studentName: string;
    studentId?: string;
    itemTitle: string;
  }>;
}

export interface TeacherCorrectionRecord {
  id: string;
  submissionKey: string;
  exerciseType: MarkingExerciseType;
  studentId: string;
  studentName: string;
  lessonSubject: string;
  itemTitle: string;
  status: MarkingStatus;
  score?: number;
  ratingLabel?: string;
  notes: string;
  correctedImageUrl?: string;
  additionalImages?: string[];
  teacherAudioUrl?: string;
  teacherAudios?: string[];
  teacherVideoUrl?: string;
  teacherVideos?: string[];
  stickerSymbol?: string;
  stickerLabel?: string;
  // Independent Image Correction fields
  imageStatus?: MarkingStatus;
  imageScore?: number | string;
  imageRatingLabel?: string;
  imageNotes?: string;
  imageStickerSymbol?: string;
  imageStickerLabel?: string;
  imageLinks?: string[];
  // Independent Audio Correction fields
  audioStatus?: MarkingStatus;
  audioScore?: number | string;
  audioRatingLabel?: string;
  audioNotes?: string;
  audioStickerSymbol?: string;
  audioStickerLabel?: string;
  audioLinks?: string[];
  saveMode?: MarkingSaveMode;
  teacherName?: string;
  allowRetry?: boolean;
  updatedAt: string;
  telegramNotified?: boolean;
}

export interface UnifiedMarkingSubmission {
  submissionKey: string;
  exerciseType: MarkingExerciseType;
  studentId: string;
  studentName: string;
  programId?: string;
  programName?: string;
  classroomId?: string;
  classroomName?: string;
  lessonId?: string;
  lessonSubject: string;
  itemTitle: string;
  slotIndex?: number;
  timestamp: string;
  studentScore?: number;
  videoScore?: number;
  answeredQuestions?: Record<string, unknown>;
  studentGrade?: string;
  studentDetails?: string;
  studentImageUrl?: string;
  studentAudioUrl?: string;
  referenceImageUrl?: string;
  referenceAudioUrl?: string;
  referenceAutoReadText?: string;
  correction?: TeacherCorrectionRecord | null;
}

export interface StudentAchievementModuleItem {
  title: string;
  score?: number;
  status?: string;
}

export interface StudentAchievementModule {
  key: 'video' | 'pronunciation' | 'matching' | 'dictation' | 'writing' | 'catch';
  label: string;
  totalLessons: number;
  completedLessons: number;
  pendingLessons: number;
  averageScore: number | null;
  completedItems: StudentAchievementModuleItem[];
  pendingItems: string[];
}

export interface StudentVideoQuizSummaryItem {
  lessonId: string;
  lessonTitle: string;
  topic: string;
  completed: string;
  videoScore: number;
  answeredCount: number;
  totalQuestions: number;
  hasImage: boolean;
  hasAudio: boolean;
  updatedAt: string;
}

export interface StudentAchievementSummary {
  studentId: string;
  studentName: string;
  generatedAt: string;
  videoQuizDetails: StudentVideoQuizSummaryItem[];
  modules: StudentAchievementModule[];
}

export interface LiveBroadcastAttendanceRecord {
  id?: string;
  sessionId: string;
  dateStr: string;
  rosterSource: string;
  programId?: string;
  programName: string;
  classroomId?: string;
  classroomName: string;
  studentKey?: string;
  studentId: string;
  studentName: string;
  preferredLang?: string;
  status: 'حاضر' | 'غائب' | string;
  joinedAt?: string;
  joinedTimeStr: string;
  exercisesSolvedCount: number;
  averageScore: number | null;
  finalEvaluation: string;
  answersDetails: string;
  telegramStatus: string;
  directQuestionsSummary: string;
  videoQuestionsSummary: string;
  quizSummary: string;
  finalResultSummary: string;
  updatedAt?: string;
  syncedAt?: string;
}

export interface LiveBroadcastSettings {
  liveTeachWebAppUrl: string;
  lastSyncAt?: string;
  lastSyncCount?: number;
}
