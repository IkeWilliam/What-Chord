
import decode from 'audio-decode';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const KEY_PROFILES = {
  Major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  Minor: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
};

const CHORD_TEMPLATES = {
  Major: [1, 0, 0, 0, 1, 0, 0, 0.8, 0, 0, 0, 0], 
  Minor: [1, 0, 0, 1, 0, 0, 0, 0.8, 0, 0, 0, 0],
  Maj7:  [1, 0, 0, 0, 1, 0, 0, 0.5, 0, 0, 0, 1], 
  min7:  [1, 0, 0, 1, 0, 0, 0, 0.5, 0, 0, 1, 0], 
  Dom7:  [1, 0, 0, 0, 1, 0, 0, 0.5, 0, 0, 1, 0], 
};

// 配置：两种模式的参数
const CONFIG = {
    // 【智能模式】Chordify 风格：强过滤，强惯性
    SMART: {
        VOTE_THRESHOLD_RMS: 0.015,
        CHANGE_THRESHOLD_RATIO: 1.25 // 必须要比上一个强 25% 才切换
    },
    // 【详细模式】原始风格：高灵敏度，捕捉细节
    DETAILED: {
        VOTE_THRESHOLD_RMS: 0.005, // 允许更小的声音
        CHANGE_THRESHOLD_RATIO: 1.05 // 只要稍微强一点点就切换
    }
};

self.onmessage = async (e) => {
  const { fileBuffer, fileType } = e.data;

  try {
    self.postMessage({ type: 'progress', value: 5, status: "正在解码音频..." });
    const audioBuffer = await decode(fileBuffer);
    
    self.postMessage({ type: 'progress', value: 20, status: "解码完成，开始分析..." });
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const duration = audioBuffer.duration;

    const lufsSeries = calculateLufsSeries(channelData, sampleRate);
    const lufs = calculateIntegratedLUFS(lufsSeries);
    
    self.postMessage({ type: 'progress', value: 30, status: "构建节拍网格..." });
    const { bpm, beatOffset, beats } = detectBPMAndBeats(channelData, sampleRate);
    
    const windowSize = 8192; 
    const hopSize = 2048; 
    const frameDuration = hopSize / sampleRate;

    self.postMessage({ type: 'progress', value: 40, status: "提取频谱特征..." });
    
    const { midFrames, bassFrames, waveform, rmsFrames } = await extractFeatures(channelData, sampleRate, windowSize, hopSize, (p) => {
        self.postMessage({ type: 'progress', value: 40 + p * 0.3 });
    });

    const globalKey = detectKey(midFrames, bassFrames);
    
    // --- 核心修改：同时计算两种模式 ---

    // 1. 计算智能模式 (Smart / Blocky)
    self.postMessage({ type: 'progress', value: 80, status: "生成智能和弦..." });
    const chordsBlocky = analyzeChords(
        beats, // 传入 Beats，强制对齐网格
        midFrames, bassFrames, rmsFrames, globalKey, frameDuration,
        CONFIG.SMART,
        true // 使用 Beat 同步模式
    );

    // 2. 计算详细模式 (Detailed / Raw)
    self.postMessage({ type: 'progress', value: 90, status: "生成细节和弦..." });
    // 为详细模式生成细分的时间切片 (例如每 0.25秒 检测一次，而不是跟拍子走)
    const timeSlices = [];
    for(let t=0; t<duration; t+=0.25) timeSlices.push(t);
    
    const chordsDetailed = analyzeChords(
        timeSlices, 
        midFrames, bassFrames, rmsFrames, globalKey, frameDuration,
        CONFIG.DETAILED,
        false // 不强制对齐 Beat，允许切分
    );
    
    self.postMessage({ 
      type: 'result', 
      data: {
        chordsBlocky,     // 模式 A
        chordsDetailed,   // 模式 B
        waveform, bpm, key: `${globalKey.root} ${globalKey.mode}`, lufs, lufsSeries, beats, duration 
      }
    });

  } catch (error: any) {
    self.postMessage({ type: 'error', error: `分析失败: ${error.message}` });
  }
};

