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
} from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CameraModal } from './components/CameraModal';
import { ConsentModal } from './components/ConsentModal';
import { InfoModals, type ActiveInfoModal } from './components/InfoModals';
import { PhotoViewport } from './components/PhotoViewport';
import { ValidationInspector } from './components/ValidationInspector';
import { analyzeBackground, analyzeImageQuality, analyzeLighting, type BackgroundMetrics, type LightingMetrics, type QualityMetrics } from './core/cvAnalysis';
import { DV_STANDARD_PROFILE } from './core/dvSpec';
import { parseImageBytes, type ParsedImageMetadata } from './core/exifParser';
import { analyzeFacesLocally, type FaceAnalysisResult } from './core/faceAnalyzer';
import { LANGUAGES, type SupportedLanguage } from './core/i18n';
import {
  decodeImageToNormalizedCanvas,
  processToDvJpeg,
  type CropAdjustment,
  type ProcessedOutput,
} from './core/imageProcessor';
import { createPlatformAdapter, type SaveResult } from './core/platformAdapter';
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

const ANALYSIS_STAGES = [
  'Reading file bytes & normalizing EXIF orientation',
  'Loading local computer-vision models (offline)',
  'Detecting face, 68 landmarks & head contour',
  'Evaluating background, lighting & optical sharpness',
  'Preparing 600 × 600 px 24-bit sRGB JPEG & verifying bytes',
] as const;

