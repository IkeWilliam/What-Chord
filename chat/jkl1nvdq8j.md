# Debug Report: What Chord - Black Screen Issue

## System Context
- **Issue**: Application shows a black screen during audio analysis on high-end hardware (9600X).
- **Environment**: Electron ^28.2.0, React ^18.3.1, Windows.
- **Suspected Causes**: GPU Driver Conflict, Audio Driver Conflict (Concurrent AudioContexts), Main Thread Blocking.

## Applied Fixes (Current State)
1.  **Hardware Acceleration**: Disabled in `electron/main.js`.
2.  **Multi-threading**: Audio analysis moved to `src/workers/analysis.worker.ts`.
3.  **Audio Context**: `src/utils/audioAnalysis.ts` reuses the main thread's `AudioContext` to avoid concurrent context limits.
4.  **Offline Rendering**: Removed `OfflineAudioContext` usage; replaced with RMS calculation in Worker.

## Source Code

### 1. electron/main.js
```javascript
import { app, BrowserWindow } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Disable hardware acceleration to prevent black screen/rendering issues on some GPUs
app.disableHardwareAcceleration();

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    title: "What Chord",
    backgroundColor: '#1E1E1E',
    icon: path.join(__dirname, '../public/icon.png')
  });

  // In production, load the built index.html
  // In development, load the vite server
  const isDev = !app.isPackaged;
  
  if (isDev) {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
  
  win.setMenuBarVisibility(false);
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
```

### 2. src/utils/audioAnalysis.ts
```typescript
export interface ChordEvent {
  time: number;
  duration: number;
  chord: string;
  root: string;
  quality: 'Major' | 'Minor' | 'Maj7' | 'min7' | 'Dom7';
  notes: string[];
}

export interface WaveformBands {
  low: Float32Array;
  mid: Float32Array;
  high: Float32Array;
}

export interface AnalysisResult {
  chords: ChordEvent[];
  waveform: WaveformBands;
  duration: number;
  bpm: number;
  key: string;
  lufs: number;
}

export async function analyzeAudio(file: File, onProgress?: (percent: number) => void, existingContext?: AudioContext): Promise<AnalysisResult> {
  const arrayBuffer = await file.arrayBuffer();
  
  let audioContext = existingContext;
  let shouldCloseContext = false;

  if (!audioContext) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    audioContext = new AudioContextClass();
    shouldCloseContext = true;
  }

  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
  
  const channelData = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  const duration = audioBuffer.duration;

  if (onProgress) onProgress(10);

  // LUFS calculation is now handled in the worker to avoid main thread blocking/crashes
  if (onProgress) onProgress(20);

  // 2. Offload heavy lifting to Worker
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/analysis.worker.ts', import.meta.url), { type: 'module' });
    
    worker.onmessage = (e) => {
      const { type, value, data, error } = e.data;
      if (type === 'progress') {
        if (onProgress) onProgress(value);
      } else if (type === 'result') {
        resolve({
          ...data,
          duration
        });
        worker.terminate();
        if (shouldCloseContext && audioContext) audioContext.close();
      } else if (type === 'error') {
        reject(new Error(error));
        worker.terminate();
        if (shouldCloseContext && audioContext) audioContext.close();
      }
    };

    worker.onerror = (e) => {
      reject(e);
      worker.terminate();
      if (shouldCloseContext && audioContext) audioContext.close();
    };

    // Transfer the buffer to avoid copying
    const dataToSend = new Float32Array(channelData);
    worker.postMessage({ 
      channelData: dataToSend, 
      sampleRate, 
      duration 
    }, [dataToSend.buffer]);
  });
}
```

