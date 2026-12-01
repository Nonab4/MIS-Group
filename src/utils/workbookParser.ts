import type {
  InternalWorkbookData,
  MonthlyPerformanceRecord,
  StoreProfileRecord,
  StoreSummary,
} from '../../shared/dssTypes.ts';

type ParseExcelDateCodeFn = (
  v: number
) => { y: number; m: number; d: number } | null | undefined;

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function findHeaderRowIndex(
  matrix: unknown[][],
  requiredTokens: string[],
  optionalTokens: string[]
): number {
  const maxScan = Math.min(matrix.length, 30);
  let bestIdx = -1;
  let bestScore = -1;

  for (let r = 0; r < maxScan; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const normalizedCells = row
      .map((cell) => normalizeHeader(cell))
      .filter((s) => s.length > 0);
    if (normalizedCells.length < 3) continue; // Ignore 1-2 cell banner/title rows

    const hasRequired = requiredTokens.every((req) =>
      normalizedCells.some((c) => c === req || c.includes(req))
    );
    if (!hasRequired) continue;

    let score = 10;
    for (const opt of optionalTokens) {
      if (normalizedCells.some((c) => c === opt || c.includes(opt))) {
        score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = r;
    }
  }

  return bestIdx;
}

function matrixToObjects(
  matrix: unknown[][],
  headerRowIdx: number
): { headers: string[]; rows: Record<string, unknown>[] } {
  const rawHeaders = matrix[headerRowIdx] || [];
  const headers: string[] = rawHeaders.map((h, idx) => {
    const clean = String(h ?? '').trim();
    return clean || `Column_${idx + 1}`;
  });

  const rows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rawRow = matrix[r];
    if (!Array.isArray(rawRow)) continue;

    const nonEmptyCount = rawRow.filter(
      (v) => v !== null && v !== undefined && String(v).trim() !== ''
    ).length;
    if (nonEmptyCount === 0) continue;

    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = rawRow[idx] ?? null;
    });

    // Exclude duplicate header rows or summary/total rows
    const firstValNorm = normalizeHeader(rawRow[0]);
    if (
      firstValNorm === 'store_id' ||
      firstValNorm === 'total' ||
      firstValNorm === 'grand_total' ||
      firstValNorm === 'average' ||
      firstValNorm === 'summary'
    ) {
      continue;
    }

    rows.push(obj);
  }

  return { headers, rows };
}

function pickField(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const exact = entries.find(([k]) => normalizeHeader(k) === cand);
    if (exact !== undefined && exact[1] !== '' && exact[1] !== null && exact[1] !== undefined) {
      return exact[1];
    }
  }
  for (const cand of candidates) {
    const partial = entries.find(([k]) => normalizeHeader(k).includes(cand));
    if (partial !== undefined && partial[1] !== '' && partial[1] !== null && partial[1] !== undefined) {
      return partial[1];
    }
  }
  return undefined;
}

function toNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const trimmed = String(val).trim();
  if (!trimmed || /^(-|n\/a|na|null|none)$/i.test(trimmed)) return null;
  const cleaned = trimmed.replace(/[$,%\s,]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function toBool(val: unknown): boolean | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'drive-thru', 'drivethru'].includes(s)) return true;
  if (['false', 'no', 'n', '0'].includes(s)) return false;
  return null;
}

function parseExcelDateOrString(
  val: unknown,
  parseExcelSerial: ParseExcelDateCodeFn
): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number' && val > 20000 && val < 70000) {
    const parsed = parseExcelSerial(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(val).trim();
  return s || null;
}

