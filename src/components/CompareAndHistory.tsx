import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { CheckSquare, Square, Plus, Printer, RefreshCw, AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import { TranslatedText } from './TranslatedText';
import type { PageId } from './PortalLayout';
import type {
  AnalysisResult,
  CalendarTask,
  DailyLog,
  Pond,
  ReferenceRange,
  WaterParamKey,
  WaterReport,
} from '../../shared/types';

// =========================================================================
// POND COMPARISON
// =========================================================================

export function ComparePage({
  ponds,
  reports,
  dailyLogs,
}: {
  ponds: Pond[];
  reports: WaterReport[];
  dailyLogs: DailyLog[];
}) {
  const { t } = useLanguage();
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    ponds.slice(0, 2).map((p) => p.id)
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const chosenPonds = ponds.filter((p) => selectedIds.includes(p.id));

  const chartData = useMemo(
    () =>
      chosenPonds.map((p) => {
        const logs = dailyLogs.filter((l) => l.pondId === p.id);
        const avgFeed =
          logs.length > 0
            ? Math.round((logs.reduce((acc, l) => acc + l.feedQuantityKg, 0) / logs.length) * 10) / 10
            : 0;
        const totalMortality = logs.reduce((acc, l) => acc + l.mortalityCount, 0);
        return {
          name: p.name,
          avgFeed,
          totalMortality,
        };
      }),
    [chosenPonds, dailyLogs]
  );

  const paramKeys: WaterParamKey[] = [
    'ph',
    'dissolvedOxygen',
    'ammonia',
    'nitrite',
    'alkalinity',
    'hardness',
    'salinity',
    'temperature',
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('compareTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('compareSubtitle')}</p>
      </div>

      {/* Pond Selection */}
      <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-wrap gap-3">
        {ponds.map((p) => {
          const active = selectedIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => toggle(p.id)}
              className={`min-h-[44px] px-4 rounded border font-semibold text-sm inline-flex items-center gap-2 ${
                active
                  ? 'bg-[#0E3A63] border-[#0E3A63] text-white'
                  : 'bg-white border-[#B9C6D3] text-[#14212E] hover:bg-[#EEF4FA]'
              }`}
            >
              {active ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              <span><TranslatedText text={p.name} /> ({t(p.species)})</span>
            </button>
          );
        })}
      </div>

      {chosenPonds.length < 2 ? (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center text-[#4A5A6A]">
          <p className="text-base font-medium">{t('compareSelectPrompt')}</p>
          <p className="text-sm mt-1">{t('compareEmptyHint')}</p>
        </div>
      ) : (
        <>
          <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
            <h2 className="text-lg font-bold text-[#14212E]">{t('compareLatestWater')}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm sm:text-base">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t('parameterLabel')}</th>
                    {chosenPonds.map((p) => {
                      const latest = reports.find((r) => r.pondId === p.id && r.confirmed);
                      return (
                        <th key={p.id} className="py-2.5 px-3 font-semibold">
                          <TranslatedText text={p.name} />
                          <span className="block text-xs font-normal text-[#4A5A6A] tabular-nums">
                            {latest ? latest.testingDate : t('dashNoReports')}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {paramKeys.map((pk) => (
                    <tr key={pk}>
                      <td className="py-2.5 px-3 font-medium">{t(`param_${pk}`)}</td>
                      {chosenPonds.map((p) => {
                        const latest = reports.find((r) => r.pondId === p.id && r.confirmed);
                        const m = latest?.measurements[pk];
                        return (
                          <td key={p.id} className="py-2.5 px-3 tabular-nums">
                            {m && m.value !== null ? `${m.value} ${m.unit}` : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="bg-white border border-[#D8E0E8] rounded-md p-5">
              <h2 className="text-lg font-bold text-[#14212E] mb-3">{t('compareFeedChart')}</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF2" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <Tooltip formatter={(val) => [`${val} ${t('kg')}`, t('compareFeedChart')]} />
                    <Bar dataKey="avgFeed" fill="#0E3A63" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="bg-white border border-[#D8E0E8] rounded-md p-5">
              <h2 className="text-lg font-bold text-[#14212E] mb-3">{t('compareMortalityChart')}</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF2" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <Tooltip formatter={(val) => [val, t('compareMortalityChart')]} />
                    <Bar dataKey="totalMortality" fill="#1B6B4A" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

// =========================================================================
// CALENDAR
// =========================================================================

export function CalendarPage({
  ponds,
  tasks,
  demoMode = false,
  onTasksChange,
}: {
  ponds: Pond[];
  tasks: CalendarTask[];
  demoMode?: boolean;
  onTasksChange: (tasks: CalendarTask[]) => void;
}) {
  const { t } = useLanguage();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [pondId, setPondId] = useState(ponds[0]?.id || '');
  const [type, setType] = useState<CalendarTask['type']>('water_test');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ task: CalendarTask }>('/api/calendar', {
        method: 'POST',
        body: JSON.stringify({ title, dueDate, pondId, type }),
      });
      onTasksChange([res.task, ...tasks]);
      setTitle('');
    } finally {
      setSaving(false);
    }
  };

  const toggleDone = async (task: CalendarTask) => {
    try {
      const res = await apiRequest<{ task: CalendarTask }>(`/api/calendar/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !task.completed }),
      });
      onTasksChange(tasks.map((tk) => (tk.id === task.id ? res.task : tk)));
    } catch {
      // ignore
    }
  };

  const deleteTask = async (taskId: string) => {
    try {
      await apiRequest(`/api/calendar/${taskId}`, { method: 'DELETE' });
      onTasksChange(tasks.filter((tk) => tk.id !== taskId));
    } catch {
      // ignore
    }
  };

  const upcoming = tasks.filter((tk) => !tk.completed);
  const completed = tasks.filter((tk) => tk.completed);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('calendarTitle')}</h1>
        </div>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('calendarSubtitle')}</p>
        <p className="mt-1.5 text-xs text-[#7A4800]">{t('calendarLocalNote')}</p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-4">
        <h2 className="text-lg font-bold text-[#14212E]">{t('calendarAddTitle')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('calendarTaskTitlePlaceholder')}
            className="sm:col-span-2 min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
          />
          <input
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label={t('calendarDueDate')}
            className="min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
          />
          <select
            value={pondId}
            onChange={(e) => setPondId(e.target.value)}
            aria-label={t('selectPond')}
            className="min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
          >
            <option value="">{t('allPonds')}</option>
            {ponds.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CalendarTask['type'])}
            aria-label={t('calendarType')}
            className="min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-sm"
          >
            <option value="water_test">{t('calType_water_test')}</option>
            <option value="daily_log">{t('calType_daily_log')}</option>
            <option value="growth_check">{t('calType_growth_check')}</option>
            <option value="follow_up">{t('calType_follow_up')}</option>
            <option value="general">{t('calType_general')}</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t('calendarAddBtn')}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
          <h2 className="text-lg font-bold text-[#14212E]">{t('calendarUpcoming')} ({upcoming.length})</h2>
          {upcoming.length === 0 ? (
            <p className="text-sm text-[#4A5A6A]">{t('calendarEmptyUpcoming')}</p>
          ) : (
            <ul className="divide-y divide-[#E6ECF2]">
              {upcoming.map((tk) => (
                <li key={tk.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#14212E]"><TranslatedText text={tk.title} /></p>
                    <p className="text-sm text-[#4A5A6A] tabular-nums">
                      {tk.dueDate} · {t(`calType_${tk.type}`)}
                      {ponds.find((p) => p.id === tk.pondId)?.name ? (
                        <> · <TranslatedText text={ponds.find((p) => p.id === tk.pondId)?.name || ''} /></>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleDone(tk)}
                      className="min-h-[38px] px-3 rounded border border-[#1B6B4A] text-[#1B6B4A] text-xs font-semibold whitespace-nowrap hover:bg-[#EDF6F1]"
                    >
                      {t('calendarMarkDone')}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTask(tk.id)}
                      className="min-h-[38px] px-2.5 rounded border border-[#F5C2C2] text-[#9E1C1C] hover:bg-[#FEF2F2]"
                      title={t('calendarDeleteBtn')}
                      aria-label={t('calendarDeleteBtn')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
          <h2 className="text-lg font-bold text-[#14212E]">{t('calendarCompleted')} ({completed.length})</h2>
          {completed.length === 0 ? (
            <p className="text-sm text-[#4A5A6A]">{t('calendarEmptyCompleted')}</p>
          ) : (
            <ul className="divide-y divide-[#E6ECF2]">
              {completed.map((tk) => (
                <li key={tk.id} className="py-3 flex items-start justify-between gap-3 opacity-80">
                  <div>
                    <p className="font-medium line-through text-[#4A5A6A]"><TranslatedText text={tk.title} /></p>
                    <p className="text-sm text-[#4A5A6A] tabular-nums">{tk.dueDate}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleDone(tk)}
                    className="min-h-[38px] px-3 rounded border border-[#D8E0E8] text-xs font-semibold whitespace-nowrap hover:bg-[#F2F5F8]"
                  >
                    {t('calendarMarkUndo')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

// =========================================================================
// REPORTS & HISTORY ARCHIVE
// =========================================================================

export function HistoryPage({
  ponds,
  reports,
  analyses,
  dailyLogs,
  calendarTasks = [],
  demoMode: _demoMode = false,
  references: _references = [],
  onAnalysesChange,
  onNavigate,
}: {
  ponds: Pond[];
  reports: WaterReport[];
  analyses: AnalysisResult[];
  dailyLogs: DailyLog[];
  calendarTasks?: CalendarTask[];
  demoMode?: boolean;
  references?: ReferenceRange[];
  onAnalysesChange?: (next: AnalysisResult[]) => void;
  onNavigate?: (page: PageId) => void;
}) {
  const { language, t } = useLanguage();
  const [tab, setTab] = useState<'all_ponds' | 'calendar' | 'reports' | 'analyses' | 'daily'>('reports');
  const [pondFilter, setPondFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [regenError, setRegenError] = useState<string | null>(null);

  const matchPond = (id: string) => pondFilter === 'all' || id === pondFilter;

  const filteredReports = reports.filter(
    (r) => matchPond(r.pondId) && (!dateFilter || r.testingDate === dateFilter)
  );
  const filteredAnalyses = analyses.filter(
    (a) => matchPond(a.pondId) && (!dateFilter || a.createdAt.slice(0, 10) === dateFilter)
  );
  const filteredLogs = dailyLogs.filter(
    (l) => matchPond(l.pondId) && (!dateFilter || l.date === dateFilter)
  );
  const filteredTasks = calendarTasks.filter(
    (tk) => matchPond(tk.pondId) && (!dateFilter || tk.dueDate === dateFilter)
  );

  // Previous vs Current Water Report Comparison for selected pond (or latest pond with >=2 reports)
  const comparePondId = pondFilter !== 'all' ? pondFilter : ponds.find((p) => reports.filter((r) => r.pondId === p.id).length >= 2)?.id || '';
  const comparePondReports = useMemo(
    () =>
      comparePondId
        ? [...reports]
            .filter((r) => r.pondId === comparePondId)
            .sort((a, b) => b.testingDate.localeCompare(a.testingDate) || b.createdAt.localeCompare(a.createdAt))
        : [],
    [comparePondId, reports]
  );
  const currReport = comparePondReports[0] || null;
  const prevReport = comparePondReports[1] || null;

  const paramKeys: WaterParamKey[] = [
    'ph',
    'dissolvedOxygen',
    'ammonia',
    'nitrite',
    'alkalinity',
    'hardness',
    'salinity',
    'temperature',
  ];

  const statusLabel = (s: string) => {
    switch (s) {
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

  const regenerateInActiveLanguage = async (analysis: AnalysisResult) => {
    setRegeneratingId(analysis.id);
    setRegenError(null);
    try {
      const res = await apiRequest<{ analysis: AnalysisResult }>('/api/analysis', {
        method: 'POST',
        body: JSON.stringify({ reportId: analysis.reportId, language }),
      });
      if (onAnalysesChange) {
        onAnalysesChange([res.analysis, ...analyses]);
      }
    } catch (err) {
      setRegenError(err instanceof ApiError ? err.message : t('networkError'));
    } finally {
      setRegeneratingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('historyTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('historySubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] font-semibold text-sm hover:bg-[#EEF4FA] whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          <span>{t('printPdf')}</span>
        </button>
      </div>

      {/* Pond Selector & Date Navigation */}
      <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row gap-3 no-print">
        <select
          value={pondFilter}
          onChange={(e) => setPondFilter(e.target.value)}
          aria-label={t('selectPond')}
          className="sm:w-64 min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
        >
          <option value="all">{t('allPonds')}</option>
          {ponds.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({t(p.species)})
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label={t('historyFilterDate')}
          className="sm:w-52 min-h-[44px] px-3 rounded border border-[#B9C6D3] tabular-nums text-base"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="min-h-[44px] px-4 rounded border border-[#D8E0E8] text-sm font-medium hover:bg-[#F2F5F8]"
          >
            {t('clearFilter')}
          </button>
        )}
      </div>

      {/* 5 Complete Tabs: All Ponds · Calendar · Water Reports · AI Analysis · Daily Logs */}
      <div className="flex flex-wrap gap-2 no-print">
        {(
          [
            { id: 'all_ponds', label: t('historyAllPondsTab') },
            { id: 'calendar', label: t('historyCalendarTab') },
            { id: 'reports', label: t('historyTabReports') },
            { id: 'analyses', label: t('historyTabAnalyses') },
            { id: 'daily', label: t('historyTabDaily') },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] px-4 rounded border text-sm font-semibold whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#0E3A63] border-[#0E3A63] text-white'
                : 'bg-white border-[#D8E0E8] text-[#14212E] hover:bg-[#F2F5F8]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {regenError && (
        <div role="alert" className="p-3.5 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm">
          {regenError}
        </div>
      )}

      {/* ALL PONDS OVERVIEW TAB */}
      {tab === 'all_ponds' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ponds.length === 0 ? (
            <div className="bg-white border border-[#D8E0E8] rounded-md p-6 text-[#4A5A6A] col-span-full">
              {t('dashNoPonds')}
            </div>
          ) : (
            ponds.map((p) => {
              const pReports = reports.filter((r) => r.pondId === p.id);
              const pLogs = dailyLogs.filter((l) => l.pondId === p.id);
              const pAnalyses = analyses.filter((a) => a.pondId === p.id);
              const v = formatVariety(p.variety, language);
              return (
                <div key={p.id} className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-[#0E3A63]"><TranslatedText text={p.name} /></h2>
                      <p className="text-sm text-[#4A5A6A]">
                        {t(p.species)} · {v.primary} · <span className="tabular-nums">{p.areaAcres}</span> {t('acres')}
                      </p>
                    </div>
                  </div>
                  <div className="text-sm text-[#14212E] flex flex-wrap gap-x-4 gap-y-1 tabular-nums pt-2 border-t border-[#E6ECF2]">
                    <span>{t('historyTabReports')}: {pReports.length}</span>
                    <span>{t('historyTabAnalyses')}: {pAnalyses.length}</span>
                    <span>{t('historyTabDaily')}: {pLogs.length}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPondFilter(p.id);
                      setTab('reports');
                    }}
                    className="min-h-[40px] px-4 rounded bg-[#EEF4FA] text-[#0E3A63] text-sm font-semibold hover:bg-[#DCE7F3]"
                  >
                    {t('historyTabReports')}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* CALENDAR TAB */}
      {tab === 'calendar' && (
        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3 print-card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#0E3A63]">{t('historyCalendarTab')}</h2>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-sm font-semibold text-[#0E3A63] hover:underline no-print"
              >
                {t('calendarAddTitle')}
              </button>
            )}
          </div>
          {filteredTasks.length === 0 ? (
            <p className="text-sm text-[#4A5A6A]">{t('calendarEmptyUpcoming')}</p>
          ) : (
            <ul className="divide-y divide-[#E6ECF2]">
              {filteredTasks.map((tk) => (
                <li key={tk.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className={`font-semibold ${tk.completed ? 'line-through text-[#4A5A6A]' : 'text-[#14212E]'}`}>
                      <TranslatedText text={tk.title} />
                    </p>
                    <p className="text-sm text-[#4A5A6A] tabular-nums">
                      {tk.dueDate} · {t(`calType_${tk.type}`)}
                      {ponds.find((p) => p.id === tk.pondId)?.name ? (
                        <> · <TranslatedText text={ponds.find((p) => p.id === tk.pondId)?.name || ''} /></>
                      ) : null}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${tk.completed ? 'bg-[#EDF6F1] text-[#145339]' : 'bg-[#FFF8EB] text-[#7A4800]'}`}>
                    {tk.completed ? t('calendarCompleted') : t('calendarUpcoming')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* WATER REPORTS + PREVIOUS VS CURRENT COMPARISON */}
      {tab === 'reports' && (
        <div className="space-y-5">
          {currReport && prevReport ? (
            <section className="bg-white border border-[#0E3A63] rounded-md p-5 space-y-3 print-card">
              <div>
                <h2 className="text-lg font-bold text-[#0E3A63]">{t('historyCompareTitle')}</h2>
                <p className="text-sm text-[#4A5A6A] tabular-nums">
                  {ponds.find((p) => p.id === comparePondId)?.name} · {prevReport.testingDate} → {currReport.testingDate}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm sm:text-base">
                  <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">{t('parameterLabel')}</th>
                      <th className="py-2.5 px-3 font-semibold">
                        {t('historyComparePrev')} ({prevReport.testingDate})
                      </th>
                      <th className="py-2.5 px-3 font-semibold">
                        {t('historyCompareCurr')} ({currReport.testingDate})
                      </th>
                      <th className="py-2.5 px-3 font-semibold">{t('historyChangeCol')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2]">
                    {paramKeys.map((pk) => {
                      const prevVal = prevReport.measurements[pk]?.value ?? null;
                      const currVal = currReport.measurements[pk]?.value ?? null;
                      const unit = currReport.measurements[pk]?.unit || prevReport.measurements[pk]?.unit || '';
                      const diff =
                        prevVal !== null && currVal !== null
                          ? Math.round((currVal - prevVal) * 100) / 100
                          : null;
                      return (
                        <tr key={pk}>
                          <td className="py-2.5 px-3 font-medium">{t(`param_${pk}`)}</td>
                          <td className="py-2.5 px-3 tabular-nums">
                            {prevVal !== null ? `${prevVal} ${unit}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums font-semibold">
                            {currVal !== null ? `${currVal} ${unit}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-[#4A5A6A]">
                            {diff === null ? '—' : diff > 0 ? `+${diff} ${unit}` : `${diff} ${unit}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <p className="text-sm text-[#4A5A6A] bg-[#EEF4FA] border border-[#C6D8EC] rounded p-3">
              {t('historyNeedTwoReports')}
            </p>
          )}

          <section className="bg-white border border-[#D8E0E8] rounded-md overflow-hidden print-card">
            {filteredReports.length === 0 ? (
              <p className="p-6 text-[#4A5A6A]">{t('historyEmptyReports')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm sm:text-base">
                  <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">{t('dateLabel')}</th>
                      <th className="py-2.5 px-3 font-semibold">{t('navPonds')}</th>
                      <th className="py-2.5 px-3 font-semibold">{t('refLabel')}</th>
                      <th className="py-2.5 px-3 font-semibold">pH</th>
                      <th className="py-2.5 px-3 font-semibold">DO</th>
                      <th className="py-2.5 px-3 font-semibold">{t('param_ammonia')}</th>
                      <th className="py-2.5 px-3 font-semibold">{t('param_salinity')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2]">
                    {filteredReports.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{r.testingDate}</td>
                        <td className="py-2.5 px-3"><TranslatedText text={ponds.find((p) => p.id === r.pondId)?.name || '—'} /></td>
                        <td className="py-2.5 px-3 tabular-nums">{r.reportRef}</td>
                        <td className="py-2.5 px-3 tabular-nums">{r.measurements.ph.value ?? '—'}</td>
                        <td className="py-2.5 px-3 tabular-nums">{r.measurements.dissolvedOxygen.value ?? '—'}</td>
                        <td className="py-2.5 px-3 tabular-nums">{r.measurements.ammonia.value ?? '—'}</td>
                        <td className="py-2.5 px-3 tabular-nums">{r.measurements.salinity.value ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* AI ANALYSIS (FULL BILINGUAL CONSISTENCY + REGENERATE IN ACTIVE LANGUAGE) */}
      {tab === 'analyses' && (
        <div className="space-y-4">
          {filteredAnalyses.length === 0 ? (
            <div className="bg-white border border-[#D8E0E8] rounded-md p-6 text-[#4A5A6A]">
              {t('historyEmptyAnalyses')}
            </div>
          ) : (
            filteredAnalyses.map((a) => {
              const langMismatch = a.language !== language;
              const overallText =
                a.overallStatus === 'critical'
                  ? t('analysisOverallCritical')
                  : a.overallStatus === 'caution'
                    ? t('analysisOverallCaution')
                    : a.overallStatus === 'incomplete'
                      ? t('analysisOverallIncomplete')
                      : t('analysisOverallNormal');
              return (
                <article key={a.id} className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-4 print-card">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#4A5A6A] border-b border-[#E6ECF2] pb-2.5">
                    <div className="flex items-center gap-2">
                      {a.overallStatus === 'normal' ? (
                        <CheckCircle2 className="w-5 h-5 text-[#145339] shrink-0" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-[#9E1C1C] shrink-0" />
                      )}
                      <span className="font-bold text-[#0E3A63]">
                        {ponds.find((p) => p.id === a.pondId)?.name || ''} ({t(a.species)})
                      </span>
                    </div>
                    <span className="tabular-nums">{a.createdAt.slice(0, 10)}</span>
                  </div>

                  {langMismatch && (
                    <div className="p-3 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-sm flex flex-wrap items-center justify-between gap-3 no-print">
                      <span>{t('historyLangMismatchNote')}</span>
                      <button
                        type="button"
                        disabled={regeneratingId === a.id}
                        onClick={() => regenerateInActiveLanguage(a)}
                        className="inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded bg-[#0E3A63] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${regeneratingId === a.id ? 'animate-spin' : ''}`} />
                        <span>{regeneratingId === a.id ? t('historyRegenerating') : t('historyRegenerateLangBtn')}</span>
                      </button>
                    </div>
                  )}

                  <p className="text-base font-semibold text-[#14212E]">{overallText}</p>
                  <p className="text-base text-[#14212E]"><TranslatedText text={a.measuredSummary} /></p>

                  <div className="overflow-x-auto border border-[#E6ECF2] rounded">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">{t('parameterLabel')}</th>
                          <th className="py-2 px-3 font-semibold">{t('measuredLabel')}</th>
                          <th className="py-2 px-3 font-semibold">{t('statusLabel')}</th>
                          <th className="py-2 px-3 font-semibold">{t('notesLabel')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6ECF2]">
                        {a.comparisons.map((cmp) => {
                          const sm = statusLabel(cmp.status);
                          return (
                            <tr key={cmp.parameter}>
                              <td className="py-2 px-3 font-medium">{t(`param_${cmp.parameter}`)}</td>
                              <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                                {cmp.measuredValue !== null ? `${cmp.measuredValue} ${cmp.measuredUnit}` : '—'}
                              </td>
                              <td className="py-2 px-3">
                                <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${sm.cls}`}>
                                  {sm.label}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-xs text-[#4A5A6A]">
                                {language === 'te' ? cmp.noteTe : cmp.noteEn}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {a.suggestedNextSteps.length > 0 && (
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-[#0E3A63]">{t('analysisSec4NextSteps')}</h3>
                      <ul className="list-disc pl-5 text-sm text-[#14212E] space-y-1">
                        {a.suggestedNextSteps.map((st, idx) => (
                          <li key={idx}><TranslatedText text={st} /></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* DAILY LOGS */}
      {tab === 'daily' && (
        <section className="bg-white border border-[#D8E0E8] rounded-md overflow-hidden print-card">
          {filteredLogs.length === 0 ? (
            <p className="p-6 text-[#4A5A6A]">{t('historyEmptyDaily')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm sm:text-base">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t('dailyDate')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('navPonds')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('kg')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('dailyMortality')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('hours')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('dailyObservations')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{l.date}</td>
                      <td className="py-2.5 px-3"><TranslatedText text={ponds.find((p) => p.id === l.pondId)?.name || '—'} /></td>
                      <td className="py-2.5 px-3 tabular-nums">{l.feedQuantityKg}</td>
                      <td className="py-2.5 px-3 tabular-nums">{l.mortalityCount}</td>
                      <td className="py-2.5 px-3 tabular-nums">{l.aeratorHours}</td>
                      <td className="py-2.5 px-3 text-sm text-[#4A5A6A]">
                        {l.observations ? <TranslatedText text={l.observations} /> : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
