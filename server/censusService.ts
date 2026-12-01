import type {
  CandidateCity,
  CityCensusRecord,
  CountyMetricBreakdown,
  MetricDatum,
  NonOverlappingGrowthCheck,
} from '../shared/dssTypes.ts';
import {
  DEFAULT_PNW_CATALOG,
  entryToCandidateCity,
  FIPS_TO_STATE,
  normalizeCityLookupKey,
  PNW_CITY_CROSSWALK,
} from '../shared/pnwCities.ts';

const CENSUS_SENTINELS = new Set([
  -666666666,
  -999999999,
  -888888888,
  -555555555,
  -333333333,
  -222222222,
]);

export function parseCensusNumber(raw: unknown): {
  value: number | null;
  unavailableReason: string | null;
} {
  if (raw === null || raw === undefined || raw === '') {
    return { value: null, unavailableReason: 'Missing value returned by Census API.' };
  }
  const str = String(raw).trim();
  if (str === '(D)' || str === '(S)' || str === 'N' || str === 'null') {
    return {
      value: null,
      unavailableReason: `Suppressed or unavailable (${str}).`,
    };
  }
  const num = Number(str);
  if (Number.isNaN(num)) {
    return { value: null, unavailableReason: `Non-numeric Census value (${str}).` };
  }
  if (CENSUS_SENTINELS.has(num) || num <= -200000000) {
    return {
      value: null,
      unavailableReason: `Census disclosure/sample suppression code (${num}).`,
    };
  }
  return { value: num, unavailableReason: null };
}

export function validateCensusKeyFormat(key: string): boolean {
  const trimmed = key.trim();
  return /^[a-zA-Z0-9]{16,64}$/.test(trimmed);
}

async function fetchCensusJson(url: string): Promise<{
  ok: boolean;
  status: number;
  rows: string[][] | null;
  error: string | null;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const text = await res.text();
    if (!res.ok) {
      if (
        res.status === 401 ||
        res.status === 403 ||
        text.toLowerCase().includes('invalid key')
      ) {
        return {
          ok: false,
          status: res.status,
          rows: null,
          error: 'Census API key was rejected or is invalid. Verify your key at api.census.gov.',
        };
      }
      if (res.status === 204) {
        return { ok: true, status: 204, rows: [], error: null };
      }
      const snippet = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
      return {
        ok: false,
        status: res.status,
        rows: null,
        error: `Census API returned HTTP ${res.status}${snippet ? `: ${snippet}` : '.'}`,
      };
    }
    if (!text.trim()) {
      return { ok: true, status: 200, rows: [], error: null };
    }
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        status: 502,
        rows: null,
        error: 'Unexpected response format from Census API.',
      };
    }
    return { ok: true, status: res.status, rows: parsed as string[][], error: null };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Census API request timed out after 14 seconds.'
        : 'Unable to reach api.census.gov. Check network connectivity and try again.';
    return { ok: false, status: 504, rows: null, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

function rowsToObjects(rows: string[][]): Record<string, string>[] {
  if (!rows || rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  });
}

function interpretQwiStatusFlag(flagRaw: string | undefined, varName: string): string {
  const code = String(flagRaw ?? '').trim();
  if (code === '5') {
    return `${varName} suppressed due to Census confidentiality/disclosure rules (flag 5).`;
  }
  if (code === '9') {
    return `${varName} unavailable/not published for this county and industry (flag 9).`;
  }
  if (code === '10') {
    return `${varName} unavailable due to sub-threshold coverage (flag 10).`;
  }
  return `${varName} missing or suppressed by QWI (status flag: ${code || 'none'}).`;
}

