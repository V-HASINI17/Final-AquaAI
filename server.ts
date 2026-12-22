import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import {
  WATER_PARAMS,
  generateId,
  isValidHttpUrl,
  normalizeUnit,
  verifyPassword,
} from './server/store.js';
import {
  connectDatabase,
  disconnectDatabase,
  getMongoStatus,
  isMongoConfigured,
  isMongoConnected,
} from './server/db.js';
import {
  isJwtEnvConfigured,
  revokeAccessToken,
  signAccessToken,
  verifyAccessToken,
} from './server/jwt.js';
import { repo, seedMongoIfEmpty } from './server/repository.js';
import {
  analyzeWaterQualityWithGemini,
  chatWithAssistantGemini,
  classifyGeminiError,
  extractWaterReportWithGemini,
  isGeminiConfigured,
  parseDailyLogVoiceWithGemini,
  parseGenericFormVoiceWithGemini,
  parseWaterReportVoiceWithGemini,
  translateTextsWithGemini,
  type AssistantWeatherContext,
} from './server/gemini.js';
import { getSmsConfig, isSmsGatewayConfigured, sendOtpSms } from './server/sms.js';
import type {
  DailyLog,
  ExpertContact,
  ExpertRequest,
  GovScheme,
  Language,
  MarketPrice,
  NearbyCategory,
  NearbyResponse,
  NearbyService,
  Pond,
  SpeciesType,
  User,
  WaterMeasurements,
  WaterParamKey,
  WaterReport,
  WeatherResponse,
} from './shared/types.js';
import { getPondAdvisory, PondInput, LabReportInput } from "./src/utils/fishEngine.js";
// import { getPrawnAdvisory } from "./src/utils/prawnEngine.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Allowlisted CORS origins — never use wildcard '*' on authenticated endpoints.
const allowedOrigins = new Set<string>([
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
]);
for (const raw of [process.env.CLIENT_URL, process.env.APP_URL]) {
  if (raw) {
    raw
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean)
      .forEach((origin) => allowedOrigins.add(origin));
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.has(normalized)) {
        callback(null, true);
        return;
      }
      // Allow same-host AI Studio / Cloud Run preview domains via https
      try {
        const parsed = new URL(normalized);
        if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) {
          callback(null, true);
          return;
        }
      } catch {
        // reject malformed origins
      }
      callback(new Error('CORS origin not allowed'));
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '12mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

interface AuthedRequest extends Request {
  user?: User;
  token?: string;
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = getBearerToken(req);
  const payload = verifyAccessToken(token);
  if (!payload || !token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = await repo.findUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found or session expired. Please sign in again.' });
    return;
  }
  req.user = user;
  req.token = token;
  next();
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  await requireAuth(req, res, async () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

// Wrap async route handlers cleanly so Express 4 always forwards rejections
const asyncHandler =
  (fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthedRequest, res, next)).catch(next);
  };

function cleanString(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanMobile(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[^0-9]/g, '').slice(-10);
}

function maskMobile(mobile: string): string {
  if (mobile.length < 4) return mobile;
  return `XXXXXX${mobile.slice(-4)}`;
}

function safeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

// Lightweight in-memory rate limiter (no external packages needed)
function createRateLimiter(options: { windowMs: number; max: number; messageEn: string; messageTe: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    // Periodically prune expired entries to keep memory bounded
    if (hits.size > 500) {
      for (const [key, entry] of hits.entries()) {
        if (entry.resetAt <= now) hits.delete(key);
      }
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const userKey = (req as Request & { user?: User }).user?.id || '';
    const key = `${ip}:${userKey}`;
    const existing = hits.get(key);
    if (!existing || existing.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    if (existing.count >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      const lang: Language = req.body?.language === 'te' ? 'te' : 'en';
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: lang === 'te' ? options.messageTe : options.messageEn,
        code: 'RATE_LIMITED',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

const authRateLimit = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  messageEn: 'Too many requests. Please wait a few minutes before trying again.',
  messageTe: 'చాలా సార్లు ప్రయత్నించారు. దయచేసి కొద్ది నిమిషాలు ఆగి మళ్లీ ప్రయత్నించండి.',
});

const aiRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  messageEn: 'Too many requests in a minute. Please pause briefly and try again.',
  messageTe: 'ఒక్క నిమిషంలో చాలా అభ్యర్థనలు వచ్చాయి. కొద్దిసేపు ఆగి మళ్లీ ప్రయత్నించండి.',
});

const voiceRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 18,
  messageEn: 'Too many voice requests right now. Please wait a moment and try again.',
  messageTe: 'ప్రస్తుతం చాలా వాయిస్ అభ్యర్థనలు వచ్చాయి. కొద్దిసేపు ఆగి మళ్లీ ప్రయత్నించండి.',
});

function hasValidReportMagicBytes(base64Data: string, mimeType: string): boolean {
  try {
    const clean = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const head = Buffer.from(clean.slice(0, 24), 'base64');
    if (mimeType === 'application/pdf') {
      return head.length >= 4 && head.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (mimeType === 'image/jpeg') {
      return head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        head.length >= 8 &&
        head[0] === 0x89 &&
        head[1] === 0x50 &&
        head[2] === 0x4e &&
        head[3] === 0x47
      );
    }
    return false;
  } catch {
    return false;
  }
}

function dedupeTranscriptText(raw: string): string {
  const cleaned = cleanString(raw, 1200).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  // Collapse immediate phrase loops common in noisy Whisper recordings
  const parts = cleaned.split(/(?<=[.!?।])\s+/);
  const out: string[] = [];
  for (const p of parts) {
    const trimmed = p.trim();
    if (!trimmed) continue;
    if (out.length > 0 && out[out.length - 1].toLowerCase() === trimmed.toLowerCase()) continue;
    out.push(trimmed);
  }
  return out.join(' ');
}

function formatGeminiErrorResponse(err: unknown, language: Language, fallbackEn: string, fallbackTe: string) {
  const classified = classifyGeminiError(err);
  if (classified.code === 'GEMINI_RATE_LIMIT') {
    return {
      status: 429,
      error:
        language === 'te'
          ? 'AI సేవ ప్రస్తుతం బిజీగా ఉంది. దయచేసి కొద్దిసేపు ఆగి మళ్లీ ప్రయత్నించండి.'
          : 'AI service is temporarily busy. Please wait a moment and try again.',
      code: classified.code,
    };
  }
  if (classified.code === 'GEMINI_TIMEOUT') {
    return {
      status: 504,
      error:
        language === 'te'
          ? 'AI సమాధానం ఆలస్యమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.'
          : 'The AI request took too long. Please try again.',
      code: classified.code,
    };
  }
  if (classified.code === 'GEMINI_NOT_CONFIGURED' || classified.code === 'GEMINI_AUTH') {
    return {
      status: 503,
      error:
        language === 'te'
          ? 'AI సేవ ప్రస్తుతం అందుబాటులో లేదు. దయచేసి చేతితో నమోదు చేయండి లేదా తర్వాత ప్రయత్నించండి.'
          : 'AI service is currently unavailable. Please enter values manually or try again later.',
      code: classified.code,
    };
  }
  return {
    status: 502,
    error: language === 'te' ? fallbackTe : fallbackEn,
    code: classified.code,
  };
}

function isValidDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= daysInMonth[month - 1];
}

function parseAssistantWeatherContext(value: unknown): AssistantWeatherContext | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const location = cleanString(raw.location, 120);
  const sourceLabel = cleanString(raw.sourceLabel, 120);
  const updatedAt = cleanString(raw.updatedAt, 40);
  if (!location || !sourceLabel || !updatedAt) return undefined;

  const currentRaw =
    raw.current && typeof raw.current === 'object' && !Array.isArray(raw.current)
      ? (raw.current as Record<string, unknown>)
      : undefined;
  const tempC = safeNumber(currentRaw?.tempC);
  const rainfallMm = safeNumber(currentRaw?.rainfallMm);
  const windKmph = safeNumber(currentRaw?.windKmph);
  const condition = cleanString(currentRaw?.condition, 80);
  const current =
    tempC !== null && rainfallMm !== null && windKmph !== null && condition
      ? { tempC, rainfallMm, windKmph, condition }
      : undefined;

  const forecast = Array.isArray(raw.forecast)
    ? raw.forecast.slice(0, 2).flatMap((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
        const day = item as Record<string, unknown>;
        const date = cleanString(day.date, 20);
        const tempMin = safeNumber(day.tempMin);
        const tempMax = safeNumber(day.tempMax);
        const rainChancePct = safeNumber(day.rainChancePct);
        const dayRainfallMm = safeNumber(day.rainfallMm);
        const dayCondition = cleanString(day.condition, 80);
        if (
          !date ||
          tempMin === null ||
          tempMax === null ||
          rainChancePct === null ||
          dayRainfallMm === null ||
          !dayCondition
        ) {
          return [];
        }
        return [{
          date,
          tempMin,
          tempMax,
          rainChancePct,
          rainfallMm: dayRainfallMm,
          condition: dayCondition,
        }];
      })
    : [];

  return { location, sourceLabel, updatedAt, current, forecast };
}

// Allowlisted official Indian government domains for scheduled link checks
const ALLOWED_SCHEME_HOSTS = new Set([
  'pmmsy.dof.gov.in',
  'nfdp.dof.gov.in',
  'dof.gov.in',
  'fidf.in',
  'www.fidf.in',
  'nfdb.gov.in',
  'www.nfdb.gov.in',
  'fisheries.ap.gov.in',
  'caa.gov.in',
  'www.caa.gov.in',
  'mpeda.gov.in',
  'www.mpeda.gov.in',
]);

async function checkOfficialSchemeUrl(rawUrl: string): Promise<{ ok: boolean; status: number | null }> {
  if (!rawUrl || !isValidHttpUrl(rawUrl)) return { ok: false, status: null };
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, status: null };
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_SCHEME_HOSTS.has(parsed.hostname.toLowerCase())) {
    return { ok: false, status: null };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    let resp = await fetch(parsed.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    });
    if (resp.status === 405 || resp.status === 501) {
      resp = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
    }
    const ok = resp.status >= 200 && resp.status < 400;
    return { ok, status: resp.status };
  } catch {
    return { ok: false, status: null };
  } finally {
    clearTimeout(timer);
  }
}

async function verifyOfficialSchemeLinks(): Promise<{ checked: number; lastVerifiedAt: string }> {
  const checkedAt = new Date().toISOString();
  const schemes = await repo.listSchemes();
  let checked = 0;
  for (const scheme of schemes) {
    if (!scheme.officialUrl) continue;
    const result = await checkOfficialSchemeUrl(scheme.officialUrl);
    const patch: Partial<GovScheme> = {
      httpStatus: result.status,
      lastVerifiedAt: checkedAt,
    };
    if (result.status !== null) {
      patch.linkVerified = result.ok;
      patch.status = result.ok ? 'active' : 'verify';
    }
    await repo.updateScheme(scheme.id, patch);
    checked += 1;
  }
  await repo.setLastSchemeCheckAt(checkedAt);
  return { checked, lastVerifiedAt: checkedAt };
}

// =========================================================================
// HEALTH CHECK
// =========================================================================

app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    const dbStatus = getMongoStatus();
    const adminConfigured = await repo.isAdminConfigured();
    const smsCfg = getSmsConfig();
    res.json({
      ok: true,
      db: dbStatus.mode,
      dbName: dbStatus.dbName,
      dbConfigured: dbStatus.configured,
      dbConnected: dbStatus.connected,
      jwtEnvConfigured: isJwtEnvConfigured(),
      geminiConfigured: isGeminiConfigured(),
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      weatherApiConfigured: true,
      weatherProvider: process.env.WEATHER_API_KEY?.trim() ? 'openweathermap' : 'open-meteo',
      nearbyApiConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
      marketApiConfigured: Boolean(process.env.DATA_GOV_IN_API_KEY?.trim()),
      smsGatewayConfigured: smsCfg.configured,
      smsProvider: smsCfg.provider,
      supabaseConfigured: Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_PUBLISHABLE_KEY?.trim()),
      firebaseConfigured: Boolean(process.env.FIREBASE_API_KEY?.trim() && process.env.FIREBASE_PROJECT_ID?.trim()),
      adminConfigured,
      nodeEnv: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString(),
    });
  })
);

// =========================================================================
// AUTH ROUTES (JWT BEARER + MONGODB + MOBILE OTP)
// =========================================================================

app.get(
  '/api/auth/admin-status',
  asyncHandler(async (_req, res) => {
    res.json({
      configured: await repo.isAdminConfigured(),
      envConfigured: repo.isAdminEnvConfigured(),
    });
  })
);

app.post(
  '/api/auth/admin-setup',
  asyncHandler(async (req, res) => {
    const password = cleanString(req.body?.password, 128);
    if (password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
      return;
    }
    const claimed = await repo.claimInitialAdminPassword(password);
    if (!claimed) {
      res.status(409).json({ error: 'Admin access is already configured.' });
      return;
    }
    const adminUser = await repo.getAdminUser();
    const token = signAccessToken(adminUser);
    res.json({ token, user: adminUser });
  })
);

