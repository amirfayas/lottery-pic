/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Camera,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Settings,
  Shield,
  ClipboardPaste,
  Sun,
  Moon,
} from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CameraModal } from './components/CameraModal';
import { ConsentModal } from './components/ConsentModal';
import { InfoModals, type ActiveInfoModal } from './components/InfoModals';
import { PhotoViewport } from './components/PhotoViewport';
import { UpdateBanner } from './components/UpdateBanner';
import { ValidationInspector } from './components/ValidationInspector';
import {
  analyzeBackground,
  analyzeImageQuality,
  analyzeLighting,
  type BackgroundMetrics,
  type LightingMetrics,
  type QualityMetrics,
} from './core/cvAnalysis';
import { DV_STANDARD_PROFILE } from './core/dvSpec';
import { parseImageBytes, type ParsedImageMetadata } from './core/exifParser';
import { analyzeFacesLocally, type FaceAnalysisResult } from './core/faceAnalyzer';
import { LANGUAGES, type SupportedLanguage } from './core/i18n';
import {
  createCanvasPreviewObjectUrl,
  decodeImageToNormalizedCanvas,
  processToDvJpeg,
  type CropAdjustment,
  type ProcessedOutput,
} from './core/imageProcessor';
import { createPlatformAdapter, type SaveResult } from './core/platformAdapter';
import {
  APP_VERSION,
  checkAndDownloadGitHubUpdate,
  GITHUB_RELEASES_URL,
  type UpdateState,
} from './core/updater';
import { buildValidationReport, type ValidationReport } from './core/validationEngine';

type WorkflowState = 'idle' | 'consent' | 'analyzing' | 'ready' | 'error';

interface PendingFile {
  file: File;
  meta: ParsedImageMetadata;
}

interface WorkspaceSession {
  fileName: string;
  originalDataUrl: string;
  sourceCanvas: HTMLCanvasElement;
  sourceMeta: ParsedImageMetadata;
  faceResult: FaceAnalysisResult;
  quality: QualityMetrics;
  lighting: LightingMetrics | null;
  background: BackgroundMetrics;
  processed: ProcessedOutput;
  report: ValidationReport;
}

