import { api } from '@ride/api';
import { t, translated } from '@ride/i18n';
import { BRAND, Button, ErrorNotice, Field, Loading, Notice, useZodForm, phoneNumber } from '@ride/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { LanguageChooser } from './LanguageChooser';
import { useSignIn } from './session';

export type AppText = { role: 'rider' | 'driver'; tagline: string };

const email = z.email(t('Enter an email address'));
const newPassword = z.string().min(10, t('Use at least 10 characters')).refine((p) => new TextEncoder().encode(p).length <= 72, t('This password is too long'));

/** The frame of the pages without a menu. */
export function AccountPage({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center p-6">
      <p className="mb-6 text-xl font-bold text-accent">{BRAND}</p>
      <h1 className="mb-4 text-2xl font-semibold">{title}</h1>
      <div className="space-y-4">{children}</div>
      {footer && <div className="mt-6 text-muted">{footer}</div>}
      {translated && <div className="mt-8"><LanguageChooser /></div>}
    </main>
  );
}

const TextLink = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="font-medium text-accent underline underline-offset-4">{children}</Link>;

export function SignInPage({ tagline }: AppText) {
  const signIn = useSignIn();
  const { field, submit, busy, formError } = useZodForm(z.object({ email, password: z.string().min(1, t('Enter your password')) }), { email: '', password: '' });
  return (
    <AccountPage title={t('Sign in')} footer={<>{t('New here?')} <TextLink to="/sign-up">{t('Create an account')}</TextLink></>}>
      <p className="text-muted">{tagline}</p>
      <form noValidate className="space-y-4" onSubmit={submit((v) => signIn(v.email, v.password))}>
        <Field label={t('Email')} type="email" autoComplete="email" {...field('email')} />
        <Field label={t('Password')} type="password" autoComplete="current-password" {...field('password')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} className="w-full">{t('Sign in')}</Button>
      </form>
      <TextLink to="/forgot-password">{t('Forgot your password?')}</TextLink>
    </AccountPage>
  );
}

const signUpSchema = z.object({
  name: z.string().trim().min(1, t('Enter your name')).max(100),
  email,
  phoneNumber,
  password: newPassword,
});

export function SignUpPage({ role, tagline }: AppText) {
  const signIn = useSignIn();
  const { field, submit, busy, formError } = useZodForm(signUpSchema, { name: '', email: '', phoneNumber: '+91', password: '' });
  return (
    <AccountPage title={t('Create an account')} footer={<>{t('Already have one?')} <TextLink to="/sign-in">{t('Sign in')}</TextLink></>}>
      <p className="text-muted">{tagline}</p>
      <form noValidate className="space-y-4" onSubmit={submit(async (v) => {
        await api.auth.signUp(role, v);
        await signIn(v.email, v.password);
      })}>
        <Field label={t('Name')} autoComplete="name" {...field('name')} />
        <Field label={t('Email')} type="email" autoComplete="email" {...field('email')} />
        <Field label={t('Phone number')} type="tel" autoComplete="tel" {...field('phoneNumber')} />
        <Field label={t('Password')} type="password" autoComplete="new-password" hint={t('At least 10 characters')} {...field('password')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} className="w-full">{t('Create account')}</Button>
      </form>
    </AccountPage>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const { field, submit, busy, formError } = useZodForm(z.object({ email }), { email: '' });
  return (
    <AccountPage title={t('Reset your password')} footer={<TextLink to="/sign-in">{t('Back to sign in')}</TextLink>}>
      {sent ? <Notice>{t('If there is an account with this email, a link is on its way. It works for 30 minutes.')}</Notice> : (
        <form noValidate className="space-y-4" onSubmit={submit((v) => api.auth.forgotPassword(v.email).then(() => setSent(true)))}>
          <Field label={t('Email')} type="email" autoComplete="email" {...field('email')} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <Button type="submit" busy={busy} className="w-full">{t('Send link')}</Button>
        </form>
      )}
    </AccountPage>
  );
}

/** The token is after the #, so it never reaches a server log. It is removed from the address bar as well. */
function useLinkToken() {
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'));
  useEffect(() => {
    if (location.hash) history.replaceState(history.state, '', location.pathname);
  }, []);
  return token;
}

export function ResetPasswordPage() {
  const token = useLinkToken();
  const [done, setDone] = useState(false);
  const { field, submit, busy, formError } = useZodForm(z.object({ password: newPassword }), { password: '' });
  return (
    <AccountPage title={t('Choose a new password')} footer={<TextLink to="/sign-in">{t('Go to sign in')}</TextLink>}>
      {done ? <Notice>{t('Your password was changed. Please sign in with the new one.')}</Notice> : !token ? <Notice kind="error">{t('This link is not complete. Open it from the email again.')}</Notice> : (
        <form noValidate className="space-y-4" onSubmit={submit((v) => api.auth.resetPassword(token, v.password).then(() => setDone(true)))}>
          <Field label={t('New password')} type="password" autoComplete="new-password" hint={t('At least 10 characters')} {...field('password')} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <Button type="submit" busy={busy} className="w-full">{t('Change password')}</Button>
        </form>
      )}
    </AccountPage>
  );
}

export function VerifyEmailPage() {
  const token = useLinkToken();
  const queries = useQueryClient();
  const verify = useMutation({ mutationFn: api.auth.verifyEmail, onSuccess: () => queries.invalidateQueries({ queryKey: ['me'] }) });
  const started = useRef(false);
  const { mutate } = verify;
  useEffect(() => {
    if (token && !started.current) {
      started.current = true; // the link works only once
      mutate(token);
    }
  }, [token, mutate]);
  return (
    <AccountPage title={t('Confirm your email')} footer={<TextLink to="/">{t('Continue')}</TextLink>}>
      {!token ? <Notice kind="error">{t('This link is not complete. Open it from the email again.')}</Notice>
        : verify.isSuccess ? <Notice>{t('Your email address is confirmed.')}</Notice>
        : verify.error ? <ErrorNotice error={verify.error} /> : <Loading label={t('Checking the link')} />}
    </AccountPage>
  );
}
