import { getActiveSheetsWebhookUrl } from './googleSheets';

export type SupportedLang = 'ar' | 'th' | 'en';

export interface TranslationItem {
  id: string; // unique key e.g. 'home_title'
  category: 'home' | 'lessons' | 'practice' | 'matching' | 'dictation' | 'writing' | 'catch' | 'video' | 'schedule' | 'liveBroadcast'; // 1- نافذة التسجيل والرئيسية | 2- صفحة الدروس | 3- تسجيل الصوت والنتائج | 4- تمرين وصل الكلمات (2) | 5- تمرين الإملاء (3) | 6- تمرين الكتابة (4) | 7- تحدي الصيد AR (صيد) | 8- الفيديو التفاعلي (فيديو_الأسئلة) | 9- جدول الدروس (الجدول_اليومي) | 10- حضور البث المباشر
  categoryLabel: string;
  ar: string; // النص العربي الأصلي
  th: string; // الترجمة التايلاندية
  en: string; // الترجمة الإنجليزية
  isSheetLinked?: boolean; // هل النص مرتبط أصلاً بورقة شيت أخرى مثل "الرئيسية"
  sheetSourceNote?: string; // ملاحظة للمستخدم لتعديل الأصل العربي من الورقة المخصصة
}

export const LANGUAGE_OPTIONS: { code: SupportedLang; name: string; nativeName: string; flag: string }[] = [
  { code: 'ar', name: 'العربية', nativeName: 'العربية', flag: '🇸🇦' },
  { code: 'th', name: 'التايلاندية', nativeName: 'ภาษาไทย', flag: '🇹🇭' },
  { code: 'en', name: 'الإنجليزية', nativeName: 'English', flag: '🇬🇧' },
];