// --- 通用和弦分析函数 ---
function analyzeChords(
    timeGrid: number[], 
    midFrames: Float32Array[], 
    bassFrames: Float32Array[], 
    rmsFrames: number[],
    globalKey: {root: string, mode: string},
    frameDuration: number,
    config: { VOTE_THRESHOLD_RMS: number, CHANGE_THRESHOLD_RATIO: number },
    isBeatSynced: boolean
) {
    const chords = [];
    let lastChordState = { root: "", quality: "", score: 0, label: "" };

    for (let i = 0; i < timeGrid.length - 1; i++) {
        const startTime = timeGrid[i];
        const endTime = timeGrid[i+1];
        const duration = endTime - startTime;

        const { midAvg, bassAvg, validFrames } = getWeightedAverageFeatures(
            midFrames, bassFrames, rmsFrames, 
            startTime, endTime, frameDuration,
            config.VOTE_THRESHOLD_RMS
        );

        if (validFrames === 0) {
            if (chords.length > 0) chords[chords.length - 1].duration += duration;
            continue;
        }

        const challenger = identifyChordMultiBand(midAvg, bassAvg, globalKey);
        let winner = challenger; 

        // 惯性逻辑
        if (lastChordState.label !== "") {
            const currentScoreOfOldChord = getChordScore(midAvg, bassAvg, globalKey, lastChordState.root, lastChordState.quality);
            if (challenger.score < currentScoreOfOldChord * config.CHANGE_THRESHOLD_RATIO) {
                winner = { root: lastChordState.root, quality: lastChordState.quality, score: currentScoreOfOldChord };
            }
        }

        let qualityLabel = "";
        if (winner.quality === 'Minor') qualityLabel = "m";
        else if (winner.quality === 'Maj7') qualityLabel = "maj7";
        else if (winner.quality === 'min7') qualityLabel = "m7";
        else if (winner.quality === 'Dom7') qualityLabel = "7";
        
        const chordLabel = `${winner.root}${qualityLabel}`; 
        
        if (chordLabel === lastChordState.label && chords.length > 0) {
            chords[chords.length - 1].duration += duration;
        } else {
            chords.push({
                time: startTime,
                duration: duration,
                chord: chordLabel,
                root: winner.root,
                quality: winner.quality,
                // 智能模式用钢琴铺底，详细模式用柱式和弦
                notes: isBeatSynced 
                    ? getPianisticVoicing(winner.root, winner.quality) 
                    : getSimpleVoicing(winner.root, winner.quality)
            });
        }
        
        lastChordState = { root: winner.root, quality: winner.quality, score: winner.score, label: chordLabel };
    }
    return chords;
}

// --- Helpers ---

function getWeightedAverageFeatures(midFrames: Float32Array[], bassFrames: Float32Array[], rmsFrames: number[], startTime: number, endTime: number, frameDuration: number, threshold: number) {
    const startFrame = Math.floor(startTime / frameDuration);
    const endFrame = Math.floor(endTime / frameDuration);
    const midAvg = new Float32Array(12).fill(0);
    const bassAvg = new Float32Array(12).fill(0);
    let validCount = 0;
    for (let i = startFrame; i < endFrame && i < midFrames.length; i++) {
        if (i < rmsFrames.length && rmsFrames[i] > threshold) {
            for(let k=0; k<12; k++) { midAvg[k] += midFrames[i][k]; bassAvg[k] += bassFrames[i][k]; }
            validCount++;
        }
    }
    if (validCount > 0) {
        for(let k=0; k<12; k++) { midAvg[k] /= validCount; bassAvg[k] /= validCount; }
        normalizeBand(midAvg); normalizeBand(bassAvg);
    }
    return { midAvg, bassAvg, validFrames: validCount };
}

// 钢琴手模式（智能模式用）
function getPianisticVoicing(root: string, quality: string) {
    const rootIndex = NOTES.indexOf(root);
    const notes = [];
    notes.push(root + "2"); // Bass
    let intervals = getIntervals(quality);
    intervals.forEach(interval => {
        notes.push(NOTES[(rootIndex + interval) % 12] + "4");
    });
    return notes;
}

