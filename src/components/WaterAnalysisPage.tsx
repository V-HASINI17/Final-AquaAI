import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Users,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { buildDemoAnalysis } from '../services/demoData';
import { TranslatedText } from './TranslatedText';
import type {
  AnalysisResult,
  Pond,
  ReferenceRange,
  WaterParamKey,
  WaterReport,
} from '../../shared/types';
import type { PageId } from './PortalLayout';

interface WaterAnalysisPageProps {
  ponds: Pond[];
  reports: WaterReport[];
  analyses: AnalysisResult[];
  references: ReferenceRange[];
  selectedPondId: string;
  onSelectPond: (pondId: string) => void;
  onNavigate: (page: PageId) => void;
}

export function WaterAnalysisPage({
  ponds,
  reports,
  analyses,
  references,
  selectedPondId,
  onSelectPond,
  onNavigate,
}: WaterAnalysisPageProps) {
  const { language, t } = useLanguage();
  const [chartParam, setChartParam] = useState<WaterParamKey>('ph');

  const activePond = ponds.find((p) => p.id === selectedPondId) || ponds[0] || null;
  const pondReports = useMemo(
    () =>
      activePond
        ? [...reports]
            .filter((r) => r.pondId === activePond.id && r.confirmed)
            .sort((a, b) => b.testingDate.localeCompare(a.testingDate))
        : [],
    [activePond, reports]
  );
  const latestReport = pondReports[0] || null;

  const activeAnalysis: AnalysisResult | null = useMemo(() => {
    if (!activePond || !latestReport) return null;
    const saved = analyses.find((a) => a.reportId === latestReport.id && a.language === language);
    if (saved) return saved;
    return buildDemoAnalysis(activePond, latestReport, references, language);
  }, [activePond, latestReport, analyses, references, language]);

  const chartData = useMemo(
    () =>
      [...pondReports]
        .reverse()
        .map((r) => ({
          date: r.testingDate,
          value: r.measurements[chartParam]?.value ?? null,
        }))
        .filter((d) => d.value !== null),
    [pondReports, chartParam]
  );

  const statusMeta = (status: string) => {
    switch (status) {
      case 'normal':
        return { label: t('statusNormal'), cls: 'bg-[#EDF6F1] text-[#145339]' };
      case 'caution':
        return { label: t('statusCaution'), cls: 'bg-[#FFF8EB] text-[#7A4800]' };
      case 'critical':
        return { label: t('statusCritical'), cls: 'bg-[#FEF2F2] text-[#9E1C1C]' };
      case 'no_reference':
        return { label: t('statusNoRef'), cls: 'bg-[#F2F5F8] text-[#4A5A6A]' };
      default:
        return { label: t('statusMissing'), cls: 'bg-[#F2F5F8] text-[#4A5A6A]' };
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('analysisPageTitle')}</h1>
        </div>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('analysisPageSubtitle')}</p>
      </div>

      {/* Pond Selector */}
      <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <label htmlFor="analysis-pond" className="text-sm font-semibold text-[#14212E] whitespace-nowrap">
          {t('selectPond')}:
        </label>
        <select
          id="analysis-pond"
          value={activePond?.id || ''}
          onChange={(e) => onSelectPond(e.target.value)}
          className="flex-1 min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
        >
          {ponds.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({t(p.species)} — {formatVariety(p.variety, language).primary})
            </option>
          ))}
        </select>
      </div>

      <div className="p-3.5 rounded bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63] text-sm font-medium">
        {t('analysisIllustrativeBadge')}
      </div>

      {!activePond || !latestReport || !activeAnalysis ? (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-4">
          <Activity className="w-10 h-10 text-[#4A5A6A] mx-auto" />
          <p className="text-base text-[#4A5A6A]">{t('analysisNoConfirmedReport')}</p>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold"
          >
            <FileText className="w-4 h-4" />
            <span>{t('analysisGoToReports')}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Summary Banner */}
          <section
            className={`rounded-md p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              activeAnalysis.overallStatus === 'critical'
                ? 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
                : activeAnalysis.overallStatus === 'caution'
                ? 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
                : 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
            }`}
          >
            <div className="flex items-start gap-3">
              {activeAnalysis.overallStatus === 'normal' ? (
                <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="text-xs font-semibold tabular-nums">
                  <TranslatedText text={activePond.name} /> · {t(activePond.species)} · {latestReport.testingDate}
                </p>
                <p className="font-bold text-base sm:text-lg"><TranslatedText text={activeAnalysis.measuredSummary} /></p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('experts')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded bg-white border border-current font-semibold text-sm whitespace-nowrap shrink-0"
            >
              <Users className="w-4 h-4" />
              <span>{t('navExperts')}</span>
            </button>
          </section>

          {/* Parameter Comparison Table */}
          <section className="bg-white border border-[#D8E0E8] rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm sm:text-base">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">{t('parameterLabel')}</th>
                    <th className="py-3 px-4 font-semibold">{t('measuredLabel')}</th>
                    <th className="py-3 px-4 font-semibold">{t('statusLabel')}</th>
                    <th className="py-3 px-4 font-semibold">{t('notesLabel')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {activeAnalysis.comparisons.map((cmp) => {
                    const sm = statusMeta(cmp.status);
                    return (
                      <tr key={cmp.parameter}>
                        <td className="py-3 px-4 font-semibold">{t(`param_${cmp.parameter}`)}</td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          {cmp.measuredValue !== null ? `${cmp.measuredValue} ${cmp.measuredUnit}` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold ${sm.cls}`}>
                            {sm.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-[#4A5A6A]">
                          {language === 'te' ? cmp.noteTe : cmp.noteEn}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Explanations & Follow-Up Checks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-2.5">
              <h2 className="text-lg font-bold text-[#0E3A63]">{t('analysisSec3Risks')}</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-[#14212E]">
                {activeAnalysis.possibleExplanations.map((line, idx) => (
                  <li key={idx}><TranslatedText text={line} /></li>
                ))}
              </ul>
            </section>
            <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-2.5">
              <h2 className="text-lg font-bold text-[#0E3A63]">{t('analysisFollowUpTitle')}</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-[#14212E]">
                {activeAnalysis.suggestedNextSteps.map((line, idx) => (
                  <li key={idx}><TranslatedText text={line} /></li>
                ))}
              </ul>
            </section>
          </div>

          {/* Simple Historical Trend Chart */}
          <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#14212E]">{t('analysisTrendTitle')}</h2>
              <select
                value={chartParam}
                onChange={(e) => setChartParam(e.target.value as WaterParamKey)}
                aria-label={t('parameterLabel')}
                className="min-h-[40px] px-3 rounded border border-[#B9C6D3] bg-white text-sm"
              >
                {(['ph', 'dissolvedOxygen', 'ammonia', 'nitrite', 'alkalinity', 'hardness', 'salinity', 'temperature'] as WaterParamKey[]).map((pk) => (
                  <option key={pk} value={pk}>
                    {t(`param_${pk}`)}
                  </option>
                ))}
              </select>
            </div>
            {chartData.length === 0 ? (
              <p className="text-sm text-[#4A5A6A]">{t('statusMissing')}</p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF2" />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="value" stroke="#0E3A63" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <p className="text-xs text-[#4A5A6A]">{t('analysisSafetyFooter')}</p>
        </>
      )}
    </div>
  );
}
