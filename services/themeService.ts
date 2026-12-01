import { useEffect, useState } from 'react';
import { getScopedStorageItem, setScopedStorageItem } from './storageScope';

export type AppThemeId = 'default' | 'winter' | 'christmas';

export interface AppThemeMeta {
  id: AppThemeId;
  name: string;
  subtitle: string;
  description: string;
  themeColor: string;
  swatches: [string, string, string, string];
  preview: {
    pageBg: string;
    headerBg: string;
    headerBorder: string;
    headerText: string;
    pillBg: string;
    pillText: string;
    sidebarBg: string;
    cardBg: string;
    cardBorder: string;
    textPrimary: string;
    textMuted: string;
    accentBg: string;
    accentText: string;
    highlightBg: string;
    badgeType: 'none' | 'snow' | 'festive';
  };
}

export const APP_THEMES: AppThemeMeta[] = [
  {
    id: 'default',
    name: 'Mặc định',
    subtitle: 'Giấy ấm cổ điển',
    description: 'Tông nâu gỗ trầm và nền giấy kem dịu mắt quen thuộc cho các phiên edit dài.',
    themeColor: '#2B1D18',
    swatches: ['#2B1D18', '#F6F2EA', '#FFFEFA', '#F3D598'],
    preview: {
      pageBg: '#F6F2EA',
      headerBg: '#2B1D18',
      headerBorder: '#3D2922',
      headerText: '#F3D598',
      pillBg: '#3B2821',
      pillText: '#F3D598',
      sidebarBg: '#EFE9DE',
      cardBg: '#FFFEFA',
      cardBorder: '#DED5C9',
      textPrimary: '#2B1D18',
      textMuted: '#7C655A',
      accentBg: '#2B1D18',
      accentText: '#F3D598',
      highlightBg: '#F3D598',
      badgeType: 'none',
    },
  },
  {
    id: 'winter',
    name: 'Mùa đông',
    subtitle: 'Đêm đông tuyết trắng',
    description: 'Bầu trời đêm cực quang, trăng khuyết sáng dịu, thẻ kính băng mờ sương, chữ trắng tuyết rõ nét và mưa tuyết rơi.',
    themeColor: '#050E20',
    swatches: ['#050E20', '#164682', '#F4F9FF', '#7DD3FC'],
    preview: {
      pageBg: '#061124',
      headerBg: '#091936',
      headerBorder: '#38BDF8',
      headerText: '#F0F9FF',
      pillBg: '#13315E',
      pillText: '#BAE6FD',
      sidebarBg: '#0C1D3B',
      cardBg: '#102447',
      cardBorder: '#38BDF8',
      textPrimary: '#F4F9FF',
      textMuted: '#A7C7EC',
      accentBg: '#1D63B8',
      accentText: '#F0F9FF',
      highlightBg: '#1B4982',
      badgeType: 'snow',
    },
  },
  {
    id: 'christmas',
    name: 'Christmas',
    subtitle: 'Đỏ đậm & Xanh lá',
    description: 'Tông đỏ rượu vang đậm chủ đạo phối xanh lá thông rừng sâu, dây đèn lễ hội và cây thông Noel (chỉ dùng 2 màu đỏ – xanh lá, chữ trắng nổi bật).',
    themeColor: '#4A0610',
    swatches: ['#36040B', '#5A0916', '#831222', '#145331'],
    preview: {
      pageBg: '#3D040D',
      headerBg: '#5A0916',
      headerBorder: '#145331',
      headerText: '#FFFFFF',
      pillBg: '#145331',
      pillText: '#FFFFFF',
      sidebarBg: '#470610',
      cardBg: '#5C0917',
      cardBorder: '#145331',
      textPrimary: '#FFFFFF',
      textMuted: '#E5D3D6',
      accentBg: '#145331',
      accentText: '#FFFFFF',
      highlightBg: '#145331',
      badgeType: 'festive',
    },
  },
];

const THEME_STORAGE_KEY = 'app_theme';
const THEME_EVENT_NAME = 'app_theme_changed';

export function isValidThemeId(val: unknown): val is AppThemeId {
  return val === 'default' || val === 'winter' || val === 'christmas';
}

export function getThemeMeta(id: AppThemeId): AppThemeMeta {
  return APP_THEMES.find((t) => t.id === id) || APP_THEMES[0];
}

export function getStoredTheme(): AppThemeId {
  try {
    const saved = getScopedStorageItem(THEME_STORAGE_KEY);
    if (isValidThemeId(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'default';
}

export function applyThemeToDocument(themeId: AppThemeId): void {
  if (typeof document === 'undefined') return;
  const meta = getThemeMeta(themeId);
  document.documentElement.setAttribute('data-theme', themeId);

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', meta.themeColor);
  }
}

export function setAppTheme(themeId: AppThemeId): void {
  try {
    setScopedStorageItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
  applyThemeToDocument(themeId);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<AppThemeId>(THEME_EVENT_NAME, { detail: themeId }));
  }
}

export function initAppTheme(): AppThemeId {
  const themeId = getStoredTheme();
  applyThemeToDocument(themeId);
  return themeId;
}

export function useAppTheme(): [AppThemeId, (nextTheme: AppThemeId) => void] {
  const [themeId, setThemeId] = useState<AppThemeId>(() => getStoredTheme());

  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  useEffect(() => {
    const handleChange = (e: Event) => {
      const customEvent = e as CustomEvent<AppThemeId>;
      if (isValidThemeId(customEvent.detail)) {
        setThemeId(customEvent.detail);
      } else {
        setThemeId(getStoredTheme());
      }
    };
    window.addEventListener(THEME_EVENT_NAME, handleChange);
    return () => window.removeEventListener(THEME_EVENT_NAME, handleChange);
  }, []);

  const updateTheme = (nextTheme: AppThemeId) => {
    setThemeId(nextTheme);
    setAppTheme(nextTheme);
  };

  return [themeId, updateTheme];
}
