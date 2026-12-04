# Building Lottery Pic for Portable Windows x64 & Future Mobile Targets

## Architecture Overview

All core DV Lottery photo specifications, binary header/EXIF parsers, pixel-level computer-vision metrics, local TensorFlow.js neural landmark inference, authenticity-preserving cropping/resampling, and validation rules reside in `src/core/` and are 100% independent of any desktop or browser UI shell.

Platform file I/O is isolated in `src/core/platformAdapter.ts`:
- **Web / Portable WebView**: Uses File System Access API (`showSaveFilePicker`) with automatic Blob download fallback.
- **Windows Desktop (Tauri 2)**: Calls native Rust commands (`save_dv_photo` via `rfd` Save As dialog, and `reveal_in_explorer`).
- **Future Android / iOS (Tauri 2 Mobile or Capacitor)**: Can plug directly into `PlatformAdapter` without modifying `src/core/` or validation UI components.

---

## Mobile Architecture Evaluation (Android & iOS)

1. **Tauri 2 Mobile (`tauri android build` / `tauri ios build`)**:
   - **Strengths**: Shares the exact same React/TypeScript codebase and Rust backend; native file picker and camera permissions work cleanly.
   - **Considerations**: On Android WebView, TensorFlow.js WebGL backend runs smoothly on mid-range/flagship GPUs; older devices fall back to WASM/CPU.
2. **Alternative (Capacitor 6)**:
   - Lighter native bridge if Rust image processing is not required, with mature `@capacitor/camera` and `@capacitor/filesystem` plugins.
   - Because `src/core/` has zero desktop-only imports, either Tauri 2 Mobile or Capacitor can wrap `dist/` with a small adapter in `src/core/platformAdapter.ts`.

---

## Portable Windows x64 Build Instructions

### Prerequisites (Windows 10 / Windows 11 64-bit)
- Node.js 20+ and npm
- Rust toolchain (`rustup` with `x86_64-pc-windows-msvc` target)
- Microsoft Edge WebView2 Runtime (pre-installed on Windows 11 and modern Windows 10)

### 1. Build the Web Bundle
```bash
npm install
npm run build
```
This outputs the static, fully offline frontend plus bundled local neural model weights (`dist/models/`) into `dist/`.

### 2. Compile Standalone Portable Executable (`lottery-pic.exe`)
```bash
npx @tauri-apps/cli build --no-bundle
```
The standalone executable is produced at:
`src-tauri/target/release/lottery-pic.exe`

### 3. Package Portable ZIP (Zero Installer, No Admin Privileges)
Create a clean folder `LotteryPic-Portable-win64/` containing:
- `lottery-pic.exe`
- `README.txt` (usage & offline verification notes)

Compress `LotteryPic-Portable-win64/` into `LotteryPic-v1.0.0-win64-portable.zip`. Users simply extract and double-click `lottery-pic.exe` with no installer and no administrator privileges.

---

## Automated GitHub Releases (`amirfayas/lottery-pic`)

A GitHub Actions workflow is included at `.github/workflows/release-windows-portable.yml`.

1. Push your updated code to `https://github.com/amirfayas/lottery-pic`.
2. Push a version tag (e.g. `git tag v1.0.1 && git push origin v1.0.1`) **or** trigger **Actions → Build & Release Windows x64 Portable → Run workflow** on GitHub.
3. GitHub Actions automatically compiles the Windows x64 executable with the embedded logo icon, packages `LotteryPic-vX.Y.Z-win64-portable.zip` and `LotteryPic-vX.Y.Z-win64.exe`, and publishes them to **GitHub Releases** so you can download them directly and existing apps auto-update in the background.

