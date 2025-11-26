import React from 'react';
import { clsx } from 'clsx';

interface PianoDisplayProps {
  activeNotes: string[]; // e.g. ["C4", "E4", "G4"]
  theme: 'midnight' | 'studio' | 'light';
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const PianoDisplay: React.FC<PianoDisplayProps> = ({ activeNotes, theme }) => {
  const startOctave = 3;
  const octaves = 2;
  const totalKeys = octaves * 12;

  // Theme styles
  const styles = {
    midnight: {
      whiteKey: 'bg-white border-gray-300',
      blackKey: 'bg-black border-gray-800',
      active: 'bg-blue-600 !border-blue-700 shadow-[0_0_15px_rgba(37,99,235,0.6)]',
      container: 'bg-[#1E1E1E] border-gray-800'
    },
    studio: {
      whiteKey: 'bg-[#CCCCCC] border-[#444444]',
      blackKey: 'bg-[#111111] border-[#222222]',
      active: 'bg-[#FFD700] !border-[#FFD700] shadow-[0_0_15px_rgba(255,215,0,0.6)]', // Gold
      container: 'bg-[#222222] border-[#444444]'
    },
    light: {
      whiteKey: 'bg-white border-gray-300',
      blackKey: 'bg-black border-gray-600',
      active: 'bg-blue-600 !border-blue-700 shadow-[0_0_15px_rgba(37,99,235,0.4)]',
      container: 'bg-white border-gray-200'
    }
  };

  const currentStyle = styles[theme];

  // Helper to check if a note is active
  const isNoteActive = (noteName: string, octave: number) => {
    const fullName = `${noteName}${octave}`;
    // Check exact match (C4) or just note name match (C) if we want generic highlighting
    // The input activeNotes usually has octaves (C4), so we check that.
    return activeNotes.includes(fullName);
  };

  return (
    <div className={clsx("w-full p-4 rounded-xl shadow-lg border mt-6 transition-colors duration-300", currentStyle.container)}>
      <div className="flex items-center justify-between mb-4">
        <h3 className={clsx("text-sm font-bold uppercase tracking-wider", theme === 'light' ? 'text-gray-600' : 'text-gray-400')}>
          当前和弦构成音 (Chord Notes)
        </h3>
        <div className={clsx("text-sm font-mono", theme === 'studio' ? 'text-[#FFD700]' : 'text-blue-500')}>
          {activeNotes.join(' - ')}
        </div>
      </div>
      
      <div className="relative h-32 flex justify-center select-none overflow-hidden rounded-b-lg bg-black/5">
        <div className="relative inline-flex">
            {/* Render White Keys */}
            {Array.from({ length: octaves * 7 }).map((_, i) => {
                const octave = Math.floor(i / 7) + startOctave;
                const noteIdx = [0, 2, 4, 5, 7, 9, 11][i % 7]; // Indices of white keys in NOTES
                const noteName = NOTES[noteIdx];
                const isActive = isNoteActive(noteName, octave);
                
                return (
                    <div key={`white-${i}`} className={clsx(
                        "w-10 h-full border-l border-b border-r border-gray-400/50 rounded-b-md relative z-0 flex items-end justify-center pb-2",
                        currentStyle.whiteKey,
                        isActive && currentStyle.active
                    )}>
                        <span className={clsx("text-[10px] font-medium", isActive ? "text-white" : "text-gray-400")}>
                            {noteName}{octave}
                        </span>
                    </div>
                );
            })}
            
            {/* Render Black Keys (Absolute positioning relative to the inline-flex container) */}
            {Array.from({ length: octaves * 7 }).map((_, i) => {
                const noteInOctave = i % 7; // 0..6 (C, D, E, F, G, A, B)
                if (noteInOctave === 2 || noteInOctave === 6) return null; // No black key after E (2) and B (6)
                
                const octave = Math.floor(i / 7) + startOctave;
                const noteIdx = [1, 3, -1, 6, 8, 10, -1][noteInOctave];
                const noteName = NOTES[noteIdx];
                const isActive = isNoteActive(noteName, octave);
                
                // Position calculation:
                // Each white key is 2.5rem (w-10).
                // Black key center is at (i + 1) * 2.5rem
                // Black key width is 1.5rem (w-6)
                // Left = (i + 1) * 2.5 - 0.75
                
                const left = (i + 1) * 2.5 - 0.75; 
                
                return (
                    <div key={`black-${i}`} 
                        className={clsx(
                            "absolute w-6 h-20 rounded-b-md z-10 border border-gray-900/50 shadow-md transition-colors duration-100",
                            currentStyle.blackKey,
                            isActive && currentStyle.active
                        )}
                        style={{ left: `${left}rem` }}
                    >
                    </div>
                );
            })}
        </div>
      </div>
    </div>
  );
};
