import { useAccount } from '@ride/auth';
import { BRAND, Notice } from '@ride/ui';
import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useAlerts } from './pages/SafetyPage';
import { SCREENS } from './screens';

export function Frame({ children }: { children: ReactNode }) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const links = [...SCREENS.filter((screen) => account.permissions.includes(screen.permission)), { to: '/account', label: 'Account' }];
  return (
    <div className="lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
      <header className="border-b border-line bg-card lg:sticky lg:top-0 lg:h-dvh lg:w-56 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-lg font-bold text-accent">{BRAND} <span className="font-normal text-muted">Admin</span></span>
          <button type="button" aria-expanded={open} aria-controls="menu" className="min-h-11 px-2 lg:hidden" onClick={() => setOpen(!open)}>Menu</button>
        </div>
        <nav id="menu" aria-label="Main" className={`${open ? 'block' : 'hidden'} px-2 pb-3 lg:block`}>
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex min-h-10 items-center rounded-lg px-3 ${isActive ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-surface'}`}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <p className="hidden truncate px-5 py-3 text-sm text-muted lg:block" title={account.email}>{account.email}</p>
      </header>
      <main id="main" className="min-w-0 flex-1 space-y-4 p-4 lg:p-6">{account.permissions.includes('ride:manage') && <OpenAlerts />}{children}</main>
    </div>
  );
}

/** On every page, because someone may be in danger. */
function OpenAlerts() {
  const open = useAlerts().data?.filter((a) => !a.handledAt).length ?? 0;
  if (!open) return null;
  return <Notice kind="error"><Link to="/safety" className="font-semibold underline">{open === 1 ? 'Someone pressed the emergency button' : `${open} people pressed the emergency button`}</Link></Notice>;
}
