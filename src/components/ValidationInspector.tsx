import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Download,
  FolderOpen,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { DV_STANDARD_PROFILE } from '../core/dvSpec';
import type { ParsedImageMetadata } from '../core/exifParser';
import type { ProcessedOutput } from '../core/imageProcessor';
import type { CheckStatus, ValidationReport } from '../core/validationEngine';
import type { LanguagePack } from '../core/i18n';
import type { SaveResult } from '../core/platformAdapter';

interface ValidationInspectorProps {
  sourceMeta: ParsedImageMetadata;
  processed: ProcessedOutput;
  report: ValidationReport;
  lang: LanguagePack;
  canRevealFolder: boolean;
  onSavePhoto: () => Promise<void>;
  onRevealFolder: () => Promise<void>;
  saveResult: SaveResult | null;
  isSaving: boolean;
}

type ReportFilter = 'ALL' | 'PASS' | 'WARNING' | 'ATTENTION';

export function ValidationInspector({
  sourceMeta,
  processed,
  report,
  lang,
  canRevealFolder,
  onSavePhoto,
  onRevealFolder,
  saveResult,
  isSaving,
}: ValidationInspectorProps) {
  const [filter, setFilter] = useState<ReportFilter>('ALL');
  const [showOperations, setShowOperations] = useState(false);

  const filteredChecks = report.checks.filter((check) => {
    if (filter === 'ALL') return true;
    if (filter === 'PASS') return check.status === 'PASS';
    if (filter === 'WARNING') return check.status === 'WARNING';
    return check.status === 'FAIL' || check.status === 'NOT_VERIFIED';
  });

  const renderStatusLabel = (status: CheckStatus) => {
    switch (status) {
      case 'PASS':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>PASS</span>
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>WARNING</span>
          </span>
        );
      case 'FAIL':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            <span>FAIL</span>
          </span>
        );
      case 'NOT_VERIFIED':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>NOT VERIFIED</span>
          </span>
        );
    }
  };

  const summaryBorderClass = !report.overallTechnicalReady
    ? 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10'
    : report.hasWarnings
      ? 'border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10'
      : 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10';

  const summaryIcon = !report.overallTechnicalReady ? (
    <XCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
  ) : report.hasWarnings ? (
    <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
  ) : (
    <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
  );

  return (
    <aside className="flex flex-col gap-5">
      {/* Overall Status & Export Action */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0D1321]/90 p-5 space-y-4 shadow-sm dark:shadow-none">
        <div className={`rounded-lg border p-4 flex items-start gap-3 ${summaryBorderClass}`}>
          {summaryIcon}
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {report.summaryTitle}
            </h2>
            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {report.summaryDescription}
            </p>
          </div>
        </div>

        {/* Unboxed Tally Line */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
            {report.counts.pass} PASS
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700 dark:text-amber-400 font-semibold">
            {report.counts.warning} WARNING
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-red-700 dark:text-red-400 font-semibold">
            {report.counts.fail} FAIL
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-600 dark:text-slate-400">
            {report.counts.notVerified} NOT VERIFIED
          </span>
        </div>

        {/* Primary Export Button */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={!report.overallTechnicalReady || isSaving}
            onClick={onSavePhoto}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold text-sm tracking-wide transition-colors disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            <Download className="h-4 w-4" />
            <span>{isSaving ? lang.workspace.savingButton : lang.workspace.saveButton}</span>
          </button>

          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>{DV_STANDARD_PROFILE.outputFilename}</span>
            <span>
              {(processed.exportedBytes.length / 1024).toFixed(1)} KB /{' '}
              {DV_STANDARD_PROFILE.fileSize.maxKilobytes} KB
            </span>
          </div>

          {!report.overallTechnicalReady && (
            <p className="text-xs text-red-700 dark:text-red-300">
              {lang.workspace.saveBlockedNote}
            </p>
          )}

          {saveResult?.saved && (
            <div className="rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-3 space-y-2 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {lang.workspace.savedSuccess}
                  {saveResult.filePath ? ` (${saveResult.filePath})` : ''}
                </span>
              </div>
              {report.hasWarnings && (
                <p className="text-amber-800 dark:text-amber-200/90">
                  Note: Visual warnings remain in this report. Ensure the photograph meets all Department of State appearance and background rules.
                </p>
              )}
              {canRevealFolder && saveResult.filePath && (
                <button
                  type="button"
                  onClick={onRevealFolder}
                  className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 hover:underline font-medium"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>{lang.workspace.openFolder}</span>
                </button>
              )}
            </div>
          )}

          {saveResult?.error && (
            <p className="text-xs text-red-700 dark:text-red-300">{saveResult.error}</p>
          )}
        </div>
      </div>

      {/* Recommendations if any */}
      {report.recommendations.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-500/25 bg-amber-50/70 dark:bg-[#0D1321]/90 p-5 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            {lang.workspace.recommendations}
          </h3>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-800 dark:text-slate-200 list-disc ps-4">
            {report.recommendations.map((rec, i) => (
              <li key={i}>{rec}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Detailed Validation Checklist */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0D1321]/90 overflow-hidden shadow-sm dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang.workspace.analysisReport}
          </h3>
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                ['ALL', lang.workspace.filterAll],
                ['PASS', lang.workspace.filterPass],
                ['WARNING', lang.workspace.filterWarn],
                ['ATTENTION', lang.workspace.filterAttention],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap ${
                  filter === k
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-medium shadow-sm dark:shadow-none'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-[440px] overflow-y-auto">
          {filteredChecks.length === 0 ? (
            <div className="p-5 text-xs text-slate-500 dark:text-slate-400 text-center">
              No items match this filter.
            </div>
          ) : (
            filteredChecks.map((check) => (
              <div
                key={check.id}
                className="px-5 py-3.5 space-y-1.5 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {check.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{check.category}</p>
                  </div>
                  {renderStatusLabel(check.status)}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  <span>{check.measuredValue}</span>
                  <span className="text-slate-400 dark:text-slate-500">|</span>
                  <span className="text-slate-500 dark:text-slate-400">{check.expectedRequirement}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300/90">
                  {check.explanation}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Technical Properties Table & Operations Audit */}
      <div className="rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0D1321]/90 p-5 space-y-4 shadow-sm dark:shadow-none">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang.workspace.technicalSpecs}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 text-start font-medium">{lang.workspace.propertyCol}</th>
                <th className="py-2 text-end font-medium">{lang.workspace.sourceCol}</th>
                <th className="py-2 text-end font-medium">{lang.workspace.outputCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60 font-mono tabular-nums text-slate-800 dark:text-slate-200">
              <tr>
                <td className="py-2 font-sans text-slate-600 dark:text-slate-400">Format</td>
                <td className="py-2 text-end">{sourceMeta.format}</td>
                <td className="py-2 text-end text-sky-700 dark:text-sky-300 font-semibold">
                  {processed.exportedMetadata.format}
                </td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-slate-600 dark:text-slate-400">Dimensions</td>
                <td className="py-2 text-end">
                  {sourceMeta.width} × {sourceMeta.height}
                </td>
                <td className="py-2 text-end text-sky-700 dark:text-sky-300 font-semibold">
                  {processed.exportedMetadata.width} × {processed.exportedMetadata.height}
                </td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-slate-600 dark:text-slate-400">File Size</td>
                <td className="py-2 text-end">
                  {(sourceMeta.fileSizeBytes / 1024).toFixed(1)} KB
                </td>
                <td className="py-2 text-end text-sky-700 dark:text-sky-300 font-semibold">
                  {(processed.exportedMetadata.fileSizeBytes / 1024).toFixed(1)} KB
                </td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-slate-600 dark:text-slate-400">Color Depth</td>
                <td className="py-2 text-end">{sourceMeta.bitsPerPixel ?? '?'}-bit</td>
                <td className="py-2 text-end text-sky-700 dark:text-sky-300 font-semibold">
                  {processed.exportedMetadata.bitsPerPixel ?? 24}-bit
                </td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-slate-600 dark:text-slate-400">Color Space</td>
                <td className="py-2 text-end truncate max-w-[110px]">{sourceMeta.colorSpace}</td>
                <td className="py-2 text-end text-sky-700 dark:text-sky-300 font-semibold">sRGB</td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-slate-600 dark:text-slate-400">EXIF / XMP</td>
                <td className="py-2 text-end">
                  {sourceMeta.hasExifMetadata || sourceMeta.hasXmpOrIptcMetadata ? 'Present' : 'None'}
                </td>
                <td className="py-2 text-end text-emerald-700 dark:text-emerald-400 font-semibold">
                  {processed.exportedMetadata.hasExifMetadata ? 'Retained' : 'Stripped'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => setShowOperations((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white py-1"
          >
            <span>{lang.workspace.operationsApplied}</span>
            {showOperations ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          {showOperations && (
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc ps-4">
              {processed.operationsPerformed.map((op) => (
                <li key={op}>{op}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
