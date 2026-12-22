import {
  buildDemoAnalysis,
} from '../services/demoData';
import {
  loadDemoState,
  saveDemoState,
} from '../services/demoStore';
import type {
  AnalysisResult,
  CalendarTask,
  DailyLog,
  GovScheme,
  Laboratory,
  Language,
  MarketPrice,
  Pond,
  WaterMeasurements,
  WaterReport,
} from '../../shared/types';

// Auth token lives strictly in JS memory (never stored in localStorage/sessionStorage).
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function handleDemoApiRequest<T>(path: string, options: RequestInit = {}): T {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(String(options.body)) : {};
  const state = loadDemoState();
  const activeUser =
    state.users.find((u) => u.id === state.activeUserId) ||
    state.users.find((u) => u.role === 'farmer')!;

  const log = (action: string, details: string) => {
    state.activityLogs.unshift({
      id: `act_${Date.now()}`,
      userId: activeUser.id,
      userName: activeUser.name,
      role: activeUser.role,
      action,
      details,
      createdAt: new Date().toISOString(),
    });
  };

  // Profile
  if (path === '/api/auth/profile' && method === 'PATCH') {
    const idx = state.users.findIndex((u) => u.id === activeUser.id);
    if (idx !== -1) {
      const nextState = body.state || state.users[idx].state || 'Andhra Pradesh';
      const nextDist = body.district ?? state.users[idx].district ?? '';
      const nextLoc = body.locality ?? state.users[idx].locality ?? '';
      state.users[idx] = {
        ...state.users[idx],
        name: body.name || state.users[idx].name,
        state: nextState,
        district: nextDist,
        locality: nextLoc,
        location: [nextLoc, nextDist].filter(Boolean).join(', '),
        preferredLanguage: body.preferredLanguage || state.users[idx].preferredLanguage,
      };
      saveDemoState(state);
      return { user: state.users[idx] } as T;
    }
  }

  // Ponds
  if (path === '/api/ponds' && method === 'POST') {
    const areaAcres = Number(body.areaAcres);
    if (
      !String(body.name || '').trim() ||
      !Number.isFinite(areaAcres) ||
      areaAcres <= 0 ||
      (body.species !== 'fish' && body.species !== 'shrimp')
    ) {
      throw new ApiError('Enter a pond name and valid area, then select a species.', 400);
    }
    const stockingQty =
      body.initialStockingQty === null || body.initialStockingQty === undefined || body.initialStockingQty === ''
        ? null
        : Number(body.initialStockingQty);
    if (stockingQty !== null && (!Number.isInteger(stockingQty) || stockingQty < 0)) {
      throw new ApiError('Initial stocking quantity must be a non-negative whole number.', 400);
    }
    const pond: Pond = {
      id: `pond_${Date.now()}`,
      farmerId: activeUser.id,
      name: String(body.name).trim(),
      species: body.species,
      variety: String(body.variety || ''),
      areaAcres,
      stockingDate: String(body.stockingDate || ''),
      initialStockingQty: stockingQty,
      farmingStage: body.farmingStage || 'grow_out',
      notes: body.notes ? String(body.notes) : undefined,
      state: String(body.state || ''),
      district: String(body.district || ''),
      locality: String(body.locality || ''),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.ponds.unshift(pond);
    log('Pond added', pond.name);
    saveDemoState(state);
    return { pond } as T;
  }

  const pondMatch = path.match(/^\/api\/ponds\/([^/]+)$/);
  if (pondMatch) {
    const id = pondMatch[1];
    if (method === 'PUT' || method === 'PATCH') {
      const idx = state.ponds.findIndex((p) => p.id === id);
      if (idx === -1) throw new ApiError('Pond not found.', 404);
      state.ponds[idx] = { ...state.ponds[idx], ...body, id };
      log('Pond updated', state.ponds[idx].name);
      saveDemoState(state);
      return { pond: state.ponds[idx] } as T;
    }
    if (method === 'DELETE') {
      state.ponds = state.ponds.filter((p) => p.id !== id);
      state.reports = state.reports.filter((r) => r.pondId !== id);
      state.analyses = state.analyses.filter((a) => a.pondId !== id);
      state.dailyLogs = state.dailyLogs.filter((l) => l.pondId !== id);
      log('Pond deleted', id);
      saveDemoState(state);
      return { ok: true } as T;
    }
  }

  // Water report demo extraction (clearly marked as demo placeholder)
  if (path === '/api/reports/extract' && method === 'POST') {
    const emptyMeasurements: WaterMeasurements = {
      ph: { value: 7.9, unit: 'pH', confidence: 'low' },
      dissolvedOxygen: { value: 4.8, unit: 'mg/L', confidence: 'low' },
      ammonia: { value: 0.15, unit: 'mg/L', confidence: 'low' },
      nitrite: { value: null, unit: 'mg/L', confidence: 'missing' },
      alkalinity: { value: 125, unit: 'mg/L', confidence: 'low' },
      hardness: { value: null, unit: 'mg/L', confidence: 'missing' },
      salinity: { value: null, unit: 'ppt', confidence: 'missing' },
      temperature: { value: 29, unit: '°C', confidence: 'low' },
    };
    return {
      engine: 'demo_placeholder',
      testingDate: new Date().toISOString().slice(0, 10),
      labName: 'Demo Extraction (Verify manually)',
      reportRef: `DEMO-${Date.now().toString().slice(-4)}`,
      measurements: emptyMeasurements,
      extractionNotes: 'Sample demonstration extraction only. Verify and edit every reading manually before confirming.',
    } as T;
  }

  // Voice parse for water report (honest client demo parser — extracts only explicitly spoken numbers)
  if (path === '/api/voice/parse-water-report' && method === 'POST') {
    const transcript = String(body.transcript || '');
    const grab = (patterns: RegExp[]): number | null => {
      for (const re of patterns) {
        const m = transcript.match(re);
        if (m && m[1]) {
          const v = Number(m[1]);
          if (Number.isFinite(v)) return v;
        }
      }
      return null;
    };
    const ph = grab([/\bp\.?h\.?\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /పిహెచ్\s*(\d+(?:\.\d+)?)/i]);
    const doVal = grab([/\b(?:do|oxygen|dissolved oxygen)\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /ఆక్సిజన్\s*(\d+(?:\.\d+)?)/i]);
    const nh3 = grab([/\bammonia\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /అమ్మోనియా\s*(\d+(?:\.\d+)?)/i]);
    const no2 = grab([/\bnitrite\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /నైట్రైట్\s*(\d+(?:\.\d+)?)/i]);
    const alk = grab([/\balkalinity\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /ఆల్కలీనిటీ\s*(\d+(?:\.\d+)?)/i]);
    const hard = grab([/\b(?:total\s+)?hardness\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /(?:హార్డ్‌నెస్|కాఠిన్యత)\s*(\d+(?:\.\d+)?)/i]);
    const sal = grab([/\bsalinity\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /లవణీయత\s*(\d+(?:\.\d+)?)/i]);
    const temp = grab([/\b(?:temp|temperature)\s*[:=-]?\s*(\d+(?:\.\d+)?)/i, /ఉష్ణోగ్రత\s*(\d+(?:\.\d+)?)/i]);

    const measurements: WaterMeasurements = {
      ph: { value: ph, unit: 'pH', confidence: ph !== null ? 'medium' : 'missing' },
      dissolvedOxygen: { value: doVal, unit: 'mg/L', confidence: doVal !== null ? 'medium' : 'missing' },
      ammonia: { value: nh3, unit: 'mg/L', confidence: nh3 !== null ? 'medium' : 'missing' },
      nitrite: { value: no2, unit: 'mg/L', confidence: no2 !== null ? 'medium' : 'missing' },
      alkalinity: { value: alk, unit: 'mg/L', confidence: alk !== null ? 'medium' : 'missing' },
      hardness: { value: hard, unit: 'mg/L', confidence: hard !== null ? 'medium' : 'missing' },
      salinity: { value: sal, unit: 'ppt', confidence: sal !== null ? 'medium' : 'missing' },
      temperature: { value: temp, unit: '°C', confidence: temp !== null ? 'medium' : 'missing' },
    };
    const missingParameters = Object.entries(measurements)
      .filter(([, m]) => m.value === null)
      .map(([k]) => k);
    return {
      engine: 'demo_local',
      testingDate: null,
      labName: null,
      measurements,
      missingParameters,
      notes: 'Demo browser parser: Only explicitly spoken values were filled. Please verify and confirm.',
    } as T;
  }

  // Save Water Report
  if (path === '/api/reports' && method === 'POST') {
    const report: WaterReport = {
      id: `rep_${Date.now()}`,
      pondId: String(body.pondId || state.ponds[0]?.id || ''),
      farmerId: activeUser.id,
      testingDate: String(body.testingDate || new Date().toISOString().slice(0, 10)),
      labName: String(body.labName || 'Farmer Entered'),
      reportRef: String(body.reportRef || `REP-${Date.now().toString().slice(-4)}`),
      sourceFileName: body.sourceFileName ? String(body.sourceFileName) : undefined,
      extractionMethod: body.extractionMethod === 'voice_confirmed' ? 'voice_confirmed' : body.extractionMethod === 'gemini_vision' ? 'gemini_vision' : 'manual_entry',
      measurements: body.measurements,
      confirmed: Boolean(body.confirmed),
      createdAt: new Date().toISOString(),
    };
    state.reports.unshift(report);
    log('Water report saved', report.reportRef);
    saveDemoState(state);
    return { report } as T;
  }

  // Water Quality Analysis (Demo)
  if (path === '/api/analysis' && method === 'POST') {
    const report = state.reports.find((r) => r.id === body.reportId) || state.reports[0];
    const pond = report ? state.ponds.find((p) => p.id === report.pondId) : state.ponds[0];
    if (!report || !pond) throw new ApiError('Report or pond not found.', 404);
    const lang: Language = body.language === 'en' ? 'en' : 'te';
    const analysis: AnalysisResult = buildDemoAnalysis(pond, report, state.references, lang);
    state.analyses.unshift(analysis);
    saveDemoState(state);
    return { analysis } as T;
  }

  // Daily Logs + Voice Parse
  if (path === '/api/voice/parse' && method === 'POST') {
    const text = String(body.transcript || '');
    const feedMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|కేజీ|కిలో)/i);
    return {
      engine: 'demo_local',
      parsed: {
        feedQuantityKg: feedMatch ? Number(feedMatch[1]) : null,
        observations: text,
      },
    } as T;
  }

  if (path === '/api/daily-logs' && method === 'POST') {
    const logItem: DailyLog = {
      id: `log_${Date.now()}`,
      pondId: String(body.pondId || state.ponds[0]?.id || ''),
      farmerId: activeUser.id,
      date: String(body.date || new Date().toISOString().slice(0, 10)),
      feedQuantityKg: Number(body.feedQuantityKg || 0),
      feedingFrequency: Number(body.feedingFrequency || body.feedFrequency || 2),
      feedingResponse: body.feedingResponse || 'good',
      mortalityCount: Number(body.mortalityCount || 0),
      waterAppearance: body.waterAppearance || 'light_green',
      avgBodyWeightGrams: body.avgBodyWeightGrams ?? body.avgBodyWeightG ?? null,
      aeratorHours: Number(body.aeratorHours || 0),
      waterExchangePct: Number(body.waterExchangePct || 0),
      observations: String(body.observations || ''),
      entryMethod: body.entryMethod === 'voice_confirmed' ? 'voice_confirmed' : 'manual',
      createdAt: new Date().toISOString(),
    };
    state.dailyLogs.unshift(logItem);
    log('Daily log saved', `${logItem.date} (${logItem.feedQuantityKg} kg)`);
    saveDemoState(state);
    return { log: logItem } as T;
  }

  // Calendar
  if (path === '/api/calendar' && method === 'POST') {
    const task: CalendarTask = {
      id: `cal_${Date.now()}`,
      farmerId: activeUser.id,
      pondId: String(body.pondId || ''),
      title: String(body.title || ''),
      dueDate: String(body.dueDate || new Date().toISOString().slice(0, 10)),
      type: body.type || 'general',
      completed: false,
      createdAt: new Date().toISOString(),
    };
    state.calendarTasks.unshift(task);
    saveDemoState(state);
    return { task } as T;
  }

  const calMatch = path.match(/^\/api\/calendar\/([^/]+)$/);
  if (calMatch) {
    const id = calMatch[1];
    if (method === 'PATCH' || method === 'PUT') {
      const idx = state.calendarTasks.findIndex((t) => t.id === id);
      if (idx === -1) throw new ApiError('Task not found.', 404);
      state.calendarTasks[idx] = { ...state.calendarTasks[idx], ...body, id };
      saveDemoState(state);
      return { task: state.calendarTasks[idx] } as T;
    }
    if (method === 'DELETE') {
      state.calendarTasks = state.calendarTasks.filter((t) => t.id !== id);
      saveDemoState(state);
      return { ok: true } as T;
    }
  }

  // Markets refresh (honest demo message)
  if (path === '/api/markets/refresh' && method === 'POST') {
    const isTe = body.language === 'te';
    return {
      configured: false,
      prices: state.marketPrices,
      message: isTe
        ? 'నమూనా మార్కెట్ ధరలు మాత్రమే చూపించబడుతున్నాయి (ప్రత్యక్ష మార్కెట్ API అనుసంధానించబడలేదు).'
        : 'Showing demonstration sample market prices only (no live market API configured).',
    } as T;
  }

  // AI Error Reports
  if (path === '/api/ai-errors' && method === 'POST') {
    const report = {
      id: `err_${Date.now()}`,
      farmerId: activeUser.id,
      farmerName: activeUser.name,
      pondId: String(body.pondId || ''),
      contextType: body.contextType || 'water_analysis',
      description: String(body.description || ''),
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    state.aiErrors.unshift(report);
    saveDemoState(state);
    return { report } as T;
  }

  // Admin CRUD in Demo Mode
  if (path === '/api/admin/labs' && method === 'POST') {
    const lab: Laboratory = {
      id: `lab_${Date.now()}`,
      name: String(body.name || ''),
      state: String(body.state || 'Andhra Pradesh'),
      district: String(body.district || ''),
      locality: String(body.locality || ''),
      address: String(body.address || ''),
      phone: String(body.phone || ''),
      services: Array.isArray(body.services) ? body.services : [],
      timings: String(body.timings || ''),
      onSiteTestingVerified: Boolean(body.onSiteTestingVerified),
      lat: body.lat ?? null,
      lng: body.lng ?? null,
      verified: Boolean(body.verified),
      isDemo: Boolean(body.isDemo),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    state.labs.unshift(lab);
    log('Lab added', lab.name);
    saveDemoState(state);
    return { lab } as T;
  }

  const labMatch = path.match(/^\/api\/admin\/labs\/([^/]+)$/);
  if (labMatch) {
    const id = labMatch[1];
    if (method === 'PUT' || method === 'PATCH') {
      const idx = state.labs.findIndex((l) => l.id === id);
      if (idx !== -1) state.labs[idx] = { ...state.labs[idx], ...body, id };
      saveDemoState(state);
      return { lab: state.labs[idx] } as T;
    }
    if (method === 'DELETE') {
      state.labs = state.labs.filter((l) => l.id !== id);
      saveDemoState(state);
      return { ok: true } as T;
    }
  }

  const refMatch = path.match(/^\/api\/admin\/references\/([^/]+)\/([^/]+)$/);
  if (refMatch && method === 'PUT') {
    const [, sp, param] = refMatch;
    const idx = state.references.findIndex((r) => r.species === sp && r.parameter === param);
    if (idx !== -1) {
      state.references[idx] = {
        ...state.references[idx],
        ...body,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      saveDemoState(state);
      return { reference: state.references[idx] } as T;
    }
  }

  if (path === '/api/admin/market-prices' && method === 'POST') {
    const price: MarketPrice = {
      id: `mkt_${Date.now()}`,
      species: body.species === 'fish' ? 'fish' : 'shrimp',
      variety: String(body.variety || ''),
      sizeGrade: String(body.sizeGrade || ''),
      marketName: String(body.marketName || ''),
      state: String(body.state || 'Andhra Pradesh'),
      district: String(body.district || ''),
      pricePerKg: Number(body.pricePerKg || body.wholesalePricePerKg || body.retailPricePerKg || 0),
      ...(body.wholesalePricePerKg !== undefined ? { wholesalePricePerKg: Number(body.wholesalePricePerKg) } : {}),
      ...(body.retailPricePerKg !== undefined ? { retailPricePerKg: Number(body.retailPricePerKg) } : {}),
      lat: body.lat === undefined || body.lat === '' ? null : Number(body.lat),
      lng: body.lng === undefined || body.lng === '' ? null : Number(body.lng),
      source: String(body.source || 'Admin Demo Entry'),
      dataStatus: body.dataStatus || 'sample',
      lastUpdated: new Date().toISOString(),
      isDemo: Boolean(body.isDemo),
    };
    state.marketPrices.unshift(price);
    log('Market price added', `${price.marketName} ₹${price.pricePerKg}`);
    saveDemoState(state);
    return { price } as T;
  }

  const mktMatch = path.match(/^\/api\/admin\/market-prices\/([^/]+)$/);
  if (mktMatch && method === 'DELETE') {
    state.marketPrices = state.marketPrices.filter((m) => m.id !== mktMatch[1]);
    saveDemoState(state);
    return { ok: true } as T;
  }

  if (path === '/api/admin/schemes/verify' && method === 'POST') {
    return { checked: state.schemes.length, lastVerifiedAt: new Date().toISOString(), schemes: state.schemes } as T;
  }

  if (path === '/api/admin/schemes' && method === 'POST') {
    const scheme: GovScheme = {
      id: `sch_${Date.now()}`,
      titleEn: String(body.titleEn || ''),
      titleTe: String(body.titleTe || body.titleEn || ''),
      departmentEn: String(body.departmentEn || body.authority || ''),
      departmentTe: String(body.departmentTe || body.departmentEn || body.authority || ''),
      summaryEn: String(body.summaryEn || ''),
      summaryTe: String(body.summaryTe || body.summaryEn || ''),
      eligibilityEn: String(body.eligibilityEn || ''),
      eligibilityTe: String(body.eligibilityTe || body.eligibilityEn || ''),
      benefitsEn: String(body.benefitsEn || ''),
      benefitsTe: String(body.benefitsTe || body.benefitsEn || ''),
      applicationProcessEn: String(body.applicationProcessEn || ''),
      applicationProcessTe: String(body.applicationProcessTe || body.applicationProcessEn || ''),
      officialUrl: String(body.officialUrl || ''),
      applicationPortalUrl: body.applicationPortalUrl || undefined,
      contactInfo: body.contactInfo || undefined,
      source: 'Admin Demo Entry',
      authority: String(body.authority || body.departmentEn || ''),
      status: body.status || 'verify',
      linkVerified: Boolean(body.linkVerified),
      lastUpdated: new Date().toISOString().slice(0, 10),
      isDemo: true,
    };
    state.schemes.unshift(scheme);
    saveDemoState(state);
    return { scheme } as T;
  }

  const schMatch = path.match(/^\/api\/admin\/schemes\/([^/]+)$/);
  if (schMatch && method === 'DELETE') {
    state.schemes = state.schemes.filter((s) => s.id !== schMatch[1]);
    saveDemoState(state);
    return { ok: true } as T;
  }

  const errMatch = path.match(/^\/api\/admin\/ai-errors\/([^/]+)$/);
  if (errMatch && method === 'PATCH') {
    const idx = state.aiErrors.findIndex((e) => e.id === errMatch[1]);
    if (idx !== -1) {
      state.aiErrors[idx] = { ...state.aiErrors[idx], ...body };
      saveDemoState(state);
      return { report: state.aiErrors[idx] } as T;
    }
  }

  return {} as T;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (authToken && authToken.startsWith('demo_')) {
    return handleDemoApiRequest<T>(path, options);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0, 'NETWORK_ERROR');
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.code
    );
  }
  return data as T;
}

export async function sendOtpApi(mobile: string, purpose: 'login' | 'register' | 'reset') {
  return apiRequest<{
    ok: boolean;
    maskedMobile: string;
    expiresInSec: number;
    resendAfterSec: number;
    smsGatewayConfigured: boolean;
    smsDelivered?: boolean;
    smsNotice?: string;
    verificationCode?: string;
  }>('/api/auth/otp/send', {
    method: 'POST',
    body: JSON.stringify({ mobile, purpose }),
  });
}

export async function verifyOtpApi(mobile: string, purpose: 'login' | 'register' | 'reset', otp: string) {
  return apiRequest<{
    ok: boolean;
    verified: boolean;
    verificationToken: string;
    mobile: string;
  }>('/api/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ mobile, purpose, otp }),
  });
}

