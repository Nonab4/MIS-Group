import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Check,
  Clipboard,
  Loader2,
  Lock,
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
  lockedIds: string[];
  scoring: ScoringResult;
  aiExplanation: AIExplanationPayload | null;
  aiExplanationStale: boolean;
  loadingAiExplanation: boolean;
  aiExplanationError: string | null;
  aiExplanationNotice: string | null;
  onUpdateWeight: (criterionId: string, weight: number) => void;
  onAutoBalanceWeights: () => void;
  onGenerateAiExplanation: () => void;
  onCancelAiExplanation: () => void;
  onGoToStep: (step: number) => void;
}

function formatExtraSectionHeading(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function formatExecutiveBriefingText(params: {
  strategy: StrategyDefinition;
  scoring: ScoringResult;
  aiExplanation: AIExplanationPayload;
}): string {
  const { strategy, scoring, aiExplanation } = params;
  const lines: string[] = [];

  const winner = scoring.rankedCities[0] ?? null;
  const tiedWinners = scoring.rankedCities.filter((rc) => rc.rank === 1);

  lines.push('CASCADIA BREWS — AI EXECUTIVE BRIEFING');
  lines.push(`Strategic Direction: ${strategy.name}`);

  if (winner) {
    if (tiedWinners.length > 1) {
      const tiedNames = tiedWinners
        .map((rc) => `${rc.city.cityName}, ${rc.city.stateAbbr}`)
        .join(' & ');
      lines.push(`Recommended City: ${tiedNames} (Tied Rank #1)`);
      lines.push(`Suitability Score: ${winner.totalScore.toFixed(1)} / 100.0 (Tied Rank #1)`);
    } else {
      const counties = winner.city.counties.map((c) => c.countyName).join(' + ');
      lines.push(
        `Recommended City: ${winner.city.cityName}, ${winner.city.stateAbbr}${
          counties ? ` (${counties})` : ''
        }`
      );
      lines.push(`Suitability Score: ${winner.totalScore.toFixed(1)} / 100.0 (Rank #1 · Recommended)`);
    }
  }

  lines.push(
    scoring.recommendationStatus === 'provisional_external_only'
      ? 'Assessment Basis: Provisional Recommendation — External Census Data Only'
      : `Assessment Basis: Integrated Market & Financial Assessment (${scoring.internalReadiness.storeCount} existing store baselines)`
  );

  if (scoring.rankedCities.length > 1) {
    lines.push('');
    lines.push('Ranked Shortlist');
    for (const rc of scoring.rankedCities) {
      const rankLabel = rc.isTied
        ? `Tied Rank #${rc.rank}`
        : rc.rank === 1
        ? `Rank #${rc.rank} (Recommended)`
        : `Rank #${rc.rank}`;
      lines.push(
        `• ${rankLabel}: ${rc.city.cityName}, ${rc.city.stateAbbr} — ${rc.totalScore.toFixed(1)} / 100.0`
      );
    }
  }

  if (aiExplanation.executiveSummary?.trim()) {
    lines.push('');
    lines.push('Executive Summary');
    lines.push(aiExplanation.executiveSummary.trim());
  }

  const strengths = (aiExplanation.winnerStrengths || [])
    .slice(0, 3)
    .map((s) => s.trim())
    .filter(Boolean);
  if (strengths.length > 0) {
    lines.push('');
    lines.push('Three Primary Strengths');
    for (const item of strengths) {
      lines.push(`• ${item}`);
    }
  }

  const weaknesses = (aiExplanation.winnerWeaknesses || [])
    .map((s) => s.trim())
    .filter(Boolean);
  if (weaknesses.length > 0) {
    lines.push('');
    lines.push('Key Weaknesses & Cost Risks');
    for (const item of weaknesses) {
      lines.push(`• ${item}`);
    }
  }

  const tradeOffs = (aiExplanation.runnerUpTradeOffs || [])
    .map((s) => s.trim())
    .filter(Boolean);
  if (tradeOffs.length > 0) {
    lines.push('');
    lines.push('Runner-Up Trade-Offs');
    for (const item of tradeOffs) {
      lines.push(`• ${item}`);
    }
  }

  if (aiExplanation.internalBenchmarkComparison?.trim()) {
    lines.push('');
    lines.push('Internal Store Benchmark Context');
    lines.push(aiExplanation.internalBenchmarkComparison.trim());
  }

  const caveats = (aiExplanation.limitationsAndCaveats || [])
    .map((s) => s.trim())
    .filter(Boolean);
  if (caveats.length > 0) {
    lines.push('');
    lines.push('Methodological Limitations & Proxy Caveats');
    for (const item of caveats) {
      lines.push(`• ${item}`);
    }
  }

  const knownKeys = new Set([
    'executiveSummary',
    'winnerStrengths',
    'winnerWeaknesses',
    'runnerUpTradeOffs',
    'internalBenchmarkComparison',
    'limitationsAndCaveats',
    'generatedAt',
    'strategyId',
  ]);
  for (const [key, val] of Object.entries(
    aiExplanation as unknown as Record<string, unknown>
  )) {
    if (knownKeys.has(key)) continue;
    if (typeof val === 'string' && val.trim()) {
      lines.push('');
      lines.push(formatExtraSectionHeading(key));
      lines.push(val.trim());
    } else if (Array.isArray(val)) {
      const items = val
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim());
      if (items.length > 0) {
        lines.push('');
        lines.push(formatExtraSectionHeading(key));
        for (const item of items) {
          lines.push(`• ${item}`);
        }
      }
    }
  }

  return lines.join('\n');
}

