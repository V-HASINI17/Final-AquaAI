import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { Language } from '../../shared/types';

type Listener = () => void;

const MAX_CACHE_ENTRIES = 3000;
const translationCache = new Map<string, string>();
const inFlight = new Set<string>();
const failedAt = new Map<string, number>();
const listeners = new Set<Listener>();

const RETRY_COOLDOWN_MS = 15000;
const UNIT_TOKENS_RE =
  /^(pH|DO|TAN|mg\/L|ppm|ppt|kg|g|hPa|km\/h|hrs?|m\/s|°C|₹|W|R|N|S|E|NE|NW|SE|SW|NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|PDF|JPG|PNG|AI|OTP|SMS)$/i;

const pendingQueues: Record<Language, Set<string>> = {
  en: new Set<string>(),
  te: new Set<string>(),
};
const flushTimers: Record<Language, number | null> = {
  en: null,
  te: null,
};

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function cacheKey(target: Language, text: string): string {
  return `${target}::${text}`;
}

function setCached(target: Language, source: string, translated: string) {
  const key = cacheKey(target, source);
  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = translationCache.keys().next().value;
    if (oldest) translationCache.delete(oldest);
  }
  translationCache.set(key, translated);
}

export function needsDynamicTranslation(text: string, target: Language): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  if (!/[A-Za-z\u0C00-\u0C7F]/.test(trimmed)) return false;
  if (UNIT_TOKENS_RE.test(trimmed)) return false;

  if (target === 'te') {
    const stripped = trimmed.replace(/\b(pH|DO|TAN|mg|L|ppm|ppt|kg|hPa|km|hrs?|PDF|JPG|PNG|AI|OTP|SMS|NH|AP|TS)\b/gi, '');
    // Already Telugu without remaining Latin words
    if (/[\u0C00-\u0C7F]/.test(trimmed) && !/[A-Za-z]{2,}/.test(stripped)) return false;
    return /[A-Za-z]{2,}/.test(stripped) || (/^[A-Za-z]$/.test(trimmed) && !UNIT_TOKENS_RE.test(trimmed));
  }

  // Target is English: only translate if Telugu script is present
  return /[\u0C00-\u0C7F]/.test(trimmed);
}

function getAuthTokenAvailable(): boolean {
  try {
    return Boolean(window.localStorage.getItem('aquafarm_token'));
  } catch {
    return false;
  }
}

async function flushQueue(target: Language) {
  flushTimers[target] = null;
  if (!getAuthTokenAvailable()) {
    pendingQueues[target].clear();
    return;
  }

  const batch = Array.from(pendingQueues[target]).slice(0, 35);
  for (const item of batch) pendingQueues[target].delete(item);
  if (batch.length === 0) return;

  const keys = batch.map((t) => cacheKey(target, t));
  keys.forEach((k) => inFlight.add(k));

  try {
    const res = await apiRequest<{ translations: string[] }>('/api/translate', {
      method: 'POST',
      body: JSON.stringify({ targetLanguage: target, texts: batch }),
    });
    if (Array.isArray(res.translations) && res.translations.length === batch.length) {
      for (let i = 0; i < batch.length; i++) {
        const translated = typeof res.translations[i] === 'string' && res.translations[i].trim()
          ? res.translations[i]
          : batch[i];
        setCached(target, batch[i], translated);
        failedAt.delete(keys[i]);
      }
      notifyListeners();
    }
  } catch {
    const now = Date.now();
    keys.forEach((k) => failedAt.set(k, now));
  } finally {
    keys.forEach((k) => inFlight.delete(k));
    if (pendingQueues[target].size > 0 && flushTimers[target] === null) {
      flushTimers[target] = window.setTimeout(() => void flushQueue(target), 80);
    }
  }
}

export function requestDynamicTranslation(text: string, target: Language): string {
  if (!text || !needsDynamicTranslation(text, target)) return text;
  const key = cacheKey(target, text);
  const cached = translationCache.get(key);
  if (cached !== undefined) return cached;

  const lastFail = failedAt.get(key);
  if (lastFail && Date.now() - lastFail < RETRY_COOLDOWN_MS) return text;

  if (!inFlight.has(key) && getAuthTokenAvailable()) {
    pendingQueues[target].add(text);
    if (flushTimers[target] === null) {
      flushTimers[target] = window.setTimeout(() => void flushQueue(target), 60);
    }
  }
  return text;
}

export async function translateTextNow(text: string, target: Language): Promise<string> {
  if (!text || !needsDynamicTranslation(text, target)) return text;
  const key = cacheKey(target, text);
  const cached = translationCache.get(key);
  if (cached !== undefined) return cached;
  if (!getAuthTokenAvailable()) return text;

  try {
    const res = await apiRequest<{ translations: string[] }>('/api/translate', {
      method: 'POST',
      body: JSON.stringify({ targetLanguage: target, texts: [text] }),
    });
    const out = res.translations?.[0]?.trim() ? res.translations[0] : text;
    setCached(target, text, out);
    notifyListeners();
    return out;
  } catch {
    return text;
  }
}

export function useDynamicText(text: string | null | undefined, target: Language): string {
  const safe = text ?? '';
  const [, setTick] = useState(0);

  useEffect(() => {
    const onUpdate = () => setTick((n) => n + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  if (!safe) return '';
  return requestDynamicTranslation(safe, target);
}

export function useDynamicTexts(texts: string[], target: Language): string[] {
  const [, setTick] = useState(0);

  useEffect(() => {
    const onUpdate = () => setTick((n) => n + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  return texts.map((item) => (item ? requestDynamicTranslation(item, target) : ''));
}
