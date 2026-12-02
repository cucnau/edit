import React, { useMemo, useState } from 'react';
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

  const tileWidthClass = compact ? 'w-[196px] h-[25px]' : 'w-[240px] h-[30px]';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none w-full shrink-0 overflow-hidden relative z-10 flex items-start ${
        compact ? 'h-[25px]' : 'h-[30px]'
      }`}
    >
      {/* Shared SVG gradients for all tiled garland segments */}
      <svg className="absolute w-0 h-0 overflow-hidden" aria-hidden="true">
        <defs>
          <radialGradient id={redGradId} cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FAF2E6" />
            <stop offset="42%" stopColor="#C44857" />
            <stop offset="100%" stopColor="#7A1F2B" />
          </radialGradient>
          <radialGradient id={greenGradId} cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FAF2E6" />
            <stop offset="48%" stopColor="#F2E4D1" />
            <stop offset="100%" stopColor="#8B4E2F" />
          </radialGradient>
          <radialGradient id={redHaloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F2E4D1" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#7A1F2B" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={greenHaloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F2E4D1" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#8B4E2F" stopOpacity="0" />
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
          {/* Dây cáp chính uốn võng mảnh mai nối liền mạch giữa các đoạn */}
          <path
            d="M0 2 Q 60 20, 120 2 Q 180 20, 240 2"
            stroke="#13271E"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M0 3.1 Q 60 15.2, 120 3.1 Q 180 15.2, 240 3.1"
            stroke="#1F3B2E"
            strokeOpacity="0.85"
            strokeWidth="0.9"
          />

          {TILE_BULBS.map((b, bIdx) => (
            <g key={bIdx} transform={`translate(${b.x}, ${b.y})`}>
              <g
                className="theme-fairy-bulb-svg"
                style={{
                  animationDelay: `${(parseFloat(b.delay) + (tileIdx % 3) * 0.25).toFixed(2)}s`,
                }}
              >
                <circle
                  cx="0"
                  cy="8.2"
                  r="9.5"
                  fill={`url(#${b.isRed ? redHaloId : greenHaloId})`}
                />
                <rect x="-2" y="-1.3" width="4" height="3.6" rx="1" fill="#63361F" />
                <rect x="-1.3" y="-2.4" width="2.6" height="1.4" rx="0.5" fill="#8B4E2F" />
                <path
                  d="M0 2.1 C 3.4 2.1, 4.7 5.6, 4.0 9.0 C 3.4 11.8, 1.6 13.4, 0 13.4 C -1.6 13.4, -3.4 11.8, -4.0 9.0 C -4.7 5.6, -3.4 2.1, 0 2.1 Z"
                  fill={`url(#${b.isRed ? redGradId : greenGradId})`}
                />
                <ellipse
                  cx="-1.3"
                  cy="5.9"
                  rx="0.85"
                  ry="1.8"
                  fill="#F2E4D1"
                  fillOpacity="0.72"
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
  const [defaultImgError, setDefaultImgError] = useState(false);
  const [winterImgError, setWinterImgError] = useState(false);
  const [xmasImgError, setXmasImgError] = useState(false);

  const particles = useMemo<SnowParticle[]>(() => {
    const list: SnowParticle[] = [];
    for (let i = 0; i < 52; i++) {
      const seed = (i * 37 + 11) % 100;
      const isCrystal = i % 7 === 0;
      const size = isCrystal ? 16 + (i % 3) * 3 : 2.5 + (i % 4) * 0.9;
      const durationSec = isCrystal ? 26 + (i % 4) * 4.5 : 19 + (i % 6) * 3.5;
      const delaySec = -((i * 2.9) % durationSec);
      const driftPx = ((i % 2 === 0 ? 1 : -1) * (10 + (i % 5) * 6)).toFixed(0);
      list.push({
        id: i,
        left: `${seed}%`,
        size,
        duration: `${durationSec.toFixed(1)}s`,
        delay: `${delaySec.toFixed(1)}s`,
        opacity: isCrystal ? 0.68 : 0.44 + (i % 4) * 0.08,
        drift: `${driftPx}px`,
        kind: isCrystal ? 'crystal' : 'dot',
      });
    }
    return list;
  }, []);

  return (
    <>
      {/* Lớp nền bầu trời / ánh sáng nằm phía sau toàn bộ nội dung (z-0) */}
      <div
        aria-hidden="true"
        data-theme-backdrop-bg="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none theme-backdrop-layer"
      >
        {themeId === 'default' && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(165deg, #EFE5D9 0%, #DFD0BF 55%, #CFC0AE 100%)',
            }}
          >
            {!defaultImgError && (
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/image_d779002e.png`}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setDefaultImgError(true)}
                className="w-full h-full object-cover object-[54%_22%] md:object-[50%_8%] opacity-[0.72]"
              />
            )}

            {/* Phủ kem rất nhẹ ở vùng giữa để chữ và thẻ truyện nổi rõ trên nền Chocolate */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 68% 54% at 50% 48%, rgba(246, 242, 234, 0.28) 0%, rgba(235, 223, 208, 0.1) 72%, transparent 100%)',
              }}
            />
          </div>
        )}

        {themeId === 'winter' && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, #C9D4DC 0%, #DEE7EE 55%, #F4F8FB 100%)',
            }}
          >
            {!winterImgError && (
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/image_365e0538.png`}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setWinterImgError(true)}
                className="w-full h-full object-cover object-[58%_58%] md:object-[50%_62%] opacity-[0.72]"
              />
            )}

            {/* Sương mờ nhẹ ở vùng trung tâm để thẻ & chữ luôn nổi rõ trên nền Shimaenaga */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 66% 52% at 50% 45%, rgba(254, 254, 254, 0.24) 0%, rgba(222, 231, 238, 0.08) 70%, transparent 100%)',
              }}
            />
          </div>
        )}

        {themeId === 'christmas' && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(160deg, #56131C 0%, #7A1F2B 55%, #5C151F 100%)',
            }}
          >
            {!xmasImgError && (
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/image_3f1fa03f.png`}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setXmasImgError(true)}
                className="w-full h-full object-cover object-[56%_42%] md:object-[50%_42%] opacity-[0.68]"
              />
            )}

            {/* Lớp phủ ấm dịu giúp nền hòa quyện với bảng màu Cranberry & giữ thẻ Kem nổi rõ */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 68% 58% at 50% 45%, rgba(86, 19, 28, 0.22) 0%, rgba(122, 31, 43, 0.34) 72%, rgba(54, 11, 17, 0.44) 100%)',
              }}
            />

            {/* Đốm sáng tuyết vàng ấm nhẹ nhàng đồng bộ với ánh đèn cửa sổ */}
            {particles.slice(0, 18).map((p, idx) => {
              const mod = idx % 3;
              const orbColor = mod === 0 ? '#FDE68A' : mod === 1 ? '#F2E4D1' : '#E07A5F';
              const orbGlow =
                mod === 0
                  ? '0 0 10px 2px rgba(253, 230, 138, 0.45)'
                  : mod === 1
                    ? '0 0 10px 2px rgba(242, 228, 209, 0.38)'
                    : '0 0 10px 2px rgba(224, 122, 95, 0.36)';
              return (
                <span
                  key={`xmas-glow-${p.id}`}
                  className="theme-xmas-orb"
                  style={
                    {
                      left: p.left,
                      width: `${4 + (idx % 4) * 2.2}px`,
                      height: `${4 + (idx % 4) * 2.2}px`,
                      opacity: mod === 0 ? 0.42 : 0.34,
                      backgroundColor: orbColor,
                      boxShadow: orbGlow,
                      animationDuration: `${13 + (idx % 5) * 2.4}s`,
                      animationDelay: p.delay,
                      '--snow-drift': p.drift,
                    } as React.CSSProperties
                  }
                />
              );
            })}
          </div>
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
                className="theme-snow-crystal text-[#FEFEFE]"
                style={
                  {
                    left: p.left,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    opacity: Math.min(0.92, p.opacity + 0.16),
                    filter: 'drop-shadow(0 1px 2px rgba(56, 69, 86, 0.42))',
                    animationDuration: p.duration,
                    animationDelay: p.delay,
                    '--snow-drift': p.drift,
                  } as React.CSSProperties
                }
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {[0, 60, 120, 180, 240, 300].map((angle) => (
                  <g key={angle} transform={`rotate(${angle} 12 12)`}>
                    <path d="M12 12V2.2M9.6 5.2L12 7.5L14.4 5.2M10.4 8.3L12 9.9L13.6 8.3" />
                  </g>
                ))}
                <polygon
                  points="12,10.2 13.56,11.1 13.56,12.9 12,13.8 10.44,12.9 10.44,11.1"
                  fill="currentColor"
                  fillOpacity="0.35"
                  strokeWidth="0.9"
                />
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
