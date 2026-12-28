import { Route } from 'react-router';
import { ForgotPasswordPage, ResetPasswordPage, SignInPage, SignUpPage, VerifyEmailPage, type AppText } from './pages';
import { GuestOnly } from './session';

export { AccountSettings } from './AccountSettings';
export { createSession, RequireAuth, useAccount } from './session';

/** The pages that work without signing in. */
export const accountRoutes = (text: AppText) => (
  <>
    <Route path="/sign-in" element={<GuestOnly><SignInPage {...text} /></GuestOnly>} />
    <Route path="/sign-up" element={<GuestOnly><SignUpPage {...text} /></GuestOnly>} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/verify-email" element={<VerifyEmailPage />} />
  </>
);
