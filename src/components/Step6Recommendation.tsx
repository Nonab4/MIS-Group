import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Loader2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { CRITERIA_BY_ID } from '../../shared/dssCatalog.ts';
import type {
  AIExplanationPayload,
  CriterionConfig,
  ScoringResult,
  StrategyDefinition,
} from '../../shared/dssTypes.ts';
import { formatCriterionValue, formatMoeValue } from '../utils/formatters.ts';

interface Step6Props {
  strategy: StrategyDefinition;
  criteria: CriterionConfig[];
  scoring: ScoringResult;
  aiExplanation: AIExplanationPayload | null;
  aiExplanationStale: boolean;
  loadingAiExplanation: boolean;
  aiExplanationError: string | null;
  onUpdateWeight: (criterionId: string, weight: number) => void;
  onAutoBalanceWeights: () => void;
  onGenerateAiExplanation: () => void;
  onGoToStep: (step: number) => void;
}

export const Step6Recommendation: React.FC<Step6Props> = ({
  strategy,
  criteria,
  scoring,
  aiExplanation,
  aiExplanationStale,
  loadingAiExplanation,
  aiExplanationError,
  onUpdateWeight,
  onAutoBalanceWeights,
  onGenerateAiExplanation,
  onGoToStep,
}) => {
  const activeCriteria = criteria.filter((c) => c.enabled);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-5">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 06 of 06 · Final Location Recommendation · {strategy.name}
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Weighted Location Ranking & Executive Briefing
          </h1>
          <p className="text-sm text-[#4B382F] mt-1.5 max-w-3xl leading-relaxed">
            Rankings are computed deterministically from verified Census and internal benchmark metrics. Adjust weights live below to test sensitivity, then generate a strictly grounded AI briefing.
          </p>
        </div>
        <button
          type="button"
          onClick={onGenerateAiExplanation}
          disabled={scoring.status !== 'ready' || loadingAiExplanation}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 self-start md:self-auto cursor-pointer"
        >
          {loadingAiExplanation ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Drafting Briefing...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {aiExplanation ? 'Refresh AI Briefing' : 'Generate AI Briefing'}
            </>
          )}
        </button>
      </div>

      {/* Hard Ranking Prevention Gate */}
      {scoring.status === 'blocked' ? (
        <section
          role="alert"
          className="p-6 rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] space-y-4 text-[#991B1B]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold">
                Final Ranking Withheld — Safeguard Triggered
              </h2>
              <p className="text-sm leading-relaxed">{scoring.blockReason}</p>
            </div>
          </div>

          {scoring.excludedCriteria.length > 0 && (
            <div className="p-3.5 rounded-lg bg-white/80 border border-[#B91C1C]/20 text-xs space-y-1">
              <p className="font-semibold">Excluded Non-Comparable Criteria:</p>
              {scoring.excludedCriteria.map((ex) => (
                <p key={ex.criterionId}>
                  · {ex.label} ({ex.weight}%): {ex.reason}
                </p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onGoToStep(3)}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#991B1B]/30 text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
            >
              Review Candidate Cities (Step 3)
            </button>
            <button
              type="button"
              onClick={() => onGoToStep(4)}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#991B1B] text-white hover:bg-[#7F1D1D] cursor-pointer"
            >
              Adjust Criteria & Weights (Step 4)
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Provisional vs. Complete Recommendation Status Banner */}
          {scoring.recommendationStatus === 'provisional_external_only' ? (
            <div
              role="status"
              className="p-4 rounded-xl border border-[#B45309]/35 bg-[#FFFBEB] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Provisional Recommendation — External Census Data Only
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {scoring.internalReadiness.message ||
                      'Internal store financial data and existing-store Census baselines are incomplete. Do not treat this external-only ranking as a complete company recommendation.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onGoToStep(1)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#92400E]/35 bg-white text-[#92400E] hover:bg-[#FEF3C7] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Complete Step 1 Data
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl border border-[#1E4D3B]/25 bg-[#EDF4F0] text-xs text-[#1E4D3B] flex items-center justify-between gap-3">
              <p className="font-medium">
                Integrated Internal + External Assessment · Anchored to {scoring.internalReadiness.storeCount} existing store baselines and live Census data
              </p>
            </div>
          )}

          {/* Excluded Criteria / Re-normalized Weights Warning */}
          {scoring.excludedCriteria.length > 0 && (
            <div className="p-4 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#92400E] space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Apples-to-Apples Adjustment: {scoring.excludedCriteria.length}{' '}
                  {scoring.excludedCriteria.length === 1 ? 'Criterion' : 'Criteria'} Excluded · Remaining {scoring.remainingWeightSum.toFixed(1)}% Scaled to 100.0%
                </span>
              </div>
              {scoring.excludedCriteria.map((ex) => (
                <p key={ex.criterionId}>
                  · <span className="font-medium">{ex.label}</span> (configured {ex.weight}%): {ex.reason}
                </p>
              ))}
            </div>
          )}

          {/* MOE & Narrow-Margin Caution Banner */}
          {scoring.narrowMarginAdvisory.isNarrow && scoring.narrowMarginAdvisory.message && (
            <div className="p-4 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#92400E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Narrow / MOE-Overlapping Margin Caution</p>
                <p className="mt-0.5 leading-relaxed">{scoring.narrowMarginAdvisory.message}</p>
              </div>
            </div>
          )}

          {/* Ranked City Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {scoring.rankedCities.map((rc) => {
              const isWinner = rc.rank === 1;
              return (
                <div
                  key={rc.city.id}
                  className={`rounded-xl border p-5 flex flex-col justify-between space-y-4 ${
                    isWinner
                      ? 'bg-white border-[#1E4D3B] ring-1 ring-[#1E4D3B]'
                      : 'bg-white border-[#E2D9CC]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono text-[#1E4D3B] font-semibold">
                          {rc.isTied ? `Tied Rank #${rc.rank}` : `Rank #${rc.rank}`}
                        </span>
                        <h2 className="text-xl font-semibold text-[#241712] mt-0.5">
                          {rc.city.cityName}, {rc.city.stateAbbr}
                        </h2>
                        <p className="text-xs text-[#6A5A50]">
                          {rc.city.counties.map((c) => c.countyName).join(' + ')}
                        </p>
                      </div>
                      <div className="text-right">
                        {isWinner && (
                          <Award className="w-5 h-5 text-[#1E4D3B] ml-auto mb-1" />
                        )}
                        <div className="text-2xl font-semibold font-mono tabular-nums text-[#241712]">
                          {rc.totalScore.toFixed(1)}
                        </div>
                        <div className="text-[11px] font-mono text-[#6A5A50]">/ 100.0 rel. pts</div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E2D9CC] space-y-1.5">
                      <p className="text-[11px] font-medium text-[#4B382F]">
                        Top Weighted Drivers
                      </p>
                      {scoring.comparableCriterionIds
                        .map((cid) => rc.cells[cid])
                        .filter(Boolean)
                        .sort(
                          (a, b) =>
                            (b.weightedContribution ?? 0) - (a.weightedContribution ?? 0)
                        )
                        .slice(0, 3)
                        .map((cell) => (
                          <div
                            key={cell.criterionId}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="text-[#4B382F] truncate pr-2">
                              {CRITERIA_BY_ID[cell.criterionId]?.shortLabel || cell.label}
                            </span>
                            <span className="font-mono tabular-nums text-[#241712] shrink-0">
                              +{cell.weightedContribution?.toFixed(1)} pts
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>

                  {(rc.costPressureFlags.length > 0 ||
                    rc.analogNotes.length > 0 ||
                    rc.internalBenchmark.analogSummary) && (
                    <div className="pt-3 border-t border-[#E2D9CC] space-y-1 text-[11px] text-[#6A5A50]">
                      {rc.internalBenchmark.analogSummary && (
                        <p className="text-[#1E4D3B] font-medium">
                          · {rc.internalBenchmark.analogSummary}
                        </p>
                      )}
                      {rc.costPressureFlags.map((flag, i) => (
                        <p key={i} className="text-[#92400E]">
                          · {flag}
                        </p>
                      ))}
                      {rc.analogNotes.map((note, i) => (
                        <p key={i}>· {note}</p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Interpreting Min-Max Scores & Relative Rankings */}
          <div className="p-4 rounded-xl border border-[#E2D9CC] bg-[#FAF7F2] text-xs text-[#4B382F] space-y-1">
            <p className="font-semibold text-[#241712]">
              Interpreting Min-Max Scores &amp; Relative Rankings
            </p>
            <p className="leading-relaxed">
              Min-Max normalization scales the strongest value among these {scoring.rankedCities.length} selected candidates to <span className="font-mono">100.0</span> and the weakest to <span className="font-mono">0.0</span>. Because small raw differences are stretched across the full 0–100 scale, always inspect the <span className="font-semibold">Raw Value</span> and <span className="font-semibold">Diff vs. Best</span> columns below before treating a point gap as decisive. Rankings indicate <span className="font-semibold">relative preference within this shortlist only</span>—not absolute market viability or guaranteed store profitability.
            </p>
          </div>

          {/* Live Sensitivity Tweaker + Audit Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sensitivity Mini-Panel */}
            <section className="lg:col-span-4 bg-white border border-[#E2D9CC] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#241712] flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#1E4D3B]" />
                    Live Weight Sensitivity
                  </h2>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5">
                    Adjustable Team Assumptions (Total: {scoring.configuredWeightSum.toFixed(0)}%)
                  </p>
                </div>
                {Math.abs(scoring.configuredWeightSum - 100) > 0.05 && (
                  <button
                    type="button"
                    onClick={onAutoBalanceWeights}
                    className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#991B1B] text-white cursor-pointer"
                  >
                    Fix to 100%
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {activeCriteria.map((cfg) => {
                  const def = CRITERIA_BY_ID[cfg.criterionId];
                  const isExcluded = scoring.excludedCriteria.some(
                    (e) => e.criterionId === cfg.criterionId
                  );
                  return (
                    <div key={cfg.criterionId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#241712] truncate pr-2">
                          {def?.shortLabel || cfg.criterionId}
                          {isExcluded ? ' (Excluded)' : ''}
                        </span>
                        <span className="font-mono tabular-nums text-[#4B382F]">
                          {cfg.weight}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={cfg.weight}
                        onChange={(e) =>
                          onUpdateWeight(cfg.criterionId, Number(e.target.value))
                        }
                        className="w-full accent-[#1E4D3B]"
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Full Transparent Calculation Matrix */}
            <section className="lg:col-span-8 bg-white border border-[#E2D9CC] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E2D9CC]">
                <h2 className="text-base font-semibold text-[#241712]">
                  Transparent Criterion Score & Contribution Breakdown
                </h2>
                <p className="text-xs text-[#6A5A50] mt-0.5">
                  Shows Weighted Contribution (+pts) · Normalized Score (0–100) · Raw Value &amp; Diff vs. Best · Configured vs. Effective Weight
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF7F2] border-b border-[#E2D9CC] text-[#4B382F]">
                      <th className="py-3 px-4 font-semibold">Criterion &amp; Spread</th>
                      <th className="py-3 px-3 font-semibold text-right">Config → Eff. Wt</th>
                      {scoring.rankedCities.map((rc) => (
                        <th key={rc.city.id} className="py-3 px-4 font-semibold text-right">
                          #{rc.rank} {rc.city.cityName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2D9CC]">
                    {scoring.comparableCriterionIds.map((cid) => {
                      const def = CRITERIA_BY_ID[cid];
                      const sampleCell = scoring.rankedCities[0]?.cells[cid];
                      const weightShifted =
                        sampleCell &&
                        Math.abs(sampleCell.configuredWeight - sampleCell.effectiveWeight) > 0.05;
                      return (
                        <tr key={cid} className="hover:bg-[#FAF7F2]/70">
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#241712]">
                              {def?.shortLabel || cid}
                            </div>
                            <div className="text-[11px] text-[#6A5A50]">
                              {sampleCell?.polarity === 'higher'
                                ? 'Higher preferred'
                                : sampleCell?.polarity === 'lower'
                                ? 'Lower preferred'
                                : 'Target band'}
                              {sampleCell?.isZeroSpread
                                ? ' · Equal values (50.0)'
                                : sampleCell?.rawSpreadAcrossCities !== null &&
                                  sampleCell?.rawSpreadAcrossCities !== undefined
                                ? ` · Spread: ${formatCriterionValue(cid, sampleCell.rawSpreadAcrossCities)}`
                                : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B382F]">
                            {weightShifted ? (
                              <>
                                <span className="text-[10px] text-[#6A5A50] block">
                                  {sampleCell?.configuredWeight.toFixed(0)}% →
                                </span>
                                <span className="font-semibold text-[#92400E]">
                                  {sampleCell?.effectiveWeight.toFixed(1)}%
                                </span>
                              </>
                            ) : (
                              <span>{sampleCell?.effectiveWeight.toFixed(1)}%</span>
                            )}
                          </td>
                          {scoring.rankedCities.map((rc) => {
                            const cell = rc.cells[cid];
                            const moeStr = formatMoeValue(cid, cell?.moe ?? null);
                            const diffFromBest = cell?.rawDiffFromBest ?? null;
                            return (
                              <td
                                key={rc.city.id}
                                className="py-3 px-4 text-right font-mono tabular-nums"
                              >
                                <div className="font-semibold text-[#1E4D3B]">
                                  +{cell?.weightedContribution?.toFixed(2)} pts
                                </div>
                                <div className="text-[11px] text-[#4B382F]">
                                  Norm {cell?.normalizedScore?.toFixed(1)} ·{' '}
                                  {formatCriterionValue(cid, cell?.rawValue ?? null)}
                                </div>
                                {diffFromBest !== null && !cell?.isZeroSpread && (
                                  <div className="text-[10px] text-[#6A5A50]">
                                    {Math.abs(diffFromBest) < 1e-6
                                      ? 'Group leader'
                                      : `Δ ${formatCriterionValue(cid, diffFromBest)} vs. best`}
                                  </div>
                                )}
                                {moeStr && (
                                  <div className="text-[10px] text-[#6A5A50]">
                                    {moeStr}
                                    {cell?.hasOverlappingMoeWithWinner && rc.rank > 1
                                      ? ' (MOE overlap)'
                                      : ''}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                    <tr className="bg-[#F2EDE4] font-semibold text-[#241712]">
                      <td className="py-3 px-4">Total Relative Weighted Score</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">100.0%</td>
                      {scoring.rankedCities.map((rc) => (
                        <td
                          key={rc.city.id}
                          className="py-3 px-4 text-right font-mono tabular-nums text-sm"
                        >
                          {rc.totalScore.toFixed(2)} / 100
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Grounded AI Executive Briefing */}
          <section className="bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2D9CC] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#241712] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#1E4D3B]" />
                  AI Executive Briefing (Strictly Grounded in Calculated Matrix)
                </h2>
                <p className="text-xs text-[#6A5A50] mt-0.5">
                  Summarizes the recommended city, three primary strengths, weaknesses, trade-offs, internal benchmarks, and proxy caveats in plain executive prose
                </p>
              </div>
              {aiExplanationStale && aiExplanation && (
                <span className="text-xs font-medium text-[#92400E]">
                  Inputs changed — click Refresh AI Briefing to sync narrative
                </span>
              )}
            </div>

            {aiExplanationError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B]"
              >
                {aiExplanationError}
              </div>
            )}

            {loadingAiExplanation ? (
              <div className="py-10 flex items-center justify-center gap-2.5 text-sm text-[#4B382F]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E4D3B]" />
                <span>Generating grounded briefing from calculated scores...</span>
              </div>
            ) : !aiExplanation ? (
              <div className="p-5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#4B382F] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>
                  Click <span className="font-semibold">Generate AI Briefing</span> to produce a structured stakeholder narrative strictly anchored to the scoring matrix above.
                </span>
                <button
                  type="button"
                  onClick={onGenerateAiExplanation}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1E4D3B] text-white font-medium hover:bg-[#163A2C] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Generate Briefing
                </button>
              </div>
            ) : (
              <div className="space-y-5 text-sm text-[#241712]">
                <p className="leading-relaxed">{aiExplanation.executiveSummary}</p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-2">
                    <h3 className="text-xs font-semibold text-[#1E4D3B]">
                      Three Primary Strengths
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#4B382F] list-disc pl-4">
                      {aiExplanation.winnerStrengths.slice(0, 3).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-2">
                    <h3 className="text-xs font-semibold text-[#92400E]">
                      Key Weaknesses &amp; Cost Risks
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#4B382F] list-disc pl-4">
                      {aiExplanation.winnerWeaknesses.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-2">
                    <h3 className="text-xs font-semibold text-[#241712]">
                      Runner-Up Trade-Offs
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#4B382F] list-disc pl-4">
                      {aiExplanation.runnerUpTradeOffs.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-4 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-2 text-xs">
                  <p className="font-semibold text-[#241712]">
                    Internal Store Benchmark Context
                  </p>
                  <p className="text-[#4B382F] leading-relaxed">
                    {aiExplanation.internalBenchmarkComparison}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs text-[#6A5A50]">
                  <p className="font-semibold text-[#4B382F]">
                    Methodological Limitations &amp; Proxy Caveats
                  </p>
                  <ul className="space-y-1 list-disc pl-4">
                    {aiExplanation.limitationsAndCaveats.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
