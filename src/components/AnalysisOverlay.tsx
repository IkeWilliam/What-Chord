import { Loader2, Activity, Music, FileAudio, Zap } from 'lucide-react';
import { clsx } from 'clsx';
import { useEffect, useState } from 'react';

interface AnalysisOverlayProps {
  progress: number;
  status: string;
  theme: 'midnight' | 'studio' | 'light';
}

export function AnalysisOverlay({ progress, status, theme }: AnalysisOverlayProps) {
  const [show, setShow] = useState(false);

  // Delay display to prevent flickering
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), 50);
    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;

  const isDark = theme !== 'light';
  const accentColor = theme === 'studio' ? 'text-[#FFD700]' : 'text-blue-500';
  const barColor = theme === 'studio' ? 'bg-[#FFD700]' : 'bg-blue-600';

  return (
    <div className="absolute inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
      <div className={clsx(
        "w-full max-w-md p-8 rounded-xl border shadow-2xl flex flex-col items-center text-center font-mono",
        isDark ? "bg-[#181818] border-gray-700 text-gray-200" : "bg-white border-gray-200 text-gray-900"
      )}>
        {/* Dynamic Icon */}
        <div className="relative mb-8">
          <div className={clsx("absolute inset-0 blur-2xl opacity-20 animate-pulse", barColor)}></div>
          <Loader2 className={clsx("w-12 h-12 animate-spin mb-2", accentColor)} />
        </div>

        <h2 className="text-xl font-bold mb-6 tracking-tight">正在分析音频数据</h2>

        {/* Progress Bar Track */}
        <div className="w-full h-1 bg-gray-700 rounded-full overflow-hidden mb-3">
          <div 
            className={clsx("h-full transition-all duration-300 ease-out", barColor)}
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Status Text Area */}
        <div className="w-full flex justify-between text-xs opacity-60 mb-8 font-mono">
            <span>{Math.round(progress)}%</span>
            <span className="uppercase tracking-wider">Processing</span>
        </div>

        {/* Real-time Log (Psychological hint to prevent black screen perception) */}
        <div className="w-full bg-black/20 rounded-lg p-3 text-left space-y-2 border border-white/5">
            <div className="flex items-center gap-2 text-xs opacity-50 border-b border-white/5 pb-1 mb-1">
                <Activity size={10} />
                <span>SYSTEM STATUS LOG</span>
            </div>
            <p className={clsx("text-sm transition-all duration-300", accentColor)}>
                {">"} {status}
                <span className="animate-pulse">_</span>
            </p>
        </div>
      </div>
    </div>
  );
}
