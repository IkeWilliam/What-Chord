import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';

interface VolumeControlProps {
  volume: number;
  onVolumeChange: (volume: number) => void;
  theme: 'midnight' | 'studio' | 'light';
}

export const VolumeControl: React.FC<VolumeControlProps> = ({ volume, onVolumeChange, theme }) => {
  const isMuted = volume === 0;
  
  const accentColor = theme === 'studio' ? '#FFD700' : theme === 'light' ? '#007AFF' : '#0088FF';
  const textColor = theme === 'light' ? 'text-gray-600' : 'text-gray-400';

  return (
    <div className="flex items-center gap-2 w-32">
      <button 
        onClick={() => onVolumeChange(isMuted ? 1 : 0)}
        className={textColor}
      >
        {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
        className="w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-current"
        style={{ accentColor }}
      />
    </div>
  );
};
