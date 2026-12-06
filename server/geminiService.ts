import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type {
  AIExplanationPayload,
  AISuggestionItem,
  CandidateCity,
  InternalWorkbookData,
  ScoringResult,
  StrategyDefinition,
} from '../shared/dssTypes.ts';
import { findCityByNameAndState } from '../shared/pnwCities.ts';

export type GeminiErrorCode =
  | 'CONFIG_ERROR'
  | 'AUTH_ERROR'
  | 'QUOTA_EXCEEDED'
  | 'MODEL_UNAVAILABLE'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'UPSTREAM_ERROR';

export class GeminiServiceError extends Error {
  readonly httpStatus: number;
  readonly code: GeminiErrorCode;

  constructor(message: string, httpStatus: number, code: GeminiErrorCode) {
    super(message);
    this.name = 'GeminiServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

const TOTAL_AI_TIMEOUT_MS = 45_000;

function redactSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{15,}/g, '[REDACTED_KEY]')
    .replace(/(key=)[^&\s"']+/gi, '$1[REDACTED]');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured in the server environment. Configure it in Settings > Secrets.',
      500,
      'CONFIG_ERROR'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown, timedOut = false): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }

  const raw = redactSecrets(
    err instanceof Error ? err.message : String(err ?? 'Gemini API request failed.')
  );
  const name = err instanceof Error ? err.name : '';

  if (timedOut || name === 'TimeoutError' || raw.includes('ETIMEDOUT') || raw.includes('DEADLINE_EXCEEDED')) {
    return new GeminiServiceError(
      'AI request timed out after 45 seconds. Please try again.',
      504,
      'TIMEOUT'
    );
  }

  if (name === 'AbortError' || raw.toLowerCase().includes('aborted')) {
    return new GeminiServiceError('AI request was cancelled.', 499, 'CANCELLED');
  }

  let code: number | undefined;
  let status: string | undefined;
  let message = raw;

  try {
    const parsed = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error) {
      code = parsed.error.code;
      status = parsed.error.status;
      message = redactSecrets(parsed.error.message || raw);
    }
  } catch {
    // raw message is plain text
  }

  if (
    code === 401 ||
    code === 403 ||
    status === 'PERMISSION_DENIED' ||
    status === 'UNAUTHENTICATED' ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid')
  ) {
    return new GeminiServiceError(
      'Gemini API key was rejected (401/403). Verify GEMINI_API_KEY in Settings > Secrets.',
      401,
      'AUTH_ERROR'
    );
  }
  if (code === 429 || status === 'RESOURCE_EXHAUSTED' || raw.toLowerCase().includes('quota')) {
    return new GeminiServiceError(
      'Gemini API quota limit reached (429). Please wait a moment and try again, or check billing/quota in Settings > Secrets.',
      429,
      'QUOTA_EXCEEDED'
    );
  }
  if (code === 404 || status === 'NOT_FOUND' || raw.includes('is not found for API version')) {
    return new GeminiServiceError(
      `Configured Gemini model is unavailable or unsupported (404): ${message}`,
      502,
      'MODEL_UNAVAILABLE'
    );
  }
  if (code === 503 || status === 'UNAVAILABLE' || raw.includes('high demand')) {
    return new GeminiServiceError(
      'Gemini model is temporarily busy (503 high demand). Please try again in a few seconds.',
      503,
      'UPSTREAM_ERROR'
    );
  }
  return new GeminiServiceError(message || 'Gemini API request failed.', 502, 'UPSTREAM_ERROR');
}

