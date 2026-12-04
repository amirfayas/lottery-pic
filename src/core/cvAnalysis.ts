/**
 * Local Pixel-Level Computer Vision Analysis Engine
 * Measures sharpness (Laplacian variance), noise, JPEG blockiness, exposure,
 * facial lighting symmetry, background color/uniformity/texture/shadows,
 * and crown/top-of-head contour localization.
 */

export interface BoxRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QualityMetrics {
  sharpnessLaplacianVar: number;
  edgeStrength: number;
  noiseEstimate: number;
  blockinessScore: number;
  meanLuminance: number;
  faceMeanLuminance: number;
  clippedWhiteRatio: number; // >= 252
  crushedBlackRatio: number; // <= 6
  dynamicRangeSpan: number; // p95 - p05
  isGrayscale: boolean;
}

export interface BackgroundMetrics {
  meanRgb: [number, number, number];
  meanLab: [number, number, number]; // L*, a*, b*
  uniformityScore: number; // 0..1
  textureEnergy: number; // local gradient std in background
  shadowDeltaLuminance: number; // upper background vs head-level background delta
  distractionEdgeRatio: number; // strong edges in background
  backgroundSuitability: 'white' | 'off-white' | 'tinted-or-dark' | 'non-uniform' | 'indeterminate';
  confidence: 'high' | 'medium' | 'low';
}

export interface LightingMetrics {
  leftFaceLuminance: number;
  rightFaceLuminance: number;
  facialShadowAsymmetry: number; // |L - R| / max(L, R, 1)
  foreheadToChinDelta: number;
  overexposedFaceRatio: number;
  underexposedFaceRatio: number;
  isBalanced: boolean;
}

function rgbToLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Convert sRGB (0..255) to CIELAB (D65) */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const srgb = [r / 255, g / 255, b / 255].map((v) =>
    v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  );
  const x = (srgb[0] * 0.4124564 + srgb[1] * 0.3575761 + srgb[2] * 0.1804375) / 0.95047;
  const y = (srgb[0] * 0.2126729 + srgb[1] * 0.7151522 + srgb[2] * 0.0721750) / 1.0;
  const z = (srgb[0] * 0.0193339 + srgb[1] * 0.1191920 + srgb[2] * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  const lStar = 116 * fy - 16;
  const aStar = 500 * (fx - fy);
  const bStar = 200 * (fy - fz);
  return [lStar, aStar, bStar];
}

