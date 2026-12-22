import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import {
  formatDuration,
  useVoiceRecorder,
  type VoiceRecorderState,
} from '../hooks/useVoiceRecorder';
import { needsDynamicTranslation, translateTextNow } from '../hooks/useDynamicTranslate';
import { isPermissionDenied, setPermissionStatus } from '../utils/permissions';
import type { Language } from '../../shared/types';

export interface VoiceRecorderPanelProps {
  language: Language;
  title?: string;
  description?: string;
  placeholder?: string;
  applyLabel?: string;
  applying?: boolean;
  onApply?: (transcript: string) => void | Promise<void>;
  onTranscriptChange?: (transcript: string) => void;
  compact?: boolean;
  disabled?: boolean;
}

function getStateLabel(state: VoiceRecorderState, language: Language): string {
  const te = language === 'te';
  switch (state) {
    case 'idle':
      return te ? 'మైక్రోఫోన్ సిద్ధంగా ఉంది' : 'Microphone ready';
    case 'permission_requested':
      return te ? 'మైక్రోఫోన్ అనుమతి అడుగుతున్నాము...' : 'Requesting microphone permission...';
    case 'permission_granted':
      return te ? 'మైక్రోఫోన్ అనుమతి లభించింది' : 'Microphone access allowed';
    case 'denied':
      return te ? 'మైక్రోఫోన్ అనుమతి లేదు' : 'Microphone access denied';
    case 'unavailable':
      return te ? 'మైక్రోఫోన్ అందుబాటులో లేదు' : 'Microphone unavailable';
    case 'recording':
      return te ? 'రికార్డింగ్ జరుగుతోంది — మాట్లాడండి' : 'Recording in progress — speak now';
    case 'processing':
      return te ? 'మీ మాటలను గుర్తిస్తున్నాము...' : 'Processing your audio...';
    case 'completed':
      return te ? 'గుర్తించిన సమాచారాన్ని పరిశీలించండి' : 'Transcription completed — review below';
    case 'failed':
      return te ? 'గుర్తించడం విఫలమైంది' : 'Transcription failed';
    case 'cancelled':
      return te ? 'రికార్డింగ్ రద్దు చేయబడింది' : 'Recording cancelled';
  }
}