function isTransientGeminiError(err: unknown): boolean {
  if (err instanceof GeminiServiceError) {
    return (
      err.code === 'QUOTA_EXCEEDED' ||
      err.code === 'MODEL_UNAVAILABLE' ||
      (err.code === 'UPSTREAM_ERROR' && err.httpStatus >= 500)
    );
  }
  const text = err instanceof Error ? err.message : String(err ?? '');
  return (
    text.includes('"code":503') ||
    text.includes('"code":429') ||
    text.includes('"code":404') ||
    text.includes('"code":500') ||
    text.includes('"code":502') ||
    text.includes('"code":504') ||
    text.includes('UNAVAILABLE') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('NOT_FOUND') ||
    text.includes('high demand') ||
    text.includes('ECONNRESET') ||
    text.includes('ETIMEDOUT')
  );
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GeminiServiceError('AI request was cancelled.', 499, 'CANCELLED'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new GeminiServiceError('AI request was cancelled.', 499, 'CANCELLED'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function generateContentWithRetry(params: {
  ai: GoogleGenAI;
  operation: 'suggest-cities' | 'explain-recommendation';
  modelsToTry: readonly string[];
  signal?: AbortSignal;
  totalTimeoutMs?: number;
  buildRequest: (model: string, abortSignal: AbortSignal) => Omit<GenerateContentParameters, 'model'>;
}): Promise<{ response: GenerateContentResponse; model: string; durationMs: number }> {
  const {
    ai,
    operation,
    modelsToTry,
    signal,
    totalTimeoutMs = TOTAL_AI_TIMEOUT_MS,
    buildRequest,
  } = params;

  const overallStart = Date.now();
  const deadline = overallStart + totalTimeoutMs;
  const timeoutErrorMsg =
    operation === 'suggest-cities'
      ? 'AI suggestion request timed out after 45 seconds. Please try again or select candidate cities manually from the directory.'
      : 'AI Executive Briefing request timed out after 45 seconds. Please retry—your mathematical rankings remain available below.';
  let lastError: GeminiServiceError | null = null;

  for (let modelIdx = 0; modelIdx < modelsToTry.length; modelIdx++) {
    const model = modelsToTry[modelIdx];
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (signal?.aborted) {
        throw new GeminiServiceError('AI request was cancelled.', 499, 'CANCELLED');
      }

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 250) {
        throw new GeminiServiceError(timeoutErrorMsg, 504, 'TIMEOUT');
      }

      // Reserve time for fallback if the primary model stalls on attempt 1
      const hasMoreModels = modelIdx < modelsToTry.length - 1;
      const attemptTimeoutMs =
        hasMoreModels && attempt === 1
          ? Math.min(remainingMs, 20_000)
          : remainingMs;

      const attemptController = new AbortController();
      let timedOut = false;

      const onParentAbort = () => attemptController.abort();
      signal?.addEventListener('abort', onParentAbort, { once: true });

      const attemptTimer = setTimeout(() => {
        timedOut = true;
        attemptController.abort();
      }, attemptTimeoutMs);

      const attemptStart = Date.now();
      console.log(
        `[AI:${operation}] Starting model=${model} attempt=${attempt}/${maxAttempts} timeoutMs=${attemptTimeoutMs}`
      );

      try {
        const reqParams = buildRequest(model, attemptController.signal);
        const response = await ai.models.generateContent({
          model,
          ...reqParams,
        });
        const totalDuration = Date.now() - overallStart;
        console.log(
          `[AI:${operation}] Completed model=${model} status=200 attemptDurationMs=${Date.now() - attemptStart} totalDurationMs=${totalDuration}`
        );
        return { response, model, durationMs: totalDuration };
      } catch (err) {
        const wasParentAborted = Boolean(signal?.aborted);
        const formatted = wasParentAborted
          ? new GeminiServiceError('AI request was cancelled.', 499, 'CANCELLED')
          : timedOut
          ? new GeminiServiceError(timeoutErrorMsg, 504, 'TIMEOUT')
          : formatGeminiError(err, false);

        lastError = formatted;
        console.warn(
          `[AI:${operation}] Failed model=${model} attempt=${attempt}/${maxAttempts} status=${formatted.httpStatus} code=${formatted.code} timedOut=${timedOut} attemptDurationMs=${Date.now() - attemptStart} totalDurationMs=${Date.now() - overallStart} msg=${redactSecrets(formatted.message)}`
        );

        if (wasParentAborted || formatted.code === 'CANCELLED') {
          throw formatted;
        }
        if (formatted.code === 'AUTH_ERROR' || formatted.code === 'CONFIG_ERROR') {
          throw formatted;
        }

        const timeLeftAfterFail = deadline - Date.now();
        if (timeLeftAfterFail <= 1200) {
          throw new GeminiServiceError(timeoutErrorMsg, 504, 'TIMEOUT');
        }

        // If the attempt timed out on primary model, move immediately to fallback model
        if (timedOut) {
          break;
        }

        // On 404 model unavailable, skip second attempt on the same model and try fallback
        if (formatted.code === 'MODEL_UNAVAILABLE') {
          break;
        }

        if (!isTransientGeminiError(err)) {
          throw formatted;
        }

        if (attempt < maxAttempts) {
          const delayMs = Math.min(500 * attempt, Math.max(0, timeLeftAfterFail - 1000));
          await sleepWithAbort(delayMs, signal);
        }
      } finally {
        clearTimeout(attemptTimer);
        signal?.removeEventListener('abort', onParentAbort);
      }
    }
  }

  throw lastError ?? new GeminiServiceError('Gemini API request failed.', 502, 'UPSTREAM_ERROR');
}

function parseModelJson<T>(raw: string | undefined, fallback: string): T {
  const trimmed = (raw ?? fallback).trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function roundForExecutive(criterionId: string, val: number | null): string {
  if (val === null || Number.isNaN(val)) return 'Unavailable';
  switch (criterionId) {
    case 'median_hh_income':
    case 'median_gross_rent':
    case 'qwi_foodservice_earnings':
      return `$${Math.round(val).toLocaleString('en-US')}`;
    case 'bachelors_pct':
    case 'drove_alone_pct':
    case 'non_overlapping_pop_growth':
    case 'pep_county_pop_growth':
      return `${val.toFixed(1)}%`;
    case 'mean_commute_min':
      return `${val.toFixed(1)} minutes`;
    case 'median_age':
      return `${val.toFixed(1)} years`;
    case 'coffee_bars_per_10k':
      return `${val.toFixed(1)} establishments per 10,000 county residents`;
    case 'internal_rent_ratio':
    case 'internal_labor_ratio':
      return `${val.toFixed(2)}x existing store average`;
    default:
      return Math.round(val).toLocaleString('en-US');
  }
}

function sanitizeExecutiveText(text: string): string {
  return text
    .replace(/\btotalScore\b/g, 'overall weighted score')
    .replace(/\bnormalizedScore\b/g, 'normalized criterion score')
    .replace(/\bmoe90\b/gi, '90% margin of error')
    .replace(/\bscoreGap\b/g, 'score separation')
    .replace(/\bnarrowMarginAdvisory\b/g, 'narrow margin advisory')
    .replace(/\binternal_rent_ratio\b/g, 'residential rent benchmark ratio')
    .replace(/\binternal_labor_ratio\b/g, 'foodservice labor earnings ratio')
    .replace(/\bEarnS\b/g, 'stable monthly foodservice earnings')
    .replace(/\bEmpS\b/g, 'stable employment count')
    .trim();
}

export async function suggestCandidateCities(params: {
  strategy: StrategyDefinition;
  catalog: CandidateCity[];
  existingSelectedIds: string[];
  internalSummary: InternalWorkbookData['portfolioTotals'] | null;
  signal?: AbortSignal;
}): Promise<{ suggestions: AISuggestionItem[]; model: string; durationMs: number }> {
  const ai = getGeminiClient();
  const { strategy, catalog, existingSelectedIds, internalSummary, signal } = params;

  const availableCities = catalog
    .filter((c) => !existingSelectedIds.includes(c.id))
    .map((c) => `${c.cityName}, ${c.stateAbbr}`)
    .slice(0, 65);

  if (availableCities.length === 0) {
    throw new GeminiServiceError(
      'No unselected cities remain in the WA/OR/ID catalog to suggest.',
      400,
      'UPSTREAM_ERROR'
    );
  }

  const internalContext = internalSummary
    ? `Cascadia Brews currently operates ${internalSummary.storeCount} stores across WA and OR (${internalSummary.dateRangeLabel}) with average monthly store revenue of $${Math.round(internalSummary.avgStoreMonthlyRevenue).toLocaleString('en-US')}.`
    : 'Cascadia Brews operates in Washington and Oregon and is evaluating expansion across WA, OR, and ID.';

  const prompt = [
    `You are advising Cascadia Brews on Pacific Northwest coffee chain expansion.`,
    `Selected Strategy: ${strategy.name} — ${strategy.thesis}`,
    internalContext,
    `Suggest 5 distinct candidate cities strictly from Washington (WA), Oregon (OR), or Idaho (ID) that align with the ${strategy.name} strategy.`,
    `IMPORTANT: Choose cities ONLY from this verified directory list: ${availableCities.join('; ')}.`,
    `Do NOT rank them as a final winner—these are strictly pre-analysis candidates for Census evaluation.`,
    `For each city provide a concise 1-sentence rationale tied to the strategy and a concise 1-sentence risk or caution.`,
  ].join('\n\n');

  const { response, model, durationMs } = await generateContentWithRetry({
    ai,
    operation: 'suggest-cities',
    // Prefer gemini-3.1-flash-lite (fast minimal-thinking model) with gemini-4-hydrogen (ThinkingLevel.LOW) fallback
    modelsToTry: ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
    signal,
    totalTimeoutMs: TOTAL_AI_TIMEOUT_MS,
    buildRequest: (activeModel, abortSignal) => ({
      contents: prompt,
      config: {
        abortSignal,
        ...(activeModel === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        systemInstruction:
          'You are a Pacific Northwest retail site-selection analyst. Return only valid JSON matching the schema. Only pick cities from the provided WA/OR/ID list.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              cityName: { type: Type.STRING },
              stateAbbr: { type: Type.STRING },
              rationale: { type: Type.STRING },
              caution: { type: Type.STRING },
            },
            required: ['cityName', 'stateAbbr', 'rationale', 'caution'],
          },
        },
      },
    }),
  });

  const parsed = parseModelJson<
    Array<{
      cityName: string;
      stateAbbr: string;
      rationale: string;
      caution: string;
    }>
  >(response.text, '[]');

  const verified: AISuggestionItem[] = [];
  const seenIds = new Set<string>(existingSelectedIds);

  for (const item of parsed) {
    const matched = findCityByNameAndState(item.cityName, item.stateAbbr, catalog);
    if (!matched || seenIds.has(matched.id)) continue;
    seenIds.add(matched.id);
    verified.push({
      cityId: matched.id,
      cityName: matched.cityName,
      stateAbbr: matched.stateAbbr,
      rationale: item.rationale,
      caution: item.caution,
      isMultiCounty: matched.isMultiCounty,
      countyNames: matched.counties.map((c) => c.countyName),
    });
  }

  if (verified.length === 0) {
    throw new GeminiServiceError(
      'AI did not return valid mapped cities in Washington, Oregon, or Idaho. Please try again or pick manually.',
      502,
      'UPSTREAM_ERROR'
    );
  }

  return {
    suggestions: verified.slice(0, 5),
    model,
    durationMs,
  };
}

