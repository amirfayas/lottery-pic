/**
 * Authenticity-Preserving Technical Image Processor
 * Performs ONLY permitted technical operations:
 * - EXIF orientation normalization
 * - Square composition cropping
 * - High-quality resampling to 600 x 600 px
 * - Format conversion to 24-bit sRGB JPEG
 * - Adaptive file-size optimization (<= 240 KB)
 * - Unnecessary metadata removal
 * - Post-export binary verification
 */

import { DV_STANDARD_PROFILE, type DVPhotoProfile } from './dvSpec';
import { parseImageBytes, type ParsedImageMetadata } from './exifParser';
import type { HeadMetrics } from './faceAnalyzer';

export interface CropRect {
  x: number;
  y: number;
  size: number;
  wasConstrainedByBounds: boolean;
  requiresUpscaling: boolean;
}

export interface CropAdjustment {
  /** Normalized pan offset relative to crop size (-0.25 .. +0.25) */
  panX: number;
  panY: number;
  /** Zoom multiplier around auto-crop (0.75 .. 1.45) */
  zoom: number;
}

export interface ProcessedOutput {
  blob: Blob;
  objectUrl: string;
  exportedBytes: Uint8Array;
  exportedMetadata: ParsedImageMetadata;
  jpegQualityUsed: number;
  excessiveCompressionRequired: boolean;
  cropUsed: CropRect;
  operationsPerformed: string[];
  /** Ratios inside the final 600x600 output */
  finalMetrics: {
    headHeightRatio: number | null;
    eyeHeightFromBottomRatio: number | null;
    horizontalCenterRatio: number | null;
  };
}

async function loadHtmlImageFallback(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image file.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function decodeImageToNormalizedCanvas(
  file: Blob,
  metadata: ParsedImageMetadata
): Promise<{ canvas: HTMLCanvasElement; imageData: ImageData }> {
  let sourceDrawable: ImageBitmap | HTMLImageElement;
  let width = 0;
  let height = 0;

  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: 'from-image',
      colorSpaceConversion: 'default',
    });
    sourceDrawable = bitmap;
    width = bitmap.width;
    height = bitmap.height;
  } catch {
    const img = await loadHtmlImageFallback(file);
    sourceDrawable = img;
    width = img.naturalWidth;
    height = img.naturalHeight;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  if (!ctx) {
    if ('close' in sourceDrawable) sourceDrawable.close();
    throw new Error('2D canvas rendering context is unavailable.');
  }

  if (metadata.hasAlphaChannel) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.drawImage(sourceDrawable, 0, 0);
  if ('close' in sourceDrawable) sourceDrawable.close();

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { canvas, imageData };
}

export function createCanvasPreviewObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL('image/jpeg', 0.92));
        }
      },
      'image/jpeg',
      0.93
    );
  });
}

