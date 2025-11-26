import React, { useEffect, useRef } from 'react';
import { clsx } from 'clsx';

interface LoudnessMeterProps {
  analyserL: AnalyserNode | null;
  analyserR: AnalyserNode | null;
  lufsSeries: {time: number, value: number}[];
  currentTime: number;
  integratedLufs: number;
  momentaryLufs: number;
  theme: 'midnight' | 'studio' | 'light';
}

export const LoudnessMeter: React.FC<LoudnessMeterProps> = ({ 
    analyserL, 
    analyserR, 
    lufsSeries, 
    currentTime,
    integratedLufs,
    momentaryLufs,
    theme 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();

  // Draw Loop
  useEffect(() => {
    if (!canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      
      // Clear
      ctx.fillStyle = theme === 'studio' ? '#111' : '#001a33';
      ctx.fillRect(0, 0, w, h);

      // --- 1. Draw LUFS History Graph (Background) ---
      const timeWindow = 10; // seconds visible
      const pxPerSec = w / timeWindow;
      const startTime = currentTime - timeWindow;
      const endTime = currentTime;

      // Grid lines
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1;
      ctx.beginPath();
      // Horizontal dB lines
      [-6, -9, -14, -18, -23].forEach(db => {
          const y = mapDbToY(db, h);
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
      });
      ctx.stroke();

      // Draw Series
      if (lufsSeries && lufsSeries.length > 0) {
          ctx.beginPath();
          ctx.strokeStyle = theme === 'studio' ? '#00ff00' : '#00ccff';
          ctx.lineWidth = 2;

          let started = false;
          
          for (let i = 0; i < lufsSeries.length; i++) {
              const p = lufsSeries[i];
              if (p.time < startTime) continue;
              if (p.time > endTime) break;

              const x = (p.time - startTime) * pxPerSec;
              const y = mapDbToY(p.value, h);

              if (!started) {
                  ctx.moveTo(x, y);
                  started = true;
              } else {
                  ctx.lineTo(x, y);
              }
          }
          ctx.stroke();
          
          // Fill below
          if (started) {
              ctx.lineTo((Math.min(endTime, lufsSeries[lufsSeries.length-1].time) - startTime) * pxPerSec, h);
              ctx.lineTo((Math.max(startTime, lufsSeries[0].time) - startTime) * pxPerSec, h);
              ctx.fillStyle = theme === 'studio' ? 'rgba(0, 255, 0, 0.1)' : 'rgba(0, 204, 255, 0.1)';
              ctx.fill();
          }
      }

      // --- 2. Draw Meters (Right Side Overlay) ---
      const meterWidth = 60;
      const meterX = w - meterWidth;
      
      // Background for meters
      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.fillRect(meterX, 0, meterWidth, h);
      
      // Draw Momentary Bar
      const momY = mapDbToY(momentaryLufs, h);
      const momHeight = h - momY;
      
      // Gradient for meter
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, '#00ccff'); // Low
      grad.addColorStop(0.6, '#00ff00'); // Target
      grad.addColorStop(0.8, '#ffff00'); // Warning
      grad.addColorStop(1, '#ff0000'); // Clip

      ctx.fillStyle = grad;
      ctx.fillRect(meterX + 20, momY, 20, momHeight);

      // Draw Integrated Line (Target)
      const intY = mapDbToY(integratedLufs, h);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(meterX, intY);
      ctx.lineTo(meterX + 10, intY - 4);
      ctx.lineTo(meterX + 10, intY + 4);
      ctx.fill();

      // Text Values
      ctx.fillStyle = '#fff';
      ctx.font = '10px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${momentaryLufs.toFixed(1)} M`, meterX + 55, momY > 20 ? momY : 20);
      ctx.fillText(`${integratedLufs.toFixed(1)} I`, meterX + 55, intY > 20 ? intY : 20);

      requestRef.current = requestAnimationFrame(draw);
    };

    requestRef.current = requestAnimationFrame(draw);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [lufsSeries, currentTime, momentaryLufs, integratedLufs, theme]);

  return (
    <div className={clsx(
        "w-full rounded-lg border p-0 overflow-hidden relative transition-colors duration-300",
        theme === 'midnight' ? 'bg-[#121212] border-gray-800' : 
        theme === 'studio' ? 'bg-[#111] border-[#333]' : 
        'bg-white border-gray-200'
    )}>
      <canvas 
        ref={canvasRef} 
        width={600} 
        height={160} 
        className="w-full h-full block"
      />
      <div className="absolute top-2 left-2 text-[10px] font-bold opacity-60 uppercase tracking-wider pointer-events-none text-white mix-blend-difference">
        Loudness History (LUFS)
      </div>
    </div>
  );
};

function mapDbToY(db: number, height: number) {
    const minDb = -60;
    const maxDb = 0; // Youlean usually goes up to +3 or so, but 0 is standard full scale
    const range = maxDb - minDb;
    const clamped = Math.max(minDb, Math.min(maxDb, db));
    const percent = (clamped - minDb) / range;
    return height - (percent * height);
}
