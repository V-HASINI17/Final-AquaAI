import React, { useState } from 'react';
import { Plus, Pencil, Check, AlertCircle, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { SPECIES_VARIETIES, formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import { VoiceFormButton } from './VoiceFormButton';
import { TranslatedText } from './TranslatedText';
import type { FarmingStage, Pond, SpeciesType, WaterReport, DailyLog } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface PondsPageProps {
  ponds: Pond[];
  reports: WaterReport[];
  dailyLogs: DailyLog[];
  selectedPondId: string;
  onSelectPond: (id: string) => void;
  onPondsChange: (ponds: Pond[]) => void;
  onNavigate: (page: PageId) => void;
}

const DEFAULT_FORM = {
  name: '',
  areaAcres: '',
  species: '' as SpeciesType | '',
  variety: '',
  stockingDate: '',
  initialStockingQty: '',
  farmingStage: 'grow_out' as FarmingStage,
  notes: '',
  state: '',
  district: '',
  locality: '',
};

export function PondsPage({
  ponds,
  reports,
  dailyLogs,
  selectedPondId,
  onSelectPond,
  onPondsChange,
  onNavigate,
}: PondsPageProps) {
  const { language, t } = useLanguage();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const openNew = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setError(null);
    setSuccess(null);
    setShowForm(true);
  };

  const openEdit = (pond: Pond) => {
    setEditingId(pond.id);
    setForm({
      name: pond.name,
      areaAcres: String(pond.areaAcres),
      species: pond.species,
      variety: pond.variety,
      stockingDate: pond.stockingDate,
      initialStockingQty: pond.initialStockingQty === null ? '' : String(pond.initialStockingQty),
      farmingStage: pond.farmingStage,
      notes: pond.notes || '',
      state: pond.state || '',
      district: pond.district || '',
      locality: pond.locality || '',
    });
    setError(null);
    setSuccess(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const areaAcres = Number(form.areaAcres);
    if (
      !form.name.trim() ||
      !form.areaAcres ||
      !Number.isFinite(areaAcres) ||
      areaAcres <= 0 ||
      !form.species
    ) {
      setError(t('pondsValidationRequired'));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        areaAcres,
        species: form.species,
        variety: form.variety.trim(),
        stockingDate: form.stockingDate,
        initialStockingQty: form.initialStockingQty.trim() ? Number(form.initialStockingQty) : null,
        farmingStage: form.farmingStage,
        notes: form.notes.trim(),
        state: form.state.trim(),
        district: form.district.trim(),
        locality: form.locality.trim(),
      };
      if (editingId) {
        const res = await apiRequest<{ pond: Pond }>(`/api/ponds/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onPondsChange(ponds.map((p) => (p.id === editingId ? res.pond : p)));
      } else {
        const res = await apiRequest<{ pond: Pond }>('/api/ponds', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onPondsChange([res.pond, ...ponds]);
        onSelectPond(res.pond.id);
      }
      setSuccess(t('pondsSavedMsg'));
      setShowForm(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.code === 'NETWORK_ERROR'
            ? t('networkError')
            : err.message
          : t('networkError')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/ponds/${id}`, { method: 'DELETE' });
      const next = ponds.filter((p) => p.id !== id);
      onPondsChange(next);
      setSuccess(t('pondsDeletedMsg'));
      if (selectedPondId === id) {
        onSelectPond(next[0]?.id || '');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('networkError'));
    }
  };

  const getStageLabel = (stage: FarmingStage) => {
    const map: Record<FarmingStage, string> = {
      preparation: t('stagePreparation'),
      stocking: t('stageStocking'),
      grow_out: t('stageGrowOut'),
      mid_culture: t('stageMidCulture'),
      pre_harvest: t('stagePreHarvest'),
      harvest: t('stageHarvest'),
    };
    return map[stage] || stage;
  };

  const speciesOptions = SPECIES_VARIETIES.filter((v) => v.species === form.species);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D8E0E8] pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('pondsTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('pondsSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="w-5 h-5" />
          <span>{t('pondsAddBtn')}</span>
        </button>
      </div>

      {success && (
        <div className="p-3.5 rounded bg-[#EDF6F1] border border-[#B8DEC9] text-[#145339] flex items-center gap-2">
          <Check className="w-5 h-5" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-[#D8E0E8] rounded-md p-6 space-y-5">
          <h2 className="text-xl font-bold text-[#0E3A63]">
            {editingId ? t('pondsEditTitle') : t('pondsNewTitle')}
          </h2>

          <VoiceFormButton
            formType="pond"
            onFieldsExtracted={(fields) => {
              setForm((prev) => ({
                ...prev,
                name: typeof fields.name === 'string' && fields.name.trim() ? fields.name.trim() : prev.name,
                areaAcres:
                  typeof fields.areaAcres === 'number' && fields.areaAcres > 0
                    ? String(fields.areaAcres)
                    : prev.areaAcres,
                species:
                  fields.species === 'fish' || fields.species === 'shrimp'
                    ? fields.species
                    : prev.species,
                variety:
                  typeof fields.variety === 'string' && fields.variety.trim()
                    ? fields.variety.trim()
                    : prev.variety,
                stockingDate:
                  typeof fields.stockingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fields.stockingDate)
                    ? fields.stockingDate
                    : prev.stockingDate,
                initialStockingQty:
                  typeof fields.initialStockingQty === 'number' && fields.initialStockingQty >= 0
                    ? String(Math.round(fields.initialStockingQty))
                    : prev.initialStockingQty,
                notes:
                  typeof fields.notes === 'string' && fields.notes.trim()
                    ? fields.notes.trim()
                    : prev.notes,
              }));
            }}
            hintTe="ఉదాహరణ: 'చెరువు పేరు వెంకటేశ్వర 2, విస్తీర్ణం 3 ఎకరాలు, రొయ్యలు వన్నామీ, 150000 పిల్లలు'"
            hintEn="Example: 'Pond Venkateswara 2, 3 acres, shrimp Vannamei, stocking count 150000'"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsName')}</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={t('pondsNamePlaceholder')}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsArea')}</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={form.areaAcres}
                onChange={(e) => setForm({ ...form, areaAcres: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsSpecies')}</label>
              <select
                value={form.species}
                required
                onChange={(e) => {
                  const sp = e.target.value as SpeciesType | '';
                  setForm({
                    ...form,
                    species: sp,
                    variety: '',
                  });
                }}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
              >
                <option value="">{t('pondsSelectSpecies')}</option>
                <option value="shrimp">{t('shrimp')}</option>
                <option value="fish">{t('fish')}</option>
              </select>
              <p className="text-xs text-[#4A5A6A] mt-1">{t('pondsSpeciesHelp')}</p>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsVariety')}</label>
              <input
                type="text"
                list={`variety-list-${form.species}`}
                value={form.variety}
                onChange={(e) => setForm({ ...form, variety: e.target.value })}
                placeholder={t('pondsVarietyPlaceholder')}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
              <datalist id={`variety-list-${form.species}`}>
                {speciesOptions.map((opt) => (
                  <option
                    key={opt.id}
                    value={language === 'te' ? opt.nameTe : opt.nameEn}
                  />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsStockingDate')}</label>
              <input
                type="date"
                value={form.stockingDate}
                onChange={(e) => setForm({ ...form, stockingDate: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsStockingQty')}</label>
              <input
                type="number"
                min="0"
                value={form.initialStockingQty}
                onChange={(e) => setForm({ ...form, initialStockingQty: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsStage')}</label>
              <select
                value={form.farmingStage}
                onChange={(e) => setForm({ ...form, farmingStage: e.target.value as FarmingStage })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
              >
                <option value="preparation">{t('stagePreparation')}</option>
                <option value="stocking">{t('stageStocking')}</option>
                <option value="grow_out">{t('stageGrowOut')}</option>
                <option value="mid_culture">{t('stageMidCulture')}</option>
                <option value="pre_harvest">{t('stagePreHarvest')}</option>
                <option value="harvest">{t('stageHarvest')}</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('pondsNotes')}</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('stateLabel')}</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('districtLabel')}</label>
              <input
                type="text"
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">{t('locLocalityPlaceholder')}</label>
              <input
                type="text"
                value={form.locality}
                onChange={(e) => setForm({ ...form, locality: e.target.value })}
                className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold"
            >
              {saving ? t('loading') : t('save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[46px] px-6 rounded border border-[#B9C6D3] text-[#14212E] font-semibold hover:bg-[#F2F5F8]"
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      )}

      {ponds.length === 0 && !showForm ? (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-3">
          <p className="text-base text-[#4A5A6A]">{t('dashNoPonds')}</p>
          <button
            type="button"
            onClick={openNew}
            className="min-h-[46px] px-6 rounded bg-[#0E3A63] text-white font-semibold"
          >
            {t('dashAddFirstPond')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {ponds.map((pond) => {
            const isSelected = selectedPondId === pond.id;
            const pondReportsCount = reports.filter((r) => r.pondId === pond.id).length;
            const pondLogsCount = dailyLogs.filter((l) => l.pondId === pond.id).length;
            const v = formatVariety(pond.variety, language);

            return (
              <article
                key={pond.id}
                className={`bg-white rounded-md border p-5 space-y-4 ${
                  isSelected ? 'border-[#0E3A63] ring-1 ring-[#0E3A63]' : 'border-[#D8E0E8]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-[#0E3A63]"><TranslatedText text={pond.name} /></h3>
                    <p className="text-sm text-[#4A5A6A] mt-0.5">
                      {pond.species === 'shrimp' ? t('shrimp') : t('fish')} · {v.primary}
                      {v.scientific && v.scientific !== v.primary ? (
                        <span className="text-xs text-[#64748B]"> ({v.scientific})</span>
                      ) : null}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="text-xs font-semibold text-[#1B6B4A]">
                      {t('pondsSelected')}
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm pt-2 border-t border-[#E6ECF2]">
                  <div>
                    <dt className="text-[#4A5A6A]">{t('pondsArea')}</dt>
                    <dd className="font-semibold tabular-nums">{pond.areaAcres} {t('acres')}</dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5A6A]">{t('pondsStage')}</dt>
                    <dd className="font-semibold">{getStageLabel(pond.farmingStage)}</dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5A6A]">{t('pondsStockingDate')}</dt>
                    <dd className="font-semibold tabular-nums">{pond.stockingDate}</dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5A6A]">{t('pondsStockingQty')}</dt>
                    <dd className="font-semibold tabular-nums">
                      {pond.initialStockingQty === null
                        ? language === 'te'
                          ? 'తెలియజేయలేదు'
                          : 'Not provided'
                        : pond.initialStockingQty.toLocaleString()}
                    </dd>
                  </div>
                </dl>

                <div className="text-sm text-[#4A5A6A] tabular-nums">
                  {t('navReports')}: {pondReportsCount} · {t('navDaily')}: {pondLogsCount}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E6ECF2]">
                  <button
                    type="button"
                    onClick={() => { onSelectPond(pond.id); onNavigate('reports'); }}
                    className="min-h-[42px] px-3.5 rounded bg-[#0E3A63] text-white text-sm font-semibold hover:bg-[#0A2B4B]"
                  >
                    {t('pondsViewReports')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { onSelectPond(pond.id); onNavigate('daily'); }}
                    className="min-h-[42px] px-3.5 rounded bg-[#EEF4FA] text-[#0E3A63] text-sm font-semibold hover:bg-[#DCE7F3]"
                  >
                    {t('pondsAddDaily')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(pond)}
                    className="min-h-[42px] px-3 rounded border border-[#D8E0E8] text-sm font-medium inline-flex items-center gap-1 hover:bg-[#F2F5F8]"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>{t('edit')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(pond.id)}
                    className="min-h-[42px] px-3 rounded border border-[#D8E0E8] text-sm font-medium text-[#9E1C1C] inline-flex items-center gap-1 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t('delete')}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
