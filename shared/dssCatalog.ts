import type {
  CriterionDefinition,
  StrategyDefinition,
  StrategyId,
} from './dssTypes.ts';

export const CRITERIA_CATALOG: CriterionDefinition[] = [
  {
    id: 'median_hh_income',
    label: 'Median Household Income',
    shortLabel: 'Med. HH Income',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP03_0062E / DP03_0062M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'USD / yr',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: false,
    proxyDisclosure: null,
    businessContext:
      'Captures local household purchasing power supporting specialty beverage pricing and higher average tickets.',
  },
  {
    id: 'bachelors_pct',
    label: "Bachelor's Degree or Higher (%)",
    shortLabel: "Bachelor's+ %",
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP02_0068PE / DP02_0068PM',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: '% (Pop 25+)',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: false,
    proxyDisclosure: null,
    businessContext:
      'Demographic segment closely associated with third-wave specialty coffee adoption and café dwell time.',
  },
  {
    id: 'total_population',
    label: 'Total City Population',
    shortLabel: 'City Population',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP05_0001E / DP05_0001M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'residents',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: false,
    proxyDisclosure: null,
    businessContext:
      'Measures baseline residential catchment size within city boundaries.',
  },
  {
    id: 'target_population_fit',
    label: 'Mid-Sized Population Target Fit',
    shortLabel: 'Mid-Size Fit',
    dataset: 'ACS 5-Year Data Profiles (Derived)',
    variableCode: 'DP05_0001E / DP05_0001M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'residents (band fit)',
    defaultPolarity: 'target_band',
    hasMoe: true,
    isProxy: false,
    proxyDisclosure:
      'Evaluates proximity to an adjustable mid-sized population band (default 25,000–150,000) rather than raw size alone.',
    businessContext:
      'Identifies regional markets large enough to support unit volume without saturated metro real-estate pressure.',
  },
  {
    id: 'non_overlapping_pop_growth',
    label: '5-Year City Population Growth (Non-Overlapping)',
    shortLabel: 'Pop Growth (5Y)',
    dataset: 'ACS 5-Year Data Profiles (2015–19 vs 2020–24)',
    variableCode: 'DP05_0001E (2019 vs 2024)',
    reportingPeriod: '2015–2019 vs 2020–2024',
    geoLevel: 'place',
    unit: '% change',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: false,
    proxyDisclosure:
      'Compares strictly non-overlapping ACS periods (2015–2019 vs 2020–2024) with propagated 90% MOE check; subject to 2010→2020 Census population control updates.',
    businessContext:
      'Measures multi-year customer base expansion without overlapping ACS sample distortion.',
  },
  {
    id: 'drove_alone_pct',
    label: 'Car, Truck, or Van — Drove Alone (%)',
    shortLabel: 'Drove Alone %',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP03_0019PE / DP03_0019PM',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: '% of workers 16+',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: true,
    proxyDisclosure:
      'Proxy for car-commuter orientation; measures worker mode share, NOT actual roadway traffic counts (AADT) or site visibility.',
    businessContext:
      'High solo-driving share aligns with morning drive-thru beverage habits.',
  },
  {
    id: 'commuter_workers_base',
    label: 'Working Commuter Base (Workers 16+)',
    shortLabel: 'Commuter Base',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP03_0018E / DP03_0018M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'workers',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: true,
    proxyDisclosure:
      'Proxy for daily commuter transaction pool; measures resident workers 16+, NOT corridor vehicle volume or daytime inflow.',
    businessContext:
      'Indicates aggregate daily commuter volume supporting high-throughput drive-thru operations.',
  },
  {
    id: 'mean_commute_min',
    label: 'Mean Travel Time to Work',
    shortLabel: 'Commute Time',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP03_0025E / DP03_0025M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'minutes',
    defaultPolarity: 'higher',
    hasMoe: true,
    isProxy: true,
    proxyDisclosure:
      'Proxy for routine commute duration; does not measure congestion bottlenecks or drive-thru turn-in convenience.',
    businessContext:
      'Longer routine commutes correlate with habitual morning coffee stops.',
  },
  {
    id: 'median_gross_rent',
    label: 'Median Gross Rent (Residential Proxy)',
    shortLabel: 'Res. Rent Proxy',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP04_0134E / DP04_0134M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'USD / mo',
    defaultPolarity: 'lower',
    hasMoe: true,
    isProxy: true,
    proxyDisclosure:
      'CRITICAL PROXY LIMITATION: Measures residential renter housing costs, NOT commercial retail NNN $/sq ft lease rates.',
    businessContext:
      'Used as an area real-estate cost pressure indicator where lower rent protects unit operating margins.',
  },
  {
    id: 'median_age',
    label: 'Median Population Age',
    shortLabel: 'Median Age',
    dataset: 'ACS 5-Year Data Profiles',
    variableCode: 'DP05_0018E / DP05_0018M',
    reportingPeriod: '2020–2024',
    geoLevel: 'place',
    unit: 'years',
    defaultPolarity: 'lower',
    hasMoe: true,
    isProxy: false,
    proxyDisclosure: null,
    businessContext:
      'Younger adult and working-age demographics typically show higher daily café and iced-beverage frequency.',
  },
  {
    id: 'coffee_bars_per_10k',
    label: 'Coffee & Snack Bars per 10k County Residents',
    shortLabel: 'Competitors / 10k',
    dataset: 'County Business Patterns (CBP) + County Pop',
    variableCode: 'ESTAB (NAICS 722515) / County POP',
    reportingPeriod: '2023 CBP / 2020–2024 Pop',
    geoLevel: 'multi_county_combined',
    unit: 'estab / 10k pop',
    defaultPolarity: 'lower',
    hasMoe: false,
    isProxy: true,
    proxyDisclosure:
      'COUNTY-LEVEL PROXY: Measured at County (or combined multi-county) level, NOT city-only storefronts. NAICS 722515 includes coffee shops plus tea, juice, donut, and ice cream bars.',
    businessContext:
      'Estimates regional category saturation while keeping numerator and denominator at matching county geography.',
  },
  {
    id: 'qwi_foodservice_earnings',
    label: 'Foodservice Monthly Earnings (QWI EarnS)',
    shortLabel: 'Labor EarnS (Mo)',
    dataset: 'Quarterly Workforce Indicators (LEHD)',
    variableCode: 'EarnS (NAICS 7225)',
    reportingPeriod: 'Latest Available Quarter',
    geoLevel: 'multi_county_combined',
    unit: 'USD / mo',
    defaultPolarity: 'lower',
    hasMoe: false,
    isProxy: true,
    proxyDisclosure:
      'COUNTY-LEVEL PROXY: Covers 4-digit NAICS 7225 (Restaurants & Eating Places) stable full-quarter monthly gross earnings including tips/bonuses, NOT exact hourly barista wages.',
    businessContext:
      'Signals regional restaurant labor cost pressure where labor efficiency drives store margin.',
  },
  {
    id: 'pep_county_pop_growth',
    label: 'County Population Growth (PEP)',
    shortLabel: 'County PEP Growth',
    dataset: 'Population Estimates Program (PEP)',
    variableCode: 'POP (2020 vs 2023)',
    reportingPeriod: '2020–2023',
    geoLevel: 'multi_county_combined',
    unit: '% change',
    defaultPolarity: 'higher',
    hasMoe: false,
    isProxy: true,
    proxyDisclosure:
      'COUNTY-LEVEL MACRO TREND: Reflects constituent county population trajectory, not city annexation or neighborhood-level growth.',
    businessContext:
      'Tracks broader regional population momentum across the surrounding labor and commuter shed.',
  },
  {
    id: 'internal_rent_ratio',
    label: 'Rent Cost Index vs. Existing Stores',
    shortLabel: 'Rent vs. Stores',
    dataset: 'Internal Workbook + ACS DP04_0134E',
    variableCode: 'City Rent / Mean Store-City Rent',
    reportingPeriod: '2020–2024 ACS vs Store Cities',
    geoLevel: 'internal_external_benchmark',
    unit: 'ratio (1.00 = store avg)',
    defaultPolarity: 'lower',
    hasMoe: false,
    isProxy: true,
    proxyDisclosure:
      'BENCHMARK PROXY: Compares candidate residential gross rent against Cascadia Brews existing store cities (N=2 stores). Not a commercial lease quote.',
    businessContext:
      'Links internal occupancy-cost sensitivity directly to external real-estate cost pressure.',
    requiresWorkbook: true,
  },
  {
    id: 'internal_labor_ratio',
    label: 'Labor Earnings Index vs. Existing Stores',
    shortLabel: 'Labor vs. Stores',
    dataset: 'Internal Workbook + QWI EarnS',
    variableCode: 'County EarnS / Mean Store-County EarnS',
    reportingPeriod: 'Latest QWI vs Store Counties',
    geoLevel: 'internal_external_benchmark',
    unit: 'ratio (1.00 = store avg)',
    defaultPolarity: 'lower',
    hasMoe: false,
    isProxy: true,
    proxyDisclosure:
      'BENCHMARK PROXY: Compares candidate county foodservice EarnS against Cascadia Brews existing store counties (N=2 stores).',
    businessContext:
      'Benchmarks regional wage pressure directly against existing store labor economics.',
    requiresWorkbook: true,
  },
];

