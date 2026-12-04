/**
 * Local Neural Face & 68-Landmark Analysis Engine
 * Runs entirely offline in the browser/WebView using bundled TensorFlow.js weights
 * served from /models/. Does NOT perform facial recognition or identity matching.
 */

import * as faceapi from '@vladmandic/face-api';
import { estimateHeadTopY } from './cvAnalysis';

export interface Point2D {
  x: number;
  y: number;
}

export interface HeadMetrics {
  boundingBox: { x: number; y: number; width: number; height: number };
  topOfHeadY: number;
  chinY: number;
  headHeightPx: number;
  headTopConfidence: 'high' | 'medium' | 'low';
  leftEyeCenter: Point2D;
  rightEyeCenter: Point2D;
  eyeLineY: number;
  noseTip: Point2D;
  faceCenterX: number;
  rollDegrees: number;
  yawAsymmetryRatio: number;
  mouthOpenRatio: number;
  neutralExpressionScore: number;
  dominantExpression: string;
  landmarks68: Point2D[];
  detectionConfidence: number;
}

export interface FaceAnalysisResult {
  faceCount: number;
  allBoundingBoxes: Array<{ x: number; y: number; width: number; height: number; score: number }>;
  primaryHead: HeadMetrics | null;
  detectorUsed: 'ssd_mobilenetv1' | 'tiny_face_detector';
  error?: string;
}

let modelsLoadedPromise: Promise<void> | null = null;

export async function ensureLocalFaceModelsLoaded(modelBasePath = '/models'): Promise<void> {
  if (!modelsLoadedPromise) {
    modelsLoadedPromise = (async () => {
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(modelBasePath),
        faceapi.nets.tinyFaceDetector.loadFromUri(modelBasePath),
        faceapi.nets.faceLandmark68Net.loadFromUri(modelBasePath),
        faceapi.nets.faceExpressionNet.loadFromUri(modelBasePath),
      ]);
    })();
  }
  return modelsLoadedPromise;
}

