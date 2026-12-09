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
    let fileId = String(req.query?.id || '').trim();
    const rawUrl = String(req.query?.url || '').trim();

    if (!fileId && !rawUrl) {
      return res.status(400).send('Missing file ID or url');
    }

    const rawRange = typeof req.headers?.range === 'string' ? req.headers.range.trim() : '';
    const validRange =
      rawRange && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/.test(rawRange) ? rawRange : '';

    const buildHeaders = (withRange: boolean): Record<string, string> => {
      const h: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: '*/*',
      };
      if (withRange && validRange) {
        h.Range = validRange;
      }
      return h;
    };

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
          headers: buildHeaders(true),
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
          headers: buildHeaders(true),
          redirect: 'follow',
        });

        if (r.ok || r.status === 206) {
          const contentType = (r.headers.get('content-type') || '').toLowerCase();
          if (contentType.includes('text/html')) {
            const html = await r.text();
            const confirmMatch = html.match(/confirm=([0-9A-Za-z_-]+)/);
            if (confirmMatch && confirmMatch[1]) {
              const confirmedUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(
                fileId
              )}&confirm=${encodeURIComponent(confirmMatch[1])}`;
              const rConfirm = await fetch(confirmedUrl, {
                headers: buildHeaders(true),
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
        console.warn('Drive proxy try failed:', e);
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

    const arrayBuffer = await finalResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return res.send(buffer);
  } catch (err: any) {
    console.warn('Error in Vercel /api/proxy-audio:', err);
    return res.status(500).send('Proxy error: ' + (err?.message || 'unknown'));
  }
}
