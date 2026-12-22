import mongoose, { Schema, type Model } from 'mongoose';
import type {
  ActivityLog,
  AiErrorReport,
  AnalysisResult,
  CalendarTask,
  DailyLog,
  ExpertContact,
  ExpertRequest,
  GovScheme,
  Laboratory,
  MarketPrice,
  Pond,
  ReferenceRange,
  WaterReport,
} from '../shared/types.js';

export interface UserDoc {
  id: string;
  name: string;
  mobile: string;
  state: string;
  district: string;
  locality: string;
  location: string;
  preferredLanguage: 'en' | 'te';
  role: 'farmer' | 'admin';
  passwordHash?: string;
  passwordSalt?: string;
  createdAt: string;
}

export interface OtpDoc {
  key: string;
  mobile: string;
  purpose: 'login' | 'register' | 'reset';
  otpHash: string;
  salt: string;
  expiresAt: Date;
  resendAt: Date;
  attempts: number;
  verified: boolean;
  verificationToken?: string;
  verificationExpiresAt?: Date;
}

export interface AppConfigDoc {
  key: string;
  claimedAdminHash?: string;
  claimedAdminSalt?: string;
  lastSchemeCheckAt?: string | null;
}

export interface ChatHistoryDoc {
  id: string;
  userId: string;
  pondId?: string;
  role: 'user' | 'assistant';
  textEn: string;
  textTe: string;
  engine?: 'gemini' | 'fallback';
  suggestExpert?: boolean;
  timestamp: string;
}

const cleanJson = {
  virtuals: false,
  versionKey: false,
  transform: (_doc: unknown, ret: Record<string, unknown>) => {
    delete ret._id;
    delete ret.__v;
    return ret;
  },
};

const userSchema = new Schema<UserDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    mobile: { type: String, required: true, index: true },
    state: { type: String, default: 'Andhra Pradesh' },
    district: { type: String, default: '' },
    locality: { type: String, default: '' },
    location: { type: String, default: '' },
    preferredLanguage: { type: String, enum: ['en', 'te'], default: 'te' },
    role: { type: String, enum: ['farmer', 'admin'], default: 'farmer', index: true },
    passwordHash: { type: String },
    passwordSalt: { type: String },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

userSchema.index({ role: 1, mobile: 1 }, { unique: true });

