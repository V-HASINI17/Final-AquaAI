import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CloudSun,
  Sun,
  CloudRain,
  Wind,
  Droplets,
  Cloud,
  AlertTriangle,
  MapPin,
  Gauge,
  Sunrise,
  Sunset,
  RefreshCw,
  Compass,
  Clock,
  Info,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import { AP_DISTRICTS } from '../../shared/locations';
import { LocationSelector, type LocationValue } from './LocationSelector';
import { TranslatedText } from './TranslatedText';
import type { Pond, WeatherResponse } from '../../shared/types';

interface WeatherPageProps {
  defaultState?: string;
  defaultDistrict?: string;
  defaultLocality?: string;
  ponds?: Pond[];
  onPondsChange?: (ponds: Pond[]) => void;
}

function formatWindDir(deg: number, isTe: boolean): string {
  const dirsEn = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirsTe = ['ఉత్తరం', 'ఈశాన్యం', 'తూర్పు', 'ఆగ్నేయం', 'దక్షిణం', 'నైరుతి', 'పడమర', 'వాయవ్యం'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return isTe ? dirsTe[idx] : dirsEn[idx];
}

function formatClock(raw?: string): string {
  if (!raw) return '—';
  const match = raw.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDayLabel(isoDate: string, language: 'en' | 'te'): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString(language === 'te' ? 'te-IN' : 'en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function translateCondition(cond: string, isTe: boolean): string {
  if (!isTe) return cond;
  const low = cond.trim().toLowerCase();
  const map: Record<string, string> = {
    'clear sky': 'నిర్మల ఆకాశం',
    clear: 'నిర్మలం',
    'few clouds': 'కొద్దిపాటి మేఘాలు',
    'scattered clouds': 'చెల్లాచెదురుగా మేఘాలు',
    'broken clouds': 'పాక్షిక మేఘావృతం',
    'overcast clouds': 'దట్టమైన మేఘాలు',
    'partly cloudy': 'పాక్షిక మేఘావృతం',
    clouds: 'మేఘావృతం',
    'foggy / misty': 'పొగమంచు',
    mist: 'పొగమంచు',
    haze: 'మసకబారిన వాతావరణం',
    fog: 'దట్టమైన పొగమంచు',
    'light rain': 'తేలికపాటి వర్షం',
    'moderate rain': 'మోస్తరు వర్షం',
    'heavy intensity rain': 'భారీ వర్షం',
    'very heavy rain': 'అతి భారీ వర్షం',
    rain: 'వర్షం',
    drizzle: 'చినుకులు',
    showers: 'జల్లులు',
    'heavy rain showers': 'భారీ వర్షపు జల్లులు',
    thunderstorm: 'ఉరుములతో కూడిన వర్షం',
  };
  if (map[low]) return map[low];
  if (low.includes('thunder')) return 'ఉరుములతో కూడిన వర్షం';
  if (low.includes('rain') || low.includes('drizzle') || low.includes('shower')) return 'వర్షం';
  if (low.includes('cloud')) return 'మేఘావృతం';
  if (low.includes('mist') || low.includes('fog') || low.includes('haze')) return 'పొగమంచు';
  if (low.includes('clear')) return 'నిర్మల ఆకాశం';
  return cond;
}

export function WeatherPage({
  defaultState = 'Andhra Pradesh',
  defaultDistrict = '',
  defaultLocality = '',
  ponds = [],
  onPondsChange,
}: WeatherPageProps) {
  const { language, t } = useLanguage();
  const isTe = language === 'te';

  const [selectedPondId, setSelectedPondId] = useState<string>('');
  const [savingPondLoc, setSavingPondLoc] = useState(false);
  const [pondLocSavedMsg, setPondLocSavedMsg] = useState<string | null>(null);

  const [loc, setLoc] = useState<LocationValue>({
    state: defaultState,
    district: defaultDistrict,
    locality: defaultLocality,
    lat: null,
    lng: null,
  });
  const [showLocPicker, setShowLocPicker] = useState(false);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectPond = (pondId: string) => {
    setSelectedPondId(pondId);
    setPondLocSavedMsg(null);
    if (!pondId) {
      setLoc({
        state: defaultState,
        district: defaultDistrict,
        locality: defaultLocality,
        lat: null,
        lng: null,
      });
      return;
    }
    const found = ponds.find((p) => p.id === pondId);
    if (found) {
      setLoc({
        state: found.state || '',
        district: found.district || '',
        locality: found.locality || '',
        lat: found.lat ?? null,
        lng: found.lng ?? null,
      });
    }
  };

  const handleSaveLocationToPond = async () => {
    if (!selectedPondId) return;
    setSavingPondLoc(true);
    setPondLocSavedMsg(null);
    try {
      const resp = await apiRequest<{ pond: Pond }>(`/api/ponds/${encodeURIComponent(selectedPondId)}`, {
        method: 'PUT',
        body: JSON.stringify({
          state: loc.state || '',
          district: loc.district || '',
          locality: loc.locality || '',
          lat: loc.lat ?? null,
          lng: loc.lng ?? null,
        }),
      });
      if (onPondsChange && resp.pond) {
        onPondsChange(ponds.map((p) => (p.id === resp.pond.id ? resp.pond : p)));
      }
      setPondLocSavedMsg(
        isTe
          ? 'ఈ చెరువు వాతావరణ స్థానం సేవ్ చేయబడింది.'
          : 'Saved this location to the selected pond.'
      );
    } catch {
      setPondLocSavedMsg(
        isTe ? 'చెరువు స్థానం సేవ్ చేయలేకపోయాము.' : 'Could not save pond location.'
      );
    } finally {
      setSavingPondLoc(false);
    }
  };

  const resolvedCoords = useMemo(() => {
    if (loc.lat !== null && loc.lat !== undefined && loc.lng !== null && loc.lng !== undefined) {
      return {
        lat: loc.lat,
        lng: loc.lng,
        precision: 'coordinates' as const,
        label: [loc.locality, loc.district].filter(Boolean).join(', ') || (isTe ? 'ఎంచుకున్న కోఆర్డినేట్లు' : 'Selected Coordinates'),
      };
    }
    if (loc.district) {
      const dist = AP_DISTRICTS.find(
        (d) =>
          d.nameEn.toLowerCase() === loc.district.toLowerCase() ||
          d.nameTe === loc.district
      );
      if (dist) {
        return {
          lat: dist.lat,
          lng: dist.lng,
          precision: 'district' as const,
          label: isTe
            ? dist.nameTe
            : dist.nameEn,
        };
      }
    }
    return null;
  }, [loc, isTe]);

  const fetchWeather = useCallback(async () => {
    if (!resolvedCoords) {
      setWeather(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        lat: String(resolvedCoords.lat),
        lng: String(resolvedCoords.lng),
        location: resolvedCoords.label,
      });
      const data = await apiRequest<WeatherResponse>(`/api/weather?${qs.toString()}`);
      setWeather(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isTe
          ? 'లైవ్ వాతావరణ సమాచారం పొందలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి.'
          : 'Unable to load live weather data right now. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, [resolvedCoords, isTe]);

  useEffect(() => {
    void fetchWeather();
  }, [fetchWeather]);

  const renderConditionIcon = (cond: string, className = 'w-7 h-7') => {
    const low = cond.toLowerCase();
    if (low.includes('rain') || low.includes('shower') || low.includes('thunder')) {
      return <CloudRain className={`${className} text-[#0E3A63]`} />;
    }
    if (low.includes('cloud') || low.includes('fog')) {
      return <Cloud className={`${className} text-[#4A5A6A]`} />;
    }
    return <Sun className={`${className} text-[#E86C2C]`} />;
  };

  const current = weather?.current;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('weatherTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('weatherSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void fetchWeather()}
            disabled={loading || !resolvedCoords}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded border border-[#D8E0E8] text-[#14212E] bg-white hover:bg-[#F2F5F8] font-semibold text-sm whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{isTe ? 'నవీకరించండి' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLocPicker((v) => !v)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold text-sm whitespace-nowrap"
          >
            <MapPin className="w-4 h-4" />
            <span>{t('weatherConfirmLocBtn')}</span>
          </button>
        </div>
      </div>

      {/* Individual Pond Location Switcher */}
      {ponds.length > 0 && (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0E3A63]">
              {isTe ? 'చెరువు ప్రకారం వాతావరణం చూడండి' : 'Check Weather by Pond'}
            </p>
            <p className="text-xs text-[#4A5A6A]">
              {isTe
                ? 'ప్రతి చెరువుకు వేర్వేరు గ్రామం / జిల్లా / GPS స్థానాన్ని సేవ్ చేయవచ్చు.'
                : 'Inspect and save a separate district or GPS location for each pond.'}
            </p>
          </div>
          <select
            value={selectedPondId}
            onChange={(e) => handleSelectPond(e.target.value)}
            className="min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-sm font-semibold text-[#14212E]"
          >
            <option value="">
              {isTe ? 'ప్రొఫైల్ / కస్టమ్ స్థానం' : 'Profile / Custom Location'}
            </option>
            {ponds.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.species === 'shrimp' ? (isTe ? 'రొయ్యలు' : 'Shrimp') : (isTe ? 'చేపలు' : 'Fish')})
                {p.district ? ` — ${p.district}` : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Honest Live Source Banner */}
      <div className="p-3.5 rounded-md bg-[#EDF6F1] border border-[#B8DEC9] text-[#145339] text-sm flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          {weather?.sourceLabel ? (
            <>
              {isTe
                ? resolvedCoords?.precision === 'district'
                  ? 'జిల్లా స్థాయి సుమారు వాతావరణ సూచన · డేటా మూలం: '
                  : 'ఎంచుకున్న కోఆర్డినేట్ల వాతావరణ సూచన · డేటా మూలం: '
                : resolvedCoords?.precision === 'district'
                ? 'Approximate district-level forecast · Source: '
                : 'Forecast for selected coordinates · Source: '}
              <TranslatedText text={weather.sourceLabel} />
            </>
          ) : isTe ? (
            'వాతావరణ సూచన లోడ్ అవుతోంది...'
          ) : (
            'Fetching weather forecast...'
          )}
        </span>
        {resolvedCoords && (
          <span className="text-xs tabular-nums">
            {resolvedCoords.lat.toFixed(3)}, {resolvedCoords.lng.toFixed(3)}
          </span>
        )}
      </div>

      {showLocPicker && (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
          <p className="text-sm text-[#14212E] font-medium">{t('weatherLocPrompt')}</p>
          <LocationSelector
            value={loc}
            onChange={setLoc}
            showUseMyLocation
            allowAllDistricts
            compact
          />
          {selectedPondId && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E6ECF2]">
              <button
                type="button"
                disabled={savingPondLoc}
                onClick={() => void handleSaveLocationToPond()}
                className="min-h-[40px] px-4 rounded bg-[#1B6B4A] hover:bg-[#145339] text-white font-semibold text-sm disabled:opacity-60"
              >
                {savingPondLoc
                  ? isTe
                    ? 'సేవ్ అవుతోంది...'
                    : 'Saving...'
                  : isTe
                  ? 'ఈ చెరువుకు ఈ స్థానం సేవ్ చేయండి'
                  : 'Save Location to Selected Pond'}
              </button>
              {pondLocSavedMsg && (
                <span className="text-xs font-medium text-[#145339]">{pondLocSavedMsg}</span>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-md bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !weather && (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center text-[#4A5A6A]">
          {isTe ? 'లైవ్ వాతావరణ వివరాలు లోడ్ అవుతున్నాయి...' : 'Loading live weather forecast...'}
        </div>
      )}

      {!loading && !weather && !error && !resolvedCoords && (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-3">
          <p className="text-[#4A5A6A]">
            {isTe
              ? 'వాతావరణం చూడటానికి చెరువు స్థానాన్ని ఎంచుకోండి లేదా జిల్లా / GPS వివరాలు నమోదు చేయండి.'
              : 'Choose a pond location or enter a district/GPS location to view its weather.'}
          </p>
          <button
            type="button"
            onClick={() => setShowLocPicker(true)}
            className="min-h-[42px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm"
          >
            {t('weatherConfirmLocBtn')}
          </button>
        </div>
      )}

      {weather && current && (
        <>
          {/* Current Weather Hero Card */}
          <section className="bg-white border border-[#D8E0E8] rounded-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6ECF2] pb-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-md bg-[#EEF4FA] flex items-center justify-center shrink-0">
                  <CloudSun className="w-8 h-8 text-[#E86C2C]" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#4A5A6A]"><TranslatedText text={weather.location} /></p>
                  <p className="text-3xl font-bold text-[#0E3A63] tabular-nums">
                    {Math.round(current.tempC)}°C
                  </p>
                  <p className="text-sm text-[#14212E]">
                    <TranslatedText text={translateCondition(current.condition, isTe)} />
                  </p>
                </div>
              </div>
              <div className="text-right text-xs text-[#4A5A6A] space-y-1 tabular-nums">
                <p>
                  {t('weatherUpdatedLabel')}:{' '}
                  {new Date(weather.updatedAt).toLocaleString(isTe ? 'te-IN' : 'en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                <p><TranslatedText text={weather.sourceLabel} /></p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3.5">
                <p className="text-xs text-[#4A5A6A]">{t('weatherFeelsLike')}</p>
                <p className="text-xl font-bold text-[#0E3A63] tabular-nums mt-0.5">
                  {Math.round(current.feelsLikeC)}°C
                </p>
                <p className="text-xs text-[#4A5A6A] mt-0.5 tabular-nums">
                  {t('weatherHumidity')}: {current.humidityPct}%
                </p>
              </div>

              <div className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3.5">
                <p className="text-xs text-[#4A5A6A] inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5" /> {t('weatherRain')}
                </p>
                <p className="text-xl font-bold text-[#0E3A63] tabular-nums mt-0.5">
                  {current.rainfallMm} mm
                </p>
                <p className="text-xs text-[#4A5A6A] mt-0.5 tabular-nums">
                  {t('weatherCloud')}: {current.cloudCoverPct}%
                </p>
              </div>

              <div className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3.5">
                <p className="text-xs text-[#4A5A6A] inline-flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5" /> {t('weatherWind')}
                </p>
                <p className="text-xl font-bold text-[#0E3A63] tabular-nums mt-0.5">
                  {current.windKmph} km/h
                </p>
                <p className="text-xs text-[#4A5A6A] mt-0.5 inline-flex items-center gap-1 tabular-nums">
                  <Compass className="w-3 h-3" /> {formatWindDir(current.windDeg, isTe)} ({current.windDeg}°)
                  {current.windGustKmph !== undefined ? ` · ${isTe ? 'గాలుల వేగం' : 'gusts'} ${current.windGustKmph}` : ''}
                </p>
              </div>

              <div className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3.5">
                <p className="text-xs text-[#4A5A6A] inline-flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5" /> {isTe ? 'వాయు పీడనం' : 'Pressure'}
                </p>
                <p className="text-xl font-bold text-[#0E3A63] tabular-nums mt-0.5">
                  {current.pressureHpa !== undefined ? `${current.pressureHpa} hPa` : '—'}
                </p>
                <p className="text-xs text-[#4A5A6A] mt-0.5 flex flex-wrap items-center gap-x-2 tabular-nums">
                  <span className="inline-flex items-center gap-0.5">
                    <Sunrise className="w-3 h-3 text-[#E86C2C]" /> {formatClock(current.sunrise)}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <Sunset className="w-3 h-3 text-[#0E3A63]" /> {formatClock(current.sunset)}
                  </span>
                </p>
              </div>
            </div>
          </section>

          {/* Weather Alerts & Pond Risks */}
          {weather.alerts.length > 0 ? (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[#0E3A63]">{t('weatherAlertsTitle')}</h2>
              <div className="space-y-2.5">
                {weather.alerts.map((alert, idx) => (
                  <div
                    key={idx}
                    className={`rounded-md p-4 flex items-start gap-3 border ${
                      alert.level === 'warning'
                        ? 'bg-[#FEF2F2] border-[#F5C2C2] text-[#7F1D1D]'
                        : alert.level === 'caution'
                        ? 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
                        : 'bg-[#EEF4FA] border-[#C6D8EC] text-[#0E3A63]'
                    }`}
                  >
                    {alert.level === 'info' ? (
                      <Info className="w-5 h-5 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold text-sm sm:text-base">
                        {isTe ? alert.titleTe : alert.titleEn}
                      </p>
                      <p className="text-sm mt-0.5">
                        {isTe ? alert.detailTe : alert.detailEn}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {weather.pondRisks.length > 0 && (
                <div className="bg-white border border-[#D8E0E8] rounded-md p-4 sm:p-5 space-y-2.5">
                  <h3 className="text-base font-bold text-[#14212E]">
                    {isTe ? 'చెరువుపై ప్రభావం & జాగ్రత్తలు' : 'Pond Risks & Suggested Checks'}
                  </h3>
                  <ul className="space-y-2 text-sm text-[#14212E]">
                    {weather.pondRisks.map((item, idx) => (
                      <li key={idx} className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3">
                        <p className="font-semibold text-[#0E3A63]">
                          {isTe ? item.riskTe : item.riskEn}
                        </p>
                        <p className="text-[#4A5A6A] mt-0.5">
                          {isTe ? item.actionTe : item.actionEn}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : (
            <section className="bg-[#EDF6F1] border border-[#B8DEC9] rounded-md p-4 text-sm text-[#145339] font-medium">
              {isTe
                ? 'ప్రస్తుతం తీవ్ర వాతావరణ హెచ్చరికలు లేవు. సాధారణ మేత మరియు ఉదయం DO తనిఖీలను కొనసాగించండి.'
                : 'No severe pond weather alerts right now. Continue routine morning DO checks and normal feeding observation.'}
            </section>
          )}

          {/* Next 12 Hours Strip */}
          {weather.hourly && weather.hourly.length > 0 && (
            <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
              <h2 className="text-lg font-bold text-[#14212E] inline-flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#0E3A63]" />
                <span>{isTe ? 'రాబోయే 12 గంటల సూచన' : 'Next 12 Hours Forecast'}</span>
              </h2>
              <div className="overflow-x-auto pb-1">
                <div className="grid grid-flow-col auto-cols-[minmax(92px,1fr)] gap-2.5">
                  {weather.hourly.map((h) => (
                    <div
                      key={h.time}
                      className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-2.5 text-center space-y-1 tabular-nums"
                    >
                      <p className="text-xs font-semibold text-[#4A5A6A]">{formatClock(h.time)}</p>
                      <p className="text-base font-bold text-[#0E3A63]">{Math.round(h.tempC)}°C</p>
                      <p className="text-[11px] text-[#0E3A63]">{h.rainChancePct}% {isTe ? 'వర్షం' : 'rain'}</p>
                      <p className="text-[11px] text-[#4A5A6A]">{h.windKmph} km/h</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Multi-Day Forecast */}
          <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-4">
            <h2 className="text-xl font-bold text-[#14212E]">
              {isTe
                ? `${weather.forecast.length} రోజుల వాతావరణ సూచన`
                : `${weather.forecast.length}-Day Weather Forecast`}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              {weather.forecast.map((d) => (
                <div
                  key={d.date}
                  className="bg-[#F7F9FB] border border-[#E6ECF2] rounded-md p-3.5 text-center space-y-1.5"
                >
                  <p className="font-bold text-xs text-[#0E3A63]">
                    {formatDayLabel(d.date, language)}
                  </p>
                  <div className="flex justify-center py-0.5">
                    {renderConditionIcon(d.condition, 'w-7 h-7')}
                  </div>
                  <p className="text-xs text-[#4A5A6A]">
                    <TranslatedText text={translateCondition(d.condition, isTe)} />
                  </p>
                  <p className="text-sm font-bold text-[#14212E] tabular-nums">
                    {Math.round(d.tempMax)}° / {Math.round(d.tempMin)}°C
                  </p>
                  <p className="text-[11px] text-[#4A5A6A] tabular-nums">
                    {t('weatherRainChance')}: {d.rainChancePct}% ({d.rainfallMm} mm)
                  </p>
                  <p className="text-[11px] text-[#4A5A6A] tabular-nums">
                    {d.windKmph} km/h · {formatWindDir(d.windDeg, isTe)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