export default function App() {
  const platformAdapter = useMemo(() => createPlatformAdapter(), []);

  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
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

  // Drag & mouse-reactive card tilt state
  const [isDragOver, setIsDragOver] = useState(false);
  const uploadCardRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const lang = LANGUAGES[language];

  // Clean up object URLs on unmount or session replacement
  useEffect(() => {
    return () => {
      if (session?.processed.objectUrl) {
        URL.revokeObjectURL(session.processed.objectUrl);
      }
    };
  }, [session?.processed.objectUrl]);

  // Sync static-mode class for reduced motion
  useEffect(() => {
    document.documentElement.classList.toggle('static-mode', reducedMotion);
  }, [reducedMotion]);

  const handleIncomingFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    setSaveResult(null);

    const maxInputBytes = 40 * 1024 * 1024; // 40 MB safety cap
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

      // Mandatory pre-processing consent before running CV or image processing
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
      // Stage 0: Decode & normalize EXIF orientation
      const { canvas: sourceCanvas, imageData } = await decodeImageToNormalizedCanvas(
        target.file,
        target.meta
      );
      const originalDataUrl = sourceCanvas.toDataURL('image/png');
      const normalizedMeta: ParsedImageMetadata = {
        ...target.meta,
        width: sourceCanvas.width,
        height: sourceCanvas.height,
        aspectRatio: sourceCanvas.height > 0 ? sourceCanvas.width / sourceCanvas.height : 0,
      };

      // Stage 1 & 2: Load local face models & detect landmarks
      setCurrentStageIndex(1);
      // Allow UI paint before heavy local TensorFlow WebGL/CPU inference
      await new Promise((r) => setTimeout(r, 30));
      setCurrentStageIndex(2);
      const faceResult = await analyzeFacesLocally(sourceCanvas, imageData);

      // Stage 3: Pixel-level quality, lighting & background inspection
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

      // Stage 4: Technical 600x600 sRGB JPEG processing & binary verification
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
      });

      if (session?.processed.objectUrl) {
        URL.revokeObjectURL(session.processed.objectUrl);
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

    try {
      const nextProcessed = await processToDvJpeg(
        session.sourceCanvas,
        session.sourceMeta,
        session.faceResult.primaryHead,
        nextAdj,
        DV_STANDARD_PROFILE
      );
      const nextReport = buildValidationReport({
        sourceMeta: session.sourceMeta,
        faceResult: session.faceResult,
        quality: session.quality,
        lighting: session.lighting,
        background: session.background,
        processed: nextProcessed,
        profile: DV_STANDARD_PROFILE,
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
    <div className="min-h-screen flex flex-col bg-[#080C15] text-slate-100 relative overflow-x-hidden">
      <AmbientBackdrop workflowState={workflowState} reducedMotion={reducedMotion} />

      {/* Hidden inputs for file picker & mobile camera capture */}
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

      {/* Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="relative z-20 border-b border-slate-800/80 bg-[#080C15]/85 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand mark + single-line wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveInfoModal(null);
            }}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            <svg
              viewBox="0 0 28 28"
              className="h-7 w-7 shrink-0"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="24"
                height="24"
                rx="6"
                fill="rgba(56, 189, 248, 0.14)"
                stroke="#38BDF8"
                strokeWidth="1.6"
              />
              <circle cx="14" cy="11.5" r="3.6" fill="none" stroke="#E2E8F0" strokeWidth="1.5" />
              <path
                d="M7.5 21c1.3-3 3.7-4.5 6.5-4.5s5.2 1.5 6.5 4.5"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>Lottery Pic</span>
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <button
              type="button"
              onClick={() => setActiveInfoModal(null)}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.workspace}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('requirements')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.requirements}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('privacy')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.privacy}
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('help')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang.nav.help}
            </button>
          </nav>

          {/* Zone 3: Language & Settings utility controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <label htmlFor="header-language" className="sr-only">
              Language
            </label>
            <select
              id="header-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 focus:border-sky-500 focus:outline-none whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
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
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-50 balance-text">
                {lang.hero.headline}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                {lang.hero.subheadline}
              </p>
            </div>

            {workflowState === 'error' && errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex items-start gap-3 text-sm text-red-200"
              >
                <AlertCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-red-100">Unable to Process Photograph</p>
                  <p className="text-xs leading-relaxed text-red-200/90">{errorMessage}</p>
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
              className={`group relative rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center cursor-pointer transition-all duration-200 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                isDragOver
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-slate-700/90 bg-[#0D1321]/85 hover:border-sky-500/70 hover:bg-[#10182A]'
              }`}
              style={{ transitionProperty: 'border-color, background-color, transform' }}
            >
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400 group-hover:scale-105 transition-transform">
                <Upload className="h-6 w-6" />
              </div>

              <h2 className="text-lg sm:text-xl font-semibold text-slate-50">
                {lang.hero.dropTitle}
              </h2>
              <p className="mt-2 text-sm text-slate-300 max-w-md mx-auto">
                {lang.hero.dropSubtitle}
              </p>

              <div
                className="mt-7 flex flex-wrap items-center justify-center gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  <span>{lang.hero.selectFile}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCameraModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  <span>{lang.hero.takePhoto}</span>
                </button>
              </div>

              <div className="mt-7 pt-5 border-t border-slate-800/80 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardPaste className="h-3.5 w-3.5 text-slate-500" />
                  {lang.hero.pasteHint}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-emerald-400/90">
                  <Shield className="h-3.5 w-3.5" />
                  {lang.hero.supportedFormats}
                </span>
              </div>
            </div>

            {/* Quiet 3-column guidance strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-300">
              <div className="rounded-xl border border-slate-800/80 bg-[#0D1321]/70 p-4 space-y-1">
                <p className="font-semibold text-slate-100">Plain White / Off-White Wall</p>
                <p className="text-slate-400 leading-relaxed">
                  Stand 1–1.5 m ahead of an untextured light wall with soft, shadow-free lighting.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-[#0D1321]/70 p-4 space-y-1">
                <p className="font-semibold text-slate-100">Authentic Technical Prep</p>
                <p className="text-slate-400 leading-relaxed">
                  Crops, scales to 600 × 600 px sRGB JPEG ≤ 240 KB, and strips EXIF without retouching.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-[#0D1321]/70 p-4 space-y-1">
                <p className="font-semibold text-slate-100">Official DV Geometry</p>
                <p className="text-slate-400 leading-relaxed">
                  Checks 50%–69% head height and 56%–69% eye line measured locally on your device.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ANALYZING / PROCESSING STATE */}
        {workflowState === 'analyzing' && (
          <div className="my-auto mx-auto w-full max-w-lg rounded-xl border border-slate-800 bg-[#0D1321]/95 p-7 space-y-6 shadow-2xl">
            <div className="flex items-center gap-3.5">
              <Loader2 className="h-6 w-6 text-sky-400 animate-spin shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-50">
                  Analyzing Photograph Locally
                </h2>
                <p className="text-xs text-slate-400">
                  Running on-device computer vision and DV specification checks
                </p>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-800 pt-5">
              {ANALYSIS_STAGES.map((stageLabel, idx) => {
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
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : isActive ? (
                      <Loader2 className="h-4 w-4 text-sky-400 animate-spin shrink-0" />
                    ) : (
                      <span className="h-4 w-4 rounded-full border border-slate-700 shrink-0" />
                    )}
                    <span className={isActive ? 'text-slate-50 font-medium' : 'text-slate-300'}>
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
      <footer className="relative z-10 border-t border-slate-800/70 bg-[#080C15]/80">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>
            Lottery Pic v{platformAdapter.version} · Local offline preparation · Does not guarantee U.S. Department of State acceptance
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveInfoModal('requirements')}
              className="hover:text-slate-200 transition-colors"
            >
              Official DV Specs
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('privacy')}
              className="hover:text-slate-200 transition-colors"
            >
              Privacy Statement
            </button>
          </div>
        </div>
      </footer>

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
        reducedMotion={reducedMotion}
        onToggleReducedMotion={setReducedMotion}
        platform={platformAdapter.platform}
        version={platformAdapter.version}
      />
    </div>
  );
}
