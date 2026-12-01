import React, { useMemo } from 'react';
import { useAppTheme } from '../services/themeService';

interface SnowParticle {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  drift: string;
  kind: 'dot' | 'crystal';
}

interface TwinkleStar {
  id: number;
  top: string;
  left: string;
  size: number;
  delay: string;
  duration: string;
  isFourPoint: boolean;
}

interface GarlandBulbSpec {
  x: number;
  y: number;
  isRed: boolean;
  delay: string;
}

// Tọa độ chính xác nằm trên đường cong dây chính M0 2 Q 60 20, 120 2 Q 180 20, 240 2
const TILE_BULBS: GarlandBulbSpec[] = [
  { x: 26, y: 8.6, isRed: true, delay: '0s' },
  { x: 60, y: 11.0, isRed: false, delay: '0.45s' },
  { x: 94, y: 8.6, isRed: true, delay: '0.9s' },
  { x: 146, y: 8.6, isRed: true, delay: '0.25s' },
  { x: 180, y: 11.0, isRed: false, delay: '0.7s' },
  { x: 214, y: 8.6, isRed: true, delay: '1.15s' },
];

const GARLAND_TILES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const ChristmasLightGarland: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const redGradId = `xmas-bulb-red-${uid}`;
  const greenGradId = `xmas-bulb-green-${uid}`;
  const redHaloId = `xmas-halo-red-${uid}`;
  const greenHaloId = `xmas-halo-green-${uid}`;

  const tileWidthClass = compact ? 'w-[196px] h-[28px]' : 'w-[240px] h-[34px]';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none w-full shrink-0 overflow-hidden relative z-10 flex items-start ${
        compact ? 'h-[28px]' : 'h-[34px]'
      }`}
    >
      {/* Shared SVG gradients for all tiled garland segments */}
      <svg className="absolute w-0 h-0 overflow-hidden" aria-hidden="true">
        <defs>
          <radialGradient id={redGradId} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FECACA" />
            <stop offset="42%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#7F1D1D" />
          </radialGradient>
          <radialGradient id={greenGradId} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#BBF7D0" />
            <stop offset="42%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#14532D" />
          </radialGradient>
          <radialGradient id={redHaloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={greenHaloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22C55E" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>

      {GARLAND_TILES.map((tileIdx) => (
        <svg
          key={tileIdx}
          viewBox="0 0 240 34"
          className={`${tileWidthClass} shrink-0 block`}
          fill="none"
        >
          {/* Dây cáp chính uốn võng đều xuống dưới, nối liền mạch giữa các đoạn */}
          <path
            d="M0 2 Q 60 20, 120 2 Q 180 20, 240 2"
            stroke="#092917"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Dây mảnh thứ hai tạo độ dày tự nhiên */}
          <path
            d="M0 3.2 Q 60 15.5, 120 3.2 Q 180 15.5, 240 3.2"
            stroke="#155934"
            strokeOpacity="0.7"
            strokeWidth="1"
          />

          {TILE_BULBS.map((b, bIdx) => (
            <g key={bIdx} transform={`translate(${b.x}, ${b.y})`}>
              <g
                className="theme-fairy-bulb-svg"
                style={{
                  animationDelay: `${(parseFloat(b.delay) + (tileIdx % 3) * 0.25).toFixed(2)}s`,
                }}
              >
                {/* Quầng sáng mềm quanh bóng */}
                <circle
                  cx="0"
                  cy="9"
                  r="10"
                  fill={`url(#${b.isRed ? redHaloId : greenHaloId})`}
                />
                {/* Đui đèn gắn khít vào dây */}
                <rect x="-2.4" y="-1.5" width="4.8" height="4.2" rx="1.1" fill="#0B331D" />
                <rect x="-1.6" y="-2.8" width="3.2" height="1.6" rx="0.6" fill="#145331" />
                {/* Bóng thủy tinh giọt nước tròn đầy */}
                <path
                  d="M0 2.5 C 3.9 2.5, 5.4 6.5, 4.6 10.1 C 3.9 13.2, 1.9 15, 0 15 C -1.9 15, -3.9 13.2, -4.6 10.1 C -5.4 6.5, -3.9 2.5, 0 2.5 Z"
                  fill={`url(#${b.isRed ? redGradId : greenGradId})`}
                />
                {/* Ánh phản chiếu dịu theo màu bóng */}
                <ellipse
                  cx="-1.5"
                  cy="6.8"
                  rx="0.95"
                  ry="2.1"
                  fill={b.isRed ? '#FCA5A5' : '#86EFAC'}
                  fillOpacity="0.6"
                />
              </g>
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
};

