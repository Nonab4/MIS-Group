import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import { CRITERIA_BY_ID, CRITERIA_CATALOG } from '../../shared/dssCatalog.ts';
import type {
  CriterionConfig,
  InternalWorkbookData,
  Polarity,
  PopulationTargetBand,
  StrategyDefinition,
} from '../../shared/dssTypes.ts';
import { formatGeoLevelLabel, formatNumber } from '../utils/formatters.ts';
import {
  addCriterionWithBalance,
  adjustCriterionWeight,
  ALLOCATION_COLORS,
  getActiveWeightSum,
  rebalanceUnlockedTo100,
  removeCriterionWithBalance,
  roundToTenth,
} from '../utils/weightBalancer.ts';

export interface CriteriaSnapshot {
  criteria: CriterionConfig[];
  populationBand: PopulationTargetBand;
  lockedIds: string[];
  autoBalance: boolean;
}

interface Step4Props {
  strategy: StrategyDefinition;
  criteria: CriterionConfig[];
  populationBand: PopulationTargetBand;
  lockedIds: string[];
  autoBalance: boolean;
  canUndo: boolean;
  internalData: InternalWorkbookData | null;
  onChangeCriteria: (next: CriterionConfig[]) => void;
  onChangePopulationBand: (next: PopulationTargetBand) => void;
  onChangeLockedIds: (next: string[]) => void;
  onChangeAutoBalance: (next: boolean) => void;
  onPushUndoSnapshot: (snapshot: CriteriaSnapshot) => void;
  onUndo: () => void;
  onResetDefaults: () => void;
  onOpenMethodology: () => void;
  onNextStep: () => void;
}

const POP_MIN_LIMIT = 1000;
const POP_MAX_MIN_LIMIT = 5000;
const POP_SLIDER_STEP = 5000;
const POP_SLIDER_DEFAULT_CEILING = 500000;

const CATALOG_INDEX_BY_ID: Record<string, number> = Object.fromEntries(
  CRITERIA_CATALOG.map((c, idx) => [c.id, idx])
);

function getCriterionColor(criterionId: string, fallbackIndex: number): string {
  const catalogIdx = CATALOG_INDEX_BY_ID[criterionId] ?? fallbackIndex;
  return ALLOCATION_COLORS[catalogIdx % ALLOCATION_COLORS.length];
}

