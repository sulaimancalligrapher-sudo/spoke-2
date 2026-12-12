declare const process: any;

export interface PortalOgCachePayload {
  updatedAt: number;
  settings: {
    academyName: string;
    academyNameEn: string;
    academyNameTh: string;
    heroTitle: string;
    heroTitleEn: string;
    heroTitleTh: string;
    heroSubtitle: string;
    heroSubtitleEn: string;
    heroSubtitleTh: string;
    heroMediaUrl: string;
    logoUrl: string;
    accessShareImageUrl: string;
    registerShareImageUrl: string;
    uiTexts: Record<string, { ar?: string; en?: string; th?: string }>;
  };
  items: Array<{
    id: string;
    slug: string;
    title: string;
    titleEn: string;
    titleTh: string;
    subtitle: string;
    subtitleEn: string;
    subtitleTh: string;
    description: string;
    descriptionEn: string;
    descriptionTh: string;
    actionType: string;
    mediaUrl: string;
    thumbnailUrl: string;
    chatThumbnailUrl: string;
    galleryImages: string[];
  }>;
}

export interface ResolvedOpenGraphMeta {
  lang: 'ar' | 'en' | 'th';
  title: string;
  description: string;
  imageUrl: string;
  videoUrl?: string;
  videoType?: string;
  pageUrl: string;
}

export function cleanOgStr(v: any, maxLen = 350): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

export function cleanOgInputUrl(v: any): string {
  const s = cleanOgStr(v, 1024);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {}
  return '';
}

export function sanitizePortalOgPayload(raw: any): PortalOgCachePayload {
  const s = raw?.settings || {};
  const rawUi = s?.uiTexts && typeof s.uiTexts === 'object' ? s.uiTexts : {};
  const safeUiTexts: Record<string, { ar?: string; en?: string; th?: string }> = {};
  for (const key of ['unified_auth_title', 'unified_auth_subtitle']) {
    const entry = rawUi[key];
    if (entry && typeof entry === 'object') {
      safeUiTexts[key] = {
        ar: cleanOgStr(entry.ar, 250),
        en: cleanOgStr(entry.en, 250),
        th: cleanOgStr(entry.th, 250),
      };
    }
  }
  const rawItems = Array.isArray(raw?.items) ? raw.items : [];
  const safeItems = rawItems
    .filter(
      (it: any) =>
        it &&
        typeof it === 'object' &&
        (!it.section || it.section === 'programs') &&
        it.enabled !== false
    )
    .slice(0, 80)
    .map((it: any) => ({
      id: cleanOgStr(it.id, 120),
      slug: cleanOgStr(it.slug, 120),
      title: cleanOgStr(it.title, 200),
      titleEn: cleanOgStr(it.titleEn, 200),
      titleTh: cleanOgStr(it.titleTh, 200),
      subtitle: cleanOgStr(it.subtitle, 260),
      subtitleEn: cleanOgStr(it.subtitleEn, 260),
      subtitleTh: cleanOgStr(it.subtitleTh, 260),
      description: cleanOgStr(it.description, 320),
      descriptionEn: cleanOgStr(it.descriptionEn, 320),
      descriptionTh: cleanOgStr(it.descriptionTh, 320),
      actionType: cleanOgStr(it.actionType, 40),
      mediaUrl: cleanOgInputUrl(it.mediaUrl),
      thumbnailUrl: cleanOgInputUrl(it.thumbnailUrl),
      chatThumbnailUrl: cleanOgInputUrl(it.chatThumbnailUrl),
      galleryImages: Array.isArray(it.galleryImages)
        ? it.galleryImages
            .slice(0, 10)
            .map((g: any) => cleanOgInputUrl(g))
            .filter(Boolean)
        : [],
    }))
    .filter((it: any) => it.id || it.slug);

  return {
    updatedAt: Date.now(),
    settings: {
      academyName: cleanOgStr(s.academyName, 160),
      academyNameEn: cleanOgStr(s.academyNameEn, 160),
      academyNameTh: cleanOgStr(s.academyNameTh, 160),
      heroTitle: cleanOgStr(s.heroTitle, 200),
      heroTitleEn: cleanOgStr(s.heroTitleEn, 200),
      heroTitleTh: cleanOgStr(s.heroTitleTh, 200),
      heroSubtitle: cleanOgStr(s.heroSubtitle, 320),
      heroSubtitleEn: cleanOgStr(s.heroSubtitleEn, 320),
      heroSubtitleTh: cleanOgStr(s.heroSubtitleTh, 320),
      heroMediaUrl: cleanOgInputUrl(s.heroMediaUrl),
      logoUrl: cleanOgInputUrl(s.logoUrl),
      accessShareImageUrl: cleanOgInputUrl(s.accessShareImageUrl),
      registerShareImageUrl: cleanOgInputUrl(s.registerShareImageUrl),
      uiTexts: safeUiTexts,
    },
    items: safeItems,
  };
}