const ADMIN_MAX_FAILED_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;
const adminLoginAttempts = new Map<string, { fails: number; lockedUntil: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

app.post(
  '/api/auth/admin-login',
  asyncHandler(async (req, res) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const record = adminLoginAttempts.get(ip);
    if (record && record.lockedUntil > now) {
      const retryAfterSec = Math.max(1, Math.ceil((record.lockedUntil - now) / 1000));
      const retryAfterMin = Math.ceil(retryAfterSec / 60);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many failed administrator login attempts. Try again in ${retryAfterMin} minute(s).`,
        code: 'ADMIN_LOCKED',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    if (!(await repo.isAdminConfigured())) {
      res.status(400).json({ error: 'Admin password is not configured yet. Please complete first-run setup.' });
      return;
    }
    const password = cleanString(req.body?.password, 128);
    if (!(await repo.verifyAdminPasscode(password))) {
      const fails = (record && record.lockedUntil <= now ? 0 : record?.fails || 0) + 1;
      if (fails >= ADMIN_MAX_FAILED_ATTEMPTS) {
        const lockedUntil = now + ADMIN_LOCKOUT_MS;
        adminLoginAttempts.set(ip, { fails, lockedUntil });
        const retryAfterSec = Math.ceil(ADMIN_LOCKOUT_MS / 1000);
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: 'Too many failed administrator login attempts. Access is temporarily locked for 15 minutes.',
          code: 'ADMIN_LOCKED',
          retryAfterSeconds: retryAfterSec,
        });
        return;
      }
      adminLoginAttempts.set(ip, { fails, lockedUntil: 0 });
      const remaining = ADMIN_MAX_FAILED_ATTEMPTS - fails;
      res.status(401).json({
        error: `Invalid administrator password. ${remaining} attempt(s) remaining before temporary lockout.`,
        code: 'INVALID_ADMIN_PASSWORD',
        attemptsRemaining: remaining,
      });
      return;
    }
    adminLoginAttempts.delete(ip);
    const adminUser = await repo.getAdminUser();
    const token = signAccessToken(adminUser);
    await repo.logActivity(adminUser.id, adminUser.name, 'admin', 'Admin sign-in', 'Opened protected admin dashboard.');
    res.json({ token, user: adminUser });
  })
);

app.post(
  '/api/auth/register',
  authRateLimit,
  asyncHandler(async (req, res) => {
    const name = cleanString(req.body?.name, 100);
    const mobile = cleanMobile(req.body?.mobile);
    const state = cleanString(req.body?.state, 80) || 'Andhra Pradesh';
    const district = cleanString(req.body?.district, 80);
    const locality = cleanString(req.body?.locality, 80);
    const password = cleanString(req.body?.password, 128);
    const preferredLanguage: Language = req.body?.preferredLanguage === 'en' ? 'en' : 'te';
    const verificationToken = cleanString(req.body?.verificationToken, 120);

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter a valid farmer name.', code: 'INVALID_NAME' });
      return;
    }
    if (mobile.length !== 10 || !/^[6-9]\d{9}$/.test(mobile)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.', code: 'INVALID_MOBILE' });
      return;
    }
    if (!district) {
      res.status(400).json({ error: 'Please select or enter your district.', code: 'INVALID_DISTRICT' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Please choose a password of at least 6 characters.', code: 'INVALID_PASSWORD' });
      return;
    }

    // If a verification token is supplied, validate and consume it.
    if (verificationToken) {
      const ok = await repo.consumeVerificationToken(mobile, 'register', verificationToken);
      if (!ok) {
        res.status(401).json({ error: 'Mobile OTP verification expired or is invalid. Please verify again.', code: 'OTP_INVALID' });
        return;
      }
    }

    const existing = await repo.findFarmerByMobile(mobile);
    if (existing) {
      res.status(409).json({ error: 'A farmer account with this mobile number already exists.', code: 'DUPLICATE_MOBILE' });
      return;
    }

    const user = await repo.createFarmer({
      name,
      mobile,
      state,
      district,
      locality,
      password,
      preferredLanguage,
    });
    const token = signAccessToken(user);
    res.status(201).json({ token, user });
  })
);

app.post(
  '/api/auth/login',
  authRateLimit,
  asyncHandler(async (req, res) => {
    const mobile = cleanMobile(req.body?.mobile);
    const password = cleanString(req.body?.password, 128);

    const user = await repo.findFarmerByMobile(mobile);
    if (!user || !user.passwordHash || !user.passwordSalt) {
      res.status(401).json({ error: 'Invalid mobile number or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }
    if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid mobile number or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }

    const safeUser: User = {
      id: user.id,
      name: user.name,
      mobile: user.mobile,
      state: user.state,
      district: user.district,
      locality: user.locality,
      location: user.location,
      preferredLanguage: user.preferredLanguage,
      role: user.role,
      createdAt: user.createdAt,
    };
    const token = signAccessToken(safeUser);
    await repo.logActivity(safeUser.id, safeUser.name, 'farmer', 'Farmer sign-in', 'Signed in via mobile number.');
    res.json({ token, user: safeUser });
  })
);

app.post(
  '/api/auth/otp/send',
  authRateLimit,
  asyncHandler(async (req, res) => {
    const mobile = cleanMobile(req.body?.mobile);
    const rawPurpose = cleanString(req.body?.purpose, 20);
    const purpose: 'login' | 'register' | 'reset' =
      rawPurpose === 'register' || rawPurpose === 'reset' ? rawPurpose : 'login';

    if (mobile.length !== 10 || !/^[6-9]\d{9}$/.test(mobile)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.', code: 'INVALID_MOBILE' });
      return;
    }

    const existing = await repo.findFarmerByMobile(mobile);
    if (purpose === 'register' && existing) {
      res.status(409).json({ error: 'This mobile number is already registered. Please sign in.', code: 'DUPLICATE_MOBILE' });
      return;
    }
    if ((purpose === 'login' || purpose === 'reset') && !existing) {
      res.status(404).json({ error: 'No registered farmer account found for this mobile number.', code: 'ACCOUNT_NOT_FOUND' });
      return;
    }

    const issued = await repo.issueOtp(mobile, purpose);
    if (!issued.ok) {
      res.status(429).json({
        error: `Please wait ${issued.waitSec} seconds before requesting a new OTP.`,
        code: 'COOLDOWN',
        resendAfterSec: issued.waitSec,
      });
      return;
    }

    const smsGatewayConfigured = isSmsGatewayConfigured();
    let smsDelivered = false;
    let smsNotice: string | undefined;
    if (smsGatewayConfigured) {
      const dispatch = await sendOtpSms(mobile, issued.otp, purpose);
      smsDelivered = dispatch.delivered;
      if (!dispatch.delivered) {
        smsNotice = dispatch.error;
      }
    }
    res.json({
      ok: true,
      maskedMobile: `+91 ${maskMobile(mobile)}`,
      expiresInSec: issued.expiresInSec,
      resendAfterSec: issued.resendAfterSec,
      smsGatewayConfigured,
      smsDelivered,
      ...(smsNotice ? { smsNotice } : {}),
      ...(smsDelivered ? {} : { verificationCode: issued.otp }),
    });
  })
);

app.post(
  '/api/auth/otp/verify',
  asyncHandler(async (req, res) => {
    const mobile = cleanMobile(req.body?.mobile);
    const rawPurpose = cleanString(req.body?.purpose, 20);
    const purpose: 'login' | 'register' | 'reset' =
      rawPurpose === 'register' || rawPurpose === 'reset' ? rawPurpose : 'login';
    const otp = cleanString(req.body?.otp, 10).replace(/[^0-9]/g, '');

    if (mobile.length !== 10 || otp.length !== 6) {
      res.status(400).json({ error: 'Please enter the 6-digit OTP sent to your mobile number.', code: 'INVALID_OTP' });
      return;
    }

    const result = await repo.verifyOtp(mobile, purpose, otp);
    if (!result.ok) {
      if (result.code === 'OTP_MISSING') {
        res.status(400).json({ error: 'No active OTP found. Please request a new OTP.', code: result.code });
        return;
      }
      if (result.code === 'OTP_EXPIRED') {
        res.status(400).json({ error: 'OTP expired. Please request a new OTP.', code: result.code });
        return;
      }
      if (result.code === 'OTP_LOCKED') {
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.', code: result.code });
        return;
      }
      res.status(401).json({
        error: 'Incorrect OTP. Please check the 6-digit code and try again.',
        code: result.code,
        remainingAttempts: result.remainingAttempts ?? 0,
      });
      return;
    }

    res.json({ ok: true, verified: true, verificationToken: result.verificationToken, mobile });
  })
);

app.post(
  '/api/auth/otp/login',
  asyncHandler(async (req, res) => {
    const mobile = cleanMobile(req.body?.mobile);
    const verificationToken = cleanString(req.body?.verificationToken, 120);
    if (mobile.length !== 10 || !verificationToken) {
      res.status(400).json({ error: 'Mobile number and verified OTP token are required.' });
      return;
    }
    const valid = await repo.consumeVerificationToken(mobile, 'login', verificationToken);
    if (!valid) {
      res.status(401).json({ error: 'OTP verification expired or invalid. Please request a new OTP.' });
      return;
    }
    const userDoc = await repo.findFarmerByMobile(mobile);
    if (!userDoc) {
      res.status(404).json({ error: 'No farmer account found for this mobile number.' });
      return;
    }
    const user = (await repo.findUserById(userDoc.id))!;
    const token = signAccessToken(user);
    await repo.logActivity(user.id, user.name, 'farmer', 'OTP sign-in', 'Signed in via mobile OTP.');
    res.json({ token, user });
  })
);

app.post(
  '/api/auth/forgot-password',
  asyncHandler(async (req, res) => {
    const mobile = cleanMobile(req.body?.mobile);
    const verificationToken = cleanString(req.body?.verificationToken, 120);
    const newPassword = cleanString(req.body?.newPassword, 128);
    if (mobile.length !== 10 || !verificationToken) {
      res.status(400).json({ error: 'Mobile number and OTP verification are required.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }
    const valid = await repo.consumeVerificationToken(mobile, 'reset', verificationToken);
    if (!valid) {
      res.status(401).json({ error: 'OTP verification expired or invalid. Please request a new OTP.' });
      return;
    }
    const userDoc = await repo.findFarmerByMobile(mobile);
    if (!userDoc) {
      res.status(404).json({ error: 'No farmer account found for this mobile number.' });
      return;
    }
    await repo.updateUserPassword(userDoc.id, newPassword);
    await repo.logActivity(userDoc.id, userDoc.name, 'farmer', 'Password reset', 'Password updated via mobile OTP.');
    res.json({ ok: true });
  })
);

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  revokeAccessToken(getBearerToken(req));
  res.json({ ok: true });
});

app.get('/api/auth/me', asyncHandler(requireAuth), (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.patch(
  '/api/auth/profile',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const patch: Partial<Pick<User, 'name' | 'state' | 'district' | 'locality' | 'preferredLanguage'>> = {};
    if (req.body?.name) patch.name = cleanString(req.body.name, 100);
    if (req.body?.state) patch.state = cleanString(req.body.state, 80);
    if (req.body?.district) patch.district = cleanString(req.body.district, 80);
    if (req.body?.locality !== undefined) patch.locality = cleanString(req.body.locality, 80);
    if (req.body?.preferredLanguage === 'en' || req.body?.preferredLanguage === 'te') {
      patch.preferredLanguage = req.body.preferredLanguage;
    }
    const updated = await repo.updateUserProfile(req.user!.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  })
);

// =========================================================================
// BOOTSTRAP DATA
// =========================================================================

app.get(
  '/api/data/bootstrap',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const isAdmin = user.role === 'admin';

    const [
      ponds,
      reports,
      analyses,
      dailyLogs,
      labs,
      experts,
      marketPrices,
      schemes,
      references,
      calendarTasks,
      adminConfigured,
      lastSchemeCheckAt,
    ] = await Promise.all([
      repo.listPonds(user),
      repo.listReports(user),
      repo.listAnalyses(user),
      repo.listDailyLogs(user),
      repo.listLabs(),
      repo.listExperts(),
      repo.listMarketPrices(),
      repo.listSchemes(),
      repo.listReferences(),
      repo.listCalendarTasks(user),
      repo.isAdminConfigured(),
      repo.getLastSchemeCheckAt(),
    ]);

    let adminData:
      | { farmers: User[]; aiErrors: Awaited<ReturnType<typeof repo.listAiErrors>>; activityLogs: Awaited<ReturnType<typeof repo.listActivityLogs>> }
      | undefined;

    if (isAdmin) {
      const [farmers, aiErrors, activityLogs] = await Promise.all([
        repo.listFarmers(),
        repo.listAiErrors(),
        repo.listActivityLogs(),
      ]);
      adminData = { farmers, aiErrors, activityLogs };
    }

    res.json({
      user,
      ponds,
      reports,
      analyses,
      dailyLogs,
      labs,
      experts,
      marketPrices,
      schemes,
      references,
      calendarTasks,
      ...(adminData ? { adminData } : {}),
      serverCapabilities: {
        geminiConfigured: isGeminiConfigured(),
        marketApiConfigured: Boolean(process.env.DATA_GOV_IN_API_KEY?.trim()),
        mongoConfigured: isMongoConnected() || isMongoConfigured(),
        smsGatewayConfigured: isSmsGatewayConfigured(),
        groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
        weatherApiConfigured: true,
        weatherProvider: process.env.WEATHER_API_KEY?.trim() ? 'openweathermap' : 'open-meteo',
        nearbyApiConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
        supabaseConfigured: Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_PUBLISHABLE_KEY?.trim()),
        firebaseConfigured: Boolean(process.env.FIREBASE_API_KEY?.trim() && process.env.FIREBASE_PROJECT_ID?.trim()),
        adminSetupNeeded: !adminConfigured,
        lastSchemeCheckAt,
      },
    });
  })
);

// =========================================================================
// PUBLIC/AUTHED DIRECTORY READS
// =========================================================================

app.get(
  '/api/experts',
  asyncHandler(requireAuth),
  asyncHandler(async (_req, res) => {
    res.json({ experts: await repo.listExperts() });
  })
);

app.get(
  '/api/labs',
  asyncHandler(requireAuth),
  asyncHandler(async (_req, res) => {
    res.json({ labs: await repo.listLabs() });
  })
);

app.get(
  '/api/schemes',
  asyncHandler(requireAuth),
  asyncHandler(async (_req, res) => {
    res.json({ schemes: await repo.listSchemes() });
  })
);

app.get(
  '/api/market-prices',
  asyncHandler(requireAuth),
  asyncHandler(async (_req, res) => {
    res.json({ prices: await repo.listMarketPrices() });
  })
);

app.get(
  '/api/references',
  asyncHandler(requireAuth),
  asyncHandler(async (_req, res) => {
    res.json({ references: await repo.listReferences() });
  })
);

// =========================================================================
// PONDS CRUD (Ownership Verified)
// =========================================================================

app.get(
  '/api/ponds',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    res.json({ ponds: await repo.listPonds(req.user!) });
  })
);

app.post(
  '/api/ponds',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const name = cleanString(req.body?.name, 80);
    const areaAcres = safeNumber(req.body?.areaAcres);
    const species = req.body?.species;
    const variety = cleanString(req.body?.variety, 80);
    const stockingDate = cleanString(req.body?.stockingDate, 20);
    const initialStockingQty = safeNumber(req.body?.initialStockingQty ?? req.body?.stockingCount);
    const rawStage = cleanString(req.body?.farmingStage, 40);
    const allowedStages: Pond['farmingStage'][] = [
      'preparation',
      'stocking',
      'grow_out',
      'mid_culture',
      'pre_harvest',
      'harvest',
    ];
    const farmingStage: Pond['farmingStage'] = allowedStages.includes(rawStage as Pond['farmingStage'])
      ? (rawStage as Pond['farmingStage'])
      : 'grow_out';

    if (!name || !areaAcres || areaAcres <= 0) {
      res.status(400).json({ error: 'Please provide a valid pond name and area in acres.' });
      return;
    }
    if (species !== 'fish' && species !== 'shrimp') {
      res.status(400).json({ error: 'Please choose either Fish or Shrimp for each pond record.' });
      return;
    }
    if (initialStockingQty !== null && (initialStockingQty < 0 || !Number.isInteger(initialStockingQty))) {
      res.status(400).json({ error: 'Initial stocking quantity must be a non-negative whole number.' });
      return;
    }

    const now = new Date().toISOString();
    const pond: Pond = {
      id: generateId('pond'),
      farmerId: user.id,
      name,
      areaAcres,
      species: species as SpeciesType,
      variety,
      stockingDate,
      initialStockingQty: initialStockingQty === null ? null : Math.round(initialStockingQty),
      farmingStage,
      notes: cleanString(req.body?.notes, 300),
      state: cleanString(req.body?.state, 80),
      district: cleanString(req.body?.district, 80),
      locality: cleanString(req.body?.locality, 80),
      lat: safeNumber(req.body?.lat),
      lng: safeNumber(req.body?.lng),
      createdAt: now,
      updatedAt: now,
    };

    await repo.createPond(pond);
    await repo.logActivity(user.id, user.name, user.role, 'Pond created', `${pond.name} (${pond.species})`);
    res.status(201).json({ pond });
  })
);

app.put(
  '/api/ponds/:id',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const pond = await repo.findPondById(req.params.id);
    if (!pond) {
      res.status(404).json({ error: 'Pond not found.' });
      return;
    }
    if (pond.farmerId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    if (req.body?.species && req.body.species !== 'fish' && req.body.species !== 'shrimp') {
      res.status(400).json({ error: 'Species must be fish or shrimp.' });
      return;
    }

    const patch: Partial<Pond> = { updatedAt: new Date().toISOString() };
    if (req.body?.name) patch.name = cleanString(req.body.name, 80);
    if (req.body?.areaAcres !== undefined) {
      const area = safeNumber(req.body.areaAcres);
      if (area === null || area <= 0) {
        res.status(400).json({ error: 'Pond area must be greater than zero acres.' });
        return;
      }
      patch.areaAcres = area;
    }
    if (req.body?.species) patch.species = req.body.species;
    if (req.body?.variety !== undefined) patch.variety = cleanString(req.body.variety, 80);
    if (req.body?.stockingDate) patch.stockingDate = cleanString(req.body.stockingDate, 20);
    if (req.body?.initialStockingQty !== undefined) {
      const qty = safeNumber(req.body.initialStockingQty);
      if (qty !== null && (qty < 0 || !Number.isInteger(qty))) {
        res.status(400).json({ error: 'Initial stocking quantity must be a non-negative whole number.' });
        return;
      }
      patch.initialStockingQty = qty === null ? null : Math.round(qty);
    }
    if (req.body?.farmingStage) patch.farmingStage = cleanString(req.body.farmingStage, 40) as Pond['farmingStage'];
    if (req.body?.notes !== undefined) patch.notes = cleanString(req.body.notes, 300);
    if (req.body?.state !== undefined) patch.state = cleanString(req.body.state, 80);
    if (req.body?.district !== undefined) patch.district = cleanString(req.body.district, 80);
    if (req.body?.locality !== undefined) patch.locality = cleanString(req.body.locality, 80);
    if (req.body?.lat !== undefined) {
      const nLat = safeNumber(req.body.lat);
      patch.lat = nLat !== null && nLat >= -90 && nLat <= 90 ? nLat : null;
    }
    if (req.body?.lng !== undefined) {
      const nLng = safeNumber(req.body.lng);
      patch.lng = nLng !== null && nLng >= -180 && nLng <= 180 ? nLng : null;
    }

    const updated = await repo.updatePond(pond.id, patch);
    res.json({ pond: updated });
  })
);

app.delete(
  '/api/ponds/:id',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const pond = await repo.findPondById(req.params.id);
    if (!pond) {
      res.status(404).json({ error: 'Pond not found.' });
      return;
    }
    if (pond.farmerId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    await repo.deletePond(pond.id);
    await repo.logActivity(user.id, user.name, user.role, 'Pond deleted', pond.name);
    res.json({ ok: true });
  })
);

// =========================================================================
// WATER REPORT EXTRACTION (GEMINI VISION) & SAVE
// =========================================================================

app.get(
  '/api/reports',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    res.json({ reports: await repo.listReports(req.user!) });
  })
);

app.post(
  '/api/reports/extract',
  asyncHandler(requireAuth),
  aiRateLimit,
  asyncHandler(async (req, res) => {
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';
    try {
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      const mimeType = cleanString(req.body?.mimeType, 60).toLowerCase();
      const fileName = cleanString(req.body?.fileName, 120) || 'report';

      const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!allowed.includes(mimeType)) {
        res.status(400).json({
          error:
            language === 'te'
              ? 'ఈ ఫైల్ ఫార్మాట్ అనుమతించబడదు. దయచేసి PDF, JPG, JPEG లేదా PNG అప్‌లోడ్ చేయండి.'
              : 'Unsupported file format. Please upload PDF, JPG, JPEG, or PNG.',
        });
        return;
      }
      if (!base64Data || base64Data.length > 11_000_000) {
        res.status(400).json({
          error:
            language === 'te'
              ? 'ఫైల్ ఖాళీగా ఉంది లేదా 8 MB పరిమితి దాటింది.'
              : 'File is empty or exceeds the 8 MB limit.',
        });
        return;
      }

      const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      if (!hasValidReportMagicBytes(cleanBase64, normalizedMime)) {
        res.status(400).json({
          error:
            language === 'te'
              ? 'ఎంచుకున్న ఫైల్ చెల్లుబాటు అయ్యే PDF/JPG/PNG నివేదికగా కనిపించడం లేదు. దయచేసి సరైన ఫైల్‌ను ఎంచుకోండి.'
              : 'The selected file does not appear to be a valid PDF, JPG, or PNG document.',
        });
        return;
      }

      if (!isGeminiConfigured()) {
        res.status(503).json({
          error:
            language === 'te'
              ? 'రిపోర్ట్ చదివే AI సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు. దయచేసి విలువలను చేతితో నమోదు చేయండి.'
              : 'Report extraction AI service is not configured on this server. Please enter values manually.',
          code: 'GEMINI_NOT_CONFIGURED',
        });
        return;
      }

      const extracted = await extractWaterReportWithGemini({
        base64Data: cleanBase64,
        mimeType: normalizedMime,
        fileName,
      });

      res.json({ extracted, extractionMethod: 'gemini_vision' });
    } catch (err) {
      console.error('Report extraction error:', err instanceof Error ? err.message : 'unknown');
      const mapped = formatGeminiErrorResponse(
        err,
        language,
        'Could not read this file automatically. Please upload a clearer photo/PDF or enter measurements manually.',
        'ఈ ఫైల్‌ను స్వయంచాలకంగా చదవలేకపోయాము. దయచేసి స్పష్టమైన ఫోటో/PDF అప్‌లోడ్ చేయండి లేదా చేతితో విలువలు నమోదు చేయండి.'
      );
      res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
    }
  })
);

app.post(
  '/api/reports',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const pondId = cleanString(req.body?.pondId, 60);
    const pond = await repo.findPondById(pondId);
    if (!pond || (pond.farmerId !== user.id && user.role !== 'admin')) {
      res.status(404).json({ error: 'Please select one of your saved ponds.' });
      return;
    }
    if (req.body?.confirmed !== true) {
      res.status(400).json({ error: 'Please review and confirm measurements before saving.' });
      return;
    }
    const testingDate = cleanString(req.body?.testingDate, 20);
    if (!isValidDateOnly(testingDate)) {
      res.status(400).json({ error: 'Please enter a valid test date from the laboratory report.' });
      return;
    }

    const rawMeas = req.body?.measurements || {};
    const validated = {} as WaterMeasurements;
    for (const key of WATER_PARAMS) {
      const item = rawMeas[key] || {};
      const num = safeNumber(item.value);
      const unit = normalizeUnit(cleanString(item.unit, 20), key);
      if (key === 'ph' && num !== null && (num < 0 || num > 14)) {
        res.status(400).json({ error: 'pH must be between 0 and 14.' });
        return;
      }
      if (num !== null && num < 0) {
        res.status(400).json({ error: `Invalid negative value for ${key}.` });
        return;
      }
      const allowedConf = ['high', 'medium', 'low', 'missing'];
      const confidence =
        num === null
          ? 'missing'
          : allowedConf.includes(item.confidence)
          ? item.confidence
          : 'high';
      validated[key] = {
        value: num,
        unit: unit || (key === 'salinity' ? 'ppt' : key === 'temperature' ? '°C' : key === 'ph' ? 'pH' : 'mg/L'),
        confidence,
      };
    }

    const extractionMethod: WaterReport['extractionMethod'] =
      req.body?.extractionMethod === 'gemini_vision'
        ? 'gemini_vision'
        : req.body?.extractionMethod === 'voice_confirmed'
        ? 'voice_confirmed'
        : 'manual_entry';

    const report: WaterReport = {
      id: generateId('rep'),
      farmerId: user.id,
      pondId: pond.id,
      testingDate,
      reportRef: cleanString(req.body?.reportRef, 60) || `WR-${Date.now().toString().slice(-5)}`,
      labName: cleanString(req.body?.labName, 120) || 'Farmer Confirmed Entry',
      sourceFileName: cleanString(req.body?.sourceFileName, 120) || undefined,
      extractionMethod,
      confirmed: true,
      measurements: validated,
      createdAt: new Date().toISOString(),
    };

    await repo.createReport(report);
    await repo.logActivity(user.id, user.name, user.role, 'Water report confirmed', `${pond.name} — ${report.reportRef}`);
    res.status(201).json({ report });
  })
);

// =========================================================================
// SPECIES-SPECIFIC WATER QUALITY ANALYSIS
// =========================================================================

app.post(
  '/api/analysis',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const reportId = cleanString(req.body?.reportId, 60);
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';

    const report = await repo.findReportById(reportId);
    if (!report || (report.farmerId !== user.id && user.role !== 'admin')) {
      res.status(404).json({ error: 'Water report not found.' });
      return;
    }
    const pond = await repo.findPondById(report.pondId);
    if (!pond) {
      res.status(404).json({ error: 'Associated pond not found.' });
      return;
    }

    const fallbackAnalysis = await repo.buildDeterministicAnalysis(user.id, pond, report, language);
    const allRefs = await repo.listReferences();
    const speciesReferences = allRefs.filter((r) => r.species === pond.species);
    const recentLogs = await repo.listRecentPondLogs(pond.id, 5);

    if (isGeminiConfigured()) {
      try {
        const aiResult = await analyzeWaterQualityWithGemini({
          pond,
          report,
          comparisons: fallbackAnalysis.comparisons,
          speciesReferences,
          recentLogs,
          language,
        });

        const analysis = {
          ...fallbackAnalysis,
          ...aiResult,
          expertEscalation: {
            recommended: fallbackAnalysis.expertEscalation.recommended || aiResult.expertEscalation.recommended,
            urgency:
              fallbackAnalysis.expertEscalation.urgency === 'urgent'
                ? 'urgent'
                : aiResult.expertEscalation.urgency,
            reason: aiResult.expertEscalation.reason || fallbackAnalysis.expertEscalation.reason,
          },
          aiEngine: 'gemini' as const,
        };
        await repo.createAnalysis(analysis);
        await repo.logActivity(user.id, user.name, user.role, 'Water analysis generated', `${pond.name} (${pond.species})`);
        res.json({ analysis });
        return;
      } catch (err) {
        console.error('Gemini analysis fallback triggered:', err);
        await repo.createAnalysis(fallbackAnalysis);
        res.json({
          analysis: fallbackAnalysis,
          warning:
            language === 'te'
              ? 'AI వివరణ సేవలో తాత్కాలిక సమస్య ఉంది; ధృవీకరించిన ప్రమాణ తనిఖీ చూపించబడుతోంది.'
              : 'AI explanation service had a temporary issue; showing reference-range evaluation.',
        });
        return;
      }
    }

    await repo.createAnalysis(fallbackAnalysis);
    res.json({
      analysis: fallbackAnalysis,
      warning:
        language === 'te'
          ? 'AI సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు; ప్రమాణ పరిధుల తనిఖీ చూపించబడుతోంది.'
          : 'Live AI service is not configured on this server; showing reference-range evaluation.',
    });
  })
);

// =========================================================================
// DAILY POND ACTIVITY RECORDS
// =========================================================================

app.get(
  '/api/daily-logs',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    res.json({ dailyLogs: await repo.listDailyLogs(req.user!) });
  })
);

app.post(
  '/api/daily-logs',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const pondId = cleanString(req.body?.pondId, 60);
    const pond = await repo.findPondById(pondId);
    if (!pond || (pond.farmerId !== user.id && user.role !== 'admin')) {
      res.status(404).json({ error: 'Please select one of your ponds.' });
      return;
    }

    const feedQuantityKg = safeNumber(req.body?.feedQuantityKg);
    const feedingFrequency = safeNumber(req.body?.feedingFrequency ?? req.body?.feedFrequency);
    const mortalityCount = safeNumber(req.body?.mortalityCount);
    const avgBodyWeightGrams = safeNumber(req.body?.avgBodyWeightGrams ?? req.body?.avgBodyWeightG);
    const aeratorHours = safeNumber(req.body?.aeratorHours);
    const waterExchangePct = safeNumber(req.body?.waterExchangePct);

    if (feedQuantityKg === null || feedQuantityKg < 0) {
      res.status(400).json({ error: 'Please enter a valid feed quantity (kg).' });
      return;
    }
    if (feedingFrequency === null || feedingFrequency < 0 || feedingFrequency > 24) {
      res.status(400).json({ error: 'Please enter a valid feeding frequency.' });
      return;
    }
    if (mortalityCount === null || mortalityCount < 0) {
      res.status(400).json({ error: 'Please enter a valid mortality count.' });
      return;
    }
    if (aeratorHours === null || aeratorHours < 0 || aeratorHours > 24) {
      res.status(400).json({ error: 'Aerator hours must be between 0 and 24.' });
      return;
    }
    if (waterExchangePct === null || waterExchangePct < 0 || waterExchangePct > 100) {
      res.status(400).json({ error: 'Water exchange must be between 0% and 100%.' });
      return;
    }

    const log: DailyLog = {
      id: generateId('log'),
      farmerId: user.id,
      pondId: pond.id,
      date: cleanString(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
      feedQuantityKg,
      feedingFrequency: Math.round(feedingFrequency),
      feedingResponse: (['good', 'moderate', 'poor', 'none'].includes(req.body?.feedingResponse)
        ? req.body.feedingResponse
        : 'good') as DailyLog['feedingResponse'],
      mortalityCount: Math.round(mortalityCount),
      waterAppearance: (['clear', 'light_green', 'dark_green', 'brownish', 'cloudy', 'foamy', 'foul_smell'].includes(
        req.body?.waterAppearance
      )
        ? req.body.waterAppearance
        : 'light_green') as DailyLog['waterAppearance'],
      avgBodyWeightGrams: avgBodyWeightGrams !== null && avgBodyWeightGrams >= 0 ? avgBodyWeightGrams : null,
      aeratorHours,
      waterExchangePct,
      observations: cleanString(req.body?.observations, 500),
      entryMethod: req.body?.entryMethod === 'voice_confirmed' ? 'voice_confirmed' : 'manual',
      createdAt: new Date().toISOString(),
    };

    await repo.createDailyLog(log);
    await repo.logActivity(user.id, user.name, user.role, 'Daily activity saved', `${pond.name} — ${log.date}`);
    res.status(201).json({ log });
  })
);

app.post(
  '/api/voice/parse-daily-log',
  asyncHandler(requireAuth),
  voiceRateLimit,
  asyncHandler(async (req, res) => {
    const transcript = cleanString(req.body?.transcript, 600);
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';
    const pondSpecies = req.body?.pondSpecies === 'fish' ? 'fish' : 'shrimp';

    if (!transcript) {
      res.status(400).json({ error: language === 'te' ? 'మాట్లాడిన టెక్స్ట్ అందలేదు.' : 'No spoken text received.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error:
          language === 'te'
            ? 'వాయిస్ విశ్లేషణ సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు. దయచేసి చేతితో నమోదు చేయండి.'
            : 'Voice parsing AI is not configured on this server. Please enter values manually.',
      });
      return;
    }

    try {
      const suggested = await parseDailyLogVoiceWithGemini({ transcript, language, pondSpecies });
      res.json({ suggested });
    } catch (err) {
      console.error('Voice parse error:', err instanceof Error ? err.message : 'unknown');
      const mapped = formatGeminiErrorResponse(
        err,
        language,
        'Could not extract daily record values from speech. Please enter manually.',
        'మాటల నుండి వివరాలు తీసుకోవడంలో సమస్య వచ్చింది. దయచేసి చేతితో నమోదు చేయండి.'
      );
      res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
    }
  })
);

app.post(
  '/api/voice/parse-water-report',
  asyncHandler(requireAuth),
  voiceRateLimit,
  asyncHandler(async (req, res) => {
    const transcript = cleanString(req.body?.transcript, 900);
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';
    const pondSpecies: SpeciesType = req.body?.pondSpecies === 'fish' ? 'fish' : 'shrimp';

    if (!transcript) {
      res.status(400).json({ error: language === 'te' ? 'మాట్లాడిన టెక్స్ట్ అందలేదు.' : 'No spoken text received.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error:
          language === 'te'
            ? 'వాయిస్ విశ్లేషణ AI సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు. దయచేసి చేతితో విలువలు నమోదు చేయండి.'
            : 'Voice extraction AI service is not configured on this server. Please enter values manually.',
      });
      return;
    }

    try {
      const extracted = await parseWaterReportVoiceWithGemini({ transcript, language, pondSpecies });
      res.json({ extracted, transcript, extractionMethod: 'voice_confirmed' });
    } catch (err) {
      console.error('Water report voice parse error:', err instanceof Error ? err.message : 'unknown');
      const mapped = formatGeminiErrorResponse(
        err,
        language,
        'Could not extract water test values from speech. Please enter manually.',
        'మాటల నుండి నీటి పరీక్ష విలువలు తీసుకోవడంలో సమస్య వచ్చింది. దయచేసి చేతితో నమోదు చేయండి.'
      );
      res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
    }
  })
);

app.post(
  '/api/voice/parse-form',
  asyncHandler(requireAuth),
  voiceRateLimit,
  asyncHandler(async (req, res) => {
    const rawFormType = cleanString(req.body?.formType, 30);
    const allowedTypes = ['profile', 'pond', 'expert_request'] as const;
    if (!allowedTypes.includes(rawFormType as (typeof allowedTypes)[number])) {
      res.status(400).json({ error: 'Invalid form type for voice extraction.' });
      return;
    }
    const formType = rawFormType as 'profile' | 'pond' | 'expert_request';
    const transcript = cleanString(req.body?.transcript, 900);
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';

    if (!transcript) {
      res.status(400).json({
        error: language === 'te' ? 'మాట్లాడిన టెక్స్ట్ అందలేదు.' : 'No spoken text received.',
      });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error:
          language === 'te'
            ? 'వాయిస్ విశ్లేషణ AI సేవ ఇంకా సర్వర్‌లో కాన్ఫిగర్ చేయబడలేదు. దయచేసి ఫారమ్‌ను చేతితో పూరించండి.'
            : 'Voice extraction AI service is not configured on this server. Please fill the form manually.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const parsed = await parseGenericFormVoiceWithGemini({ formType, transcript, language });
      res.json({
        formType,
        transcript,
        fields: parsed.fields || {},
        uncertainFields: Array.isArray(parsed.uncertainFields) ? parsed.uncertainFields : [],
        notes: typeof parsed.notes === 'string' ? parsed.notes : '',
        entryMethod: 'voice_confirmed',
      });
    } catch (err) {
      console.error('Generic voice parse error:', err instanceof Error ? err.message : 'unknown');
      const mapped = formatGeminiErrorResponse(
        err,
        language,
        'Could not extract form fields from speech. Please enter manually.',
        'మాటల నుండి ఫారమ్ వివరాలు తీసుకోవడంలో సమస్య వచ్చింది. దయచేసి చేతితో నమోదు చేయండి.'
      );
      res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
    }
  })
);

app.post(
  '/api/voice/transcribe',
  asyncHandler(requireAuth),
  voiceRateLimit,
  asyncHandler(async (req, res) => {
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey) {
      res.status(503).json({
        configured: false,
        code: 'GROQ_NOT_CONFIGURED',
        error:
          language === 'te'
            ? 'సర్వర్ వాయిస్ సేవ సిద్ధంగా లేదు. బ్రౌజర్ మైక్రోఫోన్ గుర్తింపు లేదా టైపింగ్ ఉపయోగించండి.'
            : 'Server voice transcription is not configured yet. Please use browser voice recognition or type manually.',
      });
      return;
    }
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const rawMime = cleanString(req.body?.mimeType, 80).toLowerCase();
    const baseMime = rawMime.split(';')[0].trim() || 'audio/webm';
    const allowedAudioMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/x-m4a',
      'audio/ogg',
      'audio/wav',
      'audio/mpeg',
    ]);
    if (!allowedAudioMimes.has(baseMime)) {
      res.status(400).json({
        error:
          language === 'te'
            ? 'ఈ ఆడియో ఫార్మాట్ అనుమతించబడదు. దయచేసి మళ్లీ రికార్డ్ చేయండి.'
            : 'Unsupported audio format. Please record again.',
      });
      return;
    }
    if (!audioBase64 || audioBase64.length > 9_500_000) {
      res.status(400).json({
        error:
          language === 'te'
            ? 'సరైన ఆడియో అందలేదు (గరిష్టం 7 MB).'
            : 'Valid audio data is required (max 7 MB).',
      });
      return;
    }

    const buffer = Buffer.from(audioBase64, 'base64');
    if (buffer.length < 400) {
      res.status(400).json({
        error:
          language === 'te'
            ? 'రికార్డింగ్ చాలా చిన్నదిగా ఉంది. దయచేసి స్పష్టంగా మాట్లాడి మళ్లీ ప్రయత్నించండి.'
            : 'Recording is too short. Please speak clearly and try again.',
      });
      return;
    }

    const ext =
      baseMime.includes('mp4') || baseMime.includes('m4a')
        ? 'm4a'
        : baseMime.includes('ogg')
        ? 'ogg'
        : baseMime.includes('wav')
        ? 'wav'
        : baseMime.includes('mpeg')
        ? 'mp3'
        : 'webm';

    const whisperPrompt =
      language === 'te'
        ? 'ఇది తెలుగులో మాట్లాడిన ఆక్వాకల్చర్ (చేపలు, రొయ్యలు, చెరువు) సమాచారం. దయచేసి తెలుగు లిపిలోనే రాయండి; అనువదించవద్దు. పదాలు: మేత, కిలోలు, గ్రాములు, ఏరేటర్, pH, DO, ఆక్సిజన్, అమ్మోనియా, నైట్రైట్, ఆల్కలీనిటీ, హార్డ్‌నెస్, లవణీయత, ఉష్ణోగ్రత, వెనామీ, రోహు, కట్లా.'
        : 'Aquaculture pond voice entry in English. Terms: feed kg, aerator hours, mortality, pH, dissolved oxygen DO, ammonia, nitrite, alkalinity, hardness, salinity ppt, temperature, vannamei shrimp, rohu, catla.';

    const callGroq = async (model: string): Promise<{ text: string; status: number }> => {
      const formData = new FormData();
      formData.append('file', new Blob([buffer], { type: baseMime }), `recording.${ext}`);
      formData.append('model', model);
      formData.append('language', language === 'te' ? 'te' : 'en');
      formData.append('prompt', whisperPrompt);
      formData.append('temperature', '0');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const gRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${groqKey}` },
          body: formData,
          signal: controller.signal,
        });
        if (!gRes.ok) {
          return { text: '', status: gRes.status };
        }
        const gData = (await gRes.json()) as { text?: string };
        return { text: dedupeTranscriptText(gData.text || ''), status: 200 };
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let result = await callGroq('whisper-large-v3-turbo');
      let modelUsed = 'whisper-large-v3-turbo';
      // Fall back to whisper-large-v3 if turbo returned empty or server error (not rate limit/auth)
      if ((result.status >= 500 || (result.status === 200 && !result.text)) && result.status !== 429) {
        const fallback = await callGroq('whisper-large-v3');
        if (fallback.status === 200 && fallback.text) {
          result = fallback;
          modelUsed = 'whisper-large-v3';
        }
      }

      if (result.status === 429) {
        res.status(429).json({
          error:
            language === 'te'
              ? 'వాయిస్ సేవ ప్రస్తుతం బిజీగా ఉంది. కొద్దిసేపు ఆగి మళ్లీ ప్రయత్నించండి.'
              : 'Voice service is temporarily busy. Please wait a moment and try again.',
        });
        return;
      }
      if (result.status === 401 || result.status === 403) {
        res.status(503).json({
          configured: false,
          error:
            language === 'te'
              ? 'వాయిస్ సేవ ప్రస్తుతం అందుబాటులో లేదు. దయచేసి టైప్ చేయండి.'
              : 'Voice transcription service is currently unavailable. Please type manually.',
        });
        return;
      }
      if (result.status !== 200) {
        res.status(502).json({
          error:
            language === 'te'
              ? 'ఆడియోను టెక్స్ట్‌గా మార్చడంలో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
              : 'Could not transcribe audio. Please try again or type manually.',
        });
        return;
      }
      if (!result.text) {
        res.status(422).json({
          error:
            language === 'te'
              ? 'స్పష్టమైన మాటలు వినిపించలేదు. మైక్రోఫోన్‌కు దగ్గరగా మాట్లాడి మళ్లీ ప్రయత్నించండి.'
              : 'No clear speech was detected. Please speak closer to the microphone and try again.',
        });
        return;
      }

      res.json({ configured: true, transcript: result.text, model: modelUsed });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      console.error('Groq Whisper transcribe error:', isAbort ? 'timeout' : err instanceof Error ? err.message : 'unknown');
      res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? language === 'te'
            ? 'వాయిస్ గుర్తింపు ఆలస్యమైంది. దయచేసి చిన్న రికార్డింగ్‌తో మళ్లీ ప్రయత్నించండి.'
            : 'Transcription timed out. Please try a shorter recording.'
          : language === 'te'
          ? 'ఆడియోను టెక్స్ట్‌గా మార్చడంలో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
          : 'Audio transcription failed. Please try again or type manually.',
      });
    }
  })
);

