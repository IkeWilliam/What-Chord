import { useEffect, useState, useRef } from 'react';
import * as mm from 'music-metadata-browser';
import { Disc, Plus, Image as ImageIcon, Edit } from 'lucide-react';
import { clsx } from 'clsx';

interface CoverArtProps {
  file: File | null;
  className?: string;
}

export function CoverArt({ file, className }: CoverArtProps) {
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) {
      setCoverUrl(null);
      return;
    }

    let isMounted = true;
    setLoading(true);

    const extractCover = async () => {
      try {
        const metadata = await mm.parseBlob(file);
        const picture = metadata.common.picture?.[0];

        if (picture && isMounted) {
          const blob = new Blob([picture.data], { type: picture.format });
          const url = URL.createObjectURL(blob);
          setCoverUrl(url);
        } else if (isMounted) {
          setCoverUrl(null);
        }
      } catch (error) {
        console.error("Failed to extract cover:", error);
        if (isMounted) setCoverUrl(null);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    extractCover();

    return () => {
      isMounted = false;
      if (coverUrl) URL.revokeObjectURL(coverUrl);
    };
  }, [file]);

  const handleAddClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
        const url = URL.createObjectURL(file);
        setCoverUrl(url); // Mock update
        // In real app, we would write this to the audio file tags
    }
  };

  return (
    <div className={clsx(
      "relative overflow-hidden rounded-xl shadow-2xl aspect-square flex items-center justify-center bg-gradient-to-br from-gray-800 to-gray-900 border border-white/10 group",
      className
    )}>
      {loading ? (
        <div className="animate-pulse w-full h-full bg-white/5 flex items-center justify-center">
            <Disc size={32} className="animate-spin opacity-20" />
        </div>
      ) : coverUrl ? (
        <>
            <img 
            src={coverUrl} 
            alt="Album Art" 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
            />
            <div className="absolute inset-0 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] pointer-events-none rounded-xl" />
            
            {/* Edit Overlay */}
            <button 
                onClick={handleAddClick}
                className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white"
            >
                <Edit size={24} className="mb-2" />
                <span className="text-[10px] font-mono uppercase tracking-widest">Change Cover</span>
            </button>
        </>
      ) : (
        <button 
            onClick={handleAddClick}
            className="flex flex-col items-center justify-center opacity-30 hover:opacity-100 transition-opacity text-white w-full h-full"
        >
          <div className="w-12 h-12 rounded-full border-2 border-dashed border-white/30 flex items-center justify-center mb-2 group-hover:border-white/80 transition-colors">
             <Plus size={24} />
          </div>
          <span className="text-[10px] font-mono uppercase tracking-widest">Add Cover</span>
        </button>
      )}
      
      <input 
        type="file" 
        ref={fileInputRef} 
        accept="image/jpeg, image/png" 
        className="hidden" 
        onChange={handleFileChange}
      />
      
      {/* Glossy overlay */}
      <div className="absolute inset-0 bg-gradient-to-tr from-white/5 to-transparent pointer-events-none opacity-50" />
    </div>
  );
}