export const Step6Recommendation: React.FC<Step6Props> = ({
  strategy,
  criteria,
  lockedIds,
  scoring,
  aiExplanation,
  aiExplanationStale,
  loadingAiExplanation,
  aiExplanationError,
  aiExplanationNotice,
  onUpdateWeight,
  onAutoBalanceWeights,
  onGenerateAiExplanation,
  onCancelAiExplanation,
  onGoToStep,
}) => {
  const activeCriteria = criteria.filter((c) => c.enabled);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);

  const canCopyBriefing =
    Boolean(aiExplanation) && !loadingAiExplanation && !aiExplanationError;

  useEffect(() => {
    setCopied(false);
    setCopyError(null);
    if (copyResetTimerRef.current !== null) {
      window.clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
  }, [aiExplanation, aiExplanation?.generatedAt, loadingAiExplanation]);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  const handleCopyBriefing = async () => {
    if (!aiExplanation || loadingAiExplanation || aiExplanationError) return;

    setCopyError(null);
    const text = formatExecutiveBriefingText({
      strategy,
      scoring,
      aiExplanation,
    });

    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== 'function'
      ) {
        throw new Error('Clipboard API is unavailable in this browser context.');
      }

      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyResetTimerRef.current = null;
      }, 2500);
    } catch {
      setCopied(false);
      setCopyError(
        'Clipboard access was blocked or unavailable in this browser. Check site clipboard permissions or select and copy the briefing text manually.'
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Compact Page Heading & Single-Sentence Description */}
      <div className="border-b border-[#E2D9CC] pb-3">
        <p className="text-xs font-medium text-[#6A5A50]">
          Step 06 of 06 · Final Location Recommendation · {strategy.name}
        </p>
        <h1 className="text-xl md:text-2xl font-semibold text-[#241712] mt-0.5 tracking-tight">
          Location Ranking &amp; Executive Briefing
        </h1>
        <p className="text-xs md:text-[13px] text-[#4B382F] mt-1 max-w-3xl leading-snug">
          Deterministic rankings derived from verified Census data and internal store benchmarks—review the shortlist below, adjust weights to test sensitivity, or generate an executive briefing.
        </p>
      </div>

      {/* Hard Ranking Prevention Gate */}
      {scoring.status === 'blocked' ? (
        <section
          role="alert"
          className="p-5 rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] space-y-3 text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold">
                Final Ranking Withheld — Safeguard Triggered
              </h2>
              <p className="text-sm leading-relaxed">{scoring.blockReason}</p>
            </div>
          </div>

          {scoring.excludedCriteria.length > 0 && (
            <div className="p-3 rounded-lg bg-white/80 border border-[#B91C1C]/20 text-xs space-y-1">
              <p className="font-semibold">Excluded Non-Comparable Criteria:</p>
              {scoring.excludedCriteria.map((ex) => (
                <p key={ex.criterionId}>
                  · {ex.label} ({ex.weight}%): {ex.reason}
                </p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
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
              Adjust Criteria &amp; Weights (Step 4)
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* 2. Data Verification & Statistical Caution */}
          <div className="space-y-2">
            {scoring.recommendationStatus === 'provisional_external_only' ? (
              <div
                role="status"
                className="px-3.5 py-2 rounded-lg border border-[#B45309]/35 bg-[#FFFBEB] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="leading-snug">
                    <span className="font-semibold">Provisional Recommendation — External Census Data Only:</span>{' '}
                    {scoring.internalReadiness.message ||
                      'Internal store financial data and existing-store Census baselines are incomplete. Do not treat this external-only ranking as a complete company recommendation.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onGoToStep(1)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#92400E]/35 bg-white text-[#92400E] hover:bg-[#FEF3C7] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                >
                  Complete Step 1 Data
                </button>
              </div>
            ) : (
              <div className="px-3.5 py-2 rounded-lg border border-[#1E4D3B]/25 bg-[#EDF4F0] text-xs text-[#1E4D3B] flex items-center gap-2 min-w-0">
                <p className="font-medium truncate">
                  Integrated Market &amp; Financial Assessment · Anchored to {scoring.internalReadiness.storeCount} existing store baselines and live Census data
                </p>
              </div>
            )}

            {scoring.excludedCriteria.length > 0 && (
              <div className="px-3.5 py-2 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#92400E] space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Apples-to-Apples Adjustment: {scoring.excludedCriteria.length}{' '}
                    {scoring.excludedCriteria.length === 1 ? 'Criterion' : 'Criteria'} Excluded · Remaining {scoring.remainingWeightSum.toFixed(1)}% Scaled to 100.0%
                  </span>
                </div>
                {scoring.excludedCriteria.map((ex) => (
                  <p key={ex.criterionId} className="leading-snug">
                    · <span className="font-medium">{ex.label}</span> (configured {ex.weight}%): {ex.reason}
                  </p>
                ))}
              </div>
            )}

            {scoring.narrowMarginAdvisory.isNarrow && scoring.narrowMarginAdvisory.message && (
              <div className="px-3.5 py-2 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  <span className="font-semibold">Narrow / MOE-Overlapping Margin Caution:</span>{' '}
                  {scoring.narrowMarginAdvisory.message}
                </p>
              </div>
            )}
          </div>

          {/* 3. Recommended City & Weighted Location Rankings */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {scoring.rankedCities.map((rc) => {
              const isWinner = rc.rank === 1;
              return (
                <div
                  key={rc.city.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between space-y-3 ${
                    isWinner
                      ? 'bg-white border-[#1E4D3B] ring-1 ring-[#1E4D3B]'
                      : 'bg-white border-[#E2D9CC]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-[#1E4D3B] tabular-nums">
                          {rc.isTied
                            ? `Tied Rank #${rc.rank}`
                            : isWinner
                            ? `Rank #${rc.rank} · Recommended`
                            : `Rank #${rc.rank}`}
                        </span>
                        <h2 className="text-lg font-semibold text-[#241712] mt-0.5 leading-snug">
                          {rc.city.cityName}, {rc.city.stateAbbr}
                        </h2>
                        <p className="text-xs text-[#6A5A50] truncate">
                          {rc.city.counties.map((c) => c.countyName).join(' + ')}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {isWinner && (
                          <Award className="w-4 h-4 text-[#1E4D3B] ml-auto mb-0.5" />
                        )}
                        <div className="text-2xl font-semibold tabular-nums text-[#241712] leading-none">
                          {rc.totalScore.toFixed(1)}
                        </div>
                        <div className="text-[11px] tabular-nums text-[#6A5A50] mt-0.5">
                          / 100.0 rel. pts
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#E2D9CC] space-y-1">
                      <p className="text-[11px] font-semibold text-[#4B382F]">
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
                            <span className="font-medium tabular-nums text-[#241712] shrink-0">
                              +{cell.weightedContribution?.toFixed(1)} pts
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>

                  {(rc.costPressureFlags.length > 0 ||
                    rc.analogNotes.length > 0 ||
                    rc.internalBenchmark.analogSummary) && (
                    <div className="pt-2.5 border-t border-[#E2D9CC] space-y-0.5 text-[11px] text-[#6A5A50]">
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

          {/* 4. Grounded AI Executive Briefing (compact bar until generated, single CTA) */}
          {!aiExplanation && !loadingAiExplanation && !aiExplanationError && !aiExplanationNotice ? (
            <section className="bg-white border border-[#E2D9CC] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 text-[#1E4D3B] shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-[#241712]">
                    AI Executive Briefing
                  </h2>
                  <p className="text-xs text-[#6A5A50] leading-snug">
                    Generate a stakeholder narrative summarizing strengths, cost risks, trade-offs, and proxy caveats anchored to the rankings above.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  onClick={handleCopyBriefing}
                  disabled={!canCopyBriefing}
                  title="Generate an executive briefing before copying"
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E2D9CC] bg-white text-[#241712] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                >
                  <Clipboard className="w-3.5 h-3.5 text-[#4B382F]" />
                  <span>Copy Briefing</span>
                </button>
                <button
                  type="button"
                  onClick={onGenerateAiExplanation}
                  disabled={scoring.status !== 'ready'}
                  className="px-4 py-2 text-xs md:text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Executive Briefing
                </button>
              </div>
            </section>
          ) : (
            <section className="bg-white border border-[#E2D9CC] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2D9CC] pb-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#241712] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#1E4D3B]" />
                    AI Executive Briefing
                  </h2>
                  <p className="text-xs text-[#6A5A50] mt-0.5">
                    Summarizes the recommended city, three primary strengths, weaknesses, trade-offs, internal benchmarks, and proxy caveats in plain executive prose
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                  {aiExplanationStale && aiExplanation && (
                    <span className="text-xs font-medium text-[#92400E]">
                      Inputs changed — regenerate to match current rankings
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyBriefing}
                    disabled={!canCopyBriefing}
                    title={
                      canCopyBriefing
                        ? 'Copy the generated executive briefing to your clipboard'
                        : 'Generate an executive briefing before copying'
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                      copied
                        ? 'border-[#1E4D3B]/45 bg-[#EDF4F0] text-[#1E4D3B] cursor-pointer'
                        : 'border-[#E2D9CC] bg-white text-[#241712] hover:bg-[#FAF7F2] hover:border-[#1E4D3B]/45 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-[#E2D9CC]'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1E4D3B]" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Clipboard className="w-3.5 h-3.5 text-[#4B382F]" />
                        <span>Copy Briefing</span>
                      </>
                    )}
                  </button>
                  {loadingAiExplanation ? (
                    <button
                      type="button"
                      onClick={onCancelAiExplanation}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2D9CC] bg-white text-[#4B382F] hover:bg-[#FAF7F2] whitespace-nowrap cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  ) : aiExplanation ? (
                    <button
                      type="button"
                      onClick={onGenerateAiExplanation}
                      disabled={scoring.status !== 'ready'}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Generate Executive Briefing
                    </button>
                  ) : null}
                </div>
              </div>

              {copyError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B] flex items-start justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-snug">{copyError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCopyError(null)}
                    className="text-[11px] font-medium underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {loadingAiExplanation ? (
                <div className="py-5 px-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] flex items-center gap-2.5 text-sm text-[#4B382F]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1E4D3B] shrink-0" />
                  <span>Generating grounded briefing from calculated scores...</span>
                </div>
              ) : aiExplanationError ? (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">Executive Briefing Unavailable</p>
                      <p className="leading-relaxed">{aiExplanationError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onGenerateAiExplanation}
                    disabled={scoring.status !== 'ready'}
                    className="px-3.5 py-1.5 rounded-lg bg-[#991B1B] text-white font-medium hover:bg-[#7F1D1D] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    Retry Briefing
                  </button>
                </div>
              ) : aiExplanationNotice && !aiExplanation ? (
                <div
                  role="status"
                  className="p-3.5 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{aiExplanationNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onGenerateAiExplanation}
                    disabled={scoring.status !== 'ready'}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1E4D3B] text-white font-medium hover:bg-[#163A2C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    Generate Executive Briefing
                  </button>
                </div>
              ) : aiExplanation ? (
                <div className="space-y-4 text-sm text-[#241712]">
                  <p className="leading-relaxed">{aiExplanation.executiveSummary}</p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-1.5">
                      <h3 className="text-xs font-semibold text-[#1E4D3B]">
                        Three Primary Strengths
                      </h3>
                      <ul className="space-y-1 text-xs text-[#4B382F] list-disc pl-4">
                        {aiExplanation.winnerStrengths.slice(0, 3).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-1.5">
                      <h3 className="text-xs font-semibold text-[#92400E]">
                        Key Weaknesses &amp; Cost Risks
                      </h3>
                      <ul className="space-y-1 text-xs text-[#4B382F] list-disc pl-4">
                        {aiExplanation.winnerWeaknesses.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-1.5">
                      <h3 className="text-xs font-semibold text-[#241712]">
                        Runner-Up Trade-Offs
                      </h3>
                      <ul className="space-y-1 text-xs text-[#4B382F] list-disc pl-4">
                        {aiExplanation.runnerUpTradeOffs.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-1.5 text-xs">
                    <p className="font-semibold text-[#241712]">
                      Internal Store Benchmark Context
                    </p>
                    <p className="text-[#4B382F] leading-relaxed">
                      {aiExplanation.internalBenchmarkComparison}
                    </p>
                  </div>

                  <div className="space-y-1 text-xs text-[#6A5A50]">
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
              ) : null}
            </section>
          )}

          {/* 5. Supporting Details & Live Sensitivity Analysis */}
          <div className="px-4 py-3 rounded-xl border border-[#E2D9CC] bg-[#FAF7F2] text-xs text-[#4B382F] space-y-1">
            <p className="font-semibold text-[#241712]">
              Interpreting Min-Max Scores &amp; Relative Rankings
            </p>
            <p className="leading-relaxed">
              Min-Max normalization scales the strongest value among these {scoring.rankedCities.length} selected candidates to <span className="tabular-nums font-medium">100.0</span> and the weakest to <span className="tabular-nums font-medium">0.0</span>. Because small raw differences are stretched across the full 0–100 scale, always inspect the <span className="font-semibold">Raw Value</span> and <span className="font-semibold">Diff vs. Best</span> columns below before treating a point gap as decisive. Rankings indicate <span className="font-semibold">relative preference within this shortlist only</span>—not absolute market viability or guaranteed store profitability.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Sensitivity Mini-Panel */}
            <section className="lg:col-span-4 bg-white border border-[#E2D9CC] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#241712] flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#1E4D3B]" />
                    Live Weight Sensitivity
                  </h2>
                  <p className="text-[11px] text-[#6A5A50] mt-0.5">
                    Strategic Preferences &amp; Assumptions (Total: {scoring.configuredWeightSum.toFixed(1)}%)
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
                  const isLocked = lockedIds.includes(cfg.criterionId);
                  return (
                    <div key={cfg.criterionId} className="space-y-1">
                      <div className="flex justify-between text-xs gap-2">
                        <span className="text-[#241712] truncate flex items-center gap-1">
                          {isLocked && (
                            <Lock
                              className="w-3 h-3 text-[#1E4D3B] shrink-0"
                              aria-label="Locked in Step 4"
                            />
                          )}
                          <span className="truncate">
                            {def?.shortLabel || cfg.criterionId}
                            {isExcluded ? ' (Excluded)' : ''}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[#4B382F] shrink-0">
                          {cfg.weight}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        disabled={isLocked}
                        title={isLocked ? 'Locked in Step 4 — unlock in Step 4 to edit' : undefined}
                        value={cfg.weight}
                        onChange={(e) =>
                          onUpdateWeight(cfg.criterionId, Number(e.target.value))
                        }
                        className="w-full accent-[#1E4D3B] disabled:opacity-50"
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
        </>
      )}
    </div>
  );
};