export function escapeHtmlAttr(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getSafeRequestOriginFromReq(req: any): string {
  const protoHeader = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = protoHeader === 'http' ? 'http' : 'https';
  const rawHost = String(
    req?.headers?.['x-forwarded-host'] ||
      (typeof req?.get === 'function' ? req.get('host') : req?.headers?.host) ||
      ''
  )
    .split(',')[0]
    .trim();
  if (rawHost && /^[a-zA-Z0-9.\-:]+$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  const appUrl = String(process?.env?.APP_URL || '').trim();
  try {
    if (appUrl) return new URL(appUrl).origin;
  } catch {}
  return '';
}

function extractDriveFileId(rawUrl: string): string {
  const m =
    rawUrl.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    rawUrl.match(/\/d\/([a-zA-Z0-9_-]{10,})/) ||
    rawUrl.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  return m?.[1] || '';
}

function extractYouTubeVideoId(rawUrl: string): string {
  const m = rawUrl.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{6,})/
  );
  return m?.[1] || '';
}

function isLikelyVideoUrl(rawUrl: string): boolean {
  const lower = rawUrl.toLowerCase();
  return (
    /\.(mp4|webm|mov|m4v)(\?|$)/i.test(lower) ||
    lower.includes('/video/upload/') ||
    lower.includes('youtube.com/') ||
    lower.includes('youtu.be/') ||
    lower.includes('vimeo.com/')
  );
}

export function resolveCrawlerOgImageUrl(rawImg: string, origin: string): string {
  const clean = cleanOgInputUrl(rawImg);
  if (!clean) return '';
  if (clean.startsWith('/') && !clean.startsWith('//')) {
    return origin ? `${origin}${clean}` : clean;
  }
  const ytId = extractYouTubeVideoId(clean);
  if (ytId) {
    return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  }
  if (clean.includes('res.cloudinary.com') && clean.includes('/video/upload/')) {
    return clean.replace(/\.(mp4|webm|mov|m4v)(\?.*)?$/i, '.jpg');
  }
  const driveId = extractDriveFileId(clean);
  if (
    (clean.includes('drive.google.com') || clean.includes('googleusercontent.com')) &&
    driveId
  ) {
    const pathPart = `/api/media/thumb/${encodeURIComponent(driveId)}.jpg`;
    return origin ? `${origin}${pathPart}` : pathPart;
  }
  return clean;
}

function resolveCrawlerOgVideo(
  rawMedia: string,
  actionType: string,
  origin: string
): { videoUrl: string; videoType: string } | null {
  const clean = cleanOgInputUrl(rawMedia);
  if (!clean) return null;

  const ytId = extractYouTubeVideoId(clean);
  if (ytId) {
    return {
      videoUrl: `https://www.youtube.com/embed/${ytId}`,
      videoType: 'text/html',
    };
  }

  const driveId = extractDriveFileId(clean);
  if (
    driveId &&
    (actionType === 'video' || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(clean)) &&
    (clean.includes('drive.google.com') || clean.includes('googleusercontent.com'))
  ) {
    const pathPart = `/api/proxy-video?id=${encodeURIComponent(driveId)}`;
    return {
      videoUrl: origin ? `${origin}${pathPart}` : pathPart,
      videoType: 'video/mp4',
    };
  }

  if (actionType === 'video' || isLikelyVideoUrl(clean)) {
    const isWebm = /\.webm(\?|$)/i.test(clean);
    return {
      videoUrl: clean.startsWith('/') && origin ? `${origin}${clean}` : clean,
      videoType: isWebm ? 'video/webm' : 'video/mp4',
    };
  }

  return null;
}

export function pickLocalizedOgVal(
  obj: Record<string, any> | undefined,
  field: string,
  lang: 'ar' | 'en' | 'th',
  fallback = ''
): string {
  if (!obj) return fallback;
  if (lang === 'en') {
    const en = cleanOgStr(obj[`${field}En`], 320);
    if (en) return en;
  }
  if (lang === 'th') {
    const th = cleanOgStr(obj[`${field}Th`], 320);
    if (th) return th;
    const en = cleanOgStr(obj[`${field}En`], 320);
    if (en) return en;
  }
  return cleanOgStr(obj[field], 320) || fallback;
}

