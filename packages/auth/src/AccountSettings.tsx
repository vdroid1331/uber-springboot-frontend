import { api } from '@ride/api';
import { Button, Card, Dialog, ErrorNotice, Field, formatDateTime, Load, Notice, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { useAccount, useSignOut } from './session';

/** Contact details, password and devices. The same in every app. */
export function AccountSettings() {
  return <><Contact /><Password /><Devices /></>;
}

function Contact() {
  const account = useAccount();
  const queries = useQueryClient();
  const link = useMutation({ mutationFn: api.auth.sendEmailLink });
  const sms = useMutation({ mutationFn: api.auth.sendPhoneCode });
  const { field, submit, busy, formError } = useZodForm(z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6 digits') }), { code: '' });
  return (
    <Card title="Contact">
      <div className="space-y-4">
        <div>
          <p>{account.email} <span className="text-muted">{account.emailVerified ? '(confirmed)' : '(not confirmed)'}</span></p>
          {!account.emailVerified && (link.isSuccess ? <p className="text-muted">We sent you a link. It works for 24 hours.</p>
            : <Button kind="quiet" busy={link.isPending} onClick={() => link.mutate()}>Send a new link</Button>)}
          <ErrorNotice error={link.error} />
        </div>
        {account.phoneNumber && <div>
          <p>{account.phoneNumber} <span className="text-muted">{account.phoneVerified ? '(confirmed)' : '(not confirmed)'}</span></p>
          {!account.phoneVerified && (sms.isSuccess ? (
            <form noValidate className="mt-2 flex items-end gap-2" onSubmit={submit(async ({ code }) => {
              await api.auth.verifyPhone(code);
              await queries.invalidateQueries({ queryKey: ['me'] });
            })}>
              <Field label="Code from the message" inputMode="numeric" autoComplete="one-time-code" maxLength={6} {...field('code')} />
              <Button type="submit" busy={busy}>Confirm</Button>
            </form>
          ) : <Button kind="quiet" busy={sms.isPending} onClick={() => sms.mutate()}>Send a code</Button>)}
          {formError && <Notice kind="error">{formError}</Notice>}
          <ErrorNotice error={sms.error} />
        </div>}
      </div>
    </Card>
  );
}

const passwords = z.object({ currentPassword: z.string().min(1, 'Enter your password'), newPassword: z.string().min(10, 'Use at least 10 characters').max(72) });

function Password() {
  const signOut = useSignOut();
  const { field, submit, busy, formError } = useZodForm(passwords, { currentPassword: '', newPassword: '' });
  return (
    <Card>
      <details>
        <summary className="text-lg font-semibold">Change password</summary>
        <form noValidate className="mt-4 space-y-4" onSubmit={submit(async (v) => {
          await api.auth.changePassword(v.currentPassword, v.newPassword);
          await signOut();
        })}>
          <Field label="Current password" type="password" autoComplete="current-password" {...field('currentPassword')} />
          <Field label="New password" type="password" autoComplete="new-password" {...field('newPassword')} hint="You sign in again on every device" />
          {formError && <Notice kind="error">{formError}</Notice>}
          <Button type="submit" busy={busy}>Change password</Button>
        </form>
      </details>
    </Card>
  );
}

function deviceName(userAgent: string | null) {
  const find = (names: [RegExp, string][]) => names.find(([pattern]) => pattern.test(userAgent ?? ''))?.[1];
  const browser = find([[/Edg\//, 'Edge'], [/Firefox\//, 'Firefox'], [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']]);
  const system = find([[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Mac OS/, 'macOS'], [/Linux/, 'Linux']]);
  return browser && system ? `${browser} on ${system}` : 'Unknown device';
}

function Devices() {
  const queries = useQueryClient();
  const signOut = useSignOut();
  const [asking, setAsking] = useState(false);
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: api.auth.sessions });
  const end = useMutation({ mutationFn: api.auth.endSession, onSuccess: () => queries.invalidateQueries({ queryKey: ['sessions'] }) });
  const leave = useMutation({ mutationFn: signOut });
  return (
    <Card title="Signed-in devices">
      <Load query={sessions}>{(list) => (
        <ul className="divide-y divide-line">
          {list.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p>{deviceName(s.userAgent)}{s.current && ' (this one)'}</p>
                <p className="text-sm text-muted">Last used {formatDateTime(s.lastUsedAt)}</p>
              </div>
              {!s.current && <Button kind="secondary" busy={end.isPending && end.variables === s.id} onClick={() => end.mutate(s.id)}>Sign out</Button>}
            </li>
          ))}
        </ul>
      )}</Load>
      <ErrorNotice error={end.error ?? leave.error} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button kind="secondary" busy={leave.isPending} onClick={() => leave.mutate(false)}>Sign out</Button>
        <Button kind="quiet" onClick={() => setAsking(true)}>Sign out everywhere</Button>
      </div>
      {asking && (
        <Dialog title="Sign out on all devices?" onClose={() => setAsking(false)}>
          <p>This includes the one you are using now.</p>
          <div className="mt-4 flex gap-2">
            <Button busy={leave.isPending} onClick={() => leave.mutate(true)}>Sign out everywhere</Button>
            <Button kind="secondary" onClick={() => setAsking(false)}>Keep them</Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
