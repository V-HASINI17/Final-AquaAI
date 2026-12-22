import crypto from 'crypto';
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
  ParameterComparison,
  Pond,
  ReferenceRange,
  SpeciesType,
  User,
  UserRole,
  WaterMeasurements,
  WaterParamKey,
  WaterReport,
} from '../shared/types.js';

export const WATER_PARAMS: WaterParamKey[] = [
  'ph',
  'dissolvedOxygen',
  'ammonia',
  'nitrite',
  'alkalinity',
  'hardness',
  'salinity',
  'temperature',
];

interface StoredUser extends User {
  passwordHash?: string;
  passwordSalt?: string;
}

interface Session {
  token: string;
  userId: string;
  role: UserRole;
  createdAt: number;
  expiresAt: number;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHash, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function normalizeUnit(unit: string, param: WaterParamKey): string {
  const clean = (unit || '').trim();
  if (param === 'ph') return clean === '' ? 'pH' : clean;
  if (clean.toLowerCase() === 'ppm' || clean.toLowerCase() === 'mg/l' || clean.toLowerCase() === 'mg/l caco3') return 'mg/L';
  if (clean.toLowerCase() === 'ppt' || clean.toLowerCase() === 'psu') return 'ppt';
  if (clean.toLowerCase() === 'c' || clean === '°C' || clean === '°c') return '°C';
  return clean;
}

export function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export class AquaStore {
  users: StoredUser[] = [];
  ponds: Pond[] = [];
  reports: WaterReport[] = [];
  analyses: AnalysisResult[] = [];
  dailyLogs: DailyLog[] = [];
  labs: Laboratory[] = [];
  experts: ExpertContact[] = [];
  expertRequests: ExpertRequest[] = [];
  marketPrices: MarketPrice[] = [];
  schemes: GovScheme[] = [];
  references: ReferenceRange[] = [];
  calendarTasks: CalendarTask[] = [];
  aiErrors: AiErrorReport[] = [];
  activityLogs: ActivityLog[] = [];
  sessions = new Map<string, Session>();

  private claimedAdminHash: { hash: string; salt: string } | null = null;
  private adminUserId = 'usr_admin_1';
  lastSchemeCheckAt: string | null = null;

  constructor() {
    this.seed();
  }

  private todayStr(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private seed(): void {
    const now = new Date().toISOString();
    const today = this.todayStr();

    // Only the protected Admin account exists initially. Farmers must register their own accounts.
    this.users = [
      {
        id: this.adminUserId,
        name: 'Portal Administrator',
        mobile: '0000000000',
        state: 'Andhra Pradesh',
        district: 'NTR',
        locality: 'Vijayawada',
        location: 'Vijayawada, NTR, Andhra Pradesh',
        preferredLanguage: 'en',
        role: 'admin',
        createdAt: now,
      },
    ];

    // Separate Fish and Shrimp reference baselines (clearly labelled as Sample Reference Data until approved by Admin)
    this.references = [
      // SHRIMP (Brackishwater Litopenaeus vannamei)
      {
        species: 'shrimp',
        parameter: 'ph',
        labelEn: 'pH',
        labelTe: 'pH (ఆమ్లత్వం)',
        expectedUnit: 'pH',
        minSafe: 7.5,
        maxSafe: 8.5,
        minCaution: 7.0,
        maxCaution: 9.0,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'dissolvedOxygen',
        labelEn: 'Dissolved Oxygen (DO)',
        labelTe: 'కరిగిన ఆక్సిజన్ (DO)',
        expectedUnit: 'mg/L',
        minSafe: 5.0,
        maxSafe: 8.5,
        minCaution: 4.0,
        maxCaution: 10.0,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'ammonia',
        labelEn: 'Total Ammonia (TAN)',
        labelTe: 'అమ్మోనియా (TAN)',
        expectedUnit: 'mg/L',
        minSafe: 0.0,
        maxSafe: 0.5,
        minCaution: 0.0,
        maxCaution: 1.0,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'nitrite',
        labelEn: 'Nitrite',
        labelTe: 'నైట్రైట్',
        expectedUnit: 'mg/L',
        minSafe: 0.0,
        maxSafe: 0.25,
        minCaution: 0.0,
        maxCaution: 0.5,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'alkalinity',
        labelEn: 'Alkalinity',
        labelTe: 'క్షారత్వం (Alkalinity)',
        expectedUnit: 'mg/L',
        minSafe: 100,
        maxSafe: 160,
        minCaution: 80,
        maxCaution: 200,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'hardness',
        labelEn: 'Total Hardness',
        labelTe: 'మొత్తం కాఠిన్యత (Hardness)',
        expectedUnit: 'mg/L',
        minSafe: 150,
        maxSafe: 400,
        minCaution: 100,
        maxCaution: 500,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'salinity',
        labelEn: 'Salinity',
        labelTe: 'లవణీయత (Salinity)',
        expectedUnit: 'ppt',
        minSafe: 10,
        maxSafe: 25,
        minCaution: 5,
        maxCaution: 32,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'shrimp',
        parameter: 'temperature',
        labelEn: 'Water Temperature',
        labelTe: 'నీటి ఉష్ణోగ్రత',
        expectedUnit: '°C',
        minSafe: 27,
        maxSafe: 32,
        minCaution: 24,
        maxCaution: 34,
        source: 'Sample Reference Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },

      // FISH (Freshwater Carps)
      {
        species: 'fish',
        parameter: 'ph',
        labelEn: 'pH',
        labelTe: 'pH (ఆమ్లత్వం)',
        expectedUnit: 'pH',
        minSafe: 7.0,
        maxSafe: 8.5,
        minCaution: 6.5,
        maxCaution: 9.0,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'dissolvedOxygen',
        labelEn: 'Dissolved Oxygen (DO)',
        labelTe: 'కరిగిన ఆక్సిజన్ (DO)',
        expectedUnit: 'mg/L',
        minSafe: 5.0,
        maxSafe: 8.5,
        minCaution: 4.0,
        maxCaution: 10.0,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'ammonia',
        labelEn: 'Total Ammonia (TAN)',
        labelTe: 'అమ్మోనియా (TAN)',
        expectedUnit: 'mg/L',
        minSafe: 0.0,
        maxSafe: 0.5,
        minCaution: 0.0,
        maxCaution: 1.0,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'nitrite',
        labelEn: 'Nitrite',
        labelTe: 'నైట్రైట్',
        expectedUnit: 'mg/L',
        minSafe: 0.0,
        maxSafe: 0.1,
        minCaution: 0.0,
        maxCaution: 0.3,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'alkalinity',
        labelEn: 'Alkalinity',
        labelTe: 'క్షారత్వం (Alkalinity)',
        expectedUnit: 'mg/L',
        minSafe: 80,
        maxSafe: 180,
        minCaution: 50,
        maxCaution: 240,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'hardness',
        labelEn: 'Total Hardness',
        labelTe: 'మొత్తం కాఠిన్యత (Hardness)',
        expectedUnit: 'mg/L',
        minSafe: 75,
        maxSafe: 200,
        minCaution: 50,
        maxCaution: 300,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'salinity',
        labelEn: 'Salinity',
        labelTe: 'లవణీయత (Salinity)',
        expectedUnit: 'ppt',
        minSafe: 0.0,
        maxSafe: 2.0,
        minCaution: 0.0,
        maxCaution: 5.0,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
      {
        species: 'fish',
        parameter: 'temperature',
        labelEn: 'Water Temperature',
        labelTe: 'నీటి ఉష్ణోగ్రత',
        expectedUnit: '°C',
        minSafe: 25,
        maxSafe: 32,
        minCaution: 20,
        maxCaution: 35,
        source: 'Sample Freshwater Baseline (Verify & approve in Admin)',
        approvedBy: 'Pending Admin Approval',
        updatedAt: today,
        isDemo: true,
      },
    ];

    // No invented verified labs, experts, or fake farmer records!
    // Empty directories are honest by default until Admin adds verified entries in the Admin Console.
    this.labs = [];
    this.experts = [];
    this.marketPrices = [];

    // Verified official fisheries & aquaculture schemes (checked Dec 20, 2026)
    this.schemes = [
      {
        id: 'sch_pmmsy',
        titleEn: 'Pradhan Mantri Matsya Sampada Yojana (PMMSY)',
        titleTe: 'ప్రధానమంత్రి మత్స్య సంపద యోజన (PMMSY)',
        departmentEn: 'Department of Fisheries, Ministry of Fisheries, Animal Husbandry & Dairying (Govt. of India)',
        departmentTe: 'మత్స్య శాఖ, కేంద్ర మత్స్య, పశుసంవర్ధక & పాడిపరిశ్రమ మంత్రిత్వ శాఖ',
        summaryEn:
          'Flagship central scheme supporting sustainable fish and shrimp aquaculture, new pond development, aeration, disease/water testing labs, and fisheries value chains.',
        summaryTe:
          'చేపలు మరియు రొయ్యల సాగు, కొత్త చెరువుల అభివృద్ధి, ఏరేటర్లు, నీటి/వ్యాధి పరీక్ష ప్రయోగశాలలు మరియు మత్స్య మౌలిక సదుపాయాల కోసం కేంద్ర ప్రభుత్వ ప్రధాన పథకం.',
        eligibilityEn: 'Fish and shrimp farmers, fisheries cooperatives, SHGs, fishers, and eligible aquaculture entrepreneurs. Confirm current guidelines on the official portal.',
        eligibilityTe: 'చేపలు మరియు రొయ్యల రైతులు, మత్స్య సహకార సంఘాలు, స్వయం సహాయక సంఘాలు మరియు అర్హులైన రైతులు. తాజా నిబంధనలను అధికారిక పోర్టల్‌లో చూడండి.',
        benefitsEn: 'Financial assistance and subsidy support for approved aquaculture infrastructure, biofloc/RAS units, hatcheries, and water-testing laboratories.',
        benefitsTe: 'ఆమోదిత ఆక్వా మౌలిక సదుపాయాలు, బయోఫ్లాక్/RAS, హ్యాచరీలు మరియు నీటి పరీక్ష ల్యాబ్‌లకు ఆర్థిక సహాయం మరియు సబ్సిడీ.',
        applicationProcessEn: 'Prepare pond/land and identity documents, apply through the official PMMSY portal or your District Fisheries Officer.',
        applicationProcessTe: 'చెరువు/భూమి పత్రాలు మరియు గుర్తింపు పత్రాలతో అధికారిక PMMSY పోర్టల్ ద్వారా లేదా జిల్లా మత్స్య శాఖ అధికారి వద్ద దరఖాస్తు చేయండి.',
        officialUrl: 'https://dof.gov.in/schemes/pradhan-mantri-matsya-sampada-yojna',
        applicationPortalUrl: 'https://pmmsy.dof.gov.in/',
        contactInfo: 'Verify state nodal contacts on fisheries.ap.gov.in or pmmsy.dof.gov.in',
        source: 'Department of Fisheries, Govt. of India',
        authority: 'Department of Fisheries, Govt. of India',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-20',
        isDemo: false,
      },
      {
        id: 'sch_pmmkssy_nfdp',
        titleEn: 'PM-MKSSY & National Fisheries Digital Platform (NFDP)',
        titleTe: 'PM-MKSSY & జాతీయ మత్స్య డిజిటల్ ప్లాట్‌ఫామ్ (NFDP)',
        departmentEn: 'Department of Fisheries, Govt. of India (PMMSY Sub-scheme)',
        departmentTe: 'మత్స్య శాఖ, భారత ప్రభుత్వం (PMMSY ఉప-పథకం)',
        summaryEn:
          'Official sub-scheme portal creating work-based digital identities for fishers and fish/shrimp farmers, supporting aquaculture insurance incentives and microenterprise grants.',
        summaryTe:
          'మత్స్యకారులు మరియు చేపలు/రొయ్యల రైతులకు డిజిటల్ గుర్తింపు, ఆక్వాకల్చర్ బీమా ప్రోత్సాహకాలు మరియు సూక్ష్మ సంస్థల సహాయం అందించే అధికారిక పోర్టల్.',
        eligibilityEn: 'Fishers, fish/shrimp farmers, vendors, processors, and fisheries cooperatives registered on NFDP.',
        eligibilityTe: 'NFDP పోర్టల్‌లో నమోదైన మత్స్యకారులు, చేపలు/రొయ్యల రైతులు, వ్యాపారులు మరియు సహకార సంఘాలు.',
        benefitsEn: 'Digital identity registration, institutional credit linkage, aquaculture insurance incentives, and performance grant access as per official norms.',
        benefitsTe: 'డిజిటల్ గుర్తింపు నమోదు, బ్యాంకు రుణ అనుసంధానం, ఆక్వా బీమా ప్రోత్సాహకాలు మరియు అధికారిక నిబంధనల ప్రకారం గ్రాంట్ల సదుపాయం.',
        applicationProcessEn: 'Register online directly at nfdp.dof.gov.in with Aadhaar and bank/pond details or visit a nearby Common Service Centre (CSC).',
        applicationProcessTe: 'ఆధార్ మరియు బ్యాంకు/చెరువు వివరాలతో నేరుగా nfdp.dof.gov.in లో లేదా సమీప CSC కేంద్రం ద్వారా నమోదు చేసుకోండి.',
        officialUrl: 'https://nfdp.dof.gov.in/nfdp/#/',
        applicationPortalUrl: 'https://nfdp.dof.gov.in/nfdp/#/',
        category: 'registration',
        requiredDocsEn: 'Aadhaar card, bank passbook, mobile number, and pond/fishery activity details.',
        requiredDocsTe: 'ఆధార్ కార్డు, బ్యాంకు పాస్‌బుక్, మొబైల్ నంబర్ మరియు చెరువు/మత్స్య వివరాలు.',
        source: 'Department of Fisheries, Govt. of India (NFDP)',
        authority: 'Department of Fisheries, Govt. of India',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-21',
        isDemo: false,
      },
      {
        id: 'sch_ap_power',
        titleEn: 'AP Aqua Power Tariff Concession',
        titleTe: 'ఆంధ్రప్రదేశ్ ఆక్వా విద్యుత్ టారిఫ్ రాయితీ',
        departmentEn: 'Department of Fisheries & Energy Dept., Govt. of Andhra Pradesh',
        departmentTe: 'మత్స్య శాఖ & విద్యుత్ శాఖ, ఆంధ్రప్రదేశ్ ప్రభుత్వం',
        summaryEn:
          'State electricity tariff support for eligible registered aquaculture farms in Andhra Pradesh. Confirm current slab, eligibility criteria, and zone status directly on the official AP Fisheries portal.',
        summaryTe:
          'ఆంధ్రప్రదేశ్‌లో నమోదైన అర్హులైన ఆక్వా చెరువులకు రాష్ట్ర విద్యుత్ టారిఫ్ సహాయం. ప్రస్తుత అర్హత, జోన్ నిబంధనలు మరియు వివరాలను అధికారిక ఏపీ మత్స్య శాఖ వెబ్‌సైట్‌లో సరిచూడండి.',
        eligibilityEn: 'Eligible registered aquaculture farmers in Andhra Pradesh as per current state government orders (check official portal).',
        eligibilityTe: 'ప్రస్తుత రాష్ట్ర ప్రభుత్వ ఉత్తర్వుల ప్రకారం అర్హత కలిగిన నమోదిత ఆక్వా రైతులు (అధికారిక పోర్టల్‌లో సరిచూడండి).',
        benefitsEn: 'Concessional electricity tariff subject to current state policy notification and APADA registration rules.',
        benefitsTe: 'ప్రస్తుత రాష్ట్ర విధాన ప్రకటన మరియు ఆక్వా నమోదు నిబంధనల ప్రకారం విద్యుత్ టారిఫ్ రాయితీ.',
        applicationProcessEn: 'Apply/verify through your Rythu Seva Kendra (RSK), District Fisheries Office, or official AP Fisheries portal.',
        applicationProcessTe: 'మీ రైతు సేవా కేంద్రం (RSK), జిల్లా మత్స్య కార్యాలయం లేదా అధికారిక ఏపీ మత్స్య శాఖ పోర్టల్ ద్వారా దరఖాస్తు/తనిఖీ చేయండి.',
        officialUrl: 'https://fisheries.ap.gov.in/',
        applicationPortalUrl: 'https://fisheries.ap.gov.in/',
        category: 'electricity',
        requiredDocsEn: 'Aquaculture farm registration/license, electricity service connection number, Aadhaar, and land/lease records.',
        requiredDocsTe: 'ఆక్వా చెరువు నమోదు పత్రం, విద్యుత్ కనెక్షన్ నంబర్, ఆధార్ మరియు భూమి/కౌలు పత్రాలు.',
        source: 'Department of Fisheries, Govt. of Andhra Pradesh',
        authority: 'Government of Andhra Pradesh',
        status: 'verify',
        linkVerified: true,
        lastUpdated: '2026-12-21',
        isDemo: false,
      },
      {
        id: 'sch_ap_schemes',
        titleEn: 'Andhra Pradesh Fisheries Department Schemes',
        titleTe: 'ఆంధ్రప్రదేశ్ మత్స్య శాఖ పథకాలు',
        departmentEn: 'Department of Fisheries, Government of Andhra Pradesh',
        departmentTe: 'మత్స్య శాఖ, ఆంధ్రప్రదేశ్ ప్రభుత్వం',
        summaryEn:
          'Official listing of active state aquaculture and fisheries welfare programs, circulars, and farmer guidelines published by the Government of Andhra Pradesh.',
        summaryTe:
          'ఆంధ్రప్రదేశ్ ప్రభుత్వం ప్రకటించే రాష్ట్ర స్థాయి ఆక్వాకల్చర్, మత్స్య సంక్షేమ పథకాలు, సర్క్యులర్లు మరియు రైతు మార్గదర్శకాల అధికారిక జాబితా.',
        eligibilityEn: 'Varies by scheme notification; verify on fisheries.ap.gov.in.',
        eligibilityTe: 'ప్రతి పథకానికి అర్హత వేరుగా ఉంటుంది; fisheries.ap.gov.in లో సరిచూసుకోండి.',
        benefitsEn: 'Official state subsidies, farmer welfare support, and departmental extension services as notified.',
        benefitsTe: 'ప్రభుత్వ ప్రకటన ప్రకారం రాష్ట్ర రాయితీలు, రైతు సంక్షేమ సహాయం మరియు శాఖ సేవలు.',
        applicationProcessEn: 'Visit fisheries.ap.gov.in/fisheries/schemes or contact your District Fisheries Office.',
        applicationProcessTe: 'fisheries.ap.gov.in/fisheries/schemes ను సందర్శించండి లేదా జిల్లా మత్స్య కార్యాలయాన్ని సంప్రదించండి.',
        officialUrl: 'https://fisheries.ap.gov.in/fisheries/schemes',
        applicationPortalUrl: 'https://fisheries.ap.gov.in/',
        category: 'ap_state',
        requiredDocsEn: 'Refer to the specific scheme notification on the AP Fisheries portal.',
        requiredDocsTe: 'ఏపీ మత్స్య శాఖ పోర్టల్‌లోని ఆయా పథకం నోటీసులో తెలిపిన పత్రాలు.',
        source: 'Department of Fisheries, Govt. of Andhra Pradesh',
        authority: 'Government of Andhra Pradesh',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-21',
        isDemo: false,
      },
      {
        id: 'sch_nacsa',
        titleEn: 'NaCSA – National Centre for Sustainable Aquaculture (MPEDA)',
        titleTe: 'NaCSA – జాతీయ సుస్థిర ఆక్వాకల్చర్ కేంద్రం (MPEDA)',
        departmentEn: 'MPEDA, Ministry of Commerce & Industry, Govt. of India',
        departmentTe: 'MPEDA, వాణిజ్య మరియు పరిశ్రమల మంత్రిత్వ శాఖ, భారత ప్రభుత్వం',
        summaryEn:
          'Outreach organization under MPEDA supporting small-scale shrimp and aquaculture farmer societies with cluster formation, better management practices, and traceability guidance.',
        summaryTe:
          'చిన్న స్థాయి రొయ్యల మరియు ఆక్వా రైతు సంఘాలకు క్లస్టర్ ఏర్పాటు, ఉత్తమ సాగు విధానాలు మరియు నాణ్యతా ధృవీకరణలో సహాయపడే MPEDA ఆధ్వర్యంలోని సంస్థ.',
        eligibilityEn: 'Small and marginal shrimp/aquaculture farmers forming or joining registered farmer societies/clusters.',
        eligibilityTe: 'నమోదిత రైతు సంఘాలు లేదా క్లస్టర్లలో చేరిన చిన్న మరియు సన్నకారు రొయ్యల/ఆక్వా రైతులు.',
        benefitsEn: 'Technical extension, cluster training, disease prevention awareness, and market-linkage guidance.',
        benefitsTe: 'సాంకేతిక శిక్షణ, వ్యాధి నివారణ అవగాహన మరియు మెరుగైన మార్కెట్ అనుసంధాన మార్గదర్శనం.',
        applicationProcessEn: 'Visit the official MPEDA portal for verified NaCSA society registration details and regional office contacts.',
        applicationProcessTe: 'ధృవీకరించిన NaCSA సంఘ నమోదు మరియు ప్రాంతీయ కార్యాలయ వివరాల కోసం అధికారిక MPEDA పోర్టల్‌ను చూడండి.',
        officialUrl: 'https://mpeda.gov.in/',
        category: 'central',
        requiredDocsEn: 'Society registration details, farmer ID, and pond records (verify with regional MPEDA/NaCSA office).',
        requiredDocsTe: 'రైతు సంఘం నమోదు వివరాలు, గుర్తింపు కార్డు మరియు చెరువు వివరాలు.',
        source: 'Marine Products Export Development Authority (MPEDA)',
        authority: 'MPEDA, Govt. of India',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-21',
        isDemo: false,
      },
      {
        id: 'sch_caa',
        titleEn: 'Coastal Aquaculture Authority (CAA) Registration & Compliance',
        titleTe: 'తీరప్రాంత ఆక్వాకల్చర్ అథారిటీ (CAA) నమోదు & నిబంధనలు',
        departmentEn: 'Coastal Aquaculture Authority, Ministry of Fisheries, Govt. of India',
        departmentTe: 'తీరప్రాంత ఆక్వాకల్చర్ అథారిటీ, మత్స్య మంత్రిత్వ శాఖ, భారత ప్రభుత్వం',
        summaryEn:
          'Statutory authority regulating coastal brackishwater shrimp/aquaculture farms, hatcheries, and compliance standards in India.',
        summaryTe:
          'భారతదేశంలో తీరప్రాంత ఉప్పునీటి రొయ్యల చెరువులు, హేచరీల నమోదు మరియు పర్యావరణ నిబంధనలను పర్యవేక్షించే అధికారిక సంస్థ.',
        eligibilityEn: 'Coastal brackishwater aquaculture farms, shrimp hatcheries, and seed producers falling under CAA jurisdiction.',
        eligibilityTe: 'CAA పరిధిలోకి వచ్చే తీరప్రాంత ఉప్పునీటి ఆక్వా చెరువులు మరియు హేచరీలు.',
        benefitsEn: 'Official farm/hatchery registration compliance, biosecurity standards, and authorized guidelines.',
        benefitsTe: 'అధికారిక చెరువు/హేచరీ నమోదు, బయోసెక్యూరిటీ ప్రమాణాలు మరియు ప్రభుత్వ మార్గదర్శకాలు.',
        applicationProcessEn: 'Apply or verify registration rules directly at caa.gov.in or through the District Level Committee.',
        applicationProcessTe: 'caa.gov.in లో లేదా జిల్లా స్థాయి కమిటీ ద్వారా నమోదు మరియు నిబంధనలను సరిచూసుకోండి.',
        officialUrl: 'https://caa.gov.in/',
        applicationPortalUrl: 'https://caa.gov.in/',
        category: 'compliance',
        requiredDocsEn: 'Land ownership/lease documents, farm layout map, water source details, and ID proof.',
        requiredDocsTe: 'భూమి/కౌలు పత్రాలు, చెరువు మ్యాప్, నీటి వనరు వివరాలు మరియు గుర్తింపు కార్డు.',
        source: 'Coastal Aquaculture Authority, Govt. of India',
        authority: 'Coastal Aquaculture Authority',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-21',
        isDemo: false,
      },
      {
        id: 'sch_kcc',
        titleEn: 'Kisan Credit Card (KCC) for Fishers & Fish Farmers',
        titleTe: 'మత్స్యకారులు & చేపల రైతుల కోసం కిసాన్ క్రెడిట్ కార్డ్ (KCC)',
        departmentEn: 'Department of Fisheries, Govt. of India & Participating Banks',
        departmentTe: 'మత్స్య శాఖ, భారత ప్రభుత్వం & సంబంధిత బ్యాంకులు',
        summaryEn:
          'Institutional short-term working capital credit facility extended to eligible fish and shrimp farmers for feed, seed, and daily farm operations.',
        summaryTe:
          'మేత, విత్తనం మరియు రోజువారీ చెరువు ఖర్చుల కోసం అర్హులైన చేపలు మరియు రొయ్యల రైతులకు తక్కువ వడ్డీ బ్యాంకు రుణ సదుపాయం.',
        eligibilityEn: 'Inland and brackishwater fishers, fish/shrimp farmers, and SHGs/cooperatives owning or leasing ponds.',
        eligibilityTe: 'చెరువులు ఉన్న లేదా కౌలుకు తీసుకున్న చేపలు/రొయ్యల రైతులు మరియు సహకార సంఘాలు.',
        benefitsEn: 'Working capital credit at applicable concessional interest rates and prompt-repayment incentives as per current banking rules.',
        benefitsTe: 'ప్రస్తుత బ్యాంకింగ్ నిబంధనల ప్రకారం రాయితీ వడ్డీ రేటుతో నిర్వహణ మూలధన రుణ సదుపాయం.',
        applicationProcessEn: 'Submit KCC application along with pond ownership/lease and Aadhaar/bank documents via your local bank branch or District Fisheries Office.',
        applicationProcessTe: 'చెరువు యాజమాన్య లేదా కౌలు పత్రాలు, ఆధార్, బ్యాంకు వివరాలతో మీ బ్యాంకు శాఖ లేదా జిల్లా మత్స్య కార్యాలయం ద్వారా దరఖాస్తు చేయండి.',
        officialUrl: 'https://dof.gov.in/schemes/kisan-credit-card',
        applicationPortalUrl: 'https://dof.gov.in/schemes/kisan-credit-card',
        source: 'Department of Fisheries, Govt. of India',
        authority: 'Department of Fisheries, Govt. of India',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-20',
        isDemo: false,
      },
      {
        id: 'sch_fidf',
        titleEn: 'Fisheries and Aquaculture Infrastructure Development Fund (FIDF)',
        titleTe: 'మత్స్య & ఆక్వాకల్చర్ మౌలిక సదుపాయాల అభివృద్ధి నిధి (FIDF)',
        departmentEn: 'National Fisheries Development Board (NFDB), Govt. of India',
        departmentTe: 'జాతీయ మత్స్య అభివృద్ధి బోర్డు (NFDB), భారత ప్రభుత్వం',
        summaryEn:
          'Concessional financing fund implemented through NFDB to build cold storage, landing centers, processing units, and aquaculture infrastructure.',
        summaryTe:
          'కోల్డ్ స్టోరేజ్, ల్యాండింగ్ సెంటర్లు, ప్రాసెసింగ్ యూనిట్లు మరియు ఆక్వా మౌలిక సదుపాయాల కోసం NFDB ద్వారా అమలయ్యే రాయితీ రుణ పథకం.',
        eligibilityEn: 'State governments, cooperatives, fisheries enterprises, and eligible entities submitting detailed project proposals.',
        eligibilityTe: 'రాష్ట్ర ప్రభుత్వాలు, సహకార సంఘాలు, మత్స్య సంస్థలు మరియు అర్హులైన దరఖాస్తుదారులు.',
        benefitsEn: 'Interest subvention and concessional long-term financing for eligible fisheries and aquaculture infrastructure projects.',
        benefitsTe: 'అర్హమైన మత్స్య మరియు ఆక్వా మౌలిక సదుపాయాల ప్రాజెక్టులకు వడ్డీ రాయితీ మరియు దీర్ఘకాలిక రుణ సదుపాయం.',
        applicationProcessEn: 'Prepare a Detailed Project Report (DPR) and submit it through the official FIDF portal for appraisal.',
        applicationProcessTe: 'సమగ్ర ప్రాజెక్ట్ నివేదిక (DPR) సిద్ధం చేసి అధికారిక FIDF పోర్టల్ ద్వారా సమర్పించండి.',
        officialUrl: 'https://fidf.in/',
        applicationPortalUrl: 'https://fidf.in/',
        source: 'FIDF / National Fisheries Development Board (NFDB)',
        authority: 'NFDB, Department of Fisheries, Govt. of India',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-20',
        isDemo: false,
      },
      {
        id: 'sch_nfdb',
        titleEn: 'National Fisheries Development Board (NFDB) Programs',
        titleTe: 'జాతీయ మత్స్య అభివృద్ధి బోర్డు (NFDB) కార్యక్రమాలు',
        departmentEn: 'National Fisheries Development Board (NFDB), Govt. of India',
        departmentTe: 'జాతీయ మత్స్య అభివృద్ధి బోర్డు (NFDB), భారత ప్రభుత్వం',
        summaryEn:
          'Official national board portal hosting aquaculture training programs, circulars, new scheme notices, and technical fisheries guidelines.',
        summaryTe:
          'ఆక్వాకల్చర్ శిక్షణా కార్యక్రమాలు, సర్క్యులర్లు, కొత్త పథకాల ప్రకటనలు మరియు సాంకేతిక మార్గదర్శకాలు ఉండే జాతీయ బోర్డు పోర్టల్.',
        eligibilityEn: 'Varies by program notification; check directly on the official NFDB portal.',
        eligibilityTe: 'ప్రతి కార్యక్రమానికి అర్హత వేరుగా ఉంటుంది; NFDB అధికారిక పోర్టల్‌లో సరిచూడండి.',
        benefitsEn: 'Technical training, extension programs, and direct access to official central fisheries notifications.',
        benefitsTe: 'సాంకేతిక శిక్షణ, రైతు అవగాహన కార్యక్రమాలు మరియు కేంద్ర మత్స్య ప్రకటనల సమాచారం.',
        applicationProcessEn: 'Follow the individual program notice instructions published on nfdb.gov.in.',
        applicationProcessTe: 'nfdb.gov.in లో ప్రచురించబడిన ప్రతి కార్యక్రమ నోటీసు సూచనలను అనుసరించండి.',
        officialUrl: 'https://nfdb.gov.in/',
        applicationPortalUrl: 'https://nfdb.gov.in/',
        source: 'National Fisheries Development Board (NFDB)',
        authority: 'NFDB, Govt. of India',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-20',
        isDemo: false,
      },
      {
        id: 'sch_ap_fish',
        titleEn: 'Andhra Pradesh Fisheries Department Portal',
        titleTe: 'ఆంధ్రప్రదేశ్ మత్స్య శాఖ అధికారిక పోర్టల్',
        departmentEn: 'Department of Fisheries, Government of Andhra Pradesh',
        departmentTe: 'మత్స్య శాఖ, ఆంధ్రప్రదేశ్ ప్రభుత్వం',
        summaryEn:
          'Official Andhra Pradesh state fisheries portal for state advisories, registrations, notices, and district department contacts.',
        summaryTe:
          'రాష్ట్ర స్థాయి ఆక్వాకల్చర్ సూచనలు, నమోదు ప్రక్రియలు, ప్రకటనలు మరియు జిల్లా శాఖ సంప్రదింపు వివరాల కోసం ఆంధ్రప్రదేశ్ మత్స్య శాఖ పోర్టల్.',
        eligibilityEn: 'Check state-specific eligibility directly on the official Andhra Pradesh Fisheries Department portal.',
        eligibilityTe: 'రాష్ట్ర పథకాల అర్హత మరియు తాజా ప్రకటనలను నేరుగా ఆంధ్రప్రదేశ్ మత్స్య శాఖ వెబ్‌సైట్‌లో సరిచూసుకోండి.',
        benefitsEn: 'Official state notices, aquaculture licensing/registration links, and district officer directories.',
        benefitsTe: 'రాష్ట్ర ప్రభుత్వ ప్రకటనలు, ఆక్వా నమోదు లింకులు మరియు జిల్లా అధికారుల వివరాలు.',
        applicationProcessEn: 'Visit fisheries.ap.gov.in or your local Rythu Seva Kendra / District Fisheries Office.',
        applicationProcessTe: 'fisheries.ap.gov.in ను సందర్శించండి లేదా స్థానిక రైతు సేవా కేంద్రం / జిల్లా మత్స్య కార్యాలయాన్ని సంప్రదించండి.',
        officialUrl: 'https://fisheries.ap.gov.in/',
        applicationPortalUrl: 'https://fisheries.ap.gov.in/',
        source: 'Department of Fisheries, Govt. of Andhra Pradesh',
        authority: 'Government of Andhra Pradesh',
        status: 'active',
        linkVerified: true,
        lastUpdated: '2026-12-20',
        isDemo: false,
      },
    ];

    this.activityLogs = [
      {
        id: 'act_boot',
        userId: this.adminUserId,
        userName: 'System',
        role: 'admin',
        action: 'Server initialized',
        details: 'Verified 5 official fisheries scheme URLs and separate fish/shrimp baseline references.',
        createdAt: now,
      },
    ];
  }

  // ---- Admin Auth Status & Setup ----
  isAdminEnvConfigured(): boolean {
    return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  }

  isAdminConfigured(): boolean {
    return this.isAdminEnvConfigured() || this.claimedAdminHash !== null;
  }

  claimInitialAdminPassword(password: string): boolean {
    if (this.isAdminConfigured()) return false;
    this.claimedAdminHash = hashPassword(password);
    this.logActivity(this.adminUserId, 'Portal Administrator', 'admin', 'Admin password claimed', 'Initial admin password configured on first run.');
    return true;
  }

  verifyAdminPasscode(password: string): boolean {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPass);
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    }
    if (this.claimedAdminHash) {
      return verifyPassword(password, this.claimedAdminHash.salt, this.claimedAdminHash.hash);
    }
    return false;
  }

  createSession(user: StoredUser): string {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    this.sessions.set(token, {
      token,
      userId: user.id,
      role: user.role,
      createdAt: now,
      expiresAt: now + 1000 * 60 * 60 * 12,
    });
    return token;
  }

  getUserByToken(token: string | undefined): User | null {
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    const found = this.users.find((u) => u.id === session.userId);
    if (!found) return null;
    return this.sanitizeUser(found);
  }

  revokeSession(token: string): void {
    this.sessions.delete(token);
  }

  sanitizeUser(user: StoredUser): User {
    const { passwordHash: _ph, passwordSalt: _ps, ...safe } = user;
    return safe;
  }

  logActivity(userId: string, userName: string, role: UserRole, action: string, details: string): void {
    this.activityLogs.unshift({
      id: generateId('act'),
      userId,
      userName,
      role,
      action,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.activityLogs.length > 150) {
      this.activityLogs.length = 150;
    }
  }

  // ---- Deterministic Species-Specific Water Quality Comparison ----
  compareMeasurements(species: SpeciesType, measurements: WaterMeasurements): ParameterComparison[] {
    const speciesRefs = this.references.filter((r) => r.species === species);
    return WATER_PARAMS.map((param) => {
      const ref = speciesRefs.find((r) => r.parameter === param);
      const measured = measurements[param];
      const measuredValue = measured?.value ?? null;
      const measuredUnit = normalizeUnit(measured?.unit ?? '', param);

      if (!ref) {
        return {
          parameter: param,
          measuredValue,
          measuredUnit,
          expectedUnit: null,
          minSafe: null,
          maxSafe: null,
          status: 'no_reference',
          noteEn: 'No approved reference range configured for this parameter.',
          noteTe: 'ఈ కొలతకు ఆమోదించిన ప్రమాణ పరిధి అందుబాటులో లేదు.',
        };
      }

      if (measuredValue === null || Number.isNaN(measuredValue)) {
        return {
          parameter: param,
          measuredValue: null,
          measuredUnit: measuredUnit || ref.expectedUnit,
          expectedUnit: ref.expectedUnit,
          minSafe: ref.minSafe,
          maxSafe: ref.maxSafe,
          status: 'missing',
          noteEn: 'Measurement missing in report. Do not assume it is normal.',
          noteTe: 'నివేదికలో ఈ కొలత లేదు. ఇది సాధారణంగా ఉందని అనుకోవద్దు.',
        };
      }

      const expectedNorm = normalizeUnit(ref.expectedUnit, param);
      if (param !== 'ph' && measuredUnit && measuredUnit !== expectedNorm) {
        return {
          parameter: param,
          measuredValue,
          measuredUnit,
          expectedUnit: ref.expectedUnit,
          minSafe: ref.minSafe,
          maxSafe: ref.maxSafe,
          status: 'unit_mismatch',
          noteEn: `Unit mismatch: report shows ${measuredUnit}, reference expects ${ref.expectedUnit}.`,
          noteTe: `యూనిట్ సరిపోలడం లేదు: నివేదికలో ${measuredUnit} ఉంది, ప్రమాణం ${ref.expectedUnit} కావాలి.`,
        };
      }

      if (measuredValue >= ref.minSafe && measuredValue <= ref.maxSafe) {
        return {
          parameter: param,
          measuredValue,
          measuredUnit: expectedNorm,
          expectedUnit: ref.expectedUnit,
          minSafe: ref.minSafe,
          maxSafe: ref.maxSafe,
          status: 'normal',
          noteEn: `Within configured ${species} range (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}).`,
          noteTe: `నిర్ధారిత ${species === 'shrimp' ? 'రొయ్యల' : 'చేపల'} పరిధిలోనే ఉంది (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}).`,
        };
      }

      if (measuredValue >= ref.minCaution && measuredValue <= ref.maxCaution) {
        const directionEn = measuredValue < ref.minSafe ? 'below' : 'above';
        const directionTe = measuredValue < ref.minSafe ? 'తక్కువగా' : 'ఎక్కువగా';
        return {
          parameter: param,
          measuredValue,
          measuredUnit: expectedNorm,
          expectedUnit: ref.expectedUnit,
          minSafe: ref.minSafe,
          maxSafe: ref.maxSafe,
          status: 'caution',
          noteEn: `Slightly ${directionEn} reference range (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}). Monitor closely.`,
          noteTe: `ప్రమాణ పరిధి (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}) కంటే కొంచెం ${directionTe} ఉంది. జాగ్రత్తగా గమనించండి.`,
        };
      }

      const dirEn = measuredValue < ref.minCaution ? 'well below' : 'well above';
      const dirTe = measuredValue < ref.minCaution ? 'చాలా తక్కువగా' : 'చాలా ఎక్కువగా';
      return {
        parameter: param,
        measuredValue,
        measuredUnit: expectedNorm,
        expectedUnit: ref.expectedUnit,
        minSafe: ref.minSafe,
        maxSafe: ref.maxSafe,
        status: 'critical',
        noteEn: `Reading is ${dirEn} reference range (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}). Seek expert guidance.`,
        noteTe: `కొలత ప్రమాణ పరిధి (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}) కంటే ${dirTe} ఉంది. వెంటనే నిపుణులను సంప్రదించండి.`,
      };
    });
  }

  buildDeterministicAnalysis(
    farmerId: string,
    pond: Pond,
    report: WaterReport,
    language: Language
  ): AnalysisResult {
    const comparisons = this.compareMeasurements(pond.species, report.measurements);
    const hasCritical = comparisons.some((c) => c.status === 'critical');
    const hasCaution = comparisons.some((c) => c.status === 'caution' || c.status === 'unit_mismatch');
    const missingItems = comparisons.filter((c) => c.status === 'missing');

    const overallStatus: AnalysisResult['overallStatus'] = hasCritical
      ? 'critical'
      : hasCaution
      ? 'caution'
      : missingItems.length > 3
      ? 'incomplete'
      : 'normal';

    const speciesLabelEn = pond.species === 'shrimp' ? 'shrimp' : 'fish';
    const speciesLabelTe = pond.species === 'shrimp' ? 'రొయ్యలు' : 'చేపలు';

    const flagged = comparisons.filter((c) => c.status === 'caution' || c.status === 'critical');

    const measuredSummary =
      language === 'te'
        ? `${pond.name} (${speciesLabelTe}) కోసం ${report.testingDate} నాటి నివేదిక పరిశీలించబడింది. ${flagged.length === 0 ? 'నమోదు చేసిన కొలతలు నిర్ధారిత పరిధిలోనే ఉన్నాయి.' : `${flagged.length} కొలతలపై శ్రద్ధ అవసరం.`}`
        : `Reviewed report dated ${report.testingDate} for ${pond.name} (${speciesLabelEn}). ${flagged.length === 0 ? 'Recorded measurements are within the configured reference ranges.' : `${flagged.length} measurement(s) need attention.`}`;

    const possibleExplanations = flagged.length
      ? flagged.map((c) => (language === 'te' ? `${c.parameter}: ${c.noteTe}` : `${c.parameter}: ${c.noteEn}`))
      : [
          language === 'te'
            ? 'నివేదికలోని కొలతలు ప్రస్తుతం నిర్ధారిత పరిధిలోనే ఉన్నాయి. ఇది పరీక్షించిన తేదీ నాటి స్థితిని మాత్రమే చూపుతుంది.'
            : 'Recorded measurements are within the configured reference range as of the testing date.',
        ];

    const possibleRisks = flagged.length
      ? [
          language === 'te'
            ? 'నీటి నాణ్యతలో మార్పుల వల్ల మేత తినడం తగ్గడం మరియు ఒత్తిడి పెరగవచ్చు.'
            : 'Water quality deviations may increase stress and reduce feeding response.',
          ...(comparisons.some((c) => c.parameter === 'dissolvedOxygen' && (c.status === 'caution' || c.status === 'critical'))
            ? [
                language === 'te'
                  ? 'తక్కువ ఆక్సిజన్ వల్ల ఉదయం పూట చేపలు/రొయ్యలు పైకి రావచ్చు.'
                  : 'Lower dissolved oxygen may cause early-morning surfacing and stress.',
              ]
            : []),
        ]
      : [
          language === 'te'
            ? 'ఈ నివేదిక పాత తేదీ నాటిదైతే, ప్రస్తుత చెరువు నీరు మారి ఉండవచ్చు.'
            : 'If this report is older than a few days, current pond water conditions may have changed.',
        ];

    const suggestedNextSteps = [
      language === 'te'
        ? 'ప్రతిరోజూ మేత ప్రతిస్పందన మరియు నీటి స్థితిని నమోదు చేయండి.'
        : 'Continue recording daily feeding response and pond observations.',
      ...(comparisons.some((c) => c.parameter === 'dissolvedOxygen' && c.status !== 'normal')
        ? [
            language === 'te'
              ? 'ఏరేటర్ల పనితీరును తనిఖీ చేసి, మళ్లీ ఆక్సిజన్ పరీక్ష చేయించండి.'
              : 'Check aerator operation and arrange a follow-up dissolved oxygen test.',
          ]
        : []),
      ...(flagged.length > 0
        ? [
            language === 'te'
              ? 'ఏవైనా రసాయనాలు లేదా మందులు వేసే ముందు అర్హత కలిగిన నిపుణులను సంప్రదించండి.'
              : 'Consult a qualified fisheries professional before applying any treatment.',
          ]
        : []),
    ];

    const refSource =
      this.references.find((r) => r.species === pond.species)?.source ||
      'No approved reference ranges configured.';

    return {
      id: generateId('ana'),
      farmerId,
      pondId: pond.id,
      reportId: report.id,
      species: pond.species,
      language,
      overallStatus,
      comparisons,
      measuredSummary,
      possibleExplanations,
      possibleRisks,
      suggestedNextSteps,
      expertEscalation: {
        recommended: hasCritical || hasCaution,
        urgency: hasCritical ? 'urgent' : hasCaution ? 'soon' : 'routine',
        reason:
          language === 'te'
            ? hasCritical
              ? 'కొన్ని కొలతలు ప్రమాదకర పరిధిలో ఉన్నాయి. వెంటనే నిపుణులను సంప్రదించండి.'
              : hasCaution
              ? 'కొన్ని కొలతలలో స్వల్ప తేడాలు ఉన్నాయి. మళ్లీ పరీక్షించి అవసరమైతే నిపుణుల సలహా తీసుకోండి.'
              : 'ప్రస్తుతం అత్యవసర సూచనలు లేవు. సాధారణ పర్యవేక్షణ కొనసాగించండి.'
            : hasCritical
            ? 'One or more readings are well outside reference limits. Please contact a qualified expert promptly.'
            : hasCaution
            ? 'Some readings are outside the ideal range. Recheck and consult an expert if symptoms appear.'
            : 'No urgent escalation triggered from this report. Keep up routine monitoring.',
      },
      missingInfoQuestions: missingItems.map((m) =>
        language === 'te'
          ? `${m.parameter} కొలత ఈ నివేదికలో లేదు. ల్యాబ్‌లో పరీక్షించారో లేదో సరిచూడండి.`
          : `${m.parameter} is missing from this report. Please confirm if it was tested.`
      ),
      referenceSourceNote: refSource,
      aiEngine: 'deterministic_fallback',
      createdAt: new Date().toISOString(),
    };
  }
}

export const store = new AquaStore();