export function analyzeImageQuality(
  imageData: ImageData,
  faceBox?: BoxRegion | null
): QualityMetrics {
  const { width, height, data } = imageData;
  const totalPixels = width * height;
  const luma = new Float32Array(totalPixels);
  const histogram = new Uint32Array(256);

  let sumLuma = 0;
  let clippedWhite = 0;
  let crushedBlack = 0;
  let colorDiffSum = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const y = rgbToLuminance(r, g, b);
    luma[i] = y;
    sumLuma += y;

    const bin = Math.max(0, Math.min(255, Math.round(y)));
    histogram[bin]++;

    if (r >= 252 && g >= 252 && b >= 252) clippedWhite++;
    if (y <= 6) crushedBlack++;
    colorDiffSum += Math.abs(r - g) + Math.abs(g - b) + Math.abs(r - b);
  }

  const isGrayscale = colorDiffSum / Math.max(1, totalPixels) < 2.2;

  // Dynamic range p05..p95
  let accum = 0;
  let p05 = 0;
  let foundP05 = false;
  let p95 = 255;
  for (let b = 0; b < 256; b++) {
    accum += histogram[b];
    if (!foundP05 && accum >= totalPixels * 0.05) {
      p05 = b;
      foundP05 = true;
    }
    if (accum >= totalPixels * 0.95) {
      p95 = b;
      break;
    }
  }

  // Region of interest for sharpness & face luminance
  const roiX0 = faceBox ? Math.max(1, Math.floor(faceBox.x)) : 1;
  const roiY0 = faceBox ? Math.max(1, Math.floor(faceBox.y)) : 1;
  const roiX1 = faceBox ? Math.min(width - 2, Math.floor(faceBox.x + faceBox.width)) : width - 2;
  const roiY1 = faceBox ? Math.min(height - 2, Math.floor(faceBox.y + faceBox.height)) : height - 2;

  // Normalize ROI scale so sharpness is comparable across resolutions (step sampling if huge)
  const roiW = Math.max(1, roiX1 - roiX0);
  const roiH = Math.max(1, roiY1 - roiY0);
  const step = Math.max(1, Math.floor(Math.min(roiW, roiH) / 140));

  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  let edgeSum = 0;
  let noiseSum = 0;
  let faceLumaSum = 0;

  for (let y = roiY0; y <= roiY1; y += step) {
    for (let x = roiX0; x <= roiX1; x += step) {
      const c = y * width + x;
      const center = luma[c];
      faceLumaSum += center;

      const up = luma[(y - 1) * width + x];
      const down = luma[(y + 1) * width + x];
      const left = luma[y * width + (x - 1)];
      const right = luma[y * width + (x + 1)];

      const lap = up + down + left + right - 4 * center;
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;

      const gx = Math.abs(right - left);
      const gy = Math.abs(down - up);
      edgeSum += Math.sqrt(gx * gx + gy * gy);

      // Local smooth residual for high-frequency noise estimation
      const avg4 = (up + down + left + right) * 0.25;
      if (gx + gy < 18) {
        noiseSum += Math.abs(center - avg4);
      }
    }
  }

  const meanLap = lapCount > 0 ? lapSum / lapCount : 0;
  const sharpnessLaplacianVar =
    lapCount > 0 ? lapSqSum / lapCount - meanLap * meanLap : 0;

  // 8x8 JPEG blockiness check across entire image
  let boundaryDiff = 0;
  let boundaryCount = 0;
  let interiorDiff = 0;
  let interiorCount = 0;
  const yStep = Math.max(1, Math.floor(height / 200));

  for (let y = 8; y < height - 8; y += yStep) {
    for (let x = 8; x < width - 8; x++) {
      const diff = Math.abs(luma[y * width + x] - luma[y * width + (x - 1)]);
      if (x % 8 === 0) {
        boundaryDiff += diff;
        boundaryCount++;
      } else if (x % 8 === 4) {
        interiorDiff += diff;
        interiorCount++;
      }
    }
  }
  const meanBoundary = boundaryCount > 0 ? boundaryDiff / boundaryCount : 0;
  const meanInterior = interiorCount > 0 ? interiorDiff / interiorCount : 1;
  const blockinessScore = Math.max(0, meanBoundary / Math.max(0.5, meanInterior) - 1);

  return {
    sharpnessLaplacianVar: Math.round(sharpnessLaplacianVar * 10) / 10,
    edgeStrength: lapCount > 0 ? Math.round((edgeSum / lapCount) * 10) / 10 : 0,
    noiseEstimate: lapCount > 0 ? Math.round((noiseSum / lapCount) * 100) / 100 : 0,
    blockinessScore: Math.round(blockinessScore * 100) / 100,
    meanLuminance: Math.round((sumLuma / Math.max(1, totalPixels)) * 10) / 10,
    faceMeanLuminance: lapCount > 0 ? Math.round((faceLumaSum / lapCount) * 10) / 10 : 0,
    clippedWhiteRatio: Math.round((clippedWhite / Math.max(1, totalPixels)) * 1000) / 1000,
    crushedBlackRatio: Math.round((crushedBlack / Math.max(1, totalPixels)) * 1000) / 1000,
    dynamicRangeSpan: p95 - p05,
    isGrayscale,
  };
}

