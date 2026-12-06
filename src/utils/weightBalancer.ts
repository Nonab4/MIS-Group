import { CRITERIA_BY_ID } from '../../shared/dssCatalog.ts';
import type { CriterionConfig, CriterionDefinition } from '../../shared/dssTypes.ts';

export const ALLOCATION_COLORS = [
  '#1E4D3B', // Deep Forest
  '#9E542A', // Terracotta Bark
  '#385978', // Pacific Slate
  '#5C6B57', // Lichen Sage
  '#593A31', // Espresso Roast
  '#2F6B60', // Cascade Pine
  '#8A6A2F', // Harvest Ochre
  '#6C526D', // Wild Huckleberry
  '#46616D', // Fjord Slate
  '#7A4B4B', // Red Cedar
  '#4E6342', // Moss Canopy
  '#7D5B3B', // Roasted Chestnut
  '#4D5573', // Twilight Indigo
  '#3E6975', // Puget Teal
  '#6B4C62', // Blackberry Stain
] as const;

export interface WeightActionResult {
  criteria: CriterionConfig[];
  lockedIds: string[];
  notice: string | null;
  restricted: boolean;
}

export function roundToTenth(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10) / 10;
}

export function getActiveWeightSum(criteria: CriterionConfig[]): number {
  const sum = criteria
    .filter((c) => c.enabled)
    .reduce((acc, c) => acc + (Number.isFinite(c.weight) ? c.weight : 0), 0);
  return roundToTenth(sum);
}

/**
 * Distributes `targetTotal` (in percentage points, 0..100) across `items`
 * proportionally to their current weights (or equally if all current weights are 0),
 * using Largest Remainder apportionment in tenths (0.1%) so the sum is exact.
 */
export function distributeInTenths(
  items: Array<{ id: string; weight: number }>,
  targetTotal: number
): Record<string, number> {
  const result: Record<string, number> = {};
  if (items.length === 0) return result;

  const targetUnits = Math.max(0, Math.round(targetTotal * 10));
  if (targetUnits === 0) {
    for (const item of items) {
      result[item.id] = 0;
    }
    return result;
  }

  const positiveWeights = items.map((item) => Math.max(0, item.weight));
  const currentSum = positiveWeights.reduce((acc, w) => acc + w, 0);

  const exactUnits = items.map((_, idx) =>
    currentSum <= 1e-9
      ? targetUnits / items.length
      : (positiveWeights[idx] / currentSum) * targetUnits
  );

  let floors = exactUnits.map((val) => Math.floor(val + 1e-9));
  let floorSum = floors.reduce((acc, f) => acc + f, 0);
  if (floorSum > targetUnits) {
    floors = exactUnits.map((val) => Math.floor(val));
    floorSum = floors.reduce((acc, f) => acc + f, 0);
  }

  const remainderUnits = Math.max(0, targetUnits - floorSum);

  const rankedIndices = items
    .map((item, idx) => ({
      idx,
      frac: exactUnits[idx] - floors[idx],
      baseWeight: positiveWeights[idx],
      id: item.id,
    }))
    .sort((a, b) => {
      if (Math.abs(b.frac - a.frac) > 1e-9) return b.frac - a.frac;
      if (Math.abs(b.baseWeight - a.baseWeight) > 1e-9) return b.baseWeight - a.baseWeight;
      return a.idx - b.idx;
    });

  for (let i = 0; i < remainderUnits; i++) {
    const targetIdx = rankedIndices[i % rankedIndices.length].idx;
    floors[targetIdx] += 1;
  }

  items.forEach((item, idx) => {
    result[item.id] = floors[idx] / 10;
  });

  return result;
}

