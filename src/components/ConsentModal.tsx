import { useState } from 'react';
import { ShieldAlert, ChevronDown, ChevronUp, FileCheck2 } from 'lucide-react';
import { FULL_DV_REQUIREMENTS_GUIDE } from '../core/dvSpec';
import type { LanguagePack } from '../core/i18n';

interface ConsentModalProps {
  fileName: string;
  fileSummary: string;
  lang: LanguagePack;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConsentModal({
  fileName,
  fileSummary,
  lang,
  onConfirm,
  onCancel,
}: ConsentModalProps) {
  const [showFullRequirements, setShowFullRequirements] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0F1625] shadow-2xl my-auto">
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2
                id="consent-dialog-title"
                className="text-xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight balance-text"
              >
                {lang.consent.title}
              </h2>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                {fileName} · {fileSummary}
              </p>
            </div>
          </div>

          <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300 border-t border-b border-slate-200 dark:border-slate-800 py-5">
            <p>{lang.consent.p1}</p>
            <p className="text-slate-900 dark:text-slate-100 font-semibold">{lang.consent.p2}</p>
            <p>{lang.consent.p3}</p>
            <p>{lang.consent.p4}</p>
            <p className="text-amber-700 dark:text-amber-300/95 font-medium">{lang.consent.p5}</p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowFullRequirements((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors focus-visible:outline-2 focus-visible:outline-sky-500 rounded px-1 py-1"
            >
              <FileCheck2 className="h-4 w-4" />
              <span>
                {showFullRequirements
                  ? lang.consent.hideRequirements
                  : lang.consent.reviewRequirements}
              </span>
              {showFullRequirements ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {showFullRequirements && (
              <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-4 text-xs text-slate-700 dark:text-slate-300">
                {FULL_DV_REQUIREMENTS_GUIDE.map((section) => (
                  <div key={section.title} className="space-y-1.5">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">{section.title}</h3>
                    <ul className="space-y-1 list-disc ps-4">
                      {section.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/70 text-xs font-semibold tracking-wide text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-slate-400"
            >
              {lang.consent.cancel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-xs font-semibold tracking-wide text-white dark:text-slate-950 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              {lang.consent.confirm}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