export function analyzeLighting(
  imageData: ImageData,
  faceBox: BoxRegion
): LightingMetrics {
  const { width, height, data } = imageData;
  const x0 = Math.max(0, Math.floor(faceBox.x + faceBox.width * 0.12));
  const xMid = Math.floor(faceBox.x + faceBox.width * 0.5);
  const x1 = Math.min(width - 1, Math.floor(faceBox.x + faceBox.width * 0.88));
  const y0 = Math.max(0, Math.floor(faceBox.y + faceBox.height * 0.15));
  const yMid = Math.floor(faceBox.y + faceBox.height * 0.55);
  const y1 = Math.min(height - 1, Math.floor(faceBox.y + faceBox.height * 0.9));

  let leftSum = 0;
  let leftCount = 0;
  let rightSum = 0;
  let rightCount = 0;
  let upperSum = 0;
  let upperCount = 0;
  let lowerSum = 0;
  let lowerCount = 0;
  let overexposed = 0;
  let underexposed = 0;
  let total = 0;

  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const idx = (y * width + x) * 4;
      const luma = rgbToLuminance(data[idx], data[idx + 1], data[idx + 2]);
      total++;
      if (luma >= 245) overexposed++;
      if (luma <= 35) underexposed++;

      if (x < xMid) {
        leftSum += luma;
        leftCount++;
      } else {
        rightSum += luma;
        rightCount++;
      }

      if (y < yMid) {
        upperSum += luma;
        upperCount++;
      } else {
        lowerSum += luma;
        lowerCount++;
      }
    }
  }

  const leftMean = leftCount > 0 ? leftSum / leftCount : 128;
  const rightMean = rightCount > 0 ? rightSum / rightCount : 128;
  const upperMean = upperCount > 0 ? upperSum / upperCount : 128;
  const lowerMean = lowerCount > 0 ? lowerSum / lowerCount : 128;

  const asymmetry = Math.abs(leftMean - rightMean) / Math.max(leftMean, rightMean, 20);
  const overRatio = total > 0 ? overexposed / total : 0;
  const underRatio = total > 0 ? underexposed / total : 0;

  return {
    leftFaceLuminance: Math.round(leftMean),
    rightFaceLuminance: Math.round(rightMean),
    facialShadowAsymmetry: Math.round(asymmetry * 1000) / 1000,
    foreheadToChinDelta: Math.round(Math.abs(upperMean - lowerMean)),
    overexposedFaceRatio: Math.round(overRatio * 1000) / 1000,
    underexposedFaceRatio: Math.round(underRatio * 1000) / 1000,
    isBalanced: asymmetry < 0.22 && overRatio < 0.18 && underRatio < 0.2,
  };
}