export function VoiceRecorderPanel({
  language,
  title,
  description,
  placeholder,
  applyLabel,
  applying = false,
  onApply,
  onTranscriptChange,
  compact = false,
  disabled = false,
}: VoiceRecorderPanelProps) {
  const te = language === 'te';
  const [showPermissionIntro, setShowPermissionIntro] = useState(false);
  const [translatingTranscript, setTranslatingTranscript] = useState(false);
  const prevLangRef = useRef<Language>(language);

  const recorder = useVoiceRecorder({
    language,
    preferServer: true,
    onTranscriptReady: (text) => {
      onTranscriptChange?.(text);
    },
  });

  // Sync newly generated voice transcript when switching EN <-> TE (preserving all numbers/units)
  useEffect(() => {
    const prevLang = prevLangRef.current;
    prevLangRef.current = language;
    if (prevLang === language) return;
    const current = recorder.transcript.trim();
    if (!current || !needsDynamicTranslation(current, language)) return;
    let cancelled = false;
    setTranslatingTranscript(true);
    void translateTextNow(current, language).then((translated) => {
      if (cancelled) return;
      if (translated && translated !== current) {
        recorder.setTranscript(translated);
        onTranscriptChange?.(translated);
      }
      setTranslatingTranscript(false);
    });
    return () => {
      cancelled = true;
    };
  }, [language]);

  // Persist audio Allow/Deny choice whenever recorder state updates
  useEffect(() => {
    if (recorder.state === 'permission_granted' || recorder.state === 'recording') {
      setPermissionStatus('audio', 'allow');
    } else if (recorder.state === 'denied') {
      setPermissionStatus('audio', 'denied');
    }
  }, [recorder.state]);

  const handlePrimaryStartClick = () => {
    if (disabled || recorder.isRecording || recorder.isProcessing) return;
    const storedDenied = isPermissionDenied('audio');
    if (
      (recorder.permissionDetail === 'prompt' || recorder.permissionDetail === 'unknown' || storedDenied) &&
      !showPermissionIntro &&
      recorder.state === 'idle'
    ) {
      setShowPermissionIntro(true);
      return;
    }
    setShowPermissionIntro(false);
    void recorder.startRecording();
  };

  const handleConfirmPermissionAndStart = () => {
    setShowPermissionIntro(false);
    setPermissionStatus('audio', 'allow');
    void recorder.startRecording();
  };

  const handleDeclinePermission = () => {
    setShowPermissionIntro(false);
    setPermissionStatus('audio', 'denied');
  };

  const handleTranscriptEdit = (val: string) => {
    recorder.setTranscript(val);
    onTranscriptChange?.(val);
  };

  const handleApplyClick = () => {
    const clean = recorder.transcript.trim();
    if (!clean || !onApply || applying) return;
    void onApply(clean);
  };

  const stateColor =
    recorder.state === 'recording'
      ? 'border-[#C62828] bg-[#FCE8E6] text-[#9E1C1C]'
      : recorder.state === 'completed' || recorder.state === 'permission_granted'
      ? 'border-[#2E7D32] bg-[#E8F5E9] text-[#1B5E20]'
      : recorder.state === 'denied' || recorder.state === 'unavailable' || recorder.state === 'failed'
      ? 'border-[#F57C00] bg-[#FFF4E5] text-[#8A4600]'
      : 'border-[#D8E0E8] bg-[#F7F9FB] text-[#2F3F4F]';

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3 rounded-md border border-[#C7D7E7] bg-[#F4F8FC] p-4'}>
      {!compact && (title || description) && (
        <div className="space-y-1">
          {title && <h3 className="text-sm sm:text-base font-semibold text-[#0E3A63]">{title}</h3>}
          {description && <p className="text-xs sm:text-sm text-[#4A5A6A] leading-relaxed">{description}</p>}
        </div>
      )}

      {/* Clear 10-state indicator strip */}
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs sm:text-sm font-medium ${stateColor}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {recorder.isRecording ? (
            <span className="h-2.5 w-2.5 rounded-full bg-[#C62828] animate-pulse shrink-0" aria-hidden="true" />
          ) : recorder.isProcessing || recorder.isRequestingPermission ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : recorder.state === 'completed' || recorder.state === 'permission_granted' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : recorder.state === 'denied' || recorder.state === 'unavailable' ? (
            <MicOff className="w-4 h-4 shrink-0" />
          ) : recorder.state === 'failed' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <Mic className="w-4 h-4 shrink-0 text-[#0E3A63]" />
          )}
          <span className="truncate">{getStateLabel(recorder.state, language)}</span>
        </div>

        {recorder.isRecording && (
          <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums">
            {formatDuration(recorder.durationSec)} / {formatDuration(recorder.maxDurationSec)}
          </span>
        )}
      </div>

      {/* Explicit pre-permission explanation before browser prompt */}
      {showPermissionIntro && (
        <div className="rounded-md border border-[#9BB9D6] bg-white p-3.5 space-y-2.5 text-xs sm:text-sm text-[#14212E]">
          <p className="font-semibold text-[#0E3A63]">
            {te ? 'మైక్రోఫోన్ అనుమతి ఎందుకు అవసరం?' : 'Why we need microphone access'}
          </p>
          <p className="text-[#4A5A6A] leading-relaxed">
            {te
              ? 'మీరు మాట్లాడిన వివరాలను టెక్స్ట్‌గా మార్చడానికి మాత్రమే మైక్రోఫోన్ వాడతాము. రికార్డింగ్ ముగిసిన వెంటనే మైక్రోఫోన్ ఆగిపోతుంది. మీరు వద్దనుకుంటే టైప్ చేయవచ్చు.'
              : 'We use your microphone only while you record so your spoken Telugu or English details can be turned into text. The microphone turns off immediately when you stop or cancel.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirmPermissionAndStart}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-md bg-[#0E3A63] text-white text-sm font-semibold hover:bg-[#0B2D4E]"
            >
              <Mic className="w-4 h-4" />
              {te ? 'మైక్రోఫోన్ అనుమతి ఇవ్వండి' : 'Allow & Start Speaking'}
            </button>
            <button
              type="button"
              onClick={handleDeclinePermission}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-md border border-[#B9C6D3] bg-white text-[#2F3F4F] text-sm font-medium hover:bg-[#F1F5F9]"
            >
              {te ? 'తిరస్కరించు (టైప్ చేస్తాను)' : 'Deny (I will type)'}
            </button>
          </div>
        </div>
      )}

      {/* Primary Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {!recorder.isRecording ? (
          <button
            type="button"
            disabled={disabled || recorder.isProcessing || recorder.isRequestingPermission}
            onClick={handlePrimaryStartClick}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-md bg-[#0E3A63] text-white text-sm font-semibold hover:bg-[#0B2D4E] disabled:opacity-60"
          >
            {recorder.isProcessing || recorder.isRequestingPermission ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            {recorder.state === 'denied' || recorder.state === 'failed'
              ? te
                ? 'మళ్లీ ప్రయత్నించండి'
                : 'Retry Microphone'
              : recorder.state === 'completed'
              ? te
                ? 'మళ్లీ మాట్లాడండి'
                : 'Record Again'
              : te
              ? 'మైక్రోఫోన్ ప్రారంభించండి'
              : 'Start Speaking'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={recorder.stopRecording}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-md bg-[#B91C1C] text-white text-sm font-semibold hover:bg-[#991B1B]"
            >
              <Square className="w-4 h-4 fill-current" />
              {te ? 'రికార్డింగ్ ఆపండి' : 'Stop Recording'}
            </button>
            <button
              type="button"
              onClick={recorder.cancelRecording}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-md border border-[#B9C6D3] bg-white text-[#2F3F4F] text-sm font-medium hover:bg-[#F1F5F9]"
            >
              <X className="w-4 h-4" />
              {te ? 'రద్దు చేయండి' : 'Cancel'}
            </button>
          </>
        )}

        {recorder.transcript && !recorder.isRecording && !recorder.isProcessing && (
          <button
            type="button"
            onClick={() => {
              recorder.clearAll();
              onTranscriptChange?.('');
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-md border border-[#D8E0E8] bg-white text-[#4A5A6A] text-xs font-medium hover:bg-[#F1F5F9]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {te ? 'క్లియర్ చేయండి' : 'Clear'}
          </button>
        )}
      </div>

      {/* Helpful error + browser settings recovery instructions */}
      {recorder.errorMessage && (
        <div className="rounded-md border border-[#F2C779] bg-[#FFF8EB] p-3 text-xs sm:text-sm text-[#7A4100] space-y-1.5">
          <p className="font-medium">{recorder.errorMessage}</p>
          {recorder.state === 'denied' && (
            <p className="text-xs text-[#6B3B00] leading-relaxed">{recorder.settingsGuidance}</p>
          )}
        </div>
      )}

      {recorder.noticeMessage && !recorder.errorMessage && (
        <p className="text-xs text-[#1B5E20] font-medium">{recorder.noticeMessage}</p>
      )}

      {/* Editable transcript review & manual text fallback */}
      {!compact && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-[#2F3F4F]">
              {te
                ? 'గుర్తించిన టెక్స్ట్ (అవసరమైతే సరిదిద్దండి లేదా నేరుగా టైప్ చేయండి)'
                : 'Recognized text (edit to fix anything, or type manually)'}
            </label>
            {translatingTranscript && (
              <span className="inline-flex items-center gap-1 text-xs text-[#0E3A63]">
                <Loader2 className="w-3 h-3 animate-spin" />
                {te ? 'అనువదిస్తున్నాము...' : 'Translating...'}
              </span>
            )}
          </div>
          <textarea
            rows={2}
            value={recorder.transcript}
            onChange={(e) => handleTranscriptEdit(e.target.value)}
            placeholder={
              placeholder ||
              (te ? 'మైక్రోఫోన్‌లో మాట్లాడండి లేదా ఇక్కడ టైప్ చేయండి...' : 'Speak with the microphone or type here...')
            }
            className="w-full rounded-md border border-[#B9C6D3] bg-white px-3 py-2 text-sm text-[#14212E] focus:outline-none focus:ring-2 focus:ring-[#0E3A63]"
          />
          {onApply && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!recorder.transcript.trim() || applying || recorder.isRecording || recorder.isProcessing}
                onClick={handleApplyClick}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-md bg-[#1B5E20] text-white text-sm font-semibold hover:bg-[#144718] disabled:opacity-50"
              >
                {applying && <Loader2 className="w-4 h-4 animate-spin" />}
                {applyLabel || (te ? 'వివరాలను ఫారమ్‌లో చూపించు' : 'Extract Details to Review')}
              </button>
              <span className="text-xs text-[#4A5A6A]">
                {te
                  ? 'మీరు నిర్ధారించే వరకు ఏదీ స్వయంచాలకంగా సేవ్ కాదు.'
                  : 'Nothing is saved automatically until you review and confirm.'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
