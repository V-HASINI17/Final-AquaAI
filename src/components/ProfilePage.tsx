import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, User as UserIcon } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import { LocationSelector, type LocationValue } from './LocationSelector';
import { VoiceFormButton } from './VoiceFormButton';
import type { Language, User } from '../../shared/types';

interface ProfilePageProps {
  user: User;
  demoMode?: boolean;
  onUserUpdated: (user: User) => void;
  onLanguageChange: (lang: Language) => void;
}

export function ProfilePage({ user, demoMode = false, onUserUpdated, onLanguageChange }: ProfilePageProps) {
  const { t } = useLanguage();
  const [name, setName] = useState(user.name);
  const [location, setLocation] = useState<LocationValue>({
    state: user.state || 'Andhra Pradesh',
    district: user.district || '',
    locality: user.locality || '',
  });
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(user.preferredLanguage);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!location.district.trim()) {
      setMsg({ type: 'err', text: t('authErrDistrictRequired') });
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          state: location.state || 'Andhra Pradesh',
          district: location.district.trim(),
          locality: location.locality.trim(),
          preferredLanguage,
        }),
      });
      onUserUpdated(res.user);
      onLanguageChange(preferredLanguage);
      setMsg({ type: 'ok', text: t('profileSavedMsg') });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof ApiError ? err.message : t('networkError'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#D8E0E8] pb-5 flex items-start gap-3">
        <UserIcon className="w-8 h-8 text-[#0E3A63] shrink-0 mt-1" />
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('profileTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('profileSubtitle')}</p>
        </div>
      </div>

      {msg && (
        <div
          role={msg.type === 'err' ? 'alert' : 'status'}
          className={`p-4 rounded border flex items-center gap-2.5 text-sm sm:text-base ${
            msg.type === 'ok'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
          }`}
        >
          {msg.type === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-[#D8E0E8] rounded-md p-6 space-y-5">
        <VoiceFormButton
          formType="profile"
          onFieldsExtracted={(fields) => {
            if (typeof fields.name === 'string' && fields.name.trim()) {
              setName(fields.name.trim());
            }
            if (
              (typeof fields.district === 'string' && fields.district.trim()) ||
              (typeof fields.locality === 'string' && fields.locality.trim())
            ) {
              setLocation((prev) => ({
                ...prev,
                district:
                  typeof fields.district === 'string' && fields.district.trim()
                    ? fields.district.trim()
                    : prev.district,
                locality:
                  typeof fields.locality === 'string' && fields.locality.trim()
                    ? fields.locality.trim()
                    : prev.locality,
              }));
            }
          }}
          hintTe="ఉదాహరణ: 'నా పేరు రమేష్, పశ్చిమ గోదావరి జిల్లా భీమవరం'"
          hintEn="Example: 'My name is Ramesh, Bhimavaram in West Godavari district'"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-name" className="block text-sm font-semibold mb-1.5">
              {t('authName')}
            </label>
            <input
              id="profile-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('authMobile')}</label>
            <input
              type="text"
              disabled
              value={user.mobile}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#D8E0E8] bg-[#F2F5F8] text-[#4A5A6A] text-base tabular-nums"
            />
            <p className="text-xs text-[#4A5A6A] mt-1">{t('profileMobileNote')}</p>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E6ECF2] space-y-2">
          <p className="text-sm font-semibold text-[#14212E]">{t('authLocation')}</p>
          <LocationSelector
            value={location}
            onChange={setLocation}
            showUseMyLocation
            requiredDistrict
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6ECF2]">
          <div>
            <label htmlFor="profile-lang" className="block text-sm font-semibold mb-1.5">
              {t('authPreferredLang')}
            </label>
            <select
              id="profile-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as Language)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="te">తెలుగు (Telugu)</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="flex flex-col justify-center text-sm text-[#4A5A6A] space-y-1">
            <div>
              <span className="font-semibold text-[#14212E]">{t('profileRoleLabel')}:</span>{' '}
              {user.role === 'admin' ? t('profileRoleAdmin') : t('profileRoleFarmer')}
            </div>
            <div className="tabular-nums">
              <span className="font-semibold text-[#14212E]">{t('profileMemberSince')}:</span>{' '}
              {user.createdAt.slice(0, 10)}
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
          >
            {saving ? t('loading') : t('profileSaveBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