export function analyzeBackground(
  imageData: ImageData,
  headBox: BoxRegion | null
): BackgroundMetrics {
  const { width, height, data } = imageData;

  // Define background mask: upper corners and lateral flanks outside the subject silhouette
  const faceX0 = headBox ? headBox.x - headBox.width * 0.35 : width * 0.25;
  const faceX1 = headBox ? headBox.x + headBox.width * 1.35 : width * 0.75;
  const faceY0 = headBox ? Math.max(0, headBox.y - headBox.height * 0.18) : height * 0.18;
  const shoulderY = headBox ? headBox.y + headBox.height * 1.15 : height * 0.72;
  const torsoMargin = headBox ? headBox.width * 0.45 : width * 0.12;

  const stepX = Math.max(2, Math.floor(width / 120));
  const stepY = Math.max(2, Math.floor(height / 120));

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;
  let sampleCount = 0;

  let upperLumaSum = 0;
  let upperCount = 0;
  let midLumaSum = 0;
  let midCount = 0;

  let textureGradSum = 0;
  let highEdgeCount = 0;

  for (let y = 4; y < height - 4; y += stepY) {
    for (let x = 4; x < width - 4; x += stepX) {
      // Exclude head + torso column below shoulderY
      const inHead = x >= faceX0 && x <= faceX1 && y >= faceY0;
      const inTorso = y >= shoulderY && x >= faceX0 - torsoMargin && x <= faceX1 + torsoMargin;
      if (inHead || inTorso) continue;

      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = rgbToLuminance(r, g, b);

      rSum += r;
      gSum += g;
      bSum += b;
      lumaSum += luma;
      lumaSqSum += luma * luma;
      sampleCount++;

      if (y < height * 0.35) {
        upperLumaSum += luma;
        upperCount++;
      } else if (y < shoulderY) {
        midLumaSum += luma;
        midCount++;
      }

      const rightIdx = (y * width + Math.min(width - 1, x + 2)) * 4;
      const downIdx = (Math.min(height - 1, y + 2) * width + x) * 4;
      const gx = Math.abs(luma - rgbToLuminance(data[rightIdx], data[rightIdx + 1], data[rightIdx + 2]));
      const gy = Math.abs(luma - rgbToLuminance(data[downIdx], data[downIdx + 1], data[downIdx + 2]));
      const grad = gx + gy;
      textureGradSum += grad;
      if (grad > 28) highEdgeCount++;
    }
  }

  if (sampleCount < 30) {
    return {
      meanRgb: [0, 0, 0],
      meanLab: [0, 0, 0],
      uniformityScore: 0,
      textureEnergy: 0,
      shadowDeltaLuminance: 0,
      distractionEdgeRatio: 0,
      backgroundSuitability: 'indeterminate',
      confidence: 'low',
    };
  }

  const meanR = Math.round(rSum / sampleCount);
  const meanG = Math.round(gSum / sampleCount);
  const meanB = Math.round(bSum / sampleCount);
  const meanLuma = lumaSum / sampleCount;
  const variance = Math.max(0, lumaSqSum / sampleCount - meanLuma * meanLuma);
  const stdDev = Math.sqrt(variance);

  const uniformityScore = Math.max(0, Math.min(1, 1 - stdDev / 55));
  const textureEnergy = Math.round((textureGradSum / sampleCount) * 100) / 100;
  const distractionEdgeRatio = Math.round((highEdgeCount / sampleCount) * 1000) / 1000;

  const upperMean = upperCount > 0 ? upperLumaSum / upperCount : meanLuma;
  const midMean = midCount > 0 ? midLumaSum / midCount : meanLuma;
  const shadowDeltaLuminance = Math.round(Math.abs(upperMean - midMean) * 10) / 10;

  const meanLab = rgbToLab(meanR, meanG, meanB);
  const chroma = Math.sqrt(meanLab[1] * meanLab[1] + meanLab[2] * meanLab[2]);

  let backgroundSuitability: BackgroundMetrics['backgroundSuitability'] = 'non-uniform';
  if (uniformityScore < 0.72 || distractionEdgeRatio > 0.08) {
    backgroundSuitability = 'non-uniform';
  } else if (meanLab[0] >= 89 && chroma <= 10) {
    backgroundSuitability = 'white';
  } else if (meanLab[0] >= 75 && chroma <= 16) {
    backgroundSuitability = 'off-white';
  } else {
    backgroundSuitability = 'tinted-or-dark';
  }

  const confidence: BackgroundMetrics['confidence'] =
    sampleCount > 400 ? 'high' : sampleCount > 120 ? 'medium' : 'low';

  return {
    meanRgb: [meanR, meanG, meanB],
    meanLab: [
      Math.round(meanLab[0] * 10) / 10,
      Math.round(meanLab[1] * 10) / 10,
      Math.round(meanLab[2] * 10) / 10,
    ],
    uniformityScore: Math.round(uniformityScore * 1000) / 1000,
    textureEnergy,
    shadowDeltaLuminance,
    distractionEdgeRatio,
    backgroundSuitability,
    confidence,
  };
}

