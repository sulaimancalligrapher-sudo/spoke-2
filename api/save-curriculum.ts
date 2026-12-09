export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  return res.status(200).json({
    success: false,
    error:
      'الحفظ المباشر في ملفات المشروع متاح فقط في بيئة التطوير المحلية. يرجى استخدام زر "تحميل ملف arabicCurriculum.ts" ثم رفعه إلى GitHub.',
  });
}