export const DEFAULT_TRANSLATIONS: TranslationItem[] = [
  // ==========================================
  // الموضع الأول: نافذة التسجيل والصفحة الرئيسية (home)
  // ==========================================
  {
    id: 'nav_platform_title',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط بعنوان المنصة في ورقة الرئيسية (B3)',
  },
  {
    id: 'nav_smart_eval_badge',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
  },
  {
    id: 'nav_platform_subtitle',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط بوصف المنصة في ورقة الرئيسية (B4)',
  },
  {
    id: 'nav_lessons_menu',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'دروس',
    th: 'บทเรียน',
    en: 'Lessons',
  },
  {
    id: 'nav_pronunciation_training',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تدريب النطق',
    th: 'ฝึกออกเสียง',
    en: 'Pronunciation Training',
  },
  {
    id: 'nav_matching_exercises',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تمارين الوصل',
    th: 'แบบฝึกหัดจับคู่',
    en: 'Matching Exercises',
  },
  {
    id: 'nav_dictation_exercise',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تمرين الإملاء',
    th: 'แบบฝึกหัดสะกดคำ',
    en: 'Dictation Exercise',
  },
  {
    id: 'nav_writing_exercise',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تمرين الكتابة',
    th: 'แบบฝึกหัดการเขียน',
    en: 'Writing Exercise',
  },
  {
    id: 'nav_catch_exercise',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تحدي الصيد (AR)',
    th: 'ท้าทายจับตัวอักษร (AR)',
    en: 'AR Catch Challenge',
  },
  {
    id: 'nav_open_lessons',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تدريب النطق',
    th: 'ฝึกออกเสียง',
    en: 'Pronunciation Training',
  },
  {
    id: 'nav_student_login',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'دخول المشترك',
    th: 'เข้าสู่ระบบผู้เรียน',
    en: 'Student Login',
  },
  {
    id: 'nav_eval_history',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'سجل التقييمات والإنجاز',
    th: 'บันทึกการประเมินและความสำเร็จ',
    en: 'Evaluation & Achievement Log',
  },
  {
    id: 'nav_logout',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تسجيل الخروج',
    th: 'ออกจากระบบ',
    en: 'Logout',
  },
  {
    id: 'home_badge',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
  },
  {
    id: 'home_card_title',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط ببطاقة ورقة الرئيسية (B23)',
  },
  {
    id: 'home_card_subtitle',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط بوصف بطاقة ورقة الرئيسية (B24)',
  },
  {
    id: 'home_card_extra1',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط بالنص الإضافي 1 في ورقة الرئيسية (B25)',
  },
  {
    id: 'home_card_extra2',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط بالنص الإضافي 2 في ورقة الرئيسية (B26)',
  },
  {
    id: 'home_card_extra3',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '',
    th: '',
    en: '',
    isSheetLinked: true,
    sheetSourceNote: 'مرتبط بالنص الإضافي 3 في ورقة الرئيسية (B27)',
  },
  {
    id: 'home_start_btn',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'ابدأ التدريب الآن مجاناً 🚀',
    th: 'เริ่มฝึกฝนตอนนี้ฟรี 🚀',
    en: 'Start Practice Now Free 🚀',
  },
  {
    id: 'home_guide_btn',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'دليل ومواصفات المنصة',
    th: 'คู่มือและข้อมูลจำเพาะ',
    en: 'Platform Guide',
  },
  {
    id: 'login_modal_title',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تسجيل دخول المشترك',
    th: 'เข้าสู่ระบบผู้เรียน',
    en: 'Student Registration / Login',
  },
  {
    id: 'login_modal_desc',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'سجّل اسمك ورقمك لتوثيق إنجازاتك في ورقة الدرجات (answers 1)',
    th: 'กรอกชื่อและรหัสของคุณเพื่อบันทึกผลการเรียนลงในชีต answers 1',
    en: 'Enter your name and ID to record your achievements in answers 1',
  },
  {
    id: 'login_name_label',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'اسم المشترك:',
    th: 'ชื่อผู้เรียน:',
    en: 'Student Name:',
  },
  {
    id: 'login_id_label',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'رقم المشترك (ID) أو رقم الجوال:',
    th: 'รหัสผู้เรียน (ID) หรือเบอร์โทรศัพท์:',
    en: 'Student ID or Mobile Number:',
  },
  {
    id: 'login_submit_btn',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'تسجيل ومتابعة التدريب',
    th: 'ลงทะเบียนและเริ่มฝึกฝน',
    en: 'Register & Continue Practice',
  },
  {
    id: 'stats_modal_title',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'سجل إنجازات وتقييمات المشترك',
    th: 'บันทึกความสำเร็จและการประเมินของผู้เรียน',
    en: 'Student Achievements & Evaluation Log',
  },

  // ==========================================
  // الموضع الثاني: صفحة الدروس (lessons)
  // ==========================================
  {
    id: 'lessons_modal_title',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'فهرس الدروس والكلمات',
    th: 'ดัชนีบทเรียนและคำศัพท์',
    en: 'Lessons & Vocabulary Index',
  },
  {
    id: 'lessons_modal_desc',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'اختر الدرس أو الموضوع للتدرب على كلماته ونطقه',
    th: 'เลือกบทเรียนหรือหัวข้อเพื่อฝึกออกเสียงคำศัพท์',
    en: 'Select a lesson or subject to practice pronunciation',
  },
  {
    id: 'lessons_filter_all',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'الكل',
    th: 'ทั้งหมด',
    en: 'All',
  },
  {
    id: 'lessons_search_placeholder',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'بحث عن كلمة أو حرف...',
    th: 'ค้นหาคำหรือพยัญชนะ...',
    en: 'Search for a word or letter...',
  },
  {
    id: 'lessons_prev_btn',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'السابق',
    th: 'ก่อนหน้า',
    en: 'Previous',
  },
  {
    id: 'lessons_next_btn',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'التالي',
    th: 'ถัดไป',
    en: 'Next',
  },
  {
    id: 'lessons_word_count',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'كلمات',
    th: 'คำ',
    en: 'words',
  },
  {
    id: 'category_letter',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'الحرف',
    th: 'พยัญชนะ',
    en: 'Letter',
  },
  {
    id: 'category_word',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'الكلمة',
    th: 'คำศัพท์',
    en: 'Word',
  },
  {
    id: 'category_sentence',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'الجملة',
    th: 'ประโยค',
    en: 'Sentence',
  },
  {
    id: 'lessons_subject_label',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'موضوع الدرس:',
    th: 'หัวข้อบทเรียน:',
    en: 'Lesson Subject:',
  },
  {
    id: 'lessons_empty_search',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'لا توجد كلمات أو تمارين تطابق البحث في هذا الدرس.',
    th: 'ไม่พบคำศัพท์หรือแบบฝึกหัดที่ตรงกับการค้นหาในบทเรียนนี้',
    en: 'No words or exercises match your search in this lesson.',
  },
  {
    id: 'lessons_total_exercises',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'إجمالي التدريبات: {count} كلمة وتمرين',
    th: 'การฝึกทั้งหมด: {count} คำและแบบฝึกหัด',
    en: 'Total practices: {count} words & exercises',
  },
  {
    id: 'btn_close',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس',
    ar: 'إغلاق',
    th: 'ปิด',
    en: 'Close',
  },

  // ==========================================
  // الموضع الثالث: صفحة تسجيل الصوت والنتائج (practice)
  // ==========================================
  {
    id: 'practice_retry_prompt',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'هل ترغب في إعادة المحاولة وتوثيق تسجيل ودرجة جديدة؟',
    th: 'คุณต้องการบันทึกเสียงใหม่และบันทึกคะแนนใหม่หรือไม่?',
    en: 'Would you like to try again and record a new score?',
  },
  {
    id: 'eval_grade_mastered',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'متقن',
    th: 'เชี่ยวชาญ',
    en: 'Mastered',
  },
  {
    id: 'eval_open_lessons_btn',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'فتح الدروس',
    th: 'เปิดบทเรียน',
    en: 'Open Lessons',
  },
  {
    id: 'practice_listen_btn',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'استمع للصوت',
    th: 'ฟังเสียงต้นแบบ',
    en: 'Listen to Audio',
  },
  {
    id: 'practice_slow_listen_btn',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'بطيء',
    th: 'ช้า',
    en: 'Slow (0.7x)',
  },
  {
    id: 'practice_teacher_audio',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'صوت المعلم',
    th: 'เสียงครูผู้สอน',
    en: "Teacher's Voice",
  },
  {
    id: 'practice_record_btn',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'اضغط وتحدث الآن',
    th: 'กดแล้วพูดเลย',
    en: 'Tap & Speak Now',
  },
  {
    id: 'practice_recording_active',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جاري التسجيل... انطق الكلمة بوضوح',
    th: 'กำลังบันทึกเสียง... กรุณาออกเสียงให้ชัดเจน',
    en: 'Recording... Speak clearly',
  },
  {
    id: 'practice_evaluating',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جاري تحليل النطق والتقييم...',
    th: 'กำลังวิเคราะห์และประเมินการออกเสียง...',
    en: 'Analyzing & Evaluating pronunciation...',
  },
  {
    id: 'practice_submitted_and_locked',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تم التسجيل و التقييم',
    th: 'บันทึกและประเมินผลเรียบร้อยแล้ว',
    en: 'Recorded & Evaluated',
  },
  {
    id: 'practice_score_label',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'درجة النطق',
    th: 'คะแนนการออกเสียง',
    en: 'Pronunciation Score',
  },
  {
    id: 'grade_excellent',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ممتاز',
    th: 'ยอดเยี่ยม',
    en: 'Excellent',
  },
  {
    id: 'grade_very_good',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جيد جداً',
    th: 'ดีมาก',
    en: 'Very Good',
  },
  {
    id: 'grade_good',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جيد',
    th: 'ดี',
    en: 'Good',
  },
  {
    id: 'grade_needs_practice',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'يحتاج تدريب',
    th: 'ต้องฝึกฝنเพิ่มเติม',
    en: 'Needs Practice',
  },
  {
    id: 'practice_makhraj_tip_title',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'مخرج الحرف وكيفية نطقه:',
    th: 'ฐานเกิดเสียงและวิธีการออกเสียง:',
    en: 'Articulation Point & Guidance:',
  },
  {
    id: 'practice_meaning_title',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'المعنى والتوضيح:',
    th: 'ความหมายและคำอธิบาย:',
    en: 'Meaning & Explanation:',
  },
  {
    id: 'practice_detected_text',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ما نطق به المشترك:',
    th: 'เสียงที่ระบบตรวจพบ:',
    en: 'Detected Speech:',
  },
  {
    id: 'practice_re_record_btn',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'إعادة التسجيل',
    th: 'บันทึกเสียงใหม่',
    en: 'Re-record',
  },
  {
    id: 'practice_send_sheets',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'توثيق النتيجة في Google Sheets',
    th: 'บันทึกคะแนนลง Google Sheets',
    en: 'Save score to Google Sheets',
  },
  {
    id: 'eval_score_badge',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الدرجة',
    th: 'คะแนน',
    en: 'Score',
  },
  {
    id: 'eval_theme_excellent',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ممتاز جداً! نطق فصيح ومتقن',
    th: 'ยอดเยี่ยมมาก! การออกเสียงถูกต้องและแม่นยำ',
    en: 'Excellent! Accurate and fluent articulation',
  },
  {
    id: 'eval_theme_very_good',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'نطق جيد جداً!',
    th: 'การออกเสียงดีมาก!',
    en: 'Very Good Pronunciation!',
  },
  {
    id: 'eval_theme_acceptable',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'نطق مقبول مع ملاحظات',
    th: 'การออกเสียงพอใช้ มีข้อควรปรับปรุง',
    en: 'Acceptable pronunciation with notes',
  },
  {
    id: 'eval_theme_needs_practice',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'يحتاج إلى مزيد من التمرين',
    th: 'ต้องฝึกฝนเพิ่มเติม',
    en: 'Needs more practice',
  },
  {
    id: 'eval_target_word_label',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الكلمة المستهدفة:',
    th: 'คำเป้าหมาย:',
    en: 'Target Word:',
  },
  {
    id: 'eval_detected_speech_label',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ما سُمع من النطق:',
    th: 'เสียงที่ระบบตรวจพบ:',
    en: 'Detected Speech:',
  },
  {
    id: 'eval_match_success',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: '✓ نطق مطابق ومقبول',
    th: '✓ ออกเสียงถูกต้องสอดคล้อง',
    en: '✓ Matched and accepted',
  },
  {
    id: 'eval_match_warning',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: '⚠ يحتاج تدقيق في بعض الحروف',
    th: '⚠ ควรระวังบางพยัญชนะ',
    en: '⚠ Check specific letters',
  },
  {
    id: 'eval_listen_teacher',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'استماع لنطق المعلم',
    th: 'ฟังเสียงครูต้นแบบ',
    en: 'Listen to Teacher',
  },
  {
    id: 'eval_listen_student',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'استماع لصوت الطالب المسجل',
    th: 'ฟังเสียงที่บันทึกไว้',
    en: 'Listen to Student',
  },
  {
    id: 'eval_stop_audio',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'إيقاف صوتي',
    th: 'หยุดเสียง',
    en: 'Stop Audio',
  },
  {
    id: 'eval_tab_acoustic',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'مقارنة صوتية',
    th: 'เปรียบเทียบเสียง',
    en: 'Acoustic Match',
  },
  {
    id: 'eval_tab_letters',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تحليل الحروف',
    th: 'วิเคราะห์พยัญชนะ',
    en: 'Letter Breakdown',
  },
  {
    id: 'eval_tab_visual',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'المقارنة المرئية',
    th: 'เปรียบเทียบคลื่นเสียง',
    en: 'Visual Spectrum',
  },
  {
    id: 'eval_mfcc_comparison',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'مقارنة البصمة الصوتية مع تسجيل المعلم:',
    th: 'เปรียบเทียบลายพิมพ์เสียงกับครูผู้สอน:',
    en: 'Voice fingerprint comparison with teacher:',
  },
  {
    id: 'eval_char_match',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تطابق الحروف',
    th: 'ความตรงของตัวอักษร',
    en: 'Letter match',
  },
  {
    id: 'eval_fingerprint_match',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تطابق البصمة',
    th: 'ความตรงของลายพิมพ์เสียง',
    en: 'Fingerprint match',
  },
  {
    id: 'eval_pronunciation_duration',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'زمن النطق',
    th: 'ระยะเวลาออกเสียง',
    en: 'Duration',
  },
  {
    id: 'eval_no_teacher_audio_note',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'لم يُسجل صوت المعلم النموذجي لهذا التمرين بعد. تم التقييم عبر التحليل الفيزيائي المباشر للترددات ومخارج الحروف.',
    th: 'ยังไม่มีเสียงบันทึกของครูต้นแบบสำหรับแบบฝึกหัดนี้ ระบบประเมินด้วยการวิเคราะห์คลื่นความถี่โดยตรง',
    en: 'No teacher model audio registered yet. Evaluated via direct acoustic and phoneme analysis.',
  },
  {
    id: 'eval_voice_power',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'قوة ونقاء الصوت',
    th: 'ความชัดเจนของเสียง',
    en: 'Voice clarity & energy',
  },
  {
    id: 'eval_actual_duration',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'زمن النطق الفعلي',
    th: 'ระยะเวลาออกเสียงจริง',
    en: 'Actual speech duration',
  },
  {
    id: 'eval_elongation_match',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تطابق المدود',
    th: 'ความตรงของสระเสียงยาว',
    en: 'Vowel elongation match',
  },
  {
    id: 'eval_articulation_clarity',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'وضوح المخرج',
    th: 'ความชัดเจนของฐานเกิดเสียง',
    en: 'Articulation clarity',
  },
  {
    id: 'eval_all_letters_sound',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جميع مخارج الحروف الأساسية مكتملة ومطابقة.',
    th: 'ฐานเกิดเสียงพยัญชนะทั้งหมดครบถ้วนและถูกต้อง',
    en: 'All primary letter phonemes are accurate and complete.',
  },
  {
    id: 'eval_articulation_guide',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'إرشاد المخرج الصوتي:',
    th: 'คำแนะนำฐานเกิดเสียง:',
    en: 'Articulation guidance:',
  },
  {
    id: 'eval_vowel_accuracy',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'دقة الحركات والمدود:',
    th: 'ความถูกต้องของสระและเสียงยาว:',
    en: 'Vowels & diacritics accuracy:',
  },
  {
    id: 'eval_letter_sound',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: '✓ سليم',
    th: '✓ ถูกต้อง',
    en: '✓ Sound',
  },
  {
    id: 'eval_letter_needs_work',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: '⚠ يحتاج ضبط',
    th: '⚠ ต้องปรับปรุง',
    en: '⚠ Needs work',
  },
  {
    id: 'eval_submitting_audio',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جارٍ رفع الصوت وتوثيق الدرجة... ⏳',
    th: 'กำลังอัปโหลดเสียงและบันทึกคะแนน... ⏳',
    en: 'Uploading audio and saving score... ⏳',
  },
  {
    id: 'eval_submit_success',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تم إرسال إجابتك واعتمادها بنجاح! ✅',
    th: 'ส่งคำตอบและรับรองผลเรียบร้อยแล้ว! ✅',
    en: 'Your answer was submitted and approved! ✅',
  },
  {
    id: 'eval_repetitions_label',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'التكرار:',
    th: 'การทำซ้ำ:',
    en: 'Repetitions:',
  },
  {
    id: 'eval_difficulty_easy',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'سهل 🟢',
    th: 'ง่าย 🟢',
    en: 'Easy 🟢',
  },
  {
    id: 'eval_difficulty_medium',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'متوسط 🟡',
    th: 'ปานกลาง 🟡',
    en: 'Medium 🟡',
  },
  {
    id: 'eval_difficulty_hard',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'متقدم 🔴',
    th: 'ขั้นสูง 🔴',
    en: 'Advanced 🔴',
  },
  {
    id: 'practice_makhraj_how_to',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: '💡 كيف تنطق هذا الحرف؟',
    th: '💡 วิธีออกเสียงพยัญชนะนี้?',
    en: '💡 How to pronounce this letter?',
  },
  {
    id: 'practice_harakat_label',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الحركات:',
    th: 'สระ:',
    en: 'Vowels:',
  },
  {
    id: 'practice_analyzing_modal_title',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جاري تحليل نطقك وتدقيق الحركات...',
    th: 'กำลังวิเคราะห์การออกเสียงและตรวจสระ...',
    en: 'Analyzing your pronunciation & vowels...',
  },
  {
    id: 'practice_analyzing_modal_desc',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'يقوم محرك الذكاء بفحص مخارج الحركات ومطابقة الكلمة، استعد لرؤية النتيجة!',
    th: 'ระบบกำลังตรวจฐานเสียงและเปรียบเทียบคำศัพท์ โปรดรอผลการประเมิน!',
    en: 'Checking phonemes and matching word, get ready for results!',
  },
  {
    id: 'practice_analyzing_modal_sub',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'لحظات قليلة وتظهر النتيجة...',
    th: 'รอสักครู่ ผลลัพธ์กำลังจะแสดง...',
    en: 'A few moments and results will appear...',
  },

  // ==========================================
  // الموضع الرابع: المقارنة المرئية وسجل الإنجازات والتقييمات المتغيرة
  // ==========================================
  {
    id: 'eval_theme_excellent_full',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'نطق ممتاز ومتقن!',
    th: 'การออกเสียงยอดเยี่ยมและแม่นยำ!',
    en: 'Excellent and accurate pronunciation!',
  },
  {
    id: 'eval_theme_wonderful',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ممتاز ورائع!',
    th: 'ยอดเยี่ยมและน่าประทับใจ!',
    en: 'Excellent and wonderful!',
  },
  {
    id: 'eval_spectrum_banner_title',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'مقارنة البصرية والسمعية',
    th: 'เปรียบเทียบคลื่นเสียงและการได้ยิน',
    en: 'Visual & Audio Spectrum Comparison',
  },
  {
    id: 'eval_spectrum_auto_update',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'تحديث تلقائي',
    th: 'อัปเดตอัตโนมัติ',
    en: 'Auto-updating',
  },
  {
    id: 'eval_spectrum_inspect_point',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'مؤشر الفحص:',
    th: 'ตำแหน่งตรวจสอบ:',
    en: 'Inspection Point:',
  },
  {
    id: 'eval_spectrum_freq_range',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'نطاق التردد (0 – 3,000 Hz)',
    th: 'ช่วงความถี่ (0 – 3,000 Hz)',
    en: 'Frequency Range (0 – 3,000 Hz)',
  },
  {
    id: 'eval_spectrum_original_sound',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الصوت الأصلي:',
    th: 'เสียงต้นแบบ:',
    en: 'Original Voice:',
  },
  {
    id: 'eval_spectrum_user_sound',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'صوت المستخدم:',
    th: 'เสียงผู้เรียน:',
    en: 'User Voice:',
  },
  {
    id: 'eval_spectrum_diff',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الفرق:',
    th: 'ความต่าง:',
    en: 'Difference:',
  },
  {
    id: 'eval_spectrum_teacher_legend',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الصوت الأصلي (المعلم)',
    th: 'เสียงต้นแบบ (ครู)',
    en: 'Original Voice (Teacher)',
  },
  {
    id: 'eval_spectrum_user_legend',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'صوت المستخدم (المسجل)',
    th: 'เสียงผู้เรียน (บันทึกไว้)',
    en: 'User Voice (Recorded)',
  },
  {
    id: 'eval_spectrum_intensity',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'الشدة',
    th: 'ความดัง',
    en: 'Intensity',
  },
  {
    id: 'eval_spectrum_result_badge',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'نتيجة المقارنة',
    th: 'ผลการเปรียบเทียบ',
    en: 'Comparison Result',
  },
  {
    id: 'eval_spectrum_tone_match',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'التشابه في النغمة:',
    th: 'ความสอดคล้องของน้ำเสียง:',
    en: 'Tone Similarity:',
  },
  {
    id: 'eval_spectrum_match_ratio',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'نسبة التطابق:',
    th: 'อัตราความตรงกัน:',
    en: 'Match Ratio:',
  },
  {
    id: 'eval_spectrum_match_very_excellent',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ممتاز جداً',
    th: 'ยอดเยี่ยมมาก',
    en: 'Very Excellent',
  },
  {
    id: 'eval_spectrum_match_excellent',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'ممتاز',
    th: 'ยอดเยี่ยม',
    en: 'Excellent',
  },
  {
    id: 'eval_spectrum_match_good',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'جيد',
    th: 'ดี',
    en: 'Good',
  },
  {
    id: 'eval_spectrum_match_medium',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'متوسط',
    th: 'ปานกลาง',
    en: 'Medium',
  },
  {
    id: 'eval_spectrum_match_repeat',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: 'يحتاج تكرار',
    th: 'ต้องทำซ้ำ',
    en: 'Needs Repetition',
  },
  {
    id: 'stats_syncing_answers1',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'جاري مزامنة الإنجازات مباشرة من ورقة answers 1...',
    th: 'กำลังซิงค์บันทึกความสำเร็จจากชีต answers 1...',
    en: 'Syncing achievements directly from sheet answers 1...',
  },
  {
    id: 'stats_total_practices',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'إجمالي التدريبات',
    th: 'การฝึกทั้งหมด',
    en: 'Total Practices',
  },
  {
    id: 'stats_accuracy_rate',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'معدل الدقة',
    th: 'ความแม่นยำเฉลี่ย',
    en: 'Accuracy Rate',
  },
  {
    id: 'stats_mastered_words',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'كلمات متقنة (ممتاز)',
    th: 'คำศัพท์ที่เชี่ยวชาญ (ยอดเยี่ยม)',
    en: 'Mastered Words (Excellent)',
  },
  {
    id: 'stats_recent_attempts',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'آخر المحاولات الصوتية:',
    th: 'การฝึกออกเสียงล่าสุด:',
    en: 'Recent Voice Attempts:',
  },
  {
    id: 'stats_clear_btn',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'مسح السجل',
    th: 'ล้างประวัติ',
    en: 'Clear History',
  },
  {
    id: 'stats_empty_note',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'لم تقم بأي تسجيل صوتي بعد. ابدأ بنطق الكلمات لترى تقييماتك هنا!',
    th: 'ยังไม่มีประวัติการบันทึกเสียง เริ่มฝึกออกเสียงคำศัพท์เพื่อดูผลการประเมินที่นี่!',
    en: 'No voice recordings yet. Start practicing words to view evaluations here!',
  },
  {
    id: 'stats_verified_in_sheet',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: '(موثق في ورقة answers 1)',
    th: '(บันทึกในชีต answers 1 แล้ว)',
    en: '(Recorded in answers 1 sheet)',
  },
  {
    id: 'stats_detected_label',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'سُمع:',
    th: 'ตรวจพบ:',
    en: 'Detected:',
  },
  // ==========================================
  // الموضع الرابع: تمرين وصل الكلمات (matching - الترجمة 2)
  // ==========================================
  {
    id: 'nav_matching_lessons',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تمارين الوصل',
    th: 'แบบฝึกหัดจับคู่',
    en: 'Matching Exercises',
  },
  {
    id: 'matching_back_pronunciation',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'العودة لتمرين النطق',
    th: 'กลับสู่แบบฝึกหัดออกเสียง',
    en: 'Back to Pronunciation',
  },
  {
    id: 'matching_subject_label',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'الموضوع:',
    th: 'หัวข้อ:',
    en: 'Subject:',
  },
  {
    id: 'matching_lessons_list_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'قائمة الدروس 📑',
    th: 'รายการบทเรียน 📑',
    en: 'Lessons List 📑',
  },
  {
    id: 'matching_exercise_label',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'التمرين',
    th: 'ข้อที่',
    en: 'Exercise',
  },
  {
    id: 'matching_of_label',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'من',
    th: 'จาก',
    en: 'of',
  },
  {
    id: 'matching_question_badge',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'سؤال التوصيل',
    th: 'คำถามจับคู่คำ',
    en: 'Matching Question',
  },
  {
    id: 'matching_listen_question',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'استمع لصوت السؤال 🔊',
    th: 'ฟังเสียงคำถาม 🔊',
    en: 'Listen to Question 🔊',
  },
  {
    id: 'matching_stop_audio',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'إيقاف',
    th: 'หยุด',
    en: 'Stop',
  },
  {
    id: 'matching_listen_card',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'استمع 🔊',
    th: 'ฟัง 🔊',
    en: 'Listen 🔊',
  },
  {
    id: 'matching_zoom_image',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تكبير الصورة',
    th: 'ขยายรูปภาพ',
    en: 'Zoom image',
  },
  {
    id: 'matching_mouse_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تشغيل الفأرة 🖱️',
    th: 'ใช้เมาส์/สัมผัส 🖱️',
    en: 'Mouse / Touch 🖱️',
  },
  {
    id: 'matching_record_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تسجيل نطق 🎙️',
    th: 'บันทึกเสียงพูด 🎙️',
    en: 'Record Voice 🎙️',
  },
  {
    id: 'matching_listening_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'جاري الاستماع...',
    th: 'กำลังฟัง...',
    en: 'Listening...',
  },
  {
    id: 'matching_analyzing_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'جاري التحليل... ⏳',
    th: 'กำลังวิเคราะห์... ⏳',
    en: 'Analyzing... ⏳',
  },
  {
    id: 'matching_right_col',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'العمود الأيمن',
    th: 'คอลัมน์ขวา',
    en: 'Right Column',
  },
  {
    id: 'matching_left_col',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'العمود الأيسر',
    th: 'คอลัมน์ซ้าย',
    en: 'Left Column',
  },
  {
    id: 'matching_init_voice_only',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'اضغط زر تسجيل النطق 🎙️ وانطق العنصر المستهدف بالعمود الأيمن',
    th: 'กดปุ่มบันทึกเสียง 🎙️ แล้วออกเสียงคำเป้าหมายในคอลัมน์ขวา',
    en: 'Press Record Voice 🎙️ and pronounce the target item in the right column',
  },
  {
    id: 'matching_init_both',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'ابدأ التوصيل: انقر بالفأرة واللمس 🖱️ أو اضغط زر تسجيل النطق 🎙️',
    th: 'เริ่มจับคู่: คลิก/แตะ 🖱️ หรือกดปุ่มบันทึกเสียง 🎙️',
    en: 'Start matching: click/tap 🖱️ or press Record Voice 🎙️',
  },
  {
    id: 'matching_rule_lock',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '🔒 محاولة واحدة بدون تراجع',
    th: '🔒 ตอบได้ครั้งเดียว ไม่สามารถแก้ไขได้',
    en: '🔒 Single attempt (no undo)',
  },
  {
    id: 'matching_rule_hide_mistake',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '🙈 كشف الخطأ في نهاية التمرين',
    th: '🙈 แสดงเฉลยเมื่อจบแบบฝึกหัด',
    en: '🙈 Reveal mistakes at the end',
  },
  {
    id: 'matching_rule_smart_reassign',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '🧠 تبديل الإجابة والتصحيح الذكي متاح',
    th: '🧠 สามารถเปลี่ยนคำตอบและแก้ไขอัจฉริยะได้',
    en: '🧠 Smart answer swap enabled',
  },
  {
    id: 'matching_rule_voice_only',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '🎙️ إدخال صوتي فقط (النقر معطّل)',
    th: '🎙️ ใช้เสียงเท่านั้น (ปิดการคลิก)',
    en: '🎙️ Voice input only (clicks disabled)',
  },
  {
    id: 'matching_msg_mouse_active',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'وضع الفأرة واللمس مفعّل: انقر على الكلمة في اليمين أولاً ثم مقابلتها في اليسار 🖱️',
    th: 'โหมดเมาส์/สัมผัสเปิดอยู่: เลือกคำทางขวาแล้วเลือกคำคู่ทางซ้าย 🖱️',
    en: 'Mouse/touch active: tap the right item first, then its match on the left 🖱️',
  },
  {
    id: 'matching_msg_voice_only_block',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'هذا التمرين بنظام الصوت فقط 🎙️ — استخدم زر «تسجيل نطق» بدلاً من النقر على الكلمات.',
    th: 'แบบฝึกหัดนี้ใช้เสียงเท่านั้น 🎙️ กรุณากดปุ่มบันทึกเสียงแทนการคลิก',
    en: 'This exercise is voice-only 🎙️ — use Record Voice instead of clicking.',
  },
  {
    id: 'matching_msg_pick_right_first',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '👈 يرجى اختيار أو نطق الكلمة من العمود الأيمن أولاً!',
    th: '👈 กรุณาเลือกหรือออกเสียงคำจากคอลัมน์ขวาก่อน!',
    en: '👈 Please select or pronounce an item from the right column first!',
  },
  {
    id: 'matching_msg_right_selected_prefix',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تم اختيار',
    th: 'เลือกแล้ว:',
    en: 'Selected:',
  },
  {
    id: 'matching_msg_right_selected_suffix',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'الآن اختر ما يقابلها بالعمود الأيسر 👈',
    th: 'ตอนนี้เลือกคำคู่ในคอลัมน์ซ้าย 👈',
    en: 'Now select its match in the left column 👈',
  },
  {
    id: 'matching_msg_correct_prefix',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '✓ أحسنت! إجابة صحيحة:',
    th: '✓ ยอดเยี่ยม! คำตอบถูกต้อง:',
    en: '✓ Well done! Correct match:',
  },
  {
    id: 'matching_msg_hidden_next',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تم التوصيل بنجاح. تابع توصيل العناصر المتبقية.',
    th: 'จับคู่สำเร็จ กรุณาจับคู่รายการที่เหลือต่อ',
    en: 'Connected! Continue matching the remaining items.',
  },
  {
    id: 'matching_msg_wrong_locked',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '❌ إجابة غير صحيحة! تم تثبيت النتيجة ولا يمكن التراجع عنها.',
    th: '❌ คำตอบไม่ถูกต้อง! บันทึกผลแล้วไม่สามารถแก้ไขได้',
    en: '❌ Incorrect! Answer locked and cannot be undone.',
  },
  {
    id: 'matching_msg_wrong_smart',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '❌ إجابة غير صحيحة. يمكنك إعادة التوصيل لتصحيح الخطأ الذكي!',
    th: '❌ คำตอบไม่ถูกต้อง คุณสามารถจับคู่ใหม่เพื่อแก้ไขได้!',
    en: '❌ Incorrect match. You can re-link to correct your answer!',
  },
  {
    id: 'matching_msg_wrong_retry',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '❌ إجابة غير صحيحة، حاول مجدداً!',
    th: '❌ คำตอบไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง!',
    en: '❌ Incorrect match, please try again!',
  },
  {
    id: 'matching_msg_listen_right',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'استمع لصوتك... انطق الكلمة المستهدفة من العمود الأيمن أولاً 🎙️',
    th: 'กำลังฟัง... ออกเสียงคำเป้าหมายจากคอลัมน์ขวาก่อน 🎙️',
    en: 'Listening... pronounce the target word from the right column first 🎙️',
  },
  {
    id: 'matching_msg_listen_left',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'استمع لصوتك... انطق الكلمة المقابلة من العمود الأيسر 🎙️',
    th: 'กำลังฟัง... ออกเสียงคำคู่จากคอลัมน์ซ้าย 🎙️',
    en: 'Listening... pronounce the matching word from the left column 🎙️',
  },
  {
    id: 'matching_msg_analyzing_speech',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'جاري التعرف على الكلمة المنطوقة... ⏳',
    th: 'กำลังประมวลผลคำที่ออกเสียง... ⏳',
    en: 'Recognizing spoken word... ⏳',
  },
  {
    id: 'matching_msg_no_speech',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'لم يتم التقاط كلمة واضحة، انطق إحدى الكلمات المعروضة وحاول مجدداً.',
    th: 'ไม่ได้ยินคำที่ชัดเจน กรุณาออกเสียงคำที่แสดงและลองใหม่',
    en: 'No clear word detected. Please pronounce one of the items and retry.',
  },
  {
    id: 'matching_msg_stopped',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تم إيقاف التسجيل. اضغط تسجيل نطق مجدداً أو استخدم الفأرة.',
    th: 'หยุดบันทึกแล้ว กดบันทึกเสียงอีกครั้งหรือใช้เมาส์',
    en: 'Recording stopped. Press Record Voice again or use mouse.',
  },
  {
    id: 'matching_done_badge',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تم إنهاء التوصيل بنجاح!',
    th: 'จับคู่คำเสร็จสมบูรณ์!',
    en: 'Matching Completed!',
  },
  {
    id: 'matching_result_title',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'نتيجة التمرين:',
    th: 'ผลลัพธ์แบบฝึกหัด:',
    en: 'Exercise Result:',
  },
  {
    id: 'matching_reveal_title',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'كشف الإجابات والتوصيلات:',
    th: 'เฉลยและรายละเอียดการจับคู่:',
    en: 'Answers & Connections Reveal:',
  },
  {
    id: 'matching_correct_answer_label',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'الصواب:',
    th: 'คำตอบที่ถูก:',
    en: 'Correct:',
  },
  {
    id: 'matching_syncing_answers2',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'جاري توثيق النتيجة في السجل الإلكتروني...',
    th: 'กำลังบันทึกผลลัพธ์...',
    en: 'Saving result to electronic log...',
  },
  {
    id: 'matching_synced_success',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تم توثيق إنجازك بنجاح ✓',
    th: 'บันทึกความสำเร็จเรียบร้อยแล้ว ✓',
    en: 'Achievement saved successfully ✓',
  },
  {
    id: 'matching_login_prompt',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'سجّل دخولك لتوثيق نتائجك تلقائياً باسمك ورقمك',
    th: 'เข้าสู่ระบบเพื่อบันทึกคะแนนของคุณโดยอัตโนมัติ',
    en: 'Log in to save your scores automatically under your name & ID',
  },
  {
    id: 'matching_retry_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'إعادة التمرين',
    th: 'ทำแบบฝึกหัดซ้ำ',
    en: 'Retry Exercise',
  },
  {
    id: 'matching_next_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'التمرين التالي',
    th: 'แบบฝึกหัดถัดไป',
    en: 'Next Exercise',
  },
  {
    id: 'matching_empty_title',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'لا توجد تمارين وصل مضافة حالياً',
    th: 'ยังไม่มีแบบฝึกหัดจับคู่คำในขณะนี้',
    en: 'No matching exercises added yet',
  },
  {
    id: 'matching_empty_desc',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'يمكن للمعلم إضافة تمارين جديدة من خلال لوحة التحكم.',
    th: 'ผู้สอนสามารถเพิ่มแบบฝึกหัดใหม่ได้จากแผงควบคุม',
    en: 'Teachers can add new exercises from the Admin Panel.',
  },
  {
    id: 'matching_modal_title',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تمارين وصل 🔗',
    th: 'แบบฝึกหัดจับคู่คำ 🔗',
    en: 'Matching Exercises 🔗',
  },
  {
    id: 'matching_modal_subtitle',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'اختر موضوع الدرس ثم ابدأ التمرين المطلوب مباشرة',
    th: 'เลือกหัวข้อบทเรียนแล้วเริ่มทำแบบฝึกหัดที่ต้องการได้ทันที',
    en: 'Select a lesson subject and start the desired exercise directly',
  },
  {
    id: 'matching_modal_choose_subject',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'اختر موضوع الدرس من القائمة:',
    th: 'เลือกหัวข้อบทเรียนจากรายการ:',
    en: 'Select lesson subject:',
  },
  {
    id: 'matching_modal_start_btn',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'بدء التمرين',
    th: 'เริ่มทำแบบฝึกหัด',
    en: 'Start Exercise',
  },
  {
    id: 'matching_modal_current_badge',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'الحالي',
    th: 'ปัจจุบัน',
    en: 'Current',
  },
  {
    id: 'matching_modal_exercise_word',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تمرين',
    th: 'ข้อที่',
    en: 'Exercise',
  },
  {
    id: 'matching_modal_exercises_word',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تمارين',
    th: 'แบบฝึกหัด',
    en: 'exercises',
  },
  {
    id: 'matching_modal_empty',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'لا توجد تمارين مضافة في هذا الموضوع حالياً.',
    th: 'ยังไม่มีแบบฝึกหัดในหัวข้อนี้ในขณะนี้',
    en: 'No exercises added in this subject yet.',
  },
  {
    id: 'stats_tab_pronunciation',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'سجل النطق',
    th: 'บันทึกการออกเสียง',
    en: 'Pronunciation Log',
  },
  {
    id: 'stats_tab_matching',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'سجل التوصيل',
    th: 'บันทึกการจับคู่คำ',
    en: 'Matching Log',
  },
  {
    id: 'stats_matching_subjects',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'المواضيع المسجلة',
    th: 'หัวข้อที่บันทึกไว้',
    en: 'Recorded Subjects',
  },
  {
    id: 'stats_matching_completed',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'التمارين المنجزة',
    th: 'แบบฝึกหัดที่เสร็จสิ้น',
    en: 'Completed Exercises',
  },
  {
    id: 'stats_matching_avg',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'معدل الإتقان',
    th: 'อัตราความแม่นยำเฉลี่ย',
    en: 'Mastery Rate',
  },
  {
    id: 'stats_matching_history_title',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'نتائج تمارين وصل الكلمات حسب الموضوع:',
    th: 'ผลแบบฝึกหัดจับคู่คำตามหัวข้อ:',
    en: 'Word Matching Results by Subject:',
  },
  {
    id: 'stats_matching_empty',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'لم تكمل أي تمرين وصل كلمات بعد. أتمم تمريناً في «تمرين الوصل» لتظهر نتيجتك هنا!',
    th: 'คุณยังไม่ได้ทำแบบฝึกหัดจับคู่คำ กรุณาทำแบบฝึกหัดเพื่อดูผลลัพธ์ที่นี่!',
    en: 'No matching exercises completed yet. Complete an exercise to see your results here!',
  },
  {
    id: 'stats_matching_verified_sheet',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '(موثق في ورقة answers 2)',
    th: '(บันทึกในชีต answers 2 แล้ว)',
    en: '(Recorded in answers 2 sheet)',
  },
  {
    id: 'stats_matching_syncing',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'جاري مزامنة درجات تمرين التوصيل...',
    th: 'กำลังซิงค์คะแนนจับคู่คำ...',
    en: 'Syncing word matching scores...',
  },
  {
    id: 'stats_matching_status_completed',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'مكتمل',
    th: 'เสร็จสมบูรณ์',
    en: 'Completed',
  },
  {
    id: 'stats_matching_status_in_progress',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'جاري الإنجاز',
    th: 'กำลังดำเนินการ',
    en: 'In Progress',
  },
  {
    id: 'stats_matching_rate_label',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'النسبة:',
    th: 'คะแนน:',
    en: 'Score:',
  },
  {
    id: 'stats_matching_cumulative_rate_label',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'النسبة التراكمية:',
    th: 'คะแนนสะสม:',
    en: 'Cumulative Score:',
  },
  {
    id: 'stats_matching_correct_word',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'صحيح',
    th: 'ถูก',
    en: 'Correct',
  },
  {
    id: 'stats_matching_wrong_word',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'خطأ',
    th: 'ผิด',
    en: 'Wrong',
  },
  {
    id: 'stats_matching_attempt_errors_word',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'أخطاء المحاولات',
    th: 'ผิดพลาดในการลอง',
    en: 'Attempt Errors',
  },
  {
    id: 'matching_retry_short',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'إعادة',
    th: 'ทำซ้ำ',
    en: 'Retry',
  },
  {
    id: 'matching_show_completed_eye',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'إظهار التمارين التي تم تسجيل إجابتها',
    th: 'แสดงแบบฝึกหัดที่บันทึกคำตอบแล้ว',
    en: 'Show completed exercises',
  },
  {
    id: 'matching_hide_completed_eye',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'إخفاء التمارين التي تم تسجيل إجابتها',
    th: 'ซ่อนแบบฝึกหัดที่บันทึกคำตอบแล้ว',
    en: 'Hide completed exercises',
  },
  {
    id: 'matching_all_completed_hint',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'أتممت جميع تمارين هذا الموضوع! اضغط على أيقونة العين أعلاه لإظهارها أو إعادتها.',
    th: 'คุณทำแบบฝึกหัดทั้งหมดในหัวข้อนี้แล้ว! กดไอคอนรูปตาด้านบนเพื่อแสดงหรือทำซ้ำ',
    en: 'All exercises in this subject are completed! Click the eye icon above to show or retry them.',
  },
  {
    id: 'matching_rule_no_retry',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: '🔒 الإعادة غير متاحة بعد التسجيل',
    th: '🔒 ไม่สามารถทำซ้ำได้หลังจากบันทึกผลแล้ว',
    en: '🔒 Retrying disabled after submission',
  },
  {
    id: 'matching_already_submitted_title',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'تم تسجيل إجابتك في هذا التمرين',
    th: 'บันทึกคำตอบของคุณในแบบฝึกหัดนี้แล้ว',
    en: 'Your answer for this exercise is recorded',
  },
  {
    id: 'matching_already_submitted_desc',
    category: 'matching',
    categoryLabel: 'تمرين وصل الكلمات (2)',
    ar: 'لا يمكن إعادة التمرين لأن المعلم قام بإغلاق الإعادة لهذا التمرين.',
    th: 'ไม่สามารถทำซ้ำได้เนื่องจากครูผู้สอนปิดการทำซ้ำสำหรับแบบฝึกหัดนี้',
    en: 'Retrying is disabled by the teacher for this exercise.',
  },
  {
    id: 'lessons_retry_btn',
    category: 'lessons',
    categoryLabel: 'قائمة الدروس والتمارين',
    ar: 'إعادة',
    th: 'ทำซ้ำ',
    en: 'Retry',
  },
  {
    id: 'lessons_show_completed_eye',
    category: 'lessons',
    categoryLabel: 'قائمة الدروس والتمارين',
    ar: 'إظهار الدروس التي تم تسجيل إجابتها',
    th: 'แสดงบทเรียนที่บันทึกคำตอบแล้ว',
    en: 'Show completed lessons',
  },
  {
    id: 'lessons_hide_completed_eye',
    category: 'lessons',
    categoryLabel: 'قائمة الدروس والتمارين',
    ar: 'إخفاء الدروس التي تم تسجيل إجابتها',
    th: 'ซ่อนบทเรียนที่บันทึกคำตอบแล้ว',
    en: 'Hide completed lessons',
  },
  {
    id: 'lessons_all_completed_hint',
    category: 'lessons',
    categoryLabel: 'قائمة الدروس والتمارين',
    ar: 'أتممت جميع دروس هذا القسم! اضغط على أيقونة العين أعلاه لإظهارها أو إعادتها.',
    th: 'คุณทำบทเรียนทั้งหมดในหมวดนี้แล้ว! กดไอคอนรูปตาด้านบนเพื่อแสดงหรือทำซ้ำ',
    en: 'All lessons in this section are completed! Click the eye icon above to show or retry them.',
  },
  {
    id: 'lessons_retry_locked',
    category: 'lessons',
    categoryLabel: 'قائمة الدروس والتمارين',
    ar: 'مغلق',
    th: 'ปิดการทำซ้ำ',
    en: 'Locked',
  },
  {
    id: 'practice_retry_disabled_notice',
    category: 'practice',
    categoryLabel: 'صفحة تسجيل الصوت والنتائج',
    ar: '🔒 تم تسجيل درجتك مسبقاً، وإعادة المحاولة مغلقة من المعلم.',
    th: '🔒 บันทึกคะแนนแล้ว ครูผู้สอนไม่อนุญาตให้ทำซ้ำ',
    en: '🔒 Score recorded; retrying is disabled by the teacher.',
  },
  // ==========================================
  // الموضع الخامس: تمرين الإملاء وترتيب الكلمات (dictation - كلمات)
  // ==========================================
  {
    id: 'nav_dictation_lessons',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تمرين الإملاء',
    th: 'แบบฝึกหัดสะกดคำ',
    en: 'Dictation Exercise',
  },
  {
    id: 'dictation_modal_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تمرين الإملاء 📝',
    th: 'แบบฝึกหัดสะกดคำ 📝',
    en: 'Dictation Exercise 📝',
  },
  {
    id: 'dictation_modal_subtitle',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'اختر موضوع الدرس ثم ابدأ بترتيب الحروف أو إكمال الكلمات',
    th: 'เลือกหัวข้อบทเรียน แล้วเริ่มเรียงอักษรหรือเติมคำให้สมบูรณ์',
    en: 'Choose a lesson subject to order letters/words or fill blanks',
  },
  {
    id: 'dictation_helping_options',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'خيارات مساعدة:',
    th: 'ตัวเลือกช่วยตอบ:',
    en: 'Helper Options:',
  },
  {
    id: 'dictation_pool_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'خيارات مساعدة:',
    th: 'ตัวเลือกช่วยตอบ:',
    en: 'Helper Options:',
  },
  {
    id: 'dictation_box_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'مربع التكوين والترتيب:',
    th: 'ช่องเรียงคำและประกอบคำตอบ:',
    en: 'Answer Composition Box:',
  },
  {
    id: 'dictation_box_empty_hint',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'اضغط على البطاقات أعلاه لترتيب إجابتك هنا...',
    th: 'แตะการ์ดด้านบนเพื่อเรียงคำตอบของคุณที่นี่...',
    en: 'Tap the tiles above to assemble your answer here...',
  },
  {
    id: 'dictation_connected_preview',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'الشكل المتصل:',
    th: 'รูปแบบคำที่ประกอบได้:',
    en: 'Assembled Form:',
  },
  {
    id: 'dictation_wrong_attempts_label',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'محاولات خاطئة:',
    th: 'ความพยายามที่ผิด:',
    en: 'Wrong Attempts:',
  },
  {
    id: 'dictation_check_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تحقق',
    th: 'ตรวจสอบ',
    en: 'Check',
  },
  {
    id: 'dictation_undo_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تراجع',
    th: 'ย้อนกลับ',
    en: 'Undo',
  },
  {
    id: 'dictation_direct_typing_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'الإملاء الكتابي المباشر:',
    th: 'พิมพ์คำตอบโดยตรง:',
    en: 'Direct Keyboard Dictation:',
  },
  {
    id: 'dictation_direct_typing_hint',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'اكتب الإجابة بلوحة المفاتيح أو انطقها بالصوت ثم اضغط «تحقق»',
    th: 'พิมพ์คำตอบด้วยแป้นพิมพ์หรือใช้เสียง แล้วกด «ตรวจสอบ»',
    en: 'Type your answer with the keyboard or speak it, then press Check',
  },
  {
    id: 'dictation_direct_voice_only_hint',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🎙️ هذا التمرين بالصوت فقط: اضغط زر الميكروفون وانطق الكلمة أو الجملة',
    th: '🎙️ แบบฝึกหัดนี้ใช้เสียงเท่านั้น: กดปุ่มไมโครโฟนแล้วออกเสียงคำหรือประโยค',
    en: '🎙️ Voice-only mode: press the microphone button and speak the word or sentence',
  },
  {
    id: 'dictation_direct_input_placeholder',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'اكتب الإجابة هنا...',
    th: 'พิมพ์คำตอบที่นี่...',
    en: 'Type your answer here...',
  },
  {
    id: 'dictation_speak_answer_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'انطق الإجابة 🎙️',
    th: 'ออกเสียงคำตอบ 🎙️',
    en: 'Speak Answer 🎙️',
  },
  {
    id: 'dictation_voice_select_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'اختيار بالصوت 🎙️',
    th: 'เลือกด้วยเสียง 🎙️',
    en: 'Select by Voice 🎙️',
  },
  {
    id: 'dictation_speak_number',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'انطق الرقم',
    th: 'พูดหมายเลข',
    en: 'Speak Number',
  },
  {
    id: 'dictation_cancel_selection',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'إلغاء التحديد',
    th: 'ยกเลิกการเลือก',
    en: 'Cancel Selection',
  },
  {
    id: 'dictation_use_whisper_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🧠 التسجيل بمحرك Whisper الدقيق',
    th: '🧠 บันทึกด้วยระบบ Whisper แม่นยำสูง',
    en: '🧠 Record with Accurate Whisper',
  },
  {
    id: 'dictation_login_prompt',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'سجّل دخولك لتوثيق درجاتك في ورقة answers 3',
    th: 'เข้าสู่ระบบเพื่อบันทึกคะแนนในชีต answers 3',
    en: 'Log in to save your scores in answers 3 sheet',
  },
  {
    id: 'dictation_retry_disabled_desc',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'الإعادة غير مفعلة لهذا التمرين.',
    th: 'ปิดการทำซ้ำสำหรับแบบฝึกหัดนี้',
    en: 'Retrying is disabled for this exercise.',
  },
  {
    id: 'dictation_result_locked_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'انتهت المحاولة — تم تثبيت النتيجة',
    th: 'จบการลอง — บันทึกผลแล้ว',
    en: 'Attempt Ended — Result Locked',
  },
  {
    id: 'dictation_result_success_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'أحسنت! تم التحقق من الإجابة بنجاح 🎉',
    th: 'ยอดเยี่ยม! ตรวจสอบคำตอบเรียบร้อยแล้ว 🎉',
    en: 'Well Done! Answer Verified Successfully 🎉',
  },
  {
    id: 'dictation_correct_answer_is',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'الإجابة الصحيحة:',
    th: 'คำตอบที่ถูกต้อง:',
    en: 'Correct Answer:',
  },
  {
    id: 'dictation_stat_score',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'النتيجة',
    th: 'คะแนน',
    en: 'Score',
  },
  {
    id: 'dictation_stat_errors',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'أخطاء التحقق',
    th: 'ข้อผิดพลาดในการตรวจ',
    en: 'Check Errors',
  },
  {
    id: 'dictation_stat_type',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'نوع السؤال',
    th: 'ประเภทคำถาม',
    en: 'Question Type',
  },
  {
    id: 'dictation_type_fill_short',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'إكمال',
    th: 'เติมคำ',
    en: 'Fill Blank',
  },
  {
    id: 'dictation_type_order_short',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'ترتيب',
    th: 'เรียงลำดับ',
    en: 'Ordering',
  },
  {
    id: 'dictation_type_direct_short',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'كتابة مباشرة',
    th: 'พิมพ์คำตอบ',
    en: 'Direct Typing',
  },
  {
    id: 'dictation_syncing_answers3',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'جاري توثيق النتيجة في ورقة answers 3...',
    th: 'กำลังบันทึกผลคะแนนในชีต answers 3...',
    en: 'Saving result in answers 3 sheet...',
  },
  {
    id: 'dictation_synced_success',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تم توثيق درجتك في ورقة answers 3 بنجاح ✓',
    th: 'บันทึกคะแนนของคุณในชีต answers 3 เรียบร้อยแล้ว ✓',
    en: 'Score recorded in answers 3 sheet successfully ✓',
  },
  {
    id: 'dictation_empty_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'لا توجد تمارين إملاء مضافة حالياً',
    th: 'ยังไม่มีแบบฝึกหัดสะกดคำในขณะนี้',
    en: 'No dictation exercises added yet',
  },
  {
    id: 'dictation_empty_desc',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'يمكن للمعلم إضافة تمارين جديدة من تبويب «تمرين الإملاء» في لوحة التحكم.',
    th: 'ครูผู้สอนสามารถเพิ่มแบบฝึกหัดใหม่ได้จากแท็บ «แบบฝึกหัดสะกดคำ» ในแผงควบคุม',
    en: 'Teachers can add new exercises from the Dictation tab in Admin Panel.',
  },
  {
    id: 'dictation_admin_manage_link',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'إدارة وإضافة تمارين الإملاء في لوحة التحكم',
    th: 'จัดการและเพิ่มแบบฝึกหัดสะกดคำในแผงควบคุม',
    en: 'Manage & Add Dictation Exercises in Admin',
  },
  {
    id: 'stats_tab_dictation',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'سجل الإملاء',
    th: 'ประวัติสะกดคำ',
    en: 'Dictation Log',
  },
  {
    id: 'stats_dictation_verified_sheet',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '(موثق في ورقة answers 3)',
    th: '(บันทึกในชีต answers 3 แล้ว)',
    en: '(Recorded in answers 3 sheet)',
  },
  {
    id: 'stats_dictation_syncing',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'جاري مزامنة درجات تمرين الإملاء...',
    th: 'กำลังซิงค์คะแนนแบบฝึกหัดสะกดคำ...',
    en: 'Syncing dictation scores...',
  },
  {
    id: 'stats_dictation_history_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'نتائج تمارين الإملاء وترتيب الكلمات حسب الموضوع:',
    th: 'ผลแบบฝึกหัดสะกดคำและเรียงคำตามหัวข้อ:',
    en: 'Dictation Exercise Results by Subject:',
  },
  {
    id: 'stats_tab_catch',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'سجل الصيد',
    th: 'ประวัติเกมจับคำ (AR)',
    en: 'AR Catch Log',
  },
  {
    id: 'stats_catch_verified_sheet',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: '(موثق في ورقة اجابات صيد)',
    th: '(บันทึกในชีต اجابات صيد แล้ว)',
    en: '(Recorded in اجابات صيد sheet)',
  },
  {
    id: 'stats_catch_syncing',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'جاري مزامنة درجات تحدي الصيد...',
    th: 'กำลังซิงค์คะแนนเกมจับตัวอักษร...',
    en: 'Syncing AR Catch scores...',
  },
  {
    id: 'stats_catch_history_title',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'نتائج تمارين تحدي اصطياد الحروف حسب الموضوع:',
    th: 'ผลเกมจับตัวอักษรและเรียงคำ (AR) ตามหัวข้อ:',
    en: 'AR Catch Challenge Results by Subject:',
  },
  {
    id: 'stats_catch_empty',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'لم تكمل أي تحدي في «تحدي الصيد (AR)» بعد. أتمم تحدياً لتظهر نتيجتك هنا!',
    th: 'ยังไม่มีประวัติในเกมจับตัวอักษร (AR) ลองเล่นเพื่อดูผลคะแนนที่นี่!',
    en: 'No AR Catch challenges completed yet. Finish a challenge to see your score here!',
  },
  {
    id: 'catch_modal_subtitle',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'اختر موضوع الدرس ثم التقط الحروف والكلمات في الهواء بالكاميرا أو اللمس',
    th: 'เลือกหัวข้อบทเรียนแล้วจับตัวอักษรและคำกลางอากาศด้วยกล้อง AR หรือการสัมผัส',
    en: 'Choose a subject and catch letters & words in mid-air via AR camera or touch',
  },
  {
    id: 'catch_admin_manage_link',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إدارة وإضافة تمارين الصيد في لوحة التحكم',
    th: 'จัดการและเพิ่มแบบฝึกหัดจับตัวอักษรในแผงควบคุม',
    en: 'Manage & Add AR Catch Exercises in Admin',
  },
  {
    id: 'catch_lessons_list_btn',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'قائمة دروس الصيد',
    th: 'รายการบทเรียนจับตัวอักษร',
    en: 'Catch Lessons',
  },
  {
    id: 'stats_dictation_empty',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'لم تكمل أي تمرين إملاء بعد. أتمم تمريناً في «تمرين الإملاء» لتظهر نتيجتك هنا!',
    th: 'คุณยังไม่ได้ทำแบบฝึกหัดสะกดคำ กรุณาทำแบบฝึกหัดใน «แบบฝึกหัดสะกดคำ» เพื่อดูผลลัพธ์ที่นี่!',
    en: 'No dictation exercises completed yet. Complete an exercise in Dictation Exercise to see results here!',
  },
  {
    id: 'dictation_lessons_list_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'قائمة الدروس',
    th: 'รายการบทเรียน',
    en: 'Lessons List',
  },
  {
    id: 'dictation_listen_question',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'استمع لصوت السؤال 🔊',
    th: 'ฟังเสียงคำถาม 🔊',
    en: 'Listen to Question 🔊',
  },
  {
    id: 'dictation_stop_audio',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'إيقاف ⏸️',
    th: 'หยุด ⏸️',
    en: 'Stop ⏸️',
  },
  {
    id: 'dictation_zoom_image',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تكبير الصورة',
    th: 'ขยายรูปภาพ',
    en: 'Zoom image',
  },
  {
    id: 'dictation_already_submitted_title',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تم تسجيل إجابتك في هذا التمرين',
    th: 'บันทึกคำตอบของคุณในแบบฝึกหัดนี้แล้ว',
    en: 'Your answer for this exercise is recorded',
  },
  {
    id: 'dictation_next_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'التمرين التالي',
    th: 'แบบฝึกหัดถัดไป',
    en: 'Next Exercise',
  },
  {
    id: 'dictation_retry_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'إعادة التمرين',
    th: 'ทำแบบฝึกหัดซ้ำ',
    en: 'Retry Exercise',
  },
  {
    id: 'dictation_back_pronunciation',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'العودة لتمرين النطق 🎙️',
    th: 'กลับสู่แบบฝึกหัดออกเสียง 🎙️',
    en: 'Back to Pronunciation 🎙️',
  },
  {
    id: 'dictation_listening_countdown',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'جاري الاستماع ({sec}) 🎙️',
    th: 'กำลังฟัง ({sec}) 🎙️',
    en: 'Listening ({sec}) 🎙️',
  },
  {
    id: 'dictation_analyzing_speech',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'جاري التحليل...',
    th: 'กำลังวิเคราะห์...',
    en: 'Analyzing...',
  },
  {
    id: 'dictation_init_fill',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'اختر الحرف أو الكلمة المناسبة لإكمال الفراغ، ثم اضغط زر «تحقق».',
    th: 'เลือกพยัญชนะหรือคำที่เหมาะสมเพื่อเติมลงในช่องว่าง แล้วกดปุ่ม «ตรวจสอบ»',
    en: 'Select the right letter or word to fill the blank, then press Check.',
  },
  {
    id: 'dictation_init_order',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'رتب البطاقات بالترتيب الصحيح في مربع التكوين، ثم اضغط زر «تحقق».',
    th: 'เรียงการ์ดให้ถูกต้องในช่องคำตอบ แล้วกดปุ่ม «ตรวจสอบ»',
    en: 'Arrange the tiles in the right order in the composition box, then press Check.',
  },
  {
    id: 'dictation_init_voice_locked',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🎙️ الإجابة بالصوت فقط | 🔒 لا يمكن التراجع بعد الاختيار، ثم اضغط «تحقق».',
    th: '🎙️ ตอบด้วยเสียงเท่านั้น | 🔒 ไม่สามารถแก้ไขหลังเลือกได้ จากนั้นกด «ตรวจสอบ»',
    en: '🎙️ Voice only | 🔒 No undo after selection, then press Check.',
  },
  {
    id: 'dictation_init_voice',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🎙️ الإجابة بالصوت فقط: اضغط زر الميكروفون وانطق الحرف أو الكلمة، ثم اضغط «تحقق».',
    th: '🎙️ ตอบด้วยเสียงเท่านั้น: กดปุ่มไมโครโฟนแล้วออกเสียงพยัญชนะหรือคำ จากนั้นกด «ตรวจสอบ»',
    en: '🎙️ Voice only: tap the mic button and pronounce the letter or word, then press Check.',
  },
  {
    id: 'dictation_init_locked',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🔒 لا يمكن التراجع بعد وضع الإجابة — اختر بدقة ثم اضغط «تحقق».',
    th: '🔒 ไม่สามารถย้อนกลับหลังวางคำตอบ — เลือกให้แม่นยำแล้วกด «ตรวจสอบ»',
    en: '🔒 No undo allowed — choose carefully then press Check.',
  },
  {
    id: 'dictation_init_direct',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '⌨️ إملاء كتابي مباشر: اكتب الإجابة بلوحة المفاتيح أو انطقها بالصوت، ثم اضغط زر «تحقق».',
    th: '⌨️ พิมพ์คำตอบโดยตรง: พิมพ์ด้วยแป้นพิมพ์หรือใช้เสียง แล้วกดปุ่ม «ตรวจสอบ»',
    en: '⌨️ Direct dictation: type your answer with the keyboard or speak it, then press Check.',
  },
  {
    id: 'dictation_init_direct_fill',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '⌨️ إملاء كتابي مباشر: اكتب الحرف أو الكلمة الناقصة داخل الفراغ، ثم اضغط زر «تحقق».',
    th: '⌨️ พิมพ์คำตอบโดยตรง: พิมพ์พยัญชนะหรือคำที่ขาดในช่องว่าง แล้วกดปุ่ม «ตรวจสอบ»',
    en: '⌨️ Direct dictation: type the missing letter or word in the blank, then press Check.',
  },
  {
    id: 'dictation_init_direct_voice',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🎙️ إملاء بالصوت فقط: اضغط زر الميكروفون وانطق الإجابة ثم اضغط «تحقق».',
    th: '🎙️ สะกดคำด้วยเสียงเท่านั้น: กดปุ่มไมโครโฟนและออกเสียงคำตอบ แล้วกด «ตรวจสอบ»',
    en: '🎙️ Voice dictation only: tap the microphone, speak your answer, then press Check.',
  },
  {
    id: 'dictation_err_empty_blanks',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '⚠️ يرجى إكمال الفراغ الناقص أولاً ثم الضغط على زر «تحقق».',
    th: '⚠️ กรุณาเติมช่องว่างให้ครบก่อนกดปุ่ม «ตรวจสอบ»',
    en: '⚠️ Please fill in the missing blank first before pressing Check.',
  },
  {
    id: 'dictation_err_empty_box',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '⚠️ مربع التكوين فارغ! اختر البطاقات أعلاه أولاً ثم اضغط «تحقق».',
    th: '⚠️ ช่องคำตอบว่างอยู่! เลือกการ์ดด้านบนก่อนแล้วกด «ตรวจสอบ»',
    en: '⚠️ Composition box is empty! Choose tiles above first, then press Check.',
  },
  {
    id: 'dictation_err_empty_direct',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '⚠️ حقل الإجابة فارغ! اكتب إجابتك أولاً ثم اضغط «تحقق».',
    th: '⚠️ ช่องคำตอบว่างอยู่! พิมพ์คำตอบของคุณก่อนแล้วกด «ตรวจสอบ»',
    en: '⚠️ Answer field is empty! Type your answer first, then press Check.',
  },
  {
    id: 'dictation_err_voice_only',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🎙️ هذا التمرين بالصوت فقط! اضغط على زر الميكروفون وانطق الإجابة.',
    th: '🎙️ แบบฝึกหัดนี้ใช้เสียงเท่านั้น! กดปุ่มไมโครโฟนแล้วออกเสียงคำตอบ',
    en: '🎙️ Voice-only exercise! Press the microphone button and speak your answer.',
  },
  {
    id: 'dictation_err_no_undo_locked',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '🔒 لا يمكن التراجع أو تعديل الاختيار في هذا التمرين.',
    th: '🔒 ไม่สามารถย้อนกลับหรือแก้ไขคำตอบในแบบฝึกหัดนี้ได้',
    en: '🔒 Undo or modifying your selection is disabled in this exercise.',
  },
  {
    id: 'dictation_msg_ready_check',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'عند الانتهاء من اختيار الإجابة، اضغط على زر «تحقق».',
    th: 'เมื่อเลือกคำตอบเสร็จแล้ว กดปุ่ม «ตรวจสอบ»',
    en: 'When done selecting your answer, press Check.',
  },
  {
    id: 'dictation_msg_continue_order',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تابع الترتيب أو اضغط «تحقق» لفحص إجابتك.',
    th: 'เรียงต่อหรือกด «ตรวจสอบ» เพื่อตรวจคำตอบของคุณ',
    en: 'Continue ordering or press Check to verify your answer.',
  },
  {
    id: 'dictation_msg_wrong_retry',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '❌ الإجابة غير صحيحة ({ans}). راجع الشكل أو الترتيب وحاول مجدداً ثم اضغط «تحقق».',
    th: '❌ คำตอบไม่ถูกต้อง ({ans}) กรุณาตรวจสอบรูปแบบหรือลำดับแล้วลองใหม่ จากนั้นกด «ตรวจสอบ»',
    en: '❌ Incorrect ({ans}). Review the shape or order and try again, then press Check.',
  },
  {
    id: 'dictation_msg_wrong_locked',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '❌ الإجابة غير صحيحة ({ans}). الإجابة الصحيحة: «{expected}» (0%)',
    th: '❌ คำตอบไม่ถูกต้อง ({ans}) คำตอบที่ถูกต้อง: «{expected}» (0%)',
    en: '❌ Incorrect ({ans}). Correct answer: «{expected}» (0%)',
  },
  {
    id: 'dictation_msg_correct',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: '✓ أحسنت! إجابة صحيحة ومتقنة: «{expected}» ({score}%)',
    th: '✓ ยอดเยี่ยม! คำตอบถูกต้องและแม่นยำ: «{expected}» ({score}%)',
    en: '✓ Well done! Accurate answer: «{expected}» ({score}%)',
  },
  {
    id: 'dictation_msg_voice_prompt',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تحدث الآن... انطق اسم الحرف (مثل: ألف / باء / سين) أو الكلمة المطلوبة 🎙️',
    th: 'พูดได้เลย... ออกเสียงชื่อพยัญชนะหรือคำที่ต้องการ 🎙️',
    en: 'Speak now... say the Arabic letter name or the word 🎙️',
  },
  {
    id: 'dictation_msg_voice_direct_prompt',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تحدث الآن... انطق الإجابة بوضوح 🎙️',
    th: 'พูดได้เลย... ออกเสียงคำตอบให้ชัดเจน 🎙️',
    en: 'Speak now... pronounce your answer clearly 🎙️',
  },
  {
    id: 'dictation_msg_voice_number_prompt',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تحدث الآن... انطق الرقم المطلوب (1 - {max}) 🎙️',
    th: 'พูดได้เลย... พูดหมายเลขที่ต้องการ (1 - {max}) 🎙️',
    en: 'Speak now... say the required number (1 - {max}) 🎙️',
  },
  {
    id: 'dictation_msg_voice_stopped',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تم إيقاف الاستماع.',
    th: 'หยุดการฟังแล้ว',
    en: 'Listening stopped.',
  },
  {
    id: 'dictation_msg_voice_unclear',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'لم يتم التقاط صوت واضح، حاول مجدداً أو استخدم الإدخال اليدوي.',
    th: 'ไม่ได้ยินเสียงที่ชัดเจน กรุณาลองใหม่หรือพิมพ์คำตอบ',
    en: 'No clear voice detected, please retry or enter manually.',
  },
  {
    id: 'dictation_msg_whisper_analyzing',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'جاري التعرف على الحرف أو الكلمة المنطوقة بالذكاء الداخلي... ⏳',
    th: 'กำลังประมวลผลเสียงพูดด้วยระบบอัจฉริยะ... ⏳',
    en: 'Recognizing spoken letter or word with Whisper... ⏳',
  },
  {
    id: 'dictation_msg_mic_denied',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'تعذر الوصول للميكروفون. يمكنك استخدام الإدخال اليدوي.',
    th: 'ไม่สามารถเข้าถึงไมโครโฟนได้ คุณสามารถป้อนคำตอบด้วยตนเองได้',
    en: 'Microphone access failed. You can use manual input.',
  },
  {
    id: 'dictation_clear_input_btn',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'مسح',
    th: 'ล้าง',
    en: 'Clear',
  },
  {
    id: 'dictation_pos_isolated',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'مفرد',
    th: 'เดี่ยว',
    en: 'Isolated',
  },
  {
    id: 'dictation_pos_initial',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'بداية',
    th: 'ต้นคำ',
    en: 'Start',
  },
  {
    id: 'dictation_pos_medial',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'وسط',
    th: 'กลางคำ',
    en: 'Middle',
  },
  {
    id: 'dictation_pos_final',
    category: 'dictation',
    categoryLabel: 'تمرين الإملاء وتكوين الكلمات (3)',
    ar: 'نهاية',
    th: 'ท้ายคำ',
    en: 'End',
  },
  {
    id: 'retry_special_banner',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس والفهرس',
    ar: '🔄 {name}محاولة الإعادة رقم ({attempt}) من ({max}) — المتبقي بعد هذه المحاولة: ({remaining})',
    th: '🔄 {name}ทำซ้ำครั้งที่ ({attempt}) จาก ({max}) — คงเหลือหลังครั้งนี้: ({remaining})',
    en: '🔄 {name}Retry attempt ({attempt}) of ({max}) — Remaining after this: ({remaining})',
  },
  {
    id: 'retry_special_last_banner',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس والفهرس',
    ar: '⚠️ {name}هذه هي محاولة الإعادة الأخيرة لك ({attempt} من {max})، وبعدها ستُغلق الإعادة لهذا التمرين.',
    th: '⚠️ {name}นี่คือโอกาสทำซ้ำครั้งสุดท้ายของคุณ ({attempt} จาก {max}) หลังจากนี้จะปิดการทำซ้ำ',
    en: '⚠️ {name}This is your final retry attempt ({attempt} of {max}); retries will close afterward.',
  },
  {
    id: 'retry_special_unlimited_banner',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس والفهرس',
    ar: '🔄 {name}بدأت محاولة الإعادة رقم ({attempt}) — الإعادة مفتوحة لهذا التمرين.',
    th: '🔄 {name}เริ่มการทำซ้ำครั้งที่ ({attempt}) — เปิดให้ทำซ้ำได้ไม่จำกัด',
    en: '🔄 {name}Started retry attempt ({attempt}) — unlimited retries enabled.',
  },
  {
    id: 'retry_remaining_badge',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس والفهرس',
    ar: 'متبقٍ {remaining} من {max}',
    th: 'เหลือ {remaining} จาก {max}',
    en: '{remaining} of {max} left',
  },
  {
    id: 'retry_limit_reached_notice',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس والفهرس',
    ar: '🔒 وصلت للحد الأقصى لمحاولات الإعادة المسموح بها ({used} من {max}) وتوقفت الإعادة لك في هذا التمرين.',
    th: '🔒 คุณใช้สิทธิ์ทำซ้ำครบตามที่กำหนดแล้ว ({used} จาก {max}) ระบบได้ปิดการทำซ้ำในแบบฝึกหัดนี้',
    en: '🔒 You have reached the maximum allowed retries ({used} of {max}) for this exercise.',
  },
  {
    id: 'retry_used_counter',
    category: 'lessons',
    categoryLabel: 'صفحة الدروس والفهرس',
    ar: 'الإعادة {used}/{max}',
    th: 'ทำซ้ำ {used}/{max}',
    en: 'Retries {used}/{max}',
  },

  // ==========================================
  // الموضع السادس: تمرين الكتابة والسبورة (4) (writing)
  // ==========================================
  {
    id: 'writing_toolbar_interactive_board',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'السبورة التفاعلية',
    th: 'กระดานโต้ตอบอัจฉริยะ',
    en: 'Interactive Whiteboard',
  },
  {
    id: 'writing_toolbar_current_lesson',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الدرس الحالي:',
    th: 'บทเรียนปัจจุบัน:',
    en: 'Current Lesson:',
  },
  {
    id: 'writing_toolbar_open_file_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'فتح ملف / اختيار الدرس',
    th: 'เปิดไฟล์ / เลือกบทเรียน',
    en: 'Open File / Choose Lesson',
  },
  {
    id: 'writing_toolbar_open_file_click_hint',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'اضغط لفتح ملف / اختيار الدرس',
    th: 'คลิกเพื่อเปิดไฟล์ / เลือกบทเรียน',
    en: 'Click to open file / choose lesson',
  },
  {
    id: 'writing_toolbar_lessons_short',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الدروس',
    th: 'บทเรียน',
    en: 'Lessons',
  },
  {
    id: 'writing_toolbar_drawing_tools',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أدوات الرسم',
    th: 'เครื่องมือวาดเขียน',
    en: 'Drawing Tools',
  },
  {
    id: 'writing_toolbar_drawing_tools_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أدوات الرسم والخط',
    th: 'เครื่องมือวาดและคัดลายมือ',
    en: 'Drawing & Calligraphy Tools',
  },
  {
    id: 'writing_toolbar_drawing_tools_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أدوات الرسم (الأقلام، الألوان، السُمك، وزاوية الخط)',
    th: 'เครื่องมือวาดเขียน (ปากกา สี ความหนา และมุมปลายปากกา)',
    en: 'Drawing tools (pens, colors, thickness, angle)',
  },
  {
    id: 'writing_toolbar_pen_type_label',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'نوع القلم والأداة:',
    th: 'ประเภทปากกาและเครื่องมือ:',
    en: 'Pen & Tool Type:',
  },
  {
    id: 'writing_toolbar_pen_calligraphy',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'قلم الخط',
    th: 'ปากกาคัดลายมือ',
    en: 'Calligraphy Pen',
  },
  {
    id: 'writing_toolbar_pen_marker',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'حبر ناعم',
    th: 'หมึกนุ่ม',
    en: 'Smooth Marker',
  },
  {
    id: 'writing_toolbar_pen_eraser',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ممحاة',
    th: 'ยางลบ',
    en: 'Eraser',
  },
  {
    id: 'writing_toolbar_pen_angle',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'زاوية قلم الخط:',
    th: 'มุมปากกาคัดลายมือ:',
    en: 'Calligraphy Pen Angle:',
  },
  {
    id: 'writing_toolbar_pen_size',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'سُمك القلم:',
    th: 'ความหนาปากกา:',
    en: 'Pen Thickness:',
  },
  {
    id: 'writing_toolbar_ink_colors',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ألوان الحبر والرسم:',
    th: 'สีหมึกและการวาด:',
    en: 'Ink & Drawing Colors:',
  },
  {
    id: 'writing_toolbar_custom_color',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'لون مخصص',
    th: 'สีที่กำหนดเอง',
    en: 'Custom Color',
  },
  {
    id: 'writing_toolbar_mouse_mode_label',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'فأرة / لمس',
    th: 'เมาส์ / สัมผัส',
    en: 'Mouse / Touch',
  },
  {
    id: 'writing_toolbar_mouse_mode_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الرسم بالفأرة أو باللمس المباشر على الشاشة',
    th: 'วาดด้วยเมาส์หรือการสัมผัสหน้าจอโดยตรง',
    en: 'Draw directly with mouse or screen touch',
  },
  {
    id: 'writing_toolbar_ar_label',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'واقع معزز',
    th: 'AR เสมือนจริง',
    en: 'AR Camera',
  },
  {
    id: 'writing_toolbar_ar_on_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تشغيل كاميرا الواقع المعزز AR وتتبع اليد بالهواء',
    th: 'เปิดกล้อง AR และติดตามมือในอากาศ',
    en: 'Turn on AR camera and air hand tracking',
  },
  {
    id: 'writing_toolbar_ar_off_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إيقاف واقع المعزز AR والعودة للسبورة',
    th: 'ปิดกล้อง AR และกลับสู่กระดาน',
    en: 'Stop AR mode and return to board',
  },
  {
    id: 'writing_toolbar_ar_options',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'خيارات AR',
    th: 'ตัวเลือก AR',
    en: 'AR Options',
  },
  {
    id: 'writing_toolbar_ar_options_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'خيارات الواقع المعزز AR',
    th: 'ตัวเลือกความจริงเสริม (AR)',
    en: 'AR Tracking Options',
  },
  {
    id: 'writing_toolbar_ar_options_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إعدادات وخيارات تتبع اليدين والتاج الملكي والكاميرا',
    th: 'ตั้งค่าและตัวเลือกการติดตามมือ มงกุฎ และกล้อง',
    en: 'Hand tracking, crown, and camera options',
  },
  {
    id: 'writing_toolbar_ar_tracking_mode',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'وضع تتبع اليد في الهواء:',
    th: 'โหมดติดตามมือในอากาศ:',
    en: 'Air Hand Tracking Mode:',
  },
  {
    id: 'writing_toolbar_ar_finger_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تتبع إصبع السبابة فقط',
    th: 'ติดตามนิ้วชี้เท่านั้น',
    en: 'Index Finger Only',
  },
  {
    id: 'writing_toolbar_ar_finger_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'رسم مباشر بدقة عالية عند رأس الإصبع',
    th: 'วาดโดยตรงแม่นยำสูงที่ปลายนิ้วชี้',
    en: 'Direct high-precision drawing at fingertip',
  },
  {
    id: 'writing_toolbar_ar_one_hand_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'هيكل يد واحدة كامل (21 مفصلاً)',
    th: 'โครงกระดูกมือเดียวเต็มรูปแบบ (21 จุด)',
    en: 'Full One-Hand Skeleton (21 joints)',
  },
  {
    id: 'writing_toolbar_ar_one_hand_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تتبع حركي كامل للمفاصل والرسم بالقرص',
    th: 'ติดตามข้อต่อเต็มรูปแบบ วาดด้วยการจีบนิ้ว',
    en: 'Full joint tracking, pinch fingers to draw',
  },
  {
    id: 'writing_toolbar_ar_two_hands_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'هيكل يدين معاً (اليمنى واليسرى)',
    th: 'โครงกระดูกสองมือ (ซ้ายและขวา)',
    en: 'Two-Hand Skeleton (Left & Right)',
  },
  {
    id: 'writing_toolbar_ar_two_hands_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'للألعاب والتفاعل الحركي باليدين',
    th: 'สำหรับกิจกรรมและการโต้ตอบด้วยสองมือ',
    en: 'For two-handed kinetic interaction',
  },
  {
    id: 'writing_toolbar_ar_off_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إيقاف تتبع اليد (رسم باللمس فقط)',
    th: 'ปิดการติดตามมือ (วาดด้วยการสัมผัสเท่านั้น)',
    en: 'Disable Hand Tracking (Touch Only)',
  },
  {
    id: 'writing_toolbar_ar_off_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أسرع أداء على الجوال والتابلت مع بقاء التاج',
    th: 'ลื่นไหลที่สุดบนมือถือและแท็บเล็ต พร้อมคงมงกุฎไว้',
    en: 'Fastest mobile performance with crown active',
  },
  {
    id: 'writing_toolbar_crown_default_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مكافأة التاج الملكي 👑',
    th: 'รางวัลมงกุฎเกียรติยศ 👑',
    en: 'Royal Crown Reward 👑',
  },
  {
    id: 'writing_toolbar_crown_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'يتوج رأس الطالب بالمكافأة المحددة عند إتقان الرسم بنجاح',
    th: 'มอบมงกุฎบนศีรษะนักเรียนเมื่อวาดได้สำเร็จอย่างยอดเยี่ยม',
    en: 'Crowns the student head with the selected reward on mastery',
  },
  {
    id: 'writing_toolbar_crown_preview_on',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'معاينة المكافأة 👑',
    th: 'ดูตัวอย่างรางวัล 👑',
    en: 'Preview Reward 👑',
  },
  {
    id: 'writing_toolbar_crown_preview_off',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تفعيل المعاينة',
    th: 'เปิดดูตัวอย่าง',
    en: 'Enable Preview',
  },
  {
    id: 'writing_toolbar_airpen_locked_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'القلم الهوائي مقفل 🔒',
    th: 'ปากกาอากาศถูกล็อก 🔒',
    en: 'Air Pen Locked 🔒',
  },
  {
    id: 'writing_toolbar_airpen_unlocked_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'القلم الهوائي مفعّل ✍️',
    th: 'ปากกาอากาศเปิดใช้งาน ✍️',
    en: 'Air Pen Active ✍️',
  },
  {
    id: 'writing_toolbar_airpen_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تأمين القلم لمنع الرسم العشوائي أثناء تعديل جلستك أو الكاميرا',
    th: 'ล็อกปากกาเพื่อป้องกันการวาดโดยไม่ตั้งใจขณะปรับกล้องหรือท่านั่ง',
    en: 'Lock air pen to avoid accidental strokes while adjusting camera',
  },
  {
    id: 'writing_toolbar_airpen_unlock_btn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'فتح القلم',
    th: 'ปลดล็อกปากกา',
    en: 'Unlock Pen',
  },
  {
    id: 'writing_toolbar_airpen_lock_btn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'قفل القلم',
    th: 'ล็อกปากกา',
    en: 'Lock Pen',
  },
  {
    id: 'writing_toolbar_mirror_on',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مرآة: مفعّلة',
    th: 'กระจก: เปิด',
    en: 'Mirror: On',
  },
  {
    id: 'writing_toolbar_mirror_off',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مرآة: معطّلة',
    th: 'กระจก: ปิด',
    en: 'Mirror: Off',
  },
  {
    id: 'writing_toolbar_cam_front',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'كاميرا أمامية',
    th: 'กล้องหน้า',
    en: 'Front Camera',
  },
  {
    id: 'writing_toolbar_cam_back',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'كاميرا خلفية',
    th: 'กล้องหลัง',
    en: 'Back Camera',
  },
  {
    id: 'writing_toolbar_status_touch',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚡ الرسم باللمس السريع (تتبع اليد متوقف)',
    th: '⚡ วาดด้วยการสัมผัสเร็ว (ปิดติดตามมือ)',
    en: '⚡ Fast Touch Drawing (Hand tracking off)',
  },
  {
    id: 'writing_toolbar_status_drawing',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '✍️ يرسم الآن في الهواء',
    th: '✍️ กำลังวาดในอากาศ',
    en: '✍️ Drawing in mid-air',
  },
  {
    id: 'writing_toolbar_status_finger_ready',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '☝️ السبابة متصلة • قرّب الإبهام للرسم',
    th: '☝️ เชื่อมต่อนิ้วชี้แล้ว • จีบนิ้วโป้งเพื่อวาด',
    en: '☝️ Index finger ready • Pinch thumb to draw',
  },
  {
    id: 'writing_toolbar_status_two_hands_ready',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '🖐️🖐️ تم اكتشاف اليدين معاً',
    th: '🖐️🖐️ ตรวจพบมือทั้งสองข้าง',
    en: '🖐️🖐️ Both hands detected',
  },
  {
    id: 'writing_toolbar_status_one_hand_ready',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '🖐️ هيكل اليد متصل ومطابق',
    th: '🖐️ เชื่อมต่อโครงกระดูกมือแล้ว',
    en: '🖐️ Hand skeleton connected',
  },
  {
    id: 'writing_toolbar_status_point_hand',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'وجّه يدك نحو الكاميرا للبدء',
    th: 'หันมือเข้าหากล้องเพื่อเริ่มต้น',
    en: 'Point your hand toward the camera to start',
  },
  {
    id: 'writing_toolbar_status_crown_locked',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: ' • 👑 التاج مثبت',
    th: ' • 👑 สวมมงกุฎแล้ว',
    en: ' • 👑 Crown Active',
  },
  {
    id: 'writing_toolbar_pronounce_letter',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'نطق الحرف',
    th: 'ออกเสียง',
    en: 'Pronounce',
  },
  {
    id: 'writing_toolbar_listen_to',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'استمع لنطق:',
    th: 'ฟังการออกเสียง:',
    en: 'Listen to pronunciation:',
  },
  {
    id: 'writing_toolbar_save_image',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'حفظ كصورة',
    th: 'บันทึกเป็นภาพ',
    en: 'Save Image',
  },
  {
    id: 'writing_toolbar_save_image_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'حفظ وتنزيل اللوحة كصورة عالية الدقة PNG',
    th: 'บันทึกและดาวน์โหลดกระดานเป็นภาพ PNG ความละเอียดสูง',
    en: 'Save and download board as high-res PNG',
  },
  {
    id: 'writing_toolbar_undo',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تراجع',
    th: 'ย้อนกลับ',
    en: 'Undo',
  },
  {
    id: 'writing_toolbar_redo',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إعادة',
    th: 'ทำซ้ำ',
    en: 'Redo',
  },
  {
    id: 'writing_toolbar_clear_board',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مسح السبورة بالكامل',
    th: 'ล้างกระดานทั้งหมด',
    en: 'Clear Entire Board',
  },
  {
    id: 'writing_toolbar_settings_studio',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'استوديو الإعدادات والربط بالشيت',
    th: 'สตูดิโอตั้งค่าและเชื่อมต่อ Google Sheets',
    en: 'Settings Studio & Google Sheets',
  },
  {
    id: 'writing_toolbar_mobile_menu_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أدوات وخيارات السبورة',
    th: 'เครื่องมือและตัวเลือกกระดาน',
    en: 'Board Tools & Options',
  },
  {
    id: 'writing_toolbar_mobile_menu_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'قائمة الأدوات والخيارات',
    th: 'เมนูเครื่องมือและตัวเลือก',
    en: 'Tools & Options Menu',
  },
  {
    id: 'writing_toolbar_close',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إغلاق',
    th: 'ปิด',
    en: 'Close',
  },

  // مكتبة دروس الكتابة
  {
    id: 'writing_lib_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الدروس',
    th: 'บทเรียน',
    en: 'Lessons',
  },
  {
    id: 'writing_lib_subtitle',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'اختر درساً للشف والتمرن على السبورة التفاعلية أو بكاميرا الواقع المعزز AR',
    th: 'เลือกบทเรียนเพื่อฝึกคัดตามรอยบนกระดานโต้ตอบหรือกล้อง AR',
    en: 'Choose a lesson to trace & practice on the whiteboard or AR camera',
  },
  {
    id: 'writing_lib_view_grid',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'عرض البطاقات',
    th: 'มุมมองการ์ด',
    en: 'Card View',
  },
  {
    id: 'writing_lib_view_list',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'عرض القائمة',
    th: 'มุมมองรายการ',
    en: 'List View',
  },
  {
    id: 'writing_lib_topic_label',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'موضوع الدرس:',
    th: 'หัวข้อบทเรียน:',
    en: 'Lesson Topic:',
  },
  {
    id: 'writing_lib_show_completed_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إظهار الدروس التي تم تسجيل إجابتها',
    th: 'แสดงบทเรียนที่บันทึกคำตอบแล้ว',
    en: 'Show completed lessons',
  },
  {
    id: 'writing_lib_hide_completed_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إخفاء الدروس التي تم تسجيل إجابتها',
    th: 'ซ่อนบทเรียนที่บันทึกคำตอบแล้ว',
    en: 'Hide completed lessons',
  },
  {
    id: 'writing_lib_search_placeholder',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ابحث عن درس أو حرف...',
    th: 'ค้นหาบทเรียนหรือตัวอักษร...',
    en: 'Search for a lesson or letter...',
  },
  {
    id: 'writing_lib_categories_label',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الفئات:',
    th: 'หมวดหมู่:',
    en: 'Categories:',
  },
  {
    id: 'writing_lib_selected_badge',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'محدد حالياً',
    th: 'เลือกอยู่ตอนนี้',
    en: 'Currently Selected',
  },
  {
    id: 'writing_lib_default_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تمرين شف وكتابة على السبورة',
    th: 'แบบฝึกหัดคัดตามรอยและเขียนบนกระดาน',
    en: 'Tracing & writing practice on the board',
  },
  {
    id: 'writing_lib_repeat_prefix',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'التكرار: {count}',
    th: 'ทำซ้ำ: {count}',
    en: 'Repeats: {count}',
  },
  {
    id: 'writing_lib_retry_btn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إعادة التمرين',
    th: 'ทำซ้ำแบบฝึกหัด',
    en: 'Retry Exercise',
  },
  {
    id: 'writing_lib_retry_remaining',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'متبقٍ {remaining} من {max}',
    th: 'เหลือ {remaining} จาก {max}',
    en: '{remaining} of {max} left',
  },
  {
    id: 'writing_lib_retry_max_reached',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'وصلت للحد الأقصى لمحاولات الإعادة ({used} من {max})',
    th: 'ครบจำนวนครั้งที่กำหนดในการทำซ้ำแล้ว ({used} จาก {max})',
    en: 'Max retry limit reached ({used} of {max})',
  },
  {
    id: 'writing_lib_retry_locked',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الإعادة مغلقة',
    th: 'ปิดการทำซ้ำ',
    en: 'Retries Locked',
  },
  {
    id: 'writing_lib_retry_locked_lesson',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الإعادة مغلقة لهذا الدرس',
    th: 'ปิดการทำซ้ำสำหรับบทเรียนนี้',
    en: 'Retries locked for this lesson',
  },
  {
    id: 'writing_lib_listen_tooltip',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'استمع للنطق',
    th: 'ฟังเสียงอ่าน',
    en: 'Listen to pronunciation',
  },
  {
    id: 'writing_lib_all_completed',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أتممت جميع دروس هذه الفئة! اضغط على أيقونة العين أعلاه لإظهارها أو إعادتها.',
    th: 'คุณทำบทเรียนในหมวดหมู่นี้ครบทั้งหมดแล้ว! กดไอคอนรูปตาด้านบนเพื่อแสดงหรือทำซ้ำ',
    en: 'You completed all lessons in this category! Click the eye icon above to show or retry them.',
  },
  {
    id: 'writing_lib_no_lessons',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'لا توجد دروس مضافة بعد في تمرين الكتابة',
    th: 'ยังไม่มีบทเรียนในแบบฝึกหัดการเขียน',
    en: 'No lessons added yet in Writing Exercise',
  },
  {
    id: 'writing_lib_no_lessons_in_cat',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'لا توجد دروس في الفئة "{category}"',
    th: 'ไม่มีบทเรียนในหมวดหมู่ "{category}"',
    en: 'No lessons in category "{category}"',
  },
  {
    id: 'writing_lib_no_lessons_hint',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'يمكنك إضافة الدروس من لوحة الإدارة في تبويب «تمرين الكتابة» أو مزامنتها من ورقة ArabicLessons.',
    th: 'คุณสามารถเพิ่มบทเรียนได้จากแผงควบคุมในแท็บ "แบบฝึกหัดการเขียน" หรือซิงค์จากชีต ArabicLessons',
    en: 'Add lessons from Admin Panel under "Writing Exercise" or sync from ArabicLessons sheet.',
  },
  {
    id: 'writing_lib_switch_cat_hint',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'يمكنك التبديل إلى فئة أخرى أو اختيار موضوع مختلف من القائمة بالأعلى.',
    th: 'คุณสามารถสลับไปหมวดหมู่อื่นหรือเลือกหัวข้ออื่นจากรายการด้านบน',
    en: 'You can switch to another category or select a different topic above.',
  },
  {
    id: 'writing_diff_easy',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'سهل',
    th: 'ง่าย',
    en: 'Easy',
  },
  {
    id: 'writing_diff_medium',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'متوسط',
    th: 'ปานกลาง',
    en: 'Medium',
  },
  {
    id: 'writing_diff_hard',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'متقدم',
    th: 'ขั้นสูง',
    en: 'Advanced',
  },

  // شريط السبورة وأزرار التمرين والتقييم
  {
    id: 'writing_canvas_recenter',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'توسيط اللوحة',
    th: 'จัดกึ่งกลางกระดาน',
    en: 'Center Board',
  },
  {
    id: 'writing_canvas_empty_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'السبورة جاهزة للتدريب',
    th: 'กระดานพร้อมสำหรับการฝึก',
    en: 'Whiteboard Ready',
  },
  {
    id: 'writing_canvas_empty_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'يرجى اختيار درس من مكتبة الدروس أولاً، ثم النقر على زر ( ابدأ ) للبدء في كتابة الحرف وتقييم مسار القلم.',
    th: 'กรุณาเลือกบทเรียนจากคลังบทเรียนก่อน แล้วกดปุ่ม ( เริ่ม ) เพื่อเริ่มเขียนตัวอักษรและประเมินเส้นทาง',
    en: 'Please choose a lesson from the library first, then click ( Start ) to begin writing and path evaluation.',
  },
  {
    id: 'writing_canvas_choose_lesson_btn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'اختيار درس من المكتبة 📚',
    th: 'เลือกบทเรียนจากคลัง 📚',
    en: 'Choose Lesson from Library 📚',
  },
  {
    id: 'writing_canvas_choose_lesson_short',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'اختيار درس 📚',
    th: 'เลือกบทเรียน 📚',
    en: 'Choose Lesson 📚',
  },
  {
    id: 'writing_canvas_choose_lesson_hint',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'اختر درساً أولاً ثم انقر ( ابدأ ) لبدء الرسم',
    th: 'เลือกบทเรียนก่อนแล้วกด ( เริ่ม ) เพื่อเริ่มวาด',
    en: 'Choose a lesson first, then click ( Start ) to draw',
  },
  {
    id: 'writing_btn_start',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '( ابدأ )',
    th: '( เริ่ม )',
    en: '( Start )',
  },
  {
    id: 'writing_btn_start_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'بدء التمرين',
    th: 'เริ่มแบบฝึกหัด',
    en: 'Start Exercise',
  },
  {
    id: 'writing_btn_evaluate',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تقييم',
    th: 'ประเมินผล',
    en: 'Evaluate',
  },
  {
    id: 'writing_btn_evaluate_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تقييم الرسم وعرض النتيجة',
    th: 'ประเมินผลและแสดงคะแนน',
    en: 'Evaluate drawing and view score',
  },
  {
    id: 'writing_btn_close_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إغلاق ومسح السبورة والعودة لقائمة الدروس',
    th: 'ปิด ล้างกระดาน และกลับสู่รายการบทเรียน',
    en: 'Close, clear board, and return to lessons',
  },
  {
    id: 'writing_btn_repeat_badge',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تكرار',
    th: 'ทำซ้ำ',
    en: 'Rep',
  },
  {
    id: 'writing_next_rep_prompt',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ابدأ الرسمة {ordinal}',
    th: 'เริ่มวาดครั้งที่ {ordinal}',
    en: 'Start drawing {ordinal}',
  },
  {
    id: 'writing_btn_start_next_rep',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'بدء الرسمة التالية',
    th: 'เริ่มวาดครั้งถัดไป',
    en: 'Start next drawing',
  },
  {
    id: 'writing_step_label',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الخطوة {current} من {total}',
    th: 'ขั้นตอนที่ {current} จาก {total}',
    en: 'Step {current} of {total}',
  },
  {
    id: 'writing_step_short',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '{current} من {total}',
    th: '{current} / {total}',
    en: '{current} of {total}',
  },
  {
    id: 'writing_step_listen_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'استمع لتوجيه الخطوة',
    th: 'ฟังคำแนะนำขั้นตอน',
    en: 'Listen to step guidance',
  },
  {
    id: 'writing_btn_restart_from_begin',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إعادة التمرين من البداية',
    th: 'เริ่มแบบฝึกหัดใหม่ตั้งแต่ต้น',
    en: 'Restart exercise from beginning',
  },
  {
    id: 'writing_airpen_locked_short',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مقفل',
    th: 'ล็อก',
    en: 'Locked',
  },
  {
    id: 'writing_airpen_active_short',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مفعّل',
    th: 'เปิด',
    en: 'Active',
  },
  {
    id: 'writing_btn_move',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تحريك',
    th: 'ย้ายตำแหน่ง',
    en: 'Move',
  },
  {
    id: 'writing_btn_move_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تحريك وتكبير/تصغير موضع الصورة',
    th: 'ย้ายและปรับขนาดตำแหน่งรูปภาพ',
    en: 'Move and resize template position',
  },
  {
    id: 'writing_move_popover_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ضبط مكان وحجم الصورة',
    th: 'ปรับตำแหน่งและขนาดรูปภาพ',
    en: 'Adjust Template Position & Size',
  },
  {
    id: 'writing_move_clear_warning',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'امسح الحبر أولاً قبل تحريك الحرف حتى تبقى دقة التقييم صحيحة.',
    th: 'ล้างหมึกก่อนย้ายตำแหน่งตัวอักษรเพื่อความแม่นยำในการประเมิน',
    en: 'Clear ink first before moving template so evaluation stays accurate.',
  },
  {
    id: 'writing_move_clear_btn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مسح الحبر للتحريك',
    th: 'ล้างหมึกเพื่อย้ายตำแหน่ง',
    en: 'Clear Ink to Move',
  },
  {
    id: 'writing_move_pin_locked',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مثبت لجميع الدروس ✓',
    th: 'ปักหมุดไว้กับทุกบทเรียน ✓',
    en: 'Pinned for All Lessons ✓',
  },
  {
    id: 'writing_move_pin_btn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تثبيت هذا الموضع لكل الصور',
    th: 'ปักหมุดตำแหน่งนี้กับทุกภาพ',
    en: 'Pin Position for All Templates',
  },
  {
    id: 'writing_btn_tools_short',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الأدوات',
    th: 'เครื่องมือ',
    en: 'Tools',
  },
  {
    id: 'writing_btn_fullscreen_enter',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تكبير الشاشة ملء العرض',
    th: 'ขยายเต็มหน้าจอ',
    en: 'Fullscreen',
  },
  {
    id: 'writing_btn_fullscreen_exit',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تصغير الشاشة',
    th: 'ออกจากเต็มหน้าจอ',
    en: 'Exit Fullscreen',
  },
  {
    id: 'writing_ghost_comparing',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '👻 مقارنة الظل الذهبي للحرف',
    th: '👻 เปรียบเทียบกับเงาสีทอง',
    en: '👻 Comparing Golden Shadow',
  },
  {
    id: 'writing_ghost_hide',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إخفاء الظل',
    th: 'ซ่อนเงา',
    en: 'Hide Shadow',
  },
  {
    id: 'writing_ghost_back_eval',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'العودة للتقييم',
    th: 'กลับสู่หน้าประเมิน',
    en: 'Back to Evaluation',
  },
  {
    id: 'writing_diag_correct',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'صحيح',
    th: 'ถูกต้อง',
    en: 'Correct',
  },
  {
    id: 'writing_diag_off_path',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'خارج المسار',
    th: 'ออกนอกเส้นทาง',
    en: 'Off Path',
  },
  {
    id: 'writing_diag_gap',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'فراغ السُمك',
    th: 'ช่องว่างความหนา',
    en: 'Thickness Gap',
  },
  {
    id: 'writing_diag_hide',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إخفاء التشخيص',
    th: 'ซ่อนการวิเคราะห์',
    en: 'Hide Diagnostic',
  },
  {
    id: 'writing_diag_show',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تلوين الأخطاء',
    th: 'แสดงสีวิเคราะห์ข้อผิดพลาด',
    en: 'Color Errors',
  },

  // نافذة النتائج الجانبية والتقييم
  {
    id: 'writing_eval_hand_steadiness',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ثبات اليد',
    th: 'ความนิ่งของมือ',
    en: 'Hand Steadiness',
  },
  {
    id: 'writing_eval_balance_start',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الاتزان والبداية',
    th: 'ความสมดุลและจุดเริ่ม',
    en: 'Balance & Start',
  },
  {
    id: 'writing_eval_start_end',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'البداية والنهاية',
    th: 'จุดเริ่มและจุดจบ',
    en: 'Start & End',
  },
  {
    id: 'writing_eval_board_balance',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'توازن اللوحة',
    th: 'ความสมดุลกระดาน',
    en: 'Board Balance',
  },
  {
    id: 'writing_eval_shape_match',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تطابق الشكل',
    th: 'ความตรงกับรูปทรง',
    en: 'Shape Match',
  },
  {
    id: 'writing_eval_shape_adherence',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الالتزام بالشكل',
    th: 'การเขียนตามรูปทรง',
    en: 'Shape Adherence',
  },
  {
    id: 'writing_eval_path_accuracy',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'دقة المسار',
    th: 'ความแม่นยำเส้นทาง',
    en: 'Path Accuracy',
  },
  {
    id: 'writing_eval_detail_richness',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ثراء التفاصيل',
    th: 'รายละเอียดผลงาน',
    en: 'Detail Richness',
  },
  {
    id: 'writing_eval_feature_coverage',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تغطية المعالم',
    th: 'ครอบคลุมโครงสร้าง',
    en: 'Feature Coverage',
  },
  {
    id: 'writing_eval_coverage_fill',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'التغطية والامتلاء',
    th: 'ความครอบคลุมและเต็ม',
    en: 'Coverage & Fill',
  },
  {
    id: 'writing_eval_letter_thickness',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'سُمك الحرف',
    th: 'ความหนาตัวอักษร',
    en: 'Letter Thickness',
  },
  {
    id: 'writing_eval_show_letter',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'عرض الحرف',
    th: 'แสดงตัวอักษร',
    en: 'Show Letter',
  },
  {
    id: 'writing_eval_hide_letter',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إخفاء الحرف',
    th: 'ซ่อนตัวอักษร',
    en: 'Hide Letter',
  },
  {
    id: 'writing_eval_retry_locked',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مقفول (انتهت الإعادة)',
    th: 'ถูกล็อก (ครบจำนวนครั้ง)',
    en: 'Locked (No Retries)',
  },
  {
    id: 'writing_eval_submit',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تسجيل الإجابة',
    th: 'บันทึกคำตอบ',
    en: 'Submit Answer',
  },
  {
    id: 'writing_eval_submitting',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'جاري الحفظ...',
    th: 'กำลังบันทึก...',
    en: 'Saving...',
  },
  {
    id: 'writing_eval_submitted',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تم التسجيل',
    th: 'บันทึกแล้ว',
    en: 'Submitted',
  },
  {
    id: 'writing_eval_submitted_msg',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تم تسجيل الإجابة',
    th: 'บันทึกคำตอบเรียบร้อยแล้ว',
    en: 'Answer submitted!',
  },
  {
    id: 'writing_eval_login_required',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'يرجى تسجيل الدخول أولاً لحفظ إجابتك',
    th: 'กรุณาเข้าสู่ระบบก่อนเพื่อบันทึกคำตอบของคุณ',
    en: 'Please sign in first to save your answer',
  },
  {
    id: 'writing_eval_connect_err',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'حدث خطأ أثناء الاتصال بالخادم لرفع الإجابة',
    th: 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์',
    en: 'Server connection error while uploading answer',
  },
  {
    id: 'writing_eval_save_err',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تعذر حفظ الإجابة في Google Sheets',
    th: 'ไม่สามารถบันทึกคำตอบใน Google Sheets',
    en: 'Could not save answer to Google Sheets',
  },
  {
    id: 'writing_cursor_locked',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '🔒 القلم مقفل',
    th: '🔒 ปากกาล็อก',
    en: '🔒 Pen Locked',
  },
  {
    id: 'writing_cursor_core',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '✨ داخل الحرف',
    th: '✨ อยู่ในตัวอักษร',
    en: '✨ On Letter',
  },
  {
    id: 'writing_cursor_grazing',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '✍️ قريب من المسار',
    th: '✍️ ใกล้เส้นทาง',
    en: '✍️ Near Path',
  },
  {
    id: 'writing_cursor_off',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚠️ خارج المسار',
    th: '⚠️ ออกนอกเส้นทาง',
    en: '⚠️ Off Path',
  },
  {
    id: 'writing_cursor_drawing',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '✍️ يرسم',
    th: '✍️ กำลังวาด',
    en: '✍️ Drawing',
  },

  // رسائل التنبيه والتوجيه والتقييم الذكي للكتابة
  {
    id: 'writing_alert_draw_first',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚠️ ارسم أولاً على السبورة ثم اضغط للتقييم ✍️',
    th: '⚠️ กรุณาวาดบนกระดานก่อนแล้วกดประเมิน ✍️',
    en: '⚠️ Draw on the board first, then press Evaluate ✍️',
  },
  {
    id: 'writing_alert_choose_lesson_first',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚠️ يرجى اختيار درس أولاً للبدء في التدريب 📚',
    th: '⚠️ กรุณาเลือกบทเรียนก่อนเพื่อเริ่มฝึก 📚',
    en: '⚠️ Please choose a lesson first to start training 📚',
  },
  {
    id: 'writing_alert_eval_done',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '🔒 اكتمل التقييم! انقر (إعادة التمرين) أو اختر درساً جديداً للرسم مجدداً ✍️',
    th: '🔒 ประเมินผลเสร็จสิ้น! กด (ทำซ้ำแบบฝึกหัด) หรือเลือกบทเรียนใหม่ ✍️',
    en: '🔒 Evaluation complete! Click (Retry) or choose a new lesson ✍️',
  },
  {
    id: 'writing_alert_click_start',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚠️ انقر على زر ( ابدأ ) في الشريط لبدء التمرين وسماع التوجيه 🎧',
    th: '⚠️ กดปุ่ม ( เริ่ม ) บนแถบด้านบนเพื่อเริ่มแบบฝึกหัด 🎧',
    en: '⚠️ Click ( Start ) on the bar to begin the exercise 🎧',
  },
  {
    id: 'writing_alert_start_green',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تنبيه: ابدأ الرسم من النقطة الخضراء 🟢',
    th: 'แจ้งเตือน: เริ่มวาดจากจุดสีเขียว 🟢',
    en: 'Alert: Start drawing from the green dot 🟢',
  },
  {
    id: 'writing_alert_reach_red',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تنبيه: يجب إيصال القلم إلى النقطة الحمراء 🔴 لإكمال الخطوة',
    th: 'แจ้งเตือน: ลากเส้นไปจนถึงจุดสีแดง 🔴 เพื่อจบขั้นตอน',
    en: 'Alert: Reach the red dot 🔴 to complete the step',
  },
  {
    id: 'writing_alert_off_path',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚠️ تنبيه: خرج القلم عن مسار الحرف! التزم بالحبر',
    th: '⚠️ แจ้งเตือน: ปากกาออกนอกเส้นทางตัวอักษร!',
    en: '⚠️ Alert: Pen went off the letter path! Stay on track',
  },
  {
    id: 'writing_alert_off_path_strict',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تنبيه: خرج القلم عن مسار الحرف! يجب الاستمرار على المسار دون انقطاع ✍️',
    th: 'แจ้งเตือน: ปากกาออกนอกเส้นทาง! ต้องลากต่อเนื่องตามแนวเส้น ✍️',
    en: 'Alert: Pen left the path! Trace along the stroke continuously ✍️',
  },
  {
    id: 'writing_alert_trace_accurately',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تنبيه: يجب الرسم فوق مسار خط الحرف بدقة ✍️',
    th: 'แจ้งเตือน: ต้องวาดทับบนเส้นทางตัวอักษรให้แม่นยำ ✍️',
    en: 'Alert: Trace accurately over the letter path ✍️',
  },
  {
    id: 'writing_alert_adv_thickness',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '⚠️ المستوى المتقدم يتطلب تغطية سُمك الحرف بنسبة 75% على الأقل (الحالي: {score}%) — املأ عرض الحرف',
    th: '⚠️ ระดับขั้นสูงต้องถมความหนาตัวอักษรอย่างน้อย 75% (ปัจจุบัน: {score}%)',
    en: '⚠️ Advanced level requires at least 75% thickness coverage (current: {score}%)',
  },
  {
    id: 'writing_alert_step_done',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'رائع! أتممت {step} بنجاح ✓',
    th: 'ยอดเยี่ยม! คุณผ่าน {step} สำเร็จแล้ว ✓',
    en: 'Great! Completed {step} successfully ✓',
  },
  {
    id: 'writing_alert_step_done_warn',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تم اجتياز {step} — ملاحظة: حاول الالتزام بمسار الحرف ✍️',
    th: 'ผ่าน {step} แล้ว — ข้อสังเกต: พยายามเขียนให้ตรงแนวเส้น ✍️',
    en: 'Passed {step} — Note: Try following the path closely ✍️',
  },
  {
    id: 'writing_alert_all_steps_note',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تم اجتياز النقاط بنجاح! ننصح بالالتزام بمسار الحرف أكثر في التمرين القادم ✍️',
    th: 'ผ่านจุดครบทั้งหมดแล้ว! แนะนำให้เขียนตามแนวเส้นให้แม่นยำขึ้นในครั้งถัดไป ✍️',
    en: 'Passed all checkpoints! Try staying closer to the path next time ✍️',
  },
  {
    id: 'writing_alert_eval_final_multi',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'النتيجة الكلية النهائية: {score}% 🎉',
    th: 'คะแนนเฉลี่ยรวมสุดท้าย: {score}% 🎉',
    en: 'Final Overall Score: {score}% 🎉',
  },
  {
    id: 'writing_alert_eval_final_single',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تم التقييم: الدرجة النهائية {score}% 🎉',
    th: 'ประเมินผลแล้ว: คะแนนสุดท้าย {score}% 🎉',
    en: 'Evaluated: Final Score {score}% 🎉',
  },
  {
    id: 'writing_fb_blind_high',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ذاكرة بصرية مذهلة! تطابق رائع مع الحرف الأصلي 🏆',
    th: 'ความจำภาพน่าทึ่ง! ตรงกับตัวอักษรต้นฉบับมาก 🏆',
    en: 'Amazing visual memory! Great match with original letter 🏆',
  },
  {
    id: 'writing_fb_blind_mid',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'محاولة جيدة من الذاكرة! قارن رسمتك مع الظل الذهبي للحرف ✍️',
    th: 'พยายามได้ดีจากความจำ! เปรียบเทียบกับเงาสีทอง ✍️',
    en: 'Good attempt from memory! Compare with the golden shadow ✍️',
  },
  {
    id: 'writing_fb_blind_low',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أحسنت المحاولة! راجع الظل الذهبي للحرف وأعد التجربة 💪',
    th: 'พยายามได้ดี! ตรวจสอบเงาสีทองแล้วลองใหม่อีกครั้ง 💪',
    en: 'Good effort! Check the golden shadow and try again 💪',
  },
  {
    id: 'writing_fb_freehand_high',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'لوحة إبداعية مبهرة! ثبات يد وتوازن فني متميز 🎨🌟',
    th: 'ผลงานสร้างสรรค์น่าทึ่ง! มือนิ่งและสมดุลศิลปะยอดเยี่ยม 🎨🌟',
    en: 'Stunning creative board! Great steadiness & balance 🎨🌟',
  },
  {
    id: 'writing_fb_freehand_high_ar',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إبداع فني مذهل بالواقع المعزز! ثبات وتوازن رائع في اللوحة 🎨👑',
    th: 'สุดยอดความคิดสร้างสรรค์ AR! ความนิ่งและสมดุลยอดเยี่ยม 🎨👑',
    en: 'Amazing AR creativity! Great steadiness & board balance 🎨👑',
  },
  {
    id: 'writing_fb_freehand_mid',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'رسم حر متوازن وجميل 🖌️ ({tip})',
    th: 'วาดอิสระได้อย่างสมดุลและสวยงาม 🖌️ ({tip})',
    en: 'Balanced and lovely freehand drawing 🖌️ ({tip})',
  },
  {
    id: 'writing_fb_freehand_low',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'محاولة فنية جميلة 🎨 ({tip})',
    th: 'ความพยายามทางศิลปะที่สวยงาม 🎨 ({tip})',
    en: 'Nice artistic attempt 🎨 ({tip})',
  },
  {
    id: 'writing_fb_tip_details',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'جرّب إضافة لمسات وتفاصيل متنوعة لإثراء اللوحة أكثر.',
    th: 'ลองเพิ่มรายละเอียดและลวดลายให้ภาพดูสมบูรณ์ยิ่งขึ้น',
    en: 'Try adding varied touches and details to enrich your drawing.',
  },
  {
    id: 'writing_fb_tip_balance',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'احرص على توسيط وتوزيع الرسم داخل اللوحة بشكل متناغم.',
    th: 'จัดวางและกระจายภาพให้อยู่กึ่งกลางกระดานอย่างสมดุล',
    en: 'Keep the drawing centered and evenly balanced on the board.',
  },
  {
    id: 'writing_fb_tip_steadiness',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ارسم بانسيابية وهدوء ليزداد ثبات واستمرارية الخط.',
    th: 'วาดอย่างนุ่มนวลและต่อเนื่องเพื่อให้เส้นนิ่งขึ้น',
    en: 'Draw smoothly and calmly for steadier strokes.',
  },
  {
    id: 'writing_fb_std_high',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ما شاء الله! خط متقن وجريان قلم متميز 🌟',
    th: 'มาชาอัลลอฮ์! ลายมือประณีตและการลากเส้นยอดเยี่ยม 🌟',
    en: 'Excellent! Proficient calligraphy & smooth pen flow 🌟',
  },
  {
    id: 'writing_fb_std_high_ar',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ما شاء الله! أداء متقن بالواقع المعزز وتفوق رائع 👑',
    th: 'มาชาอัลลอฮ์! ผลงาน AR แม่นยำและโดดเด่น 👑',
    en: 'Excellent AR performance and great mastery 👑',
  },
  {
    id: 'writing_fb_std_mid',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'جيد جداً! رسم متوازن وجميل 👍 ({tip})',
    th: 'ดีมาก! การวาดสมดุลและสวยงาม 👍 ({tip})',
    en: 'Very good! Balanced and neat drawing 👍 ({tip})',
  },
  {
    id: 'writing_fb_std_mid_ar',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'أحسنت! رسم جميل بالواقع المعزز ✨ ({tip})',
    th: 'เก่งมาก! วาดในโหมด AR ได้สวยงาม ✨ ({tip})',
    en: 'Well done! Nice AR drawing ✨ ({tip})',
  },
  {
    id: 'writing_fb_std_low',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'محاولة طيبة! {tip} ✍️',
    th: 'ความพยายามที่ดี! {tip} ✍️',
    en: 'Good attempt! {tip} ✍️',
  },
  {
    id: 'writing_fb_std_low_ar',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'محاولة طيبة بالواقع المعزز! {tip} ✍️',
    th: 'ความพยายามที่ดีในโหมด AR! {tip} ✍️',
    en: 'Good AR attempt! {tip} ✍️',
  },
  {
    id: 'writing_fb_std_focus',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'بداية تحتاج إلى تركيز أكثر: {tip} 💪',
    th: 'การเริ่มต้นที่ดี แต่ควรเพิ่มสมาธิอีกนิด: {tip} 💪',
    en: 'Needs a bit more focus: {tip} 💪',
  },
  {
    id: 'writing_fb_tip_cov_blind',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'حاول ملء معالم الشكل ومساحته بشكل أوضح.',
    th: 'พยายามเติมรายละเอียดและพื้นที่ของรูปทรงให้ชัดเจนขึ้น',
    en: 'Try filling the shape outline and area more clearly.',
  },
  {
    id: 'writing_fb_tip_cov',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'حاول ملء كامل سمك وامتلاء الشكل بالقلم.',
    th: 'พยายามเติมความหนาและความเต็มของตัวอักษรด้วยปากกา',
    en: 'Try filling the full stroke thickness with your pen.',
  },
  {
    id: 'writing_fb_tip_path_blind',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'قارن رسمتك مع الظل الذهبي وحاول ضبط النسب والانحناء.',
    th: 'เปรียบเทียบกับเงาสีทองเพื่อปรับสัดส่วนและความโค้ง',
    en: 'Compare with the golden shadow to refine proportions.',
  },
  {
    id: 'writing_fb_tip_path',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'التزم بحدود الرسمة دون خروج عن المسار.',
    th: 'รักษาแนวเส้นให้อยู่ภายในขอบเขตของแบบฝึกหัด',
    en: 'Stay within the template boundaries without going off path.',
  },
  {
    id: 'writing_fb_tip_startend',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'انتبه لنقطة انطلاق الحرف ونقطة نهايته بدقة.',
    th: 'ใส่ใจจุดเริ่มต้นและจุดสิ้นสุดของตัวอักษรให้แม่นยำ',
    en: 'Pay close attention to the exact start and end points.',
  },
  {
    id: 'writing_fb_tip_ar_steady',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'ثبت يدك أمام الكاميرا وارسم ببطء وتأنٍ لتتحسن النتيجة.',
    th: 'จับมือให้นิ่งหน้ากล้องและวาดช้าๆ เพื่อให้ผลลัพธ์ดีขึ้น',
    en: 'Keep your hand steady before the camera and draw slowly.',
  },

  // نافذة المساعدة والاحتفال والكاميرا
  {
    id: 'writing_celebrate_ar',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '{title} — درجة الإتقان {score}%!',
    th: '{title} — ระดับความแม่นยำ {score}%!',
    en: '{title} — Mastery {score}%!',
  },
  {
    id: 'writing_celebrate_high',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '🌟 إبداع رائع! أتقنت كتابة الحرف بدرجة {score}%',
    th: '🌟 ยอดเยี่ยมมาก! คุณเขียนตัวอักษรได้แม่นยำถึง {score}%',
    en: '🌟 Amazing! Mastered the letter with {score}%!',
  },
  {
    id: 'writing_celebrate_good',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: '👏 أحسنت! أتممت التمرين بنجاح بدرجة {score}%',
    th: '👏 เก่งมาก! ทำแบบฝึกหัดสำเร็จด้วยคะแนน {score}%',
    en: '👏 Well done! Completed exercise with {score}%!',
  },
  {
    id: 'writing_reed_bevel',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'شطفة قلم القصبة:',
    th: 'มุมตัดปากกาคัดลายมือ:',
    en: 'Reed Pen Bevel:',
  },
  {
    id: 'writing_help_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'دليل السبورة والواقع المعزز AR',
    th: 'คู่มือกระดานโต้ตอบและ AR',
    en: 'Whiteboard & AR Guide',
  },
  {
    id: 'writing_help_s1_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'السبورة التفاعلية:',
    th: 'กระดานโต้ตอบ:',
    en: 'Interactive Whiteboard:',
  },
  {
    id: 'writing_help_s1_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'استخدم إصبعك أو قلم الشاشة أو الماوس للرسم. يمكنك التحكم بزاوية وسُمك القلم والألوان من زر أدوات الرسم.',
    th: 'ใช้นิ้ว ปากกาสไตลัส หรือเมาส์ในการวาด คุณสามารถปรับมุม ความหนา และสีปากกาได้จากปุ่มเครื่องมือวาด',
    en: 'Use finger, stylus, or mouse to draw. Adjust nib angle, size, and colors from Drawing Tools.',
  },
  {
    id: 'writing_help_s2_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'خيارات التتبع المجمعة:',
    th: 'ตัวเลือกการติดตามมือ:',
    en: 'Tracking Options:',
  },
  {
    id: 'writing_help_s2_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'عند تشغيل الواقع المعزز AR، اضغط زر خيارات التتبع للتبديل بين تتبع السبابة ☝️، أو هيكل يد واحدة 🖐️، أو هيكل يدين 🖐️🖐️، وتفعيل التاج الملكي 👑.',
    th: 'เมื่อเปิดโหมด AR ให้กดปุ่มตัวเลือกเพื่อสลับระหว่างการติดตามนิ้วชี้ ☝️ มือเดียว 🖐️ สองมือ 🖐️🖐️ และเปิดมงกุฎเกียรติยศ 👑',
    en: 'In AR mode, press options to switch between index finger ☝️, one hand 🖐️, two hands 🖐️🖐️, and Royal Crown 👑.',
  },
  {
    id: 'writing_help_s3_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'الرسم الدقيق في الهواء:',
    th: 'การวาดในอากาศอย่างแม่นยำ:',
    en: 'Precision Air Drawing:',
  },
  {
    id: 'writing_help_s3_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تطابق نقطة الرسم طرف إصبع السبابة تماماً. عند تقريب الإبهام والسبابة (Pinch) يبدأ القلم بالرسم من طرف إصبعك مباشرة.',
    th: 'จุดวาดจะตรงกับปลายนิ้วชี้พอดี เมื่อจีบนิ้วโป้งและนิ้วชี้เข้าหากัน ปากกาจะเริ่มวาดจากปลายนิ้วทันที',
    en: 'The drawing point aligns with your index fingertip. Pinch thumb and index finger together to draw in mid-air.',
  },
  {
    id: 'writing_help_s4_title',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'مكتبة الدروس والمتابعة:',
    th: 'คลังบทเรียนและการติดตามผล:',
    en: 'Lesson Library & Practice:',
  },
  {
    id: 'writing_help_s4_desc',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'من خلال مكتبة الدروس، يمكنك اختيار أي حرف أو كلمة أو رسمة للتدريب والتقييم وحفظ النتيجة في سجل الطالب.',
    th: 'จากคลังบทเรียน คุณสามารถเลือกตัวอักษร คำ หรือแบบฝึกหัดเพื่อฝึกและบันทึกคะแนนลงในประวัตินักเรียน',
    en: 'From the lesson library, choose any letter, word, or drawing to practice, evaluate, and save your score.',
  },
  {
    id: 'writing_help_got_it',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'فهمت، لنبدأ الرسم!',
    th: 'เข้าใจแล้ว เริ่มวาดกันเลย!',
    en: 'Got it, let\'s draw!',
  },
  {
    id: 'writing_ar_loading',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'جاري تشغيل كاميرا الواقع المعزز...',
    th: 'กำลังเปิดกล้อง AR...',
    en: 'Starting AR Camera...',
  },
  {
    id: 'writing_ar_cam_error',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'تعذر فتح الكاميرا. يرجى التأكد من منح الإذن للمتصفح والمحاولة مجدداً',
    th: 'ไม่สามารถเปิดกล้องได้ กรุณาตรวจสอบสิทธิ์การเข้าถึงกล้องในเบราว์เซอร์และลองอีกครั้ง',
    en: 'Could not open camera. Please check browser permissions and try again.',
  },
  {
    id: 'writing_ar_retry_cam',
    category: 'writing',
    categoryLabel: 'تمرين الكتابة والسبورة (4)',
    ar: 'إعادة المحاولة',
    th: 'ลองใหม่อีกครั้ง',
    en: 'Retry Camera',
  },

  // ==========================================
  // الموضع السابع: تحدي الصيد AR (صيد - الترجمة 4)
  // ==========================================
  {
    id: 'catch_no_exercises',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'لا توجد تمارين صيد متاحة حالياً. يمكن للمعلم إضافتها من لوحة الإدارة.',
    th: 'ยังไม่มีแบบฝึกหัดจับตัวอักษรในขณะนี้ ครูสามารถเพิ่มได้จากแผงควบคุม',
    en: 'No AR Catch exercises available right now. Teacher can add them from Admin Panel.',
  },
  {
    id: 'catch_home_btn',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'الصفحة الرئيسية',
    th: 'หน้าแรก',
    en: 'Home',
  },
  {
    id: 'catch_prev_exercise',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'التمرين السابق',
    th: 'ข้อก่อนหน้า',
    en: 'Previous Exercise',
  },
  {
    id: 'catch_next_exercise',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'التمرين التالي',
    th: 'ข้อถัดไป',
    en: 'Next Exercise',
  },
  {
    id: 'catch_camera_on',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'كاميرا AR مفعلة',
    th: 'เปิดกล้อง AR อยู่',
    en: 'AR Camera Enabled',
  },
  {
    id: 'catch_touch_mode',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'وضع اللمس والفأرة',
    th: 'โหมดสัมผัสและเมาส์',
    en: 'Touch & Mouse Mode',
  },
  {
    id: 'catch_ar_on_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'كاميرا AR',
    th: 'กล้อง AR',
    en: 'AR Camera',
  },
  {
    id: 'catch_ar_off_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'خلفية داكنة',
    th: 'พื้นหลังมืด',
    en: 'Dark Backdrop',
  },
  {
    id: 'catch_ar_settings',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إعدادات اليد والكاميرا',
    th: 'ตั้งค่ามือและกล้อง',
    en: 'Hand & Camera Settings',
  },
  {
    id: 'catch_resume_motion',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تشغيل حركة الحروف',
    th: 'เล่นการเคลื่อนไหวตัวอักษร',
    en: 'Resume Bubble Motion',
  },
  {
    id: 'catch_pause_motion',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تثبيت الحروف مؤقتاً',
    th: 'หยุดการเคลื่อนไหวชั่วคราว',
    en: 'Pause Bubble Motion',
  },
  {
    id: 'catch_shuffle_btn',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'توزيع جديد للفقاعات',
    th: 'สุ่มจัดเรียงฟองใหม่',
    en: 'Shuffle Bubbles',
  },
  {
    id: 'catch_hand_pinched',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'قابض ✊',
    th: 'จีบนิ้วจับแล้ว ✊',
    en: 'Pinching ✊',
  },
  {
    id: 'catch_hand_open',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'يد مكتشفة 🖐️',
    th: 'ตรวจพบมือ 🖐️',
    en: 'Hand Detected 🖐️',
  },
  {
    id: 'catch_hand_off',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'يد معطلة',
    th: 'ปิดติดตามมือ',
    en: 'Hand Off',
  },
  {
    id: 'catch_hand_waiting',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'بانتظار اليد...',
    th: 'กำลังรอตรวจจับมือ...',
    en: 'Waiting for hand...',
  },
  {
    id: 'catch_ar_method_label',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'طريقة اصطياد الحرف باليد:',
    th: 'วิธีจับตัวอักษรด้วยมือ:',
    en: 'Hand Catching Method:',
  },
  {
    id: 'catch_method_pinch_drag',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'قبض وسحب (السبابة + الإبهام)',
    th: 'จีบนิ้วแล้วลากวาง (ชี้ + โป้ง)',
    en: 'Pinch & Drag (Thumb + Index)',
  },
  {
    id: 'catch_method_pinch_drag_hint',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'قرّب الإبهام والسبابة على الحرف لالتقاطه ثم اسحبه لصندوق الإجابة بالأسفل وأفلته.',
    th: 'จีบนิ้วโป้งและนิ้วชี้บนตัวอักษรเพื่อจับ แล้วลากไปปล่อยในกล่องคำตอบด้านล่าง',
    en: 'Meet thumb & index on a bubble to grab it, drag down to the Answer Box, and release.',
  },
  {
    id: 'catch_method_pinch_tap',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'نقرة (السبابة + الإبهام)',
    th: 'จีบนิ้วแตะ (ชี้ + โป้ง)',
    en: 'Pinch Tap (Thumb + Index)',
  },
  {
    id: 'catch_method_pinch_tap_hint',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'وجّه المؤشر على الحرف ثم طبّق السبابة والإبهام معاً لوضعه مباشرة في الصندوق.',
    th: 'เล็งไปที่ตัวอักษรแล้วจีบนิ้วชี้กับนิ้วโป้งประกบกันเพื่อเก็บเข้ากล่องทันที',
    en: 'Point at a bubble and pinch thumb + index together to place it right into the box.',
  },
  {
    id: 'catch_method_hover_touch',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'لمس بالسبابة فقط (تلقائي)',
    th: 'แตะด้วยนิ้วชี้เท่านั้น (อัตโนมัติ)',
    en: 'Index Hover Only (Auto)',
  },
  {
    id: 'catch_method_hover_touch_hint',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'ثبّت إصبع السبابة فوق الحرف نصف ثانية ليتم التقاطه تلقائياً دون قبض.',
    th: 'จ่อปลายนิ้วชี้ค้างไว้บนตัวอักษรครึ่งวินาทีเพื่อจับอัตโนมัติโดยไม่ต้องจีบนิ้ว',
    en: 'Hold your index finger over a bubble for half a second to auto-catch.',
  },
  {
    id: 'catch_mode_badge_pinch_drag',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'السبابة + الإبهام (سحب)',
    th: 'ชี้ + โป้ง (ลากวาง)',
    en: 'Pinch & Drag',
  },
  {
    id: 'catch_mode_badge_pinch_tap',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'السبابة + الإبهام (نقر)',
    th: 'ชี้ + โป้ง (จีบแตะ)',
    en: 'Pinch Tap',
  },
  {
    id: 'catch_mode_badge_hover',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'لمس بالسبابة',
    th: 'สัมผัสด้วยนิ้วชี้',
    en: 'Index Hover',
  },
  {
    id: 'catch_tracking_display',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'عرض شكل اليد على الشاشة (مرئي فقط):',
    th: 'การแสดงรูปมือบนหน้าจอ (แสดงผลเท่านั้น):',
    en: 'On-Screen Hand Skeleton (Visual Only):',
  },
  {
    id: 'catch_track_finger_only',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'السبابة',
    th: 'นิ้วชี้',
    en: 'Index',
  },
  {
    id: 'catch_track_one_hand',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'يد واحدة',
    th: 'หนึ่งมือ',
    en: 'One Hand',
  },
  {
    id: 'catch_track_two_hands',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'يدان',
    th: 'สองมือ',
    en: 'Two Hands',
  },
  {
    id: 'catch_track_off',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إيقاف',
    th: 'ปิด',
    en: 'Off',
  },
  {
    id: 'catch_flip_cam',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تبديل الكاميرا',
    th: 'สลับกล้อง',
    en: 'Flip Camera',
  },
  {
    id: 'catch_mirror_cam',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'عكس المرآة',
    th: 'กลับภาพกระจก',
    en: 'Mirror Image',
  },
  {
    id: 'catch_mirror_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'مرآة',
    th: 'กระจก',
    en: 'Mirror',
  },
  {
    id: 'catch_crown_toggle',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تاج المكافأة AR',
    th: 'มงกุฎรางวัล AR',
    en: 'AR Reward Crown',
  },
  {
    id: 'catch_zoom_img',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تكبير الصورة',
    th: 'ขยายรูปภาพ',
    en: 'Zoom Image',
  },
  {
    id: 'catch_listen_question',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'استماع',
    th: 'ฟังเสียง',
    en: 'Listen',
  },
  {
    id: 'catch_hide_result',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إخفاء النتيجة',
    th: 'ซ่อนผลลัพธ์',
    en: 'Hide Result',
  },
  {
    id: 'catch_show_result',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'النتيجة',
    th: 'ผลลัพธ์',
    en: 'Result',
  },
  {
    id: 'catch_locked_badge',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'بدون تراجع',
    th: 'ห้ามย้อนกลับ',
    en: 'No Undo',
  },
  {
    id: 'catch_type_letters_word',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'ترتيب الحروف لتكوين كلمة',
    th: 'เรียงตัวอักษรเป็นคำ',
    en: 'Order Letters into Word',
  },
  {
    id: 'catch_type_letters_sentence',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'ترتيب الحروف لتكوين جملة',
    th: 'เรียงตัวอักษรเป็นประโยค',
    en: 'Order Letters into Sentence',
  },
  {
    id: 'catch_type_words_sentence',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'ترتيب الكلمات لتكوين جملة',
    th: 'เรียงคำเป็นประโยค',
    en: 'Order Words into Sentence',
  },
  {
    id: 'catch_type_fill_letter',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إكمال الحرف الناقص في الكلمة',
    th: 'เติมตัวอักษรที่หายไปในคำ',
    en: 'Fill Missing Letter',
  },
  {
    id: 'catch_type_fill_word',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إكمال الكلمة الناقصة في الجملة',
    th: 'เติมคำที่หายไปในประโยค',
    en: 'Fill Missing Word',
  },
  {
    id: 'catch_already_submitted_title',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تم إرسال وتوثيق إجابتك في هذا التمرين',
    th: 'ส่งและบันทึกคำตอบในแบบฝึกหัดนี้แล้ว',
    en: 'Your answer has been submitted and recorded',
  },
  {
    id: 'catch_your_score',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'درجتك المسجلة:',
    th: 'คะแนนที่บันทึกไว้:',
    en: 'Recorded Score:',
  },
  {
    id: 'catch_drop_now',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'أفلت الفقاعة الآن لوضعها هنا!',
    th: 'ปล่อยนิ้วตอนนี้เพื่อวางในกล่อง!',
    en: 'Release bubble now to place it here!',
  },
  {
    id: 'catch_target_fill',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'صندوق الإجابة — التقط الفقاعة واسحبها للفراغ:',
    th: 'กล่องคำตอบ — จับฟองตัวอักษรแล้วลากลงช่องว่าง:',
    en: 'Answer Box — Catch bubble and place in blank:',
  },
  {
    id: 'catch_target_order',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'صندوق تجميع الإجابة — التقط الفقاعات بالترتيب:',
    th: 'กล่องรวมคำตอบ — จับฟองตัวอักษรตามลำดับ:',
    en: 'Answer Box — Catch bubbles in order:',
  },
  {
    id: 'catch_dropzone_empty',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'التقط أي حرف بالسبابة والإبهام واسحبه هنا أو اضغط عليه',
    th: 'จับตัวอักษรด้วยนิ้วชี้และนิ้วโป้งแล้วลากมาที่นี่ หรือแตะที่ตัวอักษร',
    en: 'Pinch any bubble with thumb & index and drag it here, or tap it',
  },
  {
    id: 'catch_try_again_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'محاولة',
    th: 'ลองใหม่',
    en: 'Try',
  },
  {
    id: 'catch_swap_side',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'نقل النافذة يمين/يسار',
    th: 'สลับหน้าต่าง ซ้าย/ขวา',
    en: 'Move Panel Left/Right',
  },
  {
    id: 'catch_collapse_panel',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'طي النافذة',
    th: 'พับหน้าต่าง',
    en: 'Collapse Panel',
  },
  {
    id: 'catch_result_win',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'أحسنت! ممتاز',
    th: 'เก่งมาก! ยอดเยี่ยม',
    en: 'Well Done! Excellent',
  },
  {
    id: 'catch_result_done',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'نتيجة التمرين',
    th: 'ผลแบบฝึกหัด',
    en: 'Exercise Result',
  },
  {
    id: 'catch_your_answer',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إجابتك:',
    th: 'คำตอบของคุณ:',
    en: 'Your Answer:',
  },
  {
    id: 'catch_correct_answer_label',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'الصحيحة:',
    th: 'คำตอบที่ถูกต้อง:',
    en: 'Correct:',
  },
  {
    id: 'catch_wrong_count',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'الأخطاء:',
    th: 'ข้อผิดพลาด:',
    en: 'Mistakes:',
  },
  {
    id: 'catch_save_score_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'حفظ النتيجة',
    th: 'บันทึกคะแนน',
    en: 'Save Score',
  },
  {
    id: 'catch_login_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'دخول للحفظ',
    th: 'เข้าสู่ระบบเพื่อบันทึก',
    en: 'Login to Save',
  },
  {
    id: 'catch_continue_playing',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'متابعة اللعب',
    th: 'เล่นต่อ',
    en: 'Continue Playing',
  },
  {
    id: 'catch_err_fill_blanks',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'يرجى إكمال جميع الفراغات أولاً.',
    th: 'กรุณาเติมช่องว่างให้ครบก่อน',
    en: 'Please fill all blanks first.',
  },
  {
    id: 'catch_err_empty',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'اصطد الفقاعات أولاً ثم اضغط «تحقق».',
    th: 'จับฟองตัวอักษรก่อนแล้วกด «ตรวจสอบ»',
    en: 'Catch bubbles first then press Check.',
  },
  {
    id: 'catch_wrong_retry',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'حاول مرة أخرى! يمكنك التعديل في الصندوق بالأسفل ثم التحقق مجدداً.',
    th: 'ลองอีกครั้ง! สามารถแก้ไขในกล่องด้านล่างแล้วตรวจสอบใหม่ได้',
    en: 'Try again! Edit your tiles in the box below and check again.',
  },
  {
    id: 'catch_saved_sheet',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: '✅ تم حفظ الدرجة في (اجابات صيد)',
    th: '✅ บันทึกคะแนนลงชีต (اجابات صيد) แล้ว',
    en: '✅ Score saved to (اجابات صيد)',
  },
  {
    id: 'catch_saved_local',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: '✅ تم الحفظ محلياً مؤقتاً',
    th: '✅ บันทึกชั่วคราวในเครื่องแล้ว',
    en: '✅ Saved locally temporarily',
  },
  {
    id: 'catch_btn_check',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تحقق',
    th: 'ตรวจสอบ',
    en: 'Check',
  },
  {
    id: 'catch_btn_undo',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'تراجع',
    th: 'ย้อนกลับ',
    en: 'Undo',
  },
  {
    id: 'catch_btn_clear',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'مسح',
    th: 'ล้าง',
    en: 'Clear',
  },
  {
    id: 'catch_btn_retry',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إعادة',
    th: 'ทำซ้ำ',
    en: 'Retry',
  },
  {
    id: 'catch_btn_next',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'التالي',
    th: 'ถัดไป',
    en: 'Next',
  },
  {
    id: 'catch_btn_close',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إغلاق',
    th: 'ปิด',
    en: 'Close',
  },
  {
    id: 'catch_btn_tools_short',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'الأدوات',
    th: 'เครื่องมือ',
    en: 'Tools',
  },
  {
    id: 'catch_btn_fullscreen',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'ملء الشاشة',
    th: 'เต็มหน้าจอ',
    en: 'Fullscreen',
  },
  {
    id: 'catch_btn_exit_fullscreen',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'إلغاء ملء الشاشة',
    th: 'ออกจากเต็มหน้าจอ',
    en: 'Exit Fullscreen',
  },
  {
    id: 'catch_dropzone_fill_empty',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'التقط الفقاعة باليد أو المسها لوضعها في الفراغ المحدد',
    th: 'จับฟองตัวอักษรด้วยมือหรือแตะเพื่อวางในช่องว่างที่เลือก',
    en: 'Catch a bubble by hand or tap it to place it in the selected blank',
  },
  {
    id: 'catch_question_img_alt',
    category: 'catch',
    categoryLabel: 'تحدي الصيد AR (صيد)',
    ar: 'صورة السؤال',
    th: 'รูปภาพคำถาม',
    en: 'Question image',
  },
  // =========================================================================
  // STUDENT LOGIN QR SCANNER KEYS
  // =========================================================================
  {
    id: 'login_qr_scan_btn',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'مسح رمز QR بكاميرا الجوال',
    th: 'สแกน QR Code ด้วยกล้องมือถือ',
    en: 'Scan Student QR Code',
  },
  {
    id: 'login_qr_modal_title',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'قارئ بطاقة الطالب (QR)',
    th: 'เครื่องสแกนบัตรนักเรียน (QR)',
    en: 'Student QR Scanner',
  },
  {
    id: 'login_qr_modal_hint',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'وجّه الكاميرا نحو رمز QR الخاص بالطالب وسيتم تعبئة الاسم والرقم والدخول تلقائياً.',
    th: 'หันกล้องไปที่รหัส QR ของนักเรียน ระบบจะกรอกชื่อและรหัสแล้วเข้าสู่ระบบอัตโนมัติ',
    en: 'Point your camera at the student QR code to fill credentials and log in automatically.',
  },
  {
    id: 'login_qr_cancel',
    category: 'home',
    categoryLabel: 'نافذة التسجيل والصفحة الرئيسية',
    ar: 'إغلاق الكاميرا',
    th: 'ปิดกล้อง',
    en: 'Close Camera',
  },
  // =========================================================================
  // INTERACTIVE VIDEO MODULE (فيديو_الأسئلة / فيديو_الإجابات / فيديو_التصحيح)
  // =========================================================================
  {
    id: 'nav_video_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'فيديو',
    th: 'วิดีโอ',
    en: 'Video',
  },
  {
    id: 'video_modal_title',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'دروس الفيديو التفاعلي',
    th: 'บทเรียนวิดีโอเชิงโต้ตอบ',
    en: 'Interactive Video Lessons',
  },
  {
    id: 'video_modal_subtitle',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'شاهد الدرس وأجب على الأسئلة الزمنية وسلم واجبك المصور أو الصوتي',
    th: 'ดูวิดีโอ ตอบคำถามตามช่วงเวลา และส่งการบ้านภาพถ่ายหรือเสียง',
    en: 'Watch lessons, answer timed questions, and submit photo or voice homework',
  },
  {
    id: 'video_all_topics',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جميع المواضيع',
    th: 'ทุกหัวข้อ',
    en: 'All Topics',
  },
  {
    id: 'video_teacher_corrections_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تصحيح المعلم',
    th: 'การตรวจของครู',
    en: 'Teacher Review',
  },
  {
    id: 'video_status_completed',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'مكتمل',
    th: 'เสร็จสิ้น',
    en: 'Completed',
  },
  {
    id: 'video_status_new',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جديد',
    th: 'ใหม่',
    en: 'New',
  },
  {
    id: 'video_status_expired',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'منتهي الصلاحية',
    th: 'หมดอายุ',
    en: 'Expired',
  },
  {
    id: 'video_retry_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إعادة',
    th: 'ทำซ้ำ',
    en: 'Retry',
  },
  {
    id: 'video_tab_study',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الدرس والأسئلة',
    th: 'บทเรียนและคำถาม',
    en: 'Lesson & Quiz',
  },
  {
    id: 'video_tab_image_hw',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'واجب الصورة',
    th: 'การบ้านรูปภาพ',
    en: 'Photo Homework',
  },
  {
    id: 'video_tab_audio_hw',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الواجب الصوتي',
    th: 'การบ้านเสียง',
    en: 'Voice Homework',
  },
  {
    id: 'video_seek_locked_notice',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لا يمكن تقديم الفيديو في المشاهدة الأولى قبل الإجابة على الأسئلة الزمنية.',
    th: 'ไม่สามารถกรอวิดีโอในการรับชมครั้งแรกจนกว่าจะตอบคำถามครบทุกข้อ',
    en: 'Seeking is locked on first watch until all timed questions are answered.',
  },
  {
    id: 'video_complete_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إنهاء وتوثيق الدرس',
    th: 'เสร็จสิ้นและบันทึกบทเรียน',
    en: 'Finish & Save Lesson',
  },
  {
    id: 'video_rewatch_clip',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إعادة مشاهدة المقطع',
    th: 'ดูซ้ำช่วงก่อนหน้า',
    en: 'Rewatch Clip',
  },
  {
    id: 'video_submit_answer',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تأكيد الإجابة',
    th: 'ยืนยันคำตอบ',
    en: 'Submit Answer',
  },
  {
    id: 'video_continue_watching',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'متابعة الفيديو',
    th: 'ดูวิดีโอต่อ',
    en: 'Continue Video',
  },
  {
    id: 'video_lessons_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'دروس الفيديو',
    th: 'รายการวิดีโอ',
    en: 'Video Lessons',
  },
  {
    id: 'video_back_to_prev_point',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'رجوع',
    th: 'ย้อนกลับ',
    en: 'Back',
  },
  {
    id: 'video_completed_locked',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تم تسجيل إجابات الفيديو ✓',
    th: 'บันทึกคำตอบวิดีโอแล้ว ✓',
    en: 'Video Answers Saved ✓',
  },
  {
    id: 'video_start_lesson',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'ابدأ الدرس',
    th: 'เริ่มเรียน',
    en: 'Start Lesson',
  },
  {
    id: 'video_continue_lesson',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'أكمل الدرس',
    th: 'เรียนต่อ',
    en: 'Continue Lesson',
  },
  {
    id: 'video_view_lesson',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'عرض الدرس',
    th: 'ดูบทเรียน',
    en: 'View Lesson',
  },
  {
    id: 'video_status_incomplete',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'غير مكتمل',
    th: 'ยังไม่สมบูรณ์',
    en: 'Incomplete',
  },
  {
    id: 'video_status_not_started',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لم يبدأ بعد',
    th: 'ยังไม่เริ่ม',
    en: 'Not Started Yet',
  },
  {
    id: 'video_show_completed',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إظهار المكتملة',
    th: 'แสดงที่เรียนจบแล้ว',
    en: 'Show Completed',
  },
  {
    id: 'video_hide_completed',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إخفاء المكتملة',
    th: 'ซ่อนที่เรียนจบแล้ว',
    en: 'Hide Completed',
  },
  {
    id: 'video_remaining_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'متبقي:',
    th: 'คงเหลือ:',
    en: 'Remaining:',
  },
  {
    id: 'video_part_video_qs',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الفيديو والأسئلة',
    th: 'วิดีโอและคำถาม',
    en: 'Video & Questions',
  },
  {
    id: 'video_part_finish_video',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إنهاء الفيديو والأسئلة',
    th: 'บันทึกคำตอบวิดีโอ',
    en: 'Finish Video & Questions',
  },
  {
    id: 'video_missing_photo',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لم يرسل واجب الصورة',
    th: 'ยังไม่ได้ส่งการบ้านรูปภาพ',
    en: 'Photo homework not submitted',
  },
  {
    id: 'video_missing_audio',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لم يرسل الواجب الصوتي',
    th: 'ยังไม่ได้ส่งการบ้านเสียง',
    en: 'Voice homework not submitted',
  },
  {
    id: 'video_all_completed_hidden',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'أحسنت! تم إكمال جميع الدروس المتاحة حالياً وإخفاؤها من القائمة.',
    th: 'ยอดเยี่ยม! คุณเรียนจบบทเรียนทั้งหมดที่เปิดอยู่แล้ว',
    en: 'Well done! All available lessons are completed and hidden.',
  },
  {
    id: 'video_no_matching_lessons',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لا توجد دروس فيديو مطابقة للتصفية الحالية.',
    th: 'ไม่พบบทเรียนวิดีโอที่ตรงกับการกรองนี้',
    en: 'No video lessons match the current filter.',
  },
  {
    id: 'video_show_completed_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'عرض الدروس المكتملة',
    th: 'แสดงบทเรียนที่เสร็จแล้ว',
    en: 'Show Completed Lessons',
  },
  {
    id: 'video_interactive_qs_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'أسئلة تفاعلية',
    th: 'คำถามเชิงโต้ตอบ',
    en: 'Interactive Questions',
  },
  {
    id: 'video_photo_hw_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'واجب صورة',
    th: 'การบ้านรูปภาพ',
    en: 'Photo Homework',
  },
  {
    id: 'video_audio_hw_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تسجيل صوتي',
    th: 'บันทึกเสียง',
    en: 'Voice Recording',
  },
  {
    id: 'video_score_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الدرجة:',
    th: 'คะแนน:',
    en: 'Score:',
  },
  {
    id: 'video_retry_confirm_msg',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'هل تريد إعادة حل هذا الدرس؟ سيتم خصم محاولة من رصيد الإعادة',
    th: 'ต้องการทำบทเรียนนี้ซ้ำหรือไม่? ระบบจะหักสิทธิ์การทำซ้ำ 1 ครั้ง',
    en: 'Do you want to retry this lesson? One attempt will be deducted.',
  },
  {
    id: 'video_cancel',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إلغاء',
    th: 'ยกเลิก',
    en: 'Cancel',
  },
  {
    id: 'video_confirm_retry',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تأكيد الإعادة',
    th: 'ยืนยันการทำซ้ำ',
    en: 'Confirm Retry',
  },
  {
    id: 'video_refresh_list',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تحديث القائمة',
    th: 'รีเฟรชรายการ',
    en: 'Refresh List',
  },
  {
    id: 'video_close',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إغلاق',
    th: 'ปิด',
    en: 'Close',
  },
  {
    id: 'video_ends_on',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'ينتهي:',
    th: 'สิ้นสุด:',
    en: 'Ends:',
  },
  {
    id: 'video_none_available',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لا توجد دروس فيديو متاحة حالياً',
    th: 'ยังไม่มีบทเรียนวิดีโอในขณะนี้',
    en: 'No video lessons available right now',
  },
  {
    id: 'video_refresh_lessons',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تحديث الدروس',
    th: 'อัปเดตบทเรียน',
    en: 'Refresh Lessons',
  },
  {
    id: 'video_home_tooltip',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الرئيسية',
    th: 'หน้าหลัก',
    en: 'Home',
  },
  {
    id: 'video_login_to_save',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تسجيل لحفظ التقدم',
    th: 'เข้าสู่ระบบเพื่อบันทึกผล',
    en: 'Sign in to Save Progress',
  },
  {
    id: 'video_refresh_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تحديث',
    th: 'รีเฟรช',
    en: 'Refresh',
  },
  {
    id: 'video_questions_counter',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الأسئلة:',
    th: 'คำถาม:',
    en: 'Questions:',
  },
  {
    id: 'video_locked_first_watch',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'مقفل للمشاهدة الأولى',
    th: 'ล็อกสำหรับการรับชมครั้งแรก',
    en: 'Locked on First Watch',
  },
  {
    id: 'video_drive_player',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'مشغل Drive',
    th: 'เครื่องเล่น Drive',
    en: 'Drive Player',
  },
  {
    id: 'video_incomplete_banner_prefix',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'هذا الدرس غير مكتمل بعد، المتبقي:',
    th: 'บทเรียนนี้ยังไม่เสร็จสมบูรณ์ สิ่งที่ยังเหลือ:',
    en: 'This lesson is incomplete yet, remaining:',
  },
  {
    id: 'video_helper_image_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'صورة توضيحية للدرس:',
    th: 'ภาพประกอบบทเรียน:',
    en: 'Lesson Illustration:',
  },
  {
    id: 'video_teacher_explain_audio',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تسجيل شرح المعلم المرفق بالدرس',
    th: 'เสียงอธิบายจากครูประกอบบทเรียน',
    en: 'Teacher Explanation Audio',
  },
  {
    id: 'video_watch_carefully_hint',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'شاهد الفيديو بتركيز؛ ستظهر الأسئلة التفاعلية تلقائياً أثناء العرض.',
    th: 'ตั้งใจดูวิดีโอ คำถามเชิงโต้ตอบจะปรากฏขึ้นอัตโนมัติระหว่างการเล่น',
    en: 'Watch carefully; interactive questions will appear automatically during playback.',
  },
  {
    id: 'video_all_parts_done',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تم إكمال جميع أجزاء هذا الدرس',
    th: 'ทำครบทุกส่วนของบทเรียนนี้แล้ว',
    en: 'All parts of this lesson are completed',
  },
  {
    id: 'video_answers_recorded_score',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تم توثيق إجابات الفيديو',
    th: 'บันทึกคำตอบวิดีโอแล้ว',
    en: 'Video answers recorded',
  },
  {
    id: 'video_answer_all_to_enable',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'أجب عن جميع أسئلة الفيديو الزمنية لتفعيل توثيق الدرس',
    th: 'ตอบคำถามวิดีโอให้ครบทุกข้อเพื่อบันทึกบทเรียน',
    en: 'Answer all timed questions to enable lesson saving',
  },
  {
    id: 'video_ready_to_finish',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جاهز لتسجيل إجابات الفيديو وتوثيق الدرس',
    th: 'พร้อมบันทึกคำตอบวิดีโอและบทเรียนแล้ว',
    en: 'Ready to save video answers & lesson',
  },
  {
    id: 'video_photo_hw_hint',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'التقط صورة واضحة لواجبك عبر الكاميرا أو اختر صورة من جهازك.',
    th: 'ถ่ายภาพการบ้านให้ชัดเจนด้วยกล้องหรือเลือกรูปจากอุปกรณ์ของคุณ',
    en: 'Take a clear photo of your homework or pick an image from your device.',
  },
  {
    id: 'video_photo_locked_banner',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تم تسليم صورة الواجب وحفظها بنجاح ✓ (الإرسال مقفل)',
    th: 'ส่งและบันทึกการบ้านรูปภาพเรียบร้อยแล้ว ✓ (ล็อกการส่ง)',
    en: 'Photo homework submitted and saved ✓ (Submission locked)',
  },
  {
    id: 'video_photo_retry_hint',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'سبق تسليم صورة لهذا الدرس — يمكنك إرسال صورة جديدة لاستبدالها أو الإبقاء على الصورة الحالية كما هي.',
    th: 'มีการส่งรูปภาพไว้ก่อนหน้านี้แล้ว — สามารถส่งรูปใหม่แทนที่หรือคงรูปเดิมไว้ได้',
    en: 'A photo was previously submitted — upload a new one to replace it or keep it as is.',
  },
  {
    id: 'video_switch_camera',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تبديل الكاميرا',
    th: 'สลับกล้อง',
    en: 'Switch Camera',
  },
  {
    id: 'video_capture_photo',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'التقاط الصورة',
    th: 'ถ่ายภาพ',
    en: 'Capture Photo',
  },
  {
    id: 'video_send_photo',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'حفظ وإرسال الصورة',
    th: 'บันทึกและส่งรูปภาพ',
    en: 'Save & Send Photo',
  },
  {
    id: 'video_uploading',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جاري الرفع...',
    th: 'กำลังอัปโหลด...',
    en: 'Uploading...',
  },
  {
    id: 'video_submitted_photo_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الصورة المسلمة لهذا الدرس',
    th: 'รูปภาพที่ส่งสำหรับบทเรียนนี้',
    en: 'Submitted Photo for This Lesson',
  },
  {
    id: 'video_max_rec_limit',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الحد الأقصى للتسجيل:',
    th: 'ความยาวบันทึกสูงสุด:',
    en: 'Max recording limit:',
  },
  {
    id: 'video_seconds_unit',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'ثانية',
    th: 'วินาที',
    en: 'seconds',
  },
  {
    id: 'video_audio_locked_banner',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تم تسليم الواجب الصوتي وحفظه بنجاح ✓ (الإرسال مقفل)',
    th: 'ส่งและบันทึกการบ้านเสียงเรียบร้อยแล้ว ✓ (ล็อกการส่ง)',
    en: 'Voice homework submitted and saved ✓ (Submission locked)',
  },
  {
    id: 'video_audio_retry_hint',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'سبق تسليم تسجيل صوتي لهذا الدرس — يمكنك تسجيل أو رفع بديل جديد أو الإبقاء على التسجيل الحالي كما هو.',
    th: 'มีการส่งเสียงไว้ก่อนหน้านี้แล้ว — สามารถอัด/อัปโหลดใหม่แทนที่หรือคงเสียงเดิมไว้ได้',
    en: 'A recording was previously submitted — record/upload a replacement or keep it as is.',
  },
  {
    id: 'video_send_audio',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'حفظ وإرسال التسجيل',
    th: 'บันทึกและส่งเสียง',
    en: 'Save & Send Audio',
  },
  {
    id: 'video_sending',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جاري الإرسال...',
    th: 'กำลังส่ง...',
    en: 'Sending...',
  },
  {
    id: 'video_submitted_audio_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'التسجيل الصوتي المسلم لهذا الدرس',
    th: 'ไฟล์เสียงที่ส่งสำหรับบทเรียนนี้',
    en: 'Submitted Recording for This Lesson',
  },
  {
    id: 'video_modal_q_title',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'سؤال تفاعلي أثناء الدرس',
    th: 'คำถามเชิงโต้ตอบระหว่างเรียน',
    en: 'Interactive Lesson Question',
  },
  {
    id: 'video_listen_q_audio',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'استماع لصوت السؤال',
    th: 'ฟังเสียงคำถาม',
    en: 'Listen to Question Audio',
  },
  {
    id: 'video_playing_q_audio',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جاري تشغيل الصوت...',
    th: 'กำลังเล่นเสียง...',
    en: 'Playing audio...',
  },
  {
    id: 'video_type_answer_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'اكتب إجابتك هنا:',
    th: 'พิมพ์คำตอบของคุณที่นี่:',
    en: 'Type your answer here:',
  },
  {
    id: 'video_type_answer_placeholder',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'اكتب الإجابة...',
    th: 'พิมพ์คำตอบ...',
    en: 'Type answer...',
  },
  {
    id: 'video_q_correct',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'أحسنت! إجابة صحيحة',
    th: 'เก่งมาก! คำตอบถูกต้อง',
    en: 'Well done! Correct answer',
  },
  {
    id: 'video_q_incorrect',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إجابة غير مطابقة',
    th: 'คำตอบยังไม่ถูกต้อง',
    en: 'Incorrect answer',
  },
  {
    id: 'video_q_recorded',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تم تسجيل إجابتك بنجاح',
    th: 'บันทึกคำตอบของคุณเรียบร้อยแล้ว',
    en: 'Your answer has been saved',
  },
  {
    id: 'video_q_your_answer',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إجابتك:',
    th: 'คำตอบของคุณ:',
    en: 'Your answer:',
  },
  {
    id: 'video_q_expected_answer',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الإجابة الصحيحة:',
    th: 'คำตอบที่ถูกต้อง:',
    en: 'Correct answer:',
  },
  {
    id: 'video_corr_audio_tab',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'التصحيح الصوتي',
    th: 'การตรวจเสียง',
    en: 'Voice Review',
  },
  {
    id: 'video_corr_quiz_tab',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إجابات الفيديو',
    th: 'คำตอบวิดีโอ',
    en: 'Video Quiz',
  },
  {
    id: 'video_corr_no_images',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لا توجد تصحيحات للصور مسجلة حالياً في ورقة «فيديو_التصحيح».',
    th: 'ยังไม่มีการตรวจการบ้านรูปภาพในขณะนี้',
    en: 'No photo reviews recorded yet.',
  },
  {
    id: 'video_corr_no_audio',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لا توجد ملاحظات صوتية أو فيديو تصحيح من المعلم حالياً.',
    th: 'ยังไม่มีข้อความเสียงหรือวิดีโอแนะนำจากครูในขณะนี้',
    en: 'No voice or video feedback from teacher yet.',
  },
  {
    id: 'video_corr_no_quiz',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لم تقم بالإجابة على أي أسئلة زمنية بعد.',
    th: 'คุณยังไม่ได้ตอบคำถามตามช่วงเวลาใดๆ',
    en: 'You have not answered any timed questions yet.',
  },
  {
    id: 'video_corr_login_prompt',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'يرجى تسجيل دخول الطالب أولاً لعرض تصحيحات المعلم.',
    th: 'กรุณาเข้าสู่ระบบนักเรียนก่อนเพื่อดูผลการตรวจของครู',
    en: 'Please sign in as a student first to view teacher reviews.',
  },
  {
    id: 'video_corr_teacher_img',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الصورة المصححة من المعلم:',
    th: 'ภาพที่ครูตรวจแก้ไขแล้ว:',
    en: 'Teacher Corrected Image:',
  },
  {
    id: 'video_corr_all_lessons',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'عرض تصحيح جميع الدروس',
    th: 'แสดงผลการตรวจทุกบทเรียน',
    en: 'Showing all lessons',
  },
  {
    id: 'video_corr_current_only',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'الدرس الحالي فقط',
    th: 'เฉพาะบทเรียนนี้',
    en: 'Current Lesson Only',
  },
  {
    id: 'video_corr_show_all',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'عرض كل الدروس',
    th: 'แสดงทุกบทเรียน',
    en: 'Show All Lessons',
  },
  {
    id: 'video_audio_verify_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'النص المطلوب نطقه:',
    th: 'ข้อความที่ต้องอ่านออกเสียง:',
    en: 'Target Text to Pronounce:',
  },
  {
    id: 'video_audio_check_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تحقق من النطق',
    th: 'ตรวจสอบการออกเสียง',
    en: 'Check Pronunciation',
  },
  {
    id: 'video_audio_checking_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'تحدث الآن... جاري الاستماع (اضغط للإيقاف)',
    th: 'พูดตอนนี้... กำลังฟัง (แตะเพื่อหยุด)',
    en: 'Speak now... Listening (tap to stop)',
  },
  {
    id: 'video_audio_check_retry_btn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إعادة التحقق من النطق',
    th: 'ตรวจสอบการออกเสียงอีกครั้ง',
    en: 'Re-check Pronunciation',
  },
  {
    id: 'video_audio_verify_hint',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'اضغط زر التسجيل، انطق النص المطلوب ثم أوقف التسجيل للتحقق التلقائي من النطق.',
    th: 'กดปุ่มบันทึก อ่านข้อความที่กำหนด แล้วหยุดบันทึกเพื่อตรวจสอบการออกเสียงอัตโนมัติ',
    en: 'Tap Record, speak the target text, then stop to automatically verify pronunciation.',
  },
  {
    id: 'video_audio_verifying',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جاري تحليل النطق عبر المحرك الداخلي...',
    th: 'กำลังวิเคราะห์การออกเสียง...',
    en: 'Analyzing pronunciation...',
  },
  {
    id: 'video_audio_whisper_loading',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'جاري تجهيز محرك التحقق الصوتي الداخلي (مرة واحدة فقط على جهازك)...',
    th: 'กำลังเตรียมระบบตรวจสอบเสียงภายใน (ครั้งเดียวเท่านั้น)...',
    en: 'Preparing built-in speech verification engine (first time only)...',
  },
  {
    id: 'video_audio_verify_pass',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'نطق سليم ومطابق للمطلوب! يمكنك الآن إرسال الواجب للمعلم.',
    th: 'การออกเสียงถูกต้องตรงตามที่กำหนด! สามารถส่งการบ้านให้ครูได้แล้ว',
    en: 'Correct pronunciation! You can now send the homework to your teacher.',
  },
  {
    id: 'video_audio_verify_warn',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'نطق غير سليم أو غير مطابق — يمكنك إعادة التسجيل والتمرن مرة أخرى، أو إرسال التسجيل الحالي للمعلم الآن.',
    th: 'การออกเสียงยังไม่ตรงตามกำหนด — สามารถบันทึกใหม่เพื่อฝึกฝน หรือส่งเสียงที่บันทึกไว้ให้ครูตอนนี้ก็ได้',
    en: 'Pronunciation did not match — you can re-record and practice again, or send the current recording now.',
  },
  {
    id: 'video_audio_heard_label',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'النطق المسموع:',
    th: 'เสียงที่ได้ยิน:',
    en: 'Heard:',
  },
  {
    id: 'video_audio_send_anyway',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'إرسال التسجيل للمعلم الآن',
    th: 'ส่งไฟล์เสียงให้ครูตอนนี้',
    en: 'Send Recording Now',
  },
  {
    id: 'video_audio_no_speech_detected',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'لم يُلتقط صوت واضح في التسجيل — أعد التسجيل وتحدث بوضوح قرب الميكروفون، أو يمكنك إرسال التسجيل الحالي للمعلم.',
    th: 'ไม่พบเสียงพูดที่ชัดเจน — กรุณาบันทึกใหม่ใกล้ไมโครโฟน หรือส่งไฟล์เสียงให้ครูตอนนี้ได้',
    en: 'No clear speech detected — please re-record closer to the mic, or send the recording as is.',
  },
  {
    id: 'video_audio_wait_lock_notice',
    category: 'video',
    categoryLabel: 'الفيديو التفاعلي (فيديو_الأسئلة)',
    ar: 'يرجى الانتظار حتى تكتمل النتيجة — تم قفل الأزرار مؤقتاً، لا تضغط على زر التسجيل مرة أخرى.',
    th: 'กรุณารอสักครู่จนกว่าจะแสดงผล — ล็อกปุ่มชั่วคราว ห้ามกดปุ่มบันทึกซ้ำ',
    en: 'Please wait until analysis finishes — controls are locked, do not press record again.',
  },
  {
    id: 'nav_schedule_btn',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'جدول الدروس',
    th: 'ตารางเรียน',
    en: 'Course Schedule',
  },
  {
    id: 'schedule_modal_title',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'جدول الدروس اليومي',
    th: 'ตารางเรียนประจำวัน',
    en: 'Daily Course Schedule',
  },
  {
    id: 'schedule_modal_subtitle',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'تابع خطة الدورة حسب التاريخ وافتح تمارين كل يوم مباشرة',
    th: 'ติดตามแผนการเรียนตามวันที่และเปิดแบบฝึกหัดของแต่ละวันได้ทันที',
    en: 'Follow your course plan by date and open each day’s lessons directly',
  },
  {
    id: 'schedule_filter_all',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'كل الأيام',
    th: 'ทั้งหมด',
    en: 'All Days',
  },
  {
    id: 'schedule_filter_upcoming',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'اليوم والقادم',
    th: 'วันนี้และถัดไป',
    en: 'Today & Upcoming',
  },
  {
    id: 'schedule_filter_completed',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'المكتملة',
    th: 'เสร็จสิ้นแล้ว',
    en: 'Completed',
  },
  {
    id: 'schedule_today_badge',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'درس اليوم',
    th: 'บทเรียนวันนี้',
    en: 'Today’s Lesson',
  },
  {
    id: 'schedule_type_lesson',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'درس',
    th: 'บทเรียน',
    en: 'Lesson',
  },
  {
    id: 'schedule_type_review',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'مراجعة',
    th: 'ทบทวน',
    en: 'Review',
  },
  {
    id: 'schedule_type_exam',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'امتحان',
    th: 'สอบ',
    en: 'Exam',
  },
  {
    id: 'schedule_locked_until',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'مقفل حتى تاريخ',
    th: 'ล็อกจนถึงวันที่',
    en: 'Locked until',
  },
  {
    id: 'schedule_no_days',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'لم يتم إضافة أيام في جدول الدروس بعد.',
    th: 'ยังไม่มีรายการวันเรียนในตาราง',
    en: 'No scheduled days added yet.',
  },
  {
    id: 'schedule_completed_badge',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'مكتمل ✓',
    th: 'เสร็จสิ้น ✓',
    en: 'Completed ✓',
  },
  {
    id: 'schedule_partial_badge',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'قيد الإنجاز',
    th: 'กำลังดำเนินการ',
    en: 'In Progress',
  },
  {
    id: 'schedule_start_btn',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'فتح التمرين',
    th: 'เปิดแบบฝึกหัด',
    en: 'Open',
  },
  {
    id: 'schedule_tab_calendar',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'التقويم',
    th: 'ปฏิทิน',
    en: 'Calendar',
  },
  {
    id: 'schedule_tab_days',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'أيام الدروس',
    th: 'วันเรียน',
    en: 'Lesson Days',
  },
  {
    id: 'schedule_tab_report',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'تقرير',
    th: 'รายงาน',
    en: 'Report',
  },
  {
    id: 'schedule_locked_msg',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'لا يمكن الدخول إلى التمارين حتى يأتي يوم الدرس المحدد',
    th: 'ไม่สามารถเข้าทำแบบฝึกหัดได้จนกว่าจะถึงวันที่กำหนด',
    en: 'Lessons cannot be opened until the scheduled day arrives',
  },
  {
    id: 'schedule_report_empty',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'لا توجد أيام سابقة لعرض التقرير حتى الآن.',
    th: 'ยังไม่มีวันเรียนที่ผ่านมาสำหรับแสดงรายงาน',
    en: 'No past scheduled days to display in the report yet.',
  },
  {
    id: 'schedule_select_day_hint',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'اضغط على أي يوم في التقويم لعرض تفاصيله ومجموعاته.',
    th: 'แตะวันที่ในปฏิทินเพื่อดูรายละเอียดและบทเรียน',
    en: 'Tap any day on the calendar to view its details and lessons.',
  },
  {
    id: 'attendance_home_title',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'حصة اليوم وتأكيد الحضور',
    th: 'คาบเรียนวันนี้และยืนยันการเข้าเรียน',
    en: 'Today’s Class & Attendance Check-in',
  },
  {
    id: 'attendance_open_session',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'حضور التدريب اليومي',
    th: 'ฝึกฝนประจำวัน',
    en: 'Daily Practice Session',
  },
  {
    id: 'attendance_view_schedule',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'عرض الجدول',
    th: 'ดูตารางเรียน',
    en: 'View Schedule',
  },
  {
    id: 'attendance_login_prompt',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'سجّل دخولك برقم المشترك لتأكيد حضورك في حصة اليوم وحفظ سجل المواظبة.',
    th: 'เข้าสู่ระบบด้วยรหัสผู้เรียนเพื่อยืนยันการเข้าเรียนวันนี้และบันทึกสถิติการเข้าเรียน',
    en: 'Log in with your subscriber ID to confirm today’s attendance and save your record.',
  },
  {
    id: 'attendance_login_btn',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'تسجيل الدخول وتأكيد الحضور',
    th: 'เข้าสู่ระบบและยืนยันการเข้าเรียน',
    en: 'Log In & Check In',
  },
  {
    id: 'attendance_checked_in_title',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'تم تأكيد حضورك في حصة اليوم ✓',
    th: 'ยืนยันการเข้าเรียนวันนี้แล้ว ✓',
    en: 'Today’s Attendance Confirmed ✓',
  },
  {
    id: 'attendance_checkin_btn',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'تأكيد حضور الحصة الآن',
    th: 'ยืนยันการเข้าเรียนตอนนี้',
    en: 'Confirm Attendance Now',
  },
  {
    id: 'attendance_saving',
    category: 'schedule',
    categoryLabel: 'الجدول اليومي للدورة (الجدول_اليومي)',
    ar: 'جاري تأكيد الحضور...',
    th: 'กำลังบันทึกการเข้าเรียน...',
    en: 'Confirming attendance...',
  },
  // ==========================================
  // الموضع العاشر: حضور ودرجات البث المباشر (liveBroadcast)
  // ==========================================
  {
    id: 'stats_tab_live_broadcast',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'البث المباشر',
    th: 'เรียนสด',
    en: 'Live Broadcast',
  },
  {
    id: 'stats_live_verified_sheet',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: '(موثق في ورقة حضور البث المباشر)',
    th: '(บันทึกในชีต حضور البث المباشر)',
    en: '(Verified in Live Broadcast sheet)',
  },
  {
    id: 'stats_syncing_live_broadcast',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'جاري مزامنة حضور ودرجات البث المباشر...',
    th: 'กำลังซิงค์ข้อมูลการเข้าเรียนสดและคะแนน...',
    en: 'Syncing live broadcast attendance & grades...',
  },
  {
    id: 'stats_live_total_sessions',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'جلسات البث',
    th: 'คาบเรียนสด',
    en: 'Live Sessions',
  },
  {
    id: 'stats_live_present_count',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'مرات الحضور',
    th: 'จำนวนเข้าเรียน',
    en: 'Present',
  },
  {
    id: 'stats_live_avg_score',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'متوسط الدرجات',
    th: 'คะแนนเฉลี่ย',
    en: 'Average Score',
  },
  {
    id: 'stats_live_empty',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'لا توجد جلسات بث مباشر مسجلة لك حتى الآن.',
    th: 'ยังไม่มีประวัติการเข้าเรียนสดของคุณในขณะนี้',
    en: 'No live broadcast sessions recorded for you yet.',
  },
  {
    id: 'stats_live_default_title',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'جلسة بث مباشر',
    th: 'คาบเรียนถ่ายทอดสด',
    en: 'Live Broadcast Session',
  },
  {
    id: 'stats_live_status_present',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'حاضر',
    th: 'มาเรียน',
    en: 'Present',
  },
  {
    id: 'stats_live_status_absent',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'غائب',
    th: 'ขาดเรียน',
    en: 'Absent',
  },
  {
    id: 'stats_live_solved_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'التمارين المحلولة',
    th: 'แบบฝึกหัดที่ทำ',
    en: 'Solved Exercises',
  },
  {
    id: 'stats_live_eval_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'التقييم النهائي',
    th: 'ผลประเมินรวม',
    en: 'Final Evaluation',
  },
  {
    id: 'stats_live_quiz_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'تحدي الكويز',
    th: 'ควิซท้าทาย',
    en: 'Quiz Challenge',
  },
  {
    id: 'stats_live_result_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'الناتج النهائي',
    th: 'สรุปผลลัพธ์',
    en: 'Final Result',
  },
  {
    id: 'stats_live_direct_q_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'الأسئلة المباشرة',
    th: 'คำถามสด',
    en: 'Direct Questions',
  },
  {
    id: 'stats_live_video_q_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'أسئلة الفيديو',
    th: 'คำถามวิดีโอ',
    en: 'Video Questions',
  },
  {
    id: 'stats_live_details_label',
    category: 'liveBroadcast',
    categoryLabel: 'حضور البث المباشر (Live-teach)',
    ar: 'تفاصيل الدرجات',
    th: 'รายละเอียดคะแนน',
    en: 'Score Details',
  },
  {
    id: 'live_phrase_excellent_honor',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'ممتاز مع مرتبة الشرف',
    th: 'ดีเยี่ยม (เกียรตินิยม)',
    en: 'Excellent with Honors',
  },
  {
    id: 'live_phrase_excellent',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'ممتاز',
    th: 'ดีเยี่ยม',
    en: 'Excellent',
  },
  {
    id: 'live_phrase_very_good',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'جيد جداً',
    th: 'ดีมาก',
    en: 'Very Good',
  },
  {
    id: 'live_phrase_good',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'جيد',
    th: 'ดี',
    en: 'Good',
  },
  {
    id: 'live_phrase_acceptable',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'مقبول',
    th: 'พอใช้',
    en: 'Acceptable',
  },
  {
    id: 'live_phrase_needs_improve',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'يحتاج تحسين',
    th: 'ควรปรับปรุง',
    en: 'Needs Improvement',
  },
  {
    id: 'live_phrase_weak',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'ضعيف',
    th: 'ต้องพัฒนาเพิ่มเติม',
    en: 'Weak',
  },
  {
    id: 'live_phrase_outstanding',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'مشارك متميز',
    th: 'ผู้เรียนดีเด่น',
    en: 'Outstanding Participant',
  },
  {
    id: 'live_phrase_active',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'مشارك نشيط',
    th: 'ผู้เรียนขยัน',
    en: 'Active Participant',
  },
  {
    id: 'live_phrase_completed',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'مكتمل',
    th: 'เสร็จสมบูรณ์',
    en: 'Completed',
  },
  {
    id: 'live_phrase_not_participated',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'لم يشارك',
    th: 'ไม่ได้เข้าร่วม',
    en: 'Did Not Participate',
  },
  {
    id: 'live_phrase_none',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'لا يوجد',
    th: 'ไม่มีข้อมูล',
    en: 'None',
  },
  {
    id: 'live_phrase_not_available',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'غير متوفر',
    th: 'ไม่ระบุ',
    en: 'N/A',
  },
  {
    id: 'live_phrase_sent',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'تم الإرسال',
    th: 'ส่งแล้ว',
    en: 'Sent',
  },
  {
    id: 'live_phrase_not_sent',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'لم يُرسل',
    th: 'ยังไม่ได้ส่ง',
    en: 'Not Sent',
  },
  {
    id: 'live_phrase_correct',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'صحيح',
    th: 'ถูกต้อง',
    en: 'Correct',
  },
  {
    id: 'live_phrase_wrong',
    category: 'liveBroadcast',
    categoryLabel: 'عبارات تقييم البث المباشر',
    ar: 'خطأ',
    th: 'ไม่ถูกต้อง',
    en: 'Incorrect',
  },
  // تبويب الفيديو والتصحيح في سجل الإنجازات + نافذة تصحيحات وملاحظات المعلم
  {
    id: 'stats_tab_video',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'الفيديو والتصحيح',
    th: 'วิดีโอและการตรวจงาน',
    en: 'Video & Corrections',
  },
  {
    id: 'stats_video_done',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'الدروس المنجزة',
    th: 'บทเรียนที่เสร็จแล้ว',
    en: 'Completed Lessons',
  },
  {
    id: 'stats_video_graded',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'تم تصحيحها',
    th: 'ตรวจแล้ว',
    en: 'Graded',
  },
  {
    id: 'stats_video_quiz_avg',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'معدل أسئلة الفيديو',
    th: 'คะแนนเฉลี่ยวิดีโอ',
    en: 'Video Quiz Avg',
  },
  {
    id: 'stats_video_details_title',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'تفاصيل درجات الفيديو وتصحيح المعلم (الصورة والصوت):',
    th: 'รายละเอียดคะแนนวิดีโอและการตรวจงานจากครู (ภาพและเสียง):',
    en: 'Video Scores & Teacher Corrections (Image & Audio):',
  },
  {
    id: 'stats_video_open_full_btn',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'فتح سجل التصحيحات الكامل',
    th: 'เปิดบันทึกการตรวจทั้งหมด',
    en: 'Open Full Corrections Log',
  },
  {
    id: 'stats_video_empty',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'لا توجد دروس فيديو تفاعلي مكتملة أو مصحّحة حتى الآن.',
    th: 'ยังไม่มีบทเรียนวิดีโอแบบโต้ตอบที่เสร็จสมบูรณ์หรือตรวจแล้ว',
    en: 'No completed or graded interactive video lessons yet.',
  },
  {
    id: 'stats_video_view_files_btn',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'عرض التصحيح والملفات',
    th: 'ดูการตรวจและไฟล์',
    en: 'View Correction & Files',
  },
  {
    id: 'stats_video_quiz_label',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'أسئلة الفيديو',
    th: 'แบบทดสอบวิดีโอ',
    en: 'Video Quiz',
  },
  {
    id: 'stats_video_completed_label',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'مكتمل',
    th: 'เสร็จสมบูรณ์',
    en: 'Completed',
  },
  {
    id: 'stats_video_img_label',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'تصحيح الصورة',
    th: 'การตรวจรูปภาพ',
    en: 'Image Correction',
  },
  {
    id: 'stats_video_audio_label',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'تصحيح الصوت',
    th: 'การตรวจเสียง',
    en: 'Audio Correction',
  },
  {
    id: 'stats_status_corrected',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'مصحّح',
    th: 'ตรวจแล้ว',
    en: 'Corrected',
  },
  {
    id: 'stats_status_retry',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'إعادة',
    th: 'ลองใหม่',
    en: 'Retry',
  },
  {
    id: 'stats_status_pending',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'انتظار',
    th: 'รอตรวจ',
    en: 'Pending',
  },
  {
    id: 'stats_close_btn',
    category: 'video',
    categoryLabel: 'سجل الإنجازات - الفيديو والتصحيح',
    ar: 'إغلاق',
    th: 'ปิด',
    en: 'Close',
  },
  {
    id: 'corr_modal_title',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تصحيحات وملاحظات المعلم',
    th: 'การตรวจงานและข้อเสนอแนะจากครู',
    en: 'Teacher Corrections & Notes',
  },
  {
    id: 'corr_count_suffix',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تصحيح',
    th: 'รายการ',
    en: 'corrections',
  },
  {
    id: 'corr_refresh_btn',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تحديث',
    th: 'รีเฟรช',
    en: 'Refresh',
  },
  {
    id: 'corr_close_btn',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'إغلاق',
    th: 'ปิด',
    en: 'Close',
  },
  {
    id: 'corr_empty_title',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'لا توجد تصحيحات محفوظة من المعلم بعد',
    th: 'ยังไม่มีบันทึกการตรวจงานจากครู',
    en: 'No saved teacher corrections yet',
  },
  {
    id: 'corr_empty_desc',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'عند قيام المعلم بتصحيح واجباتك وإرسال الملاحظات أو الفيديو، ستظهر جميعها هنا مع إشعار تيليغرام.',
    th: 'เมื่อครูตรวจงานและส่งข้อเสนอแนะหรือวิดีโอแล้ว รายการทั้งหมดจะปรากฏที่นี่พร้อมแจ้งเตือนผ่าน Telegram',
    en: 'When your teacher grades your assignments and sends notes or video feedback, they will appear here with a Telegram notification.',
  },
  {
    id: 'corr_type_writing',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تمرين الكتابة',
    th: 'แบบฝึกหัดการเขียน',
    en: 'Writing Exercise',
  },
  {
    id: 'corr_type_pronunciation',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تمرين النطق',
    th: 'แบบฝึกหัดการออกเสียง',
    en: 'Pronunciation Exercise',
  },
  {
    id: 'corr_type_video',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'فيديو تفاعلي',
    th: 'วิดีโอแบบโต้ตอบ',
    en: 'Interactive Video',
  },
  {
    id: 'corr_type_dictation',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تمرين الإملاء',
    th: 'แบบฝึกหัดการสะกดคำ',
    en: 'Dictation Exercise',
  },
  {
    id: 'corr_teacher_prefix',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'المعلم:',
    th: 'ครู:',
    en: 'Teacher:',
  },
  {
    id: 'corr_status_corrected',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'مصحّح',
    th: 'ตรวจแล้ว',
    en: 'Corrected',
  },
  {
    id: 'corr_status_retry',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'مطلوب إعادة المحاولة',
    th: 'กรุณาลองใหม่อีกครั้ง',
    en: 'Retry Requested',
  },
  {
    id: 'corr_status_pending',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'قيد المراجعة',
    th: 'อยู่ระหว่างการตรวจ',
    en: 'Under Review',
  },
  {
    id: 'corr_sticker_default_title',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'تقييم المعلم',
    th: 'การประเมินจากครู',
    en: 'Teacher Evaluation',
  },
  {
    id: 'corr_sticker_subtitle',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'ملصق خاص من المعلم على هذا الواجب',
    th: 'สติกเกอร์พิเศษจากครูสำหรับงานนี้',
    en: 'Special teacher sticker for this assignment',
  },
  {
    id: 'corr_img_single',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'صورة تصحيح المعلم:',
    th: 'รูปภาพการตรวจจากครู:',
    en: 'Teacher Correction Image:',
  },
  {
    id: 'corr_img_multi',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'صور تصحيح المعلم',
    th: 'รูปภาพการตรวจจากครู',
    en: 'Teacher Correction Images',
  },
  {
    id: 'corr_open_full',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'فتح بحجم كامل',
    th: 'เปิดดูขนาดเต็ม',
    en: 'Open Full Size',
  },
  {
    id: 'corr_audio_single',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'ملاحظة المعلم الصوتية:',
    th: 'บันทึกเสียงข้อเสนอแนะจากครู:',
    en: 'Teacher Voice Note:',
  },
  {
    id: 'corr_audio_multi',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'ملاحظات المعلم الصوتية',
    th: 'บันทึกเสียงข้อเสนอแนะจากครู',
    en: 'Teacher Voice Notes',
  },
  {
    id: 'corr_video_single',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'فيديو الشرح والتصحيح:',
    th: 'วิดีโออธิบายและการตรวจงาน:',
    en: 'Explanation & Correction Video:',
  },
  {
    id: 'corr_video_multi',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'فيديوهات الشرح والتصحيح',
    th: 'วิดีโออธิบายและการตรวจงาน',
    en: 'Explanation & Correction Videos',
  },
  {
    id: 'corr_video_label',
    category: 'video',
    categoryLabel: 'تصحيحات وملاحظات المعلم',
    ar: 'فيديو التصحيح',
    th: 'วิดีโอการตรวจงาน',
    en: 'Correction Video',
  },
];

