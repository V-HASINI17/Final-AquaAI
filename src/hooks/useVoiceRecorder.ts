import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';
import type { Language } from '../../shared/types';

export type VoiceRecorderState =
  | 'idle'
  | 'permission_requested'
  | 'permission_granted'
  | 'denied'
  | 'unavailable'
  | 'recording'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type VoiceMode = 'idle' | 'server_whisper' | 'browser_speech';

export type PermissionDetail = 'unknown' | 'prompt' | 'granted' | 'denied' | 'insecure' | 'unsupported' | 'no_device' | 'busy';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const MAX_RECORDING_SECONDS = 60;
const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function getPreferredMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore browser quirks
    }
  }
  return '';
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function isLocalhostHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
}

export function getBrowserSettingsGuidance(language: Language): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const isAndroid = ua.includes('android');
  const isSafari = ua.includes('safari') && !ua.includes('chrome') && !ua.includes('android');
  const isFirefox = ua.includes('firefox');

  if (language === 'te') {
    if (isAndroid) {
      return 'Android Chrome లో: అడ్రస్ బార్ పక్కన ఉన్న తాళం/సైట్ సెట్టింగ్స్ గుర్తును నొక్కండి → అనుమతులు (Permissions) → మైక్రోఫోన్ → అనుమతించు (Allow) ఎంచుకోండి.';
    }
    if (isSafari) {
      return 'Safari లో: సెట్టింగ్స్ → Websites → Microphone లో ఈ సైట్‌కు Allow ఎంచుకోండి.';
    }
    if (isFirefox) {
      return 'Firefox లో: అడ్రస్ బార్‌లోని మైక్రోఫోన్/తాళం గుర్తును నొక్కి మైక్రోఫోన్ అనుమతి ఇవ్వండి.';
    }
    return 'బ్రౌజర్ అడ్రస్ బార్‌లోని తాళం/సైట్ సెట్టింగ్స్ గుర్తును నొక్కండి → Microphone → Allow ఎంచుకుని మళ్లీ ప్రయత్నించండి.';
  }
  if (isAndroid) {
    return 'On Android Chrome: tap the lock/tune icon next to the address bar → Permissions → Microphone → Allow.';
  }
  if (isSafari) {
    return 'On Safari: open Settings → Websites → Microphone and set this site to Allow.';
  }
  if (isFirefox) {
    return 'On Firefox: click the lock/microphone icon in the address bar and allow microphone access.';
  }
  return 'Click the lock or site-settings icon in your browser address bar → Microphone → Allow, then retry.';
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface UseVoiceRecorderOptions {
  language: Language;
  preferServer?: boolean;
  onTranscriptReady?: (text: string) => void;
}

