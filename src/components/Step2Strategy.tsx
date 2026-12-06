import React from 'react';
import { Check, Compass, Info, RotateCcw } from 'lucide-react';
import { CRITERIA_BY_ID, STRATEGIES } from '../../shared/dssCatalog.ts';
import type { StrategyId } from '../../shared/dssTypes.ts';

interface Step2Props {
  selectedStrategyId: StrategyId;
  onSelectStrategy: (id: StrategyId, applyDefaults: boolean) => void;
  onNextStep: () => void;
}

const STRATEGY_CRITERION_LABELS: Record<string, string> = {
  median_hh_income: 'Median Household Income',
  bachelors_pct: "Bachelor's Degree or Higher",
  total_population: 'City Population',
  non_overlapping_pop_growth: '5-Year Population Growth',
  coffee_bars_per_10k: 'Coffee Shop Density',
  drove_alone_pct: 'Solo Car Commuters',
  commuter_workers_base: 'Working Commuter Pool',
  median_gross_rent: 'Residential Rent Proxy',
  qwi_foodservice_earnings: 'Foodservice Monthly Wages',
  mean_commute_min: 'Average Commute Time',
  target_population_fit: 'Target Population Range',
};

export const Step2Strategy: React.FC<Step2Props> = ({
  selectedStrategyId,
  onSelectStrategy,
  onNextStep,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-4">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 02 of 06 · Strategic Direction · Strategic Preferences
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Select Cascadia Brews Expansion Strategy
          </h1>
          <p className="text-sm text-[#4B382F] mt-1 max-w-3xl leading-relaxed">
            Choose the primary growth strategy guiding this expansion cycle. Each option loads default scoring criteria, directional preferences, and adjustable strategic assumptions summing to 100%, separate from your internal workbook financial benchmarks.
          </p>
        </div>
        <button
          type="button"
          onClick={onNextStep}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          Continue to Candidate Cities
        </button>
      </div>

      <div
        role="radiogroup"
        aria-label="Cascadia Brews Expansion Strategy"
        className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch"
      >
        {STRATEGIES.map((strategy) => {
          const isSelected = strategy.id === selectedStrategyId;
          return (
            <div
              key={strategy.id}
              role="radio"
              aria-checked={isSelected}
              tabIndex={0}
              onClick={() => {
                if (!isSelected) {
                  onSelectStrategy(strategy.id, true);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (!isSelected) {
                    onSelectStrategy(strategy.id, true);
                  }
                }
              }}
              className={`rounded-xl border p-5 flex flex-col justify-between transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]/40 ${
                isSelected
                  ? 'bg-white border-[#1E4D3B] ring-1 ring-[#1E4D3B]'
                  : 'bg-white border-[#E2D9CC] hover:border-[#1E4D3B]/60 hover:bg-[#FAF7F2]/40'
              }`}
            >
              <div className="space-y-3.5">
                {/* Header: Status + Strategy Name */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className={`text-xs font-medium ${
                        isSelected ? 'text-[#1E4D3B]' : 'text-[#6A5A50]'
                      }`}
                    >
                      {isSelected ? 'Selected Strategy' : 'Available Strategy'}
                    </span>
                    <h2 className="text-lg font-semibold text-[#241712] mt-0.5 leading-snug">
                      {strategy.name}
                    </h2>
                  </div>
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="w-7 h-7 rounded-lg bg-[#1E4D3B] text-white flex items-center justify-center shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-7 h-7 rounded-lg bg-[#F2EDE4] text-[#4B382F] flex items-center justify-center shrink-0"
                    >
                      <Compass className="w-4 h-4" />
                    </span>
                  )}
                </div>

                {/* Strategic Objective */}
                <p className="text-xs font-medium text-[#1E4D3B] leading-snug lg:min-h-[2.5rem]">
                  {strategy.tagline}
                </p>

                {/* Target Market Description */}
                <p className="text-xs text-[#4B382F] leading-relaxed lg:min-h-[5rem]">
                  {strategy.thesis}
                </p>

                {/* Default Scoring Criteria (External Census) */}
                <div className="pt-3 border-t border-[#E2D9CC] space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#241712]">
                      Default Scoring Criteria
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#6A5A50] shrink-0">
                      Census · 100%
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {strategy.defaultCriteria.map((cfg) => {
                      const def = CRITERIA_BY_ID[cfg.criterionId];
                      const criterionLabel =
                        STRATEGY_CRITERION_LABELS[cfg.criterionId] ||
                        def?.label ||
                        cfg.criterionId;
                      const dirLabel =
                        cfg.polarity === 'higher'
                          ? 'Higher preferred'
                          : cfg.polarity === 'lower'
                          ? 'Lower preferred'
                          : 'Target range';
                      return (
                        <li
                          key={cfg.criterionId}
                          className="grid grid-cols-[minmax(0,1fr)_64px_34px] items-center gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p
                              className="text-[#241712] font-medium truncate leading-tight"
                              title={criterionLabel}
                            >
                              {criterionLabel}
                            </p>
                            <p className="text-[11px] text-[#6A5A50] leading-tight truncate">
                              {dirLabel}
                              {def?.isProxy ? ' · Proxy' : ''}
                            </p>
                          </div>
                          <div
                            aria-hidden="true"
                            className="h-1.5 w-16 rounded-full bg-[#EAE3D7] overflow-hidden"
                          >
                            <div
                              style={{
                                width: `${Math.max(0, Math.min(100, (cfg.weight / 40) * 100))}%`,
                              }}
                              className={`h-full rounded-full ${
                                isSelected ? 'bg-[#1E4D3B]' : 'bg-[#6A5A50]/75'
                              }`}
                            />
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-[#241712] text-right shrink-0">
                            {cfg.weight}%
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              {/* Internal Financial Benchmark + Separated Status / Action */}
              <div className="mt-4 pt-3.5 border-t border-[#E2D9CC] space-y-3">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-semibold text-[#241712]">
                      Internal Financial Benchmark
                    </p>
                    <span className="text-[11px] text-[#6A5A50] shrink-0">
                      Workbook data
                    </span>
                  </div>
                  <p className="text-xs text-[#6A5A50] leading-relaxed">
                    {strategy.internalAlignmentNote}
                  </p>
                </div>

                {isSelected ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4D3B] whitespace-nowrap">
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Selected Strategy
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectStrategy(strategy.id, true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] text-xs font-medium text-[#4B382F] hover:bg-[#F2EDE4] hover:text-[#241712] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                      Reset to Strategy Defaults
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectStrategy(strategy.id, true);
                    }}
                    className="w-full py-2 px-4 rounded-lg text-xs font-medium bg-[#241712] text-white hover:bg-[#3A271F] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Select {strategy.name}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Concise Data & Assumption Safeguard Note */}
      <div className="px-4 py-2.5 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] text-xs text-[#4B382F] flex items-start gap-2">
        <Info className="w-4 h-4 text-[#1E4D3B] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#241712]">Strategic Assumptions &amp; Data Scope:</span>{' '}
          Default criteria and weights are adjustable starting preferences for comparative scoring—not statistical forecasts of customer demand or profitability. External Census metrics (including county-level and residential/commuter proxies) are evaluated separately from internal store financials in your uploaded workbook and can be customized in Step 4.
        </p>
      </div>
    </div>
  );
};
