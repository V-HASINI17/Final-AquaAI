import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisResult,
  DailyLog,
  Language,
  ParameterComparison,
  Pond,
  ReferenceRange,
  WaterMeasurements,
  WaterReport,
} from '../shared/types.js';

const PRIMARY_MODEL = 'gemini-helium';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export class GeminiServiceError extends Error {
  status: number;
  code: 'GEMINI_NOT_CONFIGURED' | 'GEMINI_RATE_LIMIT' | 'GEMINI_AUTH' | 'GEMINI_TIMEOUT' | 'GEMINI_FAILED';
  constructor(code: GeminiServiceError['code'], status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new GeminiServiceError('GEMINI_TIMEOUT', 504, 'AI request timed out.'));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function classifyGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;
  const raw = err as { status?: number; message?: string; code?: string } | null;
  const msg = String(raw?.message || '');
  const status = typeof raw?.status === 'number' ? raw.status : 0;
  if (msg.includes('GEMINI_NOT_CONFIGURED')) {
    return new GeminiServiceError('GEMINI_NOT_CONFIGURED', 503, 'Gemini API key is not configured.');
  }
  if (status === 429 || /429|quota|rate limit|resource_exhausted/i.test(msg)) {
    return new GeminiServiceError('GEMINI_RATE_LIMIT', 429, 'AI service is temporarily busy. Please try again shortly.');
  }
  if (status === 401 || status === 403 || /api key not valid|permission_denied|unauthenticated/i.test(msg)) {
    return new GeminiServiceError('GEMINI_AUTH', 503, 'AI service credentials need attention.');
  }
  if (/timeout|timed out|abort/i.test(msg)) {
    return new GeminiServiceError('GEMINI_TIMEOUT', 504, 'AI request timed out. Please try again.');
  }
  return new GeminiServiceError('GEMINI_FAILED', 502, 'AI request failed. Please try again.');
}

interface NonStreamingInteractionParams {
  input: unknown;
  store?: boolean;
  system_instruction?: string;
  generation_config?: {
    temperature?: number;
    max_output_tokens?: number;
    thinking_level?: string;
    [key: string]: unknown;
  };
  response_format?: unknown;
  [key: string]: unknown;
}

interface NonStreamingInteractionResult {
  output_text?: string;
}

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  params: NonStreamingInteractionParams,
  timeoutMs: number,
  preferLite = false
): Promise<NonStreamingInteractionResult> {
  const models = preferLite ? [FALLBACK_MODEL, PRIMARY_MODEL] : [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown = null;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const requestPayload = {
        ...params,
        model,
        stream: false,
      } as unknown as Parameters<GoogleGenAI['interactions']['create']>[0];
      const result = await withTimeout(
        ai.interactions.create(requestPayload),
        timeoutMs
      );
      return result as NonStreamingInteractionResult;
    } catch (err) {
      lastErr = err;
      const classified = classifyGeminiError(err);
      // Do not retry on auth/not-configured errors
      if (classified.code === 'GEMINI_AUTH' || classified.code === 'GEMINI_NOT_CONFIGURED') {
        throw classified;
      }
      if (i < models.length - 1) {
        console.warn(`Gemini model ${model} failed (${classified.code}); falling back to ${models[i + 1]}.`);
      }
    }
  }
  throw classifyGeminiError(lastErr);
}

const TELUGU_NUMBER_HINTS =
  'Understand spoken Telugu numbers and decimals accurately (e.g., యాభై=50, నలభై=40, ముప్పై=30, ఇరవై=20, పది=10, ఐదు=5, నాలుగు=4, మూడు=3, రెండు=2, ఒకటి=1, అర/హాఫ్=0.5, మూడున్నర=3.5, ఏడు పాయింట్ ఎనిమిది=7.8, జీరో పాయింట్ ఒకటి=0.1, కేజీ/కిలో=kg, గ్రాములు=g, గంటలు=hours).';

const SAFETY_SYSTEM_RULES = `
MANDATORY SAFETY RULES FOR AQUAFARM AI (SINGLE CENTRAL AGENT):
1. You are the single AquaFarm AI decision-support agent for both fish and shrimp farmers in India (especially Andhra Pradesh). Do NOT replace laboratories or qualified fisheries professionals.
2. NEVER invent, guess, or fabricate missing laboratory measurements, historical records, or market prices.
3. NEVER recommend chemical dosages, pesticide dosages, antibiotic dosages, or medication dosages.
4. NEVER mix fish and shrimp reference information. Determine whether the context is fish or shrimp from the selected pond/category and conversation, and use ONLY that species' reference data.
5. Clearly separate measured facts, possible explanations, possible risks, and practical follow-up steps.
6. Recommend contacting a qualified fisheries officer or local testing laboratory for sudden mortality, critical readings, uncertain data, or any treatment decision.
7. Write in simple, respectful, everyday language suitable for farmers. If Telugu ('te') is requested, EVERY sentence must be written in natural, simple Andhra Pradesh Telugu (only technical units/abbreviations like pH, DO, mg/L, ppt, °C remain as symbols). If English ('en') is requested, reply strictly in simple English.
8. Do NOT claim government authority or endorsement.
`.trim();

