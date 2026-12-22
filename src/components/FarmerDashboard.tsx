import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CloudSun,
  FileText,
  MessageSquare,
  TrendingUp,
  Users,
  Waves,
  ClipboardList,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { apiRequest } from '../api/client';
import { AP_DISTRICTS } from '../../shared/locations';
import { TranslatedText } from './TranslatedText';
import type { AnalysisResult, Pond, User, WeatherResponse } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface FarmerDashboardProps {
  user: User;
  ponds: Pond[];
  analyses: AnalysisResult[];
  selectedPondId: string;
  onSelectPond: (pondId: string) => void;
  onNavigate: (page: PageId) => void;
}

const SHORTCUTS = [
  { id: 'ponds', label: 'navPonds', desc: 'svcDesc_ponds', when: 'svcWhen_ponds', how: 'svcHow_ponds', icon: Waves },
  { id: 'reports', label: 'navReports', desc: 'svcDesc_reports', when: 'svcWhen_reports', how: 'svcHow_reports', icon: FileText },
  { id: 'assistant', label: 'navAssistant', desc: 'svcDesc_assistant', when: 'svcWhen_assistant', how: 'svcHow_assistant', icon: MessageSquare },
  { id: 'weather', label: 'navWeather', desc: 'svcDesc_weather', when: 'svcWhen_weather', how: 'svcHow_weather', icon: CloudSun },
  { id: 'markets', label: 'navMarkets', desc: 'svcDesc_markets', when: 'svcWhen_markets', how: 'svcHow_markets', icon: TrendingUp },
  { id: 'daily', label: 'navDaily', desc: 'svcDesc_daily', when: 'svcWhen_daily', how: 'svcHow_daily', icon: ClipboardList },
  { id: 'experts', label: 'navExperts', desc: 'svcDesc_experts', when: 'svcWhen_experts', how: 'svcHow_experts', icon: Users },
] as const;

