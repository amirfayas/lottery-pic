/**
 * Platform Adapter Abstraction
 * Decouples core DV photo analysis and validation logic from Web / Tauri Desktop / Future Mobile APIs.
 */

export type RuntimePlatform = 'web' | 'tauri-windows' | 'tauri-mobile';

export interface SaveResult {
  saved: boolean;
  filePath?: string;
  cancelled?: boolean;
  error?: string;
}

export interface PlatformAdapter {
  readonly platform: RuntimePlatform;
  readonly version: string;
  saveJpegBlob(blob: Blob, suggestedFilename: string): Promise<SaveResult>;
  canRevealFolder(): boolean;
  revealFolder?(filePath: string): Promise<void>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{
        description: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<{
      name: string;
      createWritable: () => Promise<{
        write: (data: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  }
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window !== 'undefined' && window.__TAURI_INTERNALS__) {
    return 'tauri-windows';
  }
  return 'web';
}

export function createPlatformAdapter(): PlatformAdapter {
  const platform = detectRuntimePlatform();

  return {
    platform,
    version: '1.0.0',

    canRevealFolder(): boolean {
      return platform === 'tauri-windows';
    },

    async revealFolder(filePath: string): Promise<void> {
      if (platform === 'tauri-windows' && window.__TAURI_INTERNALS__?.invoke) {
        await window.__TAURI_INTERNALS__.invoke('reveal_in_explorer', { path: filePath });
      }
    },

    async saveJpegBlob(blob: Blob, suggestedFilename: string): Promise<SaveResult> {
      // 1. Tauri Desktop native Save As dialog via Rust command
      if (platform === 'tauri-windows' && window.__TAURI_INTERNALS__?.invoke) {
        try {
          const arrayBuffer = await blob.arrayBuffer();
          const bytes = Array.from(new Uint8Array(arrayBuffer));
          const savedPath = (await window.__TAURI_INTERNALS__.invoke('save_dv_photo', {
            filename: suggestedFilename,
            bytes,
          })) as string | null;

          if (!savedPath) {
            return { saved: false, cancelled: true };
          }
          return { saved: true, filePath: savedPath };
        } catch (err) {
          return {
            saved: false,
            error: err instanceof Error ? err.message : 'Failed to save file via desktop host.',
          };
        }
      }

      // 2. Modern Browser File System Access API (Save As dialog in Chromium/Edge/Windows)
      if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: suggestedFilename,
            types: [
              {
                description: 'DV Lottery JPEG Photograph',
                accept: { 'image/jpeg': ['.jpg', '.jpeg'] },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          return { saved: true, filePath: handle.name || suggestedFilename };
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return { saved: false, cancelled: true };
          }
          // Fall through to anchor download if File System Access is blocked inside iframe
        }
      }

      // 3. Universal browser download fallback (iframe-safe)
      try {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = suggestedFilename;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        setTimeout(() => {
          document.body.removeChild(anchor);
          URL.revokeObjectURL(url);
        }, 1000);
        return { saved: true, filePath: suggestedFilename };
      } catch (err) {
        return {
          saved: false,
          error: err instanceof Error ? err.message : 'Unable to save JPEG file.',
        };
      }
    },
  };
}
