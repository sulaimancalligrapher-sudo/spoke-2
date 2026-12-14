import { GoogleGenAI, Type } from '@google/genai';
import {
  callGroqChatCompletion,
  extractGeminiHttpStatus,
  flushAiUsageBestEffort,
  isModelIn429Cooldown,
  recordAiCall,
  resolveRequestWebhookUrl,
} from './_aiUsage.js';

declare const process: any;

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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-key, x-sheets-webhook');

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
    const hasGroqKey = Boolean(String(process.env.GROQ_API_KEY || '').trim());

    // 1. Batch translation
    if (items && Array.isArray(items)) {
      const prompt = `You are an expert educational translator for an Arabic pronunciation platform named "فَصِيح" (Faseeh).
Translate the following list of Arabic UI strings into both Thai (ภาษาไทย) and English.
Make translations polite, concise, natural, and standard for modern education and language learning websites.
Return JSON with key "translations":
[
  { "id": "...", "th": "Thai translation", "en": "English translation" }
]
Input:
${JSON.stringify(items)}`;

      if (effectiveApiKey) {
        const modelsToTry = ['gemini-3.8-flash', 'gemini-flash-latest'];
        const aiInstance = new GoogleGenAI({
          apiKey: effectiveApiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });

        for (const modelName of modelsToTry) {
          if (isModelIn429Cooldown(modelName)) continue;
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

            const usage: any = (response as any)?.usageMetadata || {};
            recordAiCall({
              model: modelName,
              feature: 'translation',
              ok: true,
              statusCode: 200,
              promptTokens: Number(usage.promptTokenCount) || 0,
              candidatesTokens: Number(usage.candidatesTokenCount) || 0,
              totalTokens: Number(usage.totalTokenCount) || 0,
            });

            const parsed = JSON.parse(response.text || '{}');
            if (Array.isArray(parsed.translations) && parsed.translations.length > 0) {
              await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
              return res.status(200).json({ success: true, translations: parsed.translations });
            }
          } catch (geminiErr: any) {
            recordAiCall({
              model: modelName,
              feature: 'translation',
              ok: false,
              statusCode: extractGeminiHttpStatus(geminiErr) || 500,
              errorMessage: geminiErr?.message || String(geminiErr),
            });
            console.warn(
              `Gemini batch translation (${modelName}) failed:`,
              geminiErr?.message || geminiErr
            );
          }
        }
      }

      // Silent Groq Llama 3.3 backup for batch translation
      if (hasGroqKey) {
        const groqRes = await callGroqChatCompletion({
          feature: 'translation',
          responseJson: true,
          temperature: 0.2,
          maxTokens: 4096,
          messages: [
            {
              role: 'system',
              content:
                'You are an expert educational translator. Output strict valid JSON object {"translations":[{"id":"...","th":"...","en":"..."}]} without markdown fences.',
            },
            { role: 'user', content: prompt },
          ],
        });
        if (groqRes.ok && groqRes.text) {
          try {
            const parsed = JSON.parse(groqRes.text);
            if (Array.isArray(parsed?.translations) && parsed.translations.length > 0) {
              await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
              return res.status(200).json({ success: true, translations: parsed.translations });
            }
          } catch {}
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
      await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
      return res.status(200).json({ success: true, translations: fallbackList });
    }

    // 2. Single text translation
    if (text !== undefined && text !== null) {
      const cleanText = String(text).trim();
      if (!cleanText) {
        return res.status(200).json({ success: true, th: '', en: '' });
      }

      const prompt = `Translate this Arabic educational UI string into both Thai (ภาษาไทย) and English.
Text: "${cleanText}"
Return JSON: { "th": "...", "en": "..." }`;

      if (effectiveApiKey) {
        const modelsToTry = ['gemini-3.8-flash', 'gemini-flash-latest'];
        const aiInstance = new GoogleGenAI({
          apiKey: effectiveApiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });

        for (const modelName of modelsToTry) {
          if (isModelIn429Cooldown(modelName)) continue;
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

            const usage: any = (response as any)?.usageMetadata || {};
            recordAiCall({
              model: modelName,
              feature: 'translation',
              ok: true,
              statusCode: 200,
              promptTokens: Number(usage.promptTokenCount) || 0,
              candidatesTokens: Number(usage.candidatesTokenCount) || 0,
              totalTokens: Number(usage.totalTokenCount) || 0,
            });

            const parsed = JSON.parse(response.text || '{}');
            if (parsed && (parsed.th || parsed.en)) {
              await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
              return res
                .status(200)
                .json({ success: true, th: parsed.th || '', en: parsed.en || '' });
            }
          } catch (geminiErr: any) {
            recordAiCall({
              model: modelName,
              feature: 'translation',
              ok: false,
              statusCode: extractGeminiHttpStatus(geminiErr) || 500,
              errorMessage: geminiErr?.message || String(geminiErr),
            });
            console.warn(
              `Gemini single translation (${modelName}) failed:`,
              geminiErr?.message || geminiErr
            );
          }
        }
      }

      // Silent Groq Llama 3.3 backup for single translation
      if (hasGroqKey) {
        const groqRes = await callGroqChatCompletion({
          feature: 'translation',
          responseJson: true,
          temperature: 0.2,
          maxTokens: 512,
          messages: [
            {
              role: 'system',
              content: 'You are an expert educational translator. Output strict valid JSON object {"th":"...","en":"..."}.',
            },
            { role: 'user', content: prompt },
          ],
        });
        if (groqRes.ok && groqRes.text) {
          try {
            const parsed = JSON.parse(groqRes.text);
            if (parsed && (parsed.th || parsed.en)) {
              await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
              return res
                .status(200)
                .json({ success: true, th: parsed.th || '', en: parsed.en || '' });
            }
          } catch {}
        }
      }

      const fallback = await translateWithGoogleFallback(cleanText);
      await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
      return res
        .status(200)
        .json({ success: true, th: fallback.th || '', en: fallback.en || '' });
    }

    return res.status(400).json({ success: false, error: 'لم يتم توفير أي نص للترجمة.' });
  } catch (err: any) {
    console.error('Error in Vercel /api/translate:', err);
    await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
    return res.status(500).json({ success: false, error: err?.message || 'فشلت الترجمة' });
  }
}
