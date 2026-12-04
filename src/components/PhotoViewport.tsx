import { useEffect, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  Crosshair,
  Upload,
  Sliders,
  Move,
} from 'lucide-react';
import type { ParsedImageMetadata } from '../core/exifParser';
import type { FaceAnalysisResult } from '../core/faceAnalyzer';
import type { CropAdjustment, ProcessedOutput } from '../core/imageProcessor';
import type { LanguagePack } from '../core/i18n';

export type ViewportMode = 'prepared' | 'original' | 'side-by-side' | 'slider';

interface PhotoViewportProps {
  fileName: string;
  originalDataUrl: string;
  sourceMeta: ParsedImageMetadata;
  faceResult: FaceAnalysisResult;
  processed: ProcessedOutput;
  cropAdjustment: CropAdjustment;
  onChangeCropAdjustment: (next: CropAdjustment) => void;
  onRequestNewPhoto: () => void;
  lang: LanguagePack;
}

export function PhotoViewport({
  fileName,
  originalDataUrl,
  sourceMeta,
  faceResult,
  processed,
  cropAdjustment,
  onChangeCropAdjustment,
  onRequestNewPhoto,
  lang,
}: PhotoViewportProps) {
  const [mode, setMode] = useState<ViewportMode>('prepared');
  const [showGuides, setShowGuides] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [showCropTune, setShowCropTune] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [croppedOriginalUrl, setCroppedOriginalUrl] = useState<string>('');
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const sliderContainerRef = useRef<HTMLDivElement>(null);

  // Generate an exact crop preview from the original image for the Before/After slider
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      const canvas = document.createElement('canvas');
      canvas.width = 600;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 600, 600);
      ctx.drawImage(
        img,
        processed.cropUsed.x,
        processed.cropUsed.y,
        processed.cropUsed.size,
        processed.cropUsed.size,
        0,
        0,
        600,
        600
      );
      setCroppedOriginalUrl(canvas.toDataURL('image/png'));
    };
    img.src = originalDataUrl;
    return () => {
      active = false;
    };
  }, [originalDataUrl, processed.cropUsed]);

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (mode === 'slider' || mode === 'side-by-side') return;
    if (zoom <= 1) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleSliderDrag = (clientX: number) => {
    const el = sliderContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSliderPos(Math.max(2, Math.min(98, pct)));
  };

  const head = faceResult.primaryHead;
  const crop = processed.cropUsed;
  const eyeTopFraction =
    processed.finalMetrics.eyeHeightFromBottomRatio !== null
      ? 1 - processed.finalMetrics.eyeHeightFromBottomRatio
      : null;
  const crownFraction =
    head !== null ? (head.topOfHeadY - crop.y) / crop.size : null;
  const chinFraction =
    head !== null ? (head.chinY - crop.y) / crop.size : null;

  const renderDvGuideOverlay = () => {
    if (!showGuides) return null;
    return (
      <svg
        viewBox="0 0 600 600"
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        {/* Official Eye Line Allowed Band: 56% - 69% from bottom => Y = 186..264 from top */}
        <rect
          x="0"
          y="186"
          width="600"
          height="78"
          fill="rgba(56, 189, 248, 0.10)"
        />
        <line
          x1="0"
          y1="186"
          x2="600"
          y2="186"
          stroke="rgba(56, 189, 248, 0.55)"
          strokeWidth="1"
          strokeDasharray="6 4"
        />
        <line
          x1="0"
          y1="264"
          x2="600"
          y2="264"
          stroke="rgba(56, 189, 248, 0.55)"
          strokeWidth="1"
          strokeDasharray="6 4"
        />
        <text
          x="12"
          y="201"
          fill="rgba(186, 230, 253, 0.9)"
          fontSize="13"
          fontFamily="JetBrains Mono, monospace"
        >
          EYE ZONE (56–69% FROM BOTTOM)
        </text>

        {/* Center vertical axis */}
        <line
          x1="300"
          y1="0"
          x2="300"
          y2="600"
          stroke="rgba(148, 163, 184, 0.35)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* Reference oval */}
        <ellipse
          cx="300"
          cy="278"
          rx="126"
          ry="177"
          fill="none"
          stroke="rgba(56, 189, 248, 0.45)"
          strokeWidth="1.25"
          strokeDasharray="5 5"
        />

        {/* Detected subject lines */}
        {crownFraction !== null && chinFraction !== null && (
          <>
            <line
              x1="150"
              y1={crownFraction * 600}
              x2="450"
              y2={crownFraction * 600}
              stroke="rgba(16, 185, 129, 0.85)"
              strokeWidth="1.5"
            />
            <line
              x1="150"
              y1={chinFraction * 600}
              x2="450"
              y2={chinFraction * 600}
              stroke="rgba(16, 185, 129, 0.85)"
              strokeWidth="1.5"
            />
          </>
        )}
        {eyeTopFraction !== null && (
          <line
            x1="110"
            y1={eyeTopFraction * 600}
            x2="490"
            y2={eyeTopFraction * 600}
            stroke="rgba(56, 189, 248, 0.95)"
            strokeWidth="1.75"
          />
        )}
      </svg>
    );
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0D1321]/90 overflow-hidden">
      {/* Top Viewport Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800/80 bg-slate-950/40">
        {/* Segmented View Mode Tabs */}
        <div
          role="tablist"
          aria-label="Preview mode"
          className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800"
        >
          {(
            [
              ['prepared', lang.workspace.preparedTab],
              ['original', lang.workspace.originalTab],
              ['side-by-side', lang.workspace.sideBySideTab],
              ['slider', lang.workspace.sliderTab],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={mode === key}
              type="button"
              onClick={() => setMode(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === key
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Overlay & Zoom Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            aria-pressed={showGuides}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showGuides
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{lang.workspace.guidesToggle}</span>
          </button>

          {mode === 'original' && head && (
            <button
              type="button"
              onClick={() => setShowLandmarks((v) => !v)}
              aria-pressed={showLandmarks}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showLandmarks
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{lang.workspace.landmarksToggle}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCropTune((v) => !v)}
            aria-pressed={showCropTune}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showCropTune
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Adjust Crop</span>
          </button>

          {(mode === 'prepared' || mode === 'original') && (
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900/70">
              <button
                type="button"
                aria-label={lang.workspace.zoomOut}
                onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
                className="p-1.5 text-slate-300 hover:text-white transition-colors"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label={lang.workspace.zoomIn}
                onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}
                className="p-1.5 text-slate-300 hover:text-white transition-colors"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                <button
                  type="button"
                  aria-label={lang.workspace.resetView}
                  onClick={handleResetView}
                  className="p-1.5 border-l border-slate-800 text-slate-300 hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onRequestNewPhoto}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{lang.workspace.replacePhoto}</span>
          </button>
        </div>
      </div>

      {/* Main Inspection Canvas */}
      <div className="relative flex-1 min-h-[440px] lg:min-h-[540px] flex items-center justify-center bg-[#080C15]/80 p-5 sm:p-7 overflow-hidden">
        {mode === 'prepared' && (
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`relative w-full max-w-[460px] aspect-square rounded-lg border border-slate-700/80 bg-white overflow-hidden shadow-xl ${
              zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div
              className="w-full h-full relative transition-transform duration-75"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
            >
              <img
                src={processed.objectUrl}
                alt="Prepared 600 by 600 DV Lottery photograph"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain select-none"
                draggable={false}
              />
              {renderDvGuideOverlay()}
            </div>
          </div>
        )}

        {mode === 'original' && (
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`relative max-w-full max-h-[500px] flex items-center justify-center rounded-lg border border-slate-800 studio-checkerboard overflow-hidden ${
              zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div
              className="relative inline-block transition-transform duration-75"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
            >
              <img
                src={originalDataUrl}
                alt="Original uploaded source photograph"
                referrerPolicy="no-referrer"
                className="max-h-[490px] w-auto object-contain block select-none"
                draggable={false}
              />
              <svg
                viewBox={`0 0 ${sourceMeta.width || 1} ${sourceMeta.height || 1}`}
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                {/* Show exact crop region */}
                {showGuides && (
                  <rect
                    x={crop.x}
                    y={crop.y}
                    width={crop.size}
                    height={crop.size}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={Math.max(2, sourceMeta.width * 0.004)}
                    strokeDasharray={`${sourceMeta.width * 0.012} ${sourceMeta.width * 0.008}`}
                  />
                )}
                {/* Show 68 landmarks & head box */}
                {showLandmarks && head && (
                  <>
                    <rect
                      x={head.boundingBox.x}
                      y={head.boundingBox.y}
                      width={head.boundingBox.width}
                      height={head.boundingBox.height}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={Math.max(1.5, sourceMeta.width * 0.003)}
                    />
                    <circle
                      cx={head.faceCenterX}
                      cy={head.topOfHeadY}
                      r={Math.max(3, sourceMeta.width * 0.007)}
                      fill="#F59E0B"
                    />
                    {head.landmarks68.map((pt, idx) => (
                      <circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r={Math.max(1.5, sourceMeta.width * 0.0032)}
                        fill="#38BDF8"
                      />
                    ))}
                  </>
                )}
              </svg>
            </div>
          </div>
        )}

        {mode === 'side-by-side' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-4xl items-center">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium text-slate-200">Original Source</span>
                <span className="font-mono tabular-nums">
                  {sourceMeta.width} × {sourceMeta.height} px · {sourceMeta.format}
                </span>
              </div>
              <div className="aspect-square w-full rounded-lg border border-slate-800 bg-slate-950/70 flex items-center justify-center overflow-hidden p-2">
                <div className="relative max-w-full max-h-full">
                  <img
                    src={originalDataUrl}
                    alt="Original source photograph"
                    referrerPolicy="no-referrer"
                    className="max-h-[340px] w-auto object-contain block"
                  />
                  {showGuides && (
                    <svg
                      viewBox={`0 0 ${sourceMeta.width || 1} ${sourceMeta.height || 1}`}
                      className="pointer-events-none absolute inset-0 w-full h-full"
                    >
                      <rect
                        x={crop.x}
                        y={crop.y}
                        width={crop.size}
                        height={crop.size}
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth={Math.max(2, sourceMeta.width * 0.005)}
                      />
                    </svg>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium text-slate-200">Prepared DV Output</span>
                <span className="font-mono tabular-nums">
                  600 × 600 px · JPEG · {(processed.exportedBytes.length / 1024).toFixed(1)} KB
                </span>
              </div>
              <div className="aspect-square w-full rounded-lg border border-slate-700 bg-white relative overflow-hidden">
                <img
                  src={processed.objectUrl}
                  alt="Prepared 600 by 600 DV photograph"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
                {renderDvGuideOverlay()}
              </div>
            </div>
          </div>
        )}

        {mode === 'slider' && (
          <div className="space-y-2 w-full max-w-[460px]">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Left: Original Crop</span>
              <span>Right: Prepared 600×600 JPEG</span>
            </div>
            <div
              ref={sliderContainerRef}
              onPointerDown={(e) => {
                handleSliderDrag(e.clientX);
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSliderDrag(e.clientX);
              }}
              className="relative aspect-square w-full rounded-lg border border-slate-700 bg-white overflow-hidden select-none cursor-ew-resize"
            >
              {/* Prepared Output (Base) */}
              <img
                src={processed.objectUrl}
                alt="Prepared output"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-contain"
                draggable={false}
              />

              {/* Original Cropped Region (Clipped on left) */}
              {croppedOriginalUrl && (
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src={croppedOriginalUrl}
                    alt="Original cropped region"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                    draggable={false}
                  />
                </div>
              )}

              {renderDvGuideOverlay()}

              {/* Divider handle */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-8 w-8 rounded-full border border-sky-300 bg-slate-950/90 text-sky-300 flex items-center justify-center shadow-lg">
                  <Move className="h-3.5 w-3.5" />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Optional Fine-Tune Framing Controls */}
      {showCropTune && (
        <div className="border-t border-slate-800 bg-slate-950/70 px-5 py-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-200">
              Square Crop Framing Adjustment (No Pixel Alteration)
            </span>
            <button
              type="button"
              onClick={() => onChangeCropAdjustment({ panX: 0, panY: 0, zoom: 1 })}
              className="text-xs text-sky-400 hover:text-sky-300 transition-colors"
            >
              Auto-Center to DV Spec
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Crop Zoom</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {Math.round(cropAdjustment.zoom * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.45}
                step={0.02}
                value={cropAdjustment.zoom}
                onChange={(e) =>
                  onChangeCropAdjustment({
                    ...cropAdjustment,
                    zoom: Number(e.target.value),
                  })
                }
                className="w-full accent-sky-400"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Horizontal Shift</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {Math.round(cropAdjustment.panX * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={-0.22}
                max={0.22}
                step={0.01}
                value={cropAdjustment.panX}
                onChange={(e) =>
                  onChangeCropAdjustment({
                    ...cropAdjustment,
                    panX: Number(e.target.value),
                  })
                }
                className="w-full accent-sky-400"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Vertical Shift</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {Math.round(cropAdjustment.panY * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={-0.22}
                max={0.22}
                step={0.01}
                value={cropAdjustment.panY}
                onChange={(e) =>
                  onChangeCropAdjustment({
                    ...cropAdjustment,
                    panY: Number(e.target.value),
                  })
                }
                className="w-full accent-sky-400"
              />
            </label>
          </div>
        </div>
      )}

      {/* Unboxed File Metadata Bar (Zero-Pill) */}
      <div className="border-t border-slate-800/80 bg-slate-950/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-medium text-slate-200 truncate max-w-[220px]">{fileName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {(sourceMeta.fileSizeBytes / 1024).toFixed(1)} KB
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {sourceMeta.width} × {sourceMeta.height} px
          </span>
          <span aria-hidden="true">·</span>
          <span>{sourceMeta.format}</span>
          <span aria-hidden="true">·</span>
          <span>{sourceMeta.colorSpace}</span>
        </div>
        <span className="text-slate-500">Original preserved untouched</span>
      </div>
    </section>
  );
}
