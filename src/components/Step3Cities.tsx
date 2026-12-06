import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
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
  aiSuggestionNotice?: string | null;
  onFetchAiSuggestions: () => void;
  onCancelAiSuggestions: () => void;
  onAddCity: (city: CandidateCity) => void;
  onRemoveCity: (cityId: string) => void;
  onRetryCityFetch: (city: CandidateCity) => void;
  onGoToConnection: () => void;
  onNextStep: () => void;
}

type DiscoveryTab = 'ai' | 'directory';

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
  aiSuggestionNotice,
  onFetchAiSuggestions,
  onCancelAiSuggestions,
  onAddCity,
  onRemoveCity,
  onRetryCityFetch,
  onGoToConnection,
  onNextStep,
}) => {
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'ALL' | StateAbbr>('ALL');
  const [selectionWarning, setSelectionWarning] = useState<string | null>(null);
  const [expandedSuggestionIds, setExpandedSuggestionIds] = useState<string[]>([]);
  const [stickyDrawerOpen, setStickyDrawerOpen] = useState(false);
  const [isSlotsScrolledPast, setIsSlotsScrolledPast] = useState(false);

  const slotsContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const checkScrolledPast = () => {
      const el = slotsContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrolledPast = rect.bottom <= 72;
      setIsSlotsScrolledPast(scrolledPast);
      if (!scrolledPast) {
        setStickyDrawerOpen(false);
      }
    };

    checkScrolledPast();
    window.addEventListener('scroll', checkScrolledPast, { passive: true });
    window.addEventListener('resize', checkScrolledPast, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && slotsContainerRef.current) {
      observer = new IntersectionObserver(
        () => {
          checkScrolledPast();
        },
        { rootMargin: '-68px 0px 0px 0px', threshold: [0, 0.05] }
      );
      observer.observe(slotsContainerRef.current);
    }

    return () => {
      window.removeEventListener('scroll', checkScrolledPast);
      window.removeEventListener('resize', checkScrolledPast);
      observer?.disconnect();
    };
  }, [selectedCities.length]);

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

  const selectedIdSet = useMemo(
    () => new Set(selectedCities.map((c) => c.id)),
    [selectedCities]
  );

  const canContinue = selectedCities.length >= 2;
  const minCityNotice =
    selectedCities.length === 0
      ? 'Select at least 2 cities to continue.'
      : selectedCities.length === 1
      ? 'Select 1 more city to continue.'
      : 'Minimum met · Ready for Criteria & Weights';

  const handleTryAdd = (city: CandidateCity) => {
    setSelectionWarning(null);
    if (selectedIdSet.has(city.id)) {
      setSelectionWarning(`${city.cityName}, ${city.stateAbbr} is already in your candidate shortlist.`);
      return;
    }
    if (selectedCities.length >= 3) {
      setSelectionWarning('Maximum of 3 candidate cities allowed. Remove a city before adding another.');
      return;
    }
    onAddCity(city);
  };

  const handleRemoveWithClear = (cityId: string) => {
    setSelectionWarning(null);
    onRemoveCity(cityId);
  };

  const handleAddBySuggestion = (sug: AISuggestionItem) => {
    const match = catalog.find((c) => c.id === sug.cityId);
    if (!match) {
      setSelectionWarning(
        `${sug.cityName}, ${sug.stateAbbr} could not be matched to a verified WA/OR/ID city.`
      );
      return;
    }
    handleTryAdd(match);
  };

  const toggleSuggestionDetails = (cityId: string) => {
    setExpandedSuggestionIds((prev) =>
      prev.includes(cityId) ? prev.filter((id) => id !== cityId) : [...prev, cityId]
    );
  };

  const scrollTabBodyIntoViewIfScrolled = () => {
    if (!isSlotsScrolledPast || !slotsContainerRef.current) return;
    const targetTop =
      slotsContainerRef.current.getBoundingClientRect().bottom + window.scrollY - 64;
    window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  };

  const handleAiTabClick = () => {
    const wasAlreadyAi = activeTab === 'ai';
    setActiveTab('ai');
    setStickyDrawerOpen(false);
    scrollTabBodyIntoViewIfScrolled();
    if (!loadingAiSuggestions && (aiSuggestions.length === 0 || wasAlreadyAi)) {
      onFetchAiSuggestions();
    }
  };

  const handleDirectoryTabClick = () => {
    setActiveTab('directory');
    setStickyDrawerOpen(false);
    scrollTabBodyIntoViewIfScrolled();
  };

  return (
    <div className="space-y-4">
      {/* Compact Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#E2D9CC] pb-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 03 of 06 · Candidate City Selection · {strategy.name}
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Select Candidate Cities (WA, OR, ID)
          </h1>
          <p className="text-xs sm:text-sm text-[#4B382F] mt-1 max-w-3xl leading-relaxed">
            Select 2–3 candidate cities using AI suggestions or the verified city directory.
          </p>
        </div>
        <button
          type="button"
          disabled={!canContinue}
          aria-disabled={!canContinue}
          title={!canContinue ? minCityNotice : undefined}
          onClick={onNextStep}
          className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          Next: Criteria &amp; Weights
        </button>
      </div>

      {!censusValidated && (
        <div className="p-3.5 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#92400E]">
          <div>
            <p className="font-semibold">Census API Key Validation Required</p>
            <p className="mt-0.5">
              Validate your Census API key in Step 1 so live ACS, CBP, QWI, and PEP metrics load automatically upon selection.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToConnection}
            className="px-3.5 py-1.5 rounded-lg bg-[#92400E] text-white font-medium hover:bg-[#78350F] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Go to Step 1
          </button>
        </div>
      )}

      {selectionWarning && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{selectionWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setSelectionWarning(null)}
            aria-label="Dismiss selection notice"
            className="p-0.5 text-[#991B1B] hover:text-[#241712] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Unified Candidate City Selection Panel */}
      <section className="bg-white border border-[#E2D9CC] rounded-xl">
        {/* Top Selection Slots Strip (2 Required, 1 Optional) */}
        <div
          ref={slotsContainerRef}
          className="p-3.5 sm:p-4 border-b border-[#E2D9CC] bg-[#FAF7F2]/65 rounded-t-xl space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-semibold text-[#241712]">
                Candidate Shortlist
              </h2>
              <span className="font-mono tabular-nums font-semibold text-[#1E4D3B]">
                {selectedCities.length}/3
              </span>
              <span className="text-[#6A5A50]">
                · 2 required · 1 optional
              </span>
            </div>
            <span
              className={`text-xs font-medium ${
                canContinue ? 'text-[#1E4D3B]' : 'text-[#92400E]'
              }`}
            >
              {minCityNotice}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {[0, 1, 2].map((slotIndex) => {
              const isRequired = slotIndex < 2;
              const city = selectedCities[slotIndex] ?? null;

              if (!city) {
                return (
                  <div
                    key={`empty-slot-${slotIndex}`}
                    className="rounded-lg border border-dashed border-[#C9BDA9] bg-white/80 px-3 py-2.5 flex flex-col justify-center min-h-[78px]"
                  >
                    <p className="text-[11px] font-medium text-[#6A5A50]">
                      City {slotIndex + 1} · {isRequired ? 'Required' : 'Optional'}
                    </p>
                    <p className="text-xs text-[#4B382F] mt-0.5">
                      {isRequired
                        ? 'Select from AI Suggestions or City Directory'
                        : 'Add a 3rd comparison market (optional)'}
                    </p>
                  </div>
                );
              }

              const rec = cityRecords[city.id];
              const isLoading = loadingCityIds.includes(city.id);
              const err = cityErrors[city.id];
              const pop = rec?.metrics['total_population']?.value ?? null;
              const income = rec?.metrics['median_hh_income']?.value ?? null;

              return (
                <div
                  key={city.id}
                  className="rounded-lg border border-[#1E4D3B]/45 bg-white px-3 py-2.5 flex flex-col justify-between gap-2 min-h-[78px]"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#1E4D3B]">
                        City {slotIndex + 1} · {isRequired ? 'Required' : 'Optional'}
                      </p>
                      <p className="text-sm font-semibold text-[#241712] truncate">
                        {city.cityName}, {city.stateAbbr}
                      </p>
                      <p className="text-[11px] text-[#6A5A50] truncate">
                        {city.counties.map((c) => c.countyName).join(' + ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveWithClear(city.id)}
                      aria-label={`Remove ${city.cityName}`}
                      title={`Remove ${city.cityName}`}
                      className="p-1 rounded-md text-[#6A5A50] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="pt-1.5 border-t border-[#E2D9CC]/80 text-[11px]">
                    {isLoading ? (
                      <div className="flex items-center gap-1.5 text-[#1E4D3B]">
                        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        <span className="truncate">Loading Census data...</span>
                      </div>
                    ) : err ? (
                      <div className="flex items-center justify-between gap-2 text-[#991B1B]">
                        <span className="truncate" title={err}>
                          Census fetch error
                        </span>
                        {censusValidated && (
                          <button
                            type="button"
                            onClick={() => onRetryCityFetch(city)}
                            className="underline font-medium shrink-0 cursor-pointer"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    ) : rec ? (
                      <p className="font-mono tabular-nums text-[#241712] truncate">
                        Pop {formatNumber(pop)} · Inc{' '}
                        {income !== null ? `$${formatNumber(income)}` : 'Unavailable'}
                      </p>
                    ) : (
                      <span className="text-[#6A5A50] truncate block">
                        {censusValidated ? 'Preparing Census fetch...' : 'Needs Step 1 API key'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Non-Obstructive Sticky Shortlist Summary & Unified Tab Bar */}
        <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-xs border-b border-[#E2D9CC] px-3.5 sm:px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Tabs: City Directory & AI Suggestions */}
            <div
              role="tablist"
              aria-label="City discovery modes"
              className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-lg border border-[#E2D9CC]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'directory'}
                onClick={handleDirectoryTabClick}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'directory'
                    ? 'bg-white text-[#241712] shadow-xs'
                    : 'text-[#6A5A50] hover:text-[#241712]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-[#1E4D3B] shrink-0" />
                <span>City Directory ({filteredCatalog.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ai'}
                onClick={handleAiTabClick}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'ai'
                    ? 'bg-white text-[#241712] shadow-xs'
                    : 'text-[#6A5A50] hover:text-[#241712]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1E4D3B] shrink-0" />
                <span>
                  AI Suggestions{aiSuggestions.length > 0 ? ` (${aiSuggestions.length})` : ''}
                </span>
              </button>
            </div>

            {/* Sticky Selected Count & Expandable Summary Toggle (shown only once shortlist scrolls past) */}
            {(isSlotsScrolledPast || stickyDrawerOpen) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#4B382F]">Selected:</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      canContinue ? 'text-[#1E4D3B]' : 'text-[#241712]'
                    }`}
                  >
                    {selectedCities.length}/3
                  </span>
                </div>

                <button
                  type="button"
                  aria-expanded={stickyDrawerOpen}
                  onClick={() => setStickyDrawerOpen((s) => !s)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#E2D9CC] bg-[#FAF7F2] text-[#241712] hover:bg-[#F2EDE4] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <span>{stickyDrawerOpen ? 'Hide Selected' : 'View Selected'}</span>
                  {stickyDrawerOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Expandable Selected Cities Drawer inside Sticky Summary */}
          {stickyDrawerOpen && (
            <div className="mt-2.5 pt-2.5 border-t border-[#E2D9CC] max-h-52 overflow-y-auto space-y-1.5">
              {selectedCities.length === 0 ? (
                <p className="text-xs text-[#6A5A50] py-1">
                  No candidate cities selected yet. Add at least 2 cities from either tab below.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {selectedCities.map((city, idx) => (
                    <div
                      key={`sticky-${city.id}`}
                      className="px-2.5 py-1.5 rounded-md border border-[#1E4D3B]/35 bg-[#FAF7F2] flex items-center justify-between gap-2 min-w-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#241712] truncate">
                          {city.cityName}, {city.stateAbbr}
                        </p>
                        <p className="text-[11px] text-[#6A5A50] truncate">
                          City {idx + 1} · {idx < 2 ? 'Required' : 'Optional'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveWithClear(city.id)}
                        aria-label={`Remove ${city.cityName}`}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-[#E2D9CC] bg-white text-[#991B1B] hover:bg-[#FEF2F2] shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tab Body */}
        <div className="p-3.5 sm:p-4">
          {activeTab === 'ai' ? (
            <div role="tabpanel" aria-label="AI Suggestions" className="space-y-3.5">
              {/* Tab Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-[#4B382F] leading-relaxed">
                  Preliminary AI suggestions for{' '}
                  <span className="font-semibold text-[#241712]">{strategy.name}</span>. These exploratory ideas are distinct from final data-driven scoring in Step 6.
                </p>

                {loadingAiSuggestions ? (
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E4D3B] whitespace-nowrap">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Suggesting...
                    </span>
                    <button
                      type="button"
                      onClick={onCancelAiSuggestions}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#B91C1C]/35 bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onFetchAiSuggestions}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    {aiSuggestions.length > 0 ? 'Refresh Ideas' : 'Suggest with AI'}
                  </button>
                )}
              </div>

              {aiSuggestionError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B]"
                >
                  {aiSuggestionError}
                </div>
              )}

              {aiSuggestionNotice && !aiSuggestionError && (
                <div
                  role="status"
                  className="p-3 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] text-xs text-[#4B382F]"
                >
                  {aiSuggestionNotice}
                </div>
              )}

              {loadingAiSuggestions ? (
                <div className="py-8 px-4 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2]/60 flex flex-col items-center justify-center gap-2 text-center text-xs text-[#6A5A50]">
                  <div className="flex items-center gap-2 text-[#241712] font-medium">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1E4D3B]" />
                    <span>Evaluating WA, OR, and ID markets against {strategy.name}...</span>
                  </div>
                  <p className="text-[11px] text-[#6A5A50]">
                    You can switch to the City Directory tab to continue selecting cities manually while ideas load.
                  </p>
                </div>
              ) : aiSuggestions.length === 0 ? (
                <div className="p-5 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] text-xs text-[#4B382F] space-y-2">
                  <p>
                    Click <span className="font-semibold">Suggest with AI</span> to generate up to 5 verified Pacific Northwest candidate cities aligned with{' '}
                    <span className="font-semibold">{strategy.name}</span>.
                  </p>
                  <p className="text-[#6A5A50]">
                    Every AI suggestion is validated against our canonical WA, OR, and ID Census Place directory before display.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E2D9CC] border border-[#E2D9CC] rounded-lg">
                  {aiSuggestions.map((sug) => {
                    const isAdded = selectedIdSet.has(sug.cityId);
                    const isExpanded = expandedSuggestionIds.includes(sug.cityId);
                    const addDisabled = !isAdded && selectedCities.length >= 3;

                    return (
                      <div
                        key={sug.cityId}
                        className={`p-3 sm:px-4 transition-colors first:rounded-t-lg last:rounded-b-lg ${
                          isAdded ? 'bg-[#EDF4F0]/40' : 'bg-white hover:bg-[#FAF7F2]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <p className="text-sm font-semibold text-[#241712] truncate">
                                {sug.cityName}, {sug.stateAbbr}
                              </p>
                              {isAdded && (
                                <span className="text-[11px] font-medium text-[#1E4D3B] inline-flex items-center gap-0.5">
                                  <Check className="w-3 h-3" />
                                  Selected
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#6A5A50] mt-0.5">
                              <span className="truncate">
                                {sug.countyNames.join(' + ')}
                                {sug.isMultiCounty ? ' · Multi-County' : ''}
                              </span>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => toggleSuggestionDetails(sug.cityId)}
                                className="inline-flex items-center gap-0.5 font-medium text-[#1E4D3B] hover:text-[#163A2C] cursor-pointer"
                              >
                                {isExpanded ? (
                                  <>
                                    Hide Rationale &amp; Risk
                                    <ChevronUp className="w-3 h-3" />
                                  </>
                                ) : (
                                  <>
                                    Rationale &amp; Risk
                                    <ChevronDown className="w-3 h-3" />
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {isAdded ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveWithClear(sug.cityId)}
                              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#1E4D3B]/40 bg-[#EDF4F0] text-[#1E4D3B] hover:bg-[#FEF2F2] hover:text-[#991B1B] hover:border-[#B91C1C]/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddBySuggestion(sug)}
                              disabled={addDisabled}
                              title={
                                addDisabled
                                  ? 'Maximum of 3 candidate cities selected'
                                  : undefined
                              }
                              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#E2D9CC] text-[#1E4D3B] hover:bg-[#EDF4F0] hover:border-[#1E4D3B] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          )}
                        </div>

                        {isExpanded && (
                          <div className="mt-2.5 p-3 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] text-xs space-y-1.5">
                            <p className="text-[#241712] leading-relaxed">
                              <span className="font-semibold">Preliminary Strategic Rationale:</span>{' '}
                              {sug.rationale}
                            </p>
                            <p className="text-[#4B382F] leading-relaxed">
                              <span className="font-semibold text-[#92400E]">Risk &amp; Proxy Disclosure:</span>{' '}
                              {sug.caution}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="px-3 py-2 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] text-[11px] text-[#4B382F] flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-[#1E4D3B] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  AI Suggestions are preliminary market ideas only. Final market rankings in Step 6 are calculated deterministically from live U.S. Census data and your configured weights.
                </span>
              </div>
            </div>
          ) : (
            <div role="tabpanel" aria-label="City Directory" className="space-y-3">
              {/* Search & State Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#6A5A50] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search city, state, or county (e.g., Bend, Portland, Coeur d'Alene)..."
                    className="w-full pl-9 pr-8 py-1.5 text-xs sm:text-sm bg-[#FAF7F2] border border-[#E2D9CC] rounded-lg text-[#241712] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]/30 focus:border-[#1E4D3B]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search query"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6A5A50] hover:text-[#241712] p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <span className="text-[11px] font-mono tabular-nums text-[#6A5A50]">
                    {filteredCatalog.length} verified
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-lg border border-[#E2D9CC]">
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
              </div>

              {/* Verified City Directory List */}
              <div className="divide-y divide-[#E2D9CC] border border-[#E2D9CC] rounded-lg">
                {filteredCatalog.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#6A5A50]">
                    No supported WA, OR, or ID cities match &ldquo;{searchQuery}&rdquo;. Unsupported out-of-footprint states are excluded by design.
                  </div>
                ) : (
                  filteredCatalog.map((city) => {
                    const isAdded = selectedIdSet.has(city.id);
                    const addDisabled = !isAdded && selectedCities.length >= 3;
                    return (
                      <div
                        key={city.id}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors first:rounded-t-lg last:rounded-b-lg ${
                          isAdded ? 'bg-[#EDF4F0]/40' : 'bg-white hover:bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <p className="text-sm font-medium text-[#241712] truncate">
                              {city.cityName}, {city.stateAbbr}
                            </p>
                            {city.isMultiCounty && (
                              <span className="text-[11px] font-mono text-[#1E4D3B]">
                                · Multi-County
                              </span>
                            )}
                            {isAdded && (
                              <span className="text-[11px] font-medium text-[#1E4D3B] inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" />
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6A5A50] truncate">
                            {city.counties.map((c) => c.countyName).join(' + ')}
                            {city.marketNote ? ` · ${city.marketNote}` : ''}
                          </p>
                        </div>

                        {isAdded ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveWithClear(city.id)}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#1E4D3B]/40 bg-[#EDF4F0] text-[#1E4D3B] hover:bg-[#FEF2F2] hover:text-[#991B1B] hover:border-[#B91C1C]/35 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleTryAdd(city)}
                            disabled={addDisabled}
                            title={
                              addDisabled
                                ? 'Maximum of 3 candidate cities selected'
                                : undefined
                            }
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-[#E2D9CC] text-[#241712] hover:border-[#1E4D3B] hover:text-[#1E4D3B] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
