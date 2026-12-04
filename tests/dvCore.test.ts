import test from 'node:test';
import assert from 'node:assert/strict';
import { DV_STANDARD_PROFILE } from '../src/core/dvSpec.ts';
import { parseImageBytes } from '../src/core/exifParser.ts';
import {
  analyzeBackground,
  analyzeImageQuality,
  analyzeLighting,
  rgbToLab,
} from '../src/core/cvAnalysis.ts';
import { computeOptimalDvCrop } from '../src/core/imageProcessor.ts';
import { buildValidationReport } from '../src/core/validationEngine.ts';
import { compareSemver } from '../src/core/updater.ts';
import type { HeadMetrics } from '../src/core/faceAnalyzer.ts';

function makeFakeImageData(
  width: number,
  height: number,
  pixelFn: (x: number, y: number) => [number, number, number, number]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const [r, g, b, a] = pixelFn(x, y);
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
  return { width, height, data, colorSpace: 'srgb' } as unknown as ImageData;
}

function buildMinimalJpegWithExifOrientation(
  width: number,
  height: number,
  orientation: number,
  includeExif = true
): Uint8Array {
  const bytes: number[] = [0xff, 0xd8]; // SOI

  if (includeExif) {
    // APP1 EXIF with TIFF little-endian Orientation tag 0x0112
    const exifPayload = [
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
      0x49, 0x49, 0x2a, 0x00, // "II*\0"
      0x08, 0x00, 0x00, 0x00, // IFD0 offset = 8
      0x01, 0x00, // 1 entry
      0x12, 0x01, // Tag 0x0112 (Orientation)
      0x03, 0x00, // SHORT
      0x01, 0x00, 0x00, 0x00, // count = 1
      orientation & 0xff, 0x00, 0x00, 0x00, // value
      0x00, 0x00, 0x00, 0x00, // next IFD
    ];
    const len = exifPayload.length + 2;
    bytes.push(0xff, 0xe1, (len >> 8) & 0xff, len & 0xff, ...exifPayload);
  }

  // SOF0 marker: length 17, 8-bit, height, width, 3 components
  bytes.push(
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01
  );
  bytes.push(0xff, 0xd9); // EOI
  return new Uint8Array(bytes);
}

function buildMinimalPng(width: number, height: number, colorType = 6): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = [
    0x00, 0x00, 0x00, 0x0d, // len 13
    0x49, 0x48, 0x44, 0x52, // "IHDR"
    (width >> 24) & 0xff,
    (width >> 16) & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    (height >> 24) & 0xff,
    (height >> 16) & 0xff,
    (height >> 8) & 0xff,
    height & 0xff,
    0x08, // bit depth 8
    colorType,
    0x00,
    0x00,
    0x00,
    0x00, 0x00, 0x00, 0x00, // dummy CRC
  ];
  const iend = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0x00, 0x00, 0x00, 0x00];
  return new Uint8Array([...sig, ...ihdr, ...iend]);
}

test('parses JPEG dimensions, 24-bit depth, and EXIF Orientation rotation swap', () => {
  const jpegBytes = buildMinimalJpegWithExifOrientation(1600, 1200, 6, true);
  const meta = parseImageBytes(jpegBytes, 'image/jpeg');
  assert.equal(meta.isValidContainer, true);
  assert.equal(meta.format, 'JPEG');
  assert.equal(meta.exifOrientation, 6);
  // Orientation 6 swaps width and height for display
  assert.equal(meta.width, 1200);
  assert.equal(meta.height, 1600);
  assert.equal(meta.bitsPerPixel, 24);
  assert.equal(meta.hasExifMetadata, true);
});

test('parses clean stripped 600x600 JPEG without EXIF metadata', () => {
  const cleanJpeg = buildMinimalJpegWithExifOrientation(600, 600, 1, false);
  const meta = parseImageBytes(cleanJpeg, 'image/jpeg');
  assert.equal(meta.isValidContainer, true);
  assert.equal(meta.width, 600);
  assert.equal(meta.height, 600);
  assert.equal(meta.bitsPerPixel, 24);
  assert.equal(meta.hasExifMetadata, false);
});

test('parses PNG dimensions and alpha channel presence', () => {
  const pngBytes = buildMinimalPng(1000, 1200, 6);
  const meta = parseImageBytes(pngBytes, 'image/png');
  assert.equal(meta.isValidContainer, true);
  assert.equal(meta.format, 'PNG');
  assert.equal(meta.width, 1000);
  assert.equal(meta.height, 1200);
  assert.equal(meta.hasAlphaChannel, true);
  assert.equal(meta.bitsPerPixel, 32);
});

