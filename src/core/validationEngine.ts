/**
 * Configurable U.S. Department of State DV Lottery Validation Engine
 * Produces PASS / WARNING / FAIL / NOT VERIFIED checks without ever claiming
 * guaranteed government acceptance.
 */

import { DV_STANDARD_PROFILE, type DVPhotoProfile } from './dvSpec';
import type { ParsedImageMetadata } from './exifParser';
import type { BackgroundMetrics, LightingMetrics, QualityMetrics } from './cvAnalysis';
import type { FaceAnalysisResult } from './faceAnalyzer';
import type { ProcessedOutput } from './imageProcessor';

export type CheckStatus = 'PASS' | 'WARNING' | 'FAIL' | 'NOT_VERIFIED';

export type CheckCategory =
  | 'Technical Compliance'
  | 'Image Composition'
  | 'Background Assessment'
  | 'Lighting Assessment'
  | 'Face & Pose'
  | 'Image Quality'
  | 'Export Verification';

export interface ValidationCheck {
  id: string;
  category: CheckCategory;
  label: string;
  status: CheckStatus;
  measuredValue: string;
  expectedRequirement: string;
  explanation: string;
  mandatoryTechnical: boolean;
}

export interface ValidationReport {
  overallTechnicalReady: boolean;
  hasWarnings: boolean;
  hasUnverified: boolean;
  summaryTitle: string;
  summaryDescription: string;
  counts: {
    pass: number;
    warning: number;
    fail: number;
    notVerified: number;
  };
  checks: ValidationCheck[];
  recommendations: string[];
}

