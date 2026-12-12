export const maxDuration = 60;

function isDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    return true;
  }
  const m172 = host.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function getKind(req: any): string {
  const qKind = String(req.query?.kind || '').trim().toLowerCase();
  if (qKind) return qKind;
  const rawUrl = String(req.url || '').split('?')[0].toLowerCase();
  if (rawUrl.includes('proxy-audio') || rawUrl.endsWith('/audio')) return 'audio';
  if (rawUrl.includes('proxy-image') || rawUrl.endsWith('/image')) return 'image';
  if (rawUrl.includes('proxy-video') || rawUrl.endsWith('/video')) return 'video';
  if (rawUrl.includes('/thumb') || rawUrl.includes('media/thumb')) return 'thumb';
  if (rawUrl.includes('tts-stream')) return 'tts-stream';
  if (rawUrl.includes('fetch-media') || rawUrl.endsWith('/archive')) return 'archive';
  return '';
}

function getValidRangeHeader(req: any): string {
  const rawRange = typeof req.headers?.range === 'string' ? req.headers.range.trim() : '';
  return rawRange && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(rawRange) ? rawRange : '';
}

function buildUpstreamHeaders(validRange: string, accept = '*/*'): Record<string, string> {
  const h: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    Accept: accept,
  };
  if (validRange) h.Range = validRange;
  return h;
}

