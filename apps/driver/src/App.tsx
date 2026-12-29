import { t } from '@ride/i18n';
import { accountRoutes, createSession, RequireAuth } from '@ride/auth';
import { RealtimeProvider, useRealtime } from '@ride/realtime';
import { HistoryPage, useRideUpdates } from '@ride/rides';
import { HelpPage } from '@ride/support';
import { Shell } from '@ride/ui';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { AccountPage } from './AccountPage';
import { DriverRidePage } from './DriverRidePage';
import { DutyProvider } from './duty';
import { EarningsPage } from './EarningsPage';
import { HomePage } from './HomePage';
import { Offers } from './Offers';

const Session = createSession('driver');
const LINKS = [{ to: '/', label: t('Drive') }, { to: '/rides', label: t('Trips') }, { to: '/earnings', label: t('Earnings') }, { to: '/account', label: t('Account') }, { to: '/help', label: t('Help') }];

export function App() {
  return (
    <Session>
      <Routes>
        {accountRoutes({ role: 'driver', tagline: t('Drive with your own car and see what you earn.') })}
        <Route element={<RequireAuth><RealtimeProvider topics={['ride-offers', 'ride-status', 'ride-chat', 'payment-status', 'support-chat']}><DutyProvider><Layout /></DutyProvider></RealtimeProvider></RequireAuth>}>
          <Route path="/" element={<HomePage />} />
          <Route path="/rides" element={<HistoryPage title={t('Your trips')} empty={t('You have not driven anyone yet')} />} />
          <Route path="/rides/:id" element={<DriverRidePage />} />
          <Route path="/earnings" element={<EarningsPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Session>
  );
}

function Layout() {
  const { connected } = useRealtime();
  useRideUpdates();
  return <Shell links={LINKS} connected={connected}><Offers /><Outlet /></Shell>;
}