export function detectOgRequestLangFromReq(req: any): 'ar' | 'en' | 'th' {
  const qLang = String(req?.query?.lang || '').trim().toLowerCase();
  if (qLang === 'ar' || qLang === 'en' || qLang === 'th') return qLang;
  const acceptLang = String(req?.headers?.['accept-language'] || '').toLowerCase();
  if (acceptLang.startsWith('th') || /\bth[-,]/.test(acceptLang)) return 'th';
  if (acceptLang.startsWith('en') || /\ben[-,]/.test(acceptLang)) return 'en';
  return 'ar';
}

export function buildOpenGraphMetaFromPortalData(
  req: any,
  ogData: PortalOgCachePayload | null
): ResolvedOpenGraphMeta | null {
  const shareParam = String(req?.query?.share || '').trim().toLowerCase();
  const programParam = String(req?.query?.program || '').trim();
  const portalParam = String(req?.query?.portal || '').trim().toLowerCase();

  const isAccess = shareParam === 'access' || portalParam === 'access';
  const isRegister = shareParam === 'register';
  const isProgram = Boolean(programParam);

  if (!isAccess && !isRegister && !isProgram) return null;

  const lang = detectOgRequestLangFromReq(req);
  const origin = getSafeRequestOriginFromReq(req);
  const settings = ogData?.settings;

  const defaultAcademy =
    lang === 'th'
      ? 'สถาบันสอนภาษาอาหรับ'
      : lang === 'en'
      ? 'Arabic Language Academy'
      : 'المنصة التعليمية';
  const academyName = pickLocalizedOgVal(settings, 'academyName', lang, defaultAcademy);

  let title = academyName;
  let description = pickLocalizedOgVal(settings, 'heroSubtitle', lang, academyName);
  let rawImage = settings?.heroMediaUrl || settings?.logoUrl || '';
  let resolvedVideo: { videoUrl: string; videoType: string } | null = null;

  if (isAccess) {
    const uiTitleObj = settings?.uiTexts?.unified_auth_title;
    const uiSubObj = settings?.uiTexts?.unified_auth_subtitle;
    const defaultAccessTitle =
      lang === 'th'
        ? 'เข้าสู่ระบบ / สมัครสมาชิกใหม่'
        : lang === 'en'
        ? 'Sign In or New Registration'
        : 'بوابة الدخول والتسجيل الموحد';
    const defaultAccessDesc =
      lang === 'th'
        ? 'เลือกสมัครสมาชิกใหม่หรือเข้าสู่ระบบด้วยรหัสสมาชิกของคุณ'
        : lang === 'en'
        ? 'Register as a new student or sign in with your subscriber ID'
        : 'اختر التسجيل كمشترك جديد أو تسجيل الدخول المباشر بحسابك';
    const mainTitle =
      cleanOgStr(uiTitleObj?.[lang] || uiTitleObj?.en || uiTitleObj?.ar, 200) ||
      defaultAccessTitle;
    title = academyName ? `${mainTitle} — ${academyName}` : mainTitle;
    description =
      cleanOgStr(uiSubObj?.[lang] || uiSubObj?.en || uiSubObj?.ar, 300) || defaultAccessDesc;
    rawImage =
      settings?.accessShareImageUrl || settings?.heroMediaUrl || settings?.logoUrl || '';
  } else if (isRegister) {
    const defaultRegTitle =
      lang === 'th'
        ? 'แบบฟอร์มสมัครเรียนและลงทะเบียน'
        : lang === 'en'
        ? 'Academy Registration Application'
        : 'استمارة التسجيل والالتحاق المباشر';
    const defaultRegDesc =
      lang === 'th'
        ? 'กรอกข้อมูลเพื่อรับรหัสสมาชิกและเข้าสู่หน้าทดลองเบื้องต้นได้ทันที'
        : lang === 'en'
        ? 'Complete your details for instant access and subscriber ID'
        : 'أكمل بياناتك للحصول على رقم التسجيل والدخول المباشر فوراً';
    title = academyName ? `${defaultRegTitle} — ${academyName}` : defaultRegTitle;
    description = defaultRegDesc;
    rawImage =
      settings?.registerShareImageUrl || settings?.heroMediaUrl || settings?.logoUrl || '';
  } else if (isProgram) {
    const targetLow = programParam.toLowerCase();
    const matched = (ogData?.items || []).find(
      (it) => it.slug.toLowerCase() === targetLow || it.id.toLowerCase() === targetLow
    );
    if (matched) {
      const progTitle = pickLocalizedOgVal(matched, 'title', lang, matched.title);
      const progDesc =
        pickLocalizedOgVal(matched, 'subtitle', lang) ||
        pickLocalizedOgVal(matched, 'description', lang) ||
        description;
      title = academyName ? `${progTitle} — ${academyName}` : progTitle;
      description = progDesc;

      const firstGalleryImage = (matched.galleryImages || []).find(
        (g) => g && !isLikelyVideoUrl(g)
      );
      const nonVideoMedia =
        matched.mediaUrl && !isLikelyVideoUrl(matched.mediaUrl) && matched.actionType !== 'video'
          ? matched.mediaUrl
          : '';
      rawImage =
        matched.chatThumbnailUrl ||
        matched.thumbnailUrl ||
        firstGalleryImage ||
        nonVideoMedia ||
        matched.mediaUrl ||
        settings?.heroMediaUrl ||
        settings?.logoUrl ||
        '';

      resolvedVideo = resolveCrawlerOgVideo(matched.mediaUrl, matched.actionType, origin);
    }
  }

  const imageUrl = resolveCrawlerOgImageUrl(rawImage, origin);
  const rawReqUrl = String(req?.originalUrl || req?.url || '/');
  const qIdx = rawReqUrl.indexOf('?');
  const normalizedPathAndQuery = rawReqUrl.startsWith('/api/og')
    ? `/${qIdx >= 0 ? rawReqUrl.slice(qIdx) : ''}`
    : rawReqUrl;
  const pageUrl = origin ? `${origin}${normalizedPathAndQuery}` : normalizedPathAndQuery;

  return {
    lang,
    title,
    description,
    imageUrl,
    videoUrl: resolvedVideo?.videoUrl,
    videoType: resolvedVideo?.videoType,
    pageUrl,
  };
}

