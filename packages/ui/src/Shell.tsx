import { t } from '@ride/i18n';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { BRAND } from './brand';

const subscribe = (change: () => void) => {
  addEventListener('online', change);
  addEventListener('offline', change);
  return () => {
    removeEventListener('online', change);
    removeEventListener('offline', change);
  };
};

/** True once something has been so for a while, so that a short interruption does not flash a banner. */
function useLasting(on: boolean, ms: number) {
  const [lasting, setLasting] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setLasting(true), ms);
    return () => {
      clearTimeout(timer);
      setLasting(false);
    };
  }, [on, ms]);
  return lasting;
}

/** Header, navigation and a banner while there is no connection. The navigation is at the bottom on phones. */
export function Shell({ links, connected, children }: { links: { to: string; label: string }[]; connected: boolean; children: ReactNode }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  const waiting = useLasting(!connected, 3000);
  return (
    <div className="flex min-h-dvh flex-col pb-16 sm:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">{t('Skip to content')}</a>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-lg font-bold text-accent">{BRAND}</span>
          <nav aria-label={t('Main')} className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-card sm:static sm:border-0">
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.to === '/'}
                className={({ isActive }) => `flex min-h-14 flex-1 items-center justify-center px-3 sm:min-h-11 ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      {(!online || waiting) && (
        <p role="status" className="bg-warn-soft px-4 py-2 text-center">{online ? t('Connecting to live updates…') : t('You are offline. Reconnecting when the internet is back.')}</p>
      )}
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">{children}</main>
    </div>
  );
}

export const Title = ({ children }: { children: ReactNode }) => <h1 className="text-2xl font-semibold">{children}</h1>;
