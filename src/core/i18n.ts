export type SupportedLanguage = 'en' | 'fa' | 'es' | 'fr' | 'de';

export interface LanguagePack {
  code: SupportedLanguage;
  label: string;
  dir: 'ltr' | 'rtl';
  nav: {
    workspace: string;
    requirements: string;
    privacy: string;
    help: string;
    settings: string;
    lightMode: string;
    darkMode: string;
  };
  hero: {
    headline: string;
    subheadline: string;
    dropTitle: string;
    dropSubtitle: string;
    selectFile: string;
    takePhoto: string;
    pasteHint: string;
    supportedFormats: string;
    card1Title: string;
    card1Desc: string;
    card2Title: string;
    card2Desc: string;
    card3Title: string;
    card3Desc: string;
  };
  consent: {
    title: string;
    p1: string;
    p2: string;
    p3: string;
    p4: string;
    p5: string;
    reviewRequirements: string;
    hideRequirements: string;
    confirm: string;
    cancel: string;
  };
  analyzing: {
    title: string;
    subtitle: string;
    stages: readonly [string, string, string, string, string];
  };
  workspace: {
    originalTab: string;
    preparedTab: string;
    sideBySideTab: string;
    sliderTab: string;
    guidesToggle: string;
    landmarksToggle: string;
    adjustCrop: string;
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    replacePhoto: string;
    saveButton: string;
    savingButton: string;
    savedSuccess: string;
    openFolder: string;
    analysisReport: string;
    technicalSpecs: string;
    recommendations: string;
    operationsApplied: string;
    originalPreserved: string;
    saveBlockedNote: string;
    filterAll: string;
    filterPass: string;
    filterWarn: string;
    filterAttention: string;
    propertyCol: string;
    sourceCol: string;
    outputCol: string;
  };
  footer: {
    notice: string;
    officialSpecs: string;
    privacyStatement: string;
  };
  updater: {
    checking: string;
    updating: string;
    ready: string;
    downloadPortable: string;
    checkNow: string;
    upToDate: string;
  };
  settings: {
    languageLabel: string;
    appearanceLabel: string;
    appearanceDesc: string;
    staticModeLabel: string;
    staticModeDesc: string;
    githubUpdatesLabel: string;
    githubUpdatesDesc: string;
    activeProfile: string;
  };
}

