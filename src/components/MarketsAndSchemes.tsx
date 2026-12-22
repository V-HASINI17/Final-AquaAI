import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, LocateFixed, MapPin, Search } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import { DEMO_MARKETS } from '../services/demoData';
import { isPermissionDenied, setPermissionStatus } from '../utils/permissions';
import { TranslatedText } from './TranslatedText';
import type { BootstrapPayload, MarketPrice, SpeciesType } from '../../shared/types';

const MARKET_VARIETIES: Array<{
  id: string;
  species: SpeciesType;
  variety: string;
  aliases: string[];
  nameEn: string;
  nameTe: string;
}> = [
  { id: 'rohu', species: 'fish', variety: 'Rohu', aliases: ['rohu'], nameEn: 'Rohu', nameTe: 'రోహు' },
  { id: 'catla', species: 'fish', variety: 'Catla', aliases: ['catla'], nameEn: 'Catla', nameTe: 'కట్ల' },
  { id: 'tilapia', species: 'fish', variety: 'Tilapia', aliases: ['tilapia'], nameEn: 'Tilapia', nameTe: 'తిలాపియా' },
  { id: 'mrigal', species: 'fish', variety: 'Mrigal', aliases: ['mrigal'], nameEn: 'Mrigal', nameTe: 'మృగాల్' },
  { id: 'pangasius', species: 'fish', variety: 'Pangasius', aliases: ['pangasius'], nameEn: 'Pangasius', nameTe: 'పంగాసియస్' },
  { id: 'murrel', species: 'fish', variety: 'Murrel', aliases: ['murrel'], nameEn: 'Murrel', nameTe: 'ముర్రెల్' },
  { id: 'vannamei', species: 'shrimp', variety: 'Vannamei Shrimp', aliases: ['vannamei', 'vannameishrimp'], nameEn: 'Vannamei Shrimp', nameTe: 'వనామీ రొయ్య' },
  { id: 'black-tiger', species: 'shrimp', variety: 'Black Tiger Prawn', aliases: ['blacktiger', 'blacktigerprawn'], nameEn: 'Black Tiger Prawn', nameTe: 'బ్లాక్ టైగర్ రొయ్య' },
  { id: 'indian-white', species: 'shrimp', variety: 'Indian White Prawn', aliases: ['indianwhite', 'indianwhiteprawn'], nameEn: 'Indian White Prawn', nameTe: 'ఇండియన్ వైట్ రొయ్య' },
  { id: 'giant-freshwater', species: 'shrimp', variety: 'Giant Freshwater Prawn', aliases: ['giantfreshwater', 'giantfreshwaterprawn'], nameEn: 'Giant Freshwater Prawn', nameTe: 'జెయింట్ ఫ్రెష్‌వాటర్ రొయ్య' },
];

function normalizeVariety(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, '');
}

function getMarketVariety(value: string) {
  const normalized = normalizeVariety(value);
  return MARKET_VARIETIES.find((item) => item.aliases.includes(normalized));
}