function parseMonthLabel(
  val: unknown,
  parseExcelSerial: ParseExcelDateCodeFn,
  yearHint?: unknown,
  monthNumHint?: unknown
): { label: string; sortKey: number; monthOfYear: number | null } | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const yr = val.getUTCFullYear();
    const mo = val.getUTCMonth() + 1;
    return {
      label: `${yr}-${String(mo).padStart(2, '0')}`,
      sortKey: yr * 100 + mo,
      monthOfYear: mo,
    };
  }

  // Excel serial date number (e.g. 45292 -> 2024-01)
  if (typeof val === 'number' && val > 20000 && val < 70000) {
    const parsed = parseExcelSerial(val);
    if (parsed && parsed.y && parsed.m) {
      return {
        label: `${parsed.y}-${String(parsed.m).padStart(2, '0')}`,
        sortKey: parsed.y * 100 + parsed.m,
        monthOfYear: parsed.m,
      };
    }
  }

  // Explicit separate Year + Month columns if present
  const yrH = toNum(yearHint);
  const moH = toNum(monthNumHint);
  if (yrH !== null && yrH >= 2000 && yrH <= 2100 && moH !== null && moH >= 1 && moH <= 12) {
    return {
      label: `${yrH}-${String(moH).padStart(2, '0')}`,
      sortKey: yrH * 100 + moH,
      monthOfYear: moH,
    };
  }

  const str = String(val ?? '').trim();
  if (!str) return null;

  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
  if (isoMatch) {
    const yr = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]);
    if (mo >= 1 && mo <= 12) {
      return {
        label: `${yr}-${String(mo).padStart(2, '0')}`,
        sortKey: yr * 100 + mo,
        monthOfYear: mo,
      };
    }
  }

  const usMatch = str.match(/^(\d{1,2})[-/](\d{4})$/);
  if (usMatch) {
    const mo = Number(usMatch[1]);
    const yr = Number(usMatch[2]);
    if (mo >= 1 && mo <= 12) {
      return {
        label: `${yr}-${String(mo).padStart(2, '0')}`,
        sortKey: yr * 100 + mo,
        monthOfYear: mo,
      };
    }
  }

  const monthNames = [
    'jan', 'feb', 'mar', 'apr', 'may', 'jun',
    'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
  ];
  const lower = str.toLowerCase();
  const foundIdx = monthNames.findIndex((m) => lower.includes(m));
  const yrMatch = str.match(/(20\d{2})/);
  if (foundIdx >= 0 && yrMatch) {
    const yr = Number(yrMatch[1]);
    const mo = foundIdx + 1;
    return {
      label: `${yr}-${String(mo).padStart(2, '0')}`,
      sortKey: yr * 100 + mo,
      monthOfYear: mo,
    };
  }

  // Handle "Jan-24" or "January 24"
  const shortYrMatch = str.match(/\b(\d{2})\b/);
  if (foundIdx >= 0 && shortYrMatch) {
    const yr = 2000 + Number(shortYrMatch[1]);
    const mo = foundIdx + 1;
    return {
      label: `${yr}-${String(mo).padStart(2, '0')}`,
      sortKey: yr * 100 + mo,
      monthOfYear: mo,
    };
  }

  return null;
}

