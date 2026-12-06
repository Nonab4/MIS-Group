import { CRITERIA_BY_ID } from './dssCatalog.ts';
import type {
  CityCensusRecord,
  CriterionAuditCell,
  CriterionConfig,
  InternalWorkbookData,
  PopulationTargetBand,
  RankedCityResult,
  ScoringResult,
  StrategyId,
} from './dssTypes.ts';

export function getRawMetricValue(
  record: CityCensusRecord,
  criterionId: string,
  internalData: InternalWorkbookData | null
): { value: number | null; moe: number | null; unavailableReason: string | null } {
  if (criterionId === 'target_population_fit') {
    const pop = record.metrics['total_population'];
    return {
      value: pop?.value ?? null,
      moe: pop?.moe ?? null,
      unavailableReason: pop?.unavailableReason ?? null,
    };
  }

  if (criterionId === 'internal_rent_ratio') {
    if (!internalData || internalData.stores.length === 0) {
      return {
        value: null,
        moe: null,
        unavailableReason: 'Requires uploaded internal workbook.',
      };
    }
    const cityRent = record.metrics['median_gross_rent']?.value ?? null;
    if (cityRent === null) {
      return {
        value: null,
        moe: null,
        unavailableReason:
          record.metrics['median_gross_rent']?.unavailableReason ?? 'Candidate rent unavailable.',
      };
    }
    const storeRents = internalData.stores
      .map(
        (s) =>
          internalData.existingStoreCensus[s.profile.storeId]?.metrics['median_gross_rent']
            ?.value ?? null
      )
      .filter((v): v is number => v !== null && v > 0);

    if (storeRents.length === 0) {
      return {
        value: null,
        moe: null,
        unavailableReason: 'Existing store city Census rent data not yet fetched.',
      };
    }
    const meanStoreRent = storeRents.reduce((a, b) => a + b, 0) / storeRents.length;
    return {
      value: Number((cityRent / meanStoreRent).toFixed(2)),
      moe: null,
      unavailableReason: null,
    };
  }

  if (criterionId === 'internal_labor_ratio') {
    if (!internalData || internalData.stores.length === 0) {
      return {
        value: null,
        moe: null,
        unavailableReason: 'Requires uploaded internal workbook.',
      };
    }
    const cityEarn = record.metrics['qwi_foodservice_earnings']?.value ?? null;
    if (cityEarn === null) {
      return {
        value: null,
        moe: null,
        unavailableReason:
          record.metrics['qwi_foodservice_earnings']?.unavailableReason ??
          'Candidate county QWI earnings unavailable.',
      };
    }
    const storeEarns = internalData.stores
      .map(
        (s) =>
          internalData.existingStoreCensus[s.profile.storeId]?.metrics[
            'qwi_foodservice_earnings'
          ]?.value ?? null
      )
      .filter((v): v is number => v !== null && v > 0);

    if (storeEarns.length === 0) {
      return {
        value: null,
        moe: null,
        unavailableReason: 'Existing store county QWI earnings not yet fetched.',
      };
    }
    const meanStoreEarn = storeEarns.reduce((a, b) => a + b, 0) / storeEarns.length;
    return {
      value: Number((cityEarn / meanStoreEarn).toFixed(2)),
      moe: null,
      unavailableReason: null,
    };
  }

  const datum = record.metrics[criterionId];
  if (!datum) {
    return { value: null, moe: null, unavailableReason: 'Metric not retrieved.' };
  }
  return {
    value: datum.value,
    moe: datum.moe,
    unavailableReason: datum.unavailableReason,
  };
}

export function isMoeOverlapping(
  valA: number | null,
  moeA: number | null,
  valB: number | null,
  moeB: number | null
): boolean {
  if (valA === null || valB === null || moeA === null || moeB === null) {
    return false;
  }
  const combinedMoe = Math.sqrt(moeA * moeA + moeB * moeB);
  return Math.abs(valA - valB) <= combinedMoe;
}