/**
 * Estimates top-of-head (including hair) Y coordinate by scanning upward
 * from the eyebrow line against the sampled upper-corner background color,
 * constrained by anatomical head proportions.
 */
export function estimateHeadTopY(
  imageData: ImageData,
  browY: number,
  chinY: number,
  centerX: number,
  faceWidth: number
): { topOfHeadY: number; confidence: 'high' | 'medium' | 'low' } {
  const { width, height, data } = imageData;
  const browToChin = Math.max(20, chinY - browY);

  // Anatomical bounds: brow to crown is typically 0.35x to 0.72x of brow-to-chin distance
  const minExpectedTopY = Math.max(0, browY - browToChin * 0.78);
  const maxExpectedTopY = Math.max(0, browY - browToChin * 0.28);
  const anatomicalFallbackY = Math.max(0, browY - browToChin * 0.48);

  // Sample background reference from upper-left and upper-right corners
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const patchSize = Math.max(6, Math.floor(Math.min(width, height) * 0.05));

  for (let y = 4; y < Math.min(height, 4 + patchSize); y += 2) {
    for (let x = 4; x < Math.min(width, 4 + patchSize); x += 2) {
      const i1 = (y * width + x) * 4;
      const i2 = (y * width + (width - 1 - x)) * 4;
      bgR += data[i1] + data[i2];
      bgG += data[i1 + 1] + data[i2 + 1];
      bgB += data[i1 + 2] + data[i2 + 2];
      bgCount += 2;
    }
  }

  if (bgCount === 0) {
    return { topOfHeadY: anatomicalFallbackY, confidence: 'low' };
  }

  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;

  // Measure background noise in that corner to set adaptive color threshold
  let cornerVariance = 0;
  for (let y = 4; y < Math.min(height, 4 + patchSize); y += 2) {
    for (let x = 4; x < Math.min(width, 4 + patchSize); x += 2) {
      const idx = (y * width + x) * 4;
      const dist =
        Math.abs(data[idx] - bgR) +
        Math.abs(data[idx + 1] - bgG) +
        Math.abs(data[idx + 2] - bgB);
      cornerVariance += dist;
    }
  }
  const avgCornerNoise = cornerVariance / (bgCount * 0.5);
  const threshold = Math.max(26, Math.min(75, avgCornerNoise * 2.6 + 20));

  // Scan multiple columns around centerX from browY upward toward top of image
  const offsets = [-0.22, -0.11, 0, 0.11, 0.22];
  const detectedTops: number[] = [];

  for (const frac of offsets) {
    const x = Math.max(0, Math.min(width - 1, Math.round(centerX + frac * faceWidth)));
    let consecutiveBg = 0;
    let foundTop: number | null = null;

    for (let y = Math.floor(browY); y >= Math.floor(minExpectedTopY); y--) {
      const idx = (y * width + x) * 4;
      const dist =
        Math.abs(data[idx] - bgR) +
        Math.abs(data[idx + 1] - bgG) +
        Math.abs(data[idx + 2] - bgB);

      if (dist < threshold) {
        consecutiveBg++;
        if (consecutiveBg >= 5) {
          foundTop = y + 5;
          break;
        }
      } else {
        consecutiveBg = 0;
      }
    }

    if (foundTop !== null && foundTop <= maxExpectedTopY) {
      detectedTops.push(foundTop);
    }
  }

  if (detectedTops.length >= 3) {
    // Take the highest (smallest Y) median-filtered crown contour
    detectedTops.sort((a, b) => a - b);
    const crownY = detectedTops[Math.floor(detectedTops.length * 0.25)];
    return {
      topOfHeadY: Math.max(0, Math.min(maxExpectedTopY, crownY)),
      confidence: avgCornerNoise < 18 ? 'high' : 'medium',
    };
  }

  return {
    topOfHeadY: anatomicalFallbackY,
    confidence: 'low',
  };
}
