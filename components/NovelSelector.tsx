import React, { useState, useEffect } from 'react';
import { getNovels, createNovel, listenToNovelsRealtime } from '../services/firestoreService';
import { Novel } from '../types';
import { Book, Plus, Loader2, AlertTriangle } from 'lucide-react';
import { auth } from '../services/firebase';
import { onAuthStateChanged } from 'firebase/auth';

interface NovelSelectorProps {
  currentNovelId: string;
  onSelectNovel: (id: string, isAutoInit?: boolean) => void;
}

export const NovelSelector: React.FC<NovelSelectorProps> = ({ currentNovelId, onSelectNovel }) => {
  const [novels, setNovels] = useState<Novel[]>([]);
  const [loading, setLoading] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsubNovels: (() => void) | null = null;
    const unsub = onAuthStateChanged(auth, (user) => {
      setIsSignedIn(!!user);
      if (unsubNovels) {
        unsubNovels();
        unsubNovels = null;
      }
      if (user) {
        fetchNovels();
        unsubNovels = listenToNovelsRealtime((liveNovels) => {
          setNovels(liveNovels);
          if (liveNovels.length > 0 && !currentNovelId) {
            onSelectNovel(liveNovels[0].id, true);
          }
        });
      } else {
        setNovels([]);
        setError(null);
      }
    });
    return () => {
      unsub();
      if (unsubNovels) unsubNovels();
    };
  }, []);

  const fetchNovels = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getNovels();
      setNovels(data);
      if (data.length > 0 && !currentNovelId) {
        onSelectNovel(data[0].id, true);
      }
    } catch (e: any) {
      console.error(e);
      let errMsg = 'Lỗi tải truyện';
      try {
        const parsed = JSON.parse(e.message);
        if (parsed.error) {
          errMsg = parsed.error;
        }
      } catch (_) {
        errMsg = e.message || 'Lỗi tải truyện';
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    const name = prompt('Nhập tên truyện mới:');
    if (!name || !name.trim()) return;
    const id = Date.now().toString();
    try {
      setLoading(true);
      setError(null);
      const newNovel = await createNovel(id, name.trim());
      setNovels(prev => [...prev, newNovel]);
      onSelectNovel(newNovel.id);
    } catch (e: any) {
      console.error(e);
      let errMsg = 'Lỗi tạo truyện';
      try {
        const parsed = JSON.parse(e.message);
        if (parsed.error) {
          errMsg = parsed.error;
        }
      } catch (_) {
        errMsg = e.message || 'Lỗi tạo truyện';
      }
      alert(`Không thể tạo truyện: ${errMsg}`);
    } finally {
      setLoading(false);
    }
  };

  if (!isSignedIn) return null;

  return (
    <div className="flex items-center gap-1 shrink-0">
      <div className="flex items-center gap-1 bg-white/10 hover:bg-white/15 rounded-lg border border-white/15 px-1.5 sm:px-2.5 transition-colors h-8 shrink-0">
        <Book size={13} className="text-[#F3D598] shrink-0" />
        {loading ? (
          <Loader2 size={12} className="animate-spin text-[#D7CCC8]" />
        ) : (
          <select 
            value={currentNovelId || ''} 
            onChange={(e) => onSelectNovel(e.target.value)}
            className="bg-transparent text-[#FBF6EC] font-medium text-[10px] sm:text-[11px] outline-none max-w-[54px] sm:max-w-[135px] md:max-w-[175px] truncate cursor-pointer"
            title="Chọn bộ truyện để edit & đồng bộ"
          >
            <option value="" disabled className="text-black bg-white">-- Chọn truyện --</option>
            {novels.map(n => (
              <option key={n.id} value={n.id} className="text-black bg-white">{n.name}</option>
            ))}
          </select>
        )}
        <button 
          onClick={handleCreate} 
          className="text-[#E6D9C7]/80 hover:text-[#F3D598] p-0.5 rounded transition-colors cursor-pointer" 
          title="Tạo truyện mới"
        >
          <Plus size={12} />
        </button>
      </div>
      {error && (
        <span 
          className="text-[9px] text-red-700 font-bold bg-red-100 border border-red-200 px-1.5 py-0.5 rounded-md cursor-pointer flex items-center gap-1" 
          title={`${error} - Bấm để tải lại`}
          onClick={fetchNovels}
        >
          <AlertTriangle size={10} /> Lỗi
        </span>
      )}
    </div>
  );
};
