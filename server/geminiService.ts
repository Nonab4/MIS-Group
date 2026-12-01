import {
  GoogleGenAI,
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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment. Configure it in Settings > Secrets.'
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

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err ?? 'Gemini API request failed.');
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
      message = parsed.error.message || raw;
    }
  } catch {
    // raw message is plain text
  }

  if (code === 401 || code === 403 || status === 'PERMISSION_DENIED' || raw.includes('API_KEY_INVALID')) {
    return new Error(
      'Gemini API key was rejected (403/400). Check GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (code === 429 || status === 'RESOURCE_EXHAUSTED') {
    return new Error(
      'Gemini API quota limit reached (429). Please wait a moment and try again.'
    );
  }
  if (code === 503 || status === 'UNAVAILABLE') {
    return new Error(
      'Gemini model is temporarily busy (503 high demand). Please try again in a few seconds.'
    );
  }
  if (code === 404 || status === 'NOT_FOUND') {
    return new Error(`Gemini model endpoint unavailable (404): ${message}`);
  }
  return new Error(message || 'Gemini API request failed.');
}

function isTransientGeminiError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err ?? '');
  return (
    text.includes('"code":503') ||
    text.includes('"code":429') ||
    text.includes('"code":500') ||
    text.includes('"code":502') ||
    text.includes('"code":504') ||
    text.includes('UNAVAILABLE') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('high demand') ||
    text.includes('ECONNRESET') ||
    text.includes('ETIMEDOUT')
  );
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  request: Omit<GenerateContentParameters, 'model'>
): Promise<GenerateContentResponse> {
  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastError: unknown;

  for (const model of modelsToTry) {
    const maxAttempts = model === 'gemini-4-hydrogen' ? 2 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          ...request,
        });
      } catch (err) {
        lastError = err;
        if (!isTransientGeminiError(err)) {
          throw formatGeminiError(err);
        }
        const delayMs = 600 * attempt;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw formatGeminiError(lastError);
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
}): Promise<AISuggestionItem[]> {
  const ai = getGeminiClient();
  const { strategy, catalog, existingSelectedIds, internalSummary } = params;

  const availableCities = catalog
    .filter((c) => !existingSelectedIds.includes(c.id))
    .map((c) => `${c.cityName}, ${c.stateAbbr}`)
    .slice(0, 65);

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

  const response = await generateContentWithRetry(ai, {
    contents: prompt,
    config: {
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
    throw new Error('AI did not return valid mapped cities in Washington, Oregon, or Idaho.');
  }

  return verified.slice(0, 5);
}

export async function explainCalculatedRecommendation(params: {
  strategy: StrategyDefinition;
  scoring: ScoringResult;
  internalData: InternalWorkbookData | null;
}): Promise<AIExplanationPayload> {
  const { strategy, scoring, internalData } = params;
  if (scoring.status !== 'ready' || scoring.rankedCities.length < 2) {
    throw new Error('Cannot generate an AI briefing while final ranking is blocked.');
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
      internalMarketAnalog: rc.internalBenchmark.analogSummary || 'Internal analog unavailable',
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
            cell.normalizedScore !== null ? `${cell.normalizedScore.toFixed(1)} out of 100` : 'N/A',
          effectiveWeight: `${cell.effectiveWeight.toFixed(1)}%`,
          weightedPointsAdded:
            cell.weightedContribution !== null ? `${cell.weightedContribution.toFixed(1)} points` : 'N/A',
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
    `\nVerified Decision Summary:\n${JSON.stringify(executiveSummaryFacts, null, 2)}`,
  ].join('\n');

  const response = await generateContentWithRetry(ai, {
    contents: prompt,
    config: {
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
  });

  const parsed = parseModelJson<
    Omit<AIExplanationPayload, 'generatedAt' | 'strategyId'>
  >(response.text, '{}');

  return {
    executiveSummary: sanitizeExecutiveText(parsed.executiveSummary || ''),
    winnerStrengths: (parsed.winnerStrengths || []).slice(0, 3).map(sanitizeExecutiveText),
    winnerWeaknesses: (parsed.winnerWeaknesses || []).map(sanitizeExecutiveText),
    runnerUpTradeOffs: (parsed.runnerUpTradeOffs || []).map(sanitizeExecutiveText),
    internalBenchmarkComparison: sanitizeExecutiveText(
      parsed.internalBenchmarkComparison || ''
    ),
    limitationsAndCaveats: (parsed.limitationsAndCaveats || []).map(sanitizeExecutiveText),
    generatedAt: new Date().toISOString(),
    strategyId: strategy.id,
  };
}
