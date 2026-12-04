import { X, ShieldCheck, CheckCircle2, Info, SlidersHorizontal } from 'lucide-react';
import { DV_STANDARD_PROFILE, FULL_DV_REQUIREMENTS_GUIDE } from '../core/dvSpec';
import { LANGUAGES, type SupportedLanguage } from '../core/i18n';
import type { RuntimePlatform } from '../core/platformAdapter';

export type ActiveInfoModal = 'requirements' | 'privacy' | 'help' | 'settings' | null;

interface InfoModalsProps {
  activeModal: ActiveInfoModal;
  onClose: () => void;
  language: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: (val: boolean) => void;
  platform: RuntimePlatform;
  version: string;
}

export function InfoModals({
  activeModal,
  onClose,
  language,
  onChangeLanguage,
  reducedMotion,
  onToggleReducedMotion,
  platform,
  version,
}: InfoModalsProps) {
  if (!activeModal) return null;

  const titles: Record<Exclude<ActiveInfoModal, null>, string> = {
    requirements: 'Official U.S. DV Lottery Photo Requirements',
    privacy: 'Offline Privacy & Local Processing Architecture',
    help: 'How to Prepare an Acceptable DV Photo',
    settings: 'Application Settings & Specification Profile',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-700/80 bg-[#0F1625] shadow-2xl my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 id="info-modal-title" className="text-base font-semibold text-slate-100">
            {titles[activeModal]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5 text-sm text-slate-300 leading-relaxed">
          {activeModal === 'requirements' && (
            <>
              <p className="text-xs text-slate-400">
                Active Profile: {DV_STANDARD_PROFILE.profileName} · Spec v{DV_STANDARD_PROFILE.specVersion}
              </p>
              <div className="space-y-4">
                {FULL_DV_REQUIREMENTS_GUIDE.map((sec) => (
                  <div
                    key={sec.title}
                    className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 space-y-2"
                  >
                    <h3 className="text-sm font-semibold text-slate-100">{sec.title}</h3>
                    <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                      {sec.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeModal === 'privacy' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 text-emerald-100">
                <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs leading-relaxed">
                  <p className="font-semibold text-emerald-200">
                    100% Local & Offline Processing Guarantee
                  </p>
                  <p>
                    Your photographs never leave your device. Face detection, landmark mapping,
                    quality assessment, cropping, and JPEG encoding run strictly in local memory
                    without cloud APIs, user accounts, analytics trackers, or external uploads.
                  </p>
                </div>
              </div>
              <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
                <li>
                  <strong>Original File Preservation:</strong> Lottery Pic never modifies or
                  overwrites your original photograph. Exports are written as a separate file (
                  <span className="font-mono text-slate-200">LotteryPic_DV_Photo.jpg</span>).
                </li>
                <li>
                  <strong>No Facial Recognition:</strong> Local models detect facial geometry and
                  composition only. No biometric identity embeddings or recognition databases are
                  computed or stored.
                </li>
                <li>
                  <strong>Metadata Stripping:</strong> Exported DV copies strip camera EXIF, GPS
                  coordinates, and XMP/IPTC tags to protect applicant privacy.
                </li>
                <li>
                  <strong>Zero Retention:</strong> In-memory image buffers are released immediately
                  when you close the session or load a new photograph.
                </li>
              </ul>
            </div>
          )}

          {activeModal === 'help' && (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-sky-400" />
                  Recommended Photography Setup
                </h3>
                <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
                  <li>Stand 1 to 1.5 meters in front of a plain, smooth white or off-white wall to prevent behind-the-head shadows.</li>
                  <li>Face soft, even daylight (such as facing a window) or balanced indoor lighting from both sides.</li>
                  <li>Have someone else take the photo at eye level from about 1.5 meters away so facial proportions are natural (avoid close-up arm’s-length selfies).</li>
                  <li>Remove eyeglasses, hats, and headphones. Keep a relaxed neutral expression with both eyes open and mouth closed.</li>
                </ul>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Info className="h-4 w-4 text-sky-400" />
                  Understanding Status Results
                </h3>
                <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
                  <li><strong>PASS:</strong> Verified against measurable technical or composition specifications.</li>
                  <li><strong>WARNING:</strong> Potential issue (e.g., shadow behind head, uneven lighting, slight tilt) that may risk rejection.</li>
                  <li><strong>FAIL:</strong> Violates a mandatory technical or composition requirement (cannot save until resolved).</li>
                  <li><strong>NOT VERIFIED:</strong> Visual judgments that automated software cannot guarantee (e.g., photo taken within 6 months, eyeglasses check).</li>
                </ul>
              </div>
              <p className="text-slate-400 font-mono">
                Lottery Pic v{version} · Runtime: {platform} · Spec Profile: {DV_STANDARD_PROFILE.profileId}
              </p>
            </div>
          )}

          {activeModal === 'settings' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="settings-lang" className="block text-xs font-medium text-slate-200">
                  Interface Language
                </label>
                <select
                  id="settings-lang"
                  value={language}
                  onChange={(e) => onChangeLanguage(e.target.value as SupportedLanguage)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                >
                  {Object.values(LANGUAGES).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-950/50 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-slate-100">
                    Static Interface Mode (Reduced Motion)
                  </p>
                  <p className="text-xs text-slate-400">
                    Disables cursor-reactive ambient lighting and micro-animations for maximum performance or motion sensitivity.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reducedMotion}
                  onClick={() => onToggleReducedMotion(!reducedMotion)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    reducedMotion ? 'bg-sky-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      reducedMotion ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-slate-200 font-semibold">
                  <SlidersHorizontal className="h-4 w-4 text-sky-400" />
                  <span>Active Validation Profile</span>
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-slate-400 font-mono">
                  <span>Profile ID</span>
                  <span className="text-slate-200 text-right">{DV_STANDARD_PROFILE.profileId}</span>
                  <span>Output Resolution</span>
                  <span className="text-slate-200 text-right">600 × 600 px (1:1)</span>
                  <span>Max JPEG Size</span>
                  <span className="text-slate-200 text-right">240 KB (245,760 B)</span>
                  <span>App Version</span>
                  <span className="text-slate-200 text-right">v{version}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
