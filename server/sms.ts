// Configurable server-side SMS OTP provider.
// Never uses AI/Groq API keys (such as gsk_...) for SMS delivery.

export interface SmsConfig {
  provider: string;
  apiKey: string;
  senderId: string;
  apiUrl: string;
  configured: boolean;
}

export function getSmsConfig(): SmsConfig {
  const provider = (process.env.SMS_PROVIDER || '').trim();
  const apiKey = (process.env.SMS_API_KEY || '').trim();
  const senderId = (process.env.SMS_SENDER_ID || '').trim();
  const apiUrl = (process.env.SMS_API_URL || '').trim();

  // Reject AI/Groq keys mistakenly pasted into SMS_API_KEY
  const looksLikeGroqKey = apiKey.startsWith('gsk_');
  const configured = Boolean(apiKey && !looksLikeGroqKey && (apiUrl || provider));

  return {
    provider: provider || 'unconfigured',
    apiKey: looksLikeGroqKey ? '' : apiKey,
    senderId,
    apiUrl,
    configured,
  };
}

export function isSmsGatewayConfigured(): boolean {
  return getSmsConfig().configured;
}

export async function sendOtpSms(
  mobile: string,
  otp: string,
  purpose: 'login' | 'register' | 'reset'
): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const cfg = getSmsConfig();
  if (!cfg.configured) {
    return {
      delivered: false,
      provider: 'demo_unconfigured',
      error: 'No real SMS provider configured (SMS_PROVIDER / SMS_API_KEY / SMS_API_URL).',
    };
  }

  if (!cfg.apiUrl) {
    return {
      delivered: false,
      provider: cfg.provider,
      error: 'SMS_API_URL is required to dispatch OTP via HTTP SMS gateway.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cfg.apiUrl);
    if (parsedUrl.protocol !== 'https:') {
      return { delivered: false, provider: cfg.provider, error: 'SMS_API_URL must use HTTPS.' };
    }
  } catch {
    return { delivered: false, provider: cfg.provider, error: 'Invalid SMS_API_URL format.' };
  }

  const message = `Your AquaFarm AI ${purpose} verification OTP is ${otp}. Valid for 5 minutes. Do not share this code.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        to: `+91${mobile}`,
        mobile,
        senderId: cfg.senderId || undefined,
        message,
        otp,
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      return { delivered: false, provider: cfg.provider, error: `SMS gateway returned HTTP ${resp.status}.` };
    }
    return { delivered: true, provider: cfg.provider };
  } catch {
    return { delivered: false, provider: cfg.provider, error: 'Failed to reach configured SMS gateway.' };
  } finally {
    clearTimeout(timer);
  }
}
