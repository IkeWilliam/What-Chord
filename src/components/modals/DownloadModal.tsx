import React from 'react';
import { X, Monitor, Music, Box, Check } from 'lucide-react';
import { clsx } from 'clsx';

interface DownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'midnight' | 'studio' | 'light';
}

export const DownloadModal: React.FC<DownloadModalProps> = ({ isOpen, onClose, theme }) => {
  if (!isOpen) return null;

  const bgClass = {
    midnight: 'bg-[#1E1E1E] text-gray-100 border-gray-700',
    studio: 'bg-[#222222] text-[#CCCCCC] border-[#444444]',
    light: 'bg-white text-gray-900 border-gray-200'
  }[theme];

  const cardClass = {
    midnight: 'bg-[#121212] border-gray-800 hover:border-blue-600',
    studio: 'bg-[#111111] border-[#333333] hover:border-[#FFD700]',
    light: 'bg-gray-50 border-gray-200 hover:border-blue-500'
  }[theme];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className={clsx("relative w-full max-w-3xl rounded-2xl shadow-2xl border p-8 animate-in zoom-in-95 duration-200", bgClass)}>
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/10 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold mb-2">Download What Chord</h2>
          <p className="opacity-60">Choose your installation type for Windows</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Standalone */}
          <div className={clsx("p-6 rounded-xl border-2 transition-all cursor-pointer group relative overflow-hidden", cardClass)}>
            <div className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] font-bold px-3 py-1 rounded-bl-lg">
              RECOMMENDED
            </div>
            <div className="w-16 h-16 rounded-2xl bg-blue-600/20 text-blue-500 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
              <Monitor size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">Pure Standalone</h3>
            <p className="text-sm opacity-60 mb-6 h-10">
              Lightweight, fast, and isolated. Perfect for quick analysis without opening a DAW.
            </p>
            <ul className="space-y-2 mb-8 text-sm opacity-80">
              <li className="flex items-center gap-2"><Check size={14} className="text-green-500" /> Independent .exe Application</li>
              <li className="flex items-center gap-2"><Check size={14} className="text-green-500" /> Fast Startup</li>
              <li className="flex items-center gap-2"><Check size={14} className="text-green-500" /> Auto-Updates</li>
            </ul>
            <button className="w-full py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors">
              Download Installer (65MB)
            </button>
          </div>

          {/* Full Bundle */}
          <div className={clsx("p-6 rounded-xl border-2 transition-all cursor-pointer group", cardClass)}>
            <div className="w-16 h-16 rounded-2xl bg-purple-600/20 text-purple-500 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
              <Box size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">Studio Bundle</h3>
            <p className="text-sm opacity-60 mb-6 h-10">
              Complete integration suite. Includes Standalone app plus VST3 and VST2 plugins.
            </p>
            <ul className="space-y-2 mb-8 text-sm opacity-80">
              <li className="flex items-center gap-2"><Check size={14} className="text-green-500" /> Standalone Application</li>
              <li className="flex items-center gap-2"><Check size={14} className="text-green-500" /> VST3 Plugin (64-bit)</li>
              <li className="flex items-center gap-2"><Check size={14} className="text-green-500" /> VST2 DLL (Legacy Support)</li>
            </ul>
            <button className={clsx("w-full py-3 rounded-lg font-bold transition-colors border", theme === 'light' ? 'border-gray-300 hover:bg-gray-100' : 'border-white/20 hover:bg-white/10')}>
              Download Bundle (120MB)
            </button>
          </div>
        </div>

        <div className="mt-8 text-center text-xs opacity-40">
          Version 1.0.0 • Windows 10/11 (64-bit) • macOS & Linux coming soon
        </div>
      </div>
    </div>
  );
};
