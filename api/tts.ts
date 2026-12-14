import { GoogleGenAI } from '@google/genai';
import {
  extractGeminiHttpStatus,
  flushAiUsageBestEffort,
  isModelIn429Cooldown,
  recordAiCall,
  resolveRequestWebhookUrl,
} from './_aiUsage.js';

declare const process: any;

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
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = parseJsonBody(req);
    const { text, slow = false, apiKey: bodyApiKey } = body;

    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const effectiveApiKey =
      (req.headers['x-gemini-key'] as string) ||
      bodyApiKey ||
      process.env.GEMINI_API_KEY;

    if (!effectiveApiKey) {
      return res.status(400).json({
        success: false,
        error: 'مفتاح Gemini API غير متوفر في الخادم.',
      });
    }

    const ttsModel = 'gemini-3.8-flash-lite-tts';
    if (isModelIn429Cooldown(ttsModel)) {
      return res.status(429).json({
        success: false,
        error: 'تم استنفاد حصة النطق الذكي مؤقتاً، يتم استخدام البث البديل.',
      });
    }

    const ai = new GoogleGenAI({
      apiKey: effectiveApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const speedInstruction = slow
      ? 'انطق ببطء شديد وبوضوح فائق لكل حركة وسكون ومد لتعليم المبتدئين.'
      : 'انطق باللغة العربية الفصحى الواضحة مع إبراز مخارج الحروف والتشكيل.';

    const response = await ai.models.generateContent({
      model: ttsModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${speedInstruction} النص: "${text}"`,
              speechMetadata: {
                style: 'Clear, articulate classical Arabic teacher',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    const usage: any = (response as any)?.usageMetadata || {};

    if (!base64Audio) {
      recordAiCall({
        model: ttsModel,
        feature: 'tts',
        ok: false,
        statusCode: 500,
        errorMessage: 'لم يتم توليد الصوت',
      });
      await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
      return res.status(500).json({ error: 'لم يتم توليد الصوت' });
    }

    recordAiCall({
      model: ttsModel,
      feature: 'tts',
      ok: true,
      statusCode: 200,
      promptTokens: Number(usage.promptTokenCount) || 0,
      candidatesTokens: Number(usage.candidatesTokenCount) || 0,
      totalTokens: Number(usage.totalTokenCount) || 0,
    });
    await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));

    return res.status(200).json({
      success: true,
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (err: any) {
    console.error('Error in Vercel /api/tts:', err);
    const statusCode = extractGeminiHttpStatus(err) || 500;
    recordAiCall({
      model: 'gemini-3.8-flash-lite-tts',
      feature: 'tts',
      ok: false,
      statusCode,
      errorMessage: err?.message || 'خطأ',
    });
    await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));
    return res.status(statusCode === 429 ? 429 : 500).json({
      success: false,
      error: 'تعذر توليد الصوت بالذكاء الاصطناعي: ' + (err?.message || 'خطأ'),
    });
  }
}
