import React, { useState } from 'react';
import { Check, Trash2, AlertCircle, RefreshCw } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import type {
  ActivityLog,
  AiErrorReport,
  BootstrapPayload,
  ExpertContact,
  GovScheme,
  Laboratory,
  MarketPrice,
  ReferenceRange,
  SpeciesType,
  User,
} from '../../shared/types';
import type { DemoState } from '../services/demoStore';

interface AdminDashboardProps {
  farmers: User[];
  labs: Laboratory[];
  experts?: ExpertContact[];
  references: ReferenceRange[];
  marketPrices: MarketPrice[];
  schemes: GovScheme[];
  aiErrors: AiErrorReport[];
  activityLogs: ActivityLog[];
  serverCapabilities?: BootstrapPayload['serverCapabilities'];
  demoMode?: boolean;
  onExpertsChange?: (next: ExpertContact[]) => void;
  onDemoStateChange?: (updater: (prev: DemoState) => DemoState) => void;
  onRefresh: () => Promise<void>;
}

type AdminTab = 'farmers' | 'labs' | 'experts' | 'refs' | 'markets' | 'schemes' | 'errors' | 'activity';

export function AdminDashboard({
  farmers,
  labs,
  experts = [],
  references,
  marketPrices,
  schemes,
  aiErrors,
  activityLogs,
  serverCapabilities,
  demoMode = false,
  onExpertsChange,
  onDemoStateChange: _onDemoStateChange,
  onRefresh,
}: AdminDashboardProps) {
  const { language, t } = useLanguage();
  const [tab, setTab] = useState<AdminTab>('labs');
  const [expName, setExpName] = useState('');
  const [expSpec, setExpSpec] = useState<ExpertContact['specialization']>('shrimp_health');
  const [expDistrict, setExpDistrict] = useState('');
  const [expPhone, setExpPhone] = useState('');
  const [expAvail, setExpAvail] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add Lab state
  const [labName, setLabName] = useState('');
  const [labState, setLabState] = useState('Andhra Pradesh');
  const [labDistrict, setLabDistrict] = useState('');
  const [labLocality, setLabLocality] = useState('');
  const [labPhone, setLabPhone] = useState('');
  const [labAddress, setLabAddress] = useState('');
  const [labTimings, setLabTimings] = useState('');
  const [labLat, setLabLat] = useState('');
  const [labLng, setLabLng] = useState('');
  const [labServices, setLabServices] = useState('');
  const [labVerified, setLabVerified] = useState(false);
  const [labOnSite, setLabOnSite] = useState(false);
  const [labIsDemo, setLabIsDemo] = useState(false);

  // Add Market Price state
  const [mktSpecies, setMktSpecies] = useState<SpeciesType | ''>('');
  const [mktVariety, setMktVariety] = useState('');
  const [mktGrade, setMktGrade] = useState('');
  const [mktName, setMktName] = useState('');
  const [mktState, setMktState] = useState('');
  const [mktDistrict, setMktDistrict] = useState('');
  const [mktPrice, setMktPrice] = useState('');
  const [mktRetailPrice, setMktRetailPrice] = useState('');
  const [mktLat, setMktLat] = useState('');
  const [mktLng, setMktLng] = useState('');
  const [mktSource, setMktSource] = useState('');
  const [mktDataStatus, setMktDataStatus] = useState<MarketPrice['dataStatus']>('manual');
  const [mktIsDemo, setMktIsDemo] = useState(false);

  // Add Scheme state
  const [schTitleEn, setSchTitleEn] = useState('');
  const [schTitleTe, setSchTitleTe] = useState('');
  const [schDeptEn, setSchDeptEn] = useState('');
  const [schDeptTe, setSchDeptTe] = useState('');
  const [schSummaryEn, setSchSummaryEn] = useState('');
  const [schSummaryTe, setSchSummaryTe] = useState('');
  const [schEligibilityEn, setSchEligibilityEn] = useState('');
  const [schEligibilityTe, setSchEligibilityTe] = useState('');
  const [schBenefitsEn, setSchBenefitsEn] = useState('');
  const [schBenefitsTe, setSchBenefitsTe] = useState('');
  const [schProcessEn, setSchProcessEn] = useState('');
  const [schProcessTe, setSchProcessTe] = useState('');
  const [schUrl, setSchUrl] = useState('https://');
  const [schPortalUrl, setSchPortalUrl] = useState('');
  const [schContact, setSchContact] = useState('');
  const [schAuthority, setSchAuthority] = useState('');
  const [schStatus, setSchStatus] = useState<GovScheme['status']>('active');
  const [schLinkVerified, setSchLinkVerified] = useState(false);
  const [verifyingLinks, setVerifyingLinks] = useState(false);

  // Ref Editing
  const [editingRef, setEditingRef] = useState<ReferenceRange | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    try {
      await fn();
      await onRefresh();
      notify('ok', okMsg);
    } catch (err) {
      notify('err', err instanceof ApiError ? err.message : t('networkError'));
    }
  };

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'labs', label: `${t('adminTabLabs')} (${labs.length})` },
    { id: 'experts', label: `${t('adminTabExperts')} (${experts.length})` },
    { id: 'refs', label: t('adminTabRefs') },
    { id: 'markets', label: `${t('adminTabMarkets')} (${marketPrices.length})` },
    { id: 'schemes', label: `${t('adminTabSchemes')} (${schemes.length})` },
    { id: 'errors', label: `${t('adminTabErrors')} (${aiErrors.filter((e) => e.status === 'open').length})` },
    { id: 'farmers', label: `${t('adminTabFarmers')} (${farmers.length})` },
    { id: 'activity', label: t('adminTabActivity') },
  ];

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="border-b border-[#D8E0E8] pb-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('adminTitle')}</h1>
        </div>
        <p className="text-base text-[#4A5A6A]">{t('adminSubtitle')}</p>
        {demoMode && (
          <p className="p-3 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-sm font-medium">
            {t('adminLocalDemoNotice')}
          </p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-1">
          <div className="bg-white border border-[#D8E0E8] rounded p-3">
            <p className="text-xs text-[#4A5A6A]">{t('adminTabFarmers')}</p>
            <p className="text-xl font-bold text-[#0E3A63] tabular-nums">{farmers.length}</p>
          </div>
          <div className="bg-white border border-[#D8E0E8] rounded p-3">
            <p className="text-xs text-[#4A5A6A]">{t('adminTabLabs')}</p>
            <p className="text-xl font-bold text-[#0E3A63] tabular-nums">{labs.length}</p>
          </div>
          <div className="bg-white border border-[#D8E0E8] rounded p-3">
            <p className="text-xs text-[#4A5A6A]">{t('adminCountExperts')}</p>
            <p className="text-xl font-bold text-[#0E3A63] tabular-nums">{experts.length}</p>
          </div>
          <div className="bg-white border border-[#D8E0E8] rounded p-3">
            <p className="text-xs text-[#4A5A6A]">{t('adminTabMarkets')}</p>
            <p className="text-xl font-bold text-[#0E3A63] tabular-nums">{marketPrices.length}</p>
          </div>
          <div className="bg-white border border-[#D8E0E8] rounded p-3">
            <p className="text-xs text-[#4A5A6A]">{t('adminTabSchemes')}</p>
            <p className="text-xl font-bold text-[#0E3A63] tabular-nums">{schemes.length}</p>
          </div>
          <div className="bg-white border border-[#D8E0E8] rounded p-3">
            <p className="text-xs text-[#4A5A6A]">{t('adminTabErrors')}</p>
            <p className="text-xl font-bold text-[#9E1C1C] tabular-nums">{aiErrors.filter((e) => e.status === 'open').length}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setTab(tb.id)}
            className={`min-h-[42px] px-3.5 rounded border text-sm font-semibold whitespace-nowrap ${
              tab === tb.id
                ? 'bg-[#0E3A63] border-[#0E3A63] text-white'
                : 'bg-white border-[#D8E0E8] text-[#14212E] hover:bg-[#EEF4FA]'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded border flex items-center gap-2 text-sm sm:text-base ${
            feedback.type === 'ok'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
          }`}
        >
          {feedback.type === 'ok' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* LABS MANAGEMENT */}
      {tab === 'labs' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (Boolean(labLat.trim()) !== Boolean(labLng.trim())) {
                notify('err', t('marketsCoordinatePairError'));
                return;
              }
              if (
                (labLat.trim() && (!Number.isFinite(Number(labLat)) || Number(labLat) < -90 || Number(labLat) > 90)) ||
                (labLng.trim() && (!Number.isFinite(Number(labLng)) || Number(labLng) < -180 || Number(labLng) > 180))
              ) {
                notify('err', t('marketsInvalidCoordinates'));
                return;
              }
              runAction(async () => {
                await apiRequest('/api/admin/labs', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: labName,
                    state: labState || 'Andhra Pradesh',
                    district: labDistrict,
                    locality: labLocality,
                    phone: labPhone,
                    address: labAddress,
                    timings: labTimings,
                    lat: labLat.trim() === '' ? null : Number(labLat),
                    lng: labLng.trim() === '' ? null : Number(labLng),
                    services: labServices,
                    verified: labVerified,
                    onSiteTestingVerified: labOnSite,
                    isDemo: labIsDemo,
                  }),
                });
                setLabName('');
                setLabDistrict('');
                setLabLocality('');
                setLabPhone('');
                setLabAddress('');
                setLabTimings('');
                setLabLat('');
                setLabLng('');
                setLabServices('');
                setLabVerified(false);
                setLabOnSite(false);
                setLabIsDemo(false);
              }, t('save'));
            }}
            className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#14212E]">{t('adminAddLab')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required placeholder={t('adminPlaceholderLabName')} value={labName} onChange={(e) => setLabName(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('stateLabel')} value={labState} onChange={(e) => setLabState(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input required placeholder={t('districtLabel')} value={labDistrict} onChange={(e) => setLabDistrict(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('localityLabel')} value={labLocality} onChange={(e) => setLabLocality(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input required placeholder={t('phoneLabel')} value={labPhone} onChange={(e) => setLabPhone(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums" />
              <input placeholder={t('addressLabel')} value={labAddress} onChange={(e) => setLabAddress(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderTimings')} value={labTimings} onChange={(e) => setLabTimings(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <div className="flex gap-2">
                <input type="number" step="any" placeholder={t('adminPlaceholderLat')} value={labLat} onChange={(e) => setLabLat(e.target.value)} className="w-1/2 min-h-[44px] px-2 rounded border border-[#B9C6D3] tabular-nums text-sm" />
                <input type="number" step="any" placeholder={t('adminPlaceholderLng')} value={labLng} onChange={(e) => setLabLng(e.target.value)} className="w-1/2 min-h-[44px] px-2 rounded border border-[#B9C6D3] tabular-nums text-sm" />
              </div>
            </div>
            <input placeholder={t('adminPlaceholderServices')} value={labServices} onChange={(e) => setLabServices(e.target.value)} className="w-full min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={labVerified} onChange={(e) => setLabVerified(e.target.checked)} />{t('adminMarkVerified')}</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={labOnSite} onChange={(e) => setLabOnSite(e.target.checked)} />{t('adminMarkOnSite')}</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={labIsDemo} onChange={(e) => setLabIsDemo(e.target.checked)} />{t('adminMarkAsSample')}</label>
              </div>
              <button type="submit" className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold">{t('adminAddLab')}</button>
            </div>
          </form>

          <div className="bg-white border border-[#D8E0E8] rounded-md overflow-x-auto">
            {labs.length === 0 ? (
              <p className="p-6 text-[#4A5A6A]">{t('adminEmptyLabs')}</p>
            ) : (
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t('nameLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('districtLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('phoneLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('statusLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('actionsLabel')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {labs.map((lab) => (
                    <tr key={lab.id}>
                      <td className="py-2.5 px-3 font-medium">
                        {lab.name}{lab.isDemo ? ` (${t('demoData')})` : ''}
                      </td>
                      <td className="py-2.5 px-3">{[lab.locality, lab.district].filter(Boolean).join(', ')}</td>
                      <td className="py-2.5 px-3 tabular-nums">{lab.phone}</td>
                      <td className="py-2.5 px-3">{lab.verified ? t('verified') : t('unverified')}</td>
                      <td className="py-2.5 px-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () => apiRequest(`/api/admin/labs/${lab.id}`, { method: 'PUT', body: JSON.stringify({ verified: !lab.verified, isDemo: false }) }),
                              t('save')
                            )
                          }
                          className="px-3 py-1.5 rounded border border-[#0E3A63] text-[#0E3A63] text-xs font-semibold whitespace-nowrap"
                        >
                          {t('adminToggleVerify')}
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(() => apiRequest(`/api/admin/labs/${lab.id}`, { method: 'DELETE' }), t('delete'))}
                          className="p-1.5 rounded border border-[#D8E0E8] text-[#9E1C1C]"
                          aria-label={t('delete')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}



      {/* SEPARATE FISH & SHRIMP WATER REFERENCE RANGES */}
      {tab === 'refs' && (
        <div className="space-y-6">
          {(['shrimp', 'fish'] as SpeciesType[]).map((species) => (
            <section key={species} className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
              <h2 className="text-lg font-bold text-[#0E3A63]">
                {species === 'shrimp' ? t('adminShrimpRefs') : t('adminFishRefs')}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">{t('parameterLabel')}</th>
                      <th className="py-2 px-3 font-semibold">{t('adminSafeRange')}</th>
                      <th className="py-2 px-3 font-semibold">{t('adminCautionRange')}</th>
                      <th className="py-2 px-3 font-semibold">{t('adminSource')}</th>
                      <th className="py-2 px-3 font-semibold">{t('actionsLabel')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2]">
                    {references
                      .filter((r) => r.species === species)
                      .map((ref) => (
                        <tr key={`${ref.species}-${ref.parameter}`}>
                          <td className="py-2.5 px-3 font-medium">
                            {language === 'te' ? ref.labelTe : ref.labelEn}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                            {ref.minSafe}–{ref.maxSafe} {ref.expectedUnit}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-[#4A5A6A] whitespace-nowrap">
                            {ref.minCaution}–{ref.maxCaution} {ref.expectedUnit}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#4A5A6A]">{ref.source}</td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => setEditingRef({ ...ref })}
                              className="px-3 py-1.5 rounded border border-[#0E3A63] text-[#0E3A63] text-xs font-semibold"
                            >
                              {t('edit')}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          {editingRef && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    await apiRequest(`/api/admin/references/${editingRef.species}/${editingRef.parameter}`, {
                      method: 'PUT',
                      body: JSON.stringify(editingRef),
                    });
                    setEditingRef(null);
                  }, t('save'));
                }}
                className="bg-white border border-[#D8E0E8] rounded-md max-w-md w-full p-6 space-y-4"
              >
                <h3 className="text-lg font-bold text-[#0E3A63]">
                  {t(editingRef.species)} — {language === 'te' ? editingRef.labelTe : editingRef.labelEn} ({editingRef.expectedUnit})
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">
                    <span className="font-semibold block mb-1">{t('adminSafeMin')}</span>
                    <input
                      type="number"
                      step="any"
                      value={editingRef.minSafe}
                      onChange={(e) => setEditingRef({ ...editingRef, minSafe: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 rounded border border-[#B9C6D3] tabular-nums"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="font-semibold block mb-1">{t('adminSafeMax')}</span>
                    <input
                      type="number"
                      step="any"
                      value={editingRef.maxSafe}
                      onChange={(e) => setEditingRef({ ...editingRef, maxSafe: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 rounded border border-[#B9C6D3] tabular-nums"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="font-semibold block mb-1">{t('adminCautionMin')}</span>
                    <input
                      type="number"
                      step="any"
                      value={editingRef.minCaution}
                      onChange={(e) => setEditingRef({ ...editingRef, minCaution: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 rounded border border-[#B9C6D3] tabular-nums"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="font-semibold block mb-1">{t('adminCautionMax')}</span>
                    <input
                      type="number"
                      step="any"
                      value={editingRef.maxCaution}
                      onChange={(e) => setEditingRef({ ...editingRef, maxCaution: Number(e.target.value) })}
                      className="w-full min-h-[42px] px-3 rounded border border-[#B9C6D3] tabular-nums"
                    />
                  </label>
                </div>
                <label className="text-sm block">
                  <span className="font-semibold block mb-1">{t('adminSource')}</span>
                  <input
                    type="text"
                    value={editingRef.source}
                    onChange={(e) => setEditingRef({ ...editingRef, source: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded border border-[#B9C6D3]"
                  />
                </label>
                <label className="text-sm block">
                  <span className="font-semibold block mb-1">{t('adminApprovedBy')}</span>
                  <input
                    type="text"
                    value={editingRef.approvedBy}
                    onChange={(e) => setEditingRef({ ...editingRef, approvedBy: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded border border-[#B9C6D3]"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingRef(null)} className="min-h-[42px] px-4 rounded border border-[#B9C6D3] font-semibold">
                    {t('cancel')}
                  </button>
                  <button type="submit" className="min-h-[42px] px-4 rounded bg-[#0E3A63] text-white font-semibold">
                    {t('adminSaveRef')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* MARKET PRICES MANAGEMENT */}
      {tab === 'markets' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                await apiRequest('/api/admin/market-prices', {
                  method: 'POST',
                  body: JSON.stringify({
                    species: mktSpecies,
                    variety: mktVariety,
                    sizeGrade: mktGrade,
                    marketName: mktName,
                    state: mktState || 'Andhra Pradesh',
                    district: mktDistrict,
                    pricePerKg: Number(mktPrice || mktRetailPrice),
                    ...(mktPrice ? { wholesalePricePerKg: Number(mktPrice) } : {}),
                    ...(mktRetailPrice ? { retailPricePerKg: Number(mktRetailPrice) } : {}),
                    ...(mktLat ? { lat: Number(mktLat) } : {}),
                    ...(mktLng ? { lng: Number(mktLng) } : {}),
                    source: mktSource || 'Admin Entry',
                    dataStatus: mktDataStatus,
                    isDemo: mktIsDemo,
                  }),
                });
                setMktName('');
                setMktPrice('');
                setMktGrade('');
                setMktSource('');
                setMktSpecies('');
                setMktVariety('');
                setMktState('');
                setMktDistrict('');
                setMktRetailPrice('');
                setMktLat('');
                setMktLng('');
                setMktDataStatus('sample');
                setMktIsDemo(false);
              }, t('save'));
            }}
            className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#14212E]">{t('adminAddMarket')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3">
              <select required value={mktSpecies} onChange={(e) => setMktSpecies(e.target.value as SpeciesType | '')} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white">
                <option value="">{t('pondsSelectSpecies')}</option>
                <option value="shrimp">{t('shrimp')}</option>
                <option value="fish">{t('fish')}</option>
              </select>
              <input required placeholder={t('adminPlaceholderVariety')} value={mktVariety} onChange={(e) => setMktVariety(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input required placeholder={t('adminPlaceholderGrade')} value={mktGrade} onChange={(e) => setMktGrade(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input required placeholder={t('adminPlaceholderMarketName')} value={mktName} onChange={(e) => setMktName(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('stateLabel')} value={mktState} onChange={(e) => setMktState(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input required placeholder={t('districtLabel')} value={mktDistrict} onChange={(e) => setMktDistrict(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input type="number" min="0.01" step="any" placeholder={t('marketsWholesalePrice')} value={mktPrice} onChange={(e) => setMktPrice(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums" />
              <input type="number" min="0.01" step="any" placeholder={t('marketsRetailPrice')} value={mktRetailPrice} onChange={(e) => setMktRetailPrice(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums" />
              <input type="number" step="any" placeholder={t('marketsLatitude')} value={mktLat} onChange={(e) => setMktLat(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums" />
              <input type="number" step="any" placeholder={t('marketsLongitude')} value={mktLng} onChange={(e) => setMktLng(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums" />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input required placeholder={t('sourceLabel')} value={mktSource} onChange={(e) => setMktSource(e.target.value)} className="flex-1 min-w-[200px] min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <select
                value={mktDataStatus}
                onChange={(e) => setMktDataStatus(e.target.value as MarketPrice['dataStatus'])}
                aria-label={t('adminDataStatusLabel')}
                className="min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-sm"
              >
                <option value="manual">{t('marketsStatus_manual')}</option>
                <option value="historical">{t('marketsStatus_historical')}</option>
                <option value="sample">{t('marketsStatus_sample')}</option>
                <option value="live">{t('marketsStatus_live')}</option>
              </select>
              <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={mktIsDemo} onChange={(e) => setMktIsDemo(e.target.checked)} />{t('adminMarkAsSample')}</label>
              <button type="submit" className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold">{t('adminAddMarket')}</button>
            </div>
          </form>

          <div className="bg-white border border-[#D8E0E8] rounded-md overflow-x-auto">
            {marketPrices.length === 0 ? (
              <p className="p-6 text-[#4A5A6A]">{t('adminEmptyMarkets')}</p>
            ) : (
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableMarket')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableSpecies')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableGrade')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTablePrice')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('actionsLabel')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {marketPrices.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-3">{m.marketName}</td>
                      <td className="py-2.5 px-3">{t(m.species)} · {formatVariety(m.variety, language).primary}</td>
                      <td className="py-2.5 px-3">{m.sizeGrade}</td>
                      <td className="py-2.5 px-3 font-semibold tabular-nums">
                        {m.wholesalePricePerKg ? `W ₹${m.wholesalePricePerKg}` : ''}
                        {m.wholesalePricePerKg && m.retailPricePerKg ? ' · ' : ''}
                        {m.retailPricePerKg ? `R ₹${m.retailPricePerKg}` : ''}
                        {!m.wholesalePricePerKg && !m.retailPricePerKg ? `₹${m.pricePerKg}` : ''}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => runAction(() => apiRequest(`/api/admin/market-prices/${m.id}`, { method: 'DELETE' }), t('delete'))}
                          className="p-1.5 rounded border border-[#D8E0E8] text-[#9E1C1C]"
                          aria-label={t('delete')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SCHEMES MANAGEMENT */}
      {tab === 'schemes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#EEF4FA] border border-[#C6D8EC] rounded p-4">
            <div className="text-sm text-[#0E3A63]">
              <p className="font-semibold">{t('adminLastSchemeCheck')}</p>
              <p className="text-xs tabular-nums">
                {serverCapabilities?.lastSchemeCheckAt || '—'}
              </p>
            </div>
            <button
              type="button"
              disabled={verifyingLinks}
              onClick={async () => {
                setVerifyingLinks(true);
                await runAction(async () => {
                  await apiRequest('/api/admin/schemes/verify', { method: 'POST' });
                }, t('schemesLinkVerified'));
                setVerifyingLinks(false);
              }}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded bg-[#0E3A63] text-white text-sm font-semibold disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${verifyingLinks ? 'animate-spin' : ''}`} />
              <span>{verifyingLinks ? t('schemesVerifying') : t('schemesVerifyNowBtn')}</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                await apiRequest('/api/admin/schemes', {
                  method: 'POST',
                  body: JSON.stringify({
                    titleEn: schTitleEn,
                    titleTe: schTitleTe || schTitleEn,
                    departmentEn: schDeptEn || schAuthority,
                    departmentTe: schDeptTe || schDeptEn || schAuthority,
                    summaryEn: schSummaryEn,
                    summaryTe: schSummaryTe || schSummaryEn,
                    eligibilityEn: schEligibilityEn,
                    eligibilityTe: schEligibilityTe || schEligibilityEn,
                    benefitsEn: schBenefitsEn,
                    benefitsTe: schBenefitsTe || schBenefitsEn,
                    applicationProcessEn: schProcessEn,
                    applicationProcessTe: schProcessTe || schProcessEn,
                    officialUrl: schUrl,
                    applicationPortalUrl: schPortalUrl || undefined,
                    contactInfo: schContact || undefined,
                    authority: schAuthority || schDeptEn,
                    source: schAuthority || schDeptEn || 'Official Fisheries Source',
                    status: schStatus,
                    linkVerified: schLinkVerified,
                  }),
                });
                setSchTitleEn('');
                setSchTitleTe('');
                setSchDeptEn('');
                setSchDeptTe('');
                setSchSummaryEn('');
                setSchSummaryTe('');
                setSchEligibilityEn('');
                setSchEligibilityTe('');
                setSchBenefitsEn('');
                setSchBenefitsTe('');
                setSchProcessEn('');
                setSchProcessTe('');
                setSchUrl('https://');
                setSchPortalUrl('');
                setSchContact('');
                setSchAuthority('');
                setSchStatus('active');
                setSchLinkVerified(false);
              }, t('save'));
            }}
            className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#14212E]">{t('adminAddScheme')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder={t('adminPlaceholderSchemeEn')} value={schTitleEn} onChange={(e) => setSchTitleEn(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderSchemeTe')} value={schTitleTe} onChange={(e) => setSchTitleTe(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderDeptEn')} value={schDeptEn} onChange={(e) => setSchDeptEn(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderDeptTe')} value={schDeptTe} onChange={(e) => setSchDeptTe(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderSummaryEn')} value={schSummaryEn} onChange={(e) => setSchSummaryEn(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderSummaryTe')} value={schSummaryTe} onChange={(e) => setSchSummaryTe(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderEligEn')} value={schEligibilityEn} onChange={(e) => setSchEligibilityEn(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderEligTe')} value={schEligibilityTe} onChange={(e) => setSchEligibilityTe(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderBenefitsEn')} value={schBenefitsEn} onChange={(e) => setSchBenefitsEn(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderBenefitsTe')} value={schBenefitsTe} onChange={(e) => setSchBenefitsTe(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderProcessEn')} value={schProcessEn} onChange={(e) => setSchProcessEn(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderProcessTe')} value={schProcessTe} onChange={(e) => setSchProcessTe(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderUrl')} value={schUrl} onChange={(e) => setSchUrl(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderPortalUrl')} value={schPortalUrl} onChange={(e) => setSchPortalUrl(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderAuthority')} value={schAuthority} onChange={(e) => setSchAuthority(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminPlaceholderContact')} value={schContact} onChange={(e) => setSchContact(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <select
                  value={schStatus}
                  onChange={(e) => setSchStatus(e.target.value as GovScheme['status'])}
                  aria-label={t('adminSchemeStatusLabel')}
                  className="min-h-[40px] px-3 rounded border border-[#B9C6D3] bg-white text-sm"
                >
                  <option value="active">{t('schemesStatus_active')}</option>
                  <option value="inactive">{t('schemesStatus_inactive')}</option>
                  <option value="verify">{t('schemesStatus_verify')}</option>
                </select>
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={schLinkVerified} onChange={(e) => setSchLinkVerified(e.target.checked)} />{t('adminMarkLinkVerified')}</label>
              </div>
              <button type="submit" className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold">{t('adminAddScheme')}</button>
            </div>
          </form>

          <div className="bg-white border border-[#D8E0E8] rounded-md divide-y divide-[#E6ECF2]">
            {schemes.map((s) => (
              <div key={s.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="font-bold text-[#0E3A63]">
                    {language === 'te' ? s.titleTe : s.titleEn}{' '}
                    <span className="text-xs font-normal text-[#4A5A6A]">({t(`schemesStatus_${s.status || 'verify'}`)})</span>
                  </p>
                  <p className="text-sm text-[#4A5A6A]">
                    {s.officialUrl} · {s.authority} · {s.lastUpdated}
                    {s.lastVerifiedAt ? ` · ${t('schemesLastVerified')}: ${s.lastVerifiedAt.slice(0, 10)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => runAction(() => apiRequest(`/api/admin/schemes/${s.id}`, { method: 'DELETE' }), t('delete'))}
                  className="p-2 rounded border border-[#D8E0E8] text-[#9E1C1C]"
                  aria-label={t('delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI ERROR REPORTS REVIEW */}
      {tab === 'errors' && (
        <div className="bg-white border border-[#D8E0E8] rounded-md divide-y divide-[#E6ECF2]">
          {aiErrors.length === 0 ? (
            <p className="p-6 text-[#4A5A6A]">{t('adminEmptyErrors')}</p>
          ) : (
            aiErrors.map((errItem) => (
              <div key={errItem.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-semibold text-[#14212E]">
                    {errItem.farmerName} · {t(`adminCtx_${errItem.contextType}`)} ·{' '}
                    <span className="text-xs text-[#0E3A63]">{t(`adminErrStatus_${errItem.status}`)}</span>
                  </p>
                  <p className="text-sm sm:text-base text-[#14212E]">{errItem.description}</p>
                  <p className="text-xs text-[#4A5A6A] tabular-nums">{errItem.createdAt.slice(0, 10)}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () => apiRequest(`/api/admin/ai-errors/${errItem.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'reviewed' }) }),
                        t('adminMarkReviewed')
                      )
                    }
                    className="min-h-[38px] px-3 rounded border border-[#0E3A63] text-[#0E3A63] text-xs font-semibold"
                  >
                    {t('adminMarkReviewed')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () => apiRequest(`/api/admin/ai-errors/${errItem.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) }),
                        t('adminMarkResolved')
                      )
                    }
                    className="min-h-[38px] px-3 rounded bg-[#1B6B4A] text-white text-xs font-semibold"
                  >
                    {t('adminMarkResolved')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* FARMERS ACCOUNTS */}
      {tab === 'farmers' && (
        <div className="bg-white border border-[#D8E0E8] rounded-md overflow-x-auto">
          {farmers.length === 0 ? (
            <p className="p-6 text-[#4A5A6A]">{t('adminEmptyFarmers')}</p>
          ) : (
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">{t('nameLabel')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('phoneLabel')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('districtLabel')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('languageLabel')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('typeLabel')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {farmers.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 px-3 font-medium">{f.name}</td>
                    <td className="py-2.5 px-3 tabular-nums">{f.mobile}</td>
                    <td className="py-2.5 px-3">{f.location}</td>
                    <td className="py-2.5 px-3">{f.preferredLanguage === 'te' ? 'తెలుగు' : 'English'}</td>
                    <td className="py-2.5 px-3">{t('registeredLabel')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* SYSTEM ACTIVITY */}
      {tab === 'activity' && (
        <div className="bg-white border border-[#D8E0E8] rounded-md divide-y divide-[#E6ECF2]">
          {activityLogs.length === 0 ? (
            <p className="p-6 text-[#4A5A6A]">{t('adminEmptyActivity')}</p>
          ) : (
            activityLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-[#14212E]">
                    {log.action} · <span className="font-normal text-[#4A5A6A]">{log.details}</span>
                  </p>
                  <p className="text-xs text-[#4A5A6A]">
                    {log.userName} ({log.role === 'admin' ? t('profileRoleAdmin') : t('profileRoleFarmer')})
                  </p>
                </div>
                <span className="text-xs text-[#4A5A6A] tabular-nums whitespace-nowrap">
                  {log.createdAt.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))
          )}
        </div>
      )}
      {/* EXPERTS MANAGEMENT */}
      {tab === 'experts' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!expName.trim()) return;
              runAction(async () => {
                const res = await apiRequest<{ expert: ExpertContact }>('/api/admin/experts', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: expName.trim(),
                    roleTitle: expAvail.trim() || 'Aquaculture Specialist',
                    category: 'aquaculture_expert',
                    specialization: expSpec,
                    state: 'Andhra Pradesh',
                    district: expDistrict.trim(),
                    address: expAvail.trim() || 'District Fisheries Office',
                    phone: expPhone.trim() || 'Verify via District Office',
                    verified: false,
                  }),
                });
                if (onExpertsChange) onExpertsChange([res.expert, ...experts]);
                setExpName('');
                setExpDistrict('');
                setExpPhone('');
                setExpAvail('');
              }, t('save'));
            }}
            className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-[#14212E]">{t('adminAddExpertBtn')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input required placeholder={t('adminExpertName')} value={expName} onChange={(e) => setExpName(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <select value={expSpec} onChange={(e) => setExpSpec(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white">
                <option value="shrimp_health">{t('expertsSpec_shrimp_health')}</option>
                <option value="fish_health">{t('expertsSpec_fish_health')}</option>
                <option value="water_quality">{t('expertsSpec_water_quality')}</option>
                <option value="hatchery">{t('expertsSpec_hatchery')}</option>
              </select>
              <input required placeholder={t('adminExpertDistrict')} value={expDistrict} onChange={(e) => setExpDistrict(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminExpertPhone')} value={expPhone} onChange={(e) => setExpPhone(e.target.value)} className="min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
              <input placeholder={t('adminExpertAvail')} value={expAvail} onChange={(e) => setExpAvail(e.target.value)} className="sm:col-span-2 min-h-[44px] px-3 rounded border border-[#B9C6D3]" />
            </div>
            <button type="submit" className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold text-sm">
              {t('adminAddExpertBtn')}
            </button>
          </form>

          <div className="bg-white border border-[#D8E0E8] rounded-md divide-y divide-[#E6ECF2]">
            {experts.length === 0 ? (
              <p className="p-6 text-[#4A5A6A]">{t('expertsEmpty')}</p>
            ) : (
              experts.map((exp) => {
                const specLabels: Record<string, string> = {
                  shrimp_health: t('expertsSpec_shrimp_health'),
                  fish_health: t('expertsSpec_fish_health'),
                  water_quality: t('expertsSpec_water_quality'),
                  hatchery: t('expertsSpec_hatchery'),
                };
                return (
                <div key={exp.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#0E3A63]">{exp.name}</p>
                    <p className="text-sm text-[#4A5A6A]">
                      {specLabels[exp.specialization] || exp.specialization} · {exp.district} · {exp.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(async () => {
                        await apiRequest(`/api/admin/experts/${exp.id}`, { method: 'DELETE' });
                        if (onExpertsChange) onExpertsChange(experts.filter((item) => item.id !== exp.id));
                      }, t('delete'))
                    }
                    className="min-h-[38px] px-3 rounded border border-[#F5C2C2] text-[#9E1C1C] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#FEF2F2] self-start sm:self-center"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t('delete')}</span>
                  </button>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
