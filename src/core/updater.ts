/**
 * GitHub Automatic Background Updater
 * Repository: https://github.com/amirfayas/lottery-pic
 *
 * Checks GitHub Releases API quietly in the background without blocking offline usage.
 * In Tauri desktop mode, delegates streaming download to native Rust backend (`check_and_download_update`).
 * In browser mode, fetches release metadata and streams the portable asset with real byte progress.
 */

export const GITHUB_REPO_OWNER = 'amirfayas';
export const GITHUB_REPO_NAME = 'lottery-pic';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases/latest`;
export const GITHUB_API_LATEST = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const APP_VERSION = '1.0.0';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'up-to-date'
  | 'offline-or-unavailable';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  progressPercent: number;
  downloadUrl: string | null;
  assetName: string | null;
  downloadedBlobUrl: string | null;
  savedLocalPath: string | null;
}

interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

export function compareSemver(remoteTag: string, currentVersion: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const r = clean(remoteTag);
  const c = clean(currentVersion);
  const len = Math.max(r.length, c.length, 3);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv > cv) return 1;
    if (rv < cv) return -1;
  }
  return 0;
}

function selectPortableAsset(assets: GitHubReleaseAsset[]): GitHubReleaseAsset | null {
  if (!assets || assets.length === 0) return null;
  // Prefer portable Windows zip, then standalone exe, then any zip
  return (
    assets.find((a) => /portable.*\.zip$/i.test(a.name)) ??
    assets.find((a) => /\.zip$/i.test(a.name)) ??
    assets.find((a) => /\.exe$/i.test(a.name)) ??
    assets[0]
  );
}

export async function checkAndDownloadGitHubUpdate(
  onProgress: (state: UpdateState) => void,
  signal?: AbortSignal
): Promise<UpdateState> {
  const baseState: UpdateState = {
    status: 'checking',
    currentVersion: APP_VERSION,
    latestVersion: null,
    progressPercent: 0,
    downloadUrl: null,
    assetName: null,
    downloadedBlobUrl: null,
    savedLocalPath: null,
  };
  onProgress(baseState);

  // Tauri desktop native background downloader if available
  if (typeof window !== 'undefined' && window.__TAURI_INTERNALS__?.invoke) {
    try {
      const result = (await window.__TAURI_INTERNALS__.invoke('check_github_release', {
        owner: GITHUB_REPO_OWNER,
        repo: GITHUB_REPO_NAME,
        currentVersion: APP_VERSION,
      })) as {
        hasUpdate: boolean;
        latestVersion?: string;
        downloadUrl?: string;
        assetName?: string;
      };

      if (!result?.hasUpdate || !result.downloadUrl) {
        const upToDate: UpdateState = {
          ...baseState,
          status: 'up-to-date',
          latestVersion: result?.latestVersion ?? APP_VERSION,
        };
        onProgress(upToDate);
        return upToDate;
      }

      onProgress({
        ...baseState,
        status: 'downloading',
        latestVersion: result.latestVersion ?? null,
        downloadUrl: result.downloadUrl,
        assetName: result.assetName ?? null,
        progressPercent: 5,
      });

      const savedPath = (await window.__TAURI_INTERNALS__.invoke('download_github_update', {
        url: result.downloadUrl,
        filename: result.assetName ?? 'LotteryPic-win64-portable.zip',
      })) as string;

      const readyState: UpdateState = {
        ...baseState,
        status: 'ready',
        latestVersion: result.latestVersion ?? null,
        downloadUrl: result.downloadUrl,
        assetName: result.assetName ?? null,
        progressPercent: 100,
        savedLocalPath: savedPath,
      };
      onProgress(readyState);
      return readyState;
    } catch {
      // Fall through silently if offline or unreachable
    }
  }

  // Standard Web / WebView check against GitHub Releases API
  try {
    const res = await fetch(GITHUB_API_LATEST, {
      headers: { Accept: 'application/vnd.github+json' },
      signal,
    });

    if (!res.ok) {
      const unavailable: UpdateState = {
        ...baseState,
        status: 'offline-or-unavailable',
      };
      onProgress(unavailable);
      return unavailable;
    }

    const release = (await res.json()) as GitHubReleaseResponse;
    const remoteTag = release.tag_name ?? '';
    const cmp = remoteTag ? compareSemver(remoteTag, APP_VERSION) : 0;

    if (cmp <= 0) {
      const upToDate: UpdateState = {
        ...baseState,
        status: 'up-to-date',
        latestVersion: remoteTag || APP_VERSION,
      };
      onProgress(upToDate);
      return upToDate;
    }

    const asset = selectPortableAsset(release.assets ?? []);
    const downloadUrl = asset?.browser_download_url ?? release.html_url ?? GITHUB_RELEASES_URL;
    const assetName = asset?.name ?? `LotteryPic-${remoteTag}-win64-portable.zip`;

    const downloadingState: UpdateState = {
      ...baseState,
      status: 'downloading',
      latestVersion: remoteTag,
      downloadUrl,
      assetName,
      progressPercent: 0,
    };
    onProgress(downloadingState);

    // Attempt background stream download if CORS permits on release asset, else keep release link ready
    let blobUrl: string | null = null;
    if (asset?.browser_download_url) {
      try {
        const assetRes = await fetch(asset.browser_download_url, { signal });
        if (assetRes.ok && assetRes.body) {
          const totalBytes = Number(assetRes.headers.get('content-length')) || asset.size || 0;
          const reader = assetRes.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              const pct = totalBytes > 0 ? Math.min(99, Math.round((received / totalBytes) * 100)) : 50;
              onProgress({
                ...downloadingState,
                progressPercent: pct,
              });
            }
          }

          const merged = new Blob(chunks as BlobPart[], { type: 'application/zip' });
          blobUrl = URL.createObjectURL(merged);
        }
      } catch {
        // GitHub asset CDN redirects may block browser XHR/CORS; release link remains ready for 1-click download
      }
    }

    const readyState: UpdateState = {
      ...downloadingState,
      status: 'ready',
      progressPercent: 100,
      downloadedBlobUrl: blobUrl,
    };
    onProgress(readyState);
    return readyState;
  } catch {
    const offlineState: UpdateState = {
      ...baseState,
      status: 'offline-or-unavailable',
    };
    onProgress(offlineState);
    return offlineState;
  }
}
