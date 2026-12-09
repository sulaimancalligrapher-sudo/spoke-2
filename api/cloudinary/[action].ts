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

function getAction(req: any): string {
  const qAction = String(req.query?.action || '').trim().toLowerCase();
  if (qAction) return qAction;
  const rawUrl = String(req.url || '').split('?')[0];
  const parts = rawUrl.split('/').filter(Boolean);
  return String(parts[parts.length - 1] || '').trim().toLowerCase();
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

  const action = getAction(req);
  const body = parseJsonBody(req);

  const cloudName = (
    process.env.CLOUDINARY_CLOUD_NAME ||
    (action === 'resources' ? String(body.cloudName || '') : '')
  ).trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

  if (action === 'resources') {
    try {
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
      console.warn('Error in /api/cloudinary/resources:', err);
      return res.status(500).json({
        success: false,
        configured: true,
        files: [],
        error: err?.message || 'تعذر جلب موارد Cloudinary.',
      });
    }
  }

  if (action === 'delete') {
    try {
      const publicId = String(body.publicId || '').trim();
      const resourceTypeRaw = String(body.resourceType || 'video').trim();
      const resourceType: 'video' | 'image' | 'raw' =
        resourceTypeRaw === 'image' || resourceTypeRaw === 'raw' ? resourceTypeRaw : 'video';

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
      console.warn('Error in /api/cloudinary/delete:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'تعذر حذف الملف من Cloudinary.',
      });
    }
  }

  if (action === 'batch-delete') {
    try {
      const rawItems = Array.isArray(body.items) ? body.items : [];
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
      console.warn('Error in /api/cloudinary/batch-delete:', err);
      return res.status(500).json({
        success: false,
        configured: true,
        deletedCount: 0,
        error: err?.message || 'تعذر حذف الملفات من Cloudinary.',
      });
    }
  }

  return res.status(404).json({ success: false, error: 'Unknown cloudinary action' });
}
