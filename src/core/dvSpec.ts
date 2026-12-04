/**
 * Official U.S. Department of State Diversity Visa (DV) Lottery Photograph Specification.
 * Centralized configuration module so future specification updates require zero UI rewrites.
 */

export interface DVPhotoProfile {
  readonly profileId: string;
  readonly profileName: string;
  readonly specVersion: string;
  readonly outputFilename: string;
  readonly outputFormat: 'image/jpeg';
  readonly acceptedInputMimeTypes: readonly string[];
  readonly dimensions: {
    readonly widthPx: number;
    readonly heightPx: number;
    readonly aspectRatio: number;
    readonly aspectTolerance: number;
  };
  readonly fileSize: {
    readonly maxBytes: number; // 240 KB = 245,760 bytes
    readonly maxKilobytes: number;
    readonly minRecommendedBytes: number;
  };
  readonly color: {
    readonly requiredBitsPerPixel: number; // 24-bit (8 bits/channel x 3 RGB)
    readonly requiredColorSpace: 'sRGB';
    readonly allowAlphaChannel: boolean;
    readonly allowGrayscale: boolean;
  };
  readonly composition: {
    /** Head height (top of head/hair to bottom of chin) as fraction of total image height */
    readonly headHeightMinRatio: number; // 0.50 (50%)
    readonly headHeightMaxRatio: number; // 0.69 (69%)
    readonly headHeightTargetRatio: number; // 0.59 (59%)
    /** Eye line measured from BOTTOM of image as fraction of total image height */
    readonly eyeHeightFromBottomMinRatio: number; // 0.56 (56%)
    readonly eyeHeightFromBottomMaxRatio: number; // 0.69 (69%)
    readonly eyeHeightFromBottomTargetRatio: number; // 0.62 (62%)
    /** Horizontal face centering tolerance around 0.50 */
    readonly horizontalCenterTargetRatio: number;
    readonly horizontalCenterMaxDeviation: number; // ±0.08 (42% - 58%)
    /** Maximum allowable head roll (tilt) in degrees before warning */
    readonly maxRollDegreesWarn: number;
    readonly maxRollDegreesFail: number;
    /** Maximum allowable yaw asymmetry ratio before warning */
    readonly maxYawAsymmetryWarn: number;
  };
  readonly quality: {
    readonly minSourceCropWidthPx: number;
    readonly minSourceCropHeightPx: number;
    readonly minJpegQuality: number;
    readonly maxJpegQuality: number;
    readonly minSharpnessLaplacianVar: number;
    readonly warnSharpnessLaplacianVar: number;
  };
  readonly background: {
    readonly minUniformityScore: number;
    readonly minLightnessLStar: number; // Off-white / white threshold
    readonly maxChromaDeviation: number; // Near-neutral a*b* threshold
    readonly maxShadowDeltaLuminance: number;
  };
}

export const DV_STANDARD_PROFILE: DVPhotoProfile = {
  profileId: 'us_dos_dv_entry_2x2_600',
  profileName: 'U.S. Department of State DV Entry (600×600 px)',
  specVersion: '2025.1',
  outputFilename: 'LotteryPic_DV_Photo.jpg',
  outputFormat: 'image/jpeg',
  acceptedInputMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  dimensions: {
    widthPx: 600,
    heightPx: 600,
    aspectRatio: 1.0,
    aspectTolerance: 0.001,
  },
  fileSize: {
    maxBytes: 240 * 1024, // 245,760 bytes
    maxKilobytes: 240,
    minRecommendedBytes: 24 * 1024,
  },
  color: {
    requiredBitsPerPixel: 24,
    requiredColorSpace: 'sRGB',
    allowAlphaChannel: false,
    allowGrayscale: false,
  },
  composition: {
    headHeightMinRatio: 0.50,
    headHeightMaxRatio: 0.69,
    headHeightTargetRatio: 0.59,
    eyeHeightFromBottomMinRatio: 0.56,
    eyeHeightFromBottomMaxRatio: 0.69,
    eyeHeightFromBottomTargetRatio: 0.62,
    horizontalCenterTargetRatio: 0.50,
    horizontalCenterMaxDeviation: 0.075,
    maxRollDegreesWarn: 4.5,
    maxRollDegreesFail: 12.0,
    maxYawAsymmetryWarn: 0.24,
  },
  quality: {
    minSourceCropWidthPx: 600,
    minSourceCropHeightPx: 600,
    minJpegQuality: 0.72,
    maxJpegQuality: 0.96,
    minSharpnessLaplacianVar: 28,
    warnSharpnessLaplacianVar: 65,
  },
  background: {
    minUniformityScore: 0.76,
    minLightnessLStar: 78,
    maxChromaDeviation: 16,
    maxShadowDeltaLuminance: 26,
  },
};

export const FULL_DV_REQUIREMENTS_GUIDE = [
  {
    title: 'Format, Dimensions & File Size',
    items: [
      'Must be in JPEG (.jpg) file format.',
      'Must be square: exactly 600 × 600 pixels (equal width and height).',
      'Maximum file size is 240 kilobytes (245,760 bytes).',
      'Must be in 24-bit color (sRGB color space). Black-and-white or grayscale photos are not accepted.',
    ],
  },
  {
    title: 'Head Size & Eye Positioning',
    items: [
      'Your head (from the top of your head, including hair, to the bottom of your chin) must measure between 50% and 69% of the image’s total height (300–414 px in a 600 × 600 photo).',
      'Your eyes must be located between 56% and 69% from the bottom edge of the image (336–414 px from the bottom).',
      'Your head must be centered horizontally and facing directly toward the camera.',
    ],
  },
  {
    title: 'Background & Lighting',
    items: [
      'Taken in front of a plain white or off-white background with no visible patterns, curtains, or objects.',
      'Even, balanced lighting with no harsh shadows on your face or behind your head/shoulders.',
      'Natural skin tones with proper exposure (not washed out or underexposed).',
    ],
  },
  {
    title: 'Pose, Expression & Attire',
    items: [
      'Neutral facial expression with both eyes open and mouth closed.',
      'No eyeglasses are permitted (unless rare documented medical necessity).',
      'No hats or head coverings except for religious purposes worn daily, and the full face from hairline to chin must remain visible without shadows.',
      'No headphones, wireless hands-free devices, or uniforms.',
    ],
  },
  {
    title: 'Digital Authenticity Rules',
    items: [
      'Must be a recent photograph taken within the last 6 months.',
      'Do NOT digitally alter facial features, skin texture, eye color, lighting, or shadows.',
      'Do NOT artificially replace or erase the background.',
    ],
  },
] as const;