export function injectOpenGraphTagsIntoHtml(
  baseHtml: string,
  meta: ResolvedOpenGraphMeta
): string {
  const dir = meta.lang === 'ar' ? 'rtl' : 'ltr';
  const locale = meta.lang === 'th' ? 'th_TH' : meta.lang === 'en' ? 'en_US' : 'ar_AR';
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeImg = escapeHtmlAttr(meta.imageUrl);
  const safeUrl = escapeHtmlAttr(meta.pageUrl);
  const safeVideo = meta.videoUrl ? escapeHtmlAttr(meta.videoUrl) : '';
  const safeVideoType = meta.videoType ? escapeHtmlAttr(meta.videoType) : '';

  let html = baseHtml
    .replace(/<html\b[^>]*>/i, `<html lang="${meta.lang}" dir="${dir}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[^>]*>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"[^>]*>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[^>]*>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    );

  const extraTags: string = [
    `<meta property="og:locale" content="${locale}" />`,
    safeUrl ? `<meta property="og:url" content="${safeUrl}" />` : '',
    safeImg ? `<meta property="og:image" content="${safeImg}" />` : '',
    safeImg ? `<meta property="og:image:secure_url" content="${safeImg}" />` : '',
    safeImg && (/\/api\/media\/thumb\//i.test(safeImg) || /\.jpe?g(\?|$)/i.test(safeImg))
      ? `<meta property="og:image:type" content="image/jpeg" />`
      : '',
    safeImg ? `<meta property="og:image:width" content="1200" />` : '',
    safeImg ? `<meta property="og:image:height" content="630" />` : '',
    safeImg ? `<meta property="og:image:alt" content="${safeTitle}" />` : '',
    safeImg ? `<meta name="twitter:image" content="${safeImg}" />` : '',
    safeVideo ? `<meta property="og:video" content="${safeVideo}" />` : '',
    safeVideo ? `<meta property="og:video:url" content="${safeVideo}" />` : '',
    safeVideo ? `<meta property="og:video:secure_url" content="${safeVideo}" />` : '',
    safeVideo && safeVideoType
      ? `<meta property="og:video:type" content="${safeVideoType}" />`
      : '',
    safeVideo ? `<meta property="og:video:width" content="1280" />` : '',
    safeVideo ? `<meta property="og:video:height" content="720" />` : '',
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  ]
    .filter(Boolean)
    .join('\n    ');

  return html.replace('</head>', `    ${extraTags}\n  </head>`);
}