export function FarmerDashboard({
  user,
  ponds,
  analyses,
  selectedPondId,
  onSelectPond,
  onNavigate,
}: FarmerDashboardProps) {
  const { language, t } = useLanguage();
  const activePond = ponds.find((pond) => pond.id === selectedPondId) || ponds[0] || null;
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherStatus, setWeatherStatus] = useState<'loading' | 'ready' | 'unavailable' | 'no-location'>('no-location');
  const latestAnalysis =
    analyses.find((analysis) => analysis.pondId === activePond?.id) || analyses[0] || null;
  const attentionCount = ponds.reduce((count, pond) => {
    const latest = analyses.find((analysis) => analysis.pondId === pond.id);
    return count + (latest && ['critical', 'caution'].includes(latest.overallStatus) ? 1 : 0);
  }, 0);

  useEffect(() => {
    let cancelled = false;
    if (!activePond) {
      setWeather(null);
      setWeatherStatus('no-location');
      return () => {
        cancelled = true;
      };
    }

    let lat = activePond.lat;
    let lng = activePond.lng;
    if (lat == null || lng == null) {
      const district = AP_DISTRICTS.find(
        (item) =>
          item.nameEn.toLowerCase() === (activePond.district || '').toLowerCase() ||
          item.nameTe === activePond.district
      );
      lat = district?.lat;
      lng = district?.lng;
    }
    if (lat == null || lng == null) {
      setWeather(null);
      setWeatherStatus('no-location');
      return () => {
        cancelled = true;
      };
    }

    setWeatherStatus('loading');
    const query = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      location: [activePond.locality, activePond.district].filter(Boolean).join(', '),
    });
    void apiRequest<WeatherResponse>(`/api/weather?${query.toString()}`)
      .then((result) => {
        if (cancelled) return;
        setWeather(result);
        setWeatherStatus(result.current ? 'ready' : 'unavailable');
      })
      .catch(() => {
        if (cancelled) return;
        setWeather(null);
        setWeatherStatus('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [activePond]);

  const statusLabel = (analysis?: AnalysisResult) => {
    if (!analysis) return t('dashStatusNone');
    if (analysis.overallStatus === 'critical') return t('statusCritical');
    if (analysis.overallStatus === 'caution') return t('statusCaution');
    if (analysis.overallStatus === 'normal') return t('statusNormal');
    return t('analysisOverallIncomplete');
  };

  return (
    <div className="max-w-6xl space-y-6">
      <header className="border-b border-[#D8E0E8] pb-4">
        <p className="text-sm font-medium text-[#4A5A6A]">
          {t('dashGreetingLine')}: <span className="font-semibold text-[#14212E]"><TranslatedText text={user.name} /></span>
          {user.location ? <> · <TranslatedText text={user.location} /></> : ''}
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#0E3A63]">
          {t('dashWelcomeTitle')}
        </h1>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label={t('dashOverviewTotal')}>
        <button
          type="button"
          onClick={() => onNavigate('ponds')}
          className="bg-white border border-[#D8E0E8] rounded-md p-4 text-left hover:border-[#0E3A63]"
        >
          <span className="text-sm font-semibold text-[#4A5A6A]">{t('dashMyPonds')}</span>
          <span className="mt-1 block text-3xl font-bold text-[#0E3A63] tabular-nums">
            {ponds.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (activePond) onSelectPond(activePond.id);
            onNavigate('analysis');
          }}
          className="bg-white border border-[#D8E0E8] rounded-md p-4 text-left hover:border-[#0E3A63]"
        >
          <span className="text-sm font-semibold text-[#4A5A6A]">{t('dashOverviewLatestStatus')}</span>
          <span className="mt-1 block text-lg font-bold text-[#0E3A63]">
            {statusLabel(latestAnalysis)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('analysis')}
          className="bg-white border border-[#D8E0E8] rounded-md p-4 text-left hover:border-[#0E3A63]"
        >
          <span className="text-sm font-semibold text-[#4A5A6A]">{t('dashOverviewAttention')}</span>
          <span className="mt-1 block text-3xl font-bold text-[#0E3A63] tabular-nums">
            {attentionCount}
          </span>
        </button>
      </section>

      <section className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <CloudSun className="w-5 h-5 text-[#E86C2C] mt-0.5 shrink-0" />
          <div>
            <h2 className="font-bold text-[#0E3A63]">{t('dashWeatherSummary')}</h2>
            {weatherStatus === 'ready' && weather?.current ? (
              <>
                <p className="text-sm text-[#4A5A6A]">
                  <TranslatedText text={weather.location} /> · <TranslatedText text={weather.sourceLabel} />
                </p>
                <p className="mt-1 text-sm font-semibold text-[#14212E] tabular-nums">
                  {Math.round(weather.current.tempC)}°C · {weather.current.rainfallMm} mm · {weather.current.windKmph} km/h
                </p>
              </>
            ) : (
              <p className="text-sm text-[#4A5A6A]">
                {weatherStatus === 'loading'
                  ? t('dashWeatherLoading')
                  : weatherStatus === 'no-location'
                  ? t('dashWeatherNoLocation')
                  : t('dashWeatherUnavailable')}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('weather')}
          className="min-h-[42px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] font-semibold text-sm hover:bg-[#EEF4FA]"
        >
          {t('dashOpenWeather')}
        </button>
      </section>

      {latestAnalysis && ['critical', 'caution'].includes(latestAnalysis.overallStatus) && (
        <section className="bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <Activity className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold">{t('dashAlerts')}</h2>
              <p className="text-sm"><TranslatedText text={latestAnalysis.measuredSummary} /></p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="min-h-[40px] px-4 rounded bg-white border border-current font-semibold text-sm"
          >
            {t('navAnalysis')}
          </button>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#14212E]">{t('dashMyPonds')}</h2>
            <p className="text-sm text-[#4A5A6A]">{t('dashOverviewTotal')}: {ponds.length}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigate('ponds')}
              className="min-h-[40px] px-3 rounded border border-[#D8E0E8] text-sm font-semibold"
            >
              {t('navPonds')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ponds')}
              className="min-h-[40px] px-3 rounded bg-[#0E3A63] text-white text-sm font-semibold"
            >
              {t('pondsAddBtn')}
            </button>
          </div>
        </div>
        {ponds.length === 0 ? (
          <div className="bg-white border border-[#D8E0E8] rounded-md p-5 text-sm text-[#4A5A6A]">
            {t('dashNoPonds')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ponds.map((pond) => {
              const variety = formatVariety(pond.variety, language).primary;
              const pondAnalysis = analyses.find((analysis) => analysis.pondId === pond.id);
              return (
                <button
                  key={pond.id}
                  type="button"
                  onClick={() => {
                    onSelectPond(pond.id);
                    onNavigate('ponds');
                  }}
                  className={`bg-white border rounded-md p-4 text-left hover:border-[#0E3A63] ${
                    pond.id === activePond?.id ? 'border-[#0E3A63]' : 'border-[#D8E0E8]'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0E3A63]"><TranslatedText text={pond.name} /></span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </span>
                  <span className="mt-1 block text-sm text-[#4A5A6A]">
                    {pond.species === 'shrimp' ? t('shrimp') : t('fish')}
                    {variety ? ` · ${variety}` : ''}
                    {pond.areaAcres ? ` · ${pond.areaAcres} ${t('acres')}` : ''}
                  </span>
                  <span className="mt-1 block text-xs text-[#4A5A6A]">
                    {t('dashOverviewLatestStatus')}: {statusLabel(pondAnalysis)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold text-[#14212E]">{t('dashAllFeaturesTitle')}</h2>
          <p className="text-sm text-[#4A5A6A]">{t('dashAllFeaturesSubtitle')}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {SHORTCUTS.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.id} className="bg-white border border-[#D8E0E8] rounded-md p-4">
                <div className="flex items-start gap-3">
                  <Icon className="w-5 h-5 text-[#0E3A63] mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-[#0E3A63]">{t(feature.label)}</h3>
                    <p className="mt-1 text-sm text-[#4A5A6A]">{t(feature.desc)}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <details className="text-sm text-[#4A5A6A]">
                    <summary className="cursor-pointer font-semibold text-[#0E3A63]">
                      {t('dashFeatureLearnMore')}
                    </summary>
                    <div className="mt-2 space-y-1.5 leading-relaxed">
                      <p><strong>{t('dashFeatureWhy')}:</strong> {t(feature.desc)}</p>
                      <p><strong>{t('dashFeatureWhen')}:</strong> {t(feature.when)}</p>
                      <p><strong>{t('dashFeatureHow')}:</strong> {t(feature.how)}</p>
                    </div>
                  </details>
                  <button
                    type="button"
                    onClick={() => onNavigate(feature.id)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded bg-[#0E3A63] text-white font-semibold text-sm shrink-0"
                  >
                    {t('svcOpenBtn')} <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
