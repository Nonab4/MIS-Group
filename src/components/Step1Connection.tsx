import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { InternalWorkbookData } from '../../shared/dssTypes.ts';
import { formatCurrency } from '../utils/formatters.ts';

interface Step1Props {
  censusKey: string;
  onChangeCensusKey: (val: string) => void;
  censusValidated: boolean;
  censusVintageInfo: { primary: number; baseline: number } | null;
  censusError: string | null;
  validatingCensus: boolean;
  onValidateCensus: () => void;
  internalData: InternalWorkbookData | null;
  workbookError: string | null;
  parsingWorkbook: boolean;
  storeCensusError: string | null;
  syncingStoreCensus: boolean;
  onRetryStoreCensus: () => void;
  onUploadWorkbook: (file: File) => void;
  onNextStep: () => void;
}

export const Step1Connection: React.FC<Step1Props> = ({
  censusKey,
  onChangeCensusKey,
  censusValidated,
  censusVintageInfo,
  censusError,
  validatingCensus,
  onValidateCensus,
  internalData,
  workbookError,
  parsingWorkbook,
  storeCensusError,
  syncingStoreCensus,
  onRetryStoreCensus,
  onUploadWorkbook,
  onNextStep,
}) => {
  const [showKey, setShowKey] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file?: File) => {
    if (!file) return;
    onUploadWorkbook(file);
  };

  const maskedKey =
    censusKey.length > 6
      ? `••••${censusKey.slice(-4)}`
      : censusKey
      ? '••••'
      : '';

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E2D9CC] pb-5">
        <div>
          <p className="text-xs font-medium text-[#6A5A50]">
            Step 01 of 06 · Data Sources & Verification
          </p>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#241712] mt-1 tracking-tight">
            Connect Census Bureau API & Internal Workbook
          </h1>
          <p className="text-sm text-[#4B382F] mt-1.5 max-w-3xl leading-relaxed">
            Validate your U.S. Census Bureau API key for live Place and County retrieval across Washington, Oregon, and Idaho, and load Cascadia Brews&apos; internal store workbook.
          </p>
        </div>
        <button
          type="button"
          disabled={!censusValidated}
          aria-disabled={!censusValidated}
          title={
            !censusValidated
              ? 'Validate your Census API key to unlock Steps 2–6'
              : undefined
          }
          onClick={onNextStep}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1E4D3B] text-white hover:bg-[#163A2C] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 self-start md:self-auto inline-flex items-center gap-1.5 cursor-pointer"
        >
          {!censusValidated && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
          Continue to Strategy
        </button>
      </div>

      {!censusValidated && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] text-xs text-[#92400E] flex items-center gap-2"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Census API key validation is required before accessing Steps 2–6.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: U.S. Census Bureau API Connection */}
        <section
          className={`bg-white rounded-xl p-6 flex flex-col justify-between space-y-5 border transition-colors ${
            censusValidated
              ? 'border-[#1E4D3B] ring-1 ring-[#1E4D3B]/25'
              : 'border-[#E2D9CC]'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#241712] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#1E4D3B]" />
                  U.S. Census Bureau API Key
                </h2>
                <p className="text-xs text-[#6A5A50] mt-1">
                  Required for live ACS 5-Year, CBP, QWI, and PEP retrieval · Never stored across users
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <label
                htmlFor="census-api-key-input"
                className="block text-xs font-medium text-[#4B382F]"
              >
                Enter Census API Key
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="census-api-key-input"
                    type={showKey ? 'text' : 'password'}
                    value={censusKey}
                    onChange={(e) => onChangeCensusKey(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !validatingCensus && censusKey.trim()) {
                        onValidateCensus();
                      }
                    }}
                    placeholder="Paste 40-character api.census.gov key"
                    autoComplete="off"
                    className={`w-full px-3.5 py-2 pr-16 text-sm font-mono rounded-lg text-[#241712] focus:outline-none focus:ring-2 transition-colors border ${
                      censusValidated
                        ? 'bg-[#EDF4F0]/60 border-[#1E4D3B] focus:ring-[#1E4D3B]/30 focus:border-[#1E4D3B]'
                        : 'bg-[#FAF7F2] border-[#E2D9CC] focus:ring-[#1E4D3B]/30 focus:border-[#1E4D3B]'
                    }`}
                  />
                  {censusValidated && (
                    <CheckCircle2
                      aria-hidden="true"
                      className="w-4 h-4 text-[#1E4D3B] absolute right-9 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6A5A50] hover:text-[#241712] p-1 cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onValidateCensus}
                  disabled={validatingCensus}
                  className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer border ${
                    censusValidated
                      ? 'bg-[#EDF4F0] text-[#1E4D3B] border-[#1E4D3B] hover:bg-[#DFECE4]'
                      : 'bg-[#1E4D3B] text-white border-[#1E4D3B] hover:bg-[#163A2C]'
                  } disabled:opacity-60`}
                >
                  {validatingCensus ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Validating...
                    </>
                  ) : censusValidated ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Key Verified
                    </>
                  ) : (
                    'Validate Key'
                  )}
                </button>
              </div>

              {censusValidated && censusVintageInfo && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-4 rounded-lg border border-[#1E4D3B] bg-[#EDF4F0] text-[#1E4D3B] flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-md bg-[#1E4D3B] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-[#1E4D3B]">
                        API Key Verified ({maskedKey})
                      </p>
                      <span className="text-xs font-medium text-[#241712]">
                        · Live WA, OR &amp; ID Place Catalog Ready
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-[#241712]/80">
                      ACS 5-Year: {censusVintageInfo.primary} (Baseline {censusVintageInfo.baseline}) · CBP 2023/2022 · QWI NAICS 7225 · PEP 2023
                    </p>
                  </div>
                </div>
              )}

              {censusError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg border border-[#B91C1C]/35 bg-[#FEF2F2] text-xs text-[#991B1B] flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Census Validation Failed</p>
                      <p className="mt-0.5">{censusError}</p>
                    </div>
                  </div>
                  {censusKey.trim().length > 0 && !validatingCensus && (
                    <button
                      type="button"
                      onClick={onValidateCensus}
                      className="px-2.5 py-1 rounded-md border border-[#B91C1C]/35 bg-white text-[#991B1B] hover:bg-[#FEE2E2] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Retry Validation
                    </button>
                  )}
                </div>
              )}

              <p className="text-xs text-[#6A5A50]">
                Need a key? Request a free developer key from{' '}
                <a
                  href="https://api.census.gov/data/key_signup.html"
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-[#1E4D3B] hover:text-[#163A2C]"
                >
                  api.census.gov/data/key_signup.html
                </a>
                .
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2D9CC] text-xs text-[#6A5A50] space-y-1">
            <p className="font-medium text-[#4B382F]">Shared Presentation Portability</p>
            <p>
              Keys are sent strictly per-request via server proxy headers and never persisted globally. Opening the shared application link from another account allows each user to validate their own Census key independently.
            </p>
          </div>
        </section>

        {/* Right: Internal Workbook Upload & Schema Inspection */}
        <section
          className={`bg-white rounded-xl p-6 flex flex-col justify-between space-y-5 border transition-colors ${
            internalData
              ? 'border-[#1E4D3B] ring-1 ring-[#1E4D3B]/25'
              : 'border-[#E2D9CC]'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#241712] flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#1E4D3B]" />
                  Internal Company Workbook (.xlsx)
                </h2>
                <p className="text-xs text-[#6A5A50] mt-1">
                  Reads Store_Profile & Monthly_Performance · Joined on Store_ID · Zero fabricated fallback data
                </p>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFile(e.dataTransfer.files?.[0]);
              }}
              className={`border border-dashed rounded-lg p-5 text-center transition-colors ${
                dragActive
                  ? 'border-[#1E4D3B] bg-[#EDF4F0]'
                  : internalData
                  ? 'border-[#1E4D3B]/55 bg-[#EDF4F0]/45'
                  : 'border-[#C9BDA9] bg-[#FAF7F2]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => handleFile(e.target.files?.[0])}
                className="hidden"
              />
              {internalData ? (
                <CheckCircle2 className="w-6 h-6 text-[#1E4D3B] mx-auto mb-2" />
              ) : (
                <Upload className="w-5 h-5 text-[#4B382F] mx-auto mb-2" />
              )}
              <p className="text-sm font-medium text-[#241712]">
                {internalData
                  ? `Workbook Active: ${internalData.fileName}`
                  : 'Upload Cascadia Brews - Synthetic Data.xlsx'}
              </p>
              <p className="text-xs text-[#6A5A50] mt-1">
                {internalData
                  ? 'Store_Profile and Monthly_Performance parsed and joined on Store_ID.'
                  : 'Drag and drop your Excel workbook here, or browse to inspect Store_Profile and Monthly_Performance.'}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={parsingWorkbook}
                className={`mt-3 px-4 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  internalData
                    ? 'border-[#1E4D3B] bg-white text-[#1E4D3B] hover:bg-[#EDF4F0]'
                    : 'border-[#241712]/25 bg-white text-[#241712] hover:bg-[#F2EDE4]'
                }`}
              >
                {parsingWorkbook
                  ? 'Inspecting Workbook...'
                  : internalData
                  ? 'Replace Workbook (.xlsx)'
                  : 'Select .xlsx File'}
              </button>
            </div>

            {workbookError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-xs text-[#991B1B] flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Workbook Validation Error</p>
                  <p className="mt-0.5">{workbookError}</p>
                </div>
              </div>
            )}

            {internalData ? (
              <div className="space-y-3 text-xs">
                <div
                  role="status"
                  aria-live="polite"
                  className="p-4 rounded-lg border border-[#1E4D3B] bg-[#EDF4F0] text-[#1E4D3B] flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-md bg-[#1E4D3B] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#1E4D3B]">
                        Workbook Loaded &amp; Verified
                      </p>
                      <span className="font-mono tabular-nums font-semibold text-[#1E4D3B]">
                        {formatCurrency(internalData.portfolioTotals.combinedRevenue)} Total Rev
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-[#241712]/80">
                      {internalData.portfolioTotals.storeCount} Stores ·{' '}
                      {internalData.portfolioTotals.observationCount} Monthly Observations · Period{' '}
                      {internalData.portfolioTotals.dateRangeLabel}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-lg border border-[#E2D9CC] bg-[#FAF7F2] space-y-3">

                {/* Per-store parsed audit table */}
                <div className="overflow-x-auto border border-[#E2D9CC] rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[#F2EDE4] border-b border-[#E2D9CC] text-[#4B382F]">
                        <th className="py-1.5 px-2.5 font-semibold">ID</th>
                        <th className="py-1.5 px-2.5 font-semibold">Store & Market</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Obs</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Total Rev</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Op Margin</th>
                        <th className="py-1.5 px-2.5 font-semibold text-right">Census Sync</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D9CC]">
                      {internalData.stores.map((st) => {
                        const hasStoreCensus = Boolean(
                          internalData.existingStoreCensus[st.profile.storeId]
                        );
                        return (
                          <tr key={st.profile.storeId}>
                            <td className="py-1.5 px-2.5 font-mono text-[#241712] font-semibold">
                              {st.profile.storeId}
                            </td>
                            <td className="py-1.5 px-2.5 text-[#4B382F]">
                              {st.profile.storeName} ({st.profile.city}, {st.profile.state})
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                              {st.monthCount} mo
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                              {formatCurrency(st.totalRevenue)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#1E4D3B]">
                              {st.operatingMarginPct !== null
                                ? `${st.operatingMarginPct}%`
                                : 'N/A'}
                            </td>
                            <td className="py-1.5 px-2.5 text-right">
                              {hasStoreCensus ? (
                                <span className="text-[#1E4D3B] font-medium">Synced</span>
                              ) : syncingStoreCensus ? (
                                <span className="text-[#6A5A50]">Syncing...</span>
                              ) : censusValidated ? (
                                <span className="text-[#991B1B]">Missing</span>
                              ) : (
                                <span className="text-[#6A5A50]">Needs key</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {storeCensusError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] text-[11px] text-[#991B1B] flex items-start justify-between gap-2"
                  >
                    <span>Existing store Census sync issue: {storeCensusError}</span>
                    {censusValidated && (
                      <button
                        type="button"
                        onClick={onRetryStoreCensus}
                        className="underline font-semibold shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {internalData.warnings.length > 0 && (
                  <div className="p-2.5 rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] text-[11px] text-[#92400E] space-y-0.5">
                    {internalData.warnings.map((w, idx) => (
                      <p key={idx}>· {w}</p>
                    ))}
                  </div>
                )}

                <div className="text-[11px] text-[#6A5A50] pt-1 border-t border-[#E2D9CC]">
                  <p className="truncate" title={internalData.storeProfileColumns.join(', ')}>
                    <span className="font-medium text-[#4B382F]">Store_Profile columns:</span>{' '}
                    {internalData.storeProfileColumns.join(', ')}
                  </p>
                  <p className="truncate mt-0.5" title={internalData.monthlyPerformanceColumns.join(', ')}>
                    <span className="font-medium text-[#4B382F]">Monthly_Performance columns:</span>{' '}
                    {internalData.monthlyPerformanceColumns.join(', ')}
                  </p>
                </div>
              </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] text-xs text-[#92400E] space-y-1">
                <p className="font-semibold">Workbook Not Yet Uploaded</p>
                <p>
                  Per our no-fabrication policy, internal store financials remain empty until you upload <span className="font-mono">Cascadia Brews - Synthetic Data.xlsx</span>. Reference dataset README PDF:{' '}
                  <a
                    href="/assets/aistudio/Cascadia_Brews_-_Synthetic_Data__1__33e39d8a.pdf"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-medium"
                  >
                    View Dataset Guide (PDF)
                  </a>
                  .
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#E2D9CC] text-xs text-[#6A5A50]">
            <p className="font-medium text-[#4B382F]">Dataset Scope Reminder</p>
            <p className="mt-0.5">
              Internal synthetic data covers 2 stores across 24 months (48 observations) for decision-support benchmarking—never statistical generalization or CapEx payback forecasting.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
