import { GoogleGenAI } from '@google/genai';
import {
  extractGeminiHttpStatus,
  flushAiUsageBestEffort,
  recordAiCall,
  resolveRequestWebhookUrl,
} from './_aiUsage.js';

declare const process: any;

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-key, x-sheets-webhook');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const effectiveKey =
    (req.headers['x-gemini-key'] as string) || process.env.GEMINI_API_KEY;
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();

  let groqStatus: 'active' | 'error' | 'unconfigured' = groqKey ? 'error' : 'unconfigured';
  let groqError = '';

  if (groqKey) {
    try {
      const gResp = await fetch('https://api.groq.com/openai/v1/models', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${groqKey}`,
        },
      });
      if (gResp.ok) {
        groqStatus = 'active';
      } else {
        const gData: any = await gResp.json().catch(() => null);
        groqStatus = 'error';
        groqError = gData?.error?.message || `HTTP ${gResp.status}`;
      }
    } catch (ge: any) {
      groqStatus = 'error';
      groqError = ge?.message || 'تعذر الوصول إلى Groq';
    }
  }

  if (!effectiveKey) {
    return res.status(200).json({
      configured: false,
      model: 'gemini-3.8-flash',
      message: 'مفتاح GEMINI_API_KEY غير موجود في إعدادات Vercel Environment Variables.',
      groqConfigured: Boolean(groqKey),
      groqModel: 'llama-3.3-70b-versatile / whisper-large-v3-turbo',
      groqStatus,
      groqError: groqError || undefined,
    });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: effectiveKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const testResp = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: 'قل كلمة واحدة: متصل',
    });

    const usage: any = (testResp as any)?.usageMetadata || {};
    recordAiCall({
      model: 'gemini-3.8-flash',
      feature: 'other',
      ok: true,
      statusCode: 200,
      promptTokens: Number(usage.promptTokenCount) || 0,
      candidatesTokens: Number(usage.candidatesTokenCount) || 0,
      totalTokens: Number(usage.totalTokenCount) || 0,
    });
    await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));

    return res.status(200).json({
      configured: true,
      model: 'gemini-3.8-flash',
      status: 'active',
      sample: testResp.text?.trim() || 'متصل',
      message: 'الذكاء الاصطناعي متصل وجاهز للتقييم!',
      groqConfigured: Boolean(groqKey),
      groqModel: 'llama-3.3-70b-versatile / whisper-large-v3-turbo',
      groqStatus,
      groqError: groqError || undefined,
    });
  } catch (err: any) {
    const statusCode = extractGeminiHttpStatus(err) || 500;
    recordAiCall({
      model: 'gemini-3.8-flash',
      feature: 'other',
      ok: false,
      statusCode,
      errorMessage: err?.message || 'خطأ أثناء الاتصال بالنموذج',
    });
    await flushAiUsageBestEffort(resolveRequestWebhookUrl(req));

    return res.status(200).json({
      configured: true,
      model: 'gemini-3.8-flash',
      status: 'error',
      error: err?.message || 'خطأ أثناء الاتصال بالنموذج',
      groqConfigured: Boolean(groqKey),
      groqModel: 'llama-3.3-70b-versatile / whisper-large-v3-turbo',
      groqStatus,
      groqError: groqError || undefined,
    });
  }
}