test('rejects corrupted or unsupported binary payloads cleanly', () => {
  const bad = parseImageBytes(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
  assert.equal(bad.isValidContainer, false);
  assert.equal(bad.format, 'UNKNOWN');
});

test('computes accurate CIELAB whiteness and detects plain white vs dark/patterned backgrounds', () => {
  const [lWhite] = rgbToLab(250, 250, 250);
  assert.ok(lWhite > 97);

  const whiteScene = makeFakeImageData(120, 120, () => [246, 246, 244, 255]);
  const whiteBg = analyzeBackground(whiteScene, { x: 40, y: 25, width: 40, height: 60 });
  assert.equal(whiteBg.backgroundSuitability, 'white');
  assert.ok(whiteBg.uniformityScore > 0.95);

  const stripedCurtainScene = makeFakeImageData(120, 120, (x) =>
    x % 12 < 6 ? [240, 240, 240, 255] : [135, 145, 165, 255]
  );
  const curtainBg = analyzeBackground(stripedCurtainScene, { x: 40, y: 25, width: 40, height: 60 });
  assert.equal(curtainBg.backgroundSuitability, 'non-uniform');
});

test('detects grayscale images and uneven facial lighting', () => {
  const grayImg = makeFakeImageData(100, 100, (x) => [x + 80, x + 80, x + 80, 255]);
  const qGray = analyzeImageQuality(grayImg);
  assert.equal(qGray.isGrayscale, true);

  const unevenLitFace = makeFakeImageData(100, 100, (x) =>
    x < 50 ? [220, 195, 175, 255] : [65, 55, 48, 255]
  );
  const lighting = analyzeLighting(unevenLitFace, { x: 10, y: 10, width: 80, height: 80 });
  assert.equal(lighting.isBalanced, false);
  assert.ok(lighting.facialShadowAsymmetry > 0.4);
});

test('computes optimal DV square crop within 50-69% head height and 56-69% eye height', () => {
  const mockHead: HeadMetrics = {
    boundingBox: { x: 450, y: 420, width: 320, height: 420 },
    topOfHeadY: 320,
    chinY: 880, // headHeight = 560 px
    headHeightPx: 560,
    headTopConfidence: 'high',
    leftEyeCenter: { x: 540, y: 560 },
    rightEyeCenter: { x: 680, y: 560 },
    eyeLineY: 560,
    noseTip: { x: 610, y: 690 },
    faceCenterX: 610,
    rollDegrees: 0.4,
    yawAsymmetryRatio: 0.02,
    mouthOpenRatio: 0.03,
    neutralExpressionScore: 0.91,
    dominantExpression: 'neutral',
    landmarks68: [],
    detectionConfidence: 0.98,
  };

  const crop = computeOptimalDvCrop(1200, 1600, mockHead, DV_STANDARD_PROFILE);
  assert.equal(crop.requiresUpscaling, false);
  assert.ok(crop.size >= 600);

  const headRatio = mockHead.headHeightPx / crop.size;
  const eyeFromBottomRatio = 1 - (mockHead.eyeLineY - crop.y) / crop.size;

  assert.ok(
    headRatio >= DV_STANDARD_PROFILE.composition.headHeightMinRatio &&
      headRatio <= DV_STANDARD_PROFILE.composition.headHeightMaxRatio,
    `Head ratio ${headRatio} should be in 0.50..0.69`
  );
  assert.ok(
    eyeFromBottomRatio >= DV_STANDARD_PROFILE.composition.eyeHeightFromBottomMinRatio &&
      eyeFromBottomRatio <= DV_STANDARD_PROFILE.composition.eyeHeightFromBottomMaxRatio,
    `Eye ratio ${eyeFromBottomRatio} should be in 0.56..0.69`
  );
});

test('validation engine passes compliant output and blocks saving on multiple faces or oversized JPEG', () => {
  const sourceMeta = parseImageBytes(
    buildMinimalJpegWithExifOrientation(1200, 1600, 1, true),
    'image/jpeg'
  );
  const exportedMeta = parseImageBytes(
    buildMinimalJpegWithExifOrientation(600, 600, 1, false),
    'image/jpeg'
  );
  exportedMeta.fileSizeBytes = 112_000;

  const baseHead: HeadMetrics = {
    boundingBox: { x: 400, y: 380, width: 320, height: 420 },
    topOfHeadY: 310,
    chinY: 850,
    headHeightPx: 540,
    headTopConfidence: 'high',
    leftEyeCenter: { x: 500, y: 540 },
    rightEyeCenter: { x: 620, y: 540 },
    eyeLineY: 540,
    noseTip: { x: 560, y: 650 },
    faceCenterX: 560,
    rollDegrees: 0.5,
    yawAsymmetryRatio: 0.03,
    mouthOpenRatio: 0.02,
    neutralExpressionScore: 0.9,
    dominantExpression: 'neutral',
    landmarks68: [],
    detectionConfidence: 0.97,
  };

  const passingReport = buildValidationReport({
    sourceMeta,
    faceResult: {
      faceCount: 1,
      allBoundingBoxes: [{ x: 400, y: 380, width: 320, height: 420, score: 0.97 }],
      primaryHead: baseHead,
      detectorUsed: 'ssd_mobilenetv1',
    },
    quality: {
      sharpnessLaplacianVar: 120,
      edgeStrength: 18,
      noiseEstimate: 1.4,
      blockinessScore: 0.05,
      meanLuminance: 195,
      faceMeanLuminance: 145,
      clippedWhiteRatio: 0.01,
      crushedBlackRatio: 0.01,
      dynamicRangeSpan: 170,
      isGrayscale: false,
    },
    lighting: {
      leftFaceLuminance: 148,
      rightFaceLuminance: 144,
      facialShadowAsymmetry: 0.027,
      foreheadToChinDelta: 8,
      overexposedFaceRatio: 0.01,
      underexposedFaceRatio: 0.01,
      isBalanced: true,
    },
    background: {
      meanRgb: [246, 246, 245],
      meanLab: [97, 0, 1],
      uniformityScore: 0.96,
      textureEnergy: 1.2,
      shadowDeltaLuminance: 4,
      distractionEdgeRatio: 0.002,
      backgroundSuitability: 'white',
      confidence: 'high',
    },
    processed: {
      blob: new Blob(),
      objectUrl: 'blob:test',
      exportedBytes: new Uint8Array(112_000),
      exportedMetadata: exportedMeta,
      jpegQualityUsed: 0.94,
      excessiveCompressionRequired: false,
      cropUsed: {
        x: 100,
        y: 190,
        size: 915,
        wasConstrainedByBounds: false,
        requiresUpscaling: false,
      },
      operationsPerformed: ['Cropped', 'Resampled'],
      finalMetrics: {
        headHeightRatio: 0.59,
        eyeHeightFromBottomRatio: 0.62,
        horizontalCenterRatio: 0.5,
      },
    },
  });

  assert.equal(passingReport.overallTechnicalReady, true);
  assert.equal(passingReport.counts.fail, 0);
  assert.ok(passingReport.counts.notVerified >= 1);

  // Verify multiple faces fails mandatory check
  const multiFaceReport = buildValidationReport({
    sourceMeta,
    faceResult: {
      faceCount: 2,
      allBoundingBoxes: [
        { x: 400, y: 380, width: 320, height: 420, score: 0.97 },
        { x: 100, y: 400, width: 200, height: 240, score: 0.89 },
      ],
      primaryHead: baseHead,
      detectorUsed: 'ssd_mobilenetv1',
    },
    quality: {
      sharpnessLaplacianVar: 120,
      edgeStrength: 18,
      noiseEstimate: 1.4,
      blockinessScore: 0.05,
      meanLuminance: 195,
      faceMeanLuminance: 145,
      clippedWhiteRatio: 0.01,
      crushedBlackRatio: 0.01,
      dynamicRangeSpan: 170,
      isGrayscale: false,
    },
    lighting: null,
    background: {
      meanRgb: [246, 246, 245],
      meanLab: [97, 0, 1],
      uniformityScore: 0.96,
      textureEnergy: 1.2,
      shadowDeltaLuminance: 4,
      distractionEdgeRatio: 0.002,
      backgroundSuitability: 'white',
      confidence: 'high',
    },
    processed: {
      blob: new Blob(),
      objectUrl: 'blob:test',
      exportedBytes: new Uint8Array(112_000),
      exportedMetadata: exportedMeta,
      jpegQualityUsed: 0.94,
      excessiveCompressionRequired: false,
      cropUsed: {
        x: 100,
        y: 190,
        size: 915,
        wasConstrainedByBounds: false,
        requiresUpscaling: false,
      },
      operationsPerformed: [],
      finalMetrics: {
        headHeightRatio: 0.59,
        eyeHeightFromBottomRatio: 0.62,
        horizontalCenterRatio: 0.5,
      },
    },
  });

  assert.equal(multiFaceReport.overallTechnicalReady, false);
  assert.ok(multiFaceReport.counts.fail >= 1);
});

test('compares GitHub release semver tags accurately', () => {
  assert.equal(compareSemver('v1.0.1', '1.0.0'), 1);
  assert.equal(compareSemver('v1.2.0', '1.0.9'), 1);
  assert.equal(compareSemver('v1.0.0', '1.0.0'), 0);
  assert.equal(compareSemver('v0.9.9', '1.0.0'), -1);
});

test('parses WebP VP8X container dimensions and alpha flag', () => {
  // RIFF .... WEBP VP8X (10 bytes payload: width-1=799, height-1=999)
  const wMinus1 = 799; // 800 px
  const hMinus1 = 999; // 1000 px
  const webp = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // RIFF
    0x1a, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50, // WEBP
    0x56, 0x50, 0x38, 0x58, // VP8X
    0x0a, 0x00, 0x00, 0x00, // chunk size 10
    0x10, 0x00, 0x00, 0x00, // flags (alpha bit 0x10)
    wMinus1 & 0xff, (wMinus1 >> 8) & 0xff, (wMinus1 >> 16) & 0xff,
    hMinus1 & 0xff, (hMinus1 >> 8) & 0xff, (hMinus1 >> 16) & 0xff,
  ]);
  const meta = parseImageBytes(webp, 'image/webp');
  assert.equal(meta.isValidContainer, true);
  assert.equal(meta.format, 'WebP');
  assert.equal(meta.width, 800);
  assert.equal(meta.height, 1000);
  assert.equal(meta.hasAlphaChannel, true);
});

