export type SupportedLanguage = 'en' | 'es' | 'fr' | 'de';

export interface LanguagePack {
  code: SupportedLanguage;
  label: string;
  nav: {
    workspace: string;
    requirements: string;
    privacy: string;
    help: string;
    settings: string;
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
  workspace: {
    originalTab: string;
    preparedTab: string;
    sideBySideTab: string;
    sliderTab: string;
    guidesToggle: string;
    landmarksToggle: string;
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    replacePhoto: string;
    saveButton: string;
    savedSuccess: string;
    analysisReport: string;
    technicalSpecs: string;
    recommendations: string;
    operationsApplied: string;
  };
}

export const LANGUAGES: Record<SupportedLanguage, LanguagePack> = {
  en: {
    code: 'en',
    label: 'English',
    nav: {
      workspace: 'Workspace',
      requirements: 'DV Requirements',
      privacy: 'Privacy',
      help: 'Help',
      settings: 'Settings',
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
    workspace: {
      originalTab: 'Original',
      preparedTab: 'Prepared 600×600',
      sideBySideTab: 'Side-by-Side',
      sliderTab: 'Before / After Slider',
      guidesToggle: 'DV Guides',
      landmarksToggle: 'Landmarks',
      zoomIn: 'Zoom In',
      zoomOut: 'Zoom Out',
      resetView: 'Reset View',
      replacePhoto: 'New Photo',
      saveButton: 'SAVE DV PHOTO',
      savedSuccess: 'Saved LotteryPic_DV_Photo.jpg',
      analysisReport: 'Validation Report',
      technicalSpecs: 'Technical Properties',
      recommendations: 'Guidance & Next Steps',
      operationsApplied: 'Permitted Operations Performed',
    },
  },
  es: {
    code: 'es',
    label: 'Español',
    nav: {
      workspace: 'Espacio de trabajo',
      requirements: 'Requisitos DV',
      privacy: 'Privacidad',
      help: 'Ayuda',
      settings: 'Ajustes',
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
    workspace: {
      originalTab: 'Original',
      preparedTab: 'Preparada 600×600',
      sideBySideTab: 'Lado a Lado',
      sliderTab: 'Deslizador Antes / Después',
      guidesToggle: 'Guías DV',
      landmarksToggle: 'Puntos Faciales',
      zoomIn: 'Acercar',
      zoomOut: 'Alejar',
      resetView: 'Restablecer',
      replacePhoto: 'Nueva Foto',
      saveButton: 'SAVE DV PHOTO',
      savedSuccess: 'Guardado LotteryPic_DV_Photo.jpg',
      analysisReport: 'Informe de Validación',
      technicalSpecs: 'Propiedades Técnicas',
      recommendations: 'Recomendaciones',
      operationsApplied: 'Operaciones Permitidas Realizadas',
    },
  },
  fr: {
    code: 'fr',
    label: 'Français',
    nav: {
      workspace: 'Atelier',
      requirements: 'Exigences DV',
      privacy: 'Confidentialité',
      help: 'Aide',
      settings: 'Paramètres',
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
    workspace: {
      originalTab: 'Originale',
      preparedTab: 'Préparée 600×600',
      sideBySideTab: 'Côte à Côte',
      sliderTab: 'Curseur Avant / Après',
      guidesToggle: 'Repères DV',
      landmarksToggle: 'Points Clés',
      zoomIn: 'Zoom +',
      zoomOut: 'Zoom -',
      resetView: 'Réinitialiser',
      replacePhoto: 'Nouvelle Photo',
      saveButton: 'SAVE DV PHOTO',
      savedSuccess: 'Enregistré LotteryPic_DV_Photo.jpg',
      analysisReport: 'Rapport de Validation',
      technicalSpecs: 'Propriétés Techniques',
      recommendations: 'Conseils',
      operationsApplied: 'Opérations Techniques Effectuées',
    },
  },
  de: {
    code: 'de',
    label: 'Deutsch',
    nav: {
      workspace: 'Arbeitsbereich',
      requirements: 'DV-Anforderungen',
      privacy: 'Datenschutz',
      help: 'Hilfe',
      settings: 'Einstellungen',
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
    workspace: {
      originalTab: 'Original',
      preparedTab: 'Ergebnis 600×600',
      sideBySideTab: 'Nebeneinander',
      sliderTab: 'Vorher / Nachher',
      guidesToggle: 'DV-Hilfslinien',
      landmarksToggle: 'Gesichtspunkte',
      zoomIn: 'Vergrößern',
      zoomOut: 'Verkleinern',
      resetView: 'Zurücksetzen',
      replacePhoto: 'Neues Foto',
      saveButton: 'SAVE DV PHOTO',
      savedSuccess: 'Gespeichert: LotteryPic_DV_Photo.jpg',
      analysisReport: 'Prüfbericht',
      technicalSpecs: 'Technische Daten',
      recommendations: 'Hinweise',
      operationsApplied: 'Durchgeführte Arbeitsschritte',
    },
  },
};