export const ThemeBackdrop: React.FC = () => {
  const [themeId] = useAppTheme();

  const particles = useMemo<SnowParticle[]>(() => {
    const list: SnowParticle[] = [];
    for (let i = 0; i < 52; i++) {
      const seed = (i * 37 + 11) % 100;
      const isCrystal = i % 7 === 0;
      const size = isCrystal ? 11 + (i % 3) * 2 : 2.5 + (i % 4) * 0.9;
      const durationSec = isCrystal ? 13 + (i % 4) * 2.4 : 8.5 + (i % 6) * 1.9;
      const delaySec = -((i * 1.7) % durationSec);
      const driftPx = ((i % 2 === 0 ? 1 : -1) * (14 + (i % 5) * 8)).toFixed(0);
      list.push({
        id: i,
        left: `${seed}%`,
        size,
        duration: `${durationSec.toFixed(1)}s`,
        delay: `${delaySec.toFixed(1)}s`,
        opacity: isCrystal ? 0.58 : 0.44 + (i % 4) * 0.08,
        drift: `${driftPx}px`,
        kind: isCrystal ? 'crystal' : 'dot',
      });
    }
    return list;
  }, []);

  const stars = useMemo<TwinkleStar[]>(() => {
    const list: TwinkleStar[] = [];
    for (let i = 0; i < 32; i++) {
      list.push({
        id: i,
        top: `${6 + ((i * 23 + 7) % 50)}%`,
        left: `${3 + ((i * 41 + 11) % 94)}%`,
        size: i % 5 === 0 ? 9 : i % 2 === 0 ? 3 : 2,
        delay: `${((i * 0.6) % 4.0).toFixed(1)}s`,
        duration: `${(2.2 + (i % 4) * 0.8).toFixed(1)}s`,
        isFourPoint: i % 5 === 0,
      });
    }
    return list;
  }, []);

  if (themeId === 'default') {
    return null;
  }

  return (
    <>
      {/* Lớp nền bầu trời / ánh sáng nằm phía sau toàn bộ nội dung (z-0) */}
      <div
        aria-hidden="true"
        data-theme-backdrop-bg="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none theme-backdrop-layer"
      >
        {themeId === 'winter' && (
          <>
            <div
              className="absolute inset-x-0 top-0 h-80"
              style={{
                background:
                  'radial-gradient(ellipse 68% 58% at 86% 8%, rgba(224, 242, 254, 0.22) 0%, rgba(125, 211, 252, 0.1) 42%, transparent 76%), radial-gradient(ellipse 74% 54% at 18% 6%, rgba(56, 189, 248, 0.2) 0%, rgba(14, 165, 233, 0.07) 48%, transparent 78%), radial-gradient(ellipse 55% 40% at 52% 2%, rgba(147, 197, 253, 0.12) 0%, transparent 72%)',
              }}
            />

            <div
              className="absolute inset-x-0 bottom-0 h-32"
              style={{
                background:
                  'linear-gradient(to top, rgba(186, 230, 253, 0.14) 0%, rgba(56, 189, 248, 0.04) 52%, transparent 100%)',
              }}
            />

            {/* Trăng khuyết đêm đông */}
            <div className="absolute top-[74px] right-6 sm:right-12 w-16 h-16 flex items-center justify-center">
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(224, 242, 254, 0.36) 0%, rgba(125, 211, 252, 0.14) 52%, transparent 76%)',
                }}
              />
              <svg
                viewBox="0 0 64 64"
                className="relative w-11 h-11 text-[#F0F9FF] opacity-[0.62]"
                style={{ filter: 'drop-shadow(0 0 12px rgba(186, 230, 253, 0.85))' }}
                fill="currentColor"
              >
                <path d="M40.5 11.2A22 22 0 1 0 53 45.6a19.5 19.5 0 0 1-12.5-34.4Z" />
              </svg>
            </div>

            {stars.map((s) =>
              s.isFourPoint ? (
                <svg
                  key={`star-${s.id}`}
                  viewBox="0 0 24 24"
                  className="theme-twinkle-star bg-transparent text-[#E0F2FE]"
                  style={{
                    top: s.top,
                    left: s.left,
                    width: `${s.size}px`,
                    height: `${s.size}px`,
                    backgroundColor: 'transparent',
                    boxShadow: 'none',
                    filter: 'drop-shadow(0 0 5px rgba(186, 230, 253, 0.9))',
                    animationDelay: s.delay,
                    animationDuration: s.duration,
                  }}
                  fill="currentColor"
                >
                  <path d="M12 1l2.3 8.7L23 12l-8.7 2.3L12 23l-2.3-8.7L1 12l8.7-2.3z" />
                </svg>
              ) : (
                <span
                  key={`star-${s.id}`}
                  className="theme-twinkle-star"
                  style={{
                    top: s.top,
                    left: s.left,
                    width: `${s.size}px`,
                    height: `${s.size}px`,
                    animationDelay: s.delay,
                    animationDuration: s.duration,
                  }}
                />
              )
            )}
          </>
        )}

        {themeId === 'christmas' && (
          <>
            {/* Ánh hào quang đỏ đậm chủ đạo + điểm nhấn xanh lá thông ở tầng nền */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 65% 48% at 15% 12%, rgba(153, 27, 43, 0.42) 0%, transparent 70%), radial-gradient(ellipse 56% 42% at 88% 8%, rgba(20, 83, 45, 0.34) 0%, transparent 68%), radial-gradient(ellipse 65% 45% at 78% 92%, rgba(127, 29, 29, 0.38) 0%, transparent 72%)',
              }}
            />
            {/* Đốm sáng bokeh đỏ ruby & xanh lá lơ lửng chậm ở tầng nền (không phải tuyết rơi, không che chữ) */}
            {particles.slice(0, 22).map((p, idx) => (
              <span
                key={`xmas-glow-${p.id}`}
                className="theme-xmas-orb"
                style={
                  {
                    left: p.left,
                    width: `${5 + (idx % 4) * 3}px`,
                    height: `${5 + (idx % 4) * 3}px`,
                    opacity: idx % 3 === 0 ? 0.32 : 0.42,
                    backgroundColor: idx % 3 === 0 ? '#16A34A' : '#DC2626',
                    boxShadow:
                      idx % 3 === 0
                        ? '0 0 12px 3px rgba(22, 163, 74, 0.45)'
                        : '0 0 12px 3px rgba(220, 38, 38, 0.5)',
                    animationDuration: `${11 + (idx % 5) * 2.2}s`,
                    animationDelay: p.delay,
                    '--snow-drift': p.drift,
                  } as React.CSSProperties
                }
              />
            ))}
          </>
        )}
      </div>

      {/* Tuyết rơi riêng cho theme Mùa đông (z-[35]) */}
      {themeId === 'winter' && (
        <div
          aria-hidden="true"
          data-theme-backdrop="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-[35] select-none theme-backdrop-layer"
        >
          {particles.map((p) =>
            p.kind === 'crystal' ? (
              <svg
                key={p.id}
                viewBox="0 0 24 24"
                className="theme-snow-crystal text-[#E0F2FE]"
                style={
                  {
                    left: p.left,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    opacity: p.opacity,
                    filter: 'drop-shadow(0 0 4px rgba(186, 230, 253, 0.75))',
                    animationDuration: p.duration,
                    animationDelay: p.delay,
                    '--snow-drift': p.drift,
                  } as React.CSSProperties
                }
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              >
                <path d="M12 2v20M3.34 7l17.32 10M20.66 7L3.34 17M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" />
              </svg>
            ) : (
              <span
                key={p.id}
                className="theme-snowflake"
                style={
                  {
                    left: p.left,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    opacity: p.opacity,
                    animationDuration: p.duration,
                    animationDelay: p.delay,
                    '--snow-drift': p.drift,
                  } as React.CSSProperties
                }
              />
            )
          )}
        </div>
      )}
    </>
  );
};
