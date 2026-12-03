import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { StudioLogo } from './components/StudioLogo';
import { SUPABASE_CONFIG_STORAGE_KEY } from './supabaseClient';
import { STORAGE_KEY, SYNC_META_KEY } from './utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Непредвиденная ошибка отображения интерфейса',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Студия Пульс][ErrorBoundary] Unhandled render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4FBFD] p-6 text-[#0F2936]">
          <div className="bento-card w-full max-w-md bg-white p-6">
            <StudioLogo />
            <h1 className="mt-5 text-lg font-bold text-[#0F2936]">Ошибка отображения</h1>
            <p className="mt-2 text-xs leading-relaxed text-[#4C6D7C]">
              {this.state.message}
            </p>
            <p className="mt-2 rounded-xl border border-[#C5E6EC] bg-[#F4FBFD] px-3 py-2 text-[11px] leading-relaxed text-[#4C6D7C]">
              Сброс локального кэша очистит только память этого устройства и заново загрузит актуальную базу из облака Supabase — ваши облачные данные останутся в безопасности.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-pulse rounded-full px-4 py-2 text-xs font-semibold"
              >
                Перезагрузить
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem(STORAGE_KEY);
                    window.localStorage.removeItem(SYNC_META_KEY);
                    window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
                  } catch {
                    // Ignore storage errors in restricted WebViews
                  }
                  window.location.reload();
                }}
                className="rounded-full border border-[#C5E6EC] bg-white px-4 py-2 text-xs font-semibold text-[#0F2936] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA]"
              >
                Сбросить локальный кэш
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Register Service Worker strictly on http/https (safe for Android Studio WebView / file:// / capacitor://)
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[Студия Пульс][SW] Registration skipped:', err);
    });
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
