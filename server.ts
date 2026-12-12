import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import {
  callGroqChatCompletion,
  extractGeminiHttpStatus,
  flushAiUsageBestEffort,
  getAiUsageReport,
  isModelIn429Cooldown,
  recordAiCall,
  resolveWebhookUrl,
  transcribeAudioWithGroqWhisper,
  updateAiUsageSettings,
} from './api/_aiUsage.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

/**
 * API: Evaluate Arabic pronunciation
 * Evaluates student's spoken text and/or audio against the target word/letter with diacritics
 */
app.post('/api/evaluate', async (req, res) => {
  try {
    const { targetWord, spokenText, audioBase64, audioMimeType, notes, apiKey: bodyApiKey, repeatCount } = req.body;
    const effectiveApiKey =
      (req.headers['x-gemini-key'] as string) ||
      bodyApiKey ||
      process.env.GEMINI_API_KEY;
    const hasGroqKey = Boolean(String(process.env.GROQ_API_KEY || '').trim());

    if (!effectiveApiKey && !hasGroqKey) {
      return res.status(400).json({
        success: false,
        error:
          'مفتاح Gemini API أو Groq API غير متوفر في السيرفر. يرجى إضافته في إعدادات البيئة.',
      });
    }

    if (!targetWord) {
      return res.status(400).json({ error: 'Target word is required' });
    }

    const requiredRepetitions = typeof repeatCount === 'number' && repeatCount > 0 ? repeatCount : 1;

    let transcript = (spokenText || '').trim();

    // 1. AI Task: "Digital Ear" Speech-to-Text (Gemini cascade + silent Groq Whisper fallback)
    if (audioBase64) {
      let rawBase64 = (audioBase64 || '').trim();
      const commaIndex = rawBase64.indexOf(',');
      if (commaIndex !== -1) {
        rawBase64 = rawBase64.substring(commaIndex + 1);
      }

      let cleanMime = (audioMimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      if (cleanMime === 'audio/x-m4a' || cleanMime === 'audio/m4a') cleanMime = 'audio/mp4';
      if (!cleanMime || cleanMime === 'audio/*') cleanMime = 'audio/webm';

      const asrPrompt = `أنت مفرغ ومدقق صوتي عربي محترف متخصص في اللغة العربية الفصحى وأحكام التجويد والقرآن الكريم.
المهمة: الاستماع الدقيق للتسجيل الصوتي المرفق، وكتابة الكلمة أو العبارة التي نطق بها المتحدث حرفياً كما سُمعت في الصوت تماماً مع ضبط التشكيل الكامل (الفتحة، الضمة، الكسرة، السكون، التنوين، الشدة).

السياق التعليمي المستهدف: الطالب يتدرب على قراءة: "${targetWord}".

قواعد التفريغ الدقيق:
1. اكتب ما نطق به المتحدث حرفياً وبأمانة مطلقة مع ضبط الحركات والتشكيل الصحيح.
2. إذا نطق المتحدث الكلمة سليمة بالشكل، اكتبها مضبوطة تماماً بالتشكيل والحركات.
3. إذا أخطأ المتحدث في حركة أو أبدل حرفاً بآخر، فاكتب ما سُمع في الصوت حرفياً دون تصحيح لتتمكن خوارزمية التقييم من رصد الخطأ وتوجيهه.
4. إذا كرر المتحدث الكلمة أكثر من مرة، اكتب جميع التكرارات مفصولة بمسافة (مثال: "${targetWord} ${targetWord}").
5. إذا لم يكن هناك صوت بشري أو كان الصوت صامتاً، اكتب نصاً فارغاً "".
الرد بصيغة JSON فقط: {"transcript": "الكلمة أو الجملة المنطوقة بالتشكيل"}`;

      const contents = [
        {
          inlineData: {
            mimeType: cleanMime,
            data: rawBase64,
          },
        },
        { text: asrPrompt },
      ];

      let geminiSucceeded = false;

      if (effectiveApiKey) {
        const aiInstance = new GoogleGenAI({
          apiKey: effectiveApiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        if (!isModelIn429Cooldown('gemini-3.8-flash')) {
          try {
            const response = await aiInstance.models.generateContent({
              model: 'gemini-3.8-flash',
              contents: { parts: contents },
              config: {
                systemInstruction: 'أنت مدقق ومفرغ صوتي عربي احترافي ومحايد 100%. اكتب ما تسمعه في الصوت حرفياً وبدقة فائقة مع التشكيل دون تكرار عشوائي ودون تحريف.',
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    transcript: {
                      type: Type.STRING,
                      description: 'الكلمة أو الجملة المنطوقة بدقة مع التشكيل والحركات',
                    },
                  },
                  required: ['transcript'],
                },
              },
            });

            const usage: any = (response as any)?.usageMetadata || {};
            recordAiCall({
              model: 'gemini-3.8-flash',
              feature: 'pronunciation',
              ok: true,
              statusCode: 200,
              promptTokens: Number(usage.promptTokenCount) || 0,
              candidatesTokens: Number(usage.candidatesTokenCount) || 0,
              totalTokens: Number(usage.totalTokenCount) || 0,
            });

            if (response && response.text) {
              const parsed = JSON.parse(response.text);
              if (parsed && typeof parsed.transcript === 'string') {
                transcript = parsed.transcript.trim();
                geminiSucceeded = true;
              }
            }
          } catch (err: any) {
            recordAiCall({
              model: 'gemini-3.8-flash',
              feature: 'pronunciation',
              ok: false,
              statusCode: extractGeminiHttpStatus(err) || 500,
              errorMessage: err?.message || String(err),
            });
            console.warn('Local ASR gemini-3.8-flash primary notice, trying gemini-3.5-transcribe:', err?.message || err);
          }
        }

        if (!geminiSucceeded && !isModelIn429Cooldown('gemini-3.5-transcribe')) {
          try {
            const transcribeResp = await aiInstance.models.generateContent({
              model: 'gemini-3.5-transcribe',
              contents: { parts: contents },
            });
            const usage: any = (transcribeResp as any)?.usageMetadata || {};
            recordAiCall({
              model: 'gemini-3.5-transcribe',
              feature: 'pronunciation',
              ok: true,
              statusCode: 200,
              promptTokens: Number(usage.promptTokenCount) || 0,
              candidatesTokens: Number(usage.candidatesTokenCount) || 0,
              totalTokens: Number(usage.totalTokenCount) || 0,
            });
            if (transcribeResp && transcribeResp.text) {
              transcript = transcribeResp.text.trim();
              geminiSucceeded = true;
            }
          } catch (e2: any) {
            recordAiCall({
              model: 'gemini-3.5-transcribe',
              feature: 'pronunciation',
              ok: false,
              statusCode: extractGeminiHttpStatus(e2) || 500,
              errorMessage: e2?.message || String(e2),
            });
            console.warn('Local ASR gemini-3.5-transcribe notice, trying gemini-flash-latest:', e2);
          }
        }

        if (!geminiSucceeded && !isModelIn429Cooldown('gemini-flash-latest')) {
          try {
            const fallbackResp = await aiInstance.models.generateContent({
              model: 'gemini-flash-latest',
              contents: { parts: contents },
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: { transcript: { type: Type.STRING } },
                  required: ['transcript'],
                },
              },
            });
            const usage: any = (fallbackResp as any)?.usageMetadata || {};
            recordAiCall({
              model: 'gemini-flash-latest',
              feature: 'pronunciation',
              ok: true,
              statusCode: 200,
              promptTokens: Number(usage.promptTokenCount) || 0,
              candidatesTokens: Number(usage.candidatesTokenCount) || 0,
              totalTokens: Number(usage.totalTokenCount) || 0,
            });
            if (fallbackResp && fallbackResp.text) {
              const parsed = JSON.parse(fallbackResp.text);
              if (parsed && typeof parsed.transcript === 'string') {
                transcript = parsed.transcript.trim();
                geminiSucceeded = true;
              }
            }
          } catch (e3: any) {
            recordAiCall({
              model: 'gemini-flash-latest',
              feature: 'pronunciation',
              ok: false,
              statusCode: extractGeminiHttpStatus(e3) || 500,
              errorMessage: e3?.message || String(e3),
            });
            console.warn('All Gemini ASR transcription attempts failed:', e3);
          }
        }
      }

      if ((!geminiSucceeded || !transcript) && hasGroqKey) {
        const groqRes = await transcribeAudioWithGroqWhisper({
          audioBase64: rawBase64,
          mimeType: cleanMime,
          targetWord,
          feature: 'pronunciation',
        });
        if (groqRes.ok && typeof groqRes.text === 'string' && groqRes.text.trim()) {
          transcript = groqRes.text.trim();
        }
      }
    }

    // 2. Internal Algorithmic Evaluation: Strict, Mathematical, Zero-Bias Phonetic Scoring
    const removeDiacritics = (str: string) =>
      (str || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '').trim();

    const normTarget = removeDiacritics(targetWord);
    const normSpoken = removeDiacritics(transcript);

    // Repetition counting
    const countOccurrences = (target: string, spoken: string) => {
      if (!target || !spoken) return 0;
      const targetTokens = target.split(/\s+/).filter(Boolean);
      const spokenTokens = spoken.split(/\s+/).filter(Boolean);
      if (targetTokens.length === 1) {
        const sTarget = targetTokens[0];
        let cnt = 0;
        for (const tok of spokenTokens) {
          if (tok === sTarget) cnt++;
        }
        return cnt;
      }
      return 0;
    };

    const detectedCount = countOccurrences(normTarget, normSpoken);

    // Levenshtein distance
    const getDistance = (a: string, b: string) => {
      const m = Array.from({ length: b.length + 1 }, (_, i) => [i]);
      for (let j = 0; j <= a.length; j++) m[0][j] = j;
      for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
          m[i][j] = b[i - 1] === a[j - 1]
            ? m[i - 1][j - 1]
            : Math.min(m[i - 1][j - 1] + 1, m[i][j - 1] + 1, m[i - 1][j] + 1);
        }
      }
      return m[b.length][a.length];
    };

    let finalScore = 0;
    let grade = 'غير مطابق';
    let isMatch = false;
    let feedback = '';

    if (!normSpoken) {
      finalScore = 0;
      grade = 'لم يتم التقاط صوت';
      isMatch = false;
      feedback = 'لم نتمكن من سماع نطق واضح في التسجيل، يرجى إعادة المحاولة والتحدث بالقرب من الميكروفون.';
    } else {
      const maxLen = Math.max(normTarget.length, normSpoken.length);
      const dist = getDistance(normTarget, normSpoken);
      const similarity = Math.max(0, 1 - dist / maxLen);
      let baseScore = Math.round(similarity * 100);

      if (detectedCount > 0) {
        baseScore = Math.max(baseScore, 92);
      }

      if (requiredRepetitions > 1) {
        if (detectedCount >= requiredRepetitions) {
          finalScore = Math.min(100, Math.max(88, baseScore));
          grade = 'ممتاز ومتقن';
          isMatch = true;
          feedback = `أحسنت جداً! أكملت تكرار الكلمة بنجاح (${detectedCount} مرات من ${requiredRepetitions} مطلوبة) بنطق واضح ومخارج سليمة.`;
        } else if (detectedCount > 0) {
          const ratio = detectedCount / requiredRepetitions;
          finalScore = Math.round(baseScore * ratio);
          grade = finalScore >= 60 ? 'جيد - نقص في التكرار' : 'غير مكتمل التكرار';
          isMatch = false;
          feedback = `نطقك صحيح ولكنك كررت الكلمة ${detectedCount} مرات فقط من أصل ${requiredRepetitions} مطلوبة. تم خصم درجات لنقص التكرار.`;
        } else {
          finalScore = Math.min(baseScore, 30);
          grade = 'لم يكتمل التكرار';
          isMatch = false;
          feedback = `المطلوب تكرار الكلمة (${requiredRepetitions} مرات). نطقت: (${transcript})، يرجى إعادة المحاولة ونطق الكلمة المستهدفة ${requiredRepetitions} مرات.`;
        }
      } else {
        finalScore = baseScore;
        if (finalScore >= 85) {
          grade = 'رائع وممتاز';
          isMatch = true;
          feedback = 'نطق ممتاز جداً! مخارج الحروف نقية وواضحة.';
        } else if (finalScore >= 70) {
          grade = 'جيد جداً';
          isMatch = true;
          feedback = 'أداء جيد جداً، هناك بعض الحروف أو الحركات تحتاج تركيزاً طفيفاً.';
        } else if (finalScore >= 50) {
          grade = 'جيد - يحتاج تدريباً';
          isMatch = false;
          feedback = `نطقت: (${transcript})، استمع مجدداً للنموذج الصوتي وحاول تقليد مخرج الحرف بدقة.`;
        } else {
          grade = 'غير مطابق';
          isMatch = false;
          feedback = `نطقت: (${transcript}) بينما المطلوب هو: (${targetWord}). الكلمتان مختلفتان تماماً، يرجى الاستماع للنموذج الصوتي وإعادة المحاولة.`;
        }
      }
    }

    // Letter breakdown
    const letterBreakdown = normTarget.split('').map((char, idx) => {
      const spChar = normSpoken[idx];
      if (spChar === char) {
        return { letter: char, status: 'صحيح', comment: 'نطق سليم وفي موضعه' };
      } else if (normSpoken.includes(char)) {
        return { letter: char, status: 'يحتاج تحسين', comment: 'الحرف وُجد بترتيب مختلف' };
      } else {
        return { letter: char, status: 'مفقود', comment: 'الحرف لم يظهر في النطق' };
      }
    });

    await flushAiUsageBestEffort();

    return res.json({
      success: true,
      transcript,
      evaluation: {
        score: finalScore,
        grade,
        isMatch,
        repetitionsDetected: detectedCount,
        requiredRepetitions,
        feedback,
        makhrajAdvice: 'استمع للتسجيل الصوتي النموذجي وركز على موضع اللسان والشفتين.',
        vowelAccuracy: finalScore >= 75 ? 'متطابقة مع التشكيل' : 'تحتاج ضبط الحركات',
        detectedWord: transcript || '—',
        letterBreakdown,
        timestamp: Date.now(),
        engineUsed: 'ai',
      },
    });
  } catch (err: any) {
    console.error('Error in /api/evaluate:', err);
    await flushAiUsageBestEffort();
    return res.status(500).json({
      success: false,
      error: 'فشل في تقييم النطق عبر الذكاء الاصطناعي: ' + (err?.message || 'خطأ غير متوقع'),
    });
  }
});

