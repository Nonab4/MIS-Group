import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AISuggestionItem,
  CandidateCity,
  CityCensusRecord,
  StateAbbr,
  StrategyDefinition,
} from '../../shared/dssTypes.ts';
import { formatNumber } from '../utils/formatters.ts';

interface Step3Props {
  strategy: StrategyDefinition;
  censusValidated: boolean;
  catalog: CandidateCity[];
  selectedCities: CandidateCity[];
  cityRecords: Record<string, CityCensusRecord>;
  loadingCityIds: string[];
  cityErrors: Record<string, string>;
  aiSuggestions: AISuggestionItem[];
  loadingAiSuggestions: boolean;
  aiSuggestionError: string | null;
  onFetchAiSuggestions: () => void;
  onAddCity: (city: CandidateCity) => void;
  onRemoveCity: (cityId: string) => void;
  onRetryCityFetch: (city: CandidateCity) => void;
  onGoToConnection: () => void;
  onNextStep: () => void;
}

export const Step3Cities: React.FC<Step3Props> = ({
  strategy,
  censusValidated,
  catalog,
  selectedCities,
  cityRecords,
  loadingCityIds,
  cityErrors,
  aiSuggestions,
  loadingAiSuggestions,
  aiSuggestionError,
  onFetchAiSuggestions,
  onAddCity,
  onRemoveCity,
  onRetryCityFetch,
  onGoToConnection,
  onNextStep,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'ALL' | StateAbbr>('ALL');
  const [selectionWarning, setSelectionWarning] = useState<string | null>(null);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((c) => {
      if (stateFilter !== 'ALL' && c.stateAbbr !== stateFilter) return false;
      if (!q) return true;
      const countyText = c.counties.map((x) => x.countyName.toLowerCase()).join(' ');
      return (
        c.cityName.toLowerCase().includes(q) ||
        c.stateAbbr.toLowerCase().includes(q) ||
        countyText.includes(q)
      );
    });
  }, [catalog, searchQuery, stateFilter]);

  const handleTryAdd = (city: CandidateCity) => {
    setSelectionWarning(null);
    if (selectedCities.some((c) => c.id === city.id)) {
      setSelectionWarning(`${city.cityName}, ${city.stateAbbr} is already in your candidate shortlist.`);
      return;
    }
    if (selectedCities.length >= 3) {
      setSelectionWarning('Maximum of 3 candidate cities allowed. Remove a city before adding another.');
      return;
    }
    onAddCity(city);
  };

  const handleAddBySuggestion = (sug: AISuggestionItem) => {
    const match = catalog.find((c) => c.id === sug.cityId);
    if (!match) {
      setSelectionWarning(`${sug.cityName}, ${sug.stateAbbr} could not be matched to a verified WA/OR/ID city.`);
      return;
    }
    handleTryAdd(match);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-5">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 03 of 06 · Candidate City Selection · {strategy.name}
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Select Up to 3 Candidate Cities (WA, OR, ID)
          </h1>
          <p className="text-sm text-[#4B382F] mt-1.5 max-w-3xl leading-relaxed">
            Explore AI-generated market candidates or manually search our verified Washington, Oregon, and Idaho directory. Candidate suggestions here are strictly pre-analysis exploration and separate from the final Step 6 recommendation.
          </p>
        </div>
        <button
          type="button"
          onClick={onNextStep}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          Configure Criteria Weights
        </button>
      </div>

      {!censusValidated && (
        <div className="p-4 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#92400E]">
          <div>
            <p className="font-semibold">Census API Key Not Yet Validated</p>
            <p className="mt-0.5">
              You can shortlist cities now, or validate your Census API key in Step 1 so live ACS, CBP, QWI, and PEP metrics load automatically upon selection.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToConnection}
            className="px-3.5 py-1.5 rounded-lg bg-[#92400E] text-white font-medium hover:bg-[#78350F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Go to Step 1
          </button>
        </div>
      )}

      {selectionWarning && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B] flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{selectionWarning}</span>
        </div>
      )}

      {/* Selected Shortlist (Max 3) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-[#241712]">
            Selected Candidate Shortlist ({selectedCities.length}/3)
          </h2>
          <span className="text-xs text-[#6A5A50]">
            Minimum 2 cities required for Step 6 comparative Min-Max ranking
          </span>
        </div>

        {selectedCities.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-[#C9BDA9] bg-white text-sm text-[#6A5A50]">
            No cities selected yet. Choose up to 3 cities from the AI suggestions or WA/OR/ID catalog below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {selectedCities.map((city) => {
              const rec = cityRecords[city.id];
              const isLoading = loadingCityIds.includes(city.id);
              const err = cityErrors[city.id];
              const pop = rec?.metrics['total_population']?.value ?? null;
              const income = rec?.metrics['median_hh_income']?.value ?? null;

              return (
                <div
                  key={city.id}
                  className="bg-white border border-[#E2D9CC] rounded-xl p-4 flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[#241712]">
                          {city.cityName}, {city.stateAbbr}
                        </h3>
                        <p className="text-xs text-[#6A5A50] mt-0.5">
                          {city.isMultiCounty
                            ? `Multi-County Footprint (${city.counties.map((c) => c.countyName).join(' + ')})`
                            : city.counties.map((c) => c.countyName).join(', ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveCity(city.id)}
                        aria-label={`Remove ${city.cityName}`}
                        className="p-1.5 rounded-lg text-[#6A5A50] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-[11px] font-mono text-[#6A5A50] mt-2">
                      State FIPS {city.stateFips} · Place FIPS {city.placeFips}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#E2D9CC] text-xs">
                    {isLoading ? (
                      <div className="flex items-center gap-2 text-[#1E4D3B]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Fetching live ACS, CBP, QWI & PEP...</span>
                      </div>
                    ) : err ? (
                      <div className="space-y-1.5 text-[#991B1B]">
                        <p>{err}</p>
                        {censusValidated && (
                          <button
                            type="button"
                            onClick={() => onRetryCityFetch(city)}
                            className="underline font-medium cursor-pointer"
                          >
                            Retry Census Fetch
                          </button>
                        )}
                      </div>
                    ) : rec ? (
                      <div className="space-y-1 font-mono tabular-nums text-[#241712]">
                        <div className="flex justify-between">
                          <span className="text-[#6A5A50]">City Pop:</span>
                          <span>{formatNumber(pop)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#6A5A50]">Med. Income:</span>
                          <span>{income !== null ? `$${formatNumber(income)}` : 'Unavailable'}</span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#6A5A50]">
                        {censusValidated ? 'Ready to fetch' : 'Awaiting Step 1 Census API validation'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: AI Strategic Candidate Suggestions */}
        <section className="lg:col-span-5 bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#241712] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1E4D3B]" />
                AI Candidate City Ideas
              </h2>
              <p className="text-xs text-[#6A5A50] mt-0.5">
                Pre-analysis suggestions for {strategy.name} · Separate from final scoring
              </p>
            </div>
            <button
              type="button"
              onClick={onFetchAiSuggestions}
              disabled={loadingAiSuggestions}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loadingAiSuggestions ? 'Suggesting...' : aiSuggestions.length > 0 ? 'Refresh Ideas' : 'Suggest with AI'}
            </button>
          </div>

          {aiSuggestionError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B]"
            >
              {aiSuggestionError}
            </div>
          )}

          {loadingAiSuggestions ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#6A5A50]">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E4D3B]" />
              <span>Evaluating WA, OR, and ID markets against {strategy.name}...</span>
            </div>
          ) : aiSuggestions.length === 0 ? (
            <div className="p-5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#4B382F] space-y-2">
              <p>
                Click <span className="font-semibold">Suggest with AI</span> to generate up to 5 verified Pacific Northwest candidate cities tailored to <span className="font-semibold">{strategy.name}</span>.
              </p>
              <p className="text-[#6A5A50]">
                All AI suggestions are validated against our canonical WA, OR, and ID Census Place directory before display.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {aiSuggestions.map((sug) => {
                const alreadyAdded = selectedCities.some((c) => c.id === sug.cityId);
                return (
                  <div
                    key={sug.cityId}
                    className="p-3.5 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#241712]">
                          {sug.cityName}, {sug.stateAbbr}
                        </p>
                        <p className="text-[11px] text-[#6A5A50]">
                          {sug.countyNames.join(' + ')}
                          {sug.isMultiCounty ? ' · Multi-County' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddBySuggestion(sug)}
                        disabled={alreadyAdded || selectedCities.length >= 3}
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-white border border-[#E2D9CC] text-[#1E4D3B] hover:bg-[#EDF4F0] disabled:opacity-50 whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {alreadyAdded ? 'Added' : 'Add'}
                      </button>
                    </div>
                    <p className="text-xs text-[#241712] leading-relaxed">{sug.rationale}</p>
                    <p className="text-[11px] text-[#6A5A50]">
                      <span className="font-medium text-[#4B382F]">Watchout:</span> {sug.caution}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Manual Searchable WA/OR/ID Catalog */}
        <section className="lg:col-span-7 bg-white border border-[#E2D9CC] rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#241712] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#1E4D3B]" />
                PNW City Directory ({filteredCatalog.length} verified cities)
              </h2>
              <p className="text-xs text-[#6A5A50] mt-0.5">
                Supports Washington (WA), Oregon (OR), and Idaho (ID) including multi-county cities
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-lg self-start">
              {(['ALL', 'WA', 'OR', 'ID'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStateFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    stateFilter === st
                      ? 'bg-white text-[#241712] shadow-xs'
                      : 'text-[#6A5A50] hover:text-[#241712]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#6A5A50] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city or county (e.g., Bend, Portland, Coeur d'Alene, Pullman)..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]/30 focus:border-[#1E4D3B]"
            />
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-[#E2D9CC] border border-[#E2D9CC] rounded-lg">
            {filteredCatalog.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6A5A50]">
                No supported WA, OR, or ID cities match &ldquo;{searchQuery}&rdquo;. Unsupported out-of-footprint states are excluded by design.
              </div>
            ) : (
              filteredCatalog.map((city) => {
                const isAdded = selectedCities.some((c) => c.id === city.id);
                return (
                  <div
                    key={city.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF7F2] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#241712] truncate">
                        {city.cityName}, {city.stateAbbr}
                        {city.isMultiCounty && (
                          <span className="ml-2 text-[11px] font-mono text-[#1E4D3B]">
                            · Multi-County
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#6A5A50] truncate">
                        {city.counties.map((c) => c.countyName).join(' + ')}
                        {city.marketNote ? ` · ${city.marketNote}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTryAdd(city)}
                      disabled={isAdded}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isAdded
                          ? 'bg-[#EDF4F0] text-[#1E4D3B] cursor-default'
                          : 'bg-white border border-[#E2D9CC] text-[#241712] hover:border-[#1E4D3B] hover:text-[#1E4D3B]'
                      }`}
                    >
                      {isAdded ? 'Selected' : '+ Add City'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
