function parseJsonBody(req: any): Record<string, any> {
  if (!req || req.body === undefined || req.body === null) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body || '{}');
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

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

  try {
    const body = parseJsonBody(req);
    const publicId = String(body.publicId || '').trim();
    const resourceTypeRaw = String(body.resourceType || 'video').trim();
    const resourceType: 'video' | 'image' | 'raw' =
      resourceTypeRaw === 'image' || resourceTypeRaw === 'raw' ? resourceTypeRaw : 'video';

    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(400).json({
        success: false,
        error: 'مفاتيح Admin API لـ Cloudinary غير مضبوطة في الخادم.',
      });
    }
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
      return res.status(400).json({ success: false, error: 'اسم سحابة Cloudinary غير صالح.' });
    }
    if (!publicId || publicId.length > 300 || !/^[a-zA-Z0-9_\-./]+$/.test(publicId)) {
      return res.status(400).json({ success: false, error: 'معرف الملف (publicId) غير صالح.' });
    }

    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
    const deleteUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      cloudName
    )}/resources/${resourceType}/upload?public_ids[]=${encodeURIComponent(publicId)}`;

    const resp = await fetch(deleteUrl, {
      method: 'DELETE',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });
    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      return res.status(resp.status).json({
        success: false,
        error: data?.error?.message || 'تعذر حذف الملف من Cloudinary.',
      });
    }

    return res.status(200).json({ success: true, result: data });
  } catch (err: any) {
    console.warn('Error in Vercel /api/cloudinary/delete:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'تعذر حذف الملف من Cloudinary.',
    });
  }
}
