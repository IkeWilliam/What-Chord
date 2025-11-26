# YOUWARE.md

This project is **What Chord**, a professional chord analyzer and MIDI exporter web application.

## Project Overview

- **Purpose**: Analyze audio files (MP3, WAV, FLAC) to detect chords, BPM, Key, and export them as MIDI files.
- **Target Platform**: Web (Preview) & Windows (via Electron).
- **Tech Stack**: React, TypeScript, Vite, Tailwind CSS.
- **Audio Engine**: Web Audio API (Native) + WASM Decoders (FLAC/MP3) with Native Fallback + Custom Chroma Analysis.
- **MIDI Engine**: `@tonejs/midi`.

## Architecture

### Core Components
- **`src/App.tsx`**: Main application controller. Manages state (file, chords, playback), initializes `AudioContext`, and orchestrates the UI.
- **`src/components/DropZone.tsx`**: Handles file drag-and-drop interactions.
- **`src/components/CoverArt.tsx`**: Extracts and displays embedded album art.
- **`src/components/ChordDisplay.tsx`**: Visualizes detected chords and audio waveform on a timeline.
- **`src/components/PianoDisplay.tsx`**: Visualizes the notes of the current chord on a piano keyboard.
- **`src/components/MetadataEditor.tsx`**: Editor for ID3 tags (Title, Artist, Album, etc.).
- **`src/components/LoudnessMeter.tsx`**: Visualizes real-time L/R channel loudness.
- **`src/components/AboutPanel.tsx`**: Displays author info and "Buy me a coffee".
- **`src/workers/analysis.worker.ts`**: Handles heavy audio analysis (FFT, Chroma, Chord Detection, LUFS, BPM) in a background thread.
- **`src/utils/audioAnalysis.ts`**: **Smart Scheduling Center** for audio decoding.

### Data Flow
1. User drops file -> `App.tsx` receives `File`.
2. `analyzeAudio` executes Smart Decoding Strategy.
3. `analyzeAudio` spawns worker.
4. Worker computes LUFS, BPM, Key, Chords, and Waveform.
5. Results are sent back to `App.tsx` and distributed to components.

## Backend Architecture (Supabase)

We use a 4-project strategy for Supabase allocation:

1.  **Project A: YouWare-Dev** (Development)
2.  **Project B: YouWare-Prod** (Production)
3.  **Project C & D**: Reserved.

## Development Commands

- **Start Web Dev Server**: `npm run dev`
- **Start Electron Dev**: `npm run electron:dev`
- **Build Web Only**: `npm run build`
- **Build Windows App**: `npm run electron:build` (Requires Wine on Linux)
- **Lint**: `npx eslint src`

## Packaging

- **Web Version**: Run `npm run build` then zip the `dist/` folder.
- **Windows Version**: Run `build_windows.bat` on a Windows machine.
- **Linux Version**: Run `npx electron-builder --linux AppImage` (Requires system libraries).

## Recent Changes (v1.1.0)
- **Theme Renaming**: Replaced copyrighted theme names (`rekordbox` -> `midnight`, `ableton` -> `studio`) with professional alternatives to avoid trademark issues.
- **Loudness Meter**: Updated to "Youlean Loudness Meter 2" style with history graph and integrated/momentary readouts.
- **Dual-Mode Analysis**: Implemented 'Smart' (clean) and 'Detailed' (raw) chord analysis modes.
- **MIDI Export**: Improved timing accuracy with BeatGrid alignment.
- **Cover Art**: Added ability to replace cover art.
- **Version Bump**: Updated to 1.1.0.

## Previous Changes (v2.0 - Legacy Context)
- **Architecture**: **Pure WASM Strategy**.
  - **Decoding**: Switched to `audio-decode` (WASM) running entirely in Worker. Removed `AudioContext`, `OfflineAudioContext`, and `FFmpeg` fallback.
  - **Analysis**: Reverted to optimized Custom JS algorithms for BPM/Key/Chords to ensure stability and zero external dependencies.
  - **Stability**: Bypassed all Electron/Hardware audio interfaces to prevent driver crashes.
- **Fix**: Removed GPU Toggle button from UI.
- **UI**: Removed User Comments from About Panel.
- **Build**: Added `ffmpeg-static` for system-level decoding. Configured `asarUnpack` in `package.json` to include the binary.
- **Fix**: Forced GPU disabled in Electron (`electron/main.js`) to prevent black screen crashes.
- **Fix**: Switched to `OfflineAudioContext` in `src/utils/audioAnalysis.ts` (as legacy fallback/bridge).
- **UI**: Removed User Comments from About Panel.
- **Log**: Changed `what_chord_debug_log.txt` path to installation directory.