const pondSchema = new Schema<Pond>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    areaAcres: { type: Number, required: true },
    species: { type: String, enum: ['fish', 'shrimp'], required: true },
    variety: { type: String, default: '' },
    stockingDate: { type: String, default: '' },
    initialStockingQty: { type: Number, default: null },
    farmingStage: {
      type: String,
      enum: ['preparation', 'stocking', 'grow_out', 'mid_culture', 'pre_harvest', 'harvest'],
      default: 'grow_out',
    },
    notes: { type: String, default: '' },
    state: { type: String, default: '' },
    district: { type: String, default: '' },
    locality: { type: String, default: '' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const measurementSchema = new Schema(
  {
    value: { type: Number, default: null },
    unit: { type: String, default: '' },
    confidence: { type: String, enum: ['high', 'medium', 'low', 'missing'], default: 'missing' },
    rawText: { type: String },
  },
  { _id: false }
);

const waterReportSchema = new Schema<WaterReport>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    pondId: { type: String, required: true, index: true },
    testingDate: { type: String, required: true },
    reportRef: { type: String, required: true },
    labName: { type: String, required: true },
    sourceFileName: { type: String },
    extractionMethod: {
      type: String,
      enum: ['gemini_vision', 'manual_entry', 'voice_confirmed'],
      default: 'manual_entry',
    },
    confirmed: { type: Boolean, default: true },
    measurements: {
      ph: { type: measurementSchema, required: true },
      dissolvedOxygen: { type: measurementSchema, required: true },
      ammonia: { type: measurementSchema, required: true },
      nitrite: { type: measurementSchema, required: true },
      alkalinity: { type: measurementSchema, required: true },
      hardness: { type: measurementSchema, required: false },
      salinity: { type: measurementSchema, required: true },
      temperature: { type: measurementSchema, required: true },
    },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const parameterComparisonSchema = new Schema(
  {
    parameter: { type: String, required: true },
    measuredValue: { type: Number, default: null },
    measuredUnit: { type: String, default: '' },
    expectedUnit: { type: String, default: null },
    minSafe: { type: Number, default: null },
    maxSafe: { type: Number, default: null },
    status: {
      type: String,
      enum: ['normal', 'caution', 'critical', 'missing', 'unit_mismatch', 'no_reference'],
      required: true,
    },
    noteEn: { type: String, default: '' },
    noteTe: { type: String, default: '' },
  },
  { _id: false }
);

const analysisSchema = new Schema<AnalysisResult>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    pondId: { type: String, required: true, index: true },
    reportId: { type: String, required: true, index: true },
    species: { type: String, enum: ['fish', 'shrimp'], required: true },
    language: { type: String, enum: ['en', 'te'], default: 'en' },
    overallStatus: { type: String, enum: ['normal', 'caution', 'critical', 'incomplete'], required: true },
    comparisons: { type: [parameterComparisonSchema], default: [] },
    measuredSummary: { type: String, default: '' },
    possibleExplanations: { type: [String], default: [] },
    possibleRisks: { type: [String], default: [] },
    suggestedNextSteps: { type: [String], default: [] },
    expertEscalation: {
      recommended: { type: Boolean, default: false },
      urgency: { type: String, enum: ['routine', 'soon', 'urgent'], default: 'routine' },
      reason: { type: String, default: '' },
    },
    missingInfoQuestions: { type: [String], default: [] },
    referenceSourceNote: { type: String, default: '' },
    aiEngine: { type: String, enum: ['gemini', 'deterministic_fallback'], default: 'deterministic_fallback' },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const dailyLogSchema = new Schema<DailyLog>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    pondId: { type: String, required: true, index: true },
    date: { type: String, required: true, index: true },
    feedQuantityKg: { type: Number, required: true },
    feedingFrequency: { type: Number, required: true },
    feedingResponse: { type: String, enum: ['good', 'moderate', 'poor', 'none'], default: 'good' },
    mortalityCount: { type: Number, default: 0 },
    waterAppearance: {
      type: String,
      enum: ['clear', 'light_green', 'dark_green', 'brownish', 'cloudy', 'foamy', 'foul_smell'],
      default: 'light_green',
    },
    avgBodyWeightGrams: { type: Number, default: null },
    aeratorHours: { type: Number, default: 0 },
    waterExchangePct: { type: Number, default: 0 },
    observations: { type: String, default: '' },
    entryMethod: { type: String, enum: ['manual', 'voice_confirmed'], default: 'manual' },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const labSchema = new Schema<Laboratory>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    state: { type: String, default: 'Andhra Pradesh' },
    district: { type: String, required: true, index: true },
    locality: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, required: true },
    services: { type: [String], default: [] },
    onSiteTestingVerified: { type: Boolean, default: false },
    verified: { type: Boolean, default: false },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    timings: { type: String, default: '' },
    isDemo: { type: Boolean, default: false },
    updatedAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const expertSchema = new Schema<ExpertContact>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    roleTitle: { type: String, required: true },
    category: {
      type: String,
      enum: ['aquaculture_expert', 'fisheries_officer', 'lab_specialist', 'support_helpline'],
      default: 'aquaculture_expert',
    },
    specialization: { type: String, default: '' },
    state: { type: String, default: 'Andhra Pradesh' },
    district: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, required: true },
    verified: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    updatedAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const expertRequestSchema = new Schema<ExpertRequest>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    farmerName: { type: String, required: true },
    pondId: { type: String },
    pondLocation: { type: String, required: true },
    species: { type: String, enum: ['fish', 'shrimp'], required: true },
    symptoms: { type: String, default: '' },
    problemDescription: { type: String, required: true },
    contactPhone: { type: String, required: true },
    entryMethod: { type: String, enum: ['manual', 'voice_confirmed'], default: 'manual' },
    status: { type: String, enum: ['submitted', 'in_review', 'resolved'], default: 'submitted' },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const marketPriceSchema = new Schema<MarketPrice>(
  {
    id: { type: String, required: true, unique: true, index: true },
    species: { type: String, enum: ['fish', 'shrimp'], required: true, index: true },
    variety: { type: String, default: '' },
    sizeGrade: { type: String, default: '' },
    marketName: { type: String, default: '' },
    state: { type: String, default: 'Andhra Pradesh' },
    district: { type: String, default: '' },
    pricePerKg: { type: Number, required: true },
    wholesalePricePerKg: { type: Number, default: undefined },
    retailPricePerKg: { type: Number, default: undefined },
    lat: { type: Number, default: undefined },
    lng: { type: Number, default: undefined },
    source: { type: String, default: 'Admin Entry' },
    dataStatus: { type: String, enum: ['live', 'historical', 'sample', 'manual'], default: 'manual' },
    lastUpdated: { type: String, required: true },
    isDemo: { type: Boolean, default: false },
  },
  { toJSON: cleanJson, timestamps: false }
);