export async function extractWaterReportWithGemini(params: {
  base64Data: string;
  mimeType: string;
  fileName: string;
}): Promise<{
  testingDate: string | null;
  labName: string | null;
  reportRef: string | null;
  measurements: WaterMeasurements;
  extractionNotes: string;
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const inputType = params.mimeType === 'application/pdf' ? 'document' : 'image';

  try {
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: `${SAFETY_SYSTEM_RULES}\nExtract only visibly printed water-quality lab values including Total Hardness (mg/L or ppm). If a value is missing, blurred, or unreadable, set value to null and confidence to "missing" or "low". Never guess or invent numbers.`,
        input: [
          {
            type: inputType,
            mime_type: params.mimeType,
            data: params.base64Data,
          },
          {
            type: 'text',
            text: `Extract pond water testing report fields from this file (${params.fileName}). Return JSON strictly matching the schema. Set missing values to null.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              testingDate: { type: ['string', 'null'] },
              labName: { type: ['string', 'null'] },
              reportRef: { type: ['string', 'null'] },
              extractionNotes: { type: 'string' },
              measurements: {
                type: 'object',
                properties: {
                  ph: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  dissolvedOxygen: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  ammonia: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  nitrite: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  alkalinity: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  hardness: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  salinity: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  temperature: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                },
                required: ['ph', 'dissolvedOxygen', 'ammonia', 'nitrite', 'alkalinity', 'hardness', 'salinity', 'temperature'],
              },
            },
            required: ['testingDate', 'labName', 'reportRef', 'measurements', 'extractionNotes'],
          },
        },
      },
      35000,
      false
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_EXTRACTION_RESPONSE');
    return JSON.parse(text);
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function analyzeWaterQualityWithGemini(params: {
  pond: Pond;
  report: WaterReport;
  comparisons: ParameterComparison[];
  speciesReferences: ReferenceRange[];
  recentLogs: DailyLog[];
  language: Language;
}): Promise<Pick<
  AnalysisResult,
  'measuredSummary' | 'possibleExplanations' | 'possibleRisks' | 'suggestedNextSteps' | 'expertEscalation' | 'missingInfoQuestions'
>> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const langInstruction =
    params.language === 'te'
      ? 'Respond STRICTLY in natural, simple Andhra Pradesh Telugu (keep technical abbreviations like pH, DO, mg/L, ppt, °C clear).'
      : 'Respond STRICTLY in simple, clear, everyday English.';

  const promptPayload = {
    pond: {
      name: params.pond.name,
      species: params.pond.species,
      variety: params.pond.variety,
      areaAcres: params.pond.areaAcres,
      farmingStage: params.pond.farmingStage,
    },
    report: {
      testingDate: params.report.testingDate,
      labName: params.report.labName,
      reportRef: params.report.reportRef,
    },
    backendValidatedComparisons: params.comparisons,
    approvedSpeciesReferencesOnly: params.speciesReferences.map((r) => ({
      parameter: r.parameter,
      expectedUnit: r.expectedUnit,
      minSafe: r.minSafe,
      maxSafe: r.maxSafe,
      minCaution: r.minCaution,
      maxCaution: r.maxCaution,
      source: r.source,
    })),
    recentConfirmedDailyLogs: params.recentLogs.slice(0, 3).map((l) => ({
      date: l.date,
      feedQuantityKg: l.feedQuantityKg,
      feedingResponse: l.feedingResponse,
      mortalityCount: l.mortalityCount,
      waterAppearance: l.waterAppearance,
      aeratorHours: l.aeratorHours,
      observations: l.observations,
    })),
  };

  try {
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: `${SAFETY_SYSTEM_RULES}\n${langInstruction}\nBase your explanations ONLY on backendValidatedComparisons and approvedSpeciesReferencesOnly. Do not alter numeric statuses.`,
        input: `Explain this validated ${params.pond.species} pond water report simply for the farmer:\n${JSON.stringify(promptPayload)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              measuredSummary: { type: 'string' },
              possibleExplanations: { type: 'array', items: { type: 'string' } },
              possibleRisks: { type: 'array', items: { type: 'string' } },
              suggestedNextSteps: { type: 'array', items: { type: 'string' } },
              expertEscalation: {
                type: 'object',
                properties: {
                  recommended: { type: 'boolean' },
                  urgency: { type: 'string', enum: ['routine', 'soon', 'urgent'] },
                  reason: { type: 'string' },
                },
                required: ['recommended', 'urgency', 'reason'],
              },
              missingInfoQuestions: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'measuredSummary',
              'possibleExplanations',
              'possibleRisks',
              'suggestedNextSteps',
              'expertEscalation',
              'missingInfoQuestions',
            ],
          },
        },
      },
      25000,
      false
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_ANALYSIS_RESPONSE');
    return JSON.parse(text);
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function parseDailyLogVoiceWithGemini(params: {
  transcript: string;
  language: Language;
  pondSpecies: string;
}): Promise<{
  feedQuantityKg: number | null;
  feedingFrequency: number | null;
  feedingResponse: 'good' | 'moderate' | 'poor' | 'none' | null;
  mortalityCount: number | null;
  waterAppearance: 'clear' | 'light_green' | 'dark_green' | 'brownish' | 'cloudy' | 'foamy' | 'foul_smell' | null;
  avgBodyWeightGrams: number | null;
  aeratorHours: number | null;
  waterExchangePct: number | null;
  observations: string;
  uncertainFields: string[];
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  try {
    const obsLangHint =
      params.language === 'te'
        ? 'Write the "observations" field strictly in natural, simple Andhra Pradesh Telugu (keeping all numbers 0-9, decimals, and units unchanged). Understand input speech whether Telugu, English, or mixed.'
        : 'Write the "observations" field strictly in simple English (keeping all numbers 0-9, decimals, and units unchanged). Understand input speech whether Telugu, English, or mixed.';
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'minimal' },
        system_instruction: `${SAFETY_SYSTEM_RULES}\n${TELUGU_NUMBER_HINTS}\nExtract ONLY explicitly mentioned daily pond activity values from this farmer's spoken transcript (may be Telugu, English, or mixed). Set anything not clearly stated to null and list uncertain fields. Never guess missing numbers. ${obsLangHint}`,
        input: `Pond species: ${params.pondSpecies}. Transcript: "${params.transcript}"`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              feedQuantityKg: { type: ['number', 'null'] },
              feedingFrequency: { type: ['number', 'null'] },
              feedingResponse: { type: ['string', 'null'], enum: ['good', 'moderate', 'poor', 'none', null] },
              mortalityCount: { type: ['number', 'null'] },
              waterAppearance: {
                type: ['string', 'null'],
                enum: ['clear', 'light_green', 'dark_green', 'brownish', 'cloudy', 'foamy', 'foul_smell', null],
              },
              avgBodyWeightGrams: { type: ['number', 'null'] },
              aeratorHours: { type: ['number', 'null'] },
              waterExchangePct: { type: ['number', 'null'] },
              observations: { type: 'string' },
              uncertainFields: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'feedQuantityKg',
              'feedingFrequency',
              'feedingResponse',
              'mortalityCount',
              'waterAppearance',
              'avgBodyWeightGrams',
              'aeratorHours',
              'waterExchangePct',
              'observations',
              'uncertainFields',
            ],
          },
        },
      },
      15000,
      true
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_VOICE_PARSE_RESPONSE');
    return JSON.parse(text);
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function parseWaterReportVoiceWithGemini(params: {
  transcript: string;
  language: Language;
  pondSpecies: string;
}): Promise<{
  testingDate: string | null;
  labName: string | null;
  measurements: WaterMeasurements;
  missingParameters: string[];
  notes: string;
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const langHint =
    params.language === 'te'
      ? 'Write the "notes" field strictly in simple Andhra Pradesh Telugu.'
      : 'Write the "notes" field in simple English.';

  try {
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'minimal' },
        system_instruction: `${SAFETY_SYSTEM_RULES}\n${TELUGU_NUMBER_HINTS}\nExtract ONLY explicitly spoken water-quality parameters from the farmer's transcript (may be Telugu, English, or mixed). Supported parameters: pH, Dissolved Oxygen (DO, mg/L), Temperature (°C), Salinity (ppt), Ammonia (TAN, mg/L), Nitrite (mg/L), Alkalinity (mg/L), Total Hardness (mg/L). If a parameter is NOT clearly mentioned in the speech, you MUST set its value to null and confidence to "missing" and list it in missingParameters. NEVER guess or assume missing values. ${langHint} Keep all numbers (0-9), decimals, and units unchanged.`,
        input: `Pond species: ${params.pondSpecies}. Farmer spoken transcript: "${params.transcript}"`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              testingDate: { type: ['string', 'null'] },
              labName: { type: ['string', 'null'] },
              missingParameters: { type: 'array', items: { type: 'string' } },
              notes: { type: 'string' },
              measurements: {
                type: 'object',
                properties: {
                  ph: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  dissolvedOxygen: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  ammonia: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  nitrite: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  alkalinity: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  hardness: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  salinity: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                  temperature: {
                    type: 'object',
                    properties: {
                      value: { type: ['number', 'null'] },
                      unit: { type: 'string' },
                      confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                    },
                    required: ['value', 'unit', 'confidence'],
                  },
                },
                required: ['ph', 'dissolvedOxygen', 'ammonia', 'nitrite', 'alkalinity', 'hardness', 'salinity', 'temperature'],
              },
            },
            required: ['testingDate', 'labName', 'measurements', 'missingParameters', 'notes'],
          },
        },
      },
      15000,
      true
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_WATER_VOICE_PARSE_RESPONSE');
    return JSON.parse(text);
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export interface AssistantWeatherContext {
  location: string;
  sourceLabel: string;
  updatedAt: string;
  current?: {
    tempC: number;
    rainfallMm: number;
    windKmph: number;
    condition: string;
  };
  forecast: Array<{
    date: string;
    tempMin: number;
    tempMax: number;
    rainChancePct: number;
    rainfallMm: number;
    condition: string;
  }>;
}