// 简单模式（详细模式用，防止太乱）
function getSimpleVoicing(root: string, quality: string) {
    const rootIndex = NOTES.indexOf(root);
    const notes = [];
    let intervals = getIntervals(quality);
    intervals.forEach(interval => {
        notes.push(NOTES[(rootIndex + interval) % 12] + "3"); // 放在中音区
    });
    return notes;
}

function getIntervals(quality: string) {
    if (quality === 'Major') return [0, 4, 7];
    if (quality === 'Minor') return [0, 3, 7];
    if (quality === 'Maj7') return [0, 4, 7, 11];
    if (quality === 'min7') return [0, 3, 7, 10];
    if (quality === 'Dom7') return [0, 4, 7, 10];
    return [0, 4, 7];
}

function getChordScore(midChroma: Float32Array, bassChroma: Float32Array, key: {root: string, mode: string}, root: string, quality: string) {
    const rootIdx = NOTES.indexOf(root);
    const keyRootIdx = NOTES.indexOf(key.root);
    // @ts-ignore
    const template = CHORD_TEMPLATES[quality];
    let maxBassVal = 0; let bassRoot = -1;
    for(let i=0; i<12; i++) { if (bassChroma[i] > maxBassVal) { maxBassVal = bassChroma[i]; bassRoot = i; } }
    const hasStrongBass = maxBassVal > 0.3;
    let bassScore = 0;
    if (hasStrongBass) {
        if (rootIdx === bassRoot) bassScore = 1.0;
        else if ((bassRoot - rootIdx + 12) % 12 === 4 && (quality === 'Major' || quality === 'Dom7')) bassScore = 0.5;
        else if ((bassRoot - rootIdx + 12) % 12 === 3 && (quality === 'Minor' || quality === 'min7')) bassScore = 0.5;
    }
    let midScore = 0; let templateSum = 0;
    for(let i=0; i<12; i++) {
        const noteIdx = (rootIdx + i) % 12;
        const weight = template[i]; 
        if (weight > 0) { midScore += midChroma[noteIdx] * weight; templateSum += weight; } 
        else { midScore -= midChroma[noteIdx] * 0.5; }
    }
    midScore /= templateSum; 
    let keyBias = isDiatonic(rootIdx, quality, keyRootIdx, key.mode) ? 0.2 : 0;
    return (midScore * 0.65) + (bassScore * 0.25) + keyBias;
}

function identifyChordMultiBand(midChroma: Float32Array, bassChroma: Float32Array, key: {root: string, mode: string}) {
  let bestScore = -Infinity; let bestRoot = 0; let bestQuality = 'Major';
  const qualities = ['Major', 'Minor', 'Maj7', 'min7', 'Dom7'];
  for (let r = 0; r < 12; r++) {
    for (const q of qualities) {
        const score = getChordScore(midChroma, bassChroma, key, NOTES[r], q);
        if (score > bestScore) { bestScore = score; bestRoot = r; bestQuality = q; }
    }
  }
  return { root: NOTES[bestRoot], quality: bestQuality, score: bestScore }; 
}

function calculateLufsSeries(channelData: Float32Array, sampleRate: number) {
    const windowSize = Math.floor(sampleRate * 0.4); 
    const hopSize = Math.floor(sampleRate * 0.1); 
    const series = [];
    for (let i = 0; i < channelData.length - windowSize; i += hopSize) {
        let sum = 0;
        for (let j = 0; j < windowSize; j++) {
            const s = channelData[i + j];
            sum += s * s;
        }
        const db = -0.691 + 10 * Math.log10((sum / windowSize) || 1e-10);
        series.push({ time: i / sampleRate, value: Math.max(-100, db) });
    }
    return series;
}

function calculateIntegratedLUFS(series: {time: number, value: number}[]) {
    let sum = 0;
    let count = 0;
    let ungatedSum = 0;
    let ungatedCount = 0;
    for (const p of series) {
        if (p.value > -70) { ungatedSum += Math.pow(10, p.value / 10); ungatedCount++; }
    }
    if (ungatedCount === 0) return -70;
    const ungatedLoudness = 10 * Math.log10(ungatedSum / ungatedCount);
    const gateThreshold = ungatedLoudness - 10;
    for (const p of series) {
        if (p.value > gateThreshold) { sum += Math.pow(10, p.value / 10); count++; }
    }
    if (count === 0) return ungatedLoudness;
    return 10 * Math.log10(sum / count);
}

