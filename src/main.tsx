import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const AdminApp = React.lazy(() => import('./admin/AdminApp.tsx'));

registerSW({ immediate: true });

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function RootRouter() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  const adminMode = isAdminPath(pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const rootEl = document.documentElement;
    if (adminMode) {
      rootEl.setAttribute('data-admin-mode', 'true');
    } else {
      rootEl.removeAttribute('data-admin-mode');
    }
    return () => {
      rootEl.removeAttribute('data-admin-mode');
    };
  }, [adminMode]);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
      setPathname(to);
    }
  }, []);

  if (isAdminPath(pathname)) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#0B1117] text-sm text-slate-300">
            Đang tải bảng quản trị hệ thống...
          </div>
        }
      >
        <AdminApp onNavigateGame={() => navigate('/')} />
      </Suspense>
    );
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(<RootRouter />);
