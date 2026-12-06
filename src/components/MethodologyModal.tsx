import React from 'react';
import { X } from 'lucide-react';

export const MethodologyModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#241712]/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scoring Methodology and Data Assumptions"
    >
      <div className="bg-white border border-[#E2D9CC] rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2D9CC] pb-3">
          <div>
            <h2 className="text-lg font-semibold text-[#241712]">
              Scoring Methodology & Data Assumptions
            </h2>
            <p className="text-xs text-[#6A5A50]">
              Auditable equations, non-overlapping periods, multi-county rules, and proxy limits
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology dialog"
            className="p-1.5 rounded-lg text-[#6A5A50] hover:text-[#241712] hover:bg-[#F2EDE4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs text-[#4B382F] leading-relaxed">
          <div className="p-4 rounded-lg bg-[#FAF7F2] border border-[#E2D9CC] space-y-1.5">
            <p className="font-semibold text-[#241712]">1. Min-Max Normalization (0–100) &amp; Relative Interpretation</p>
            <p className="font-mono text-[11px] text-[#241712]">
              Higher Preferred: S = 100 * (x - min) / (max - min)
              <br />
              Lower Preferred:  S = 100 * (max - x) / (max - min)
              <br />
              Target Band Fit:  d = max(0, TargetMin - x, x - TargetMax); S = 100 * (1 - d / max_d)
            </p>
            <p>
              Equal values across candidates assign <span className="font-mono">50.0</span>. Because Min-Max stretches the observed shortlist range from 0 to 100, it can exaggerate small raw differences. Scores indicate strictly relative preference among the 2–3 selected candidates—never absolute market suitability.
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold text-[#241712]">2. Apples-to-Apples Comparability &amp; Hard Blocks</p>
            <p>
              Suppressed or missing Census values are never fabricated. Any criterion unavailable for at least one candidate city is excluded across all cities, and remaining weights are proportionally scaled to 100%. Rankings are blocked if fewer than 2 cities are selected, configured weights do not equal 100%, fewer than 2 comparable criteria remain, or remaining weights sum to 0%.
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold text-[#241712]">3. Non-Overlapping Growth &amp; 90% MOEs</p>
            <p>
              Place population growth compares strictly non-overlapping ACS 5-Year periods (2015–2019 vs. 2020–2024, or 2014–2018 vs. 2019–2023) with propagated 90% margins of error. Overlapping MOE differences or narrow score leads (&lt; 5.0 pts) trigger an Inconclusive Margin advisory.
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold text-[#241712]">4. Multi-County Cities &amp; Proxy Disclosures</p>
            <p>
              Cities spanning multiple counties (e.g., Portland OR, Salem OR, Bothell WA, Auburn WA) sum CBP NAICS 722515 establishments over summed county populations and weight QWI NAICS 7225 EarnS by full-quarter stable employment (EmpS) across the latest common comparable quarter. ACS Gross Rent measures residential rent (not commercial NNN leases), and ACS Drove Alone % measures worker mode share (not roadway AADT).
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold text-[#241712]">5. Internal-External Benchmarking &amp; Provisional Status</p>
            <p>
              Internal store data covers N=2 synthetic stores across 24 months (48 monthly observations). Candidate Rent and Foodservice Earnings indices divide candidate city/county proxies by the mean of existing store markets, and Most Comparable Existing Store uses normalized Euclidean distance across population, household income, and residential rent. When internal workbook data or existing-store Census baselines are absent, rankings are labeled Provisional (External Data Only).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
