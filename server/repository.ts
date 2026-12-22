import crypto from 'crypto';
import { isMongoConnected } from './db.js';
import {
  ActivityLogModel,
  AiErrorModel,
  AnalysisModel,
  AppConfigModel,
  CalendarTaskModel,
  ChatHistoryModel,
  DailyLogModel,
  ExpertModel,
  ExpertRequestModel,
  LabModel,
  MarketPriceModel,
  OtpModel,
  PondModel,
  ReferenceRangeModel,
  SchemeModel,
  UserModel,
  WaterReportModel,
  type UserDoc,
} from './models.js';
import { generateId, hashPassword, store, verifyPassword } from './store.js';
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
  Language,
  MarketPrice,
  Pond,
  ReferenceRange,
  SpeciesType,
  User,
  UserRole,
  WaterParamKey,
  WaterReport,
} from '../shared/types.js';

const APP_CONFIG_KEY = 'aquafarm_portal_config';
const ADMIN_USER_ID = 'usr_admin_1';
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 30 * 1000;
const OTP_VERIFICATION_TOKEN_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function sanitizeUser(u: UserDoc): User {
  return {
    id: u.id,
    name: u.name,
    mobile: u.mobile,
    state: u.state,
    district: u.district,
    locality: u.locality,
    location: u.location,
    preferredLanguage: u.preferredLanguage,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function hashOtp(otp: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

interface MemoryOtpEntry {
  key: string;
  mobile: string;
  purpose: 'login' | 'register' | 'reset';
  otpHash: string;
  salt: string;
  expiresAt: number;
  resendAt: number;
  attempts: number;
  verified: boolean;
  verificationToken?: string;
  verificationExpiresAt?: number;
}

const memoryOtps = new Map<string, MemoryOtpEntry>();

export async function seedMongoIfEmpty(): Promise<void> {
  if (!isMongoConnected()) return;

  // Ensure the protected admin record exists (never with a hardcoded password).
  const adminExists = await UserModel.findOne({ id: ADMIN_USER_ID }).lean();
  if (!adminExists) {
    await UserModel.create({
      id: ADMIN_USER_ID,
      name: 'Portal Administrator',
      mobile: '0000000000',
      state: 'Andhra Pradesh',
      district: 'NTR',
      locality: 'Vijayawada',
      location: 'Vijayawada, NTR, Andhra Pradesh',
      preferredLanguage: 'en',
      role: 'admin',
      createdAt: new Date().toISOString(),
    });
  }

  // Seed separate fish & shrimp baseline reference ranges once.
  const refCount = await ReferenceRangeModel.countDocuments();
  if (refCount === 0 && store.references.length > 0) {
    await ReferenceRangeModel.insertMany(store.references, { ordered: false }).catch(() => {});
  }

  // Seed official government schemes once (verified links, no invented claims).
  const schemeCount = await SchemeModel.countDocuments();
  if (schemeCount === 0 && store.schemes.length > 0) {
    await SchemeModel.insertMany(store.schemes, { ordered: false }).catch(() => {});
  }

  // Ensure config singleton exists.
  const cfg = await AppConfigModel.findOne({ key: APP_CONFIG_KEY }).lean();
  if (!cfg) {
    await AppConfigModel.create({
      key: APP_CONFIG_KEY,
      lastSchemeCheckAt: null,
    });
  }
}

export const repo = {
  // ---- Admin / Config ----
  isAdminEnvConfigured(): boolean {
    return store.isAdminEnvConfigured();
  },

  async isAdminConfigured(): Promise<boolean> {
    if (store.isAdminEnvConfigured()) return true;
    if (isMongoConnected()) {
      const cfg = await AppConfigModel.findOne({ key: APP_CONFIG_KEY }).lean();
      return Boolean(cfg?.claimedAdminHash && cfg?.claimedAdminSalt);
    }
    return store.isAdminConfigured();
  },

  async claimInitialAdminPassword(password: string): Promise<boolean> {
    if (await this.isAdminConfigured()) return false;
    const { hash, salt } = hashPassword(password);
    if (isMongoConnected()) {
      const updated = await AppConfigModel.findOneAndUpdate(
        {
          key: APP_CONFIG_KEY,
          $or: [{ claimedAdminHash: { $exists: false } }, { claimedAdminHash: null }, { claimedAdminHash: '' }],
        },
        { $set: { claimedAdminHash: hash, claimedAdminSalt: salt } },
        { new: true, upsert: true }
      ).lean();
      if (!updated) return false;
      await this.logActivity(ADMIN_USER_ID, 'Portal Administrator', 'admin', 'Admin password claimed', 'Initial admin password configured on first run.');
      return true;
    }
    return store.claimInitialAdminPassword(password);
  },

  async verifyAdminPasscode(password: string): Promise<boolean> {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPass);
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    }
    if (isMongoConnected()) {
      const cfg = await AppConfigModel.findOne({ key: APP_CONFIG_KEY }).lean();
      if (cfg?.claimedAdminHash && cfg?.claimedAdminSalt) {
        return verifyPassword(password, cfg.claimedAdminSalt, cfg.claimedAdminHash);
      }
      return false;
    }
    return store.verifyAdminPasscode(password);
  },

  async getAdminUser(): Promise<User> {
    if (isMongoConnected()) {
      const found = await UserModel.findOne({ role: 'admin' }).lean();
      if (found) return sanitizeUser(found);
    }
    const admin = store.users.find((u) => u.role === 'admin')!;
    return store.sanitizeUser(admin);
  },

  async getLastSchemeCheckAt(): Promise<string | null> {
    if (isMongoConnected()) {
      const cfg = await AppConfigModel.findOne({ key: APP_CONFIG_KEY }).lean();
      return cfg?.lastSchemeCheckAt || null;
    }
    return store.lastSchemeCheckAt;
  },

  async setLastSchemeCheckAt(checkedAt: string): Promise<void> {
    if (isMongoConnected()) {
      await AppConfigModel.findOneAndUpdate(
        { key: APP_CONFIG_KEY },
        { $set: { lastSchemeCheckAt: checkedAt } },
        { upsert: true }
      );
      return;
    }
    store.lastSchemeCheckAt = checkedAt;
  },

  // ---- Users ----
  async findUserById(id: string): Promise<User | null> {
    if (isMongoConnected()) {
      const u = await UserModel.findOne({ id }).lean();
      return u ? sanitizeUser(u) : null;
    }
    const found = store.users.find((u) => u.id === id);
    return found ? store.sanitizeUser(found) : null;
  },

  async findFarmerByMobile(mobile: string): Promise<UserDoc | null> {
    if (isMongoConnected()) {
      const u = await UserModel.findOne({ role: 'farmer', mobile }).lean();
      return u || null;
    }
    const found = store.users.find((u) => u.role === 'farmer' && u.mobile === mobile);
    return found || null;
  },

  async createFarmer(input: {
    name: string;
    mobile: string;
    state: string;
    district: string;
    locality: string;
    password: string;
    preferredLanguage: Language;
  }): Promise<User> {
    const location = [input.locality, input.district, input.state].filter(Boolean).join(', ');
    const { hash, salt } = hashPassword(input.password);
    const doc: UserDoc = {
      id: generateId('usr'),
      name: input.name,
      mobile: input.mobile,
      state: input.state,
      district: input.district,
      locality: input.locality,
      location,
      preferredLanguage: input.preferredLanguage,
      role: 'farmer', // Never allow public admin self-registration
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };
    if (isMongoConnected()) {
      await UserModel.create(doc);
    } else {
      store.users.push(doc);
    }
    await this.logActivity(doc.id, doc.name, 'farmer', 'Farmer registered', location);
    return sanitizeUser(doc);
  },

  async updateUserPassword(userId: string, newPassword: string): Promise<boolean> {
    const { hash, salt } = hashPassword(newPassword);
    if (isMongoConnected()) {
      const updated = await UserModel.findOneAndUpdate(
        { id: userId, role: 'farmer' },
        { $set: { passwordHash: hash, passwordSalt: salt } },
        { new: true }
      ).lean();
      return Boolean(updated);
    }
    const user = store.users.find((u) => u.id === userId && u.role === 'farmer');
    if (!user) return false;
    user.passwordHash = hash;
    user.passwordSalt = salt;
    return true;
  },

  async updateUserProfile(
    userId: string,
    patch: Partial<Pick<User, 'name' | 'state' | 'district' | 'locality' | 'preferredLanguage'>>
  ): Promise<User | null> {
    if (isMongoConnected()) {
      const existing = await UserModel.findOne({ id: userId }).lean();
      if (!existing) return null;
      const next = {
        name: patch.name || existing.name,
        state: patch.state || existing.state,
        district: patch.district || existing.district,
        locality: patch.locality !== undefined ? patch.locality : existing.locality,
        preferredLanguage: patch.preferredLanguage || existing.preferredLanguage,
      };
      const location = [next.locality, next.district, next.state].filter(Boolean).join(', ');
      const updated = await UserModel.findOneAndUpdate(
        { id: userId },
        { $set: { ...next, location } },
        { new: true }
      ).lean();
      return updated ? sanitizeUser(updated) : null;
    }
    const user = store.users.find((u) => u.id === userId);
    if (!user) return null;
    if (patch.name) user.name = patch.name;
    if (patch.state) user.state = patch.state;
    if (patch.district) user.district = patch.district;
    if (patch.locality !== undefined) user.locality = patch.locality;
    user.location = [user.locality, user.district, user.state].filter(Boolean).join(', ');
    if (patch.preferredLanguage === 'en' || patch.preferredLanguage === 'te') {
      user.preferredLanguage = patch.preferredLanguage;
    }
    return store.sanitizeUser(user);
  },

  async listFarmers(): Promise<User[]> {
    if (isMongoConnected()) {
      const list = await UserModel.find({ role: 'farmer' }).sort({ createdAt: -1 }).lean();
      return list.map(sanitizeUser);
    }
    return store.users.filter((u) => u.role === 'farmer').map((u) => store.sanitizeUser(u));
  },

  // ---- OTP Management (TTL + Salted Hash + Cooldown + Max Attempts) ----
  async issueOtp(
    mobile: string,
    purpose: 'login' | 'register' | 'reset'
  ): Promise<{ ok: true; otp: string; expiresInSec: number; resendAfterSec: number } | { ok: false; waitSec: number }> {
    const key = `${purpose}:${mobile}`;
    const now = Date.now();
    const otp = crypto.randomInt(100000, 999999).toString();
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(otp, salt);

    if (isMongoConnected()) {
      const existing = await OtpModel.findOne({ key }).lean();
      if (existing && !existing.verified && now < new Date(existing.resendAt).getTime()) {
        const waitSec = Math.ceil((new Date(existing.resendAt).getTime() - now) / 1000);
        return { ok: false, waitSec };
      }
      await OtpModel.findOneAndUpdate(
        { key },
        {
          $set: {
            key,
            mobile,
            purpose,
            otpHash,
            salt,
            expiresAt: new Date(now + OTP_TTL_MS),
            resendAt: new Date(now + OTP_COOLDOWN_MS),
            attempts: 0,
            verified: false,
            verificationToken: undefined,
            verificationExpiresAt: undefined,
          },
        },
        { upsert: true }
      );
    } else {
      const existing = memoryOtps.get(key);
      if (existing && !existing.verified && now < existing.resendAt) {
        const waitSec = Math.ceil((existing.resendAt - now) / 1000);
        return { ok: false, waitSec };
      }
      memoryOtps.set(key, {
        key,
        mobile,
        purpose,
        otpHash,
        salt,
        expiresAt: now + OTP_TTL_MS,
        resendAt: now + OTP_COOLDOWN_MS,
        attempts: 0,
        verified: false,
      });
    }

    return {
      ok: true,
      otp,
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
      resendAfterSec: Math.floor(OTP_COOLDOWN_MS / 1000),
    };
  },

  async verifyOtp(
    mobile: string,
    purpose: 'login' | 'register' | 'reset',
    otp: string
  ): Promise<
    | { ok: true; verificationToken: string }
    | { ok: false; code: 'OTP_MISSING' | 'OTP_EXPIRED' | 'OTP_LOCKED' | 'OTP_MISMATCH'; remainingAttempts?: number }
  > {
    const key = `${purpose}:${mobile}`;
    const now = Date.now();

    if (isMongoConnected()) {
      const rec = await OtpModel.findOne({ key });
      if (!rec || rec.verified) return { ok: false, code: 'OTP_MISSING' };
      if (now > new Date(rec.expiresAt).getTime()) {
        await OtpModel.deleteOne({ key });
        return { ok: false, code: 'OTP_EXPIRED' };
      }
      if (rec.attempts >= OTP_MAX_ATTEMPTS) {
        await OtpModel.deleteOne({ key });
        return { ok: false, code: 'OTP_LOCKED' };
      }
      const candidate = hashOtp(otp, rec.salt);
      const match =
        candidate.length === rec.otpHash.length &&
        crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(rec.otpHash, 'hex'));
      if (!match) {
        rec.attempts += 1;
        await rec.save();
        return { ok: false, code: 'OTP_MISMATCH', remainingAttempts: Math.max(0, OTP_MAX_ATTEMPTS - rec.attempts) };
      }
      const verificationToken = crypto.randomBytes(24).toString('hex');
      rec.verified = true;
      rec.verificationToken = verificationToken;
      rec.verificationExpiresAt = new Date(now + OTP_VERIFICATION_TOKEN_TTL_MS);
      await rec.save();
      return { ok: true, verificationToken };
    }

    const rec = memoryOtps.get(key);
    if (!rec || rec.verified) return { ok: false, code: 'OTP_MISSING' };
    if (now > rec.expiresAt) {
      memoryOtps.delete(key);
      return { ok: false, code: 'OTP_EXPIRED' };
    }
    if (rec.attempts >= OTP_MAX_ATTEMPTS) {
      memoryOtps.delete(key);
      return { ok: false, code: 'OTP_LOCKED' };
    }
    const candidate = hashOtp(otp, rec.salt);
    const match =
      candidate.length === rec.otpHash.length &&
      crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(rec.otpHash, 'hex'));
    if (!match) {
      rec.attempts += 1;
      return { ok: false, code: 'OTP_MISMATCH', remainingAttempts: Math.max(0, OTP_MAX_ATTEMPTS - rec.attempts) };
    }
    const verificationToken = crypto.randomBytes(24).toString('hex');
    rec.verified = true;
    rec.verificationToken = verificationToken;
    rec.verificationExpiresAt = now + OTP_VERIFICATION_TOKEN_TTL_MS;
    return { ok: true, verificationToken };
  },

  async consumeVerificationToken(
    mobile: string,
    purpose: 'login' | 'register' | 'reset',
    token: string
  ): Promise<boolean> {
    if (!token) return false;
    const key = `${purpose}:${mobile}`;
    const now = Date.now();
    if (isMongoConnected()) {
      const rec = await OtpModel.findOne({ key, verified: true, verificationToken: token });
      if (!rec || !rec.verificationExpiresAt || now > new Date(rec.verificationExpiresAt).getTime()) {
        return false;
      }
      await OtpModel.deleteOne({ key });
      return true;
    }
    const rec = memoryOtps.get(key);
    if (!rec || !rec.verified || rec.verificationToken !== token) return false;
    if (!rec.verificationExpiresAt || now > rec.verificationExpiresAt) {
      memoryOtps.delete(key);
      return false;
    }
    memoryOtps.delete(key);
    return true;
  },

  // ---- Ponds ----
  async listPonds(user: User): Promise<Pond[]> {
    if (isMongoConnected()) {
      const filter = user.role === 'admin' ? {} : { farmerId: user.id };
      return (await PondModel.find(filter).sort({ createdAt: -1 }).lean()) as Pond[];
    }
    return user.role === 'admin' ? store.ponds : store.ponds.filter((p) => p.farmerId === user.id);
  },

  async findPondById(id: string): Promise<Pond | null> {
    if (isMongoConnected()) {
      return (await PondModel.findOne({ id }).lean()) as Pond | null;
    }
    return store.ponds.find((p) => p.id === id) || null;
  },

  async createPond(pond: Pond): Promise<Pond> {
    if (isMongoConnected()) {
      await PondModel.create(pond);
      return pond;
    }
    store.ponds.unshift(pond);
    return pond;
  },

  async updatePond(id: string, patch: Partial<Pond>): Promise<Pond | null> {
    if (isMongoConnected()) {
      return (await PondModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean()) as Pond | null;
    }
    const pond = store.ponds.find((p) => p.id === id);
    if (!pond) return null;
    Object.assign(pond, patch);
    return pond;
  },

  async deletePond(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await PondModel.deleteOne({ id });
      if (res.deletedCount > 0) {
        await Promise.all([
          WaterReportModel.deleteMany({ pondId: id }),
          AnalysisModel.deleteMany({ pondId: id }),
          DailyLogModel.deleteMany({ pondId: id }),
        ]);
        return true;
      }
      return false;
    }
    const idx = store.ponds.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    store.ponds.splice(idx, 1);
    store.reports = store.reports.filter((r) => r.pondId !== id);
    store.analyses = store.analyses.filter((a) => a.pondId !== id);
    store.dailyLogs = store.dailyLogs.filter((l) => l.pondId !== id);
    return true;
  },

  // ---- Reports ----
  async listReports(user: User): Promise<WaterReport[]> {
    if (isMongoConnected()) {
      const filter = user.role === 'admin' ? {} : { farmerId: user.id };
      return (await WaterReportModel.find(filter).sort({ createdAt: -1 }).lean()) as WaterReport[];
    }
    return user.role === 'admin' ? store.reports : store.reports.filter((r) => r.farmerId === user.id);
  },

  async findReportById(id: string): Promise<WaterReport | null> {
    if (isMongoConnected()) {
      return (await WaterReportModel.findOne({ id }).lean()) as WaterReport | null;
    }
    return store.reports.find((r) => r.id === id) || null;
  },

  async findLatestConfirmedReport(pondId: string): Promise<WaterReport | null> {
    if (isMongoConnected()) {
      return (await WaterReportModel.findOne({ pondId, confirmed: true }).sort({ createdAt: -1 }).lean()) as WaterReport | null;
    }
    return store.reports.find((r) => r.pondId === pondId && r.confirmed) || null;
  },

  async createReport(report: WaterReport): Promise<WaterReport> {
    if (isMongoConnected()) {
      await WaterReportModel.create(report);
      return report;
    }
    store.reports.unshift(report);
    return report;
  },

  // ---- Analyses ----
  async listAnalyses(user: User): Promise<AnalysisResult[]> {
    if (isMongoConnected()) {
      const filter = user.role === 'admin' ? {} : { farmerId: user.id };
      return (await AnalysisModel.find(filter).sort({ createdAt: -1 }).lean()) as AnalysisResult[];
    }
    return user.role === 'admin' ? store.analyses : store.analyses.filter((a) => a.farmerId === user.id);
  },

  async createAnalysis(analysis: AnalysisResult): Promise<AnalysisResult> {
    if (isMongoConnected()) {
      await AnalysisModel.create(analysis);
      return analysis;
    }
    store.analyses.unshift(analysis);
    return analysis;
  },

  // ---- Daily Logs ----
  async listDailyLogs(user: User): Promise<DailyLog[]> {
    if (isMongoConnected()) {
      const filter = user.role === 'admin' ? {} : { farmerId: user.id };
      return (await DailyLogModel.find(filter).sort({ createdAt: -1 }).lean()) as DailyLog[];
    }
    return user.role === 'admin' ? store.dailyLogs : store.dailyLogs.filter((l) => l.farmerId === user.id);
  },

  async listRecentPondLogs(pondId: string, limit = 5): Promise<DailyLog[]> {
    if (isMongoConnected()) {
      return (await DailyLogModel.find({ pondId }).sort({ createdAt: -1 }).limit(limit).lean()) as DailyLog[];
    }
    return store.dailyLogs.filter((l) => l.pondId === pondId).slice(0, limit);
  },

  async createDailyLog(log: DailyLog): Promise<DailyLog> {
    if (isMongoConnected()) {
      await DailyLogModel.create(log);
      return log;
    }
    store.dailyLogs.unshift(log);
    return log;
  },

  // ---- Laboratories ----
  async listLabs(): Promise<Laboratory[]> {
    if (isMongoConnected()) {
      return (await LabModel.find({}).sort({ updatedAt: -1 }).lean()) as Laboratory[];
    }
    return store.labs;
  },

  async createLab(lab: Laboratory): Promise<Laboratory> {
    if (isMongoConnected()) {
      await LabModel.create(lab);
      return lab;
    }
    store.labs.unshift(lab);
    return lab;
  },

  async updateLab(id: string, patch: Partial<Laboratory>): Promise<Laboratory | null> {
    if (isMongoConnected()) {
      return (await LabModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean()) as Laboratory | null;
    }
    const lab = store.labs.find((l) => l.id === id);
    if (!lab) return null;
    Object.assign(lab, patch);
    return lab;
  },

  async deleteLab(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await LabModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    const idx = store.labs.findIndex((l) => l.id === id);
    if (idx === -1) return false;
    store.labs.splice(idx, 1);
    return true;
  },

  // ---- Experts ----
  async listExperts(): Promise<ExpertContact[]> {
    if (isMongoConnected()) {
      return (await ExpertModel.find({}).sort({ updatedAt: -1 }).lean()) as ExpertContact[];
    }
    return store.experts;
  },

  async createExpert(expert: ExpertContact): Promise<ExpertContact> {
    if (isMongoConnected()) {
      await ExpertModel.create(expert);
      return expert;
    }
    store.experts.unshift(expert);
    return expert;
  },

  async updateExpert(id: string, patch: Partial<ExpertContact>): Promise<ExpertContact | null> {
    if (isMongoConnected()) {
      return (await ExpertModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean()) as ExpertContact | null;
    }
    const expert = store.experts.find((e) => e.id === id);
    if (!expert) return null;
    Object.assign(expert, patch);
    return expert;
  },

  async deleteExpert(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await ExpertModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    const idx = store.experts.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    store.experts.splice(idx, 1);
    return true;
  },

  // ---- Expert Assistance Requests ----
  async listExpertRequests(user: User): Promise<ExpertRequest[]> {
    if (isMongoConnected()) {
      const filter = user.role === 'admin' ? {} : { farmerId: user.id };
      return (await ExpertRequestModel.find(filter).sort({ createdAt: -1 }).lean()) as ExpertRequest[];
    }
    return user.role === 'admin'
      ? store.expertRequests
      : store.expertRequests.filter((r) => r.farmerId === user.id);
  },

  async createExpertRequest(reqItem: ExpertRequest): Promise<ExpertRequest> {
    if (isMongoConnected()) {
      await ExpertRequestModel.create(reqItem);
      return reqItem;
    }
    store.expertRequests.unshift(reqItem);
    return reqItem;
  },

  // ---- Market Prices ----
  async listMarketPrices(): Promise<MarketPrice[]> {
    if (isMongoConnected()) {
      return (await MarketPriceModel.find({}).sort({ lastUpdated: -1 }).lean()) as MarketPrice[];
    }
    return store.marketPrices;
  },

  async createMarketPrice(entry: MarketPrice): Promise<MarketPrice> {
    if (isMongoConnected()) {
      await MarketPriceModel.create(entry);
      return entry;
    }
    store.marketPrices.unshift(entry);
    return entry;
  },

  async deleteMarketPrice(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await MarketPriceModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    const idx = store.marketPrices.findIndex((m) => m.id === id);
    if (idx === -1) return false;
    store.marketPrices.splice(idx, 1);
    return true;
  },

  // ---- Schemes ----
  async listSchemes(): Promise<GovScheme[]> {
    if (isMongoConnected()) {
      return (await SchemeModel.find({}).sort({ lastUpdated: -1 }).lean()) as GovScheme[];
    }
    return store.schemes;
  },

  async createScheme(scheme: GovScheme): Promise<GovScheme> {
    if (isMongoConnected()) {
      await SchemeModel.create(scheme);
      return scheme;
    }
    store.schemes.unshift(scheme);
    return scheme;
  },

  async updateScheme(id: string, patch: Partial<GovScheme>): Promise<GovScheme | null> {
    if (isMongoConnected()) {
      return (await SchemeModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean()) as GovScheme | null;
    }
    const s = store.schemes.find((x) => x.id === id);
    if (!s) return null;
    Object.assign(s, patch);
    return s;
  },

  async deleteScheme(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await SchemeModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    const idx = store.schemes.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    store.schemes.splice(idx, 1);
    return true;
  },

  // ---- Reference Ranges ----
  async listReferences(): Promise<ReferenceRange[]> {
    if (isMongoConnected()) {
      return (await ReferenceRangeModel.find({}).lean()) as ReferenceRange[];
    }
    return store.references;
  },

  async updateReference(
    species: SpeciesType,
    parameter: WaterParamKey,
    patch: Partial<ReferenceRange>
  ): Promise<ReferenceRange | null> {
    if (isMongoConnected()) {
      return (await ReferenceRangeModel.findOneAndUpdate(
        { species, parameter },
        { $set: patch },
        { new: true }
      ).lean()) as ReferenceRange | null;
    }
    const ref = store.references.find((r) => r.species === species && r.parameter === parameter);
    if (!ref) return null;
    Object.assign(ref, patch);
    return ref;
  },

  // ---- Calendar Tasks ----
  async listCalendarTasks(user: User): Promise<CalendarTask[]> {
    if (isMongoConnected()) {
      const filter = user.role === 'admin' ? {} : { farmerId: user.id };
      return (await CalendarTaskModel.find(filter).sort({ createdAt: -1 }).lean()) as CalendarTask[];
    }
    return user.role === 'admin' ? store.calendarTasks : store.calendarTasks.filter((t) => t.farmerId === user.id);
  },

  async findCalendarTaskById(id: string): Promise<CalendarTask | null> {
    if (isMongoConnected()) {
      return (await CalendarTaskModel.findOne({ id }).lean()) as CalendarTask | null;
    }
    return store.calendarTasks.find((t) => t.id === id) || null;
  },

  async createCalendarTask(task: CalendarTask): Promise<CalendarTask> {
    if (isMongoConnected()) {
      await CalendarTaskModel.create(task);
      return task;
    }
    store.calendarTasks.unshift(task);
    return task;
  },

  async updateCalendarTask(id: string, patch: Partial<CalendarTask>): Promise<CalendarTask | null> {
    if (isMongoConnected()) {
      return (await CalendarTaskModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean()) as CalendarTask | null;
    }
    const task = store.calendarTasks.find((t) => t.id === id);
    if (!task) return null;
    Object.assign(task, patch);
    return task;
  },

  async deleteCalendarTask(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await CalendarTaskModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    const idx = store.calendarTasks.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    store.calendarTasks.splice(idx, 1);
    return true;
  },

  // ---- AI Errors ----
  async listAiErrors(): Promise<AiErrorReport[]> {
    if (isMongoConnected()) {
      return (await AiErrorModel.find({}).sort({ createdAt: -1 }).lean()) as AiErrorReport[];
    }
    return store.aiErrors;
  },

  async createAiError(report: AiErrorReport): Promise<AiErrorReport> {
    if (isMongoConnected()) {
      await AiErrorModel.create(report);
      return report;
    }
    store.aiErrors.unshift(report);
    return report;
  },

  async updateAiError(id: string, patch: Partial<AiErrorReport>): Promise<AiErrorReport | null> {
    if (isMongoConnected()) {
      return (await AiErrorModel.findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean()) as AiErrorReport | null;
    }
    const item = store.aiErrors.find((e) => e.id === id);
    if (!item) return null;
    Object.assign(item, patch);
    return item;
  },

  // ---- Activity Logs ----
  async listActivityLogs(): Promise<ActivityLog[]> {
    if (isMongoConnected()) {
      return (await ActivityLogModel.find({}).sort({ createdAt: -1 }).limit(150).lean()) as ActivityLog[];
    }
    return store.activityLogs;
  },

  async logActivity(
    userId: string,
    userName: string,
    role: UserRole,
    action: string,
    details: string
  ): Promise<void> {
    const entry: ActivityLog = {
      id: generateId('act'),
      userId,
      userName,
      role,
      action,
      details,
      createdAt: new Date().toISOString(),
    };
    if (isMongoConnected()) {
      await ActivityLogModel.create(entry).catch(() => {});
      return;
    }
    store.logActivity(userId, userName, role, action, details);
  },

  // ---- Chat History ----
  async saveChatPair(params: {
    userId: string;
    pondId?: string;
    question: string;
    replyEn: string;
    replyTe: string;
    engine: 'gemini' | 'fallback';
    suggestExpert: boolean;
  }): Promise<void> {
    if (!isMongoConnected()) return;
    const now = new Date().toISOString();
    await ChatHistoryModel.insertMany([
      {
        id: generateId('msg'),
        userId: params.userId,
        pondId: params.pondId,
        role: 'user',
        textEn: params.question,
        textTe: params.question,
        timestamp: now,
      },
      {
        id: generateId('msg'),
        userId: params.userId,
        pondId: params.pondId,
        role: 'assistant',
        textEn: params.replyEn,
        textTe: params.replyTe,
        engine: params.engine,
        suggestExpert: params.suggestExpert,
        timestamp: new Date(Date.now() + 1).toISOString(),
      },
    ]).catch(() => {});
  },

  // ---- Deterministic Analysis Helper (uses current references) ----
  async buildDeterministicAnalysis(
    farmerId: string,
    pond: Pond,
    report: WaterReport,
    language: Language
  ): Promise<AnalysisResult> {
    const refs = await this.listReferences();
    const prevRefs = store.references;
    if (refs.length > 0) {
      store.references = refs;
    }
    try {
      return store.buildDeterministicAnalysis(farmerId, pond, report, language);
    } finally {
      store.references = prevRefs;
    }
  },
};