export function computeOptimalDvCrop(
  sourceWidth: number,
  sourceHeight: number,
  head: HeadMetrics | null,
  profile: DVPhotoProfile = DV_STANDARD_PROFILE,
  adjustment: CropAdjustment = { panX: 0, panY: 0, zoom: 1 }
): CropRect {
  const maxPossibleSquare = Math.min(sourceWidth, sourceHeight);

  if (!head) {
    const baseSize = Math.max(100, Math.round(maxPossibleSquare / Math.max(0.5, adjustment.zoom)));
    const clampedSize = Math.min(maxPossibleSquare, baseSize);
    const baseX = (sourceWidth - clampedSize) * 0.5 + adjustment.panX * clampedSize;
    const baseY = (sourceHeight - clampedSize) * 0.5 + adjustment.panY * clampedSize;
    const x = Math.max(0, Math.min(sourceWidth - clampedSize, Math.round(baseX)));
    const y = Math.max(0, Math.min(sourceHeight - clampedSize, Math.round(baseY)));
    return {
      x,
      y,
      size: clampedSize,
      wasConstrainedByBounds: false,
      requiresUpscaling: clampedSize < profile.dimensions.widthPx,
    };
  }

  // Target cropSize so headHeightPx / cropSize = headHeightTargetRatio (0.59)
  const idealCropFromHead = head.headHeightPx / profile.composition.headHeightTargetRatio;
  const adjustedSize = idealCropFromHead / Math.max(0.65, Math.min(1.6, adjustment.zoom));

  let wasConstrainedByBounds = false;
  let cropSize = Math.round(adjustedSize);
  if (cropSize > maxPossibleSquare) {
    cropSize = maxPossibleSquare;
    wasConstrainedByBounds = true;
  }
  cropSize = Math.max(80, cropSize);

  // Target eyeLineY at (1 - eyeHeightFromBottomTargetRatio) = 0.38 from top of crop
  const targetEyeTopFraction = 1 - profile.composition.eyeHeightFromBottomTargetRatio;
  let cropY = head.eyeLineY - cropSize * targetEyeTopFraction + adjustment.panY * cropSize;
  let cropX = head.faceCenterX - cropSize * 0.5 + adjustment.panX * cropSize;

  // Keep crop strictly inside source boundaries (never invent synthetic margins)
  if (cropX < 0) {
    cropX = 0;
    wasConstrainedByBounds = true;
  } else if (cropX + cropSize > sourceWidth) {
    cropX = sourceWidth - cropSize;
    wasConstrainedByBounds = true;
  }

  if (cropY < 0) {
    cropY = 0;
    wasConstrainedByBounds = true;
  } else if (cropY + cropSize > sourceHeight) {
    cropY = sourceHeight - cropSize;
    wasConstrainedByBounds = true;
  }

  return {
    x: Math.round(cropX),
    y: Math.round(cropY),
    size: cropSize,
    wasConstrainedByBounds,
    requiresUpscaling: cropSize < profile.dimensions.widthPx,
  };
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode 600×600 JPEG buffer.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Stepped multi-pass high-quality resampling down to 600 x 600 px
 * avoiding harsh aliasing or artificial sharpening.
 */
function renderResampledSquareCanvas(
  sourceCanvas: HTMLCanvasElement,
  crop: CropRect,
  targetSize: number
): HTMLCanvasElement {
  let currentCanvas = document.createElement('canvas');
  let currentWidth = crop.size;
  let currentHeight = crop.size;
  currentCanvas.width = currentWidth;
  currentCanvas.height = currentHeight;

  const initCtx = currentCanvas.getContext('2d', { colorSpace: 'srgb' });
  if (!initCtx) throw new Error('Unable to create intermediate resampling canvas.');
  initCtx.fillStyle = '#ffffff';
  initCtx.fillRect(0, 0, currentWidth, currentHeight);
  initCtx.imageSmoothingEnabled = true;
  initCtx.imageSmoothingQuality = 'high';
  initCtx.drawImage(
    sourceCanvas,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    0,
    0,
    currentWidth,
    currentHeight
  );

  // Halve step-by-step when source crop is > 2x targetSize
  while (currentWidth * 0.5 > targetSize) {
    const nextW = Math.max(targetSize, Math.round(currentWidth * 0.5));
    const nextH = nextW;
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d', { colorSpace: 'srgb' });
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(currentCanvas, 0, 0, currentWidth, currentHeight, 0, 0, nextW, nextH);
    currentCanvas = stepCanvas;
    currentWidth = nextW;
    currentHeight = nextH;
  }

  if (currentWidth === targetSize) {
    return currentCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetSize;
  finalCanvas.height = targetSize;
  const finalCtx = finalCanvas.getContext('2d', { colorSpace: 'srgb' });
  if (!finalCtx) throw new Error('Unable to create 600×600 output canvas.');
  finalCtx.fillStyle = '#ffffff';
  finalCtx.fillRect(0, 0, targetSize, targetSize);
  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = 'high';
  finalCtx.drawImage(currentCanvas, 0, 0, currentWidth, currentHeight, 0, 0, targetSize, targetSize);
  return finalCanvas;
}

export async function processToDvJpeg(
  sourceCanvas: HTMLCanvasElement,
  sourceMetadata: ParsedImageMetadata,
  head: HeadMetrics | null,
  adjustment: CropAdjustment = { panX: 0, panY: 0, zoom: 1 },
  profile: DVPhotoProfile = DV_STANDARD_PROFILE
): Promise<ProcessedOutput> {
  const crop = computeOptimalDvCrop(
    sourceCanvas.width,
    sourceCanvas.height,
    head,
    profile,
    adjustment
  );

  const targetSize = profile.dimensions.widthPx;
  const outputCanvas = renderResampledSquareCanvas(sourceCanvas, crop, targetSize);

  // Adaptive highest-quality JPEG search <= 240 KB
  let bestBlob: Blob | null = null;
  let bestQuality = profile.quality.maxJpegQuality;
  let excessiveCompressionRequired = false;

  const highAttempt = await canvasToJpegBlob(outputCanvas, profile.quality.maxJpegQuality);
  if (highAttempt.size <= profile.fileSize.maxBytes) {
    bestBlob = highAttempt;
    bestQuality = profile.quality.maxJpegQuality;
  } else {
    // Binary search between minJpegQuality (0.72) and maxJpegQuality (0.96)
    let low = profile.quality.minJpegQuality;
    let high = profile.quality.maxJpegQuality;
    for (let iter = 0; iter < 6; iter++) {
      const mid = Math.round(((low + high) * 0.5) * 100) / 100;
      const attempt = await canvasToJpegBlob(outputCanvas, mid);
      if (attempt.size <= profile.fileSize.maxBytes) {
        bestBlob = attempt;
        bestQuality = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    // If still > 240 KB even at 0.72, test down to 0.58 and flag warning
    if (!bestBlob) {
      excessiveCompressionRequired = true;
      for (const fallbackQ of [0.68, 0.62, 0.55]) {
        const attempt = await canvasToJpegBlob(outputCanvas, fallbackQ);
        bestBlob = attempt;
        bestQuality = fallbackQ;
        if (attempt.size <= profile.fileSize.maxBytes) break;
      }
    }
  }

  if (!bestBlob) {
    throw new Error('Unable to generate JPEG output file.');
  }

  const exportedBuffer = await bestBlob.arrayBuffer();
  const exportedBytes = new Uint8Array(exportedBuffer);
  const exportedMetadata = parseImageBytes(exportedBytes, 'image/jpeg');
  const objectUrl = URL.createObjectURL(bestBlob);

  // Compute exact composition metrics inside the final 600x600 output frame
  let headHeightRatio: number | null = null;
  let eyeHeightFromBottomRatio: number | null = null;
  let horizontalCenterRatio: number | null = null;

  if (head) {
    headHeightRatio = Math.round((head.headHeightPx / crop.size) * 1000) / 1000;
    const eyeYInCrop = (head.eyeLineY - crop.y) / crop.size;
    eyeHeightFromBottomRatio = Math.round((1 - eyeYInCrop) * 1000) / 1000;
    horizontalCenterRatio = Math.round(((head.faceCenterX - crop.x) / crop.size) * 1000) / 1000;
  }

  const operationsPerformed: string[] = [];
  if (sourceMetadata.exifOrientation !== 1) {
    operationsPerformed.push(`Applied EXIF orientation normalization (tag ${sourceMetadata.exifOrientation} → 1)`);
  }
  operationsPerformed.push(
    `Cropped square composition (${crop.size} × ${crop.size} px at x=${crop.x}, y=${crop.y})`
  );
  if (crop.size !== targetSize) {
    operationsPerformed.push(
      `Resampled cleanly to ${targetSize} × ${targetSize} px (${crop.size > targetSize ? 'multi-step downscale' : 'upscale flagged'})`
    );
  }
  if (sourceMetadata.format !== 'JPEG') {
    operationsPerformed.push(`Converted format from ${sourceMetadata.format} to JPEG`);
  }
  operationsPerformed.push('Encoded in 24-bit sRGB color space');
  operationsPerformed.push(
    `Optimized JPEG encoding (q=${Math.round(bestQuality * 100)}%, ${(exportedBytes.length / 1024).toFixed(1)} KB)`
  );
  if (sourceMetadata.hasExifMetadata || sourceMetadata.hasXmpOrIptcMetadata) {
    operationsPerformed.push('Stripped EXIF, XMP, and IPTC metadata from exported copy');
  }
  operationsPerformed.push('Preserved original source file untouched');

  return {
    blob: bestBlob,
    objectUrl,
    exportedBytes,
    exportedMetadata,
    jpegQualityUsed: bestQuality,
    excessiveCompressionRequired,
    cropUsed: crop,
    operationsPerformed,
    finalMetrics: {
      headHeightRatio,
      eyeHeightFromBottomRatio,
      horizontalCenterRatio,
    },
  };
}