export function useVoiceRecorder({ language, preferServer = true, onTranscriptReady }: UseVoiceRecorderOptions) {
  const [state, setState] = useState<VoiceRecorderState>('idle');
  const [permissionDetail, setPermissionDetail] = useState<PermissionDetail>('unknown');
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('idle');
  const [durationSec, setDurationSec] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [serverTranscriptionAvailable, setServerTranscriptionAvailable] = useState<boolean | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const cancelFlagRef = useRef(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const mimeTypeRef = useRef('');
  const speechTranscriptRef = useRef('');
  const onTranscriptReadyRef = useRef(onTranscriptReady);

  useEffect(() => {
    onTranscriptReadyRef.current = onTranscriptReady;
  }, [onTranscriptReady]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseMediaTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => {
          track.stop();
        });
      } catch {
        // Ignore cleanup failures
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const releaseSpeechRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore cleanup failures
      }
      recognitionRef.current = null;
    }
  }, []);

  const fullCleanup = useCallback(() => {
    stopTimer();
    releaseSpeechRecognition();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.onerror = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    releaseMediaTracks();
  }, [releaseMediaTracks, releaseSpeechRecognition, stopTimer]);

  // Monitor browser permission state changes cleanly
  useEffect(() => {
    mountedRef.current = true;
    let statusObj: PermissionStatus | null = null;
    const handleChange = () => {
      if (!mountedRef.current || !statusObj) return;
      const perm = statusObj.state;
      setPermissionDetail(perm);
      setState((prev) => {
        if (perm === 'granted' && prev === 'denied') {
          setErrorMessage('');
          setNoticeMessage(
            language === 'te'
              ? 'మైక్రోఫోన్ అనుమతి మళ్లీ లభించింది. ఇప్పుడు మాట్లాడటానికి బటన్ నొక్కండి.'
              : 'Microphone permission is now allowed. Tap Start Speaking to record.'
          );
          return 'permission_granted';
        }
        if (perm === 'denied' && (prev === 'permission_granted' || prev === 'idle')) {
          return 'denied';
        }
        return prev;
      });
    };

    if (typeof window !== 'undefined' && (!window.isSecureContext && !isLocalhostHost())) {
      setPermissionDetail('insecure');
    } else if (typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia && !getSpeechRecognitionCtor()) {
      setPermissionDetail('unsupported');
    } else if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => {
          if (!mountedRef.current) return;
          statusObj = res;
          setPermissionDetail(res.state);
          if (res.state === 'denied') {
            setState((prev) => (prev === 'idle' ? 'denied' : prev));
          }
          res.onchange = handleChange;
        })
        .catch(() => {
          // Safari/some WebViews do not support querying microphone permission
        });
    }

    return () => {
      mountedRef.current = false;
      cancelFlagRef.current = true;
      if (statusObj) statusObj.onchange = null;
      fullCleanup();
    };
  }, [fullCleanup, language]);

  const startTimer = useCallback(
    (onMaxReached: () => void) => {
      stopTimer();
      setDurationSec(0);
      const startedAt = Date.now();
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        if (!mountedRef.current) return;
        setDurationSec(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          onMaxReached();
        }
      }, 500);
    },
    [stopTimer]
  );

  const startBrowserSpeech = useCallback((): boolean => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;
    try {
      releaseSpeechRecognition();
      speechTranscriptRef.current = '';
      const rec = new Ctor();
      rec.lang = language === 'te' ? 'te-IN' : 'en-IN';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        if (!mountedRef.current || cancelFlagRef.current) return;
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const chunk = event.results[i]?.[0]?.transcript || '';
          if (event.results[i]?.isFinal) {
            finalText += `${chunk} `;
          } else {
            interimText += `${chunk} `;
          }
        }
        const combined = `${finalText}${interimText}`.replace(/\s+/g, ' ').trim();
        speechTranscriptRef.current = combined;
        setTranscript(combined);
      };

      rec.onerror = (ev) => {
        if (!mountedRef.current || cancelFlagRef.current) return;
        stopTimer();
        releaseSpeechRecognition();
        busyRef.current = false;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setPermissionDetail('denied');
          setState('denied');
          setErrorMessage(
            language === 'te'
              ? 'మైక్రోఫోన్ అనుమతి తిరస్కరించబడింది. దయచేసి బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతి ఇవ్వండి లేదా టైప్ చేయండి.'
              : 'Microphone permission was denied. Please enable it in browser settings or type manually.'
          );
          return;
        }
        if (ev.error === 'audio-capture') {
          setPermissionDetail('no_device');
          setState('unavailable');
          setErrorMessage(
            language === 'te'
              ? 'మైక్రోఫోన్ అందుబాటులో లేదు. మైక్రోఫోన్ కనెక్ట్ అయి ఉందో లేదో తనిఖీ చేయండి.'
              : 'No microphone was found on this device. You can type your entry below.'
          );
          return;
        }
        if (ev.error === 'no-speech') {
          setState('failed');
          setErrorMessage(
            language === 'te'
              ? 'మాటలు వినిపించలేదు. మైక్రోఫోన్‌కు దగ్గరగా స్పష్టంగా మాట్లాడి మళ్లీ ప్రయత్నించండి.'
              : 'No clear speech was detected. Please speak closer to the microphone and try again.'
          );
          return;
        }
        if (ev.error === 'aborted') {
          setState('cancelled');
          return;
        }
        setState('failed');
        setErrorMessage(
          language === 'te'
            ? 'వాయిస్ గుర్తింపులో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి లేదా టైప్ చేయండి.'
            : 'Voice recognition could not finish. Please try again or type manually.'
        );
      };

      rec.onend = () => {
        if (!mountedRef.current) return;
        stopTimer();
        recognitionRef.current = null;
        busyRef.current = false;
        if (cancelFlagRef.current) {
          setState('cancelled');
          return;
        }
        const captured = speechTranscriptRef.current.trim();
        setState((prev) => {
          if (prev === 'denied' || prev === 'unavailable' || prev === 'failed' || prev === 'cancelled') {
            return prev;
          }
          if (captured) {
            setNoticeMessage(
              language === 'te'
                ? 'బ్రౌజర్ వాయిస్ గుర్తింపు పూర్తయింది. దయచేసి టెక్స్ట్‌ను పరిశీలించి మార్చుకోండి.'
                : 'Captured via browser voice recognition. Please review and edit the text before using it.'
            );
            onTranscriptReadyRef.current?.(captured);
            return 'completed';
          }
          setErrorMessage(
            language === 'te'
              ? 'మాటలు స్పష్టంగా నమోదు కాలేదు. మళ్లీ ప్రయత్నించండి లేదా టైప్ చేయండి.'
              : 'No speech was captured. Please try again or type manually.'
          );
          return 'failed';
        });
      };

      recognitionRef.current = rec;
      setVoiceMode('browser_speech');
      setState('recording');
      setErrorMessage('');
      setNoticeMessage(
        language === 'te'
          ? 'బ్రౌజర్ వాయిస్ గుర్తింపుతో వింటున్నాము... స్పష్టంగా మాట్లాడండి.'
          : 'Listening using browser voice recognition... speak clearly.'
      );
      rec.start();
      startTimer(() => {
        try {
          recognitionRef.current?.stop();
        } catch {
          // Ignore
        }
      });
      return true;
    } catch {
      releaseSpeechRecognition();
      return false;
    }
  }, [language, releaseSpeechRecognition, startTimer, stopTimer]);

  const stopRecording = useCallback(() => {
    stopTimer();
    if (recognitionRef.current) {
      try {
        setState('processing');
        recognitionRef.current.stop();
      } catch {
        releaseSpeechRecognition();
        busyRef.current = false;
      }
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        setState('processing');
        mediaRecorderRef.current.stop();
      } catch {
        fullCleanup();
        busyRef.current = false;
        setState('failed');
      }
      return;
    }
    busyRef.current = false;
  }, [fullCleanup, releaseSpeechRecognition, stopTimer]);

  const cancelRecording = useCallback(() => {
    cancelFlagRef.current = true;
    fullCleanup();
    busyRef.current = false;
    setDurationSec(0);
    setErrorMessage('');
    setNoticeMessage(
      language === 'te' ? 'రికార్డింగ్ రద్దు చేయబడింది.' : 'Recording cancelled.'
    );
    setState('cancelled');
  }, [fullCleanup, language]);

  const processAudioBlob = useCallback(
    async (blob: Blob, mimeType: string) => {
      if (cancelFlagRef.current || !mountedRef.current) {
        busyRef.current = false;
        return;
      }
      if (blob.size < 400) {
        busyRef.current = false;
        setState('failed');
        setErrorMessage(
          language === 'te'
            ? 'రికార్డింగ్ చాలా చిన్నదిగా ఉంది. కనీసం 1–2 సెకన్లు మాట్లాడండి.'
            : 'Recording was too short. Please speak for at least 1–2 seconds.'
        );
        return;
      }
      setState('processing');
      setErrorMessage('');
      setNoticeMessage('');
      try {
        const audioBase64 = await blobToBase64(blob);
        if (cancelFlagRef.current || !mountedRef.current) {
          busyRef.current = false;
          return;
        }
        const res = await apiRequest<{ configured?: boolean; transcript?: string; error?: string }>(
          '/api/voice/transcribe',
          {
            method: 'POST',
            body: JSON.stringify({
              audioBase64,
              mimeType: mimeType || 'audio/webm',
              language,
            }),
          }
        );
        if (cancelFlagRef.current || !mountedRef.current) {
          busyRef.current = false;
          return;
        }
        const cleanText = (res.transcript || '').trim();
        if (!cleanText) {
          setState('failed');
          setErrorMessage(
            language === 'te'
              ? 'స్పష్టమైన మాటలు వినిపించలేదు. మళ్లీ ప్రయత్నించండి.'
              : 'No clear speech was detected. Please try again.'
          );
          busyRef.current = false;
          return;
        }
        setServerTranscriptionAvailable(true);
        setTranscript(cleanText);
        setState('completed');
        setNoticeMessage(
          language === 'te'
            ? 'గుర్తించిన సమాచారాన్ని పరిశీలించి అవసరమైతే మార్చుకోండి.'
            : 'Transcription ready. Please review and edit the text before using it.'
        );
        onTranscriptReadyRef.current?.(cleanText);
      } catch (err) {
        if (cancelFlagRef.current || !mountedRef.current) {
          busyRef.current = false;
          return;
        }
        const status = (err as { status?: number })?.status;
        const msg = err instanceof Error ? err.message : '';
        if (status === 503) {
          setServerTranscriptionAvailable(false);
          const hasBrowserSr = Boolean(getSpeechRecognitionCtor());
          setState('failed');
          setErrorMessage(
            hasBrowserSr
              ? language === 'te'
                ? 'సర్వర్ ఆడియో సేవ ఇంకా సిద్ధంగా లేదు. బ్రౌజర్ వాయిస్ గుర్తింపుతో మళ్లీ ప్రయత్నించండి.'
                : 'Server audio transcription is not configured yet. Tap Start Speaking again to use browser voice recognition, or type manually.'
              : language === 'te'
              ? 'వాయిస్ మార్పిడి సేవ ప్రస్తుతం సిద్ధంగా లేదు. దయచేసి టైప్ చేయండి.'
              : 'Voice transcription is not configured right now. Please type manually.'
          );
        } else {
          setState('failed');
          setErrorMessage(
            msg ||
              (language === 'te'
                ? 'ఆడియోను టెక్స్ట్‌గా మార్చలేకపోయాము. మళ్లీ ప్రయత్నించండి.'
                : 'Could not transcribe audio. Please try again or type manually.')
          );
        }
      } finally {
        busyRef.current = false;
      }
    },
    [language]
  );

  const startRecording = useCallback(async () => {
    if (busyRef.current || state === 'recording' || state === 'processing' || state === 'permission_requested') {
      return;
    }

    if (typeof window === 'undefined') return;
    if (!window.isSecureContext && !isLocalhostHost()) {
      setPermissionDetail('insecure');
      setState('unavailable');
      setErrorMessage(
        language === 'te'
          ? 'మైక్రోఫోన్ పనిచేయడానికి సురక్షిత HTTPS కనెక్షన్ (లేదా localhost) అవసరం. దయచేసి టైప్ చేయండి.'
          : 'Microphone access requires a secure HTTPS connection (or localhost). You can type manually instead.'
      );
      return;
    }

    const canGetUserMedia = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
    const hasSpeechRec = Boolean(getSpeechRecognitionCtor());

    if (!canGetUserMedia && !hasSpeechRec) {
      setPermissionDetail('unsupported');
      setState('unavailable');
      setErrorMessage(
        language === 'te'
          ? 'ఈ బ్రౌజర్ మైక్రోఫోన్ వాయిస్ ఇన్‌పుట్‌కు మద్దతు ఇవ్వదు. దయచేసి Chrome/Edge వాడండి లేదా టైప్ చేయండి.'
          : 'This browser does not support microphone voice input. Please use Chrome/Edge or type manually.'
      );
      return;
    }

    busyRef.current = true;
    cancelFlagRef.current = false;
    setErrorMessage('');
    setNoticeMessage('');
    setState('permission_requested');

    // If server transcription is already known unavailable (503) or MediaRecorder missing, go directly via SpeechRecognition
    const shouldUseBrowserDirect =
      hasSpeechRec && (!preferServer || serverTranscriptionAvailable === false || !hasMediaRecorder);

    if (canGetUserMedia) {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        busyRef.current = false;
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setPermissionDetail('denied');
          setState('denied');
          setErrorMessage(
            language === 'te'
              ? 'మైక్రోఫోన్ అనుమతి ఇవ్వలేదు. అనుమతి లేకుండా రికార్డింగ్ ప్రారంభించము. మీరు టైప్ కూడా చేయవచ్చు.'
              : 'Microphone access was denied or dismissed. Recording will not start without your permission. You can retry after allowing it or type manually.'
          );
          return;
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setPermissionDetail('no_device');
          setState('unavailable');
          setErrorMessage(
            language === 'te'
              ? 'ఈ పరికరంలో మైక్రోఫోన్ కనుగొనబడలేదు. దయచేసి టైప్ చేయండి.'
              : 'No microphone was found on this device. Please type manually.'
          );
          return;
        }
        if (name === 'NotReadableError' || name === 'TrackStartError') {
          setPermissionDetail('busy');
          setState('unavailable');
          setErrorMessage(
            language === 'te'
              ? 'మైక్రోఫోన్‌ను మరొక యాప్ ఉపయోగిస్తోంది లేదా అందుబాటులో లేదు. దాన్ని మూసి మళ్లీ ప్రయత్నించండి.'
              : 'The microphone is busy in another app or restricted by your device. Close other audio apps and try again.'
          );
          return;
        }
        setState('failed');
        setErrorMessage(
          language === 'te'
            ? 'మైక్రోఫోన్‌ను ప్రారంభించలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి లేదా టైప్ చేయండి.'
            : 'Could not start the microphone. Please try again or type manually.'
        );
        return;
      }

      if (!mountedRef.current || cancelFlagRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        busyRef.current = false;
        return;
      }

      setPermissionDetail('granted');
      setState('permission_granted');

      if (shouldUseBrowserDirect) {
        // Release the probe stream right away so SpeechRecognition can claim the mic cleanly on Android Chrome
        stream.getTracks().forEach((t) => t.stop());
        const started = startBrowserSpeech();
        if (!started) {
          busyRef.current = false;
          setState('unavailable');
          setErrorMessage(
            language === 'te'
              ? 'వాయిస్ గుర్తింపు ప్రారంభించలేకపోయాము. దయచేసి టైప్ చేయండి.'
              : 'Could not start voice recognition. Please type manually.'
          );
        }
        return;
      }

      if (!hasMediaRecorder) {
        stream.getTracks().forEach((t) => t.stop());
        busyRef.current = false;
        setPermissionDetail('unsupported');
        setState('unavailable');
        setErrorMessage(
          language === 'te'
            ? 'ఈ బ్రౌజర్ ఆడియో రికార్డింగ్‌కు మద్దతు ఇవ్వదు. దయచేసి టైప్ చేయండి.'
            : 'This browser does not support audio recording. Please type manually.'
        );
        return;
      }

      try {
        const chosenMime = getPreferredMimeType();
        mimeTypeRef.current = chosenMime || 'audio/webm';
        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        mediaStreamRef.current = stream;
        mediaRecorderRef.current = recorder;
        chunksRef.current = [];

        recorder.ondataavailable = (ev: BlobEvent) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };

        recorder.onerror = () => {
          if (!mountedRef.current) return;
          fullCleanup();
          busyRef.current = false;
          setState('failed');
          setErrorMessage(
            language === 'te'
              ? 'రికార్డింగ్ సమయంలో సమస్య వచ్చింది. మళ్లీ ప్రయత్నించండి.'
              : 'Recording stopped unexpectedly. Please try again.'
          );
        };

        recorder.onstop = () => {
          stopTimer();
          const finalMime = recorder.mimeType || mimeTypeRef.current || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: finalMime });
          chunksRef.current = [];
          mediaRecorderRef.current = null;
          releaseMediaTracks();

          if (!mountedRef.current || cancelFlagRef.current) {
            busyRef.current = false;
            return;
          }
          void processAudioBlob(blob, finalMime);
        };

        setVoiceMode('server_whisper');
        setState('recording');
        recorder.start(250);
        startTimer(() => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        });
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        releaseMediaTracks();
        if (hasSpeechRec) {
          const started = startBrowserSpeech();
          if (started) return;
        }
        busyRef.current = false;
        setState('failed');
        setErrorMessage(
          language === 'te'
            ? 'ఆడియో రికార్డింగ్ ప్రారంభించలేకపోయాము. దయచేసి టైప్ చేయండి.'
            : 'Could not start audio recording. Please try again or type manually.'
        );
      }
      return;
    }

    // Last resort: browser SpeechRecognition directly
    const started = startBrowserSpeech();
    if (!started) {
      busyRef.current = false;
      setPermissionDetail('unsupported');
      setState('unavailable');
    }
  }, [
    fullCleanup,
    language,
    preferServer,
    processAudioBlob,
    releaseMediaTracks,
    serverTranscriptionAvailable,
    startBrowserSpeech,
    startTimer,
    state,
    stopTimer,
  ]);

  const resetFeedback = useCallback(() => {
    setErrorMessage('');
    setNoticeMessage('');
    if (state === 'completed' || state === 'failed' || state === 'cancelled') {
      setState('idle');
    }
  }, [state]);

  const clearAll = useCallback(() => {
    setTranscript('');
    setErrorMessage('');
    setNoticeMessage('');
    setDurationSec(0);
    if (state !== 'recording' && state !== 'processing') {
      setState('idle');
    }
  }, [state]);

  return {
    state,
    permissionDetail,
    voiceMode,
    durationSec,
    maxDurationSec: MAX_RECORDING_SECONDS,
    transcript,
    setTranscript,
    errorMessage,
    noticeMessage,
    serverTranscriptionAvailable,
    isRecording: state === 'recording',
    isProcessing: state === 'processing',
    isRequestingPermission: state === 'permission_requested',
    settingsGuidance: getBrowserSettingsGuidance(language),
    startRecording,
    stopRecording,
    cancelRecording,
    resetFeedback,
    clearAll,
  };
}