export function getMatchingSubjectTranslationId(subjectName: string): string {
  return `matching_subj_${(subjectName || '').trim()}`;
}

export function getMatchingQuestionTranslationId(subjectName: string, exerciseNumber: number): string {
  return `matching_q_${(subjectName || '').trim()}_${exerciseNumber}`;
}

export function getTranslatedMatchingSubject(
  subjectName: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (subjectName || '').trim();
  if (!clean) return '';
  const id = getMatchingSubjectTranslationId(clean);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

export function getTranslatedMatchingQuestionText(
  subjectName: string,
  exerciseNumber: number,
  fallbackPlainText: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (fallbackPlainText || '').trim();
  if (!clean) return '';
  const id = getMatchingQuestionTranslationId(subjectName, exerciseNumber);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

export function getDictationSubjectTranslationId(subjectName: string): string {
  return `dictation_subj_${(subjectName || '').trim()}`;
}

export function getDictationQuestionTranslationId(subjectName: string, exerciseNumber: number): string {
  return `dictation_q_${(subjectName || '').trim()}_${exerciseNumber}`;
}

export function getTranslatedDictationSubject(
  subjectName: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (subjectName || '').trim();
  if (!clean) return '';
  const id = getDictationSubjectTranslationId(clean);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

export function getTranslatedDictationQuestionText(
  subjectName: string,
  exerciseNumber: number,
  fallbackPlainText: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (fallbackPlainText || '').trim();
  if (!clean) return '';
  const id = getDictationQuestionTranslationId(subjectName, exerciseNumber);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

/**
 * Translate dynamic answers 2 completionStatus strings, e.g.:
 * "مكتمل (2 من 3 تمارين) - النسبة: 85%"
 * "جاري الإنجاز (1 من 3 تمارين) - النسبة التراكمية: 80%"
 */
export function translateMatchingCompletionStatus(
  statusStr: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (statusStr || '').trim();
  if (!clean || lang === 'ar') return clean;

  const lookup = (id: string, fallback: string) => {
    const found = items.find((i) => i.id === id) || DEFAULT_TRANSLATIONS.find((d) => d.id === id);
    if (!found) return fallback;
    const val = lang === 'th' ? found.th : found.en;
    return val && val.trim() ? val.trim() : fallback;
  };

  let out = clean
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٪/g, '%');

  const completedLabel = lookup('stats_matching_status_completed', lang === 'th' ? 'เสร็จสมบูรณ์' : 'Completed');
  const inProgressLabel = lookup('stats_matching_status_in_progress', lang === 'th' ? 'กำลังดำเนินการ' : 'In Progress');
  const ofWord = lookup('matching_of_label', lang === 'th' ? 'จาก' : 'of');
  const exercisesWord = lookup('matching_modal_exercises_word', lang === 'th' ? 'แบบฝึกหัด' : 'exercises');
  const exerciseWord = lookup('matching_modal_exercise_word', lang === 'th' ? 'ข้อ' : 'exercise');
  const cumulativeLabel = lookup(
    'stats_matching_cumulative_rate_label',
    lang === 'th' ? 'คะแนนสะสม:' : 'Cumulative Score:'
  );
  const rateLabel = lookup('stats_matching_rate_label', lang === 'th' ? 'คะแนน:' : 'Score:');

  out = out
    .replace(/غير مكتمل/g, lang === 'th' ? 'ยังไม่สมบูรณ์' : 'Incomplete')
    .replace(/جاري الإنجاز/g, inProgressLabel)
    .replace(/تم إنجاز/g, completedLabel)
    .replace(/مكتمل/g, completedLabel)
    .replace(/(\d+)\s*من\s*(\d+)\s*تمارين/g, `$1 ${ofWord} $2 ${exercisesWord}`)
    .replace(/(\d+)\s*من\s*(\d+)\s*تمرين/g, `$1 ${ofWord} $2 ${exerciseWord}`)
    .replace(/(\d+)\s*من\s*(\d+)/g, `$1 ${ofWord} $2`)
    .replace(/النسبة التراكمية\s*:?/g, cumulativeLabel)
    .replace(/النسبة\s*:?/g, rateLabel);

  return out;
}

/**
 * Translate dynamic answers 2 formulaString, e.g.:
 * "(5 - 4 صحيح - 1 خطأ = 80%)"
 * "(5 - الصحيح 5 - أخطاء المحاولات 2 = 71%)"
 */
export function translateMatchingFormulaString(
  formulaStr: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (formulaStr || '').trim();
  if (!clean || lang === 'ar') return clean;

  const lookup = (id: string, fallback: string) => {
    const found = items.find((i) => i.id === id) || DEFAULT_TRANSLATIONS.find((d) => d.id === id);
    if (!found) return fallback;
    const val = lang === 'th' ? found.th : found.en;
    return val && val.trim() ? val.trim() : fallback;
  };

  const correctWord = lookup('stats_matching_correct_word', lang === 'th' ? 'ถูก' : 'Correct');
  const wrongWord = lookup('stats_matching_wrong_word', lang === 'th' ? 'ผิด' : 'Wrong');
  const attemptErrWord = lookup(
    'stats_matching_attempt_errors_word',
    lang === 'th' ? 'ผิดพลาดในการลอง' : 'Attempt Errors'
  );

  let out = clean
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٪/g, '%');

  out = out
    .replace(/صحيح من أول محاولة/g, lang === 'th' ? 'ถูกในครั้งแรก' : 'Correct on first try')
    .replace(/أخطاء التحقق/g, lang === 'th' ? 'ตรวจสอบผิด' : 'Check errors')
    .replace(/أخطاء المحاولات/g, attemptErrWord)
    .replace(/الصحيح/g, correctWord)
    .replace(/صحيح/g, correctWord)
    .replace(/الخطأ/g, wrongWord)
    .replace(/خطأ/g, wrongWord);

  return out;
}

const STORAGE_KEY_LANG = 'faseeh_active_lang';
const STORAGE_KEY_TRANSLATIONS = 'faseeh_custom_translations_v1';

export function detectBrowserLanguage(): SupportedLang {
  try {
    if (typeof navigator !== 'undefined') {
      const candidates: string[] = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language || ''];
      for (const raw of candidates) {
        const lower = String(raw || '').trim().toLowerCase();
        if (lower.startsWith('th')) return 'th';
        if (lower.startsWith('en')) return 'en';
        if (lower.startsWith('ar')) return 'ar';
      }
    }
  } catch {}
  return 'ar';
}

export function getStoredLanguage(): SupportedLang {
  try {
    if (typeof window !== 'undefined') {
      const qLang = (new URLSearchParams(window.location.search).get('lang') || '')
        .trim()
        .toLowerCase();
      if (qLang === 'ar' || qLang === 'th' || qLang === 'en') {
        return qLang;
      }
    }
    const saved = localStorage.getItem(STORAGE_KEY_LANG) as SupportedLang;
    if (saved === 'ar' || saved === 'th' || saved === 'en') {
      return saved;
    }
  } catch {}
  return detectBrowserLanguage();
}

export function setStoredLanguage(lang: SupportedLang): void {
  try {
    localStorage.setItem(STORAGE_KEY_LANG, lang);
  } catch {}
}

export function getStoredTranslations(): TranslationItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRANSLATIONS);
    if (raw) {
      const parsed: TranslationItem[] = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Merge with defaults to ensure any new keys exist
        const map = new Map<string, TranslationItem>();
        DEFAULT_TRANSLATIONS.forEach((d) => map.set(d.id, d));
        parsed.forEach((p) => {
          const existing = map.get(p.id);
          if (existing) {
            const isLegacyBrandDefault =
              (p.id === 'nav_platform_title' && (p.ar === 'فَصِيح' || p.ar === 'فصيح')) ||
              (p.id === 'nav_smart_eval_badge' && p.ar === 'تقييم النطق الذكي') ||
              (p.id === 'nav_platform_subtitle' && p.ar === 'تعليم النطق والاستماع وتقييم مخارج الحروف العربية');

            map.set(p.id, {
              ...existing,
              ar: isLegacyBrandDefault ? '' : (p.ar !== undefined ? p.ar : existing.ar),
              th: isLegacyBrandDefault ? '' : (p.th !== undefined ? p.th : existing.th),
              en: isLegacyBrandDefault ? '' : (p.en !== undefined ? p.en : existing.en),
            });
          } else {
            map.set(p.id, p);
          }
        });
        return Array.from(map.values());
      }
    }
  } catch {}
  return DEFAULT_TRANSLATIONS;
}

