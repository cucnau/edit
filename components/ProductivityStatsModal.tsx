import React, { useState, useMemo } from 'react';
import { EditProductivityStats } from '../types';
import { ProductivityPeriod, aggregateProductivityByPeriod } from '../services/productivityService';
import { X, BarChart3, CheckCircle2, FileEdit, BookOpen, Calendar } from 'lucide-react';

interface ProductivityStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: EditProductivityStats;
}

const PERIOD_TABS: { id: ProductivityPeriod; label: string; title: string }[] = [
  { id: 'day', label: 'Ngày', title: '14 ngày gần nhất' },
  { id: 'week', label: 'Tuần', title: '8 tuần gần nhất' },
  { id: 'month', label: 'Tháng', title: '12 tháng gần nhất' },
  { id: 'year', label: 'Năm', title: 'Theo năm' }
];

export const ProductivityStatsModal: React.FC<ProductivityStatsModalProps> = ({
  isOpen,
  onClose,
  stats
}) => {
  const [period, setPeriod] = useState<ProductivityPeriod>('day');
  const [chartMetric, setChartMetric] = useState<'words' | 'segments'>('words');

  const aggregated = useMemo(() => {
    return aggregateProductivityByPeriod(stats, period);
  }, [stats, period]);

  const maxChartValue = useMemo(() => {
    const vals = aggregated.rows.map(r => (chartMetric === 'words' ? r.wordsEdited : r.segmentsDone));
    return Math.max(1, ...vals);
  }, [aggregated.rows, chartMetric]);

  if (!isOpen) return null;

  const { current, rows, totalWordsAllTime, totalSegmentsAllTime } = aggregated;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1B110D]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFEFA] border border-[#DED5C9] rounded-2xl shadow-[0_24px_60px_-15px_rgba(27,17,13,0.45)] w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#2B1D18] text-[#FBF6EC] px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <BarChart3 size={16} className="text-[#F3D598]" />
            </div>
            <div>
              <h2 className="font-editorial text-lg font-semibold leading-tight">Thống kê năng suất edit</h2>
              <p className="text-[11px] text-[#C8BCB3] tabular-nums">
                Tổng tích lũy: {totalWordsAllTime.toLocaleString('vi-VN')} từ · {totalSegmentsAllTime.toLocaleString('vi-VN')} đoạn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#C8BCB3] hover:text-white transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Period tabs */}
        <div className="px-4 py-2.5 bg-[#EFE9DE] border-b border-[#DED5C9] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex bg-[#E3DBD0]/80 p-0.5 rounded-lg border border-[#DED5C9]">
            {PERIOD_TABS.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  period === tab.id
                    ? 'bg-[#2B1D18] text-[#F3D598] shadow-2xs'
                    : 'text-[#5C4338] hover:text-[#2B1D18]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 bg-[#FFFEFA] p-0.5 rounded-lg border border-[#DED5C9]">
            <button
              type="button"
              onClick={() => setChartMetric('words')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                chartMetric === 'words' ? 'bg-[#EFE9DE] text-[#2B1D18]' : 'text-[#7C655A] hover:text-[#2B1D18]'
              }`}
            >
              Theo số từ
            </button>
            <button
              type="button"
              onClick={() => setChartMetric('segments')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                chartMetric === 'segments' ? 'bg-[#EFE9DE] text-[#2B1D18]' : 'text-[#7C655A] hover:text-[#2B1D18]'
              }`}
            >
              Theo số đoạn
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-[#F6F2EA] p-4 space-y-4">
          {/* Summary cards for current period */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-3.5 shadow-2xs">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C655A]">
                <FileEdit size={13} className="text-[#8F5E24]" />
                <span>Từ đã edit ({current.label})</span>
              </div>
              <div className="font-editorial text-xl sm:text-2xl font-bold text-[#2B1D18] mt-1 tabular-nums">
                {current.wordsEdited.toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-3.5 shadow-2xs">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C655A]">
                <CheckCircle2 size={13} className="text-[#2B6B4F]" />
                <span>Đoạn hoàn thành</span>
              </div>
              <div className="font-editorial text-xl sm:text-2xl font-bold text-[#2B1D18] mt-1 tabular-nums">
                {current.segmentsDone.toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-3.5 shadow-2xs">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C655A]">
                <BookOpen size={13} className="text-[#8F5E24]" />
                <span>Chương đã sửa</span>
              </div>
              <div className="font-editorial text-xl sm:text-2xl font-bold text-[#2B1D18] mt-1 tabular-nums">
                {current.chaptersCount.toLocaleString('vi-VN')}
              </div>
            </div>
          </div>

          {/* Bar Chart */}
          <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-bold text-[#2B1D18] flex items-center gap-1.5">
                <Calendar size={13} className="text-[#8F5E24]" />
                <span>
                  Biểu đồ {PERIOD_TABS.find(t => t.id === period)?.title} ({chartMetric === 'words' ? 'Số từ edit' : 'Đoạn hoàn thành'})
                </span>
              </div>
            </div>

            <div className="h-40 flex items-end gap-1.5 sm:gap-2 pt-4 pb-1 border-b border-[#EFE9DE]">
              {rows.map(row => {
                const value = chartMetric === 'words' ? row.wordsEdited : row.segmentsDone;
                const heightPct = value > 0 ? Math.max(6, Math.round((value / maxChartValue) * 100)) : 2;
                return (
                  <div
                    key={row.key}
                    className="flex-1 min-w-0 flex flex-col items-center justify-end h-full group"
                    title={`${row.label}: ${row.wordsEdited.toLocaleString('vi-VN')} từ · ${row.segmentsDone} đoạn · ${row.chaptersCount} chương`}
                  >
                    <span className="text-[9px] font-mono tabular-nums text-[#5C4338] mb-1 opacity-80 group-hover:opacity-100 truncate max-w-full">
                      {value > 0 ? value.toLocaleString('vi-VN') : ''}
                    </span>
                    <div
                      className={`w-full max-w-[34px] rounded-t-md transition-all ${
                        value === 0
                          ? 'bg-[#EFE9DE]'
                          : row.isCurrent
                            ? 'bg-[#2B1D18] group-hover:bg-[#8F5E24]'
                            : 'bg-[#A69386] group-hover:bg-[#5C4338]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pt-1.5">
              {rows.map(row => (
                <div
                  key={row.key}
                  className={`flex-1 min-w-0 text-center text-[9px] sm:text-[10px] truncate ${
                    row.isCurrent ? 'font-bold text-[#2B1D18]' : 'text-[#7C655A]'
                  }`}
                >
                  {row.subLabel || row.label}
                </div>
              ))}
            </div>
          </div>

          {/* Breakdown list */}
          <div className="bg-[#FFFEFA] border border-[#DED5C9] rounded-xl overflow-hidden shadow-2xs">
            <div className="px-3.5 py-2 bg-[#F3EEE5] border-b border-[#DED5C9] text-xs font-bold text-[#2B1D18]">
              Chi tiết theo {PERIOD_TABS.find(t => t.id === period)?.label.toLowerCase()}
            </div>
            <div className="divide-y divide-[#EFE9DE] max-h-60 overflow-y-auto">
              {[...rows].reverse().map(row => (
                <div
                  key={row.key}
                  className={`px-3.5 py-2 flex items-center justify-between text-xs ${
                    row.isCurrent ? 'bg-[#F3D598]/20 font-semibold' : ''
                  }`}
                >
                  <div className="text-[#2B1D18]">{row.label}</div>
                  <div className="flex items-center gap-4 text-[11px] tabular-nums text-[#5C4338]">
                    <span>
                      <strong className="text-[#2B1D18]">{row.wordsEdited.toLocaleString('vi-VN')}</strong> từ
                    </span>
                    <span>
                      <strong className="text-[#2B6B4F]">{row.segmentsDone.toLocaleString('vi-VN')}</strong> đoạn
                    </span>
                    <span>
                      <strong className="text-[#2B1D18]">{row.chaptersCount}</strong> chương
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