export const CRITERIA_BY_ID: Record<string, CriterionDefinition> = Object.fromEntries(
  CRITERIA_CATALOG.map((c) => [c.id, c])
);

export const STRATEGIES: StrategyDefinition[] = [
  {
    id: 'third_wave_flagship',
    name: 'Third-Wave Flagship',
    tagline: 'High-margin experiential cafés in affluent, educated urban/suburban markets',
    thesis:
      'Prioritizes household income and college-educated demographics that sustain premium pour-over menus, seasonal craft beverages, and café dwell time.',
    internalAlignmentNote:
      'Benchmarks against high-ticket, margin-resilient store economics while monitoring urban occupancy and saturation pressure.',
    defaultPopulationBand: { min: 50000, max: 500000 },
    defaultCriteria: [
      {
        criterionId: 'median_hh_income',
        enabled: true,
        polarity: 'higher',
        weight: 30,
        relevanceNote:
          'Supports specialty pricing power and higher average ticket size.',
      },
      {
        criterionId: 'bachelors_pct',
        enabled: true,
        polarity: 'higher',
        weight: 25,
        relevanceNote:
          'Strongest demographic indicator of third-wave specialty coffee demand.',
      },
      {
        criterionId: 'total_population',
        enabled: true,
        polarity: 'higher',
        weight: 20,
        relevanceNote:
          'Ensures urban/suburban foot-traffic catchment scale.',
      },
      {
        criterionId: 'non_overlapping_pop_growth',
        enabled: true,
        polarity: 'higher',
        weight: 15,
        relevanceNote:
          'Confirms expanding consumer base across non-overlapping 2015–19 vs 2020–24 periods.',
      },
      {
        criterionId: 'coffee_bars_per_10k',
        enabled: true,
        polarity: 'lower',
        weight: 10,
        relevanceNote:
          'Tempers entry into heavily saturated county coffee markets.',
      },
    ],
  },
  {
    id: 'commuter_drive_thru',
    name: 'Commuter Drive-Thru Blitz',
    tagline: 'High transaction volume along car-commuting corridors with low rent & labor costs',
    thesis:
      'Targets heavily car-dependent commuter workforces where repeat morning drive-thru volume pairs with lower real-estate and labor cost pressure.',
    internalAlignmentNote:
      'Directly addresses margin compression risk observed when high revenue meets elevated occupancy and labor costs.',
    defaultPopulationBand: { min: 30000, max: 250000 },
    defaultCriteria: [
      {
        criterionId: 'drove_alone_pct',
        enabled: true,
        polarity: 'higher',
        weight: 25,
        relevanceNote:
          'Proxy for solo car-commuter habits driving morning lane throughput.',
      },
      {
        criterionId: 'commuter_workers_base',
        enabled: true,
        polarity: 'higher',
        weight: 20,
        relevanceNote:
          'Measures scale of daily resident commuter pool.',
      },
      {
        criterionId: 'median_gross_rent',
        enabled: true,
        polarity: 'lower',
        weight: 25,
        relevanceNote:
          'Area real-estate cost proxy; lower rent protects high-volume unit margins.',
      },
      {
        criterionId: 'qwi_foodservice_earnings',
        enabled: true,
        polarity: 'lower',
        weight: 20,
        relevanceNote:
          'County foodservice earnings proxy for regional staffing cost pressure.',
      },
      {
        criterionId: 'mean_commute_min',
        enabled: true,
        polarity: 'higher',
        weight: 10,
        relevanceNote:
          'Longer daily commutes encourage habitual en-route coffee stops.',
      },
    ],
  },
  {
    id: 'white_space_fortress',
    name: 'White-Space Fortress',
    tagline: 'Underserved mid-sized regional markets with low competition and low fixed costs',
    thesis:
      'Focuses on mid-sized Pacific Northwest regional centers with lower coffee-bar saturation, disciplined rent and wage baselines, and steady growth.',
    internalAlignmentNote:
      'Uses an adjustable mid-sized population target band alongside internal rent/labor benchmarks to avoid high-burn metro competition.',
    defaultPopulationBand: { min: 25000, max: 150000 },
    defaultCriteria: [
      {
        criterionId: 'coffee_bars_per_10k',
        enabled: true,
        polarity: 'lower',
        weight: 30,
        relevanceNote:
          'Primary county-level white-space metric identifying lower incumbent competition.',
      },
      {
        criterionId: 'target_population_fit',
        enabled: true,
        polarity: 'target_band',
        weight: 20,
        relevanceNote:
          'Rewards cities within the team-adjustable mid-sized target band (default 25k–150k).',
      },
      {
        criterionId: 'median_gross_rent',
        enabled: true,
        polarity: 'lower',
        weight: 20,
        relevanceNote:
          'Residential rent proxy favoring affordable regional operating footprints.',
      },
      {
        criterionId: 'qwi_foodservice_earnings',
        enabled: true,
        polarity: 'lower',
        weight: 15,
        relevanceNote:
          'Lower county foodservice earnings protect store-level breakeven resilience.',
      },
      {
        criterionId: 'non_overlapping_pop_growth',
        enabled: true,
        polarity: 'higher',
        weight: 15,
        relevanceNote:
          'Selects expanding mid-sized hubs ahead of national chain saturation.',
      },
    ],
  },
];

export const STRATEGY_BY_ID: Record<StrategyId, StrategyDefinition> = {
  third_wave_flagship: STRATEGIES[0],
  commuter_drive_thru: STRATEGIES[1],
  white_space_fortress: STRATEGIES[2],
};