/**
 * API: High-fidelity Arabic TTS via Gemini Studio Voice
 */
app.post('/api/tts', async (req, res) => {
  try {
    const { text, slow = false, apiKey: bodyApiKey } = req.body || {};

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

    const aiInstance = new GoogleGenAI({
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

    const response = await aiInstance.models.generateContent({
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
      await flushAiUsageBestEffort();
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
    await flushAiUsageBestEffort();

    return res.json({
      success: true,
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (err: any) {
    console.error('Error in /api/tts:', err);
    const statusCode = extractGeminiHttpStatus(err) || 500;
    recordAiCall({
      model: 'gemini-3.8-flash-lite-tts',
      feature: 'tts',
      ok: false,
      statusCode,
      errorMessage: err?.message || 'خطأ',
    });
    await flushAiUsageBestEffort();
    return res.status(statusCode === 429 ? 429 : 500).json({
      success: false,
      error: 'تعذر توليد الصوت بالذكاء الاصطناعي: ' + (err?.message || 'خطأ'),
    });
  }
});

/**
 * Proxy Google Drive audio to bypass browser CORS / redirect issues
 */
app.get('/api/proxy-audio', async (req, res) => {
  try {
    let fileId = String(req.query.id || '').trim();
    const rawUrl = String(req.query.url || '').trim();
    if (!fileId && !rawUrl) {
      return res.status(400).send('Missing file ID or url');
    }

    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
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
      const host = parsed.hostname.toLowerCase();
      const m172 = host.match(/^172\.(\d+)\./);
      const isPrivate172 = m172 ? Number(m172[1]) >= 16 && Number(m172[1]) <= 31 : false;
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
        host.startsWith('169.254.') ||
        isPrivate172
      ) {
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
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Accept-Ranges', directRes.headers.get('accept-ranges') || 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        const cl = directRes.headers.get('content-length');
        if (cl) res.setHeader('Content-Length', cl);
        const cr = directRes.headers.get('content-range');
        if (cr) res.setHeader('Content-Range', cr);
        const buf = Buffer.from(await directRes.arrayBuffer());
        return res.send(buf);
      }
    }

    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
      return res.status(400).send('Invalid file ID');
    }

    const driveEndpoints = [
      `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t&authuser=0`,
      `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(fileId)}`,
    ];

    let finalResponse: any = null;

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
              const confirmedUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}&confirm=${encodeURIComponent(confirmMatch[1])}`;
              const rConfirm = await fetch(confirmedUrl, {
                headers: buildHeaders(true),
                redirect: 'follow',
              });
              if ((rConfirm.ok || rConfirm.status === 206) && !(rConfirm.headers.get('content-type') || '').toLowerCase().includes('text/html')) {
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
      return res.status(404).send('Could not retrieve audio from Google Drive. Ensure file is shared as Public ("Anyone with the link").');
    }

    const contentType = finalResponse.headers.get('content-type') || 'audio/mpeg';
    res.status(finalResponse.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', contentType.includes('html') ? 'audio/mpeg' : contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Accept-Ranges', finalResponse.headers.get('accept-ranges') || 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const cl = finalResponse.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    const cr = finalResponse.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);

    const arrayBuffer = await finalResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return res.send(buffer);
  } catch (err: any) {
    console.warn('Error in /api/proxy-audio:', err);
    return res.status(500).send('Proxy error: ' + err.message);
  }
});

/**
 * Proxy Google Drive / external images with CORS headers for Canvas annotation & captureStream recording
 */
app.get('/api/proxy-image', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    let fileIdParam = String(req.query.id || '').trim();

    const extractDriveId = (u: string): string => {
      const m1 = u.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
      if (m1 && m1[1]) return m1[1];
      const m2 = u.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
      if (m2 && m2[1]) return m2[1];
      return '';
    };

    const candidates: string[] = [];

    if (!fileIdParam && rawUrl && (rawUrl.includes('drive.google.com') || rawUrl.includes('googleusercontent.com'))) {
      fileIdParam = extractDriveId(rawUrl);
    }

    if (fileIdParam) {
      if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileIdParam)) {
        return res.status(400).send('Invalid file ID');
      }
      const encId = encodeURIComponent(fileIdParam);
      const preferOriginal = req.query.original === '1' || req.query.original === 'true';
      if (preferOriginal) {
        candidates.push(
          `https://drive.usercontent.google.com/download?id=${encId}&export=download&authuser=0`,
          `https://drive.google.com/uc?export=view&id=${encId}`,
          `https://lh3.googleusercontent.com/d/${encId}`,
          `https://drive.google.com/thumbnail?id=${encId}&sz=w1600`
        );
      } else {
        candidates.push(
          `https://drive.google.com/thumbnail?id=${encId}&sz=w1600`,
          `https://lh3.googleusercontent.com/d/${encId}=w1600`,
          `https://lh3.googleusercontent.com/d/${encId}`,
          `https://drive.usercontent.google.com/download?id=${encId}&export=download&authuser=0`,
          `https://drive.google.com/uc?export=view&id=${encId}`
        );
      }
    }

    if (rawUrl) {
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        if (candidates.length === 0) return res.status(400).send('Invalid image URL');
        parsed = null as any;
      }
      if (parsed) {
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return res.status(400).send('Unsupported protocol');
        }
        const host = parsed.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host === '0.0.0.0' ||
          host.startsWith('10.') ||
          host.startsWith('192.168.') ||
          host.startsWith('169.254.')
        ) {
          return res.status(403).send('Disallowed host');
        }
        const rawStr = parsed.toString();
        if (!candidates.includes(rawStr)) {
          candidates.push(rawStr);
        }
      }
    }

    if (candidates.length === 0) {
      return res.status(400).send('Missing url or id parameter');
    }

    let lastStatus = 404;
    for (const targetUrl of candidates) {
      try {
        const response = await fetch(targetUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            Accept: 'image/gif,image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
          },
          redirect: 'follow',
        });

        lastStatus = response.status;
        if (!response.ok) continue;

        const contentType = (response.headers.get('content-type') || 'image/png').toLowerCase();
        if (contentType.includes('text/html') || contentType.includes('application/json')) {
          continue;
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (buffer.length === 0) continue;

        res.setHeader('Content-Type', contentType.startsWith('image/') ? contentType : 'image/jpeg');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(buffer);
      } catch {
        // try next mirror
      }
    }

    return res.status(lastStatus >= 400 ? lastStatus : 404).send('Could not fetch image');
  } catch (err: any) {
    console.warn('Error in /api/proxy-image:', err);
    return res.status(500).send('Proxy error: ' + err.message);
  }
});

