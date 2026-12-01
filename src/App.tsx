import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Coffee } from 'lucide-react';
import { STRATEGY_BY_ID } from '../shared/dssCatalog.ts';
import { computeDSSScoring } from '../shared/dssEngine.ts';
import type {
  AIExplanationPayload,
  AISuggestionItem,
  CandidateCity,
  CityCensusRecord,
  CriterionConfig,
  InternalWorkbookData,
  PopulationTargetBand,
  StrategyId,
} from '../shared/dssTypes.ts';
import {
  DEFAULT_PNW_CATALOG,
  findCityByNameAndState,
} from '../shared/pnwCities.ts';
import { Step1Connection } from './components/Step1Connection.tsx';
import { parseCascadiaWorkbook } from './utils/workbookParser.ts';

const Step2Strategy = lazy(() =>
  import('./components/Step2Strategy.tsx').then((m) => ({ default: m.Step2Strategy }))
);
const Step3Cities = lazy(() =>
  import('./components/Step3Cities.tsx').then((m) => ({ default: m.Step3Cities }))
);
const Step4Criteria = lazy(() =>
  import('./components/Step4Criteria.tsx').then((m) => ({ default: m.Step4Criteria }))
);
const Step5Analytics = lazy(() =>
  import('./components/Step5Analytics.tsx').then((m) => ({ default: m.Step5Analytics }))
);
const Step6Recommendation = lazy(() =>
  import('./components/Step6Recommendation.tsx').then((m) => ({ default: m.Step6Recommendation }))
);
const MethodologyModal = lazy(() =>
  import('./components/MethodologyModal.tsx').then((m) => ({ default: m.MethodologyModal }))
);

const WORKFLOW_STEPS = [
  { id: 1, navLabel: '01. Connection', title: 'API & Data Connection' },
  { id: 2, navLabel: '02. Strategy', title: 'Strategic Direction' },
  { id: 3, navLabel: '03. Cities', title: 'Candidate City Selection' },
  { id: 4, navLabel: '04. Criteria', title: 'Variables & Weights' },
  { id: 5, navLabel: '05. Analytics', title: 'Data & Comparisons' },
  { id: 6, navLabel: '06. Decision', title: 'Final Recommendation' },
] as const;

