/**
 * Real binary header, EXIF orientation, ICC profile, and metadata parser
 * for JPEG, PNG, and WebP images. Operates purely on Uint8Array bytes offline.
 */

export type SupportedFormat = 'JPEG' | 'PNG' | 'WebP' | 'UNKNOWN';

export interface ParsedImageMetadata {
  format: SupportedFormat;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  aspectRatio: number;
  bitsPerPixel: number | null;
  colorChannels: number | null;
  hasAlphaChannel: boolean;
  colorSpace: string; // e.g., 'sRGB', 'Display P3', 'Adobe RGB', 'Untagged / Assumed sRGB'
  iccProfileName: string | null;
  exifOrientation: number; // 1 = normal, 2..8 = rotated/flipped
  hasExifMetadata: boolean;
  hasXmpOrIptcMetadata: boolean;
  metadataTagsFound: string[];
  isValidContainer: boolean;
  parseError?: string;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] +
    (bytes[offset + 1] << 8) +
    (bytes[offset + 2] << 16) +
    ((bytes[offset + 3] << 24) >>> 0)
  );
}

function decodeAscii(bytes: Uint8Array, start: number, length: number): string {
  const end = Math.min(bytes.length, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    const code = bytes[i];
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function detectIccProfileName(chunkText: string): string {
  const lower = chunkText.toLowerCase();
  if (lower.includes('display p3') || lower.includes('p3')) return 'Display P3';
  if (lower.includes('adobe rgb')) return 'Adobe RGB (1998)';
  if (lower.includes('prophoto')) return 'ProPhoto RGB';
  if (lower.includes('srgb') || lower.includes('iec61966')) return 'sRGB IEC61966-2.1';
  if (lower.includes('cmyk')) return 'CMYK Profile';
  return 'Embedded ICC Profile';
}

function parseExifOrientation(bytes: Uint8Array, tiffStart: number, segmentEnd: number): number {
  if (tiffStart + 8 > segmentEnd) return 1;
  const endian = decodeAscii(bytes, tiffStart, 2);
  const isLE = endian === 'II';
  const isBE = endian === 'MM';
  if (!isLE && !isBE) return 1;

  const read16 = isLE ? readUint16LE : readUint16BE;
  const read32 = isLE ? readUint32LE : readUint32BE;

  const magic = read16(bytes, tiffStart + 2);
  if (magic !== 42) return 1;

  const ifd0Offset = read32(bytes, tiffStart + 4);
  const ifd0Start = tiffStart + ifd0Offset;
  if (ifd0Start + 2 > segmentEnd) return 1;

  const entryCount = read16(bytes, ifd0Start);
  for (let i = 0; i < entryCount; i++) {
    const entryOffset = ifd0Start + 2 + i * 12;
    if (entryOffset + 12 > segmentEnd) break;
    const tagId = read16(bytes, entryOffset);
    if (tagId === 0x0112) {
      const orientation = read16(bytes, entryOffset + 8);
      if (orientation >= 1 && orientation <= 8) {
        return orientation;
      }
    }
  }
  return 1;
}

function parseJpeg(bytes: Uint8Array, mimeType: string): ParsedImageMetadata {
  const tags: string[] = [];
  let width = 0;
  let height = 0;
  let bitsPerSample = 8;
  let numComponents = 3;
  let exifOrientation = 1;
  let hasExif = false;
  let hasXmp = false;
  let iccProfileName: string | null = null;
  let colorSpace = 'sRGB (Standard JPEG)';
  let foundSof = false;

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }

    // Skip padding FF bytes
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset++;
    }
    if (offset >= bytes.length) break;

    const marker = bytes[offset];
    offset++;

    // EOI or SOS (image scan starts)
    if (marker === 0xd9 || marker === 0xda) {
      break;
    }
    // Standalone RST or TEM markers
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (offset + 2 > bytes.length) break;
    const length = readUint16BE(bytes, offset);
    if (length < 2 || offset + length > bytes.length) break;

    const segmentStart = offset + 2;
    const segmentEnd = offset + length;

    // APP0 JFIF
    if (marker === 0xe0) {
      const id = decodeAscii(bytes, segmentStart, 4);
      if (id === 'JFIF') tags.push('JFIF');
    }

    // APP1 EXIF or XMP
    if (marker === 0xe1) {
      const header = decodeAscii(bytes, segmentStart, 6);
      if (header.startsWith('Exif')) {
        hasExif = true;
        tags.push('EXIF');
        exifOrientation = parseExifOrientation(bytes, segmentStart + 6, segmentEnd);
        if (exifOrientation !== 1) {
          tags.push(`Orientation=${exifOrientation}`);
        }
      } else {
        const xmpHeader = decodeAscii(bytes, segmentStart, 28);
        if (xmpHeader.includes('http://ns.adobe.com/xap')) {
          hasXmp = true;
          tags.push('XMP');
        }
      }
    }

    // APP2 ICC_PROFILE
    if (marker === 0xe2) {
      const id = decodeAscii(bytes, segmentStart, 11);
      if (id === 'ICC_PROFILE') {
        const rawText = decodeAscii(bytes, segmentStart + 14, Math.min(512, segmentEnd - (segmentStart + 14)));
        iccProfileName = detectIccProfileName(rawText);
        colorSpace = iccProfileName.includes('sRGB') ? 'sRGB' : iccProfileName;
        tags.push(`ICC:${colorSpace}`);
      }
    }

    // APP13 IPTC / Photoshop
    if (marker === 0xed) {
      hasXmp = true;
      tags.push('IPTC');
    }

    // SOF0, SOF1, SOF2 (Baseline, Extended, Progressive DCT)
    if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)) {
      if (segmentStart + 6 <= segmentEnd) {
        bitsPerSample = bytes[segmentStart];
        height = readUint16BE(bytes, segmentStart + 1);
        width = readUint16BE(bytes, segmentStart + 3);
        numComponents = bytes[segmentStart + 5];
        foundSof = true;
      }
    }

    offset = segmentEnd;
  }

  const bitsPerPixel = foundSof ? bitsPerSample * numComponents : null;
  if (numComponents === 1) {
    colorSpace = 'Grayscale';
  } else if (numComponents === 4) {
    colorSpace = 'CMYK / YCCK';
  }

  // Note: physical display dimensions swap if orientation is 5, 6, 7, or 8
  const rotated = exifOrientation >= 5 && exifOrientation <= 8;
  const displayWidth = rotated ? height : width;
  const displayHeight = rotated ? width : height;

  return {
    format: 'JPEG',
    mimeType: mimeType || 'image/jpeg',
    fileSizeBytes: bytes.length,
    width: displayWidth,
    height: displayHeight,
    aspectRatio: displayHeight > 0 ? displayWidth / displayHeight : 0,
    bitsPerPixel,
    colorChannels: foundSof ? numComponents : null,
    hasAlphaChannel: false,
    colorSpace,
    iccProfileName,
    exifOrientation,
    hasExifMetadata: hasExif,
    hasXmpOrIptcMetadata: hasXmp,
    metadataTagsFound: tags,
    isValidContainer: foundSof && width > 0 && height > 0,
    parseError: foundSof ? undefined : 'JPEG frame header (SOF) not found or file is truncated.',
  };
}