export async function explainCalculatedRecommendation(params: {
  strategy: StrategyDefinition;
  scoring: ScoringResult;
  internalData: InternalWorkbookData | null;
  signal?: AbortSignal;
}): Promise<{ explanation: AIExplanationPayload; model: string; durationMs: number }> {
  const { strategy, scoring, internalData, signal } = params;
  if (scoring.status !== 'ready' || scoring.rankedCities.length < 2) {
    throw new GeminiServiceError(
      'Cannot generate an AI briefing while final ranking is blocked.',
      400,
      'UPSTREAM_ERROR'
    );
  }

  const ai = getGeminiClient();

  const executiveSummaryFacts = {
    strategyName: strategy.name,
    strategyObjective: strategy.thesis,
    recommendationCompleteness:
      scoring.recommendationStatus === 'complete'
        ? 'Complete (verified Census metrics integrated with internal Cascadia Brews store benchmarks)'
        : 'Provisional (external Census metrics only — internal store workbook benchmarks missing)',
    marginBetweenTopTwoCities:
      scoring.narrowMarginAdvisory.scoreGap !== null
        ? `${scoring.narrowMarginAdvisory.scoreGap.toFixed(1)} points`
        : 'Not applicable',
    closeMarginCaution: scoring.narrowMarginAdvisory.message || 'None',
    excludedVariables: scoring.excludedCriteria.map((e) => ({
      variable: e.label,
      originalWeight: `${e.weight.toFixed(0)}%`,
      reason: e.reason,
    })),
    rankedCandidates: scoring.rankedCities.map((rc) => ({
      rank: rc.isTied ? `Tied #${rc.rank}` : `#${rc.rank}`,
      city: `${rc.city.cityName}, ${rc.city.stateAbbr}`,
      countyFootprint: rc.city.counties.map((c) => c.countyName).join(' and '),
      overallScoreOutOf100: `${rc.totalScore.toFixed(1)} out of 100`,
      comparableExistingStore:
        rc.internalBenchmark.analogSummary || 'Comparable existing store unavailable',
      rentVsExistingStores:
        rc.internalBenchmark.rentRatioVsStores !== null
          ? `${rc.internalBenchmark.rentRatioVsStores.toFixed(2)}x existing store-city residential rent average`
          : 'Unavailable',
      laborVsExistingStores:
        rc.internalBenchmark.laborRatioVsStores !== null
          ? `${rc.internalBenchmark.laborRatioVsStores.toFixed(2)}x existing store-county foodservice earnings average`
          : 'Unavailable',
      criteriaMetrics: Object.values(rc.cells)
        .filter((cell) => !cell.isExcluded)
        .map((cell) => ({
          criterion: cell.label,
          geographicScope:
            cell.geoLevel === 'place'
              ? 'City'
              : cell.geoLevel === 'internal_external_benchmark'
              ? 'Internal-External Benchmark'
              : 'County',
          observedValue: roundForExecutive(cell.criterionId, cell.rawValue),
          marginOfError90Pct:
            cell.moe !== null ? roundForExecutive(cell.criterionId, cell.moe) : 'Not applicable',
          relativeScoreOutOf100:
            cell.normalizedScore !== null ? `${cell.normalizedScore.toFixed(1)} out of 100` : 'Unavailable',
          effectiveWeight: `${cell.effectiveWeight.toFixed(1)}%`,
          weightedPointsAdded:
            cell.weightedContribution !== null ? `${cell.weightedContribution.toFixed(1)} points` : 'Unavailable',
          marginOfErrorOverlapsLeader: cell.hasOverlappingMoeWithWinner ? 'Yes' : 'No',
        })),
    })),
    internalStorePerformance: internalData
      ? internalData.stores.map((s) => ({
          store: `${s.profile.storeName} (${s.profile.city}, ${s.profile.state})`,
          format: s.profile.storeFormat,
          averageMonthlyRevenue: `$${Math.round(s.avgMonthlyRevenue).toLocaleString('en-US')}`,
          grossMargin: s.grossMarginPct !== null ? `${s.grossMarginPct.toFixed(1)}%` : 'Unavailable',
          laborPercentOfSales:
            s.laborPctOfRevenue !== null ? `${s.laborPctOfRevenue.toFixed(1)}%` : 'Unavailable',
          rentPercentOfSales:
            s.rentPctOfRevenue !== null ? `${s.rentPctOfRevenue.toFixed(1)}%` : 'Unavailable',
          operatingMargin:
            s.operatingMarginPct !== null ? `${s.operatingMarginPct.toFixed(1)}%` : 'Unavailable',
          summerSeasonalityDelta:
            s.summerVsRestPctDelta !== null
              ? `${s.summerVsRestPctDelta > 0 ? '+' : ''}${s.summerVsRestPctDelta.toFixed(1)}%`
              : 'Unavailable',
        }))
      : [],
  };

  const prompt = [
    `Write a concise, executive-ready briefing for Cascadia Brews leadership based strictly on the verified decision data below.`,
    `Strict Executive Style & Accuracy Rules:`,
    `1. Address the recommended #1 city and why it leads under the ${strategy.name} strategy.`,
    `2. Provide EXACTLY THREE concise primary strengths for the leading city.`,
    `3. Clearly state important weaknesses, runner-up trade-offs, and relevant internal Cascadia Brews store benchmarks.`,
    `4. NEVER use technical code or variable identifiers (never write words like totalScore, normalizedScore, moe90, scoreGap, JSON, EarnS, EmpS, DP03_0062E, or internal_rent_ratio). Use plain business English.`,
    `5. Round all numbers cleanly (e.g., scores to one decimal place, rounded dollars and percentages). NEVER invent numbers, payback periods, CapEx, or sales forecasts.`,
    `6. NEVER claim actual commercial retail lease or occupancy costs from residential rent data—explicitly state that Census gross rent is only a residential housing cost proxy.`,
    `7. Acknowledge that relative Min-Max rankings compare only the selected shortlist (not absolute market suitability) and note the 2-store, 24-month internal dataset limitation.`,
    `\nVerified Decision Summary:\n${JSON.stringify(executiveSummaryFacts)}`,
  ].join('\n');

  const { response, model, durationMs } = await generateContentWithRetry({
    ai,
    operation: 'explain-recommendation',
    // Prefer gemini-3.1-flash-lite (fast low-latency JSON response) with gemini-4-hydrogen (ThinkingLevel.LOW) fallback
    modelsToTry: ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
    signal,
    totalTimeoutMs: TOTAL_AI_TIMEOUT_MS,
    buildRequest: (activeModel, abortSignal) => ({
      contents: prompt,
      config: {
        abortSignal,
        ...(activeModel === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        systemInstruction:
          'You are a senior retail expansion advisor presenting to coffee chain executives during a 10-minute board review. Write crisp, plain-English executive prose without programming jargon, internal field names, or invented projections.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            winnerStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            winnerWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            runnerUpTradeOffs: { type: Type.ARRAY, items: { type: Type.STRING } },
            internalBenchmarkComparison: { type: Type.STRING },
            limitationsAndCaveats: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'executiveSummary',
            'winnerStrengths',
            'winnerWeaknesses',
            'runnerUpTradeOffs',
            'internalBenchmarkComparison',
            'limitationsAndCaveats',
          ],
        },
      },
    }),
  });

  const parsed = parseModelJson<
    Omit<AIExplanationPayload, 'generatedAt' | 'strategyId'>
  >(response.text, '{}');

  const executiveSummary = sanitizeExecutiveText(parsed.executiveSummary || '');
  if (!executiveSummary) {
    throw new GeminiServiceError(
      'AI returned an empty executive briefing. Please retry.',
      502,
      'UPSTREAM_ERROR'
    );
  }

  return {
    explanation: {
      executiveSummary,
      winnerStrengths: (parsed.winnerStrengths || []).slice(0, 3).map(sanitizeExecutiveText),
      winnerWeaknesses: (parsed.winnerWeaknesses || []).map(sanitizeExecutiveText),
      runnerUpTradeOffs: (parsed.runnerUpTradeOffs || []).map(sanitizeExecutiveText),
      internalBenchmarkComparison: sanitizeExecutiveText(
        parsed.internalBenchmarkComparison || ''
      ),
      limitationsAndCaveats: (parsed.limitationsAndCaveats || []).map(sanitizeExecutiveText),
      generatedAt: new Date().toISOString(),
      strategyId: strategy.id,
    },
    model,
    durationMs,
  };
}
