import type { CandidateCity, CountyRef, StateAbbr } from './dssTypes.ts';

export interface CrosswalkCityEntry {
  cityName: string;
  stateAbbr: StateAbbr;
  stateFips: '53' | '41' | '16';
  fallbackPlaceFips: string;
  counties: CountyRef[];
  marketNote?: string;
}

export const STATE_META: Record<StateAbbr, { stateFips: '53' | '41' | '16'; name: string }> = {
  WA: { stateFips: '53', name: 'Washington' },
  OR: { stateFips: '41', name: 'Oregon' },
  ID: { stateFips: '16', name: 'Idaho' },
};

export const FIPS_TO_STATE: Record<'53' | '41' | '16', StateAbbr> = {
  '53': 'WA',
  '41': 'OR',
  '16': 'ID',
};

// Canonical PNW City -> Single/Multi-County Crosswalk across WA, OR, ID.
// Live Place FIPS codes are refreshed directly from api.census.gov when validated,
// with official Census 2020/2024 Place FIPS stored as fallback identifiers.
export const PNW_CITY_CROSSWALK: CrosswalkCityEntry[] = [
  // WASHINGTON (53)
  { cityName: 'Seattle', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '63000', counties: [{ countyFips: '033', countyName: 'King County' }], marketNote: 'Major urban core; high coffee density and operating costs.' },
  { cityName: 'Bellevue', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '05210', counties: [{ countyFips: '033', countyName: 'King County' }], marketNote: 'Affluent Eastside tech/commercial hub.' },
  { cityName: 'Tacoma', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '70000', counties: [{ countyFips: '053', countyName: 'Pierce County' }], marketNote: 'South Sound port & commuter city.' },
  { cityName: 'Spokane', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '67000', counties: [{ countyFips: '063', countyName: 'Spokane County' }], marketNote: 'Eastern WA regional hub with lower occupancy costs.' },
  { cityName: 'Vancouver', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '74060', counties: [{ countyFips: '011', countyName: 'Clark County' }], marketNote: 'Portland metro north commuter corridor.' },
  { cityName: 'Kent', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '35415', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Everett', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '22640', counties: [{ countyFips: '061', countyName: 'Snohomish County' }] },
  { cityName: 'Renton', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '57745', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Spokane Valley', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '67167', counties: [{ countyFips: '063', countyName: 'Spokane County' }] },
  { cityName: 'Federal Way', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '23515', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Yakima', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '80010', counties: [{ countyFips: '077', countyName: 'Yakima County' }] },
  { cityName: 'Bellingham', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '05280', counties: [{ countyFips: '073', countyName: 'Whatcom County' }], marketNote: 'University & cross-border regional hub (WWU).' },
  { cityName: 'Kennewick', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '35275', counties: [{ countyFips: '005', countyName: 'Benton County' }], marketNote: 'Tri-Cities commuter & retail corridor.' },
  { cityName: 'Auburn', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '03180', counties: [{ countyFips: '033', countyName: 'King County' }, { countyFips: '053', countyName: 'Pierce County' }], marketNote: 'Spans King and Pierce Counties.' },
  { cityName: 'Pasco', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '53545', counties: [{ countyFips: '021', countyName: 'Franklin County' }] },
  { cityName: 'Marysville', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '43955', counties: [{ countyFips: '061', countyName: 'Snohomish County' }] },
  { cityName: 'Lakewood', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '38038', counties: [{ countyFips: '053', countyName: 'Pierce County' }] },
  { cityName: 'Redmond', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '57535', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Shoreline', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '63960', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Richland', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '58235', counties: [{ countyFips: '005', countyName: 'Benton County' }] },
  { cityName: 'Kirkland', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '35940', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Olympia', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '51300', counties: [{ countyFips: '067', countyName: 'Thurston County' }] },
  { cityName: 'Lacey', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '36745', counties: [{ countyFips: '067', countyName: 'Thurston County' }] },
  { cityName: 'Edmonds', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '20750', counties: [{ countyFips: '061', countyName: 'Snohomish County' }] },
  { cityName: 'Bremerton', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '07695', counties: [{ countyFips: '035', countyName: 'Kitsap County' }] },
  { cityName: 'Puyallup', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '56695', counties: [{ countyFips: '053', countyName: 'Pierce County' }] },
  { cityName: 'Lynnwood', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '40840', counties: [{ countyFips: '061', countyName: 'Snohomish County' }] },
  { cityName: 'Bothell', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '07380', counties: [{ countyFips: '033', countyName: 'King County' }, { countyFips: '061', countyName: 'Snohomish County' }], marketNote: 'Spans King and Snohomish Counties.' },
  { cityName: 'Wenatchee', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '77105', counties: [{ countyFips: '007', countyName: 'Chelan County' }], marketNote: 'Mid-sized Central WA regional center.' },
  { cityName: 'Walla Walla', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '75775', counties: [{ countyFips: '071', countyName: 'Walla Walla County' }], marketNote: 'College & wine tourism regional market.' },
  { cityName: 'Pullman', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '56625', counties: [{ countyFips: '075', countyName: 'Whitman County' }], marketNote: 'College town (WSU); academic-year demand pattern.' },
  { cityName: 'Issaquah', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '33805', counties: [{ countyFips: '033', countyName: 'King County' }] },
  { cityName: 'Bainbridge Island', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '03736', counties: [{ countyFips: '035', countyName: 'Kitsap County' }] },
  { cityName: 'Moses Lake', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '47245', counties: [{ countyFips: '025', countyName: 'Grant County' }] },
  { cityName: 'Ellensburg', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '21240', counties: [{ countyFips: '037', countyName: 'Kittitas County' }], marketNote: 'College town (CWU) on I-90 corridor.' },
  { cityName: 'Mount Vernon', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '47560', counties: [{ countyFips: '057', countyName: 'Skagit County' }] },
  { cityName: 'Longview', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '40245', counties: [{ countyFips: '015', countyName: 'Cowlitz County' }] },
  { cityName: 'Port Angeles', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '55365', counties: [{ countyFips: '009', countyName: 'Clallam County' }] },
  { cityName: 'Oak Harbor', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '50360', counties: [{ countyFips: '029', countyName: 'Island County' }] },
  { cityName: 'Anacortes', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '01990', counties: [{ countyFips: '057', countyName: 'Skagit County' }] },
  { cityName: 'Woodland', stateAbbr: 'WA', stateFips: '53', fallbackPlaceFips: '79625', counties: [{ countyFips: '015', countyName: 'Cowlitz County' }, { countyFips: '011', countyName: 'Clark County' }], marketNote: 'Spans Cowlitz and Clark Counties.' },

  // OREGON (41)
  { cityName: 'Portland', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '59000', counties: [{ countyFips: '051', countyName: 'Multnomah County' }, { countyFips: '067', countyName: 'Washington County' }, { countyFips: '005', countyName: 'Clackamas County' }], marketNote: 'Spans Multnomah, Washington, and Clackamas Counties.' },
  { cityName: 'Eugene', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '23850', counties: [{ countyFips: '039', countyName: 'Lane County' }], marketNote: 'Major university & regional market (UO).' },
  { cityName: 'Salem', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '64900', counties: [{ countyFips: '047', countyName: 'Marion County' }, { countyFips: '053', countyName: 'Polk County' }], marketNote: 'Spans Marion and Polk Counties.' },
  { cityName: 'Gresham', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '31250', counties: [{ countyFips: '051', countyName: 'Multnomah County' }] },
  { cityName: 'Hillsboro', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '34100', counties: [{ countyFips: '067', countyName: 'Washington County' }] },
  { cityName: 'Bend', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '05800', counties: [{ countyFips: '017', countyName: 'Deschutes County' }], marketNote: 'High-growth Central OR market with summer tourism peaks.' },
  { cityName: 'Beaverton', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '05350', counties: [{ countyFips: '067', countyName: 'Washington County' }] },
  { cityName: 'Medford', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '47000', counties: [{ countyFips: '029', countyName: 'Jackson County' }], marketNote: 'Southern Oregon I-5 regional hub.' },
  { cityName: 'Springfield', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '69600', counties: [{ countyFips: '039', countyName: 'Lane County' }] },
  { cityName: 'Corvallis', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '15800', counties: [{ countyFips: '003', countyName: 'Benton County' }], marketNote: 'College town (OSU); academic-year seasonality.' },
  { cityName: 'Albany', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '01000', counties: [{ countyFips: '043', countyName: 'Linn County' }, { countyFips: '003', countyName: 'Benton County' }], marketNote: 'Spans Linn and Benton Counties.' },
  { cityName: 'Tigard', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '73650', counties: [{ countyFips: '067', countyName: 'Washington County' }] },
  { cityName: 'Lake Oswego', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '40550', counties: [{ countyFips: '005', countyName: 'Clackamas County' }, { countyFips: '051', countyName: 'Multnomah County' }, { countyFips: '067', countyName: 'Washington County' }], marketNote: 'Spans Clackamas, Multnomah, and Washington Counties.' },
  { cityName: 'Keizer', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '38500', counties: [{ countyFips: '047', countyName: 'Marion County' }] },
  { cityName: 'Grants Pass', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '30550', counties: [{ countyFips: '033', countyName: 'Josephine County' }] },
  { cityName: 'Oregon City', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '55200', counties: [{ countyFips: '005', countyName: 'Clackamas County' }] },
  { cityName: 'McMinnville', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '45000', counties: [{ countyFips: '071', countyName: 'Yamhill County' }] },
  { cityName: 'Redmond', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '61200', counties: [{ countyFips: '017', countyName: 'Deschutes County' }] },
  { cityName: 'Tualatin', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '74950', counties: [{ countyFips: '067', countyName: 'Washington County' }, { countyFips: '005', countyName: 'Clackamas County' }], marketNote: 'Spans Washington and Clackamas Counties.' },
  { cityName: 'West Linn', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '80150', counties: [{ countyFips: '005', countyName: 'Clackamas County' }] },
  { cityName: 'Woodburn', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '83750', counties: [{ countyFips: '047', countyName: 'Marion County' }] },
  { cityName: 'Ashland', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '03050', counties: [{ countyFips: '029', countyName: 'Jackson County' }] },
  { cityName: 'Hood River', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '34900', counties: [{ countyFips: '027', countyName: 'Hood River County' }] },
  { cityName: 'Klamath Falls', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '39700', counties: [{ countyFips: '035', countyName: 'Klamath County' }] },
  { cityName: 'Roseburg', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '63650', counties: [{ countyFips: '019', countyName: 'Douglas County' }] },
  { cityName: 'Pendleton', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '57150', counties: [{ countyFips: '059', countyName: 'Umatilla County' }] },
  { cityName: 'Hermiston', stateAbbr: 'OR', stateFips: '41', fallbackPlaceFips: '33700', counties: [{ countyFips: '059', countyName: 'Umatilla County' }] },

  // IDAHO (16)
  { cityName: 'Boise City', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '08830', counties: [{ countyFips: '001', countyName: 'Ada County' }], marketNote: 'Idaho capital & largest metro core.' },
  { cityName: 'Meridian', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '52120', counties: [{ countyFips: '001', countyName: 'Ada County' }], marketNote: 'High-growth Treasure Valley suburban commuter hub.' },
  { cityName: 'Nampa', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '56260', counties: [{ countyFips: '027', countyName: 'Canyon County' }], marketNote: 'Canyon County commuter & value-oriented growth city.' },
  { cityName: 'Idaho Falls', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '39700', counties: [{ countyFips: '019', countyName: 'Bonneville County' }], marketNote: 'Eastern Idaho regional service hub.' },
  { cityName: 'Caldwell', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '12250', counties: [{ countyFips: '027', countyName: 'Canyon County' }] },
  { cityName: 'Pocatello', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '64090', counties: [{ countyFips: '005', countyName: 'Bannock County' }, { countyFips: '077', countyName: 'Power County' }], marketNote: 'Spans Bannock and Power Counties; university market (ISU).' },
  { cityName: 'Coeur d\'Alene', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '16750', counties: [{ countyFips: '055', countyName: 'Kootenai County' }], marketNote: 'Northern ID regional center with summer lake tourism peaks.' },
  { cityName: 'Twin Falls', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '82810', counties: [{ countyFips: '083', countyName: 'Twin Falls County' }], marketNote: 'Magic Valley regional hub.' },
  { cityName: 'Post Falls', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '64810', counties: [{ countyFips: '055', countyName: 'Kootenai County' }] },
  { cityName: 'Lewiston', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '46540', counties: [{ countyFips: '069', countyName: 'Nez Perce County' }] },
  { cityName: 'Rexburg', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '67420', counties: [{ countyFips: '065', countyName: 'Madison County' }] },
  { cityName: 'Moscow', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '54550', counties: [{ countyFips: '057', countyName: 'Latah County' }], marketNote: 'College town (UI); academic-year seasonality.' },
  { cityName: 'Eagle', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '23410', counties: [{ countyFips: '001', countyName: 'Ada County' }] },
  { cityName: 'Kuna', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '44290', counties: [{ countyFips: '001', countyName: 'Ada County' }] },
  { cityName: 'Ammon', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '01990', counties: [{ countyFips: '019', countyName: 'Bonneville County' }] },
  { cityName: 'Sandpoint', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '72100', counties: [{ countyFips: '017', countyName: 'Bonner County' }] },
  { cityName: 'Burley', stateAbbr: 'ID', stateFips: '16', fallbackPlaceFips: '11260', counties: [{ countyFips: '031', countyName: 'Cassia County' }, { countyFips: '067', countyName: 'Minidoka County' }], marketNote: 'Spans Cassia and Minidoka Counties.' },
];

export function normalizeCityLookupKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/,.*$/, '')
    .replace(/\b(city|town|cdp|municipality)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function entryToCandidateCity(
  entry: CrosswalkCityEntry,
  livePlaceFips?: string,
  officialCensusName?: string
): CandidateCity {
  const placeFips = livePlaceFips || entry.fallbackPlaceFips;
  return {
    id: `${entry.stateFips}-${placeFips}`,
    cityName: entry.cityName,
    officialCensusName: officialCensusName || `${entry.cityName}, ${entry.stateAbbr}`,
    stateAbbr: entry.stateAbbr,
    stateFips: entry.stateFips,
    placeFips,
    counties: entry.counties,
    isMultiCounty: entry.counties.length > 1,
    marketNote: entry.marketNote,
  };
}

export const DEFAULT_PNW_CATALOG: CandidateCity[] = PNW_CITY_CROSSWALK.map((e) =>
  entryToCandidateCity(e)
);

export function findCityByNameAndState(
  cityName: string,
  stateAbbrOrFips: string,
  catalog: CandidateCity[] = DEFAULT_PNW_CATALOG
): CandidateCity | null {
  const normalizedTarget = normalizeCityLookupKey(cityName);
  const rawState = stateAbbrOrFips.trim().toUpperCase();
  const stateMap: Record<string, string> = {
    WASHINGTON: 'WA',
    OREGON: 'OR',
    IDAHO: 'ID',
  };
  const st = stateMap[rawState] || rawState;
  const candidates = catalog.filter(
    (c) => c.stateAbbr === st || c.stateFips === st
  );
  // Exact normalized match first (e.g. Boise -> Boise City)
  for (const item of candidates) {
    const k = normalizeCityLookupKey(item.cityName);
    if (k === normalizedTarget) return item;
  }
  // Handle common Boise alias ("Boise" -> "Boise City")
  if (normalizedTarget === 'boise' && (st === 'ID' || st === '16')) {
    return candidates.find((c) => c.cityName === 'Boise City') ?? null;
  }
  return null;
}
