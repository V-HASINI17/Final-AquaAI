import React, { useState } from 'react';
import { Navigation, AlertCircle, CheckCircle2, MapPin } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  AP_DISTRICTS,
  INDIAN_STATES,
  OTHER_STATE_DISTRICTS,
  findNearestAPDistrict,
  resolveDistrictCoords,
} from '../../shared/locations';
import { isPermissionDenied, setPermissionStatus } from '../utils/permissions';

export interface LocationValue {
  state: string;
  district: string;
  locality: string;
  lat?: number | null;
  lng?: number | null;
}

interface LocationSelectorProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  showUseMyLocation?: boolean;
  allowAllDistricts?: boolean;
  compact?: boolean;
  requiredDistrict?: boolean;
}

export function LocationSelector({
  value,
  onChange,
  showUseMyLocation = true,
  allowAllDistricts = false,
  compact = false,
  requiredDistrict = false,
}: LocationSelectorProps) {
  const { language, t } = useLanguage();
  const isTe = language === 'te';
  const [showPrompt, setShowPrompt] = useState(false);
  const [locating, setLocating] = useState(false);
  const [permBlocked, setPermBlocked] = useState(() => isPermissionDenied('location'));
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err' | 'warn';
    text: string;
    detail?: string;
    canRetry?: boolean;
  } | null>(null);

  const isAP =
    value.state === 'Andhra Pradesh' || value.state === 'AP' || value.state === 'ఆంధ్రప్రదేశ్';

  const selectedDistrictObj = AP_DISTRICTS.find(
    (d) =>
      d.nameEn.toLowerCase() === value.district.trim().toLowerCase() ||
      d.nameTe === value.district.trim() ||
      d.id === value.district.trim().toLowerCase()
  );

  const handleStateChange = (newStateEn: string) => {
    setStatusMsg(null);
    onChange({
      state: newStateEn,
      district: '',
      locality: '',
      lat: null,
      lng: null,
    });
  };

  const handleDistrictChange = (newDistrictEn: string) => {
    setStatusMsg(null);
    const coords = newDistrictEn ? resolveDistrictCoords(newDistrictEn) : null;
    onChange({
      ...value,
      state: value.state || 'Andhra Pradesh',
      district: newDistrictEn,
      locality: '',
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    });
  };

  const handleLocalityChange = (newLocality: string) => {
    const coords =
      isAP && value.district
        ? resolveDistrictCoords(value.district, newLocality)
        : value.lat && value.lng
        ? { lat: value.lat, lng: value.lng }
        : null;
    onChange({
      ...value,
      locality: newLocality,
      lat: coords?.lat ?? value.lat ?? null,
      lng: coords?.lng ?? value.lng ?? null,
    });
  };

  const openPermissionPrompt = async () => {
    setStatusMsg(null);
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'err', text: t('permLocationUnavailable'), canRetry: false });
      return;
    }
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        if (perm.state === 'denied') {
          setPermBlocked(true);
          setShowPrompt(false);
          setStatusMsg({
            type: 'warn',
            text: isTe
              ? 'ఈ బ్రౌజర్ / పరికరంలో లొకేషన్ అనుమతి శాశ్వతంగా నిలిపివేయబడింది.'
              : 'Location permission is blocked in your browser or device settings.',
            detail: isTe
              ? 'లొకేషన్ ఆన్ చేయడానికి: బ్రౌజర్ అడ్రస్ బార్‌లోని లాక్/సెట్టింగ్స్ గుర్తును నొక్కి → Location → Allow ఎంచుకోండి. లేదా కింద మీ జిల్లా, గ్రామం చేతితో ఎంచుకోండి.'
              : 'To enable location: open browser/site settings (lock icon near address bar) → Permissions → Location → Allow. You can also select your District and Village manually below.',
            canRetry: false,
          });
          return;
        }
        setPermBlocked(false);
      }
    } catch {
      // Permissions API unsupported — continue to normal 3-option prompt
    }
    setShowPrompt(true);
  };

  const handleDenyPermission = () => {
    setShowPrompt(false);
    setPermissionStatus('location', 'denied');
    setPermBlocked(true);
    setStatusMsg({
      type: 'warn',
      text: t('permLocationDenied'),
      detail: isTe
        ? 'మీరు మీ రాష్ట్రం, జిల్లా మరియు గ్రామాన్ని చేతితో ఎంచుకుని వాతావరణం మరియు దగ్గరి సేవలను ఉపయోగించవచ్చు.'
        : 'You can still choose your State, District, and Village/Town manually to view weather and nearby services.',
      canRetry: true,
    });
  };

  const requestGeolocationNow = (scope: 'allow' | 'while_using') => {
    setShowPrompt(false);
    setStatusMsg(null);
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'err', text: t('permLocationUnavailable'), canRetry: false });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const nearest = findNearestAPDistrict(lat, lng);
        onChange({
          state: 'Andhra Pradesh',
          district: nearest.nameEn,
          locality: language === 'te' ? nearest.hqTe : nearest.hqEn,
          lat,
          lng,
        });
        setPermissionStatus('location', scope);
        setPermBlocked(false);
        setStatusMsg({
          type: 'ok',
          text:
            scope === 'while_using'
              ? isTe
                ? `మీ ప్రస్తుత లొకేషన్ గుర్తించబడింది (యాప్ ఉపయోగిస్తున్నప్పుడు మాత్రమే): ${nearest.nameTe}.`
                : `Location detected (while using the app): ${nearest.nameEn}.`
              : `${t('locDetectedMsg')} (${isTe ? nearest.nameTe : nearest.nameEn})`,
        });
        setLocating(false);
      },
      (geoErr) => {
        const denied = geoErr?.code === 1;
        if (denied) {
          setPermissionStatus('location', 'denied');
          setPermBlocked(true);
          setStatusMsg({
            type: 'warn',
            text: t('permLocationDenied'),
            detail: isTe
              ? 'అనుమతిని మార్చాలంటే బ్రౌజర్ / ఫోన్ సెట్టింగ్స్ → Site Settings → Location → Allow చేయండి. లేదా కింద మీ జిల్లా, గ్రామం చేతితో ఎంచుకోండి.'
              : 'If blocked permanently, open browser or device Settings → Site Settings → Location → Allow. You can also select your District and Village manually below.',
            canRetry: false,
          });
        } else {
          setStatusMsg({
            type: 'err',
            text: isTe
              ? 'GPS లొకేషన్ పొందలేకపోయాము. సిగ్నల్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి లేదా చేతితో ఎంచుకోండి.'
              : 'Could not read GPS coordinates. Please check location signal, retry, or select manually.',
            canRetry: true,
          });
        }
        setLocating(false);
      },
      { timeout: 10000, enableHighAccuracy: false }
    );
  };

  const datalistId = `localities-${selectedDistrictObj?.id || 'none'}`;
  const stateDistrictSuggestions = OTHER_STATE_DISTRICTS[value.state] || [];
  const districtListId = `districts-${(value.state || 'india').replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-[#4A5A6A]">
        {t('locCountryIndia')} → {t('stateLabel')} → {t('districtLabel')} → {t('localityLabel')}
      </p>
      <div
        className={`grid grid-cols-1 ${
          compact ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'
        } gap-3`}
      >
        <div>
          <label className="block text-sm font-semibold text-[#14212E] mb-1">
            {t('stateLabel')}
          </label>
          <select
            value={value.state || 'Andhra Pradesh'}
            onChange={(e) => handleStateChange(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st.code} value={st.nameEn}>
                {language === 'te' ? st.nameTe : st.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#14212E] mb-1">
            {t('districtLabel')}
          </label>
          {isAP ? (
            <select
              required={requiredDistrict}
              value={selectedDistrictObj ? selectedDistrictObj.nameEn : ''}
              onChange={(e) => handleDistrictChange(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="">
                {allowAllDistricts ? t('locAllDistricts') : t('locSelectDistrict')}
              </option>
              {AP_DISTRICTS.map((d) => (
                <option key={d.id} value={d.nameEn}>
                  {language === 'te' ? d.nameTe : d.nameEn}
                </option>
              ))}
            </select>
          ) : (
            <>
              <input
                type="text"
                list={stateDistrictSuggestions.length > 0 ? districtListId : undefined}
                required={requiredDistrict}
                value={value.district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                placeholder={t('locEnterDistrict')}
                className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
              />
              {stateDistrictSuggestions.length > 0 && (
                <datalist id={districtListId}>
                  {stateDistrictSuggestions.map((dName) => (
                    <option key={dName} value={dName} />
                  ))}
                </datalist>
              )}
            </>
          )}
        </div>

        <div className={compact ? '' : 'sm:col-span-2 lg:col-span-1'}>
          <label className="block text-sm font-semibold text-[#14212E] mb-1">
            {t('localityLabel')}
          </label>
          <input
            type="text"
            list={selectedDistrictObj ? datalistId : undefined}
            value={value.locality}
            onChange={(e) => handleLocalityChange(e.target.value)}
            placeholder={t('locLocalityPlaceholder')}
            className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
          />
          {selectedDistrictObj && (
            <datalist id={datalistId}>
              {selectedDistrictObj.sampleLocalities.map((loc) => (
                <option
                  key={loc.nameEn}
                  value={language === 'te' ? loc.nameTe : loc.nameEn}
                />
              ))}
            </datalist>
          )}
        </div>
      </div>

      {showUseMyLocation && (
        <div className="space-y-2">
          {!showPrompt ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={locating}
                onClick={() => void openPermissionPrompt()}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold text-sm disabled:opacity-60"
              >
                <Navigation className="w-4 h-4 shrink-0" />
                <span>{locating ? t('locDetecting') : t('locUseMyLocation')}</span>
              </button>
              <span className="text-xs text-[#4A5A6A]">
                {permBlocked
                  ? isTe
                    ? 'బ్రౌజర్ సెట్టింగ్స్‌లో లొకేషన్ అనుమతిని మార్చవచ్చు లేదా కింద చేతితో ఎంచుకోండి.'
                    : 'Blocked in browser settings — enable there or select manually below.'
                  : t('permManualEntryNote')}
              </span>
            </div>
          ) : (
            <div className="p-4 rounded-md bg-[#EEF4FA] border border-[#C6D8EC] space-y-3">
              <div className="flex items-start gap-2.5 text-sm text-[#0E3A63]">
                <MapPin className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {isTe ? 'లొకేషన్ (GPS) అనుమతి' : 'Location Permission'}
                  </p>
                  <p className="font-medium leading-relaxed mt-0.5">{t('permLocationDesc')}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => requestGeolocationNow('allow')}
                  className="min-h-[42px] px-4 rounded bg-[#0E3A63] text-white font-semibold text-sm hover:bg-[#0A2B4B]"
                >
                  {isTe ? 'అనుమతించు (Allow)' : 'Allow'}
                </button>
                <button
                  type="button"
                  onClick={() => requestGeolocationNow('while_using')}
                  className="min-h-[42px] px-4 rounded bg-[#1B6B4A] text-white font-semibold text-sm hover:bg-[#145339]"
                >
                  {isTe
                    ? 'యాప్ ఉపయోగిస్తున్నప్పుడు మాత్రమే'
                    : 'Allow while using the app'}
                </button>
                <button
                  type="button"
                  onClick={handleDenyPermission}
                  className="min-h-[42px] px-4 rounded border border-[#9E1C1C] text-[#9E1C1C] bg-white font-semibold text-sm hover:bg-[#FEF2F2]"
                >
                  {isTe ? 'తిరస్కరించు (Deny)' : 'Deny'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {statusMsg && (
        <div
          role={statusMsg.type === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded border text-sm flex flex-wrap items-start justify-between gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : statusMsg.type === 'err'
              ? 'bg-[#FEF2F2] border-[#F5C2C2] text-[#7F1D1D]'
              : 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
          }`}
        >
          <div className="flex items-start gap-2">
            {statusMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">{statusMsg.text}</p>
              {statusMsg.detail && <p className="text-xs leading-relaxed">{statusMsg.detail}</p>}
            </div>
          </div>
          {statusMsg.canRetry && (
            <button
              type="button"
              onClick={() => void openPermissionPrompt()}
              className="min-h-[34px] px-3 rounded border border-current text-xs font-semibold"
            >
              {t('permRetryBtn')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
