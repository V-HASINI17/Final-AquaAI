import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Phone,
  MapPin,
  CheckCircle2,
  FlaskConical,
  Search,
  ExternalLink,
  Navigation,
  RefreshCw,
  AlertCircle,
  Globe,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import { LocationSelector, type LocationValue } from './LocationSelector';
import { TranslatedText } from './TranslatedText';
import { resolveDistrictCoords } from '../../shared/locations';
import type { Laboratory, NearbyCategory, NearbyResponse, NearbyService } from '../../shared/types';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

const NEARBY_CATEGORIES: Array<{ id: NearbyCategory; labelEn: string; labelTe: string }> = [
  { id: 'water_labs', labelEn: 'Water-Testing Labs', labelTe: 'నీటి పరీక్ష ల్యాబ్‌లు' },
  { id: 'aquaculture_labs', labelEn: 'Aquaculture Labs', labelTe: 'ఆక్వా ల్యాబ్‌లు' },
  { id: 'fisheries', labelEn: 'Fisheries Offices', labelTe: 'మత్స్యశాఖ కార్యాలయాలు' },
  { id: 'experts', labelEn: 'Aquaculture Experts', labelTe: 'ఆక్వా నిపుణులు' },
  { id: 'hatcheries', labelEn: 'Fish & Shrimp Hatcheries', labelTe: 'హ్యాచరీలు (విత్తన కేంద్రాలు)' },
  { id: 'feed', labelEn: 'Feed Suppliers', labelTe: 'మేత సరఫరాదారులు' },
  { id: 'vet', labelEn: 'Veterinary / Support', labelTe: 'పశువైద్య / ఆక్వా సహాయం' },
  { id: 'all', labelEn: 'All Services', labelTe: 'అన్ని సేవలు' },
];

const DEFAULT_AP_COORDS = { lat: 16.5062, lng: 80.648 };

interface LabsPageProps {
  labs: Laboratory[];
  defaultState?: string;
  defaultDistrict?: string;
}

