import { X } from 'lucide-react';
import { clsx } from 'clsx';
import { LoudnessMeter } from '../LoudnessMeter';

interface LoudnessModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'midnight' | 'studio' | 'light';
  analyserL: AnalyserNode | null;
  analyserR: AnalyserNode | null;
  lufs: number;
  momentaryLufs: number;
}

export function LoudnessModal({ isOpen, onClose, theme, analyserL, analyserR, lufs, momentaryLufs }: LoudnessModalProps) {
  if (!isOpen) return null;

  const bgClass = {
    midnight: 'bg-[#1E1E1E] text-gray-100 border-gray-700',
    studio: 'bg-[#222222] text-[#CCCCCC] border-[#444444]',
    light: 'bg-white text-gray-900 border-gray-200'
  }[theme];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className={clsx(
        "w-full max-w-2xl p-6 rounded-xl shadow-2xl border relative animate-in zoom-in-95 duration-200",
        bgClass
      )}>
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/10 transition-colors opacity-60 hover:opacity-100"
        >
          <X size={20} />
        </button>

        <h2 className="text-2xl font-bold mb-6">Loudness Monitor</h2>

        <div className="grid grid-cols-2 gap-6 mb-8">
            <div className="p-4 rounded-lg bg-black/20 border border-white/5">
                <div className="text-sm opacity-50 mb-1">Integrated LUFS</div>
                <div className="text-4xl font-bold text-green-500 font-mono">
                    {lufs ? lufs.toFixed(1) : "--"}
                </div>
            </div>
            <div className="p-4 rounded-lg bg-black/20 border border-white/5">
                <div className="text-sm opacity-50 mb-1">Momentary LUFS</div>
                <div className={clsx("text-4xl font-bold font-mono", momentaryLufs > -3 ? "text-red-500" : "text-blue-400")}>
                    {momentaryLufs > -100 ? momentaryLufs.toFixed(1) : "--"}
                </div>
            </div>
        </div>

        <div className="h-64 bg-black/40 rounded-lg border border-white/5 p-4 flex items-center justify-center">
             <LoudnessMeter 
                analyserL={analyserL} 
                analyserR={analyserR} 
                theme={theme} 
            />
        </div>
        
        <div className="mt-4 text-xs opacity-40 text-center">
            Standard: ITU-R BS.1770-4 | Target: -14 LUFS (Streaming)
        </div>
      </div>
    </div>
  );
}
