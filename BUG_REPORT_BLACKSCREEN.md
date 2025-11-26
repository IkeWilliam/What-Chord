# Bug Report: Black Screen on High-Performance Windows Hardware

## 1. Issue Summary
**Title**: Application renders black screen or crashes during audio analysis on AMD Ryzen/Radeon systems.
**Severity**: Critical (Blocker)
**Affected Version**: 1.0.0
**Date**: 2025-11-23

## 2. Environment
- **OS**: Windows 10/11 (x64)
- **Hardware**: High-performance AMD CPUs (e.g., Ryzen 9600X) and GPUs.
- **Electron Version**: ^28.2.0
- **Chromium Version**: (Bundled with Electron 28)

## 3. Symptoms
- Upon loading an audio file, the application interface turns completely black.
- The "Analyzing..." overlay may or may not appear before the black screen.
- The application may become unresponsive or crash silently.
- Windows Event Viewer may show errors related to `d3dcompiler_47.dll` or GPU process termination.

## 4. Root Cause Analysis
The issue is identified as a resource conflict and rendering crash caused by two factors:
1.  **GPU Compositing Failure**: Electron/Chromium's hardware acceleration conflicts with specific AMD drivers/hardware configurations, leading to a GPU process crash that takes down the renderer.
2.  **Audio/Main Thread Blocking**: High-intensity `decodeAudioData` operations on the main thread's `AudioContext` cause resource contention with the audio driver, exacerbating the instability.
3.  **Memory Spikes**: Large audio files (WAV/MP3) decoded into PCM data cause massive instantaneous memory usage, triggering GC pauses or crashes.

## 5. Applied Fixes & Mitigations

### A. Electron Main Process (`electron/main.js`)
Aggressive GPU disabling flags have been added to force software rendering and prevent GPU process crashes.

```javascript
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-gpu-rasterization');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('--no-sandbox');
app.disableHardwareAcceleration();
```

### B. Audio Analysis Logic (`src/utils/audioAnalysis.ts`)
1.  **OfflineAudioContext**: Switched from main thread `AudioContext` to `OfflineAudioContext` for decoding. This decouples the heavy decoding task from the hardware audio driver and avoids "Concurrent AudioContext" limits.
2.  **Memory Management**: Implemented immediate nullification of `ArrayBuffer` after decoding (`arrayBuffer = null`) to release memory pressure.
3.  **Transferable Objects**: Used `Transferable` objects when posting data to the Web Worker to avoid memory copying.

### C. UI Scheduling (`src/App.tsx`)
Wrapped the analysis call in `setTimeout` to allow the React render cycle to complete (showing the "Analyzing..." mask) before the heavy lifting begins, preventing the perception of a UI freeze.

## 6. Reproduction Steps
1.  Launch the application on a Windows machine with AMD Ryzen 9000 series or similar high-end hardware.
2.  Drag and drop a large audio file (e.g., >50MB WAV) into the drop zone.
3.  **Expected Result**: The "Analyzing..." overlay appears, progress bar updates, and results are displayed.
4.  **Actual Result (Before Fix)**: The window turns black immediately or shortly after dropping the file.

## 7. Verification
To verify the fix:
1.  Run `npm run electron:build` or execute `build_windows.bat`.
2.  Install/Run the generated executable from `release/win-unpacked/`.
3.  Repeat the reproduction steps.

## 8. Attachments
- See `DEBUG_REPORT.md` for full source code of the fixed files.
