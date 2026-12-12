import { resolveWebhookUrl } from './_aiUsage.js';
import {
  buildOpenGraphMetaFromPortalData,
  getSafeRequestOriginFromReq,
  injectOpenGraphTagsIntoHtml,
  PortalOgCachePayload,
  sanitizePortalOgPayload,
} from './_ogShared.js';

let vercelOgCache: PortalOgCachePayload | null = null;
let vercelHtmlShellCache: { html: string; at: number } | null = null;

async function fetchPortalOgPayload(): Promise<PortalOgCachePayload | null> {
  if (vercelOgCache && Date.now() - vercelOgCache.updatedAt < 60_000) {
    return vercelOgCache;
  }
  const webhookUrl = resolveWebhookUrl();
  if (!webhookUrl) return vercelOgCache;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3800);
  try {
    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8', Accept: 'application/json' },
      body: JSON.stringify({ action: 'get_portal_data' }),
      redirect: 'follow',
      signal: controller.signal,
    });
    if (resp.ok) {
      const json: any = await resp.json().catch(() => null);
      if (json?.portalData) {
        vercelOgCache = sanitizePortalOgPayload(json.portalData);
      }
    }
  } catch {
  } finally {
    clearTimeout(timer);
  }
  return vercelOgCache;
}

async function fetchIndexHtmlShell(origin: string): Promise<string> {
  if (vercelHtmlShellCache && Date.now() - vercelHtmlShellCache.at < 300_000) {
    return vercelHtmlShellCache.html;
  }
  if (origin) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      try {
        const resp = await fetch(`${origin}/index.html`, { signal: controller.signal });
        if (resp.ok) {
          const text = await resp.text();
          if (text.includes('</head>') && text.includes('id="root"')) {
            vercelHtmlShellCache = { html: text, at: Date.now() };
            return text;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {}
  }
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>فصيح | تعليم وتقييم النطق العربي</title>
    <meta name="description" content="المنصة التعليمية" />
    <meta property="og:title" content="فصيح | تعليم وتقييم النطق العربي" />
    <meta property="og:description" content="المنصة التعليمية" />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`;
}

export default async function handler(req: any, res: any) {
  try {
    const origin = getSafeRequestOriginFromReq(req);
    const [ogData, shellHtml] = await Promise.all([
      fetchPortalOgPayload(),
      fetchIndexHtmlShell(origin),
    ]);
    const ogMeta = buildOpenGraphMetaFromPortalData(req, ogData);
    const finalHtml = ogMeta ? injectOpenGraphTagsIntoHtml(shellHtml, ogMeta) : shellHtml;

    res.status(200);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    return res.send(finalHtml);
  } catch {
    res.status(500).setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send('Error rendering social preview');
  }
}
