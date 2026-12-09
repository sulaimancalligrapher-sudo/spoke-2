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
    return res.status(405).json({ success: false, configured: false, files: [], error: 'Method not allowed' });
  }

  try {
    const body = parseJsonBody(req);
    const requestedCloud = String(body.cloudName || '').trim();
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || requestedCloud).trim();
    const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(200).json({
        success: false,
        configured: false,
        files: [],
        error:
          'مفاتيح Admin API لـ Cloudinary (CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET) غير مضافة في إعدادات Vercel Environment Variables.',
      });
    }

    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
      return res.status(400).json({
        success: false,
        configured: false,
        files: [],
        error: 'اسم سحابة Cloudinary غير صالح.',
      });
    }

    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
    const types: Array<'video' | 'image' | 'raw'> = ['video', 'image', 'raw'];
    const combined: any[] = [];

    for (const rType of types) {
      const apiUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
        cloudName
      )}/resources/${rType}?max_results=80`;
      const resp = await fetch(apiUrl, {
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
      });
      if (!resp.ok) continue;
      const data: any = await resp.json().catch(() => null);
      if (data && Array.isArray(data.resources)) {
        for (const item of data.resources) {
          const publicId = String(item.public_id || '').trim();
          const secureUrl = String(item.secure_url || item.url || '').trim();
          if (!publicId || !secureUrl) continue;
          const fmt = String(item.format || '').toLowerCase();
          combined.push({
            id: `cld-${rType}-${publicId}`,
            name: `${publicId}${fmt ? `.${fmt}` : ''}`,
            url: secureUrl,
            mimeType:
              rType === 'video'
                ? `video/${fmt || 'mp4'}`
                : rType === 'image'
                ? `image/${fmt || 'png'}`
                : fmt === 'pdf'
                ? 'application/pdf'
                : 'application/octet-stream',
            size: typeof item.bytes === 'number' ? item.bytes : undefined,
            createdAt: String(item.created_at || ''),
            source: 'cloudinary',
            mediaKind:
              rType === 'video'
                ? 'video'
                : rType === 'image'
                ? 'image'
                : fmt === 'pdf'
                ? 'pdf'
                : 'other',
            publicId,
            cloudinaryResourceType: rType,
          });
        }
      }
    }

    combined.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return res.status(200).json({
      success: true,
      configured: true,
      files: combined,
    });
  } catch (err: any) {
    console.warn('Error in Vercel /api/cloudinary/resources:', err);
    return res.status(500).json({
      success: false,
      configured: true,
      files: [],
      error: err?.message || 'تعذر جلب موارد Cloudinary.',
    });
  }
}