export function saveStoredTranslations(items: TranslationItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_TRANSLATIONS, JSON.stringify(items));
  } catch {}
}

/**
 * Translate a UI key into the active language
 * If text was intentionally cleared (empty string), it returns empty string without falling back to defaults.
 */
export function getTranslatedString(
  key: string,
  lang: SupportedLang,
  items: TranslationItem[] = DEFAULT_TRANSLATIONS,
  fallbackAr?: string
): string {
  const item = items.find((i) => i.id === key);
  if (item) {
    const arVal = typeof item.ar === 'string' ? item.ar : '';
    const thVal = typeof item.th === 'string' ? item.th : '';
    const enVal = typeof item.en === 'string' ? item.en : '';

    // If all three languages were cleared by the admin, the text was intentionally removed!
    if (arVal.trim() === '' && thVal.trim() === '' && enVal.trim() === '') {
      return '';
    }

    if (lang === 'ar') {
      if (typeof item.ar === 'string') return item.ar;
      return fallbackAr ?? '';
    }

    if (lang === 'th') {
      if (typeof item.th === 'string') {
        if (item.th.trim() === '') {
          // If Thai was cleared, do not fallback to anything!
          return '';
        }
        return item.th;
      }
      return arVal.trim() ? item.ar : '';
    }

    if (lang === 'en') {
      if (typeof item.en === 'string') {
        if (item.en.trim() === '') {
          // If English was cleared, do not fallback to anything!
          return '';
        }
        return item.en;
      }
      return arVal.trim() ? item.ar : '';
    }
  }

  // If item not found:
  return fallbackAr !== undefined ? fallbackAr : '';
}

