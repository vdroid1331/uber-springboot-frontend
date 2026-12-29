import { accountRoutes, createSession, RequireAuth } from '@ride/auth';
import { RealtimeProvider, useRealtime, useTopic } from '@ride/realtime';
import { HistoryPage, useRideUpdates } from '@ride/rides';
import { HelpPage } from '@ride/support';
import { Shell } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { AccountPage } from './AccountPage';
import { BookPage } from './BookPage';
import { CustomerRidePage } from './RidePage';

const Session = createSession('rider');
const LINKS = [{ to: '/', label: 'Book' }, { to: '/rides', label: 'Rides' }, { to: '/account', label: 'Account' }, { to: '/help', label: 'Help' }];

export function App() {
  return (
    <Session>
      <Routes>
        {accountRoutes({ role: 'rider', tagline: 'Book a ride and follow your driver live.' })}
        <Route element={<RequireAuth><RealtimeProvider topics={['ride-status', 'driver-location', 'payment-status', 'support-chat']}><Layout /></RealtimeProvider></RequireAuth>}>
          <Route path="/" element={<BookPage />} />
          <Route path="/rides" element={<HistoryPage title="Your rides" empty="You have not taken a ride yet" />} />
          <Route path="/rides/:id" element={<CustomerRidePage />} />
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
  const queries = useQueryClient();
  useRideUpdates();
  useTopic('driver-location', (message) => queries.setQueryData(['driver-location', message.bookingId], message));
  return <Shell links={LINKS} connected={connected}><Outlet /></Shell>;
}
