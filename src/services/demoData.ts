import type {
  ActivityLog,
  AiErrorReport,
  AnalysisResult,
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

export type DemoUserAccount = User;

export const DEMO_USERS: DemoUserAccount[] = [
  {
    id: 'demo_farmer_1',
    name: 'రామారావు / Rama Rao',
    mobile: '9876543210',
    role: 'farmer',
    preferredLanguage: 'te',
    state: 'Andhra Pradesh',
    district: 'West Godavari',
    locality: 'Bhimavaram',
    location: 'Bhimavaram, West Godavari',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'demo_admin_1',
    name: 'అడ్మిన్ / AquaFarm Admin',
    mobile: '9000000001',
    role: 'admin',
    preferredLanguage: 'te',
    state: 'Andhra Pradesh',
    district: 'NTR',
    locality: 'Vijayawada',
    location: 'Vijayawada, NTR',
    createdAt: '2026-09-01T08:00:00.000Z',
  },
];

export const DEMO_PONDS: Pond[] = [
  {
    id: 'pond_shrimp_1',
    farmerId: 'demo_farmer_1',
    name: 'రొయ్యల చెరువు - 1',
    species: 'shrimp',
    variety: 'Vannamei (వనామీ)',
    areaAcres: 2.5,
    stockingDate: '2026-10-15',
    initialStockingQty: 180000,
    farmingStage: 'grow_out',
    notes: 'Vannamei culture pond.',
    createdAt: '2026-10-15T06:00:00.000Z',
    updatedAt: '2026-12-18T10:30:00.000Z',
  },
  {
    id: 'pond_fish_1',
    farmerId: 'demo_farmer_1',
    name: 'చేపల చెరువు - 1',
    species: 'fish',
    variety: 'Rohu (రోహు)',
    areaAcres: 3.0,
    stockingDate: '2026-09-20',
    initialStockingQty: 9500,
    farmingStage: 'mid_culture',
    notes: 'Freshwater Rohu culture pond.',
    createdAt: '2026-09-20T06:00:00.000Z',
    updatedAt: '2026-12-16T09:15:00.000Z',
  },
];

export const DEMO_REPORTS: WaterReport[] = [
  {
    id: 'rep_shrimp_2',
    pondId: 'pond_shrimp_1',
    farmerId: 'demo_farmer_1',
    testingDate: '2026-12-18',
    labName: 'గోదావరి ఆక్వా టెస్టింగ్ ల్యాబ్',
    reportRef: 'WR-SH-002',
    extractionMethod: 'manual_entry',
    confirmed: true,
    createdAt: '2026-12-18T10:30:00.000Z',
    measurements: {
      ph: { value: 8.6, unit: 'pH', confidence: 'high' },
      dissolvedOxygen: { value: 3.8, unit: 'mg/L', confidence: 'high' },
      ammonia: { value: 0.45, unit: 'mg/L', confidence: 'high' },
      nitrite: { value: 0.2, unit: 'mg/L', confidence: 'high' },
      alkalinity: { value: 135, unit: 'mg/L', confidence: 'high' },
      hardness: { value: 260, unit: 'mg/L', confidence: 'high' },
      salinity: { value: 18, unit: 'ppt', confidence: 'high' },
      temperature: { value: 29.5, unit: '°C', confidence: 'high' },
    },
  },
  {
    id: 'rep_shrimp_1',
    pondId: 'pond_shrimp_1',
    farmerId: 'demo_farmer_1',
    testingDate: '2026-12-08',
    labName: 'గోదావరి ఆక్వా టెస్టింగ్ ల్యాబ్',
    reportRef: 'WR-SH-001',
    extractionMethod: 'manual_entry',
    confirmed: true,
    createdAt: '2026-12-08T10:00:00.000Z',
    measurements: {
      ph: { value: 8.0, unit: 'pH', confidence: 'high' },
      dissolvedOxygen: { value: 5.4, unit: 'mg/L', confidence: 'high' },
      ammonia: { value: 0.12, unit: 'mg/L', confidence: 'high' },
      nitrite: { value: 0.1, unit: 'mg/L', confidence: 'high' },
      alkalinity: { value: 140, unit: 'mg/L', confidence: 'high' },
      hardness: { value: 280, unit: 'mg/L', confidence: 'high' },
      salinity: { value: 17, unit: 'ppt', confidence: 'high' },
      temperature: { value: 28.8, unit: '°C', confidence: 'high' },
    },
  },
  {
    id: 'rep_fish_1',
    pondId: 'pond_fish_1',
    farmerId: 'demo_farmer_1',
    testingDate: '2026-12-16',
    labName: 'గోదావరి ఆక్వా టెస్టింగ్ ల్యాబ్',
    reportRef: 'WR-FI-001',
    extractionMethod: 'manual_entry',
    confirmed: true,
    createdAt: '2026-12-16T09:15:00.000Z',
    measurements: {
      ph: { value: 7.6, unit: 'pH', confidence: 'high' },
      dissolvedOxygen: { value: 5.8, unit: 'mg/L', confidence: 'high' },
      ammonia: { value: 0.08, unit: 'mg/L', confidence: 'high' },
      nitrite: { value: 0.05, unit: 'mg/L', confidence: 'high' },
      alkalinity: { value: 120, unit: 'mg/L', confidence: 'high' },
      hardness: { value: 130, unit: 'mg/L', confidence: 'high' },
      salinity: { value: 0.4, unit: 'ppt', confidence: 'high' },
      temperature: { value: 27.9, unit: '°C', confidence: 'high' },
    },
  },
];

export const DEMO_REFERENCES: ReferenceRange[] = [
  // Shrimp ranges (separate from Fish)
  { species: 'shrimp', parameter: 'ph', labelEn: 'pH', labelTe: 'pH', expectedUnit: 'pH', minSafe: 7.5, maxSafe: 8.5, minCaution: 7.2, maxCaution: 8.8, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'dissolvedOxygen', labelEn: 'Dissolved Oxygen', labelTe: 'కరిగిన ఆక్సిజన్ (DO)', expectedUnit: 'mg/L', minSafe: 4.5, maxSafe: 8.0, minCaution: 3.7, maxCaution: 9.0, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'ammonia', labelEn: 'Ammonia', labelTe: 'అమ్మోనియా', expectedUnit: 'mg/L', minSafe: 0.0, maxSafe: 0.25, minCaution: 0.0, maxCaution: 0.5, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'nitrite', labelEn: 'Nitrite', labelTe: 'నైట్రైట్', expectedUnit: 'mg/L', minSafe: 0.0, maxSafe: 0.5, minCaution: 0.0, maxCaution: 0.8, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'alkalinity', labelEn: 'Alkalinity', labelTe: 'ఆల్కలీనిటీ', expectedUnit: 'mg/L', minSafe: 100, maxSafe: 180, minCaution: 75, maxCaution: 210, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'hardness', labelEn: 'Total Hardness', labelTe: 'మొత్తం కాఠిన్యత (Hardness)', expectedUnit: 'mg/L', minSafe: 150, maxSafe: 400, minCaution: 100, maxCaution: 500, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'salinity', labelEn: 'Salinity', labelTe: 'లవణీయత', expectedUnit: 'ppt', minSafe: 10, maxSafe: 30, minCaution: 5, maxCaution: 35, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'shrimp', parameter: 'temperature', labelEn: 'Temperature', labelTe: 'ఉష్ణోగ్రత', expectedUnit: '°C', minSafe: 26, maxSafe: 32, minCaution: 24, maxCaution: 34, source: 'Aquaculture Water Quality Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  // Fish ranges (separate from Shrimp)
  { species: 'fish', parameter: 'ph', labelEn: 'pH', labelTe: 'pH', expectedUnit: 'pH', minSafe: 6.8, maxSafe: 8.2, minCaution: 6.4, maxCaution: 8.6, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'dissolvedOxygen', labelEn: 'Dissolved Oxygen', labelTe: 'కరిగిన ఆక్సిజన్ (DO)', expectedUnit: 'mg/L', minSafe: 4.5, maxSafe: 9.0, minCaution: 3.5, maxCaution: 10.0, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'ammonia', labelEn: 'Ammonia', labelTe: 'అమ్మోనియా', expectedUnit: 'mg/L', minSafe: 0.0, maxSafe: 0.2, minCaution: 0.0, maxCaution: 0.4, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'nitrite', labelEn: 'Nitrite', labelTe: 'నైట్రైట్', expectedUnit: 'mg/L', minSafe: 0.0, maxSafe: 0.25, minCaution: 0.0, maxCaution: 0.5, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'alkalinity', labelEn: 'Alkalinity', labelTe: 'ఆల్కలీనిటీ', expectedUnit: 'mg/L', minSafe: 60, maxSafe: 180, minCaution: 40, maxCaution: 210, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'hardness', labelEn: 'Total Hardness', labelTe: 'మొత్తం కాఠిన్యత (Hardness)', expectedUnit: 'mg/L', minSafe: 75, maxSafe: 200, minCaution: 50, maxCaution: 300, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'salinity', labelEn: 'Salinity', labelTe: 'లవణీయత', expectedUnit: 'ppt', minSafe: 0, maxSafe: 3, minCaution: 0, maxCaution: 5, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
  { species: 'fish', parameter: 'temperature', labelEn: 'Temperature', labelTe: 'ఉష్ణోగ్రత', expectedUnit: '°C', minSafe: 24, maxSafe: 32, minCaution: 22, maxCaution: 34, source: 'Freshwater Fish Reference Guide', approvedBy: 'Fisheries Reference', isDemo: false, updatedAt: '2026-12-01' },
];

export const DEMO_DAILY_LOGS: DailyLog[] = [
  {
    id: 'log_1',
    pondId: 'pond_shrimp_1',
    farmerId: 'demo_farmer_1',
    date: '2026-12-19',
    feedQuantityKg: 42,
    feedingFrequency: 4,
    feedingResponse: 'moderate',
    mortalityCount: 12,
    waterAppearance: 'dark_green',
    avgBodyWeightGrams: 16.4,
    aeratorHours: 16,
    waterExchangePct: 15,
    observations: 'సాయంత్రం మేత తక్కువగా తీసుకున్నాయి.',
    entryMethod: 'manual',
    createdAt: '2026-12-19T18:00:00.000Z',
  },
  {
    id: 'log_2',
    pondId: 'pond_shrimp_1',
    farmerId: 'demo_farmer_1',
    date: '2026-12-18',
    feedQuantityKg: 48,
    feedingFrequency: 4,
    feedingResponse: 'good',
    mortalityCount: 4,
    waterAppearance: 'light_green',
    avgBodyWeightGrams: 15.9,
    aeratorHours: 14,
    waterExchangePct: 10,
    observations: 'ఉదయం ఏరేటర్లు సరిగ్గా పనిచేశాయి.',
    entryMethod: 'manual',
    createdAt: '2026-12-18T18:00:00.000Z',
  },
  {
    id: 'log_3',
    pondId: 'pond_fish_1',
    farmerId: 'demo_farmer_1',
    date: '2026-12-19',
    feedQuantityKg: 55,
    feedingFrequency: 2,
    feedingResponse: 'good',
    mortalityCount: 0,
    waterAppearance: 'light_green',
    avgBodyWeightGrams: 640,
    aeratorHours: 6,
    waterExchangePct: 5,
    observations: 'చేపలు చురుకుగా ఉన్నాయి.',
    entryMethod: 'manual',
    createdAt: '2026-12-19T17:00:00.000Z',
  },
];

export const DEMO_CALENDAR_TASKS: CalendarTask[] = [
  {
    id: 'cal_1',
    farmerId: 'demo_farmer_1',
    pondId: 'pond_shrimp_1',
    title: 'నీటి పరీక్ష మళ్లీ చేయించాలి',
    dueDate: '2026-12-22',
    type: 'water_test',
    completed: false,
    notes: 'Collect sample in the morning before feeding.',
    createdAt: '2026-12-19T08:00:00.000Z',
  },
  {
    id: 'cal_2',
    farmerId: 'demo_farmer_1',
    pondId: 'pond_shrimp_1',
    title: 'ఏరేటర్ల తనిఖీ',
    dueDate: '2026-12-21',
    type: 'follow_up',
    completed: false,
    createdAt: '2026-12-19T09:00:00.000Z',
  },
  {
    id: 'cal_3',
    farmerId: 'demo_farmer_1',
    pondId: 'pond_fish_1',
    title: 'బరువు తనిఖీ నమోదు',
    dueDate: '2026-12-25',
    type: 'growth_check',
    completed: false,
    createdAt: '2026-12-18T09:00:00.000Z',
  },
];

export const DEMO_LABS: Laboratory[] = [
  {
    id: 'lab_demo_1',
    name: 'నీటి పరీక్ష కేంద్రం — భీమవరం',
    state: 'Andhra Pradesh',
    district: 'West Godavari',
    locality: 'Bhimavaram',
    address: 'Main Road, Aquaculture Zone, Bhimavaram',
    phone: 'Contact District Fisheries Office',
    services: ['pH', 'DO', 'Ammonia', 'Nitrite', 'Alkalinity', 'Salinity'],
    timings: '08:00 AM – 06:00 PM',
    onSiteTestingVerified: true,
    lat: 16.5449,
    lng: 81.5212,
    verified: true,
    isDemo: false,
    updatedAt: '2026-12-01',
  },
  {
    id: 'lab_demo_2',
    name: 'మత్స్య పరీక్ష కేంద్రం — కాకినాడ',
    state: 'Andhra Pradesh',
    district: 'Kakinada',
    locality: 'Kakinada',
    address: 'Port Road, Fisheries Extension Area, Kakinada',
    phone: 'Contact District Fisheries Office',
    services: ['pH', 'DO', 'Ammonia', 'Salinity', 'Temperature'],
    timings: '08:30 AM – 05:30 PM',
    onSiteTestingVerified: true,
    lat: 16.9891,
    lng: 82.2475,
    verified: true,
    isDemo: false,
    updatedAt: '2026-12-01',
  },
];

export const DEMO_EXPERTS: ExpertContact[] = [
  {
    id: 'exp_demo_1',
    name: 'రొయ్యల ఆరోగ్య సలహాదారు',
    roleTitle: 'Shrimp Health Specialist',
    category: 'aquaculture_expert',
    specialization: 'shrimp_health',
    state: 'Andhra Pradesh',
    district: 'West Godavari',
    address: 'District Fisheries Extension Office, Bhimavaram',
    phone: 'Verify via District Office',
    verified: false,
    isDemo: false,
    updatedAt: '2026-12-01',
  },
  {
    id: 'exp_demo_2',
    name: 'నీటి నాణ్యత సలహాదారు',
    roleTitle: 'Water Quality Specialist',
    category: 'lab_specialist',
    specialization: 'water_quality',
    state: 'Andhra Pradesh',
    district: 'Kakinada',
    address: 'Regional Aqua Testing Centre, Kakinada',
    phone: 'Verify via District Office',
    verified: false,
    isDemo: false,
    updatedAt: '2026-12-01',
  },
  {
    id: 'exp_demo_3',
    name: 'చేపల సాగు సలహాదారు',
    roleTitle: 'Fisheries Extension Officer',
    category: 'fisheries_officer',
    specialization: 'fish_health',
    state: 'Andhra Pradesh',
    district: 'Eluru',
    address: 'Mandal Fisheries Office, Eluru',
    phone: 'Verify via District Office',
    verified: false,
    isDemo: false,
    updatedAt: '2026-12-01',
  },
];

const DEMO_MARKET_PRODUCTS: Array<{
  species: MarketPrice['species'];
  variety: string;
  sizeGrade?: string;
  wholesale: number;
  retail: number;
}> = [
  { species: 'fish', variety: 'Rohu', sizeGrade: 'Standard (1 kg+)', wholesale: 125, retail: 160 },
  { species: 'fish', variety: 'Catla', sizeGrade: 'Standard (1.5 kg+)', wholesale: 145, retail: 185 },
  { species: 'fish', variety: 'Tilapia', sizeGrade: 'Standard', wholesale: 85, retail: 115 },
  { species: 'fish', variety: 'Mrigal', sizeGrade: 'Standard', wholesale: 110, retail: 145 },
  { species: 'fish', variety: 'Pangasius', sizeGrade: 'Standard', wholesale: 95, retail: 125 },
  { species: 'fish', variety: 'Murrel', sizeGrade: 'Live', wholesale: 420, retail: 520 },
  { species: 'shrimp', variety: 'Vannamei Shrimp', sizeGrade: '30 Count (Sample)', wholesale: 410, retail: 490 },
  { species: 'shrimp', variety: 'Vannamei Shrimp', sizeGrade: '40 Count (Sample)', wholesale: 350, retail: 420 },
  { species: 'shrimp', variety: 'Vannamei Shrimp', sizeGrade: '60 Count (Sample)', wholesale: 290, retail: 360 },
  { species: 'shrimp', variety: 'Black Tiger Prawn', sizeGrade: '20 Count (Sample)', wholesale: 490, retail: 590 },
  { species: 'shrimp', variety: 'Indian White Prawn', sizeGrade: '40 Count (Sample)', wholesale: 320, retail: 400 },
  { species: 'shrimp', variety: 'Giant Freshwater Prawn', sizeGrade: 'Standard (Sample)', wholesale: 380, retail: 470 },
];

const DEMO_MARKET_STATES = ['Andhra Pradesh', 'Telangana'];
const DEMO_MARKET_DATES = [
  { date: '2026-12-20T06:00:00.000Z', factor: 0.94 },
  { date: '2026-12-21T06:00:00.000Z', factor: 0.98 },
  { date: '2026-12-22T06:00:00.000Z', factor: 1 },
];

export const DEMO_MARKETS: MarketPrice[] = DEMO_MARKET_STATES.flatMap((state, stateIndex) =>
  DEMO_MARKET_PRODUCTS.flatMap((product) =>
    DEMO_MARKET_DATES.map(({ date, factor }, dateIndex) => {
      const stateFactor = stateIndex === 0 ? 1 : 1.04;
      const wholesalePricePerKg = Math.round((product.wholesale * factor * stateFactor) / 5) * 5;
      const retailPricePerKg = Math.round((product.retail * factor * stateFactor) / 5) * 5;
      const gradeSlug = (product.sizeGrade || 'sample').toLowerCase().replace(/[^a-z0-9]+/g, '_');
      return {
        id: `mkt_demo_${stateIndex}_${product.variety.toLowerCase().replace(/[^a-z]+/g, '_')}_${gradeSlug}_${dateIndex}`,
        species: product.species,
        variety: product.variety,
        sizeGrade: product.sizeGrade || 'Sample',
        marketName: 'Demo market (sample only)',
        state,
        district: 'Sample location — no specific market',
        pricePerKg: wholesalePricePerKg,
        wholesalePricePerKg,
        retailPricePerKg,
        source: 'Synthetic demonstration data — not reported by any market',
        dataStatus: 'sample',
        lastUpdated: date,
        isDemo: true,
      };
    })
  )
);

export const DEMO_SCHEMES: GovScheme[] = [
  {
    id: 'sch_pmmsy',
    titleEn: 'Pradhan Mantri Matsya Sampada Yojana (PMMSY)',
    titleTe: 'ప్రధాన మంత్రి మత్స్య సంపద యోజన (PMMSY)',
    departmentEn: 'Department of Fisheries, Government of India',
    departmentTe: 'మత్స్య శాఖ, భారత ప్రభుత్వం',
    summaryEn: 'Flagship scheme for sustainable fisheries and aquaculture infrastructure, pond development, and farmer welfare.',
    summaryTe: 'స్థిరమైన మత్స్య, ఆక్వాకల్చర్ మౌలిక వసతులు, చెరువుల అభివృద్ధి, రైతు సంక్షేమానికి కేంద్ర ప్రభుత్వ ప్రధాన పథకం.',
    eligibilityEn: 'Fish/shrimp farmers, fishers, SHGs, FPOs, and cooperatives (verify current guidelines officially).',
    eligibilityTe: 'చేపలు/రొయ్యల రైతులు, మత్స్యకారులు, సహకార సంఘాలు, FPOలు (తాజా నియమాలు అధికారిక పోర్టల్‌లో సరిచూసుకోండి).',
    benefitsEn: 'Financial assistance varies by category and project (refer strictly to official portal).',
    benefitsTe: 'ఆర్థిక సహాయం వర్గం, ప్రాజెక్ట్ ఆధారంగా మారుతుంది (అధికారిక పోర్టల్‌లో మాత్రమే చూడండి).',
    applicationProcessEn: 'Apply via official PMMSY portal or District Fisheries Office with Aadhaar, land/lease papers, and bank details.',
    applicationProcessTe: 'ఆధార్, భూమి/లీజు పత్రాలు, బ్యాంక్ వివరాలతో PMMSY పోర్టల్ లేదా జిల్లా మత్స్య కార్యాలయం ద్వారా దరఖాస్తు చేసుకోండి.',
    officialUrl: 'https://pmmsy.dof.gov.in/',
    applicationPortalUrl: 'https://pmmsy.dof.gov.in/',
    source: 'Department of Fisheries Portal',
    authority: 'Government of India',
    status: 'verify',
    linkVerified: false,
    lastUpdated: '2026-12-20',
    isDemo: false,
  },
  {
    id: 'sch_pmmkssy_nfdp',
    titleEn: 'PM-MKSSY & National Fisheries Digital Platform (NFDP)',
    titleTe: 'PM-MKSSY మరియు నేషనల్ ఫిషరీస్ డిజిటల్ ప్లాట్‌ఫారమ్ (NFDP)',
    departmentEn: 'Department of Fisheries / NFDB, Government of India',
    departmentTe: 'మత్స్య శాఖ / NFDB, భారత ప్రభుత్వం',
    summaryEn: 'Central digital registration and support portal for fisheries workers, farmers, and aquaculture insurance/credit access.',
    summaryTe: 'మత్స్యకారులు, రైతుల డిజిటల్ నమోదు, బీమా, రుణ సహాయం కోసం కేంద్ర ప్రభుత్వ పోర్టల్.',
    eligibilityEn: 'Fish/shrimp farmers and allied fisheries workers registered on NFDP.',
    eligibilityTe: 'NFDP పోర్టల్‌లో నమోదైన చేపలు/రొయ్యల రైతులు మరియు మత్స్య రంగ కార్మికులు.',
    benefitsEn: 'Single digital identity and access to eligible schemes and insurance details (check officially).',
    benefitsTe: 'ఒకే డిజిటల్ గుర్తింపు, అర్హత గల పథకాలు, బీమా వివరాలకు యాక్సెస్ (అధికారికంగా సరిచూసుకోండి).',
    applicationProcessEn: 'Register online on the NFDP portal with Aadhaar and bank details or through nearest CSC.',
    applicationProcessTe: 'ఆధార్, బ్యాంక్ వివరాలతో NFDP పోర్టల్ లేదా సమీప CSC ద్వారా నమోదు చేసుకోండి.',
    officialUrl: 'https://nfdp.dof.gov.in/',
    applicationPortalUrl: 'https://nfdp.dof.gov.in/',
    source: 'NFDP Official Portal',
    authority: 'Government of India',
    status: 'verify',
    linkVerified: false,
    lastUpdated: '2026-12-20',
    isDemo: false,
  },
  {
    id: 'sch_nfdb',
    titleEn: 'National Fisheries Development Board (NFDB)',
    titleTe: 'నేషనల్ ఫిషరీస్ డెవలప్‌మెంట్ బోర్డ్ (NFDB)',
    departmentEn: 'NFDB, Hyderabad',
    departmentTe: 'NFDB, హైదరాబాద్',
    summaryEn: 'Training, aquaculture guidance, and development programme information from NFDB.',
    summaryTe: 'ఆక్వాకల్చర్ శిక్షణ, సాంకేతిక మార్గదర్శకత్వం, అభివృద్ధి కార్యక్రమాల వివరాలు.',
    eligibilityEn: 'Depends on the specific NFDB training or assistance notification.',
    eligibilityTe: 'ప్రతి NFDB శిక్షణ లేదా సహాయ ప్రకటనను బట్టి అర్హత మారుతుంది.',
    benefitsEn: 'Training and approved scheme support (refer officially).',
    benefitsTe: 'శిక్షణ, ఆమోదించిన పథక సహాయం (అధికారిక వెబ్‌సైట్‌లో సరిచూసుకోండి).',
    applicationProcessEn: 'Check active announcements on the official NFDB website.',
    applicationProcessTe: 'అధికారిక NFDB వెబ్‌సైట్‌లో తాజా ప్రకటనలను చూడండి.',
    officialUrl: 'https://nfdb.gov.in/',
    source: 'NFDB Website',
    authority: 'NFDB',
    status: 'verify',
    linkVerified: false,
    lastUpdated: '2026-12-20',
    isDemo: false,
  },
  {
    id: 'sch_ap_fish',
    titleEn: 'Andhra Pradesh Fisheries Department Services',
    titleTe: 'ఆంధ్రప్రదేశ్ మత్స్య శాఖ సేవలు',
    departmentEn: 'Department of Fisheries, Andhra Pradesh',
    departmentTe: 'మత్స్య శాఖ, ఆంధ్రప్రదేశ్ ప్రభుత్వం',
    summaryEn: 'Official state portal for AP aquaculture licensing, state announcements, and district office contacts.',
    summaryTe: 'ఆంధ్రప్రదేశ్ ఆక్వాకల్చర్ లైసెన్స్‌లు, రాష్ట్ర ప్రకటనలు, జిల్లా కార్యాలయ వివరాల అధికారిక పోర్టల్.',
    eligibilityEn: 'Aquaculture farmers located in Andhra Pradesh.',
    eligibilityTe: 'ఆంధ్రప్రదేశ్‌లోని ఆక్వాకల్చర్ రైతులు.',
    benefitsEn: 'State-level aquaculture registration and updates (verify officially).',
    benefitsTe: 'రాష్ట్ర స్థాయి నమోదు, పథక సమాచారం (అధికారికంగా సరిచూసుకోండి).',
    applicationProcessEn: 'Visit the state portal or contact your Mandal/District Fisheries Officer.',
    applicationProcessTe: 'రాష్ట్ర పోర్టల్‌ను సందర్శించండి లేదా మండల/జిల్లా మత్స్య అధికారిని సంప్రదించండి.',
    officialUrl: 'https://fisheries.ap.gov.in/',
    source: 'AP Fisheries Portal',
    authority: 'Government of Andhra Pradesh',
    status: 'verify',
    linkVerified: false,
    lastUpdated: '2026-12-20',
    isDemo: false,
  },
];

export const DEMO_AI_ERRORS: AiErrorReport[] = [
  {
    id: 'err_demo_1',
    farmerId: 'demo_farmer_1',
    farmerName: 'రామారావు / Rama Rao',
    pondId: 'pond_shrimp_1',
    contextType: 'assistant_chat',
    description: 'AI సమీక్ష అభ్యర్థన: అధిక pH వివరణ మరింత సులభమైన తెలుగులో కావాలి.',
    status: 'open',
    createdAt: '2026-12-19T12:00:00.000Z',
  },
];

export const DEMO_ACTIVITY_LOGS: ActivityLog[] = [
  {
    id: 'act_demo_1',
    userId: 'demo_farmer_1',
    userName: 'రామారావు / Rama Rao',
    role: 'farmer',
    action: 'Account initialized',
    details: 'Farmer ponds and water records loaded.',
    createdAt: '2026-12-21T08:00:00.000Z',
  },
];

export function buildDemoAnalysis(
  pond: Pond,
  report: WaterReport,
  references: ReferenceRange[],
  language: Language
): AnalysisResult {
  const speciesRefs = references.filter((r) => r.species === pond.species);
  const comparisons = (Object.keys(report.measurements) as Array<keyof typeof report.measurements>).map((param) => {
    const m = report.measurements[param];
    const ref = speciesRefs.find((r) => r.parameter === param);
    if (m.value === null || m.value === undefined) {
      return {
        parameter: param,
        measuredValue: null,
        measuredUnit: m.unit,
        expectedUnit: ref?.expectedUnit || m.unit,
        minSafe: ref?.minSafe ?? null,
        maxSafe: ref?.maxSafe ?? null,
        status: 'missing' as const,
        noteEn: 'Value not provided in this report.',
        noteTe: 'ఈ నివేదికలో ఈ విలువ నమోదు కాలేదు.',
      };
    }
    if (!ref) {
      return {
        parameter: param,
        measuredValue: m.value,
        measuredUnit: m.unit,
        expectedUnit: m.unit,
        minSafe: null,
        maxSafe: null,
        status: 'no_reference' as const,
        noteEn: 'No reference range configured.',
        noteTe: 'సూచిక పరిధి అందుబాటులో లేదు.',
      };
    }
    let status: 'normal' | 'caution' | 'critical' = 'normal';
    let noteEn = `Within reference range (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}).`;
    let noteTe = `సూచిక పరిధిలో ఉంది (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}).`;

    if (m.value < ref.minSafe) {
      status = m.value < ref.minCaution ? 'critical' : 'caution';
      noteEn = `Below reference range (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}). Recheck with a lab.`;
      noteTe = `సూచిక పరిధి కంటే తక్కువ (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}). ల్యాబ్‌లో మళ్లీ పరీక్షించండి.`;
    } else if (m.value > ref.maxSafe) {
      status = m.value > ref.maxCaution ? 'critical' : 'caution';
      noteEn = `Above reference range (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}). Monitor closely and seek guidance.`;
      noteTe = `సూచిక పరిధి కంటే ఎక్కువ (${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}). జాగ్రత్తగా పరిశీలించి సలహా తీసుకోండి.`;
    }

    return {
      parameter: param,
      measuredValue: m.value,
      measuredUnit: m.unit,
      expectedUnit: ref.expectedUnit,
      minSafe: ref.minSafe,
      maxSafe: ref.maxSafe,
      status,
      noteEn,
      noteTe,
    };
  });

  const hasCritical = comparisons.some((c) => c.status === 'critical');
  const hasCaution = comparisons.some((c) => c.status === 'caution');
  const overallStatus = hasCritical ? 'critical' : hasCaution ? 'caution' : 'normal';
  const isTe = language === 'te';

  return {
    id: `ana_${report.id}_${language}`,
    reportId: report.id,
    pondId: pond.id,
    farmerId: pond.farmerId,
    species: pond.species,
    language,
    createdAt: new Date().toISOString(),
    overallStatus,
    aiEngine: 'deterministic_fallback',
    referenceSourceNote: isTe
      ? 'సూచిక పరిధులు — స్థానిక ల్యాబ్‌తో నిర్ధారించుకోండి.'
      : 'Reference ranges — verify with a local laboratory.',
    measuredSummary: isTe
      ? hasCritical
        ? 'కొన్ని విలువలు సూచిక పరిధికి బాగా దూరంగా ఉన్నాయి. వెంటనే మళ్లీ పరీక్షించి నిపుణుల సలహా తీసుకోండి.'
        : hasCaution
        ? 'కొన్ని విలువలు సూచిక పరిధికి బయట ఉన్నాయి. జాగ్రత్తగా గమనించండి.'
        : 'నమోదు చేసిన విలువలు సాధారణ సూచిక పరిధిలో ఉన్నాయి.'
      : hasCritical
      ? 'One or more readings are well outside the reference range. Retest promptly and consult an expert.'
      : hasCaution
      ? 'One or more readings are slightly outside the reference range. Monitor closely.'
      : 'All provided readings are within the reference range.',
    comparisons,
    possibleExplanations: isTe
      ? [
          'మేత అవశేషాలు, వాతావరణ మార్పులు లేదా ఏరేటర్ సమయం వల్ల నీటి విలువలు మారవచ్చు.',
          'ఖచ్చితమైన కారణం కోసం స్థానిక ల్యాబ్ నిర్ధారణ అవసరం.',
        ]
      : [
          'Changes in feeding load, weather, or aerator hours can influence pond water values.',
          'Confirm exact causes with a local laboratory.',
        ],
    possibleRisks: isTe
      ? hasCritical || hasCaution
        ? ['ఒత్తిడి పెరిగి మేత తినడం తగ్గవచ్చు.', 'జాగ్రత్త తీసుకోకపోతే మరణాల ప్రమాదం పెరగవచ్చు.']
        : ['ప్రస్తుతం పెద్ద ప్రమాద సూచన లేదు; రోజువారీ పర్యవేక్షణ కొనసాగించండి.']
      : hasCritical || hasCaution
      ? ['Stock stress and reduced feeding response may occur.', 'Mortality risk increases if readings worsen.']
      : ['No immediate warning; keep daily monitoring active.'],
    suggestedNextSteps: isTe
      ? [
          'రోజువారీ మేత స్పందన, ఏరేటర్ గంటలను నమోదు చేయండి.',
          'సందేహాస్పద విలువలను మరుసటి రోజు మళ్లీ పరీక్షించండి.',
          'సొంతంగా మందులు/రసాయనాలు వాడకుండా అర్హత గల నిపుణుల సలహా తీసుకోండి.',
        ]
      : [
          'Record daily feeding response and aerator hours.',
          'Retest flagged parameters with a local lab.',
          'Avoid self-medicating; seek qualified fisheries guidance before any treatment.',
        ],
    expertEscalation: {
      recommended: hasCritical || hasCaution,
      urgency: hasCritical ? 'urgent' : hasCaution ? 'soon' : 'routine',
      reason: isTe
        ? hasCritical
          ? 'తీవ్రమైన విలువలు ఉన్నాయి; వెంటనే మత్స్య నిపుణులను సంప్రదించండి.'
          : hasCaution
          ? 'విలువలు మార్పు చూపుతున్నాయి; అనుమానం ఉంటే నిపుణుల సలహా తీసుకోండి.'
          : 'సాధారణ పర్యవేక్షణ సరిపోతుంది.'
        : hasCritical
        ? 'Critical readings detected; consult a qualified fisheries officer promptly.'
        : hasCaution
        ? 'Some readings need attention; consider checking with a local specialist.'
        : 'Routine monitoring is sufficient.',
    },
    missingInfoQuestions: isTe
      ? ['ఈ పరీక్ష ఉదయం చేశారా లేక మధ్యాహ్నం చేశారా?']
      : ['Was this water sample collected in the morning or afternoon?'],
  };
}

export const INITIAL_DEMO_ANALYSES: AnalysisResult[] = [
  buildDemoAnalysis(DEMO_PONDS[0], DEMO_REPORTS[0], DEMO_REFERENCES, 'te'),
  buildDemoAnalysis(DEMO_PONDS[1], DEMO_REPORTS[2], DEMO_REFERENCES, 'te'),
];