function evaluateInternalReadiness(
  internalData: InternalWorkbookData | null
): ScoringResult['internalReadiness'] {
  if (!internalData || internalData.stores.length === 0) {
    return {
      workbookLoaded: false,
      storeCensusLoaded: false,
      storeCount: 0,
      missingStoreCities: [],
      message:
        'Internal store workbook has not been loaded. Rankings reflect external Census data only and are labeled provisional until internal benchmarks are connected.',
    };
  }

  const missingStoreCities = internalData.stores
    .filter((s) => !internalData.existingStoreCensus[s.profile.storeId])
    .map((s) => `${s.profile.storeName} (${s.profile.city}, ${s.profile.state})`);

  if (missingStoreCities.length > 0) {
    return {
      workbookLoaded: true,
      storeCensusLoaded: false,
      storeCount: internalData.stores.length,
      missingStoreCities,
      message: `Census baselines are still missing for existing store market(s): ${missingStoreCities.join('; ')}. Validate your Census API key in Step 1 to complete internal-external benchmarking.`,
    };
  }

  return {
    workbookLoaded: true,
    storeCensusLoaded: true,
    storeCount: internalData.stores.length,
    missingStoreCities: [],
    message: null,
  };
}

function computeCityInternalBenchmark(
  rec: CityCensusRecord,
  internalData: InternalWorkbookData | null
): RankedCityResult['internalBenchmark'] {
  if (!internalData || internalData.stores.length === 0) {
    return {
      rentRatioVsStores: null,
      laborRatioVsStores: null,
      incomeRatioVsStores: null,
      closestAnalogStore: null,
      analogSummary: null,
    };
  }

  const storeEntries = internalData.stores
    .map((s) => ({
      store: s,
      census: internalData.existingStoreCensus[s.profile.storeId],
    }))
    .filter((e) => Boolean(e.census));

  if (storeEntries.length === 0) {
    return {
      rentRatioVsStores: null,
      laborRatioVsStores: null,
      incomeRatioVsStores: null,
      closestAnalogStore: null,
      analogSummary: null,
    };
  }

  const avgMetric = (key: string): number | null => {
    const vals = storeEntries
      .map((e) => e.census?.metrics[key]?.value ?? null)
      .filter((v): v is number => v !== null && v > 0);
    return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };

  const candRent = rec.metrics['median_gross_rent']?.value ?? null;
  const candEarn = rec.metrics['qwi_foodservice_earnings']?.value ?? null;
  const candIncome = rec.metrics['median_hh_income']?.value ?? null;
  const candPop = rec.metrics['total_population']?.value ?? null;

  const meanStoreRent = avgMetric('median_gross_rent');
  const meanStoreEarn = avgMetric('qwi_foodservice_earnings');
  const meanStoreIncome = avgMetric('median_hh_income');

  const rentRatioVsStores =
    candRent !== null && meanStoreRent ? Number((candRent / meanStoreRent).toFixed(2)) : null;
  const laborRatioVsStores =
    candEarn !== null && meanStoreEarn ? Number((candEarn / meanStoreEarn).toFixed(2)) : null;
  const incomeRatioVsStores =
    candIncome !== null && meanStoreIncome
      ? Number((candIncome / meanStoreIncome).toFixed(2))
      : null;

  // Most comparable existing store by normalized Euclidean distance on Population + Income + Rent
  let closestStore = storeEntries[0];
  let bestDist = Infinity;

  for (const entry of storeEntries) {
    const sPop = entry.census?.metrics['total_population']?.value ?? null;
    const sInc = entry.census?.metrics['median_hh_income']?.value ?? null;
    const sRent = entry.census?.metrics['median_gross_rent']?.value ?? null;

    let dist = 0;
    let dims = 0;
    if (candPop && sPop) {
      dist += Math.pow((candPop - sPop) / Math.max(candPop, sPop), 2);
      dims++;
    }
    if (candIncome && sInc) {
      dist += Math.pow((candIncome - sInc) / Math.max(candIncome, sInc), 2);
      dims++;
    }
    if (candRent && sRent) {
      dist += Math.pow((candRent - sRent) / Math.max(candRent, sRent), 2);
      dims++;
    }
    if (dims > 0 && dist < bestDist) {
      bestDist = dist;
      closestStore = entry;
    }
  }

  const st = closestStore.store;
  const analogSummary = `Most comparable existing store: ${st.profile.storeName} (${st.profile.city}, ${st.profile.state}) — ${st.performanceTag}, ${st.operatingMarginPct ?? 'Unavailable'}% operating margin, ${st.rentPctOfRevenue ?? 'Unavailable'}% rent share, ${st.laborPctOfRevenue ?? 'Unavailable'}% labor share.`;

  return {
    rentRatioVsStores,
    laborRatioVsStores,
    incomeRatioVsStores,
    closestAnalogStore: `${st.profile.storeName} (${st.profile.city}, ${st.profile.state})`,
    analogSummary,
  };
}