export function rebalanceUnlockedTo100(params: {
  criteria: CriterionConfig[];
  lockedIds: string[];
}): WeightActionResult {
  const { criteria, lockedIds } = params;
  const active = criteria.filter((c) => c.enabled);
  if (active.length === 0) {
    return {
      criteria,
      lockedIds,
      notice: 'Add at least two active criteria to build a 100% weighting.',
      restricted: true,
    };
  }

  const lockedSet = new Set(lockedIds);
  const lockedActive = active.filter((c) => lockedSet.has(c.criterionId));
  const unlockedActive = active.filter((c) => !lockedSet.has(c.criterionId));
  const lockedSum = roundToTenth(lockedActive.reduce((s, c) => s + c.weight, 0));

  if (lockedSum > 100.05) {
    return {
      criteria,
      lockedIds,
      notice: `Locked criteria sum to ${lockedSum.toFixed(1)}%, exceeding 100%. Unlock a criterion to rebalance.`,
      restricted: true,
    };
  }

  if (unlockedActive.length === 0) {
    const isBalanced = Math.abs(lockedSum - 100) < 0.05;
    return {
      criteria,
      lockedIds,
      notice: isBalanced
        ? null
        : `All active criteria are locked at ${lockedSum.toFixed(1)}%. Unlock at least one criterion to auto-balance to 100%.`,
      restricted: !isBalanced,
    };
  }

  const targetUnlocked = Math.max(0, roundToTenth(100 - lockedSum));
  const allocated = distributeInTenths(
    unlockedActive.map((c) => ({ id: c.criterionId, weight: c.weight })),
    targetUnlocked
  );

  const nextCriteria = criteria.map((c) => {
    if (!c.enabled || lockedSet.has(c.criterionId)) return c;
    return {
      ...c,
      weight: allocated[c.criterionId] ?? 0,
    };
  });

  return {
    criteria: nextCriteria,
    lockedIds,
    notice: null,
    restricted: false,
  };
}

export function adjustCriterionWeight(params: {
  criteria: CriterionConfig[];
  lockedIds: string[];
  criterionId: string;
  requestedWeight: number;
  autoBalance: boolean;
}): WeightActionResult {
  const { criteria, lockedIds, criterionId, requestedWeight, autoBalance } = params;
  const target = criteria.find((c) => c.criterionId === criterionId && c.enabled);
  if (!target) {
    return { criteria, lockedIds, notice: null, restricted: false };
  }

  const label = CRITERIA_BY_ID[criterionId]?.shortLabel || criterionId;
  const lockedSet = new Set(lockedIds);

  if (lockedSet.has(criterionId)) {
    return {
      criteria,
      lockedIds,
      notice: `${label} is locked at ${target.weight}%. Unlock it first to adjust its weight.`,
      restricted: true,
    };
  }

  const active = criteria.filter((c) => c.enabled);
  const otherLocked = active.filter(
    (c) => c.criterionId !== criterionId && lockedSet.has(c.criterionId)
  );
  const otherUnlocked = active.filter(
    (c) => c.criterionId !== criterionId && !lockedSet.has(c.criterionId)
  );

  const lockedSum = roundToTenth(otherLocked.reduce((s, c) => s + c.weight, 0));
  const maxAvailable = Math.max(0, roundToTenth(100 - lockedSum));
  const sanitized = Math.max(0, roundToTenth(Number.isFinite(requestedWeight) ? requestedWeight : 0));

  if (!autoBalance) {
    if (sanitized > maxAvailable) {
      const nextCriteria = criteria.map((c) =>
        c.criterionId === criterionId ? { ...c, weight: maxAvailable } : c
      );
      return {
        criteria: nextCriteria,
        lockedIds,
        notice:
          lockedSum > 0
            ? `Capped ${label} at ${maxAvailable}% — locked criteria reserve ${lockedSum}%.`
            : `Capped ${label} at 100%.`,
        restricted: true,
      };
    }
    const nextCriteria = criteria.map((c) =>
      c.criterionId === criterionId ? { ...c, weight: sanitized } : c
    );
    return { criteria: nextCriteria, lockedIds, notice: null, restricted: false };
  }

  // Auto-Balance ON
  if (otherUnlocked.length === 0) {
    // Only unlocked criterion in the set
    if (Math.abs(sanitized - maxAvailable) > 0.05) {
      const nextCriteria = criteria.map((c) =>
        c.criterionId === criterionId ? { ...c, weight: maxAvailable } : c
      );
      const reason =
        active.length === 1
          ? `Single active criterion stays at 100% while Auto-Balance is on. Add another variable to split weights.`
          : `All other criteria are locked (${lockedSum}%). Unlock another criterion to change ${label} from ${maxAvailable}%.`;
      return {
        criteria: nextCriteria,
        lockedIds,
        notice: reason,
        restricted: true,
      };
    }
    return { criteria, lockedIds, notice: null, restricted: false };
  }

  let applied = sanitized;
  let notice: string | null = null;
  let restricted = false;

  if (sanitized > maxAvailable) {
    applied = maxAvailable;
    restricted = true;
    notice =
      lockedSum > 0
        ? `Capped ${label} at ${maxAvailable}% — locked criteria reserve ${lockedSum}% of the 100% total.`
        : `Capped ${label} at 100%.`;
  }

  const remainingForOtherUnlocked = Math.max(0, roundToTenth(maxAvailable - applied));
  const redistributed = distributeInTenths(
    otherUnlocked.map((c) => ({ id: c.criterionId, weight: c.weight })),
    remainingForOtherUnlocked
  );

  const nextCriteria = criteria.map((c) => {
    if (!c.enabled) return c;
    if (c.criterionId === criterionId) {
      return { ...c, weight: applied };
    }
    if (lockedSet.has(c.criterionId)) {
      return c;
    }
    return {
      ...c,
      weight: redistributed[c.criterionId] ?? 0,
    };
  });

  return {
    criteria: nextCriteria,
    lockedIds,
    notice,
    restricted,
  };
}