function formatWeightDisplay(weight: number): string {
  const rounded = roundToTenth(weight);
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

function formatCompactPop(val: number): string {
  if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
  if (val >= 1000) return `${Math.round(val / 1000)}k`;
  return String(val);
}

export const Step4Criteria: React.FC<Step4Props> = ({
  strategy,
  criteria,
  populationBand,
  lockedIds,
  autoBalance,
  canUndo,
  internalData,
  onChangeCriteria,
  onChangePopulationBand,
  onChangeLockedIds,
  onChangeAutoBalance,
  onPushUndoSnapshot,
  onUndo,
  onResetDefaults,
  onOpenMethodology,
  onNextStep,
}) => {
  const [showAddCatalog, setShowAddCatalog] = useState(false);
  const [expandedDetailIds, setExpandedDetailIds] = useState<string[]>([]);
  const [openTooltipId, setOpenTooltipId] = useState<string | null>(null);
  const [editingWeights, setEditingWeights] = useState<Record<string, string>>({});
  const [editingBandMin, setEditingBandMin] = useState<string | null>(null);
  const [editingBandMax, setEditingBandMax] = useState<string | null>(null);
  const [restrictionNotice, setRestrictionNotice] = useState<string | null>(null);

  const dragBaselineRef = useRef<CriteriaSnapshot | null>(null);
  const inputBaselinesRef = useRef<Record<string, CriteriaSnapshot>>({});
  const bandBaselineRef = useRef<CriteriaSnapshot | null>(null);
  const bandDragBaselineRef = useRef<CriteriaSnapshot | null>(null);

  const latestStateRef = useRef<CriteriaSnapshot>({
    criteria,
    populationBand,
    lockedIds,
    autoBalance,
  });
  latestStateRef.current = { criteria, populationBand, lockedIds, autoBalance };

  const makeSnapshot = (): CriteriaSnapshot => ({
    criteria: latestStateRef.current.criteria.map((c) => ({ ...c })),
    populationBand: { ...latestStateRef.current.populationBand },
    lockedIds: [...latestStateRef.current.lockedIds],
    autoBalance: latestStateRef.current.autoBalance,
  });

  useEffect(() => {
    const commitDrags = () => {
      const weightBaseline = dragBaselineRef.current;
      if (weightBaseline) {
        dragBaselineRef.current = null;
        if (
          JSON.stringify(weightBaseline.criteria) !==
          JSON.stringify(latestStateRef.current.criteria)
        ) {
          onPushUndoSnapshot(weightBaseline);
        }
      }

      const bandDragBaseline = bandDragBaselineRef.current;
      if (bandDragBaseline) {
        bandDragBaselineRef.current = null;
        if (
          JSON.stringify(bandDragBaseline.populationBand) !==
          JSON.stringify(latestStateRef.current.populationBand)
        ) {
          onPushUndoSnapshot(bandDragBaseline);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenTooltipId(null);
      }
    };

    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-tooltip-anchor]')) {
        setOpenTooltipId(null);
      }
    };

    window.addEventListener('pointerup', commitDrags);
    window.addEventListener('pointercancel', commitDrags);
    window.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerup', commitDrags);
      window.removeEventListener('pointercancel', commitDrags);
      window.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onPushUndoSnapshot]);

  const activeCriteria = criteria.filter((c) => c.enabled);
  const totalWeight = getActiveWeightSum(criteria);
  const isWeightValid = Math.abs(totalWeight - 100) < 0.05;
  const deltaTo100 = roundToTenth(100 - totalWeight);
  const lockedSet = new Set(lockedIds);

  const lockedActiveCriteria = activeCriteria.filter((c) => lockedSet.has(c.criterionId));
  const unlockedActiveCriteria = activeCriteria.filter((c) => !lockedSet.has(c.criterionId));
  const lockedTotalWeight = roundToTenth(
    lockedActiveCriteria.reduce((sum, c) => sum + c.weight, 0)
  );
  const unlockedTotalWeight = roundToTenth(
    unlockedActiveCriteria.reduce((sum, c) => sum + c.weight, 0)
  );

  const availableToAdd = CRITERIA_CATALOG.filter(
    (def) => !activeCriteria.some((c) => c.criterionId === def.id)
  );

  const safeBandMin = Math.max(
    POP_MIN_LIMIT,
    Math.min(populationBand.min, populationBand.max)
  );
  const safeBandMax = Math.max(
    POP_MAX_MIN_LIMIT,
    Math.max(populationBand.min, populationBand.max)
  );
  const sliderMaxCeiling = Math.max(
    POP_SLIDER_DEFAULT_CEILING,
    Math.ceil(safeBandMax / 50000) * 50000
  );
  const minSliderPct = Math.max(
    0,
    Math.min(
      100,
      ((safeBandMin - POP_MIN_LIMIT) / (sliderMaxCeiling - POP_MIN_LIMIT)) * 100
    )
  );
  const maxSliderPct = Math.max(
    minSliderPct,
    Math.min(
      100,
      ((safeBandMax - POP_MIN_LIMIT) / (sliderMaxCeiling - POP_MIN_LIMIT)) * 100
    )
  );

  const toggleDetails = (criterionId: string) => {
    setExpandedDetailIds((prev) =>
      prev.includes(criterionId)
        ? prev.filter((id) => id !== criterionId)
        : [...prev, criterionId]
    );
  };

  const handleToggleLock = (criterionId: string) => {
    const isCurrentlyLocked = lockedSet.has(criterionId);
    onPushUndoSnapshot(makeSnapshot());
    setRestrictionNotice(null);
    setEditingWeights((prev) => {
      const next = { ...prev };
      delete next[criterionId];
      return next;
    });
    if (isCurrentlyLocked) {
      onChangeLockedIds(lockedIds.filter((id) => id !== criterionId));
    } else {
      onChangeLockedIds([...lockedIds, criterionId]);
    }
  };

  const handleToggleAutoBalance = () => {
    const nextAuto = !autoBalance;
    const snap = makeSnapshot();

    if (nextAuto) {
      if (Math.abs(totalWeight - 100) >= 0.05) {
        const res = rebalanceUnlockedTo100({ criteria, lockedIds });
        if (res.restricted) {
          setRestrictionNotice(res.notice);
          return;
        }
        onPushUndoSnapshot(snap);
        onChangeCriteria(res.criteria);
        onChangeAutoBalance(true);
        setRestrictionNotice(null);
        return;
      }
      onPushUndoSnapshot(snap);
      onChangeAutoBalance(true);
      setRestrictionNotice(null);
      return;
    }

    onPushUndoSnapshot(snap);
    onChangeAutoBalance(false);
    setRestrictionNotice(null);
  };

  const handleManualRebalanceClick = () => {
    const snap = makeSnapshot();
    const res = rebalanceUnlockedTo100({ criteria, lockedIds });
    if (res.restricted) {
      setRestrictionNotice(res.notice);
      return;
    }
    onPushUndoSnapshot(snap);
    onChangeCriteria(res.criteria);
    setRestrictionNotice(null);
  };

  const applyWeightUpdate = (
    criterionId: string,
    requestedWeight: number,
    options: { recordUndo: boolean }
  ) => {
    const snap = options.recordUndo ? makeSnapshot() : null;
    const res = adjustCriterionWeight({
      criteria,
      lockedIds,
      criterionId,
      requestedWeight,
      autoBalance,
    });

    setRestrictionNotice(res.notice);

    const changed = JSON.stringify(res.criteria) !== JSON.stringify(criteria);
    if (changed) {
      if (snap) {
        onPushUndoSnapshot(snap);
      }
      onChangeCriteria(res.criteria);
    }

    const updatedItem = res.criteria.find((c) => c.criterionId === criterionId);
    return { updatedWeight: updatedItem?.weight ?? requestedWeight, restricted: res.restricted };
  };

  const handlePolarityChange = (criterionId: string, polarity: Polarity) => {
    onPushUndoSnapshot(makeSnapshot());
    setRestrictionNotice(null);
    onChangeCriteria(
      criteria.map((c) => (c.criterionId === criterionId ? { ...c, polarity } : c))
    );
  };

  const handleAddCriterion = (criterionId: string) => {
    const def = CRITERIA_BY_ID[criterionId];
    if (!def) return;
    onPushUndoSnapshot(makeSnapshot());
    const res = addCriterionWithBalance({
      criteria,
      lockedIds,
      def,
      autoBalance,
    });
    onChangeCriteria(res.criteria);
    onChangeLockedIds(res.lockedIds);
    setRestrictionNotice(res.notice);
  };

  const handleRemoveCriterion = (criterionId: string) => {
    onPushUndoSnapshot(makeSnapshot());
    setEditingWeights((prev) => {
      const next = { ...prev };
      delete next[criterionId];
      return next;
    });
    const res = removeCriterionWithBalance({
      criteria,
      lockedIds,
      criterionId,
      autoBalance,
    });
    onChangeCriteria(res.criteria);
    onChangeLockedIds(res.lockedIds);
    setRestrictionNotice(res.notice);
  };

  const commitBandMinInput = () => {
    if (editingBandMin !== null) {
      const parsed = Number(editingBandMin.replace(/,/g, '').trim());
      if (Number.isFinite(parsed) && parsed > 0) {
        let clampedMin = Math.max(POP_MIN_LIMIT, Math.round(parsed));
        let nextMax = safeBandMax;
        if (clampedMin > nextMax) {
          nextMax = Math.max(POP_MAX_MIN_LIMIT, clampedMin);
        }
        if (parsed < POP_MIN_LIMIT) {
          setRestrictionNotice(
            `Minimum target population cannot be below ${formatNumber(POP_MIN_LIMIT)} residents.`
          );
        }
        onChangePopulationBand({ min: clampedMin, max: nextMax });
      }
      setEditingBandMin(null);
    }
    if (
      bandBaselineRef.current &&
      JSON.stringify(bandBaselineRef.current.populationBand) !==
        JSON.stringify(latestStateRef.current.populationBand)
    ) {
      onPushUndoSnapshot(bandBaselineRef.current);
    }
    bandBaselineRef.current = null;
  };

  const commitBandMaxInput = () => {
    if (editingBandMax !== null) {
      const parsed = Number(editingBandMax.replace(/,/g, '').trim());
      if (Number.isFinite(parsed) && parsed > 0) {
        const clampedMax = Math.max(POP_MAX_MIN_LIMIT, Math.round(parsed));
        const nextMin = Math.min(safeBandMin, clampedMax);
        if (parsed < POP_MAX_MIN_LIMIT) {
          setRestrictionNotice(
            `Maximum target population cannot be below ${formatNumber(POP_MAX_MIN_LIMIT)} residents.`
          );
        }
        onChangePopulationBand({
          min: Math.max(POP_MIN_LIMIT, nextMin),
          max: clampedMax,
        });
      }
      setEditingBandMax(null);
    }
    if (
      bandBaselineRef.current &&
      JSON.stringify(bandBaselineRef.current.populationBand) !==
        JSON.stringify(latestStateRef.current.populationBand)
    ) {
      onPushUndoSnapshot(bandBaselineRef.current);
    }
    bandBaselineRef.current = null;
  };

  const handleResetClick = () => {
    setEditingWeights({});
    setEditingBandMin(null);
    setEditingBandMax(null);
    setRestrictionNotice(null);
    setOpenTooltipId(null);
    onResetDefaults();
  };

  const handleUndoClick = () => {
    setEditingWeights({});
    setEditingBandMin(null);
    setEditingBandMax(null);
    setRestrictionNotice(null);
    setOpenTooltipId(null);
    onUndo();
  };

  const barScaleTotal = Math.max(100, totalWeight);

  return (
    <div className="space-y-3.5">
      {/* Compact Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#E2D9CC] pb-3.5">
        <div>
          <p className="text-[13px] font-medium text-[#6A5A50]">
            Step 04 of 06 · Variables &amp; Weights
          </p>
          <h1 className="text-[26px] md:text-[28px] leading-tight font-semibold text-[#241712] mt-0.5 tracking-tight">
            Scoring Criteria &amp; Weights
          </h1>
          <p className="text-[14px] text-[#4B382F] mt-1 max-w-2xl leading-relaxed">
            Configure priorities for <span className="font-semibold">{strategy.name}</span>. Lock criteria to preserve assigned weights while Auto-Balance keeps scoring criteria weights at 100.0%.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto min-w-0">
          <button
            type="button"
            onClick={onOpenMethodology}
            className="px-3.5 py-2 text-[13px] font-medium rounded-lg border border-[#E2D9CC] bg-white text-[#241712] hover:bg-[#F2EDE4] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            Scoring Methodology
          </button>
          <button
            type="button"
            disabled={!isWeightValid}
            aria-disabled={!isWeightValid}
            title={
              !isWeightValid
                ? 'Total Weight must equal 100.0% before continuing to Market Analysis'
                : undefined
            }
            onClick={onNextStep}
            className="px-4 py-2 text-[13px] md:text-[14px] font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            Next: Market &amp; Financial Analysis
          </button>
        </div>
      </div>

      {/* Compact Sticky Total Weight Dashboard */}
      <div className="sticky top-16 z-20 pt-0.5">
        <div
          className={`rounded-xl border shadow-xs backdrop-blur-xs px-4 py-2.5 space-y-2 transition-colors ${
            isWeightValid
              ? 'bg-white/95 border-[#1E4D3B]/35'
              : 'bg-[#FEF2F2]/95 border-[#B91C1C]/35'
          }`}
        >
          {/* Top Dashboard Row: Metric + Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              {isWeightValid ? (
                <CheckCircle2 className="w-4 h-4 text-[#1E4D3B] shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-[#991B1B] shrink-0" />
              )}
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h2 className="text-[18px] font-semibold text-[#241712]">
                  Total Weight
                </h2>
                <span
                  className={`tabular-nums font-bold text-[20px] ${
                    isWeightValid ? 'text-[#1E4D3B]' : 'text-[#991B1B]'
                  }`}
                >
                  {totalWeight.toFixed(1)}%
                </span>
                <span className="tabular-nums text-[13px] text-[#6A5A50]">
                  / 100.0%
                </span>
              </div>
              <span className="text-[#E2D9CC] hidden sm:inline" aria-hidden="true">
                |
              </span>
              <span
                className={`text-[13px] tabular-nums ${
                  isWeightValid ? 'text-[#4B382F]' : 'text-[#991B1B] font-medium'
                }`}
              >
                {isWeightValid
                  ? lockedActiveCriteria.length > 0
                    ? `${lockedActiveCriteria.length} locked (${lockedTotalWeight.toFixed(1)}%) · ${unlockedActiveCriteria.length} unlocked (${unlockedTotalWeight.toFixed(1)}%)`
                    : `${activeCriteria.length} active · ${autoBalance ? 'Auto-balanced' : 'Manual mode'}`
                  : `Off by ${deltaTo100 > 0 ? `+${deltaTo100.toFixed(1)}%` : `${deltaTo100.toFixed(1)}%`} · Balance Total Weight to 100.0% to continue`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto min-w-0">
              {/* Auto-Balance Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={autoBalance}
                onClick={handleToggleAutoBalance}
                className={`px-2.5 py-1.5 text-[13px] font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  autoBalance
                    ? 'bg-[#EDF4F0] border-[#1E4D3B] text-[#1E4D3B]'
                    : 'bg-[#FAF7F2] border-[#E2D9CC] text-[#4B382F] hover:bg-[#F2EDE4]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-6 h-3.5 rounded-sm p-0.5 flex items-center transition-colors ${
                    autoBalance ? 'bg-[#1E4D3B] justify-end' : 'bg-[#C9BDA9] justify-start'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-xs bg-white block" />
                </span>
                <span>Auto-Balance: {autoBalance ? 'On' : 'Off'}</span>
              </button>

              {!isWeightValid && (
                <button
                  type="button"
                  onClick={handleManualRebalanceClick}
                  className="px-2.5 py-1.5 text-[13px] font-medium rounded-md bg-[#991B1B] text-white hover:bg-[#7F1D1D] whitespace-nowrap cursor-pointer"
                >
                  Balance to 100%
                </button>
              )}

              <span className="h-4 w-px bg-[#E2D9CC] mx-0.5 hidden sm:inline-block" aria-hidden="true" />

              {/* Compact Secondary Controls: Undo & Reset */}
              <button
                type="button"
                onClick={handleUndoClick}
                disabled={!canUndo}
                aria-label="Undo Last Change"
                title="Undo Last Change"
                className="px-2.5 py-1.5 text-[12px] font-medium rounded-md border border-[#E2D9CC] bg-[#FAF7F2] text-[#4B382F] hover:bg-[#F2EDE4] hover:text-[#241712] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>

              <button
                type="button"
                onClick={handleResetClick}
                aria-label="Reset Defaults"
                title="Reset scoring criteria weights and preferences to strategy defaults"
                className="px-2.5 py-1.5 text-[12px] font-medium rounded-md border border-[#E2D9CC] bg-[#FAF7F2] text-[#4B382F] hover:bg-[#F2EDE4] hover:text-[#241712] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
            </div>
          </div>

          {/* Color-Coded Allocation Bar with Percentage Labels */}
          {activeCriteria.length > 0 && (
            <div className="space-y-1.5">
              <div
                role="img"
                aria-label={`Weight allocation bar totaling ${totalWeight.toFixed(1)}%`}
                className="h-5 w-full rounded-md overflow-hidden bg-[#EAE3D7] border border-[#E2D9CC] flex"
              >
                {activeCriteria.map((cfg, idx) => {
                  const def = CRITERIA_BY_ID[cfg.criterionId];
                  const widthPct =
                    barScaleTotal > 0 ? Math.max(0, (cfg.weight / barScaleTotal) * 100) : 0;
                  if (widthPct <= 0) return null;
                  const color = getCriterionColor(cfg.criterionId, idx);
                  const pctText = `${formatWeightDisplay(cfg.weight)}%`;
                  const showInsideLabel = widthPct >= 7;
                  return (
                    <div
                      key={cfg.criterionId}
                      style={{ width: `${widthPct}%`, backgroundColor: color }}
                      title={`${def?.shortLabel || cfg.criterionId}: ${pctText}${
                        lockedSet.has(cfg.criterionId) ? ' (Locked)' : ''
                      }`}
                      className="h-full border-r border-white/40 last:border-r-0 flex items-center justify-center overflow-hidden transition-all duration-150"
                    >
                      {showInsideLabel && (
                        <span className="text-[12px] font-semibold tabular-nums text-white leading-none px-1 truncate select-none">
                          {pctText}
                        </span>
                      )}
                    </div>
                  );
                })}
                {deltaTo100 > 0.05 && (
                  <div
                    style={{ width: `${(deltaTo100 / barScaleTotal) * 100}%` }}
                    title={`Unallocated: ${deltaTo100.toFixed(1)}%`}
                    className="h-full flex items-center justify-center overflow-hidden"
                  >
                    {deltaTo100 >= 8 && (
                      <span className="text-[12px] font-medium tabular-nums text-[#6A5A50] leading-none px-1 truncate select-none">
                        {deltaTo100.toFixed(1)}%
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] leading-tight text-[#4B382F]">
                {activeCriteria.map((cfg, idx) => {
                  const def = CRITERIA_BY_ID[cfg.criterionId];
                  const color = getCriterionColor(cfg.criterionId, idx);
                  const isLocked = lockedSet.has(cfg.criterionId);
                  return (
                    <div
                      key={cfg.criterionId}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: color }}
                        className="w-2.5 h-2.5 rounded-xs shrink-0 inline-block"
                      />
                      <span className="text-[#241712] font-medium">
                        {def?.shortLabel || cfg.criterionId}
                      </span>
                      {isLocked && (
                        <Lock className="w-3 h-3 text-[#1E4D3B]" aria-label="Locked" />
                      )}
                      <span className="font-semibold tabular-nums text-[#241712]">
                        {formatWeightDisplay(cfg.weight)}%
                      </span>
                    </div>
                  );
                })}
                {deltaTo100 > 0.05 && (
                  <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#991B1B] font-semibold tabular-nums">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#EAE3D7] border border-[#C9BDA9] inline-block" />
                    Unallocated {deltaTo100.toFixed(1)}%
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Immediate Concise Restriction Notice */}
          {restrictionNotice && (
            <div
              role="status"
              aria-live="polite"
              className="px-3 py-2 rounded-md border border-[#B45309]/40 bg-[#FFFBEB] text-[13px] font-medium text-[#92400E] flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{restrictionNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setRestrictionNotice(null)}
                aria-label="Dismiss notice"
                className="text-[#92400E] hover:text-[#241712] p-0.5 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Decision Criteria Dashboard Card */}
      <section className="bg-white border border-[#E2D9CC] rounded-xl">
        <div className="px-4 py-3 border-b border-[#E2D9CC] flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-[18px] md:text-[20px] font-semibold text-[#241712]">
              Decision Criteria ({activeCriteria.length})
            </h2>
            <p className="text-[14px] text-[#4B382F] mt-0.5">
              Adjust preference, weight, or lock status · Use info icons or Details for technical sources
            </p>
          </div>
          <button
            type="button"
            aria-expanded={showAddCatalog}
            onClick={() => setShowAddCatalog((s) => !s)}
            className="px-3.5 py-2 text-[13px] font-medium rounded-lg bg-[#241712] text-white hover:bg-[#3A271F] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showAddCatalog ? 'Hide Catalog' : 'Add Criterion'}
          </button>
        </div>

        {/* Expandable Criterion Catalog directly beneath header */}
        {showAddCatalog && (
          <div className="border-b border-[#E2D9CC] bg-[#FAF7F2] p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[18px] font-semibold text-[#241712]">
                Available Verified Census &amp; Internal Benchmark Criteria
              </h3>
              <span className="text-[13px] text-[#6A5A50]">
                {availableToAdd.length} additional criteria available
              </span>
            </div>

            {availableToAdd.length === 0 ? (
              <p className="text-[14px] text-[#6A5A50]">
                All criteria in the verified catalog are already active.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {availableToAdd.map((def) => {
                  const blockedByWorkbook = Boolean(def.requiresWorkbook && !internalData);
                  return (
                    <div
                      key={def.id}
                      className="p-3.5 rounded-lg border border-[#E2D9CC] bg-white flex flex-col justify-between space-y-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="text-[16px] font-semibold text-[#241712]">
                            {def.label}
                          </h4>
                          <span className="text-[12px] tabular-nums text-[#6A5A50] shrink-0">
                            {def.unit}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#6A5A50]">
                          {formatGeoLevelLabel(def.geoLevel)} · {def.variableCode}
                        </p>
                        <p className="text-[13px] text-[#4B382F] leading-relaxed">
                          {def.businessContext}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={blockedByWorkbook}
                        onClick={() => handleAddCriterion(def.id)}
                        className="w-full py-1.5 px-3 text-[13px] font-medium rounded-md border border-[#1E4D3B]/30 bg-[#FAF7F2] text-[#1E4D3B] hover:bg-[#EDF4F0] disabled:opacity-50 cursor-pointer"
                      >
                        {blockedByWorkbook
                          ? 'Upload Workbook in Step 1 to Enable'
                          : '+ Add Criterion'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="divide-y divide-[#E2D9CC]">
          {activeCriteria.map((cfg, idx) => {
            const def = CRITERIA_BY_ID[cfg.criterionId];
            if (!def) return null;

            const isLocked = lockedSet.has(cfg.criterionId);
            const isExpanded = expandedDetailIds.includes(cfg.criterionId);
            const isTooltipOpen = openTooltipId === cfg.criterionId;
            const color = getCriterionColor(cfg.criterionId, idx);
            const isTargetBandRow =
              cfg.criterionId === 'target_population_fit' || cfg.polarity === 'target_band';

            const otherLockedSum = roundToTenth(
              activeCriteria
                .filter((c) => c.criterionId !== cfg.criterionId && lockedSet.has(c.criterionId))
                .reduce((s, c) => s + c.weight, 0)
            );
            const maxAvailable = Math.max(0, roundToTenth(100 - otherLockedSum));

            const inputValue =
              cfg.criterionId in editingWeights
                ? editingWeights[cfg.criterionId]
                : roundToTenth(cfg.weight).toFixed(1);

            return (
              <div
                key={cfg.criterionId}
                className={`px-4 py-2.5 border-l-[4px] transition-colors last:rounded-b-xl ${
                  isLocked
                    ? 'bg-[#EDF4F0]/55 border-l-[#1E4D3B]'
                    : 'bg-white border-l-transparent'
                }`}
              >
                <div className="flex flex-col xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center gap-2.5 xl:gap-4">
                  {/* Left: Concise Business Label, Info Tooltip, Metadata & Details Toggle */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: color }}
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                      />
                      <h3 className="text-[16px] font-semibold text-[#241712] leading-snug">
                        {def.label}
                      </h3>

                      {/* Information Tooltip Button */}
                      <div
                        data-tooltip-anchor
                        className="relative inline-flex items-center shrink-0"
                        onMouseEnter={() => setOpenTooltipId(cfg.criterionId)}
                        onMouseLeave={() =>
                          setOpenTooltipId((cur) => (cur === cfg.criterionId ? null : cur))
                        }
                      >
                        <button
                          type="button"
                          aria-label={`Explanation for ${def.label}`}
                          aria-expanded={isTooltipOpen}
                          onClick={() =>
                            setOpenTooltipId((cur) =>
                              cur === cfg.criterionId ? null : cfg.criterionId
                            )
                          }
                          className="p-0.5 rounded text-[#6A5A50] hover:text-[#1E4D3B] focus-visible:outline-2 focus-visible:outline-[#1E4D3B] cursor-pointer"
                        >
                          <Info className="w-4 h-4" />
                        </button>

                        {isTooltipOpen && (
                          <div
                            role="tooltip"
                            className="absolute left-0 top-6 z-30 w-72 sm:w-80 p-3 rounded-lg border border-[#E2D9CC] bg-white shadow-lg text-[12px] text-[#4B382F] space-y-1.5"
                          >
                            <p className="font-semibold text-[#241712]">{def.label}</p>
                            <p className="leading-relaxed">{cfg.relevanceNote}</p>
                            {def.proxyDisclosure && (
                              <p className="pt-1 border-t border-[#E2D9CC] text-[#92400E] leading-relaxed">
                                {def.proxyDisclosure}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {isLocked && (
                        <span className="text-[12px] font-semibold text-[#1E4D3B] inline-flex items-center gap-1 shrink-0">
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          Locked
                        </span>
                      )}
                    </div>

                    <div className="pl-4.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] sm:text-[13px] text-[#6A5A50]">
                      <span>{def.unit}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatGeoLevelLabel(def.geoLevel)}</span>
                      {def.isProxy && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#92400E] font-medium">Proxy indicator</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleDetails(cfg.criterionId)}
                        className="inline-flex items-center gap-0.5 font-medium text-[#1E4D3B] hover:text-[#163A2C] cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            Hide Details
                            <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Details
                            <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Right: Standardized Grid-Aligned Controls */}
                  <div className="pl-4.5 xl:pl-0 flex flex-wrap sm:grid sm:grid-cols-[156px_minmax(150px,1fr)_116px_36px_36px] xl:grid-cols-[160px_210px_116px_36px_36px] items-center gap-2 shrink-0">
                    <select
                      aria-label={`${def.label} preference`}
                      value={cfg.polarity}
                      onChange={(e) =>
                        handlePolarityChange(cfg.criterionId, e.target.value as Polarity)
                      }
                      className="w-full sm:w-[156px] xl:w-[160px] h-9 px-2.5 text-[13px] bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712] truncate"
                    >
                      <option value="higher">Higher Preferred</option>
                      <option value="lower">Lower Preferred</option>
                      {cfg.criterionId === 'target_population_fit' ||
                      cfg.criterionId === 'total_population' ? (
                        <option value="target_band">Target Range</option>
                      ) : null}
                    </select>

                    <div
                      className={`w-44 sm:w-full flex items-center ${
                        isLocked ? 'cursor-not-allowed' : ''
                      }`}
                      onClick={() => {
                        if (isLocked) {
                          setRestrictionNotice(
                            `${def.shortLabel} is locked at ${formatWeightDisplay(cfg.weight)}%. Unlock it to adjust its weight.`
                          );
                        }
                      }}
                    >
                      <input
                        type="range"
                        aria-label={`${def.label} weight slider`}
                        min={0}
                        max={100}
                        step={1}
                        disabled={isLocked}
                        value={cfg.weight}
                        onPointerDown={() => {
                          if (isLocked) return;
                          dragBaselineRef.current = makeSnapshot();
                          setEditingWeights((prev) => {
                            if (!(cfg.criterionId in prev)) return prev;
                            const next = { ...prev };
                            delete next[cfg.criterionId];
                            return next;
                          });
                        }}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          applyWeightUpdate(cfg.criterionId, val, {
                            recordUndo: dragBaselineRef.current === null,
                          });
                        }}
                        className={`w-full accent-[#1E4D3B] ${
                          isLocked
                            ? 'pointer-events-none opacity-45'
                            : 'cursor-pointer'
                        }`}
                      />
                    </div>

                    <div
                      className={`w-[116px] flex items-center justify-end gap-1.5 ${
                        isLocked ? 'cursor-not-allowed' : ''
                      }`}
                      onClick={() => {
                        if (isLocked) {
                          setRestrictionNotice(
                            `${def.shortLabel} is locked at ${formatWeightDisplay(cfg.weight)}%. Unlock it to adjust its weight.`
                          );
                        }
                      }}
                    >
                      <input
                        type="number"
                        aria-label={`${def.label} weight percentage`}
                        min={0}
                        max={100}
                        step="any"
                        disabled={isLocked}
                        value={inputValue}
                        title={
                          isLocked
                            ? `${def.shortLabel} is locked at ${formatWeightDisplay(cfg.weight)}%`
                            : otherLockedSum > 0
                            ? `Max available: ${formatWeightDisplay(maxAvailable)}%`
                            : undefined
                        }
                        onFocus={() => {
                          if (isLocked) return;
                          inputBaselinesRef.current[cfg.criterionId] = makeSnapshot();
                          setEditingWeights((prev) => ({
                            ...prev,
                            [cfg.criterionId]: String(roundToTenth(cfg.weight)),
                          }));
                        }}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setEditingWeights((prev) => ({
                            ...prev,
                            [cfg.criterionId]: raw,
                          }));
                          if (raw.trim() === '') return;
                          const parsed = Number(raw);
                          if (!Number.isFinite(parsed)) return;
                          const { updatedWeight, restricted } = applyWeightUpdate(
                            cfg.criterionId,
                            parsed,
                            { recordUndo: false }
                          );
                          if (restricted) {
                            setEditingWeights((prev) => ({
                              ...prev,
                              [cfg.criterionId]: String(updatedWeight),
                            }));
                          }
                        }}
                        onBlur={() => {
                          const raw = editingWeights[cfg.criterionId];
                          if (raw !== undefined && raw.trim() === '') {
                            applyWeightUpdate(cfg.criterionId, 0, {
                              recordUndo: false,
                            });
                          }
                          const baseline = inputBaselinesRef.current[cfg.criterionId];
                          delete inputBaselinesRef.current[cfg.criterionId];
                          setEditingWeights((prev) => {
                            const next = { ...prev };
                            delete next[cfg.criterionId];
                            return next;
                          });
                          if (
                            baseline &&
                            JSON.stringify(baseline.criteria) !==
                              JSON.stringify(latestStateRef.current.criteria)
                          ) {
                            onPushUndoSnapshot(baseline);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                        className={`w-[96px] h-9 pl-2 pr-1.5 text-[16px] font-semibold tabular-nums text-right border rounded-lg transition-colors ${
                          isLocked
                            ? 'pointer-events-none bg-[#EAE3D7]/70 border-[#C9BDA9] text-[#4B382F]'
                            : 'bg-[#FAF7F2] border-[#C9BDA9] text-[#241712] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]/25 focus:border-[#1E4D3B]'
                        }`}
                      />
                      <span className="text-[16px] font-semibold tabular-nums text-[#4B382F] w-4 text-right shrink-0">
                        %
                      </span>
                    </div>

                    <button
                      type="button"
                      aria-pressed={isLocked}
                      aria-label={
                        isLocked
                          ? `Unlock ${def.label} weight to allow Auto-Balance adjustments`
                          : `Lock ${def.label} weight at ${formatWeightDisplay(cfg.weight)}% during Auto-Balance`
                      }
                      title={
                        isLocked
                          ? `Unlock ${def.label} weight to allow Auto-Balance adjustments`
                          : `Lock ${def.label} weight at ${formatWeightDisplay(cfg.weight)}% during Auto-Balance`
                      }
                      onClick={() => handleToggleLock(cfg.criterionId)}
                      className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
                        isLocked
                          ? 'border-[#1E4D3B] bg-[#1E4D3B] text-white hover:bg-[#163A2C]'
                          : 'border-[#E2D9CC] bg-white text-[#6A5A50] hover:text-[#241712] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      {isLocked ? (
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Unlock className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveCriterion(cfg.criterionId)}
                      aria-label={`Remove ${def.label} from decision criteria`}
                      title={`Remove ${def.label} from decision criteria`}
                      className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-transparent text-[#6A5A50] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Integrated Target Population Range Controls */}
                {isTargetBandRow && (
                  <div className="mt-2.5 ml-4.5 px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-[#241712]">
                          Target Population Range
                        </span>
                        <div
                          data-tooltip-anchor
                          className="relative inline-flex items-center"
                          onMouseEnter={() => setOpenTooltipId('target_pop_band')}
                          onMouseLeave={() =>
                            setOpenTooltipId((cur) => (cur === 'target_pop_band' ? null : cur))
                          }
                        >
                          <button
                            type="button"
                            aria-label="Target Population Range scoring explanation"
                            aria-expanded={openTooltipId === 'target_pop_band'}
                            onClick={() =>
                              setOpenTooltipId((cur) =>
                                cur === 'target_pop_band' ? null : 'target_pop_band'
                              )
                            }
                            className="p-0.5 rounded text-[#6A5A50] hover:text-[#1E4D3B] cursor-pointer"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                          {openTooltipId === 'target_pop_band' && (
                            <div
                              role="tooltip"
                              className="absolute left-0 top-6 z-30 w-72 p-3 rounded-lg border border-[#E2D9CC] bg-white shadow-lg text-[12px] text-[#4B382F] leading-relaxed"
                            >
                              Cities inside this range score 100. Cities outside decay linearly based on distance from the nearest boundary. Valid range starts at 1,000 minimum and 5,000 maximum residents.
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="text-[13px] tabular-nums font-semibold text-[#1E4D3B]">
                        {formatNumber(safeBandMin)} – {formatNumber(safeBandMax)} residents
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-center">
                      {/* Dual-Thumb Visual Population Range Slider */}
                      <div className="space-y-1">
                        <div className="relative h-5 flex items-center">
                          <div className="w-full h-1.5 rounded-full bg-[#E2D9CC] relative">
                            <div
                              style={{
                                left: `${minSliderPct}%`,
                                width: `${Math.max(0, maxSliderPct - minSliderPct)}%`,
                              }}
                              className="absolute top-0 bottom-0 rounded-full bg-[#1E4D3B]"
                            />
                          </div>
                          <input
                            type="range"
                            aria-label="Minimum target population slider"
                            min={POP_MIN_LIMIT}
                            max={sliderMaxCeiling}
                            step={POP_SLIDER_STEP}
                            value={Math.min(safeBandMin, sliderMaxCeiling)}
                            onPointerDown={() => {
                              bandDragBaselineRef.current = makeSnapshot();
                            }}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              const nextMin = Math.max(
                                POP_MIN_LIMIT,
                                Math.min(raw, safeBandMax - POP_SLIDER_STEP)
                              );
                              onChangePopulationBand({
                                min: nextMin,
                                max: safeBandMax,
                              });
                            }}
                            className="pop-range-input absolute inset-0 w-full h-full z-10"
                          />
                          <input
                            type="range"
                            aria-label="Maximum target population slider"
                            min={POP_MIN_LIMIT}
                            max={sliderMaxCeiling}
                            step={POP_SLIDER_STEP}
                            value={Math.min(safeBandMax, sliderMaxCeiling)}
                            onPointerDown={() => {
                              bandDragBaselineRef.current = makeSnapshot();
                            }}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              const nextMax = Math.max(
                                POP_MAX_MIN_LIMIT,
                                Math.max(raw, safeBandMin + POP_SLIDER_STEP)
                              );
                              onChangePopulationBand({
                                min: safeBandMin,
                                max: nextMax,
                              });
                            }}
                            className="pop-range-input absolute inset-0 w-full h-full z-20"
                          />
                        </div>
                        <div className="flex justify-between text-[12px] tabular-nums text-[#6A5A50]">
                          <span>{formatCompactPop(POP_MIN_LIMIT)}</span>
                          <span>{formatCompactPop(Math.round(sliderMaxCeiling * 0.33))}</span>
                          <span>{formatCompactPop(Math.round(sliderMaxCeiling * 0.66))}</span>
                          <span>{formatCompactPop(sliderMaxCeiling)}</span>
                        </div>
                      </div>

                      {/* Editable Min / Max Inputs */}
                      <div className="flex items-center gap-2 text-[13px] shrink-0">
                        <label className="flex items-center gap-1.5 text-[#4B382F]">
                          <span className="text-[12px] text-[#6A5A50]">Min</span>
                          <input
                            type="number"
                            aria-label="Minimum target population"
                            min={POP_MIN_LIMIT}
                            step={POP_SLIDER_STEP}
                            value={editingBandMin !== null ? editingBandMin : safeBandMin}
                            onFocus={() => {
                              bandBaselineRef.current = makeSnapshot();
                              setEditingBandMin(String(safeBandMin));
                            }}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setEditingBandMin(raw);
                              const parsed = Number(raw);
                              if (
                                Number.isFinite(parsed) &&
                                parsed >= POP_MIN_LIMIT &&
                                parsed <= safeBandMax
                              ) {
                                onChangePopulationBand({
                                  min: Math.round(parsed),
                                  max: safeBandMax,
                                });
                              }
                            }}
                            onBlur={commitBandMinInput}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-24 px-2 py-1 text-[13px] tabular-nums text-right bg-white border border-[#E2D9CC] rounded-md text-[#241712]"
                          />
                        </label>
                        <span className="text-[#6A5A50]">–</span>
                        <label className="flex items-center gap-1.5 text-[#4B382F]">
                          <span className="text-[12px] text-[#6A5A50]">Max</span>
                          <input
                            type="number"
                            aria-label="Maximum target population"
                            min={POP_MAX_MIN_LIMIT}
                            step={POP_SLIDER_STEP}
                            value={editingBandMax !== null ? editingBandMax : safeBandMax}
                            onFocus={() => {
                              bandBaselineRef.current = makeSnapshot();
                              setEditingBandMax(String(safeBandMax));
                            }}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setEditingBandMax(raw);
                              const parsed = Number(raw);
                              if (
                                Number.isFinite(parsed) &&
                                parsed >= POP_MAX_MIN_LIMIT &&
                                parsed >= safeBandMin
                              ) {
                                onChangePopulationBand({
                                  min: safeBandMin,
                                  max: Math.round(parsed),
                                });
                              }
                            }}
                            onBlur={commitBandMaxInput}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-24 px-2 py-1 text-[13px] tabular-nums text-right bg-white border border-[#E2D9CC] rounded-md text-[#241712]"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Expandable Technical & Dataset Details */}
                {isExpanded && (
                  <div className="mt-2.5 ml-4.5 p-3 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-1.5 text-[12px] sm:text-[13px]">
                    <p className="text-[#4B382F] leading-relaxed">
                      <span className="font-semibold text-[#241712]">Strategic Rationale:</span>{' '}
                      {cfg.relevanceNote}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-1 pt-1 border-t border-[#E2D9CC]/70">
                      <p className="text-[#4B382F]">
                        <span className="font-semibold text-[#241712]">Dataset:</span>{' '}
                        {def.dataset}
                      </p>
                      <p className="text-[#4B382F] tabular-nums">
                        <span className="font-semibold text-[#241712]">Code:</span>{' '}
                        {def.variableCode}
                      </p>
                      <p className="text-[#4B382F] tabular-nums">
                        <span className="font-semibold text-[#241712]">Period:</span>{' '}
                        {def.reportingPeriod}
                      </p>
                      <p className="text-[#4B382F]">
                        <span className="font-semibold text-[#241712]">Reliability:</span>{' '}
                        {def.hasMoe ? 'Census 90% MOE' : 'Administrative count'}
                      </p>
                    </div>
                    {def.proxyDisclosure && (
                      <div className="pt-1.5 border-t border-[#E2D9CC] text-[#92400E] flex items-start gap-1.5">
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{def.proxyDisclosure}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