### 3. src/workers/analysis.worker.ts
```typescript
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Standard Key Profiles (Krumhansl-Schmuckler)
const KEY_PROFILES = {
  Major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  Minor: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
};

// Chord Templates (7th Chords)
const CHORD_TEMPLATES = {
  Major: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
  Minor: [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0],
  Maj7:  [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1], // Root, M3, P5, M7
  min7:  [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0], // Root, m3, P5, m7
  Dom7:  [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], // Root, M3, P5, m7
};

self.onmessage = async (e) => {
  const { channelData, sampleRate, duration } = e.data;

  try {
    // 1. Calculate LUFS (Approximate via RMS in Worker)
    const lufs = calculateApproxLUFS(channelData);
    self.postMessage({ type: 'progress', value: 20 });

    // 2. Detect BPM
    const { bpm, beatOffset } = detectBPM(channelData, sampleRate);
    self.postMessage({ type: 'progress', value: 30 });
    
    // 3. Compute Chromagram & RGB Waveform
    const windowSize = 4096;
    const hopSize = 2048; 
    const { frames, bassFrames, waveform } = await extractFeatures(channelData, sampleRate, windowSize, hopSize, (p) => {
        self.postMessage({ type: 'progress', value: 30 + p * 0.6 });
    });
    
    // 4. Detect Global Key
    const globalKey = detectKey(frames);
    self.postMessage({ type: 'progress', value: 95 });
    
    // 5. Quantize & Detect Chords
    const secondsPerBeat = 60 / bpm;
    const secondsPerHalfBar = secondsPerBeat * 2;
    
    const chords = [];
    const totalHalfBars = Math.ceil(duration / secondsPerHalfBar);
    
    let lastChordLabel = "";
    
    for (let i = 0; i < totalHalfBars; i++) {
      const startTime = i * secondsPerHalfBar + beatOffset;
      if (startTime > duration) break;
      
      const endTime = Math.min(startTime + secondsPerHalfBar, duration);
      
      const segmentChroma = averageChroma(frames, startTime, endTime, hopSize / sampleRate);
      const segmentBassChroma = averageChroma(bassFrames, startTime, endTime, hopSize / sampleRate);
      
      const { root, quality } = identifyChord(segmentChroma, segmentBassChroma, globalKey);
      
      // Label formatting
      let qualityLabel = "";
      if (quality === 'Minor') qualityLabel = "m";
      else if (quality === 'Maj7') qualityLabel = "maj7";
      else if (quality === 'min7') qualityLabel = "m7";
      else if (quality === 'Dom7') qualityLabel = "7";
      
      const chordLabel = `${root}${qualityLabel}`; 
      
      if (chordLabel === lastChordLabel && chords.length > 0) {
        chords[chords.length - 1].duration += (endTime - startTime);
      } else {
        chords.push({
          time: startTime,
          duration: endTime - startTime,
          chord: chordLabel,
          root: root,
          quality: quality,
          notes: getChordNotes(root, quality)
        });
        lastChordLabel = chordLabel;
      }
    }
    
    self.postMessage({ 
      type: 'result', 
      data: {
        chords,
        waveform,
        bpm,
        key: `${globalKey.root} ${globalKey.mode}`,
        lufs
      }
    });

  } catch (error) {
    self.postMessage({ type: 'error', error: error.message });
  }
};

// --- Helpers ---

function calculateApproxLUFS(data) {
    let sum = 0;
    // Simple RMS calculation
    for (let i = 0; i < data.length; i++) {
        sum += data[i] * data[i];
    }
    const meanSquare = sum / data.length;
    // Return dBFS
    return 10 * Math.log10(meanSquare || 1e-10);
}

function detectBPM(data, sampleRate) {
  const downsampleRatio = Math.floor(sampleRate / 100);
  const len = Math.floor(data.length / downsampleRatio);
  const energy = new Float32Array(len);
  
  for (let i = 0; i < len; i++) {
    let sum = 0;
    const start = i * downsampleRatio;
    for (let j = 0; j < downsampleRatio; j++) {
        sum += data[start + j] * data[start + j];
    }
    energy[i] = Math.sqrt(sum);
  }
  
  let maxCorr = 0;
  let bestLag = 0;
  
  for (let lag = 33; lag <= 100; lag++) {
    let corr = 0;
    for (let i = 0; i < len - lag; i++) {
        corr += energy[i] * energy[i + lag];
    }
    if (corr > maxCorr) {
        maxCorr = corr;
        bestLag = lag;
    }
  }
  
  let bpm = 6000 / bestLag;
  if (bpm < 70) bpm *= 2;
  if (bpm > 160) bpm /= 2;
  
  return { bpm: Math.round(bpm), beatOffset: 0 };
}

async function extractFeatures(data, sampleRate, windowSize, hopSize, onProgress) {
  const frames = [];
  const bassFrames = [];
  const segments = Math.floor((data.length - windowSize) / hopSize);
  
  const vizPoints = 2000;
  const lowBand = new Float32Array(vizPoints);
  const midBand = new Float32Array(vizPoints);
  const highBand = new Float32Array(vizPoints);
  const pointsPerSegment = vizPoints / segments;
  
  const window = new Float32Array(windowSize);
  for(let i=0; i<windowSize; i++) {
      window[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / windowSize);
  }

  // In Worker, we don't need to yield for UI, but we report progress
  // We can report progress every N segments to avoid flooding postMessage
  const progressInterval = Math.max(1, Math.floor(segments / 100));

  for (let i = 0; i < segments; i++) {
    if (i % progressInterval === 0) {
        onProgress((i / segments) * 100);
    }

    const start = i * hopSize;
    const windowed = new Float32Array(windowSize);
    for(let j=0; j<windowSize; j++) {
        windowed[j] = data[start + j] * window[j];
    }
    
    const chroma = new Float32Array(12).fill(0);
    const bassChroma = new Float32Array(12).fill(0);
    let l = 0, m = 0, h = 0;

    // Full Chroma (C2 to B6)
    for (let midi = 36; midi < 96; midi++) {
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const mag = getMagnitudeAtFreq(windowed, freq, sampleRate);
      chroma[midi % 12] += mag;
      
      if (freq < 200) l += mag;
      else if (freq < 2000) m += mag;
      else h += mag;
    }
    
    // Bass Chroma (C1 to B2) - Focus on low end for root detection
    for (let midi = 24; midi < 48; midi++) {
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const mag = getMagnitudeAtFreq(windowed, freq, sampleRate);
        bassChroma[midi % 12] += mag;
    }
    
    for (let f = 2000; f < 10000; f += 1000) {
        const mag = getMagnitudeAtFreq(windowed, f, sampleRate);
        h += mag;
    }
    
    // Normalize
    const maxChroma = Math.max(...chroma);
    if (maxChroma > 0) for(let k=0; k<12; k++) chroma[k] /= maxChroma;
    frames.push(chroma);

    const maxBass = Math.max(...bassChroma);
    if (maxBass > 0) for(let k=0; k<12; k++) bassChroma[k] /= maxBass;
    bassFrames.push(bassChroma);

    const vizIdx = Math.floor(i * pointsPerSegment);
    if (vizIdx < vizPoints) {
        lowBand[vizIdx] = Math.max(lowBand[vizIdx], l);
        midBand[vizIdx] = Math.max(midBand[vizIdx], m);
        highBand[vizIdx] = Math.max(highBand[vizIdx], h);
    }
  }
  
  normalizeBand(lowBand);
  normalizeBand(midBand);
  normalizeBand(highBand);

  return { frames, bassFrames, waveform: { low: lowBand, mid: midBand, high: highBand } };
}

function normalizeBand(band) {
    const max = Math.max(...band);
    if (max > 0) {
        for(let i=0; i<band.length; i++) band[i] /= max;
    }
}

function getMagnitudeAtFreq(buffer, freq, sampleRate) {
    let real = 0;
    let imag = 0;
    const omega = 2 * Math.PI * freq / sampleRate;
    for (let i = 0; i < buffer.length; i++) {
        const val = buffer[i];
        real += val * Math.cos(omega * i);
        imag += val * Math.sin(omega * i);
    }
    return Math.sqrt(real * real + imag * imag);
}

function detectKey(frames) {
  const totalChroma = new Float32Array(12).fill(0);
  frames.forEach(f => {
    for(let i=0; i<12; i++) totalChroma[i] += f[i];
  });
  
  let bestScore = -Infinity;
  let bestRoot = 0;
  let bestMode = 'Major';
  
  for (let r = 0; r < 12; r++) {
    let scoreMaj = 0;
    for(let i=0; i<12; i++) scoreMaj += totalChroma[(r + i) % 12] * KEY_PROFILES.Major[i];
    if (scoreMaj > bestScore) {
        bestScore = scoreMaj;
        bestRoot = r;
        bestMode = 'Major';
    }
    
    let scoreMin = 0;
    for(let i=0; i<12; i++) scoreMin += totalChroma[(r + i) % 12] * KEY_PROFILES.Minor[i];
    if (scoreMin > bestScore) {
        bestScore = scoreMin;
        bestRoot = r;
        bestMode = 'Minor';
    }
  }
  return { root: NOTES[bestRoot], mode: bestMode };
}

function averageChroma(frames, startTime, endTime, frameDuration) {
  const startFrame = Math.floor(startTime / frameDuration);
  const endFrame = Math.floor(endTime / frameDuration);
  const avg = new Float32Array(12).fill(0);
  let count = 0;
  for (let i = startFrame; i < endFrame && i < frames.length; i++) {
    for(let k=0; k<12; k++) avg[k] += frames[i][k];
    count++;
  }
  if (count > 0) {
    for(let k=0; k<12; k++) avg[k] /= count;
  }
  return avg;
}

function identifyChord(chroma, bassChroma, key) {
  let bestScore = -Infinity;
  let bestRoot = 0;
  let bestQuality = 'Major';
  const keyRootIdx = NOTES.indexOf(key.root);
  
  // Identify strongest bass note
  let maxBassVal = 0;
  let bassRoot = -1;
  for(let i=0; i<12; i++) {
      if (bassChroma[i] > maxBassVal) {
          maxBassVal = bassChroma[i];
          bassRoot = i;
      }
  }
  
  // Check all chord types
  const qualities = ['Major', 'Minor', 'Maj7', 'min7', 'Dom7'];
  
  for (let r = 0; r < 12; r++) {
    for (const q of qualities) {
        let score = 0;
        const template = CHORD_TEMPLATES[q];
        
        for(let i=0; i<12; i++) {
            score += chroma[(r + i) % 12] * template[i];
        }
        
        // Bias for Diatonic chords
        if (isDiatonic(r, q, keyRootIdx, key.mode)) score *= 1.1;
        
        // Bass Influence:
        // If the chord root matches the detected bass note, boost significantly.
        if (bassRoot !== -1 && r === bassRoot) {
            score *= 1.3;
            
            // If it's a 7th chord and bass matches root, boost further to encourage 7th detection
            // when the bass confirms the root foundation.
            if (q.includes('7')) {
                score *= 1.1;
            }
        }

        if (score > bestScore) {
            bestScore = score;
            bestRoot = r;
            bestQuality = q;
        }
    }
  }
  return { root: NOTES[bestRoot], quality: bestQuality };
}

function isDiatonic(chordRoot, chordQuality, keyRoot, keyMode) {
    const interval = (chordRoot - keyRoot + 12) % 12;
    const majorScale = [0, 2, 4, 5, 7, 9, 11];
    const minorScale = [0, 2, 3, 5, 7, 8, 10];
    if (keyMode === 'Major') return majorScale.includes(interval);
    return minorScale.includes(interval);
}

function getChordNotes(root, quality) {
    const rootIndex = NOTES.indexOf(root);
    let intervals = [0, 4, 7]; // Default Major
    
    if (quality === 'Minor') intervals = [0, 3, 7];
    else if (quality === 'Maj7') intervals = [0, 4, 7, 11];
    else if (quality === 'min7') intervals = [0, 3, 7, 10];
    else if (quality === 'Dom7') intervals = [0, 4, 7, 10];
    
    return intervals.map(interval => {
        const noteIndex = (rootIndex + interval) % 12;
        return NOTES[noteIndex] + '4';
    });
}
```