export function LabsPage({
  labs,
  defaultState = 'Andhra Pradesh',
  defaultDistrict = '',
}: LabsPageProps) {
  const { language, t } = useLanguage();
  const isTe = language === 'te';
  const [search, setSearch] = useState('');
  const [loc, setLoc] = useState<LocationValue>({
    state: defaultState,
    district: defaultDistrict,
    locality: '',
    lat: null,
    lng: null,
  });
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedLoc, setAppliedLoc] = useState<LocationValue>({
    state: defaultState,
    district: defaultDistrict,
    locality: '',
    lat: null,
    lng: null,
  });

  // Live Google Maps Places API (New) state
  const [nearbyCategory, setNearbyCategory] = useState<NearbyCategory>('water_labs');
  const [nearbyResults, setNearbyResults] = useState<NearbyService[]>([]);
  const [nearbyProvider, setNearbyProvider] = useState<string>('');
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyFetchedOnce, setNearbyFetchedOnce] = useState(false);

  const effectiveCoords = useMemo(() => {
    if (
      appliedLoc.lat !== null &&
      appliedLoc.lat !== undefined &&
      appliedLoc.lng !== null &&
      appliedLoc.lng !== undefined
    ) {
      return { lat: appliedLoc.lat, lng: appliedLoc.lng };
    }
    if (appliedLoc.district) {
      const resolved = resolveDistrictCoords(appliedLoc.district, appliedLoc.locality);
      if (resolved) return resolved;
    }
    if (defaultDistrict) {
      const resolved = resolveDistrictCoords(defaultDistrict);
      if (resolved) return resolved;
    }
    return DEFAULT_AP_COORDS;
  }, [appliedLoc, defaultDistrict]);

  const fetchNearby = useCallback(
    async (category: NearbyCategory, coords: { lat: number; lng: number }, queryText: string) => {
      setNearbyLoading(true);
      setNearbyError(null);
      try {
        const qs = new URLSearchParams({
          lat: String(coords.lat),
          lng: String(coords.lng),
          category,
          radiusMeters: '30000',
          language: isTe ? 'te' : 'en',
        });
        if (queryText.trim()) qs.set('query', queryText.trim());
        const resp = await apiRequest<NearbyResponse>(`/api/nearby?${qs.toString()}`);
        setNearbyResults(resp.results || []);
        setNearbyProvider(resp.provider || 'Google Maps Places API (New)');
        setNearbyFetchedOnce(true);
      } catch (err) {
        setNearbyResults([]);
        setNearbyError(
          err instanceof ApiError
            ? err.message
            : isTe
            ? 'సమీప సేవలను పొందడంలో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
            : 'Unable to fetch nearby services right now. Please try again.'
        );
        setNearbyFetchedOnce(true);
      } finally {
        setNearbyLoading(false);
      }
    },
    [isTe]
  );

  useEffect(() => {
    void fetchNearby(nearbyCategory, effectiveCoords, appliedQuery);
  }, [nearbyCategory, effectiveCoords, appliedQuery, fetchNearby]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(search);
    setAppliedLoc(loc);
  };

  const filtered = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    const dFilter = appliedLoc.district.trim().toLowerCase();
    const lFilter = appliedLoc.locality.trim().toLowerCase();
    return labs
      .filter((lab) => {
        if (appliedLoc.state && lab.state && lab.state.toLowerCase() !== appliedLoc.state.toLowerCase()) {
          return false;
        }
        if (dFilter && !lab.district.toLowerCase().includes(dFilter)) {
          return false;
        }
        if (
          lFilter &&
          !`${lab.locality} ${lab.address} ${lab.name}`.toLowerCase().includes(lFilter)
        ) {
          return false;
        }
        if (q) {
          return `${lab.name} ${lab.district} ${lab.locality} ${lab.address}`
            .toLowerCase()
            .includes(q);
        }
        return true;
      })
      .map((lab) => ({
        ...lab,
        distanceKm:
          appliedLoc.lat !== null &&
          appliedLoc.lat !== undefined &&
          appliedLoc.lng !== null &&
          appliedLoc.lng !== undefined &&
          lab.lat !== null &&
          lab.lng !== null
            ? haversineKm(appliedLoc.lat, appliedLoc.lng, lab.lat, lab.lng)
            : null,
      }))
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [labs, appliedLoc, appliedQuery]);

  const activeCategoryLabel =
    NEARBY_CATEGORIES.find((c) => c.id === nearbyCategory)?.[isTe ? 'labelTe' : 'labelEn'] || '';

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">
          {isTe ? 'సమీప ఆక్వా సేవలు & ప్రయోగశాలలు' : 'Nearby Aquaculture Services & Labs'}
        </h1>
        <p className="mt-1 text-base text-[#4A5A6A]">
          {isTe
            ? 'మీ ప్రాంతం చుట్టూ ఉన్న నీటి పరీక్ష ల్యాబ్‌లు, మత్స్యశాఖ కార్యాలయాలు, హ్యాచరీలు, మేత సరఫరాదారులు మరియు నిపుణులను కనుగొనండి.'
            : 'Find live nearby water-testing labs, aquaculture labs, fisheries offices, experts, hatcheries, feed suppliers, and veterinary support.'}
        </p>
      </div>

      <p className="text-sm sm:text-base bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63] rounded p-4">
        {t('labsWorkflowNote')}
      </p>

      {/* Centralized Location Selector + Explicit Search Button */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white border border-[#D8E0E8] rounded-md p-4 sm:p-5 space-y-4"
      >
        <LocationSelector
          value={loc}
          onChange={setLoc}
          showUseMyLocation
          allowAllDistricts
          compact
        />
        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[#E6ECF2]">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isTe
                ? 'ల్యాబ్, హ్యాచరీ లేదా ప్రాంతం పేరు వెతకండి...'
                : 'Search lab, hatchery, feed dealer, or town name...'
            }
            className="flex-1 min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>{t('searchBtn')}</span>
          </button>
          {(loc.district || loc.locality || search || appliedLoc.district || appliedQuery) && (
            <button
              type="button"
              onClick={() => {
                const reset = { state: loc.state, district: '', locality: '', lat: null, lng: null };
                setSearch('');
                setAppliedQuery('');
                setLoc(reset);
                setAppliedLoc(reset);
              }}
              className="min-h-[46px] px-4 rounded border border-[#D8E0E8] text-sm font-semibold hover:bg-[#F2F5F8] whitespace-nowrap"
            >
              {t('clearFilter')}
            </button>
          )}
        </div>
      </form>

      {/* Live Google Maps Nearby Services Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#0E3A63]">
              {isTe ? 'లైవ్ సమీప సేవలు (Google Maps)' : 'Live Nearby Services (Google Maps)'}
            </h2>
            <p className="text-xs text-[#4A5A6A] tabular-nums mt-0.5">
              {isTe ? 'శోధన కేంద్రం' : 'Search center'}:{' '}
              {[appliedLoc.locality, appliedLoc.district || defaultDistrict].filter(Boolean).join(', ') ||
                (isTe ? 'విజయవాడ, ఆంధ్రప్రదేశ్' : 'Vijayawada, Andhra Pradesh')}{' '}
              ({effectiveCoords.lat.toFixed(3)}, {effectiveCoords.lng.toFixed(3)})
              {nearbyProvider ? (
                <>
                  {' '}
                  · <TranslatedText text={nearbyProvider} />
                </>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            disabled={nearbyLoading}
            onClick={() => void fetchNearby(nearbyCategory, effectiveCoords, appliedQuery)}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded border border-[#D8E0E8] bg-white hover:bg-[#F2F5F8] text-sm font-semibold text-[#14212E]"
          >
            <RefreshCw className={`w-4 h-4 ${nearbyLoading ? 'animate-spin' : ''}`} />
            <span>{isTe ? 'మళ్లీ లోడ్ చేయండి' : 'Refresh'}</span>
          </button>
        </div>

        {/* Category Selector Buttons */}
        <div className="flex flex-wrap gap-2">
          {NEARBY_CATEGORIES.map((cat) => {
            const active = cat.id === nearbyCategory;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setNearbyCategory(cat.id)}
                className={`min-h-[40px] px-3.5 rounded border text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#0E3A63] border-[#0E3A63] text-white'
                    : 'bg-white border-[#C6D8EC] text-[#0E3A63] hover:bg-[#EEF4FA]'
                }`}
              >
                {isTe ? cat.labelTe : cat.labelEn}
              </button>
            );
          })}
        </div>

        {nearbyError && (
          <div
            role="alert"
            className="p-4 rounded-md bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{nearbyError}</span>
          </div>
        )}

        {nearbyLoading ? (
          <div className="bg-white border border-[#D8E0E8] rounded-md p-6 text-center text-[#4A5A6A] text-sm">
            {isTe
              ? `${activeCategoryLabel} వివరాలు Google Maps నుండి లోడ్ అవుతున్నాయి...`
              : `Searching nearby ${activeCategoryLabel.toLowerCase()} on Google Maps...`}
          </div>
        ) : nearbyResults.length === 0 && nearbyFetchedOnce && !nearbyError ? (
          <div className="bg-white border border-[#D8E0E8] rounded-md p-6 text-center space-y-1.5">
            <p className="font-semibold text-[#14212E]">
              {isTe
                ? 'ఈ ప్రాంతం సమీపంలో ఈ విభాగంలో ఫలితాలు దొరకలేదు.'
                : 'No matching services found in this category near the selected location.'}
            </p>
            <p className="text-sm text-[#4A5A6A]">
              {isTe
                ? 'వేరే విభాగాన్ని ఎంచుకోండి లేదా జిల్లా/పట్టణం పేరు మార్చి మళ్లీ వెతకండి.'
                : 'Try another category or pick a nearby district/town above.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {nearbyResults.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-[#D8E0E8] rounded-md p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-[#0E3A63] leading-snug">
                      <TranslatedText text={item.name} />
                    </h3>
                    {item.distanceKm !== null && (
                      <span className="text-xs font-bold text-[#145339] bg-[#EDF6F1] border border-[#B8DEC9] px-2 py-0.5 rounded whitespace-nowrap tabular-nums">
                        ~{item.distanceKm} {t('labsDistanceUnit')}
                      </span>
                    )}
                  </div>
                  {item.address && (
                    <p className="text-sm text-[#14212E] flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-[#4A5A6A] shrink-0 mt-0.5" />
                      <span><TranslatedText text={item.address} /></span>
                    </p>
                  )}
                  {item.phone && (
                    <p className="text-sm text-[#14212E] flex items-center gap-2 tabular-nums">
                      <Phone className="w-4 h-4 text-[#1B6B4A] shrink-0" />
                      <span>{item.phone}</span>
                    </p>
                  )}
                  {item.businessStatus && item.businessStatus !== 'OPERATIONAL' && (
                    <p className="text-xs font-semibold text-[#7A4800]">
                      {item.businessStatus.replace(/_/g, ' ')}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E6ECF2] flex flex-wrap gap-2">
                  {item.phone && (
                    <a
                      href={`tel:${item.phone.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded bg-[#1B6B4A] hover:bg-[#145339] text-white font-semibold text-sm"
                    >
                      <Phone className="w-4 h-4" />
                      <span>{t('callNow')}</span>
                    </a>
                  )}
                  <a
                    href={item.directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold text-sm"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>{isTe ? 'దిశలు (Directions)' : 'Directions'}</span>
                  </a>
                  <a
                    href={item.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded border border-[#0E3A63] text-[#0E3A63] hover:bg-[#EEF4FA] font-semibold text-sm"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>{isTe ? 'మ్యాప్‌లో చూడండి' : 'View on Map'}</span>
                  </a>
                  {item.websiteUri && (
                    <a
                      href={item.websiteUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded border border-[#D8E0E8] text-[#14212E] hover:bg-[#F2F5F8] font-semibold text-sm"
                    >
                      <Globe className="w-4 h-4" />
                      <span>{isTe ? 'వెబ్‌సైట్' : 'Website'}</span>
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Verified Directory Listing */}
      <section className="space-y-4 pt-4 border-t border-[#D8E0E8]">
        <div>
          <h2 className="text-xl font-bold text-[#14212E]">{t('labsTitle')}</h2>
          <p className="text-sm text-[#4A5A6A]">{t('labsSubtitle')}</p>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-2.5">
            <FlaskConical className="w-10 h-10 text-[#4A5A6A] mx-auto" />
            <h3 className="text-lg font-bold text-[#14212E]">{t('labsEmptyTitle')}</h3>
            <p className="text-sm sm:text-base text-[#4A5A6A] max-w-2xl mx-auto">
              {t('labsEmptyDesc')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filtered.map((lab) => (
              <article key={lab.id} className="bg-white border border-[#D8E0E8] rounded-md p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div>
                    <h3 className="text-lg font-bold text-[#0E3A63] leading-snug">
                      <TranslatedText text={lab.name} />
                    </h3>
                    <p className="text-sm text-[#4A5A6A] mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span><TranslatedText text={[lab.locality, lab.district].filter(Boolean).join(', ')} /></span>
                      <span aria-hidden="true">·</span>
                      <span className={lab.verified ? 'text-[#145339] font-semibold' : 'text-[#7A4800]'}>
                        {lab.verified ? t('verified') : t('unverified')}
                      </span>
                    </p>
                  </div>

                  <p className="text-sm sm:text-base text-[#14212E] flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#4A5A6A] shrink-0 mt-1" />
                    <span>
                      <TranslatedText text={lab.address} />
                      {lab.distanceKm !== null && (
                        <span className="block text-sm text-[#4A5A6A] tabular-nums">
                          ~{lab.distanceKm} {t('labsDistanceUnit')}
                        </span>
                      )}
                    </span>
                  </p>

                  {lab.timings && (
                    <p className="text-sm text-[#4A5A6A]">
                      <span className="font-semibold text-[#14212E]">{t('labsTimings')}:</span>{' '}
                      <TranslatedText text={lab.timings} />
                    </p>
                  )}

                  {lab.services.length > 0 && (
                    <p className="text-sm text-[#4A5A6A]">
                      <span className="font-semibold text-[#14212E]">{t('labsServices')}:</span>{' '}
                      <TranslatedText text={lab.services.join(', ')} />
                    </p>
                  )}

                  <p className="text-sm flex items-center gap-1.5 text-[#14212E]">
                    {lab.onSiteTestingVerified ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#1B6B4A] shrink-0" />
                        <span>{t('onSiteYes')}</span>
                      </>
                    ) : (
                      <span className="text-[#4A5A6A]">{t('onSiteNo')}</span>
                    )}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E6ECF2] flex flex-wrap gap-2.5">
                  <a
                    href={`tel:${lab.phone.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 flex-1 sm:flex-initial rounded bg-[#1B6B4A] hover:bg-[#145339] text-white font-semibold"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="tabular-nums">{t('callNow')} · {lab.phone}</span>
                  </a>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      lab.lat !== null && lab.lng !== null
                        ? `${lab.lat},${lab.lng}`
                        : `${lab.name} ${lab.address || ''} ${lab.district} Andhra Pradesh`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] hover:bg-[#EEF4FA] font-semibold text-sm"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>{isTe ? 'దిశలు (Maps)' : 'Directions'}</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