function averagePoint(points: Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

function distance(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export async function analyzeFacesLocally(
  canvas: HTMLCanvasElement,
  imageData: ImageData
): Promise<FaceAnalysisResult> {
  await ensureLocalFaceModelsLoaded();

  // Primary high-accuracy pass with SSD MobileNet v1
  let detectorUsed: 'ssd_mobilenetv1' | 'tiny_face_detector' = 'ssd_mobilenetv1';
  let detections = await faceapi
    .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.36 }))
    .withFaceLandmarks()
    .withFaceExpressions();

  // Fallback pass with TinyFaceDetector for challenging framing or low-contrast portraits
  if (detections.length === 0) {
    detectorUsed = 'tiny_face_detector';
    detections = await faceapi
      .detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 }))
      .withFaceLandmarks()
      .withFaceExpressions();
  }

  const allBoundingBoxes = detections.map((d) => ({
    x: d.detection.box.x,
    y: d.detection.box.y,
    width: d.detection.box.width,
    height: d.detection.box.height,
    score: Math.round(d.detection.score * 1000) / 1000,
  }));

  if (detections.length === 0) {
    return {
      faceCount: 0,
      allBoundingBoxes: [],
      primaryHead: null,
      detectorUsed,
    };
  }

  // Pick largest face as primary for diagnostic preview even if multiple faces exist
  const sorted = [...detections].sort(
    (a, b) =>
      b.detection.box.width * b.detection.box.height -
      a.detection.box.width * a.detection.box.height
  );
  const best = sorted[0];
  const pts: Point2D[] = best.landmarks.positions.map((p) => ({ x: p.x, y: p.y }));

  // 68-point facial landmark indices:
  // 0..16: jawline (8 = chin bottom)
  // 17..26: eyebrows
  // 27..35: nose (30 = nose tip)
  // 36..41: subject's right eye (viewer's left)
  // 42..47: subject's left eye (viewer's right)
  // 48..67: mouth (62 = upper inner lip, 66 = lower inner lip, 48 & 54 = corners)
  const viewerLeftEye = averagePoint(pts.slice(36, 42));
  const viewerRightEye = averagePoint(pts.slice(42, 48));
  const chinPoint = pts[8] || {
    x: best.detection.box.x + best.detection.box.width * 0.5,
    y: best.detection.box.y + best.detection.box.height,
  };
  const noseTip = pts[30] || {
    x: (viewerLeftEye.x + viewerRightEye.x) * 0.5,
    y: (viewerLeftEye.y + chinPoint.y) * 0.5,
  };
  const browPts = pts.slice(17, 27);
  const highestBrowY =
    browPts.length > 0
      ? Math.min(...browPts.map((p) => p.y))
      : best.detection.box.y + best.detection.box.height * 0.15;

  const eyeLineY = (viewerLeftEye.y + viewerRightEye.y) * 0.5;
  const faceCenterX = (viewerLeftEye.x + viewerRightEye.x + noseTip.x) / 3;

  const { topOfHeadY, confidence: headTopConfidence } = estimateHeadTopY(
    imageData,
    highestBrowY,
    chinPoint.y,
    faceCenterX,
    best.detection.box.width
  );

  const headHeightPx = Math.max(10, chinPoint.y - topOfHeadY);

  // Head tilt (roll in degrees)
  const dx = viewerRightEye.x - viewerLeftEye.x;
  const dy = viewerRightEye.y - viewerLeftEye.y;
  const rollDegrees = Math.round((Math.atan2(dy, dx) * 180) / Math.PI * 10) / 10;

  // Yaw asymmetry (horizontal nose centering between eyes)
  const interOcular = Math.max(1, distance(viewerLeftEye, viewerRightEye));
  const leftToNose = Math.abs(noseTip.x - viewerLeftEye.x);
  const rightToNose = Math.abs(viewerRightEye.x - noseTip.x);
  const yawAsymmetryRatio = Math.round((Math.abs(leftToNose - rightToNose) / interOcular) * 1000) / 1000;

  // Mouth opening ratio (inner lip height vs mouth width)
  const upperInnerLip = pts[62];
  const lowerInnerLip = pts[66];
  const mouthLeft = pts[48];
  const mouthRight = pts[54];
  const mouthWidth = mouthLeft && mouthRight ? Math.max(1, distance(mouthLeft, mouthRight)) : interOcular * 0.8;
  const mouthOpenDist = upperInnerLip && lowerInnerLip ? distance(upperInnerLip, lowerInnerLip) : 0;
  const mouthOpenRatio = Math.round((mouthOpenDist / mouthWidth) * 1000) / 1000;

  // Expression scores
  const expressions = best.expressions as unknown as Record<string, number>;
  let dominantExpression = 'neutral';
  let maxScore = 0;
  for (const [k, v] of Object.entries(expressions)) {
    if (v > maxScore) {
      maxScore = v;
      dominantExpression = k;
    }
  }

  return {
    faceCount: detections.length,
    allBoundingBoxes,
    detectorUsed,
    primaryHead: {
      boundingBox: {
        x: best.detection.box.x,
        y: best.detection.box.y,
        width: best.detection.box.width,
        height: best.detection.box.height,
      },
      topOfHeadY,
      chinY: chinPoint.y,
      headHeightPx,
      headTopConfidence,
      leftEyeCenter: viewerLeftEye,
      rightEyeCenter: viewerRightEye,
      eyeLineY,
      noseTip,
      faceCenterX,
      rollDegrees,
      yawAsymmetryRatio,
      mouthOpenRatio,
      neutralExpressionScore: Math.round((expressions.neutral ?? 0) * 1000) / 1000,
      dominantExpression,
      landmarks68: pts,
      detectionConfidence: Math.round(best.detection.score * 1000) / 1000,
    },
  };
}
