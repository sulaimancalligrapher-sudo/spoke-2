export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).send('Method not allowed');
  }

  try {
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
  } catch (err: any) {
    console.warn('Error in Vercel /api/archive/fetch-media:', err);
    return res.status(500).send(err?.message || 'Media proxy error');
  }
}
