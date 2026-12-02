import { useEffect, useState } from 'react';
import { getScopedStorageItem, setScopedStorageItem } from './storageScope';

export type AppThemeId = 'default' | 'winter' | 'christmas';

export interface AppThemeMeta {
  id: AppThemeId;
  name: string;
  subtitle: string;
  description: string;
  themeColor: string;
  swatches: string[];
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
    subtitle: 'Chocolate & Kem ấm',
    description: 'Nền minh họa Chocolate ngọt ngào kết hợp tông nâu socola, thẻ kem dịu mắt và các chi tiết bánh mèo ấm áp.',
    themeColor: '#2B1D18',
    swatches: ['#3E2723', '#DFD0BF', '#FFFEFA', '#93A86C'],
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
    subtitle: 'Shimaenaga & Tuyết trắng',
    description: 'Nền chim tuyết Shimaenaga trong hang tuyết cùng các sắc thái xanh băng dịu mắt, điểm xuyết quýt cam và quả mọng đỏ.',
    themeColor: '#384556',
    swatches: ['#384556', '#7497B6', '#B1CCDF', '#ABB9C4', '#DEE7EE', '#FEFEFE'],
    preview: {
      pageBg: '#DEE7EE',
      headerBg: '#384556',
      headerBorder: '#7497B6',
      headerText: '#FEFEFE',
      pillBg: '#7497B6',
      pillText: '#FEFEFE',
      sidebarBg: '#ABB9C4',
      cardBg: '#FEFEFE',
      cardBorder: '#7497B6',
      textPrimary: '#384556',
      textMuted: '#7497B6',
      accentBg: '#384556',
      accentText: '#FEFEFE',
      highlightBg: '#B1CCDF',
      badgeType: 'snow',
    },
  },
  {
    id: 'christmas',
    name: 'Christmas',
    subtitle: 'Cranberry · Cream · Evergreen · Cinnamon',
    description: 'Đỏ Cranberry làm nền chủ đạo hài hòa cùng thẻ kem Vanilla Cream, điểm nhấn xanh thông Evergreen và viền nâu quế Cinnamon.',
    themeColor: '#7A1F2B',
    swatches: ['#7A1F2B', '#F2E4D1', '#1F3B2E', '#8B4E2F'],
    preview: {
      pageBg: '#6E1B26',
      headerBg: '#4D1119',
      headerBorder: '#8B4E2F',
      headerText: '#F2E4D1',
      pillBg: '#F2E4D1',
      pillText: '#7A1F2B',
      sidebarBg: '#631722',
      cardBg: '#F2E4D1',
      cardBorder: '#8B4E2F',
      textPrimary: '#1F3B2E',
      textMuted: '#8B4E2F',
      accentBg: '#1F3B2E',
      accentText: '#F2E4D1',
      highlightBg: '#8B4E2F',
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