/**
 * Direct client-side translation via Google Translate (CORS friendly) & MyMemory API
 * Used whenever /api/translate is unavailable or returns an error.
 */
export async function translateClientSideDirect(text: string): Promise<{ th: string; en: string }> {
  const clean = (text || '').trim();
  if (!clean) return { th: '', en: '' };

  let th = '';
  let en = '';

  // 1. Google Translate GTX (Free, fast, CORS open)
  try {
    const [thRes, enRes] = await Promise.all([
      fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=th&dt=t&q=${encodeURIComponent(clean)}`),
      fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t&q=${encodeURIComponent(clean)}`),
    ]);
    if (thRes.ok) {
      const thJson = await thRes.json().catch(() => null);
      if (Array.isArray(thJson?.[0])) {
        th = thJson[0].map((p: any) => p[0] || '').join('').trim();
      }
    }
    if (enRes.ok) {
      const enJson = await enRes.json().catch(() => null);
      if (Array.isArray(enJson?.[0])) {
        en = enJson[0].map((p: any) => p[0] || '').join('').trim();
      }
    }
    if (th || en) {
      return { th, en };
    }
  } catch (err) {
    console.warn('Direct Google Translate notice:', err);
  }

  // 2. MyMemory API fallback (Free, open)
  try {
    const [thRes2, enRes2] = await Promise.all([
      fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=ar|th`),
      fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=ar|en`),
    ]);
    if (thRes2.ok) {
      const d = await thRes2.json().catch(() => null);
      if (d?.responseData?.translatedText) th = d.responseData.translatedText;
    }
    if (enRes2.ok) {
      const d = await enRes2.json().catch(() => null);
      if (d?.responseData?.translatedText) en = d.responseData.translatedText;
    }
  } catch (err2) {
    console.warn('Direct MyMemory notice:', err2);
  }

  return { th: th || clean, en: en || clean };
}

