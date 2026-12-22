import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, X, Volume2, VolumeX, Send, AlertCircle, Loader2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import { AP_DISTRICTS } from '../../shared/locations';
import { formatDuration, useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { needsDynamicTranslation, translateTextNow } from '../hooks/useDynamicTranslate';
import { TranslatedText } from './TranslatedText';
import { isPermissionDenied, setPermissionStatus } from '../utils/permissions';
import type { ChatMessage, Language, Pond } from '../../shared/types';
import type { WeatherResponse } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface AssistantPageProps {
  ponds: Pond[];
  selectedPondId: string;
  demoMode?: boolean;
  onSelectPond: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

export function AssistantPage({
  ponds,
  selectedPondId,
  onSelectPond,
  onNavigate,
}: AssistantPageProps) {
  const { language, t } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [showMicPrompt, setShowMicPrompt] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pondWeather, setPondWeather] = useState<WeatherResponse | null>(null);
  const activePond = ponds.find((pond) => pond.id === selectedPondId);

  const voice = useVoiceRecorder({
    language,
    preferServer: true,
    onTranscriptReady: (text) => {
      const clean = text.trim();
      if (clean) {
        setInput((prev) => (prev ? `${prev} ${clean}` : clean));
      }
    },
  });

  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const prevLangRef = useRef<Language>(language);

  // Stop any ongoing speech playback and translate draft input when switching EN <-> TE
  useEffect(() => {
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setTtsNotice(null);

    const prevLang = prevLangRef.current;
    prevLangRef.current = language;
    if (prevLang !== language && input.trim() && needsDynamicTranslation(input, language)) {
      const original = input.trim();
      let cancelled = false;
      void translateTextNow(original, language).then((translated) => {
        if (!cancelled && translated && translated !== original) {
          setInput((curr) => (curr.trim() === original ? translated : curr));
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [language, ttsSupported]);

  useEffect(() => {
    if (voice.state === 'permission_granted' || voice.state === 'recording') {
      setPermissionStatus('audio', 'allow');
    } else if (voice.state === 'denied') {
      setPermissionStatus('audio', 'denied');
    }
  }, [voice.state]);

  useEffect(() => {
    let cancelled = false;
    if (!activePond) {
      setPondWeather(null);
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
      setPondWeather(null);
      return () => {
        cancelled = true;
      };
    }

    const location = [activePond.locality, activePond.district].filter(Boolean).join(', ');
    const query = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      location,
    });
    void apiRequest<WeatherResponse>(`/api/weather?${query.toString()}`)
      .then((response) => {
        if (!cancelled) setPondWeather(response);
      })
      .catch(() => {
        if (!cancelled) setPondWeather(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activePond]);

  // Resolve displayed text dynamically so switching EN/TE converts ALL existing assistant replies immediately
  const resolveMessageText = (msg: ChatMessage): string => {
    if (msg.role === 'assistant') {
      if (language === 'te' && msg.textTe) return msg.textTe;
      if (language === 'en' && msg.textEn) return msg.textEn;
    }
    return msg.text;
  };

  const suggestions =
    language === 'te'
      ? [
          'నా నీటి నివేదికను ఎలా అర్థం చేసుకోవాలి?',
          'pH ఎక్కువగా ఉంటే అర్థం ఏమిటి?',
          'కరిగిన ఆక్సిజన్ (DO) ఎందుకు ముఖ్యం?',
          'మేత వివరాలను ఎలా నమోదు చేయాలి?',
          'నా చెరువును ఎలా పర్యవేక్షించాలి?',
          'నిపుణులను ఎలా సంప్రదించాలి?',
        ]
      : [
          'How do I understand my water report?',
          'What does high pH mean?',
          'Why is dissolved oxygen important?',
          'How should I record feeding?',
          'How can I monitor my pond?',
          'How can I contact an expert?',
        ];

  const sendMessage = async (textOverride?: string) => {
    const question = (textOverride ?? input).trim();
    if (!question || sending) return;
    setError(null);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: question,
      timestamp: new Date().toLocaleTimeString(language === 'te' ? 'te-IN' : 'en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      pondId: selectedPondId,
    };
    const nextHistory = [...messages.slice(-5), userMsg].map((m) => ({
      role: m.role,
      text: resolveMessageText(m),
    }));
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const resp = await apiRequest<{
        reply: string;
        replyEn?: string;
        replyTe?: string;
        suggestExpert?: boolean;
        engine?: 'gemini' | 'fallback';
      }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({
          question,
          language,
          pondId: selectedPondId,
          history: nextHistory,
          weatherContext: pondWeather
            ? {
                location: pondWeather.location,
                sourceLabel: pondWeather.sourceLabel,
                updatedAt: pondWeather.updatedAt,
                current: pondWeather.current
                  ? {
                      tempC: pondWeather.current.tempC,
                      rainfallMm: pondWeather.current.rainfallMm,
                      windKmph: pondWeather.current.windKmph,
                      condition: pondWeather.current.condition,
                    }
                  : undefined,
                forecast: pondWeather.forecast.slice(0, 2).map((day) => ({
                  date: day.date,
                  tempMin: day.tempMin,
                  tempMax: day.tempMax,
                  rainChancePct: day.rainChancePct,
                  rainfallMm: day.rainfallMm,
                  condition: day.condition,
                })),
              }
            : undefined,
        }),
      });
      if (!resp.replyEn?.trim() || !resp.replyTe?.trim()) {
        throw new Error('The assistant returned an empty response.');
      }
      const replyEn = resp.replyEn;
      const replyTe = resp.replyTe;
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: language === 'te' ? replyTe : replyEn,
        textEn: replyEn,
        textTe: replyTe,
        timestamp: new Date().toLocaleTimeString(language === 'te' ? 'te-IN' : 'en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        pondId: selectedPondId,
        engine: resp.engine || 'gemini',
        suggestExpert: Boolean(resp.suggestExpert),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setInput('');
    } catch (err) {
      setMessages((prev) => prev.filter((msg) => msg.id !== userMsg.id));
      setInput((current) => current || question);
      setError(
        err instanceof ApiError
          ? err.message
          : language === 'te'
          ? 'సమాధానం పొందలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి లేదా నిపుణుడిని సంప్రదించండి.'
          : 'Unable to get an answer right now. Please try again or contact a qualified specialist.'
      );
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecognition = () => {
    setShowMicPrompt(false);
    setPermissionStatus('audio', 'allow');
    setError(null);
    void voice.startRecording();
  };

  const handleDeclineMic = () => {
    setShowMicPrompt(false);
    setPermissionStatus('audio', 'denied');
  };

  const handleMicButtonClick = () => {
    if (voice.isRecording) {
      voice.stopRecording();
      return;
    }
    if (voice.isProcessing || voice.isRequestingPermission) return;
    if (voice.permissionDetail === 'prompt' || voice.permissionDetail === 'unknown' || isPermissionDenied('audio')) {
      setShowMicPrompt(true);
      return;
    }
    void voice.startRecording();
  };

  const speakText = (msg: ChatMessage) => {
    setTtsNotice(null);
    if (!ttsSupported) {
      setTtsNotice(t('permMicTtsUnavailable'));
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    const hasTeluguVoice = voices.some((v) => v.lang.toLowerCase().startsWith('te'));
    if (language === 'te' && voices.length > 0 && !hasTeluguVoice) {
      setTtsNotice(t('permMicTtsUnavailable'));
    }
    const utter = new SpeechSynthesisUtterance(resolveMessageText(msg));
    utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="border-b border-[#D8E0E8] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('assistantTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('assistantSubtitle')}</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              if (ttsSupported) window.speechSynthesis.cancel();
              setSpeakingId(null);
            }}
            className="min-h-[40px] px-3.5 rounded border border-[#D8E0E8] text-sm font-medium hover:bg-[#F2F5F8]"
          >
            {t('assistantClear')}
          </button>
        )}
      </div>

      {/* Pond Context Selector */}
      <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <label htmlFor="assistant-pond" className="text-sm font-semibold text-[#14212E] whitespace-nowrap">
          {t('assistantContextLabel')}:
        </label>
        <select
          id="assistant-pond"
          value={selectedPondId}
          onChange={(e) => onSelectPond(e.target.value)}
          className="flex-1 min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
        >
          <option value="">{t('assistantNoPondContext')}</option>
          {ponds.map((p) => {
            const v = formatVariety(p.variety, language);
            return (
              <option key={p.id} value={p.id}>
                {p.name} ({p.species === 'shrimp' ? t('shrimp') : t('fish')} — {v.primary})
              </option>
            );
          })}
        </select>
      </div>
      <p className="text-xs text-[#4A5A6A]">
        {pondWeather ? (
          <>
            {language === 'te' ? 'వాతావరణ ఆధారం: ' : 'Weather context: '}
            <TranslatedText text={pondWeather.sourceLabel} /> · <TranslatedText text={pondWeather.location} />
          </>
        ) : language === 'te' ? (
          'చెరువు స్థానానికి తాజా వాతావరణం అందుబాటులో లేదు; AI నిర్దిష్ట వాతావరణ సూచనను ఊహించదు.'
        ) : (
          'No live weather is available for this pond location; the assistant will not guess a forecast.'
        )}
      </p>

      {/* Conversation Container */}
      <section className="bg-white border border-[#D8E0E8] rounded-md flex flex-col min-h-[380px]">
        <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <p className="text-sm font-semibold text-[#4A5A6A]">
                {t('assistantSuggestionsTitle')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="p-3.5 text-left rounded border border-[#D8E0E8] hover:border-[#0E3A63] hover:bg-[#EEF4FA] text-base text-[#14212E] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[80%] rounded-md p-4 space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#0E3A63] text-white'
                      : 'bg-[#F2F5F8] border border-[#D8E0E8] text-[#14212E]'
                  }`}
                >
                  <p className="text-base whitespace-pre-line leading-relaxed">
                    <TranslatedText text={resolveMessageText(msg)} />
                  </p>
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 pt-1 text-xs ${
                      msg.role === 'user' ? 'text-white/75' : 'text-[#4A5A6A]'
                    }`}
                  >
                    <span className="tabular-nums">{msg.timestamp}</span>
                    {msg.role === 'assistant' && ttsSupported && (
                      <button
                        type="button"
                        onClick={() => speakText(msg)}
                        className="inline-flex items-center gap-1 font-medium text-[#0E3A63] hover:underline"
                      >
                        {speakingId === msg.id ? (
                          <>
                            <VolumeX className="w-3.5 h-3.5" />
                            <span>{t('assistantStopSpeak')}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{t('assistantListen')}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {msg.suggestExpert && (
                    <div className="pt-1 flex flex-wrap gap-4">
                      <button
                        type="button"
                        onClick={() => onNavigate('experts')}
                        className="text-sm font-semibold text-[#0E3A63] underline"
                      >
                        {t('navExperts')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('labs')}
                        className="text-sm font-semibold text-[#0E3A63] underline"
                      >
                        {t('navLabs')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && <div className="text-sm text-[#4A5A6A]">{t('loading')}</div>}
        </div>

        {/* Explicit Microphone Permission Explanation Card */}
        {showMicPrompt && (
          <div className="mx-4 mb-3 p-4 rounded-md bg-[#EEF4FA] border border-[#C6D8EC] space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-[#0E3A63]">
              <Mic className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="font-medium leading-relaxed">{t('permMicDesc')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={startVoiceRecognition}
                className="min-h-[42px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm hover:bg-[#0A2B4B]"
              >
                {t('permAllowMicBtn')}
              </button>
              <button
                type="button"
                onClick={handleDeclineMic}
                className="min-h-[42px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] bg-white font-semibold text-sm"
              >
                {t('permCancelBtn')}
              </button>
            </div>
          </div>
        )}

        {voice.isRecording && (
          <div className="mx-4 mb-3 p-3 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#C62828] animate-pulse shrink-0" />
              <span>{t('permMicListening')}</span>
              <span className="font-mono text-xs tabular-nums">{formatDuration(voice.durationSec)}</span>
            </div>
            <button
              type="button"
              onClick={voice.cancelRecording}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E6B2B2] bg-white text-[#9E1C1C] text-xs font-medium"
            >
              <X className="w-3.5 h-3.5" />
              {language === 'te' ? 'రద్దు చేయండి' : 'Cancel'}
            </button>
          </div>
        )}

        {voice.isProcessing && (
          <div className="mx-4 mb-3 p-3 rounded bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63] text-sm font-medium flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{language === 'te' ? 'మీ మాటలను గుర్తిస్తున్నాము...' : 'Processing your audio...'}</span>
          </div>
        )}

        {voice.errorMessage && (
          <div className="mx-4 mb-3 p-3 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-xs sm:text-sm space-y-1">
            <p className="font-medium">{voice.errorMessage}</p>
            {voice.state === 'denied' && <p className="text-xs">{voice.settingsGuidance}</p>}
          </div>
        )}

        {ttsNotice && (
          <div className="mx-4 mb-3 p-3 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-xs">
            {ttsNotice}
          </div>
        )}

        {error && (
          <div role="alert" className="mx-4 mb-3 p-3 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-[#D8E0E8] p-3 sm:p-4 flex flex-wrap sm:flex-nowrap gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
            placeholder={t('assistantPlaceholder')}
            className="flex-1 min-w-[200px] min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
          />
          <button
            type="button"
            onClick={handleMicButtonClick}
            disabled={sending || voice.isProcessing || voice.isRequestingPermission}
            className={`min-h-[46px] px-4 rounded border font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 ${
              voice.isRecording
                ? 'bg-[#9E1C1C] text-white border-[#9E1C1C]'
                : 'border-[#0E3A63] text-[#0E3A63] hover:bg-[#EEF4FA]'
            }`}
            title={t('assistantSpeak')}
          >
            {voice.isProcessing || voice.isRequestingPermission ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : voice.isRecording ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
            <span className="hidden sm:inline">{voice.isRecording ? t('dailyStopVoice') : t('assistantSpeak')}</span>
          </button>
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="min-h-[46px] px-5 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span>{t('assistantSend')}</span>
          </button>
        </form>
      </section>

      <p className="text-xs text-[#4A5A6A]">{t('assistantSafetyNote')}</p>
    </div>
  );
}
