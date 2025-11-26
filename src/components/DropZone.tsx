import React, { useCallback } from 'react';
import { Upload, Music } from 'lucide-react';
import { clsx } from 'clsx';

interface DropZoneProps {
  onFileAccepted: (file: File) => void;
  isAnalyzing: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({ onFileAccepted, isAnalyzing }) => {
  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (isAnalyzing) return;

      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        const file = files[0];
        if (file.type.startsWith('audio/')) {
          onFileAccepted(file);
        } else {
          alert('Please drop an audio file');
        }
      }
    },
    [onFileAccepted, isAnalyzing]
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFileAccepted(e.target.files[0]);
    }
  };

  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      className={clsx(
        "w-full h-64 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-all duration-200 cursor-pointer",
        isAnalyzing 
          ? "border-gray-300 bg-gray-50 cursor-wait" 
          : "border-blue-400 bg-blue-50 hover:bg-blue-100 hover:border-blue-500"
      )}
      onClick={() => !isAnalyzing && document.getElementById('file-input')?.click()}
    >
      <input
        type="file"
        id="file-input"
        className="hidden"
        accept="audio/*"
        onChange={handleFileSelect}
        disabled={isAnalyzing}
      />
      
      {isAnalyzing ? (
        <div className="flex flex-col items-center animate-pulse">
          <Music className="w-12 h-12 text-gray-400 mb-4" />
          <p className="text-gray-500 font-medium">Analyzing Audio...</p>
        </div>
      ) : (
        <div className="flex flex-col items-center">
          <Upload className="w-12 h-12 text-blue-500 mb-4" />
          <p className="text-lg font-medium text-gray-700">Drag & Drop Audio File</p>
          <p className="text-sm text-gray-500 mt-2">or click to browse</p>
          <p className="text-xs text-gray-400 mt-4">Supports MP3, WAV, OGG</p>
        </div>
      )}
    </div>
  );
};
