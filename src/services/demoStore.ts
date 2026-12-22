import type {
  ActivityLog,
  AiErrorReport,
  AnalysisResult,
  BootstrapPayload,
  CalendarTask,
  DailyLog,
  ExpertContact,
  GovScheme,
  Laboratory,
  Language,
  MarketPrice,
  Pond,
  ReferenceRange,
  User,
  WaterReport,
} from '../../shared/types';
import {
  DEMO_ACTIVITY_LOGS,
  DEMO_AI_ERRORS,
  DEMO_CALENDAR_TASKS,
  DEMO_DAILY_LOGS,
  DEMO_EXPERTS,
  DEMO_LABS,
  DEMO_MARKETS,
  DEMO_PONDS,
  DEMO_REFERENCES,
  DEMO_REPORTS,
  DEMO_SCHEMES,
  DEMO_USERS,
  INITIAL_DEMO_ANALYSES,
  type DemoUserAccount,
} from './demoData';

const STORAGE_KEY = 'aquafarm_app_state_v2';

export interface DemoState {
  users: DemoUserAccount[];
  ponds: Pond[];
  reports: WaterReport[];
  analyses: AnalysisResult[];
  dailyLogs: DailyLog[];
  calendarTasks: CalendarTask[];
  labs: Laboratory[];
  experts: ExpertContact[];
  references: ReferenceRange[];
  marketPrices: MarketPrice[];
  schemes: GovScheme[];
  aiErrors: AiErrorReport[];
  activityLogs: ActivityLog[];
  activeUserId: string | null;
}

function buildFreshDemoState(): DemoState {
  return {
    users: structuredClone(DEMO_USERS),
    ponds: structuredClone(DEMO_PONDS),
    reports: structuredClone(DEMO_REPORTS),
    analyses: structuredClone(INITIAL_DEMO_ANALYSES),
    dailyLogs: structuredClone(DEMO_DAILY_LOGS),
    calendarTasks: structuredClone(DEMO_CALENDAR_TASKS),
    labs: structuredClone(DEMO_LABS),
    experts: structuredClone(DEMO_EXPERTS),
    references: structuredClone(DEMO_REFERENCES),
    marketPrices: structuredClone(DEMO_MARKETS),
    schemes: structuredClone(DEMO_SCHEMES),
    aiErrors: structuredClone(DEMO_AI_ERRORS),
    activityLogs: structuredClone(DEMO_ACTIVITY_LOGS),
    activeUserId: null,
  };
}

export function loadDemoState(): DemoState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.ponds)) {
        const hadLegacyPins = parsed.users.some((user) => 'demoPin' in user);
        parsed.users = parsed.users.map((user) => {
          const { demoPin: _pin, ...safeUser } = user as DemoUserAccount & { demoPin?: string };
          return safeUser;
        });
        if (hadLegacyPins) saveDemoState(parsed);
        return parsed;
      }
    }
  } catch {
    // fall back to fresh state
  }
  const fresh = buildFreshDemoState();
  saveDemoState(fresh);
  return fresh;
}

export function saveDemoState(state: DemoState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function resetDemoState(keepUserId?: string | null): DemoState {
  const fresh = buildFreshDemoState();
  fresh.activeUserId = keepUserId || null;
  saveDemoState(fresh);
  return fresh;
}

export function sanitizeDemoUser(u: DemoUserAccount): User {
  const { demoPin: _pin, ...safeUser } = u as DemoUserAccount & { demoPin?: string };
  return safeUser;
}

export function demoRegisterFarmer(input: {
  name: string;
  mobile: string;
  state: string;
  district: string;
  locality: string;
  preferredLanguage: Language;
}): { user: User } | { error: 'exists' } {
  const clean = input.mobile.replace(/[^0-9]/g, '');
  const state = loadDemoState();
  if (state.users.some((u) => u.mobile.replace(/[^0-9]/g, '') === clean)) {
    return { error: 'exists' };
  }
  const loc = [input.locality, input.district].filter(Boolean).join(', ');
  const newUser: DemoUserAccount = {
    id: `demo_farmer_${Date.now()}`,
    name: input.name.trim(),
    mobile: clean,
    role: 'farmer', // Never allow self-assignment to admin
    preferredLanguage: input.preferredLanguage,
    state: input.state,
    district: input.district,
    locality: input.locality,
    location: loc,
    createdAt: new Date().toISOString(),
  };
  state.users.push(newUser);
  state.activeUserId = newUser.id;
  state.activityLogs.unshift({
    id: `act_${Date.now()}`,
    userId: newUser.id,
    userName: newUser.name,
    role: 'farmer',
    action: 'Farmer registered',
    details: loc || 'Location not provided',
    createdAt: new Date().toISOString(),
  });
  saveDemoState(state);
  return { user: sanitizeDemoUser(newUser) };
}

export function demoFindFarmerByMobile(mobile: string): User | null {
  const clean = mobile.replace(/[^0-9]/g, '').slice(-10);
  const state = loadDemoState();
  const found = state.users.find(
    (u) => u.role === 'farmer' && u.mobile.replace(/[^0-9]/g, '').slice(-10) === clean
  );
  return found ? sanitizeDemoUser(found) : null;
}

export function demoLoginFarmerByOtp(mobile: string): { user: User } | { error: 'not_found' } {
  const clean = mobile.replace(/[^0-9]/g, '').slice(-10);
  const state = loadDemoState();
  const found = state.users.find(
    (u) => u.role === 'farmer' && u.mobile.replace(/[^0-9]/g, '').slice(-10) === clean
  );
  if (!found) return { error: 'not_found' };
  state.activeUserId = found.id;
  state.activityLogs.unshift({
    id: `act_${Date.now()}`,
    userId: found.id,
    userName: found.name,
    role: 'farmer',
    action: 'Farmer signed in via OTP',
    details: `Mobile verified: +91 XXXXXX${clean.slice(-4)}`,
    createdAt: new Date().toISOString(),
  });
  saveDemoState(state);
  return { user: sanitizeDemoUser(found) };
}

export function buildDemoBootstrap(user: User, state: DemoState): BootstrapPayload {
  const isAdmin = user.role === 'admin';
  const farmers = state.users.filter((u) => u.role === 'farmer').map(sanitizeDemoUser);
  return {
    user,
    ponds: isAdmin ? state.ponds : state.ponds.filter((p) => p.farmerId === user.id),
    reports: isAdmin ? state.reports : state.reports.filter((r) => r.farmerId === user.id),
    analyses: isAdmin ? state.analyses : state.analyses.filter((a) => a.farmerId === user.id),
    dailyLogs: isAdmin ? state.dailyLogs : state.dailyLogs.filter((l) => l.farmerId === user.id),
    calendarTasks: isAdmin ? state.calendarTasks : state.calendarTasks.filter((t) => t.farmerId === user.id),
    labs: state.labs,
    experts: state.experts,
    references: state.references,
    marketPrices: state.marketPrices,
    schemes: state.schemes,
    serverCapabilities: {
      geminiConfigured: false,
      marketApiConfigured: false,
      mongoConfigured: false,
      adminSetupNeeded: false,
      lastSchemeCheckAt: null,
    },
    ...(isAdmin
      ? {
          adminData: {
            farmers,
            aiErrors: state.aiErrors,
            activityLogs: state.activityLogs,
          },
        }
      : {}),
  };
}
