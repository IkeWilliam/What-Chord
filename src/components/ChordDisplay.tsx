import React, { useEffect, useRef } from 'react';
import { ChordEvent, WaveformBands } from '../utils/audioAnalysis';
import { motion } from 'framer-motion';

interface ChordDisplayProps {
  chords: ChordEvent[];
  waveform: WaveformBands | null;
  duration: number;
  currentTime: number;
  bpm: number;
  theme: 'midnight' | 'studio' | 'light';
  onSeek: (time: number) => void;
}

const CHORD_COLORS = [
  'rgba(255, 100, 100, 0.6)', // Red
  'rgba(255, 180, 100, 0.6)', // Orange
  'rgba(255, 255, 100, 0.6)', // Yellow
  'rgba(100, 255, 100, 0.6)', // Green
  'rgba(100, 255, 255, 0.6)', // Cyan
  'rgba(100, 100, 255, 0.6)', // Blue
  'rgba(255, 100, 255, 0.6)', // Magenta
  'rgba(200, 100, 255, 0.6)', // Purple
];

export const ChordDisplay: React.FC<ChordDisplayProps> = ({ chords, waveform, duration, currentTime, bpm, theme, onSeek }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Find current chord
  const currentChord = chords.find(
    c => currentTime >= c.time && currentTime < c.time + c.duration
  );

  // Theme Colors
  const themeColors = {
    midnight: {
      bg: '#121212',
      grid: 'rgba(255, 255, 255, 0.2)',
      text: '#AAAAAA',
      low: '#00CCFF',
      mid: '#FF8800',
      high: '#FFFFFF',
      composite: 'screen' as GlobalCompositeOperation
    },
    studio: {
      bg: '#1E1E1E',
      grid: 'rgba(255, 255, 255, 0.1)',
      text: '#CCCCCC',
      low: '#A0A0A0', // Dark Gray
      mid: '#FFD700', // Gold
      high: '#FFFFFF',
      composite: 'source-over' as GlobalCompositeOperation
    },
    light: {
      bg: '#FFFFFF',
      grid: 'rgba(0, 0, 0, 0.1)',
      text: '#666666',
      low: '#007AFF',
      mid: '#00C7BE',
      high: '#32ADE6',
      composite: 'multiply' as GlobalCompositeOperation // Darken for light bg? Or just source-over
    }
  };

  const currentStyle = themeColors[theme];

  // Draw Waveform
  useEffect(() => {
    if (!canvasRef.current || !waveform) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const waveHeight = height * 0.88; 
    const chordHeight = height * 0.12; 
    
    // Background
    ctx.fillStyle = currentStyle.bg;
    ctx.fillRect(0, 0, width, height);

    // Draw Grid
    if (bpm > 0 && duration > 0) {
        const secondsPerBeat = 60 / bpm;
        const pixelsPerSecond = width / duration;
        const beatWidth = secondsPerBeat * pixelsPerSecond;
        
        ctx.lineWidth = 1;
        const totalBeats = Math.floor(duration / secondsPerBeat);
        
        for (let i = 0; i <= totalBeats; i++) {
            const x = i * beatWidth;
            
            if (i % 16 === 0) {
                ctx.strokeStyle = theme === 'light' ? 'rgba(0,0,0,0.3)' : 'rgba(255, 255, 255, 0.5)';
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, waveHeight);
                ctx.stroke();
                
                // Time Label
                const time = i * secondsPerBeat;
                const m = Math.floor(time / 60);
                const s = Math.floor(time % 60).toString().padStart(2, '0');
                ctx.fillStyle = currentStyle.text;
                ctx.font = '10px sans-serif'; // System font
                ctx.fillText(`${m}:${s}`, x + 4, 12);

            } else if (i % 4 === 0) {
                ctx.strokeStyle = currentStyle.grid;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, waveHeight);
                ctx.stroke();
                
                // Bar Number
                const barNum = Math.floor(i / 4) + 1;
                ctx.fillStyle = currentStyle.text;
                ctx.font = '10px sans-serif';
                ctx.fillText(`${barNum}`, x + 4, waveHeight - 4);
            }
        }
    }

    // Draw Waveform
    ctx.globalCompositeOperation = currentStyle.composite;
    const amp = waveHeight / 2;
    const len = waveform.low.length;
    
    // Low
    ctx.fillStyle = currentStyle.low;
    ctx.beginPath();
    for (let i = 0; i < width; i++) {
        const idx = Math.floor(i * (len / width));
        const val = waveform.low[idx] * 0.8;
        ctx.fillRect(i, amp - val * amp, 1, val * amp * 2);
    }
    
    // Mid
    ctx.fillStyle = currentStyle.mid;
    ctx.beginPath();
    for (let i = 0; i < width; i++) {
        const idx = Math.floor(i * (len / width));
        const val = waveform.mid[idx] * 0.6;
        ctx.fillRect(i, amp - val * amp * 0.6, 1, val * amp * 1.2);
    }
    
    // High
    ctx.fillStyle = currentStyle.high;
    ctx.beginPath();
    for (let i = 0; i < width; i++) {
        const idx = Math.floor(i * (len / width));
        const val = waveform.high[idx] * 0.4;
        ctx.fillRect(i, amp - val * amp * 0.4, 1, val * amp * 0.8);
    }
    
    ctx.globalCompositeOperation = 'source-over';

    // Draw Chord Strip
    const chordY = waveHeight;
    
    chords.forEach((chord, idx) => {
        const startX = (chord.time / duration) * width;
        const w = (chord.duration / duration) * width;
        
        const colorIdx = (chord.root.charCodeAt(0) + idx) % CHORD_COLORS.length;
        ctx.fillStyle = CHORD_COLORS[colorIdx];
        
        ctx.fillRect(startX, chordY, w, chordHeight);
        
        if (w > 20) {
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(chord.chord, startX + w / 2, chordY + chordHeight / 2);
        }
        
        ctx.strokeStyle = 'rgba(0,0,0,0.1)';
        ctx.beginPath();
        ctx.moveTo(startX, chordY);
        ctx.lineTo(startX, height);
        ctx.stroke();
    });

  }, [waveform, bpm, duration, chords, theme]);

  const containerClass = {
    midnight: 'bg-[#1E1E1E] border-gray-800',
    studio: 'bg-[#222222] border-[#444444]',
    light: 'bg-white border-gray-200'
  }[theme];

  const titleColor = {
    midnight: 'text-white',
    studio: 'text-[#CCCCCC]',
    light: 'text-gray-800'
  }[theme];

  const chordColor = {
    midnight: 'text-blue-400',
    studio: 'text-[#FFD700]',
    light: 'text-blue-600'
  }[theme];

  return (
    <div className={`w-full rounded-xl shadow-lg border p-6 mt-6 transition-colors duration-300 ${containerClass}`}>
      <div className="flex items-center justify-between mb-4">
        <h2 className={`text-xl font-bold ${titleColor}`}>波形分析 (Waveform)</h2>
        <div className={`text-3xl font-mono font-bold ${chordColor}`}>
          {currentChord ? currentChord.chord : '--'}
        </div>
      </div>

      <div className="relative w-full aspect-[32/9] bg-black/10 rounded-lg overflow-hidden cursor-pointer border border-gray-700/20"
           onClick={(e) => {
             const rect = e.currentTarget.getBoundingClientRect();
             const x = e.clientX - rect.left;
             const percent = x / rect.width;
             onSeek(percent * duration);
           }}
      >
        {/* Waveform Canvas */}
        <canvas 
          ref={canvasRef} 
          width={1280} 
          height={360} 
          className="absolute inset-0 w-full h-full"
        />
        
        {/* Played Area Overlay (Gray out) */}
        <div 
            className="absolute top-0 left-0 h-full bg-black/40 pointer-events-none transition-all duration-100 ease-linear"
            style={{ width: `${(currentTime / (duration || 1)) * 100}%` }}
        />
        
        {/* Playhead */}
        <motion.div 
          className={`absolute top-0 bottom-0 w-0.5 z-20 pointer-events-none ${theme === 'studio' ? 'bg-[#FFD700]' : 'bg-white'}`}
          style={{
            left: `${(currentTime / (duration || 1)) * 100}%`
          }}
          animate={{ left: `${(currentTime / (duration || 1)) * 100}%` }}
          transition={{ type: "tween", ease: "linear", duration: 0.1 }}
        >
            <div className={`absolute -top-1 -left-1.5 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] ${theme === 'studio' ? 'border-t-[#FFD700]' : 'border-t-white'}`}></div>
        </motion.div>
      </div>
      
      <div className={`mt-4 grid grid-cols-2 gap-4 text-sm ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>
        <div>
          <span className="font-semibold opacity-80">时间:</span> {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
        </div>
        <div className="text-right">
          <span className="font-semibold opacity-80">BPM:</span> {bpm}
        </div>
      </div>
    </div>
  );
};