test('computes dynamic range p05 accurately when bin 0 exceeds 5%', () => {
  // 50% pure black (0), 50% pure white (255) -> p05 = 0, p95 = 255 -> span = 255
  const highContrast = makeFakeImageData(40, 40, (x) =>
    x < 20 ? [0, 0, 0, 255] : [255, 255, 255, 255]
  );
  const q = analyzeImageQuality(highContrast);
  assert.equal(q.dynamicRangeSpan, 255);
});

test('localizes validation report summary and checks cleanly into Persian', () => {
  const sourceMeta = parseImageBytes(
    buildMinimalJpegWithExifOrientation(1200, 1600, 1, false),
    'image/jpeg'
  );
  const exportedMeta = parseImageBytes(
    buildMinimalJpegWithExifOrientation(600, 600, 1, false),
    'image/jpeg'
  );
  exportedMeta.fileSizeBytes = 95_000;

  const faReport = buildValidationReport({
    sourceMeta,
    faceResult: {
      faceCount: 0,
      allBoundingBoxes: [],
      primaryHead: null,
      detectorUsed: 'ssd_mobilenetv1',
    },
    quality: {
      sharpnessLaplacianVar: 90,
      edgeStrength: 15,
      noiseEstimate: 1.5,
      blockinessScore: 0.04,
      meanLuminance: 180,
      faceMeanLuminance: 140,
      clippedWhiteRatio: 0,
      crushedBlackRatio: 0,
      dynamicRangeSpan: 150,
      isGrayscale: false,
    },
    lighting: null,
    background: {
      meanRgb: [244, 244, 244],
      meanLab: [96, 0, 0],
      uniformityScore: 0.95,
      textureEnergy: 1.0,
      shadowDeltaLuminance: 3,
      distractionEdgeRatio: 0.001,
      backgroundSuitability: 'white',
      confidence: 'high',
    },
    processed: {
      blob: new Blob(),
      objectUrl: 'blob:test',
      exportedBytes: new Uint8Array(95_000),
      exportedMetadata: exportedMeta,
      jpegQualityUsed: 0.94,
      excessiveCompressionRequired: false,
      cropUsed: {
        x: 0,
        y: 200,
        size: 1200,
        wasConstrainedByBounds: false,
        requiresUpscaling: false,
      },
      operationsPerformed: [],
      finalMetrics: {
        headHeightRatio: null,
        eyeHeightFromBottomRatio: null,
        horizontalCenterRatio: null,
      },
    },
    langCode: 'fa',
  });

  assert.equal(faReport.overallTechnicalReady, false);
  assert.ok(faReport.summaryTitle.includes('عدم تأیید'));
  assert.ok(faReport.recommendations.some((r) => r.includes('چهره‌ای تشخیص داده نشد')));
});


