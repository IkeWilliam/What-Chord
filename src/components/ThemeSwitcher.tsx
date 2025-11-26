import React from 'react';
import { clsx } from 'clsx';
import { Palette } from 'lucide-react';

interface ThemeSwitcherProps {
  currentTheme: 'midnight' | 'studio' | 'light';
  onThemeChange: (theme: 'midnight' | 'studio' | 'light') => void;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ currentTheme, onThemeChange }) => {
  return (
    <div className="flex items-center gap-2 bg-black/20 p-1 rounded-lg backdrop-blur-sm">
      <div className="px-2 text-gray-400">
        <Palette size={16} />
      </div>
      <button
        onClick={() => onThemeChange('midnight')}
        className={clsx(
          "px-3 py-1 text-xs font-medium rounded-md transition-all",
          currentTheme === 'midnight' 
            ? "bg-blue-600 text-white shadow-sm" 
            : "text-gray-400 hover:text-white hover:bg-white/10"
        )}
      >
        Pro Dark
      </button>
      <button
        onClick={() => onThemeChange('studio')}
        className={clsx(
          "px-3 py-1 text-xs font-medium rounded-md transition-all",
          currentTheme === 'studio' 
            ? "bg-[#FFD700] text-black shadow-sm" 
            : "text-gray-400 hover:text-white hover:bg-white/10"
        )}
      >
        Classic Gold
      </button>
      <button
        onClick={() => onThemeChange('light')}
        className={clsx(
          "px-3 py-1 text-xs font-medium rounded-md transition-all",
          currentTheme === 'light' 
            ? "bg-white text-black shadow-sm" 
            : "text-gray-400 hover:text-white hover:bg-white/10"
        )}
      >
        Light
      </button>
    </div>
  );
};