/**
 * Call Gemini translation API for a single text with zero-fail fallback
 */
export async function translateSingleWithAI(
  text: string,
  apiKey?: string
): Promise<{ th: string; en: string }> {
  const clean = (text || '').trim();
  if (!clean) return { th: '', en: '' };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-sheets-webhook': getActiveSheetsWebhookUrl(),
  };
  if (apiKey) headers['x-gemini-key'] = apiKey;

  // 1. Try backend /api/translate
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text: clean }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.success !== false && (data.th || data.en)) {
        return { th: data.th || '', en: data.en || '' };
      }
    }
  } catch (err) {
    console.warn('Backend /api/translate not reachable, switching to direct client translator:', err);
  }

  // 2. Direct client-side translation fallback
  return await translateClientSideDirect(clean);
}

/**
 * Call Gemini translation API for multiple items at once with zero-fail fallback
 */
export async function translateBatchWithAI(
  items: { id: string; text: string }[],
  apiKey?: string
): Promise<Record<string, { th: string; en: string }>> {
  if (!items || items.length === 0) return {};

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-sheets-webhook': getActiveSheetsWebhookUrl(),
  };
  if (apiKey) headers['x-gemini-key'] = apiKey;

  // 1. Try backend /api/translate
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ items }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.success !== false && Array.isArray(data.translations)) {
        const result: Record<string, { th: string; en: string }> = {};
        data.translations.forEach((t: any) => {
          if (t.id) result[t.id] = { th: t.th || '', en: t.en || '' };
        });
        return result;
      }
    }
  } catch (err) {
    console.warn('Backend /api/translate batch error, using client-side translator:', err);
  }

  // 2. Direct client-side batch translation
  const result: Record<string, { th: string; en: string }> = {};
  await Promise.all(
    items.map(async (item) => {
      const trans = await translateClientSideDirect(item.text);
      result[item.id] = trans;
    })
  );
  return result;
}