export function buildValidationReport(params: {
  sourceMeta: ParsedImageMetadata;
  faceResult: FaceAnalysisResult;
  quality: QualityMetrics;
  lighting: LightingMetrics | null;
  background: BackgroundMetrics;
  processed: ProcessedOutput;
  profile?: DVPhotoProfile;
}): ValidationReport {
  const {
    sourceMeta,
    faceResult,
    quality,
    lighting,
    background,
    processed,
    profile = DV_STANDARD_PROFILE,
  } = params;

  const checks: ValidationCheck[] = [];
  const recommendations: string[] = [];
  const exp = processed.exportedMetadata;

  // --- 1. EXPORT & TECHNICAL COMPLIANCE (Mandatory Binary Checks) ---
  const isJpeg = exp.format === 'JPEG' && exp.isValidContainer;
  checks.push({
    id: 'export_format',
    category: 'Technical Compliance',
    label: 'Export File Format',
    status: isJpeg ? 'PASS' : 'FAIL',
    measuredValue: exp.format,
    expectedRequirement: 'JPEG (.jpg)',
    explanation: isJpeg
      ? 'Verified JPEG SOI and frame markers in exported binary bytes.'
      : 'Exported file did not verify as a valid JPEG container.',
    mandatoryTechnical: true,
  });

  const isExact600 =
    exp.width === profile.dimensions.widthPx &&
    exp.height === profile.dimensions.heightPx &&
    Math.abs(exp.aspectRatio - profile.dimensions.aspectRatio) <= profile.dimensions.aspectTolerance;
  checks.push({
    id: 'export_dimensions',
    category: 'Technical Compliance',
    label: 'Output Dimensions & Square Aspect',
    status: isExact600 ? 'PASS' : 'FAIL',
    measuredValue: `${exp.width} × ${exp.height} px (1:${exp.aspectRatio.toFixed(2)})`,
    expectedRequirement: `${profile.dimensions.widthPx} × ${profile.dimensions.heightPx} px (1:1)`,
    explanation: isExact600
      ? 'Output measures exactly 600 × 600 pixels with a 1:1 square aspect ratio.'
      : `Exported dimensions (${exp.width} × ${exp.height}) do not match required 600 × 600 px.`,
    mandatoryTechnical: true,
  });

  const sizeKb = exp.fileSizeBytes / 1024;
  const sizeOk = exp.fileSizeBytes <= profile.fileSize.maxBytes && exp.fileSizeBytes > 0;
  checks.push({
    id: 'export_filesize',
    category: 'Technical Compliance',
    label: 'JPEG File Size Limit',
    status: !sizeOk ? 'FAIL' : processed.excessiveCompressionRequired ? 'WARNING' : 'PASS',
    measuredValue: `${sizeKb.toFixed(1)} KB (${exp.fileSizeBytes.toLocaleString()} bytes)`,
    expectedRequirement: `≤ ${profile.fileSize.maxKilobytes} KB (${profile.fileSize.maxBytes.toLocaleString()} bytes)`,
    explanation: !sizeOk
      ? 'File exceeds 240 KB maximum limit even after compression optimization.'
      : processed.excessiveCompressionRequired
        ? 'Required heavy JPEG compression to fit under 240 KB; inspect image closely or use a cleaner source photo.'
        : `Encoded at quality ${Math.round(processed.jpegQualityUsed * 100)}% cleanly within the 240 KB ceiling.`,
    mandatoryTechnical: true,
  });

  const is24BitColor = !quality.isGrayscale && exp.bitsPerPixel === profile.color.requiredBitsPerPixel;
  checks.push({
    id: 'color_depth_srgb',
    category: 'Technical Compliance',
    label: '24-Bit sRGB Color Encoding',
    status: quality.isGrayscale ? 'FAIL' : is24BitColor ? 'PASS' : 'FAIL',
    measuredValue: quality.isGrayscale
      ? 'Grayscale / Monochrome detected'
      : `${exp.bitsPerPixel ?? '?'} -bit · ${exp.colorSpace}`,
    expectedRequirement: '24-bit RGB · sRGB (no grayscale)',
    explanation: quality.isGrayscale
      ? 'The source photograph appears black-and-white or grayscale. Official DV photos must be in full 24-bit color.'
      : 'Verified 24-bit (8 bits × 3 RGB channels) sRGB output with no alpha channel.',
    mandatoryTechnical: true,
  });

  const metadataClean = !exp.hasExifMetadata && !exp.hasXmpOrIptcMetadata;
  checks.push({
    id: 'export_metadata_stripped',
    category: 'Export Verification',
    label: 'Privacy Metadata Cleanup',
    status: metadataClean ? 'PASS' : 'WARNING',
    measuredValue: metadataClean ? 'Stripped (clean JFIF)' : exp.metadataTagsFound.join(', '),
    expectedRequirement: 'No EXIF / GPS / camera metadata',
    explanation: metadataClean
      ? 'Camera EXIF, GPS, and XMP/IPTC tags were removed from the exported copy.'
      : 'Some ancillary metadata tags remained in the exported JPEG.',
    mandatoryTechnical: false,
  });

  // --- 2. SOURCE RESOLUTION CHECK ---
  const minCropPx = Math.min(processed.cropUsed.size, sourceMeta.width, sourceMeta.height);
  const resOk = !processed.cropUsed.requiresUpscaling;
  checks.push({
    id: 'source_resolution',
    category: 'Image Quality',
    label: 'Source Resolution Sufficiency',
    status: resOk ? 'PASS' : minCropPx >= 420 ? 'WARNING' : 'FAIL',
    measuredValue: `${processed.cropUsed.size} × ${processed.cropUsed.size} px crop (from ${sourceMeta.width} × ${sourceMeta.height} px)`,
    expectedRequirement: '≥ 600 × 600 px crop region',
    explanation: resOk
      ? 'Source crop meets or exceeds 600 × 600 px natively without upscaling.'
      : minCropPx >= 420
        ? 'Source crop is slightly below 600 × 600 px and required mild upsampling, which can soften fine facial detail.'
        : 'Source image resolution is too low for a crisp 600 × 600 px DV portrait. Retake or use the original uncropped camera file.',
    mandatoryTechnical: true,
  });

  // --- 3. FACE DETECTION & POSE ---
  if (faceResult.faceCount === 0) {
    checks.push({
      id: 'face_count',
      category: 'Face & Pose',
      label: 'Single Face Detection',
      status: 'FAIL',
      measuredValue: '0 faces detected',
      expectedRequirement: 'Exactly 1 clearly visible face',
      explanation:
        'No face could be detected automatically. Ensure the subject faces forward in clear lighting without severe occlusion.',
      mandatoryTechnical: true,
    });
    recommendations.push(
      'No face was detected. Upload a clear, front-facing portrait of a single person in balanced lighting.'
    );
  } else if (faceResult.faceCount > 1) {
    checks.push({
      id: 'face_count',
      category: 'Face & Pose',
      label: 'Single Face Detection',
      status: 'FAIL',
      measuredValue: `${faceResult.faceCount} faces detected`,
      expectedRequirement: 'Exactly 1 person in frame',
      explanation:
        'Multiple faces were detected. DV Lottery photographs must contain only the applicant.',
      mandatoryTechnical: true,
    });
    recommendations.push('Use a solo photograph showing only one person.');
  } else {
    const head = faceResult.primaryHead!;
    checks.push({
      id: 'face_count',
      category: 'Face & Pose',
      label: 'Single Face Detection',
      status: 'PASS',
      measuredValue: `1 face (confidence ${(head.detectionConfidence * 100).toFixed(0)}%)`,
      expectedRequirement: '1 clearly visible face',
      explanation: `Detected a single face locally via ${faceResult.detectorUsed === 'ssd_mobilenetv1' ? 'SSD MobileNet' : 'TinyFace'} with 68 landmarks.`,
      mandatoryTechnical: true,
    });

    // Head height ratio (50% - 69%)
    const hr = processed.finalMetrics.headHeightRatio;
    const hrPct = hr !== null ? `${(hr * 100).toFixed(1)}%` : 'Unknown';
    const hrPass =
      hr !== null &&
      hr >= profile.composition.headHeightMinRatio &&
      hr <= profile.composition.headHeightMaxRatio;

    checks.push({
      id: 'composition_head_size',
      category: 'Image Composition',
      label: 'Head Height Proportion (Crown to Chin)',
      status:
        hr === null
          ? 'NOT_VERIFIED'
          : head.headTopConfidence === 'low' && hrPass
            ? 'WARNING'
            : hrPass
              ? 'PASS'
              : 'FAIL',
      measuredValue: `${hrPct} (${hr !== null ? Math.round(hr * 600) : '?'} px)${head.headTopConfidence === 'low' ? ' · est.' : ''}`,
      expectedRequirement: '50% – 69% (300 – 414 px)',
      explanation:
        hr === null
          ? 'Unable to determine head height.'
          : hrPass
            ? head.headTopConfidence === 'low'
              ? 'Within target range based on anatomical crown estimate (low hair/background contrast). Verify crown alignment visually with DV Guides.'
              : 'Head height from top of head/hair to bottom of chin meets the 50%–69% specification.'
            : hr < profile.composition.headHeightMinRatio
              ? 'Head is too small in the frame (< 50%). Zoom in using Crop Adjustments or take a closer photo.'
              : 'Head is too large in the frame (> 69%), likely because the camera was too close to the face. Retake from slightly farther away.',
      mandatoryTechnical: true,
    });
    if (!hrPass && hr !== null) {
      recommendations.push(
        hr > profile.composition.headHeightMaxRatio
          ? 'Your face fills too much of the frame for a 50%–69% crop. Take the photo from slightly farther back so head & shoulders fit comfortably.'
          : 'Your head appears smaller than 50% of the frame height. Use Crop Adjustments to zoom in slightly, or retake closer.'
      );
    }

    // Eye height from bottom (56% - 69%)
    const er = processed.finalMetrics.eyeHeightFromBottomRatio;
    const erPct = er !== null ? `${(er * 100).toFixed(1)}%` : 'Unknown';
    const erPass =
      er !== null &&
      er >= profile.composition.eyeHeightFromBottomMinRatio &&
      er <= profile.composition.eyeHeightFromBottomMaxRatio;

    checks.push({
      id: 'composition_eye_height',
      category: 'Image Composition',
      label: 'Eye Line Height (From Bottom Edge)',
      status: er === null ? 'NOT_VERIFIED' : erPass ? 'PASS' : 'FAIL',
      measuredValue: `${erPct} (${er !== null ? Math.round(er * 600) : '?'} px from bottom)`,
      expectedRequirement: '56% – 69% (336 – 414 px from bottom)',
      explanation:
        er === null
          ? 'Unable to determine eye line position.'
          : erPass
            ? 'Eye height falls within the official 56%–69% vertical zone measured from the bottom edge.'
            : 'Eye position falls outside the 56%–69% zone. Adjust vertical framing or retake with camera at eye level.',
      mandatoryTechnical: true,
    });

    // Horizontal centering
    const hCenter = processed.finalMetrics.horizontalCenterRatio;
    const hDev = hCenter !== null ? Math.abs(hCenter - 0.5) : 1;
    const centerOk = hDev <= profile.composition.horizontalCenterMaxDeviation;
    checks.push({
      id: 'composition_centering',
      category: 'Image Composition',
      label: 'Horizontal Centering',
      status: hCenter === null ? 'NOT_VERIFIED' : centerOk ? 'PASS' : 'WARNING',
      measuredValue: hCenter !== null ? `${(hCenter * 100).toFixed(1)}% from left` : 'Unknown',
      expectedRequirement: '42.5% – 57.5% (centered)',
      explanation: centerOk
        ? 'Face is horizontally centered within the square frame.'
        : 'Face is slightly off-center because the source photo lacked margin on one side.',
      mandatoryTechnical: false,
    });

    // Head tilt & facing forward
    const absRoll = Math.abs(head.rollDegrees);
    const tiltStatus: CheckStatus =
      absRoll > profile.composition.maxRollDegreesFail
        ? 'FAIL'
        : absRoll > profile.composition.maxRollDegreesWarn ||
            head.yawAsymmetryRatio > profile.composition.maxYawAsymmetryWarn
          ? 'WARNING'
          : 'PASS';

    checks.push({
      id: 'pose_orientation',
      category: 'Face & Pose',
      label: 'Facing Camera & Level Head',
      status: tiltStatus,
      measuredValue: `Tilt ${head.rollDegrees > 0 ? '+' : ''}${head.rollDegrees}° · Yaw sym ${(head.yawAsymmetryRatio * 100).toFixed(0)}%`,
      expectedRequirement: 'Facing straight ahead (tilt < 4.5°)',
      explanation:
        tiltStatus === 'PASS'
          ? 'Head is level and facing directly toward the camera.'
          : tiltStatus === 'WARNING'
            ? 'Slight head tilt or turned angle detected. Official guidelines require facing directly into the camera with a level head.'
            : 'Significant head tilt detected. Please retake facing straight at the lens.',
      mandatoryTechnical: tiltStatus === 'FAIL',
    });

    // Expression & mouth
    const neutralOk = head.neutralExpressionScore >= 0.45 && head.mouthOpenRatio < 0.14;
    checks.push({
      id: 'pose_expression',
      category: 'Face & Pose',
      label: 'Neutral Facial Expression',
      status: neutralOk ? 'PASS' : 'WARNING',
      measuredValue: `${head.dominantExpression} (${Math.round(head.neutralExpressionScore * 100)}% neutral · mouth ${(head.mouthOpenRatio * 100).toFixed(0)}%)`,
      expectedRequirement: 'Neutral expression, mouth closed',
      explanation: neutralOk
        ? 'Facial expression appears neutral with mouth closed.'
        : 'A non-neutral expression or open mouth was detected. Keep a relaxed, neutral expression with mouth closed.',
      mandatoryTechnical: false,
    });
  }

  // --- 4. BACKGROUND ASSESSMENT ---
  const bg = background;
  let bgStatus: CheckStatus = 'NOT_VERIFIED';
  let bgExplain = 'Unable to determine background suitability automatically due to tight framing.';

  if (bg.backgroundSuitability === 'white' && bg.shadowDeltaLuminance <= profile.background.maxShadowDeltaLuminance) {
    bgStatus = 'PASS';
    bgExplain = 'Background appears plain, uniform, and white without noticeable patterns or heavy shadows.';
  } else if (bg.backgroundSuitability === 'off-white' && bg.shadowDeltaLuminance <= profile.background.maxShadowDeltaLuminance) {
    bgStatus = bg.uniformityScore >= 0.8 ? 'PASS' : 'WARNING';
    bgExplain =
      bgStatus === 'PASS'
        ? 'Off-white background appears uniform and free of distracting textures.'
        : 'Off-white background shows mild tonal variation; inspect carefully for shadows or curtain folds.';
  } else if (bg.backgroundSuitability === 'tinted-or-dark') {
    bgStatus = 'WARNING';
    bgExplain =
      'Background appears noticeably tinted, colored, or dark rather than plain white/off-white. Retake in front of a plain white or off-white wall.';
    recommendations.push(
      'Background is not plain white/off-white. Stand 1–1.5 meters in front of a well-lit white wall (never replace the background digitally).'
    );
  } else if (bg.backgroundSuitability === 'non-uniform') {
    bgStatus = 'WARNING';
    bgExplain =
      'Detected uneven background tone, visible texture/curtain patterns, or background objects behind the subject.';
    recommendations.push(
      'Background shows texture, shadows, or objects. Retake against a smooth, unobstructed white/off-white wall.'
    );
  }

  if (bg.shadowDeltaLuminance > profile.background.maxShadowDeltaLuminance && bgStatus === 'PASS') {
    bgStatus = 'WARNING';
    bgExplain = 'Detected a potential shadow gradient behind the head or shoulders.';
    recommendations.push(
      'Step slightly farther from the wall and add soft diffused front lighting to eliminate shadows behind your head.'
    );
  }

  checks.push({
    id: 'background_suitability',
    category: 'Background Assessment',
    label: 'Plain White / Off-White Background',
    status: bgStatus,
    measuredValue:
      bg.backgroundSuitability === 'indeterminate'
        ? 'Unable to determine'
        : `L*=${bg.meanLab[0]} · Uniformity ${(bg.uniformityScore * 100).toFixed(0)}% · Shadow Δ${bg.shadowDeltaLuminance}`,
    expectedRequirement: 'Plain white or off-white, no shadows/objects',
    explanation: bgExplain,
    mandatoryTechnical: false,
  });

  // --- 5. LIGHTING ASSESSMENT ---
  if (lighting) {
    const lightStatus: CheckStatus = lighting.isBalanced ? 'PASS' : 'WARNING';
    checks.push({
      id: 'lighting_balance',
      category: 'Lighting Assessment',
      label: 'Facial Lighting & Shadow Balance',
      status: lightStatus,
      measuredValue: `L/R asymmetry ${(lighting.facialShadowAsymmetry * 100).toFixed(0)}% · L=${lighting.leftFaceLuminance} R=${lighting.rightFaceLuminance}`,
      expectedRequirement: 'Even lighting, no strong facial shadows',
      explanation: lighting.isBalanced
        ? 'Left and right sides of the face are evenly illuminated without harsh shadows or clipping.'
        : lighting.overexposedFaceRatio >= 0.18
          ? 'Parts of the face appear overexposed or washed out. Reduce direct flash or harsh light.'
          : lighting.underexposedFaceRatio >= 0.2
            ? 'Face appears underexposed. Increase soft front illumination.'
            : 'Uneven lighting or directional shadow detected across the face. Use even front lighting from two soft sources or face a bright window.',
      mandatoryTechnical: false,
    });
    if (!lighting.isBalanced) {
      recommendations.push(
        'Improve lighting symmetry: face a diffused light source directly so neither side of your face casts a shadow.'
      );
    }
  } else {
    checks.push({
      id: 'lighting_balance',
      category: 'Lighting Assessment',
      label: 'Facial Lighting & Shadow Balance',
      status: 'NOT_VERIFIED',
      measuredValue: 'Unable to determine',
      expectedRequirement: 'Even lighting without facial shadows',
      explanation: 'Unable to evaluate facial lighting balance because no single face region was isolated.',
      mandatoryTechnical: false,
    });
  }

  // --- 6. SHARPNESS & COMPRESSION QUALITY ---
  const sharpStatus: CheckStatus =
    quality.sharpnessLaplacianVar < profile.quality.minSharpnessLaplacianVar
      ? 'WARNING'
      : quality.sharpnessLaplacianVar < profile.quality.warnSharpnessLaplacianVar
        ? 'WARNING'
        : 'PASS';

  checks.push({
    id: 'image_sharpness',
    category: 'Image Quality',
    label: 'Focus, Sharpness & Compression',
    status: sharpStatus,
    measuredValue: `Sharpness ${quality.sharpnessLaplacianVar} · Noise ${quality.noiseEstimate} · Block ${quality.blockinessScore}`,
    expectedRequirement: 'Clear focus, minimal noise or artifacts',
    explanation:
      sharpStatus === 'PASS'
        ? 'Facial features are crisp and in focus without excessive blur or compression artifacts.'
        : 'Image appears slightly soft, blurred, or compressed. Verify eyes and facial details are sharp at 100% zoom.',
    mandatoryTechnical: false,
  });

  // --- 7. HUMAN-ONLY VISUAL ITEMS (Explicitly NOT VERIFIED automatically) ---
  checks.push({
    id: 'visual_glasses_hat_recency',
    category: 'Face & Pose',
    label: 'No Eyeglasses, Hats & Taken Within 6 Months',
    status: 'NOT_VERIFIED',
    measuredValue: 'Unable to determine automatically',
    expectedRequirement: 'No eyeglasses, no hats/headphones, < 6 months old',
    explanation:
      'Automated local models do not reliably certify eyeglasses removal, religious-exception rules, or photo recency. Confirm visually before submitting.',
    mandatoryTechnical: false,
  });

  // Tally counts
  const counts = {
    pass: checks.filter((c) => c.status === 'PASS').length,
    warning: checks.filter((c) => c.status === 'WARNING').length,
    fail: checks.filter((c) => c.status === 'FAIL').length,
    notVerified: checks.filter((c) => c.status === 'NOT_VERIFIED').length,
  };

  const mandatoryFailed = checks.some((c) => c.mandatoryTechnical && c.status === 'FAIL');
  const overallTechnicalReady = !mandatoryFailed;

  let summaryTitle = 'Technical Requirements Met — Visual Review Recommended';
  let summaryDescription =
    'All mandatory technical parameters (JPEG, 600 × 600 px, 24-bit sRGB, ≤ 240 KB, composition) passed. Visually review background, lighting, and official rules before submitting. Technical compliance does not guarantee acceptance by the U.S. Department of State.';

  if (!overallTechnicalReady) {
    summaryTitle = 'Mandatory Technical Check Failed';
    summaryDescription =
      'One or more mandatory technical or composition requirements failed. Review the highlighted items below before saving.';
  } else if (counts.warning > 0) {
    summaryTitle = 'Technical Format Ready — Warnings Require Attention';
    summaryDescription =
      'File specifications and framing passed, but visual quality, lighting, or background warnings were detected. Taking a new photo under cleaner conditions may be safer.';
  }

  return {
    overallTechnicalReady,
    hasWarnings: counts.warning > 0,
    hasUnverified: counts.notVerified > 0,
    summaryTitle,
    summaryDescription,
    counts,
    checks,
    recommendations,
  };
}
