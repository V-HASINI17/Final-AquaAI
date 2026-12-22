import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import { VoiceRecorderPanel } from './VoiceRecorderPanel';
import { TranslatedText } from './TranslatedText';
import { needsDynamicTranslation, translateTextNow } from '../hooks/useDynamicTranslate';
import type { DailyLog, FeedingResponse, Language, Pond, WaterAppearance } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface DailyRecordsPageProps {
  ponds: Pond[];
  dailyLogs: DailyLog[];
  selectedPondId: string;
  onSelectPond: (id: string) => void;
  onLogsChange: (logs: DailyLog[]) => void;
  onNavigate: (page: PageId) => void;
}

const DRAFT_KEY = 'aquafarm_daily_draft_v1';

interface VoiceDailyDraft {
  feedQuantityKg: number | null;
  feedingFrequency: number | null;
  feedingResponse: FeedingResponse | null;
  mortalityCount: number | null;
  waterAppearance: WaterAppearance | null;
  avgBodyWeightGrams: number | null;
  aeratorHours: number | null;
  waterExchangePct: number | null;
  observations: string;
  uncertainFields: string[];
}

export function DailyRecordsPage({
  ponds,
  dailyLogs,
  selectedPondId,
  onSelectPond,
  onLogsChange,
  onNavigate,
}: DailyRecordsPageProps) {
  const { language, t } = useLanguage();
  const activePond = ponds.find((p) => p.id === selectedPondId) || ponds[0] || null;

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [feedQuantityKg, setFeedQuantityKg] = useState('');
  const [feedingFrequency, setFeedingFrequency] = useState('4');
  const [feedingResponse, setFeedingResponse] = useState<FeedingResponse>('good');
  const [mortalityCount, setMortalityCount] = useState('0');
  const [waterAppearance, setWaterAppearance] = useState<WaterAppearance>('light_green');
  const [avgBodyWeightGrams, setAvgBodyWeightGrams] = useState('');
  const [aeratorHours, setAeratorHours] = useState('12');
  const [waterExchangePct, setWaterExchangePct] = useState('0');
  const [observations, setObservations] = useState('');
  const [entryMethod, setEntryMethod] = useState<'manual' | 'voice_confirmed'>('manual');

  // Voice helper state (never silently overwrites manual inputs)
  const [parsingVoice, setParsingVoice] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [pendingVoiceDraft, setPendingVoiceDraft] = useState<VoiceDailyDraft | null>(null);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'warn' | 'error'; text: string } | null>(null);
  const prevLangRef = useRef<Language>(language);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.feedQuantityKg !== undefined) setFeedQuantityKg(draft.feedQuantityKg);
        if (draft.feedingFrequency !== undefined) setFeedingFrequency(draft.feedingFrequency);
        if (draft.mortalityCount !== undefined) setMortalityCount(draft.mortalityCount);
        if (draft.observations !== undefined) setObservations(draft.observations);
      }
    } catch {
      // ignore
    }
  }, []);

  // Auto-translate observations draft when switching EN <-> TE while keeping numbers intact
  useEffect(() => {
    const prevLang = prevLangRef.current;
    prevLangRef.current = language;
    if (prevLang === language || !observations.trim() || !needsDynamicTranslation(observations, language)) return;
    const original = observations.trim();
    let cancelled = false;
    void translateTextNow(original, language).then((translated) => {
      if (!cancelled && translated && translated !== original) {
        setObservations((curr) => (curr.trim() === original ? translated : curr));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [language]);

  const fieldLabelForKey = (key: string): string => {
    const map: Record<string, string> = {
      feedQuantityKg: t('dailyFeedQty'),
      feedingFrequency: t('dailyFeedFreq'),
      feedingResponse: t('dailyFeedResp'),
      mortalityCount: t('dailyMortality'),
      waterAppearance: t('dailyWaterApp'),
      avgBodyWeightGrams: t('dailyAvgWeight'),
      aeratorHours: t('dailyAeratorHrs'),
      waterExchangePct: t('dailyWaterExch'),
      observations: t('dailyObservations'),
    };
    return map[key] || key;
  };

  const parseVoiceTranscript = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean || !activePond || parsingVoice) return;
    setParsingVoice(true);
    setVoiceNote(null);
    setPendingVoiceDraft(null);
    try {
      const res = await apiRequest<{ suggested: VoiceDailyDraft }>('/api/voice/parse-daily-log', {
        method: 'POST',
        body: JSON.stringify({
          transcript: clean,
          language,
          pondSpecies: activePond.species,
        }),
      });
      setPendingVoiceDraft(res.suggested);
      setVoiceNote(
        language === 'te'
          ? 'గుర్తించిన విలువలను క్రింద పరిశీలించి "ఫారమ్‌లో నింపండి" నొక్కండి. మీ ప్రస్తుత విలువలు అప్పుడు మాత్రమే మారుతాయి.'
          : 'Review the extracted values below and click Apply to fill the form. Your current inputs are unchanged until you confirm.'
      );
    } catch (err) {
      setVoiceNote(err instanceof ApiError ? err.message : t('networkError'));
    } finally {
      setParsingVoice(false);
    }
  };

  const applyPendingVoiceDraft = (overwriteExisting: boolean) => {
    if (!pendingVoiceDraft) return;
    const s = pendingVoiceDraft;
    if (s.feedQuantityKg !== null && (overwriteExisting || !feedQuantityKg.trim())) {
      setFeedQuantityKg(String(s.feedQuantityKg));
    }
    if (s.feedingFrequency !== null && (overwriteExisting || feedingFrequency === '4')) {
      setFeedingFrequency(String(s.feedingFrequency));
    }
    if (s.feedingResponse !== null && (overwriteExisting || feedingResponse === 'good')) {
      setFeedingResponse(s.feedingResponse);
    }
    if (s.mortalityCount !== null && (overwriteExisting || mortalityCount === '0')) {
      setMortalityCount(String(s.mortalityCount));
    }
    if (s.waterAppearance !== null && (overwriteExisting || waterAppearance === 'light_green')) {
      setWaterAppearance(s.waterAppearance);
    }
    if (s.avgBodyWeightGrams !== null && (overwriteExisting || !avgBodyWeightGrams.trim())) {
      setAvgBodyWeightGrams(String(s.avgBodyWeightGrams));
    }
    if (s.aeratorHours !== null && (overwriteExisting || aeratorHours === '12')) {
      setAeratorHours(String(s.aeratorHours));
    }
    if (s.waterExchangePct !== null && (overwriteExisting || waterExchangePct === '0')) {
      setWaterExchangePct(String(s.waterExchangePct));
    }
    if (s.observations && (overwriteExisting || !observations.trim())) {
      setObservations(s.observations);
    }
    setEntryMethod('voice_confirmed');
    setPendingVoiceDraft(null);
    setVoiceNote(t('dailyVoiceReviewNote'));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePond) return;
    setSaving(true);
    setStatusMsg(null);

    const payload = {
      pondId: activePond.id,
      date,
      feedQuantityKg: Number(feedQuantityKg || 0),
      feedingFrequency: Number(feedingFrequency || 0),
      feedingResponse,
      mortalityCount: Number(mortalityCount || 0),
      waterAppearance,
      avgBodyWeightGrams: avgBodyWeightGrams.trim() === '' ? null : Number(avgBodyWeightGrams),
      aeratorHours: Number(aeratorHours || 0),
      waterExchangePct: Number(waterExchangePct || 0),
      observations,
      entryMethod,
    };

    try {
      const res = await apiRequest<{ log: DailyLog }>('/api/daily-logs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onLogsChange([res.log, ...dailyLogs]);
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setFeedQuantityKg('');
      setObservations('');
      setPendingVoiceDraft(null);
      setVoiceNote(null);
      setEntryMethod('manual');
      setStatusMsg({ type: 'success', text: t('dailySavedMsg') });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
        try {
          window.localStorage.setItem(
            DRAFT_KEY,
            JSON.stringify({ feedQuantityKg, feedingFrequency, mortalityCount, observations })
          );
        } catch {
          // ignore
        }
        setStatusMsg({ type: 'warn', text: t('offlineDraftSaved') });
      } else {
        setStatusMsg({
          type: 'error',
          text: err instanceof ApiError ? err.message : t('networkError'),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  if (ponds.length === 0) {
    return (
      <div className="max-w-3xl bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#0E3A63]">{t('dailyTitle')}</h1>
        <p className="text-base text-[#4A5A6A]">{t('dashNoPonds')}</p>
        <button
          type="button"
          onClick={() => onNavigate('ponds')}
          className="min-h-[46px] px-6 rounded bg-[#0E3A63] text-white font-semibold"
        >
          {t('dashAddFirstPond')}
        </button>
      </div>
    );
  }

  const pondLogs = activePond ? dailyLogs.filter((l) => l.pondId === activePond.id) : [];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('dailyTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('dailySubtitle')}</p>
      </div>

      {/* Unified Voice Entry Helper */}
      <section className="space-y-3">
        <VoiceRecorderPanel
          language={language}
          title={t('dailyVoiceTitle')}
          description={t('dailyVoiceDesc')}
          placeholder={t('dailyVoicePlaceholder')}
          applyLabel={t('dailyParseVoice')}
          applying={parsingVoice}
          onApply={parseVoiceTranscript}
        />

        {pendingVoiceDraft && (
          <div className="rounded-md border border-[#1B5E20] bg-[#F2FBF4] p-4 space-y-3 text-sm">
            <h3 className="font-bold text-[#1B5E20]">
              {language === 'te'
                ? 'గుర్తించిన వివరాలను పరిశీలించండి (ఇంకా ఫారమ్‌లో నింపలేదు)'
                : 'Review extracted details (not yet applied to form)'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs sm:text-sm text-[#14212E]">
              {pendingVoiceDraft.feedQuantityKg !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyFeedQty')}: </span><strong>{pendingVoiceDraft.feedQuantityKg} kg</strong></div>
              )}
              {pendingVoiceDraft.feedingFrequency !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyFeedFreq')}: </span><strong>{pendingVoiceDraft.feedingFrequency}</strong></div>
              )}
              {pendingVoiceDraft.feedingResponse !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyFeedResp')}: </span><strong>{t(`resp_${pendingVoiceDraft.feedingResponse}`)}</strong></div>
              )}
              {pendingVoiceDraft.mortalityCount !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyMortality')}: </span><strong>{pendingVoiceDraft.mortalityCount}</strong></div>
              )}
              {pendingVoiceDraft.avgBodyWeightGrams !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyAvgWeight')}: </span><strong>{pendingVoiceDraft.avgBodyWeightGrams} g</strong></div>
              )}
              {pendingVoiceDraft.aeratorHours !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyAeratorHrs')}: </span><strong>{pendingVoiceDraft.aeratorHours} hrs</strong></div>
              )}
              {pendingVoiceDraft.waterExchangePct !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyWaterExch')}: </span><strong>{pendingVoiceDraft.waterExchangePct}%</strong></div>
              )}
              {pendingVoiceDraft.waterAppearance !== null && (
                <div><span className="text-[#4A5A6A]">{t('dailyWaterApp')}: </span><strong>{t(`app_${pendingVoiceDraft.waterAppearance}`)}</strong></div>
              )}
            </div>
            {pendingVoiceDraft.observations && (
              <p className="text-xs sm:text-sm text-[#14212E]">
                <span className="text-[#4A5A6A]">{t('dailyObservations')}: </span>
                <TranslatedText text={pendingVoiceDraft.observations} />
              </p>
            )}
            {pendingVoiceDraft.uncertainFields?.length > 0 && (
              <p className="text-xs text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-2">
                {language === 'te' ? 'సరిచూసుకోవాల్సిన అంశాలు: ' : 'Please double-check: '}
                {pendingVoiceDraft.uncertainFields.map((k) => fieldLabelForKey(k)).join(', ')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPendingVoiceDraft(false)}
                className="min-h-[42px] px-4 rounded-md bg-[#1B5E20] text-white text-sm font-semibold hover:bg-[#144718]"
              >
                {language === 'te' ? 'ఖాళీ ఫీల్డ్‌లలో మాత్రమే నింపండి' : 'Fill Empty Fields Only'}
              </button>
              <button
                type="button"
                onClick={() => applyPendingVoiceDraft(true)}
                className="min-h-[42px] px-4 rounded-md border border-[#0E3A63] bg-white text-[#0E3A63] text-sm font-semibold hover:bg-[#EEF4FA]"
              >
                {language === 'te' ? 'అన్ని గుర్తించిన విలువలతో భర్తీ చేయండి' : 'Apply All Extracted Values'}
              </button>
              <button
                type="button"
                onClick={() => setPendingVoiceDraft(null)}
                className="min-h-[42px] px-3.5 rounded-md border border-[#B9C6D3] bg-white text-[#4A5A6A] text-sm font-medium hover:bg-[#F1F5F9]"
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        )}

        {voiceNote && (
          <p className="text-sm font-medium text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-3">
            <TranslatedText text={voiceNote} />
          </p>
        )}
      </section>

      {statusMsg && (
        <div
          role={statusMsg.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded border flex items-center gap-2.5 ${
            statusMsg.type === 'success'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : statusMsg.type === 'warn'
              ? 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
              : 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* 9-Field Manual / Confirmed Form */}
      <form onSubmit={handleSave} className="bg-white border border-[#D8E0E8] rounded-md p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="daily-pond" className="block text-sm font-semibold mb-1.5">{t('selectPond')}</label>
            <select
              id="daily-pond"
              value={activePond?.id || ''}
              onChange={(e) => onSelectPond(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              {ponds.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.species === 'shrimp' ? t('shrimp') : t('fish')})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="daily-date" className="block text-sm font-semibold mb-1.5">{t('dailyDate')}</label>
            <input
              id="daily-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-[#E6ECF2]">
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyFeedQty')}</label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={feedQuantityKg}
              onChange={(e) => setFeedQuantityKg(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyFeedFreq')}</label>
            <input
              type="number"
              min="0"
              max="24"
              required
              value={feedingFrequency}
              onChange={(e) => setFeedingFrequency(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyFeedResp')}</label>
            <select
              value={feedingResponse}
              onChange={(e) => setFeedingResponse(e.target.value as FeedingResponse)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="good">{t('resp_good')}</option>
              <option value="moderate">{t('resp_moderate')}</option>
              <option value="poor">{t('resp_poor')}</option>
              <option value="none">{t('resp_none')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyMortality')}</label>
            <input
              type="number"
              min="0"
              required
              value={mortalityCount}
              onChange={(e) => setMortalityCount(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyWaterApp')}</label>
            <select
              value={waterAppearance}
              onChange={(e) => setWaterAppearance(e.target.value as WaterAppearance)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="clear">{t('app_clear')}</option>
              <option value="light_green">{t('app_light_green')}</option>
              <option value="dark_green">{t('app_dark_green')}</option>
              <option value="brownish">{t('app_brownish')}</option>
              <option value="cloudy">{t('app_cloudy')}</option>
              <option value="foamy">{t('app_foamy')}</option>
              <option value="foul_smell">{t('app_foul_smell')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyAvgWeight')}</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={avgBodyWeightGrams}
              onChange={(e) => setAvgBodyWeightGrams(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyAeratorHrs')}</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="24"
              required
              value={aeratorHours}
              onChange={(e) => setAeratorHours(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyWaterExch')}</label>
            <input
              type="number"
              min="0"
              max="100"
              required
              value={waterExchangePct}
              onChange={(e) => setWaterExchangePct(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1.5">{t('dailyObservations')}</label>
          <textarea
            rows={3}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            className="w-full p-3 rounded border border-[#B9C6D3] text-base"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[48px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
        >
          {saving ? t('loading') : t('dailySaveBtn')}
        </button>
      </form>

      {/* Recent Logs */}
      <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
        <h2 className="text-lg font-bold text-[#14212E]">{t('dailyHistoryTitle')}</h2>
        {pondLogs.length === 0 ? (
          <p className="text-base text-[#4A5A6A]">{t('dashNoLogs')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm sm:text-base">
              <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyDate')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('kg')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyFeedResp')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyMortality')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('hours')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyObservations')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {pondLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{l.date}</td>
                    <td className="py-2.5 px-3 tabular-nums">{l.feedQuantityKg}</td>
                    <td className="py-2.5 px-3">{t(`resp_${l.feedingResponse}`)}</td>
                    <td className="py-2.5 px-3 tabular-nums">{l.mortalityCount}</td>
                    <td className="py-2.5 px-3 tabular-nums">{l.aeratorHours}</td>
                    <td className="py-2.5 px-3 text-sm text-[#4A5A6A]">
                      {l.observations ? <TranslatedText text={l.observations} /> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
