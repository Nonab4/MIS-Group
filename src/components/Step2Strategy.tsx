import React from 'react';
import { Check, Compass } from 'lucide-react';
import { CRITERIA_BY_ID, STRATEGIES } from '../../shared/dssCatalog.ts';
import type { StrategyId } from '../../shared/dssTypes.ts';

interface Step2Props {
  selectedStrategyId: StrategyId;
  onSelectStrategy: (id: StrategyId, applyDefaults: boolean) => void;
  onNextStep: () => void;
}

export const Step2Strategy: React.FC<Step2Props> = ({
  selectedStrategyId,
  onSelectStrategy,
  onNextStep,
}) => {
  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-5">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 02 of 06 · Strategic Direction · Adjustable Team Assumptions
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Select Cascadia Brews Expansion Strategy
          </h1>
          <p className="text-sm text-[#4B382F] mt-1.5 max-w-3xl leading-relaxed">
            Choose the primary growth thesis guiding this expansion cycle. Selecting a strategy loads adjustable team-proposed variables, directional preferences, and default criteria weights summing to 100%.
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
        className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch"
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
              className={`rounded-xl border p-6 flex flex-col justify-between transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]/40 ${
                isSelected
                  ? 'bg-white border-[#1E4D3B] ring-1 ring-[#1E4D3B]'
                  : 'bg-white border-[#E2D9CC] hover:border-[#1E4D3B]/60 hover:bg-[#FAF7F2]/40'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-mono text-[#6A5A50]">
                      {isSelected ? 'Active Strategy' : 'Available Thesis'}
                    </span>
                    <h2 className="text-lg font-semibold text-[#241712] mt-0.5">
                      {strategy.name}
                    </h2>
                  </div>
                  {isSelected ? (
                    <span className="w-7 h-7 rounded-lg bg-[#1E4D3B] text-white flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <span className="w-7 h-7 rounded-lg bg-[#F2EDE4] text-[#4B382F] flex items-center justify-center shrink-0">
                      <Compass className="w-4 h-4" />
                    </span>
                  )}
                </div>

                <p className="text-xs font-medium text-[#1E4D3B]">
                  {strategy.tagline}
                </p>

                <p className="text-sm text-[#4B382F] leading-relaxed">
                  {strategy.thesis}
                </p>

                <div className="pt-3 border-t border-[#E2D9CC] space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#6A5A50]">
                    <span className="font-medium text-[#241712]">
                      Proposed Variables (Adjustable)
                    </span>
                    <span className="font-mono tabular-nums">100% Total</span>
                  </div>
                  <ul className="space-y-1.5">
                    {strategy.defaultCriteria.map((cfg) => {
                      const def = CRITERIA_BY_ID[cfg.criterionId];
                      const dirLabel =
                        cfg.polarity === 'higher'
                          ? 'Higher preferred'
                          : cfg.polarity === 'lower'
                          ? 'Lower preferred'
                          : 'Target band';
                      return (
                        <li
                          key={cfg.criterionId}
                          className="flex items-baseline justify-between gap-2 text-xs"
                        >
                          <span className="text-[#241712] truncate">
                            {def?.shortLabel || cfg.criterionId}{' '}
                            <span className="text-[#6A5A50]">· {dirLabel}</span>
                          </span>
                          <span className="font-mono tabular-nums font-medium text-[#4B382F] shrink-0">
                            {cfg.weight}%
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#E2D9CC] space-y-3">
                <p className="text-xs text-[#6A5A50] leading-relaxed">
                  <span className="font-medium text-[#4B382F]">Internal Benchmark Link:</span>{' '}
                  {strategy.internalAlignmentNote}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectStrategy(strategy.id, true);
                  }}
                  className={`w-full py-2 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EDF4F0] text-[#1E4D3B] hover:bg-[#DFECE4]'
                      : 'bg-[#241712] text-white hover:bg-[#3A271F]'
                  }`}
                >
                  {isSelected ? 'Selected — Reset to Team Defaults' : `Select ${strategy.name}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