export async function parseCascadiaWorkbook(file: File): Promise<InternalWorkbookData> {
  const xlsxMod = await import('xlsx');
  const XLSX =
    'read' in xlsxMod && xlsxMod.SSF
      ? xlsxMod
      : (xlsxMod as unknown as { default: typeof xlsxMod }).default;
  const parseExcelSerial: ParseExcelDateCodeFn = (v) => XLSX.SSF.parse_date_code(v);
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = wb.SheetNames;

  const findSheet = (target: string) => {
    const normTarget = normalizeHeader(target);
    return (
      sheetNames.find((s) => normalizeHeader(s) === normTarget) ||
      sheetNames.find((s) => normalizeHeader(s).includes(normTarget))
    );
  };

  const profileSheetName = findSheet('Store_Profile');
  const perfSheetName = findSheet('Monthly_Performance');

  if (!profileSheetName || !perfSheetName) {
    const missing: string[] = [];
    if (!profileSheetName) missing.push('Store_Profile');
    if (!perfSheetName) missing.push('Monthly_Performance');
    throw new Error(
      `Workbook "${file.name}" is missing required worksheet(s): ${missing.join(', ')}. Found sheets: ${sheetNames.join(', ') || 'none'}.`
    );
  }

  const profileMatrix = XLSX.utils.sheet_to_json<unknown[]>(
    wb.Sheets[profileSheetName],
    { header: 1, defval: null, raw: true }
  );
  const perfMatrix = XLSX.utils.sheet_to_json<unknown[]>(
    wb.Sheets[perfSheetName],
    { header: 1, defval: null, raw: true }
  );

  const profileHeaderIdx = findHeaderRowIndex(
    profileMatrix,
    ['store_id'],
    ['city', 'state', 'store_name', 'format', 'sqft', 'square_feet']
  );
  if (profileHeaderIdx < 0) {
    throw new Error(
      `Could not locate valid column headers (must include Store_ID) in worksheet "${profileSheetName}".`
    );
  }

  const perfHeaderIdx = findHeaderRowIndex(
    perfMatrix,
    ['store_id'],
    ['month', 'year_month', 'date', 'period', 'revenue', 'sales', 'gross_profit', 'operating_income']
  );
  if (perfHeaderIdx < 0) {
    throw new Error(
      `Could not locate valid column headers (must include Store_ID and period/financial columns) in worksheet "${perfSheetName}".`
    );
  }

  const { headers: storeProfileColumns, rows: profileRows } = matrixToObjects(
    profileMatrix,
    profileHeaderIdx
  );
  const { headers: monthlyPerformanceColumns, rows: perfRows } = matrixToObjects(
    perfMatrix,
    perfHeaderIdx
  );

  if (profileRows.length === 0 || perfRows.length === 0) {
    throw new Error(
      'Store_Profile and Monthly_Performance worksheets must contain valid data rows below their headers.'
    );
  }

  const warnings: string[] = [];
  const seenStoreIds = new Set<string>();
  const profiles: StoreProfileRecord[] = [];

  for (const row of profileRows) {
    const storeIdRaw = pickField(row, ['store_id', 'storeid']);
    const storeId = String(storeIdRaw ?? '').trim();
    if (!storeId) continue;

    // Skip explanatory note rows that slipped past header scan
    if (storeId.length > 24 && storeId.includes(' ')) continue;
    if (seenStoreIds.has(storeId)) {
      warnings.push(`Duplicate Store_ID "${storeId}" encountered in Store_Profile; using first record.`);
      continue;
    }

    const city = String(pickField(row, ['city', 'market_city', 'municipality']) ?? '').trim();
    const state = String(pickField(row, ['state', 'state_abbr', 'st']) ?? '').trim().toUpperCase();
    if (!city || !state) {
      throw new Error(
        `Store_Profile row for Store_ID "${storeId}" is missing required City or State values.`
      );
    }

    seenStoreIds.add(storeId);
    const storeName = String(
      pickField(row, ['store_name', 'storename', 'location_name', 'name']) ?? storeId
    ).trim();
    const storeFormat = String(
      pickField(row, ['store_format', 'format', 'store_type', 'concept', 'type']) ?? 'Café'
    ).trim();
    const squareFeet = toNum(
      pickField(row, ['square_feet', 'sqft', 'sq_ft', 'area_sqft', 'floor_area'])
    );
    const openedDate = parseExcelDateOrString(
      pickField(row, ['opened_date', 'open_date', 'opening_date', 'opened']),
      parseExcelSerial
    );
    const driveThru = toBool(pickField(row, ['drive_thru', 'drivethru', 'has_drive_thru']));

    profiles.push({
      storeId,
      storeName,
      city,
      state,
      storeFormat,
      squareFeet,
      openedDate,
      driveThru,
      rawRow: row,
    });
  }

  if (profiles.length === 0) {
    throw new Error(
      `No valid store records with Store_ID, City, and State were parsed from "${profileSheetName}".`
    );
  }

  const monthlyRecords: Array<MonthlyPerformanceRecord & { monthOfYear: number | null }> = [];
  const unmatchedPerfStoreIds = new Set<string>();

  for (const row of perfRows) {
    const storeId = String(pickField(row, ['store_id', 'storeid']) ?? '').trim();
    if (!storeId) continue;
    if (!seenStoreIds.has(storeId)) {
      unmatchedPerfStoreIds.add(storeId);
      continue;
    }

    const monthRaw = pickField(row, [
      'year_month',
      'month_year',
      'month',
      'date',
      'period',
      'reporting_month',
    ]);
    const yearHint = pickField(row, ['year', 'yr']);
    const monthNumHint = pickField(row, ['month_num', 'month_number', 'mo']);
    const parsedMonth = parseMonthLabel(monthRaw, parseExcelSerial, yearHint, monthNumHint);

    if (!parsedMonth) {
      throw new Error(
        `Unrecognized reporting date/month value "${String(monthRaw ?? '')}" in Monthly_Performance for Store_ID "${storeId}".`
      );
    }

    const revenue = toNum(
      pickField(row, ['revenue', 'net_sales', 'total_sales', 'sales', 'monthly_revenue', 'gross_sales'])
    );
    const cogs = toNum(
      pickField(row, ['cogs', 'cost_of_goods_sold', 'cost_of_goods'])
    );
    const grossProfitRaw = toNum(
      pickField(row, ['gross_profit', 'gross_margin_dollars', 'gross_margin'])
    );
    const grossProfit =
      grossProfitRaw !== null
        ? grossProfitRaw
        : revenue !== null && cogs !== null
        ? revenue - cogs
        : null;

    const laborCost = toNum(
      pickField(row, ['labor_cost', 'labor', 'payroll_cost', 'payroll', 'wages'])
    );
    const rentCost = toNum(
      pickField(row, ['rent_cost', 'rent', 'occupancy_cost', 'occupancy', 'lease_cost', 'lease'])
    );
    const otherOpex = toNum(
      pickField(row, ['other_opex', 'other_operating_expenses', 'operating_expenses', 'other_expenses', 'opex'])
    );
    const opIncRaw = toNum(
      pickField(row, [
        'operating_income',
        'operating_profit',
        'ebitda',
        'net_operating_income',
        'net_income',
        'profit',
      ])
    );
    const operatingIncome =
      opIncRaw !== null
        ? opIncRaw
        : grossProfit !== null && laborCost !== null && rentCost !== null
        ? grossProfit - laborCost - rentCost - (otherOpex ?? 0)
        : null;

    const transactions = toNum(
      pickField(row, [
        'transactions',
        'transaction_count',
        'orders',
        'ticket_count',
        'customer_count',
        'cups_sold',
      ])
    );

    monthlyRecords.push({
      storeId,
      month: parsedMonth.label,
      monthIndex: parsedMonth.sortKey,
      monthOfYear: parsedMonth.monthOfYear,
      revenue,
      cogs,
      grossProfit,
      laborCost,
      rentCost,
      otherOpex,
      operatingIncome,
      transactions,
      rawRow: row,
    });
  }

  if (unmatchedPerfStoreIds.size > 0) {
    warnings.push(
      `Monthly_Performance contained Store_ID(s) not present in Store_Profile: ${Array.from(unmatchedPerfStoreIds).join(', ')}.`
    );
  }

  if (monthlyRecords.length === 0) {
    throw new Error(
      `Failed to join Store_Profile and Monthly_Performance on Store_ID: 0 matching monthly observations found.`
    );
  }

  const storeSummaries: StoreSummary[] = profiles.map((profile) => {
    const series = monthlyRecords
      .filter((r) => r.storeId === profile.storeId)
      .sort((a, b) => a.monthIndex - b.monthIndex);

    if (series.length === 0) {
      warnings.push(
        `Store "${profile.storeName}" (${profile.storeId}) has 0 matching rows in Monthly_Performance.`
      );
    }

    const revRows = series.filter((r) => r.revenue !== null);
    const totalRevenue = revRows.reduce((s, r) => s + (r.revenue ?? 0), 0);
    const avgMonthlyRevenue = revRows.length > 0 ? totalRevenue / revRows.length : 0;

    // Only compute component ratios over months where BOTH numerator and revenue are non-null (never substitute 0 for missing data)
    const ratioPct = (
      getter: (r: MonthlyPerformanceRecord) => number | null
    ): number | null => {
      const validPairs = series.filter((r) => getter(r) !== null && r.revenue !== null);
      if (validPairs.length === 0) return null;
      const numSum = validPairs.reduce((s, r) => s + (getter(r) ?? 0), 0);
      const revSum = validPairs.reduce((s, r) => s + (r.revenue ?? 0), 0);
      if (revSum <= 0) return null;
      return Number(((numSum / revSum) * 100).toFixed(1));
    };

    const grossMarginPct = ratioPct((r) => r.grossProfit);
    const laborPctOfRevenue = ratioPct((r) => r.laborCost);
    const rentPctOfRevenue = ratioPct((r) => r.rentCost);
    const operatingMarginPct = ratioPct((r) => r.operatingIncome);

    const txRows = series.filter((r) => r.transactions !== null);
    const totalTx =
      txRows.length > 0
        ? txRows.reduce((s, r) => s + (r.transactions ?? 0), 0)
        : null;
    const avgMonthlyTransactions =
      totalTx !== null && txRows.length > 0 ? Math.round(totalTx / txRows.length) : null;

    const txRevPairs = series.filter(
      (r) => r.transactions !== null && r.transactions > 0 && r.revenue !== null
    );
    const avgTicket =
      txRevPairs.length > 0
        ? Number(
            (
              txRevPairs.reduce((s, r) => s + (r.revenue ?? 0), 0) /
              txRevPairs.reduce((s, r) => s + (r.transactions ?? 0), 0)
            ).toFixed(2)
          )
        : null;

    const revenuePerSqFtAnnualized =
      profile.squareFeet && profile.squareFeet > 0 && avgMonthlyRevenue > 0
        ? Math.round((avgMonthlyRevenue * 12) / profile.squareFeet)
        : null;

    const summerRevs = series.filter(
      (r) => r.monthOfYear !== null && [6, 7, 8].includes(r.monthOfYear) && r.revenue !== null
    );
    const nonSummerRevs = series.filter(
      (r) => r.monthOfYear !== null && ![6, 7, 8].includes(r.monthOfYear) && r.revenue !== null
    );
    let summerVsRestPctDelta: number | null = null;
    if (summerRevs.length > 0 && nonSummerRevs.length > 0) {
      const summerAvg =
        summerRevs.reduce((s, r) => s + (r.revenue ?? 0), 0) / summerRevs.length;
      const restAvg =
        nonSummerRevs.reduce((s, r) => s + (r.revenue ?? 0), 0) / nonSummerRevs.length;
      if (restAvg > 0) {
        summerVsRestPctDelta = Number((((summerAvg - restAvg) / restAvg) * 100).toFixed(1));
      }
    }

    const firstMo = series[0]?.month ?? 'Unavailable';
    const lastMo = series[series.length - 1]?.month ?? 'Unavailable';
    let performanceTag = 'Balanced Operating Profile';
    if (operatingMarginPct !== null) {
      if (operatingMarginPct < 10) {
        performanceTag = 'High-Sales / Margin-Constrained Profile';
      } else if (operatingMarginPct >= 14) {
        performanceTag = 'Margin-Resilient Profile';
      }
    }

    return {
      profile,
      monthCount: series.length,
      dateRangeLabel: series.length > 0 ? `${firstMo} to ${lastMo}` : 'Unavailable',
      totalRevenue,
      avgMonthlyRevenue,
      grossMarginPct,
      laborPctOfRevenue,
      rentPctOfRevenue,
      operatingMarginPct,
      avgMonthlyTransactions,
      avgTicket,
      revenuePerSqFtAnnualized,
      summerVsRestPctDelta,
      performanceTag,
      monthlySeries: series.map(({ monthOfYear: _m, ...rest }) => rest),
    };
  });

  const combinedRevenue = storeSummaries.reduce((s, st) => s + st.totalRevenue, 0);
  const totalObs = storeSummaries.reduce((s, st) => s + st.monthCount, 0);

  const weightedPct = (getter: (st: StoreSummary) => number | null): number | null => {
    const valid = storeSummaries.filter((st) => getter(st) !== null && st.totalRevenue > 0);
    if (valid.length === 0) return null;
    const revSum = valid.reduce((s, st) => s + st.totalRevenue, 0);
    const weighted = valid.reduce((s, st) => s + (getter(st) ?? 0) * st.totalRevenue, 0);
    return Number((weighted / revSum).toFixed(1));
  };

  const allMonths = storeSummaries
    .flatMap((s) => s.monthlySeries)
    .sort((a, b) => a.monthIndex - b.monthIndex);
  const dateRangeLabel =
    allMonths.length > 0
      ? `${allMonths[0].month} to ${allMonths[allMonths.length - 1].month}`
      : 'Unavailable';

  return {
    fileName: file.name,
    uploadedAt: new Date().toISOString(),
    sheetNames,
    storeProfileColumns,
    monthlyPerformanceColumns,
    stores: storeSummaries,
    portfolioTotals: {
      storeCount: storeSummaries.length,
      observationCount: totalObs,
      dateRangeLabel,
      combinedRevenue,
      avgStoreMonthlyRevenue:
        storeSummaries.length > 0
          ? storeSummaries.reduce((s, st) => s + st.avgMonthlyRevenue, 0) / storeSummaries.length
          : 0,
      weightedGrossMarginPct: weightedPct((s) => s.grossMarginPct),
      weightedLaborPct: weightedPct((s) => s.laborPctOfRevenue),
      weightedRentPct: weightedPct((s) => s.rentPctOfRevenue),
      weightedOperatingMarginPct: weightedPct((s) => s.operatingMarginPct),
    },
    existingStoreCensus: {},
    warnings,
  };
}
