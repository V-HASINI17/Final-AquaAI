import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  MapPin,
  ShieldAlert,
  Search,
  FlaskConical,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import { VoiceFormButton } from './VoiceFormButton';
import { TranslatedText } from './TranslatedText';
import { translateTextNow } from '../hooks/useDynamicTranslate';
import type { ExpertContact, ExpertRequest, Pond, SpeciesType, User } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface ExpertsPageProps {
  user?: User;
  ponds?: Pond[];
  experts: ExpertContact[];
  onNavigate: (page: PageId) => void;
}

export function ExpertsPage({ user, ponds = [], experts, onNavigate }: ExpertsPageProps) {
  const { language, t } = useLanguage();
  const isTe = language === 'te';

  const [search, setSearch] = useState('');
  const [specFilter, setSpecFilter] = useState<'all' | ExpertContact['specialization']>('all');

  // Persisted Expert Assistance Request state
  const [requests, setRequests] = useState<ExpertRequest[]>([]);
  const [loadingReqs, setLoadingReqs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [entryMethod, setEntryMethod] = useState<'manual' | 'voice_confirmed'>('manual');
  const [reqMsg, setReqMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [farmerName, setFarmerName] = useState(user?.name || '');
  const [pondId, setPondId] = useState(ponds[0]?.id || '');
  const [pondLocation, setPondLocation] = useState(
    [user?.locality, user?.district].filter(Boolean).join(', ')
  );
  const [species, setSpecies] = useState<SpeciesType>(ponds[0]?.species || 'shrimp');
  const [symptoms, setSymptoms] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [contactPhone, setContactPhone] = useState(user?.mobile || '');
  const prevLangRef = React.useRef(language);

  useEffect(() => {
    if (prevLangRef.current === language) return;
    prevLangRef.current = language;
    const sym = symptoms.trim();
    const desc = problemDescription.trim();
    if (sym) {
      void translateTextNow(sym, language).then((translated) => {
        if (translated && translated !== sym) setSymptoms(translated);
      });
    }
    if (desc) {
      void translateTextNow(desc, language).then((translated) => {
        if (translated && translated !== desc) setProblemDescription(translated);
      });
    }
  }, [language, symptoms, problemDescription]);

  useEffect(() => {
    let active = true;
    setLoadingReqs(true);
    apiRequest<{ requests: ExpertRequest[] }>('/api/expert-requests')
      .then((res) => {
        if (active && Array.isArray(res.requests)) {
          setRequests(res.requests);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingReqs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const specLabel = (spec: string) => {
    const map: Record<string, string> = {
      shrimp_health: t('expertsSpec_shrimp_health'),
      fish_health: t('expertsSpec_fish_health'),
      water_quality: t('expertsSpec_water_quality'),
      hatchery: t('expertsSpec_hatchery'),
    };
    return map[spec] || spec;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return experts.filter((e) => {
      if (specFilter !== 'all' && e.specialization !== specFilter) return false;
      if (!q) return true;
      return `${e.name} ${e.district} ${specLabel(e.specialization)}`.toLowerCase().includes(q);
    });
  }, [experts, search, specFilter, language]);

  const handleVoiceExtracted = (fields: Record<string, string | number | null>) => {
    if (typeof fields.farmerName === 'string' && fields.farmerName.trim()) {
      setFarmerName(fields.farmerName.trim());
    }
    if (typeof fields.pondLocation === 'string' && fields.pondLocation.trim()) {
      setPondLocation(fields.pondLocation.trim());
    }
    if (fields.species === 'fish' || fields.species === 'shrimp') {
      setSpecies(fields.species);
    }
    if (typeof fields.symptoms === 'string' && fields.symptoms.trim()) {
      setSymptoms(fields.symptoms.trim());
    }
    if (typeof fields.problemDescription === 'string' && fields.problemDescription.trim()) {
      setProblemDescription(fields.problemDescription.trim());
    }
    if (typeof fields.contactPhone === 'string' && fields.contactPhone.trim()) {
      setContactPhone(fields.contactPhone.trim());
    }
    setEntryMethod('voice_confirmed');
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqMsg(null);
    if (!pondLocation.trim() || problemDescription.trim().length < 5) {
      setReqMsg({
        type: 'err',
        text: isTe
          ? 'దయచేసి చెరువు ప్రదేశం మరియు సమస్య వివరణ (కనీసం 5 అక్షరాలు) నమోదు చేయండి.'
          : 'Please enter pond location and problem description (at least 5 characters).',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ request: ExpertRequest }>('/api/expert-requests', {
        method: 'POST',
        body: JSON.stringify({
          farmerName: farmerName.trim() || user?.name || '',
          pondId: pondId || undefined,
          pondLocation: pondLocation.trim(),
          species,
          symptoms: symptoms.trim(),
          problemDescription: problemDescription.trim(),
          contactPhone: contactPhone.trim() || user?.mobile || '',
          entryMethod,
        }),
      });
      setRequests((prev) => [res.request, ...prev]);
      setSymptoms('');
      setProblemDescription('');
      setEntryMethod('manual');
      setReqMsg({
        type: 'ok',
        text: isTe
          ? 'మీ నిపుణుల సహాయ అభ్యర్థన విజయవంతంగా సేవ్ చేయబడింది.'
          : 'Your expert assistance request has been saved successfully.',
      });
    } catch (err) {
      setReqMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : t('networkError'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('expertsTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('expertsSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('labs')}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm hover:bg-[#0A2B4B] whitespace-nowrap shrink-0"
        >
          <FlaskConical className="w-4 h-4" />
          <span>{t('expertsFindLabsBtn')}</span>
        </button>
      </div>

      {/* Persisted Expert Assistance Request Form */}
      <section className="bg-white border border-[#D8E0E8] rounded-md p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#E6ECF2] pb-3">
          <h2 className="text-xl font-bold text-[#0E3A63]">
            {isTe ? 'నిపుణుల సహాయ అభ్యర్థన నమోదు చేయండి' : 'Submit Expert Assistance Request'}
          </h2>
          <p className="text-sm text-[#4A5A6A] mt-0.5">
            {isTe
              ? 'మీ చెరువు సమస్యను వివరించండి. అభ్యర్థన మీ ఖాతాలో సేవ్ చేయబడుతుంది.'
              : 'Describe your pond issue for review. Requests are saved directly to your account.'}
          </p>
        </div>

        <VoiceFormButton
          formType="expert_request"
          onFieldsExtracted={handleVoiceExtracted}
          hintTe="ఉదాహరణ: 'భీమవరంలో నా రొయ్యల చెరువులో తెల్లటి మచ్చలు కనిపిస్తున్నాయి, మేత తక్కువగా తింటున్నాయి, ఫోన్ 9876543210'"
          hintEn="Example: 'My shrimp pond in Bhimavaram shows low feeding and white spots, contact 9876543210'"
        />

        {reqMsg && (
          <div
            role={reqMsg.type === 'err' ? 'alert' : 'status'}
            className={`p-3.5 rounded flex items-center gap-2 text-sm border ${
              reqMsg.type === 'ok'
                ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
                : 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
            }`}
          >
            {reqMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{reqMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmitRequest} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                {isTe ? 'రైతు పేరు' : 'Farmer Name'}
              </label>
              <input
                type="text"
                required
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                {isTe ? 'సంప్రదింపు ఫోన్ నంబర్' : 'Contact Phone'}
              </label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded border border-[#B9C6D3] text-base tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                {isTe ? 'చెరువు ప్రదేశం (గ్రామం, జిల్లా)' : 'Pond Location (Village, District)'}
              </label>
              <input
                type="text"
                required
                value={pondLocation}
                onChange={(e) => setPondLocation(e.target.value)}
                placeholder={isTe ? 'ఉదా: భీమవరం, పశ్చిమ గోదావరి' : 'e.g., Bhimavaram, West Godavari'}
                className="w-full min-h-[44px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-sm font-semibold mb-1.5">
                  {isTe ? 'రకం' : 'Species'}
                </label>
                <select
                  value={species}
                  onChange={(e) => setSpecies(e.target.value as SpeciesType)}
                  className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
                >
                  <option value="shrimp">{t('shrimp')}</option>
                  <option value="fish">{t('fish')}</option>
                </select>
              </div>
              {ponds.length > 0 && (
                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {isTe ? 'చెరువు (ఐచ్ఛికం)' : 'Pond (optional)'}
                  </label>
                  <select
                    value={pondId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPondId(id);
                      const found = ponds.find((p) => p.id === id);
                      if (found) setSpecies(found.species);
                    }}
                    className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
                  >
                    <option value="">{isTe ? 'ఎంచుకోండి' : 'Select'}</option>
                    {ponds.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">
              {isTe ? 'గమనించిన లక్షణాలు' : 'Observed Symptoms'}
            </label>
            <input
              type="text"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder={
                isTe
                  ? 'ఉదా: ఉదయం పైకి రావడం, మేత తగ్గడం, నీటి రంగు మారడం'
                  : 'e.g., surfacing at dawn, reduced feeding, water color change'
              }
              className="w-full min-h-[44px] px-3.5 rounded border border-[#B9C6D3] text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">
              {isTe ? 'సమస్య పూర్తి వివరణ' : 'Problem Description'}
            </label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              placeholder={
                isTe
                  ? 'ఎప్పటి నుండి సమస్య ఉంది, తాజా నీటి పరీక్ష విలువలు ఏమైనా ఉన్నాయా రాయండి...'
                  : 'Describe how long the issue has occurred and any recent water test readings...'
              }
              className="w-full p-3.5 rounded border border-[#B9C6D3] text-base"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold"
          >
            <Send className="w-4 h-4" />
            <span>
              {submitting
                ? t('loading')
                : isTe
                ? 'సహాయ అభ్యర్థన పంపండి'
                : 'Submit Assistance Request'}
            </span>
          </button>
        </form>

        {/* Submitted Requests History */}
        <div className="pt-4 border-t border-[#E6ECF2] space-y-3">
          <h3 className="text-base font-bold text-[#14212E] inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#0E3A63]" />
            <span>{isTe ? 'మీ గత అభ్యర్థనలు' : 'Your Submitted Requests'}</span>
          </h3>
          {loadingReqs ? (
            <p className="text-sm text-[#4A5A6A]">{t('loading')}</p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-[#4A5A6A]">
              {isTe ? 'ఇంకా ఎలాంటి సహాయ అభ్యర్థనలు నమోదు కాలేదు.' : 'No assistance requests submitted yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {requests.map((r) => (
                <div key={r.id} className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3.5 text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[#0E3A63]">
                      <TranslatedText text={r.pondLocation} /> · {r.species === 'shrimp' ? t('shrimp') : t('fish')}
                    </p>
                    <span className="px-2 py-0.5 rounded bg-[#EEF4FA] text-[#0E3A63] text-xs font-semibold">
                      {r.status === 'resolved'
                        ? isTe ? 'పరిష్కరించబడింది' : 'Resolved'
                        : r.status === 'in_review'
                        ? isTe ? 'సమీక్షలో ఉంది' : 'In Review'
                        : isTe ? 'సమర్పించబడింది' : 'Submitted'}
                    </span>
                  </div>
                  {r.symptoms && (
                    <p className="text-[#4A5A6A]">
                      <strong>{isTe ? 'లక్షణాలు:' : 'Symptoms:'}</strong>{' '}
                      <TranslatedText text={r.symptoms} />
                    </p>
                  )}
                  <p className="text-[#14212E]">
                    <TranslatedText text={r.problemDescription} />
                  </p>
                  <p className="text-xs text-[#4A5A6A] tabular-nums">
                    {new Date(r.createdAt).toLocaleString(isTe ? 'te-IN' : 'en-IN')} · {r.contactPhone}
                    {r.entryMethod === 'voice_confirmed' ? (isTe ? ' · వాయిస్ నిర్ధారిత' : ' · Voice confirmed') : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Honest Disclaimer Banner for Directory */}
      <div className="p-4 rounded-md bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-sm font-medium flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
        <span>{t('expertsDemoBanner')}</span>
      </div>

      {/* Search & Specialization Filter */}
      <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#4A5A6A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('expertsSearchPlaceholder')}
            className="w-full min-h-[44px] pl-9 pr-3 rounded border border-[#B9C6D3] text-base"
          />
        </div>
        <select
          value={specFilter}
          onChange={(e) => setSpecFilter(e.target.value as 'all' | ExpertContact['specialization'])}
          aria-label={t('adminExpertSpec')}
          className="sm:w-56 min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
        >
          <option value="all">{t('expertsFilterAll')}</option>
          <option value="shrimp_health">{t('expertsSpec_shrimp_health')}</option>
          <option value="fish_health">{t('expertsSpec_fish_health')}</option>
          <option value="water_quality">{t('expertsSpec_water_quality')}</option>
          <option value="hatchery">{t('expertsSpec_hatchery')}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-2">
          <Users className="w-10 h-10 text-[#4A5A6A] mx-auto" />
          <p className="text-base text-[#4A5A6A]">{t('expertsEmpty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((exp) => (
            <article key={exp.id} className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0E3A63]">
                    <TranslatedText text={exp.name} />
                  </h2>
                  <p className="text-sm font-semibold text-[#1B6B4A]">{specLabel(exp.specialization)}</p>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-xs font-semibold">
                  {exp.verified ? t('verified') : t('expertsNotVerified')}
                </span>
              </div>

              <div className="space-y-1.5 text-sm text-[#14212E]">
                <p className="flex items-center gap-1.5 text-[#4A5A6A]">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span><TranslatedText text={[exp.district, exp.state].filter(Boolean).join(', ')} /></span>
                </p>
                {exp.roleTitle && (
                  <p>
                    <span className="font-semibold">{t('adminExpertName')}:</span>{' '}
                    <span className="text-[#4A5A6A]"><TranslatedText text={exp.roleTitle} /></span>
                  </p>
                )}
                {exp.address && (
                  <p>
                    <span className="font-semibold">{t('addressLabel')}:</span>{' '}
                    <span className="text-[#4A5A6A]"><TranslatedText text={exp.address} /></span>
                  </p>
                )}
                <p>
                  <span className="font-semibold">{t('adminExpertPhone')}:</span>{' '}
                  <span className="text-[#4A5A6A]">{exp.phone}</span>
                </p>
              </div>

              <p className="text-xs text-[#4A5A6A] pt-2 border-t border-[#E6ECF2]">
                {t('expertsContactNotice')}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