async function handleProxyAudio(req: any, res: any) {
  let fileId = String(req.query?.id || '').trim();
  const rawUrl = String(req.query?.url || '').trim();
  if (!fileId && !rawUrl) {
    return res.status(400).send('Missing file ID or url');
  }

  const validRange = getValidRangeHeader(req);

  if (!fileId && rawUrl) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).send('Invalid audio URL');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).send('Unsupported protocol');
    }
    if (isDisallowedHost(parsed.hostname)) {
      return res.status(403).send('Disallowed host');
    }

    const driveMatch =
      rawUrl.match(/\/file\/d\/([a-zA-Z0-9_-]{10,120})/) ||
      rawUrl.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/);

    if (driveMatch?.[1]) {
      fileId = driveMatch[1];
    } else {
      const directRes = await fetch(parsed.toString(), {
        headers: buildUpstreamHeaders(validRange),
        redirect: 'follow',
      });
      if (!directRes.ok && directRes.status !== 206) {
        return res.status(directRes.status).send('Could not retrieve remote audio');
      }
      const ct = (directRes.headers.get('content-type') || 'audio/mpeg').toLowerCase();
      if (ct.includes('text/html')) {
        return res.status(404).send('Target returned HTML instead of audio');
      }
      res.status(directRes.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', ct);
      res.setHeader('Accept-Ranges', directRes.headers.get('accept-ranges') || 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const cl = directRes.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const cr = directRes.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      if (req.method === 'HEAD') {
        try {
          await directRes.body?.cancel();
        } catch {}
        return res.end();
      }
      const buf = Buffer.from(await directRes.arrayBuffer());
      return res.send(buf);
    }
  }

  if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
    return res.status(400).send('Invalid file ID');
  }

  const driveEndpoints = [
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
      fileId
    )}&export=download&confirm=t&authuser=0`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(fileId)}`,
  ];

  let finalResponse: globalThis.Response | null = null;
  for (const endpoint of driveEndpoints) {
    try {
      const r = await fetch(endpoint, {
        headers: buildUpstreamHeaders(validRange),
        redirect: 'follow',
      });
      if (r.ok || r.status === 206) {
        const contentType = (r.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
          const html = await r.text();
          const confirmMatch = html.match(/confirm=([0-9A-Za-z_-]+)/);
          if (confirmMatch?.[1]) {
            const confirmedUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(
              fileId
            )}&confirm=${encodeURIComponent(confirmMatch[1])}`;
            const rConfirm = await fetch(confirmedUrl, {
              headers: buildUpstreamHeaders(validRange),
              redirect: 'follow',
            });
            if (
              (rConfirm.ok || rConfirm.status === 206) &&
              !(rConfirm.headers.get('content-type') || '').toLowerCase().includes('text/html')
            ) {
              finalResponse = rConfirm;
              break;
            }
          }
        } else {
          finalResponse = r;
          break;
        }
      }
    } catch (e) {
      console.warn('Drive audio proxy try failed:', e);
    }
  }

  if (!finalResponse || (!finalResponse.ok && finalResponse.status !== 206)) {
    return res
      .status(404)
      .send('Could not retrieve audio from Google Drive. Ensure file is shared as Public ("Anyone with the link").');
  }

  const contentType = finalResponse.headers.get('content-type') || 'audio/mpeg';
  res.status(finalResponse.status === 206 ? 206 : 200);
  res.setHeader('Content-Type', contentType.includes('html') ? 'audio/mpeg' : contentType);
  res.setHeader('Accept-Ranges', finalResponse.headers.get('accept-ranges') || 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  const contentLength = finalResponse.headers.get('content-length');
  if (contentLength) res.setHeader('Content-Length', contentLength);
  const contentRange = finalResponse.headers.get('content-range');
  if (contentRange) res.setHeader('Content-Range', contentRange);

  if (req.method === 'HEAD') {
    try {
      await finalResponse.body?.cancel();
    } catch {}
    return res.end();
  }

  const buffer = Buffer.from(await finalResponse.arrayBuffer());
  return res.send(buffer);
}

async function handleProxyImage(req: any, res: any) {
  const rawUrl = String(req.query?.url || '').trim();
  const fileIdParam = String(req.query?.id || '').trim();
  const preferOriginal = req.query?.original === '1' || req.query?.original === 'true';

  const candidates: string[] = [];
  if (fileIdParam) {
    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileIdParam)) {
      return res.status(400).send('Invalid file ID');
    }
    const enc = encodeURIComponent(fileIdParam);
    if (preferOriginal) {
      candidates.push(
        `https://drive.usercontent.google.com/download?id=${enc}&export=download&authuser=0`,
        `https://drive.google.com/uc?export=view&id=${enc}`,
        `https://lh3.googleusercontent.com/d/${enc}`
      );
    } else {
      candidates.push(
        `https://lh3.googleusercontent.com/d/${enc}`,
        `https://drive.usercontent.google.com/download?id=${enc}&export=download&authuser=0`
      );
    }
  } else if (rawUrl) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).send('Invalid image URL');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).send('Unsupported protocol');
    }
    if (isDisallowedHost(parsed.hostname)) {
      return res.status(403).send('Disallowed host');
    }
    candidates.push(parsed.toString());
  } else {
    return res.status(400).send('Missing url or id parameter');
  }

  let lastStatus = 404;
  for (const targetUrl of candidates) {
    try {
      const response = await fetch(targetUrl, {
        headers: buildUpstreamHeaders('', 'image/gif,image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8'),
        redirect: 'follow',
      });
      lastStatus = response.status;
      if (!response.ok) continue;

      const contentType = response.headers.get('content-type') || 'image/png';
      if (contentType.toLowerCase().includes('text/html') || contentType.toLowerCase().includes('application/json')) {
        continue;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length === 0) continue;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.status(200).send(buffer);
    } catch {}
  }

  return res.status(lastStatus >= 400 ? lastStatus : 404).send('Could not fetch image');
}