// =========================================================================
// EXPERT ASSISTANCE REQUESTS
// =========================================================================

app.get(
  '/api/expert-requests',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    res.json({ requests: await repo.listExpertRequests(req.user!) });
  })
);

app.post(
  '/api/expert-requests',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const farmerName = cleanString(req.body?.farmerName, 120) || user.name;
    const pondLocation = cleanString(req.body?.pondLocation, 160);
    const pondId = cleanString(req.body?.pondId, 60) || undefined;
    const species: SpeciesType = req.body?.species === 'fish' ? 'fish' : 'shrimp';
    const symptoms = cleanString(req.body?.symptoms, 300);
    const problemDescription = cleanString(req.body?.problemDescription, 1000);
    const contactPhone = cleanString(req.body?.contactPhone, 20) || user.mobile;

    if (!pondLocation || !problemDescription || problemDescription.length < 5) {
      res.status(400).json({
        error: 'Please enter the pond location and describe the problem (at least 5 characters).',
      });
      return;
    }

    const requestItem: ExpertRequest = {
      id: generateId('exr'),
      farmerId: user.id,
      farmerName,
      pondId,
      pondLocation,
      species,
      symptoms,
      problemDescription,
      contactPhone,
      entryMethod: req.body?.entryMethod === 'voice_confirmed' ? 'voice_confirmed' : 'manual',
      status: 'submitted',
      createdAt: new Date().toISOString(),
    };

    await repo.createExpertRequest(requestItem);
    await repo.logActivity(
      user.id,
      user.name,
      user.role,
      'Expert request submitted',
      `${species} — ${pondLocation}`
    );
    res.status(201).json({ request: requestItem });
  })
);