/**
 * Reverse Template Resolver for Dynamic Evaluation Feedback:
 * Translates deterministic evaluation summaries, acoustic comparisons,
 * letter phoneme breakdowns, and answers 1 records instantly without latency.
 */
const EXACT_EVAL_MAP: Record<string, { th: string; en: string }> = {
  // Grades & Themes
  'ممتاز': { th: 'ยอดเยี่ยม', en: 'Excellent' },
  'ممتاز ومتقن': { th: 'ยอดเยี่ยมและแม่นยำ', en: 'Excellent and proficient' },
  'ممتاز جداً': { th: 'ยอดเยี่ยมมาก', en: 'Very Excellent' },
  'ممتاز جداً! نطق فصيح ومتقن': { th: 'ยอดเยี่ยมมาก! การออกเสียงถูกต้องและแม่นยำ', en: 'Excellent! Accurate and fluent articulation' },
  'نطق ممتاز ومتقن!': { th: 'การออกเสียงยอดเยี่ยมและแม่นยำ!', en: 'Excellent and accurate pronunciation!' },
  'ممتاز ورائع!': { th: 'ยอดเยี่ยมและน่าประทับใจ!', en: 'Excellent and wonderful!' },
  'رائع وممتاز': { th: 'ยอดเยี่ยมและน่าประทับใจ', en: 'Wonderful & Excellent' },
  'رائع ومتقن تماماً': { th: 'ยอดเยี่ยมและแม่นยำสมบูรณ์แบบ', en: 'Wonderful and fully accurate' },
  'رائع': { th: 'ยอดเยี่ยม', en: 'Wonderful' },
  'جيد جداً': { th: 'ดีมาก', en: 'Very Good' },
  'نطق جيد جداً!': { th: 'การออกเสียงดีมาก!', en: 'Very Good Pronunciation!' },
  'جيد جداً - مشجع': { th: 'ดีมาก - น่าชื่นชม', en: 'Very Good - Encouraging' },
  'جيد': { th: 'ดี', en: 'Good' },
  'جيد - خطوة ممتازة': { th: 'ดี - ก้าวหน้าที่ยอดเยี่ยม', en: 'Good - Excellent step' },
  'جيد - يحتاج تدريباً': { th: 'ดี - ต้องฝึกฝนเพิ่มเติม', en: 'Good - Needs practice' },
  'جيد - نقص في التكرار': { th: 'ดี - จำนวนครั้งไม่ครบ', en: 'Good - Incomplete repetitions' },
  'متوسط': { th: 'ปานกลาง', en: 'Medium' },
  'نطق مقبول مع ملاحظات': { th: 'การออกเสียงพอใช้ มีข้อควรปรับปรุง', en: 'Acceptable pronunciation with notes' },
  'يحتاج تدريب': { th: 'ต้องฝึกฝน', en: 'Needs practice' },
  'يحتاج تدريباً': { th: 'ต้องฝึกฝน', en: 'Needs practice' },
  'يحتاج تدريباً مكثفاً': { th: 'ต้องฝึกฝนอย่างเข้มข้น', en: 'Needs intensive practice' },
  'يحتاج إلى مزيد من التمرين': { th: 'ต้องฝึกฝนเพิ่มเติม', en: 'Needs more practice' },
  'يحتاج تكرار': { th: 'ต้องทำซ้ำ', en: 'Needs repetition' },
  'لم يكتمل التكرار': { th: 'ทำซ้ำไม่ครบ', en: 'Incomplete repetition' },
  'غير مكتمل التكرار': { th: 'ทำซ้ำไม่ครบตามกำหนด', en: 'Incomplete repetition count' },
  'غير مطابق': { th: 'ไม่ตรงกับคำเป้าหมาย', en: 'Not matched' },
  'معتمد': { th: 'ผ่านการรับรอง', en: 'Approved' },
  'صحيح': { th: 'ถูกต้อง', en: 'Correct' },
  'يحتاج تحسين': { th: 'ต้องปรับปรุง', en: 'Needs improvement' },
  'مفقود': { th: 'ไม่ปรากฏ', en: 'Missing' },

  // Long Feedback Messages
  'إتقان تام وتجويد فصيح لكافة الحركات والمخارج!': {
    th: 'ยอดเยี่ยมสมบูรณ์แบบ ทั้งสระและฐานเกิดเสียงอย่างถูกต้อง!',
    en: 'Complete mastery and eloquent articulation of all vowels and phonemes!',
  },
  'نطق ممتاز جداً! مخارج الحروف نقية وواضحة.': {
    th: 'การออกเสียงยอดเยี่ยมมาก! ฐานเกิดเสียงของพยัญชนะชัดเจนและบริสุทธิ์',
    en: 'Very excellent pronunciation! Articulation points are clear and pure.',
  },
  'أحسنت صنعاً! نطقك للكلمة فصيح ومتقن وواضح المخارج.': {
    th: 'ทำได้ดีมาก! การออกเสียงคำศัพท์ชัดเจน ถูกต้อง และแม่นยำ',
    en: 'Well done! Your pronunciation is eloquent, accurate, and clear.',
  },
  'أحسنت! نطق ممتاز ومشجع، بداية موفقة جداً!': {
    th: 'ยอดเยี่ยม! การออกเสียงดีเยี่ยมและน่าประทับใจ เริ่มต้นได้ดีมาก!',
    en: 'Well done! Excellent and encouraging pronunciation, great start!',
  },
  'ما شاء الله! نطق متقن ورائع من حيث وضوح الصوت وزمن الحروف والمدود.': {
    th: 'ยอดเยี่ยมมาก! การออกเสียงชัดเจน ทั้งจังหวะพยัญชนะและสระเสียงยาว',
    en: 'Wonderful! Accurate pronunciation with clear voice and balanced vowel timing.',
  },
  'أحسنت جداً! أداء صوتي ممتاز وإيقاع نطق واضح ومتوازن.': {
    th: 'ทำได้ดีมาก! น้ำเสียงยอดเยี่ยม จังหวะการออกเสียงชัดเจนและสมดุล',
    en: 'Very well done! Excellent vocal performance and balanced speech rhythm.',
  },
  'أداء جيد جداً! صوتك واضح ومسموع، استمر في التدريب للوصول لدرجة الإتقان الكامل.': {
    th: 'ผลงานดีมาก! เสียงชัดเจน ได้ยินชัด ฝึกฝนต่อไปเพื่อความสมบูรณ์แบบ',
    en: 'Very good performance! Clear voice, keep practicing for complete perfection.',
  },
  'أداء جيد جداً، هناك بعض الحروف أو الحركات تحتاج تركيزاً طفيفاً.': {
    th: 'ผลงานดีมาก มีบางพยัญชนะหรือสระที่ต้องเน้นย้ำอีกเล็กน้อย',
    en: 'Very good performance, a few letters or vowels need slight focus.',
  },
  'أداء جيد جداً، مع ملاحظة تدقيق إضافي على الحركات الدقيقة.': {
    th: 'ผลงานดีมาก ควรระวังการออกเสียงสระละเอียดเพิ่มเติม',
    en: 'Very good performance, pay extra attention to subtle diacritics.',
  },
  'نطق جيد جداً ومقبول، واصل التدريب!': {
    th: 'การออกเสียงดีมากและผ่านเกณฑ์ ฝึกฝนต่อไป!',
    en: 'Very good and acceptable pronunciation, keep training!',
  },
  'محاولة جيدة! حاول ضبط إيقاع الكلمة والتأني في نطق الحركات والمدود.': {
    th: 'ความพยายามที่ดี! พยายามรักษาจังหวะและไม่รีบในสระเสียงยาว',
    en: 'Good attempt! Try to balance word rhythm and take time on long vowels.',
  },
  'محاولة جيدة، استمع للصوت النموذجي وكرر.': {
    th: 'ความพยายามที่ดี ลองฟังเสียงต้นแบบแล้วพูดตามอีกครั้ง',
    en: 'Good attempt, listen to the model audio and repeat.',
  },
  'بداية طيبة، استمع مجدداً للنموذج الصوتي وحاول تقليد مخرج الحرف بدقة.': {
    th: 'การเริ่มต้นที่ดี ฟังเสียงต้นแบบอีกครั้งและฝึกเลียนแบบฐานเกิดเสียงให้ตรง',
    en: 'Good start, listen to the model audio again and try to mimic the articulation.',
  },
  'أحسنت! نطق صحيح، مع ملاحظة عدم إشباع الحركة القصيرة لحرف مد.': {
    th: 'เก่งมาก! ออกเสียงถูกต้อง ระวังอย่ายืดสระเสียงสั้นให้กลายเป็นสระเสียงยาว',
    en: 'Well done! Correct pronunciation, note not to prolong short vowels into long ones.',
  },
  'الكلمة المنطوقة تختلف عن الكلمة المستهدفة، استمع للنطق النموذجي وأعد المحاولة.': {
    th: 'คำที่ออกเสียงต่างจากคำเป้าหมาย โปรดฟังเสียงต้นแบบแล้วลองใหม่อีกครั้ง',
    en: 'Spoken word differs from target word, listen to model audio and retry.',
  },
  'في المستوى المتقدم يلزم نطق كل حركة بدقة تامة دون تساهل.': {
    th: 'ในระดับขั้นสูง จำเป็นต้องออกเสียงทุกสระอย่างแม่นยำที่สุด',
    en: 'At advanced level, every single diacritic must be pronounced accurately.',
  },
  'لم نتمكن من سماع نطق واضح في التسجيل، يرجى التحدث بالقرب من الميكروفون.': {
    th: 'ไม่ได้ยินเสียงที่ชัดเจน โปรดเข้าใกล้ไมโครโฟนแล้วออกเสียงอีกครั้ง',
    en: 'Could not detect clear speech, please speak closer to the microphone.',
  },
  'تعذر على محرك Whisper الداخلي تحليل الصوت. لم يتم التبديل لأي نظام آخر بناءً على الإعدادات. يرجى إعادة المحاولة والتحدث بوضوح.': {
    th: 'ไม่สามารถวิเคราะห์เสียงได้ โปรดลองอีกครั้งและออกเสียงให้ชัดเจน',
    en: 'Could not analyze audio. Please retry and speak clearly.',
  },

  // Acoustic Duration Comparisons
  'نطقك أسرع من صوت المعلم؛ أعطِ حروف المد والحركات القصيرة حقها الزمني دون تعجل.': {
    th: 'การออกเสียงของคุณเร็วกว่าครู ให้เวลากับสระเสียงยาวและสระสั้นอย่างพอดี ไม่ควรรีบ',
    en: 'Your speech is faster than teacher; give vowels and diacritics proper duration without rushing.',
  },
  'نطقك أطول من المعتاد؛ تجنّب إطالة الحركات القصيرة لتصبح حروف مد.': {
    th: 'การออกเสียงยาวเกินไป ระวังอย่ายืดสระเสียงสั้นจนกลายเป็นสระเสียงยาว',
    en: 'Your speech is longer than usual; avoid prolonging short vowels into long ones.',
  },
  'تناسق صوتي ونغمي ممتاز مع مخارج حروف المعلم وسرعة النطق النموذجية.': {
    th: 'ความสอดคล้องของน้ำเสียง จังหวะ และฐานเสียงยอดเยี่ยม ตรงกับครูผู้สอน',
    en: 'Excellent acoustic and tone harmony matching teacher articulation and rhythm.',
  },

  // Letter Comments & Breakdown
  'نطق سليم ومتقن لصوت أو اسم الحرف': {
    th: 'ออกเสียงฐานเสียงหรือชื่อพยัญชนะได้ถูกต้องแม่นยำ',
    en: 'Sound and accurate articulation of letter phoneme or name',
  },
  'تم نطقه بدقة ووضوح': {
    th: 'ออกเสียงได้อย่างชัดเจนและแม่นยำ',
    en: 'Pronounced with precision and clarity',
  },
  'نطق سليم وواضح': {
    th: 'การออกเสียงถูกต้องและชัดเจน',
    en: 'Sound and clear pronunciation',
  },
  'تم نطقه بدقة وفي موضعه': {
    th: 'ออกเสียงได้ตรงตำแหน่งและแม่นยำ',
    en: 'Pronounced accurately in its correct position',
  },
  'نطق سليم ومتوازن': {
    th: 'การออกเสียงถูกต้องและสมดุล',
    en: 'Sound and balanced pronunciation',
  },
  'أعطِ الحرف حقه في نهاية النطق': {
    th: 'ให้ความสำคัญกับพยัญชนะตัวสุดท้ายของคำ',
    en: 'Give the letter full articulation at the end',
  },
  'الحرف وُجد لكن بترتيب أو موضع غير مضبوط': {
    th: 'พบพยัญชนะแต่ตำแหน่งหรือลำดับยังไม่ถูกต้อง',
    en: 'Letter found but order or position needs adjustment',
  },
  'الحرف لم يظهر في الصوت المنطوق': {
    th: 'ไม่พบพยัญชนะนี้ในเสียงที่พูด',
    en: 'Letter was not detected in spoken audio',
  },

  // Articulation Guidance & Vowels
  'أحسنت! مخارج الحروف نقية وصحيحة.': {
    th: 'ยอดเยี่ยม! ฐานเกิดเสียงของพยัญชนะถูกต้องและบริสุทธิ์',
    en: 'Well done! Phoneme articulation is pure and accurate.',
  },
  'أداء صوتي فصيح وسليم.': {
    th: 'การออกเสียงไพเราะและถูกต้อง',
    en: 'Eloquent and sound vocal performance.',
  },
  'متطابقة مع التشكيل': {
    th: 'ถูกต้องตรงตามเครื่องหมายสระ',
    en: 'Matches diacritics accurately',
  },
  'استمر على هذا المستوى الرائع في تفخيم المفخم وترقيق المرقق.': {
    th: 'รักษามาตรฐานที่ยอดเยี่ยมในการแยกเสียงหนาและเสียงบางต่อไป',
    en: 'Keep up this excellent level of heavy and light letter distinction.',
  },
  'تم رصد امتداد زمني جيد للمدود والحركات': {
    th: 'ตรวจพบการยืดจังหวะสระเสียงยาวอย่างเหมาะสม',
    en: 'Good duration observed for long vowels and diacritics',
  },
  'وضوح متناسق في الحركات القصيرة وإيقاع النطق': {
    th: 'สระเสียงสั้นชัดเจนและจังหวะการออกเสียงสม่ำเสมอ',
    en: 'Consistent clarity in short vowels and rhythm',
  },
  'احرص على إخراج الحروف من مخارجها الصحيحة وضبط حركات الفم مع كل حركة (فتح، ضم، كسر).': {
    th: 'โปรดระวังการออกเสียงจากฐานเกิดเสียงที่ถูกต้องและรูปปากในแต่ละสระ (ฟัตฮะฮ์, ด็อมมะฮ์, กัสเราะฮ์)',
    en: 'Ensure articulating letters from their proper points and adjust mouth shape for each vowel.',
  },
  'رصد الذبذبات الصوتية': {
    th: 'การตรวจจับคลื่นความถี่เสียง',
    en: 'Acoustic wave detection',
  },
  'تسجيل صوتي': {
    th: 'บันทึกเสียง',
    en: 'Voice recording',
  },

  // 19 Makhraj Guides for Arabic Letters (MAKHRAJ_GUIDES from acousticEvaluator)
  'حافة اللسان مع ما يوازيها من الأضراس العليا. احرص على صفة الاستطالة والرخاوة دون تحويلها إلى دال مفخمة.': {
    th: 'ริมลิ้นกับฟันกรามบนที่ขนานกัน ระวังลักษณะการยืดเสียง (อิสติฏอละฮ์) และความนุ่มนวล โดยไม่เปลี่ยนเป็นเสียงดาลหนา',
    en: 'The edge of the tongue with adjacent upper molars. Observe elongation (istitalah) and softness without turning it into a heavy Dal.',
  },
  'طرف اللسان مع ما بين الثنايا السفلية. راعِ صفة الصفير والاستعلاء والتفخيم.': {
    th: 'ปลายลิ้นกับระหว่างฟันหน้าล่าง ระวังเสียงผิวปาก (ศอฟีร) การยกโคนลิ้น และการออกเสียงหนา',
    en: 'Tip of the tongue between the lower front teeth. Mind the whistling sound (Safeer), elevation, and heavy pronunciation.',
  },
  'طرف اللسان مع أصول الثنايا العليا. أشد وأقوى الحروف المفخمة، راعِ حبس النفس والصوت (الجهر والشدة).': {
    th: 'ปลายลิ้นกับโคนฟันหน้าบน เป็นอักษรเสียงหนาที่หนักแน่นที่สุด ระวังการกักลมและเสียง (ญะฮ์รและชิดดะฮ์)',
    en: 'Tip of the tongue with roots of upper front teeth. Strongest emphatic letter; observe breath and sound confinement.',
  },
  'طرف اللسان مع أطراف الثنايا العليا. حرف رخو ومفخم ومستعلٍ، أخرج طرف اللسان بلطف.': {
    th: 'ปลายลิ้นกับปลายฟันหน้าบน เป็นอักษรเสียงหนาและนุ่มนวล ยื่นปลายลิ้นออกมาเล็กน้อยอย่างนุ่มนวล',
    en: 'Tip of the tongue with edges of upper front teeth. Emphatic and soft sound; gently extend the tip of the tongue.',
  },
  'أقصى اللسان مع ما يحاذيه من الحنك اللحمي (الرخو). انتبه للجهر والشدة والقلقلة عند السكون.': {
    th: 'โคนลิ้นกับเพดานอ่อน ระวังการกักเสียงและความหนักแน่น รวมถึงเสียงสะท้อน (ก็อลเกาะละฮ์) เมื่อมีสุกูน',
    en: 'Back of tongue with soft palate. Pay attention to loudness, strength, and Qalqalah when saakin.',
  },
  'وسط الحلق. حرف متوسط بين الشدة والرخاوة (بيني)، احرص على عدم كتم صوته أو ضغطه بشدة.': {
    th: 'กลางลำคอ เป็นอักษรเสียงก้ำกึ่ง (บัยนียะฮ์) ระวังอย่ากักเสียงหรือเค้นเสียงแน่นเกินไป',
    en: 'Middle of the throat. A midway letter between stop and flow; avoid choking or over-constricting.',
  },
  'وسط الحلق. يخرج بهواء نقي (همس ورخاوة)، احرص على جريان النفس بلطف.': {
    th: 'กลางลำคอ เปล่งออกด้วยลมบริสุทธิ์ (ฮัมส์และเราะคอวะฮ์) ระวังให้ลมไหลผ่านอย่างนุ่มนวล',
    en: 'Middle of the throat. Articulated with clear expelled breath (hams and rakhawah); allow breath to flow smoothly.',
  },
  'أدنى الحلق مع ما يقاربه من اللهاة. حرف رخو مفخم ومستعلٍ، دون مبالغة في الخشونة.': {
    th: 'ส่วนบนสุดของลำคอใกล้ลิ้นไก่ เป็นอักษรเสียงหนาและนุ่ม โดยไม่ทำเสียงแหบหยาบจนเกินไป',
    en: 'Upper throat near the uvula. Emphatic and friction sound; avoid excessive roughness.',
  },
  'أدنى الحلق. حرف مستعلٍ ورخو ومجهور، احرص على جريان الصوت فيه دون قلقلة.': {
    th: 'ส่วนบนสุดของลำคอ อักษรเสียงหนา กักลมและเสียงไหลผ่าน ระวังให้เสียงไหลต่อเนื่องโดยไม่สะท้อน',
    en: 'Upper throat. Elevated and soft voiced letter; maintain sound flow without qalqalah.',
  },
  'طرف اللسان مع أطراف الثنايا العليا. حرف رخو ومستفل ومرقق، أخرج طرف اللسان برفق.': {
    th: 'ปลายลิ้นกับปลายฟันหน้าบน อักษรเสียงบางและนุ่ม ยื่นปลายลิ้นออกมาเล็กน้อยอย่างนุ่มนวล',
    en: 'Tip of the tongue with edges of upper front teeth. Soft and light letter; gently project tongue tip.',
  },
  'طرف اللسان مع أطراف الثنايا العليا. حرف مهموس ورخو ومرقق، تدفق النفس فيه بلطف.': {
    th: 'ปลายลิ้นกับปลายฟันหน้าบน อักษรเสียงพ่นลม เสียงบางและนุ่ม ปล่อยลมไหลผ่านเบาๆ',
    en: 'Tip of the tongue with edges of upper front teeth. Whispered, soft, and light; let breath flow smoothly.',
  },
  'أقصى اللسان تحت مخرج القاف قليلاً. حرف شديد يتبعه همس خفيف يُميز وضوحه.': {
    th: 'โคนลิ้นต่ำกว่าฐานเสียงก็อฟเล็กน้อย อักษรเสียงแน่นตามด้วยลมแผ่วเบาที่ทำให้เสียงชัดเจน',
    en: 'Back of tongue slightly below Qaf. Plosive letter followed by a slight whisper for clarity.',
  },
  'طرف اللسان مع ما يحاذيه من الحنك الأعلى. راعِ التكرير المعتدل دون مبالغة.': {
    th: 'ปลายลิ้นกับเพดานแข็งส่วนหน้า ระวังการสั่นรัวของลิ้นให้พอดี ไม่มากเกินไป',
    en: 'Tip of the tongue with adjacent upper palate. Maintain moderate trill without exaggeration.',
  },
  'أدنى حافة اللسان إلى منتهى طرفه مع أصول الثنايا والرباعيات. راعِ توسط الصوت.': {
    th: 'ขอบลิ้นส่วนหน้าจรดปลายลิ้นกับโคนฟันหน้าและฟันเขี้ยว ระวังเสียงให้ก้ำกึ่งปานกลาง',
    en: 'Front edge of tongue to its tip with gums of front teeth. Maintain moderate sound continuity.',
  },
  'انطباق الشفتين مع غنة خفيفة من الخيشوم.': {
    th: 'ริมฝีปากทั้งสองประกบกัน พร้อมเสียงขึ้นจมูก (ฆุนนะฮ์) เบาๆ',
    en: 'Closing the two lips together with light nasal resonance (ghunnah).',
  },
  'طرف اللسان مع لثة الثنايا العليا مع خروج الغنة من الخيشوم.': {
    th: 'ปลายลิ้นกับเหงือกฟันหน้าบน พร้อมเสียงขึ้นจมูกจากโพรงจมูก',
    en: 'Tip of tongue with gums of upper front teeth, accompanied by nasal sound (ghunnah).',
  },
  'طرف اللسان مع فوق الثنايا السفلية. حرف مهموس صافٍ ذو صفير مميز.': {
    th: 'ปลายลิ้นอยู่เหนือฟันหน้าล่าง อักษรพ่นลมเสียงใสพร้อมเสียงผิวปากที่เด่นชัด',
    en: 'Tip of tongue above lower front teeth. Clear whispered letter with distinct whistling sound.',
  },
  'وسط اللسان مع الحنك الأعلى. صفة التفشي (انتشار الهواء في الفم).': {
    th: 'กลางลิ้นกับเพดานแข็ง มีลักษณะการกระจายลมทั่วช่องปาก (ตะฟัชชีย์)',
    en: 'Middle of tongue with upper palate. Characterized by air dissipation in the mouth (Tafash-shi).',
  },
  'وسط اللسان مع الحنك الأعلى. حرف شديد مجهور ينحبس الصوت فيه تماماً ثم ينفجر بلطف.': {
    th: 'กลางลิ้นกับเพดานแข็ง อักษรเสียงแน่นที่กักเสียงสนิทแล้วปล่อยออกอย่างนุ่มนวล',
    en: 'Middle of tongue with upper palate. Plosive letter where sound is fully confined then released smoothly.',
  },

  // Common Grade/Assessment Badges
  'متقن': {
    th: 'เชี่ยวชาญ',
    en: 'Mastered',
  },
  'يحتاج تدريب وتكرار': {
    th: 'ต้องฝึกฝนและทำซ้ำ',
    en: 'Needs practice & repetition',
  },
  'يحتاج ممارسة وتكرار': {
    th: 'ต้องฝึกฝนและทำซ้ำ',
    en: 'Needs practice & repetition',
  },
  'تحسين مخارج الحروف': {
    th: 'ปรับปรุงฐานเกิดเสียงพยัญชนะ',
    en: 'Improve letter articulation',
  },

  // Dynamic Vowel Accuracy and Makhraj Guidance Phrases (Evaluator Feedbacks)
  'استمع للتسجيل الصوتي وركّز على حركة الشفتين واللسان عند نطق الحرف المستهدف.': {
    th: 'ฟังเสียงต้นแบบและสังเกตการเคลื่อนไหวของริมฝีปากและลิ้นขณะออกเสียงพยัญชนะเป้าหมาย',
    en: 'Listen to the audio recording and focus on the movement of lips and tongue when pronouncing the target letter.',
  },
  'استمع للتسجيل الصوتي وركّز على حركة الشفتين واللسان عند نطق الحرف المستهدف': {
    th: 'ฟังเสียงต้นแบบและสังเกตการเคลื่อนไหวของริมฝีปากและลิ้นขณะออกเสียงพยัญชนะเป้าหมาย',
    en: 'Listen to the audio recording and focus on the movement of lips and tongue when pronouncing the target letter.',
  },
  'تحتاج انتباه لضبط الحركات': {
    th: 'ต้องใส่ใจในการปรับจังหวะและเครื่องหมายสระให้แม่นยำขึ้น',
    en: 'Needs attention to adjust short vowels accurately',
  },
  'تأكد من منح إذن الميكروفون في المتصفح والتحدث بوضوح.': {
    th: 'โปรดอนุญาตการใช้งานไมโครโฟนในเบราว์เซอร์และพูดให้ชัดเจน',
    en: 'Ensure microphone permission is granted in browser and speak clearly.',
  },
  'تأكد من تفعيل صلاحية الميكروفون والتحدث في بيئة هادئة.': {
    th: 'โปรดเปิดใช้งานไมโครโฟนและฝึกพูดในสภาพแวดล้อมที่เงียบสงบ',
    en: 'Ensure microphone is enabled and speak in a quiet environment.',
  },
  'تأكد من فتح الفم بمقدار معتدل وخروج النفس بصوت واضح عند نطق الحروف.': {
    th: 'เปิดปากในระดับพอดีและปล่อยลมเสียงให้ชัดเจนขณะออกเสียงพยัญชนะ',
    en: 'Open mouth moderately and let breath flow clearly when articulating letters.',
  },
  'غير متوفر': {
    th: 'ไม่มีข้อมูล',
    en: 'Not available',
  },
  'غير محدد': {
    th: 'ไม่ได้ระบุ',
    en: 'Not specified',
  },
  'الصوت منخفض جداً': {
    th: 'ระดับเสียงเบาเกินไป',
    en: 'Audio volume is too low',
  },
  'لم يتم التقاط تسجيل صوتي. يرجى الضغط على زر الميكروفون ثم نطق الكلمة.': {
    th: 'ตรวจไม่พบเสียงบันทึก กรุณากดปุ่มไมโครโฟนแล้วพูดคำศัพท์',
    en: 'No audio captured. Please tap microphone button and pronounce the word.',
  },
  'لم يتم رصد صوت كافٍ. يرجى الاقتراب من الميكروفون والتحدث بصوت مسموع ومحدد.': {
    th: 'ตรวจไม่พบระดับเสียงที่เพียงพอ กรุณาเข้าใกล้ไมโครโฟนและพูดให้ชัดเจน',
    en: 'Insufficient sound detected. Please move closer to mic and speak audibly.',
  },

  // 19 Short Makhraj Breakdown Fragments (for letter breakdown tags)
  'حافة اللسان مع ما يوازيها من الأضراس العليا': {
    th: 'ริมลิ้นกับฟันกรามบนที่ขนานกัน',
    en: 'Edge of tongue with adjacent upper molars',
  },
  'طرف اللسان مع ما بين الثنايا السفلية': {
    th: 'ปลายลิ้นกับระหว่างฟันหน้าล่าง',
    en: 'Tip of tongue between lower front teeth',
  },
  'طرف اللسان مع أصول الثنايا العليا': {
    th: 'ปลายลิ้นกับโคนฟันหน้าบน',
    en: 'Tip of tongue with roots of upper front teeth',
  },
  'طرف اللسان مع أطراف الثنايا العليا': {
    th: 'ปลายลิ้นกับปลายฟันหน้าบน',
    en: 'Tip of tongue with edges of upper front teeth',
  },
  'أقصى اللسان مع ما يحاذيه من الحنك اللحمي (الرخو)': {
    th: 'โคนลิ้นกับเพดานอ่อน',
    en: 'Back of tongue with soft palate',
  },
  'وسط الحلق': {
    th: 'กลางลำคอ',
    en: 'Middle of the throat',
  },
  'أدنى الحلق مع ما يقاربه من اللهاة': {
    th: 'ส่วนบนสุดของลำคอใกล้ลิ้นไก่',
    en: 'Upper throat near the uvula',
  },
  'أدنى الحلق': {
    th: 'ส่วนบนสุดของลำคอ',
    en: 'Upper throat',
  },
  'أقصى اللسان تحت مخرج القاف قليلاً': {
    th: 'โคนลิ้นต่ำกว่าฐานเสียงก็อฟเล็กน้อย',
    en: 'Back of tongue slightly below Qaf',
  },
  'طرف اللسان مع ما يحاذيه من الحنك الأعلى': {
    th: 'ปลายลิ้นกับเพดานแข็งส่วนหน้า',
    en: 'Tip of tongue with adjacent upper palate',
  },
  'أدنى حافة اللسان إلى منتهى طرفه مع أصول الثنايا والرباعيات': {
    th: 'ขอบลิ้นส่วนหน้าจรดปลายลิ้นกับโคนฟันหน้าและฟันเขี้ยว',
    en: 'Front edge of tongue to tip with gums of front teeth',
  },
  'انطباق الشفتين مع غنة خفيفة من الخيشوم': {
    th: 'ริมฝีปากทั้งสองประกบกัน พร้อมเสียงขึ้นจมูกเบาๆ',
    en: 'Closing lips with light nasal resonance',
  },
  'طرف اللسان مع لثة الثنايا العليا مع خروج الغنة من الخيشوم': {
    th: 'ปลายลิ้นกับเหงือกฟันหน้าบน พร้อมเสียงขึ้นจมูก',
    en: 'Tip of tongue with gums of upper teeth and nasal sound',
  },
  'طرف اللسان مع فوق الثنايا السفلية': {
    th: 'ปลายลิ้นอยู่เหนือฟันหน้าล่าง',
    en: 'Tip of tongue above lower front teeth',
  },
  'وسط اللسان مع الحنك الأعلى': {
    th: 'กลางลิ้นกับเพดานแข็ง',
    en: 'Middle of tongue with upper palate',
  },
};