async function handleProxyThumb(req: any, res: any) {
  let fileIdParam = String(req.query?.id || '').trim();
  if (!fileIdParam) {
    const rawPath = String(req.url || '').split('?')[0];
    const thumbMatch = rawPath.match(/\/thumb\/([^/?#]+)/i);
    if (thumbMatch?.[1]) fileIdParam = decodeURIComponent(thumbMatch[1]);
  }
  fileIdParam = fileIdParam.replace(/\.(jpe?g|png|webp|gif)$/i, '').trim();

  if (!fileIdParam || !/^[a-zA-Z0-9_-]{10,120}$/.test(fileIdParam)) {
    return res.status(400).send('Invalid file ID');
  }

  const enc = encodeURIComponent(fileIdParam);
  const candidates = [
    `https://lh3.googleusercontent.com/d/${enc}=w1200`,
    `https://drive.google.com/thumbnail?id=${enc}&sz=w1200`,
    `https://lh3.googleusercontent.com/d/${enc}`,
    `https://drive.usercontent.google.com/download?id=${enc}&export=download&authuser=0`,
  ];

  const MAX_CHAT_THUMB_BYTES = 4_000_000;
  let lastStatus = 404;

  for (const targetUrl of candidates) {
    try {
      const response = await fetch(targetUrl, {
        headers: buildUpstreamHeaders('', 'image/jpeg,image/png,image/webp,image/*;q=0.8'),
        redirect: 'follow',
      });
      lastStatus = response.status;
      if (!response.ok) continue;

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/')) continue;

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length === 0 || buffer.length >= MAX_CHAT_THUMB_BYTES) continue;

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', buffer.length.toString());
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      if (req.method === 'HEAD') {
        return res.status(200).end();
      }
      return res.status(200).send(buffer);
    } catch {}
  }

  return res.status(lastStatus >= 400 ? lastStatus : 404).send('Could not fetch lightweight thumbnail');
}

async function handleProxyVideo(req: any, res: any) {
  const fileId = String(req.query?.id || '').trim();
  if (!fileId || !/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
    return res.status(400).send('Invalid or missing Drive file ID');
  }

  const validRange = getValidRangeHeader(req);
  const driveEndpoints = [
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
      fileId
    )}&export=download&confirm=t&authuser=0`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(fileId)}`,
  ];

  let finalResponse: globalThis.Response | null = null;
  for (const endpoint of driveEndpoints) {
    try {
      const r = await fetch(endpoint, {
        headers: buildUpstreamHeaders(validRange),
        redirect: 'follow',
      });
      if (r.ok || r.status === 206) {
        const contentType = (r.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
          const html = await r.text();
          const confirmMatch = html.match(/confirm=([0-9A-Za-z_-]+)/);
          const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);
          if (confirmMatch?.[1]) {
            const confirmedUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
              fileId
            )}&export=download&confirm=${encodeURIComponent(confirmMatch[1])}${
              uuidMatch?.[1] ? `&uuid=${encodeURIComponent(uuidMatch[1])}` : ''
            }`;
            const rConfirm = await fetch(confirmedUrl, {
              headers: buildUpstreamHeaders(validRange),
              redirect: 'follow',
            });
            if (
              (rConfirm.ok || rConfirm.status === 206) &&
              !(rConfirm.headers.get('content-type') || '').toLowerCase().includes('text/html')
            ) {
              finalResponse = rConfirm;
              break;
            }
          }
        } else {
          finalResponse = r;
          break;
        }
      }
    } catch (e) {
      console.warn('Drive video proxy try failed:', e);
    }
  }

  if (!finalResponse || (!finalResponse.ok && finalResponse.status !== 206)) {
    return res
      .status(404)
      .send('Could not stream video from Google Drive. Ensure file sharing is enabled.');
  }

  const rawCt = (finalResponse.headers.get('content-type') || '').toLowerCase();
  const resolvedCt =
    !rawCt || rawCt.includes('application/octet-stream') || rawCt.includes('text/html')
      ? 'video/mp4'
      : rawCt;

  const status = finalResponse.status === 206 ? 206 : 200;
  res.status(status);
  res.setHeader('Content-Type', resolvedCt);
  res.setHeader('Accept-Ranges', finalResponse.headers.get('accept-ranges') || 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const contentLength = finalResponse.headers.get('content-length');
  if (contentLength) res.setHeader('Content-Length', contentLength);
  const contentRange = finalResponse.headers.get('content-range');
  if (contentRange) res.setHeader('Content-Range', contentRange);

  if (req.method === 'HEAD') {
    try {
      await finalResponse.body?.cancel();
    } catch {}
    return res.end();
  }

  if (!finalResponse.body) {
    const arrBuf = await finalResponse.arrayBuffer();
    return res.send(Buffer.from(arrBuf));
  }

  const reader = finalResponse.body.getReader();
  let aborted = false;
  res.on('close', () => {
    aborted = true;
    reader.cancel().catch(() => {});
  });

  while (!aborted) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      const canContinue = res.write(Buffer.from(value));
      if (!canContinue && !aborted) {
        await new Promise<void>((resolve) => {
          res.once('drain', resolve);
          res.once('close', resolve);
        });
      }
    }
  }

  if (!res.writableEnded) {
    res.end();
  }
  return;
}

async function handleTtsStream(req: any, res: any) {
  const text = String(req.query?.text || '');
  if (!text.trim()) {
    return res.status(400).send('Missing text parameter');
  }

  const cleanText = text.replace(/↔/g, ' ثم ').replace(/[-_]/g, ' ').trim();
  const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=${encodeURIComponent(
    cleanText
  )}`;

  const response = await fetch(ttsUrl, {
    headers: buildUpstreamHeaders('', 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8'),
  });

  if (!response.ok) {
    return res.status(response.status).send('Failed to fetch TTS audio');
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', buffer.length.toString());
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
  return res.end(buffer);
}

async function handleArchiveFetchMedia(req: any, res: any) {
  const rawUrl = String(req.query?.url || '').trim();
  if (!rawUrl || rawUrl.length > 2048) {
    return res.status(400).send('Invalid media url');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return res.status(400).send('Malformed media url');
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return res.status(400).send('Unsupported protocol');
  }

  const host = parsedUrl.hostname.toLowerCase();
  const allowedHosts = [
    'res.cloudinary.com',
    'drive.google.com',
    'drive.usercontent.google.com',
    'docs.google.com',
    'lh3.googleusercontent.com',
  ];
  const isAllowed = allowedHosts.some((h) => host === h || host.endsWith('.' + h));
  if (!isAllowed) {
    return res.status(403).send('Host not allowlisted');
  }

  const driveIdMatch =
    rawUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/) ||
    rawUrl.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);

  const candidateUrls: string[] = [];
  if (driveIdMatch?.[1]) {
    const fid = driveIdMatch[1];
    candidateUrls.push(
      `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
        fid
      )}&export=download&confirm=t&authuser=0`,
      `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(fid)}`,
      `https://lh3.googleusercontent.com/d/${encodeURIComponent(fid)}=w1600`
    );
  } else {
    candidateUrls.push(rawUrl);
  }

  for (const candidate of candidateUrls) {
    try {
      const upstream = await fetch(candidate, {
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!upstream.ok) continue;
      const ct = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();

      if (ct.includes('text/html') && driveIdMatch?.[1]) {
        const html = await upstream.text();
        const confirmMatch =
          html.match(/name="confirm"\s+value="([^"]+)"/) ||
          html.match(/confirm=([0-9A-Za-z_-]+)/);
        const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);
        if (confirmMatch?.[1]) {
          const fid = driveIdMatch[1];
          const confirmedUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
            fid
          )}&export=download&confirm=${encodeURIComponent(confirmMatch[1])}${
            uuidMatch?.[1] ? `&uuid=${encodeURIComponent(uuidMatch[1])}` : ''
          }&authuser=0`;
          const confirmedRes = await fetch(confirmedUrl, {
            redirect: 'follow',
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          if (
            confirmedRes.ok &&
            !(confirmedRes.headers.get('content-type') || '').toLowerCase().includes('text/html')
          ) {
            const buf = Buffer.from(await confirmedRes.arrayBuffer());
            res.setHeader(
              'Content-Type',
              confirmedRes.headers.get('content-type') || 'application/octet-stream'
            );
            res.setHeader('Cache-Control', 'no-store');
            return res.status(200).send(buf);
          }
        }
        continue;
      }

      if (ct.includes('text/html')) continue;
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength === 0) continue;
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(buf);
    } catch {
      // Try next candidate
    }
  }

  return res.status(404).send('Media could not be downloaded');
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Length, Content-Range, Accept-Ranges, Content-Type'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed');
  }

  try {
    const kind = getKind(req);
    if (kind === 'audio') return await handleProxyAudio(req, res);
    if (kind === 'image') return await handleProxyImage(req, res);
    if (kind === 'video') return await handleProxyVideo(req, res);
    if (kind === 'thumb') return await handleProxyThumb(req, res);
    if (kind === 'tts-stream') return await handleTtsStream(req, res);
    if (kind === 'archive') return await handleArchiveFetchMedia(req, res);
    return res.status(404).send('Unknown media proxy type');
  } catch (err: any) {
    console.warn('Error in Vercel /api/media:', err);
    if (!res.headersSent) {
      return res.status(500).send('Media proxy error: ' + (err?.message || 'Unknown error'));
    }
    if (!res.writableEnded) {
      res.end();
    }
    return;
  }
}
