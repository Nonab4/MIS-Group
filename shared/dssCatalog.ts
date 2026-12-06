import type {
  CriterionDefinition,
  StrategyDefinition,
  StrategyId,
} from './dssTypes.ts';

export const CRITERIA_CATALOG: CriterionDefinition[] = [
  {
    id: 'median_hh_income',
    label: 'Median Household Income',
    shortLabel: 'Household Income',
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
    label: 'College-Educated Residents',
    shortLabel: 'College Education',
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
    label: 'Target Population Range Fit',
    shortLabel: 'Target Population Fit',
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
    label: '5-Year City Population Growth',
    shortLabel: '5-Year City Growth',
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
    label: 'Solo Car Commuter Share',
    shortLabel: 'Solo Commuters',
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
    label: 'Working Commuter Pool',
    shortLabel: 'Commuter Pool',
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
    label: 'Average Commute Time',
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
    label: 'Residential Rent Cost Proxy',
    shortLabel: 'Rent Cost Proxy',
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
    label: 'Median Resident Age',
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
    label: 'Coffee & Snack Bar Density',
    shortLabel: 'Coffee Shop Density',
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
    label: 'Foodservice Earnings',
    shortLabel: 'Foodservice Earnings',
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
    label: 'Regional County Growth',
    shortLabel: 'County Growth',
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
    label: 'Rent Index vs. Existing Stores',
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
    label: 'Wage Index vs. Existing Stores',
    shortLabel: 'Wages vs. Stores',
    dataset: 'Internal Workbook + QWI EarnS',
    variableCode: 'County EarnS / Mean Store-County EarnS',
    reportingPeriod: 'Latest QWI vs Store Counties',
    geoLevel: 'internal_external_benchmark',
    unit: 'ratio (1.00 = store avg)',
    defaultPolarity: 'lower',
    hasMoe: false,
    isProxy: true,
    proxyDisclosure:
      'BENCHMARK PROXY: Compares candidate county Foodservice Earnings (QWI NAICS 7225) against Cascadia Brews existing store counties (N=2 stores).',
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
    tagline: 'Premium café experiences in affluent, educated urban and suburban markets.',
    thesis:
      'Prioritizes markets with strong purchasing power, favorable target demographics, and growth potential to support premium coffee offerings and higher profit margins.',
    internalAlignmentNote:
      'Compare available historical transaction values, profit margins, and occupancy costs to assess the financial considerations of premium café expansion.',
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
    tagline: 'High-volume drive-thru operations along commuter corridors with disciplined operating costs.',
    thesis:
      'Prioritizes markets with high solo-driving commuter concentration and moderated rent and wage proxies to support repeat morning throughput and protect store margins.',
    internalAlignmentNote:
      'Compare available historical revenue, transaction counts, labor expense ratios, and occupancy costs to evaluate how high-volume formats manage margin pressure.',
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
    tagline: 'Underserved mid-sized regional markets with lower coffee-shop density and controlled fixed costs.',
    thesis:
      'Prioritizes mid-sized Pacific Northwest hubs within an adjustable population range where lower county coffee-shop saturation, affordable rent proxies, and steady growth support early market positioning.',
    internalAlignmentNote:
      'Compare available historical occupancy costs, labor ratios, operating margins, and seasonal revenue trends to assess breakeven resilience in regional markets.',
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
          'Rewards cities within the adjustable mid-sized target population range (default 25k–150k).',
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
