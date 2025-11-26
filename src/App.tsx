import { useState, useRef, useEffect } from 'react';
import { DropZone } from './components/DropZone';
import { ChordDisplay } from './components/ChordDisplay';
import { PianoDisplay } from './components/PianoDisplay';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { VolumeControl } from './components/VolumeControl';
import { CoverArt } from './components/CoverArt';
import { MetadataEditor } from './components/MetadataEditor';
import { LoudnessMeter } from './components/LoudnessMeter';
import { analyzeAudio, ChordEvent, WaveformBands, AnalysisResult } from './utils/audioAnalysis';
import { generateMidi } from './utils/midiExport';
import { Download, Play, Pause, RotateCcw, Music, Activity, Key, Volume2, Clock, FileAudio, FastForward, Rewind, Zap, Cpu, Edit, BarChart2, ChevronDown, Info, ToggleLeft, ToggleRight } from 'lucide-react';
import { clsx } from 'clsx';
import { DownloadModal } from './components/modals/DownloadModal';
import { generateCrashReceipt, saveCrashReceipt } from './utils/crashReporter';
import { AnalysisOverlay } from './components/AnalysisOverlay';
import { AboutPanel } from './components/AboutPanel';

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [chords, setChords] = useState<ChordEvent[]>([]);
  const [waveform, setWaveform] = useState<WaveformBands | null>(null);
  const [beats, setBeats] = useState<number[]>([]); 
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bpm, setBpm] = useState<number>(0);
  const [detectedKey, setDetectedKey] = useState<string>("");
  const [lufs, setLufs] = useState<number>(0);
  const [momentaryLufs, setMomentaryLufs] = useState<number>(-60);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [isMetadataOpen, setIsMetadataOpen] = useState(false);
  const [isLoudnessExpanded, setIsLoudnessExpanded] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  
  // New State
  const [theme, setTheme] = useState<'midnight' | 'studio' | 'light'>('studio');
  const [volume, setVolume] = useState(1);
  const [analysers, setAnalysers] = useState<{left: AnalyserNode, right: AnalyserNode} | null>(null);
  const [analysisStatus, setAnalysisStatus] = useState("初始化...");
  const [gpuEnabled, setGpuEnabled] = useState(false);
  
  // Dual Mode State
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [viewMode, setViewMode] = useState<'smart' | 'detailed'>('smart');

  const audioRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef<number>();

  const [lufsSeries, setLufsSeries] = useState<{time: number, value: number}[]>([]);

  // Helper log
  const log = (msg: string) => {
    // @ts-ignore
    if (window.debugAPI) window.debugAPI.log(msg);
  };

  // Load GPU Config
  useEffect(() => {
    if (window.electron) {
      window.electron.getGpuConfig().then(config => {
        setGpuEnabled(config.enabled);
      });
    }
  }, []);

  const handleToggleGpu = async () => {
    if (!window.electron) return;
    
    const newState = !gpuEnabled;
    const result = await window.electron.setGpuConfig({ enabled: newState });
    
    if (result.success) {
      setGpuEnabled(newState);
      if (confirm(`GPU 加速已${newState ? '开启' : '关闭'}。需要重启应用生效。\n\n是否立即重启？`)) {
        window.electron.restartApp();
      }
    } else {
      alert(`设置失败: ${result.error}`);
    }
  };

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
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = "highshelf";
        highShelf.frequency.value = 1500;
        highShelf.gain.value = 4;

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

        source.connect(ctx.destination);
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

    initAudio();
  }, [audioRef.current]);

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
        const db = -0.691 + 20 * Math.log10(rms || 1e-10);
        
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

  // Switch chords when view mode changes
  useEffect(() => {
    if (analysisResult) {
        if (viewMode === 'smart') {
            setChords(analysisResult.chordsBlocky);
        } else {
            setChords(analysisResult.chordsDetailed);
        }
    }
  }, [viewMode, analysisResult]);

  const handleFileAccepted = async (acceptedFile: File) => {
    setFile(acceptedFile);
    setIsAnalyzing(true);
    setProgress(0);
    setAnalysisStatus("准备加载文件...");
    
    setWaveform(null); 
    setChords([]);
    setAnalysisResult(null);
    setBpm(0);
    setDetectedKey("");
    setLufs(0);
    setIsPlaying(false);
    setCurrentTime(0);
    
    setTimeout(async () => {
        try {
            if (audioRef.current) {
                audioRef.current.src = URL.createObjectURL(acceptedFile);
                audioRef.current.load();
            }

            const result = await analyzeAudio(
                acceptedFile, 
                (p) => setProgress(p),
                (status) => setAnalysisStatus(status)
            );

            setAnalysisStatus("渲染元数据...");
            setAnalysisResult(result);
            setDuration(result.duration);
            setBpm(result.bpm);
            setDetectedKey(result.key);
            setLufs(result.lufs);
            setLufsSeries(result.lufsSeries);
            setBeats(result.beats);
            
            // Default to Smart mode
            setChords(result.chordsBlocky);
            setViewMode('smart');

            setTimeout(() => {
                setAnalysisStatus("绘制波形图...");
                requestAnimationFrame(() => {
                    setWaveform(result.waveform);
                    setTimeout(() => {
                        setIsAnalyzing(false);
                    }, 500);
                });
            }, 150);

        } catch (error) {
            console.error("Analysis failed:", error);
            const receipt = generateCrashReceipt(error as Error, { 
                action: 'Audio Analysis', 
                file: acceptedFile 
            });
            if (confirm(`Analysis failed. Would you like to save a crash report? (ID: ${receipt.id})`)) {
                await saveCrashReceipt(receipt);
            }
            alert("分析失败，已生成错误报告。请重试或联系支持。");
            setIsAnalyzing(false);
        }
    }, 100);
  };

  const handleExportMidi = () => {
    if (chords.length === 0) return;
    
    // Use current chords (based on viewMode)
    const blob = generateMidi(chords, beats);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const originalName = file ? file.name.replace(/\.[^/.]+$/, "") : "chords";
    const suffix = viewMode === 'smart' ? 'smart' : 'detailed';
    a.download = `${originalName} - ${suffix}.mid`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const togglePlay = async () => {
    if (audioRef.current) {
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
    setAnalysisResult(null);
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

  const currentChord = chords.find(
    c => currentTime >= c.time && currentTime < c.time + c.duration
  );
  const activeNotes = currentChord ? currentChord.notes : [];

  const bgClass = {
    midnight: 'bg-[#121212] text-gray-100',
    studio: 'bg-[#1E1E1E] text-[#CCCCCC]',
    light: 'bg-[#F5F5F7] text-gray-900'
  }[theme];

  const headerClass = {
    midnight: 'bg-[#1E1E1E] border-gray-800',
    studio: 'bg-[#222222] border-[#444444]',
    light: 'bg-white border-gray-200'
  }[theme];

  const cardClass = {
    midnight: 'bg-[#1E1E1E] border-gray-800',
    studio: 'bg-[#222222] border-[#444444]',
    light: 'bg-white border-gray-200'
  }[theme];

  const subCardClass = {
    midnight: 'bg-[#121212] border-gray-800',
    studio: 'bg-[#111111] border-[#333333]',
    light: 'bg-gray-50 border-gray-200'
  }[theme];

  return (
    <div className={clsx("min-h-screen font-sans flex flex-col transition-colors duration-300", bgClass)}>
      <header className={clsx("border-b sticky top-0 z-50 transition-colors duration-300", headerClass)}>
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-lg overflow-hidden", theme === 'studio' ? 'bg-[#FFD700] text-black' : 'bg-blue-600')}>
              <img src="icon.png" alt="Logo" className="w-full h-full object-cover" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">What Chord</h1>
          </div>
          
          <div className="flex items-center gap-6">
            <button 
                onClick={() => setIsAboutOpen(true)}
                className={clsx(
                    "flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all border",
                    theme === 'light' 
                        ? "bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300" 
                        : "bg-white/5 hover:bg-white/10 text-gray-300 border-white/10"
                )}
            >
                <Info size={14} />
                <span>关于</span>
            </button>

            {/* GPU Toggle Removed for Stability - See BUG_REPORT_BLACKSCREEN.md */}

            <VolumeControl volume={volume} onVolumeChange={setVolume} theme={theme} />
            <ThemeSwitcher currentTheme={theme} onThemeChange={setTheme} />
          </div>
        </div>
      </header>

      <DownloadModal isOpen={isDownloadOpen} onClose={() => setIsDownloadOpen(false)} theme={theme} />
      <AboutPanel isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} theme={theme} />
      
      <main className="flex-1 max-w-[1400px] mx-auto px-6 py-8 w-full relative">
        {isAnalyzing && (
            <AnalysisOverlay 
                progress={progress} 
                status={analysisStatus} 
                theme={theme} 
            />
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
                            <button onClick={() => handleJump(-16)} className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100" title="后退 16 Beat">
                                <div className="flex flex-col items-center"><Rewind size={16} /><span className="text-[9px] font-mono">-16</span></div>
                            </button>
                            <button onClick={() => handleJump(-8)} className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100" title="后退 8 Beat">
                                <div className="flex flex-col items-center"><Rewind size={16} /><span className="text-[9px] font-mono">-8</span></div>
                            </button>
                        </div>

                        <button 
                        onClick={togglePlay}
                        className={clsx(
                            "w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-lg hover:scale-105 active:scale-95 shrink-0 mx-2",
                            theme === 'studio' ? 'bg-[#FFD700] text-black hover:bg-[#FFE033]' : 'bg-blue-600 text-white hover:bg-blue-700'
                        )}
                        >
                        {isPlaying ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
                        </button>

                        <div className="flex items-center gap-2">
                            <button onClick={() => handleJump(8)} className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100" title="快进 8 Beat">
                                <div className="flex flex-col items-center"><FastForward size={16} /><span className="text-[9px] font-mono">+8</span></div>
                            </button>
                            <button onClick={() => handleJump(16)} className="p-2 rounded-full hover:bg-white/10 transition-colors opacity-70 hover:opacity-100" title="快进 16 Beat">
                                <div className="flex flex-col items-center"><FastForward size={16} /><span className="text-[9px] font-mono">+16</span></div>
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
                        {/* Mode Switcher */}
                        <div className={clsx("flex items-center rounded-lg border overflow-hidden mr-2", theme === 'light' ? 'border-gray-300 bg-gray-100' : 'border-white/10 bg-black/20')}>
                            <button 
                                onClick={() => setViewMode('smart')}
                                className={clsx(
                                    "px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition-colors",
                                    viewMode === 'smart' 
                                        ? (theme === 'studio' ? 'bg-[#FFD700] text-black' : 'bg-blue-600 text-white') 
                                        : "opacity-60 hover:opacity-100"
                                )}
                                title="智能模式：过滤噪音，结构清晰 (Chordify 风格)"
                            >
                                <Zap size={12} />
                                智能
                            </button>
                            <div className="w-[1px] h-4 bg-white/10"></div>
                            <button 
                                onClick={() => setViewMode('detailed')}
                                className={clsx(
                                    "px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition-colors",
                                    viewMode === 'detailed' 
                                        ? (theme === 'studio' ? 'bg-[#FFD700] text-black' : 'bg-blue-600 text-white') 
                                        : "opacity-60 hover:opacity-100"
                                )}
                                title="原始模式：捕捉细节和快速经过音 (Detailed 风格)"
                            >
                                <Activity size={12} />
                                原始
                            </button>
                        </div>

                        <button onClick={handleReset} className="p-2 opacity-60 hover:opacity-100 hover:bg-white/10 rounded-lg transition-colors" title="重新分析">
                        <RotateCcw size={20} />
                        </button>
                        <button onClick={handleExportMidi} className={clsx("flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors border shadow-sm", theme === 'light' ? 'bg-white hover:bg-gray-50 text-gray-900 border-gray-300' : 'bg-white/5 hover:bg-white/10 border-white/10')}>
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
                
                {/* Cover Art */}
                <div className="flex justify-center">
                    <CoverArt file={file} className="w-48 h-48" />
                </div>

                {/* Metadata Editor Toggle */}
                {isMetadataOpen ? (
                    <MetadataEditor file={file} theme={theme} onClose={() => setIsMetadataOpen(false)} />
                ) : (
                    <div className="space-y-4">
                        <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                            <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center gap-2 opacity-60">
                                    <FileAudio size={16} />
                                    <span className="text-xs uppercase tracking-wider">文件名</span>
                                </div>
                                <button 
                                    onClick={() => setIsMetadataOpen(true)}
                                    className="text-xs opacity-50 hover:opacity-100 hover:text-blue-500 transition-colors"
                                >
                                    <Edit size={14} />
                                </button>
                            </div>
                            <div className="font-medium truncate" title={file.name}>{file.name}</div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                                <div className="flex items-center gap-2 opacity-60 mb-1">
                                    <Activity size={16} />
                                    <span className="text-xs uppercase tracking-wider">BPM</span>
                                </div>
                                <div className={clsx("text-2xl font-bold", theme === 'studio' ? 'text-[#FFD700]' : 'text-blue-500')}>{bpm}</div>
                            </div>
                            <div className={clsx("p-4 rounded-lg border transition-colors duration-300", subCardClass)}>
                                <div className="flex items-center gap-2 opacity-60 mb-1">
                                    <Key size={16} />
                                    <span className="text-xs uppercase tracking-wider">调性</span>
                                </div>
                                <div className={clsx("text-2xl font-bold", theme === 'studio' ? 'text-[#FFD700]' : 'text-purple-500')}>{detectedKey || "--"}</div>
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

                        {/* Loudness Accordion */}
                        <div className={clsx("rounded-lg border transition-all duration-300 overflow-hidden", subCardClass)}>
                            <button 
                                onClick={() => setIsLoudnessExpanded(!isLoudnessExpanded)}
                                className="w-full p-4 flex items-center justify-between group hover:bg-white/5 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={clsx("p-2 rounded-full bg-black/20", theme === 'light' && "bg-gray-200")}>
                                        <BarChart2 size={20} className="opacity-70" />
                                    </div>
                                    <div className="text-left">
                                        <div className="text-xs opacity-60 uppercase tracking-wider">Loudness</div>
                                        <div className={clsx("font-bold font-mono", lufs ? "text-green-500" : "opacity-50")}>
                                            {lufs ? `${lufs.toFixed(1)} LUFS` : "Monitor"}
                                        </div>
                                    </div>
                                </div>
                                <div className={clsx("transition-transform duration-300", isLoudnessExpanded ? "rotate-180" : "")}>
                                    <ChevronDown size={16} className="opacity-50" />
                                </div>
                            </button>
                            
                            <div className={clsx(
                                "transition-all duration-300 ease-in-out",
                                isLoudnessExpanded ? "max-h-[300px] opacity-100 border-t border-white/5" : "max-h-0 opacity-0"
                            )}>
                                <div className="p-4 flex justify-center bg-black/20">
                                    <LoudnessMeter 
                                        analyserL={analysers?.left || null} 
                                        analyserR={analysers?.right || null} 
                                        lufsSeries={lufsSeries}
                                        currentTime={currentTime}
                                        integratedLufs={lufs}
                                        momentaryLufs={momentaryLufs}
                                        theme={theme} 
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
          </div>
        )}
        
      </main>
      
      {/* Footer Info - Fixed at bottom right */}
      <div className="fixed bottom-2 right-6 text-xs opacity-60 pointer-events-none select-none font-mono z-[100] text-white mix-blend-difference">
          Version 1.1 - Ike William
      </div>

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