const schemeSchema = new Schema<GovScheme>(
  {
    id: { type: String, required: true, unique: true, index: true },
    titleEn: { type: String, required: true },
    titleTe: { type: String, required: true },
    departmentEn: { type: String, default: '' },
    departmentTe: { type: String, default: '' },
    summaryEn: { type: String, default: '' },
    summaryTe: { type: String, default: '' },
    eligibilityEn: { type: String, default: '' },
    eligibilityTe: { type: String, default: '' },
    benefitsEn: { type: String, default: '' },
    benefitsTe: { type: String, default: '' },
    applicationProcessEn: { type: String, default: '' },
    applicationProcessTe: { type: String, default: '' },
    officialUrl: { type: String, default: '' },
    applicationPortalUrl: { type: String },
    category: {
      type: String,
      enum: ['ap_state', 'central', 'registration', 'electricity', 'compliance'],
      default: 'central',
    },
    requiredDocsEn: { type: String },
    requiredDocsTe: { type: String },
    importantDatesEn: { type: String },
    importantDatesTe: { type: String },
    contactInfo: { type: String },
    source: { type: String, default: '' },
    authority: { type: String, default: '' },
    status: { type: String, enum: ['active', 'inactive', 'verify'], default: 'verify' },
    linkVerified: { type: Boolean, default: false },
    lastUpdated: { type: String, required: true },
    lastVerifiedAt: { type: String },
    httpStatus: { type: Number, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { toJSON: cleanJson, timestamps: false }
);

const referenceRangeSchema = new Schema<ReferenceRange>(
  {
    species: { type: String, enum: ['fish', 'shrimp'], required: true, index: true },
    parameter: {
      type: String,
      enum: ['ph', 'dissolvedOxygen', 'ammonia', 'nitrite', 'alkalinity', 'salinity', 'temperature'],
      required: true,
    },
    labelEn: { type: String, required: true },
    labelTe: { type: String, required: true },
    expectedUnit: { type: String, required: true },
    minSafe: { type: Number, required: true },
    maxSafe: { type: Number, required: true },
    minCaution: { type: Number, required: true },
    maxCaution: { type: Number, required: true },
    source: { type: String, default: '' },
    approvedBy: { type: String, default: '' },
    updatedAt: { type: String, required: true },
    isDemo: { type: Boolean, default: false },
  },
  { toJSON: cleanJson, timestamps: false }
);

referenceRangeSchema.index({ species: 1, parameter: 1 }, { unique: true });

const calendarTaskSchema = new Schema<CalendarTask>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    pondId: { type: String, default: '' },
    title: { type: String, required: true },
    type: {
      type: String,
      enum: ['water_test', 'daily_log', 'follow_up', 'growth_check', 'general'],
      default: 'general',
    },
    dueDate: { type: String, required: true },
    completed: { type: Boolean, default: false },
    notes: { type: String, default: '' },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const aiErrorSchema = new Schema<AiErrorReport>(
  {
    id: { type: String, required: true, unique: true, index: true },
    farmerId: { type: String, required: true, index: true },
    farmerName: { type: String, required: true },
    pondId: { type: String },
    analysisId: { type: String },
    contextType: {
      type: String,
      enum: ['water_analysis', 'report_extraction', 'assistant_chat'],
      default: 'water_analysis',
    },
    description: { type: String, required: true },
    status: { type: String, enum: ['open', 'reviewed', 'resolved'], default: 'open' },
    adminNotes: { type: String },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const activityLogSchema = new Schema<ActivityLog>(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true },
    role: { type: String, enum: ['farmer', 'admin'], required: true },
    action: { type: String, required: true },
    details: { type: String, default: '' },
    createdAt: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

const otpSchema = new Schema<OtpDoc>(
  {
    key: { type: String, required: true, unique: true, index: true },
    mobile: { type: String, required: true, index: true },
    purpose: { type: String, enum: ['login', 'register', 'reset'], required: true },
    otpHash: { type: String, required: true },
    salt: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 600 } },
    resendAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    verified: { type: Boolean, default: false },
    verificationToken: { type: String, index: true },
    verificationExpiresAt: { type: Date },
  },
  { toJSON: cleanJson, timestamps: false }
);

const appConfigSchema = new Schema<AppConfigDoc>(
  {
    key: { type: String, required: true, unique: true, index: true },
    claimedAdminHash: { type: String },
    claimedAdminSalt: { type: String },
    lastSchemeCheckAt: { type: String, default: null },
  },
  { toJSON: cleanJson, timestamps: false }
);

const chatHistorySchema = new Schema<ChatHistoryDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    pondId: { type: String },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    textEn: { type: String, required: true },
    textTe: { type: String, required: true },
    engine: { type: String, enum: ['gemini', 'fallback'] },
    suggestExpert: { type: Boolean },
    timestamp: { type: String, required: true },
  },
  { toJSON: cleanJson, timestamps: false }
);

function getModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);
}

export const UserModel = getModel<UserDoc>('User', userSchema);
export const PondModel = getModel<Pond>('Pond', pondSchema);
export const WaterReportModel = getModel<WaterReport>('WaterReport', waterReportSchema);
export const AnalysisModel = getModel<AnalysisResult>('AnalysisResult', analysisSchema);
export const DailyLogModel = getModel<DailyLog>('DailyLog', dailyLogSchema);
export const LabModel = getModel<Laboratory>('Laboratory', labSchema);
export const ExpertModel = getModel<ExpertContact>('ExpertContact', expertSchema);
export const ExpertRequestModel = getModel<ExpertRequest>('ExpertRequest', expertRequestSchema);
export const MarketPriceModel = getModel<MarketPrice>('MarketPrice', marketPriceSchema);
export const SchemeModel = getModel<GovScheme>('GovScheme', schemeSchema);
export const ReferenceRangeModel = getModel<ReferenceRange>('ReferenceRange', referenceRangeSchema);
export const CalendarTaskModel = getModel<CalendarTask>('CalendarTask', calendarTaskSchema);
export const AiErrorModel = getModel<AiErrorReport>('AiErrorReport', aiErrorSchema);
export const ActivityLogModel = getModel<ActivityLog>('ActivityLog', activityLogSchema);
export const OtpModel = getModel<OtpDoc>('OtpRecord', otpSchema);
export const AppConfigModel = getModel<AppConfigDoc>('AppConfig', appConfigSchema);
export const ChatHistoryModel = getModel<ChatHistoryDoc>('ChatHistory', chatHistorySchema);
