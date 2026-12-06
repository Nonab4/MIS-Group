import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  ChevronDown,
  ChevronUp,
  Info,
  TrendingUp,
} from 'lucide-react';
import { CRITERIA_BY_ID } from '../../shared/dssCatalog.ts';
import type {
  CityCensusRecord,
  CriterionConfig,
  InternalWorkbookData,
  ScoringResult,
} from '../../shared/dssTypes.ts';
import {
  formatCriterionValue,
  formatCurrency,
  formatGeoLevelLabel,
  formatMoeValue,
  formatNumber,
} from '../utils/formatters.ts';
import {
  GroupedCriteriaBarChart,
  InternalMonthlyTrendChart,
  PepCountyTrajectoryChart,
} from './SvgCharts.tsx';

interface Step5Props {
  internalData: InternalWorkbookData | null;
  cityRecords: CityCensusRecord[];
  criteria: CriterionConfig[];
  scoring: ScoringResult;
  censusValidated: boolean;
  storeCensusError: string | null;
  syncingStoreCensus: boolean;
  onRetryStoreCensus: () => void;
  onGoToStep1: () => void;
  onNextStep: () => void;
  initialTab?: AnalyticsTab;
}

type AnalyticsTab = 'external' | 'internal' | 'trends_integration';

interface BenchmarkDelta {
  ratio: number | null;
  pctDiff: number | null;
  exceedsBaseline: boolean;
}

function getBenchmarkComparison(
  candidateVal: number | null,
  storeAverage: number | null
): BenchmarkDelta {
  if (
    candidateVal === null ||
    Number.isNaN(candidateVal) ||
    storeAverage === null ||
    Number.isNaN(storeAverage) ||
    storeAverage <= 0
  ) {
    return { ratio: null, pctDiff: null, exceedsBaseline: false };
  }
  const ratio = candidateVal / storeAverage;
  const pctDiff = (ratio - 1) * 100;
  const exceedsBaseline = Number(ratio.toFixed(2)) > 1.0;
  return { ratio, pctDiff, exceedsBaseline };
}

function formatRatioAndDelta(delta: BenchmarkDelta): string | null {
  if (delta.ratio === null || delta.pctDiff === null) return null;
  const sign = delta.pctDiff >= 0 ? '+' : '';
  return `${delta.ratio.toFixed(2)}x store avg (${sign}${delta.pctDiff.toFixed(1)}%)`;
}

function formatCompactDelta(delta: BenchmarkDelta): string | null {
  if (delta.ratio === null || delta.pctDiff === null) return null;
  const sign = delta.pctDiff >= 0 ? '+' : '';
  return `${sign}${delta.pctDiff.toFixed(1)}% vs. store avg`;
}

function getDisplayCriterionLabel(criterionId: string, fallback: string): string {
  if (criterionId === 'qwi_foodservice_earnings') return 'Foodservice Earnings';
  return fallback;
}

