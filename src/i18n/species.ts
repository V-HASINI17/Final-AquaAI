import type { Language, SpeciesType, WaterParamKey } from '../../shared/types';

export interface SpeciesVarietyEntry {
  id: string;
  species: SpeciesType;
  nameEn: string;
  nameTe: string;
  scientificName: string;
}

export const SPECIES_VARIETIES: SpeciesVarietyEntry[] = [
  { id: 'vannamei', species: 'shrimp', nameEn: 'Vannamei (Whiteleg Shrimp)', nameTe: 'వెనామీ రొయ్యలు', scientificName: 'Litopenaeus vannamei' },
  { id: 'tiger', species: 'shrimp', nameEn: 'Black Tiger Shrimp', nameTe: 'బ్లాక్ టైగర్ రొయ్యలు', scientificName: 'Penaeus monodon' },
  { id: 'scampi', species: 'shrimp', nameEn: 'Freshwater Prawn (Scampi)', nameTe: 'మంచినీటి రొయ్యలు (స్కాంపీ)', scientificName: 'Macrobrachium rosenbergii' },
  { id: 'rohu', species: 'fish', nameEn: 'Rohu', nameTe: 'రోహు చేపలు', scientificName: 'Labeo rohita' },
  { id: 'catla', species: 'fish', nameEn: 'Catla', nameTe: 'కట్లా చేపలు', scientificName: 'Labeo catla' },
  { id: 'mrigal', species: 'fish', nameEn: 'Mrigal', nameTe: 'మృగాల చేపలు', scientificName: 'Cirrhinus mrigala' },
  { id: 'pangasius', species: 'fish', nameEn: 'Pangasius', nameTe: 'పంగసియస్ చేపలు', scientificName: 'Pangasianodon hypophthalmus' },
  { id: 'tilapia', species: 'fish', nameEn: 'Tilapia', nameTe: 'టిలాపియా చేపలు', scientificName: 'Oreochromis niloticus' },
  { id: 'murrel', species: 'fish', nameEn: 'Murrel (Korameenu)', nameTe: 'కొరమీను', scientificName: 'Channa striata' },
  { id: 'rupchanda', species: 'fish', nameEn: 'Rupchanda (Pomfret)', nameTe: 'రూప్‌చంద్ చేపలు', scientificName: 'Piaractus brachypomus' },
];

export function formatVariety(raw: string, language: Language): { primary: string; scientific?: string } {
  const q = (raw || '').trim().toLowerCase();
  const match = SPECIES_VARIETIES.find(
    (v) =>
      v.id === q ||
      q.includes(v.id) ||
      q.includes(v.nameEn.toLowerCase()) ||
      q.includes(v.scientificName.toLowerCase()) ||
      q.includes(v.nameTe)
  );
  if (!match) return { primary: raw };
  return language === 'te'
    ? { primary: match.nameTe, scientific: match.scientificName }
    : { primary: match.nameEn, scientific: match.scientificName };
}

export const WATER_PARAM_HELP: Record<WaterParamKey, { en: string; te: string }> = {
  ph: {
    en: 'Shows if pond water is too acidic or too alkaline.',
    te: 'చెరువు నీరు ఆమ్లమా లేక క్షారమా అని చూపుతుంది.',
  },
  dissolvedOxygen: {
    en: 'Oxygen inside water needed for fish and shrimp to breathe.',
    te: 'చేపలు మరియు రొయ్యలు శ్వాస తీసుకోవడానికి నీటిలో ఉండే ఆక్సిజన్.',
  },
  ammonia: {
    en: 'Waste gas from leftover feed and excretion; high levels cause stress.',
    te: 'మిగిలిన మేత మరియు వ్యర్థాల వల్ల ఏర్పడే వాయువు; ఎక్కువైతే ఒత్తిడి పెరుగుతుంది.',
  },
  nitrite: {
    en: 'Toxic intermediate waste formed while ammonia breaks down.',
    te: 'అమ్మోనియా మారుతున్నప్పుడు ఏర్పడే హానికర పదార్థం.',
  },
  alkalinity: {
    en: 'Helps keep pond pH stable between day and night.',
    te: 'రాత్రి, పగలు pH విలువ స్థిరంగా ఉండేలా సహాయపడుతుంది.',
  },
  hardness: {
    en: 'Total calcium and magnesium minerals in pond water (mg/L); supports healthy shrimp moulting and fish bones.',
    te: 'నీటిలోని కాల్షియం మరియు మెగ్నీషియం ఖనిజాల పరిమాణం (mg/L); రొయ్యల షెల్లింగ్ మరియు చేపల ఎదుగుదలకు అవసరం.',
  },
  salinity: {
    en: 'Amount of salt dissolved in the pond water (ppt).',
    te: 'నీటిలో కరిగి ఉన్న ఉప్పు శాతం (ppt).',
  },
  temperature: {
    en: 'Warmth or coolness of the pond water (°C).',
    te: 'చెరువు నీటి వేడి లేదా చల్లదనం (°C).',
  },
};
