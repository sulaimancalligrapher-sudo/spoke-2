export const maxDuration = 60;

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
    const fileId = String(req.query?.id || '').trim();
    if (!fileId || !/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
      return res.status(400).send('Invalid or missing Drive file ID');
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

    const driveEndpoints = [
      `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t&authuser=0`,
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
            const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);
            if (confirmMatch && confirmMatch[1]) {
              const confirmedUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
                fileId
              )}&export=download&confirm=${encodeURIComponent(confirmMatch[1])}${
                uuidMatch?.[1] ? `&uuid=${encodeURIComponent(uuidMatch[1])}` : ''
              }`;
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
  } catch (err: any) {
    console.warn('Error in Vercel /api/proxy-video:', err);
    if (!res.headersSent) {
      return res.status(500).send('Video proxy error: ' + (err?.message || 'Unknown error'));
    }
    if (!res.writableEnded) {
      res.end();
    }
    return;
  }
}