export const LANGUAGES: Record<SupportedLanguage, LanguagePack> = {
  en: {
    code: 'en',
    label: 'English',
    dir: 'ltr',
    nav: {
      workspace: 'Workspace',
      requirements: 'DV Requirements',
      privacy: 'Privacy',
      help: 'Help',
      settings: 'Settings',
      lightMode: 'Light',
      darkMode: 'Dark',
    },
    hero: {
      headline: 'DV Lottery Photo Preparation & Validation',
      subheadline:
        'Local computer-vision inspection, authenticity-preserving 600 × 600 sRGB preparation, and official U.S. Department of State specification verification.',
      dropTitle: 'Drop a portrait photograph here',
      dropSubtitle: 'Select from your device, drag & drop, or press Ctrl+V to paste from clipboard',
      selectFile: 'Select Photograph',
      takePhoto: 'Camera Capture',
      pasteHint: 'Supports JPEG, PNG, WebP · Original file stays untouched',
      supportedFormats: '100% offline processing · Zero cloud uploads',
      card1Title: 'Plain White / Off-White Wall',
      card1Desc: 'Stand 1–1.5 m ahead of an untextured light wall with soft, shadow-free lighting.',
      card2Title: 'Authentic Technical Prep',
      card2Desc: 'Crops, scales to 600 × 600 px sRGB JPEG ≤ 240 KB, and strips EXIF without retouching.',
      card3Title: 'Official DV Geometry',
      card3Desc: 'Checks 50%–69% head height and 56%–69% eye line measured locally on your device.',
    },
    consent: {
      title: 'Important: Protect Your DV Lottery Photo',
      p1: 'Lottery Pic can analyze your photograph and perform permitted technical operations such as cropping, resizing, and file-format conversion.',
      p2: "However, the U.S. Department of State does not allow photographs to be digitally enhanced or altered to change the person's appearance.",
      p3: 'Changing facial features, replacing backgrounds, removing shadows, applying beauty filters, artificially correcting lighting, or generating image details may make your photograph unacceptable.',
      p4: 'If your original photograph has an unsuitable background, poor lighting, or other visual defects, the safest option is to take a new photograph under proper conditions.',
      p5: 'Lottery Pic cannot guarantee acceptance by the U.S. Department of State.',
      reviewRequirements: 'Review Full Photo Requirements',
      hideRequirements: 'Hide Full Photo Requirements',
      confirm: 'I UNDERSTAND — CONTINUE',
      cancel: 'CANCEL',
    },
    analyzing: {
      title: 'Analyzing Photograph Locally',
      subtitle: 'Running on-device computer vision and DV specification checks',
      stages: [
        'Reading file bytes & normalizing EXIF orientation',
        'Loading local computer-vision models (offline)',
        'Detecting face, 68 landmarks & head contour',
        'Evaluating background, lighting & optical sharpness',
        'Preparing 600 × 600 px 24-bit sRGB JPEG & verifying bytes',
      ],
    },
    workspace: {
      originalTab: 'Original',
      preparedTab: 'Prepared 600×600',
      sideBySideTab: 'Side-by-Side',
      sliderTab: 'Before / After Slider',
      guidesToggle: 'DV Guides',
      landmarksToggle: 'Landmarks',
      adjustCrop: 'Adjust Crop',
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      resetView: 'Reset View',
      replacePhoto: 'New Photo',
      saveButton: 'SAVE DV PHOTO',
      savingButton: 'SAVING…',
      savedSuccess: 'Saved LotteryPic_DV_Photo.jpg',
      openFolder: 'Open Destination Folder',
      analysisReport: 'Validation Report',
      technicalSpecs: 'Technical Properties',
      recommendations: 'Guidance & Next Steps',
      operationsApplied: 'Permitted Operations Performed',
      originalPreserved: 'Original preserved untouched',
      saveBlockedNote: 'Save is disabled until all mandatory technical and composition FAIL items are resolved.',
      filterAll: 'All',
      filterPass: 'Pass',
      filterWarn: 'Warnings',
      filterAttention: 'Fail / Review',
      propertyCol: 'Property',
      sourceCol: 'Source',
      outputCol: 'Prepared Output',
    },
    footer: {
      notice: 'Lottery Pic v{version} · Local offline preparation · Does not guarantee U.S. Department of State acceptance',
      officialSpecs: 'Official DV Specs',
      privacyStatement: 'Privacy Statement',
    },
    updater: {
      checking: 'Checking GitHub for updates…',
      updating: 'Updating application from GitHub',
      ready: 'New version {version} ready from GitHub',
      downloadPortable: 'Download Portable',
      checkNow: 'Check GitHub Updates',
      upToDate: 'Up to date (v{version})',
    },
    settings: {
      languageLabel: 'Interface Language',
      appearanceLabel: 'Theme Appearance',
      appearanceDesc: 'Choose crisp daylight Light Mode (default) or low-glare Dark Mode.',
      staticModeLabel: 'Static Interface Mode (Reduced Motion)',
      staticModeDesc: 'Disables cursor-reactive ambient lighting and micro-animations.',
      githubUpdatesLabel: 'Automatic Background Updates (GitHub)',
      githubUpdatesDesc: 'Automatically checks and downloads new portable releases from amirfayas/lottery-pic.',
      activeProfile: 'Active Validation Profile',
    },
  },
  fa: {
    code: 'fa',
    label: 'فارسی',
    dir: 'rtl',
    nav: {
      workspace: 'محیط کار',
      requirements: 'شرایط رسمی لاتاری',
      privacy: 'حریم خصوصی',
      help: 'راهنما',
      settings: 'تنظیمات',
      lightMode: 'حالت روشن',
      darkMode: 'حالت تاریک',
    },
    hero: {
      headline: 'آماده‌سازی و ارزیابی هوشمند عکس لاتاری DV',
      subheadline:
        'تحلیل دقیق تصویر با بینایی ماشین روی سیستم شما، آماده‌سازی استاندارد ۶۰۰×۶۰۰ پیکسل با حفظ کامل اصالت عکس و بررسی انطباق با قوانین رسمی وزارت خارجه آمریکا.',
      dropTitle: 'عکس پرتره خود را اینجا رها کنید',
      dropSubtitle: 'فایل را انتخاب کنید، بکشید و رها کنید یا با Ctrl+V از حافظه بچسبانید',
      selectFile: 'انتخاب تصویر',
      takePhoto: 'گرفتن عکس با دوربین',
      pasteHint: 'پشتیبانی از JPEG، PNG و WebP · فایل اصلی بدون هیچ تغییری حفظ می‌شود',
      supportedFormats: 'پردازش ۱۰۰٪ آفلاین روی دستگاه شما · بدون ارسال به اینترنت',
      card1Title: 'دیوار ساده سفید یا شیری',
      card1Desc: 'با فاصله ۱ تا ۱.۵ متری روبه‌روی دیوار ساده و روشن بایستید تا سایه‌ای پشت سر نیفتد.',
      card2Title: 'آماده‌سازی فنی بدون دستکاری',
      card2Desc: 'برش دقیق، تغییر اندازه به ۶۰۰×۶۰۰ با فرمت JPEG زیر ۲۴۰ کیلوبایت و حذف اطلاعات EXIF بدون روتوش.',
      card3Title: 'تنظیم هندسی استاندارد DV',
      card3Desc: 'بررسی خودکار ارتفاع سر (۵۰ تا ۶۹ درصد) و خط چشم‌ها (۵۶ تا ۶۹ درصد از پایین تصویر).',
    },
    consent: {
      title: 'مهم: حفاظت از اصالت عکس لاتاری DV شما',
      p1: 'نرم‌افزار Lottery Pic تصویر شما را تحلیل کرده و تنها عملیات فنی مجاز مانند برش استاندارد، تغییر ابعاد و تبدیل فرمت فایل را انجام می‌دهد.',
      p2: 'توجه داشته باشید که وزارت امور خارجه آمریکا هرگونه ویرایش یا بهبود دیجیتال که ظاهر واقعی فرد را تغییر دهد مجاز نمی‌داند.',
      p3: 'تغییر اجزای چهره، تعویض پس‌زمینه، حذف سایه، استفاده از فیلترهای زیبایی، اصلاح مصنوعی نور یا بازسازی هوش مصنوعی می‌تواند باعث رد شدن عکس شما شود.',
      p4: 'اگر عکس فعلی شما پس‌زمینه نامناسب، نورپردازی ضعیف یا نقص ظاهری دارد، مطمئن‌ترین راه گرفتن یک عکس جدید در شرایط استاندارد است.',
      p5: 'نرم‌افزار Lottery Pic پذیرش قطعی عکس توسط وزارت امور خارجه آمریکا را تضمین نمی‌کند.',
      reviewRequirements: 'مشاهده فهرست کامل شرایط رسمی عکس',
      hideRequirements: 'بستن فهرست شرایط رسمی',
      confirm: 'متوجه شدم — ادامه',
      cancel: 'انصراف',
    },
    analyzing: {
      title: 'در حال تحلیل هوشمند تصویر روی دستگاه شما',
      subtitle: 'اجرای مدل‌های بینایی ماشین آفلاین و بررسی استانداردهای DV',
      stages: [
        'خواندن بایت‌های فایل و تنظیم جهت استاندارد EXIF',
        'بارگذاری مدل‌های تشخیص چهره آفلاین',
        'تشخیص چهره، ۶۸ نقطه کلیدی و محدوده بالای سر',
        'ارزیابی یکنواختی پس‌زمینه، نورپردازی و وضوح تصویر',
        'ساخت خروجی ۶۰۰×۶۰۰ با فضای رنگ sRGB و بررسی نهایی فایل',
      ],
    },
    workspace: {
      originalTab: 'تصویر اصلی',
      preparedTab: 'خروجی ۶۰۰×۶۰۰',
      sideBySideTab: 'مقایسه کنار هم',
      sliderTab: 'اسلایدر قبل / بعد',
      guidesToggle: 'خطوط راهنمای DV',
      landmarksToggle: 'نقاط چهره',
      adjustCrop: 'تنظیم دستی کادر',
      zoomIn: 'بزرگ‌نمایی',
      zoomOut: 'کوچک‌نمایی',
      resetView: 'بازنشانی نما',
      replacePhoto: 'عکس جدید',
      saveButton: 'SAVE DV PHOTO',
      savingButton: 'در حال ذخیره…',
      savedSuccess: 'فایل با نام LotteryPic_DV_Photo.jpg ذخیره شد',
      openFolder: 'باز کردن پوشه مقصد',
      analysisReport: 'گزارش ارزیابی و انطباق',
      technicalSpecs: 'مشخصات فنی فایل',
      recommendations: 'توصیه‌ها و مراحل بعدی',
      operationsApplied: 'عملیات فنی انجام‌شده',
      originalPreserved: 'فایل اصلی بدون تغییر باقی ماند',
      saveBlockedNote: 'دکمه ذخیره تا زمان رفع خطاهای الزامی (FAIL) غیرفعال است.',
      filterAll: 'همه',
      filterPass: 'تأیید شده',
      filterWarn: 'هشدارها',
      filterAttention: 'خطا / نیازمند بررسی',
      propertyCol: 'ویژگی',
      sourceCol: 'فایل ورودی',
      outputCol: 'خروجی نهایی',
    },
    footer: {
      notice: 'Lottery Pic نسخه {version} · پردازش کاملاً آفلاین · پذیرش نهایی بر عهده سامانه رسمی وزارت خارجه آمریکا است',
      officialSpecs: 'استانداردهای رسمی DV',
      privacyStatement: 'بیانیه حریم خصوصی',
    },
    updater: {
      checking: 'در حال بررسی نسخه جدید در گیت‌هاب…',
      updating: 'نرم‌افزار در حال آپدیت است',
      ready: 'نسخه جدید {version} آماده دریافت از گیت‌هاب است',
      downloadPortable: 'دانلود نسخه پرتابل جدید',
      checkNow: 'بررسی آپدیت گیت‌هاب',
      upToDate: 'نرم‌افزار به‌روز است (نسخه {version})',
    },
    settings: {
      languageLabel: 'زبان رابط کاربری',
      appearanceLabel: 'ظاهر و تم نرم‌افزار',
      appearanceDesc: 'انتخاب بین حالت روشن (پیش‌فرض) و حالت تاریک برای محیط‌های کم‌نور.',
      staticModeLabel: 'حالت ایستا (کاهش انیمیشن‌ها)',
      staticModeDesc: 'غیرفعال‌سازی نورپردازی پویا و افکت‌های حرکتی برای سرعت بیشتر روی سیستم‌های ضعیف‌تر.',
      githubUpdatesLabel: 'به‌روزرسانی خودکار در پس‌زمینه از گیت‌هاب',
      githubUpdatesDesc: 'بررسی و دریافت خودکار نسخه‌های جدید و پرتابل از مخزن گیت‌هاب amirfayas/lottery-pic.',
      activeProfile: 'پروفایل استاندارد فعال',
    },
  },
  es: {
    code: 'es',
    label: 'Español',
    dir: 'ltr',
    nav: {
      workspace: 'Espacio de trabajo',
      requirements: 'Requisitos DV',
      privacy: 'Privacidad',
      help: 'Ayuda',
      settings: 'Ajustes',
      lightMode: 'Claro',
      darkMode: 'Oscuro',
    },
    hero: {
      headline: 'Preparación y Validación de Foto Lotería DV',
      subheadline:
        'Análisis local por visión artificial, preparación 600 × 600 sRGB sin alterar la autenticidad y verificación oficial.',
      dropTitle: 'Suelte una fotografía aquí',
      dropSubtitle: 'Seleccione un archivo, arrastre y suelte, o pegue con Ctrl+V',
      selectFile: 'Seleccionar Fotografía',
      takePhoto: 'Usar Cámara',
      pasteHint: 'Compatible con JPEG, PNG, WebP · El archivo original no se modifica',
      supportedFormats: 'Procesamiento 100% local sin conexión · Sin envíos a la nube',
      card1Title: 'Pared Lisa Blanca o Crema',
      card1Desc: 'Sitúese a 1–1,5 m de una pared lisa con iluminación suave y sin sombras.',
      card2Title: 'Preparación Técnica Auténtica',
      card2Desc: 'Recorta, escala a 600 × 600 px sRGB JPEG ≤ 240 KB y elimina EXIF sin retocar.',
      card3Title: 'Geometría Oficial DV',
      card3Desc: 'Verifica altura de cabeza (50%–69%) y línea de ojos (56%–69% desde abajo).',
    },
    consent: {
      title: 'Importante: Proteja su Foto de Lotería DV',
      p1: 'Lottery Pic puede analizar su fotografía y realizar operaciones técnicas permitidas como recorte, cambio de tamaño y conversión de formato.',
      p2: 'Sin embargo, el Departamento de Estado de EE. UU. no permite mejorar ni alterar digitalmente las fotografías para cambiar la apariencia de la persona.',
      p3: 'Cambiar rasgos faciales, reemplazar fondos, eliminar sombras, aplicar filtros de belleza o corregir iluminación artificialmente puede invalidar su fotografía.',
      p4: 'Si su foto original tiene un fondo inadecuado o mala iluminación, la opción más segura es tomar una nueva fotografía en condiciones adecuadas.',
      p5: 'Lottery Pic no puede garantizar la aceptación por parte del Departamento de Estado de EE. UU.',
      reviewRequirements: 'Revisar Requisitos Completos',
      hideRequirements: 'Ocultar Requisitos',
      confirm: 'ENTIENDO — CONTINUAR',
      cancel: 'CANCELAR',
    },
    analyzing: {
      title: 'Analizando Fotografía Localmente',
      subtitle: 'Ejecutando visión artificial en su dispositivo y verificando especificaciones DV',
      stages: [
        'Leyendo archivo y normalizando orientación EXIF',
        'Cargando modelos locales de visión artificial',
        'Detectando rostro, 68 puntos faciales y contorno superior',
        'Evaluando fondo, iluminación y nitidez óptica',
        'Preparando JPEG sRGB 600×600 y verificando bytes finales',
      ],
    },
    workspace: {
      originalTab: 'Original',
      preparedTab: 'Preparada 600×600',
      sideBySideTab: 'Lado a Lado',
      sliderTab: 'Deslizador Antes / Después',
      guidesToggle: 'Guías DV',
      landmarksToggle: 'Puntos Faciales',
      adjustCrop: 'Ajustar Recorte',
      zoomIn: 'Acercar',
      zoomOut: 'Alejar',
      resetView: 'Restablecer',
      replacePhoto: 'Nueva Foto',
      saveButton: 'SAVE DV PHOTO',
      savingButton: 'GUARDANDO…',
      savedSuccess: 'Guardado LotteryPic_DV_Photo.jpg',
      openFolder: 'Abrir Carpeta de Destino',
      analysisReport: 'Informe de Validación',
      technicalSpecs: 'Propiedades Técnicas',
      recommendations: 'Recomendaciones',
      operationsApplied: 'Operaciones Permitidas Realizadas',
      originalPreserved: 'Original conservado intacto',
      saveBlockedNote: 'Guardar está deshabilitado hasta resolver los errores obligatorios (FAIL).',
      filterAll: 'Todo',
      filterPass: 'Aprobado',
      filterWarn: 'Avisos',
      filterAttention: 'Error / Revisar',
      propertyCol: 'Propiedad',
      sourceCol: 'Origen',
      outputCol: 'Salida Preparada',
    },
    footer: {
      notice: 'Lottery Pic v{version} · Preparación local sin conexión · No garantiza aceptación oficial',
      officialSpecs: 'Especificaciones DV',
      privacyStatement: 'Privacidad',
    },
    updater: {
      checking: 'Buscando actualizaciones en GitHub…',
      updating: 'Actualizando aplicación desde GitHub',
      ready: 'Nueva versión {version} lista en GitHub',
      downloadPortable: 'Descargar Portátil',
      checkNow: 'Buscar en GitHub',
      upToDate: 'Actualizado (v{version})',
    },
    settings: {
      languageLabel: 'Idioma de la Interfaz',
      appearanceLabel: 'Apariencia del Tema',
      appearanceDesc: 'Elija modo claro (predeterminado) o modo oscuro.',
      staticModeLabel: 'Modo Estático (Movimiento Reducido)',
      staticModeDesc: 'Desactiva la iluminación reactiva al cursor y animaciones.',
      githubUpdatesLabel: 'Actualizaciones Automáticas desde GitHub',
      githubUpdatesDesc: 'Comprueba y descarga versiones portátiles desde amirfayas/lottery-pic.',
      activeProfile: 'Perfil de Validación Activo',
    },
  },
  fr: {
    code: 'fr',
    label: 'Français',
    dir: 'ltr',
    nav: {
      workspace: 'Atelier',
      requirements: 'Exigences DV',
      privacy: 'Confidentialité',
      help: 'Aide',
      settings: 'Paramètres',
      lightMode: 'Clair',
      darkMode: 'Sombre',
    },
    hero: {
      headline: 'Préparation et Validation Photo Loterie DV',
      subheadline:
        'Analyse locale par vision par ordinateur, préparation 600 × 600 sRGB fidèle à l’original et vérification des spécifications officielles.',
      dropTitle: 'Déposez une photo portrait ici',
      dropSubtitle: 'Sélectionnez un fichier, glissez-déposez ou collez avec Ctrl+V',
      selectFile: 'Choisir une Photo',
      takePhoto: 'Appareil Photo',
      pasteHint: 'Formats JPEG, PNG, WebP · Le fichier original reste intact',
      supportedFormats: 'Traitement 100% local hors ligne · Aucun transfert cloud',
      card1Title: 'Mur Uni Blanc ou Blanc Cassé',
      card1Desc: 'Tenez-vous à 1–1,5 m d’un mur lisse avec un éclairage doux sans ombres.',
      card2Title: 'Préparation Technique Authentique',
      card2Desc: 'Recadre, met à 600 × 600 px sRGB JPEG ≤ 240 Ko et supprime l’EXIF sans retouche.',
      card3Title: 'Géométrie Officielle DV',
      card3Desc: 'Vérifie la hauteur de tête (50%–69%) et la ligne des yeux (56%–69% du bas).',
    },
    consent: {
      title: 'Important : Protégez Votre Photo Loterie DV',
      p1: 'Lottery Pic peut analyser votre photo et effectuer des opérations techniques autorisées telles que le recadrage, le redimensionnement et la conversion de format.',
      p2: 'Toutefois, le Département d’État américain n’autorise pas les retouches ou améliorations numériques modifiant l’apparence de la personne.',
      p3: 'Modifier les traits du visage, remplacer l’arrière-plan, supprimer les ombres ou appliquer des filtres peut rendre votre photo inacceptable.',
      p4: 'Si votre photo originale présente un arrière-plan ou un éclairage inadapté, l’option la plus sûre est de prendre une nouvelle photo.',
      p5: 'Lottery Pic ne peut garantir l’acceptation par le Département d’État américain.',
      reviewRequirements: 'Voir les Exigences Complètes',
      hideRequirements: 'Masquer les Exigences',
      confirm: 'JE COMPRENDS — CONTINUER',
      cancel: 'ANNULER',
    },
    analyzing: {
      title: 'Analyse Locale en Cours',
      subtitle: 'Exécution de la vision par ordinateur locale et vérification DV',
      stages: [
        'Lecture du fichier et normalisation EXIF',
        'Chargement des modèles locaux hors ligne',
        'Détection du visage, 68 points clés et sommet du crâne',
        'Évaluation de l’arrière-plan, éclairage et netteté',
        'Génération JPEG sRGB 600×600 et vérification binaire',
      ],
    },
    workspace: {
      originalTab: 'Originale',
      preparedTab: 'Préparée 600×600',
      sideBySideTab: 'Côte à Côte',
      sliderTab: 'Curseur Avant / Après',
      guidesToggle: 'Repères DV',
      landmarksToggle: 'Points Clés',
      adjustCrop: 'Ajuster Cadre',
      zoomIn: 'Zoom +',
      zoomOut: 'Zoom -',
      resetView: 'Réinitialiser',
      replacePhoto: 'Nouvelle Photo',
      saveButton: 'SAVE DV PHOTO',
      savingButton: 'ENREGISTREMENT…',
      savedSuccess: 'Enregistré LotteryPic_DV_Photo.jpg',
      openFolder: 'Ouvrir le Dossier',
      analysisReport: 'Rapport de Validation',
      technicalSpecs: 'Propriétés Techniques',
      recommendations: 'Conseils',
      operationsApplied: 'Opérations Techniques Effectuées',
      originalPreserved: 'Original conservé intact',
      saveBlockedNote: 'L’enregistrement est désactivé tant que des erreurs obligatoires (FAIL) subsistent.',
      filterAll: 'Tout',
      filterPass: 'Conformes',
      filterWarn: 'Avertissements',
      filterAttention: 'Échec / À vérifier',
      propertyCol: 'Propriété',
      sourceCol: 'Source',
      outputCol: 'Sortie Préparée',
    },
    footer: {
      notice: 'Lottery Pic v{version} · Préparation locale hors ligne · Ne garantit pas l’acceptation officielle',
      officialSpecs: 'Normes DV',
      privacyStatement: 'Confidentialité',
    },
    updater: {
      checking: 'Vérification des mises à jour GitHub…',
      updating: 'Mise à jour depuis GitHub en cours',
      ready: 'Version {version} disponible sur GitHub',
      downloadPortable: 'Télécharger Portable',
      checkNow: 'Vérifier GitHub',
      upToDate: 'À jour (v{version})',
    },
    settings: {
      languageLabel: 'Langue de l’Interface',
      appearanceLabel: 'Thème Visuel',
      appearanceDesc: 'Choisissez le mode clair (par défaut) ou le mode sombre.',
      staticModeLabel: 'Mode Statique (Mouvement Réduit)',
      staticModeDesc: 'Désactive les animations et la réactivité lumineuse au curseur.',
      githubUpdatesLabel: 'Mises à jour automatiques via GitHub',
      githubUpdatesDesc: 'Vérifie et télécharge les nouvelles versions depuis amirfayas/lottery-pic.',
      activeProfile: 'Profil de Validation Actif',
    },
  },
  de: {
    code: 'de',
    label: 'Deutsch',
    dir: 'ltr',
    nav: {
      workspace: 'Arbeitsbereich',
      requirements: 'DV-Anforderungen',
      privacy: 'Datenschutz',
      help: 'Hilfe',
      settings: 'Einstellungen',
      lightMode: 'Hell',
      darkMode: 'Dunkel',
    },
    hero: {
      headline: 'DV-Lotterie Foto-Vorbereitung & Prüfung',
      subheadline:
        'Lokale Computer-Vision-Analyse, authentische 600 × 600 sRGB-Aufbereitung und Prüfung nach offiziellen Vorgaben.',
      dropTitle: 'Porträtfoto hier ablegen',
      dropSubtitle: 'Datei auswählen, per Drag & Drop einfügen oder Strg+V drücken',
      selectFile: 'Foto Auswählen',
      takePhoto: 'Kamera',
      pasteHint: 'JPEG, PNG, WebP · Originaldatei bleibt unverändert',
      supportedFormats: '100% lokale Offline-Verarbeitung · Kein Cloud-Upload',
      card1Title: 'Glatte Weiße / Cremeweiße Wand',
      card1Desc: 'Stehen Sie 1–1,5 m vor einer gleichmäßigen hellen Wand ohne harte Schatten.',
      card2Title: 'Authentische Technische Aufbereitung',
      card2Desc: 'Zuschneiden auf 600 × 600 px sRGB JPEG ≤ 240 KB und EXIF-Bereinigung ohne Retusche.',
      card3Title: 'Offizielle DV-Geometrie',
      card3Desc: 'Prüft Kopfhöhe (50%–69%) und Augenhöhe (56%–69% vom unteren Rand).',
    },
    consent: {
      title: 'Wichtig: Schützen Sie Ihr DV-Lotteriefoto',
      p1: 'Lottery Pic analysiert Ihr Foto und führt zulässige technische Schritte wie Zuschneiden, Skalieren und Formatkonvertierung durch.',
      p2: 'Das US-Außenministerium erlaubt jedoch keine digitale Retusche oder Veränderung, die das Erscheinungsbild der Person verändert.',
      p3: 'Das Verändern von Gesichtszügen, Ersetzen des Hintergrunds, Entfernen von Schatten oder Schönheitsfilter können zur Ablehnung führen.',
      p4: 'Bei ungeeignetem Hintergrund oder schlechter Beleuchtung ist eine neue Aufnahme unter guten Bedingungen die sicherste Lösung.',
      p5: 'Lottery Pic kann eine Annahme durch das US-Außenministerium nicht garantieren.',
      reviewRequirements: 'Vollständige Anforderungen Anzeigen',
      hideRequirements: 'Anforderungen Ausblenden',
      confirm: 'VERSTANDEN — FORTFAHREN',
      cancel: 'ABBRECHEN',
    },
    analyzing: {
      title: 'Lokale Fotoanalyse Läuft',
      subtitle: 'Offline-Computer-Vision und DV-Prüfung auf Ihrem Gerät',
      stages: [
        'Datei lesen & EXIF-Ausrichtung normalisieren',
        'Lokale Erkennungsmodelle laden (offline)',
        'Gesicht, 68 Punkte & Kopfkontur erfassen',
        'Hintergrund, Beleuchtung & Schärfe bewerten',
        '600×600 sRGB-JPEG erstellen & Bytes prüfen',
      ],
    },
    workspace: {
      originalTab: 'Original',
      preparedTab: 'Ergebnis 600×600',
      sideBySideTab: 'Nebeneinander',
      sliderTab: 'Vorher / Nachher',
      guidesToggle: 'DV-Hilfslinien',
      landmarksToggle: 'Gesichtspunkte',
      adjustCrop: 'Ausschnitt Anpassen',
      zoomIn: 'Vergrößern',
      zoomOut: 'Verkleinern',
      resetView: 'Zurücksetzen',
      replacePhoto: 'Neues Foto',
      saveButton: 'SAVE DV PHOTO',
      savingButton: 'SPEICHERN…',
      savedSuccess: 'Gespeichert: LotteryPic_DV_Photo.jpg',
      openFolder: 'Zielordner Öffnen',
      analysisReport: 'Prüfbericht',
      technicalSpecs: 'Technische Daten',
      recommendations: 'Hinweise',
      operationsApplied: 'Durchgeführte Arbeitsschritte',
      originalPreserved: 'Original unverändert erhalten',
      saveBlockedNote: 'Speichern ist deaktiviert, bis alle obligatorischen FAIL-Punkte behoben sind.',
      filterAll: 'Alle',
      filterPass: 'Bestanden',
      filterWarn: 'Warnungen',
      filterAttention: 'Fehler / Prüfen',
      propertyCol: 'Eigenschaft',
      sourceCol: 'Quelle',
      outputCol: 'Ergebnis',
    },
    footer: {
      notice: 'Lottery Pic v{version} · Lokale Offline-Aufbereitung · Keine Annahmegarantie',
      officialSpecs: 'Offizielle DV-Regeln',
      privacyStatement: 'Datenschutz',
    },
    updater: {
      checking: 'Suche nach GitHub-Updates…',
      updating: 'Anwendung wird über GitHub aktualisiert',
      ready: 'Neue Version {version} auf GitHub verfügbar',
      downloadPortable: 'Portable Laden',
      checkNow: 'GitHub Prüfen',
      upToDate: 'Aktuell (v{version})',
    },
    settings: {
      languageLabel: 'Oberflächensprache',
      appearanceLabel: 'Erscheinungsbild',
      appearanceDesc: 'Wählen Sie zwischen hellem Design (Standard) und dunklem Design.',
      staticModeLabel: 'Statischer Modus (Reduzierte Bewegung)',
      staticModeDesc: 'Deaktiviert mausreaktive Lichteffekte und Animationen.',
      githubUpdatesLabel: 'Automatische GitHub-Updates im Hintergrund',
      githubUpdatesDesc: 'Prüft und lädt neue portable Versionen von amirfayas/lottery-pic.',
      activeProfile: 'Aktives Prüfprofil',
    },
  },
};