export default function App() {
  const platformAdapter = useMemo(() => createPlatformAdapter(), []);

  // Theme defaults to 'light' as requested, persisted in localStorage
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('lottery_pic_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage access issues
    }
    return 'light';
  });

  const [language, setLanguage] = useState<SupportedLanguage>(() => {
    try {
      const saved = localStorage.getItem('lottery_pic_lang') as SupportedLanguage | null;
      if (saved && saved in LANGUAGES) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('lottery_pic_auto_update');
      if (saved === 'false') return false;
    } catch {
      // ignore
    }
    return true;
  });

  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: APP_VERSION,
    latestVersion: null,
    progressPercent: 0,
    downloadUrl: null,
    assetName: null,
    downloadedBlobUrl: null,
    savedLocalPath: null,
  });

  const [workflowState, setWorkflowState] = useState<WorkflowState>('idle');
  const [activeInfoModal, setActiveInfoModal] = useState<ActiveInfoModal>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);

  const [pendingFile, setPendingFile] = useState<PendingFile | null>(null);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const [cropAdjustment, setCropAdjustment] = useState<CropAdjustment>({
    panX: 0,
    panY: 0,
    zoom: 1,
  });
  const [saveResult, setSaveResult] = useState<SaveResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [isDragOver, setIsDragOver] = useState(false);
  const uploadCardRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const cropSeqRef = useRef(0);

  const lang = LANGUAGES[language];

  // Sync light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('lottery_pic_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Sync RTL/LTR & language attribute on <html> and refresh report localization
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang.code;
    root.dir = lang.dir;
    try {
      localStorage.setItem('lottery_pic_lang', language);
    } catch {
      // ignore
    }
    setSession((prev) =>
      prev
        ? {
            ...prev,
            report: buildValidationReport({
              sourceMeta: prev.sourceMeta,
              faceResult: prev.faceResult,
              quality: prev.quality,
              lighting: prev.lighting,
              background: prev.background,
              processed: prev.processed,
              profile: DV_STANDARD_PROFILE,
              langCode: language,
            }),
          }
        : null
    );
  }, [lang.code, lang.dir, language]);

  // Sync static-mode class for reduced motion
  useEffect(() => {
    document.documentElement.classList.toggle('static-mode', reducedMotion);
  }, [reducedMotion]);

  const updateStatusRef = useRef(updateState.status);
  updateStatusRef.current = updateState.status;
  const lastUpdateCheckAtRef = useRef(0);
  const activeUpdateAbortRef = useRef<AbortController | null>(null);

  // Automatic background GitHub update check (startup + periodic every 30 min + on reconnect)
  const runUpdateCheck = useCallback((isManual = false) => {
    const status = updateStatusRef.current;
    if (status === 'checking' || status === 'downloading' || (status === 'ready' && !isManual)) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false && !isManual) {
      return;
    }

    const now = Date.now();
    // Respect 10-minute cooldown for automatic checks
    if (!isManual && now - lastUpdateCheckAtRef.current < 10 * 60 * 1000) {
      return;
    }

    lastUpdateCheckAtRef.current = now;
    activeUpdateAbortRef.current?.abort();
    const controller = new AbortController();
    activeUpdateAbortRef.current = controller;

    if (isManual) {
      setUpdateBannerDismissed(false);
    }

    void checkAndDownloadGitHubUpdate((nextState) => {
      if (nextState.status === 'downloading' || nextState.status === 'ready') {
        setUpdateBannerDismissed(false);
      }
      setUpdateState(nextState);
    }, controller.signal);
  }, []);

  useEffect(() => {
    if (!autoUpdateEnabled) return;

    const initialTimer = setTimeout(() => {
      runUpdateCheck(false);
    }, 1200);

    // Periodic background check every 30 minutes
    const periodicTimer = setInterval(() => {
      runUpdateCheck(false);
    }, 30 * 60 * 1000);

    const handleOnline = () => {
      runUpdateCheck(false);
    };
    window.addEventListener('online', handleOnline);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(periodicTimer);
      window.removeEventListener('online', handleOnline);
      activeUpdateAbortRef.current?.abort();
    };
  }, [autoUpdateEnabled, runUpdateCheck]);

  // Clean up object URLs on unmount or session replacement
  useEffect(() => {
    return () => {
      if (session?.processed.objectUrl) {
        URL.revokeObjectURL(session.processed.objectUrl);
      }
      if (session?.originalDataUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(session.originalDataUrl);
      }
    };
  }, [session?.processed.objectUrl, session?.originalDataUrl]);

  const handleToggleAutoUpdate = (val: boolean) => {
    setAutoUpdateEnabled(val);
    try {
      localStorage.setItem('lottery_pic_auto_update', String(val));
    } catch {
      // ignore
    }
  };

  const handleDownloadReadyUpdate = () => {
    if (updateState.downloadedBlobUrl) {
      const a = document.createElement('a');
      a.href = updateState.downloadedBlobUrl;
      a.download = updateState.assetName || 'LotteryPic-win64-portable.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    const targetUrl = updateState.downloadUrl || GITHUB_RELEASES_URL;
    const a = document.createElement('a');
    a.href = targetUrl;
    a.target = '_blank';
    a.rel = 'noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleIncomingFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    setSaveResult(null);

    const maxInputBytes = 40 * 1024 * 1024;
    if (file.size === 0) {
      setErrorMessage('The selected file is empty (0 bytes). Please choose a valid portrait photograph.');
      setWorkflowState('error');
      return;
    }
    if (file.size > maxInputBytes) {
      setErrorMessage('File exceeds 40 MB. Please select a standard JPEG, PNG, or WebP photograph.');
      setWorkflowState('error');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const meta = parseImageBytes(bytes, file.type);

      if (!meta.isValidContainer || meta.format === 'UNKNOWN') {
        setErrorMessage(
          meta.parseError ||
            'Unsupported or corrupted image file. Lottery Pic accepts valid JPEG, PNG, and WebP photographs.'
        );
        setWorkflowState('error');
        return;
      }

      setPendingFile({ file, meta });
      setWorkflowState('consent');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `Unable to read file: ${err.message}` : 'Failed to inspect selected file.'
      );
      setWorkflowState('error');
    }
  }, []);

  // Global clipboard paste support (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (workflowState === 'analyzing' || workflowState === 'consent') return;
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const pastedFile = new File([blob], `clipboard_photo_${Date.now()}.png`, {
              type: blob.type || 'image/png',
            });
            void handleIncomingFile(pastedFile);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleIncomingFile, workflowState]);

  const runAnalysisPipeline = async (target: PendingFile) => {
    setWorkflowState('analyzing');
    setCurrentStageIndex(0);
    setErrorMessage(null);
    setSaveResult(null);

    try {
      const { canvas: sourceCanvas, imageData } = await decodeImageToNormalizedCanvas(
        target.file,
        target.meta
      );
      const originalDataUrl = await createCanvasPreviewObjectUrl(sourceCanvas);
      const normalizedMeta: ParsedImageMetadata = {
        ...target.meta,
        width: sourceCanvas.width,
        height: sourceCanvas.height,
        aspectRatio: sourceCanvas.height > 0 ? sourceCanvas.width / sourceCanvas.height : 0,
      };

      setCurrentStageIndex(1);
      await new Promise((r) => setTimeout(r, 30));
      setCurrentStageIndex(2);
      const faceResult = await analyzeFacesLocally(sourceCanvas, imageData);

      setCurrentStageIndex(3);
      const primaryHead = faceResult.primaryHead;
      const headRegion = primaryHead
        ? {
            x: primaryHead.boundingBox.x,
            y: primaryHead.topOfHeadY,
            width: primaryHead.boundingBox.width,
            height: Math.max(20, primaryHead.chinY - primaryHead.topOfHeadY),
          }
        : null;

      const quality = analyzeImageQuality(imageData, primaryHead?.boundingBox ?? null);
      const lighting = primaryHead ? analyzeLighting(imageData, primaryHead.boundingBox) : null;
      const background = analyzeBackground(imageData, headRegion);

      setCurrentStageIndex(4);
      const initialAdjustment: CropAdjustment = { panX: 0, panY: 0, zoom: 1 };
      const processed = await processToDvJpeg(
        sourceCanvas,
        normalizedMeta,
        primaryHead,
        initialAdjustment,
        DV_STANDARD_PROFILE
      );

      const report = buildValidationReport({
        sourceMeta: normalizedMeta,
        faceResult,
        quality,
        lighting,
        background,
        processed,
        profile: DV_STANDARD_PROFILE,
        langCode: language,
      });

      if (session?.processed.objectUrl) {
        URL.revokeObjectURL(session.processed.objectUrl);
      }
      if (session?.originalDataUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(session.originalDataUrl);
      }

      setCropAdjustment(initialAdjustment);
      setSession({
        fileName: target.file.name,
        originalDataUrl,
        sourceCanvas,
        sourceMeta: normalizedMeta,
        faceResult,
        quality,
        lighting,
        background,
        processed,
        report,
      });
      setPendingFile(null);
      setWorkflowState('ready');
    } catch (err) {
      setPendingFile(null);
      setErrorMessage(
        err instanceof Error
          ? `Analysis failed: ${err.message}`
          : 'An unexpected error occurred while analyzing the photograph.'
      );
      setWorkflowState(session ? 'ready' : 'error');
    }
  };

  const handleConsentConfirm = () => {
    if (!pendingFile) return;
    void runAnalysisPipeline(pendingFile);
  };

  const handleConsentCancel = () => {
    setPendingFile(null);
    setWorkflowState(session ? 'ready' : 'idle');
  };

  const handleCropAdjustmentChange = async (nextAdj: CropAdjustment) => {
    setCropAdjustment(nextAdj);
    if (!session) return;
    setSaveResult(null);

    const seq = ++cropSeqRef.current;

    try {
      const nextProcessed = await processToDvJpeg(
        session.sourceCanvas,
        session.sourceMeta,
        session.faceResult.primaryHead,
        nextAdj,
        DV_STANDARD_PROFILE
      );

      if (seq !== cropSeqRef.current) {
        URL.revokeObjectURL(nextProcessed.objectUrl);
        return;
      }

      const nextReport = buildValidationReport({
        sourceMeta: session.sourceMeta,
        faceResult: session.faceResult,
        quality: session.quality,
        lighting: session.lighting,
        background: session.background,
        processed: nextProcessed,
        profile: DV_STANDARD_PROFILE,
        langCode: language,
      });

      URL.revokeObjectURL(session.processed.objectUrl);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              processed: nextProcessed,
              report: nextReport,
            }
          : null
      );
    } catch {
      // Keep previous valid output if rapid slider movement hits transient edge
    }
  };

  const handleSavePhoto = async () => {
    if (!session || !session.report.overallTechnicalReady) return;
    setIsSaving(true);
    try {
      const result = await platformAdapter.saveJpegBlob(
        session.processed.blob,
        DV_STANDARD_PROFILE.outputFilename
      );
      setSaveResult(result);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevealFolder = async () => {
    if (saveResult?.filePath && platformAdapter.revealFolder) {
      await platformAdapter.revealFolder(saveResult.filePath);
    }
  };

  const handleUploadCardMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !uploadCardRef.current) return;
    const rect = uploadCardRef.current.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    uploadCardRef.current.style.transform = `perspective(1100px) rotateX(${(-ry * 2.2).toFixed(2)}deg) rotateY(${(rx * 2.2).toFixed(2)}deg)`;
  };

  const handleUploadCardLeave = () => {
    if (uploadCardRef.current) {
      uploadCardRef.current.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg)';
    }
  };

  const onDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleIncomingFile(file);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#080C15] dark:text-slate-100 relative overflow-x-hidden transition-colors duration-200">
      <AmbientBackdrop workflowState={workflowState} reducedMotion={reducedMotion} theme={theme} />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleIncomingFile(f);
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleIncomingFile(f);
        }}
      />

      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="relative z-20 border-b border-slate-200/90 dark:border-slate-800/80 bg-white/85 dark:bg-[#080C15]/85 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand mark + single-line wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveInfoModal(null);
            }}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            <img
              src="/logo.svg"
              alt="Lottery Pic"
              className="h-8 w-8 rounded-lg shrink-0"
            />
            <span>Lottery Pic</span>
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <button
              type="button"
              onClick={() => setActiveInfoModal(null)}
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.workspace}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('requirements')}
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.requirements}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('privacy')}
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.privacy}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('help')}
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.help}
            </button>
          </nav>

          {/* Zone 3: Theme, Language & Settings controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? lang.nav.darkMode : lang.nav.lightMode}
              title={theme === 'light' ? lang.nav.darkMode : lang.nav.lightMode}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <label htmlFor="header-language" className="sr-only">
              Language
            </label>
            <select
              id="header-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600 focus:border-sky-500 focus:outline-none whitespace-nowrap shrink-0"
            >
              {Object.values(LANGUAGES).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setActiveInfoModal('settings')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{lang.nav.settings}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Page Workspace */}
      <main
        className="relative z-10 flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-8 py-6 sm:py-8 flex flex-col"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={onDropFile}
      >
        {/* IDLE OR ERROR UPLOAD STAGE */}
        {(workflowState === 'idle' || workflowState === 'error') && (
          <div className="my-auto mx-auto w-full max-w-3xl space-y-6 py-4">
            <div className="text-center space-y-3">
              <div className="mx-auto w-16 h-16 rounded-2xl overflow-hidden shadow-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-900">
                <img
                  src="/src/assets/images/lottery_pic_logo_1796394187348.jpg"
                  alt="Lottery Pic emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover scale-[1.22]"
                />
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 balance-text">
                {lang.hero.headline}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
                {lang.hero.subheadline}
              </p>
            </div>

            {workflowState === 'error' && errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 p-4 flex items-start gap-3 text-sm text-red-800 dark:text-red-200"
              >
                <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-red-900 dark:text-red-100">
                    Unable to Process Photograph
                  </p>
                  <p className="text-xs leading-relaxed text-red-700 dark:text-red-200/90">
                    {errorMessage}
                  </p>
                </div>
              </div>
            )}

            <div
              ref={uploadCardRef}
              onPointerMove={handleUploadCardMove}
              onPointerLeave={handleUploadCardLeave}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={lang.hero.dropTitle}
              className={`group relative rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer transition-all duration-200 focus-visible:outline-2 focus-visible:outline-sky-500 shadow-sm dark:shadow-none ${
                isDragOver
                  ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/10'
                  : 'border-slate-300 dark:border-slate-700/90 bg-white/90 dark:bg-[#0D1321]/85 hover:border-sky-500/80 hover:bg-white dark:hover:bg-[#10182A]'
              }`}
              style={{ transitionProperty: 'border-color, background-color, transform' }}
            >
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 group-hover:scale-105 transition-transform">
                <Upload className="h-6 w-6" />
              </div>

              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50">
                {lang.hero.dropTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                {lang.hero.dropSubtitle}
              </p>

              <div
                className="mt-7 flex flex-wrap items-center justify-center gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  <span>{lang.hero.selectFile}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCameraModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  <span>{lang.hero.takePhoto}</span>
                </button>
              </div>

              <div className="mt-7 pt-5 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardPaste className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  {lang.hero.pasteHint}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400/90 font-medium">
                  <Shield className="h-3.5 w-3.5" />
                  {lang.hero.supportedFormats}
                </span>
              </div>
            </div>

            {/* Quiet 3-column guidance strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-300">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1321]/70 p-4 space-y-1 shadow-xs dark:shadow-none">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {lang.hero.card1Title}
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang.hero.card1Desc}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1321]/70 p-4 space-y-1 shadow-xs dark:shadow-none">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {lang.hero.card2Title}
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang.hero.card2Desc}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1321]/70 p-4 space-y-1 shadow-xs dark:shadow-none">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {lang.hero.card3Title}
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lang.hero.card3Desc}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ANALYZING / PROCESSING STATE */}
        {workflowState === 'analyzing' && (
          <div className="my-auto mx-auto w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1321]/95 p-7 space-y-6 shadow-xl">
            <div className="flex items-center gap-3.5">
              <Loader2 className="h-6 w-6 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  {lang.analyzing.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang.analyzing.subtitle}
                </p>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-5">
              {lang.analyzing.stages.map((stageLabel, idx) => {
                const isDone = idx < currentStageIndex;
                const isActive = idx === currentStageIndex;
                return (
                  <div
                    key={stageLabel}
                    className={`flex items-center gap-3 text-xs transition-opacity ${
                      idx > currentStageIndex ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : isActive ? (
                      <Loader2 className="h-4 w-4 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
                    ) : (
                      <span className="h-4 w-4 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span
                      className={
                        isActive
                          ? 'text-slate-900 dark:text-slate-50 font-medium'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {stageLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* READY / VALIDATED WORKSPACE */}
        {workflowState === 'ready' && session && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.95fr)] gap-6 items-start">
            <PhotoViewport
              fileName={session.fileName}
              originalDataUrl={session.originalDataUrl}
              sourceMeta={session.sourceMeta}
              faceResult={session.faceResult}
              processed={session.processed}
              cropAdjustment={cropAdjustment}
              onChangeCropAdjustment={(next) => void handleCropAdjustmentChange(next)}
              onRequestNewPhoto={() => fileInputRef.current?.click()}
              lang={lang}
            />

            <ValidationInspector
              sourceMeta={session.sourceMeta}
              processed={session.processed}
              report={session.report}
              lang={lang}
              canRevealFolder={platformAdapter.canRevealFolder()}
              onSavePhoto={handleSavePhoto}
              onRevealFolder={handleRevealFolder}
              saveResult={saveResult}
              isSaving={isSaving}
            />
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-slate-200 dark:border-slate-800/70 bg-white/80 dark:bg-[#080C15]/80">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>{lang.footer.notice.replace('{version}', APP_VERSION)}</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveInfoModal('requirements')}
              className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              {lang.footer.officialSpecs}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('privacy')}
              className="hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              {lang.footer.privacyStatement}
            </button>
          </div>
        </div>
      </footer>

      {/* Subtle Bottom Background Update Banner */}
      {!updateBannerDismissed && (
        <UpdateBanner
          updateState={updateState}
          lang={lang}
          onDismiss={() => setUpdateBannerDismissed(true)}
          onOpenReleaseDownload={handleDownloadReadyUpdate}
        />
      )}

      {/* Mandatory Pre-Processing Consent Modal */}
      {workflowState === 'consent' && pendingFile && (
        <ConsentModal
          fileName={pendingFile.file.name}
          fileSummary={`${(pendingFile.meta.fileSizeBytes / 1024).toFixed(1)} KB · ${pendingFile.meta.width} × ${pendingFile.meta.height} px · ${pendingFile.meta.format}`}
          lang={lang}
          onConfirm={handleConsentConfirm}
          onCancel={handleConsentCancel}
        />
      )}

      {/* Local Camera Capture Modal */}
      {showCameraModal && (
        <CameraModal
          onCapture={(capturedFile) => {
            setShowCameraModal(false);
            void handleIncomingFile(capturedFile);
          }}
          onClose={() => setShowCameraModal(false)}
        />
      )}

      {/* Info / Settings Modals */}
      <InfoModals
        activeModal={activeInfoModal}
        onClose={() => setActiveInfoModal(null)}
        language={language}
        onChangeLanguage={setLanguage}
        lang={lang}
        theme={theme}
        onChangeTheme={setTheme}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={setReducedMotion}
        autoUpdateEnabled={autoUpdateEnabled}
        onToggleAutoUpdate={handleToggleAutoUpdate}
        updateState={updateState}
        onManualUpdateCheck={() => runUpdateCheck(true)}
        platform={platformAdapter.platform}
        version={APP_VERSION}
      />
    </div>
  );
}