function parsePng(bytes: Uint8Array, mimeType: string): ParsedImageMetadata {
  const tags: string[] = [];
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 2;
  let colorSpace = 'sRGB (Untagged PNG)';
  let iccProfileName: string | null = null;
  let hasExif = false;
  let hasXmp = false;
  let foundIhdr = false;

  let offset = 8; // skip 8-byte PNG signature
  while (offset + 12 <= bytes.length) {
    const chunkLen = readUint32BE(bytes, offset);
    const chunkType = decodeAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const nextOffset = dataStart + chunkLen + 4;
    if (nextOffset > bytes.length) break;

    if (chunkType === 'IHDR' && chunkLen >= 13) {
      width = readUint32BE(bytes, dataStart);
      height = readUint32BE(bytes, dataStart + 4);
      bitDepth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
      foundIhdr = true;
    } else if (chunkType === 'sRGB') {
      colorSpace = 'sRGB';
      tags.push('sRGB chunk');
    } else if (chunkType === 'iCCP') {
      const profileRaw = decodeAscii(bytes, dataStart, Math.min(64, chunkLen));
      iccProfileName = detectIccProfileName(profileRaw);
      colorSpace = iccProfileName;
      tags.push(`iCCP:${iccProfileName}`);
    } else if (chunkType === 'eXIf') {
      hasExif = true;
      tags.push('eXIf');
    } else if (chunkType === 'tEXt' || chunkType === 'iTXt') {
      hasXmp = true;
      if (!tags.includes('Text Metadata')) tags.push('Text Metadata');
    } else if (chunkType === 'IEND') {
      break;
    }

    offset = nextOffset;
  }

  let channels = 3;
  let hasAlpha = false;
  if (colorType === 0) channels = 1; // Grayscale
  if (colorType === 2) channels = 3; // Truecolor RGB
  if (colorType === 3) channels = 3; // Indexed palette
  if (colorType === 4) { channels = 2; hasAlpha = true; } // Grayscale + Alpha
  if (colorType === 6) { channels = 4; hasAlpha = true; } // RGBA

  const bitsPerPixel = colorType === 3 ? bitDepth : bitDepth * channels;

  return {
    format: 'PNG',
    mimeType: mimeType || 'image/png',
    fileSizeBytes: bytes.length,
    width,
    height,
    aspectRatio: height > 0 ? width / height : 0,
    bitsPerPixel,
    colorChannels: channels,
    hasAlphaChannel: hasAlpha,
    colorSpace: colorType === 0 || colorType === 4 ? 'Grayscale' : colorSpace,
    iccProfileName,
    exifOrientation: 1,
    hasExifMetadata: hasExif,
    hasXmpOrIptcMetadata: hasXmp,
    metadataTagsFound: tags,
    isValidContainer: foundIhdr && width > 0 && height > 0,
    parseError: foundIhdr ? undefined : 'PNG IHDR chunk missing or corrupted.',
  };
}

