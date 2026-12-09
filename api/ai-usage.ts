import { getAiUsageReport, updateAiUsageSettings } from './_aiUsage.js';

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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      const webhookUrl = typeof req.query?.webhookUrl === 'string' ? req.query.webhookUrl : undefined;
      const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
      const report = await getAiUsageReport(webhookUrl, forceRefresh);
      return res.status(200).json({ success: true, ...report });
    }

    if (req.method === 'POST') {
      const body = parseJsonBody(req);
      const report = await updateAiUsageSettings({
        planTier: body.planTier === 'paid' || body.planTier === 'free' ? body.planTier : undefined,
        dailyLimits: body.dailyLimits && typeof body.dailyLimits === 'object' ? body.dailyLimits : undefined,
        resetToday: body.resetToday === true,
        syncAction: body.syncAction === 'pull' || body.syncAction === 'push' ? body.syncAction : undefined,
        webhookUrl: typeof body.webhookUrl === 'string' ? body.webhookUrl : undefined,
      });
      return res.status(200).json({ success: true, ...report });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('Error in /api/ai-usage:', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'تعذر جلب أو تحديث مراقب استهلاك الذكاء الاصطناعي',
    });
  }
}