async function fetchApiJson<T>(
  url: string,
  init: RequestInit,
  fallbackError: string
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
  const rawText = await res.text();
  const contentType = res.headers.get('content-type') || '';
  const trimmed = rawText.trim();

  if (
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html')
  ) {
    throw new Error(
      `API endpoint (${url}) returned HTML instead of JSON (HTTP ${res.status}). If using a shared link, refresh the page to renew your preview session and try again.`
    );
  }

  let parsed: unknown = null;
  if (trimmed) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(
        `API endpoint (${url}) returned invalid JSON (HTTP ${res.status}): ${trimmed.slice(0, 120)}`
      );
    }
  }

  if (!res.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${fallbackError} (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export default function App() {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  // Step 1: Census API Key & Internal Workbook
  const [censusKey, setCensusKey] = useState('');
  const [censusValidated, setCensusValidated] = useState(false);
  const [censusVintageInfo, setCensusVintageInfo] = useState<{
    primary: number;
    baseline: number;
  } | null>(null);
  const [censusError, setCensusError] = useState<string | null>(null);
  const [validatingCensus, setValidatingCensus] = useState(false);

  const [internalData, setInternalData] = useState<InternalWorkbookData | null>(null);
  const [workbookError, setWorkbookError] = useState<string | null>(null);
  const [parsingWorkbook, setParsingWorkbook] = useState(false);
  const [storeCensusError, setStoreCensusError] = useState<string | null>(null);
  const [syncingStoreCensus, setSyncingStoreCensus] = useState(false);

  // Step 2: Strategic Direction
  const [strategyId, setStrategyId] = useState<StrategyId>('third_wave_flagship');
  const activeStrategy = STRATEGY_BY_ID[strategyId];

  // Step 3: Candidate Cities & Live Catalog
  const [catalog, setCatalog] = useState<CandidateCity[]>(DEFAULT_PNW_CATALOG);
  const [selectedCities, setSelectedCities] = useState<CandidateCity[]>([]);
  const [cityRecords, setCityRecords] = useState<Record<string, CityCensusRecord>>({});
  const [loadingCityIds, setLoadingCityIds] = useState<string[]>([]);
  const [cityErrors, setCityErrors] = useState<Record<string, string>>({});

  const [aiSuggestions, setAiSuggestions] = useState<AISuggestionItem[]>([]);
  const [loadingAiSuggestions, setLoadingAiSuggestions] = useState(false);
  const [aiSuggestionError, setAiSuggestionError] = useState<string | null>(null);

  // Step 4: Criteria & Weights
  const [criteria, setCriteria] = useState<CriterionConfig[]>(
    STRATEGY_BY_ID.third_wave_flagship.defaultCriteria.map((c) => ({ ...c }))
  );
  const [populationBand, setPopulationBand] = useState<PopulationTargetBand>(
    STRATEGY_BY_ID.third_wave_flagship.defaultPopulationBand
  );

  // Step 6: Grounded AI Briefing
  const [aiExplanation, setAiExplanation] = useState<AIExplanationPayload | null>(null);
  const [aiExplanationStale, setAiExplanationStale] = useState(false);
  const [loadingAiExplanation, setLoadingAiExplanation] = useState(false);
  const [aiExplanationError, setAiExplanationError] = useState<string | null>(null);

  const fetchCityRecord = useCallback(
    async (
      city: CandidateCity,
      keyOverride?: string,
      vintageOverride?: number
    ): Promise<CityCensusRecord | null> => {
      const key = (keyOverride ?? censusKey).trim();
      if (!key) return null;

      setLoadingCityIds((prev) => (prev.includes(city.id) ? prev : [...prev, city.id]));
      setCityErrors((prev) => {
        const next = { ...prev };
        delete next[city.id];
        return next;
      });

      try {
        const record = await fetchApiJson<CityCensusRecord>(
          '/api/census/city-metrics',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-census-api-key': key,
            },
            body: JSON.stringify({
              city,
              preferredPrimaryVintage: vintageOverride ?? censusVintageInfo?.primary,
            }),
          },
          `Failed to load Census data for ${city.cityName}.`
        );
        setCityRecords((prev) => ({ ...prev, [city.id]: record }));
        return record;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Census request failed.';
        setCityErrors((prev) => ({ ...prev, [city.id]: msg }));
        return null;
      } finally {
        setLoadingCityIds((prev) => prev.filter((id) => id !== city.id));
      }
    },
    [censusKey, censusVintageInfo]
  );

  const syncExistingStoreCensus = useCallback(
    async (
      wbData: InternalWorkbookData,
      activeCatalog: CandidateCity[],
      keyOverride?: string,
      vintageOverride?: number
    ) => {
      const key = (keyOverride ?? censusKey).trim();
      if (!key) return;

      setSyncingStoreCensus(true);
      setStoreCensusError(null);
      const updates: Record<string, CityCensusRecord> = {};
      const issues: string[] = [];

      await Promise.all(
        wbData.stores.map(async (st) => {
          const matchedCity = findCityByNameAndState(
            st.profile.city,
            st.profile.state,
            activeCatalog
          );
          if (!matchedCity) {
            issues.push(
              `${st.profile.storeId} (${st.profile.city}, ${st.profile.state}) was not found in the WA/OR/ID Census city crosswalk.`
            );
            return;
          }
          try {
            const payload = await fetchApiJson<CityCensusRecord>(
              '/api/census/city-metrics',
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-census-api-key': key,
                },
                body: JSON.stringify({
                  city: matchedCity,
                  preferredPrimaryVintage: vintageOverride ?? censusVintageInfo?.primary,
                }),
              },
              'Failed to load existing-store Census metrics.'
            );
            updates[st.profile.storeId] = payload;
          } catch (err) {
            issues.push(
              `${st.profile.storeId} (${matchedCity.cityName}, ${matchedCity.stateAbbr}): ${err instanceof Error ? err.message : 'Network error'}`
            );
          }
        })
      );

      if (Object.keys(updates).length > 0) {
        setInternalData((prev) =>
          prev
            ? {
                ...prev,
                existingStoreCensus: { ...prev.existingStoreCensus, ...updates },
              }
            : prev
        );
      }

      if (issues.length > 0) {
        setStoreCensusError(issues.join(' '));
      }
      setSyncingStoreCensus(false);
    },
    [censusKey, censusVintageInfo]
  );

  const handleValidateCensus = async () => {
    setCensusError(null);
    setValidatingCensus(true);
    try {
      const data = await fetchApiJson<{
        valid: boolean;
        acsPrimaryVintage?: number;
        acsBaselineVintage?: number;
        catalog?: CandidateCity[];
        error?: string | null;
      }>(
        '/api/census/validate',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-census-api-key': censusKey.trim(),
          },
        },
        'Invalid Census API key.'
      );
      if (!data.valid) {
        setCensusValidated(false);
        setCensusError(data?.error || 'Invalid Census API key.');
        return;
      }

      const nextCatalog = Array.isArray(data.catalog) ? (data.catalog as CandidateCity[]) : DEFAULT_PNW_CATALOG;
      setCatalog(nextCatalog);
      setCensusValidated(true);
      setCensusVintageInfo({
        primary: data.acsPrimaryVintage ?? 2024,
        baseline: data.acsBaselineVintage ?? 2019,
      });

      // Refresh any already-selected cities with live Place FIPS
      if (selectedCities.length > 0) {
        const refreshed = selectedCities.map(
          (sc) => findCityByNameAndState(sc.cityName, sc.stateAbbr, nextCatalog) ?? sc
        );
        setSelectedCities(refreshed);
        await Promise.all(
          refreshed.map((c) => fetchCityRecord(c, censusKey.trim(), data.acsPrimaryVintage))
        );
      }

      if (internalData) {
        await syncExistingStoreCensus(
          internalData,
          nextCatalog,
          censusKey.trim(),
          data.acsPrimaryVintage
        );
      }
    } catch (err) {
      setCensusValidated(false);
      setCensusError(err instanceof Error ? err.message : 'Unable to reach Census validation endpoint.');
    } finally {
      setValidatingCensus(false);
    }
  };

  const handleUploadWorkbook = async (file: File) => {
    setWorkbookError(null);
    setParsingWorkbook(true);
    try {
      const parsed = await parseCascadiaWorkbook(file);
      setInternalData(parsed);
      if (censusValidated) {
        await syncExistingStoreCensus(parsed, catalog);
      }
    } catch (err) {
      setWorkbookError(
        err instanceof Error ? err.message : 'Failed to parse uploaded Excel workbook.'
      );
    } finally {
      setParsingWorkbook(false);
    }
  };

  const handleSelectStrategy = (id: StrategyId, applyDefaults: boolean) => {
    setStrategyId(id);
    setAiSuggestions([]);
    setAiSuggestionError(null);
    if (applyDefaults) {
      const def = STRATEGY_BY_ID[id];
      setCriteria(def.defaultCriteria.map((c) => ({ ...c })));
      setPopulationBand({ ...def.defaultPopulationBand });
    }
    if (aiExplanation) {
      setAiExplanationStale(true);
    }
  };

  const handleAddCity = (city: CandidateCity) => {
    if (selectedCities.some((c) => c.id === city.id) || selectedCities.length >= 3) {
      return;
    }
    setSelectedCities((prev) => [...prev, city]);
    if (censusValidated && !cityRecords[city.id]) {
      void fetchCityRecord(city);
    }
    if (aiExplanation) {
      setAiExplanationStale(true);
    }
  };

  const handleRemoveCity = (cityId: string) => {
    setSelectedCities((prev) => prev.filter((c) => c.id !== cityId));
    if (aiExplanation) {
      setAiExplanationStale(true);
    }
  };

  const handleFetchAiSuggestions = async () => {
    setAiSuggestionError(null);
    setLoadingAiSuggestions(true);
    try {
      const data = await fetchApiJson<{ suggestions?: AISuggestionItem[] }>(
        '/api/ai/suggest-cities',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            strategy: activeStrategy,
            catalog,
            existingSelectedIds: selectedCities.map((c) => c.id),
            internalSummary: internalData?.portfolioTotals ?? null,
          }),
        },
        'Failed to generate AI city suggestions.'
      );
      setAiSuggestions(data.suggestions || []);
    } catch (err) {
      setAiSuggestionError(
        err instanceof Error ? err.message : 'Unable to reach AI suggestion service.'
      );
    } finally {
      setLoadingAiSuggestions(false);
    }
  };

  const selectedCityRecords = useMemo(
    () =>
      selectedCities
        .map((c) => cityRecords[c.id])
        .filter((r): r is CityCensusRecord => Boolean(r)),
    [selectedCities, cityRecords]
  );

  const scoring = useMemo(
    () =>
      computeDSSScoring({
        cityRecords: selectedCityRecords,
        criteria,
        populationBand,
        internalData,
        strategyId,
      }),
    [selectedCityRecords, criteria, populationBand, internalData, strategyId]
  );

  useEffect(() => {
    if (aiExplanation) {
      setAiExplanationStale(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [criteria, populationBand, selectedCities, strategyId, internalData]);

  const handleUpdateWeight = (criterionId: string, weight: number) => {
    setCriteria((prev) =>
      prev.map((c) => (c.criterionId === criterionId ? { ...c, weight } : c))
    );
  };

  const handleAutoBalanceWeights = () => {
    const active = criteria.filter((c) => c.enabled);
    if (active.length === 0) return;
    const sum = active.reduce((s, c) => s + c.weight, 0);
    if (sum <= 0) {
      const equal = Math.floor(100 / active.length);
      const rem = 100 - equal * active.length;
      let i = 0;
      setCriteria((prev) =>
        prev.map((c) => {
          if (!c.enabled) return c;
          const w = equal + (i === 0 ? rem : 0);
          i++;
          return { ...c, weight: w };
        })
      );
      return;
    }
    let running = 0;
    const ids = active.map((c) => c.criterionId);
    setCriteria((prev) =>
      prev.map((c) => {
        if (!c.enabled) return c;
        if (c.criterionId === ids[ids.length - 1]) {
          return { ...c, weight: Math.max(0, Math.round((100 - running) * 10) / 10) };
        }
        const scaled = Math.round(((c.weight / sum) * 100) * 10) / 10;
        running += scaled;
        return { ...c, weight: scaled };
      })
    );
  };

  const handleGenerateAiExplanation = async () => {
    if (scoring.status !== 'ready') return;
    setAiExplanationError(null);
    setLoadingAiExplanation(true);
    try {
      const compactInternalData = internalData
        ? {
            fileName: internalData.fileName,
            stores: internalData.stores.map((s) => ({
              profile: s.profile,
              avgMonthlyRevenue: s.avgMonthlyRevenue,
              grossMarginPct: s.grossMarginPct,
              laborPctOfRevenue: s.laborPctOfRevenue,
              rentPctOfRevenue: s.rentPctOfRevenue,
              operatingMarginPct: s.operatingMarginPct,
              summerVsRestPctDelta: s.summerVsRestPctDelta,
            })),
            portfolioTotals: internalData.portfolioTotals,
          }
        : null;
      const data = await fetchApiJson<{ explanation: AIExplanationPayload }>(
        '/api/ai/explain-recommendation',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            strategy: activeStrategy,
            scoring,
            internalData: compactInternalData,
          }),
        },
        'Failed to generate AI recommendation briefing.'
      );
      setAiExplanation(data.explanation);
      setAiExplanationStale(false);
    } catch (err) {
      setAiExplanationError(
        err instanceof Error ? err.message : 'Unable to generate AI briefing.'
      );
    } finally {
      setLoadingAiExplanation(false);
    }
  };

  const stepCompletion: Record<number, boolean> = {
    1: censusValidated && Boolean(internalData),
    2: Boolean(strategyId),
    3: selectedCities.length >= 2,
    4: Math.abs(scoring.configuredWeightSum - 100) < 0.05,
    5: selectedCityRecords.length >= 2 || Boolean(internalData),
    6: scoring.status === 'ready',
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#241712]">
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E2D9CC] px-6 py-3.5 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveStep(1)}
          className="text-lg font-bold tracking-tight text-[#241712] whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
        >
          <Coffee className="w-5 h-5 text-[#1E4D3B]" />
          Cascadia Brews
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-[#6A5A50]">
          {WORKFLOW_STEPS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setActiveStep(st.id)}
              className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
                activeStep === st.id
                  ? 'border-[#1E4D3B] text-[#241712] font-semibold'
                  : 'border-transparent hover:text-[#241712]'
              }`}
            >
              {st.navLabel}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#241712] text-white hover:bg-[#3A271F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Methodology
          </button>
        </div>
      </header>

      {/* Main Workspace Canvas: 256px Sidebar + Viewport */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto">
        <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2D9CC] bg-[#FAF7F2] p-5 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#6A5A50] px-2">
              Decision Workflow
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
              {WORKFLOW_STEPS.map((st) => {
                const active = activeStep === st.id;
                const done = stepCompletion[st.id];
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveStep(st.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#1E4D3B] text-white font-medium'
                        : 'text-[#4B382F] hover:bg-[#F2EDE4]'
                    }`}
                  >
                    <span className="truncate">
                      {String(st.id).padStart(2, '0')}. {st.title}
                    </span>
                    {done && (
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-white' : 'text-[#1E4D3B]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2D9CC] px-2 space-y-2.5 text-xs">
            <p className="font-semibold text-[#241712]">Workspace Summary</p>
            <div className="space-y-1.5 text-[#4B382F]">
              <p>
                Strategy · <span className="font-medium text-[#241712]">{activeStrategy.name}</span>
              </p>
              <p className="font-mono tabular-nums">
                Cities · {selectedCities.length}/3 selected
              </p>
              <p className="font-mono tabular-nums">
                Weights · {scoring.configuredWeightSum.toFixed(0)}% / 100%
              </p>
              <p>
                Census API · {censusValidated ? 'Verified' : 'Not validated'}
              </p>
              <p>
                Workbook · {internalData ? `${internalData.stores.length} stores` : 'Pending upload'}
              </p>
            </div>
          </div>
        </aside>

        <main className="flex-1 p-6 md:p-8 lg:p-10 min-w-0">
          {activeStep === 1 && (
            <Step1Connection
              censusKey={censusKey}
              onChangeCensusKey={(val) => {
                setCensusKey(val);
                if (censusValidated) setCensusValidated(false);
              }}
              censusValidated={censusValidated}
              censusVintageInfo={censusVintageInfo}
              censusError={censusError}
              validatingCensus={validatingCensus}
              onValidateCensus={handleValidateCensus}
              internalData={internalData}
              workbookError={workbookError}
              parsingWorkbook={parsingWorkbook}
              storeCensusError={storeCensusError}
              syncingStoreCensus={syncingStoreCensus}
              onRetryStoreCensus={() => {
                if (internalData && censusValidated) {
                  void syncExistingStoreCensus(internalData, catalog);
                }
              }}
              onUploadWorkbook={handleUploadWorkbook}
              onNextStep={() => setActiveStep(2)}
            />
          )}

          <Suspense
            fallback={
              <div className="p-8 rounded-xl border border-[#E2D9CC] bg-white text-xs text-[#6A5A50]">
                Loading workspace view...
              </div>
            }
          >
            {activeStep === 2 && (
              <Step2Strategy
                selectedStrategyId={strategyId}
                onSelectStrategy={handleSelectStrategy}
                onNextStep={() => setActiveStep(3)}
              />
            )}

            {activeStep === 3 && (
              <Step3Cities
                strategy={activeStrategy}
                censusValidated={censusValidated}
                catalog={catalog}
                selectedCities={selectedCities}
                cityRecords={cityRecords}
                loadingCityIds={loadingCityIds}
                cityErrors={cityErrors}
                aiSuggestions={aiSuggestions}
                loadingAiSuggestions={loadingAiSuggestions}
                aiSuggestionError={aiSuggestionError}
                onFetchAiSuggestions={handleFetchAiSuggestions}
                onAddCity={handleAddCity}
                onRemoveCity={handleRemoveCity}
                onRetryCityFetch={(c) => void fetchCityRecord(c)}
                onGoToConnection={() => setActiveStep(1)}
                onNextStep={() => setActiveStep(4)}
              />
            )}

            {activeStep === 4 && (
              <Step4Criteria
                strategy={activeStrategy}
                criteria={criteria}
                populationBand={populationBand}
                internalData={internalData}
                onChangeCriteria={setCriteria}
                onChangePopulationBand={setPopulationBand}
                onResetDefaults={() => {
                  setCriteria(activeStrategy.defaultCriteria.map((c) => ({ ...c })));
                  setPopulationBand({ ...activeStrategy.defaultPopulationBand });
                }}
                onOpenMethodology={() => setMethodologyOpen(true)}
                onNextStep={() => setActiveStep(5)}
              />
            )}

            {activeStep === 5 && (
              <Step5Analytics
                internalData={internalData}
                cityRecords={selectedCityRecords}
                criteria={criteria}
                scoring={scoring}
                censusValidated={censusValidated}
                storeCensusError={storeCensusError}
                syncingStoreCensus={syncingStoreCensus}
                onRetryStoreCensus={() => {
                  if (internalData && censusValidated) {
                    void syncExistingStoreCensus(internalData, catalog);
                  }
                }}
                onGoToStep1={() => setActiveStep(1)}
                onNextStep={() => setActiveStep(6)}
              />
            )}

            {activeStep === 6 && (
              <Step6Recommendation
                strategy={activeStrategy}
                criteria={criteria}
                scoring={scoring}
                aiExplanation={aiExplanation}
                aiExplanationStale={aiExplanationStale}
                loadingAiExplanation={loadingAiExplanation}
                aiExplanationError={aiExplanationError}
                onUpdateWeight={handleUpdateWeight}
                onAutoBalanceWeights={handleAutoBalanceWeights}
                onGenerateAiExplanation={handleGenerateAiExplanation}
                onGoToStep={setActiveStep}
              />
            )}
          </Suspense>
        </main>
      </div>

      {methodologyOpen && (
        <Suspense fallback={null}>
          <MethodologyModal
            open={methodologyOpen}
            onClose={() => setMethodologyOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