function detectBPMAndBeats(data: Float32Array, sampleRate: number) {
  const targetRate = 200;
  const downsampleRatio = Math.floor(sampleRate / targetRate);
  const len = Math.floor(data.length / downsampleRatio);
  const envelope = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    let sum = 0;
    const start = i * downsampleRatio;
    const end = Math.min(start + downsampleRatio, data.length);
    for (let j = start; j < end; j++) { sum += Math.abs(data[j]); }
    const avg = sum / (end - start);
    envelope[i] = avg > 0.02 ? avg : 0;
  }
  const odf = new Float32Array(len);
  for (let i = 1; i < len; i++) {
      const diff = envelope[i] - envelope[i-1];
      odf[i] = diff > 0 ? diff : 0;
  }
  let maxCorr = 0;
  let bestLag = 0;
  const minLag = Math.floor(targetRate * 60 / 180); 
  const maxLag = Math.floor(targetRate * 60 / 60); 
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < len - lag; i += 2) { corr += odf[i] * odf[i + lag]; }
    if (corr > maxCorr) { maxCorr = corr; bestLag = lag; }
  }
  let bpm = (targetRate * 60) / bestLag;
  while (bpm < 70) bpm *= 2;
  while (bpm > 160) bpm /= 2;
  const samplesPerBeat = (60 / bpm) * targetRate;
  const phaseBuckets = new Float32Array(Math.ceil(samplesPerBeat));
  for (let i = 0; i < odf.length; i++) {
      const bucket = Math.floor(i % samplesPerBeat);
      if (bucket < phaseBuckets.length) { phaseBuckets[bucket] += odf[i]; }
  }
  let maxPhase = 0;
  let bestPhaseIdx = 0;
  for (let i = 0; i < phaseBuckets.length; i++) {
      if (phaseBuckets[i] > maxPhase) { maxPhase = phaseBuckets[i]; bestPhaseIdx = i; }
  }
  const beatOffset = bestPhaseIdx / targetRate;
  const beats = [];
  const duration = data.length / sampleRate;
  const interval = 60 / bpm;
  for (let t = beatOffset; t < duration; t += interval) { beats.push(t); }
  return { bpm: Math.round(bpm), beatOffset, beats };
}