export function computeDSSScoring(params: {
  cityRecords: CityCensusRecord[];
  criteria: CriterionConfig[];
  populationBand: PopulationTargetBand;
  internalData: InternalWorkbookData | null;
  strategyId: StrategyId;
}): ScoringResult {
  const { cityRecords, criteria, populationBand, internalData } = params;
  const activeCriteria = criteria.filter((c) => c.enabled);
  const configuredWeightSum =
    Math.round(activeCriteria.reduce((acc, c) => acc + c.weight, 0) * 100) / 100;
  const internalReadiness = evaluateInternalReadiness(internalData);

  const blockedResult = (
    blockReason: string,
    remainingWeightSum = 0,
    comparableCriterionIds: string[] = [],
    excludedCriteria: ScoringResult['excludedCriteria'] = []
  ): ScoringResult => ({
    status: 'blocked',
    recommendationStatus: 'blocked',
    blockReason,
    internalReadiness,
    configuredWeightSum,
    remainingWeightSum,
    comparableCriterionIds,
    excludedCriteria,
    rankedCities: [],
    narrowMarginAdvisory: {
      isNarrow: false,
      scoreGap: null,
      overlappingMoeCriteriaCount: 0,
      message: null,
    },
  });

  if (cityRecords.length < 2) {
    return blockedResult(
      'Select at least 2 candidate cities in Washington, Oregon, or Idaho with verified Census data to calculate comparative Min-Max rankings.'
    );
  }

  if (Math.abs(configuredWeightSum - 100) > 0.05) {
    return blockedResult(
      `Active criteria weights currently sum to ${configuredWeightSum.toFixed(1)}%. Weights must equal exactly 100% before ranking.`
    );
  }

  const comparableCriteria: CriterionConfig[] = [];
  const excludedCriteria: ScoringResult['excludedCriteria'] = [];

  for (const crit of activeCriteria) {
    const def = CRITERIA_BY_ID[crit.criterionId];
    const missingCities: string[] = [];
    for (const rec of cityRecords) {
      const raw = getRawMetricValue(rec, crit.criterionId, internalData);
      if (raw.value === null || Number.isNaN(raw.value)) {
        missingCities.push(`${rec.city.cityName} (${raw.unavailableReason || 'Unavailable'})`);
      }
    }
    if (missingCities.length > 0) {
      excludedCriteria.push({
        criterionId: crit.criterionId,
        label: def?.label ?? crit.criterionId,
        weight: crit.weight,
        reason: `Excluded across all cities for apples-to-apples comparability: unavailable in ${missingCities.join('; ')}.`,
      });
    } else {
      comparableCriteria.push(crit);
    }
  }

  const remainingWeightSum =
    Math.round(comparableCriteria.reduce((acc, c) => acc + c.weight, 0) * 100) / 100;

  if (comparableCriteria.length < 2 || remainingWeightSum <= 0) {
    return blockedResult(
      remainingWeightSum <= 0
        ? 'Remaining comparable criteria weights equal 0%. Adjust weights or remove criteria with unavailable data.'
        : `Insufficient comparable data: only ${comparableCriteria.length} comparable criterion remains across all selected cities (minimum 2 required).`,
      remainingWeightSum,
      comparableCriteria.map((c) => c.criterionId),
      excludedCriteria
    );
  }

  const cityCellsMap: Record<string, Record<string, CriterionAuditCell>> = {};
  for (const rec of cityRecords) {
    cityCellsMap[rec.city.id] = {};
  }

  for (const exc of excludedCriteria) {
    const critCfg = activeCriteria.find((c) => c.criterionId === exc.criterionId)!;
    const def = CRITERIA_BY_ID[exc.criterionId];
    for (const rec of cityRecords) {
      const raw = getRawMetricValue(rec, exc.criterionId, internalData);
      cityCellsMap[rec.city.id][exc.criterionId] = {
        criterionId: exc.criterionId,
        label: def?.label ?? exc.criterionId,
        unit: def?.unit ?? '',
        geoLevel: def?.geoLevel ?? 'place',
        polarity: critCfg.polarity,
        rawValue: raw.value,
        rawDiffFromBest: null,
        rawSpreadAcrossCities: null,
        moe: raw.moe,
        normalizedScore: null,
        configuredWeight: critCfg.weight,
        effectiveWeight: 0,
        weightedContribution: null,
        isZeroSpread: false,
        isExcluded: true,
        excludeReason: exc.reason,
        hasOverlappingMoeWithWinner: false,
      };
    }
  }

  for (const crit of comparableCriteria) {
    const def = CRITERIA_BY_ID[crit.criterionId];
    const effectiveWeight = (crit.weight / remainingWeightSum) * 100;
    const rawEntries = cityRecords.map((rec) => ({
      cityId: rec.city.id,
      ...getRawMetricValue(rec, crit.criterionId, internalData),
    }));

    const nums = rawEntries.map((e) => e.value as number);
    const minVal = Math.min(...nums);
    const maxVal = Math.max(...nums);
    const rawSpread = maxVal - minVal;

    if (crit.polarity === 'target_band') {
      const bandMin = Math.min(populationBand.min, populationBand.max);
      const bandMax = Math.max(populationBand.min, populationBand.max);
      const distances = rawEntries.map((e) => {
        const val = e.value as number;
        if (val >= bandMin && val <= bandMax) return 0;
        return val < bandMin ? bandMin - val : val - bandMax;
      });
      const maxDist = Math.max(...distances);

      rawEntries.forEach((entry, idx) => {
        const d = distances[idx];
        const normalizedScore = maxDist === 0 ? 100 : 100 * (1 - d / maxDist);
        const weightedContribution = (effectiveWeight / 100) * normalizedScore;
        cityCellsMap[entry.cityId][crit.criterionId] = {
          criterionId: crit.criterionId,
          label: def?.label ?? crit.criterionId,
          unit: def?.unit ?? '',
          geoLevel: def?.geoLevel ?? 'place',
          polarity: crit.polarity,
          rawValue: entry.value,
          rawDiffFromBest: d,
          rawSpreadAcrossCities: rawSpread,
          moe: entry.moe,
          normalizedScore,
          configuredWeight: crit.weight,
          effectiveWeight,
          weightedContribution,
          isZeroSpread: maxDist === 0,
          isExcluded: false,
          excludeReason: null,
          hasOverlappingMoeWithWinner: false,
        };
      });
    } else {
      const zeroSpread = Math.abs(rawSpread) < 1e-9;
      const bestVal = crit.polarity === 'higher' ? maxVal : minVal;

      for (const entry of rawEntries) {
        const val = entry.value as number;
        const normalizedScore = zeroSpread
          ? 50
          : crit.polarity === 'higher'
          ? 100 * ((val - minVal) / rawSpread)
          : 100 * ((maxVal - val) / rawSpread);
        const weightedContribution = (effectiveWeight / 100) * normalizedScore;

        cityCellsMap[entry.cityId][crit.criterionId] = {
          criterionId: crit.criterionId,
          label: def?.label ?? crit.criterionId,
          unit: def?.unit ?? '',
          geoLevel: def?.geoLevel ?? 'place',
          polarity: crit.polarity,
          rawValue: entry.value,
          rawDiffFromBest: val - bestVal,
          rawSpreadAcrossCities: rawSpread,
          moe: entry.moe,
          normalizedScore,
          configuredWeight: crit.weight,
          effectiveWeight,
          weightedContribution,
          isZeroSpread: zeroSpread,
          isExcluded: false,
          excludeReason: null,
          hasOverlappingMoeWithWinner: false,
        };
      }
    }
  }

  const topWeightCriterionId = [...comparableCriteria].sort(
    (a, b) => b.weight - a.weight
  )[0]?.criterionId;

  const preliminary: RankedCityResult[] = cityRecords.map((rec) => {
    const cells = cityCellsMap[rec.city.id];
    const totalScore = comparableCriteria.reduce(
      (sum, c) => sum + (cells[c.criterionId]?.weightedContribution ?? 0),
      0
    );

    const analogNotes: string[] = [];
    const costPressureFlags: string[] = [];

    if (rec.city.marketNote) {
      analogNotes.push(rec.city.marketNote);
    }

    const internalBenchmark = computeCityInternalBenchmark(rec, internalData);
    if (internalBenchmark.analogSummary) {
      analogNotes.push(internalBenchmark.analogSummary);
    }

    if (internalBenchmark.rentRatioVsStores !== null && internalBenchmark.rentRatioVsStores > 1.2) {
      costPressureFlags.push(
        `Residential rent proxy is ${Math.round((internalBenchmark.rentRatioVsStores - 1) * 100)}% above Cascadia Brews' existing store-city mean (not a commercial lease quote).`
      );
    }
    if (internalBenchmark.laborRatioVsStores !== null && internalBenchmark.laborRatioVsStores > 1.15) {
      costPressureFlags.push(
        `County foodservice earnings are ${Math.round((internalBenchmark.laborRatioVsStores - 1) * 100)}% above Cascadia Brews' existing store-county mean.`
      );
    }

    return {
      city: rec.city,
      rank: 1,
      isTied: false,
      totalScore,
      cells,
      analogNotes,
      costPressureFlags,
      internalBenchmark,
    };
  });

  preliminary.sort((a, b) => {
    if (Math.abs(b.totalScore - a.totalScore) > 0.05) {
      return b.totalScore - a.totalScore;
    }
    const aTop = topWeightCriterionId
      ? a.cells[topWeightCriterionId]?.normalizedScore ?? 0
      : 0;
    const bTop = topWeightCriterionId
      ? b.cells[topWeightCriterionId]?.normalizedScore ?? 0
      : 0;
    return bTop - aTop;
  });

  for (let i = 0; i < preliminary.length; i++) {
    if (i > 0 && Math.abs(preliminary[i].totalScore - preliminary[i - 1].totalScore) <= 0.05) {
      preliminary[i].rank = preliminary[i - 1].rank;
      preliminary[i].isTied = true;
      preliminary[i - 1].isTied = true;
    } else {
      preliminary[i].rank = i + 1;
    }
  }

  let overlappingMoeCriteriaCount = 0;
  if (preliminary.length >= 2) {
    const winner = preliminary[0];
    const runnerUp = preliminary[1];
    for (const crit of comparableCriteria) {
      const wCell = winner.cells[crit.criterionId];
      const rCell = runnerUp.cells[crit.criterionId];
      if (
        wCell &&
        rCell &&
        isMoeOverlapping(wCell.rawValue, wCell.moe, rCell.rawValue, rCell.moe)
      ) {
        rCell.hasOverlappingMoeWithWinner = true;
        wCell.hasOverlappingMoeWithWinner = true;
        overlappingMoeCriteriaCount++;
      }
    }
  }

  const scoreGap =
    preliminary.length >= 2
      ? Math.abs(preliminary[0].totalScore - preliminary[1].totalScore)
      : null;

  const isNarrow =
    preliminary.length >= 2 &&
    ((scoreGap !== null && scoreGap < 5.0) ||
      overlappingMoeCriteriaCount >= Math.ceil(comparableCriteria.length / 2));

  let advisoryMessage: string | null = null;
  if (preliminary.length >= 2 && isNarrow) {
    advisoryMessage =
      scoreGap !== null && scoreGap < 5.0
        ? `Narrow score separation (${scoreGap.toFixed(1)} pts between #1 and #2) with ${overlappingMoeCriteriaCount} comparable Census criteria showing overlapping 90% margins of error. Treat this relative ranking as directional rather than statistically conclusive.`
        : `${overlappingMoeCriteriaCount} of ${comparableCriteria.length} comparable criteria have overlapping 90% Census margins of error between top candidates. Verify site-level commercial lease and traffic data before final commitment.`;
  }

  const recommendationStatus =
    internalReadiness.workbookLoaded && internalReadiness.storeCensusLoaded
      ? 'complete'
      : 'provisional_external_only';

  return {
    status: 'ready',
    recommendationStatus,
    blockReason: null,
    internalReadiness,
    configuredWeightSum,
    remainingWeightSum,
    comparableCriterionIds: comparableCriteria.map((c) => c.criterionId),
    excludedCriteria,
    rankedCities: preliminary,
    narrowMarginAdvisory: {
      isNarrow,
      scoreGap,
      overlappingMoeCriteriaCount,
      message: advisoryMessage,
    },
  };
}
