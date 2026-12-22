import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import { VoiceRecorderPanel } from './VoiceRecorderPanel';
import { TranslatedText } from './TranslatedText';

interface VoiceFormButtonProps {
  formType: 'profile' | 'pond' | 'expert_request';
  onFieldsExtracted: (
    fields: Record<string, string | number | null>,
    transcript: string,
    notes: string,
    uncertainFields: string[]
  ) => void;
  hintEn?: string;
  hintTe?: string;
  className?: string;
}

export function VoiceFormButton({
  formType,
  onFieldsExtracted,
  hintEn,
  hintTe,
  className = '',
}: VoiceFormButtonProps) {
  const { language } = useLanguage();
  const isTe = language === 'te';

  const [parsing, setParsing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const parseTranscript = async (spoken: string) => {
    const cleaned = spoken.trim();
    if (!cleaned || parsing) return;

    setParsing(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        fields: Record<string, string | number | null>;
        uncertainFields: string[];
        notes: string;
        transcript: string;
      }>('/api/voice/parse-form', {
        method: 'POST',
        body: JSON.stringify({
          formType,
          transcript: cleaned,
          language,
        }),
      });
      onFieldsExtracted(res.fields || {}, res.transcript || cleaned, res.notes || '', res.uncertainFields || []);
      setStatusMsg({
        type: 'ok',
        text: isTe
          ? 'గుర్తించిన వివరాలు ఫారమ్‌లో నింపబడ్డాయి. సేవ్ చేసే ముందు తప్పనిసరిగా సరిచూసుకుని నిర్ధారించండి.'
          : 'Recognized details filled into the form. Please review and confirm before saving.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof ApiError
            ? err.message
            : isTe
            ? 'మాటల నుండి ఫారమ్ వివరాలు తీసుకోవడంలో సమస్య వచ్చింది. దయచేసి చేతితో నమోదు చేయండి.'
            : 'Could not extract form fields from speech. Please enter manually.',
      });
    } finally {
      setParsing(false);
    }
  };

  return (
    <div className={`space-y-2.5 ${className}`}>
      <VoiceRecorderPanel
        language={language}
        title={isTe ? 'వాయిస్ ద్వారా ఫారమ్ నింపండి (ఐచ్ఛికం)' : 'Fill Form by Voice (Optional)'}
        description={
          isTe
            ? hintTe || 'మైక్రోఫోన్ నొక్కి తెలుగు లేదా ఇంగ్లీష్‌లో మాట్లాడండి. వివరాలు ఆటో-సబ్మిట్ కావు — మీరు సరిచూసిన తర్వాతే సేవ్ అవుతాయి.'
            : hintEn || 'Tap the microphone and speak in Telugu or English. Fields are never auto-submitted — review before saving.'
        }
        applyLabel={isTe ? 'ఈ మాటలతో ఫారమ్ నింపండి' : 'Extract Details to Form'}
        applying={parsing}
        onApply={parseTranscript}
      />

      {statusMsg && (
        <div
          role={statusMsg.type === 'err' ? 'alert' : 'status'}
          className={`flex items-start gap-2 text-xs sm:text-sm font-medium p-3 rounded border ${
            statusMsg.type === 'ok'
              ? 'bg-[#EDF6F1] text-[#145339] border-[#B8DEC9]'
              : 'bg-[#FEF2F2] text-[#9E1C1C] border-[#F5C2C2]'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span><TranslatedText text={statusMsg.text} /></span>
        </div>
      )}
    </div>
  );
}