function parseWebp(bytes: Uint8Array, mimeType: string): ParsedImageMetadata {
  const tags: string[] = [];
  let width = 0;
  let height = 0;
  let hasAlpha = false;
  let hasExif = false;
  let hasXmp = false;
  let iccProfileName: string | null = null;
  let colorSpace = 'sRGB (WebP)';

  let offset = 12; // Skip RIFF <size> WEBP
  while (offset + 8 <= bytes.length) {
    const fourCC = decodeAscii(bytes, offset, 4);
    const chunkSize = readUint32LE(bytes, offset + 4);
    const dataStart = offset + 8;
    const paddedSize = chunkSize + (chunkSize % 2);

    if (fourCC === 'VP8X' && chunkSize >= 10 && dataStart + 10 <= bytes.length) {
      const flags = bytes[dataStart];
      hasAlpha = (flags & 0x10) !== 0;
      if ((flags & 0x20) !== 0) tags.push('ICC');
      if ((flags & 0x08) !== 0) { hasExif = true; tags.push('EXIF'); }
      if ((flags & 0x04) !== 0) { hasXmp = true; tags.push('XMP'); }
      width = 1 + (bytes[dataStart + 4] | (bytes[dataStart + 5] << 8) | (bytes[dataStart + 6] << 16));
      height = 1 + (bytes[dataStart + 7] | (bytes[dataStart + 8] << 8) | (bytes[dataStart + 9] << 16));
    } else if (fourCC === 'VP8 ' && chunkSize >= 10 && dataStart + 10 <= bytes.length && width === 0) {
      // Lossy VP8 bitstream frame header
      if (bytes[dataStart + 3] === 0x9d && bytes[dataStart + 4] === 0x01 && bytes[dataStart + 5] === 0x2a) {
        width = readUint16LE(bytes, dataStart + 6) & 0x3fff;
        height = readUint16LE(bytes, dataStart + 8) & 0x3fff;
      }
    } else if (fourCC === 'VP8L' && chunkSize >= 5 && dataStart + 5 <= bytes.length && width === 0) {
      const b0 = bytes[dataStart + 1];
      const b1 = bytes[dataStart + 2];
      const b2 = bytes[dataStart + 3];
      const b3 = bytes[dataStart + 4];
      width = 1 + (b0 | ((b1 & 0x3f) << 8));
      height = 1 + (((b1 >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10)));
      hasAlpha = (b3 & 0x10) !== 0;
    } else if (fourCC === 'ICCP') {
      const rawText = decodeAscii(bytes, dataStart, Math.min(256, chunkSize));
      iccProfileName = detectIccProfileName(rawText);
      colorSpace = iccProfileName;
    } else if (fourCC === 'EXIF') {
      hasExif = true;
    }

    offset = dataStart + paddedSize;
  }

  return {
    format: 'WebP',
    mimeType: mimeType || 'image/webp',
    fileSizeBytes: bytes.length,
    width,
    height,
    aspectRatio: height > 0 ? width / height : 0,
    bitsPerPixel: hasAlpha ? 32 : 24,
    colorChannels: hasAlpha ? 4 : 3,
    hasAlphaChannel: hasAlpha,
    colorSpace,
    iccProfileName,
    exifOrientation: 1,
    hasExifMetadata: hasExif,
    hasXmpOrIptcMetadata: hasXmp,
    metadataTagsFound: tags,
    isValidContainer: width > 0 && height > 0,
    parseError: width > 0 && height > 0 ? undefined : 'WebP dimensions could not be decoded.',
  };
}

export function parseImageBytes(bytes: Uint8Array, mimeType = ''): ParsedImageMetadata {
  if (bytes.length < 12) {
    return {
      format: 'UNKNOWN',
      mimeType,
      fileSizeBytes: bytes.length,
      width: 0,
      height: 0,
      aspectRatio: 0,
      bitsPerPixel: null,
      colorChannels: null,
      hasAlphaChannel: false,
      colorSpace: 'Unknown',
      iccProfileName: null,
      exifOrientation: 1,
      hasExifMetadata: false,
      hasXmpOrIptcMetadata: false,
      metadataTagsFound: [],
      isValidContainer: false,
      parseError: 'File is too small or empty to be a valid image.',
    };
  }

  // JPEG signature: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return parseJpeg(bytes, mimeType);
  }

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return parsePng(bytes, mimeType);
  }

  // WebP signature: RIFF .... WEBP
  if (
    decodeAscii(bytes, 0, 4) === 'RIFF' &&
    decodeAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return parseWebp(bytes, mimeType);
  }

  return {
    format: 'UNKNOWN',
    mimeType,
    fileSizeBytes: bytes.length,
    width: 0,
    height: 0,
    aspectRatio: 0,
    bitsPerPixel: null,
    colorChannels: null,
    hasAlphaChannel: false,
    colorSpace: 'Unknown',
    iccProfileName: null,
    exifOrientation: 1,
    hasExifMetadata: false,
    hasXmpOrIptcMetadata: false,
    metadataTagsFound: [],
    isValidContainer: false,
    parseError: 'Unsupported file signature. Only JPEG, PNG, and WebP images are supported.',
  };
}
