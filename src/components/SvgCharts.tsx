import React, { useState } from 'react';
import { CRITERIA_BY_ID } from '../../shared/dssCatalog.ts';
import type {
  CityCensusRecord,
  ScoringResult,
  StoreSummary,
} from '../../shared/dssTypes.ts';
import { formatCriterionValue, formatCurrency, formatMoeValue, formatNumber } from '../utils/formatters.ts';

const CITY_COLORS = ['#1E4D3B', '#6B3E26', '#A17449'];

export const GroupedCriteriaBarChart: React.FC<{
  scoring: ScoringResult;
  cityRecords: CityCensusRecord[];
}> = ({ scoring, cityRecords }) => {
  const [hovered, setHovered] = useState<{
    cityLabel: string;
    criterionLabel: string;
    norm: number;
    rawFormatted: string;
    moeFormatted: string | null;
  } | null>(null);

  if (scoring.status !== 'ready') {
    return (
      <div className="p-6 border border-[#E2D9CC] bg-[#FAF7F2] rounded-lg text-sm text-[#6A5A50]">
        {scoring.blockReason || 'Select at least 2 cities with valid weights to inspect normalized criterion bars.'}
      </div>
    );
  }

  const criterionIds = scoring.comparableCriterionIds;
  const cities = scoring.rankedCities;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 text-xs text-[#4B382F]">
          {cities.map((c, idx) => (
            <div key={c.city.id} className="flex items-center gap-2">
              <span
                className="inline-block w-3 h-3 rounded-sm shrink-0"
                style={{ backgroundColor: CITY_COLORS[idx % CITY_COLORS.length] }}
              />
              <span className="font-medium">
                #{c.rank} {c.city.cityName}, {c.city.stateAbbr}
              </span>
            </div>
          ))}
        </div>
        {hovered ? (
          <div className="text-xs tabular-nums text-[#241712] bg-[#F2EDE4] px-3 py-1 rounded border border-[#E2D9CC]">
            {hovered.cityLabel} · {hovered.criterionLabel}: {hovered.norm.toFixed(1)}/100 ({hovered.rawFormatted}
            {hovered.moeFormatted ? ` ${hovered.moeFormatted}` : ''})
          </div>
        ) : (
          <div className="text-xs text-[#6A5A50]">
            Hover any bar for estimate, 90% margin of error, and relative score (0–100)
          </div>
        )}
      </div>

      <div className="space-y-4">
        {criterionIds.map((cid) => {
          const def = CRITERIA_BY_ID[cid];
          return (
            <div key={cid} className="border-t border-[#E2D9CC] pt-3 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#241712]">
                  {def?.label || cid}
                </span>
                <span className="text-[11px] text-[#6A5A50]">
                  {def?.unit} · {def?.geoLevel === 'place' ? 'City' : def?.geoLevel === 'internal_external_benchmark' ? 'Store Benchmark' : 'County'}
                </span>
              </div>
              <div className="space-y-1.5">
                {cities.map((rc, idx) => {
                  const cell = rc.cells[cid];
                  const norm = cell?.normalizedScore ?? 0;
                  const rawStr = formatCriterionValue(cid, cell?.rawValue ?? null);
                  const moeStr = formatMoeValue(cid, cell?.moe ?? null);
                  const rec = cityRecords.find((r) => r.city.id === rc.city.id);
                  const cityLabel = `${rec?.city.cityName ?? rc.city.cityName}, ${rc.city.stateAbbr}`;

                  return (
                    <div
                      key={rc.city.id}
                      onMouseEnter={() =>
                        setHovered({
                          cityLabel,
                          criterionLabel: def?.shortLabel || cid,
                          norm,
                          rawFormatted: rawStr,
                          moeFormatted: moeStr,
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                      className="grid grid-cols-1 sm:grid-cols-[120px_1fr_148px] items-center gap-1.5 sm:gap-3 text-xs group cursor-default"
                    >
                      <div className="flex items-center justify-between sm:block">
                        <span className="truncate text-[#4B382F] font-medium">
                          {rc.city.cityName}
                        </span>
                        <span className="sm:hidden tabular-nums text-[11px] text-[#241712]">
                          {rawStr}
                        </span>
                      </div>
                      <div className="h-4 sm:h-5 bg-[#F2EDE4] rounded-sm overflow-hidden border border-[#E2D9CC]/70 relative">
                        <div
                          className="h-full transition-all duration-150"
                          style={{
                            width: `${Math.max(2, Math.min(100, norm))}%`,
                            backgroundColor: CITY_COLORS[idx % CITY_COLORS.length],
                          }}
                        />
                      </div>
                      <span className="hidden sm:block text-right tabular-nums text-[11px] text-[#241712] whitespace-nowrap">
                        {rawStr}
                        {moeStr ? <span className="text-[#6A5A50]"> {moeStr}</span> : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const InternalMonthlyTrendChart: React.FC<{
  stores: StoreSummary[];
}> = ({ stores }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (stores.length === 0) return null;

  const allMonths = Array.from(
    new Set(stores.flatMap((s) => s.monthlySeries.map((m) => m.month)))
  ).sort();

  if (allMonths.length === 0) return null;

  const width = 760;
  const height = 240;
  const padL = 62;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxRev = Math.max(
    1000,
    ...stores.flatMap((s) => s.monthlySeries.map((m) => m.revenue ?? 0))
  );
  const minRev = 0;

  const xPos = (idx: number) =>
    allMonths.length <= 1 ? padL + innerW / 2 : padL + (idx / (allMonths.length - 1)) * innerW;
  const yPos = (val: number) =>
    padT + innerH - ((val - minRev) / (maxRev - minRev)) * innerH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxRev * t));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-5 text-xs text-[#4B382F]">
          {stores.map((st, idx) => (
            <div key={st.profile.storeId} className="flex items-center gap-2">
              <span
                className="inline-block w-3 h-0.5"
                style={{
                  backgroundColor: CITY_COLORS[idx % CITY_COLORS.length],
                  height: '3px',
                }}
              />
              <span className="font-medium">
                {st.profile.storeName} ({st.profile.city}, {st.profile.state})
              </span>
            </div>
          ))}
        </div>
        {hoverIdx !== null && (
          <div className="text-xs tabular-nums bg-[#F2EDE4] border border-[#E2D9CC] px-3 py-1 rounded text-[#241712]">
            {allMonths[hoverIdx]} ·{' '}
            {stores
              .map((st) => {
                const pt = st.monthlySeries.find((m) => m.month === allMonths[hoverIdx]);
                return `${st.profile.city}: ${formatCurrency(pt?.revenue ?? null)}`;
              })
              .join(' | ')}
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto"
          role="img"
          aria-label="Internal store monthly revenue trend"
        >
          {yTicks.map((tick) => {
            const y = yPos(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#E2D9CC"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#6A5A50] text-[10px] tabular-nums"
                >
                  ${Math.round(tick / 1000)}k
                </text>
              </g>
            );
          })}

          {allMonths.map((mo, idx) => {
            if (idx % 3 !== 0 && idx !== allMonths.length - 1) return null;
            return (
              <text
                key={mo}
                x={xPos(idx)}
                y={height - 10}
                textAnchor="middle"
                className="fill-[#6A5A50] text-[10px] tabular-nums"
              >
                {mo}
              </text>
            );
          })}

          {stores.map((st, sIdx) => {
            const color = CITY_COLORS[sIdx % CITY_COLORS.length];
            const pts = allMonths
              .map((mo, idx) => {
                const row = st.monthlySeries.find((m) => m.month === mo);
                if (!row || row.revenue === null) return null;
                return `${xPos(idx)},${yPos(row.revenue)}`;
              })
              .filter(Boolean)
              .join(' ');

            return (
              <g key={st.profile.storeId}>
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth={2.25}
                  points={pts}
                />
                {allMonths.map((mo, idx) => {
                  const row = st.monthlySeries.find((m) => m.month === mo);
                  if (!row || row.revenue === null) return null;
                  return (
                    <circle
                      key={mo}
                      cx={xPos(idx)}
                      cy={yPos(row.revenue)}
                      r={hoverIdx === idx ? 4.5 : 2.5}
                      fill={color}
                    />
                  );
                })}
              </g>
            );
          })}

          {allMonths.map((mo, idx) => (
            <rect
              key={`hover-${mo}`}
              x={xPos(idx) - innerW / Math.max(1, allMonths.length) / 2}
              y={padT}
              width={innerW / Math.max(1, allMonths.length)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
};

export const PepCountyTrajectoryChart: React.FC<{
  cityRecords: CityCensusRecord[];
}> = ({ cityRecords }) => {
  const validRecords = cityRecords.filter((r) => r.pepCountySeries.length >= 2);
  if (validRecords.length === 0) {
    return (
      <div className="p-4 border border-[#E2D9CC] bg-[#FAF7F2] rounded-lg text-xs text-[#6A5A50]">
        County PEP annual population series is unavailable for the selected markets. Non-overlapping ACS 5-Year comparisons remain displayed above.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {validRecords.map((rec, idx) => {
        const series = rec.pepCountySeries;
        const first = series[0];
        const last = series[series.length - 1];
        const pct =
          first.pop && last.pop
            ? ((last.pop - first.pop) / first.pop) * 100
            : null;
        const maxP = Math.max(...series.map((s) => s.pop ?? 0));
        const minP = Math.min(...series.map((s) => s.pop ?? maxP)) * 0.96;

        return (
          <div
            key={rec.city.id}
            className="p-4 border border-[#E2D9CC] bg-[#FAF7F2]/60 rounded-lg space-y-2.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-sm font-semibold text-[#241712] truncate">
                {rec.city.cityName}, {rec.city.stateAbbr}
              </div>
              <div
                className={`tabular-nums text-xs font-semibold ${
                  pct === null
                    ? 'text-[#6A5A50]'
                    : pct >= 0
                    ? 'text-[#1E4D3B]'
                    : 'text-[#991B1B]'
                }`}
              >
                {pct !== null ? `${pct > 0 ? '+' : ''}${pct.toFixed(2)}%` : 'Unavailable'}
              </div>
            </div>
            <div className="text-[11px] text-[#6A5A50]">
              County Estimates ({first.year}–{last.year}) · {rec.city.counties.map((c) => c.countyName).join(' + ')}
            </div>
            <div className="flex items-end gap-2 h-16 pt-2">
              {series.map((pt) => {
                const hPct =
                  maxP > minP && pt.pop !== null
                    ? Math.max(12, ((pt.pop - minP) / (maxP - minP)) * 100)
                    : 50;
                return (
                  <div key={pt.year} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full rounded-t-sm"
                      style={{
                        height: `${hPct}%`,
                        backgroundColor: CITY_COLORS[idx % CITY_COLORS.length],
                        opacity: 0.85,
                      }}
                      title={`${pt.year}: ${formatNumber(pt.pop)}`}
                    />
                    <span className="text-[10px] tabular-nums text-[#6A5A50]">
                      {String(pt.year).slice(-2)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="text-[11px] tabular-nums text-[#4B382F] flex justify-between">
              <span>{first.year}: {formatNumber(first.pop)}</span>
              <span>{last.year}: {formatNumber(last.pop)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
