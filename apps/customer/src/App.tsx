import { t } from '@ride/i18n';
import { accountRoutes, createSession, RequireAuth } from '@ride/auth';
import { RealtimeProvider, useRealtime, useTopic } from '@ride/realtime';
import { HistoryPage, useRideUpdates } from '@ride/rides';
import { HelpPage } from '@ride/support';
import { Shell } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { AccountPage } from './AccountPage';
import { BookPage } from './BookPage';
import { BusinessPage } from './BusinessPage';
import { CustomerRidePage } from './RidePage';
import { SharePage } from './SharePage';

const Session = createSession('rider');
const LINKS = [{ to: '/', label: t('Book') }, { to: '/rides', label: t('Rides') }, { to: '/account', label: t('Account') }, { to: '/help', label: t('Help') }];

export function App() {
  return (
    <Session>
      <Routes>
        {accountRoutes({ role: 'rider', tagline: t('Book a ride and follow your driver live.') })}
        <Route path="/share/:token" element={<SharePage />} />
        <Route element={<RequireAuth><RealtimeProvider topics={['ride-status', 'ride-chat', 'driver-location', 'payment-status', 'support-chat']}><Layout /></RealtimeProvider></RequireAuth>}>
          <Route path="/" element={<BookPage />} />
          <Route path="/rides" element={<HistoryPage title={t('Your rides')} empty={t('You have not taken a ride yet')} />} />
          <Route path="/rides/:id" element={<CustomerRidePage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/business" element={<BusinessPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Session>
  );
}

function Layout() {
  const { connected } = useRealtime();
  const queries = useQueryClient();
  useRideUpdates();
  useTopic('driver-location', (message) => queries.setQueryData(['driver-location', message.bookingId], message));
  return <Shell links={LINKS} connected={connected}><Outlet /></Shell>;
}
