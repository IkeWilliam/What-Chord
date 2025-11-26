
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
    chordsBlocky: ChordEvent[];   // 【新增】智能模式数据
    chordsDetailed: ChordEvent[]; // 【新增】详细模式数据
    // 兼容旧代码，chords 默认指向 blocky
    chords: ChordEvent[]; 
    
    waveform: WaveformBands;
    duration: number;
    bpm: number;
    key: string;
    lufs: number;
    lufsSeries: {time: number, value: number}[];
    beats: number[];
}

export async function analyzeAudio(
  file: File, 
  onProgress?: (percent: number) => void,
  onStatus?: (status: string) => void
): Promise<AnalysisResult> {
    
  if (onStatus) onStatus("正在读取文件...");
  const arrayBuffer = await file.arrayBuffer();
  
  if (onProgress) onProgress(10);
  if (onStatus) onStatus("正在后台解码音频 (WASM)...");

  return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('../workers/analysis.worker.ts', import.meta.url), { type: 'module' });
      
      worker.onmessage = (e) => {
          const { type, value, status, data, error } = e.data;
          
          if (type === 'progress') {
              if (onProgress) onProgress(value);
              if (onStatus && status) onStatus(status);
          } else if (type === 'result') {
              // 默认将 chords 指向 blocky，防止旧组件报错
              data.chords = data.chordsBlocky;
              resolve(data);
              worker.terminate();
          } else if (type === 'error') {
              reject(new Error(error));
              worker.terminate();
          }
      };
      
      worker.onerror = (e) => {
          reject(new Error("Worker 启动失败"));
          worker.terminate();
      };
      
      worker.postMessage({
          fileBuffer: arrayBuffer,
          fileType: file.type
      }, [arrayBuffer]);
  });
}
