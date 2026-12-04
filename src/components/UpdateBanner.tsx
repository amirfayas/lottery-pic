import { RefreshCw, Download, CheckCircle2, X } from 'lucide-react';
import type { LanguagePack } from '../core/i18n';
import type { UpdateState } from '../core/updater';

interface UpdateBannerProps {
  updateState: UpdateState;
  lang: LanguagePack;
  onDismiss: () => void;
  onOpenReleaseDownload: () => void;
}

export function UpdateBanner({
  updateState,
  lang,
  onDismiss,
  onOpenReleaseDownload,
}: UpdateBannerProps) {
  if (
    updateState.status !== 'downloading' &&
    updateState.status !== 'ready'
  ) {
    return null;
  }

  const isDownloading = updateState.status === 'downloading';
  const pct = Math.max(0, Math.min(100, Math.round(updateState.progressPercent)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-[#0F1625]/95 backdrop-blur-md shadow-lg px-4 py-2.5 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {isDownloading ? (
              <RefreshCw className="h-4 w-4 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
              {isDownloading
                ? lang.updater.updating
                : lang.updater.ready.replace('{version}', updateState.latestVersion ?? '')}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-xs font-mono tabular-nums font-semibold text-sky-600 dark:text-sky-400">
              {pct}%
            </span>

            {!isDownloading && (
              <button
                type="button"
                onClick={onOpenReleaseDownload}
                className="inline-flex items-center gap-1 rounded-md bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 px-2.5 py-1 text-[11px] font-semibold text-white dark:text-slate-950 transition-colors whitespace-nowrap"
              >
                <Download className="h-3 w-3" />
                <span>{lang.updater.downloadPortable}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss update notification"
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Subtle progress track */}
        <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              isDownloading ? 'bg-sky-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
