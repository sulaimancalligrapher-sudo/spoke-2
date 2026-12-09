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
    return res.status(405).json({ success: false, configured: false, deletedCount: 0, error: 'Method not allowed' });
  }

  try {
    const body = parseJsonBody(req);
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(400).json({
        success: false,
        configured: false,
        deletedCount: 0,
        error: 'مفاتيح Admin API لـ Cloudinary غير مضبوطة في الخادم.',
      });
    }
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
      return res.status(400).json({
        success: false,
        configured: true,
        deletedCount: 0,
        error: 'اسم سحابة Cloudinary غير صالح.',
      });
    }

    const grouped: Record<'video' | 'image' | 'raw', string[]> = { video: [], image: [], raw: [] };
    for (const item of rawItems) {
      const pid = String(item?.publicId || '').trim();
      const rt: 'video' | 'image' | 'raw' =
        item?.resourceType === 'image' ? 'image' : item?.resourceType === 'raw' ? 'raw' : 'video';
      if (pid && pid.length <= 300 && /^[a-zA-Z0-9_\-./]+$/.test(pid) && !grouped[rt].includes(pid)) {
        grouped[rt].push(pid);
      }
    }

    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
    let deletedCount = 0;

    for (const rType of ['video', 'image', 'raw'] as const) {
      const ids = grouped[rType];
      for (let i = 0; i < ids.length; i += 25) {
        const chunk = ids.slice(i, i + 25);
        const params = chunk.map((id) => `public_ids[]=${encodeURIComponent(id)}`).join('&');
        const deleteUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
          cloudName
        )}/resources/${rType}/upload?${params}`;
        const resp = await fetch(deleteUrl, {
          method: 'DELETE',
          headers: { Authorization: authHeader, Accept: 'application/json' },
        });
        if (resp.ok) {
          deletedCount += chunk.length;
        }
      }
    }

    return res.status(200).json({ success: true, configured: true, deletedCount });
  } catch (err: any) {
    console.warn('Error in Vercel /api/cloudinary/batch-delete:', err);
    return res.status(500).json({
      success: false,
      configured: true,
      deletedCount: 0,
      error: err?.message || 'تعذر حذف الملفات من Cloudinary.',
    });
  }
}
