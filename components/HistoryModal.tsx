import React, { useState, useMemo } from 'react';
import { HistoryItem } from '../types';
import { X, Search, Clock, Trash2, RotateCcw, Calendar } from 'lucide-react';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: HistoryItem[];
  onSelect: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
  history,
  onSelect,
  onDelete,
  onClearAll
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  // 1. FILTER & SORT
  const filteredHistory = useMemo(() => {
    if (!history || !Array.isArray(history)) return [];

    return history.filter(item => {
      if (!item || !item.result) return false;
      
      const term = searchTerm.toLowerCase();
      const source = (item.sourceText || '').toLowerCase();
      const result = (item.result.naturalTranslation || '').toLowerCase();
      
      return source.includes(term) || result.includes(term);
    }).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [history, searchTerm]);

  // 2. GROUP BY DATE
  const groupedHistory = useMemo(() => {
    const groups: { [key: string]: HistoryItem[] } = {};
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const todayStr = today.toDateString();
    const yesterdayStr = yesterday.toDateString();

    filteredHistory.forEach(item => {
      if (!item.timestamp) return;
      
      let date: Date;
      try {
        date = new Date(item.timestamp);
        if (isNaN(date.getTime())) return;
      } catch (e) {
        return;
      }

      const dateStr = date.toDateString();
      
      let dateLabel = date.toLocaleDateString('vi-VN');
      if (dateStr === todayStr) dateLabel = 'Hôm nay';
      else if (dateStr === yesterdayStr) dateLabel = 'Hôm qua';

      if (!groups[dateLabel]) groups[dateLabel] = [];
      groups[dateLabel].push(item);
    });
    return groups;
  }, [filteredHistory]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B110D]/55 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-2xl shadow-[0_24px_60px_-15px_rgba(27,17,13,0.45)] w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
        
        {/* Header */}
        <div className="px-5 py-3.5 flex justify-between items-center bg-[#2B1D18] text-[#FBF6EC]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Clock size={16} className="text-[#F3D598]" />
            </div>
            <h2 className="font-editorial text-lg font-semibold">Lịch Sử Dịch Thuật</h2>
          </div>
          <button 
            onClick={onClose}
            className="text-[#C8BCB3] hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-3.5 border-b border-[#DED5C9] bg-[#EFE9DE]">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9C8A80]" />
            <input 
              type="text" 
              placeholder="Tìm kiếm trong lịch sử..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-[#FFFEFA] border border-[#DED5C9] rounded-lg focus:border-[#8F5E24] focus:ring-1 focus:ring-[#8F5E24] outline-none transition-all text-[#2B1D18] placeholder:text-[#B5A89F]"
            />
          </div>
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#F6F2EA] space-y-4">
          {Object.keys(groupedHistory).length === 0 ? (
            <div className="text-center py-12 text-[#9C8A80] italic">
              {searchTerm ? 'Không tìm thấy kết quả phù hợp.' : 'Chưa có lịch sử edit.'}
            </div>
          ) : (
            Object.entries(groupedHistory).map(([dateLabel, items]) => (
              <div key={dateLabel}>
                <div className="flex items-center gap-2 mb-2 px-1">
                   <Calendar size={12} className="text-[#8F5E24]"/>
                   <span className="text-xs font-bold text-[#7C655A] uppercase tracking-wider">{dateLabel}</span>
                </div>
                <div className="space-y-2">
                  {(items as HistoryItem[]).map(item => (
                    <div key={item.id} className="bg-[#FFFEFA] p-3 rounded-xl shadow-2xs border border-[#DED5C9] hover:border-[#8F5E24]/50 transition-all group relative">
                       {/* Time */}
                       <div className="text-[10.5px] text-[#7C655A] mb-1.5 flex justify-between items-center tabular-nums">
                          <div className="flex items-center gap-2">
                             <span>{new Date(item.timestamp).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'})}</span>
                             {item.modelId && (
                                <span className="bg-[#EFE9DE] text-[#5C4338] px-1.5 py-0.5 rounded-md text-[9px] font-mono border border-[#DED5C9]">
                                   {item.modelId}
                                </span>
                             )}
                          </div>
                          <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button 
                               onClick={(e) => { e.stopPropagation(); onDelete(item.id); }}
                               className="hover:text-red-700 flex items-center gap-1"
                               title="Xóa mục này"
                             >
                                <Trash2 size={12} />
                             </button>
                          </div>
                       </div>
                       
                       {/* Content Snippet */}
                       <div className="grid grid-cols-2 gap-4 cursor-pointer pr-10" onClick={() => onSelect(item)}>
                          <div className="border-r border-[#EFE9DE] pr-2">
                             <p className="text-sm font-serif-sc text-[#2B1D18] line-clamp-2">{item.sourceText}</p>
                          </div>
                          <div>
                             <p className="text-sm text-[#5C4338] line-clamp-2">{item.result?.naturalTranslation || '...'}</p>
                          </div>
                       </div>

                       {/* Restore Button */}
                       <button
                          onClick={() => onSelect(item)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 bg-[#2B1D18] text-[#F3D598] p-2 rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-all hover:bg-[#3B2821]"
                          title="Khôi phục bản edit này"
                       >
                          <RotateCcw size={15} />
                       </button>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {history.length > 0 && (
          <div className="px-5 py-3 border-t border-[#DED5C9] bg-[#FFFEFA] flex justify-between items-center">
             <span className="text-xs text-[#7C655A] tabular-nums">{history.length} bản ghi</span>
             <button 
               onClick={() => {
                 if (window.confirm("Bạn có chắc chắn muốn xóa toàn bộ lịch sử?")) {
                   onClearAll();
                 }
               }}
               className="text-red-700 text-xs font-semibold hover:bg-red-50 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1"
             >
               <Trash2 size={14} /> Xóa tất cả
             </button>
          </div>
        )}
      </div>
    </div>
  );
};