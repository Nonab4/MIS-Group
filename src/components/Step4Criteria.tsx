import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Info,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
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

interface Step4Props {
  strategy: StrategyDefinition;
  criteria: CriterionConfig[];
  populationBand: PopulationTargetBand;
  internalData: InternalWorkbookData | null;
  onChangeCriteria: (next: CriterionConfig[]) => void;
  onChangePopulationBand: (next: PopulationTargetBand) => void;
  onResetDefaults: () => void;
  onOpenMethodology: () => void;
  onNextStep: () => void;
}

export const Step4Criteria: React.FC<Step4Props> = ({
  strategy,
  criteria,
  populationBand,
  internalData,
  onChangeCriteria,
  onChangePopulationBand,
  onResetDefaults,
  onOpenMethodology,
  onNextStep,
}) => {
  const [showAddCatalog, setShowAddCatalog] = useState(false);

  const activeCriteria = criteria.filter((c) => c.enabled);
  const totalWeight =
    Math.round(activeCriteria.reduce((s, c) => s + c.weight, 0) * 100) / 100;
  const isWeightValid = Math.abs(totalWeight - 100) < 0.05;
  const deltaTo100 = Math.round((100 - totalWeight) * 10) / 10;

  const updateCriterion = (
    criterionId: string,
    patch: Partial<CriterionConfig>
  ) => {
    onChangeCriteria(
      criteria.map((c) =>
        c.criterionId === criterionId ? { ...c, ...patch } : c
      )
    );
  };

  const removeCriterion = (criterionId: string) => {
    onChangeCriteria(criteria.filter((c) => c.criterionId !== criterionId));
  };

  const addCriterion = (criterionId: string) => {
    const def = CRITERIA_BY_ID[criterionId];
    if (!def) return;
    const existing = criteria.find((c) => c.criterionId === criterionId);
    if (existing) {
      updateCriterion(criterionId, { enabled: true });
      return;
    }
    onChangeCriteria([
      ...criteria,
      {
        criterionId,
        enabled: true,
        polarity: def.defaultPolarity,
        weight: 0,
        relevanceNote: def.businessContext,
      },
    ]);
  };

  const autoBalanceWeights = () => {
    if (activeCriteria.length === 0) return;
    if (totalWeight <= 0) {
      const equal = Math.floor(100 / activeCriteria.length);
      const remainder = 100 - equal * activeCriteria.length;
      let idx = 0;
      onChangeCriteria(
        criteria.map((c) => {
          if (!c.enabled) return c;
          const w = equal + (idx === 0 ? remainder : 0);
          idx++;
          return { ...c, weight: w };
        })
      );
      return;
    }
    let running = 0;
    const activeIds = activeCriteria.map((c) => c.criterionId);
    onChangeCriteria(
      criteria.map((c) => {
        if (!c.enabled) return c;
        const isLast = c.criterionId === activeIds[activeIds.length - 1];
        if (isLast) {
          return { ...c, weight: Math.max(0, Math.round((100 - running) * 10) / 10) };
        }
        const scaled = Math.round(((c.weight / totalWeight) * 100) * 10) / 10;
        running += scaled;
        return { ...c, weight: scaled };
      })
    );
  };

  const availableToAdd = CRITERIA_CATALOG.filter(
    (def) => !activeCriteria.some((c) => c.criterionId === def.id)
  );

  const usesTargetBand = activeCriteria.some(
    (c) => c.criterionId === 'target_population_fit' || c.polarity === 'target_band'
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-5">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 04 of 06 · Variables & Criteria Weights · Adjustable Team Decisions
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Customize Decision Variables & 100% Weights
          </h1>
          <p className="text-sm text-[#4B382F] mt-1.5 max-w-3xl leading-relaxed">
            All weights, directional preferences, and population target bands below are adjustable team assumptions for <span className="font-semibold">{strategy.name}</span>. Weights must sum to exactly 100% before scoring.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMethodology}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E2D9CC] bg-white text-[#241712] hover:bg-[#F2EDE4] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Scoring Formulas
          </button>
          <button
            type="button"
            onClick={onNextStep}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] transition-colors whitespace-nowrap cursor-pointer"
          >
            Inspect Data & Analytics
          </button>
        </div>
      </div>

      {/* Weight Sum Validation Strip */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isWeightValid
            ? 'bg-[#EDF4F0] border-[#1E4D3B]/30 text-[#1E4D3B]'
            : 'bg-[#FEF2F2] border-[#B91C1C]/30 text-[#991B1B]'
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs">
          {isWeightValid ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-semibold font-mono tabular-nums text-sm">
              Total Active Weight: {totalWeight.toFixed(1)}% / 100.0%
            </p>
            <p className="mt-0.5">
              {isWeightValid
                ? `${activeCriteria.length} active criteria balanced to 100%.`
                : `Adjust weights by ${deltaTo100 > 0 ? `+${deltaTo100}%` : `${deltaTo100}%`} or click Auto-Balance to proceed with Step 6 ranking.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isWeightValid && (
            <button
              type="button"
              onClick={autoBalanceWeights}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#991B1B] text-white hover:bg-[#7F1D1D] whitespace-nowrap cursor-pointer"
            >
              Auto-Balance to 100%
            </button>
          )}
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2D9CC] bg-white text-[#241712] hover:bg-[#F2EDE4] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Team Defaults
          </button>
        </div>
      </div>

      {/* Customizable Mid-Sized Population Target Band */}
      {usesTargetBand && (
        <section className="bg-white border border-[#E2D9CC] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#241712] flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#1E4D3B]" />
              Customizable Mid-Sized Population Target Band (Adjustable Team Decision)
            </h2>
            <p className="text-xs text-[#6A5A50]">
              Cities inside this range score 100 on Mid-Sized Population Target Fit; cities outside decay linearly by distance from the nearest bound.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 text-[#4B382F]">
              <span>Min Residents</span>
              <input
                type="number"
                min={1000}
                step={5000}
                value={populationBand.min}
                onChange={(e) =>
                  onChangePopulationBand({
                    ...populationBand,
                    min: Math.max(1000, Number(e.target.value) || 0),
                  })
                }
                className="w-28 px-2.5 py-1.5 font-mono tabular-nums bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712]"
              />
            </label>
            <span className="text-[#6A5A50]">to</span>
            <label className="flex items-center gap-2 text-[#4B382F]">
              <span>Max Residents</span>
              <input
                type="number"
                min={5000}
                step={5000}
                value={populationBand.max}
                onChange={(e) =>
                  onChangePopulationBand({
                    ...populationBand,
                    max: Math.max(5000, Number(e.target.value) || 0),
                  })
                }
                className="w-28 px-2.5 py-1.5 font-mono tabular-nums bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712]"
              />
            </label>
            <span className="font-mono tabular-nums text-[#1E4D3B]">
              ({formatNumber(Math.min(populationBand.min, populationBand.max))}–{formatNumber(Math.max(populationBand.min, populationBand.max))})
            </span>
          </div>
        </section>
      )}

      {/* Active Criteria List */}
      <section className="bg-white border border-[#E2D9CC] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2D9CC] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#241712]">
              Active Scoring Criteria ({activeCriteria.length})
            </h2>
            <p className="text-xs text-[#6A5A50]">
              Each row states dataset source, reporting period, geographic level, and proxy disclosures
            </p>
          </div>
          <button
            type="button"
            aria-expanded={showAddCatalog}
            onClick={() => setShowAddCatalog((s) => !s)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#241712] text-white hover:bg-[#3A271F] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddCatalog ? 'Hide Variable Catalog' : 'Add Variable'}
          </button>
        </div>

        {/* Expandable Variable Catalog directly beneath header */}
        {showAddCatalog && (
          <div className="border-b border-[#E2D9CC] bg-[#FAF7F2] p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#241712]">
                Available Verified Census &amp; Internal Benchmark Variables
              </h3>
              <span className="text-xs text-[#6A5A50]">
                {availableToAdd.length} additional variables available
              </span>
            </div>

            {availableToAdd.length === 0 ? (
              <p className="text-xs text-[#6A5A50]">
                All variables in the verified catalog are already active.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {availableToAdd.map((def) => {
                  const blockedByWorkbook = Boolean(def.requiresWorkbook && !internalData);
                  return (
                    <div
                      key={def.id}
                      className="p-4 rounded-lg border border-[#E2D9CC] bg-white flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="text-sm font-semibold text-[#241712]">
                            {def.label}
                          </h4>
                          <span className="text-[11px] font-mono text-[#6A5A50]">
                            {def.unit}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-[#6A5A50]">
                          {def.variableCode} · {formatGeoLevelLabel(def.geoLevel)}
                        </p>
                        <p className="text-xs text-[#4B382F] leading-relaxed">
                          {def.businessContext}
                        </p>
                        {def.proxyDisclosure && (
                          <p className="text-[11px] text-[#92400E] pt-1">
                            {def.proxyDisclosure}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={blockedByWorkbook}
                        onClick={() => addCriterion(def.id)}
                        className="w-full py-1.5 px-3 text-xs font-medium rounded-lg border border-[#1E4D3B]/30 bg-[#FAF7F2] text-[#1E4D3B] hover:bg-[#EDF4F0] disabled:opacity-50 cursor-pointer"
                      >
                        {blockedByWorkbook
                          ? 'Upload Workbook in Step 1 to Enable'
                          : '+ Add to Criteria'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="divide-y divide-[#E2D9CC]">
          {activeCriteria.map((cfg) => {
            const def = CRITERIA_BY_ID[cfg.criterionId];
            if (!def) return null;

            return (
              <div key={cfg.criterionId} className="p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="text-sm font-semibold text-[#241712]">
                        {def.label}
                      </h3>
                      <span className="text-[11px] font-mono text-[#6A5A50]">
                        {def.variableCode} · {def.unit}
                      </span>
                    </div>
                    <p className="text-xs text-[#6A5A50]">
                      {def.dataset} · {def.reportingPeriod} · {formatGeoLevelLabel(def.geoLevel)}
                      {def.hasMoe ? ' · Includes 90% MOE' : ''}
                    </p>
                    <p className="text-xs text-[#4B382F] leading-relaxed">
                      <span className="font-medium">Relevance:</span> {cfg.relevanceNote}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <label className="text-xs text-[#4B382F] space-y-1">
                      <span className="block text-[11px] text-[#6A5A50]">Preference</span>
                      <select
                        value={cfg.polarity}
                        onChange={(e) =>
                          updateCriterion(cfg.criterionId, {
                            polarity: e.target.value as Polarity,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712]"
                      >
                        <option value="higher">Higher is Better</option>
                        <option value="lower">Lower is Better</option>
                        {cfg.criterionId === 'target_population_fit' || cfg.criterionId === 'total_population' ? (
                          <option value="target_band">Mid-Size Target Band</option>
                        ) : null}
                      </select>
                    </label>

                    <div className="space-y-1">
                      <span className="block text-[11px] text-[#6A5A50]">
                        Weight (%)
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={cfg.weight}
                          onChange={(e) =>
                            updateCriterion(cfg.criterionId, {
                              weight: Number(e.target.value),
                            })
                          }
                          className="w-24 accent-[#1E4D3B]"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={cfg.weight}
                          onChange={(e) =>
                            updateCriterion(cfg.criterionId, {
                              weight: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-16 px-2 py-1 text-xs font-mono tabular-nums text-right bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712]"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeCriterion(cfg.criterionId)}
                      aria-label={`Remove ${def.label}`}
                      className="p-2 rounded-lg text-[#6A5A50] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors mt-4 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {def.isProxy && def.proxyDisclosure && (
                  <div className="p-2.5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-[11px] text-[#4B382F] flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                    <span>{def.proxyDisclosure}</span>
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