async function extractFeatures(data: Float32Array, sampleRate: number, windowSize: number, hopSize: number, onProgress: (p: number) => void) {
  const midFrames = [];
  const bassFrames = [];
  const rmsFrames = []; 
  const segments = Math.floor((data.length - windowSize) / hopSize);
  const vizPoints = 2000;
  const lowBand = new Float32Array(vizPoints).fill(0);
  const midBand = new Float32Array(vizPoints).fill(0);
  const highBand = new Float32Array(vizPoints).fill(0);
  const pointsPerSegment = vizPoints / segments;
  const window = new Float32Array(windowSize);
  for(let i=0; i<windowSize; i++) { window[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / windowSize); }
  const progressInterval = Math.max(1, Math.floor(segments / 100));
  let prevVizIdx = -1;

  for (let i = 0; i < segments; i++) {
    if (i % progressInterval === 0) onProgress((i / segments) * 100);
    const start = i * hopSize;
    const windowed = new Float32Array(windowSize);
    let rmsSum = 0;
    for(let j=0; j<windowSize; j++) {
        const val = data[start + j];
        rmsSum += val * val;
        windowed[j] = val * window[j];
    }
    rmsFrames.push(Math.sqrt(rmsSum / windowSize));
    const midChroma = new Float32Array(12).fill(0);
    const bassChroma = new Float32Array(12).fill(0);
    let l = 0, m = 0, h = 0;
    for (let midi = 21; midi < 50; midi++) { 
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const mag = getMagnitudeAtFreq(windowed, freq, sampleRate);
        bassChroma[midi % 12] += mag;
        l += mag;
    }
    for (let midi = 50; midi < 96; midi++) { 
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const mag = getMagnitudeAtFreq(windowed, freq, sampleRate);
        midChroma[midi % 12] += mag;
        if (freq < 2000) m += mag; else h += mag;
    }
    for (let f = 2000; f < 10000; f += 500) {
        const mag = getMagnitudeAtFreq(windowed, f, sampleRate);
        h += mag;
    }
    normalizeBand(midChroma); normalizeBand(bassChroma);
    midFrames.push(midChroma); bassFrames.push(bassChroma);

    const vizIdx = Math.floor(i * pointsPerSegment);
    if (vizIdx < vizPoints) {
        if (vizIdx > prevVizIdx) {
            const startFill = Math.max(0, prevVizIdx + 1);
            for (let k = startFill; k <= vizIdx; k++) {
                lowBand[k] = Math.max(lowBand[k], l); midBand[k] = Math.max(midBand[k], m); highBand[k] = Math.max(highBand[k], h);
            }
        } else {
            lowBand[vizIdx] = Math.max(lowBand[vizIdx], l); midBand[vizIdx] = Math.max(midBand[vizIdx], m); highBand[vizIdx] = Math.max(highBand[vizIdx], h);
        }
        prevVizIdx = vizIdx;
    }
  }
  if (prevVizIdx < vizPoints - 1) {
      for (let k = prevVizIdx + 1; k < vizPoints; k++) {
          lowBand[k] = lowBand[prevVizIdx]; midBand[k] = midBand[prevVizIdx]; highBand[k] = highBand[prevVizIdx];
      }
  }
  normalizeBand(lowBand); normalizeBand(midBand); normalizeBand(highBand);
  return { midFrames, bassFrames, waveform: { low: lowBand, mid: midBand, high: highBand }, rmsFrames };
}

function normalizeBand(band: Float32Array) {
    const max = Math.max(...band);
    if (max > 0.0001) { for(let i=0; i<band.length; i++) band[i] /= max; }
}

function getMagnitudeAtFreq(buffer: Float32Array, freq: number, sampleRate: number) {
    let real = 0; let imag = 0;
    const omega = 2 * Math.PI * freq / sampleRate;
    const step = 2; 
    for (let i = 0; i < buffer.length; i+=step) {
        const val = buffer[i]; const phase = omega * i;
        real += val * Math.cos(phase); imag += val * Math.sin(phase);
    }
    return Math.sqrt(real * real + imag * imag);
}

function isDiatonic(chordRoot: number, chordQuality: string, keyRoot: number, keyMode: string) {
    const interval = (chordRoot - keyRoot + 12) % 12;
    const majorScale = [0, 2, 4, 5, 7, 9, 11];
    const minorScale = [0, 2, 3, 5, 7, 8, 10]; 
    const scale = keyMode === 'Major' ? majorScale : minorScale;
    return scale.includes(interval);
}

function detectKey(midFrames: Float32Array[], bassFrames: Float32Array[]) {
    const avgChroma = new Float32Array(12).fill(0);
    for (let i = 0; i < midFrames.length; i++) {
        for (let j = 0; j < 12; j++) {
            avgChroma[j] += midFrames[i][j] + bassFrames[i][j];
        }
    }
    normalizeBand(avgChroma);

    let bestScore = -Infinity;
    let bestRoot = 0;
    let bestMode = 'Major';

    for (let r = 0; r < 12; r++) {
        let scoreMajor = 0;
        let scoreMinor = 0;
        for (let i = 0; i < 12; i++) {
            const val = avgChroma[(r + i) % 12];
            scoreMajor += val * KEY_PROFILES.Major[i];
            scoreMinor += val * KEY_PROFILES.Minor[i];
        }
        if (scoreMajor > bestScore) { bestScore = scoreMajor; bestRoot = r; bestMode = 'Major'; }
        if (scoreMinor > bestScore) { bestScore = scoreMinor; bestRoot = r; bestMode = 'Minor'; }
    }
    return { root: NOTES[bestRoot], mode: bestMode };
}