/**
 * Proxy & stream Google Drive video with HTTP Range support for smooth inline HTML5 playback
 */
app.get('/api/proxy-video', async (req, res) => {
  try {
    const fileId = String(req.query.id || '').trim();
    if (!fileId || !/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
      return res.status(400).send('Invalid or missing Drive file ID');
    }

    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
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
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const contentLength = finalResponse.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = finalResponse.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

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
    console.warn('Error in /api/proxy-video:', err);
    if (!res.headersSent) {
      return res.status(500).send('Video proxy error: ' + (err?.message || 'Unknown error'));
    }
    res.end();
    return;
  }
});

/**
 * Universal Arabic TTS Audio Stream endpoint
 * Fetches Google Translate TTS on server side without client-side Referer block
 */
app.get('/api/tts-stream', async (req, res) => {
  try {
    const text = (req.query.text as string) || '';
    if (!text || !text.trim()) {
      return res.status(400).send('Missing text parameter');
    }

    const cleanText = text.replace(/↔/g, ' ثم ').replace(/[-_]/g, ' ').trim();
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=${encodeURIComponent(cleanText)}`;

    const response = await fetch(ttsUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
      },
    });

    if (!response.ok) {
      return res.status(response.status).send('Failed to fetch TTS stream');
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', buffer.length.toString());
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    return res.send(buffer);
  } catch (err: any) {
    console.error('Error in /api/tts-stream:', err);
    return res.status(500).send('Internal server error');
  }
});

/**
 * API: Save updated curriculum directly to src/data/arabicCurriculum.ts
 * Enables persistent saving so exporting to GitHub bakes in all newly added lessons
 */
app.post('/api/save-curriculum', async (req, res) => {
  try {
    const { curriculum, subjects, categories } = req.body;
    if (!Array.isArray(curriculum)) {
      return res.status(400).json({ success: false, error: 'Curriculum array is required' });
    }

    const fs = await import('fs/promises');
    const curriculumPath = path.resolve(__dirname, 'src/data/arabicCurriculum.ts');

    const fileContent = `import { WordItem } from '../types';

export const INITIAL_LESSON_SUBJECTS = ${JSON.stringify(subjects || [], null, 2)};

export const INITIAL_CATEGORIES = ${JSON.stringify(categories || [], null, 2)};

export const ALL_CURRICULUM: WordItem[] = ${JSON.stringify(curriculum, null, 2)};
`;

    await fs.writeFile(curriculumPath, fileContent, 'utf-8');
    return res.json({
      success: true,
      message: 'تم حفظ الدروس والمنهج في ملفات المشروع بنجاح!',
      count: curriculum.length,
    });
  } catch (err: any) {
    console.error('Error saving curriculum to file:', err);
    return res.status(500).json({
      success: false,
      error: 'تعذر الحفظ في الملف: ' + (err?.message || 'خطأ غير متوقع'),
    });
  }
});

/**
 * Helper: Free Google Translate fallback for Arabic -> Thai and English
 */
async function translateWithGoogleFallback(text: string): Promise<{ th: string; en: string }> {
  const clean = (text || '').trim();
  if (!clean) return { th: '', en: '' };

  let th = '';
  let en = '';

  try {
    const [thRes, enRes] = await Promise.all([
      fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=th&dt=t&q=${encodeURIComponent(clean)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      }).catch(() => null),
      fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=ar&tl=en&dt=t&q=${encodeURIComponent(clean)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      }).catch(() => null),
    ]);

    if (thRes && thRes.ok) {
      const thJson = await thRes.json().catch(() => null);
      if (Array.isArray(thJson?.[0])) {
        th = thJson[0].map((p: any) => p[0] || '').join('').trim();
      }
    }

    if (enRes && enRes.ok) {
      const enJson = await enRes.json().catch(() => null);
      if (Array.isArray(enJson?.[0])) {
        en = enJson[0].map((p: any) => p[0] || '').join('').trim();
      }
    }
  } catch (e) {
    console.warn('Google Translate fallback notice:', e);
  }

  return { th, en };
}

/**
 * API: Translate Arabic UI strings to Thai and English using Gemini with Google fallback
 */
app.post('/api/translate', async (req, res) => {
  try {
    const { text, items } = req.body;
    const effectiveApiKey =
      (req.headers['x-gemini-key'] as string) ||
      process.env.GEMINI_API_KEY;
    const hasGroqKey = Boolean(String(process.env.GROQ_API_KEY || '').trim());

    // 1. If multiple items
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
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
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
              await flushAiUsageBestEffort();
              return res.json({ success: true, translations: parsed.translations });
            }
          } catch (geminiErr: any) {
            recordAiCall({
              model: modelName,
              feature: 'translation',
              ok: false,
              statusCode: extractGeminiHttpStatus(geminiErr) || 500,
              errorMessage: geminiErr?.message || String(geminiErr),
            });
            console.warn(`Gemini batch translation (${modelName}) failed:`, geminiErr?.message || geminiErr);
          }
        }
      }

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
              await flushAiUsageBestEffort();
              return res.json({ success: true, translations: parsed.translations });
            }
          } catch {}
        }
      }

      // Fallback for batch items
      const fallbackList: { id: string; th: string; en: string }[] = [];
      for (const item of items) {
        const trans = await translateWithGoogleFallback(item.text || item.ar || '');
        fallbackList.push({
          id: item.id,
          th: trans.th,
          en: trans.en,
        });
      }
      await flushAiUsageBestEffort();
      return res.json({ success: true, translations: fallbackList });
    }

    // 2. Single text translation
    if (text !== undefined && text !== null) {
      const cleanText = String(text).trim();
      if (!cleanText) {
        return res.json({ success: true, th: '', en: '' });
      }

      const prompt = `Translate this Arabic educational UI string into both Thai (ภาษาไทย) and English.
Text: "${cleanText}"
Return JSON: { "th": "...", "en": "..." }`;

      if (effectiveApiKey) {
        const modelsToTry = ['gemini-3.8-flash', 'gemini-flash-latest'];
        const aiInstance = new GoogleGenAI({
          apiKey: effectiveApiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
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
              await flushAiUsageBestEffort();
              return res.json({ success: true, th: parsed.th || '', en: parsed.en || '' });
            }
          } catch (geminiErr: any) {
            recordAiCall({
              model: modelName,
              feature: 'translation',
              ok: false,
              statusCode: extractGeminiHttpStatus(geminiErr) || 500,
              errorMessage: geminiErr?.message || String(geminiErr),
            });
            console.warn(`Gemini single translation (${modelName}) failed:`, geminiErr?.message || geminiErr);
          }
        }
      }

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
              await flushAiUsageBestEffort();
              return res.json({ success: true, th: parsed.th || '', en: parsed.en || '' });
            }
          } catch {}
        }
      }

      // Fallback for single text
      const fallback = await translateWithGoogleFallback(cleanText);
      await flushAiUsageBestEffort();
      return res.json({ success: true, th: fallback.th || '', en: fallback.en || '' });
    }

    return res.status(400).json({ success: false, error: 'لم يتم توفير أي نص للترجمة.' });
  } catch (err: any) {
    console.error('Error in /api/translate:', err);
    await flushAiUsageBestEffort();
    return res.status(500).json({ success: false, error: err.message || 'فشلت الترجمة' });
  }
});

/**
 * API: AI Usage & Quota Monitor (Gemini + Groq backup, synced with Google Sheet الرئيسية A30:B34)
 */
app.all('/api/ai-usage', async (req, res) => {
  try {
    if (req.method === 'GET') {
      const webhookUrl = typeof req.query?.webhookUrl === 'string' ? req.query.webhookUrl : undefined;
      const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
      const report = await getAiUsageReport(webhookUrl, forceRefresh);
      return res.json({ success: true, ...report });
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const report = await updateAiUsageSettings({
        planTier: body.planTier === 'paid' || body.planTier === 'free' ? body.planTier : undefined,
        dailyLimits: body.dailyLimits && typeof body.dailyLimits === 'object' ? body.dailyLimits : undefined,
        resetToday: body.resetToday === true,
        syncAction: body.syncAction === 'pull' || body.syncAction === 'push' ? body.syncAction : undefined,
        webhookUrl: typeof body.webhookUrl === 'string' ? body.webhookUrl : undefined,
      });
      return res.json({ success: true, ...report });
    }
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('Error in /api/ai-usage:', err);
    return res.status(500).json({ success: false, error: err?.message || 'خطأ في مراقب الذكاء الاصطناعي' });
  }
});

/**
 * API: Diagnostic AI Status check
 */
app.get('/api/ai-status', async (_req, res) => {
  const hasKey = !!process.env.GEMINI_API_KEY;
  const groqKey = String(process.env.GROQ_API_KEY || '').trim();

  let groqStatus: 'active' | 'error' | 'unconfigured' = groqKey ? 'error' : 'unconfigured';
  let groqError = '';

  if (groqKey) {
    try {
      const gResp = await fetch('https://api.groq.com/openai/v1/models', {
        method: 'GET',
        headers: { Authorization: `Bearer ${groqKey}` },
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

  if (!hasKey) {
    return res.json({
      configured: false,
      model: 'gemini-3.8-flash',
      message: 'مفتاح GEMINI_API_KEY غير موجود في متغيرات البيئة.',
      groqConfigured: Boolean(groqKey),
      groqModel: 'llama-3.3-70b-versatile / whisper-large-v3-turbo',
      groqStatus,
      groqError: groqError || undefined,
    });
  }

  try {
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
    await flushAiUsageBestEffort();

    return res.json({
      configured: true,
      model: 'gemini-3.8-flash',
      status: 'active',
      sample: testResp.text?.trim() || 'متصل',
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
      errorMessage: err?.message || 'فشل الاتصال',
    });
    await flushAiUsageBestEffort();

    return res.json({
      configured: true,
      model: 'gemini-3.8-flash',
      status: 'error',
      error: err?.message || 'فشل الاتصال',
      groqConfigured: Boolean(groqKey),
      groqModel: 'llama-3.3-70b-versatile / whisper-large-v3-turbo',
      groqStatus,
      groqError: groqError || undefined,
    });
  }
});

/**
 * API: Google Sheets Proxy (handles GET & POST without browser CORS limitations)
 */
app.all('/api/google-sheets', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      const targetUrl = req.query.url as string;
      if (!targetUrl) {
        return res.status(400).json({ success: false, error: 'Missing target url parameter' });
      }

      const response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
        },
        redirect: 'follow',
      });

      const text = await response.text();

      if (text.includes('ServiceLogin') || text.includes('accounts.google.com') || (text.startsWith('<!DOCTYPE') && text.includes('Google Accounts'))) {
        return res.status(403).json({
          success: false,
          error: 'رابط السكربت يطلب تسجيل دخول Google. يرجى في محرر Apps Script التأكد عند النشر (Deploy) من جعل خيار: من يملك حق الوصول (Who has access) = أي شخص (Anyone) وليس (أنا فقط Only myself).',
        });
      }

      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        const isHtml = text.trim().startsWith('<') || text.includes('<!DOCTYPE');
        let errorMsg = 'استجابة غير صالحة من Google Apps Script (لم يتم إرجاع JSON).';
        if (text.includes('unable to open the file') || text.includes('Page not found')) {
          errorMsg = 'تعذر فتح الملف في Google Apps Script. تأكد من أن الرابط منسوخ من خيار "تطبيق الويب" (Web App) وصلاحية الوصول (Anyone).';
        } else if (text.includes('Script error')) {
          errorMsg = 'حدث خطأ أثناء تنفيذ السكربت في Google Sheets.';
        }
        return res.status(502).json({
          success: false,
          error: errorMsg,
          raw: isHtml ? text.substring(0, 300) : text,
        });
      }

      return res.status(response.status || 200).json(data);
    }

    if (req.method === 'POST') {
      const webhookUrl = req.body?.webhookUrl || (req.query?.url as string);
      const payload = req.body?.payload !== undefined ? req.body.payload : req.body;

      if (!webhookUrl || typeof webhookUrl !== 'string') {
        return res.status(400).json({ success: false, error: 'Missing webhookUrl in request body' });
      }

      const postBody = typeof payload === 'string' ? payload : JSON.stringify(payload);

      const response = await fetch(webhookUrl.trim(), {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
        },
        body: postBody,
        redirect: 'follow',
      });

      const text = await response.text();

      if (text.includes('ServiceLogin') || text.includes('accounts.google.com') || (text.startsWith('<!DOCTYPE') && text.includes('Google Accounts'))) {
        return res.status(403).json({
          success: false,
          error: 'رابط السكربت يطلب تسجيل دخول Google. يرجى في محرر Apps Script التأكد عند النشر (Deploy) من جعل خيار: من يملك حق الوصول (Who has access) = أي شخص (Anyone) وليس (أنا فقط Only myself).',
        });
      }

      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        const isHtml = text.trim().startsWith('<') || text.includes('<!DOCTYPE');
        let errorMsg = 'استجابة غير صالحة من Google Apps Script (لم يتم إرجاع JSON).';
        if (text.includes('unable to open the file') || text.includes('Page not found')) {
          errorMsg = 'تعذر فتح السكربت في Google Apps Script. تأكد من أن الرابط منسوخ من خيار "تطبيق الويب" (Web App) وصلاحية الوصول (Anyone).';
        } else if (text.includes('Script error')) {
          errorMsg = 'حدث خطأ أثناء تنفيذ السكربت في Google Sheets.';
        }
        return res.status(502).json({
          success: false,
          error: errorMsg,
          raw: isHtml ? text.substring(0, 300) : text,
        });
      }

      return res.status(response.status || 200).json(data);
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('Google Sheets Proxy Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Proxy Error: ' + (err?.message || 'Failed to communicate with Google Sheets'),
    });
  }
});

/**
 * Cloudinary Admin API proxy (strictly uses server-side environment secrets)
 */
app.post('/api/cloudinary/resources', async (req, res) => {
  try {
    const requestedCloud = String(req.body?.cloudName || '').trim();
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || requestedCloud).trim();
    const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.json({
        success: false,
        configured: false,
        files: [],
        error: 'مفاتيح Admin API لـ Cloudinary (CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET) غير مضافة في أسرار الخادم (.env).',
      });
    }

    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
      return res.status(400).json({
        success: false,
        configured: false,
        files: [],
        error: 'اسم سحابة Cloudinary غير صالح.',
      });
    }

    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
    const types: Array<'video' | 'image' | 'raw'> = ['video', 'image', 'raw'];
    const combined: any[] = [];

    for (const rType of types) {
      const apiUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
        cloudName
      )}/resources/${rType}?max_results=80`;
      const resp = await fetch(apiUrl, {
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
      });
      if (!resp.ok) continue;
      const data = await resp.json().catch(() => null);
      if (data && Array.isArray(data.resources)) {
        for (const item of data.resources) {
          const publicId = String(item.public_id || '').trim();
          const secureUrl = String(item.secure_url || item.url || '').trim();
          if (!publicId || !secureUrl) continue;
          const fmt = String(item.format || '').toLowerCase();
          combined.push({
            id: `cld-${rType}-${publicId}`,
            name: `${publicId}${fmt ? `.${fmt}` : ''}`,
            url: secureUrl,
            mimeType:
              rType === 'video'
                ? `video/${fmt || 'mp4'}`
                : rType === 'image'
                ? `image/${fmt || 'png'}`
                : fmt === 'pdf'
                ? 'application/pdf'
                : 'application/octet-stream',
            size: typeof item.bytes === 'number' ? item.bytes : undefined,
            createdAt: String(item.created_at || ''),
            source: 'cloudinary',
            mediaKind:
              rType === 'video'
                ? 'video'
                : rType === 'image'
                ? 'image'
                : fmt === 'pdf'
                ? 'pdf'
                : 'other',
            publicId,
            cloudinaryResourceType: rType,
          });
        }
      }
    }

    combined.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return res.json({
      success: true,
      configured: true,
      files: combined,
    });
  } catch (err: any) {
    console.warn('Error in /api/cloudinary/resources:', err);
    return res.status(500).json({
      success: false,
      configured: true,
      files: [],
      error: err?.message || 'تعذر جلب موارد Cloudinary.',
    });
  }
});

