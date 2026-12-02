import React, { useEffect } from 'react';
import { Check, Palette, Snowflake, Sparkles, Sun, X } from 'lucide-react';
import { APP_THEMES, AppThemeId, AppThemeMeta, useAppTheme } from '../services/themeService';

interface ThemeStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ThemeIcon: React.FC<{ id: AppThemeId }> = ({ id }) => {
  if (id === 'winter') return <Snowflake size={15} />;
  if (id === 'christmas') return <Sparkles size={15} />;
  return <Sun size={15} />;
};

const ThemeMiniPreview: React.FC<{ theme: AppThemeMeta }> = ({ theme }) => {
  const p = theme.preview;
  return (
    <div
      data-theme-preview="true"
      className="relative w-full h-36 rounded-xl overflow-hidden border select-none flex flex-col"
      style={{
        backgroundColor: p.pageBg,
        borderColor: p.cardBorder,
        backgroundImage:
          p.badgeType === 'snow'
            ? 'radial-gradient(ellipse 70% 55% at 85% 15%, rgba(254,254,254,0.65), transparent 65%), linear-gradient(165deg, #B1CCDF 0%, #DEE7EE 55%, #ABB9C4 100%)'
            : p.badgeType === 'festive'
              ? 'radial-gradient(circle at 20% 22%, rgba(139,78,47,0.3), transparent 54%), radial-gradient(circle at 86% 78%, rgba(31,59,46,0.28), transparent 52%), linear-gradient(155deg, #56131C 0%, #7A1F2B 60%, #5E151F 100%)'
              : 'linear-gradient(165deg, #EFE5D9 0%, #DFD0BF 55%, #CFC0AE 100%)',
      }}
    >
      {/* Ambient accent inside preview */}
      {p.badgeType === 'none' && (
        <>
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/image_d779002e.png`}
            alt=""
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-85"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 70% 60% at 50% 50%, rgba(246, 242, 234, 0.28) 0%, rgba(223, 208, 191, 0.16) 100%)',
            }}
          />
        </>
      )}
      {p.badgeType === 'snow' && (
        <>
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/image_365e0538.png`}
            alt=""
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-90"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 18% 26%, rgba(254,254,254,0.95) 1.2px, transparent 1.9px), radial-gradient(circle at 72% 24%, rgba(254,254,254,0.92) 1.5px, transparent 2.2px), radial-gradient(circle at 46% 42%, rgba(116,151,182,0.5) 1.2px, transparent 1.8px), radial-gradient(circle at 88% 68%, rgba(254,254,254,0.85) 1.5px, transparent 2px), radial-gradient(circle at 14% 78%, rgba(116,151,182,0.45) 1px, transparent 1.6px), radial-gradient(circle at 60% 84%, rgba(254,254,254,0.8) 1.2px, transparent 1.8px)',
            }}
          />
        </>
      )}
      {p.badgeType === 'festive' && (
        <>
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/image_3f1fa03f.png`}
            alt=""
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-85"
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-7 h-[3px]"
            style={{
              background:
                'repeating-linear-gradient(135deg, #7A1F2B 0 14px, #1F3B2E 14px 21px, #8B4E2F 21px 27px, #F2E4D1 27px 31px)',
            }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 22% 30%, rgba(253,230,138,0.65) 1.4px, transparent 2.2px), radial-gradient(circle at 78% 26%, rgba(242,228,209,0.58) 1.4px, transparent 2.2px), radial-gradient(circle at 52% 29%, rgba(253,230,138,0.5) 1.4px, transparent 2.2px)',
            }}
          />
        </>
      )}

      {/* Mini Header */}
      <div
        className="h-7 px-2.5 flex items-center justify-between border-b shrink-0 relative z-10"
        style={{
          backgroundColor: p.headerBg,
          borderColor: p.headerBorder,
          color: p.headerText,
        }}
      >
        <div className="flex items-center gap-1.5">
          <span
            className="w-3.5 h-3.5 rounded flex items-center justify-center text-[8px] font-bold"
            style={{ backgroundColor: p.pillBg, color: p.pillText }}
          >
            E
          </span>
          <div className="w-12 h-2 rounded-sm opacity-85" style={{ backgroundColor: p.headerText }} />
        </div>
        <div className="flex items-center gap-1">
          <span
            className="px-1.5 py-0.5 rounded-full text-[8px] font-bold"
            style={{
              backgroundColor: p.badgeType === 'snow' ? '#B1CCDF' : p.accentBg,
              color: p.badgeType === 'snow' ? '#384556' : p.accentText,
            }}
          >
            Edit
          </span>
          <span
            className="w-3.5 h-3.5 rounded-full"
            style={{ backgroundColor: p.pillBg, border: `1px solid ${p.headerBorder}` }}
          />
        </div>
      </div>

      {/* Mini Workspace Body */}
      <div className="flex-1 flex gap-1.5 p-2 min-h-0 relative z-10">
        {/* Mini Sidebar */}
        <div
          className="w-14 rounded-lg p-1.5 border flex flex-col gap-1 shrink-0"
          style={{
            backgroundColor: p.sidebarBg,
            borderColor: p.cardBorder,
          }}
        >
          <div
            className="w-full h-1.5 rounded-sm opacity-85"
            style={{ backgroundColor: p.badgeType === 'festive' ? '#F2E4D1' : p.textPrimary }}
          />
          <div
            className="w-9 h-1.5 rounded-sm opacity-70"
            style={{
              backgroundColor:
                p.badgeType === 'festive'
                  ? '#F2E4D1'
                  : p.badgeType === 'snow'
                    ? '#FEFEFE'
                    : p.textMuted,
            }}
          />
          <div
            className="w-10 h-1.5 rounded-sm opacity-55"
            style={{
              backgroundColor:
                p.badgeType === 'festive'
                  ? '#F2E4D1'
                  : p.badgeType === 'snow'
                    ? '#DEE7EE'
                    : p.textMuted,
            }}
          />
          <div
            className="mt-auto w-full h-3 rounded flex items-center justify-center text-[7px] font-bold"
            style={{
              backgroundColor: p.badgeType === 'snow' ? '#7497B6' : p.accentBg,
              color: p.badgeType === 'snow' ? '#FEFEFE' : p.accentText,
            }}
          >
            Từ điển
          </div>
        </div>

        {/* Mini Editor Table Card */}
        <div
          className="flex-1 rounded-lg border p-2 flex flex-col justify-between min-w-0"
          style={{
            backgroundColor: p.cardBg,
            borderColor: p.cardBorder,
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="h-2 w-20 rounded-sm opacity-85" style={{ backgroundColor: p.textPrimary }} />
              <span
                className="px-1.5 py-0.5 rounded text-[7px] font-bold"
                style={{
                  backgroundColor: p.highlightBg,
                  color: p.badgeType === 'festive' ? '#F2E4D1' : p.textPrimary,
                }}
              >
                Đã xong
              </span>
            </div>
            <div className="h-1.5 w-full rounded-sm opacity-45" style={{ backgroundColor: p.textMuted }} />
            <div className="h-1.5 w-4/5 rounded-sm opacity-35" style={{ backgroundColor: p.textMuted }} />
          </div>

          <div className="flex items-center justify-between pt-1 border-t" style={{ borderColor: p.cardBorder }}>
            <div className="h-1.5 w-14 rounded-sm opacity-50" style={{ backgroundColor: p.textMuted }} />
            <span
              className="px-2 py-0.5 rounded text-[8px] font-bold"
              style={{ backgroundColor: p.accentBg, color: p.accentText }}
            >
              Phân tích
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ThemeStoreModal: React.FC<ThemeStoreModalProps> = ({ isOpen, onClose }) => {
  const [activeTheme, setActiveTheme] = useAppTheme();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B110D]/55 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#FFFEFA] border border-[#DED5C9] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#2B1D18]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#2B1D18] text-[#F3D598] border-b border-[#3D2922] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#3B2821] border border-[#5A4238] flex items-center justify-center text-[#F3D598]">
              <Palette size={17} />
            </div>
            <div>
              <h2 className="font-editorial text-base sm:text-lg font-bold tracking-tight">Kho Theme</h2>
              <p className="text-[11px] opacity-85">
                Chọn giao diện hiển thị cho toàn bộ trang web
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#3B2821] text-[#F3D598] transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Theme Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-[#F6F2EA]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {APP_THEMES.map((theme) => {
              const isSelected = activeTheme === theme.id;
              return (
                <div
                  key={theme.id}
                  onClick={() => setActiveTheme(theme.id)}
                  className={`rounded-2xl border p-3.5 flex flex-col gap-3 transition-all cursor-pointer bg-[#FFFEFA] ${
                    isSelected
                      ? 'border-[#8F5E24] ring-2 ring-[#8F5E24]/35 shadow-md'
                      : 'border-[#DED5C9] hover:border-[#8F5E24]/50 hover:shadow-sm'
                  }`}
                >
                  <ThemeMiniPreview theme={theme} />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-bold text-sm text-[#2B1D18]">
                        <ThemeIcon id={theme.id} />
                        <span>{theme.name}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#7C655A] mt-0.5">
                        {theme.subtitle}
                      </div>
                    </div>

                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2B1D18] text-[#F3D598] text-[10px] font-bold shrink-0">
                        <Check size={11} />
                        Đang dùng
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#5C4338] leading-relaxed flex-1">
                    {theme.description}
                  </p>

                  {/* Swatches & Apply button */}
                  <div className="pt-2 border-t border-[#EFE9DE] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5" title="Bảng màu chủ đạo">
                      {theme.swatches.map((hex, i) => (
                        <span
                          key={`${theme.id}-swatch-${i}`}
                          data-theme-preview="true"
                          className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveTheme(theme.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#EFE9DE] text-[#2B1D18] border border-[#DED5C9]'
                          : 'bg-[#2B1D18] hover:bg-[#3B2821] text-[#F3D598]'
                      }`}
                    >
                      {isSelected ? 'Đang áp dụng' : 'Áp dụng'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