/**
 * Single evaluation phrase translator (used internally by compound resolver)
 */
function resolveSingleEvaluationPhrase(
  rawText: string,
  lang: SupportedLang,
  items?: TranslationItem[]
): string {
  const text = (rawText || '').trim();
  if (!text) return '';
  if (lang === 'ar') return text;

  // 1. Direct dictionary lookup
  if (EXACT_EVAL_MAP[text]) {
    return EXACT_EVAL_MAP[text][lang] || text;
  }

  // 2. Custom translations lookup (if admin configured it)
  if (items && items.length > 0) {
    const matchItem = items.find((i) => (i.ar || '').trim() === text);
    if (matchItem) {
      if (lang === 'th' && matchItem.th?.trim()) return matchItem.th.trim();
      if (lang === 'en' && matchItem.en?.trim()) return matchItem.en.trim();
    }
  }

  // 3. Normalized / Punctuation-agnostic match in EXACT_EVAL_MAP
  const cleanText = text.replace(/[.،!؟:]/g, '').trim();
  for (const [key, val] of Object.entries(EXACT_EVAL_MAP)) {
    const cleanKey = key.replace(/[.،!؟:]/g, '').trim();
    if (cleanText === cleanKey && val[lang]) {
      return val[lang];
    }
  }

  // 4. Fallback: fuzzy/containment match for longer descriptive sentences
  for (const [key, val] of Object.entries(EXACT_EVAL_MAP)) {
    if (key.length >= 8 && text.includes(key)) {
      if (val[lang]) return val[lang];
    }
    if (cleanText.length >= 8 && key.includes(cleanText)) {
      if (val[lang]) return val[lang];
    }
  }

  // 5. Dynamic Regex Patterns (Parameterized Templates)

  // Pattern: نطق رائع ومتقن لمخرج وصوت حرف (س)!
  const singleLetterMatch = text.match(/نطق رائع ومتقن لمخرج وصوت حرف \((.+?)\)!?/);
  if (singleLetterMatch) {
    const letter = singleLetterMatch[1];
    return lang === 'th'
      ? `การออกเสียงยอดเยี่ยมและถูกต้องสำหรับฐานเสียงพยัญชนะ (${letter})!`
      : `Wonderful and accurate articulation for letter (${letter})!`;
  }

  // Pattern: أحسنت صنعاً! تم نطق وتكرار حرف (ب) بنجاح (3 مرات) بمخارج سليمة.
  const letterRepeatMatch = text.match(/أحسنت صنعاً! تم نطق وتكرار حرف \((.+?)\) بنجاح \((\d+) مرات\) بمخارج سليمة\.?/);
  if (letterRepeatMatch) {
    const [, letter, count] = letterRepeatMatch;
    return lang === 'th'
      ? `ทำได้ดีมาก! ออกเสียงและทำซ้ำพยัญชนะ (${letter}) สำเร็จ (${count} ครั้ง) ด้วยฐานเสียงที่ถูกต้อง`
      : `Well done! Successfully articulated and repeated letter (${letter}) (${count} times) accurately.`;
  }

  // Pattern: أحسنت صنعاً! تم نطق وتكرار المقطع (قُمْ) بنجاح (3 مرات).
  const syllableRepeatMatch = text.match(/أحسنت صنعاً! تم نطق وتكرار المقطع \((.+?)\) بنجاح \((\d+) مرات\)\.?/);
  if (syllableRepeatMatch) {
    const [, syl, count] = syllableRepeatMatch;
    return lang === 'th'
      ? `ทำได้ดีมาก! ออกเสียงและทำซ้ำพยางค์ (${syl}) สำเร็จ (${count} ครั้ง)`
      : `Well done! Successfully repeated syllable (${syl}) (${count} times).`;
  }

  // Pattern: أحسنت صنعاً! نطق صحيح ومتقن للمقطع (قُمْ).
  const syllableSingleMatch = text.match(/أحسنت صنعاً! نطق صحيح ومتقن للمقطع \((.+?)\)\.?/);
  if (syllableSingleMatch) {
    const syl = syllableSingleMatch[1];
    return lang === 'th'
      ? `ทำได้ดีมาก! ออกเสียงพยางค์ (${syl}) ถูกต้องและแม่นยำ`
      : `Well done! Accurate pronunciation of syllable (${syl}).`;
  }

  // Pattern: رائع جداً! تم التحقق من تكرار الكلمة (3 مرات متتالية) بنجاح عبر التحليل الصوتي لنبضات الطاقة...
  const energyRepeatMatch = text.match(/رائع جداً! تم التحقق من تكرار الكلمة \((\d+) مرات متتالية\) بنجاح/);
  if (energyRepeatMatch) {
    const count = energyRepeatMatch[1];
    return lang === 'th'
      ? `ยอดเยี่ยมมาก! ยืนยันการทำซ้ำคำศัพท์ (${count} ครั้งต่อเนื่อง) สำเร็จ ฐานเกิดเสียงถูกต้องชัดเจน`
      : `Awesome! Successfully verified word repetition (${count} consecutive times) with clear articulation.`;
  }

  // Pattern: رائع جداً! أكملت تكرار الكلمة بنجاح (3 مرات من 3 مطلوبة) بنطق واضح ومخارج سليمة.
  const wordCompleteMatch = text.match(/رائع جداً! أكملت تكرار الكلمة بنجاح \((\d+) مرات من (\d+) مطلوبة\)/);
  if (wordCompleteMatch) {
    const [, detected, required] = wordCompleteMatch;
    return lang === 'th'
      ? `ยอดเยี่ยมมาก! ทำซ้ำคำศัพท์สำเร็จ (${detected} ครั้ง จากที่กำหนด ${required} ครั้ง) ด้วยการออกเสียงที่ชัดเจน`
      : `Awesome! Successfully completed word repetitions (${detected} of ${required} required) with clear articulation.`;
  }

  // Pattern: أحسنت! كررت الكلمة 2 من 3 مرات بنطق جيد في المستوى السهل.
  const easyPartialMatch = text.match(/أحسنت! كررت الكلمة (\d+) من (\d+) مرات/);
  if (easyPartialMatch) {
    const [, detected, required] = easyPartialMatch;
    return lang === 'th'
      ? `เก่งมาก! ทำซ้ำคำศัพท์ ${detected} จาก ${required} ครั้ง ด้วยการออกเสียงที่ดีในระดับง่าย`
      : `Well done! Repeated the word ${detected} of ${required} times with good pronunciation in easy mode.`;
  }

  // Pattern: نطقك صحيح ولكنك كررت الكلمة... من أصل...
  const partialRepNotice = text.match(/نطقك صحيح ولكنك كررت الكلمة (\d+).*من أصل (\d+) مرات مطلوبة/);
  if (partialRepNotice) {
    const [, detected, required] = partialRepNotice;
    return lang === 'th'
      ? `ออกเสียงถูกต้อง แต่ทำซ้ำเพียง ${detected} จาก ${required} ครั้งที่กำหนด กรุณาทำให้ครบตามจำนวน`
      : `Correct pronunciation, but you only repeated ${detected} of ${required} required times. Please complete repetitions.`;
  }

  // Pattern: المطلوب تكرار الكلمة (3 مرات)...
  const requiredRepNotice = text.match(/المطلوب تكرار الكلمة \((\d+) مرات\)/);
  if (requiredRepNotice) {
    const count = requiredRepNotice[1];
    return lang === 'th'
      ? `ต้องทำซ้ำคำศัพท์ (${count} ครั้ง) ตรวจไม่พบคำเป้าหมายชัดเจน โปรดลองใหม่อีกครั้ง`
      : `Required to repeat the word (${count} times). Target word not detected clearly, please retry.`;
  }

  // Pattern: سُمع بدلاً منه: س
  const heardInsteadMatch = text.match(/سُمع بدلاً منه:\s*(.+)/);
  if (heardInsteadMatch) {
    const char = heardInsteadMatch[1];
    return lang === 'th' ? `ได้ยินเป็นเสียง: ${char} แทน` : `Heard instead: ${char}`;
  }

  // Pattern: نطق قريب ومقبول في المستوى السهل (س ≈ ص)
  const phoneticCousinMatch = text.match(/نطق قريب ومقبول في المستوى السهل \((.+?)\s*≈\s*(.+?)\)/);
  if (phoneticCousinMatch) {
    const [, c1, c2] = phoneticCousinMatch;
    return lang === 'th'
      ? `การออกเสียงใกล้เคียงและยอมรับได้ในระดับง่าย (${c1} ≈ ${c2})`
      : `Close and acceptable articulation in easy mode (${c1} ≈ ${c2})`;
  }

  return text;
}

/**
 * Translate any evaluation feedback string (compound or single) into the active language.
 * Preserves Arabic in sheet "answers 1" while presenting crystal-clear native translations to the student.
 */
export function translateEvaluationFeedback(
  arabicFeedback: string | undefined | null,
  lang: SupportedLang,
  items?: TranslationItem[]
): string {
  if (!arabicFeedback || !arabicFeedback.trim()) return '';
  if (lang === 'ar') return arabicFeedback;

  const raw = arabicFeedback.trim();

  // If compound format separated by hyphen, en-dash, or em-dash (e.g. "نطق ممتاز ومتقن! - إتقان تام وتجويد فصيح...")
  if (/[-–—]/.test(raw)) {
    const parts = raw.split(/\s*[-–—]\s*/);
    if (parts.length > 1) {
      const translatedParts = parts.map((part) => resolveSingleEvaluationPhrase(part, lang, items));
      return translatedParts.join(' - ');
    }
  }

  return resolveSingleEvaluationPhrase(raw, lang, items);
}

// ==========================================
// Writing & AR Whiteboard Dynamic Helpers (Exercise 4)
// ==========================================

export function getWritingTopicTranslationId(topicName: string): string {
  return `writing_topic_${(topicName || '').trim()}`;
}

export function getWritingCategoryTranslationId(categoryName: string): string {
  return `writing_cat_${(categoryName || '').trim()}`;
}

export function getWritingLessonTranslationId(
  topicName: string,
  title: string,
  slotIndex?: number
): string {
  const tTopic = (topicName || 'خط النسخ').trim();
  const tTitle = (title || '').trim() || `slot_${slotIndex || 1}`;
  return `writing_lesson_${tTopic}_${tTitle}`;
}

const BUILTIN_WRITING_CATEGORY_MAP: Record<string, { th: string; en: string }> = {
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

export function getTranslatedWritingTopic(
  topicName: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (topicName || '').trim();
  if (!clean) return '';
  const id = getWritingTopicTranslationId(clean);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

export function getTranslatedWritingCategory(
  categoryName: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (categoryName || '').trim();
  if (!clean) return '';
  const id = getWritingCategoryTranslationId(clean);
  const found = items.find((i) => i.id === id);
  if (found) {
    if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
    if (lang === 'th' && found.th?.trim()) return found.th.trim();
    if (lang === 'en' && found.en?.trim()) return found.en.trim();
  }
  const builtin = BUILTIN_WRITING_CATEGORY_MAP[clean];
  if (builtin) {
    if (lang === 'th') return builtin.th;
    if (lang === 'en') return builtin.en;
  }
  return clean;
}

export function getTranslatedWritingLessonTitle(
  topicName: string,
  title: string,
  slotIndex: number | undefined,
  lang: SupportedLang,
  items: TranslationItem[] = [],
  fallbackEn?: string
): string {
  const clean = (title || '').trim();
  if (!clean) return '';
  const id = getWritingLessonTranslationId(topicName, clean, slotIndex);
  const found = items.find((i) => i.id === id);
  if (found) {
    if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
    if (lang === 'th' && found.th?.trim()) return found.th.trim();
    if (lang === 'en' && found.en?.trim()) return found.en.trim();
  }
  if (lang === 'en' && fallbackEn?.trim()) return fallbackEn.trim();
  return clean;
}

export function getTranslatedWritingDifficulty(
  difficulty: string | undefined,
  lang: SupportedLang,
  items: TranslationItem[] = DEFAULT_TRANSLATIONS
): string {
  const clean = (difficulty || 'سهل').trim();
  if (clean === 'متوسط' || clean.toLowerCase() === 'medium') {
    return getTranslatedString('writing_diff_medium', lang, items, 'متوسط') || 'متوسط';
  }
  if (clean === 'متقدم' || clean === 'صعب' || clean.toLowerCase() === 'advanced') {
    return getTranslatedString('writing_diff_hard', lang, items, 'متقدم') || 'متقدم';
  }
  return getTranslatedString('writing_diff_easy', lang, items, 'سهل') || 'سهل';
}

export function getLocalizedStepOrdinal(
  num: number,
  lang: SupportedLang,
  arabicOrdinalFn: (n: number) => string
): string {
  if (lang === 'th') return `ขั้นตอนที่ ${num}`;
  if (lang === 'en') return `Step ${num}`;
  return arabicOrdinalFn(num);
}

export function getLocalizedDrawingOrdinal(
  num: number,
  lang: SupportedLang,
  arabicDrawingOrdinalFn: (n: number) => string
): string {
  if (lang === 'th') return `${num}`;
  if (lang === 'en') return `#${num}`;
  return arabicDrawingOrdinalFn(num);
}

// ==========================================
// AR Catch & Connect Dynamic Helpers (Exercise 5 - صيد)
// ==========================================

export function getCatchSubjectTranslationId(subjectName: string): string {
  return `catch_subj_${(subjectName || '').trim()}`;
}

export function getCatchQuestionTranslationId(subjectName: string, exerciseNumber: number): string {
  return `catch_q_${(subjectName || '').trim()}_${exerciseNumber}`;
}

export function getTranslatedCatchSubject(
  subjectName: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (subjectName || '').trim();
  if (!clean) return '';
  const id = getCatchSubjectTranslationId(clean);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

export function getTranslatedCatchQuestionText(
  subjectName: string,
  exerciseNumber: number,
  fallbackPlainText: string,
  lang: SupportedLang,
  items: TranslationItem[] = []
): string {
  const clean = (fallbackPlainText || '').trim();
  if (!clean) return '';
  const id = getCatchQuestionTranslationId(subjectName, exerciseNumber);
  const found = items.find((i) => i.id === id);
  if (!found) return clean;
  if (lang === 'ar') return found.ar?.trim() ? found.ar.trim() : clean;
  if (lang === 'th') return found.th?.trim() ? found.th.trim() : clean;
  if (lang === 'en') return found.en?.trim() ? found.en.trim() : clean;
  return clean;
}

// ==========================================
// Live Broadcast Attendance (Live-teach) Dynamic Helpers
// ==========================================

export function getLiveBroadcastDynamicTranslationId(rawText: string): string {
  return `live_dyn_${(rawText || '').trim().replace(/\s+/g, ' ')}`;
}

const BUILTIN_LIVE_BROADCAST_PHRASES: Record<string, { th: string; en: string }> = {
  'حاضر': { th: 'มาเรียน', en: 'Present' },
  'غائب': { th: 'ขาดเรียน', en: 'Absent' },
  'ممتاز مع مرتبة الشرف': { th: 'ดีเยี่ยม (เกียรตินิยม)', en: 'Excellent with Honors' },
  'ممتاز': { th: 'ดีเยี่ยม', en: 'Excellent' },
  'جيد جداً': { th: 'ดีมาก', en: 'Very Good' },
  'جيد جدا': { th: 'ดีมาก', en: 'Very Good' },
  'جيد': { th: 'ดี', en: 'Good' },
  'مقبول': { th: 'พอใช้', en: 'Acceptable' },
  'يحتاج تحسين': { th: 'ควรปรับปรุง', en: 'Needs Improvement' },
  'يحتاج إلى تحسين': { th: 'ควรปรับปรุง', en: 'Needs Improvement' },
  'ضعيف': { th: 'ต้องพัฒนาเพิ่มเติม', en: 'Weak' },
  'مشارك متميز': { th: 'ผู้เรียนดีเด่น', en: 'Outstanding Participant' },
  'مشارك نشيط': { th: 'ผู้เรียนขยัน', en: 'Active Participant' },
  'مكتمل': { th: 'เสร็จสมบูรณ์', en: 'Completed' },
  'غير مكتمل': { th: 'ยังไม่เสร็จ', en: 'Incomplete' },
  'لم يشارك': { th: 'ไม่ได้เข้าร่วม', en: 'Did Not Participate' },
  'لا يوجد': { th: 'ไม่มีข้อมูล', en: 'None' },
  'لا توجد إجابات': { th: 'ยังไม่มีคำตอบ', en: 'No Answers' },
  'لا توجد إجابات مسجلة': { th: 'ยังไม่มีคำตอบที่บันทึกไว้', en: 'No Recorded Answers' },
  'غير متوفر': { th: 'ไม่ระบุ', en: 'N/A' },
  'تم الإرسال': { th: 'ส่งแล้ว', en: 'Sent' },
  'لم يُرسل': { th: 'ยังไม่ได้ส่ง', en: 'Not Sent' },
  'لم يرسل': { th: 'ยังไม่ได้ส่ง', en: 'Not Sent' },
  'تعذر الإرسال': { th: 'ส่งไม่สำเร็จ', en: 'Send Failed' },
  'متصل': { th: 'เชื่อมต่อแล้ว', en: 'Connected' },
  'غير مربوط': { th: 'ยังไม่เชื่อมต่อ', en: 'Not Linked' },
  'صحيح': { th: 'ถูกต้อง', en: 'Correct' },
  'صحيحة': { th: 'ถูกต้อง', en: 'Correct' },
  'خطأ': { th: 'ไม่ถูกต้อง', en: 'Incorrect' },
  'منجز': { th: 'เสร็จสิ้น', en: 'Done' },
};

function resolveSingleLiveBroadcastPhrase(
  rawText: string,
  lang: SupportedLang,
  items: TranslationItem[] = DEFAULT_TRANSLATIONS
): string {
  const clean = (rawText || '').trim();
  if (!clean || clean === '—' || clean === '-') return clean;

  const dynId = getLiveBroadcastDynamicTranslationId(clean);
  const matchedItem =
    items.find((i) => i.id === dynId) ||
    items.find((i) => i.category === 'liveBroadcast' && i.ar?.trim() === clean) ||
    items.find((i) => i.ar?.trim() === clean);

  if (matchedItem) {
    if (lang === 'ar') return matchedItem.ar?.trim() || clean;
    if (lang === 'th' && matchedItem.th?.trim()) return matchedItem.th.trim();
    if (lang === 'en' && matchedItem.en?.trim()) return matchedItem.en.trim();
  }

  if (lang === 'ar') return clean;

  const builtin = BUILTIN_LIVE_BROADCAST_PHRASES[clean];
  if (builtin) {
    return lang === 'th' ? builtin.th : builtin.en;
  }

  // Fallback to general evaluation feedback translator if exact phrase matches
  const evalTranslated = translateEvaluationFeedback(clean, lang, items);
  if (evalTranslated && evalTranslated !== clean) {
    return evalTranslated;
  }

  // Smart token translation for structured Live-teach summary text
  let out = clean;
  const wordRules: Array<[RegExp, string, string]> = [
    [/الأسئلة المباشرة/g, 'คำถามสด', 'Direct Questions'],
    [/أسئلة الفيديو/g, 'คำถามวิดีโอ', 'Video Questions'],
    [/تحدي الكويز/g, 'ควิซท้าทาย', 'Quiz Challenge'],
    [/الناتج النهائي/g, 'สรุปผลลัพธ์', 'Final Result'],
    [/التقييم النهائي/g, 'ผลประเมินรวม', 'Final Evaluation'],
    [/متوسط الدرجات/g, 'คะแนนเฉลี่ย', 'Average Score'],
    [/إجابات صحيحة/g, 'ตอบถูก', 'Correct Answers'],
    [/إجابة صحيحة/g, 'ตอบถูก', 'Correct Answer'],
    [/إجابات خاطئة/g, 'ตอบผิด', 'Wrong Answers'],
    [/إجابة خاطئة/g, 'ตอบผิด', 'Wrong Answer'],
    [/التمارين المحلولة/g, 'แบบฝึกหัดที่ทำ', 'Solved Exercises'],
    [/لم يشارك/g, 'ไม่ได้เข้าร่วม', 'Did Not Participate'],
    [/لا توجد إجابات/g, 'ยังไม่มีคำตอบ', 'No Answers'],
    [/لا يوجد/g, 'ไม่มีข้อมูล', 'None'],
    [/غير متوفر/g, 'ไม่ระบุ', 'N/A'],
    [/تم الإرسال/g, 'ส่งแล้ว', 'Sent'],
    [/لم يُرسل|لم يرسل/g, 'ยังไม่ได้ส่ง', 'Not Sent'],
    [/ممتاز/g, 'ดีเยี่ยม', 'Excellent'],
    [/جيد جداً|جيد جدا/g, 'ดีมาก', 'Very Good'],
    [/جيد/g, 'ดี', 'Good'],
    [/مقبول/g, 'พอใช้', 'Acceptable'],
    [/يحتاج تحسين|يحتاج إلى تحسين/g, 'ควรปรับปรุง', 'Needs Improvement'],
    [/ضعيف/g, 'ต้องพัฒนาเพิ่มเติม', 'Weak'],
    [/مكتمل/g, 'เสร็จสมบูรณ์', 'Completed'],
    [/حاضر/g, 'มาเรียน', 'Present'],
    [/غائب/g, 'ขาดเรียน', 'Absent'],
    [/صحيحة|صحيح/g, 'ถูกต้อง', 'Correct'],
    [/خاطئة|خطأ/g, 'ไม่ถูกต้อง', 'Incorrect'],
    [/أسئلة|سؤال/g, 'ข้อ', 'Questions'],
    [/تمارين|تمرين/g, 'แบบฝึกหัด', 'Exercises'],
    [/نقاط|نقطة/g, 'คะแนน', 'pts'],
    [/درجة/g, 'คะแนน', 'Score'],
    [/الكويز|كويز/g, 'ควิซ', 'Quiz'],
    [/(\d+)\s+من\s+(\d+)/g, '$1/$2', '$1/$2'],
  ];

  for (const [regex, thVal, enVal] of wordRules) {
    out = out.replace(regex, lang === 'th' ? thVal : enVal);
  }
  return out;
}

export function getLiveBroadcastPhraseTranslation(
  rawText: string | undefined | null,
  lang: SupportedLang,
  items: TranslationItem[] = DEFAULT_TRANSLATIONS
): string {
  const clean = String(rawText ?? '').trim();
  if (!clean) return '';

  // 1. Check whole-string match first
  const dynId = getLiveBroadcastDynamicTranslationId(clean);
  const directMatch =
    items.find((i) => i.id === dynId) ||
    items.find((i) => i.category === 'liveBroadcast' && i.ar?.trim() === clean) ||
    items.find((i) => i.ar?.trim() === clean);
  if (directMatch) {
    if (lang === 'ar') return directMatch.ar?.trim() || clean;
    if (lang === 'th' && directMatch.th?.trim()) return directMatch.th.trim();
    if (lang === 'en' && directMatch.en?.trim()) return directMatch.en.trim();
  }

  if (lang === 'ar') return clean;

  if (BUILTIN_LIVE_BROADCAST_PHRASES[clean]) {
    return lang === 'th'
      ? BUILTIN_LIVE_BROADCAST_PHRASES[clean].th
      : BUILTIN_LIVE_BROADCAST_PHRASES[clean].en;
  }

  // 2. Preserve multi-line details cleanly
  if (clean.includes('\n')) {
    return clean
      .split(/\r?\n/)
      .map((line) => getLiveBroadcastPhraseTranslation(line, lang, items))
      .join('\n');
  }

  // 3. Compound segments separated by bullets / pipes / em-dashes / dashes
  if (/\s+(?:•|\||—|–|-)\s+/.test(clean)) {
    const parts = clean.split(/(\s+(?:•|\||—|–|-)\s+)/);
    return parts
      .map((part, idx) =>
        idx % 2 === 1 ? part : resolveSingleLiveBroadcastPhrase(part, lang, items)
      )
      .join('');
  }

  return resolveSingleLiveBroadcastPhrase(clean, lang, items);
}

export function getTranslatedLiveProgramOrClassroomName(
  rawName: string | undefined | null,
  kind: 'program' | 'classroom',
  lang: SupportedLang,
  items: TranslationItem[] = DEFAULT_TRANSLATIONS,
  schedulePrograms?: Array<{ id?: string; name?: string; nameTh?: string; nameEn?: string }>,
  scheduleClassrooms?: Array<{ id?: string; name?: string; nameTh?: string; nameEn?: string }>,
  explicitId?: string
): string {
  const clean = String(rawName ?? '').trim();
  if (!clean) return '';

  // 1. Admin liveBroadcast item override first
  const dynId = getLiveBroadcastDynamicTranslationId(clean);
  const foundItem =
    items.find((i) => i.id === dynId) ||
    items.find((i) => i.category === 'liveBroadcast' && i.ar?.trim() === clean);
  if (foundItem) {
    if (lang === 'ar' && foundItem.ar?.trim()) return foundItem.ar.trim();
    if (lang === 'th' && foundItem.th?.trim()) return foundItem.th.trim();
    if (lang === 'en' && foundItem.en?.trim()) return foundItem.en.trim();
  }

  if (lang === 'ar') return clean;

  // 2. CourseSchedule program / classroom built-in localization
  const list = kind === 'program' ? schedulePrograms || [] : scheduleClassrooms || [];
  const cleanLower = clean.toLowerCase();
  const matched =
    (explicitId ? list.find((x) => String(x.id || '').trim() === explicitId.trim()) : undefined) ||
    list.find((x) => String(x.name || '').trim().toLowerCase() === cleanLower);
  if (matched) {
    if (lang === 'th' && matched.nameTh?.trim()) return matched.nameTh.trim();
    if (lang === 'en' && matched.nameEn?.trim()) return matched.nameEn.trim();
  }

  // 3. Fallback to general live phrase translator
  return getLiveBroadcastPhraseTranslation(clean, lang, items);
}

