export type StrategyId =
  | 'third_wave_flagship'
  | 'commuter_drive_thru'
  | 'white_space_fortress';

export type Polarity = 'higher' | 'lower' | 'target_band';

export type GeoLevel =
  | 'place'
  | 'county'
  | 'multi_county_combined'
  | 'internal_external_benchmark';

export type StateAbbr = 'WA' | 'OR' | 'ID';

export interface CountyRef {
  countyFips: string;
  countyName: string;
}

export interface CandidateCity {
  id: string; // `${stateFips}-${placeFips}`
  cityName: string;
  officialCensusName: string;
  stateAbbr: StateAbbr;
  stateFips: '53' | '41' | '16';
  placeFips: string;
  counties: CountyRef[];
  isMultiCounty: boolean;
  marketNote?: string;
}

export interface CountyMetricBreakdown {
  countyFips: string;
  countyName: string;
  cbpEstab: number | null;
  cbpEmp: number | null;
  cbpPayann: number | null;
  countyPop2024: number | null;
  qwiEarnS: number | null;
  qwiEmp: number | null;
  qwiHirA: number | null;
  qwiPeriod: string | null;
  pepSeries: Array<{ year: number; pop: number | null }>;
}

export interface MetricDatum {
  value: number | null;
  moe: number | null; // 90% Margin of Error when available (ACS)
  unavailableReason: string | null;
  reportingPeriod: string;
  dataset: string;
  geoLevel: GeoLevel;
  sourceVariables: string[];
  countyBreakdown?: CountyMetricBreakdown[];
}

export interface NonOverlappingGrowthCheck {
  periodPrev: string; // '2015–2019 ACS 5-Year'
  periodCurr: string; // '2020–2024 ACS 5-Year'
  prevPop: number | null;
  prevMoe: number | null;
  currPop: number | null;
  currMoe: number | null;
  pctChange: number | null;
  moeOfDiffCount: number | null;
  isStatisticallySignificant: boolean | null;
  note: string;
}

export interface CityCensusRecord {
  city: CandidateCity;
  metrics: Record<string, MetricDatum>;
  nonOverlappingGrowth: NonOverlappingGrowthCheck;
  pepCountySeries: Array<{ year: number; pop: number | null }>;
  fetchWarnings: string[];
  fetchedAt: string;
}

export interface CriterionDefinition {
  id: string;
  label: string;
  shortLabel: string;
  dataset: string;
  variableCode: string;
  reportingPeriod: string;
  geoLevel: GeoLevel;
  unit: string;
  defaultPolarity: Polarity;
  hasMoe: boolean;
  isProxy: boolean;
  proxyDisclosure: string | null;
  businessContext: string;
  requiresWorkbook?: boolean;
}

export interface CriterionConfig {
  criterionId: string;
  enabled: boolean;
  polarity: Polarity;
  weight: number; // 0-100
  relevanceNote: string;
}

export interface PopulationTargetBand {
  min: number;
  max: number;
}

export interface StrategyDefinition {
  id: StrategyId;
  name: string;
  tagline: string;
  thesis: string;
  internalAlignmentNote: string;
  defaultCriteria: CriterionConfig[];
  defaultPopulationBand: PopulationTargetBand;
}

export interface StoreProfileRecord {
  storeId: string;
  storeName: string;
  city: string;
  state: StateAbbr | string;
  storeFormat: string;
  squareFeet: number | null;
  openedDate: string | null;
  driveThru: boolean | null;
  rawRow: Record<string, unknown>;
}

export interface MonthlyPerformanceRecord {
  storeId: string;
  month: string; // YYYY-MM or raw label
  monthIndex: number; // sortable numeric YYYYMM or sequence
  revenue: number | null;
  cogs: number | null;
  grossProfit: number | null;
  laborCost: number | null;
  rentCost: number | null;
  otherOpex: number | null;
  operatingIncome: number | null;
  transactions: number | null;
  rawRow: Record<string, unknown>;
}

export interface StoreSummary {
  profile: StoreProfileRecord;
  monthCount: number;
  dateRangeLabel: string;
  totalRevenue: number;
  avgMonthlyRevenue: number;
  grossMarginPct: number | null;
  laborPctOfRevenue: number | null;
  rentPctOfRevenue: number | null;
  operatingMarginPct: number | null;
  avgMonthlyTransactions: number | null;
  avgTicket: number | null;
  revenuePerSqFtAnnualized: number | null;
  summerVsRestPctDelta: number | null; // Jun-Aug avg vs non-summer avg
  performanceTag: string;
  monthlySeries: MonthlyPerformanceRecord[];
}

export interface InternalWorkbookData {
  fileName: string;
  uploadedAt: string;
  sheetNames: string[];
  storeProfileColumns: string[];
  monthlyPerformanceColumns: string[];
  stores: StoreSummary[];
  portfolioTotals: {
    storeCount: number;
    observationCount: number;
    dateRangeLabel: string;
    combinedRevenue: number;
    avgStoreMonthlyRevenue: number;
    weightedGrossMarginPct: number | null;
    weightedLaborPct: number | null;
    weightedRentPct: number | null;
    weightedOperatingMarginPct: number | null;
  };
  existingStoreCensus: Record<string, CityCensusRecord>; // keyed by Store_ID
  warnings: string[];
}

export interface CriterionAuditCell {
  criterionId: string;
  label: string;
  unit: string;
  geoLevel: GeoLevel;
  polarity: Polarity;
  rawValue: number | null;
  rawDiffFromBest: number | null;
  rawSpreadAcrossCities: number | null;
  moe: number | null;
  normalizedScore: number | null; // 0-100
  configuredWeight: number;
  effectiveWeight: number;
  weightedContribution: number | null;
  isZeroSpread: boolean;
  isExcluded: boolean;
  excludeReason: string | null;
  hasOverlappingMoeWithWinner: boolean;
}

export interface RankedCityResult {
  city: CandidateCity;
  rank: number;
  isTied: boolean;
  totalScore: number; // 0-100
  cells: Record<string, CriterionAuditCell>;
  analogNotes: string[];
  costPressureFlags: string[];
  internalBenchmark: {
    rentRatioVsStores: number | null;
    laborRatioVsStores: number | null;
    incomeRatioVsStores: number | null;
    closestAnalogStore: string | null;
    analogSummary: string | null;
  };
}

export interface ScoringResult {
  status: 'ready' | 'blocked';
  recommendationStatus: 'complete' | 'provisional_external_only' | 'blocked';
  blockReason: string | null;
  internalReadiness: {
    workbookLoaded: boolean;
    storeCensusLoaded: boolean;
    storeCount: number;
    missingStoreCities: string[];
    message: string | null;
  };
  configuredWeightSum: number;
  remainingWeightSum: number;
  comparableCriterionIds: string[];
  excludedCriteria: Array<{
    criterionId: string;
    label: string;
    weight: number;
    reason: string;
  }>;
  rankedCities: RankedCityResult[];
  narrowMarginAdvisory: {
    isNarrow: boolean;
    scoreGap: number | null;
    overlappingMoeCriteriaCount: number;
    message: string | null;
  };
}

export interface AISuggestionItem {
  cityId: string;
  cityName: string;
  stateAbbr: StateAbbr;
  rationale: string;
  caution: string;
  isMultiCounty: boolean;
  countyNames: string[];
}

export interface AIExplanationPayload {
  executiveSummary: string;
  winnerStrengths: string[];
  winnerWeaknesses: string[];
  runnerUpTradeOffs: string[];
  internalBenchmarkComparison: string;
  limitationsAndCaveats: string[];
  generatedAt: string;
  strategyId: StrategyId;
}