function formatDate(raw: string, language: 'en' | 'te'): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw || '—';
  return date.toLocaleDateString(language === 'te' ? 'te-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(raw: string | undefined): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  if (raw.length <= 10) return raw;
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latDelta = toRadians(to.lat - from.lat);
  const lngDelta = toRadians(to.lng - from.lng);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(lngDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function MarketSpeciesImage({ species, name }: { species: SpeciesType; name: string }) {
  return (
    <svg
      viewBox="0 0 100 72"
      role="img"
      aria-label={name}
      className="w-20 h-16 shrink-0"
    >
      {species === 'fish' ? (
        <g fill="#1B6B4A">
          <path d="M22 36 5 20v32l17-16Z" />
          <path d="M18 36c9-18 43-25 67 0-24 25-58 18-67 0Z" />
          <path d="M47 20 57 8l8 15M47 52l10 12 8-15" />
          <circle cx="72" cy="32" r="2.5" fill="white" />
          <circle cx="72" cy="32" r="1.2" fill="#14212E" />
          <path d="M29 27c9 4 9 14 0 18" fill="none" stroke="#D7E7DE" strokeWidth="2" />
        </g>
      ) : (
        <g fill="none" stroke="#D86D35" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5">
          <path d="M20 48c3-19 20-31 37-23 13 6 17 20 8 29-9 9-25 6-29-4-3-8 3-16 11-16 7 0 10 6 8 11" />
          <path d="m21 48-10 8 12 1M32 30l-9-9M45 24l-2-11M57 26l5-10M34 39l-11-2M43 49l-9 9M56 52l-2 10" />
          <circle cx="63" cy="30" r="2" fill="#14212E" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export function MarketsPage({
  marketPrices,
}: {
  marketPrices: MarketPrice[];
  serverCapabilities?: BootstrapPayload['serverCapabilities'];
  demoMode?: boolean;
  onPricesChange?: (prices: MarketPrice[]) => void;
}) {
  const { language, t } = useLanguage();
  const isTe = language === 'te';
  const [stateFilter, setStateFilter] = useState<'all' | 'Andhra Pradesh' | 'Telangana'>('Andhra Pradesh');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SpeciesType>('all');
  const [marketFilter, setMarketFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [nearbyCenter, setNearbyCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [selectedVariety, setSelectedVariety] = useState('');

  const storedNonDemoRecords = marketPrices.filter((record) => record.dataStatus !== 'sample' && !record.isDemo);
  const records = [...DEMO_MARKETS, ...storedNonDemoRecords];
  const hasOnlyDemoRecords = records.every((record) => record.dataStatus === 'sample' || record.isDemo);

  const marketOptions = useMemo(
    () =>
      Array.from(
        new Set(
          records
            .filter((record) => stateFilter === 'all' || record.state === stateFilter)
            .filter((record) => categoryFilter === 'all' || record.species === categoryFilter)
            .map((record) => record.marketName)
            .filter(Boolean)
        )
      ).sort(),
    [records, stateFilter, categoryFilter]
  );

  const filteredPrices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((record) => {
      if (stateFilter !== 'all' && record.state !== stateFilter) return false;
      if (categoryFilter !== 'all' && record.species !== categoryFilter) return false;
      if (marketFilter !== 'all' && record.marketName !== marketFilter) return false;
      const variety = getMarketVariety(record.variety);
      if (!variety) return false;
      if (query && !`${variety.nameEn} ${record.marketName} ${record.state}`.toLowerCase().includes(query)) return false;
      if (nearbyOnly) {
        if (
          !nearbyCenter ||
          record.lat === null ||
          record.lat === undefined ||
          record.lng === null ||
          record.lng === undefined
        ) return false;
        if (getDistanceKm(nearbyCenter, { lat: record.lat, lng: record.lng }) > 100) return false;
      }
      return true;
    });
  }, [records, stateFilter, categoryFilter, marketFilter, searchQuery, nearbyOnly, nearbyCenter]);

  const currentQuotes = useMemo(() => {
    const latest = new Map<string, MarketPrice>();
    for (const record of filteredPrices) {
      const variety = getMarketVariety(record.variety);
      if (!variety) continue;
      const gradeKey = (record.sizeGrade || '').trim().toLowerCase();
      const key = `${variety.id}|${gradeKey}|${record.state}|${record.marketName}`;
      const existing = latest.get(key);
      if (!existing || Date.parse(record.lastUpdated) > Date.parse(existing.lastUpdated)) {
        latest.set(key, record);
      }
    }
    return Array.from(latest.values()).sort((a, b) => {
      const aIndex = MARKET_VARIETIES.findIndex((item) => item.id === getMarketVariety(a.variety)?.id);
      const bIndex = MARKET_VARIETIES.findIndex((item) => item.id === getMarketVariety(b.variety)?.id);
      return aIndex - bIndex || a.state.localeCompare(b.state) || (a.sizeGrade || '').localeCompare(b.sizeGrade || '');
    });
  }, [filteredPrices]);

  const availableVarieties = useMemo(
    () => Array.from(new Set(currentQuotes.map((record) => getMarketVariety(record.variety)?.id).filter(Boolean))) as string[],
    [currentQuotes]
  );

  useEffect(() => {
    if (!availableVarieties.includes(selectedVariety)) {
      setSelectedVariety(availableVarieties[0] || '');
    }
  }, [availableVarieties, selectedVariety]);

  const selectedQuote = currentQuotes.find((record) => getMarketVariety(record.variety)?.id === selectedVariety);
  const historyRecords = selectedQuote
    ? records
        .filter((record) =>
          getMarketVariety(record.variety)?.id === selectedVariety &&
          record.state === selectedQuote.state &&
          record.marketName === selectedQuote.marketName &&
          (record.sizeGrade || '') === (selectedQuote.sizeGrade || '')
        )
        .sort((a, b) => Date.parse(a.lastUpdated) - Date.parse(b.lastUpdated))
        .slice(-14)
    : [];
  const historyData = historyRecords.map((record) => ({
    date: formatDate(record.lastUpdated, language),
    wholesale: record.wholesalePricePerKg ?? (record.retailPricePerKg === undefined ? record.pricePerKg : null),
    retail: record.retailPricePerKg ?? null,
    recorded: record.wholesalePricePerKg === undefined && record.retailPricePerKg === undefined ? record.pricePerKg : null,
  }));

  const useNearbyMarkets = () => {
    if (nearbyOnly) {
      setNearbyOnly(false);
      setLocationError(null);
      return;
    }
    if (!navigator.geolocation) {
      setPermissionStatus('location', 'denied');
      setLocationError(t('marketsLocationDenied'));
      return;
    }
    if (isPermissionDenied('location')) {
      setLocationError(
        isTe
          ? 'లొకేషన్ అనుమతి నిరాకరించబడింది. దయచేసి పైన ఉన్న రాష్ట్రం / మార్కెట్ ఫిల్టర్‌లను ఉపయోగించండి లేదా బ్రౌజర్ సెట్టింగ్‌లలో లొకేషన్ అనుమతించండి.'
          : 'Location permission was denied. Please use the State / Market filters above or enable location in browser settings.'
      );
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPermissionStatus('location', 'allow');
        setNearbyCenter({ lat: coords.latitude, lng: coords.longitude });
        setNearbyOnly(true);
        setStateFilter('all');
        setMarketFilter('all');
        setLocating(false);
      },
      () => {
        setPermissionStatus('location', 'denied');
        setLocationError(t('marketsLocationDenied'));
        setLocating(false);
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 }
    );
  };

  const renderQuote = (quote: MarketPrice) => {
    const variety = getMarketVariety(quote.variety);
    if (!variety) return null;
    const isSample = quote.dataStatus === 'sample' || quote.isDemo;
    const marketName = isSample && quote.marketName === 'Demo market (sample only)'
      ? t('marketsDemoMarket')
      : quote.marketName;
    const district = isSample && quote.district.startsWith('Sample location')
      ? t('marketsSampleLocation')
      : quote.district;
    const state = quote.state === 'Andhra Pradesh'
      ? t('marketsAndhraPradesh')
      : quote.state === 'Telangana'
      ? t('marketsTelangana')
      : quote.state;
    const source = isSample && quote.source.startsWith('Synthetic demonstration data')
      ? t('marketsDemoSource')
      : quote.source;
    const distance = nearbyCenter && quote.lat != null && quote.lng != null
      ? getDistanceKm(nearbyCenter, { lat: quote.lat, lng: quote.lng })
      : null;

    return (
      <article key={`${variety.id}-${quote.sizeGrade || 'std'}-${quote.state}-${quote.marketName}`} className="bg-white border border-[#D8E0E8] rounded-md p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-24 h-20 rounded bg-[#F2F7F4] flex items-center justify-center">
            <MarketSpeciesImage species={quote.species} name={isTe ? variety.nameTe : variety.nameEn} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-[#0E3A63]">{isTe ? variety.nameTe : variety.nameEn}</h3>
            {quote.sizeGrade && (
              <p className="text-xs sm:text-sm font-medium text-[#2F3F4F] mt-0.5">
                <TranslatedText text={quote.sizeGrade} />
              </p>
            )}
            {isSample && (
              <span className="inline-flex mt-1 px-2 py-1 rounded bg-[#FFF1E8] text-[#9A3E0A] text-xs font-bold">
                {t('marketsDemoBadge')}
              </span>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded bg-[#F7F9FB] p-2.5">
            <p className="text-xs text-[#4A5A6A]">{t('marketsWholesalePrice')}</p>
            <p className="font-bold text-[#0E3A63] tabular-nums">
              {quote.wholesalePricePerKg != null ? `₹${quote.wholesalePricePerKg}/kg` : t('marketsNoPrice')}
            </p>
          </div>
          <div className="rounded bg-[#F7F9FB] p-2.5">
            <p className="text-xs text-[#4A5A6A]">{t('marketsRetailPrice')}</p>
            <p className="font-bold text-[#0E3A63] tabular-nums">
              {quote.retailPricePerKg != null ? `₹${quote.retailPricePerKg}/kg` : t('marketsNoPrice')}
            </p>
          </div>
          {quote.wholesalePricePerKg === undefined && quote.retailPricePerKg === undefined && (
            <div className="col-span-2 text-sm">
              {t('marketsTablePrice')}: <strong className="tabular-nums">₹{quote.pricePerKg}/kg</strong>
            </div>
          )}
        </div>
        <div className="border-t border-[#E6ECF2] pt-3 space-y-1 text-sm">
          <p className="flex items-center gap-1.5 font-semibold text-[#14212E]">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>
              <TranslatedText text={marketName} /> ·{' '}
              <TranslatedText text={[district, state].filter(Boolean).join(', ')} />
            </span>
          </p>
          {distance !== null && <p className="text-xs text-[#4A5A6A]">{distance.toFixed(1)} {t('marketsNearbyDistance')}</p>}
          <p className="text-xs text-[#4A5A6A]">
            {t('marketsLastUpdated')}: {formatDate(quote.lastUpdated, language)}
          </p>
          <p className="text-xs text-[#4A5A6A]">
            {t('marketsSource')}: <TranslatedText text={source} />
          </p>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="border-b border-[#D8E0E8] pb-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('marketsTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('marketsSubtitle')}</p>
      </div>

      <div role="status" className="p-4 rounded-md bg-[#FFF1E8] border border-[#F0C4A7] text-[#762F0A] space-y-1">
        <p className="font-extrabold text-base">{hasOnlyDemoRecords ? t('marketsDemoTitle') : t('marketsMixedDataTitle')}</p>
        <p className="text-sm">{t('marketsDemoDescription')}</p>
      </div>

      <section aria-label={t('marketsCategoryFilter')} className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {([
            ['all', t('marketsAllCategories')],
            ['fish', t('marketsFishCategory')],
            ['shrimp', t('marketsPrawnCategory')],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={categoryFilter === value}
              onClick={() => { setCategoryFilter(value); setMarketFilter('all'); }}
              className={`min-h-[44px] px-4 rounded border font-semibold text-sm ${
                categoryFilter === value
                  ? 'bg-[#0E3A63] border-[#0E3A63] text-white'
                  : 'bg-white border-[#B9C6D3] text-[#14212E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#D8E0E8] rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-sm font-semibold text-[#14212E]">
            <span className="block mb-1">{t('marketsStateFilter')}</span>
            <select
              value={stateFilter}
              onChange={(event) => { setStateFilter(event.target.value as typeof stateFilter); setMarketFilter('all'); }}
              aria-label={t('marketsStateFilter')}
              className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white font-normal"
            >
              <option value="all">{t('marketsAnyState')}</option>
              <option value="Andhra Pradesh">{t('marketsAndhraPradesh')}</option>
              <option value="Telangana">{t('marketsTelangana')}</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-[#14212E]">
            <span className="block mb-1">{t('marketsMarketFilter')}</span>
            <select
              value={marketFilter}
              onChange={(event) => setMarketFilter(event.target.value)}
              aria-label={t('marketsMarketFilter')}
              className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white font-normal"
            >
              <option value="all">{t('marketsAllMarkets')}</option>
              {marketOptions.map((market) => (
                <option key={market} value={market}>
                  {market === 'Demo market (sample only)' ? t('marketsDemoMarket') : market}
                </option>
              ))}
            </select>
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#4A5A6A] absolute left-3 top-[38px]" />
            <label htmlFor="market-price-search" className="block mb-1 text-sm font-semibold text-[#14212E]">{t('marketsFilterSpecies')}</label>
            <input
              id="market-price-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={isTe ? 'చేప లేదా రొయ్య రకం వెతకండి' : 'Search fish or prawn'}
              className="w-full min-h-[44px] pl-9 pr-3 rounded border border-[#B9C6D3] bg-white text-sm"
            />
          </div>
          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={useNearbyMarkets}
              disabled={locating}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold text-sm disabled:opacity-60"
            >
              <LocateFixed className="w-4 h-4" />
              {locating ? t('marketsFindingNearby') : nearbyOnly ? t('marketsShowAllMarkets') : t('marketsNearby')}
            </button>
          </div>
          <p className="sm:col-span-2 lg:col-span-4 text-xs text-[#4A5A6A]">
            {t('marketsManualSelection')} {isTe ? 'GPS ఫలితాలు 100 కి.మీ లోపు కోఆర్డినేట్లు ఉన్న నమోదులను మాత్రమే చూపిస్తాయి.' : 'GPS results include only records with coordinates within 100 km.'}
          </p>
        </div>
        {locationError && <p role="alert" className="text-sm font-medium text-[#9E1C1C]">{locationError}</p>}
        {nearbyOnly && filteredPrices.length === 0 && (
          <p className="p-3 rounded border border-[#D8E0E8] bg-white text-sm text-[#4A5A6A]">
            {records.some((record) => record.lat != null && record.lng != null)
              ? (isTe ? '100 కి.మీ లోపు కోఆర్డినేట్లు ఉన్న మార్కెట్ నమోదు లేదు.' : 'No market records with coordinates were found within 100 km.')
              : t('marketsNearbyNoCoordinates')}
          </p>
        )}
      </section>

      {currentQuotes.length > 0 ? (
        <section className="space-y-3" aria-label={t('marketsAllCategories')}>
          <h2 className="text-xl font-bold text-[#0E3A63]">
            {categoryFilter === 'fish' ? t('marketsFishCategory') : categoryFilter === 'shrimp' ? t('marketsPrawnCategory') : t('marketsAllCategories')}
            {' '}({currentQuotes.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {currentQuotes.map(renderQuote)}
          </div>
        </section>
      ) : (
        <div className="p-6 rounded-md bg-white border border-[#D8E0E8] text-center text-[#4A5A6A]">
          {t('marketsPriceUnavailable')}
        </div>
      )}

      <section className="bg-white border border-[#D8E0E8] rounded-md p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#0E3A63]">{t('marketsPriceHistory')}</h2>
          <label className="text-sm font-semibold">
            <span className="sr-only">{t('marketsSelectVariety')}</span>
            <select
              value={selectedVariety}
              onChange={(event) => setSelectedVariety(event.target.value)}
              aria-label={t('marketsSelectVariety')}
              disabled={availableVarieties.length === 0}
              className="min-h-[42px] px-3 rounded border border-[#B9C6D3] bg-white"
            >
              {availableVarieties.map((id) => {
                const variety = MARKET_VARIETIES.find((item) => item.id === id)!;
                return <option key={id} value={id}>{isTe ? variety.nameTe : variety.nameEn}</option>;
              })}
            </select>
          </label>
        </div>
        {historyData.length > 0 ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historyData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF2" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                <YAxis tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                <Tooltip formatter={(value, name) => [
                  value == null ? t('marketsNoPrice') : `₹${value}/kg`,
                  name === 'wholesale' ? t('marketsWholesalePrice') : name === 'retail' ? t('marketsRetailPrice') : t('marketsTablePrice'),
                ]} />
                <Line type="monotone" dataKey="wholesale" name="wholesale" stroke="#0E3A63" strokeWidth={2} connectNulls />
                <Line type="monotone" dataKey="retail" name="retail" stroke="#D86D35" strokeWidth={2} connectNulls />
                <Line type="monotone" dataKey="recorded" name="recorded" stroke="#1B6B4A" strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-[#4A5A6A]">{t('marketsPriceUnavailable')}</p>
        )}
        <p className="text-xs text-[#4A5A6A]">{t('marketsHistoryNote')}</p>
      </section>

      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#EEF4FA] border border-[#C6D8EC] rounded-md p-4">
        <div>
          <h2 className="font-bold text-[#0E3A63]">{t('marketsOfficialTitle')}</h2>
          <p className="text-sm text-[#4A5A6A]">https://fmpisnfdb.in/</p>
        </div>
        <a
          href="https://fmpisnfdb.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold text-sm"
        >
          {t('marketsOfficialButton')}
          <ExternalLink className="w-4 h-4" />
        </a>
      </section>
    </div>
  );
}

const FISHERIES_SCHEME_LINKS = [
  {
    id: 'ap_power',
    titleEn: 'AP Aqua Power Tariff Concession',
    titleTe: 'ఆంధ్రప్రదేశ్ ఆక్వా విద్యుత్ రాయితీ (AP Fisheries)',
    summaryEn: 'Check official Andhra Pradesh Fisheries Department announcements for aquaculture electricity tariff eligibility.',
    summaryTe: 'ఆక్వా విద్యుత్ రాయితీ అర్హత మరియు తాజా ప్రకటనల కోసం అధికారిక ఆంధ్రప్రదేశ్ మత్స్య శాఖ పోర్టల్ చూడండి.',
    url: 'https://fisheries.ap.gov.in/',
    status: 'verify' as const,
  },
  {
    id: 'ap_schemes',
    titleEn: 'AP Fisheries Department Schemes Portal',
    titleTe: 'ఆంధ్రప్రదేశ్ మత్స్య శాఖ పథకాల పోర్టల్',
    summaryEn: 'Official state portal for fisheries and shrimp farmer schemes, registration, and district contact offices.',
    summaryTe: 'మత్స్య మరియు రొయ్యల రైతుల రాష్ట్ర పథకాలు, నమోదు మరియు జిల్లా కార్యాలయ వివరాల కోసం అధికారిక పోర్టల్.',
    url: 'https://fisheries.ap.gov.in/fisheries/schemes',
    status: 'verify' as const,
  },
  {
    id: 'nfdp',
    titleEn: 'National Fisheries Digital Platform (NFDP) – PM-MKSSY Portal',
    titleTe: 'నేషనల్ ఫిషరీస్ డిజిటల్ ప్లాట్‌ఫారమ్ (NFDP) – PM-MKSSY',
    summaryEn: 'Central digital registration portal for fish and shrimp farmers, insurance incentives, and microenterprise access.',
    summaryTe: 'చేపలు మరియు రొయ్యల రైతుల డిజిటల్ గుర్తింపు, బీమా మరియు పథకాల నమోదు కోసం కేంద్ర ప్రభుత్వ పోర్టల్.',
    url: 'https://nfdp.dof.gov.in/nfdp/#/',
    status: 'verify' as const,
  },
  {
    id: 'caa',
    titleEn: 'Coastal Aquaculture Authority (CAA) – Brackishwater Shrimp Portal',
    titleTe: 'కోస్టల్ ఆక్వాకల్చర్ అథారిటీ (CAA) – రొయ్యల సాగు పోర్టల్',
    summaryEn: 'Official licensing and compliance portal for brackishwater coastal shrimp farms.',
    summaryTe: 'తీరప్రాంత రొయ్యల చెరువుల లైసెన్సింగ్ మరియు నిబంధనల కోసం అధికారిక పోర్టల్.',
    url: 'https://caa.gov.in/',
    status: 'verify' as const,
  },
] as const;

export function SchemesPage({
  schemes = [],
  serverCapabilities,
}: {
  schemes?: BootstrapPayload['schemes'];
  serverCapabilities?: BootstrapPayload['serverCapabilities'];
}) {
  const { language, t } = useLanguage();
  const isTe = language === 'te';

  const hasStructuredSchemes = Array.isArray(schemes) && schemes.length > 0;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('schemesTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('schemesSubtitle')}</p>
        {serverCapabilities?.lastSchemeCheckAt && (
          <p className="mt-1.5 text-xs text-[#4A5A6A] tabular-nums">
            {t('adminLastSchemeCheck')}: {formatDateTime(serverCapabilities.lastSchemeCheckAt)}
          </p>
        )}
      </div>

      <p className="p-3.5 rounded bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63] text-sm sm:text-base">
        {t('schemesDisclaimer')}
      </p>

      <div className="space-y-4">
        {hasStructuredSchemes
          ? schemes.map((scheme) => {
              const title = isTe ? scheme.titleTe || scheme.titleEn : scheme.titleEn;
              const dept = isTe ? scheme.departmentTe || scheme.departmentEn : scheme.departmentEn;
              const summary = isTe ? scheme.summaryTe || scheme.summaryEn : scheme.summaryEn;
              const eligibility = isTe ? scheme.eligibilityTe || scheme.eligibilityEn : scheme.eligibilityEn;
              const process = isTe
                ? scheme.applicationProcessTe || scheme.applicationProcessEn
                : scheme.applicationProcessEn;
              const statusLabel =
                scheme.status === 'active'
                  ? isTe
                    ? 'యాక్టివ్ — అధికారికంగా సరిచూసుకోండి'
                    : 'Active — verify officially'
                  : isTe
                  ? 'అధికారిక పోర్టల్‌లో నిర్ధారించండి'
                  : 'Verify on official portal';
              const linkUrl = scheme.applicationPortalUrl || scheme.officialUrl;

              return (
                <article
                  key={scheme.id}
                  className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h2 className="text-lg font-bold text-[#0E3A63]">{title}</h2>
                      {dept && <p className="text-xs sm:text-sm font-medium text-[#4A5A6A]">{dept}</p>}
                    </div>
                    <span
                      className={`inline-flex shrink-0 self-start px-2.5 py-1 rounded text-xs font-semibold ${
                        scheme.status === 'active'
                          ? 'bg-[#EDF6F1] text-[#145339]'
                          : 'bg-[#FFF8EB] text-[#7A4800]'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  {summary && <p className="text-sm text-[#14212E] leading-relaxed">{summary}</p>}

                  {(eligibility || process) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs sm:text-sm">
                      {eligibility && (
                        <div className="rounded bg-[#F7F9FB] p-3">
                          <p className="font-semibold text-[#0E3A63] mb-0.5">
                            {isTe ? 'అర్హత' : 'Eligibility'}
                          </p>
                          <p className="text-[#2F3F4F]">{eligibility}</p>
                        </div>
                      )}
                      {process && (
                        <div className="rounded bg-[#F7F9FB] p-3">
                          <p className="font-semibold text-[#0E3A63] mb-0.5">
                            {isTe ? 'దరఖాస్తు విధానం' : 'How to apply'}
                          </p>
                          <p className="text-[#2F3F4F]">{process}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6ECF2]">
                    <p className="text-xs text-[#4A5A6A]">
                      {isTe ? 'మూలం' : 'Source'}: <TranslatedText text={scheme.source} />
                      {scheme.lastUpdated ? ` · ${isTe ? 'తాజా సమాచారం' : 'Updated'}: ${scheme.lastUpdated}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {linkUrl && (
                        <a
                          href={linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold text-sm"
                        >
                          <span>{isTe ? 'అధికారిక లింక్' : 'Official Link'}</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          : FISHERIES_SCHEME_LINKS.map((scheme) => (
              <article
                key={scheme.url}
                className="bg-white border border-[#D8E0E8] rounded-md p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[#0E3A63]">
                    {isTe ? scheme.titleTe : scheme.titleEn}
                  </h2>
                  <p className="text-sm text-[#4A5A6A]">
                    {isTe ? scheme.summaryTe : scheme.summaryEn}
                  </p>
                </div>
                <a
                  href={scheme.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold text-sm shrink-0"
                >
                  <span>{isTe ? 'అధికారిక లింక్' : 'Official Link'}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </article>
            ))}
      </div>
    </div>
  );
}
