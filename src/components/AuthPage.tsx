import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MapPin,
  Map as MapIcon,
  Mic,
  Camera,
  Bell,
  Smartphone,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { AquaLogo } from './PortalLayout';
import { LocationSelector, type LocationValue } from './LocationSelector';
import { apiRequest, sendOtpApi, verifyOtpApi } from '../api/client';
import type { Language, User } from '../../shared/types';

import {
  loadPermissions,
  savePermissions,
  type DevicePermissions,
  type PermKey,
  type PermStatus,
} from '../utils/permissions';

interface AuthPageProps {
  onAuthenticated: (token: string, user: User, isDemo: boolean) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const { language, setLanguage, t } = useLanguage();

  // Official sequential top-left permission prompt shown alongside Sign In / Sign Up
  const [perms, setPerms] = useState<DevicePermissions>(() => loadPermissions());
  const [showPermGate, setShowPermGate] = useState<boolean>(() => !loadPermissions().prompted);
  const [permStepIndex, setPermStepIndex] = useState<number>(0);
  const [permBusy, setPermBusy] = useState<PermKey | 'all' | null>(null);
  const [permError, setPermError] = useState<string | null>(null);

  const PERM_ORDER: PermKey[] = ['audio', 'location', 'maps', 'camera', 'notifications'];

  // Auth form tabs & status
  const [tab, setTab] = useState<'login' | 'register' | 'admin' | 'forgot'>('login');
  const [loginMode, setLoginMode] = useState<'otp' | 'password'>('otp');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Password visibility
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [showRegPw, setShowRegPw] = useState(false);
  const [showAdminPw, setShowAdminPw] = useState(false);