// Add inside your Express setup in /server.ts (ensure app.use(express.json()) is enabled)
app.post("/api/ai/ask", async (req, res) => {
  try {
    // 1. Basic auth/header check (optional demo token or existing auth middleware)
    const demoAuth = req.headers["x-app-client"];
    if (!demoAuth && process.env.NODE_ENV === "production") {
      return res.status(401).json({ error: "Unauthorized request" });
    }

    // 2. Input validation
    const { pondId, userQuestion, labReport, pondData, marketPricePerKg } = req.body ?? {};
    if (userQuestion && typeof userQuestion !== "string") {
      return res.status(400).json({ error: "userQuestion must be a string" });
    }
    if (labReport && typeof labReport !== "object") {
      return res.status(400).json({ error: "labReport must be an object" });
    }

    // 3. Use passed pondData, DB record, or explicit demo fallback
    let isDemoFallback = false;
    let pond: PondInput | null = pondData ?? null;

    if (!pond) {
      isDemoFallback = true;
      pond = {
        pondId: typeof pondId === "string" ? pondId : "POND-01",
        species: "IMC_Polyculture",
        stockingDate: new Date(Date.now() - 82 * 24 * 60 * 60 * 1000),
        initialSeedCount: 8000,
        latestAbwGrams: 220,
        totalFeedUsedKg: 1950,
        expensesInr: 145000
      };
    }

    const price = typeof marketPricePerKg === "number" && marketPricePerKg > 0 ? marketPricePerKg : 145;
    const advisory = getPondAdvisory(pond, (labReport as LabReportInput) || null, price);

    // 4. Call Groq Chat Completions API
    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) {
      return res.json({
        advisory,
        isDemoFallback,
        aiReply: "GROQ_API_KEY is not configured. Showing verified rule-engine telemetry above."
      });
    }

    const callGroqChat = async (model: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      try {
        return await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${groqKey}`,
            "Content-Type": "application/json"
          },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            temperature: 0.3,
            messages: [
              {
                role: "system",
                content: `You are AquaFarm AI for Andhra Pradesh farmers. Answer strictly using this verified pond telemetry without inventing chemical dosages:\n${JSON.stringify(advisory)}`
              },
              {
                role: "user",
                content: (userQuestion || "Analyze my pond status and list today's next steps.").slice(0, 1000)
              }
            ]
          })
        });
      } finally {
        clearTimeout(timer);
      }
    };

    let llmResponse = await callGroqChat("openai/gpt-oss-120b");
    if (!llmResponse.ok && llmResponse.status !== 429 && llmResponse.status !== 401 && llmResponse.status !== 403) {
      llmResponse = await callGroqChat("openai/gpt-oss-20b");
    }

    if (!llmResponse.ok) {
      console.error('Groq chat error status:', llmResponse.status);
      return res.status(llmResponse.status === 429 ? 429 : 502).json({
        error:
          llmResponse.status === 429
            ? 'AI service is temporarily busy. Please try again shortly.'
            : 'Could not reach the AI service right now. Showing verified rule-engine advisory above.',
        advisory,
        isDemoFallback
      });
    }

    const aiData = await llmResponse.json();
    const aiReply = aiData?.choices?.[0]?.message?.content ?? "No AI explanation returned.";

    return res.json({ advisory, aiReply, isDemoFallback });
  } catch (err) {
    console.error('/api/ai/ask error:', err instanceof Error ? err.message : 'unknown');
    return res.status(500).json({ error: "Unable to process AI request right now." });
  }
});

// =========================================================================
// DYNAMIC BILINGUAL TRANSLATION (EN <-> TE, strictly preserving numbers)
// =========================================================================

const TRANSLATION_CACHE_MAX = 2500;
const translationCache = new Map<string, string>();

function setTranslationCache(key: string, val: string) {
  if (translationCache.size >= TRANSLATION_CACHE_MAX) {
    const oldest = translationCache.keys().next().value;
    if (oldest) translationCache.delete(oldest);
  }
  translationCache.set(key, val);
}

function needsTranslation(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  // Pure numbers, decimals, dates, units, symbols, URLs, emails, phone numbers do not need translation
  if (/^https?:\/\/\S+$/i.test(trimmed)) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  // Must contain at least one letter in Latin or Telugu script
  if (!/[A-Za-z\u0C00-\u0C7F]/.test(trimmed)) return false;
  // Skip short unit/code tokens
  if (/^(pH|DO|TAN|mg\/L|ppm|ppt|kg|g|hPa|km\/h|hrs?|m\/s|°C|₹|W|R|N|S|E|W|NE|NW|SE|SW|NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW)$/i.test(trimmed)) {
    return false;
  }
  return true;
}

async function translateWithGroqFallback(texts: string[], targetLanguage: Language): Promise<string[]> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) throw new Error('GROQ_NOT_CONFIGURED');

  const targetName = targetLanguage === 'te' ? 'natural Andhra Pradesh Telugu (తెలుగు)' : 'simple English';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const gRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `Translate each string in "texts" into ${targetName}. Keep ALL Western digits 0-9, decimals, dates, URLs, emails, phone numbers, ₹, %, °C, and units (pH, DO, mg/L, ppm, ppt, kg, g, hPa, km/h) exact and unchanged. Return ONLY JSON: {"translations": [...]} of the exact same length.`,
          },
          { role: 'user', content: JSON.stringify({ texts }) },
        ],
      }),
    });
    if (!gRes.ok) throw new Error(`GROQ_HTTP_${gRes.status}`);
    const gData = (await gRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = gData.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('EMPTY_GROQ_TRANSLATION');
    const parsed = JSON.parse(content) as { translations?: unknown };
    if (!Array.isArray(parsed.translations) || parsed.translations.length !== texts.length) {
      throw new Error('INVALID_GROQ_LENGTH');
    }
    return parsed.translations.map((item, idx) => (typeof item === 'string' && item.trim() ? item : texts[idx]));
  } finally {
    clearTimeout(timer);
  }
}

app.post(
  '/api/translate',
  asyncHandler(requireAuth),
  aiRateLimit,
  asyncHandler(async (req, res) => {
    const targetLanguage: Language = req.body?.targetLanguage === 'te' ? 'te' : 'en';
    const rawTexts = req.body?.texts;
    if (!Array.isArray(rawTexts) || rawTexts.length === 0) {
      res.status(400).json({ error: 'texts must be a non-empty array.' });
      return;
    }
    if (rawTexts.length > 40) {
      res.status(400).json({ error: 'Maximum 40 texts per translation request.' });
      return;
    }

    const texts = rawTexts.map((t) => (typeof t === 'string' ? t.slice(0, 1200) : ''));
    const results = new Array<string>(texts.length);
    const pendingIndices: number[] = [];
    const pendingTexts: string[] = [];

    for (let i = 0; i < texts.length; i++) {
      const original = texts[i];
      if (!needsTranslation(original)) {
        results[i] = original;
        continue;
      }
      // If text is already exclusively Telugu and target is Telugu (no Latin words >=2 chars), skip
      if (targetLanguage === 'te' && /[\u0C00-\u0C7F]/.test(original) && !/[A-Za-z]{2,}/.test(original.replace(/\b(pH|DO|TAN|mg|L|ppm|ppt|kg|hPa|km|hrs?)\b/gi, ''))) {
        results[i] = original;
        continue;
      }
      // If text has no Telugu script and target is English, still pass through cache check only if it contains non-ASCII
      if (targetLanguage === 'en' && !/[\u0C00-\u0C7F]/.test(original)) {
        results[i] = original;
        continue;
      }

      const cacheKey = `${targetLanguage}::${original}`;
      const cached = translationCache.get(cacheKey);
      if (cached) {
        results[i] = cached;
      } else {
        pendingIndices.push(i);
        pendingTexts.push(original);
      }
    }

    if (pendingTexts.length === 0) {
      res.json({ translations: results, cached: true });
      return;
    }

    // Deduplicate identical pending strings in the same request
    const uniqueTexts: string[] = [];
    const uniqueMap = new Map<string, number>();
    const mapBack: number[] = [];
    for (const s of pendingTexts) {
      const existingIdx = uniqueMap.get(s);
      if (existingIdx !== undefined) {
        mapBack.push(existingIdx);
      } else {
        const idx = uniqueTexts.length;
        uniqueMap.set(s, idx);
        uniqueTexts.push(s);
        mapBack.push(idx);
      }
    }

    let translatedUnique: string[] | null = null;
    let engine = 'gemini';

    if (isGeminiConfigured()) {
      try {
        translatedUnique = await translateTextsWithGemini(uniqueTexts, targetLanguage);
      } catch (err) {
        console.warn('Gemini translate fallback triggered:', err instanceof Error ? err.message : 'unknown');
      }
    }

    if (!translatedUnique) {
      try {
        translatedUnique = await translateWithGroqFallback(uniqueTexts, targetLanguage);
        engine = 'groq';
      } catch (err) {
        console.error('Groq translate fallback failed:', err instanceof Error ? err.message : 'unknown');
      }
    }

    if (!translatedUnique) {
      res.status(503).json({
        error:
          targetLanguage === 'te'
            ? 'అనువాద సేవ ప్రస్తుతం అందుబాటులో లేదు. దయచేసి కొద్దిసేపట్లో మళ్లీ ప్రయత్నించండి.'
            : 'Translation service is temporarily unavailable. Please try again shortly.',
      });
      return;
    }

    for (let u = 0; u < uniqueTexts.length; u++) {
      setTranslationCache(`${targetLanguage}::${uniqueTexts[u]}`, translatedUnique[u]);
    }
    for (let p = 0; p < pendingIndices.length; p++) {
      results[pendingIndices[p]] = translatedUnique[mapBack[p]];
    }

    res.json({ translations: results, engine });
  })
);

// =========================================================================
// BILINGUAL ASSISTANT CHAT (Returns both replyEn & replyTe)
// =========================================================================

app.post(
  '/api/assistant/chat',
  asyncHandler(requireAuth),
  aiRateLimit,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const question = cleanString(req.body?.question, 800);
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';
    const pondId = cleanString(req.body?.pondId, 60);
    const history = Array.isArray(req.body?.history)
      ? req.body.history.slice(-6).map((m: { role?: string; text?: string }) => ({
          role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          text: cleanString(m.text, 500),
        }))
      : [];

    if (!question) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const pondCandidate = pondId ? await repo.findPondById(pondId) : null;
    const pond = pondCandidate && (pondCandidate.farmerId === user.id || user.role === 'admin') ? pondCandidate : null;
    const latestReport = pond ? await repo.findLatestConfirmedReport(pond.id) : null;
    const latestLogs = pond ? await repo.listRecentPondLogs(pond.id, 3) : [];
    const allRefs = pond ? await repo.listReferences() : [];
    const speciesReferences = pond ? allRefs.filter((r) => r.species === pond.species) : [];

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error:
          language === 'te'
            ? 'లైవ్ AI సేవ ప్రస్తుతం కాన్ఫిగర్ చేయబడలేదు. తర్వాత మళ్లీ ప్రయత్నించండి లేదా అర్హతగల మత్స్య నిపుణుడిని సంప్రదించండి.'
            : 'Live AI is not configured on this server. Please try again later or contact a qualified fisheries specialist.',
      });
      return;
    }

    try {
      const result = await chatWithAssistantGemini({
        question,
        language,
        farmerName: user.name,
        pond,
        latestReport,
        latestLogs,
        speciesReferences,
        history,
        weatherContext: parseAssistantWeatherContext(req.body?.weatherContext),
      });
      await repo.saveChatPair({
        userId: user.id,
        pondId: pond?.id,
        question,
        replyEn: result.replyEn,
        replyTe: result.replyTe,
        engine: 'gemini',
        suggestExpert: result.suggestExpert,
      });
      res.json({ ...result, engine: 'gemini' });
    } catch (err) {
      console.error('Assistant chat error:', err instanceof Error ? err.message : 'unknown');
      const mapped = formatGeminiErrorResponse(
        err,
        language,
        'Unable to get a response right now. Please try again shortly.',
        'సమాధానం పొందడంలో సమస్య వచ్చింది. దయచేసి కొద్దిసేపట్లో మళ్లీ ప్రయత్నించండి.'
      );
      res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
    }
  })
);

// =========================================================================
// WEATHER PROXY (OpenWeatherMap primary via WEATHER_API_KEY, Open-Meteo live fallback)
// =========================================================================

function formatUnixIstIso(unixSec?: number): string | undefined {
  if (typeof unixSec !== 'number' || !Number.isFinite(unixSec)) return undefined;
  const dt = new Date(unixSec * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

function buildWeatherAlertsAndRisks(
  current: WeatherResponse['current'],
  forecast: WeatherResponse['forecast']
): { alerts: WeatherResponse['alerts']; pondRisks: WeatherResponse['pondRisks'] } {
  const alerts: WeatherResponse['alerts'] = [];
  const pondRisks: WeatherResponse['pondRisks'] = [];
  const highRain =
    (current?.rainfallMm ?? 0) >= 5 ||
    forecast.slice(0, 3).some((d) => d.rainfallMm >= 15 || d.rainChancePct >= 70);
  const cloudy =
    (current?.cloudCoverPct ?? 0) >= 75 ||
    forecast.slice(0, 3).some((d) => d.cloudCoverPct >= 80);
  const strongWind =
    (current?.windGustKmph ?? current?.windKmph ?? 0) >= 35 ||
    forecast.slice(0, 3).some((d) => d.windKmph >= 35);
  const lowPressure = current?.pressureHpa !== undefined && current.pressureHpa < 1004;
  const tempSwing = forecast.slice(0, 2).some((d) => d.tempMax - d.tempMin >= 8);
  const highTemp = (current?.tempC ?? 0) >= 36;

  if (lowPressure) {
    alerts.push({
      level: 'warning',
      titleEn: 'Low atmospheric pressure watch',
      titleTe: 'తక్కువ వాయు పీడన హెచ్చరిక (తుఫాను / వాయుగుండం సూచన)',
      detailEn: `Surface pressure is ${current?.pressureHpa} hPa. Watch official IMD/APSDMA advisories for coastal depressions or cyclone risks.`,
      detailTe: `వాయు పీడనం ${current?.pressureHpa} hPa గా ఉంది. తీరప్రాంత తుఫాను/వాయుగుండం కోసం IMD/APSDMA అధికారిక హెచ్చరికలను గమనించండి.`,
    });
    pondRisks.push({
      riskEn: 'Power cuts, bund erosion, and sudden water turnover during storms.',
      riskTe: 'తుఫాను సమయంలో విద్యుత్ అంతరాయం, గట్లు కోత మరియు నీటి నాణ్యత మార్పులు.',
      actionEn: 'Check diesel generators/backup aeration, secure pond outlets, and inspect bunds.',
      actionTe: 'బ్యాకప్ జనరేటర్/ఏరేటర్లను సిద్ధం చేసి, చెరువు గట్లు మరియు స్లూయిస్‌లను బలపరచండి.',
    });
  }
  if (strongWind) {
    alerts.push({
      level: 'warning',
      titleEn: 'Strong wind / gust alert',
      titleTe: 'బలమైన గాలుల హెచ్చరిక',
      detailEn: 'High wind speeds or gusts (>= 35 km/h) expected. Secure aerator mounts, power lines, and feed sheds.',
      detailTe: 'బలమైన గాలులు (>= 35 km/h) వీచే అవకాశం ఉంది. ఏరేటర్ మౌంట్లు, విద్యుత్ వైర్లు మరియు మేత షెడ్లను భద్రపరచండి.',
    });
    pondRisks.push({
      riskEn: 'Turbidity spike and electrical hazard around pond banks.',
      riskTe: 'నీటి మడ్డి పెరగడం మరియు చెరువు గట్ల వద్ద విద్యుత్ ప్రమాద అవకాశం.',
      actionEn: 'Inspect aerator cables safely and avoid broadcasting light feed against strong wind.',
      actionTe: 'ఏరేటర్ కేబుళ్లను సురక్షితంగా తనిఖీ చేసి, బలమైన గాలికి ఎదురుగా మేత వేయకండి.',
    });
  }
  if (highRain) {
    alerts.push({
      level: 'warning',
      titleEn: 'Heavy rain expected',
      titleTe: 'భారీ వర్ష సూచన',
      detailEn: 'Monitor pond bunds, drainage outlets, salinity, and pH after rainfall.',
      detailTe: 'వర్షం తర్వాత చెరువు గట్లు, నీటి నిష్క్రమణ, లవణీయత మరియు pH స్థాయిలను గమనించండి.',
    });
    pondRisks.push({
      riskEn: 'Sudden drop in salinity / pH due to rainwater runoff.',
      riskTe: 'వర్షపు నీటి వల్ల లవణీయత మరియు pH ఆకస్మికంగా తగ్గవచ్చు.',
      actionEn: 'Reduce overfeeding and check water parameters after rain.',
      actionTe: 'వర్షం సమయంలో మేతను తగ్గించి, తర్వాత నీటి పరీక్ష చేయించండి.',
    });
  }
  if (cloudy) {
    alerts.push({
      level: 'caution',
      titleEn: 'Heavy cloud cover',
      titleTe: 'దట్టమైన మేఘాలు',
      detailEn: 'Lower sunlight can reduce daytime oxygen production by pond plankton.',
      detailTe: 'సూర్యకాంతి తగ్గడం వల్ల పగటిపూట చెరువులో ఆక్సిజన్ ఉత్పత్తి తగ్గవచ్చు.',
    });
    pondRisks.push({
      riskEn: 'Low early-morning dissolved oxygen risk.',
      riskTe: 'తెల్లవారుజామున కరిగిన ఆక్సిజన్ (DO) తగ్గే ప్రమాదం.',
      actionEn: 'Keep aerators ready and monitor fish/shrimp surfacing closely.',
      actionTe: 'ఏరేటర్లను సిద్ధంగా ఉంచి, ఉదయం పూట చేపలు/రొయ్యల కదలికలను గమనించండి.',
    });
  }
  if (highTemp) {
    alerts.push({
      level: 'caution',
      titleEn: 'High afternoon heat watch',
      titleTe: 'అధిక ఉష్ణోగ్రత హెచ్చరిక',
      detailEn: `Ambient temperature is ${Math.round(current?.tempC ?? 0)}°C. High heat lowers dissolved oxygen solubility in fish and shrimp ponds.`,
      detailTe: `ఉష్ణోగ్రత ${Math.round(current?.tempC ?? 0)}°C గా ఉంది. అధిక వేడి వల్ల చేపలు, రొయ్యల చెరువులలో కరిగిన ఆక్సిజన్ (DO) తగ్గుతుంది.`,
    });
    pondRisks.push({
      riskEn: 'Lower dissolved oxygen and increased ammonia toxicity in warm alkaline water.',
      riskTe: 'వేడి నీటిలో ఆక్సిజన్ తగ్గి, అమ్మోనియా ప్రభావం పెరిగే అవకాశం ఉంది.',
      actionEn: 'Run aerators in early afternoon/night, avoid overfeeding during peak heat, and monitor pH.',
      actionTe: 'ఎండ ఎక్కువగా ఉన్నప్పుడు అదనపు మేతను నివారించి, అవసరమైన మేరకు ఏరేటర్లు నడపండి.',
    });
  }
  if (tempSwing) {
    alerts.push({
      level: 'info',
      titleEn: 'Noticeable day–night temperature swing',
      titleTe: 'పగలు–రాత్రి ఉష్ణోగ్రత తేడా ఎక్కువగా ఉంది',
      detailEn: 'Temperature difference of 8°C or more can stress shrimp and fish feeding response.',
      detailTe: '8°C లేదా అంతకంటే ఎక్కువ ఉష్ణోగ్రత తేడా వల్ల రొయ్యలు/చేపలలో ఒత్తిడి పెరిగి మేత తీసుకోవడం తగ్గవచ్చు.',
    });
    pondRisks.push({
      riskEn: 'Reduced appetite and thermal stress during dawn and afternoon.',
      riskTe: 'ఉదయం మరియు మధ్యాహ్నం సమయాల్లో ఆకలి తగ్గడం మరియు ఒత్తిడి.',
      actionEn: 'Adjust feeding tray checks carefully and observe early-morning behavior.',
      actionTe: 'చెక్-ట్రేలను జాగ్రత్తగా గమనించి, ఉదయం పూట ప్రవర్తనను పరిశీలించండి.',
    });
  }
  return { alerts, pondRisks };
}

function normalizeOwmCondition(main?: string, desc?: string): string {
  if (desc && desc.trim()) {
    const d = desc.trim();
    return d.charAt(0).toUpperCase() + d.slice(1);
  }
  return main || 'Clear';
}

async function fetchOpenWeatherMap(
  lat: number,
  lng: number,
  locationLabel: string,
  apiKey: string
): Promise<WeatherResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const currUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${encodeURIComponent(
      lat.toFixed(4)
    )}&lon=${encodeURIComponent(lng.toFixed(4))}&units=metric&appid=${encodeURIComponent(apiKey)}`;
    const fcUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${encodeURIComponent(
      lat.toFixed(4)
    )}&lon=${encodeURIComponent(lng.toFixed(4))}&units=metric&appid=${encodeURIComponent(apiKey)}`;

    const [currRes, fcRes] = await Promise.all([
      fetch(currUrl, { signal: controller.signal }),
      fetch(fcUrl, { signal: controller.signal }),
    ]);
    if (!currRes.ok) throw new Error(`OpenWeatherMap current returned ${currRes.status}`);
    if (!fcRes.ok) throw new Error(`OpenWeatherMap forecast returned ${fcRes.status}`);

    const curr = (await currRes.json()) as {
      name?: string;
      main?: { temp?: number; feels_like?: number; humidity?: number; pressure?: number };
      wind?: { speed?: number; gust?: number; deg?: number };
      clouds?: { all?: number };
      rain?: { '1h'?: number; '3h'?: number };
      weather?: Array<{ main?: string; description?: string }>;
      sys?: { sunrise?: number; sunset?: number };
    };
    const fc = (await fcRes.json()) as {
      list?: Array<{
        dt: number;
        main?: { temp?: number; temp_min?: number; temp_max?: number };
        wind?: { speed?: number; deg?: number };
        clouds?: { all?: number };
        pop?: number;
        rain?: { '3h'?: number };
        weather?: Array<{ main?: string; description?: string }>;
      }>;
    };

    const current: WeatherResponse['current'] = {
      tempC: Number(curr.main?.temp ?? 0),
      feelsLikeC: Number(curr.main?.feels_like ?? curr.main?.temp ?? 0),
      humidityPct: Math.round(Number(curr.main?.humidity ?? 0)),
      windKmph: Math.round(Number(curr.wind?.speed ?? 0) * 3.6 * 10) / 10,
      windGustKmph:
        curr.wind?.gust !== undefined
          ? Math.round(Number(curr.wind.gust) * 3.6 * 10) / 10
          : undefined,
      windDeg: Math.round(Number(curr.wind?.deg ?? 0)),
      pressureHpa:
        curr.main?.pressure !== undefined ? Math.round(Number(curr.main.pressure)) : undefined,
      cloudCoverPct: Math.round(Number(curr.clouds?.all ?? 0)),
      rainfallMm: Math.round(Number(curr.rain?.['1h'] ?? curr.rain?.['3h'] ?? 0) * 10) / 10,
      sunrise: formatUnixIstIso(curr.sys?.sunrise),
      sunset: formatUnixIstIso(curr.sys?.sunset),
      condition: normalizeOwmCondition(curr.weather?.[0]?.main, curr.weather?.[0]?.description),
    };

    const list = fc.list || [];
    const hourly: NonNullable<WeatherResponse['hourly']> = list.slice(0, 12).map((slot) => ({
      time: formatUnixIstIso(slot.dt) || new Date(slot.dt * 1000).toISOString(),
      tempC: Number(slot.main?.temp ?? 0),
      rainChancePct: Math.round(Number(slot.pop ?? 0) * 100),
      windKmph: Math.round(Number(slot.wind?.speed ?? 0) * 3.6 * 10) / 10,
    }));

    const dayMap = new Map<
      string,
      {
        tempMin: number;
        tempMax: number;
        rainChancePct: number;
        rainfallMm: number;
        windKmph: number;
        windDeg: number;
        cloudSum: number;
        count: number;
        condCount: Map<string, number>;
      }
    >();

    for (const slot of list) {
      const iso = formatUnixIstIso(slot.dt);
      const dayKey = iso ? iso.slice(0, 10) : new Date(slot.dt * 1000).toISOString().slice(0, 10);
      const tMin = Number(slot.main?.temp_min ?? slot.main?.temp ?? 0);
      const tMax = Number(slot.main?.temp_max ?? slot.main?.temp ?? 0);
      const rainPct = Math.round(Number(slot.pop ?? 0) * 100);
      const rainMm = Number(slot.rain?.['3h'] ?? 0);
      const windK = Number(slot.wind?.speed ?? 0) * 3.6;
      const windD = Number(slot.wind?.deg ?? 0);
      const clouds = Number(slot.clouds?.all ?? 0);
      const cond = normalizeOwmCondition(slot.weather?.[0]?.main, slot.weather?.[0]?.description);

      const existing = dayMap.get(dayKey);
      if (!existing) {
        dayMap.set(dayKey, {
          tempMin: tMin,
          tempMax: tMax,
          rainChancePct: rainPct,
          rainfallMm: rainMm,
          windKmph: windK,
          windDeg: windD,
          cloudSum: clouds,
          count: 1,
          condCount: new Map([[cond, 1]]),
        });
      } else {
        existing.tempMin = Math.min(existing.tempMin, tMin);
        existing.tempMax = Math.max(existing.tempMax, tMax);
        existing.rainChancePct = Math.max(existing.rainChancePct, rainPct);
        existing.rainfallMm += rainMm;
        if (windK > existing.windKmph) {
          existing.windKmph = windK;
          existing.windDeg = windD;
        }
        existing.cloudSum += clouds;
        existing.count += 1;
        existing.condCount.set(cond, (existing.condCount.get(cond) || 0) + 1);
      }
    }

    const forecast: WeatherResponse['forecast'] = Array.from(dayMap.entries())
      .slice(0, 7)
      .map(([date, d]) => {
        let topCond = 'Clear';
        let topCnt = -1;
        for (const [c, cnt] of d.condCount.entries()) {
          if (cnt > topCnt) {
            topCond = c;
            topCnt = cnt;
          }
        }
        return {
          date,
          tempMin: Math.round(d.tempMin * 10) / 10,
          tempMax: Math.round(d.tempMax * 10) / 10,
          rainChancePct: d.rainChancePct,
          rainfallMm: Math.round(d.rainfallMm * 10) / 10,
          windKmph: Math.round(d.windKmph * 10) / 10,
          windDeg: Math.round(d.windDeg),
          cloudCoverPct: Math.round(d.cloudSum / Math.max(1, d.count)),
          condition: topCond,
        };
      });

    const { alerts, pondRisks } = buildWeatherAlertsAndRisks(current, forecast);

    return {
      configured: true,
      location: locationLabel || curr.name || `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      lat,
      lng,
      sourceLabel: 'OpenWeatherMap Live Weather',
      updatedAt: new Date().toISOString(),
      current,
      hourly,
      forecast,
      alerts,
      pondRisks,
    };
  } finally {
    clearTimeout(timer);
  }
}

app.get(
  '/api/weather',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const requestedLocation = cleanString(req.query.location, 120);
    const lat = safeNumber(req.query.lat);
    const lng = safeNumber(req.query.lng);
    if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }
    const location = requestedLocation || `${lat.toFixed(3)}, ${lng.toFixed(3)}`;

    const owmKey = process.env.WEATHER_API_KEY?.trim();
    if (owmKey) {
      try {
        const owmPayload = await fetchOpenWeatherMap(lat, lng, location, owmKey);
        res.json(owmPayload);
        return;
      } catch (owmErr) {
        console.error('OpenWeatherMap fetch failed, falling back to Open-Meteo:', owmErr);
      }
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat.toFixed(4)
    )}&longitude=${encodeURIComponent(
      lng.toFixed(4)
    )}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,cloud_cover,precipitation,weather_code&hourly=temperature_2m,precipitation_probability,wind_speed_10m&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant,cloud_cover_mean,sunrise,sunset,weather_code&timezone=Asia%2FKolkata&forecast_days=7`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const apiRes = await fetch(url, { signal: controller.signal });
      if (!apiRes.ok) {
        throw new Error(`Open-Meteo returned ${apiRes.status}`);
      }
      const data = (await apiRes.json()) as {
        current?: {
          time?: string;
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          wind_gusts_10m?: number;
          wind_direction_10m?: number;
          surface_pressure?: number;
          cloud_cover?: number;
          precipitation?: number;
          weather_code?: number;
        };
        hourly?: {
          time?: string[];
          temperature_2m?: number[];
          precipitation_probability?: number[];
          wind_speed_10m?: number[];
        };
        daily?: {
          time?: string[];
          temperature_2m_min?: number[];
          temperature_2m_max?: number[];
          precipitation_probability_max?: number[];
          precipitation_sum?: number[];
          wind_speed_10m_max?: number[];
          wind_direction_10m_dominant?: number[];
          cloud_cover_mean?: number[];
          sunrise?: string[];
          sunset?: string[];
          weather_code?: number[];
        };
      };

      const weatherLabel = (code?: number): string => {
        if (code === undefined) return 'Clear';
        if (code === 0) return 'Clear sky';
        if (code <= 3) return 'Partly cloudy';
        if (code <= 48) return 'Foggy / misty';
        if (code <= 67) return 'Rain';
        if (code <= 77) return 'Showers';
        if (code <= 82) return 'Heavy rain showers';
        return 'Thunderstorm';
      };

      const current = data.current
        ? {
            tempC: Number(data.current.temperature_2m ?? 0),
            feelsLikeC: Number(data.current.apparent_temperature ?? 0),
            humidityPct: Number(data.current.relative_humidity_2m ?? 0),
            windKmph: Number(data.current.wind_speed_10m ?? 0),
            windGustKmph:
              data.current.wind_gusts_10m !== undefined
                ? Number(data.current.wind_gusts_10m)
                : undefined,
            windDeg: Number(data.current.wind_direction_10m ?? 0),
            pressureHpa:
              data.current.surface_pressure !== undefined
                ? Math.round(Number(data.current.surface_pressure))
                : undefined,
            cloudCoverPct: Number(data.current.cloud_cover ?? 0),
            rainfallMm: Number(data.current.precipitation ?? 0),
            sunrise: data.daily?.sunrise?.[0] || undefined,
            sunset: data.daily?.sunset?.[0] || undefined,
            condition: weatherLabel(data.current.weather_code),
          }
        : undefined;

      const hourlyTimes = data.hourly?.time || [];
      const currentIsoPrefix = data.current?.time ? data.current.time.slice(0, 13) : '';
      let startIdx = currentIsoPrefix
        ? hourlyTimes.findIndex((t) => t.slice(0, 13) >= currentIsoPrefix)
        : 0;
      if (startIdx < 0) startIdx = 0;
      const hourly: NonNullable<WeatherResponse['hourly']> = hourlyTimes
        .slice(startIdx, startIdx + 12)
        .map((time, offset) => {
          const idx = startIdx + offset;
          return {
            time,
            tempC: Number(data.hourly?.temperature_2m?.[idx] ?? 0),
            rainChancePct: Number(data.hourly?.precipitation_probability?.[idx] ?? 0),
            windKmph: Number(data.hourly?.wind_speed_10m?.[idx] ?? 0),
          };
        });

      const times = data.daily?.time || [];
      const forecast = times.map((date, idx) => ({
        date,
        tempMin: Number(data.daily?.temperature_2m_min?.[idx] ?? 0),
        tempMax: Number(data.daily?.temperature_2m_max?.[idx] ?? 0),
        rainChancePct: Number(data.daily?.precipitation_probability_max?.[idx] ?? 0),
        rainfallMm: Number(data.daily?.precipitation_sum?.[idx] ?? 0),
        windKmph: Number(data.daily?.wind_speed_10m_max?.[idx] ?? 0),
        windDeg: Number(data.daily?.wind_direction_10m_dominant?.[idx] ?? 0),
        cloudCoverPct: Number(data.daily?.cloud_cover_mean?.[idx] ?? 0),
        condition: weatherLabel(data.daily?.weather_code?.[idx]),
      }));

      const { alerts, pondRisks } = buildWeatherAlertsAndRisks(current, forecast);

      const payload: WeatherResponse = {
        configured: true,
        location,
        lat,
        lng,
        sourceLabel: 'Open-Meteo Live Weather',
        updatedAt: new Date().toISOString(),
        current,
        hourly,
        forecast,
        alerts,
        pondRisks,
      };
      res.json(payload);
    } catch (err) {
      console.error('Weather fetch error:', err);
      res.status(502).json({ error: 'Unable to fetch live weather forecast right now.' });
    } finally {
      clearTimeout(timer);
    }
  })
);

// =========================================================================
// NEARBY SERVICES PROXY (Google Maps Platform Places API New)
// =========================================================================

function calcHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

const NEARBY_CATEGORY_QUERIES: Record<NearbyCategory, string> = {
  all: 'aquaculture laboratory fisheries office fish hatchery feed',
  water_labs: 'water testing laboratory aquaculture',
  aquaculture_labs: 'aquaculture laboratory shrimp fish disease testing',
  fisheries: 'fisheries department office',
  experts: 'aquaculture consultant expert advisory',
  hatcheries: 'fish shrimp hatchery aqua seed',
  feed: 'aquaculture fish shrimp feed supplier dealer',
  vet: 'veterinary clinic aquaculture medicine',
};

app.get(
  '/api/nearby',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Nearby services lookup is not configured on the server yet.',
        code: 'NEARBY_NOT_CONFIGURED',
      });
      return;
    }

    const lat = safeNumber(req.query.lat);
    const lng = safeNumber(req.query.lng);
    if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    const rawCat = cleanString(req.query.category, 32) as NearbyCategory;
    const category: NearbyCategory = Object.prototype.hasOwnProperty.call(
      NEARBY_CATEGORY_QUERIES,
      rawCat
    )
      ? rawCat
      : 'water_labs';
    const extraQuery = cleanString(req.query.query, 80);
    const rawRadius = safeNumber(req.query.radiusMeters);
    const radiusMeters = Math.min(50000, Math.max(1000, Math.round(rawRadius ?? 25000)));
    const languageCode = req.query.language === 'te' ? 'te' : 'en';
    const textQuery = extraQuery
      ? `${extraQuery} ${NEARBY_CATEGORY_QUERIES[category]}`.trim()
      : NEARBY_CATEGORY_QUERIES[category];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const placesRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.businessStatus',
        },
        body: JSON.stringify({
          textQuery,
          languageCode,
          maxResultCount: 15,
          locationBias: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: radiusMeters,
            },
          },
        }),
        signal: controller.signal,
      });

      if (!placesRes.ok) {
        const bodyText = await placesRes.text().catch(() => '');
        console.error('Google Places API (New) error:', placesRes.status, bodyText.slice(0, 300));
        res.status(502).json({
          error: 'Unable to reach Google Maps Places service right now.',
          code: 'PLACES_UPSTREAM_ERROR',
        });
        return;
      }

      const data = (await placesRes.json()) as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          nationalPhoneNumber?: string;
          internationalPhoneNumber?: string;
          websiteUri?: string;
          googleMapsUri?: string;
          businessStatus?: string;
        }>;
      };

      const results: NearbyService[] = (data.places || [])
        .filter((p) => p.displayName?.text)
        .map((p, idx) => {
          const pLat = typeof p.location?.latitude === 'number' ? p.location.latitude : null;
          const pLng = typeof p.location?.longitude === 'number' ? p.location.longitude : null;
          const name = p.displayName?.text || '';
          const address = p.formattedAddress || '';
          const phone = p.nationalPhoneNumber || p.internationalPhoneNumber || undefined;
          const safeDest =
            pLat !== null && pLng !== null
              ? `${pLat},${pLng}`
              : `${name} ${address}`.trim();
          const mapsUrl =
            p.googleMapsUri ||
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(safeDest)}`;
          const directionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
            `${lat},${lng}`
          )}&destination=${encodeURIComponent(safeDest)}`;
          const safeWebsite =
            p.websiteUri && isValidHttpUrl(p.websiteUri) ? p.websiteUri : undefined;

          return {
            id: p.id || `place_${idx}`,
            name,
            category,
            address,
            lat: pLat,
            lng: pLng,
            distanceKm: pLat !== null && pLng !== null ? calcHaversineKm(lat, lng, pLat, pLng) : null,
            phone,
            websiteUri: safeWebsite,
            mapsUrl,
            directionsUrl,
            businessStatus: p.businessStatus,
          };
        })
        .sort((a, b) => {
          if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
          if (a.distanceKm !== null) return -1;
          if (b.distanceKm !== null) return 1;
          return a.name.localeCompare(b.name);
        });

      const payload: NearbyResponse = {
        configured: true,
        provider: 'Google Maps Places API (New)',
        category,
        lat,
        lng,
        radiusMeters,
        updatedAt: new Date().toISOString(),
        results,
      };
      res.json(payload);
    } catch (err) {
      console.error('Nearby places fetch error:', err);
      res.status(502).json({ error: 'Unable to load nearby services right now.' });
    } finally {
      clearTimeout(timer);
    }
  })
);

// =========================================================================
// AI ERROR REPORTS & CALENDAR
// =========================================================================

app.post(
  '/api/ai-errors',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const description = cleanString(req.body?.description, 600);
    if (description.length < 5) {
      res.status(400).json({ error: 'Please describe what looked incorrect or unclear.' });
      return;
    }
    const report = {
      id: generateId('err'),
      farmerId: user.id,
      farmerName: user.name,
      pondId: cleanString(req.body?.pondId, 60) || undefined,
      analysisId: cleanString(req.body?.analysisId, 60) || undefined,
      contextType: (['water_analysis', 'report_extraction', 'assistant_chat'].includes(req.body?.contextType)
        ? req.body.contextType
        : 'water_analysis') as 'water_analysis' | 'report_extraction' | 'assistant_chat',
      description,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    await repo.createAiError(report);
    await repo.logActivity(user.id, user.name, user.role, 'AI error reported', report.contextType);
    res.status(201).json({ report });
  })
);

app.post(
  '/api/calendar',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const title = cleanString(req.body?.title, 160);
    const pondId = cleanString(req.body?.pondId, 60);
    const dueDate = cleanString(req.body?.dueDate, 20) || new Date().toISOString().slice(0, 10);
    if (!title) {
      res.status(400).json({ error: 'Please enter a reminder title.' });
      return;
    }
    const task = {
      id: generateId('cal'),
      farmerId: user.id,
      pondId,
      title,
      type: (['water_test', 'daily_log', 'follow_up', 'growth_check', 'general'].includes(req.body?.type)
        ? req.body.type
        : 'general') as 'water_test' | 'daily_log' | 'follow_up' | 'growth_check' | 'general',
      dueDate,
      completed: false,
      notes: cleanString(req.body?.notes, 250),
      createdAt: new Date().toISOString(),
    };
    await repo.createCalendarTask(task);
    res.status(201).json({ task });
  })
);

app.patch(
  '/api/calendar/:id',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const task = await repo.findCalendarTaskById(req.params.id);
    if (!task || (task.farmerId !== user.id && user.role !== 'admin')) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const patch: { completed?: boolean; title?: string; dueDate?: string; notes?: string } = {};
    if (typeof req.body?.completed === 'boolean') patch.completed = req.body.completed;
    if (req.body?.title) patch.title = cleanString(req.body.title, 160);
    if (req.body?.dueDate) patch.dueDate = cleanString(req.body.dueDate, 20);
    if (req.body?.notes !== undefined) patch.notes = cleanString(req.body.notes, 250);
    const updated = await repo.updateCalendarTask(task.id, patch);
    res.json({ task: updated });
  })
);

app.delete(
  '/api/calendar/:id',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const user = req.user!;
    const task = await repo.findCalendarTaskById(req.params.id);
    if (!task || (task.farmerId !== user.id && user.role !== 'admin')) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    await repo.deleteCalendarTask(task.id);
    res.json({ ok: true });
  })
);

// =========================================================================
// MARKET DATA REFRESH STATUS (HONEST — NO INVENTED LIVE PRICES)
// =========================================================================

app.post(
  '/api/markets/refresh',
  asyncHandler(requireAuth),
  asyncHandler(async (req, res) => {
    const language: Language = req.body?.language === 'te' ? 'te' : 'en';
    const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
    const prices = await repo.listMarketPrices();
    if (!apiKey) {
      res.json({
        configured: false,
        prices,
        checkedAt: new Date().toISOString(),
        message:
          language === 'te'
            ? 'లైవ్ భారత మార్కెట్ ధరల API (DATA_GOV_IN_API_KEY) ఇంకా సర్వర్‌లో కాన్ఫిగర్ చేయబడలేదు. అంచనా లేదా కల్పిత ధరలు చూపించబడవు.'
            : 'Live India market price API (DATA_GOV_IN_API_KEY) is not configured on this server. No estimated or fabricated prices are displayed.',
      });
      return;
    }
    res.json({
      configured: true,
      prices,
      checkedAt: new Date().toISOString(),
      message:
        language === 'te'
          ? 'ప్రస్తుతం అందుబాటులో ఉన్న ధృవీకరించిన మార్కెట్ నమోదులను చూపిస్తున్నాము.'
          : 'Showing currently verified market entries.',
    });
  })
);

// =========================================================================
// PROTECTED ADMIN ROUTES (STRICTLY ROLE-ENFORCED)
// =========================================================================

app.post(
  '/api/admin/labs',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const lab = {
      id: generateId('lab'),
      name: cleanString(req.body?.name, 140),
      state: cleanString(req.body?.state, 80) || 'Andhra Pradesh',
      district: cleanString(req.body?.district, 80),
      locality: cleanString(req.body?.locality, 80),
      address: cleanString(req.body?.address, 200),
      phone: cleanString(req.body?.phone, 30),
      services: Array.isArray(req.body?.services)
        ? req.body.services.map((s: unknown) => cleanString(s, 40)).filter(Boolean)
        : cleanString(req.body?.services, 250)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
      onSiteTestingVerified: Boolean(req.body?.onSiteTestingVerified),
      verified: Boolean(req.body?.verified),
      lat: safeNumber(req.body?.lat),
      lng: safeNumber(req.body?.lng),
      timings: cleanString(req.body?.timings, 80) || '',
      isDemo: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    if (!lab.name || !lab.phone || !lab.district) {
      res.status(400).json({ error: 'Laboratory name, district, and phone number are required.' });
      return;
    }
    await repo.createLab(lab);
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'Lab added', lab.name);
    res.status(201).json({ lab });
  })
);

app.put(
  '/api/admin/labs/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString().slice(0, 10) };
    if (req.body?.name) patch.name = cleanString(req.body.name, 140);
    if (req.body?.state) patch.state = cleanString(req.body.state, 80);
    if (req.body?.district) patch.district = cleanString(req.body.district, 80);
    if (req.body?.locality !== undefined) patch.locality = cleanString(req.body.locality, 80);
    if (req.body?.address !== undefined) patch.address = cleanString(req.body.address, 200);
    if (req.body?.phone) patch.phone = cleanString(req.body.phone, 30);
    if (req.body?.timings !== undefined) patch.timings = cleanString(req.body.timings, 80);
    if (typeof req.body?.verified === 'boolean') patch.verified = req.body.verified;
    if (typeof req.body?.onSiteTestingVerified === 'boolean') {
      patch.onSiteTestingVerified = req.body.onSiteTestingVerified;
    }
    if (req.body?.lat !== undefined) patch.lat = safeNumber(req.body.lat);
    if (req.body?.lng !== undefined) patch.lng = safeNumber(req.body.lng);

    const updated = await repo.updateLab(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Lab not found.' });
      return;
    }
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'Lab updated', updated.name);
    res.json({ lab: updated });
  })
);

app.delete(
  '/api/admin/labs/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const ok = await repo.deleteLab(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Lab not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

// Experts CRUD (Admin)
app.post(
  '/api/admin/experts',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const allowedCats: ExpertContact['category'][] = [
      'aquaculture_expert',
      'fisheries_officer',
      'lab_specialist',
      'support_helpline',
    ];
    const category = allowedCats.includes(req.body?.category)
      ? (req.body.category as ExpertContact['category'])
      : 'aquaculture_expert';
    const expert: ExpertContact = {
      id: generateId('exp'),
      name: cleanString(req.body?.name, 120),
      roleTitle: cleanString(req.body?.roleTitle, 120),
      category,
      specialization: cleanString(req.body?.specialization, 140),
      state: cleanString(req.body?.state, 80) || 'Andhra Pradesh',
      district: cleanString(req.body?.district, 80),
      address: cleanString(req.body?.address, 200),
      phone: cleanString(req.body?.phone, 30),
      verified: Boolean(req.body?.verified),
      isDemo: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    if (!expert.name || !expert.phone) {
      res.status(400).json({ error: 'Expert name and phone number are required.' });
      return;
    }
    await repo.createExpert(expert);
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'Expert added', expert.name);
    res.status(201).json({ expert });
  })
);

app.put(
  '/api/admin/experts/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const patch: Partial<ExpertContact> = { updatedAt: new Date().toISOString().slice(0, 10) };
    if (req.body?.name) patch.name = cleanString(req.body.name, 120);
    if (req.body?.roleTitle !== undefined) patch.roleTitle = cleanString(req.body.roleTitle, 120);
    if (req.body?.specialization !== undefined) patch.specialization = cleanString(req.body.specialization, 140);
    if (req.body?.state) patch.state = cleanString(req.body.state, 80);
    if (req.body?.district !== undefined) patch.district = cleanString(req.body.district, 80);
    if (req.body?.address !== undefined) patch.address = cleanString(req.body.address, 200);
    if (req.body?.phone) patch.phone = cleanString(req.body.phone, 30);
    if (typeof req.body?.verified === 'boolean') patch.verified = req.body.verified;

    const updated = await repo.updateExpert(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Expert not found.' });
      return;
    }
    res.json({ expert: updated });
  })
);

app.delete(
  '/api/admin/experts/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const ok = await repo.deleteExpert(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Expert not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

app.put(
  '/api/admin/references/:species/:parameter',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const species = req.params.species as SpeciesType;
    const parameter = req.params.parameter as WaterParamKey;
    const minSafe = safeNumber(req.body?.minSafe);
    const maxSafe = safeNumber(req.body?.maxSafe);
    const minCaution = safeNumber(req.body?.minCaution);
    const maxCaution = safeNumber(req.body?.maxCaution);
    if (minSafe === null || maxSafe === null || minSafe > maxSafe) {
      res.status(400).json({ error: 'Invalid safe min/max range.' });
      return;
    }
    const patch: Record<string, unknown> = {
      minSafe,
      maxSafe,
      isDemo: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    if (minCaution !== null) patch.minCaution = minCaution;
    if (maxCaution !== null) patch.maxCaution = maxCaution;
    if (req.body?.source) patch.source = cleanString(req.body.source, 200);
    if (req.body?.approvedBy) patch.approvedBy = cleanString(req.body.approvedBy, 100);

    const updated = await repo.updateReference(species, parameter, patch);
    if (!updated) {
      res.status(404).json({ error: 'Reference entry not found.' });
      return;
    }
    await repo.logActivity(
      req.user!.id,
      req.user!.name,
      'admin',
      'Reference updated',
      `${species} / ${parameter}: ${updated.minSafe}–${updated.maxSafe} ${updated.expectedUnit}`
    );
    res.json({ reference: updated });
  })
);

app.post(
  '/api/admin/market-prices',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const species = req.body?.species;
    const variety = cleanString(req.body?.variety, 60);
    const sizeGrade = cleanString(req.body?.sizeGrade, 60);
    const marketName = cleanString(req.body?.marketName, 100);
    const district = cleanString(req.body?.district, 80);
    const source = cleanString(req.body?.source, 160);
    const wholesalePricePerKg = safeNumber(req.body?.wholesalePricePerKg);
    const retailPricePerKg = safeNumber(req.body?.retailPricePerKg);
    const suppliedPricePerKg = safeNumber(req.body?.pricePerKg);
    const pricePerKg = suppliedPricePerKg ?? wholesalePricePerKg ?? retailPricePerKg;
    if (pricePerKg === null || pricePerKg <= 0) {
      res.status(400).json({ error: 'Enter a positive wholesale, retail, or per-kg price.' });
      return;
    }
    if (
      (wholesalePricePerKg !== null && wholesalePricePerKg <= 0) ||
      (retailPricePerKg !== null && retailPricePerKg <= 0)
    ) {
      res.status(400).json({ error: 'Wholesale and retail prices must be positive.' });
      return;
    }
    const lat = safeNumber(req.body?.lat);
    const lng = safeNumber(req.body?.lng);
    if (
      (lat !== null && (lat < -90 || lat > 90)) ||
      (lng !== null && (lng < -180 || lng > 180)) ||
      ((lat === null) !== (lng === null))
    ) {
      res.status(400).json({ error: 'Enter both valid market coordinates, or leave both blank.' });
      return;
    }
    if (
      (species !== 'fish' && species !== 'shrimp') ||
      !variety ||
      !sizeGrade ||
      !marketName ||
      !district ||
      !source
    ) {
      res.status(400).json({ error: 'Species, variety, size/count, market, district, and source are required.' });
      return;
    }
    const dataStatus: MarketPrice['dataStatus'] = ['live', 'historical', 'sample', 'manual'].includes(req.body?.dataStatus)
      ? req.body.dataStatus
      : 'manual';
    const entry: MarketPrice = {
      id: generateId('mkt'),
      species: species as SpeciesType,
      variety,
      sizeGrade,
      marketName,
      state: cleanString(req.body?.state, 80),
      district,
      pricePerKg,
      ...(wholesalePricePerKg !== null ? { wholesalePricePerKg } : {}),
      ...(retailPricePerKg !== null ? { retailPricePerKg } : {}),
      lat,
      lng,
      source,
      dataStatus,
      lastUpdated: new Date().toISOString(),
      isDemo: dataStatus === 'sample' || req.body?.isDemo === true,
    };
    await repo.createMarketPrice(entry);
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'Market price added', `${entry.marketName} — ₹${entry.pricePerKg}/kg`);
    res.status(201).json({ price: entry });
  })
);

app.delete(
  '/api/admin/market-prices/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const ok = await repo.deleteMarketPrice(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Market price not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

app.post(
  '/api/admin/schemes',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const officialUrl = cleanString(req.body?.officialUrl, 300);
    const applicationPortalUrl = cleanString(req.body?.applicationPortalUrl, 300);
    if (officialUrl && !isValidHttpUrl(officialUrl)) {
      res.status(400).json({ error: 'Please provide a valid http(s) official link.' });
      return;
    }
    if (applicationPortalUrl && !isValidHttpUrl(applicationPortalUrl)) {
      res.status(400).json({ error: 'Please provide a valid http(s) application portal link.' });
      return;
    }
    const status: GovScheme['status'] = ['active', 'inactive', 'verify'].includes(req.body?.status)
      ? req.body.status
      : 'verify';
    const titleEn = cleanString(req.body?.titleEn, 160);
    const summaryEn = cleanString(req.body?.summaryEn, 500);
    const eligibilityEn = cleanString(req.body?.eligibilityEn, 300);
    const departmentEn = cleanString(req.body?.departmentEn, 160) || cleanString(req.body?.authority, 160) || 'Verify officially';
    const benefitsEn = cleanString(req.body?.benefitsEn, 400);
    const applicationProcessEn = cleanString(req.body?.applicationProcessEn, 400);
    const scheme: GovScheme = {
      id: generateId('sch'),
      titleEn,
      titleTe: cleanString(req.body?.titleTe, 160) || titleEn,
      departmentEn,
      departmentTe: cleanString(req.body?.departmentTe, 160) || departmentEn,
      summaryEn,
      summaryTe: cleanString(req.body?.summaryTe, 500) || summaryEn,
      eligibilityEn,
      eligibilityTe: cleanString(req.body?.eligibilityTe, 300) || eligibilityEn,
      benefitsEn,
      benefitsTe: cleanString(req.body?.benefitsTe, 400) || benefitsEn,
      applicationProcessEn,
      applicationProcessTe: cleanString(req.body?.applicationProcessTe, 400) || applicationProcessEn,
      officialUrl,
      applicationPortalUrl: applicationPortalUrl || undefined,
      contactInfo: cleanString(req.body?.contactInfo, 200) || undefined,
      source: cleanString(req.body?.source, 160) || 'Admin Entry',
      authority: cleanString(req.body?.authority, 160) || departmentEn,
      status,
      linkVerified: Boolean(req.body?.linkVerified),
      lastVerifiedAt: req.body?.lastVerifiedAt ? cleanString(req.body.lastVerifiedAt, 40) : undefined,
      lastUpdated: new Date().toISOString().slice(0, 10),
      isDemo: false,
    };
    if (!scheme.titleEn) {
      res.status(400).json({ error: 'Scheme title is required.' });
      return;
    }
    await repo.createScheme(scheme);
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'Scheme added', scheme.titleEn);
    res.status(201).json({ scheme });
  })
);

app.post(
  '/api/admin/schemes/verify',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const result = await verifyOfficialSchemeLinks();
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'Scheme links verified', `${result.checked} official portals checked.`);
    res.json({ ...result, schemes: await repo.listSchemes() });
  })
);

app.delete(
  '/api/admin/schemes/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const ok = await repo.deleteScheme(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Scheme not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

app.patch(
  '/api/admin/ai-errors/:id',
  asyncHandler(requireAdmin),
  asyncHandler(async (req, res) => {
    const patch: { status?: 'open' | 'reviewed' | 'resolved'; adminNotes?: string } = {};
    if (['open', 'reviewed', 'resolved'].includes(req.body?.status)) {
      patch.status = req.body.status;
    }
    if (req.body?.adminNotes !== undefined) {
      patch.adminNotes = cleanString(req.body.adminNotes, 400);
    }
    const updated = await repo.updateAiError(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'AI error report not found.' });
      return;
    }
    await repo.logActivity(req.user!.id, req.user!.name, 'admin', 'AI error reviewed', `${updated.id} -> ${updated.status}`);
    res.json({ report: updated });
  })
);

// Global error handler for CORS / unexpected API failures
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api/')) {
    if (err.message === 'CORS origin not allowed') {
      res.status(403).json({ error: 'Origin not permitted by server CORS policy.' });
      return;
    }
    if (
      err.name === 'MongooseError' ||
      err.name === 'MongoNetworkError' ||
      err.message.includes('buffering timed out')
    ) {
      console.warn('[AI Studio] Database offline — returning fallback response');
      if (req.method === 'GET') {
        res.json(req.path.endsWith('s') || req.path.endsWith('s/') ? [] : {});
        return;
      }
      res.status(503).json({ error: 'Service temporarily unavailable (database offline)' });
      return;
    }
    console.error('[AquaFarm API Error]', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
    return;
  }
  next(err);
});

// =========================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// =========================================================================

async function startServer() {
  const connected = await connectDatabase();
  if (connected) {
    await seedMongoIfEmpty();
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const dbState = isMongoConnected() ? `MongoDB (${getMongoStatus().dbName})` : 'In-Memory Fallback';
    console.log(`AquaFarm AI server listening on http://localhost:${PORT} — DB: ${dbState}`);
  });

  // Scheduled check of allowlisted official scheme URLs (every 24h)
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  setInterval(() => {
    verifyOfficialSchemeLinks().catch((err) => console.error('Scheduled scheme verification failed:', err));
  }, TWENTY_FOUR_HOURS_MS).unref();

  const shutdown = () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