### 4. src/App.tsx
```tsx
import { useState, useRef, useEffect } from 'react';
import { DropZone } from './components/DropZone';
import { ChordDisplay } from './components/ChordDisplay';
import { PianoDisplay } from './components/PianoDisplay';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { VolumeControl } from './components/VolumeControl';
import { LoudnessMeter } from './components/LoudnessMeter';
import { analyzeAudio, ChordEvent, WaveformBands } from './utils/audioAnalysis';
import { generateMidi } from './utils/midiExport';
import { Download, Play, Pause, RotateCcw, Music, Activity, Key, Volume2, Clock, FileAudio, FastForward, Rewind, Monitor } from 'lucide-react';
import { clsx } from 'clsx';
import { DownloadModal } from './components/modals/DownloadModal';

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [chords, setChords] = useState<ChordEvent[]>([]);
  const [waveform, setWaveform] = useState<WaveformBands | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bpm, setBpm] = useState<number>(0);
  const [detectedKey, setDetectedKey] = useState<string>("");
  const [lufs, setLufs] = useState<number>(0);
  const [momentaryLufs, setMomentaryLufs] = useState<number>(-60);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  
  // New State
  const [theme, setTheme] = useState<'rekordbox' | 'ableton' | 'light'>('ableton');
  const [volume, setVolume] = useState(1);
  const [analysers, setAnalysers] = useState<{left: AnalyserNode, right: AnalyserNode} | null>(null);
  
  const audioRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef<number>();

  // Initialize Audio Context
  useEffect(() => {
    if (!audioRef.current || analysers) return;

    const initAudio = () => {
      const audio = audioRef.current;
      if (!audio || (audio as any).__sourceAttached) return;

      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioContextClass();
        const source = ctx.createMediaElementSource(audio);
        
        // K-Weighting Filters for Real-time LUFS metering
        // Stage 1: High Shelf (Gain +4dB at 1500Hz)
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = "highshelf";
        highShelf.frequency.value = 1500;
        highShelf.gain.value = 4;

        // Stage 2: High Pass (Cutoff ~38Hz)
        const highPass = ctx.createBiquadFilter();
        highPass.type = "highpass";
        highPass.frequency.value = 38;
        highPass.Q.value = 0.5;

        const splitter = ctx.createChannelSplitter(2);
        const left = ctx.createAnalyser();
        const right = ctx.createAnalyser();
        
        left.fftSize = 1024;
        right.fftSize = 1024;
        left.smoothingTimeConstant = 0.8;
        right.smoothingTimeConstant = 0.8;

        // Graph: Source -> Speakers
        source.connect(ctx.destination);

        // Graph: Source -> K-Weighting -> Splitter -> Analysers
        source.connect(highShelf);
        highShelf.connect(highPass);
        highPass.connect(splitter);
        splitter.connect(left, 0);
        splitter.connect(right, 1);
        
        setAnalysers({ left, right });
        (audio as any).__sourceAttached = true;
      } catch (e) {
        console.error("Audio context init failed:", e);
      }
    };

    // Initialize on mount if ref exists, or wait for interaction if needed?
    // Usually safe to init immediately, but context might be suspended.
    initAudio();
  }, [audioRef.current]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update Volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // Momentary Loudness Loop
  useEffect(() => {
    if (!isPlaying || !analysers) {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        return;
    }

    const updateLoudness = () => {
        const bufferLength = analysers.left.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analysers.left.getByteTimeDomainData(dataArray);

        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
            const v = (dataArray[i] - 128) / 128;
            sum += v * v;
        }
        const rms = Math.sqrt(sum / bufferLength);
        // -0.691 offset for K-weighting (LUFS)
        const db = -0.691 + 20 * Math.log10(rms || 1e-10);
        
        // Smooth it a bit
        setMomentaryLufs(prev => {
            const curr = Math.max(-60, db);
            return prev * 0.9 + curr * 0.1;
        });

        rafRef.current = requestAnimationFrame(updateLoudness);
    };

    rafRef.current = requestAnimationFrame(updateLoudness);

    return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, analysers]);

  const handleFileAccepted = async (acceptedFile: File) => {
    setFile(acceptedFile);
    setIsAnalyzing(true);
    setProgress(0);
    setIsPlaying(false);
    setCurrentTime(0);
    setWaveform(null);
    setChords([]);
    setBpm(0);
    setDetectedKey("");
    setLufs(0);
    
    try {
      if (audioRef.current) {
        audioRef.current.src = URL.createObjectURL(acceptedFile);
        audioRef.current.load();
      }

      const result = await analyzeAudio(
        acceptedFile, 
        (p) => setProgress(p),
        analysers?.left.context as AudioContext
      );
      setChords(result.chords);
      setWaveform(result.waveform);
      setDuration(result.duration);
      setBpm(result.bpm);
      setDetectedKey(result.key);
      setLufs(result.lufs);
    } catch (error) {
      console.error("Analysis failed:", error);
      alert("分析失败，请重试");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleExportMidi = () => {
    if (chords.length === 0) return;
    
    const blob = generateMidi(chords);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    const originalName = file ? file.name.replace(/\.[^/.]+$/, "") : "chords";
    a.download = `${originalName} - chord.mid`;
    
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const togglePlay = async () => {
    if (audioRef.current) {
      // Resume context if suspended
      if (analysers && analysers.left.context.state === 'suspended') {
        try {
          await analysers.left.context.resume();
        } catch (e) {
          console.error("Context resume failed:", e);
        }
      }

      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch (e) {
          console.error("Play failed:", e);
          // Do not set isPlaying to true if failed
        }
      }
    }
  };

  const handleJump = (beats: number) => {
      if (!audioRef.current) return;
      
      const currentBpm = bpm || 120;
      const secondsPerBeat = 60 / currentBpm;
      const jumpTime = beats * secondsPerBeat;
      
      let newTime = audioRef.current.currentTime + jumpTime;
      newTime = Math.max(0, Math.min(newTime, duration));
      
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleSeek = (time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const handleReset = () => {
    setFile(null);
    setChords([]);
    setWaveform(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setBpm(0);
    setDetectedKey("");
    setLufs(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
    }
  };

  // Find current chord notes
  const currentChord = chords.find(
    c => currentTime >= c.time && currentTime < c.time + c.duration
  );
  const activeNotes = currentChord ? currentChord.notes : [];

  // Theme Styles
  const bgClass = {
    rekordbox: 'bg-[#121212] text-gray-100',
    ableton: 'bg-[#1E1E1E] text-[#CCCCCC]',
    light: 'bg-[#F5F5F7] text-gray-900'
  }[theme];

  const headerClass = {
    rekordbox: 'bg-[#1E1E1E] border-gray-800',
    ableton: 'bg-[#222222] border-[#444444]',
    light: 'bg-white border-gray-200'
  }[theme];

  const cardClass = {
    rekordbox: 'bg-[#1E1E1E] border-gray-800',
    ableton: 'bg-[#222222] border-[#444444]',
    light: 'bg-white border-gray-200'
  }[theme];

  const subCardClass = {
    rekordbox: 'bg-[#121212] border-gray-800',
    ableton: 'bg-[#111111] border-[#333333]',
    light: 'bg-gray-50 border-gray-200'
  }[theme];

  return (
    <div className={clsx("min-h-screen font-sans flex flex-col transition-colors duration-300", bgClass)}>
      <header className={clsx("border-b sticky top-0 z-50 transition-colors duration-300", headerClass)}>
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-lg", theme === 'ableton' ? 'bg-[#FFD700] text-black' : 'bg-blue-600')}>
              <Music size={20} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">What Chord</h1>
          </div>
          
          <div className="flex items-center gap-6">
            <VolumeControl volume={volume} onVolumeChange={setVolume} theme={theme} />
            <ThemeSwitcher currentTheme={theme} onThemeChange={setTheme} />
          </div>
        </div>
      </header>

      <DownloadModal isOpen={isDownloadOpen} onClose={() => setIsDownloadOpen(false)} theme={theme} />

      <main className="flex-1 max-w-[1400px] mx-auto px-6 py-8 w-full relative">
        {/* Analysis Overlay */}
        {isAnalyzing && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm rounded-xl">
                <div className={clsx("p-8 rounded-2xl shadow-2xl max-w-md w-full text-center border", cardClass)}>
                    <h3 className="text-2xl font-bold mb-6">正在分析音频...</h3>
                    <div className="w-full bg-gray-700/30 rounded-full h-4 mb-4 overflow-hidden">
                        <div 
                            className={clsx("h-4 rounded-full transition-all duration-300", theme === 'ableton' ? 'bg-[#FFD700]' : 'bg-blue-600')} 
                            style={{ width: `${progress}%` }}
                        ></div>
                    </div>
                    <p className="text-lg font-mono opacity-80">{Math.round(progress)}%</p>
                    <p className="text-sm opacity-50 mt-2">正在计算 BPM、调性和和弦进行</p>
                </div>
            </div>
        )}

        {!file ? (
          <div className="space-y-8 mt-12 max-w-3xl mx-auto">
            <div className="text-center space-y-4">
              <h2 className="text-3xl font-bold">专业音频和弦分析</h2>
              <p className="text-lg opacity-70 max-w-xl mx-auto">
                拖放音频文件以可视化 RGB 波形，检测 BPM/调性，并分析和弦进行。
              </p>
            </div>
            <DropZone onFileAccepted={handleFileAccepted} isAnalyzing={isAnalyzing} />
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 h-[calc(100vh-140px)]">
            {/* Left: Main Visualization */}
            <div className="flex-1 flex flex-col gap-6 overflow-y-auto pb-10">
                <div className={clsx("flex items-center justify-between p-4 rounded-xl shadow-lg border transition-colors duration-300", cardClass)}>
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <button 
                                onClick={() => handleJump(-16)}
                                className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100"
                                title="后退 16 Beat"
                            >
                                <div className="flex flex-col items-center">
                                    <Rewind size={16} />
                                    <span className="text-[9px] font-mono">-16</span>
                                </div>
                            </button>
                            <button 
                                onClick={() => handleJump(-8)}
                                className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100"
                                title="后退 8 Beat"
                            >
                                <div className="flex flex-col items-center">
                                    <Rewind size={16} />
                                    <span className="text-[9px] font-mono">-8</span>
                                </div>
                            </button>
                        </div>

                        <button 
                        onClick={togglePlay}
                        className={clsx(
                            "w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-lg hover:scale-105 active:scale-95 shrink-0 mx-2",
                            theme === 'ableton' ? 'bg-[#FFD700] text-black hover:bg-[#FFE033]' : 'bg-blue-600 text-white hover:bg-blue-700'
                        )}
                        >
                        {isPlaying ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
                        </button>

                        <div className="flex items-center gap-2">
                            <button 
                                onClick={() => handleJump(8)}
                                className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100"
                                title="快进 8 Beat"
                            >
                                <div className="flex flex-col items-center">
                                    <FastForward size={16} />
                                    <span className="text-[9px] font-mono">+8</span>
                                </div>
                            </button>
                            <button 
                                onClick={() => handleJump(16)}
                                className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100"
                                title="快进 16 Beat"
                            >
                                <div className="flex flex-col items-center">
                                    <FastForward size={16} />
                                    <span className="text-[9px] font-mono">+16</span>
                                </div>
                            </button>
                        </div>

                        <div className="flex-1 min-w-0 ml-4">
                        <h3 className="font-medium text-lg truncate" title={file.name}>{file.name}</h3>
                        <div className="flex items-center gap-4 text-sm opacity-60 mt-1 font-mono">
                            <span>{Math.floor(currentTime / 60)}:{Math.floor(currentTime % 60).toString().padStart(2, '0')} / {Math.floor(duration / 60)}:{Math.floor(duration % 60).toString().padStart(2, '0')}</span>
                        </div>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-3 shrink-0">
                        <button 
                        onClick={handleReset}
                        className="p-2 opacity-60 hover:opacity-100 hover:bg-white/10 rounded-lg transition-colors"
                        title="重新分析"
                        >
                        <RotateCcw size={20} />
                        </button>
                        <button 
                        onClick={handleExportMidi}
                        className={clsx(
                            "flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors border shadow-sm",
                            theme === 'light' ? 'bg-white hover:bg-gray-50 text-gray-900 border-gray-300' : 'bg-white/5 hover:bg-white/10 border-white/10'
                        )}
                        >
                        <Download size={18} />
                        导出 MIDI
                        </button>
                    </div>
                </div>

                <ChordDisplay 
                    chords={chords} 
                    waveform={waveform}
                    duration={duration}
                    currentTime={currentTime}
                    bpm={bpm}
                    theme={theme}
                    onSeek={handleSeek}
                />
                
                <PianoDisplay activeNotes={activeNotes} theme={theme} />
            </div>

            {/* Right: Info Panel */}
            <div className={clsx("w-full lg:w-80 rounded-xl shadow-lg border p-6 flex flex-col gap-6 h-fit transition-colors duration-300", cardClass)}>
                <h3 className="text-lg font-bold border-b border-gray-700/50 pb-4">曲目信息 (Track Info)</h3>
                
                <div className="space-y-4">
                    <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                        <div className="flex items-center gap-2 opacity-60 mb-1">
                            <FileAudio size={16} />
                            <span className="text-xs uppercase tracking-wider">文件名</span>
                        </div>
                        <div className="font-medium truncate" title={file.name}>{file.name}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                            <div className="flex items-center gap-2 opacity-60 mb-1">
                                <Activity size={16} />
                                <span className="text-xs uppercase tracking-wider">BPM</span>
                            </div>
                            <div className={clsx("text-2xl font-bold", theme === 'ableton' ? 'text-[#FFD700]' : 'text-blue-500')}>{bpm}</div>
                        </div>
                        <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                            <div className="flex items-center gap-2 opacity-60 mb-1">
                                <Key size={16} />
                                <span className="text-xs uppercase tracking-wider">调性</span>
                            </div>
                            <div className={clsx("text-2xl font-bold", theme === 'ableton' ? 'text-[#FFD700]' : 'text-purple-500')}>{detectedKey || "--"}</div>
                        </div>
                    </div>

                    <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                        <div className="flex items-center gap-2 opacity-60 mb-1">
                            <Clock size={16} />
                            <span className="text-xs uppercase tracking-wider">时长</span>
                        </div>
                        <div className="text-xl font-mono">
                            {Math.floor(duration / 60)}:{Math.floor(duration % 60).toString().padStart(2, '0')}.{Math.floor((duration % 1) * 1000).toString().padStart(3, '0')}
                        </div>
                    </div>

                    <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                        <div className="flex items-center gap-2 opacity-60 mb-1">
                            <Volume2 size={16} />
                            <span className="text-xs uppercase tracking-wider">响度 (Loudness)</span>
                        </div>
                        <div className="flex flex-col">
                            <div className="flex justify-between items-end">
                                <span className="text-xs opacity-50">Integrated</span>
                                <span className="text-lg font-bold text-green-500">
                                    {lufs ? `${lufs.toFixed(1)} LUFS` : "--"}
                                </span>
                            </div>
                            <div className="flex justify-between items-end mt-1">
                                <span className="text-xs opacity-50">Momentary</span>
                                <span className={clsx("text-lg font-bold font-mono", momentaryLufs > -3 ? "text-red-500" : "text-blue-400")}>
                                    {isPlaying ? `${momentaryLufs.toFixed(1)} LUFS` : "--"}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Loudness Meter */}
                    <div className={clsx("p-4 rounded-lg border transition-colors duration-300 flex justify-center", subCardClass)}>
                        <LoudnessMeter 
                            analyserL={analysers?.left || null} 
                            analyserR={analysers?.right || null} 
                            theme={theme} 
                        />
                    </div>
                </div>
            </div>
          </div>
        )}
        
        {/* Footer Info */}
        <div className="absolute bottom-2 right-6 text-xs opacity-30 pointer-events-none select-none font-mono">
            Version 1.0 - Ike William
        </div>
      </main>
      
      {/* Audio Element - Always rendered to maintain context connection */}
      <audio 
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />
    </div>
  );
}

export default App;
```

