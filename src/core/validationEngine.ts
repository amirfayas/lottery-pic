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
import type { SupportedLanguage } from './i18n';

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
  langCode?: SupportedLanguage;
}): ValidationReport {
  const {
    sourceMeta,
    faceResult,
    quality,
    lighting,
    background,
    processed,
    profile = DV_STANDARD_PROFILE,
    langCode = 'en',
  } = params;

  const isFa = langCode === 'fa';
  const checks: ValidationCheck[] = [];
  const recommendations: string[] = [];
  const exp = processed.exportedMetadata;

  // --- 1. EXPORT & TECHNICAL COMPLIANCE ---
  const isJpeg = exp.format === 'JPEG' && exp.isValidContainer;
  checks.push({
    id: 'export_format',
    category: 'Technical Compliance',
    label: isFa ? 'فرمت فایل خروجی' : 'Export File Format',
    status: isJpeg ? 'PASS' : 'FAIL',
    measuredValue: exp.format,
    expectedRequirement: 'JPEG (.jpg)',
    explanation: isJpeg
      ? isFa
        ? 'ساختار باینری فایل خروجی به عنوان JPEG استاندارد تأیید شد.'
        : 'Verified JPEG SOI and frame markers in exported binary bytes.'
      : isFa
        ? 'فایل خروجی به عنوان یک فایل JPEG معتبر شناسایی نشد.'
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
    label: isFa ? 'ابعاد تصویر و نسبت مربعی ۱:۱' : 'Output Dimensions & Square Aspect',
    status: isExact600 ? 'PASS' : 'FAIL',
    measuredValue: `${exp.width} × ${exp.height} px (1:${exp.aspectRatio.toFixed(2)})`,
    expectedRequirement: `${profile.dimensions.widthPx} × ${profile.dimensions.heightPx} px (1:1)`,
    explanation: isExact600
      ? isFa
        ? 'ابعاد خروجی دقیقاً ۶۰۰ × ۶۰۰ پیکسل با نسبت مربعی ۱:۱ است.'
        : 'Output measures exactly 600 × 600 pixels with a 1:1 square aspect ratio.'
      : isFa
        ? `ابعاد خروجی (${exp.width} × ${exp.height}) با استاندارد ۶۰۰ × ۶۰۰ مطابقت ندارد.`
        : `Exported dimensions (${exp.width} × ${exp.height}) do not match required 600 × 600 px.`,
    mandatoryTechnical: true,
  });

  const sizeKb = exp.fileSizeBytes / 1024;
  const sizeOk = exp.fileSizeBytes <= profile.fileSize.maxBytes && exp.fileSizeBytes > 0;
  checks.push({
    id: 'export_filesize',
    category: 'Technical Compliance',
    label: isFa ? 'سقف حجم فایل JPEG' : 'JPEG File Size Limit',
    status: !sizeOk ? 'FAIL' : processed.excessiveCompressionRequired ? 'WARNING' : 'PASS',
    measuredValue: `${sizeKb.toFixed(1)} KB (${exp.fileSizeBytes.toLocaleString()} B)`,
    expectedRequirement: `≤ ${profile.fileSize.maxKilobytes} KB (${profile.fileSize.maxBytes.toLocaleString()} B)`,
    explanation: !sizeOk
      ? isFa
        ? 'حجم فایل حتی پس از بهینه‌سازی از سقف ۲۴۰ کیلوبایت بیشتر است.'
        : 'File exceeds 240 KB maximum limit even after compression optimization.'
      : processed.excessiveCompressionRequired
        ? isFa
          ? 'برای رسیدن به حجم زیر ۲۴۰ کیلوبایت فشرده‌سازی نسبتاً بالایی لازم شد؛ کیفیت خروجی را بررسی کنید.'
          : 'Required heavy JPEG compression to fit under 240 KB; inspect image closely or use a cleaner source photo.'
        : isFa
          ? `فایل با کیفیت ${Math.round(processed.jpegQualityUsed * 100)}٪ و با حفظ حداکثر جزئیات زیر سقف ۲۴۰ کیلوبایت ذخیره می‌شود.`
          : `Encoded at quality ${Math.round(processed.jpegQualityUsed * 100)}% cleanly within the 240 KB ceiling.`,
    mandatoryTechnical: true,
  });

  const is24BitColor = !quality.isGrayscale && exp.bitsPerPixel === profile.color.requiredBitsPerPixel;
  checks.push({
    id: 'color_depth_srgb',
    category: 'Technical Compliance',
    label: isFa ? 'عمق رنگ ۲۴ بیتی و فضای رنگ sRGB' : '24-Bit sRGB Color Encoding',
    status: quality.isGrayscale ? 'FAIL' : is24BitColor ? 'PASS' : 'FAIL',
    measuredValue: quality.isGrayscale
      ? isFa
        ? 'تصویر سیاه‌وسفید تشخیص داده شد'
        : 'Grayscale / Monochrome detected'
      : `${exp.bitsPerPixel ?? '?'}-bit · ${exp.colorSpace}`,
    expectedRequirement: '24-bit RGB · sRGB',
    explanation: quality.isGrayscale
      ? isFa
        ? 'عکس ورودی سیاه‌وسفید است؛ عکس لاتاری حتماً باید تمام‌رنگی ۲۴ بیتی باشد.'
        : 'The source photograph appears black-and-white or grayscale. Official DV photos must be in full 24-bit color.'
      : isFa
        ? 'تصویر خروجی با عمق ۲۴ بیتی واقعی (RGB بدون شفافیت) در فضای رنگ sRGB تأیید شد.'
        : 'Verified 24-bit (8 bits × 3 RGB channels) sRGB output with no alpha channel.',
    mandatoryTechnical: true,
  });

  const metadataClean = !exp.hasExifMetadata && !exp.hasXmpOrIptcMetadata;
  checks.push({
    id: 'export_metadata_stripped',
    category: 'Export Verification',
    label: isFa ? 'پاک‌سازی متادیتای حریم خصوصی (EXIF/GPS)' : 'Privacy Metadata Cleanup',
    status: metadataClean ? 'PASS' : 'WARNING',
    measuredValue: metadataClean
      ? isFa
        ? 'حذف‌شده (JFIF خالص)'
        : 'Stripped (clean JFIF)'
      : exp.metadataTagsFound.join(', '),
    expectedRequirement: isFa ? 'بدون اطلاعات دوربین و موقعیت مکانی' : 'No EXIF / GPS / camera metadata',
    explanation: metadataClean
      ? isFa
        ? 'اطلاعات دوربین، GPS و برچسب‌های EXIF/XMP از نسخه نهایی حذف شدند.'
        : 'Camera EXIF, GPS, and XMP/IPTC tags were removed from the exported copy.'
      : isFa
        ? 'برخی برچسب‌های متادیتا در خروجی باقی مانده‌اند.'
        : 'Some ancillary metadata tags remained in the exported JPEG.',
    mandatoryTechnical: false,
  });

  // --- 2. SOURCE RESOLUTION CHECK ---
  const minCropPx = Math.min(processed.cropUsed.size, sourceMeta.width, sourceMeta.height);
  const resOk = !processed.cropUsed.requiresUpscaling;
  checks.push({
    id: 'source_resolution',
    category: 'Image Quality',
    label: isFa ? 'کفایت رزولوشن فایل اصلی' : 'Source Resolution Sufficiency',
    status: resOk ? 'PASS' : minCropPx >= 420 ? 'WARNING' : 'FAIL',
    measuredValue: `${processed.cropUsed.size} × ${processed.cropUsed.size} px (${sourceMeta.width} × ${sourceMeta.height})`,
    expectedRequirement: '≥ 600 × 600 px crop',
    explanation: resOk
      ? isFa
        ? 'محدوده برش حداقل ۶۰۰ × ۶۰۰ پیکسل کیفیت اصلی دارد و نیاز به بزرگ‌نمایی مصنوعی نداشته است.'
        : 'Source crop meets or exceeds 600 × 600 px natively without upscaling.'
      : minCropPx >= 420
        ? isFa
          ? 'رزولوشن محدوده برش کمی کمتر از ۶۰۰ پیکسل است و بزرگ‌نمایی جزئی باعث کاهش خفیف وضوح می‌شود.'
          : 'Source crop is slightly below 600 × 600 px and required mild upsampling, which can soften fine facial detail.'
        : isFa
          ? 'رزولوشن عکس اصلی برای خروجی شفاف ۶۰۰ × ۶۰۰ بسیار پایین است. از فایل اصلی دوربین استفاده کنید یا عکس جدید بگیرید.'
          : 'Source image resolution is too low for a crisp 600 × 600 px DV portrait. Retake or use the original uncropped camera file.',
    mandatoryTechnical: true,
  });

  // --- 3. FACE DETECTION & POSE ---
  if (faceResult.faceCount === 0) {
    checks.push({
      id: 'face_count',
      category: 'Face & Pose',
      label: isFa ? 'تشخیص یک چهره واحد' : 'Single Face Detection',
      status: 'FAIL',
      measuredValue: isFa ? 'چهره‌ای شناسایی نشد' : '0 faces detected',
      expectedRequirement: isFa ? 'دقیقاً ۱ چهره واضح' : 'Exactly 1 clearly visible face',
      explanation: isFa
        ? 'چهره‌ای در تصویر تشخیص داده نشد. مطمئن شوید صورت رو به دوربین، واضح و با نور کافی است.'
        : 'No face could be detected automatically. Ensure the subject faces forward in clear lighting without severe occlusion.',
      mandatoryTechnical: true,
    });
    recommendations.push(
      isFa
        ? 'چهره‌ای تشخیص داده نشد. یک عکس پرتره واضح از روبه‌رو با نور مناسب بارگذاری کنید.'
        : 'No face was detected. Upload a clear, front-facing portrait of a single person in balanced lighting.'
    );
  } else if (faceResult.faceCount > 1) {
    checks.push({
      id: 'face_count',
      category: 'Face & Pose',
      label: isFa ? 'تشخیص یک چهره واحد' : 'Single Face Detection',
      status: 'FAIL',
      measuredValue: isFa ? `${faceResult.faceCount} چهره شناسایی شد` : `${faceResult.faceCount} faces detected`,
      expectedRequirement: isFa ? 'فقط ۱ نفر در کادر' : 'Exactly 1 person in frame',
      explanation: isFa
        ? 'بیش از یک چهره در عکس دیده شد؛ در عکس لاتاری فقط متقاضی باید حضور داشته باشد.'
        : 'Multiple faces were detected. DV Lottery photographs must contain only the applicant.',
      mandatoryTechnical: true,
    });
    recommendations.push(
      isFa
        ? 'از عکسی استفاده کنید که فقط یک نفر در کادر حضور داشته باشد.'
        : 'Use a solo photograph showing only one person.'
    );
  } else {
    const head = faceResult.primaryHead!;
    checks.push({
      id: 'face_count',
      category: 'Face & Pose',
      label: isFa ? 'تشخیص یک چهره واحد' : 'Single Face Detection',
      status: 'PASS',
      measuredValue: isFa
        ? `۱ چهره (اطمینان ${(head.detectionConfidence * 100).toFixed(0)}٪)`
        : `1 face (confidence ${(head.detectionConfidence * 100).toFixed(0)}%)`,
      expectedRequirement: isFa ? '۱ چهره واضح' : '1 clearly visible face',
      explanation: isFa
        ? 'یک چهره واحد با ۶۸ نقطه کلیدی روی دستگاه شما شناسایی شد.'
        : `Detected a single face locally via ${faceResult.detectorUsed === 'ssd_mobilenetv1' ? 'SSD MobileNet' : 'TinyFace'} with 68 landmarks.`,
      mandatoryTechnical: true,
    });

    const hr = processed.finalMetrics.headHeightRatio;
    const hrPct = hr !== null ? `${(hr * 100).toFixed(1)}%` : '?';
    const hrPass =
      hr !== null &&
      hr >= profile.composition.headHeightMinRatio &&
      hr <= profile.composition.headHeightMaxRatio;

    checks.push({
      id: 'composition_head_size',
      category: 'Image Composition',
      label: isFa ? 'نسبت ارتفاع سر (تاج سر تا چانه)' : 'Head Height Proportion (Crown to Chin)',
      status:
        hr === null
          ? 'NOT_VERIFIED'
          : head.headTopConfidence === 'low' && hrPass
            ? 'WARNING'
            : hrPass
              ? 'PASS'
              : 'FAIL',
      measuredValue: `${hrPct} (${hr !== null ? Math.round(hr * 600) : '?'} px)`,
      expectedRequirement: '50% – 69% (300 – 414 px)',
      explanation:
        hr === null
          ? isFa
            ? 'امکان اندازه‌گیری دقیق ارتفاع سر وجود نداشت.'
            : 'Unable to determine head height.'
          : hrPass
            ? head.headTopConfidence === 'low'
              ? isFa
                ? 'در محدوده استاندارد است اما به دلیل تضاد کم مو و پس‌زمینه، خط بالای سر را با خطوط راهنمای DV بررسی کنید.'
                : 'Within target range based on anatomical crown estimate (low hair/background contrast). Verify crown alignment visually with DV Guides.'
              : isFa
                ? 'ارتفاع سر از بالای موها تا زیر چانه دقیقاً در بازه استاندارد ۵۰٪ تا ۶۹٪ قرار دارد.'
                : 'Head height from top of head/hair to bottom of chin meets the 50%–69% specification.'
            : hr < profile.composition.headHeightMinRatio
              ? isFa
                ? 'اندازه سر در کادر کوچک‌تر از ۵۰٪ است. از گزینه تنظیم دستی کادر کمی زوم کنید یا از فاصله نزدیک‌تر عکس بگیرید.'
                : 'Head is too small in the frame (< 50%). Zoom in using Crop Adjustments or take a closer photo.'
              : isFa
                ? 'اندازه سر بزرگ‌تر از ۶۹٪ کادر است (دوربین بیش از حد نزدیک بوده). لطفاً از فاصله ۱.۵ متری عکس بگیرید.'
                : 'Head is too large in the frame (> 69%), likely because the camera was too close to the face. Retake from slightly farther away.',
      mandatoryTechnical: true,
    });
    if (!hrPass && hr !== null) {
      recommendations.push(
        hr > profile.composition.headHeightMaxRatio
          ? isFa
            ? 'چهره بیش از حد در کادر بزرگ است و فضای کافی برای برش ۵۰٪ تا ۶۹٪ وجود ندارد. عکس را از فاصله کمی دورتر بگیرید.'
            : 'Your face fills too much of the frame for a 50%–69% crop. Take the photo from slightly farther back so head & shoulders fit comfortably.'
          : isFa
            ? 'سر کوچک‌تر از ۵۰٪ ارتفاع کادر است. با ابزار تنظیم کادر زوم را بیشتر کنید یا عکس نزدیک‌تری بگیرید.'
            : 'Your head appears smaller than 50% of the frame height. Use Crop Adjustments to zoom in slightly, or retake closer.'
      );
    }

    const er = processed.finalMetrics.eyeHeightFromBottomRatio;
    const erPct = er !== null ? `${(er * 100).toFixed(1)}%` : '?';
    const erPass =
      er !== null &&
      er >= profile.composition.eyeHeightFromBottomMinRatio &&
      er <= profile.composition.eyeHeightFromBottomMaxRatio;

    checks.push({
      id: 'composition_eye_height',
      category: 'Image Composition',
      label: isFa ? 'ارتفاع خط چشم‌ها (از لبه پایین تصویر)' : 'Eye Line Height (From Bottom Edge)',
      status: er === null ? 'NOT_VERIFIED' : erPass ? 'PASS' : 'FAIL',
      measuredValue: `${erPct} (${er !== null ? Math.round(er * 600) : '?'} px)`,
      expectedRequirement: '56% – 69% (336 – 414 px)',
      explanation:
        er === null
          ? isFa
            ? 'امکان تشخیص موقعیت خط چشم وجود نداشت.'
            : 'Unable to determine eye line position.'
          : erPass
            ? isFa
              ? 'موقعیت خط چشم‌ها در بازه رسمی ۵۶٪ تا ۶۹٪ از پایین کادر قرار دارد.'
              : 'Eye height falls within the official 56%–69% vertical zone measured from the bottom edge.'
            : isFa
              ? 'خط چشم‌ها خارج از محدوده ۵۶٪ تا ۶۹٪ قرار گرفته است. کادر عمودی را تنظیم کنید یا دوربین را هم‌سطح چشم بگیرید.'
              : 'Eye position falls outside the 56%–69% zone. Adjust vertical framing or retake with camera at eye level.',
      mandatoryTechnical: true,
    });

    const hCenter = processed.finalMetrics.horizontalCenterRatio;
    const hDev = hCenter !== null ? Math.abs(hCenter - 0.5) : 1;
    const centerOk = hDev <= profile.composition.horizontalCenterMaxDeviation;
    checks.push({
      id: 'composition_centering',
      category: 'Image Composition',
      label: isFa ? 'مرکزیت افقی چهره' : 'Horizontal Centering',
      status: hCenter === null ? 'NOT_VERIFIED' : centerOk ? 'PASS' : 'WARNING',
      measuredValue: hCenter !== null ? `${(hCenter * 100).toFixed(1)}%` : '?',
      expectedRequirement: '42.5% – 57.5%',
      explanation: centerOk
        ? isFa
          ? 'چهره به‌صورت متوازن در مرکز افقی تصویر قرار دارد.'
          : 'Face is horizontally centered within the square frame.'
        : isFa
          ? 'چهره کمی از مرکز افقی خارج است (فضای حاشیه یکی از طرفین عکس اصلی کم بوده است).'
          : 'Face is slightly off-center because the source photo lacked margin on one side.',
      mandatoryTechnical: false,
    });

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
      label: isFa ? 'نگاه مستقیم و تراز بودن سر' : 'Facing Camera & Level Head',
      status: tiltStatus,
      measuredValue: `Tilt ${head.rollDegrees > 0 ? '+' : ''}${head.rollDegrees}° · Yaw ${(head.yawAsymmetryRatio * 100).toFixed(0)}%`,
      expectedRequirement: isFa ? 'مستقیم رو به دوربین (کجی < ۴.۵°)' : 'Facing straight ahead (tilt < 4.5°)',
      explanation:
        tiltStatus === 'PASS'
          ? isFa
            ? 'سر کاملاً تراز و مستقیم رو به دوربین است.'
            : 'Head is level and facing directly toward the camera.'
          : tiltStatus === 'WARNING'
            ? isFa
              ? 'کمی کجی یا چرخش سر تشخیص داده شد؛ بهتر است مستقیم و بدون چرخش به لنز نگاه کنید.'
              : 'Slight head tilt or turned angle detected. Official guidelines require facing directly into the camera with a level head.'
            : isFa
              ? 'کجی بیش از حد سر تشخیص داده شد. لطفاً با سر صاف و مستقیم عکس جدید بگیرید.'
              : 'Significant head tilt detected. Please retake facing straight at the lens.',
      mandatoryTechnical: tiltStatus === 'FAIL',
    });

    const neutralOk = head.neutralExpressionScore >= 0.45 && head.mouthOpenRatio < 0.14;
    checks.push({
      id: 'pose_expression',
      category: 'Face & Pose',
      label: isFa ? 'حالت چهره خنثی' : 'Neutral Facial Expression',
      status: neutralOk ? 'PASS' : 'WARNING',
      measuredValue: `${head.dominantExpression} (${Math.round(head.neutralExpressionScore * 100)}%)`,
      expectedRequirement: isFa ? 'حالت چهره خنثی، دهان بسته' : 'Neutral expression, mouth closed',
      explanation: neutralOk
        ? isFa
          ? 'حالت چهره خنثی و دهان بسته تشخیص داده شد.'
          : 'Facial expression appears neutral with mouth closed.'
        : isFa
          ? 'لبخند یا باز بودن دهان تشخیص داده شد. در عکس رسمی لبخند نزنید و دهان را بسته نگه دارید.'
          : 'A non-neutral expression or open mouth was detected. Keep a relaxed, neutral expression with mouth closed.',
      mandatoryTechnical: false,
    });
  }

  // --- 4. BACKGROUND ASSESSMENT ---
  const bg = background;
  let bgStatus: CheckStatus = 'NOT_VERIFIED';
  let bgExplain = isFa
    ? 'به دلیل بسته بودن بیش از حد کادر، ارزیابی خودکار پس‌زمینه ممکن نشد.'
    : 'Unable to determine background suitability automatically due to tight framing.';

  if (bg.backgroundSuitability === 'white' && bg.shadowDeltaLuminance <= profile.background.maxShadowDeltaLuminance) {
    bgStatus = 'PASS';
    bgExplain = isFa
      ? 'پس‌زمینه ساده، یکنواخت و سفید بدون بافت یا سایه محسوس است.'
      : 'Background appears plain, uniform, and white without noticeable patterns or heavy shadows.';
  } else if (bg.backgroundSuitability === 'off-white' && bg.shadowDeltaLuminance <= profile.background.maxShadowDeltaLuminance) {
    bgStatus = bg.uniformityScore >= 0.8 ? 'PASS' : 'WARNING';
    bgExplain =
      bgStatus === 'PASS'
        ? isFa
          ? 'پس‌زمینه کرم/سفید یکنواخت و بدون اشیاء مزاحم است.'
          : 'Off-white background appears uniform and free of distracting textures.'
        : isFa
          ? 'پس‌زمینه روشن است اما تغییرات نوری یا بافت خفیفی دارد؛ از نبود سایه یا چین پرده مطمئن شوید.'
          : 'Off-white background shows mild tonal variation; inspect carefully for shadows or curtain folds.';
  } else if (bg.backgroundSuitability === 'tinted-or-dark') {
    bgStatus = 'WARNING';
    bgExplain = isFa
      ? 'پس‌زمینه رنگی یا تیره است و سفید/شیری نیست. هرگز پس‌زمینه را فتوشاپ نکنید؛ جلوی دیوار سفید عکس جدید بگیرید.'
      : 'Background appears noticeably tinted, colored, or dark rather than plain white/off-white. Retake in front of a plain white or off-white wall.';
    recommendations.push(
      isFa
        ? 'پس‌زمینه سفید نیست. با فاصله ۱ تا ۱.۵ متری جلوی یک دیوار سفید با نور کافی عکس جدید بگیرید (از حذف دیجیتال پس‌زمینه خودداری کنید).'
        : 'Background is not plain white/off-white. Stand 1–1.5 meters in front of a well-lit white wall (never replace the background digitally).'
    );
  } else if (bg.backgroundSuitability === 'non-uniform') {
    bgStatus = 'WARNING';
    bgExplain = isFa
      ? 'عدم یکنواختی، بافت دیوار/پرده یا اشیاء اضافه در پس‌زمینه تشخیص داده شد.'
      : 'Detected uneven background tone, visible texture/curtain patterns, or background objects behind the subject.';
    recommendations.push(
      isFa
        ? 'پس‌زمینه دارای بافت، سایه یا شلوغی است. جلوی یک دیوار کاملاً صاف و سفید عکس بگیرید.'
        : 'Background shows texture, shadows, or objects. Retake against a smooth, unobstructed white/off-white wall.'
    );
  }

  if (bg.shadowDeltaLuminance > profile.background.maxShadowDeltaLuminance && bgStatus === 'PASS') {
    bgStatus = 'WARNING';
    bgExplain = isFa
      ? 'احتمال وجود سایه پشت سر یا شانه‌ها تشخیص داده شد.'
      : 'Detected a potential shadow gradient behind the head or shoulders.';
    recommendations.push(
      isFa
        ? 'کمی از دیوار فاصله بگیرید و از نور ملایم روبه‌رو استفاده کنید تا سایه پشت سر محو شود.'
        : 'Step slightly farther from the wall and add soft diffused front lighting to eliminate shadows behind your head.'
    );
  }

  checks.push({
    id: 'background_suitability',
    category: 'Background Assessment',
    label: isFa ? 'پس‌زمینه ساده سفید یا شیری' : 'Plain White / Off-White Background',
    status: bgStatus,
    measuredValue:
      bg.backgroundSuitability === 'indeterminate'
        ? isFa
          ? 'نامشخص'
          : 'Unable to determine'
        : `L*=${bg.meanLab[0]} · ${(bg.uniformityScore * 100).toFixed(0)}% · Δ${bg.shadowDeltaLuminance}`,
    expectedRequirement: isFa ? 'سفید/شیری ساده، بدون سایه و شیء' : 'Plain white or off-white, no shadows/objects',
    explanation: bgExplain,
    mandatoryTechnical: false,
  });

  // --- 5. LIGHTING ASSESSMENT ---
  if (lighting) {
    const lightStatus: CheckStatus = lighting.isBalanced ? 'PASS' : 'WARNING';
    checks.push({
      id: 'lighting_balance',
      category: 'Lighting Assessment',
      label: isFa ? 'توازن نورپردازی صورت و نبود سایه' : 'Facial Lighting & Shadow Balance',
      status: lightStatus,
      measuredValue: `Δ ${(lighting.facialShadowAsymmetry * 100).toFixed(0)}% · L=${lighting.leftFaceLuminance} R=${lighting.rightFaceLuminance}`,
      expectedRequirement: isFa ? 'نور یکنواخت بدون سایه تند' : 'Even lighting, no strong facial shadows',
      explanation: lighting.isBalanced
        ? isFa
          ? 'دو طرف چهره نوردهی متوازن و طبیعی بدون سوختگی یا سایه تند دارند.'
          : 'Left and right sides of the face are evenly illuminated without harsh shadows or clipping.'
        : lighting.overexposedFaceRatio >= 0.18
          ? isFa
            ? 'بخش‌هایی از صورت بیش از حد روشن (سفیدشده) است. شدت نور مستقیم یا فلاش را کم کنید.'
            : 'Parts of the face appear overexposed or washed out. Reduce direct flash or harsh light.'
          : lighting.underexposedFaceRatio >= 0.2
            ? isFa
              ? 'نور روی چهره کم و تاریک است. نور ملایم از روبه‌رو اضافه کنید.'
              : 'Face appears underexposed. Increase soft front illumination.'
            : isFa
              ? 'نور یک سمت صورت بیشتر از سمت دیگر است. روبه‌روی پنجره یا دو منبع نور متقارن بایستید.'
              : 'Uneven lighting or directional shadow detected across the face. Use even front lighting from two soft sources or face a bright window.',
      mandatoryTechnical: false,
    });
    if (!lighting.isBalanced) {
      recommendations.push(
        isFa
          ? 'توازن نور صورت را بهتر کنید: مستقیم روبه‌روی منبع نور ملایم بایستید تا سایه یک‌طرفه ایجاد نشود.'
          : 'Improve lighting symmetry: face a diffused light source directly so neither side of your face casts a shadow.'
      );
    }
  } else {
    checks.push({
      id: 'lighting_balance',
      category: 'Lighting Assessment',
      label: isFa ? 'توازن نورپردازی صورت' : 'Facial Lighting & Shadow Balance',
      status: 'NOT_VERIFIED',
      measuredValue: isFa ? 'قابل تشخیص نبود' : 'Unable to determine',
      expectedRequirement: isFa ? 'نور یکنواخت' : 'Even lighting without facial shadows',
      explanation: isFa
        ? 'به دلیل عدم تشخیص چهره واحد، توازن نور صورت قابل بررسی نبود.'
        : 'Unable to evaluate facial lighting balance because no single face region was isolated.',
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
    label: isFa ? 'وضوح، فوکوس و کیفیت تصویر' : 'Focus, Sharpness & Compression',
    status: sharpStatus,
    measuredValue: `Sharp ${quality.sharpnessLaplacianVar} · Noise ${quality.noiseEstimate}`,
    expectedRequirement: isFa ? 'فوکوس دقیق بدون تاری' : 'Clear focus, minimal noise or artifacts',
    explanation:
      sharpStatus === 'PASS'
        ? isFa
          ? 'جزئیات چهره و چشم‌ها واضح و بدون تاری یا نویز شدید است.'
          : 'Facial features are crisp and in focus without excessive blur or compression artifacts.'
        : isFa
          ? 'تصویر کمی تار، نرم یا فشرده به نظر می‌رسد. در بزرگ‌نمایی ۱۰۰٪ وضوح چشم‌ها را بررسی کنید.'
          : 'Image appears slightly soft, blurred, or compressed. Verify eyes and facial details are sharp at 100% zoom.',
    mandatoryTechnical: false,
  });

  // --- 7. HUMAN-ONLY VISUAL ITEMS ---
  checks.push({
    id: 'visual_glasses_hat_recency',
    category: 'Face & Pose',
    label: isFa ? 'نداشتن عینک/کلاه و جدید بودن عکس (زیر ۶ ماه)' : 'No Eyeglasses, Hats & Taken Within 6 Months',
    status: 'NOT_VERIFIED',
    measuredValue: isFa ? 'نیازمند بررسی چشمی کاربر' : 'Unable to determine automatically',
    expectedRequirement: isFa ? 'بدون عینک، بدون کلاه، حداکثر ۶ ماه اخیر' : 'No eyeglasses, no hats/headphones, < 6 months old',
    explanation: isFa
      ? 'نرم‌افزار نمی‌تواند تاریخ عکاسی یا استثناهای پزشکی/مذهبی را به‌صورت خودکار تأیید کند. پیش از ارسال شخصاً بررسی کنید.'
      : 'Automated local models do not reliably certify eyeglasses removal, religious-exception rules, or photo recency. Confirm visually before submitting.',
    mandatoryTechnical: false,
  });

  const counts = {
    pass: checks.filter((c) => c.status === 'PASS').length,
    warning: checks.filter((c) => c.status === 'WARNING').length,
    fail: checks.filter((c) => c.status === 'FAIL').length,
    notVerified: checks.filter((c) => c.status === 'NOT_VERIFIED').length,
  };

  const mandatoryFailed = checks.some((c) => c.mandatoryTechnical && c.status === 'FAIL');
  const overallTechnicalReady = !mandatoryFailed;

  let summaryTitle = isFa
    ? 'الزامات فنی تأیید شد — بررسی نهایی ظاهری با شماست'
    : 'Technical Requirements Met — Visual Review Recommended';
  let summaryDescription = isFa
    ? 'تمام استانداردهای فنی (فرمت JPEG، ابعاد ۶۰۰×۶۰۰، رنگ ۲۴ بیتی sRGB، حجم زیر ۲۴۰ کیلوبایت و هندسه سر/چشم) پاس شدند. انطباق فنی به معنای تضمین قطعی پذیرش در سامانه وزارت خارجه آمریکا نیست.'
    : 'All mandatory technical parameters (JPEG, 600 × 600 px, 24-bit sRGB, ≤ 240 KB, composition) passed. Visually review background, lighting, and official rules before submitting. Technical compliance does not guarantee acceptance by the U.S. Department of State.';

  if (!overallTechnicalReady) {
    summaryTitle = isFa ? 'عدم تأیید الزامات فنی الزامی' : 'Mandatory Technical Check Failed';
    summaryDescription = isFa
      ? 'یک یا چند مورد الزامی (FAIL) در مشخصات فنی یا ترکیب‌بندی تصویر وجود دارد. موارد قرمز زیر را بررسی و برطرف کنید.'
      : 'One or more mandatory technical or composition requirements failed. Review the highlighted items below before saving.';
  } else if (counts.warning > 0) {
    summaryTitle = isFa
      ? 'مشخصات فنی آماده است — هشدارها را بررسی کنید'
      : 'Technical Format Ready — Warnings Require Attention';
    summaryDescription = isFa
      ? 'ابعاد و فرمت فایل استاندارد است، اما هشدارهایی درباره نور، پس‌زمینه یا کیفیت تصویر وجود دارد. در صورت امکان عکس تمیزتری بگیرید.'
      : 'File specifications and framing passed, but visual quality, lighting, or background warnings were detected. Taking a new photo under cleaner conditions may be safer.';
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
