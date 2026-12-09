import { GoogleGenAI, Type } from '@google/genai';

export const maxDuration = 60;

async function translateWithGoogleFallback(text: string): Promise<{ th: string; en: string }> {
  const clean = (text || '').trim();
  if (!clean) return { th: '', en: '' };

  let th = '';
  let en = '';

  try {
    const [thRes, enRes] = await Promise.all([
      fetch(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=th&dt=t&q=${encodeURIComponent(
          clean
        )}`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } }
      ).catch(() => null),
      fetch(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t&q=${encodeURIComponent(
          clean
        )}`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } }
      ).catch(() => null),
    ]);

    if (thRes && thRes.ok) {
      const thJson: any = await thRes.json().catch(() => null);
      if (Array.isArray(thJson?.[0])) {
        th = thJson[0].map((p: any) => p[0] || '').join('').trim();
      }
    }

    if (enRes && enRes.ok) {
      const enJson: any = await enRes.json().catch(() => null);
      if (Array.isArray(enJson?.[0])) {
        en = enJson[0].map((p: any) => p[0] || '').join('').trim();
      }
    }
  } catch (e) {
    console.warn('Google Translate fallback notice:', e);
  }

  return { th, en };
}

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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const body = parseJsonBody(req);
    const { text, items, apiKey: bodyApiKey } = body;
    const effectiveApiKey =
      (req.headers['x-gemini-key'] as string) ||
      bodyApiKey ||
      process.env.GEMINI_API_KEY;

    // 1. Batch translation
    if (items && Array.isArray(items)) {
      if (effectiveApiKey) {
        const modelsToTry = ['gemini-3.8-flash', 'gemini-flash-latest'];
        const aiInstance = new GoogleGenAI({
          apiKey: effectiveApiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const prompt = `You are an expert educational translator for an Arabic pronunciation platform named "فَصِيح" (Faseeh).
Translate the following list of Arabic UI strings into both Thai (ภาษาไทย) and English.
Make translations polite, concise, natural, and standard for modern education and language learning websites.
Return JSON with key "translations":
[
  { "id": "...", "th": "Thai translation", "en": "English translation" }
]
Input:
${JSON.stringify(items)}`;

        for (const modelName of modelsToTry) {
          try {
            const response = await aiInstance.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    translations: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          th: { type: Type.STRING },
                          en: { type: Type.STRING },
                        },
                        required: ['id', 'th', 'en'],
                      },
                    },
                  },
                  required: ['translations'],
                },
              },
            });

            const parsed = JSON.parse(response.text || '{}');
            if (Array.isArray(parsed.translations) && parsed.translations.length > 0) {
              return res.status(200).json({ success: true, translations: parsed.translations });
            }
          } catch (geminiErr: any) {
            console.warn(
              `Gemini batch translation (${modelName}) failed:`,
              geminiErr?.message || geminiErr
            );
          }
        }
      }

      const fallbackList: { id: string; th: string; en: string }[] = [];
      for (const item of items) {
        const trans = await translateWithGoogleFallback(item.text || item.ar || '');
        fallbackList.push({
          id: item.id,
          th: trans.th,
          en: trans.en,
        });
      }
      return res.status(200).json({ success: true, translations: fallbackList });
    }

    // 2. Single text translation
    if (text !== undefined && text !== null) {
      const cleanText = String(text).trim();
      if (!cleanText) {
        return res.status(200).json({ success: true, th: '', en: '' });
      }

      if (effectiveApiKey) {
        const modelsToTry = ['gemini-3.8-flash', 'gemini-flash-latest'];
        const aiInstance = new GoogleGenAI({
          apiKey: effectiveApiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const prompt = `Translate this Arabic educational UI string into both Thai (ภาษาไทย) and English.
Text: "${cleanText}"
Return JSON: { "th": "...", "en": "..." }`;

        for (const modelName of modelsToTry) {
          try {
            const response = await aiInstance.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    th: { type: Type.STRING },
                    en: { type: Type.STRING },
                  },
                  required: ['th', 'en'],
                },
              },
            });

            const parsed = JSON.parse(response.text || '{}');
            if (parsed && (parsed.th || parsed.en)) {
              return res
                .status(200)
                .json({ success: true, th: parsed.th || '', en: parsed.en || '' });
            }
          } catch (geminiErr: any) {
            console.warn(
              `Gemini single translation (${modelName}) failed:`,
              geminiErr?.message || geminiErr
            );
          }
        }
      }

      const fallback = await translateWithGoogleFallback(cleanText);
      return res
        .status(200)
        .json({ success: true, th: fallback.th || '', en: fallback.en || '' });
    }

    return res.status(400).json({ success: false, error: 'لم يتم توفير أي نص للترجمة.' });
  } catch (err: any) {
    console.error('Error in Vercel /api/translate:', err);
    return res.status(500).json({ success: false, error: err?.message || 'فشلت الترجمة' });
  }
}