export async function validateCensusKeyAndLoadCatalog(apiKey: string): Promise<{
  valid: boolean;
  acsPrimaryVintage: number;
  acsBaselineVintage: number;
  catalog: CandidateCity[];
  error: string | null;
}> {
  if (!validateCensusKeyFormat(apiKey)) {
    return {
      valid: false,
      acsPrimaryVintage: 2024,
      acsBaselineVintage: 2019,
      catalog: DEFAULT_PNW_CATALOG,
      error: 'Enter a valid alphanumeric U.S. Census API key (16–64 characters).',
    };
  }

  let acsPrimaryVintage = 2024;
  let acsBaselineVintage = 2019;
  let url = `https://api.census.gov/data/2024/acs/acs5/profile?get=NAME&for=place:*&in=state:53,41,16&key=${encodeURIComponent(apiKey)}`;
  let result = await fetchCensusJson(url);

  if (!result.ok && result.status === 404) {
    acsPrimaryVintage = 2023;
    acsBaselineVintage = 2018;
    url = `https://api.census.gov/data/2023/acs/acs5/profile?get=NAME&for=place:*&in=state:53,41,16&key=${encodeURIComponent(apiKey)}`;
    result = await fetchCensusJson(url);
  }

  if (!result.ok || !result.rows || result.rows.length < 2) {
    return {
      valid: false,
      acsPrimaryVintage,
      acsBaselineVintage,
      catalog: DEFAULT_PNW_CATALOG,
      error: result.error || 'Unable to validate Census API key against ACS 5-Year Places.',
    };
  }

  const placeObjs = rowsToObjects(result.rows);
  const liveLookup = new Map<string, { placeFips: string; officialName: string }>();

  for (const row of placeObjs) {
    const st = row['state'];
    const pl = row['place'];
    const name = row['NAME'];
    if (!st || !pl || !name) continue;
    const key = `${st}:${normalizeCityLookupKey(name)}`;
    if (!liveLookup.has(key)) {
      liveLookup.set(key, { placeFips: pl, officialName: name });
    }
  }

  const catalog: CandidateCity[] = PNW_CITY_CROSSWALK.map((entry) => {
    const lookupKey = `${entry.stateFips}:${normalizeCityLookupKey(entry.cityName)}`;
    const live = liveLookup.get(lookupKey);
    return entryToCandidateCity(entry, live?.placeFips, live?.officialName);
  });

  const validStates = catalog.every((c) => c.stateFips in FIPS_TO_STATE);
  if (!validStates) {
    return {
      valid: false,
      acsPrimaryVintage,
      acsBaselineVintage,
      catalog: DEFAULT_PNW_CATALOG,
      error: 'Internal catalog state alignment failed.',
    };
  }

  return {
    valid: true,
    acsPrimaryVintage,
    acsBaselineVintage,
    catalog,
    error: null,
  };
}