const MethodologyDrawer: React.FC<{
  title?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title = 'Methodology & Assumptions', isOpen, onToggle, children }) => (
  <section className="bg-[#FAF7F2] border border-[#E2D9CC] rounded-xl overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F2EDE4]/70 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2">
        <Info className="w-4 h-4 text-[#1E4D3B] shrink-0" aria-hidden="true" />
        <span className="text-xs font-semibold text-[#241712]">{title}</span>
      </div>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4B382F]">
        {isOpen ? 'Hide details' : 'View formulas & details'}
        {isOpen ? (
          <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
      </span>
    </button>
    {isOpen && (
      <div className="px-4 pb-4 pt-2 border-t border-[#E2D9CC] bg-white text-xs text-[#4B382F] space-y-2.5 leading-relaxed">
        {children}
      </div>
    )}
  </section>
);

export const Step5Analytics: React.FC<Step5Props> = ({
  internalData,
  cityRecords,
  criteria,
  scoring,
  censusValidated,
  storeCensusError,
  syncingStoreCensus,
  onRetryStoreCensus,
  onGoToStep1,
  onNextStep,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>(
    initialTab ?? (cityRecords.length > 0 ? 'external' : 'internal')
  );
  const [openMethodology, setOpenMethodology] = useState<Record<AnalyticsTab, boolean>>({
    external: false,
    internal: false,
    trends_integration: false,
  });

  const toggleMethodology = (tab: AnalyticsTab) => {
    setOpenMethodology((prev) => ({ ...prev, [tab]: !prev[tab] }));
  };

  const activeCriteria = useMemo(
    () => criteria.filter((c) => c.enabled),
    [criteria]
  );

  // Existing store Census baselines (strictly positive valid numbers only)
  const storeBaselines = useMemo(() => {
    if (!internalData || internalData.stores.length === 0) {
      return {
        avgStoreRent: null as number | null,
        avgStoreEarn: null as number | null,
        avgStoreIncome: null as number | null,
      };
    }

    const collectMean = (metricKey: string): number | null => {
      const vals = internalData.stores
        .map(
          (s) =>
            internalData.existingStoreCensus[s.profile.storeId]?.metrics[metricKey]
              ?.value ?? null
        )
        .filter((v): v is number => v !== null && !Number.isNaN(v) && v > 0);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };

    return {
      avgStoreRent: collectMean('median_gross_rent'),
      avgStoreEarn: collectMean('qwi_foodservice_earnings'),
      avgStoreIncome: collectMean('median_hh_income'),
    };
  }, [internalData]);

  // Tab 1 KPI summaries
  const marketKpis = useMemo(() => {
    const stateList = Array.from(new Set(cityRecords.map((r) => r.city.stateAbbr))).join(' · ');

    let highestIncome: { val: number; city: string } | null = null;
    let lowestRent: { val: number; city: string } | null = null;

    for (const rec of cityRecords) {
      const inc = rec.metrics['median_hh_income']?.value ?? null;
      if (inc !== null && !Number.isNaN(inc)) {
        if (!highestIncome || inc > highestIncome.val) {
          highestIncome = { val: inc, city: `${rec.city.cityName}, ${rec.city.stateAbbr}` };
        }
      }
      const rent = rec.metrics['median_gross_rent']?.value ?? null;
      if (rent !== null && !Number.isNaN(rent)) {
        if (!lowestRent || rent < lowestRent.val) {
          lowestRent = { val: rent, city: `${rec.city.cityName}, ${rec.city.stateAbbr}` };
        }
      }
    }

    const excludedCount = scoring.excludedCriteria.length;
    const comparableCount = scoring.comparableCriterionIds.length;

    return {
      stateList,
      highestIncome,
      lowestRent,
      comparableCount,
      excludedCount,
    };
  }, [cityRecords, scoring.comparableCriterionIds.length, scoring.excludedCriteria.length]);

  // Tab 3 KPI & Growth chart calculations
  const trendsKpis = useMemo(() => {
    const growthEntries = cityRecords
      .map((rec) => ({
        cityLabel: `${rec.city.cityName}, ${rec.city.stateAbbr}`,
        pct: rec.nonOverlappingGrowth.pctChange,
      }))
      .filter((e): e is { cityLabel: string; pct: number } => e.pct !== null && !Number.isNaN(e.pct));

    const growthLeader =
      growthEntries.length > 0
        ? [...growthEntries].sort((a, b) => b.pct - a.pct)[0]
        : null;

    const maxAbsGrowth = Math.max(
      5,
      ...growthEntries.map((e) => Math.abs(e.pct))
    );

    const pepChanges = cityRecords
      .map((rec) => {
        const series = rec.pepCountySeries;
        if (series.length < 2) return null;
        const first = series[0].pop;
        const last = series[series.length - 1].pop;
        if (!first || !last) return null;
        return ((last - first) / first) * 100;
      })
      .filter((v): v is number => v !== null && !Number.isNaN(v));

    const pepRange =
      pepChanges.length > 0
        ? {
            min: Math.min(...pepChanges),
            max: Math.max(...pepChanges),
          }
        : null;

    let maxRentBench: { city: string; delta: BenchmarkDelta } | null = null;
    let maxEarnBench: { city: string; delta: BenchmarkDelta } | null = null;

    for (const rec of cityRecords) {
      const rentDelta = getBenchmarkComparison(
        rec.metrics['median_gross_rent']?.value ?? null,
        storeBaselines.avgStoreRent
      );
      if (rentDelta.ratio !== null) {
        if (!maxRentBench || rentDelta.ratio > (maxRentBench.delta.ratio ?? -Infinity)) {
          maxRentBench = { city: `${rec.city.cityName}, ${rec.city.stateAbbr}`, delta: rentDelta };
        }
      }

      const earnDelta = getBenchmarkComparison(
        rec.metrics['qwi_foodservice_earnings']?.value ?? null,
        storeBaselines.avgStoreEarn
      );
      if (earnDelta.ratio !== null) {
        if (!maxEarnBench || earnDelta.ratio > (maxEarnBench.delta.ratio ?? -Infinity)) {
          maxEarnBench = { city: `${rec.city.cityName}, ${rec.city.stateAbbr}`, delta: earnDelta };
        }
      }
    }

    return {
      growthLeader,
      maxAbsGrowth,
      pepRange,
      maxRentBench,
      maxEarnBench,
    };
  }, [cityRecords, storeBaselines.avgStoreEarn, storeBaselines.avgStoreRent]);

  return (
    <div className="space-y-5">
      {/* Executive Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#E2D9CC] pb-4">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 05 of 06 · Market &amp; Financial Analysis
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-0.5 tracking-tight">
            Market &amp; Financial Analysis
          </h1>
          <p className="text-sm text-[#4B382F] mt-1 max-w-3xl leading-relaxed">
            Compare shortlisted candidate markets against Cascadia Brews&apos; synthetic store financials, inspect historical population trends, and review cost benchmarks before final market selection.
          </p>
        </div>
        <button
          type="button"
          onClick={onNextStep}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          View Final Recommendation
        </button>
      </div>

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Market and financial analysis sections"
        className="flex flex-wrap items-center gap-1 p-1 bg-[#F2EDE4] rounded-xl w-full sm:w-fit border border-[#E2D9CC]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'external'}
          onClick={() => setActiveTab('external')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'external'
              ? 'bg-white text-[#241712] shadow-xs'
              : 'text-[#6A5A50] hover:text-[#241712]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Market Comparison</span>
          <span className="tabular-nums text-[11px] text-[#6A5A50]">({cityRecords.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'internal'}
          onClick={() => setActiveTab('internal')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'internal'
              ? 'bg-white text-[#241712] shadow-xs'
              : 'text-[#6A5A50] hover:text-[#241712]'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Store Performance</span>
          <span className="tabular-nums text-[11px] text-[#6A5A50]">
            ({internalData ? `${internalData.stores.length}` : 'Pending'})
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trends_integration'}
          onClick={() => setActiveTab('trends_integration')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'trends_integration'
              ? 'bg-white text-[#241712] shadow-xs'
              : 'text-[#6A5A50] hover:text-[#241712]'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Trends &amp; Benchmarks</span>
        </button>
      </div>

      {/* TAB 1: MARKET COMPARISON */}
      {activeTab === 'external' && (
        <div role="tabpanel" className="space-y-4">
          {cityRecords.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-[#C9BDA9] bg-white text-sm text-[#6A5A50]">
              No live Census market records loaded yet. Validate your Census API key in Step 1 and select candidate cities in Step 3.
            </div>
          ) : (
            <>
              {/* 4-Card KPI Highlight Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Shortlisted Markets</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                    {cityRecords.length}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    {marketKpis.stateList || 'Pacific Northwest'}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Highest Household Income</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#1E4D3B] mt-1 tracking-tight">
                    {marketKpis.highestIncome
                      ? formatCurrency(marketKpis.highestIncome.val)
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    {marketKpis.highestIncome?.city ?? 'ACS estimate unavailable'}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Lowest Rent Proxy</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                    {marketKpis.lowestRent
                      ? `${formatCurrency(marketKpis.lowestRent.val)}/mo`
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    {marketKpis.lowestRent
                      ? `${marketKpis.lowestRent.city} · Residential proxy`
                      : 'ACS estimate unavailable'}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Comparable Criteria</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                    {activeCriteria.length > 0
                      ? `${marketKpis.comparableCount} of ${activeCriteria.length}`
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    {marketKpis.excludedCount > 0
                      ? `${marketKpis.excludedCount} excluded due to missing data`
                      : 'All active criteria comparable'}
                  </p>
                </div>
              </div>

              {/* Visible Proxy Disclosure */}
              <div className="p-3.5 rounded-xl border border-[#E2D9CC] bg-[#FAF7F2] text-xs text-[#4B382F] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-[#241712]">External Indicator Distinction &amp; Proxy Notice: </span>
                  All indicators below come from external U.S. Census Bureau records rather than internal store financials. Residential Rent Proxy reflects apartment/home gross rent—not commercial NNN retail lease rates—and Foodservice Earnings and Coffee Shop Density reflect county-level NAICS 7225 data rather than street-level store economics.
                </div>
              </div>

              {/* Market Score Comparison Chart */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h2 className="text-base font-semibold text-[#241712]">
                    Market Score Comparison
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Relative 0–100 score across selected candidate cities with raw Census estimates and 90% margins of error
                  </p>
                </div>
                <GroupedCriteriaBarChart scoring={scoring} cityRecords={cityRecords} />
              </section>

              {/* Market Data Comparison Table with Sticky Headers */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2D9CC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#241712]">
                      Market Data Comparison
                    </h2>
                    <p className="text-xs text-[#6A5A50] mt-0.5">
                      Side-by-side Census figures with 90% margins of error; missing values remain marked Unavailable
                    </p>
                  </div>
                  {(storeBaselines.avgStoreRent !== null || storeBaselines.avgStoreEarn !== null) && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#B45309]/25 px-2.5 py-1 rounded-md self-start sm:self-auto shrink-0">
                      <span className="w-2 h-2 rounded-full bg-[#B45309]" aria-hidden="true" />
                      Highlighted cells exceed existing store average
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="text-[#4B382F]">
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold min-w-[180px]">
                          Evaluation Criterion
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold min-w-[140px]">
                          Scope &amp; Period
                        </th>
                        {cityRecords.map((rec) => (
                          <th
                            key={rec.city.id}
                            className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right min-w-[140px]"
                          >
                            <div>
                              {rec.city.cityName}, {rec.city.stateAbbr}
                            </div>
                            <div className="text-[11px] font-normal text-[#6A5A50]">
                              {rec.city.counties.map((c) => c.countyName).join(' + ')}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D9CC]">
                      {activeCriteria.map((cfg) => {
                        const def = CRITERIA_BY_ID[cfg.criterionId];
                        if (!def) return null;
                        const label = getDisplayCriterionLabel(cfg.criterionId, def.label);
                        const isCostProxy =
                          cfg.criterionId === 'median_gross_rent' ||
                          cfg.criterionId === 'qwi_foodservice_earnings';

                        return (
                          <tr key={cfg.criterionId} className="hover:bg-[#FAF7F2]/60">
                            <td className="py-2.5 px-3.5 align-top">
                              <div className="font-medium text-[#241712]">{label}</div>
                              <div className="text-[11px] text-[#6A5A50]">{def.unit}</div>
                              {def.isProxy && (
                                <div className="text-[11px] text-[#92400E] mt-0.5">
                                  Market proxy indicator
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-[#4B382F] align-top">
                              <div>{formatGeoLevelLabel(def.geoLevel)}</div>
                              <div className="text-[11px] text-[#6A5A50]">
                                {def.reportingPeriod}
                              </div>
                            </td>
                            {cityRecords.map((rec) => {
                              const datum = rec.metrics[cfg.criterionId];
                              const val =
                                cfg.criterionId === 'target_population_fit'
                                  ? rec.metrics['total_population']?.value ?? null
                                  : datum?.value ?? null;
                              const moe =
                                cfg.criterionId === 'target_population_fit'
                                  ? rec.metrics['total_population']?.moe ?? null
                                  : datum?.moe ?? null;
                              const moeStr = formatMoeValue(cfg.criterionId, moe);

                              let costDelta: BenchmarkDelta = {
                                ratio: null,
                                pctDiff: null,
                                exceedsBaseline: false,
                              };
                              if (isCostProxy) {
                                const baseline =
                                  cfg.criterionId === 'median_gross_rent'
                                    ? storeBaselines.avgStoreRent
                                    : storeBaselines.avgStoreEarn;
                                costDelta = getBenchmarkComparison(val, baseline);
                              }

                              return (
                                <td
                                  key={rec.city.id}
                                  className={`py-2.5 px-3.5 text-right tabular-nums align-top ${
                                    costDelta.exceedsBaseline
                                      ? 'bg-[#FFFBEB] text-[#92400E]'
                                      : 'text-[#241712]'
                                  }`}
                                >
                                  {val !== null && !Number.isNaN(val) ? (
                                    <div>
                                      <span className="font-semibold">
                                        {formatCriterionValue(cfg.criterionId, val)}
                                      </span>
                                      {moeStr && (
                                        <span className="block text-[11px] text-[#6A5A50]">
                                          {moeStr} (90% MOE)
                                        </span>
                                      )}
                                      {costDelta.exceedsBaseline && (
                                        <span className="block text-[11px] font-medium text-[#92400E] mt-0.5">
                                          {formatCompactDelta(costDelta)}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span
                                      className="text-[#991B1B] font-medium"
                                      title={datum?.unavailableReason || 'Unavailable'}
                                    >
                                      Unavailable
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Multi-County Breakdown Cards when applicable */}
              {cityRecords.some((r) => r.city.isMultiCounty) && (
                <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#241712]">
                      Multi-County Data Breakdown
                    </h2>
                    <p className="text-xs text-[#6A5A50] mt-0.5">
                      Cities spanning multiple counties sum coffee establishments over combined county population and weight Foodservice Earnings by county employment.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {cityRecords
                      .filter((r) => r.city.isMultiCounty)
                      .map((rec) => {
                        const breakdown =
                          rec.metrics['coffee_bars_per_10k']?.countyBreakdown || [];
                        return (
                          <div
                            key={rec.city.id}
                            className="p-3.5 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-2 text-xs"
                          >
                            <p className="font-semibold text-[#241712]">
                              {rec.city.cityName}, {rec.city.stateAbbr} ({breakdown.length}{' '}
                              Counties)
                            </p>
                            <div className="divide-y divide-[#E2D9CC]">
                              {breakdown.map((cb) => (
                                <div
                                  key={cb.countyFips}
                                  className="py-1.5 flex items-center justify-between gap-2 tabular-nums"
                                >
                                  <span className="text-[#4B382F] font-medium">
                                    {cb.countyName}
                                  </span>
                                  <span className="text-[#241712]">
                                    {cb.cbpEstab !== null
                                      ? `${formatNumber(cb.cbpEstab)} estab`
                                      : 'Unavailable'}{' '}
                                    · Foodservice Earnings:{' '}
                                    {cb.qwiEarnS !== null
                                      ? `${formatCurrency(cb.qwiEarnS)}/mo`
                                      : 'Unavailable'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </section>
              )}

              {/* Collapsible Methodology & Assumptions inside Market Comparison */}
              <MethodologyDrawer
                title="Methodology & Assumptions · Market Comparison"
                isOpen={openMethodology.external}
                onToggle={() => toggleMethodology('external')}
              >
                <p>
                  <span className="font-semibold text-[#241712]">Relative Min-Max Normalization (0–100): </span>
                  Criteria are scaled across the selected candidate shortlist only: Higher Preferred{' '}
                  <span className="font-mono text-[11px]">S = 100 × (x − min) / (max − min)</span>, Lower Preferred{' '}
                  <span className="font-mono text-[11px]">S = 100 × (max − x) / (max − min)</span>. Scores show strictly relative differences within this cohort rather than absolute market viability.
                </p>
                <p>
                  <span className="font-semibold text-[#241712]">Missing Data &amp; 90% MOE Safeguards: </span>
                  Suppressed or missing Census cells display as <span className="font-semibold">Unavailable</span> and trigger criterion exclusion across all candidates so rankings remain apples-to-apples. Overlapping 90% ACS margins of error between top candidates trigger an Inconclusive Margin advisory in Step 6.
                </p>
                <p>
                  <span className="font-semibold text-[#241712]">Multi-County Weighting &amp; Cost Highlights: </span>
                  Multi-county cities sum <span className="font-mono text-[11px]">CBP NAICS 722515</span> counts over combined county populations and weight <span className="font-mono text-[11px]">QWI NAICS 7225 EarnS</span> Foodservice Earnings by county stable employment (<span className="font-mono text-[11px]">EmpS</span>). Amber cost highlights appear only when an existing-store baseline is loaded and a candidate proxy exceeds 1.00x the store average.
                </p>
              </MethodologyDrawer>
            </>
          )}
        </div>
      )}

      {/* TAB 2: STORE PERFORMANCE */}
      {activeTab === 'internal' && (
        <div role="tabpanel" className="space-y-4">
          {!internalData ? (
            <div className="p-5 rounded-xl border border-dashed border-[#C9BDA9] bg-white space-y-3">
              <p className="text-sm font-semibold text-[#241712]">
                Internal Store Workbook Not Loaded
              </p>
              <p className="text-xs text-[#4B382F] max-w-2xl">
                Upload the synthetic company workbook (<span className="font-mono">Cascadia Brews - Synthetic Data.xlsx</span>) in Step 1 to inspect existing store profiles, 24-month revenue and margin trends, seasonality patterns, and cost benchmarks.
              </p>
              <button
                type="button"
                onClick={onGoToStep1}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] cursor-pointer"
              >
                Upload Workbook in Step 1
              </button>
            </div>
          ) : (
            <>
              {/* Visible Synthetic Dataset Disclosure */}
              <div className="p-3.5 rounded-xl border border-[#B45309]/25 bg-[#FFFBEB] text-xs text-[#92400E] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Synthetic Company Dataset ({internalData.portfolioTotals.storeCount} Stores ·{' '}
                    {internalData.portfolioTotals.observationCount} Monthly Observations ·{' '}
                    {internalData.portfolioTotals.dateRangeLabel})
                  </p>
                  <p className="mt-0.5">
                    Figures below come from Cascadia Brews&apos; internal synthetic workbook—distinct from external U.S. Census indicators. They illustrate historical store economics and seasonal patterns for executive context, and do not support statistical generalization or site-level CapEx payback claims.
                  </p>
                </div>
              </div>

              {/* 4-Card KPI Highlight Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Combined Revenue</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                    {internalData.stores.length > 0
                      ? formatCurrency(internalData.portfolioTotals.combinedRevenue)
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    {internalData.portfolioTotals.storeCount} synthetic stores ·{' '}
                    {internalData.portfolioTotals.dateRangeLabel}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Avg Monthly / Store</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                    {internalData.stores.length > 0
                      ? formatCurrency(internalData.portfolioTotals.avgStoreMonthlyRevenue)
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    Mean monthly sales across active periods
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Gross Margin</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                    {internalData.portfolioTotals.weightedGrossMarginPct !== null
                      ? `${internalData.portfolioTotals.weightedGrossMarginPct}%`
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    Labor:{' '}
                    {internalData.portfolioTotals.weightedLaborPct !== null
                      ? `${internalData.portfolioTotals.weightedLaborPct}%`
                      : 'Unavailable'}{' '}
                    of sales
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Operating Margin</p>
                  <p className="text-2xl font-semibold tabular-nums text-[#1E4D3B] mt-1 tracking-tight">
                    {internalData.portfolioTotals.weightedOperatingMarginPct !== null
                      ? `${internalData.portfolioTotals.weightedOperatingMarginPct}%`
                      : 'Unavailable'}
                  </p>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                    Occupancy Rent:{' '}
                    {internalData.portfolioTotals.weightedRentPct !== null
                      ? `${internalData.portfolioTotals.weightedRentPct}%`
                      : 'Unavailable'}{' '}
                    of sales
                  </p>
                </div>
              </div>

              {/* Store Performance Comparison Table with Sticky Headers */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2D9CC]">
                  <h2 className="text-base font-semibold text-[#241712]">
                    Store Performance Comparison
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Compares store footprint, monthly revenue, cost ratios, operating margin, and summer seasonality across existing synthetic stores
                  </p>
                </div>
                <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="text-[#4B382F]">
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold min-w-[200px]">
                          Store &amp; Market
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Sq Ft
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Avg Monthly Rev
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Gross Margin
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Labor %
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Rent %
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Op. Margin
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right">
                          Summer Delta
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D9CC]">
                      {internalData.stores.map((st) => (
                        <tr key={st.profile.storeId} className="hover:bg-[#FAF7F2]/60">
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-[#241712]">
                              {st.profile.storeName}
                            </div>
                            <div className="text-[11px] text-[#6A5A50]">
                              {st.profile.city}, {st.profile.state} · {st.profile.storeFormat} ·{' '}
                              {st.performanceTag}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712]">
                            {formatNumber(st.profile.squareFeet)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums font-medium text-[#241712]">
                            {st.monthCount > 0
                              ? formatCurrency(st.avgMonthlyRevenue)
                              : 'Unavailable'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712]">
                            {st.grossMarginPct !== null
                              ? `${st.grossMarginPct}%`
                              : 'Unavailable'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712]">
                            {st.laborPctOfRevenue !== null
                              ? `${st.laborPctOfRevenue}%`
                              : 'Unavailable'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712]">
                            {st.rentPctOfRevenue !== null
                              ? `${st.rentPctOfRevenue}%`
                              : 'Unavailable'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums font-semibold text-[#1E4D3B]">
                            {st.operatingMarginPct !== null
                              ? `${st.operatingMarginPct}%`
                              : 'Unavailable'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712]">
                            {st.summerVsRestPctDelta !== null
                              ? `${st.summerVsRestPctDelta > 0 ? '+' : ''}${st.summerVsRestPctDelta}%`
                              : 'Unavailable'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 24-Month Revenue Trend Chart */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h2 className="text-base font-semibold text-[#241712]">
                    24-Month Store Revenue Trend
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Historical monthly sales recorded in the synthetic company dataset ({internalData.portfolioTotals.dateRangeLabel})
                  </p>
                </div>
                <InternalMonthlyTrendChart stores={internalData.stores} />
              </section>

              {/* Collapsible Methodology & Assumptions inside Store Performance */}
              <MethodologyDrawer
                title="Methodology & Assumptions · Store Performance"
                isOpen={openMethodology.internal}
                onToggle={() => toggleMethodology('internal')}
              >
                <p>
                  <span className="font-semibold text-[#241712]">Revenue-Weighted Margins &amp; Cost Shares: </span>
                  Company-wide Gross Margin, Operating Margin, Labor %, and Rent % divide summed dollar totals by summed monthly revenue across valid observations rather than taking an unweighted average across stores.
                </p>
                <p>
                  <span className="font-semibold text-[#241712]">Summer Seasonality Delta: </span>
                  Compares mean monthly revenue in June–August against the remaining nine months of the year:{' '}
                  <span className="font-mono text-[11px]">(Avg_JunAug − Avg_RestOfYear) / Avg_RestOfYear × 100</span>.
                </p>
                <p>
                  <span className="font-semibold text-[#241712]">Missing Values &amp; Scope Guardrail: </span>
                  Missing workbook entries are preserved as <span className="font-semibold">Unavailable</span> rather than zero-filled. Because the workbook reflects {internalData.portfolioTotals.storeCount} synthetic stores, figures illustrate internal format economics only and should not be extrapolated as site-specific revenue or CapEx payback guarantees.
                </p>
              </MethodologyDrawer>
            </>
          )}
        </div>
      )}

      {/* TAB 3: TRENDS & BENCHMARKS */}
      {activeTab === 'trends_integration' && (
        <div role="tabpanel" className="space-y-4">
          {/* 4-Card KPI Highlight Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
              <p className="text-xs text-[#6A5A50]">5-Year Growth Leader</p>
              <p
                className={`text-2xl font-semibold tabular-nums mt-1 tracking-tight ${
                  !trendsKpis.growthLeader
                    ? 'text-[#6A5A50]'
                    : trendsKpis.growthLeader.pct >= 0
                    ? 'text-[#1E4D3B]'
                    : 'text-[#991B1B]'
                }`}
              >
                {trendsKpis.growthLeader
                  ? `${trendsKpis.growthLeader.pct > 0 ? '+' : ''}${trendsKpis.growthLeader.pct.toFixed(1)}%`
                  : 'Unavailable'}
              </p>
              <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                {trendsKpis.growthLeader?.cityLabel ?? 'Select candidate cities'}
              </p>
            </div>

            <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
              <p className="text-xs text-[#6A5A50]">County Trend Range</p>
              <p className="text-2xl font-semibold tabular-nums text-[#241712] mt-1 tracking-tight">
                {trendsKpis.pepRange
                  ? trendsKpis.pepRange.min === trendsKpis.pepRange.max
                    ? `${trendsKpis.pepRange.max > 0 ? '+' : ''}${trendsKpis.pepRange.max.toFixed(1)}%`
                    : `${trendsKpis.pepRange.min > 0 ? '+' : ''}${trendsKpis.pepRange.min.toFixed(1)}% to ${trendsKpis.pepRange.max > 0 ? '+' : ''}${trendsKpis.pepRange.max.toFixed(1)}%`
                  : 'Unavailable'}
              </p>
              <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                2020–2023 county population range
              </p>
            </div>

            <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
              <p className="text-xs text-[#6A5A50]">Highest Rent vs. Stores</p>
              <p
                className={`text-2xl font-semibold tabular-nums mt-1 tracking-tight ${
                  trendsKpis.maxRentBench?.delta.exceedsBaseline
                    ? 'text-[#92400E]'
                    : 'text-[#241712]'
                }`}
              >
                {trendsKpis.maxRentBench?.delta.ratio !== null &&
                trendsKpis.maxRentBench?.delta.pctDiff !== null &&
                trendsKpis.maxRentBench
                  ? `${trendsKpis.maxRentBench.delta.ratio.toFixed(2)}x`
                  : 'Unavailable'}
              </p>
              <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                {trendsKpis.maxRentBench &&
                trendsKpis.maxRentBench.delta.pctDiff !== null
                  ? `${trendsKpis.maxRentBench.city} (${trendsKpis.maxRentBench.delta.pctDiff >= 0 ? '+' : ''}${trendsKpis.maxRentBench.delta.pctDiff.toFixed(1)}%)`
                  : 'Requires store Census baseline'}
              </p>
            </div>

            <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
              <p className="text-xs text-[#6A5A50]">Highest Foodservice Earnings</p>
              <p
                className={`text-2xl font-semibold tabular-nums mt-1 tracking-tight ${
                  trendsKpis.maxEarnBench?.delta.exceedsBaseline
                    ? 'text-[#92400E]'
                    : 'text-[#241712]'
                }`}
              >
                {trendsKpis.maxEarnBench?.delta.ratio !== null &&
                trendsKpis.maxEarnBench?.delta.pctDiff !== null &&
                trendsKpis.maxEarnBench
                  ? `${trendsKpis.maxEarnBench.delta.ratio.toFixed(2)}x`
                  : 'Unavailable'}
              </p>
              <p className="text-[11px] text-[#6A5A50] mt-0.5 truncate">
                {trendsKpis.maxEarnBench &&
                trendsKpis.maxEarnBench.delta.pctDiff !== null
                  ? `${trendsKpis.maxEarnBench.city} (${trendsKpis.maxEarnBench.delta.pctDiff >= 0 ? '+' : ''}${trendsKpis.maxEarnBench.delta.pctDiff.toFixed(1)}%)`
                  : 'Requires store Census baseline'}
              </p>
            </div>
          </div>

          {/* Historical 5-Year City Population Growth with Bidirectional Horizontal Bars */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#241712]">
                  5-Year City Population Growth
                </h2>
                <p className="text-xs text-[#6A5A50] mt-0.5">
                  Non-overlapping ACS 5-Year comparison (2015–2019 vs. 2020–2024) with 90% margin-of-error reliability check
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-[#4B382F] shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1E4D3B]" aria-hidden="true" />
                  Positive growth
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#B91C1C]" aria-hidden="true" />
                  Population decline
                </span>
              </div>
            </div>

            {/* Visible Historical vs Predictive Distinction */}
            <div className="p-3 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] text-xs text-[#4B382F]">
              <span className="font-semibold text-[#241712]">Historical Context Only: </span>
              These figures describe past 5-year Census population change and are not predictive analytics or a future demand forecast.
            </div>

            {cityRecords.length === 0 ? (
              <p className="text-xs text-[#6A5A50]">
                Select candidate cities in Step 3 to inspect historical growth trends.
              </p>
            ) : (
              <div className="space-y-2.5">
                {cityRecords.map((rec) => {
                  const g = rec.nonOverlappingGrowth;
                  const pct = g.pctChange;
                  const hasValidPct = pct !== null && !Number.isNaN(pct);
                  const barPct = hasValidPct
                    ? Math.max(4, Math.min(100, (Math.abs(pct) / trendsKpis.maxAbsGrowth) * 100))
                    : 0;

                  return (
                    <div
                      key={rec.city.id}
                      className="p-3.5 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2]/60 space-y-2"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-[190px_1fr_92px] items-center gap-2.5 md:gap-4">
                        {/* City + Period Counts */}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#241712] truncate">
                            {rec.city.cityName}, {rec.city.stateAbbr}
                          </div>
                          <div className="text-[11px] tabular-nums text-[#6A5A50]">
                            {g.prevPop !== null ? formatNumber(g.prevPop) : 'Unavailable'} →{' '}
                            {g.currPop !== null ? formatNumber(g.currPop) : 'Unavailable'}
                          </div>
                        </div>

                        {/* Bidirectional Zero-Baseline Horizontal Bar */}
                        <div className="w-full">
                          {hasValidPct ? (
                            <div
                              className="grid grid-cols-[1fr_2px_1fr] items-center h-6 bg-[#F2EDE4] rounded border border-[#E2D9CC] px-1"
                              role="img"
                              aria-label={`${rec.city.cityName} 5-year population change ${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`}
                            >
                              {/* Negative side (right-aligned toward 0% axis) */}
                              <div className="flex justify-end items-center h-3.5 pr-0.5">
                                {pct < 0 && (
                                  <div
                                    className="h-full bg-[#B91C1C]/85 rounded-l-xs transition-all duration-150"
                                    style={{ width: `${barPct}%` }}
                                  />
                                )}
                              </div>
                              {/* Center 0% axis */}
                              <div className="w-[2px] h-4 bg-[#6A5A50]/55" />
                              {/* Positive side (left-aligned from 0% axis) */}
                              <div className="flex justify-start items-center h-3.5 pl-0.5">
                                {pct >= 0 && (
                                  <div
                                    className="h-full bg-[#1E4D3B] rounded-r-xs transition-all duration-150"
                                    style={{ width: `${barPct}%` }}
                                  />
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="h-6 bg-[#F2EDE4] rounded border border-[#E2D9CC] flex items-center justify-center text-[11px] text-[#6A5A50]">
                              Unavailable
                            </div>
                          )}
                          <div className="flex justify-between text-[10px] tabular-nums text-[#6A5A50] mt-0.5 px-0.5">
                            <span>−{trendsKpis.maxAbsGrowth.toFixed(0)}%</span>
                            <span>0%</span>
                            <span>+{trendsKpis.maxAbsGrowth.toFixed(0)}%</span>
                          </div>
                        </div>

                        {/* Numeric Delta */}
                        <div
                          className={`text-left md:text-right text-sm font-semibold tabular-nums ${
                            !hasValidPct
                              ? 'text-[#6A5A50]'
                              : pct >= 0
                              ? 'text-[#1E4D3B]'
                              : 'text-[#991B1B]'
                          }`}
                        >
                          {hasValidPct
                            ? `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`
                            : 'Unavailable'}
                        </div>
                      </div>

                      {/* MOE Significance & Period Detail Footer */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2D9CC] text-[11px] text-[#6A5A50]">
                        <span>
                          <span className="font-semibold text-[#241712]">
                            {g.isStatisticallySignificant === true
                              ? 'Statistically significant (exceeds 90% MOE): '
                              : g.isStatisticallySignificant === false
                              ? 'Within 90% MOE (inconclusive): '
                              : ''}
                          </span>
                          {g.note}
                        </span>
                        <span className="tabular-nums text-[#4B382F]">
                          {g.periodPrev} vs. {g.periodCurr}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Regional County Population Trend */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-3">
            <div>
              <h2 className="text-base font-semibold text-[#241712]">
                Regional County Population Trend (2020–2023)
              </h2>
              <p className="text-xs text-[#6A5A50] mt-0.5">
                Annual county-level resident estimates shown separately from city-level 5-year ACS estimates
              </p>
            </div>
            <PepCountyTrajectoryChart cityRecords={cityRecords} />
          </section>

          {/* Existing Store Baselines vs Candidate Market Benchmarks */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#241712]">
                  Existing Store Baselines vs. Candidate Market Benchmarks
                </h2>
                <p className="text-xs text-[#6A5A50] mt-0.5">
                  Compares Cascadia Brews&apos; synthetic store financials and home markets against external candidate market proxies
                </p>
              </div>
              {internalData && censusValidated && !scoring.internalReadiness.storeCensusLoaded && (
                <button
                  type="button"
                  onClick={onRetryStoreCensus}
                  disabled={syncingStoreCensus}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#1E4D3B] text-[#1E4D3B] hover:bg-[#EDF4F0] shrink-0 cursor-pointer"
                >
                  {syncingStoreCensus ? 'Syncing Store Census...' : 'Retry Existing Store Census'}
                </button>
              )}
            </div>

            {storeCensusError && (
              <div
                role="alert"
                className="p-3 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B]"
              >
                <span className="font-semibold">Existing Store Census Baseline Issue: </span>
                {storeCensusError}
              </div>
            )}

            {/* Visible Proxy & Non-Guarantee Disclosures */}
            <div className="p-3 rounded-lg border border-[#B45309]/25 bg-[#FFFBEB]/65 text-xs text-[#4B382F] space-y-1">
              <p>
                <span className="font-semibold text-[#241712]">Benchmark &amp; Comparability Guardrails: </span>
                Existing store rows reflect synthetic company financial baselines ({internalData ? `N=${internalData.stores.length} stores` : 'workbook required'}), whereas candidate rows reflect external Census proxies.
              </p>
              <p className="text-[11px] text-[#6A5A50]">
                Residential gross rent does not represent commercial retail NNN lease rates, Foodservice Earnings reflects county-wide sector averages rather than store wage schedules, and identifying a <span className="font-medium text-[#241712]">Most Comparable Existing Store</span> does not guarantee similar financial performance.
              </p>
            </div>

            {!internalData ? (
              <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#6A5A50]">
                Upload the internal Excel workbook in Step 1 to compare existing store market benchmarks with candidate cities.
              </div>
            ) : cityRecords.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#6A5A50]">
                Select candidate cities in Step 3 to compare against existing store markets.
              </div>
            ) : (
              <div className="border border-[#E2D9CC] rounded-lg overflow-hidden">
                <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="text-[#4B382F]">
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold min-w-[190px]">
                          Market Type &amp; Location
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right min-w-[125px]">
                          Median Income
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right min-w-[165px]">
                          Residential Rent Proxy
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold text-right min-w-[165px]">
                          Foodservice Earnings
                        </th>
                        <th className="sticky top-0 z-10 bg-[#FAF7F2] shadow-[inset_0_-1px_0_#E2D9CC] py-2.5 px-3.5 font-semibold min-w-[240px]">
                          Store Performance / Most Comparable Existing Store
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D9CC]">
                      {internalData.stores.map((st) => {
                        const storeCensus =
                          internalData.existingStoreCensus[st.profile.storeId];
                        return (
                          <tr key={st.profile.storeId} className="bg-[#EDF4F0]/45">
                            <td className="py-2.5 px-3.5 align-top">
                              <div className="font-semibold text-[#1E4D3B]">
                                Existing Store · {st.profile.storeName}
                              </div>
                              <div className="text-[11px] text-[#4B382F]">
                                {st.profile.city}, {st.profile.state} · {st.profile.storeFormat} · Avg Rev{' '}
                                {st.monthCount > 0
                                  ? `${formatCurrency(st.avgMonthlyRevenue)}/mo`
                                  : 'Unavailable'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712] align-top">
                              {formatCurrency(
                                storeCensus?.metrics['median_hh_income']?.value ?? null
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712] align-top">
                              {formatCurrency(
                                storeCensus?.metrics['median_gross_rent']?.value ?? null
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712] align-top">
                              {formatCurrency(
                                storeCensus?.metrics['qwi_foodservice_earnings']?.value ??
                                  null
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-[#4B382F] tabular-nums align-top">
                              Synthetic Baseline · Rent{' '}
                              {st.rentPctOfRevenue !== null
                                ? `${st.rentPctOfRevenue}%`
                                : 'Unavailable'}{' '}
                              · Labor{' '}
                              {st.laborPctOfRevenue !== null
                                ? `${st.laborPctOfRevenue}%`
                                : 'Unavailable'}{' '}
                              · Op Margin{' '}
                              {st.operatingMarginPct !== null
                                ? `${st.operatingMarginPct}%`
                                : 'Unavailable'}
                            </td>
                          </tr>
                        );
                      })}

                      {cityRecords.map((rec) => {
                        const rentVal = rec.metrics['median_gross_rent']?.value ?? null;
                        const earnVal =
                          rec.metrics['qwi_foodservice_earnings']?.value ?? null;
                        const rentDelta = getBenchmarkComparison(
                          rentVal,
                          storeBaselines.avgStoreRent
                        );
                        const earnDelta = getBenchmarkComparison(
                          earnVal,
                          storeBaselines.avgStoreEarn
                        );
                        const rentLabel = formatRatioAndDelta(rentDelta);
                        const earnLabel = formatRatioAndDelta(earnDelta);
                        const rankedMatch = scoring.rankedCities.find(
                          (r) => r.city.id === rec.city.id
                        );

                        return (
                          <tr key={rec.city.id} className="hover:bg-[#FAF7F2]">
                            <td className="py-2.5 px-3.5 align-top">
                              <div className="font-semibold text-[#241712]">
                                Candidate · {rec.city.cityName}, {rec.city.stateAbbr}
                              </div>
                              <div className="text-[11px] text-[#6A5A50]">
                                External Census Benchmark
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums text-[#241712] align-top">
                              {formatCurrency(
                                rec.metrics['median_hh_income']?.value ?? null
                              )}
                            </td>
                            <td
                              className={`py-2.5 px-3.5 text-right tabular-nums align-top ${
                                rentDelta.exceedsBaseline
                                  ? 'bg-[#FFFBEB] text-[#92400E]'
                                  : 'text-[#241712]'
                              }`}
                            >
                              <div className="font-semibold">{formatCurrency(rentVal)}</div>
                              {rentVal !== null && (
                                <span
                                  className={`block text-[11px] mt-0.5 ${
                                    rentDelta.exceedsBaseline
                                      ? 'font-medium text-[#92400E]'
                                      : 'text-[#6A5A50]'
                                  }`}
                                >
                                  {rentLabel ?? 'Store baseline unavailable'}
                                </span>
                              )}
                            </td>
                            <td
                              className={`py-2.5 px-3.5 text-right tabular-nums align-top ${
                                earnDelta.exceedsBaseline
                                  ? 'bg-[#FFFBEB] text-[#92400E]'
                                  : 'text-[#241712]'
                              }`}
                            >
                              <div className="font-semibold">{formatCurrency(earnVal)}</div>
                              {earnVal !== null && (
                                <span
                                  className={`block text-[11px] mt-0.5 ${
                                    earnDelta.exceedsBaseline
                                      ? 'font-medium text-[#92400E]'
                                      : 'text-[#6A5A50]'
                                  }`}
                                >
                                  {earnLabel ?? 'Store baseline unavailable'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-[#4B382F] align-top">
                              {rankedMatch?.internalBenchmark.analogSummary ? (
                                <span>{rankedMatch.internalBenchmark.analogSummary}</span>
                              ) : (
                                <span className="text-[#6A5A50]">
                                  {rec.city.marketNote ||
                                    'Most comparable existing store unavailable without store market Census baselines.'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Collapsible Methodology & Assumptions inside Trends & Benchmarks */}
          <MethodologyDrawer
            title="Methodology & Assumptions · Trends & Benchmarks"
            isOpen={openMethodology.trends_integration}
            onToggle={() => toggleMethodology('trends_integration')}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-[#241712]">
              <div>
                <span className="font-semibold">Rent Cost Index: </span>
                Candidate ACS Median Gross Rent ÷ Mean ACS Gross Rent of existing store cities.
              </div>
              <div>
                <span className="font-semibold">Foodservice Earnings Index: </span>
                Candidate County <span className="font-mono">QWI NAICS 7225 EarnS</span> ÷ Mean Foodservice Earnings of existing store counties.
              </div>
              <div>
                <span className="font-semibold">Demand Income Index: </span>
                Candidate ACS Median Household Income ÷ Mean ACS Household Income of existing store cities.
              </div>
              <div>
                <span className="font-semibold">Most Comparable Existing Store Distance: </span>
                <span className="font-mono">√Σ((Cand_k − Store_k) / max(Cand_k, Store_k))²</span> across Population, Household Income, and Residential Rent Proxy.
              </div>
            </div>
            <p className="pt-2 border-t border-[#E2D9CC] text-[11px] text-[#6A5A50]">
              Assumptions: Benchmarks rely on {internalData ? `N=${internalData.stores.length}` : 'the'} synthetic existing stores{internalData ? ` (${internalData.portfolioTotals.dateRangeLabel})` : ''}. Soft amber cost highlights trigger only when a valid positive existing-store baseline exists and a candidate exceeds 1.00x that baseline. Non-overlapping 5-year ACS growth applies propagated 90% MOE significance checks (<span className="font-mono">√(MOE₁² + MOE₂²)</span>) and notes 2010→2020 Census control updates. Site-specific commercial NNN lease quotes, traffic counts, and CapEx estimates are required prior to any commitment.
            </p>
          </MethodologyDrawer>
        </div>
      )}
    </div>
  );
};