app.post('/api/cloudinary/delete', async (req, res) => {
  try {
    const publicId = String(req.body?.publicId || '').trim();
    const resourceTypeRaw = String(req.body?.resourceType || 'video').trim();
    const resourceType: 'video' | 'image' | 'raw' =
      resourceTypeRaw === 'image' || resourceTypeRaw === 'raw' ? resourceTypeRaw : 'video';

    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(400).json({
        success: false,
        error: 'مفاتيح Admin API لـ Cloudinary غير مضبوطة في الخادم.',
      });
    }
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
      return res.status(400).json({ success: false, error: 'اسم سحابة Cloudinary غير صالح.' });
    }
    if (!publicId || publicId.length > 300 || !/^[a-zA-Z0-9_\-./]+$/.test(publicId)) {
      return res.status(400).json({ success: false, error: 'معرف الملف (publicId) غير صالح.' });
    }

    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
    const deleteUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      cloudName
    )}/resources/${resourceType}/upload?public_ids[]=${encodeURIComponent(publicId)}`;

    const resp = await fetch(deleteUrl, {
      method: 'DELETE',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      return res.status(resp.status).json({
        success: false,
        error: data?.error?.message || 'تعذر حذف الملف من Cloudinary.',
      });
    }

    return res.json({ success: true, result: data });
  } catch (err: any) {
    console.warn('Error in /api/cloudinary/delete:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'تعذر حذف الملف من Cloudinary.',
    });
  }
});

app.post('/api/cloudinary/batch-delete', async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(400).json({
        success: false,
        configured: false,
        deletedCount: 0,
        error: 'مفاتيح Admin API لـ Cloudinary غير مضبوطة في الخادم.',
      });
    }
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
      return res.status(400).json({ success: false, configured: true, deletedCount: 0, error: 'اسم سحابة Cloudinary غير صالح.' });
    }

    const grouped: Record<'video' | 'image' | 'raw', string[]> = { video: [], image: [], raw: [] };
    for (const item of rawItems) {
      const pid = String(item?.publicId || '').trim();
      const rt: 'video' | 'image' | 'raw' =
        item?.resourceType === 'image' ? 'image' : item?.resourceType === 'raw' ? 'raw' : 'video';
      if (pid && pid.length <= 300 && /^[a-zA-Z0-9_\-./]+$/.test(pid) && !grouped[rt].includes(pid)) {
        grouped[rt].push(pid);
      }
    }

    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`;
    let deletedCount = 0;

    for (const rType of ['video', 'image', 'raw'] as const) {
      const ids = grouped[rType];
      for (let i = 0; i < ids.length; i += 25) {
        const chunk = ids.slice(i, i + 25);
        const params = chunk.map((id) => `public_ids[]=${encodeURIComponent(id)}`).join('&');
        const deleteUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/resources/${rType}/upload?${params}`;
        const resp = await fetch(deleteUrl, {
          method: 'DELETE',
          headers: { Authorization: authHeader, Accept: 'application/json' },
        });
        if (resp.ok) {
          deletedCount += chunk.length;
        }
      }
    }

    return res.json({ success: true, configured: true, deletedCount });
  } catch (err: any) {
    console.warn('Error in /api/cloudinary/batch-delete:', err);
    return res.status(500).json({
      success: false,
      configured: true,
      deletedCount: 0,
      error: err?.message || 'تعذر حذف الملفات من Cloudinary.',
    });
  }
});

app.get('/api/archive/fetch-media', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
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
        `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fid)}&export=download&confirm=t&authuser=0`,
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
            if (confirmedRes.ok && !(confirmedRes.headers.get('content-type') || '').includes('text/html')) {
              const buf = Buffer.from(await confirmedRes.arrayBuffer());
              res.setHeader('Content-Type', confirmedRes.headers.get('content-type') || 'application/octet-stream');
              res.setHeader('Cache-Control', 'no-store');
              return res.send(buf);
            }
          }
          continue;
        }
        if (ct.includes('text/html')) continue;
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.byteLength === 0) continue;
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'no-store');
        return res.send(buf);
      } catch {
        // try next candidate
      }
    }

    return res.status(404).send('Media could not be downloaded');
  } catch (err: any) {
    console.warn('Error in /api/archive/fetch-media:', err);
    return res.status(500).send(err?.message || 'Media proxy error');
  }
});

// =====================================================================
// OpenGraph Metadata Cache & Server-Side Social Preview Injection
// (Supports LINE, Telegram, WhatsApp crawlers + Static & Animated GIFs)
// =====================================================================
interface PortalOgCachePayload {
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
    mediaUrl: string;
    thumbnailUrl: string;
  }>;
}

const PORTAL_OG_CACHE_FILE = '/tmp/portal_og_cache.json';
let portalOgCache: PortalOgCachePayload | null = null;
let portalOgFetchPromise: Promise<PortalOgCachePayload | null> | null = null;

function cleanOgStr(v: any, maxLen = 350): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function cleanOgInputUrl(v: any): string {
  const s = cleanOgStr(v, 1024);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {}
  return '';
}

function sanitizePortalOgPayload(raw: any): PortalOgCachePayload {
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
    .filter((it: any) => it && typeof it === 'object' && (!it.section || it.section === 'programs') && it.enabled !== false)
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
      mediaUrl: cleanOgInputUrl(it.mediaUrl),
      thumbnailUrl: cleanOgInputUrl(it.thumbnailUrl),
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

app.post('/api/portal-og-cache', async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ success: false });
    }
    const sanitized = sanitizePortalOgPayload(req.body);
    portalOgCache = sanitized;
    fs.writeFile(PORTAL_OG_CACHE_FILE, JSON.stringify(sanitized), 'utf8').catch(() => {});
    return res.json({ success: true });
  } catch {
    return res.status(400).json({ success: false });
  }
});

async function getPortalOgDataCached(): Promise<PortalOgCachePayload | null> {
  if (portalOgCache && Date.now() - portalOgCache.updatedAt < 90_000) {
    return portalOgCache;
  }
  if (!portalOgCache) {
    try {
      const diskRaw = await fs.readFile(PORTAL_OG_CACHE_FILE, 'utf8');
      const parsed = JSON.parse(diskRaw);
      if (parsed?.settings) {
        portalOgCache = sanitizePortalOgPayload(parsed);
        if (Date.now() - parsed.updatedAt < 90_000) return portalOgCache;
      }
    } catch {}
  }

  if (portalOgFetchPromise) return portalOgFetchPromise;
  portalOgFetchPromise = (async () => {
    try {
      const webhookUrl = resolveWebhookUrl();
      if (!webhookUrl) return portalOgCache;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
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
            portalOgCache = sanitizePortalOgPayload(json.portalData);
            fs.writeFile(PORTAL_OG_CACHE_FILE, JSON.stringify(portalOgCache), 'utf8').catch(() => {});
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {}
    portalOgFetchPromise = null;
    return portalOgCache;
  })();
  return portalOgFetchPromise;
}

function escapeHtmlAttr(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSafeRequestOrigin(req: express.Request): string {
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim().toLowerCase();
  const proto = protoHeader === 'http' ? 'http' : 'https';
  const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  if (rawHost && /^[a-zA-Z0-9.\-:]+$/.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }
  const appUrl = String(process.env.APP_URL || '').trim();
  try {
    if (appUrl) return new URL(appUrl).origin;
  } catch {}
  return '';
}

function resolveCrawlerOgImageUrl(rawImg: string, origin: string): string {
  const clean = cleanOgInputUrl(rawImg);
  if (!clean) return '';
  if (clean.startsWith('/') && !clean.startsWith('//')) {
    return origin ? `${origin}${clean}` : clean;
  }
  const driveMatch =
    clean.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    clean.match(/\/d\/([a-zA-Z0-9_-]{10,})/) ||
    clean.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if ((clean.includes('drive.google.com') || clean.includes('googleusercontent.com')) && driveMatch?.[1]) {
    const pathPart = `/api/proxy-image?id=${encodeURIComponent(driveMatch[1])}&original=1`;
    return origin ? `${origin}${pathPart}` : pathPart;
  }
  return clean;
}

function pickLocalizedOgVal(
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

function detectOgRequestLang(req: express.Request): 'ar' | 'en' | 'th' {
  const qLang = String(req.query.lang || '').trim().toLowerCase();
  if (qLang === 'ar' || qLang === 'en' || qLang === 'th') return qLang;
  const acceptLang = String(req.headers['accept-language'] || '').toLowerCase();
  if (acceptLang.startsWith('th') || /\bth[-,]/.test(acceptLang)) return 'th';
  if (acceptLang.startsWith('en') || /\ben[-,]/.test(acceptLang)) return 'en';
  return 'ar';
}

function injectOpenGraphTagsIntoHtml(
  baseHtml: string,
  meta: {
    lang: 'ar' | 'en' | 'th';
    title: string;
    description: string;
    imageUrl: string;
    pageUrl: string;
  }
): string {
  const dir = meta.lang === 'ar' ? 'rtl' : 'ltr';
  const locale = meta.lang === 'th' ? 'th_TH' : meta.lang === 'en' ? 'en_US' : 'ar_AR';
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeImg = escapeHtmlAttr(meta.imageUrl);
  const safeUrl = escapeHtmlAttr(meta.pageUrl);

  let html = baseHtml
    .replace(/<html\b[^>]*>/i, `<html lang="${meta.lang}" dir="${dir}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${safeDesc}" />`);

  const extraTags: string = [
    `<meta property="og:locale" content="${locale}" />`,
    safeUrl ? `<meta property="og:url" content="${safeUrl}" />` : '',
    safeImg ? `<meta property="og:image" content="${safeImg}" />` : '',
    safeImg ? `<meta name="twitter:image" content="${safeImg}" />` : '',
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  ]
    .filter(Boolean)
    .join('\n    ');

  return html.replace('</head>', `    ${extraTags}\n  </head>`);
}

async function resolveShareOpenGraphMeta(req: express.Request): Promise<{
  lang: 'ar' | 'en' | 'th';
  title: string;
  description: string;
  imageUrl: string;
  pageUrl: string;
} | null> {
  const shareParam = String(req.query.share || '').trim().toLowerCase();
  const programParam = String(req.query.program || '').trim();
  const portalParam = String(req.query.portal || '').trim().toLowerCase();

  const isAccess = shareParam === 'access' || portalParam === 'access';
  const isRegister = shareParam === 'register';
  const isProgram = Boolean(programParam);

  if (!isAccess && !isRegister && !isProgram) return null;

  const lang = detectOgRequestLang(req);
  const origin = getSafeRequestOrigin(req);
  const ogData = await getPortalOgDataCached();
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
      cleanOgStr(uiTitleObj?.[lang] || uiTitleObj?.en || uiTitleObj?.ar, 200) || defaultAccessTitle;
    title = academyName ? `${mainTitle} — ${academyName}` : mainTitle;
    description =
      cleanOgStr(uiSubObj?.[lang] || uiSubObj?.en || uiSubObj?.ar, 300) || defaultAccessDesc;
    rawImage = settings?.accessShareImageUrl || settings?.heroMediaUrl || settings?.logoUrl || '';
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
    rawImage = settings?.registerShareImageUrl || settings?.heroMediaUrl || settings?.logoUrl || '';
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
      rawImage = matched.thumbnailUrl || matched.mediaUrl || settings?.heroMediaUrl || settings?.logoUrl || '';
    }
  }

  const imageUrl = resolveCrawlerOgImageUrl(rawImage, origin);
  const pageUrl = origin ? `${origin}${req.originalUrl}` : req.originalUrl;
  return { lang, title, description, imageUrl, pageUrl };
}

// Setup Vite development server or static serving in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, port: PORT, host: '0.0.0.0' },
      appType: 'spa',
    });

    app.get('/', async (req, res, next) => {
      try {
        const ogMeta = await resolveShareOpenGraphMeta(req);
        if (!ogMeta) return next();
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawHtml = await fs.readFile(templatePath, 'utf8');
        const withOg = injectOpenGraphTagsIntoHtml(rawHtml, ogMeta);
        const transformed = await vite.transformIndexHtml(req.originalUrl, withOg);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.get('/', async (req, res, next) => {
      try {
        const ogMeta = await resolveShareOpenGraphMeta(req);
        if (!ogMeta) return next();
        const distHtmlPath = path.resolve(__dirname, 'dist', 'index.html');
        const rawHtml = await fs.readFile(distHtmlPath, 'utf8');
        const withOg = injectOpenGraphTagsIntoHtml(rawHtml, ogMeta);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withOg);
      } catch (err) {
        next(err);
      }
    });

    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
