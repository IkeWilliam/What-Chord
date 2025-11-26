import { useState, useEffect } from 'react';
import { Save, RefreshCw, FileText, Tag, Disc, User, Calendar, Music, Hash, Layers } from 'lucide-react';
import { clsx } from 'clsx';
import * as mm from 'music-metadata-browser';

interface MetadataEditorProps {
  file: File;
  theme: 'midnight' | 'studio' | 'light';
  onClose: () => void;
}

interface Metadata {
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  track: { no: number | null; of: number | null };
  disk: { no: number | null; of: number | null };
  comment: string;
}

export function MetadataEditor({ file, theme, onClose }: MetadataEditorProps) {
  const [metadata, setMetadata] = useState<Metadata>({
    title: '',
    artist: '',
    album: '',
    year: '',
    genre: '',
    track: { no: null, of: null },
    disk: { no: null, of: null },
    comment: ''
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadMetadata = async () => {
      setLoading(true);
      try {
        const md = await mm.parseBlob(file);
        setMetadata({
          title: md.common.title || '',
          artist: md.common.artist || '',
          album: md.common.album || '',
          year: md.common.year?.toString() || '',
          genre: md.common.genre?.[0] || '',
          track: md.common.track || { no: null, of: null },
          disk: md.common.disk || { no: null, of: null },
          comment: md.common.comment?.[0] || ''
        });
      } catch (e) {
        console.error("Failed to load metadata", e);
      } finally {
        setLoading(false);
      }
    };
    loadMetadata();
  }, [file]);

  const handleChange = (field: keyof Metadata, value: any) => {
    setMetadata(prev => ({ ...prev, [field]: value }));
  };

  const handleNestedChange = (parent: 'track' | 'disk', field: 'no' | 'of', value: string) => {
    const num = parseInt(value);
    setMetadata(prev => ({
      ...prev,
      [parent]: { ...prev[parent], [field]: isNaN(num) ? null : num }
    }));
  };

  const handleAutoTag = async () => {
    setLoading(true);
    // Mock Auto Tagging
    setTimeout(() => {
      setMetadata(prev => ({
        ...prev,
        title: prev.title || "Detected Title",
        artist: prev.artist || "Detected Artist",
        album: prev.album || "Detected Album",
        year: prev.year || "2023",
        genre: prev.genre || "Electronic"
      }));
      setLoading(false);
      alert("已从在线数据库(MusicBrainz)获取标签信息 (Mock)");
    }, 1500);
  };

  const handleSave = async () => {
    setSaving(true);
    // Mock Saving
    setTimeout(() => {
      setSaving(false);
      alert("元数据已保存到文件 (Mock)");
      onClose();
    }, 1000);
  };

  const handleRename = () => {
    if (metadata.artist && metadata.title) {
        alert(`文件将重命名为: ${metadata.artist} - ${metadata.title}.${file.name.split('.').pop()} (Mock)`);
    } else {
        alert("需要艺术家和标题才能重命名");
    }
  };

  const inputClass = clsx(
    "w-full px-3 py-2 rounded border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors",
    theme === 'light' 
      ? "bg-white border-gray-300 text-gray-900" 
      : "bg-black/20 border-white/10 text-white placeholder-white/30"
  );

  const labelClass = "block text-xs font-medium opacity-60 mb-1 uppercase tracking-wider";

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <h3 className="font-bold flex items-center gap-2">
          <Tag size={18} className="text-blue-500" />
          元数据编辑器
        </h3>
        <div className="flex gap-2">
            <button 
                onClick={handleAutoTag}
                disabled={loading}
                className="p-2 rounded hover:bg-white/10 text-blue-400 hover:text-blue-300 transition-colors"
                title="自动补全标签"
            >
                <RefreshCw size={16} className={clsx(loading && "animate-spin")} />
            </button>
        </div>
      </div>

      <div className="space-y-4">
        <div>
            <label className={labelClass}>标题 (Title)</label>
            <div className="relative">
                <Music size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
                <input 
                    type="text" 
                    value={metadata.title} 
                    onChange={e => handleChange('title', e.target.value)}
                    className={clsx(inputClass, "pl-9")}
                    placeholder="Track Title"
                />
            </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
            <div>
                <label className={labelClass}>艺术家 (Artist)</label>
                <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
                    <input 
                        type="text" 
                        value={metadata.artist} 
                        onChange={e => handleChange('artist', e.target.value)}
                        className={clsx(inputClass, "pl-9")}
                        placeholder="Artist Name"
                    />
                </div>
            </div>
            <div>
                <label className={labelClass}>专辑 (Album)</label>
                <div className="relative">
                    <Disc size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
                    <input 
                        type="text" 
                        value={metadata.album} 
                        onChange={e => handleChange('album', e.target.value)}
                        className={clsx(inputClass, "pl-9")}
                        placeholder="Album Name"
                    />
                </div>
            </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
            <div>
                <label className={labelClass}>年份 (Year)</label>
                <div className="relative">
                    <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
                    <input 
                        type="text" 
                        value={metadata.year} 
                        onChange={e => handleChange('year', e.target.value)}
                        className={clsx(inputClass, "pl-9")}
                        placeholder="YYYY"
                    />
                </div>
            </div>
            <div className="col-span-2">
                <label className={labelClass}>流派 (Genre)</label>
                <div className="relative">
                    <Hash size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-40" />
                    <input 
                        type="text" 
                        value={metadata.genre} 
                        onChange={e => handleChange('genre', e.target.value)}
                        className={clsx(inputClass, "pl-9")}
                        placeholder="Genre"
                    />
                </div>
            </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
            <div>
                <label className={labelClass}>音轨号 (Track)</label>
                <div className="flex items-center gap-2">
                    <input 
                        type="number" 
                        value={metadata.track.no || ''} 
                        onChange={e => handleNestedChange('track', 'no', e.target.value)}
                        className={inputClass}
                        placeholder="1"
                    />
                    <span className="opacity-40">/</span>
                    <input 
                        type="number" 
                        value={metadata.track.of || ''} 
                        onChange={e => handleNestedChange('track', 'of', e.target.value)}
                        className={inputClass}
                        placeholder="12"
                    />
                </div>
            </div>
            <div>
                <label className={labelClass}>光盘号 (Disk)</label>
                <div className="flex items-center gap-2">
                    <input 
                        type="number" 
                        value={metadata.disk.no || ''} 
                        onChange={e => handleNestedChange('disk', 'no', e.target.value)}
                        className={inputClass}
                        placeholder="1"
                    />
                    <span className="opacity-40">/</span>
                    <input 
                        type="number" 
                        value={metadata.disk.of || ''} 
                        onChange={e => handleNestedChange('disk', 'of', e.target.value)}
                        className={inputClass}
                        placeholder="1"
                    />
                </div>
            </div>
        </div>

        <div>
            <label className={labelClass}>注释 (Comment)</label>
            <textarea 
                value={metadata.comment} 
                onChange={e => handleChange('comment', e.target.value)}
                className={clsx(inputClass, "h-20 resize-none")}
                placeholder="Add comments..."
            />
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t border-white/10">
        <button 
            onClick={handleRename}
            className="flex-1 py-2 px-4 rounded bg-white/5 hover:bg-white/10 transition-colors text-sm font-medium flex items-center justify-center gap-2"
        >
            <FileText size={16} />
            重命名文件
        </button>
        <button 
            onClick={handleSave}
            disabled={saving}
            className="flex-1 py-2 px-4 rounded bg-blue-600 hover:bg-blue-700 transition-colors text-white text-sm font-medium flex items-center justify-center gap-2 shadow-lg shadow-blue-900/20"
        >
            {saving ? (
                <RefreshCw size={16} className="animate-spin" />
            ) : (
                <Save size={16} />
            )}
            保存更改
        </button>
      </div>
      
      <div className="text-center">
        <button onClick={onClose} className="text-xs opacity-40 hover:opacity-100 hover:underline">
            返回详情页
        </button>
      </div>
    </div>
  );
}