export function addCriterionWithBalance(params: {
  criteria: CriterionConfig[];
  lockedIds: string[];
  def: CriterionDefinition;
  autoBalance: boolean;
}): WeightActionResult {
  const { criteria, lockedIds, def, autoBalance } = params;
  const active = criteria.filter((c) => c.enabled);
  const currentSum = getActiveWeightSum(criteria);
  const slack = Math.max(0, roundToTenth(100 - currentSum));
  const initialWeight = active.length === 0 ? (autoBalance ? 100 : 0) : autoBalance ? slack : 0;

  const existing = criteria.find((c) => c.criterionId === def.id);
  let nextCriteria: CriterionConfig[];
  if (existing) {
    nextCriteria = criteria.map((c) =>
      c.criterionId === def.id ? { ...c, enabled: true, weight: initialWeight } : c
    );
  } else {
    nextCriteria = [
      ...criteria,
      {
        criterionId: def.id,
        enabled: true,
        polarity: def.defaultPolarity,
        weight: initialWeight,
        relevanceNote: def.businessContext,
      },
    ];
  }

  if (autoBalance && getActiveWeightSum(nextCriteria) !== 100) {
    return rebalanceUnlockedTo100({ criteria: nextCriteria, lockedIds });
  }

  const notice =
    active.length > 0 && initialWeight === 0
      ? `Added ${def.shortLabel} at 0%. Adjust its slider or input to allocate weight.`
      : null;

  return {
    criteria: nextCriteria,
    lockedIds,
    notice,
    restricted: false,
  };
}

export function removeCriterionWithBalance(params: {
  criteria: CriterionConfig[];
  lockedIds: string[];
  criterionId: string;
  autoBalance: boolean;
}): WeightActionResult {
  const { criteria, lockedIds, criterionId, autoBalance } = params;
  const nextCriteria = criteria.filter((c) => c.criterionId !== criterionId);
  const nextLocked = lockedIds.filter((id) => id !== criterionId);

  if (!autoBalance || nextCriteria.filter((c) => c.enabled).length === 0) {
    return {
      criteria: nextCriteria,
      lockedIds: nextLocked,
      notice: null,
      restricted: false,
    };
  }

  return rebalanceUnlockedTo100({
    criteria: nextCriteria,
    lockedIds: nextLocked,
  });
}