export async function fetchCityCensusRecord(params: {
  apiKey: string;
  city: CandidateCity;
  preferredPrimaryVintage?: number;
}): Promise<CityCensusRecord> {
  const { apiKey, city } = params;
  const warnings: string[] = [];

  if (!['53', '41', '16'].includes(city.stateFips)) {
    throw new Error('Only cities in Washington (53), Oregon (41), or Idaho (16) are supported.');
  }
  if (!/^\d{5}$/.test(city.placeFips)) {
    throw new Error('Invalid Census Place FIPS code.');
  }

  let primaryVintage = params.preferredPrimaryVintage === 2023 ? 2023 : 2024;
  let baselineVintage = primaryVintage === 2024 ? 2019 : 2018;

  const acsVars = [
    'NAME',
    'DP05_0001E', 'DP05_0001M',
    'DP03_0062E', 'DP03_0062M',
    'DP02_0068PE', 'DP02_0068PM',
    'DP03_0019PE', 'DP03_0019PM',
    'DP03_0018E', 'DP03_0018M',
    'DP03_0025E', 'DP03_0025M',
    'DP04_0134E', 'DP04_0134M',
    'DP05_0018E', 'DP05_0018M',
  ].join(',');

  let primaryUrl = `https://api.census.gov/data/${primaryVintage}/acs/acs5/profile?get=${acsVars}&for=place:${city.placeFips}&in=state:${city.stateFips}&key=${encodeURIComponent(apiKey)}`;
  let primaryRes = await fetchCensusJson(primaryUrl);

  if (!primaryRes.ok && primaryRes.status === 404 && primaryVintage === 2024) {
    primaryVintage = 2023;
    baselineVintage = 2018;
    primaryUrl = `https://api.census.gov/data/2023/acs/acs5/profile?get=${acsVars}&for=place:${city.placeFips}&in=state:${city.stateFips}&key=${encodeURIComponent(apiKey)}`;
    primaryRes = await fetchCensusJson(primaryUrl);
  }

  if (!primaryRes.ok) {
    throw new Error(primaryRes.error || `Failed to fetch ACS 5-Year data for ${city.cityName}.`);
  }

  const primaryObj = rowsToObjects(primaryRes.rows || [])[0] || {};
  const primaryPeriodLabel = primaryVintage === 2024 ? '2020–2024' : '2019–2023';
  const baselinePeriodLabel = baselineVintage === 2019 ? '2015–2019' : '2014–2018';

  const readAcsPair = (
    estCode: string,
    moeCode: string
  ): { value: number | null; moe: number | null; unavailableReason: string | null } => {
    const est = parseCensusNumber(primaryObj[estCode]);
    const moeParsed = parseCensusNumber(primaryObj[moeCode]);
    return {
      value: est.value,
      moe: est.value !== null ? moeParsed.value : null,
      unavailableReason: est.unavailableReason,
    };
  };

  const metrics: Record<string, MetricDatum> = {};

  const placeFieldSpecs: Array<{
    criterionId: string;
    est: string;
    moe: string;
  }> = [
    { criterionId: 'total_population', est: 'DP05_0001E', moe: 'DP05_0001M' },
    { criterionId: 'median_hh_income', est: 'DP03_0062E', moe: 'DP03_0062M' },
    { criterionId: 'bachelors_pct', est: 'DP02_0068PE', moe: 'DP02_0068PM' },
    { criterionId: 'drove_alone_pct', est: 'DP03_0019PE', moe: 'DP03_0019PM' },
    { criterionId: 'commuter_workers_base', est: 'DP03_0018E', moe: 'DP03_0018M' },
    { criterionId: 'mean_commute_min', est: 'DP03_0025E', moe: 'DP03_0025M' },
    { criterionId: 'median_gross_rent', est: 'DP04_0134E', moe: 'DP04_0134M' },
    { criterionId: 'median_age', est: 'DP05_0018E', moe: 'DP05_0018M' },
  ];

  for (const spec of placeFieldSpecs) {
    const parsed = readAcsPair(spec.est, spec.moe);
    metrics[spec.criterionId] = {
      value: parsed.value,
      moe: parsed.moe,
      unavailableReason: parsed.unavailableReason,
      reportingPeriod: `${primaryPeriodLabel} ACS 5-Year`,
      dataset: `ACS ${primaryVintage} Data Profile`,
      geoLevel: 'place',
      sourceVariables: [spec.est, spec.moe],
    };
  }

  // Strictly Non-Overlapping Historical Baseline ACS 5-Year Place Population
  const baseUrl = `https://api.census.gov/data/${baselineVintage}/acs/acs5/profile?get=NAME,DP05_0001E,DP05_0001M&for=place:${city.placeFips}&in=state:${city.stateFips}&key=${encodeURIComponent(apiKey)}`;
  const baseRes = await fetchCensusJson(baseUrl);
  const baseObj = baseRes.ok ? rowsToObjects(baseRes.rows || [])[0] || {} : {};
  const prevPopParsed = parseCensusNumber(baseObj['DP05_0001E']);
  const prevMoeParsed = parseCensusNumber(baseObj['DP05_0001M']);
  const currPop = metrics['total_population'].value;
  const currMoe = metrics['total_population'].moe;

  let nonOverlappingGrowth: NonOverlappingGrowthCheck;
  if (currPop !== null && prevPopParsed.value !== null && prevPopParsed.value > 0) {
    const diff = currPop - prevPopParsed.value;
    const pctChange = Number(((diff / prevPopParsed.value) * 100).toFixed(2));
    const moeDiff =
      currMoe !== null && prevMoeParsed.value !== null
        ? Math.sqrt(currMoe * currMoe + prevMoeParsed.value * prevMoeParsed.value)
        : null;
    const isSig = moeDiff !== null ? Math.abs(diff) > moeDiff : null;
    const pctMoe =
      moeDiff !== null ? Number(((moeDiff / prevPopParsed.value) * 100).toFixed(2)) : null;

    nonOverlappingGrowth = {
      periodPrev: `${baselinePeriodLabel} ACS 5-Year`,
      periodCurr: `${primaryPeriodLabel} ACS 5-Year`,
      prevPop: prevPopParsed.value,
      prevMoe: prevMoeParsed.value,
      currPop,
      currMoe,
      pctChange,
      moeOfDiffCount: moeDiff !== null ? Math.round(moeDiff) : null,
      isStatisticallySignificant: isSig,
      note:
        isSig === false
          ? `Change (${pctChange > 0 ? '+' : ''}${pctChange}%) falls within combined 90% MOE (±${pctMoe}%). Note 2010→2020 Decennial base shift.`
          : `Non-overlapping 5-year change (${pctChange > 0 ? '+' : ''}${pctChange}%). Note 2010→2020 Decennial population control update.`,
    };

    metrics['non_overlapping_pop_growth'] = {
      value: pctChange,
      moe: pctMoe,
      unavailableReason: null,
      reportingPeriod: `${baselinePeriodLabel} vs ${primaryPeriodLabel}`,
      dataset: `ACS ${baselineVintage} vs ${primaryVintage} Data Profiles`,
      geoLevel: 'place',
      sourceVariables: ['DP05_0001E', 'DP05_0001M'],
    };
  } else {
    nonOverlappingGrowth = {
      periodPrev: `${baselinePeriodLabel} ACS 5-Year`,
      periodCurr: `${primaryPeriodLabel} ACS 5-Year`,
      prevPop: prevPopParsed.value,
      prevMoe: prevMoeParsed.value,
      currPop,
      currMoe,
      pctChange: null,
      moeOfDiffCount: null,
      isStatisticallySignificant: null,
      note: !baseRes.ok
        ? `Historical ACS API error: ${baseRes.error}`
        : 'Historical non-overlapping ACS comparison unavailable for this place.',
    };
    metrics['non_overlapping_pop_growth'] = {
      value: null,
      moe: null,
      unavailableReason: !baseRes.ok
        ? `API request error: ${baseRes.error}`
        : prevPopParsed.unavailableReason || 'Historical ACS baseline population unavailable.',
      reportingPeriod: `${baselinePeriodLabel} vs ${primaryPeriodLabel}`,
      dataset: `ACS ${baselineVintage} vs ${primaryVintage} Data Profiles`,
      geoLevel: 'place',
      sourceVariables: ['DP05_0001E'],
    };
  }

  // County-level / Multi-County Combined Data (CBP, ACS County Pop, QWI, PEP)
  const countyBreakdowns: CountyMetricBreakdown[] = [];
  let cbpVintageUsed = 2023;

  const countyFipsList = city.counties.map((c) => c.countyFips);
  const countyInFilter = countyFipsList.join(',');

  // County Populations via ACS primary vintage
  const countyPopUrl = `https://api.census.gov/data/${primaryVintage}/acs/acs5/profile?get=NAME,DP05_0001E&for=county:${countyInFilter}&in=state:${city.stateFips}&key=${encodeURIComponent(apiKey)}`;
  const countyPopRes = await fetchCensusJson(countyPopUrl);
  const countyPopMap = new Map<string, number | null>();
  if (countyPopRes.ok && countyPopRes.rows) {
    for (const obj of rowsToObjects(countyPopRes.rows)) {
      countyPopMap.set(obj['county'], parseCensusNumber(obj['DP05_0001E']).value);
    }
  }

  // CBP (NAICS 722515) across constituent counties
  let cbpUrl = `https://api.census.gov/data/2023/cbp?get=NAME,ESTAB,EMP,PAYANN&for=county:${countyInFilter}&in=state:${city.stateFips}&NAICS2017=722515&key=${encodeURIComponent(apiKey)}`;
  let cbpRes = await fetchCensusJson(cbpUrl);
  if (!cbpRes.ok && cbpRes.status === 404) {
    cbpVintageUsed = 2022;
    cbpUrl = `https://api.census.gov/data/2022/cbp?get=NAME,ESTAB,EMP,PAYANN&for=county:${countyInFilter}&in=state:${city.stateFips}&NAICS2017=722515&key=${encodeURIComponent(apiKey)}`;
    cbpRes = await fetchCensusJson(cbpUrl);
  }
  const cbpMap = new Map<string, { estab: number | null; emp: number | null; payann: number | null }>();
  if (cbpRes.ok && cbpRes.rows) {
    for (const obj of rowsToObjects(cbpRes.rows)) {
      cbpMap.set(obj['county'], {
        estab: parseCensusNumber(obj['ESTAB']).value,
        emp: parseCensusNumber(obj['EMP']).value,
        payann: parseCensusNumber(obj['PAYANN']).value,
      });
    }
  } else if (!cbpRes.ok) {
    warnings.push(`CBP NAICS 722515 API error: ${cbpRes.error}`);
  }

  // QWI (timeseries/qwi/sa, NAICS 7225) — 'time' is predicateOnly in Census API, so select year,quarter instead
  const qwiBaseParams = `for=county:${countyInFilter}&in=state:${city.stateFips}&industry=7225&ownercode=A05&seasonadj=U&sex=0&agegrp=A00&key=${encodeURIComponent(apiKey)}`;
  const qwiGetVars = 'year,quarter,EarnS,sEarnS,EmpS,sEmpS,HirA';
  const qwiUrl = `https://api.census.gov/data/timeseries/qwi/sa?get=${qwiGetVars}&${qwiBaseParams}&time=${encodeURIComponent('from 2022-Q1 to 2025-Q4')}`;
  let qwiRes = await fetchCensusJson(qwiUrl);
  if (!qwiRes.ok && qwiRes.status === 400) {
    const qwiFallbackUrl = `https://api.census.gov/data/timeseries/qwi/sa?get=${qwiGetVars}&${qwiBaseParams}&year=2022,2023,2024,2025&quarter=1,2,3,4`;
    qwiRes = await fetchCensusJson(qwiFallbackUrl);
  }

  interface QwiCountyObs {
    time: string;
    sortKey: number;
    earnS: number | null;
    sEarnS: string;
    empS: number | null;
    sEmpS: string;
    hirA: number | null;
  }

  const qwiByCounty = new Map<string, QwiCountyObs[]>();
  let qwiApiFailureMsg: string | null = null;

  if (!qwiRes.ok) {
    qwiApiFailureMsg = `QWI API request failed (${qwiRes.error || `HTTP ${qwiRes.status}`}).`;
    warnings.push(qwiApiFailureMsg);
  } else if (qwiRes.rows && qwiRes.rows.length > 1) {
    const qwiObjs = rowsToObjects(qwiRes.rows);
    for (const r of qwiObjs) {
      const cFips = r['county'];
      const yearStr = String(r['year'] ?? '').trim();
      const quarterStr = String(r['quarter'] ?? '').trim().replace(/^Q/i, '');
      const timeFromPredicate = String(r['time'] ?? '').trim();
      const timeStr =
        timeFromPredicate ||
        (yearStr && quarterStr ? `${yearStr}-Q${quarterStr}` : '');
      const match = timeStr.match(/(\d{4})-Q(\d)/);
      const sortKey = match ? Number(match[1]) * 10 + Number(match[2]) : 0;
      const obs: QwiCountyObs = {
        time: timeStr,
        sortKey,
        earnS: parseCensusNumber(r['EarnS']).value,
        sEarnS: String(r['sEarnS'] ?? '').trim(),
        empS: parseCensusNumber(r['EmpS']).value,
        sEmpS: String(r['sEmpS'] ?? '').trim(),
        hirA: parseCensusNumber(r['HirA']).value,
      };
      const existing = qwiByCounty.get(cFips) || [];
      existing.push(obs);
      qwiByCounty.set(cFips, existing);
    }
  }

  // Determine latest comparable period across constituent counties when multi-county
  const selectedQwiMap = new Map<
    string,
    { earnS: number | null; empS: number | null; hirA: number | null; period: string | null; reason: string | null }
  >();

  if (!qwiApiFailureMsg) {
    // Collect periods where ALL constituent counties have valid EarnS & EmpS
    const validTimesPerCounty = countyFipsList.map((cFips) => {
      const list = qwiByCounty.get(cFips) || [];
      return new Set(list.filter((o) => o.earnS !== null && o.empS !== null && o.empS > 0).map((o) => o.time));
    });

    let commonPeriods: string[] = [];
    if (validTimesPerCounty.length > 0) {
      commonPeriods = Array.from(validTimesPerCounty[0]).filter((t) =>
        validTimesPerCounty.every((s) => s.has(t))
      );
    }

    const parseTimeSort = (t: string) => {
      const m = t.match(/(\d{4})-Q(\d)/);
      return m ? Number(m[1]) * 10 + Number(m[2]) : 0;
    };

    const latestCommonPeriod =
      commonPeriods.sort((a, b) => parseTimeSort(b) - parseTimeSort(a))[0] ?? null;

    for (const cFips of countyFipsList) {
      const list = (qwiByCounty.get(cFips) || []).sort((a, b) => b.sortKey - a.sortKey);
      if (latestCommonPeriod) {
        const chosen = list.find((o) => o.time === latestCommonPeriod);
        if (chosen) {
          selectedQwiMap.set(cFips, {
            earnS: chosen.earnS,
            empS: chosen.empS,
            hirA: chosen.hirA,
            period: chosen.time,
            reason: null,
          });
          continue;
        }
      }

      // Inspect why it was unavailable (suppressed vs missing)
      const latestObs = list[0];
      const reason = latestObs
        ? interpretQwiStatusFlag(latestObs.sEarnS, `EarnS (${latestObs.time})`)
        : 'QWI returned 0 records for NAICS 7225 in this county.';
      selectedQwiMap.set(cFips, {
        earnS: null,
        empS: null,
        hirA: null,
        period: latestObs?.time ?? null,
        reason,
      });
    }
  }

  // PEP County Population Series (2020-2023 via 2023/pep/charv)
  const pepSeriesByCounty = new Map<string, Array<{ year: number; pop: number | null }>>();
  const pepUrl = `https://api.census.gov/data/2023/pep/charv?get=POP,YEAR&for=county:${countyInFilter}&in=state:${city.stateFips}&AGE=0000&SEX=0&POPGROUP=0000&HISP=0&key=${encodeURIComponent(apiKey)}`;
  const pepRes = await fetchCensusJson(pepUrl);
  if (pepRes.ok && pepRes.rows && pepRes.rows.length > 1) {
    const pepObjs = rowsToObjects(pepRes.rows);
    for (const cFips of countyFipsList) {
      const pts = pepObjs
        .filter((r) => r['county'] === cFips)
        .map((r) => ({
          year: Number(r['YEAR']),
          pop: parseCensusNumber(r['POP']).value,
        }))
        .filter((p) => p.year >= 2020 && p.year <= 2024 && p.pop !== null)
        .sort((a, b) => a.year - b.year);
      pepSeriesByCounty.set(cFips, pts);
    }
  }

  for (const cRef of city.counties) {
    const cbp = cbpMap.get(cRef.countyFips);
    const qwi = selectedQwiMap.get(cRef.countyFips);
    countyBreakdowns.push({
      countyFips: cRef.countyFips,
      countyName: cRef.countyName,
      cbpEstab: cbp?.estab ?? null,
      cbpEmp: cbp?.emp ?? null,
      cbpPayann: cbp?.payann ?? null,
      countyPop2024: countyPopMap.get(cRef.countyFips) ?? null,
      qwiEarnS: qwi?.earnS ?? null,
      qwiEmp: qwi?.empS ?? null,
      qwiHirA: qwi?.hirA ?? null,
      qwiPeriod: qwi?.period ?? null,
      pepSeries: pepSeriesByCounty.get(cRef.countyFips) ?? [],
    });
  }

  const combinedGeoLevel = city.isMultiCounty ? 'multi_county_combined' : 'county';

  // Combined Coffee Bars per 10k County Residents
  const allHaveCbpAndPop = countyBreakdowns.every(
    (b) => b.cbpEstab !== null && b.countyPop2024 !== null && b.countyPop2024 > 0
  );
  if (allHaveCbpAndPop) {
    const totalEstab = countyBreakdowns.reduce((s, b) => s + (b.cbpEstab ?? 0), 0);
    const totalCountyPop = countyBreakdowns.reduce((s, b) => s + (b.countyPop2024 ?? 0), 0);
    const per10k = Number(((totalEstab / totalCountyPop) * 10000).toFixed(2));
    metrics['coffee_bars_per_10k'] = {
      value: per10k,
      moe: null,
      unavailableReason: null,
      reportingPeriod: `${cbpVintageUsed} CBP / ${primaryPeriodLabel} County Pop`,
      dataset: `CBP ${cbpVintageUsed} (NAICS 722515)`,
      geoLevel: combinedGeoLevel,
      sourceVariables: ['ESTAB', 'DP05_0001E (County)'],
      countyBreakdown: countyBreakdowns,
    };
  } else {
    metrics['coffee_bars_per_10k'] = {
      value: null,
      moe: null,
      unavailableReason: !cbpRes.ok
        ? `API request error: ${cbpRes.error}`
        : 'CBP NAICS 722515 establishment count or county population suppressed/unavailable.',
      reportingPeriod: `${cbpVintageUsed} CBP`,
      dataset: `CBP ${cbpVintageUsed} (NAICS 722515)`,
      geoLevel: combinedGeoLevel,
      sourceVariables: ['ESTAB'],
      countyBreakdown: countyBreakdowns,
    };
  }

  // EmpS-Weighted QWI Foodservice Monthly Earnings (EarnS)
  if (qwiApiFailureMsg) {
    metrics['qwi_foodservice_earnings'] = {
      value: null,
      moe: null,
      unavailableReason: qwiApiFailureMsg,
      reportingPeriod: 'API Request Failed',
      dataset: 'LEHD QWI (NAICS 7225)',
      geoLevel: combinedGeoLevel,
      sourceVariables: ['EarnS', 'EmpS'],
      countyBreakdown: countyBreakdowns,
    };
  } else {
    const validQwi = countyBreakdowns.filter(
      (b) => b.qwiEarnS !== null && b.qwiEmp !== null && b.qwiEmp > 0
    );
    if (validQwi.length === countyBreakdowns.length && validQwi.length > 0) {
      const totalEmpS = validQwi.reduce((s, b) => s + (b.qwiEmp ?? 0), 0);
      const weightedEarnS = Math.round(
        validQwi.reduce((s, b) => s + (b.qwiEarnS ?? 0) * (b.qwiEmp ?? 0), 0) /
          totalEmpS
      );
      const qwiPeriod = validQwi[0]?.qwiPeriod ?? 'Latest Available Quarter';
      metrics['qwi_foodservice_earnings'] = {
        value: weightedEarnS,
        moe: null,
        unavailableReason: null,
        reportingPeriod: qwiPeriod,
        dataset: 'LEHD QWI (NAICS 7225, EmpS-weighted)',
        geoLevel: combinedGeoLevel,
        sourceVariables: ['EarnS', 'EmpS'],
        countyBreakdown: countyBreakdowns,
      };
    } else {
      const reasons = countyFipsList
        .map((c) => selectedQwiMap.get(c)?.reason)
        .filter(Boolean)
        .join(' ');
      metrics['qwi_foodservice_earnings'] = {
        value: null,
        moe: null,
        unavailableReason:
          reasons || 'QWI NAICS 7225 EarnS/EmpS suppressed for constituent county.',
        reportingPeriod: 'Suppressed / Unavailable',
        dataset: 'LEHD QWI (NAICS 7225)',
        geoLevel: combinedGeoLevel,
        sourceVariables: ['EarnS', 'EmpS'],
        countyBreakdown: countyBreakdowns,
      };
    }
  }

  // Aggregate PEP County Population Trajectory (2020-2023)
  const yearSet = new Set<number>();
  countyBreakdowns.forEach((b) => b.pepSeries.forEach((p) => yearSet.add(p.year)));
  const sortedYears = Array.from(yearSet).sort((a, b) => a - b);
  const pepCountySeries: Array<{ year: number; pop: number | null }> = [];
  for (const yr of sortedYears) {
    const pts = countyBreakdowns.map(
      (b) => b.pepSeries.find((p) => p.year === yr)?.pop ?? null
    );
    if (pts.every((v) => v !== null)) {
      pepCountySeries.push({
        year: yr,
        pop: pts.reduce((s, v) => (s ?? 0) + (v ?? 0), 0),
      });
    }
  }

  if (pepCountySeries.length >= 2) {
    const first = pepCountySeries[0];
    const last = pepCountySeries[pepCountySeries.length - 1];
    const pepPct =
      first.pop && last.pop
        ? Number((((last.pop - first.pop) / first.pop) * 100).toFixed(2))
        : null;
    metrics['pep_county_pop_growth'] = {
      value: pepPct,
      moe: null,
      unavailableReason: pepPct === null ? 'PEP baseline unavailable.' : null,
      reportingPeriod: `${first.year}–${last.year} PEP`,
      dataset: 'Census PEP Annual Estimates',
      geoLevel: combinedGeoLevel,
      sourceVariables: ['POP'],
      countyBreakdown: countyBreakdowns,
    };
  } else {
    metrics['pep_county_pop_growth'] = {
      value: null,
      moe: null,
      unavailableReason: !pepRes.ok
        ? `API request error: ${pepRes.error}`
        : 'County PEP multi-year series unavailable.',
      reportingPeriod: '2020–2023 PEP',
      dataset: 'Census PEP Annual Estimates',
      geoLevel: combinedGeoLevel,
      sourceVariables: ['POP'],
      countyBreakdown: countyBreakdowns,
    };
  }

  return {
    city,
    metrics,
    nonOverlappingGrowth,
    pepCountySeries,
    fetchWarnings: warnings,
    fetchedAt: new Date().toISOString(),
  };
}
