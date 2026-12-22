import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Camera,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Printer,
  Flag,
  FileText,
  X,
  PenLine,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { WATER_PARAM_HELP, formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import { VoiceRecorderPanel } from './VoiceRecorderPanel';
import { TranslatedText } from './TranslatedText';
import { isPermissionDenied, setPermissionStatus } from '../utils/permissions';
import type {
  AnalysisResult,
  Pond,
  WaterMeasurements,
  WaterParamKey,
  WaterReport,
} from '../../shared/types';
import type { PageId } from './PortalLayout';

const PARAM_KEYS: WaterParamKey[] = [
  'ph',
  'dissolvedOxygen',
  'ammonia',
  'nitrite',
  'alkalinity',
  'hardness',
  'salinity',
  'temperature',
];

const DEFAULT_UNITS: Record<WaterParamKey, string> = {
  ph: 'pH',
  dissolvedOxygen: 'mg/L',
  ammonia: 'mg/L',
  nitrite: 'mg/L',
  alkalinity: 'mg/L',
  hardness: 'mg/L',
  salinity: 'ppt',
  temperature: '°C',
};

function emptyMeasurements(): WaterMeasurements {
  return {
    ph: { value: null, unit: 'pH', confidence: 'missing' },
    dissolvedOxygen: { value: null, unit: 'mg/L', confidence: 'missing' },
    ammonia: { value: null, unit: 'mg/L', confidence: 'missing' },
    nitrite: { value: null, unit: 'mg/L', confidence: 'missing' },
    alkalinity: { value: null, unit: 'mg/L', confidence: 'missing' },
    hardness: { value: null, unit: 'mg/L', confidence: 'missing' },
    salinity: { value: null, unit: 'ppt', confidence: 'missing' },
    temperature: { value: null, unit: '°C', confidence: 'missing' },
  };
}

function normalizeMeasurements(raw?: Partial<WaterMeasurements>): WaterMeasurements {
  const base = emptyMeasurements();
  if (!raw) return base;
  for (const key of PARAM_KEYS) {
    if (raw[key]) {
      base[key] = {
        value: raw[key]!.value ?? null,
        unit: raw[key]!.unit || DEFAULT_UNITS[key],
        confidence: raw[key]!.confidence || (raw[key]!.value === null ? 'missing' : 'medium'),
      };
    }
  }
  return base;
}

interface WaterReportsPageProps {
  ponds: Pond[];
  reports: WaterReport[];
  analyses: AnalysisResult[];
  selectedPondId: string;
  onSelectPond: (id: string) => void;
  onReportsChange: (reports: WaterReport[]) => void;
  onAnalysesChange: (analyses: AnalysisResult[]) => void;
  onNavigate: (page: PageId) => void;
}

export function WaterReportsPage({
  ponds,
  reports,
  analyses,
  selectedPondId,
  onSelectPond,
  onReportsChange,
  onAnalysesChange,
  onNavigate,
}: WaterReportsPageProps) {
  const { language, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePond = ponds.find((p) => p.id === selectedPondId) || ponds[0] || null;
  const pondReports = activePond ? reports.filter((r) => r.pondId === activePond.id) : [];

  const [testingDate, setTestingDate] = useState('');
  const [labName, setLabName] = useState('');
  const [reportRef, setReportRef] = useState('');
  const [sourceFileName, setSourceFileName] = useState('');
  const [extractionMethod, setExtractionMethod] = useState<WaterReport['extractionMethod']>('manual_entry');
  const [measurements, setMeasurements] = useState<WaterMeasurements>(emptyMeasurements());
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisResult | null>(() => {
    if (!activePond) return null;
    return analyses.find((a) => a.pondId === activePond.id) || null;
  });

  const [message, setMessage] = useState<{ type: 'info' | 'warn' | 'error' | 'success'; text: string } | null>(null);

  // Report AI Error Modal
  const [errorModalOpen, setErrorModalOpen] = useState(false);
  const [errorDesc, setErrorDesc] = useState('');
  const [sendingError, setSendingError] = useState(false);

  // Voice Entry (Telugu / English) state
  const [parsingVoice, setParsingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Camera Capture state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [showCameraPrompt, setShowCameraPrompt] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const paramLabel = (k: WaterParamKey) => t(`param_${k}`);

  const statusMeta = (status: string) => {
    switch (status) {
      case 'normal':
        return { label: t('statusNormal'), cls: 'text-[#145339] bg-[#EDF6F1]' };
      case 'caution':
        return { label: t('statusCaution'), cls: 'text-[#7A4800] bg-[#FFF8EB]' };
      case 'critical':
        return { label: t('statusCritical'), cls: 'text-[#9E1C1C] bg-[#FEF2F2]' };
      case 'unit_mismatch':
        return { label: t('statusUnitMismatch'), cls: 'text-[#7A4800] bg-[#FFF8EB]' };
      case 'no_reference':
        return { label: t('statusNoRef'), cls: 'text-[#4A5A6A] bg-[#F2F5F8]' };
      default:
        return { label: t('statusMissing'), cls: 'text-[#4A5A6A] bg-[#F2F5F8]' };
    }
  };

  const overallBanner = (status: AnalysisResult['overallStatus']) => {
    switch (status) {
      case 'critical':
        return { text: t('analysisOverallCritical'), cls: 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]', icon: 'warn' as const };
      case 'caution':
        return { text: t('analysisOverallCaution'), cls: 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]', icon: 'warn' as const };
      case 'incomplete':
        return { text: t('analysisOverallIncomplete'), cls: 'bg-[#EEF4FA] border-[#C6D8EC] text-[#0E3A63]', icon: 'info' as const };
      default:
        return { text: t('analysisOverallNormal'), cls: 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]', icon: 'ok' as const };
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    setSourceFileName(file.name);

    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowed.includes(file.type)) {
      setMessage({ type: 'error', text: t('reportsUnsupportedFile') });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: 'error', text: t('reportsFileTooLarge') });
      return;
    }

    setExtracting(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error('read_failed'));
        reader.readAsDataURL(file);
      });

      const res = await apiRequest<{
        extracted: {
          testingDate: string | null;
          labName: string | null;
          reportRef: string | null;
          measurements: WaterMeasurements;
          extractionNotes: string;
        };
      }>('/api/reports/extract', {
        method: 'POST',
        body: JSON.stringify({
          base64Data,
          mimeType: file.type,
          fileName: file.name,
        }),
      });

      setTestingDate(res.extracted.testingDate || '');
      setLabName(res.extracted.labName || '');
      setReportRef(res.extracted.reportRef || '');
      setMeasurements(normalizeMeasurements(res.extracted.measurements));
      setExtractionMethod('gemini_vision');
      setConfirmedCheck(false);
      setShowReview(true);
      setMessage({
        type: 'info',
        text: res.extracted.extractionNotes || t('reportsMissingWarning'),
      });
    } catch (err) {
      setExtractionMethod('manual_entry');
      setMeasurements(emptyMeasurements());
      setConfirmedCheck(false);
      setShowReview(true);
      setMessage({
        type: 'warn',
        text: err instanceof ApiError ? err.message : t('networkError'),
      });
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openManualEntry = () => {
    setSourceFileName('');
    setTestingDate('');
    setLabName('');
    setReportRef('');
    setExtractionMethod('manual_entry');
    setMeasurements(emptyMeasurements());
    setConfirmedCheck(false);
    setMessage(null);
    setShowReview(true);
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const handleCameraButtonClick = () => {
    setCameraError(null);
    setMessage(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionStatus('camera', 'denied');
      setCameraError(t('permCameraDenied'));
      return;
    }
    if (isPermissionDenied('camera')) {
      setShowCameraPrompt(true);
      return;
    }
    setShowCameraPrompt(true);
  };

  const handleDenyCamera = () => {
    setShowCameraPrompt(false);
    setPermissionStatus('camera', 'denied');
    setCameraError(
      language === 'te'
        ? 'కెమెరా అనుమతి నిరాకరించబడింది. మీరు ఫైల్ అప్‌లోడ్ (PDF/JPG/PNG) లేదా మాన్యువల్ ఎంట్రీ ఉపయోగించవచ్చు.'
        : 'Camera permission was denied. You can continue using file upload (PDF/JPG/PNG) or manual entry.'
    );
  };

  const openCamera = async () => {
    setShowCameraPrompt(false);
    setCameraError(null);
    setMessage(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionStatus('camera', 'denied');
      setCameraError(t('permCameraDenied'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      setPermissionStatus('camera', 'allow');
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setPermissionStatus('camera', 'denied');
      setCameraError(t('permCameraDenied'));
      setMessage({ type: 'warn', text: t('permCameraDenied') });
    }
  };

  const captureAndReadCamera = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    stopCamera();
    const base64Data = dataUrl.split(',')[1] || '';
    const fileName = `camera_report_${Date.now()}.jpg`;
    setSourceFileName(fileName);
    setExtracting(true);
    setMessage(null);
    try {
      const res = await apiRequest<{
        extracted: {
          testingDate: string | null;
          labName: string | null;
          reportRef: string | null;
          measurements: WaterMeasurements;
          extractionNotes: string;
        };
      }>('/api/reports/extract', {
        method: 'POST',
        body: JSON.stringify({
          base64Data,
          mimeType: 'image/jpeg',
          fileName,
        }),
      });
      setTestingDate(res.extracted.testingDate || '');
      setLabName(res.extracted.labName || '');
      setReportRef(res.extracted.reportRef || '');
      setMeasurements(normalizeMeasurements(res.extracted.measurements));
      setExtractionMethod('gemini_vision');
      setConfirmedCheck(false);
      setShowReview(true);
      setMessage({ type: 'info', text: res.extracted.extractionNotes || t('reportsMissingWarning') });
    } catch (err) {
      setExtractionMethod('manual_entry');
      setMeasurements(emptyMeasurements());
      setConfirmedCheck(false);
      setShowReview(true);
      setMessage({ type: 'warn', text: err instanceof ApiError ? err.message : t('networkError') });
    } finally {
      setExtracting(false);
    }
  };

  const handleParseVoiceWaterReport = async (spoken: string) => {
    const clean = spoken.trim();
    if (!clean || !activePond || parsingVoice) return;
    setParsingVoice(true);
    setVoiceError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        extracted: {
          measurements: Partial<WaterMeasurements>;
          extractionNotes?: string;
          notes?: string;
        };
      }>('/api/voice/parse-water-report', {
        method: 'POST',
        body: JSON.stringify({
          transcript: clean,
          language,
          pondSpecies: activePond.species,
        }),
      });
      setSourceFileName('');
      setMeasurements(normalizeMeasurements(res.extracted.measurements));
      setExtractionMethod('voice_confirmed');
      setConfirmedCheck(false);
      setShowReview(true);
      setMessage({
        type: 'info',
        text: res.extracted.extractionNotes || res.extracted.notes || t('reportsVoiceReviewNote'),
      });
    } catch (err) {
      setVoiceError(err instanceof ApiError ? err.message : t('networkError'));
    } finally {
      setParsingVoice(false);
    }
  };

  const updateMeasurement = (param: WaterParamKey, rawVal: string, unit?: string) => {
    const parsed = rawVal.trim() === '' ? null : Number(rawVal);
    setMeasurements((prev) => ({
      ...prev,
      [param]: {
        value: parsed !== null && Number.isFinite(parsed) ? parsed : null,
        unit: unit !== undefined ? unit : prev[param].unit || DEFAULT_UNITS[param],
        confidence: parsed === null ? 'missing' : 'high',
      },
    }));
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePond) return;
    if (!confirmedCheck) {
      setMessage({ type: 'error', text: t('reportsConfirmCheckbox') });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ report: WaterReport }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          pondId: activePond.id,
          testingDate,
          labName: labName.trim(),
          reportRef: reportRef.trim(),
          sourceFileName,
          extractionMethod,
          confirmed: true,
          measurements,
        }),
      });
      onReportsChange([res.report, ...reports]);
      setShowReview(false);
      setMessage({ type: 'success', text: t('reportsSavedMsg') });
      await handleRunAnalysis(res.report.id);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : t('networkError'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRunAnalysis = async (reportId: string) => {
    setAnalyzingId(reportId);
    setMessage(null);
    try {
      const res = await apiRequest<{ analysis: AnalysisResult; warning?: string }>('/api/analysis', {
        method: 'POST',
        body: JSON.stringify({ reportId, language }),
      });
      setActiveAnalysis(res.analysis);
      onAnalysesChange([res.analysis, ...analyses]);
      if (res.warning) {
        setMessage({ type: 'info', text: res.warning });
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : t('networkError'),
      });
    } finally {
      setAnalyzingId(null);
    }
  };

  // Automatically re-generate analysis in the newly selected language without re-uploading
  useEffect(() => {
    if (!activeAnalysis || analyzingId) return;
    if (activeAnalysis.language === language) return;
    const cached = analyses.find(
      (a) => a.reportId === activeAnalysis.reportId && a.language === language
    );
    if (cached) {
      setActiveAnalysis(cached);
      return;
    }
    void handleRunAnalysis(activeAnalysis.reportId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, activeAnalysis?.reportId]);

  const submitAiError = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errorDesc.trim()) return;
    setSendingError(true);
    try {
      await apiRequest('/api/ai-errors', {
        method: 'POST',
        body: JSON.stringify({
          pondId: activePond?.id,
          analysisId: activeAnalysis?.id,
          contextType: 'water_analysis',
          description: errorDesc,
        }),
      });
      setErrorDesc('');
      setErrorModalOpen(false);
      setMessage({ type: 'success', text: t('reportErrorSuccess') });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof ApiError ? err.message : t('networkError') });
    } finally {
      setSendingError(false);
    }
  };

  if (ponds.length === 0) {
    return (
      <div className="max-w-3xl bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-4">
        <FileText className="w-10 h-10 text-[#0E3A63] mx-auto" />
        <h1 className="text-2xl font-bold text-[#0E3A63]">{t('reportsTitle')}</h1>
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

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5 no-print">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('reportsTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('reportsSubtitle')}</p>
      </div>

      {/* SECTION 1: Select Pond */}
      <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3 no-print">
        <h2 className="text-lg font-bold text-[#0E3A63]">{t('reportsSec1SelectPond')}</h2>
        <select
          id="report-pond-select"
          aria-label={t('selectPond')}
          value={activePond?.id || ''}
          onChange={(e) => {
            onSelectPond(e.target.value);
            const latest = analyses.find((a) => a.pondId === e.target.value) || null;
            setActiveAnalysis(latest);
            setShowReview(false);
          }}
          className="w-full max-w-xl min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
        >
          {ponds.map((p) => {
            const v = formatVariety(p.variety, language);
            return (
              <option key={p.id} value={p.id}>
                {p.name} ({p.species === 'shrimp' ? t('shrimp') : t('fish')} — {v.primary})
              </option>
            );
          })}
        </select>
      </section>

      {/* SECTION 2 (Upload / Camera) & SECTION 3 (Manual Entry) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#0E3A63]">{t('reportsSec2Upload')}</h2>
            <p className="text-sm text-[#4A5A6A]">{t('reportsUploadHelp')}</p>
            <p className="text-xs text-[#4A5A6A]">{t('reportsCameraPermissionNote')}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={extracting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold"
            >
              <Upload className="w-5 h-5" />
              <span>{extracting ? t('reportsExtracting') : t('reportsChooseFile')}</span>
            </button>
            <button
              type="button"
              disabled={extracting}
              onClick={handleCameraButtonClick}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold"
            >
              <Camera className="w-5 h-5" />
              <span>{t('reportsCameraBtn')}</span>
            </button>
          </div>
          {showCameraPrompt && (
            <div className="p-3.5 rounded-md bg-[#EEF4FA] border border-[#C6D8EC] space-y-2.5 text-xs sm:text-sm text-[#0E3A63]">
              <p className="font-semibold">
                {language === 'te' ? 'కెమెరా అనుమతి ఎందుకు అవసరం?' : 'Why we need camera access'}
              </p>
              <p className="text-[#4A5A6A]">{t('permCameraDesc')}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void openCamera()}
                  className="min-h-[40px] px-4 rounded bg-[#0E3A63] text-white font-semibold"
                >
                  {language === 'te' ? 'అనుమతించు (Allow)' : 'Allow'}
                </button>
                <button
                  type="button"
                  onClick={handleDenyCamera}
                  className="min-h-[40px] px-4 rounded border border-[#9E1C1C] bg-white text-[#9E1C1C] font-semibold"
                >
                  {language === 'te' ? 'తిరస్కరించు (Deny)' : 'Deny'}
                </button>
              </div>
            </div>
          )}
          {cameraError && (
            <p className="text-xs text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-2.5">
              {cameraError}
            </p>
          )}
        </section>

        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#0E3A63]">{t('reportsSec3Manual')}</h2>
            <p className="text-sm text-[#4A5A6A]">{t('reportsManualHelp')}</p>
          </div>
          <div>
            <button
              type="button"
              onClick={openManualEntry}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[46px] px-5 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold"
            >
              <PenLine className="w-5 h-5" />
              <span>{t('reportsManualEntryBtn')}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Unified Telugu / English Voice Entry Helper */}
      <section className="space-y-2.5 no-print">
        <VoiceRecorderPanel
          language={language}
          title={t('reportsVoiceTitle')}
          description={t('reportsVoiceDesc')}
          placeholder={t('reportsVoicePlaceholder')}
          applyLabel={t('reportsVoiceParse')}
          applying={parsingVoice}
          onApply={handleParseVoiceWaterReport}
        />
        {voiceError && (
          <p className="text-sm text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-2.5">
            {voiceError}
          </p>
        )}
      </section>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded border flex items-start gap-2.5 text-sm sm:text-base no-print ${
            message.type === 'error'
              ? 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
              : message.type === 'warn'
              ? 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
              : message.type === 'success'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : 'bg-[#EEF4FA] border-[#C6D8EC] text-[#0E3A63]'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <span><TranslatedText text={message.text} /></span>
        </div>
      )}

      {/* SECTION 4: Review & Confirm */}
      {showReview && activePond && (
        <form onSubmit={handleSaveReport} className="bg-white border border-[#0E3A63] rounded-md p-5 sm:p-6 space-y-5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-[#0E3A63]">{t('reportsSec4Review')}</h2>
            <span className="text-xs font-medium text-[#4A5A6A]">
              {extractionMethod === 'gemini_vision'
                ? t('reportsExtractedLabel')
                : extractionMethod === 'voice_confirmed'
                  ? t('reportsVoiceExtractedLabel')
                  : t('reportsManualLabel')}
              {sourceFileName ? ` · ${sourceFileName}` : ''}
            </span>
          </div>

          <p className="text-sm text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-3">
            {t('reportsMissingWarning')}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1">{t('reportsTestingDate')}</label>
              <input
                type="date"
                required
                value={testingDate}
                onChange={(e) => setTestingDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">{t('reportsLabName')}</label>
              <input
                type="text"
                value={labName}
                onChange={(e) => setLabName(e.target.value)}
                placeholder={t('reportsLabNamePlaceholder')}
                className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">{t('reportsRefNo')}</label>
              <input
                type="text"
                value={reportRef}
                onChange={(e) => setReportRef(e.target.value)}
                placeholder={t('reportsRefNoPlaceholder')}
                className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PARAM_KEYS.map((key) => {
              const item = measurements[key];
              const isMissing = item.value === null;
              const isLow = item.confidence === 'low';
              return (
                <div
                  key={key}
                  className={`p-3 rounded border ${
                    isMissing || isLow ? 'bg-[#FFF8EB] border-[#E8C170]' : 'bg-[#F7F9FB] border-[#D8E0E8]'
                  }`}
                >
                  <label className="block text-sm font-semibold text-[#14212E] mb-0.5">
                    {paramLabel(key)}
                  </label>
                  <p className="text-xs text-[#4A5A6A] mb-2">
                    {language === 'te' ? WATER_PARAM_HELP[key].te : WATER_PARAM_HELP[key].en}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      value={item.value === null ? '' : String(item.value)}
                      onChange={(e) => updateMeasurement(key, e.target.value)}
                      placeholder="—"
                      className="flex-1 min-w-0 min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white tabular-nums text-base"
                    />
                    <input
                      type="text"
                      value={item.unit || DEFAULT_UNITS[key]}
                      onChange={(e) =>
                        updateMeasurement(key, item.value === null ? '' : String(item.value), e.target.value)
                      }
                      aria-label={`${paramLabel(key)} unit`}
                      className="w-20 min-h-[44px] px-2 rounded border border-[#B9C6D3] bg-white text-sm text-center"
                    />
                  </div>
                  {(isMissing || isLow) && (
                    <p className="text-xs text-[#7A4800] mt-1">
                      {isMissing ? t('statusMissing') : t('reportsLowConfidence')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded bg-[#EEF4FA] border border-[#C6D8EC] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedCheck}
              onChange={(e) => setConfirmedCheck(e.target.checked)}
              className="mt-1 w-5 h-5 accent-[#0E3A63]"
            />
            <span className="text-base font-medium text-[#14212E]">{t('reportsConfirmCheckbox')}</span>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 rounded bg-[#1B6B4A] hover:bg-[#145339] disabled:opacity-60 text-white font-semibold"
            >
              {saving ? t('loading') : t('reportsSaveBtn')}
            </button>
            <button
              type="button"
              onClick={() => setShowReview(false)}
              className="min-h-[48px] px-6 rounded border border-[#B9C6D3] font-semibold hover:bg-[#F2F5F8]"
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      )}

      {/* SIMPLIFIED 5-SECTION WATER ANALYSIS */}
      {activeAnalysis && activePond && (
        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 sm:p-6 space-y-6 print-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6ECF2] pb-4">
            <div>
              <h2 className="text-xl font-bold text-[#0E3A63]">{t('analysisHeading')}</h2>
              <p className="text-sm text-[#4A5A6A] mt-0.5 tabular-nums">
                <TranslatedText text={activePond.name} /> · {activeAnalysis.species === 'shrimp' ? t('shrimp') : t('fish')} ·{' '}
                {activeAnalysis.aiEngine === 'gemini' ? t('analysisEngineGemini') : t('analysisEngineRef')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded border border-[#B9C6D3] text-sm font-semibold hover:bg-[#F2F5F8]"
              >
                <Printer className="w-4 h-4" />
                <span>{t('printPdf')}</span>
              </button>
              <button
                type="button"
                onClick={() => setErrorModalOpen(true)}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded border border-[#D8E0E8] text-sm font-medium text-[#9E1C1C] hover:bg-red-50"
              >
                <Flag className="w-4 h-4" />
                <span>{t('analysisReportErrorBtn')}</span>
              </button>
            </div>
          </div>

          {/* Analysis 1. Overall Result */}
          {(() => {
            const ob = overallBanner(activeAnalysis.overallStatus);
            return (
              <div className="space-y-2">
                <h3 className="text-lg font-bold text-[#14212E]">{t('analysisSec1Overall')}</h3>
                <div className={`p-4 rounded border flex items-start gap-3 ${ob.cls}`}>
                  {ob.icon === 'ok' ? (
                    <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
                  ) : ob.icon === 'warn' ? (
                    <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="font-bold text-base">{ob.text}</p>
                    <p className="text-sm sm:text-base"><TranslatedText text={activeAnalysis.measuredSummary} /></p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Analysis 2. Water Measurements */}
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-[#14212E]">{t('analysisSec2Measurements')}</h3>
            <div className="overflow-x-auto border border-[#D8E0E8] rounded">
              <table className="w-full text-left border-collapse text-sm sm:text-base">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t('parameterLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('measuredLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">
                      {t('referenceLabel')} ({activeAnalysis.species === 'shrimp' ? t('shrimp') : t('fish')})
                    </th>
                    <th className="py-2.5 px-3 font-semibold">{t('statusLabel')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {activeAnalysis.comparisons.map((cmp) => {
                    const sm = statusMeta(cmp.status);
                    return (
                      <tr key={cmp.parameter}>
                        <td className="py-2.5 px-3">
                          <div className="font-medium">{paramLabel(cmp.parameter)}</div>
                          <div className="text-xs text-[#4A5A6A]">
                            {language === 'te' ? WATER_PARAM_HELP[cmp.parameter].te : WATER_PARAM_HELP[cmp.parameter].en}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                          {cmp.measuredValue !== null ? `${cmp.measuredValue} ${cmp.measuredUnit}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-[#4A5A6A] whitespace-nowrap">
                          {cmp.minSafe !== null && cmp.maxSafe !== null
                            ? `${cmp.minSafe}–${cmp.maxSafe} ${cmp.expectedUnit}`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-block px-2 py-0.5 rounded text-xs sm:text-sm font-semibold ${sm.cls}`}>
                            {sm.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[#4A5A6A]"><TranslatedText text={activeAnalysis.referenceSourceNote} /></p>
          </div>

          {/* Analysis 3. Possible Risks & Explanations */}
          <div className="space-y-3 pt-2 border-t border-[#E6ECF2]">
            <h3 className="text-lg font-bold text-[#14212E]">{t('analysisSec3Risks')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#0E3A63]">{t('analysisExplanationsLabel')}</h4>
                <ul className="list-disc pl-5 space-y-1.5 text-base text-[#14212E]">
                  {activeAnalysis.possibleExplanations.map((line, i) => (
                    <li key={i}><TranslatedText text={line} /></li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-semibold text-[#7A4800]">{t('analysisRisksLabel')}</h4>
                <ul className="list-disc pl-5 space-y-1.5 text-base text-[#14212E]">
                  {activeAnalysis.possibleRisks.map((line, i) => (
                    <li key={i}><TranslatedText text={line} /></li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Analysis 4. Suggested Next Steps */}
          <div className="space-y-2 pt-2 border-t border-[#E6ECF2]">
            <h3 className="text-lg font-bold text-[#14212E]">{t('analysisSec4NextSteps')}</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-base text-[#14212E]">
              {activeAnalysis.suggestedNextSteps.map((line, i) => (
                <li key={i}><TranslatedText text={line} /></li>
              ))}
            </ul>
            {activeAnalysis.missingInfoQuestions.length > 0 && (
              <div className="pt-2 space-y-1">
                <h4 className="text-sm font-semibold text-[#4A5A6A]">{t('analysisMissingTitle')}</h4>
                <ul className="list-disc pl-5 space-y-1 text-sm text-[#4A5A6A]">
                  {activeAnalysis.missingInfoQuestions.map((q, i) => (
                    <li key={i}><TranslatedText text={q} /></li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Analysis 5. Contact an Expert */}
          <div className="space-y-2 pt-2 border-t border-[#E6ECF2]">
            <h3 className="text-lg font-bold text-[#14212E]">{t('analysisSec5Expert')}</h3>
            <div
              className={`p-4 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                activeAnalysis.expertEscalation.urgency === 'urgent'
                  ? 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
                  : activeAnalysis.expertEscalation.recommended
                  ? 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
                  : 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {activeAnalysis.expertEscalation.recommended ? (
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <p className="text-sm sm:text-base"><TranslatedText text={activeAnalysis.expertEscalation.reason} /></p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0 no-print">
                <button
                  type="button"
                  onClick={() => onNavigate('labs')}
                  className="min-h-[42px] px-4 rounded bg-white border border-current text-sm font-semibold whitespace-nowrap"
                >
                  {t('navLabs')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="min-h-[42px] px-4 rounded bg-white border border-current text-sm font-semibold whitespace-nowrap"
                >
                  {t('navAssistant')}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#4A5A6A] pt-2 border-t border-[#E6ECF2]">
            {t('analysisNoDosageNote')}
          </p>
        </section>
      )}

      {/* SECTION 5: Saved Reports */}
      <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3 no-print">
        <div>
          <h2 className="text-lg font-bold text-[#0E3A63]">{t('reportsSec5Saved')}</h2>
          <p className="text-sm text-[#4A5A6A]">{t('reportsOldNote')}</p>
        </div>

        {pondReports.length === 0 ? (
          <p className="text-base text-[#4A5A6A] py-2">{t('dashNoReports')}</p>
        ) : (
          <div className="divide-y divide-[#E6ECF2]">
            {pondReports.map((rep) => (
              <div key={rep.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-base text-[#14212E]">
                    <TranslatedText text={rep.labName} /> · <span className="tabular-nums">{rep.reportRef}</span>
                  </p>
                  <p className="text-sm text-[#4A5A6A] tabular-nums">
                    {t('reportsTestingDate')}: {rep.testingDate} · pH {rep.measurements.ph.value ?? '—'} · DO{' '}
                    {rep.measurements.dissolvedOxygen.value ?? '—'} mg/L · NH₃ {rep.measurements.ammonia.value ?? '—'} mg/L
                  </p>
                </div>
                <button
                  type="button"
                  disabled={analyzingId === rep.id}
                  onClick={() => handleRunAnalysis(rep.id)}
                  className="min-h-[42px] px-4 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  {analyzingId === rep.id ? t('reportsAnalyzing') : t('reportsRunAnalysis')}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Report Incorrect AI Output Modal */}
      {errorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 no-print">
          <form
            onSubmit={submitAiError}
            className="bg-white border border-[#D8E0E8] rounded-md max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0E3A63]">{t('reportErrorModalTitle')}</h2>
              <button
                type="button"
                onClick={() => setErrorModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded hover:bg-[#F2F5F8]"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('reportErrorDescLabel')}</label>
              <textarea
                rows={4}
                required
                value={errorDesc}
                onChange={(e) => setErrorDesc(e.target.value)}
                className="w-full p-3 rounded border border-[#B9C6D3] text-base"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setErrorModalOpen(false)}
                className="min-h-[44px] px-4 rounded border border-[#B9C6D3] font-semibold"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={sendingError}
                className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold"
              >
                {sendingError ? t('loading') : t('reportErrorSubmit')}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Camera Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 no-print">
          <div className="bg-white border border-[#D8E0E8] rounded-md max-w-lg w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0E3A63]">{t('reportsCameraTitle')}</h2>
                <p className="text-xs text-[#4A5A6A] mt-0.5">{t('permCameraDesc')}</p>
              </div>
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded hover:bg-[#F2F5F8]"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-black rounded overflow-hidden aspect-[4/3]">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[44px] px-4 rounded border border-[#B9C6D3] font-semibold"
              >
                {t('reportsCameraCancel')}
              </button>
              <button
                type="button"
                onClick={captureAndReadCamera}
                className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold"
              >
                {t('reportsCameraCapture')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
