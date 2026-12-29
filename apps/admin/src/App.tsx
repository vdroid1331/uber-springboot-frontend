import { AccountSettings, createSession, ForgotPasswordPage, GuestOnly, RequireAuth, ResetPasswordPage, useAccount } from '@ride/auth';
import { Empty, Loading, Title } from '@ride/ui';
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { CodePrompt } from './CodePrompt';
import { Frame } from './Frame';
import { ArticlesPage } from './pages/ArticlesPage';
import { AuditPage } from './pages/AuditPage';
import { BusinessesPage, BusinessPage, InvoicesPage } from './pages/Businesses';
import { DriverPage, DriversPage } from './pages/Drivers';
import { LivePage } from './pages/LivePage';
import { PaymentPage, PaymentsPage } from './pages/Payments';
import { PricingPage } from './pages/PricingPage';
import { RefundsPage } from './pages/RefundsPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { RiderPage, RidersPage } from './pages/Riders';
import { RidePage, RidesPage } from './pages/Rides';
import { SafetyPage } from './pages/SafetyPage';
import { StaffPage } from './pages/StaffPage';
import { SupportPage, TicketPage } from './pages/Support';
import { SystemPage } from './pages/SystemPage';
import { VouchersPage } from './pages/VouchersPage';
import { ZonesPage } from './pages/ZonesPage';
import { SignInPage } from './SignInPage';
import { SCREENS } from './screens';

const Session = createSession('admin');
// The chart library is large
const OverviewPage = lazy(() => import('./pages/OverviewPage'));

export function App() {
  return (
    <Session>
      <Routes>
        <Route path="/sign-in" element={<GuestOnly><SignInPage /></GuestOnly>} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<RequireAuth><Frame><Suspense fallback={<Loading />}><Outlet /></Suspense></Frame><CodePrompt /></RequireAuth>}>
          <Route path="/" element={<Start />} />
          <Route path="/overview" element={<Needs permission="dashboard:view"><OverviewPage /></Needs>} />
          <Route path="/live" element={<Needs permission="ride:view"><LivePage /></Needs>} />
          <Route path="/rides" element={<Needs permission="ride:view"><RidesPage /></Needs>} />
          <Route path="/rides/:id" element={<Needs permission="ride:view"><RidePage /></Needs>} />
          <Route path="/riders" element={<Needs permission="rider:view"><RidersPage /></Needs>} />
          <Route path="/riders/:id" element={<Needs permission="rider:view"><RiderPage /></Needs>} />
          <Route path="/drivers" element={<Needs permission="driver:view"><DriversPage /></Needs>} />
          <Route path="/drivers/:id" element={<Needs permission="driver:view"><DriverPage /></Needs>} />
          <Route path="/pricing" element={<Needs permission="pricing:manage"><PricingPage /></Needs>} />
          <Route path="/zones" element={<Needs permission="pricing:manage"><ZonesPage /></Needs>} />
          <Route path="/vouchers" element={<Needs permission="pricing:manage"><VouchersPage /></Needs>} />
          <Route path="/safety" element={<Needs permission="ride:manage"><SafetyPage /></Needs>} />
          <Route path="/businesses" element={<Needs permission="rider:view"><BusinessesPage /></Needs>} />
          <Route path="/businesses/:id" element={<Needs permission="rider:view"><BusinessPage /></Needs>} />
          <Route path="/invoices" element={<Needs permission="payment:view"><InvoicesPage /></Needs>} />
          <Route path="/support" element={<Needs permission="support:handle"><SupportPage /></Needs>} />
          <Route path="/support/:id" element={<Needs permission="support:handle"><TicketPage /></Needs>} />
          <Route path="/articles" element={<Needs permission="support:handle"><ArticlesPage /></Needs>} />
          <Route path="/reviews" element={<Needs permission="review:moderate"><ReviewsPage /></Needs>} />
          <Route path="/payments" element={<Needs permission="payment:view"><PaymentsPage /></Needs>} />
          <Route path="/payments/:id" element={<Needs permission="payment:view"><PaymentPage /></Needs>} />
          <Route path="/refunds" element={<Needs permission="refund:approve"><RefundsPage /></Needs>} />
          <Route path="/staff" element={<Needs permission="staff:manage"><StaffPage /></Needs>} />
          <Route path="/audit" element={<Needs permission="audit:view"><AuditPage /></Needs>} />
          <Route path="/system" element={<Needs permission="system:manage"><SystemPage /></Needs>} />
          <Route path="/account" element={<div className="max-w-2xl space-y-4"><Title>Account</Title><AccountSettings /></div>} />
          <Route path="*" element={<Empty title="There is no such page" />} />
        </Route>
      </Routes>
    </Session>
  );
}

/** Opens the first screen this person may see. */
function Start() {
  const { permissions } = useAccount();
  const first = SCREENS.find((screen) => permissions.includes(screen.permission));
  return <Navigate to={first?.to ?? '/account'} replace />;
}

/** Only hides what would not work anyway. The services check every request themselves. */
function Needs({ permission, children }: { permission: string; children: ReactNode }) {
  return useAccount().permissions.includes(permission) ? children : <Empty title="You do not have access to this page">Ask a super admin if you need it.</Empty>;
}