export async function chatWithAssistantGemini(params: {
  question: string;
  language: Language;
  farmerName: string;
  pond: Pond | null;
  latestReport: WaterReport | null;
  latestLogs: DailyLog[];
  speciesReferences: ReferenceRange[];
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  weatherContext?: AssistantWeatherContext;
}): Promise<{ reply: string; replyEn: string; replyTe: string; suggestExpert: boolean }> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const context = {
    farmerName: params.farmerName,
    selectedPond: params.pond
      ? {
          name: params.pond.name,
          species: params.pond.species,
          variety: params.pond.variety,
          farmingStage: params.pond.farmingStage,
          areaAcres: params.pond.areaAcres,
        }
      : null,
    latestConfirmedReport: params.latestReport
      ? {
          testingDate: params.latestReport.testingDate,
          labName: params.latestReport.labName,
          measurements: params.latestReport.measurements,
        }
      : null,
    approvedSpeciesReferencesOnly: params.pond
      ? params.speciesReferences.map((r) => ({
          parameter: r.parameter,
          expectedUnit: r.expectedUnit,
          minSafe: r.minSafe,
          maxSafe: r.maxSafe,
        }))
      : [],
    recentLogs: params.latestLogs.slice(0, 2).map((l) => ({
      date: l.date,
      feedQuantityKg: l.feedQuantityKg,
      feedingResponse: l.feedingResponse,
      mortalityCount: l.mortalityCount,
      waterAppearance: l.waterAppearance,
    })),
    recentConversation: params.history.slice(-4).map((h) => ({
      role: h.role,
      text: h.text.slice(0, 320),
    })),
    liveWeatherContext: params.weatherContext || null,
  };

  try {
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction: `${SAFETY_SYSTEM_RULES}\nProvide the EXACT same helpful answer in BOTH English (replyEn) and natural, simple Andhra Pradesh Telugu (replyTe). Keep ALL numbers strictly as Western digits 0-9 with exact decimals and units (pH, DO, mg/L, ppt, °C, kg, g, ₹, %). Keep both concise (3–6 short sentences or brief bullet points). Do not give chemical, pesticide, or antibiotic dosages. For weather questions, use only liveWeatherContext when present and mention that its forecast is location-specific and time-sensitive. If it is absent, say that a live forecast is not available and direct the farmer to the Weather page; never guess weather.`,
        input: `Context:\n${JSON.stringify(context)}\n\nFarmer question: ${params.question}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              replyEn: { type: 'string' },
              replyTe: { type: 'string' },
              suggestExpert: { type: 'boolean' },
            },
            required: ['replyEn', 'replyTe', 'suggestExpert'],
          },
        },
      },
      22000,
      true
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_CHAT_RESPONSE');
    const parsed = JSON.parse(text) as { replyEn: string; replyTe: string; suggestExpert: boolean };
    return {
      reply: params.language === 'te' ? parsed.replyTe : parsed.replyEn,
      replyEn: parsed.replyEn,
      replyTe: parsed.replyTe,
      suggestExpert: Boolean(parsed.suggestExpert),
    };
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function parseGenericFormVoiceWithGemini(params: {
  formType: 'profile' | 'pond' | 'expert_request';
  transcript: string;
  language: Language;
}): Promise<{
  fields: Record<string, string | number | null>;
  uncertainFields: string[];
  notes: string;
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const schemaDesc: Record<typeof params.formType, string> = {
    profile: 'Extract only clearly spoken fields: name (string), mobile (string 10 digits), district (string), locality (village/mandal string).',
    pond: 'Extract only clearly spoken fields: name (pond name string), areaAcres (number), species ("fish" or "shrimp"), variety (string), stockingDate (YYYY-MM-DD or null), initialStockingQty (number or null), notes (water source/farming type/extra notes string).',
    expert_request: 'Extract only clearly spoken fields: farmerName (string), pondLocation (string), species ("fish" or "shrimp"), symptoms (string), problemDescription (string), contactPhone (string).',
  };

  const langHint =
    params.language === 'te'
      ? 'Write ALL descriptive text values (notes, symptoms, problemDescription) strictly in simple Andhra Pradesh Telugu while keeping names/phones/dates/numbers (0-9) exact. Understand Telugu, English, or mixed input.'
      : 'Write ALL descriptive text values (notes, symptoms, problemDescription) strictly in simple English while keeping names/phones/dates/numbers (0-9) exact. Understand Telugu, English, or mixed input.';

  try {
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'minimal' },
        system_instruction: `${SAFETY_SYSTEM_RULES}\n${TELUGU_NUMBER_HINTS}\n${schemaDesc[params.formType]} Never invent or guess missing values — set anything not clearly stated to null and list uncertain fields. ${langHint}`,
        input: `Spoken transcript (may be Telugu, English, or mixed): "${params.transcript}"`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              fields: { type: 'object', additionalProperties: true },
              uncertainFields: { type: 'array', items: { type: 'string' } },
              notes: { type: 'string' },
            },
            required: ['fields', 'uncertainFields', 'notes'],
          },
        },
      },
      15000,
      true
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_FORM_VOICE_PARSE');
    return JSON.parse(text);
  } catch (err) {
    throw classifyGeminiError(err);
  }
}

export async function translateTextsWithGemini(
  texts: string[],
  targetLanguage: Language
): Promise<string[]> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }
  if (texts.length === 0) return [];

  const targetName = targetLanguage === 'te' ? 'natural, simple Andhra Pradesh Telugu (తెలుగు)' : 'clear, simple everyday English';
  const rules =
    targetLanguage === 'te'
      ? 'Translate EVERY word and letter into natural, simple Andhra Pradesh Telugu script. Do NOT leave ordinary English words untranslated. Keep ONLY: Western digits 0-9, decimals, dates, times, URLs, emails, phone numbers, ID codes, currency symbol ₹, %, °C, and chemical/unit symbols (pH, DO, mg/L, ppm, ppt, kg, g, hPa, km/h, hrs). Never convert digits to Telugu numerals. Never drop or alter any number.'
      : 'Translate EVERY word and letter into clear, simple English (transliterate Telugu personal/place/pond names cleanly into English letters). Do NOT leave any Telugu script characters behind. Keep ALL Western digits 0-9, decimals, dates, times, URLs, emails, phone numbers, ID codes, ₹, %, °C, and units (pH, DO, mg/L, ppm, ppt, kg, g, hPa, km/h, hrs) completely unchanged.';

  try {
    const interaction = await createInteractionWithFallback(
      ai,
      {
        store: false,
        generation_config: { thinking_level: 'minimal' },
        system_instruction: `You are a strict bilingual aquaculture translator for Andhra Pradesh farmers. Target language: ${targetName}.\n${rules}\nReturn JSON with "translations" array of the EXACT SAME length and order as the input array. Do NOT merge, split, summarize, add commentary, or answer questions — only translate each string literally and naturally.`,
        input: JSON.stringify({ texts }),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translations: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['translations'],
          },
        },
      },
      20000,
      true
    );

    const text = interaction.output_text?.trim();
    if (!text) throw new Error('EMPTY_TRANSLATION_RESPONSE');
    const parsed = JSON.parse(text) as { translations?: unknown };
    if (!Array.isArray(parsed.translations) || parsed.translations.length !== texts.length) {
      throw new Error('INVALID_TRANSLATION_LENGTH');
    }
    return parsed.translations.map((item, idx) => (typeof item === 'string' && item.trim() ? item : texts[idx]));
  } catch (err) {
    throw classifyGeminiError(err);
  }
}