### 5. package.json
```json
{
  "name": "youware-react-template",
  "private": true,
  "version": "1.0.0",
  "description": "Professional Chord Analyzer and MIDI Exporter",
  "author": "Ikewilliam",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "electron:dev": "electron .",
    "electron:build": "vite build && electron-builder --win --x64"
  },
  "dependencies": {
    "@ai-sdk/openai": "^1.3.22",
    "@headlessui/react": "^1.7.18",
    "@tonejs/midi": "^2.0.28",
    "ai": "^4.3.16",
    "cannon-es": "^0.20.0",
    "clsx": "^2.1.0",
    "framer-motion": "^11.0.8",
    "gsap": "^3.13.0",
    "i18next": "^23.10.1",
    "i18next-browser-languagedetector": "^7.2.0",
    "lucide-react": "^0.533.0",
    "matter-js": "^0.20.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-i18next": "^14.1.0",
    "react-router-dom": "^6.30.1",
    "react-use": "^17.6.0",
    "tailwind-merge": "^3.4.0",
    "three": "^0.179.1",
    "tone": "^15.1.22",
    "zod": "^3.25.67",
    "zustand": "^4.4.7"
  },
  "devDependencies": {
    "@types/matter-js": "^0.20.0",
    "@types/node": "^24.0.14",
    "@types/react": "^18.3.1",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.5.2",
    "@youware/vite-plugin-react": "^1.0.2",
    "@babel/core": "^7.24.0",
    "@babel/traverse": "^7.24.0",
    "autoprefixer": "^10.4.21",
    "postcss": "^8.5.6",
    "tailwindcss": "^3.4.17",
    "typescript": "~5.8.3",
    "vite": "^7.0.0",
    "electron": "^28.2.0",
    "electron-builder": "^24.9.1"
  },
  "main": "electron/main.js",
  "build": {
    "appId": "com.youware.whatchord",
    "productName": "What Chord",
    "copyright": "Copyright © 2025 Youware",
    "win": {
      "target": "nsis",
      "icon": "public/icon.png"
    },
    "directories": {
      "output": "release"
    }
  }
}
```
