import type { GeoLevel } from '../../shared/dssTypes.ts';

export function formatCurrency(val: number | null, decimals = 0): string {
  if (val === null || Number.isNaN(val)) return 'Unavailable';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatNumber(val: number | null, decimals = 0): string {
  if (val === null || Number.isNaN(val)) return 'Unavailable';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatCriterionValue(criterionId: string, val: number | null): string {
  if (val === null || Number.isNaN(val)) return 'Unavailable';
  switch (criterionId) {
    case 'median_hh_income':
    case 'median_gross_rent':
    case 'qwi_foodservice_earnings':
      return formatCurrency(val, 0);
    case 'bachelors_pct':
    case 'drove_alone_pct':
    case 'non_overlapping_pop_growth':
    case 'pep_county_pop_growth':
      return `${val > 0 && criterionId.includes('growth') ? '+' : ''}${val.toFixed(1)}%`;
    case 'mean_commute_min':
      return `${val.toFixed(1)} min`;
    case 'median_age':
      return `${val.toFixed(1)} yrs`;
    case 'coffee_bars_per_10k':
      return `${val.toFixed(2)} / 10k`;
    case 'internal_rent_ratio':
    case 'internal_labor_ratio':
      return `${val.toFixed(2)}x`;
    default:
      return formatNumber(val, 0);
  }
}

export function formatMoeValue(criterionId: string, moe: number | null): string | null {
  if (moe === null || Number.isNaN(moe)) return null;
  switch (criterionId) {
    case 'median_hh_income':
    case 'median_gross_rent':
      return `±${formatCurrency(moe, 0)}`;
    case 'bachelors_pct':
    case 'drove_alone_pct':
    case 'non_overlapping_pop_growth':
      return `±${moe.toFixed(1)}%`;
    case 'mean_commute_min':
    case 'median_age':
      return `±${moe.toFixed(1)}`;
    default:
      return `±${formatNumber(moe, 0)}`;
  }
}

export function formatGeoLevelLabel(geo: GeoLevel): string {
  switch (geo) {
    case 'place':
      return 'City (Census Place)';
    case 'county':
      return 'County';
    case 'multi_county_combined':
      return 'County / Multi-County';
    case 'internal_external_benchmark':
      return 'Internal-External Index';
  }
}