  // Login fields
  const [loginMobile, setLoginMobile] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginOtp, setLoginOtp] = useState('');
  const [loginMasked, setLoginMasked] = useState('');
  const [loginPreviewCode, setLoginPreviewCode] = useState<string | null>(null);
  const [loginCooldown, setLoginCooldown] = useState(0);

  // Register fields
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regOtp, setRegOtp] = useState('');
  const [regOtpVerified, setRegOtpVerified] = useState(false);
  const [regMasked, setRegMasked] = useState('');
  const [regPreviewCode, setRegPreviewCode] = useState<string | null>(null);
  const [regCooldown, setRegCooldown] = useState(0);
  const [regLocation, setRegLocation] = useState<LocationValue>({
    state: 'Andhra Pradesh',
    district: '',
    locality: '',
  });
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regLang, setRegLang] = useState<Language>(language);

  // Forgot password fields (OTP verified)
  const [forgotMobile, setForgotMobile] = useState('');
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotOtpVerified, setForgotOtpVerified] = useState(false);
  const [forgotMasked, setForgotMasked] = useState('');
  const [forgotPreviewCode, setForgotPreviewCode] = useState<string | null>(null);
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotConfirmPw, setForgotConfirmPw] = useState('');

  // Register verification token (from server OTP verify)
  const [regVerifyToken, setRegVerifyToken] = useState<string>('');
  const [forgotVerifyToken, setForgotVerifyToken] = useState<string>('');

  // Admin fields
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);

  useEffect(() => {
    setRegLang(language);
  }, [language]);

  useEffect(() => {
    apiRequest<{ configured: boolean }>('/api/auth/admin-status')
      .then((res) => setAdminConfigured(Boolean(res.configured)))
      .catch(() => {});
  }, []);

  // Countdown timers for OTP resend cooldown
  useEffect(() => {
    const id = window.setInterval(() => {
      setLoginCooldown((v) => (v > 0 ? v - 1 : 0));
      setRegCooldown((v) => (v > 0 ? v - 1 : 0));
      setForgotCooldown((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // ------------------------------------------------------------------
  // PRE-AUTH PERMISSION HELPERS (ALLOW / ALLOW WHILE USING APP / DENY)
  // ------------------------------------------------------------------
  const updatePerms = (patch: Partial<DevicePermissions>) => {
    setPerms((prev) => {
      const next = { ...prev, ...patch };
      savePermissions(next);
      return next;
    });
  };

  const requestLocationPermission = (mode: 'allow' | 'while_using'): Promise<PermStatus> => {
    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        updatePerms({ location: 'denied' });
        setPermError(t('permLocationUnavailable'));
        resolve('denied');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        () => {
          updatePerms({ location: mode });
          resolve(mode);
        },
        () => {
          updatePerms({ location: 'denied' });
          setPermError(
            language === 'te'
              ? 'లొకేషన్ అనుమతి బ్రౌజర్‌లో నిరాకరించబడింది. మీరు జిల్లాను చేతితో ఎంచుకోవచ్చు.'
              : 'Location permission was blocked by the browser. You can still select your district manually.'
          );
          resolve('denied');
        },
        { enableHighAccuracy: false, timeout: 8000 }
      );
    });
  };

  const requestMapsPermission = async (mode: 'allow' | 'while_using'): Promise<PermStatus> => {
    // Respect already-denied location permission without re-prompting the browser
    if (perms.location === 'denied') {
      updatePerms({ maps: mode });
      return mode;
    }
    if (perms.location === 'allow' || perms.location === 'while_using') {
      updatePerms({ maps: mode });
      return mode;
    }
    const locStatus = await requestLocationPermission(mode);
    updatePerms({ maps: locStatus, location: locStatus });
    return locStatus;
  };

  const requestAudioPermission = async (mode: 'allow' | 'while_using'): Promise<PermStatus> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      updatePerms({ audio: 'denied' });
      setPermError(t('permMicUnsupported'));
      return 'denied';
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      updatePerms({ audio: mode });
      return mode;
    } catch {
      updatePerms({ audio: 'denied' });
      setPermError(
        language === 'te'
          ? 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. మీరు వివరాలను టైప్ చేసి నమోదు చేయవచ్చు.'
          : 'Microphone permission was denied. You can still type all form entries manually.'
      );
      return 'denied';
    }
  };

  const requestCameraPermission = async (mode: 'allow' | 'while_using'): Promise<PermStatus> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      updatePerms({ camera: 'denied' });
      setPermError(
        language === 'te'
          ? 'కెమెరా ప్రత్యక్ష అనుమతి ఈ పరికరంలో లేదు — ఫైల్ అప్‌లోడ్ (PDF/JPG/PNG) ద్వారా నివేదికలు పంపవచ్చు.'
          : 'Direct camera access is unavailable on this device — you can still upload PDF/JPG/PNG reports.'
      );
      return 'denied';
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      updatePerms({ camera: mode });
      return mode;
    } catch {
      updatePerms({ camera: 'denied' });
      setPermError(
        language === 'te'
          ? 'కెమెరా అనుమతి నిరాకరించబడింది. నీటి నివేదికలను ఫైల్ అప్‌లోడ్ ద్వారా సమర్పించవచ్చు.'
          : 'Camera permission was denied. You can still submit water reports via file upload.'
      );
      return 'denied';
    }
  };

  const requestNotificationPermission = async (mode: 'allow' | 'while_using'): Promise<PermStatus> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      updatePerms({ notifications: 'denied' });
      setPermError(
        language === 'te'
          ? 'ఈ బ్రౌజర్‌లో నోటిఫికేషన్‌లు అందుబాటులో లేవు. యాప్‌లోపల హెచ్చరికలు ఎప్పుడూ కనిపిస్తాయి.'
          : 'Browser notifications are unavailable here. In-app weather and pond alerts remain active.'
      );
      return 'denied';
    }
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        updatePerms({ notifications: mode });
        return mode;
      }
      updatePerms({ notifications: 'denied' });
      return 'denied';
    } catch {
      updatePerms({ notifications: 'denied' });
      return 'denied';
    }
  };

  const advancePermStep = () => {
    setPermStepIndex((prev) => {
      const next = prev + 1;
      if (next >= PERM_ORDER.length) {
        updatePerms({ prompted: true });
        setShowPermGate(false);
        return 0;
      }
      return next;
    });
  };

  const handlePermissionChoice = async (
    kind: PermKey,
    choice: 'allow' | 'while_using' | 'denied'
  ) => {
    setPermError(null);
    if (choice === 'denied') {
      updatePerms({ [kind]: 'denied' } as Partial<DevicePermissions>);
      advancePermStep();
      return;
    }
    setPermBusy(kind);
    if (kind === 'location') await requestLocationPermission(choice);
    else if (kind === 'maps') await requestMapsPermission(choice);
    else if (kind === 'audio') await requestAudioPermission(choice);
    else if (kind === 'camera') await requestCameraPermission(choice);
    else await requestNotificationPermission(choice);
    setPermBusy(null);
    advancePermStep();
  };

  const handleContinueToAuth = () => {
    updatePerms({ prompted: true });
    setShowPermGate(false);
    setPermStepIndex(0);
    setPermError(null);
    setSuccess(null);
  };

  // ------------------------------------------------------------------
  // OTP API HELPERS
  // ------------------------------------------------------------------
  const normalizeMobile = (raw: string) => raw.replace(/[^0-9]/g, '').slice(-10);

  // ------------------------------------------------------------------
  // FARMER SIGN IN (OTP & PASSWORD)
  // ------------------------------------------------------------------
  const handleSendLoginOtp = async () => {
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(loginMobile);
    if (clean.length !== 10) {
      setError(t('authErrInvalidMobile'));
      return;
    }
    setLoading(true);
    try {
      const data = await sendOtpApi(clean, 'login');
      setLoginOtpSent(true);
      setLoginMasked(data.maskedMobile);
      setLoginPreviewCode(data.verificationCode || null);
      setLoginCooldown(data.resendAfterSec || 30);
      setLoginOtp('');
      setSuccess(
        data.smsDelivered
          ? `${t('authOtpSentTo')} ${data.maskedMobile}`
          : language === 'te'
          ? `SMS గేట్‌వే కాన్ఫిగర్ చేయబడలేదు (డెమో/టెస్ట్ ధృవీకరణ మోడ్). SMS పంపబడలేదు — దిగువ చూపిన తాత్కాలిక కోడ్‌ను ఉపయోగించండి.`
          : `SMS gateway is not configured (verification/demo mode). No real SMS was sent — use the temporary code shown below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('networkError'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(loginMobile);
    if (loginOtp.replace(/[^0-9]/g, '').length !== 6) {
      setError(t('authOtpInvalidErr'));
      return;
    }
    setLoading(true);
    try {
      const verified = await verifyOtpApi(clean, 'login', loginOtp);
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/otp/login', {
        method: 'POST',
        body: JSON.stringify({ mobile: clean, verificationToken: verified.verificationToken }),
      });
      onAuthenticated(res.token, res.user, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authOtpInvalidErr'));
    } finally {
      setLoading(false);
    }
  };

  const handleFarmerPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(loginMobile);
    if (clean.length !== 10) {
      setError(t('authErrInvalidMobile'));
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile: clean, password: loginPassword }),
      });
      onAuthenticated(res.token, res.user, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authDemoErrInvalid'));
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // FARMER SIGN UP (OTP VERIFICATION REQUIRED)
  // ------------------------------------------------------------------
  const handleSendRegOtp = async () => {
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(regMobile);
    if (clean.length !== 10) {
      setError(t('authErrInvalidMobile'));
      return;
    }
    setLoading(true);
    try {
      const data = await sendOtpApi(clean, 'register');
      setRegOtpSent(true);
      setRegMasked(data.maskedMobile);
      setRegPreviewCode(data.verificationCode || null);
      setRegCooldown(data.resendAfterSec || 30);
      setRegOtp('');
      setRegOtpVerified(false);
      setRegVerifyToken('');
      setSuccess(
        data.smsDelivered
          ? `${t('authOtpSentTo')} ${data.maskedMobile}`
          : language === 'te'
          ? `SMS గేట్‌వే కాన్ఫిగర్ చేయబడలేదు (డెమో/టెస్ట్ ధృవీకరణ మోడ్). SMS పంపబడలేదు — దిగువ చూపిన తాత్కాలిక కోడ్‌ను ఉపయోగించండి.`
          : `SMS gateway is not configured (verification/demo mode). No real SMS was sent — use the temporary code shown below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('networkError'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegOtp = async () => {
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(regMobile);
    if (regOtp.replace(/[^0-9]/g, '').length !== 6) {
      setError(t('authOtpInvalidErr'));
      return;
    }
    setLoading(true);
    try {
      const res = await verifyOtpApi(clean, 'register', regOtp);
      setRegVerifyToken(res.verificationToken);
      setRegOtpVerified(true);
      setRegPreviewCode(null);
      setSuccess(t('authOtpVerifiedBadge'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authOtpInvalidErr'));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!regOtpVerified || !regVerifyToken) {
      setError(t('authOtpRequiredErr'));
      return;
    }
    if (regPassword.length < 6) {
      setError(t('authErrPasswordMin'));
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError(t('authErrPasswordMismatch'));
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName.trim(),
          mobile: normalizeMobile(regMobile),
          password: regPassword,
          state: regLocation.state || 'Andhra Pradesh',
          district: regLocation.district.trim(),
          locality: regLocation.locality.trim(),
          preferredLanguage: regLang,
          verificationToken: regVerifyToken,
        }),
      });
      setLanguage(regLang);
      onAuthenticated(res.token, res.user, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('networkError'));
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // FORGOT PASSWORD (OTP VERIFICATION REQUIRED)
  // ------------------------------------------------------------------
  const handleSendForgotOtp = async () => {
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(forgotMobile);
    if (clean.length !== 10) {
      setError(t('authErrInvalidMobile'));
      return;
    }
    setLoading(true);
    try {
      const data = await sendOtpApi(clean, 'reset');
      setForgotOtpSent(true);
      setForgotMasked(data.maskedMobile);
      setForgotPreviewCode(data.verificationCode || null);
      setForgotCooldown(data.resendAfterSec || 30);
      setForgotOtp('');
      setForgotOtpVerified(false);
      setForgotVerifyToken('');
      setSuccess(
        data.smsDelivered
          ? `${t('authOtpSentTo')} ${data.maskedMobile}`
          : language === 'te'
          ? `SMS గేట్‌వే కాన్ఫిగర్ చేయబడలేదు (డెమో/టెస్ట్ ధృవీకరణ మోడ్). SMS పంపబడలేదు — దిగువ చూపిన తాత్కాలిక కోడ్‌ను ఉపయోగించండి.`
          : `SMS gateway is not configured (verification/demo mode). No real SMS was sent — use the temporary code shown below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t('networkError'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyForgotOtp = async () => {
    setError(null);
    setSuccess(null);
    const clean = normalizeMobile(forgotMobile);
    if (forgotOtp.replace(/[^0-9]/g, '').length !== 6) {
      setError(t('authOtpInvalidErr'));
      return;
    }
    setLoading(true);
    try {
      const res = await verifyOtpApi(clean, 'reset', forgotOtp);
      setForgotVerifyToken(res.verificationToken);
      setForgotOtpVerified(true);
      setForgotPreviewCode(null);
      setSuccess(t('authForgotSuccess'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authOtpInvalidErr'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!forgotOtpVerified || !forgotVerifyToken) {
      setError(t('authOtpRequiredErr'));
      return;
    }
    if (forgotNewPw.length < 6) {
      setError(t('authErrPasswordMin'));
      return;
    }
    if (forgotNewPw !== forgotConfirmPw) {
      setError(t('authErrPasswordMismatch'));
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          mobile: normalizeMobile(forgotMobile),
          verificationToken: forgotVerifyToken,
          newPassword: forgotNewPw,
        }),
      });
      setSuccess(t('authResetDone'));
      setForgotNewPw('');
      setForgotConfirmPw('');
      setForgotOtpSent(false);
      setForgotOtpVerified(false);
      setForgotVerifyToken('');
      setForgotOtp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('networkError'));
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // ADMIN SIGN IN / FIRST-RUN SETUP
  // ------------------------------------------------------------------
  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const endpoint = adminConfigured ? '/api/auth/admin-login' : '/api/auth/admin-setup';
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ password: adminPassword }),
      });
      setAdminConfigured(true);
      onAuthenticated(res.token, res.user, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authDemoErrInvalid'));
    } finally {
      setLoading(false);
    }
  };

  const permLabel = (status: PermStatus) => {
    const isTe = language === 'te';
    if (status === 'allow') return isTe ? 'అనుమతించబడింది' : 'Allowed';
    if (status === 'while_using') return isTe ? 'యాప్ వాడేటప్పుడు' : 'While using app';
    if (status === 'denied') return isTe ? 'తిరస్కరించబడింది' : 'Denied';
    return isTe ? 'ఎంచుకోలేదు' : 'Not set';
  };

  const renderStatusPill = (status: PermStatus) => {
    if (status === 'allow' || status === 'while_using') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#EDF6F1] border border-[#B8DEC9] text-[#145339] text-xs font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{permLabel(status)}</span>
        </span>
      );
    }
    if (status === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-xs font-semibold">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>{permLabel(status)}</span>
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded bg-[#F2F5F8] border border-[#D8E0E8] text-[#4A5A6A] text-xs font-semibold">
        {permLabel(status)}
      </span>
    );
  };

  // Common Header
  const renderHeader = () => (
    <>
      <div className="bg-[#0A2B4B] text-white/95 text-xs sm:text-sm py-1.5 px-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>{t('portalNotice')}</span>
          <span className="text-white/80">{t('brandTagline')}</span>
        </div>
      </div>

      <header className="bg-white border-b border-[#D8E0E8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AquaLogo className="h-9 sm:h-10 w-auto" />
            <span className="text-xl font-bold text-[#0E3A63] whitespace-nowrap">
              {t('brandName')}
            </span>
          </div>

          <div
            className="inline-flex items-center rounded border border-[#0E3A63] overflow-hidden"
            role="group"
            aria-label={t('languageLabel')}
          >
            <button
              type="button"
              onClick={() => setLanguage('te')}
              className={`min-h-[40px] px-3.5 text-sm font-semibold transition-colors ${
                language === 'te' ? 'bg-[#0E3A63] text-white' : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
              }`}
            >
              తెలుగు
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[40px] px-3.5 text-sm font-semibold transition-colors border-l border-[#0E3A63] ${
                language === 'en' ? 'bg-[#0E3A63] text-white' : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </header>
    </>
  );

  const isTe = language === 'te';
  const permItemsMap: Record<
    PermKey,
    {
      id: PermKey;
      title: string;
      desc: string;
      status: PermStatus;
      icon: React.ComponentType<{ className?: string }>;
    }
  > = {
    audio: {
      id: 'audio',
      title: isTe ? 'మైక్రోఫోన్ (ఆడియో / వాయిస్)' : 'Microphone (Audio / Voice)',
      desc: isTe
        ? 'తెలుగు లేదా ఇంగ్లీష్‌లో మాట్లాడి ఫారమ్‌లు నింపడానికి అనుమతించండి.'
        : 'Allow microphone access to fill forms by speaking in Telugu or English.',
      status: perms.audio,
      icon: Mic,
    },
    location: {
      id: 'location',
      title: isTe ? 'స్థానం (GPS)' : 'Location (GPS)',
      desc: isTe
        ? 'మీ జిల్లా, సమీప ల్యాబ్‌లు మరియు ప్రత్యక్ష వాతావరణ హెచ్చరికల కోసం.'
        : 'Allow location access for your district, live weather alerts, and nearby labs.',
      status: perms.location,
      icon: MapPin,
    },
    maps: {
      id: 'maps',
      title: isTe ? 'మ్యాప్స్ & దిశలు' : 'Maps & Directions',
      desc: isTe
        ? 'సమీప నీటి పరీక్ష ల్యాబ్‌లకు మార్గదర్శకాలు (Google Maps) చూపించడానికి.'
        : 'Allow Maps access to calculate distances and directions to testing labs.',
      status: perms.maps,
      icon: MapIcon,
    },
    camera: {
      id: 'camera',
      title: isTe ? 'కెమెరా & ఫైల్ అప్‌లోడ్' : 'Camera & File Upload',
      desc: isTe
        ? 'నీటి పరీక్ష ల్యాబ్ నివేదికల ఫోటోలు తీసి అప్‌లోడ్ చేయడానికి.'
        : 'Allow camera access to scan water-quality test report photos.',
      status: perms.camera,
      icon: Camera,
    },
    notifications: {
      id: 'notifications',
      title: isTe ? 'నోటిఫికేషన్‌లు & హెచ్చరికలు' : 'Notifications & Alerts',
      desc: isTe
        ? 'వర్షం, తుఫాను హెచ్చరికలు మరియు నీటి పరీక్ష రిమైండర్ల కోసం.'
        : 'Allow notifications for weather warnings and pond testing reminders.',
      status: perms.notifications,
      icon: Bell,
    },
  };

  const activePermKey = PERM_ORDER[Math.min(permStepIndex, PERM_ORDER.length - 1)];
  const activePerm = permItemsMap[activePermKey];
  const ActivePermIcon = activePerm.icon;
  const isPermBusy = permBusy === activePerm.id || permBusy === 'all';

  // ------------------------------------------------------------------
  // SIGN IN / SIGN UP WITH TOP-LEFT SEQUENTIAL PERMISSION POPOVER
  // ------------------------------------------------------------------
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#14212E] relative">
      {showPermGate && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label={activePerm.title}
          className="fixed top-4 left-4 z-50 w-[min(360px,calc(100vw-2rem))] bg-white border-2 border-[#0E3A63] rounded-md shadow-xl overflow-hidden"
        >
          {/* Official Header Bar */}
          <div className="bg-[#0E3A63] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold tracking-wide truncate">
                {isTe ? 'AquaFarm AI అనుమతి' : 'AquaFarm AI Permission'}
              </span>
            </div>
            <span className="text-[11px] font-semibold bg-white/20 px-2 py-0.5 rounded tabular-nums whitespace-nowrap">
              {permStepIndex + 1} / {PERM_ORDER.length}
            </span>
          </div>

          {/* Progress Strip */}
          <div className="h-1 bg-[#DCE7F3] w-full">
            <div
              className="h-full bg-[#1B6B4A] transition-all duration-200"
              style={{ width: `${((permStepIndex + 1) / PERM_ORDER.length) * 100}%` }}
            />
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-[#EEF4FA] flex items-center justify-center shrink-0">
                <ActivePermIcon className="w-5 h-5 text-[#0E3A63]" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-sm font-bold text-[#0E3A63]">{activePerm.title}</h2>
                  {renderStatusPill(activePerm.status)}
                </div>
                <p className="text-xs text-[#4A5A6A] leading-relaxed">{activePerm.desc}</p>
              </div>
            </div>

            {permError && (
              <div
                role="alert"
                className="flex items-start gap-1.5 p-2 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-[11px]"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{permError}</span>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={isPermBusy}
                onClick={() => handlePermissionChoice(activePerm.id, 'allow')}
                className="w-full min-h-[38px] px-3 rounded bg-[#1B6B4A] hover:bg-[#145339] disabled:opacity-60 text-white font-semibold text-xs"
              >
                {isPermBusy ? t('loading') : isTe ? 'అనుమతించు (Allow)' : 'Allow'}
              </button>
              <button
                type="button"
                disabled={isPermBusy}
                onClick={() => handlePermissionChoice(activePerm.id, 'while_using')}
                className="w-full min-h-[38px] px-3 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-xs"
              >
                {isTe ? 'యాప్ వాడేటప్పుడు మాత్రమే అనుమతించు' : 'Allow while using app'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isPermBusy}
                  onClick={() => handlePermissionChoice(activePerm.id, 'denied')}
                  className="min-h-[36px] px-3 rounded border border-[#D8A0A0] text-[#9E1C1C] hover:bg-[#FEF2F2] disabled:opacity-60 font-semibold text-xs"
                >
                  {isTe ? 'తిరస్కరించు' : 'Deny'}
                </button>
                <button
                  type="button"
                  onClick={handleContinueToAuth}
                  className="min-h-[36px] px-3 rounded border border-[#D8E0E8] text-[#4A5A6A] hover:bg-[#F2F5F8] font-semibold text-xs inline-flex items-center justify-center gap-1"
                >
                  <span>{isTe ? 'దాటవేయి' : 'Skip all'}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {renderHeader()}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Informational Panel */}
          <section className="lg:col-span-5 space-y-5">
            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63] leading-snug text-balance">
                {t('dashWelcomeTitle')}
              </h1>
              <p className="text-base text-[#14212E] leading-relaxed">
                {t('dashWelcomeSubtitle')}
              </p>
            </div>

            <div className="rounded-md overflow-hidden border border-[#D8E0E8] bg-[#E8EEF3]">
              <img
                src="/src/assets/images/andhra_aquaculture_pond_1797762981589.jpg"
                alt={t('brandTagline')}
                className="w-full h-48 sm:h-56 object-cover"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Compact Permissions Status & Revisit Link */}
            <div className="bg-white border border-[#D8E0E8] rounded-md p-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-semibold text-[#4A5A6A]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0E3A63]" /> {language === 'te' ? 'స్థానం' : 'Location'}: {permLabel(perms.location)}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapIcon className="w-3.5 h-3.5 text-[#0E3A63]" /> {language === 'te' ? 'మ్యాప్స్' : 'Maps'}: {permLabel(perms.maps)}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Mic className="w-3.5 h-3.5 text-[#0E3A63]" /> {language === 'te' ? 'మైక్' : 'Mic'}: {permLabel(perms.audio)}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-[#0E3A63]" /> {language === 'te' ? 'కెమెరా' : 'Camera'}: {permLabel(perms.camera)}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Bell className="w-3.5 h-3.5 text-[#0E3A63]" /> {language === 'te' ? 'అలర్ట్స్' : 'Alerts'}: {permLabel(perms.notifications)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPermStepIndex(0);
                  setPermError(null);
                  setShowPermGate(true);
                }}
                className="text-xs font-semibold text-[#0E3A63] hover:underline"
              >
                {t('authReviewPermissions')}
              </button>
            </div>
          </section>

          {/* Right Auth Form Panel */}
          <section className="lg:col-span-7 bg-white border border-[#D8E0E8] rounded-md overflow-hidden">
            <div className="grid grid-cols-3 border-b border-[#D8E0E8] bg-[#F2F5F8]">
              <button
                type="button"
                onClick={() => { setTab('login'); setError(null); setSuccess(null); }}
                className={`min-h-[48px] px-2 text-sm font-semibold border-b-2 transition-colors ${
                  tab === 'login' || tab === 'forgot'
                    ? 'bg-white border-[#0E3A63] text-[#0E3A63]'
                    : 'border-transparent text-[#4A5A6A] hover:text-[#14212E]'
                }`}
              >
                {t('authTabFarmerLogin')}
              </button>
              <button
                type="button"
                onClick={() => { setTab('register'); setError(null); setSuccess(null); }}
                className={`min-h-[48px] px-2 text-sm font-semibold border-b-2 transition-colors ${
                  tab === 'register'
                    ? 'bg-white border-[#0E3A63] text-[#0E3A63]'
                    : 'border-transparent text-[#4A5A6A] hover:text-[#14212E]'
                }`}
              >
                {t('authTabRegister')}
              </button>
              <button
                type="button"
                onClick={() => { setTab('admin'); setError(null); setSuccess(null); }}
                className={`min-h-[48px] px-2 text-sm font-semibold border-b-2 transition-colors ${
                  tab === 'admin'
                    ? 'bg-white border-[#0E3A63] text-[#0E3A63]'
                    : 'border-transparent text-[#4A5A6A] hover:text-[#14212E]'
                }`}
              >
                {t('authTabAdmin')}
              </button>
            </div>

            <div className="p-6">
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 p-3.5 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm sm:text-base"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 p-3.5 rounded bg-[#EDF6F1] border border-[#B8DEC9] text-[#145339] text-sm sm:text-base"
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{success}</span>
                </div>
              )}

              {/* ---------------- FARMER SIGN IN ---------------- */}
              {tab === 'login' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-[#0E3A63] font-semibold text-lg">
                    <UserCheck className="w-5 h-5" />
                    <span>{t('authTabFarmerLogin')}</span>
                  </div>

                  {/* Mode Switch: Mobile OTP (Primary) vs Password */}
                  <div className="grid grid-cols-2 rounded border border-[#D8E0E8] overflow-hidden bg-[#F2F5F8]">
                    <button
                      type="button"
                      onClick={() => { setLoginMode('otp'); setError(null); setSuccess(null); }}
                      className={`min-h-[40px] text-sm font-semibold inline-flex items-center justify-center gap-1.5 ${
                        loginMode === 'otp' ? 'bg-[#0E3A63] text-white' : 'text-[#4A5A6A] hover:text-[#0E3A63]'
                      }`}
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>{t('authModeOtp')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setLoginMode('password'); setError(null); setSuccess(null); }}
                      className={`min-h-[40px] text-sm font-semibold inline-flex items-center justify-center gap-1.5 border-l border-[#D8E0E8] ${
                        loginMode === 'password' ? 'bg-[#0E3A63] text-white' : 'text-[#4A5A6A] hover:text-[#0E3A63]'
                      }`}
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{t('authModePassword')}</span>
                    </button>
                  </div>

                  {loginMode === 'otp' ? (
                    <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                      <div>
                        <label htmlFor="login-otp-mobile" className="block text-sm font-semibold mb-1.5">
                          {t('authMobile')}
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="login-otp-mobile"
                            type="tel"
                            required
                            maxLength={10}
                            value={loginMobile}
                            onChange={(e) => {
                              setLoginMobile(e.target.value.replace(/[^0-9]/g, ''));
                              setLoginOtpSent(false);
                              setLoginPreviewCode(null);
                            }}
                            placeholder={t('authMobilePlaceholder')}
                            className="flex-1 min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={loading || loginCooldown > 0 || normalizeMobile(loginMobile).length !== 10}
                            onClick={handleSendLoginOtp}
                            className="min-h-[46px] px-4 rounded bg-[#E86C2C] hover:bg-[#D15A1C] disabled:opacity-50 text-white font-semibold text-sm whitespace-nowrap inline-flex items-center gap-1.5"
                          >
                            {loginOtpSent && <RefreshCw className="w-3.5 h-3.5" />}
                            <span>
                              {loginCooldown > 0
                                ? `${t('authResendIn')} ${loginCooldown}s`
                                : loginOtpSent
                                ? t('authResendOtpBtn')
                                : t('authSendOtpBtn')}
                            </span>
                          </button>
                        </div>
                      </div>

                      {loginOtpSent && (
                        <div className="space-y-3 p-4 rounded-md bg-[#F7F9FB] border border-[#D8E0E8]">
                          <p className="text-xs text-[#4A5A6A]">
                            {t('authOtpSentTo')} <strong className="tabular-nums">{loginMasked}</strong> · {t('authOtpExpiresIn')} 5 min
                          </p>
                          {loginPreviewCode && (
                            <div className="px-3 py-2 rounded bg-[#EEF4FA] border border-[#C6D8EC] flex items-center justify-between gap-2 text-sm">
                              <span className="text-[#0E3A63] font-medium">{t('authOtpGatewayNote')}</span>
                              <span className="font-bold tracking-widest text-[#0E3A63] tabular-nums text-base">
                                {loginPreviewCode}
                              </span>
                            </div>
                          )}
                          <div>
                            <label htmlFor="login-otp-code" className="block text-sm font-semibold mb-1.5">
                              {t('authOtpLabel')}
                            </label>
                            <input
                              id="login-otp-code"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              required
                              value={loginOtp}
                              onChange={(e) => setLoginOtp(e.target.value.replace(/[^0-9]/g, ''))}
                              placeholder={t('authOtpPlaceholder')}
                              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tracking-[0.25em] font-semibold tabular-nums"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={loading || loginOtp.length !== 6}
                            className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
                          >
                            {loading ? t('loading') : t('authVerifyOtpBtn')}
                          </button>
                        </div>
                      )}
                    </form>
                  ) : (
                    <form onSubmit={handleFarmerPasswordLogin} className="space-y-4">
                      <div>
                        <label htmlFor="login-mobile" className="block text-sm font-semibold mb-1.5">
                          {t('authMobile')}
                        </label>
                        <input
                          id="login-mobile"
                          type="tel"
                          required
                          value={loginMobile}
                          onChange={(e) => setLoginMobile(e.target.value)}
                          placeholder={t('authMobilePlaceholder')}
                          className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5">
                          {t('authPassword')}
                        </label>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showLoginPw ? 'text' : 'password'}
                            required
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder={t('authPasswordPlaceholder')}
                            className="w-full min-h-[46px] pl-3.5 pr-12 rounded border border-[#B9C6D3] bg-white text-base"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPw((v) => !v)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#4A5A6A] hover:text-[#0E3A63]"
                            aria-label={showLoginPw ? t('authHidePassword') : t('authShowPassword')}
                          >
                            {showLoginPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => { setTab('forgot'); setError(null); setSuccess(null); }}
                          className="text-sm font-semibold text-[#0E3A63] hover:underline"
                        >
                          {t('authForgotPassword')}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
                      >
                        {loading ? t('loading') : t('authLoginBtn')}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* ---------------- FORGOT PASSWORD (OTP) ---------------- */}
              {tab === 'forgot' && (
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div className="flex items-center gap-2 text-[#0E3A63] font-semibold text-lg">
                    <KeyRound className="w-5 h-5" />
                    <span>{t('authForgotTitle')}</span>
                  </div>
                  <p className="text-sm text-[#4A5A6A]">{t('authForgotDesc')}</p>
                  <div>
                    <label htmlFor="forgot-mobile" className="block text-sm font-semibold mb-1.5">
                      {t('authMobile')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="forgot-mobile"
                        type="tel"
                        required
                        maxLength={10}
                        disabled={forgotOtpVerified}
                        value={forgotMobile}
                        onChange={(e) => {
                          setForgotMobile(e.target.value.replace(/[^0-9]/g, ''));
                          setForgotOtpSent(false);
                          setForgotOtpVerified(false);
                        }}
                        placeholder={t('authMobilePlaceholder')}
                        className="flex-1 min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tabular-nums disabled:bg-[#F2F5F8]"
                      />
                      {!forgotOtpVerified && (
                        <button
                          type="button"
                          disabled={loading || forgotCooldown > 0 || normalizeMobile(forgotMobile).length !== 10}
                          onClick={handleSendForgotOtp}
                          className="min-h-[46px] px-4 rounded bg-[#E86C2C] hover:bg-[#D15A1C] disabled:opacity-50 text-white font-semibold text-sm whitespace-nowrap"
                        >
                          {forgotCooldown > 0
                            ? `${t('authResendIn')} ${forgotCooldown}s`
                            : forgotOtpSent
                            ? t('authResendOtpBtn')
                            : t('authSendOtpBtn')}
                        </button>
                      )}
                    </div>
                  </div>

                  {forgotOtpSent && !forgotOtpVerified && (
                    <div className="p-4 rounded-md bg-[#F7F9FB] border border-[#D8E0E8] space-y-3">
                      <p className="text-xs text-[#4A5A6A]">
                        {t('authOtpSentTo')} <strong className="tabular-nums">{forgotMasked}</strong>
                      </p>
                      {forgotPreviewCode && (
                        <div className="px-3 py-2 rounded bg-[#EEF4FA] border border-[#C6D8EC] flex items-center justify-between gap-2 text-sm">
                          <span className="text-[#0E3A63] font-medium">{t('authOtpGatewayNote')}</span>
                          <span className="font-bold tracking-widest text-[#0E3A63] tabular-nums text-base">
                            {forgotPreviewCode}
                          </span>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={forgotOtp}
                          onChange={(e) => setForgotOtp(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder={t('authOtpPlaceholder')}
                          className="flex-1 min-h-[44px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tracking-[0.25em] font-semibold tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={loading || forgotOtp.length !== 6}
                          onClick={handleVerifyForgotOtp}
                          className="min-h-[44px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm whitespace-nowrap disabled:opacity-50"
                        >
                          {t('authVerifyMobileBtn')}
                        </button>
                      </div>
                    </div>
                  )}

                  {forgotOtpVerified && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="forgot-pw" className="block text-sm font-semibold mb-1.5">
                          {t('authNewPassword')}
                        </label>
                        <input
                          id="forgot-pw"
                          type="password"
                          required
                          minLength={6}
                          value={forgotNewPw}
                          onChange={(e) => setForgotNewPw(e.target.value)}
                          placeholder={t('authPasswordPlaceholder')}
                          className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
                        />
                      </div>
                      <div>
                        <label htmlFor="forgot-cpw" className="block text-sm font-semibold mb-1.5">
                          {t('authConfirmPassword')}
                        </label>
                        <input
                          id="forgot-cpw"
                          type="password"
                          required
                          minLength={6}
                          value={forgotConfirmPw}
                          onChange={(e) => setForgotConfirmPw(e.target.value)}
                          placeholder={t('authConfirmPasswordPlaceholder')}
                          className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    {forgotOtpVerified && (
                      <button
                        type="submit"
                        className="flex-1 min-h-[46px] px-5 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold"
                      >
                        {t('authResetBtn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setTab('login'); setError(null); setSuccess(null); }}
                      className="min-h-[46px] px-4 rounded border border-[#D8E0E8] font-semibold"
                    >
                      {t('authBackToLogin')}
                    </button>
                  </div>
                </form>
              )}

              {/* ---------------- FARMER SIGN UP (OTP REQUIRED) ---------------- */}
              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-4">
                  <p className="text-xs font-medium text-[#0E3A63] bg-[#EEF4FA] border border-[#C6D8EC] rounded px-3 py-2">
                    {t('authRoleNotice')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-name" className="block text-sm font-semibold mb-1.5">
                        {t('authName')}
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        minLength={2}
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={t('authNamePlaceholder')}
                        className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-mobile" className="block text-sm font-semibold mb-1.5">
                        {t('authMobile')}
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="reg-mobile"
                          type="tel"
                          required
                          maxLength={10}
                          disabled={regOtpVerified}
                          value={regMobile}
                          onChange={(e) => {
                            setRegMobile(e.target.value.replace(/[^0-9]/g, ''));
                            setRegOtpSent(false);
                            setRegOtpVerified(false);
                          }}
                          placeholder={t('authMobilePlaceholder')}
                          className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base tabular-nums disabled:bg-[#F2F5F8]"
                        />
                        {!regOtpVerified && (
                          <button
                            type="button"
                            disabled={loading || regCooldown > 0 || normalizeMobile(regMobile).length !== 10}
                            onClick={handleSendRegOtp}
                            className="min-h-[46px] px-3 rounded bg-[#E86C2C] hover:bg-[#D15A1C] disabled:opacity-50 text-white font-semibold text-xs whitespace-nowrap"
                          >
                            {regCooldown > 0
                              ? `${regCooldown}s`
                              : regOtpSent
                              ? t('authResendOtpBtn')
                              : t('authSendOtpBtn')}
                          </button>
                        )}
                      </div>
                      {regOtpVerified && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#145339]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t('authOtpVerifiedBadge')}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {regOtpSent && !regOtpVerified && (
                    <div className="p-4 rounded-md bg-[#F7F9FB] border border-[#D8E0E8] space-y-3">
                      <p className="text-xs text-[#4A5A6A]">
                        {t('authOtpSentTo')} <strong className="tabular-nums">{regMasked}</strong>
                      </p>
                      {regPreviewCode && (
                        <div className="px-3 py-2 rounded bg-[#EEF4FA] border border-[#C6D8EC] flex items-center justify-between gap-2 text-sm">
                          <span className="text-[#0E3A63] font-medium">{t('authOtpGatewayNote')}</span>
                          <span className="font-bold tracking-widest text-[#0E3A63] tabular-nums text-base">
                            {regPreviewCode}
                          </span>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={regOtp}
                          onChange={(e) => setRegOtp(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder={t('authOtpPlaceholder')}
                          className="flex-1 min-h-[44px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tracking-[0.25em] font-semibold tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={loading || regOtp.length !== 6}
                          onClick={handleVerifyRegOtp}
                          className="min-h-[44px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm whitespace-nowrap disabled:opacity-50"
                        >
                          {t('authVerifyMobileBtn')}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-password" className="block text-sm font-semibold mb-1.5">
                        {t('authPassword')}
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showRegPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder={t('authPasswordPlaceholder')}
                          className="w-full min-h-[46px] pl-3.5 pr-12 rounded border border-[#B9C6D3] text-base"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPw((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#4A5A6A] hover:text-[#0E3A63]"
                          aria-label={showRegPw ? t('authHidePassword') : t('authShowPassword')}
                        >
                          {showRegPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="reg-confirm-password" className="block text-sm font-semibold mb-1.5">
                        {t('authConfirmPassword')}
                      </label>
                      <input
                        id="reg-confirm-password"
                        type={showRegPw ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder={t('authConfirmPasswordPlaceholder')}
                        className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
                      />
                    </div>
                  </div>

                  <div className="pt-1 space-y-1.5">
                    <p className="text-sm font-semibold text-[#14212E]">{t('authOptionalLocation')}</p>
                    <LocationSelector
                      value={regLocation}
                      onChange={setRegLocation}
                      showUseMyLocation
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-lang" className="block text-sm font-semibold mb-1.5">
                      {t('authPreferredLang')}
                    </label>
                    <select
                      id="reg-lang"
                      value={regLang}
                      onChange={(e) => setRegLang(e.target.value as Language)}
                      className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
                    >
                      <option value="te">తెలుగు</option>
                      <option value="en">English</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !regOtpVerified}
                    className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-50 text-white font-semibold text-base"
                  >
                    {loading ? t('loading') : t('authCreateAccountBtn')}
                  </button>
                </form>
              )}

              {/* ---------------- ADMIN SIGN IN ---------------- */}
              {tab === 'admin' && (
                <form onSubmit={handleAdminSubmit} className="space-y-4">
                  <div className="flex items-center gap-2 text-[#0E3A63] font-semibold text-lg">
                    <ShieldCheck className="w-5 h-5" />
                    <span>{t('authTabAdmin')}</span>
                  </div>
                  <p className="text-sm text-[#4A5A6A] leading-relaxed">
                    {adminConfigured
                      ? t('authAdminMobileNote')
                      : language === 'te'
                      ? 'మొదటిసారి అడ్మిన్ సెటప్: కనీసం 8 అక్షరాల బలమైన అడ్మిన్ పాస్‌వర్డ్‌ను ఏర్పాటు చేయండి.'
                      : 'First-run admin setup: create a strong admin password (at least 8 characters).'}
                  </p>
                  <div>
                    <label htmlFor="admin-password" className="block text-sm font-semibold mb-1.5">
                      {t('authPassword')}
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password"
                        type={showAdminPw ? 'text' : 'password'}
                        required
                        minLength={adminConfigured ? 1 : 8}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder={t('authPasswordPlaceholder')}
                        className="w-full min-h-[46px] pl-3.5 pr-12 rounded border border-[#B9C6D3] text-base"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPw((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#4A5A6A] hover:text-[#0E3A63]"
                        aria-label={showAdminPw ? t('authHidePassword') : t('authShowPassword')}
                      >
                        {showAdminPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
                  >
                    {loading
                      ? t('loading')
                      : adminConfigured
                      ? t('authLoginBtn')
                      : language === 'te'
                      ? 'అడ్మిన్ పాస్‌వర్డ్ సెట్ చేసి లాగిన్ అవ్వండి'
                      : 'Set Admin Password & Sign In'}
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
