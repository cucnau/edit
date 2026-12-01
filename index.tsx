import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { AccessGate } from './components/AccessGate';
import { ThemeBackdrop } from './components/ThemeBackdrop';
import { initAppTheme } from './services/themeService';

const LazyApp = lazy(() => import('./App'));

initAppTheme();
registerSW({ immediate: true });

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ThemeBackdrop />
    <AccessGate>
      <Suspense
        fallback={
          <div className="min-h-screen w-full bg-[#F5E6D3] flex items-center justify-center text-sm text-[#5D4037]">
            Đang tải dữ liệu ứng dụng...
          </div>
        }
      >
        <LazyApp />
      </Suspense>
    </AccessGate>
  </React.StrictMode>
);