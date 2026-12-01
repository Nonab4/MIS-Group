import React, { useState } from 'react';
import { AlertTriangle, BarChart3, Building2, TrendingUp } from 'lucide-react';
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
}

type AnalyticsTab = 'internal' | 'external' | 'trends_integration';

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
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>(
    cityRecords.length > 0 ? 'external' : 'internal'
  );

  const activeCriteria = criteria.filter((c) => c.enabled);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-5">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 05 of 06 · Business Intelligence & Analytics
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Descriptive, Historical & Benchmark Analytics
          </h1>
          <p className="text-sm text-[#4B382F] mt-1.5 max-w-3xl leading-relaxed">
            Inspect Cascadia Brews&apos; internal store performance separately from external Census metrics, review 90% margins of error and non-overlapping population trends, and evaluate internal-external cost benchmarks.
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
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2EDE4] rounded-xl w-fit border border-[#E2D9CC]">
        <button
          type="button"
          onClick={() => setActiveTab('external')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'external'
              ? 'bg-white text-[#241712] shadow-xs'
              : 'text-[#6A5A50] hover:text-[#241712]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          External Census Comparison ({cityRecords.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('internal')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'internal'
              ? 'bg-white text-[#241712] shadow-xs'
              : 'text-[#6A5A50] hover:text-[#241712]'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          Internal Store Baseline ({internalData ? `${internalData.stores.length} Stores` : 'Pending'})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('trends_integration')}
          className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'trends_integration'
              ? 'bg-white text-[#241712] shadow-xs'
              : 'text-[#6A5A50] hover:text-[#241712]'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Trends & Internal-External Benchmarks
        </button>
      </div>

      {/* TAB 1: EXTERNAL CENSUS COMPARISON */}
      {activeTab === 'external' && (
        <div className="space-y-6">
          {cityRecords.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#C9BDA9] bg-white text-sm text-[#6A5A50]">
              No live Census city records loaded yet. Validate your Census API key in Step 1 and select candidate cities in Step 3.
            </div>
          ) : (
            <>
              {/* Normalized Visual Comparison Chart */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#241712]">
                    Normalized Criterion Comparison (0–100 Min-Max Scale)
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Relative scoring across selected candidates only · Raw estimates and 90% MOEs displayed on right
                  </p>
                </div>
                <GroupedCriteriaBarChart scoring={scoring} cityRecords={cityRecords} />
              </section>

              {/* Side-by-Side External Census Table */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E2D9CC]">
                  <h2 className="text-base font-semibold text-[#241712]">
                    Verified Census Bureau Data Matrix (with 90% Margins of Error)
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Suppressed or unavailable cells remain unfabricated and trigger apples-to-apples exclusion in Step 6
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF7F2] border-b border-[#E2D9CC] text-[#4B382F]">
                        <th className="py-3 px-4 font-semibold">Criterion & Code</th>
                        <th className="py-3 px-4 font-semibold">Geo Level · Vintage</th>
                        {cityRecords.map((rec) => (
                          <th key={rec.city.id} className="py-3 px-4 font-semibold text-right">
                            <div>{rec.city.cityName}, {rec.city.stateAbbr}</div>
                            <div className="text-[10px] font-normal text-[#6A5A50]">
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
                        return (
                          <tr key={cfg.criterionId} className="hover:bg-[#FAF7F2]/70">
                            <td className="py-3 px-4">
                              <div className="font-medium text-[#241712]">{def.label}</div>
                              <div className="text-[11px] font-mono text-[#6A5A50]">
                                {def.variableCode} · {def.unit}
                              </div>
                              {def.isProxy && (
                                <div className="text-[11px] text-[#92400E] mt-0.5">
                                  Proxy variable
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-[#4B382F]">
                              <div>{formatGeoLevelLabel(def.geoLevel)}</div>
                              <div className="text-[11px] text-[#6A5A50]">{def.reportingPeriod}</div>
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
                              return (
                                <td
                                  key={rec.city.id}
                                  className="py-3 px-4 text-right font-mono tabular-nums text-[#241712]"
                                >
                                  {val !== null ? (
                                    <div>
                                      <span className="font-medium">
                                        {formatCriterionValue(cfg.criterionId, val)}
                                      </span>
                                      {moeStr && (
                                        <span className="block text-[11px] text-[#6A5A50]">
                                          {moeStr} (90% MOE)
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span
                                      className="text-[#991B1B]"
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
                <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-[#241712]">
                    Multi-County Aggregation Audit
                  </h2>
                  <p className="text-xs text-[#6A5A50]">
                    Cities spanning multiple counties combine constituent county CBP establishments over summed county populations and weight QWI EarnS by county employment.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {cityRecords
                      .filter((r) => r.city.isMultiCounty)
                      .map((rec) => {
                        const breakdown =
                          rec.metrics['coffee_bars_per_10k']?.countyBreakdown || [];
                        return (
                          <div
                            key={rec.city.id}
                            className="p-4 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-2 text-xs"
                          >
                            <p className="font-semibold text-[#241712]">
                              {rec.city.cityName}, {rec.city.stateAbbr} ({breakdown.length} Counties)
                            </p>
                            <div className="divide-y divide-[#E2D9CC]">
                              {breakdown.map((cb) => (
                                <div
                                  key={cb.countyFips}
                                  className="py-1.5 flex items-center justify-between gap-2 font-mono tabular-nums"
                                >
                                  <span className="font-sans text-[#4B382F]">
                                    {cb.countyName}
                                  </span>
                                  <span className="text-[#241712]">
                                    {cb.cbpEstab ?? 'N/A'} estab · QWI{' '}
                                    {cb.qwiEarnS ? formatCurrency(cb.qwiEarnS) : 'N/A'}/mo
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
            </>
          )}
        </div>
      )}

      {/* TAB 2: INTERNAL PORTFOLIO BASELINE */}
      {activeTab === 'internal' && (
        <div className="space-y-6">
          {!internalData ? (
            <div className="p-6 rounded-xl border border-dashed border-[#C9BDA9] bg-white space-y-3">
              <p className="text-sm font-semibold text-[#241712]">
                Internal Store Workbook Not Loaded
              </p>
              <p className="text-xs text-[#4B382F] max-w-2xl">
                Upload <span className="font-mono">Cascadia Brews - Synthetic Data.xlsx</span> in Step 1 to inspect existing store profiles, 24-month revenue and margin trends, seasonality patterns, and cost-pressure benchmarks.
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
              <div className="p-4 rounded-xl border border-[#B45309]/25 bg-[#FFFBEB] text-xs text-[#92400E] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Internal Data Scope & Limitation Notice ({internalData.portfolioTotals.storeCount} Stores · {internalData.portfolioTotals.observationCount} Monthly Observations)
                  </p>
                  <p className="mt-0.5">
                    Data spans {internalData.portfolioTotals.dateRangeLabel} from a synthetic practice workbook. These patterns establish internal store economics and seasonality contrasts—they do not support statistical generalization or site-level CapEx payback claims.
                  </p>
                </div>
              </div>

              {/* Portfolio KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Combined Revenue</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#241712] mt-1">
                    {formatCurrency(internalData.portfolioTotals.combinedRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Avg Monthly / Store</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#241712] mt-1">
                    {formatCurrency(internalData.portfolioTotals.avgStoreMonthlyRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Gross Margin %</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#241712] mt-1">
                    {internalData.portfolioTotals.weightedGrossMarginPct !== null
                      ? `${internalData.portfolioTotals.weightedGrossMarginPct}%`
                      : 'N/A'}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Labor % of Sales</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#241712] mt-1">
                    {internalData.portfolioTotals.weightedLaborPct !== null
                      ? `${internalData.portfolioTotals.weightedLaborPct}%`
                      : 'N/A'}
                  </p>
                </div>
                <div className="bg-white border border-[#E2D9CC] rounded-xl p-4">
                  <p className="text-xs text-[#6A5A50]">Operating Margin %</p>
                  <p className="text-xl font-semibold font-mono tabular-nums text-[#1E4D3B] mt-1">
                    {internalData.portfolioTotals.weightedOperatingMarginPct !== null
                      ? `${internalData.portfolioTotals.weightedOperatingMarginPct}%`
                      : 'N/A'}
                  </p>
                </div>
              </div>

              {/* Store-by-Store Profile & Financial Comparison Table */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E2D9CC]">
                  <h2 className="text-base font-semibold text-[#241712]">
                    Existing Store Performance & Seasonality Diagnostic
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Evaluates sales vs. margin efficiency and summer seasonality across existing markets
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF7F2] border-b border-[#E2D9CC] text-[#4B382F]">
                        <th className="py-3 px-4 font-semibold">Store & Market</th>
                        <th className="py-3 px-4 font-semibold text-right">Sq Ft</th>
                        <th className="py-3 px-4 font-semibold text-right">Avg Mo. Rev</th>
                        <th className="py-3 px-4 font-semibold text-right">Gross Margin</th>
                        <th className="py-3 px-4 font-semibold text-right">Labor %</th>
                        <th className="py-3 px-4 font-semibold text-right">Rent %</th>
                        <th className="py-3 px-4 font-semibold text-right">Op. Margin</th>
                        <th className="py-3 px-4 font-semibold text-right">Summer Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D9CC]">
                      {internalData.stores.map((st) => (
                        <tr key={st.profile.storeId} className="hover:bg-[#FAF7F2]/70">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#241712]">
                              {st.profile.storeName}
                            </div>
                            <div className="text-[11px] text-[#6A5A50]">
                              {st.profile.city}, {st.profile.state} · {st.profile.storeFormat} · {st.performanceTag}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {formatNumber(st.profile.squareFeet)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                            {formatCurrency(st.avgMonthlyRevenue)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {st.grossMarginPct !== null ? `${st.grossMarginPct}%` : 'N/A'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {st.laborPctOfRevenue !== null ? `${st.laborPctOfRevenue}%` : 'N/A'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {st.rentPctOfRevenue !== null ? `${st.rentPctOfRevenue}%` : 'N/A'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1E4D3B]">
                            {st.operatingMarginPct !== null ? `${st.operatingMarginPct}%` : 'N/A'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {st.summerVsRestPctDelta !== null
                              ? `${st.summerVsRestPctDelta > 0 ? '+' : ''}${st.summerVsRestPctDelta}%`
                              : 'N/A'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 24-Month Revenue Trend Chart */}
              <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#241712]">
                    24-Month Historical Revenue & Seasonality Trend
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Actual monthly observations from Monthly_Performance ({internalData.portfolioTotals.dateRangeLabel})
                  </p>
                </div>
                <InternalMonthlyTrendChart stores={internalData.stores} />
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 3: HISTORICAL TRENDS & INTERNAL-EXTERNAL INTEGRATION */}
      {activeTab === 'trends_integration' && (
        <div className="space-y-6">
          {/* Non-Overlapping ACS 5-Year Place Growth */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#241712]">
                Non-Overlapping 5-Year City Population Growth (ACS 2015–2019 vs. 2020–2024)
              </h2>
              <p className="text-xs text-[#6A5A50] mt-0.5">
                Compares strictly non-overlapping 5-year periods with propagated 90% MOE statistical significance tests (accounting for 2010→2020 Census control updates)
              </p>
            </div>

            {cityRecords.length === 0 ? (
              <p className="text-xs text-[#6A5A50]">Select candidate cities in Step 3 to inspect historical growth trends.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {cityRecords.map((rec) => {
                  const g = rec.nonOverlappingGrowth;
                  return (
                    <div
                      key={rec.city.id}
                      className="p-4 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-2 text-xs"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#241712]">
                          {rec.city.cityName}, {rec.city.stateAbbr}
                        </span>
                        <span
                          className={`font-mono tabular-nums font-semibold ${
                            g.pctChange !== null && g.pctChange >= 0
                              ? 'text-[#1E4D3B]'
                              : 'text-[#991B1B]'
                          }`}
                        >
                          {g.pctChange !== null
                            ? `${g.pctChange > 0 ? '+' : ''}${g.pctChange.toFixed(1)}%`
                            : 'Unavailable'}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-[#4B382F] space-y-0.5">
                        <div>
                          {g.periodPrev}: {formatNumber(g.prevPop)}{' '}
                          {g.prevMoe !== null ? `(±${formatNumber(g.prevMoe)})` : ''}
                        </div>
                        <div>
                          {g.periodCurr}: {formatNumber(g.currPop)}{' '}
                          {g.currMoe !== null ? `(±${formatNumber(g.currMoe)})` : ''}
                        </div>
                      </div>
                      <div className="pt-1.5 border-t border-[#E2D9CC] text-[11px] text-[#6A5A50]">
                        <span className="font-medium text-[#241712]">
                          {g.isStatisticallySignificant === true
                            ? 'Exceeds 90% MOE: '
                            : g.isStatisticallySignificant === false
                            ? 'Within 90% MOE (Inconclusive): '
                            : ''}
                        </span>
                        {g.note}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* County PEP Trajectory */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#241712]">
                County Annual Population Trajectory (Census PEP 2020–2023)
              </h2>
              <p className="text-xs text-[#6A5A50] mt-0.5">
                County-level annual resident estimates displayed separately from Place-level ACS estimates
              </p>
            </div>
            <PepCountyTrajectoryChart cityRecords={cityRecords} />
          </section>

          {/* Internal-External Comparative Benchmarking */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#241712]">
                  Internal Store Market Benchmarking (Actual Store Baselines vs. Candidate Proxies)
                </h2>
                <p className="text-xs text-[#6A5A50] mt-0.5">
                  Anchors candidate cities against Cascadia Brews&apos; existing store cities without fabricating CapEx payback or revenue projections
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
                className="p-3.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B]"
              >
                <span className="font-semibold">Existing Store Census Baseline Issue: </span>
                {storeCensusError}
              </div>
            )}

            {!internalData ? (
              <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#6A5A50]">
                Upload the internal Excel workbook in Step 1 to link existing store market Census benchmarks with candidate cities.
              </div>
            ) : cityRecords.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#6A5A50]">
                Select candidate cities in Step 3 to compare against existing store markets.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF7F2] border-b border-[#E2D9CC] text-[#4B382F]">
                        <th className="py-3 px-4 font-semibold">Market (Existing vs. Candidate)</th>
                        <th className="py-3 px-4 font-semibold text-right">Med. Income (ACS)</th>
                        <th className="py-3 px-4 font-semibold text-right">Res. Rent Proxy (ACS)</th>
                        <th className="py-3 px-4 font-semibold text-right">County QWI EarnS</th>
                        <th className="py-3 px-4 font-semibold">Internal Operating / Analog Context</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D9CC]">
                      {internalData.stores.map((st) => {
                        const storeCensus = internalData.existingStoreCensus[st.profile.storeId];
                        return (
                          <tr key={st.profile.storeId} className="bg-[#EDF4F0]/45">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#1E4D3B]">
                                Existing: {st.profile.storeName} ({st.profile.city}, {st.profile.state})
                              </div>
                              <div className="text-[11px] text-[#4B382F]">
                                {st.profile.storeFormat} · Actual Avg Rev {formatCurrency(st.avgMonthlyRevenue)}/mo
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatCurrency(storeCensus?.metrics['median_hh_income']?.value ?? null)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatCurrency(storeCensus?.metrics['median_gross_rent']?.value ?? null)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatCurrency(storeCensus?.metrics['qwi_foodservice_earnings']?.value ?? null)}
                            </td>
                            <td className="py-3 px-4 text-[#4B382F]">
                              Actual Rent {st.rentPctOfRevenue ?? 'N/A'}% · Labor {st.laborPctOfRevenue ?? 'N/A'}% · Op Margin {st.operatingMarginPct ?? 'N/A'}%
                            </td>
                          </tr>
                        );
                      })}

                      {cityRecords.map((rec) => {
                        const rentVal = rec.metrics['median_gross_rent']?.value ?? null;
                        const earnVal = rec.metrics['qwi_foodservice_earnings']?.value ?? null;
                        const storeRents = internalData.stores
                          .map((s) => internalData.existingStoreCensus[s.profile.storeId]?.metrics['median_gross_rent']?.value ?? null)
                          .filter((v): v is number => v !== null);
                        const storeEarns = internalData.stores
                          .map((s) => internalData.existingStoreCensus[s.profile.storeId]?.metrics['qwi_foodservice_earnings']?.value ?? null)
                          .filter((v): v is number => v !== null);
                        const avgStoreRent = storeRents.length ? storeRents.reduce((a, b) => a + b, 0) / storeRents.length : null;
                        const avgStoreEarn = storeEarns.length ? storeEarns.reduce((a, b) => a + b, 0) / storeEarns.length : null;
                        const rankedMatch = scoring.rankedCities.find((r) => r.city.id === rec.city.id);

                        return (
                          <tr key={rec.city.id} className="hover:bg-[#FAF7F2]">
                            <td className="py-3 px-4 font-medium text-[#241712]">
                              Candidate: {rec.city.cityName}, {rec.city.stateAbbr}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatCurrency(rec.metrics['median_hh_income']?.value ?? null)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatCurrency(rentVal)}
                              {rentVal !== null && avgStoreRent ? (
                                <span className="block text-[11px] text-[#6A5A50]">
                                  {(rentVal / avgStoreRent).toFixed(2)}x store avg
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatCurrency(earnVal)}
                              {earnVal !== null && avgStoreEarn ? (
                                <span className="block text-[11px] text-[#6A5A50]">
                                  {(earnVal / avgStoreEarn).toFixed(2)}x store avg
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3 px-4 text-[#4B382F]">
                              {rankedMatch?.internalBenchmark.analogSummary ? (
                                <span>{rankedMatch.internalBenchmark.analogSummary}</span>
                              ) : (
                                <span className="text-[#6A5A50]">
                                  {rec.city.marketNote || 'Site-level NNN lease, AADT traffic & CapEx unavailable in Census.'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Documented Benchmarking Formulas & Assumptions */}
                <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-2 text-xs text-[#4B382F]">
                  <p className="font-semibold text-[#241712]">
                    Documented Benchmarking Formulas &amp; Assumptions
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-[11px] text-[#241712]">
                    <div>
                      <span className="font-semibold">Rent Cost Index:</span> Candidate ACS Median Gross Rent ÷ Mean ACS Gross Rent of existing store cities
                    </div>
                    <div>
                      <span className="font-semibold">Labor Earnings Index:</span> Candidate County QWI NAICS 7225 EarnS ÷ Mean QWI EarnS of existing store counties
                    </div>
                    <div>
                      <span className="font-semibold">Demand Income Index:</span> Candidate ACS Median HH Income ÷ Mean ACS Income of existing store cities
                    </div>
                    <div>
                      <span className="font-semibold">Closest Analog Distance:</span> √Σ((Cand_k − Store_k) / max(Cand_k, Store_k))² across Pop, Income &amp; Rent
                    </div>
                  </div>
                  <p className="text-[11px] text-[#6A5A50] pt-1 border-t border-[#E2D9CC]">
                    Assumptions: Benchmarks rely on N={internalData.stores.length} existing synthetic stores ({internalData.portfolioTotals.dateRangeLabel}). ACS Gross Rent is a residential housing proxy—not commercial NNN retail rent—and QWI EarnS is a county-level sector average, not store-level wage schedules. Site-level lease quotes and buildout CapEx are required prior to final lease execution.
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
