import React, { useEffect } from 'react';
import { FileCheck2, Lock, ShieldCheck, X } from 'lucide-react';
import type { SupportedLang } from '../../utils/translations';
import type { StoreSettings } from '../../types';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
  lang: SupportedLang;
  context?: 'store' | 'portal' | 'both';
  storeSettings?: StoreSettings;
  brandName?: string;
}

const COPY: Record<
  SupportedLang,
  {
    title: string;
    subtitle: string;
    closeBtn: string;
    scopeBadge: string;
    sections: { heading: string; body: string }[];
    customNoteHeading: string;
  }
> = {
  ar: {
    title: 'سياسة الخصوصية وحماية البيانات الشخصية والشروط',
    subtitle: 'متوافقة مع قانون حماية البيانات الشخصية التايلاندي (PDPA) ومعايير حماية المستهلك',
    closeBtn: 'إغلاق',
    scopeBadge: 'تشمل المتجر الإلكتروني وبرامج التدريب معاً',
    customNoteHeading: 'ملاحظات إضافية من الإدارة:',
    sections: [
      {
        heading: '1. البيانات التي نجمعها والغرض منها',
        body: 'في المتجر الإلكتروني: نجمع الاسم، رقم الجوال، قنوات التواصل (LINE / تيليغرام / واتساب / فيسبوك)، المدينة وعنوان الشحن فقط لتجهيز الطلبات وتوصيلها والتواصل معك حول حالة الطلب أو خدمة ما بعد البيع.\nفي البرامج التدريبية: نجمع بيانات استمارة التسجيل، معلومات التواصل، والتدريبات والملفات الصوتية أو الخطية المرسلة من المشترك فقط لغرض القبول في البرامج، المتابعة التعليمية، وتقديم التصحيح والملاحظات.',
      },
      {
        heading: '2. سرية البيانات وعدم مشاركتها',
        body: 'تُحفظ بيانات المشتركين والعملاء في سجلات النظام المعتمدة ولا يتم بيعها أو مشاركتها أو تأجيرها لأي جهة خارجية لأغراض تسويقية أو إعلانية. تُستخدم أرقام الهواتف أو العناوين فقط مع شركة الشحن عند تسليم طلبك الفعلي.',
      },
      {
        heading: '3. حفظ العناوين وتفضيلات المتصفح',
        body: 'لتسهيل إعادة الطلب لاحقاً، قد يحفظ النظام عنوان التوصيل للمشترك الموثق في سجله السحابي، كما يحفظ بيانات آخر طلب للزائر محلياً على متصفحه مع إمكانية تعديلها أو مسحها في أي وقت بضغطة زر.',
      },
      {
        heading: '4. الاستبدال، التلف، وسياسة الخدمة',
        body: 'في حال وصول منتج تالف أو مختلف عن الطلب، نلتزم بالاستبدال أو التعويض العادل خلال 7 أيام من تاريخ الاستلام بعد التواصل مع الإدارة وإرسال صورة واضحة. المنتجات المخصصة حسب الطلب (التي تحتوي على كتابة اسم أو عبارة خاصة) غير قابلة للإرجاع إلا في حال وجود عيب مصنعي أو خطأ في التنفيذ.',
      },
      {
        heading: '5. حقوقك (الاطلاع، التصحيح، الحذف)',
        body: 'يحق لك في أي وقت طلب الاطلاع على بياناتك المسجلة لدينا أو تعديلها أو حذفها أو سحب موافقتك على التواصل عبر مراسلة الإدارة مباشرة عبر قنوات الدعم الرسمية في تيليغرام أو لاين (LINE).',
      },
    ],
  },
  th: {
    title: 'นโยบายความเป็นส่วนตัว การคุ้มครองข้อมูล (PDPA) และเงื่อนไขบริการ',
    subtitle: 'สอดคล้องกับ พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA) และมาตรฐาน สคบ. แห่งประเทศไทย',
    closeBtn: 'ปิดหน้าต่าง',
    scopeBadge: 'ครอบคลุมทั้งร้านค้าออนไลน์และหลักสูตรฝึกอบรม',
    customNoteHeading: 'ประกาศเพิ่มเติมจากผู้ดูแลระบบ:',
    sections: [
      {
        heading: '1. ข้อมูลที่จัดเก็บและวัตถุประสงค์การใช้งาน',
        body: 'สำหรับร้านค้าออนไลน์: เราจัดเก็บชื่อ เบอร์โทรศัพท์ ช่องทางติดต่อ (LINE / Telegram / WhatsApp / Facebook) เมืองและที่อยู่จัดส่ง เพื่อดำเนินการจัดเตรียมสินค้า จัดส่ง และประสานงานคำสั่งซื้อเท่านั้น\nสำหรับหลักสูตรฝึกอบรม: เราจัดเก็บข้อมูลใบสมัคร ช่องทางติดต่อ รวมถึงผลงานเขียนและไฟล์เสียงฝึกปฏิบัติ เพื่อใช้ในการพิจารณาสมัครเรียน ติดตามผลการเรียน และตรวจแก้คำตอบให้ผู้เรียนเท่านั้น',
      },
      {
        heading: '2. การรักษาความลับและการไม่เปิดเผยข้อมูล',
        body: 'ข้อมูลทั้งหมดถูกเก็บรักษาอย่างปลอดภัย ไม่มีการจำหน่าย แลกเปลี่ยน หรือส่งต่อให้บุคคลภายนอกเพื่อการตลาด ข้อมูลที่อยู่และเบอร์โทรจะใช้ร่วมกับผู้ให้บริการขนส่งเฉพาะเท่าที่จำเป็นสำหรับการจัดส่งพัสดุของคุณ',
      },
      {
        heading: '3. การบันทึกที่อยู่และข้อมูลอำนวยความสะดวก',
        body: 'เพื่อความสะดวกในการสั่งซื้อครั้งถัดไป ระบบอาจบันทึกที่อยู่จัดส่งของสมาชิกที่ยืนยันตัวตนแล้ว รวมถึงบันทึกข้อมูลผู้สั่งซื้อชั่วคราวบนเบราว์เซอร์ของคุณ ซึ่งคุณสามารถแก้ไขหรือลบออกได้ทุกเมื่อ',
      },
      {
        heading: '4. เงื่อนไขการเปลี่ยนคืนและสินค้าสั่งทำพิเศษ',
        body: 'หากสินค้าเสียหายระหว่างขนส่งหรือไม่ตรงตามคำสั่งซื้อ กรุณาติดต่อแอดมินพร้อมภาพถ่ายภายใน 7 วันหลังได้รับสินค้าเพื่อเปลี่ยนใหม่ สำหรับสินค้าสั่งทำพิเศษ (เช่น สลักชื่อหรือข้อความเฉพาะบุคคล) ขอสงวนสิทธิ์งดรับคืน ยกเว้นกรณีเกิดความผิดพลาดจากการผลิต',
      },
      {
        heading: '5. สิทธิของเจ้าของข้อมูล (PDPA)',
        body: 'คุณมีสิทธิขอดู แก้ไข หรือขอให้ลบข้อมูลส่วนบุคคลของคุณ รวมถึงถอนความยินยอมได้ตลอดเวลาโดยติดต่อทีมงานผ่านช่องทาง Telegram หรือ LINE อย่างเป็นทางการ',
      },
    ],
  },
  en: {
    title: 'Privacy Policy (PDPA) & Service Terms',
    subtitle: 'Compliant with Thailand Personal Data Protection Act (PDPA) & consumer protection standards',
    closeBtn: 'Close',
    scopeBadge: 'Covers both the Online Store & Training Programs',
    customNoteHeading: 'Additional Notice from Administration:',
    sections: [
      {
        heading: '1. Information We Collect & Purpose',
        body: 'Online Store: We collect your name, phone number, contact channels (LINE / Telegram / WhatsApp / Facebook), delivery city, and shipping address strictly to process, ship, and support your orders.\nTraining Programs: We collect enrollment application details, contact handles, and submitted writing/audio practice solely for program admission, instructor feedback, and study progress.',
      },
      {
        heading: '2. Data Confidentiality & Third Parties',
        body: 'Your personal records are never sold, rented, or shared with outside marketers. Delivery address and phone details are used only as required to coordinate parcel delivery with couriers.',
      },
      {
        heading: '3. Saved Address & Browser Convenience',
        body: 'For faster repeat checkout, verified subscribers can reuse their saved delivery address while guest details are stored locally in your own browser and can be edited or cleared at any time.',
      },
      {
        heading: '4. Replacements & Custom Personalization Terms',
        body: 'If an item arrives damaged or incorrect, contact support with clear photos within 7 days of delivery for a fair replacement. Custom-personalized items (with requested names or custom text) are final sale unless defective or crafted inaccurately.',
      },
      {
        heading: '5. Your Data Rights',
        body: 'You may request access, correction, or deletion of your personal data at any time by contacting administration via our official Telegram or LINE support channels.',
      },
    ],
  },
};

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  open,
  onClose,
  lang,
  storeSettings,
  brandName,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isRtl = lang === 'ar';
  const c = COPY[lang] || COPY.ar;
  const customNote =
    lang === 'th'
      ? (storeSettings?.privacy_policy_text_th || storeSettings?.privacy_policy_text || '').trim()
      : lang === 'en'
      ? (storeSettings?.privacy_policy_text_en || storeSettings?.privacy_policy_text || '').trim()
      : (storeSettings?.privacy_policy_text || '').trim();

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base font-extrabold leading-snug">{c.title}</h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {brandName ? `${brandName} · ` : ''}
                {c.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.closeBtn}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-slate-700 leading-relaxed">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            <Lock className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{c.scopeBadge}</span>
          </div>

          {c.sections.map((sec, idx) => (
            <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{sec.heading}</span>
              </h4>
              <p className="text-xs text-slate-600 whitespace-pre-line">{sec.body}</p>
            </div>
          ))}

          {customNote && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-1">
              <h4 className="text-xs font-extrabold text-amber-950">{c.customNoteHeading}</h4>
              <p className="text-xs text-amber-900 whitespace-pre-line">{customNote}</p>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
          >
            {c.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
