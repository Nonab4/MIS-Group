import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Coffee, Lock } from 'lucide-react';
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
import {
  adjustCriterionWeight,
  rebalanceUnlockedTo100,
} from './utils/weightBalancer.ts';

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
  { id: 5, navLabel: '05. Analysis', title: 'Market Analysis' },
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

function buildSuggestionCacheKey(
  strategyId: StrategyId,
  catalog: CandidateCity[],
  selectedCities: CandidateCity[],
  internalData: InternalWorkbookData | null
): string {
  const selectedKey = selectedCities
    .map((c) => c.id)
    .sort()
    .join(',');
  const internalKey = internalData
    ? `${internalData.portfolioTotals.storeCount}:${Math.round(
        internalData.portfolioTotals.avgStoreMonthlyRevenue
      )}`
    : 'none';
  return `${strategyId}|${catalog.length}|${selectedKey}|${internalKey}`;
}

export default function App() {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  // Step 1: Census API Key & Internal Workbook (session memory only; never persisted)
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
  const [aiSuggestionNotice, setAiSuggestionNotice] = useState<string | null>(null);

  const aiSuggestAbortRef = useRef<{
    controller: AbortController;
    reason: 'user' | 'timeout' | null;
  } | null>(null);
  const aiSuggestionCacheRef = useRef<Record<string, AISuggestionItem[]>>({});

  // Step 4: Criteria & Weights
  const [criteria, setCriteria] = useState<CriterionConfig[]>(
    STRATEGY_BY_ID.third_wave_flagship.defaultCriteria.map((c) => ({ ...c }))
  );
  const [populationBand, setPopulationBand] = useState<PopulationTargetBand>(
    STRATEGY_BY_ID.third_wave_flagship.defaultPopulationBand
  );
  const [lockedCriterionIds, setLockedCriterionIds] = useState<string[]>([]);
  const [autoBalance, setAutoBalance] = useState<boolean>(true);
  const [criteriaHistory, setCriteriaHistory] = useState<
    Array<{
      criteria: CriterionConfig[];
      populationBand: PopulationTargetBand;
      lockedIds: string[];
      autoBalance: boolean;
    }>
  >([]);

  // Step 6: Grounded AI Briefing
  const [aiExplanation, setAiExplanation] = useState<AIExplanationPayload | null>(null);
  const [aiExplanationStale, setAiExplanationStale] = useState(false);
  const [loadingAiExplanation, setLoadingAiExplanation] = useState(false);
  const [aiExplanationError, setAiExplanationError] = useState<string | null>(null);
  const [aiExplanationNotice, setAiExplanationNotice] = useState<string | null>(null);

  const aiExplainAbortRef = useRef<{
    controller: AbortController;
    reason: 'user' | 'timeout' | 'stale' | null;
  } | null>(null);
  const aiExplanationRef = useRef<AIExplanationPayload | null>(null);
  aiExplanationRef.current = aiExplanation;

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
    const trimmedKey = censusKey.trim();
    if (!trimmedKey) {
      setCensusValidated(false);
      setCensusVintageInfo(null);
      setCensusError('Please enter your U.S. Census Bureau API key to validate and continue.');
      return;
    }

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
            'x-census-api-key': trimmedKey,
          },
        },
        'Invalid Census API key.'
      );
      if (!data.valid) {
        setCensusValidated(false);
        setCensusVintageInfo(null);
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
          refreshed.map((c) => fetchCityRecord(c, trimmedKey, data.acsPrimaryVintage))
        );
      }

      if (internalData) {
        await syncExistingStoreCensus(
          internalData,
          nextCatalog,
          trimmedKey,
          data.acsPrimaryVintage
        );
      }
    } catch (err) {
      setCensusValidated(false);
      setCensusVintageInfo(null);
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
    if (aiSuggestAbortRef.current) {
      aiSuggestAbortRef.current.reason = 'user';
      aiSuggestAbortRef.current.controller.abort();
      aiSuggestAbortRef.current = null;
      setLoadingAiSuggestions(false);
    }
    setStrategyId(id);
    const cached =
      aiSuggestionCacheRef.current[
        buildSuggestionCacheKey(id, catalog, selectedCities, internalData)
      ] ?? [];
    setAiSuggestions(cached);
    setAiSuggestionError(null);
    setAiSuggestionNotice(null);
    if (applyDefaults) {
      const def = STRATEGY_BY_ID[id];
      setCriteria(def.defaultCriteria.map((c) => ({ ...c })));
      setPopulationBand({ ...def.defaultPopulationBand });
      setLockedCriterionIds([]);
      setAutoBalance(true);
      setCriteriaHistory([]);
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
  };

  const handleRemoveCity = (cityId: string) => {
    setSelectedCities((prev) => prev.filter((c) => c.id !== cityId));
    setCityErrors((prev) => {
      if (!(cityId in prev)) return prev;
      const next = { ...prev };
      delete next[cityId];
      return next;
    });
  };

  const handleCancelAiSuggestions = useCallback(() => {
    const active = aiSuggestAbortRef.current;
    if (active) {
      active.reason = 'user';
      active.controller.abort();
      aiSuggestAbortRef.current = null;
    }
    setLoadingAiSuggestions(false);
    setAiSuggestionError(null);
    setAiSuggestionNotice(
      'AI request cancelled. You can retry anytime or continue selecting cities manually.'
    );
  }, []);

  const handleFetchAiSuggestions = async () => {
    const cacheKey = buildSuggestionCacheKey(
      strategyId,
      catalog,
      selectedCities,
      internalData
    );
    const cached = aiSuggestionCacheRef.current[cacheKey];
    if (cached && cached.length > 0) {
      setAiSuggestions(cached);
      setAiSuggestionError(null);
      setAiSuggestionNotice(
        `Loaded cached suggestions for ${activeStrategy.name} matching your current selection.`
      );
      return;
    }

    if (aiSuggestAbortRef.current) {
      aiSuggestAbortRef.current.reason = 'user';
      aiSuggestAbortRef.current.controller.abort();
    }

    const controller = new AbortController();
    const tracker: { controller: AbortController; reason: 'user' | 'timeout' | null } = {
      controller,
      reason: null,
    };
    aiSuggestAbortRef.current = tracker;

    const timeoutId = window.setTimeout(() => {
      tracker.reason = 'timeout';
      controller.abort();
    }, 30_000);

    setAiSuggestionError(null);
    setAiSuggestionNotice(null);
    setLoadingAiSuggestions(true);

    try {
      const data = await fetchApiJson<{ suggestions?: AISuggestionItem[] }>(
        '/api/ai/suggest-cities',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            strategy: activeStrategy,
            catalog,
            existingSelectedIds: selectedCities.map((c) => c.id),
            internalSummary: internalData?.portfolioTotals ?? null,
          }),
        },
        'Failed to generate AI city suggestions.'
      );
      if (aiSuggestAbortRef.current !== tracker) return;
      const suggestions = data.suggestions || [];
      if (suggestions.length > 0) {
        aiSuggestionCacheRef.current[cacheKey] = suggestions;
      }
      setAiSuggestions(suggestions);
    } catch (err) {
      if (tracker.reason === 'user') {
        setAiSuggestionNotice(
          'AI request cancelled. You can retry anytime or continue selecting cities manually.'
        );
        return;
      }
      if (
        tracker.reason === 'timeout' ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        setAiSuggestionError(
          'AI suggestion request timed out after 30 seconds. Please try again or select candidate cities manually from the directory.'
        );
        return;
      }
      setAiSuggestionError(
        err instanceof Error ? err.message : 'Unable to reach AI suggestion service.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (aiSuggestAbortRef.current === tracker) {
        aiSuggestAbortRef.current = null;
        setLoadingAiSuggestions(false);
      }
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

  const briefingInputSignature = useMemo(() => {
    const cityPart = selectedCities.map((c) => c.id).join(',');
    const recordPart = selectedCityRecords
      .map((r) => `${r.city.id}:${r.fetchedAt}`)
      .join(',');
    const criteriaPart = criteria
      .filter((c) => c.enabled)
      .map((c) => `${c.criterionId}:${c.weight.toFixed(2)}:${c.polarity}`)
      .sort()
      .join('|');
    const bandPart = `${populationBand.min}-${populationBand.max}`;
    const internalPart = internalData
      ? `${internalData.fileName}:${internalData.stores.length}:${Object.keys(
          internalData.existingStoreCensus
        )
          .sort()
          .join(',')}`
      : 'none';
    return `${strategyId}::${cityPart}::${recordPart}::${criteriaPart}::${bandPart}::${internalPart}::${scoring.status}`;
  }, [
    strategyId,
    selectedCities,
    selectedCityRecords,
    criteria,
    populationBand,
    internalData,
    scoring.status,
  ]);

  const prevBriefingSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevBriefingSignatureRef.current === null) {
      prevBriefingSignatureRef.current = briefingInputSignature;
      return;
    }
    if (prevBriefingSignatureRef.current === briefingInputSignature) {
      return;
    }
    prevBriefingSignatureRef.current = briefingInputSignature;

    const hadBriefing = aiExplanationRef.current !== null;
    const hadInFlight = aiExplainAbortRef.current !== null;

    if (aiExplainAbortRef.current) {
      aiExplainAbortRef.current.reason = 'stale';
      aiExplainAbortRef.current.controller.abort();
      aiExplainAbortRef.current = null;
      setLoadingAiExplanation(false);
    }

    setAiExplanation(null);
    setAiExplanationError(null);

    if (hadBriefing || hadInFlight) {
      setAiExplanationStale(true);
      setAiExplanationNotice(
        'Inputs changed (cities, strategy, or weights). Generate a new executive briefing to match the updated rankings.'
      );
    } else {
      setAiExplanationStale(false);
      setAiExplanationNotice(null);
    }
  }, [briefingInputSignature]);

  const pushUndoSnapshot = useCallback(
    (snapshot: {
      criteria: CriterionConfig[];
      populationBand: PopulationTargetBand;
      lockedIds: string[];
      autoBalance: boolean;
    }) => {
      setCriteriaHistory((prev) => [
        ...prev.slice(-24),
        {
          criteria: snapshot.criteria.map((c) => ({ ...c })),
          populationBand: { ...snapshot.populationBand },
          lockedIds: [...snapshot.lockedIds],
          autoBalance: snapshot.autoBalance,
        },
      ]);
    },
    []
  );

  const handleUndoCriteria = () => {
    setCriteriaHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCriteria(last.criteria.map((c) => ({ ...c })));
      setPopulationBand({ ...last.populationBand });
      setLockedCriterionIds([...last.lockedIds]);
      setAutoBalance(last.autoBalance);
      return prev.slice(0, -1);
    });
  };

  const handleResetCriteriaDefaults = () => {
    pushUndoSnapshot({
      criteria,
      populationBand,
      lockedIds: lockedCriterionIds,
      autoBalance,
    });
    setCriteria(activeStrategy.defaultCriteria.map((c) => ({ ...c })));
    setPopulationBand({ ...activeStrategy.defaultPopulationBand });
    setLockedCriterionIds([]);
    setAutoBalance(true);
  };

  const handleUpdateWeight = (criterionId: string, weight: number) => {
    const res = adjustCriterionWeight({
      criteria,
      lockedIds: lockedCriterionIds,
      criterionId,
      requestedWeight: weight,
      autoBalance,
    });
    setCriteria(res.criteria);
  };

  const handleAutoBalanceWeights = () => {
    const res = rebalanceUnlockedTo100({
      criteria,
      lockedIds: lockedCriterionIds,
    });
    if (res.restricted) {
      // Fallback: unlock all and rebalance if Step 6 Fix button is pressed while all criteria locked
      const unlockedRes = rebalanceUnlockedTo100({
        criteria,
        lockedIds: [],
      });
      setLockedCriterionIds([]);
      setCriteria(unlockedRes.criteria);
      return;
    }
    setCriteria(res.criteria);
  };

  const handleCancelAiExplanation = useCallback(() => {
    const active = aiExplainAbortRef.current;
    if (active) {
      active.reason = 'user';
      active.controller.abort();
      aiExplainAbortRef.current = null;
    }
    setLoadingAiExplanation(false);
    setAiExplanationError(null);
    setAiExplanationNotice(
      'AI briefing request was cancelled manually. Mathematical rankings below remain available—you can regenerate anytime.'
    );
  }, []);

  const handleGenerateAiExplanation = async () => {
    if (scoring.status !== 'ready') return;

    if (aiExplainAbortRef.current) {
      aiExplainAbortRef.current.reason = 'stale';
      aiExplainAbortRef.current.controller.abort();
    }

    const controller = new AbortController();
    const tracker: {
      controller: AbortController;
      reason: 'user' | 'timeout' | 'stale' | null;
    } = {
      controller,
      reason: null,
    };
    aiExplainAbortRef.current = tracker;

    const timeoutId = window.setTimeout(() => {
      tracker.reason = 'timeout';
      controller.abort();
    }, 48_000);

    setAiExplanationError(null);
    setAiExplanationNotice(null);
    setAiExplanationStale(false);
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
          signal: controller.signal,
          body: JSON.stringify({
            strategy: activeStrategy,
            scoring,
            internalData: compactInternalData,
          }),
        },
        'Failed to generate AI executive briefing.'
      );
      if (aiExplainAbortRef.current !== tracker) return;
      setAiExplanation(data.explanation);
      setAiExplanationStale(false);
      setAiExplanationNotice(null);
    } catch (err) {
      if (tracker.reason === 'stale') {
        return;
      }
      if (tracker.reason === 'user') {
        setAiExplanationNotice(
          'AI briefing request was cancelled manually. Mathematical rankings below remain available—you can regenerate anytime.'
        );
        return;
      }
      if (
        tracker.reason === 'timeout' ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        setAiExplanationError(
          'AI executive briefing request timed out after 48 seconds. Your calculated rankings below remain complete—please retry.'
        );
        return;
      }
      setAiExplanationError(
        err instanceof Error ? err.message : 'Unable to generate AI executive briefing.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (aiExplainAbortRef.current === tracker) {
        aiExplainAbortRef.current = null;
        setLoadingAiExplanation(false);
      }
    }
  };

  const isWeightSumValid = Math.abs(scoring.configuredWeightSum - 100) < 0.05;

  const handleNavigateStep = useCallback(
    (step: number) => {
      if (step > 1 && !censusValidated) {
        setActiveStep(1);
        return;
      }
      if (step >= 4 && selectedCities.length < 2) {
        setActiveStep(3);
        return;
      }
      if (step >= 5 && !isWeightSumValid) {
        setActiveStep(4);
        return;
      }
      setActiveStep(step);
    },
    [censusValidated, selectedCities.length, isWeightSumValid]
  );

  useEffect(() => {
    if (activeStep > 1 && !censusValidated) {
      setActiveStep(1);
      return;
    }
    if (activeStep >= 4 && selectedCities.length < 2) {
      setActiveStep(3);
      return;
    }
    if (activeStep === 5 && !isWeightSumValid) {
      setActiveStep(4);
    }
  }, [activeStep, censusValidated, selectedCities.length, isWeightSumValid]);

  const stepCompletion: Record<number, boolean> = {
    1: censusValidated && Boolean(internalData),
    2: Boolean(strategyId),
    3: selectedCities.length >= 2,
    4: isWeightSumValid,
    5: selectedCityRecords.length >= 2 || Boolean(internalData),
    6: scoring.status === 'ready',
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#241712]">
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-[#E2D9CC] px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavigateStep(1)}
          className="text-lg font-bold tracking-tight text-[#241712] whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
        >
          <Coffee className="w-5 h-5 text-[#1E4D3B]" />
          Cascadia Brews
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-[#6A5A50]">
          {WORKFLOW_STEPS.map((st) => {
            const isCensusLocked = st.id > 1 && !censusValidated;
            const isCityMinLocked = st.id >= 4 && censusValidated && selectedCities.length < 2;
            const isWeightInvalidLocked =
              st.id >= 5 && censusValidated && selectedCities.length >= 2 && !isWeightSumValid;
            const isLocked = isCensusLocked || isCityMinLocked || isWeightInvalidLocked;
            const lockTitle = isCensusLocked
              ? 'Validate your Census API key in Step 1 to unlock'
              : isCityMinLocked
              ? 'Select at least 2 candidate cities in Step 3 to unlock'
              : isWeightInvalidLocked
              ? 'Total criteria weights must equal 100.0% in Step 4 to unlock'
              : undefined;
            return (
              <button
                key={st.id}
                type="button"
                disabled={isLocked}
                aria-disabled={isLocked}
                title={lockTitle}
                onClick={() => handleNavigateStep(st.id)}
                className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                  isLocked
                    ? 'border-transparent text-[#6A5A50]/55 cursor-not-allowed'
                    : activeStep === st.id
                    ? 'border-[#1E4D3B] text-[#241712] font-semibold cursor-pointer'
                    : 'border-transparent hover:text-[#241712] cursor-pointer'
                }`}
              >
                {isLocked && (
                  <Lock className="w-3 h-3 shrink-0 text-[#6A5A50]/70" aria-hidden="true" />
                )}
                <span>{st.navLabel}</span>
              </button>
            );
          })}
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
        <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2D9CC] bg-[#FAF7F2] p-4 sm:p-5 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#6A5A50] px-2">
              Decision Workflow
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
              {WORKFLOW_STEPS.map((st) => {
                const isCensusLocked = st.id > 1 && !censusValidated;
                const isCityMinLocked = st.id >= 4 && censusValidated && selectedCities.length < 2;
                const isWeightInvalidLocked =
                  st.id >= 5 && censusValidated && selectedCities.length >= 2 && !isWeightSumValid;
                const isLocked = isCensusLocked || isCityMinLocked || isWeightInvalidLocked;
                const lockTitle = isCensusLocked
                  ? 'Validate your Census API key in Step 1 to unlock'
                  : isCityMinLocked
                  ? 'Select at least 2 candidate cities in Step 3 to unlock'
                  : isWeightInvalidLocked
                  ? 'Total criteria weights must equal 100.0% in Step 4 to unlock'
                  : undefined;
                const active = activeStep === st.id;
                const done = stepCompletion[st.id];
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={isLocked}
                    aria-disabled={isLocked}
                    title={lockTitle}
                    onClick={() => handleNavigateStep(st.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                      isLocked
                        ? 'text-[#6A5A50]/60 cursor-not-allowed'
                        : active
                        ? 'bg-[#1E4D3B] text-white font-medium cursor-pointer'
                        : 'text-[#4B382F] hover:bg-[#F2EDE4] cursor-pointer'
                    }`}
                  >
                    <span className="truncate">
                      {String(st.id).padStart(2, '0')}. {st.title}
                    </span>
                    {isLocked ? (
                      <Lock
                        className="w-3.5 h-3.5 shrink-0 text-[#6A5A50]/65"
                        aria-label="Locked"
                      />
                    ) : done ? (
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-white' : 'text-[#1E4D3B]'
                        }`}
                      />
                    ) : null}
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
              <p className="tabular-nums">
                Cities · {selectedCities.length}/3 selected{selectedCities.length < 2 ? ' (2 min)' : ''}
              </p>
              <p className="tabular-nums">
                Weights · {scoring.configuredWeightSum.toFixed(1)}% / 100.0%
              </p>
              <p>
                Census API · {censusValidated ? 'Verified' : 'Required (Step 1)'}
              </p>
              <p>
                Workbook · {internalData ? `${internalData.stores.length} stores` : 'Pending upload'}
              </p>
            </div>
          </div>
        </aside>

        <main className="flex-1 p-4 sm:p-6 md:p-8 lg:p-10 min-w-0">
          {activeStep === 1 && (
            <Step1Connection
              censusKey={censusKey}
              onChangeCensusKey={(val) => {
                setCensusKey(val);
                setCensusValidated(false);
                setCensusVintageInfo(null);
                setCensusError(null);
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
              onNextStep={() => handleNavigateStep(2)}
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
                onNextStep={() => handleNavigateStep(3)}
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
                aiSuggestionNotice={aiSuggestionNotice}
                onFetchAiSuggestions={handleFetchAiSuggestions}
                onCancelAiSuggestions={handleCancelAiSuggestions}
                onAddCity={handleAddCity}
                onRemoveCity={handleRemoveCity}
                onRetryCityFetch={(c) => void fetchCityRecord(c)}
                onGoToConnection={() => handleNavigateStep(1)}
                onNextStep={() => handleNavigateStep(4)}
              />
            )}

            {activeStep === 4 && (
              <Step4Criteria
                strategy={activeStrategy}
                criteria={criteria}
                populationBand={populationBand}
                lockedIds={lockedCriterionIds}
                autoBalance={autoBalance}
                canUndo={criteriaHistory.length > 0}
                internalData={internalData}
                onChangeCriteria={setCriteria}
                onChangePopulationBand={setPopulationBand}
                onChangeLockedIds={setLockedCriterionIds}
                onChangeAutoBalance={setAutoBalance}
                onPushUndoSnapshot={pushUndoSnapshot}
                onUndo={handleUndoCriteria}
                onResetDefaults={handleResetCriteriaDefaults}
                onOpenMethodology={() => setMethodologyOpen(true)}
                onNextStep={() => handleNavigateStep(5)}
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
                onGoToStep1={() => handleNavigateStep(1)}
                onNextStep={() => handleNavigateStep(6)}
              />
            )}

            {activeStep === 6 && (
              <Step6Recommendation
                strategy={activeStrategy}
                criteria={criteria}
                lockedIds={lockedCriterionIds}
                scoring={scoring}
                aiExplanation={aiExplanation}
                aiExplanationStale={aiExplanationStale}
                loadingAiExplanation={loadingAiExplanation}
                aiExplanationError={aiExplanationError}
                aiExplanationNotice={aiExplanationNotice}
                onUpdateWeight={handleUpdateWeight}
                onAutoBalanceWeights={handleAutoBalanceWeights}
                onGenerateAiExplanation={handleGenerateAiExplanation}
                onCancelAiExplanation={handleCancelAiExplanation}
                onGoToStep={handleNavigateStep}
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
