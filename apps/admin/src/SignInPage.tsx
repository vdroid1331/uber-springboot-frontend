import { api, type SignInStep } from '@ride/api';
import { AccountPage, useEnter } from '@ride/auth';
import { Button, Field, Notice, useZodForm } from '@ride/ui';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';

/** Staff need their password and a code from an authenticator app. The first time, this also connects the app. */
export function SignInPage() {
  const enter = useEnter();
  const [step, setStep] = useState<SignInStep | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  if (recoveryCodes) return <RecoveryCodes codes={recoveryCodes} done={enter} />;
  if (step?.challenge) {
    return <CodeStep step={step} back={() => setStep(null)} done={async (codes) => { if (codes?.length) setRecoveryCodes(codes); else await enter(); }} />;
  }
  return <PasswordStep done={setStep} />;
}

function PasswordStep({ done }: { done: (step: SignInStep) => void }) {
  const { field, submit, busy, formError } = useZodForm(
    z.object({ email: z.email('Enter an email address'), password: z.string().min(1, 'Enter your password') }), { email: '', password: '' });
  return (
    <AccountPage title="Sign in" footer={<Link to="/forgot-password" className="font-medium text-accent underline underline-offset-4">Forgot your password?</Link>}>
      <p className="text-muted">For staff.</p>
      <form noValidate className="space-y-4" onSubmit={submit(async (v) => done(await api.auth.signIn(v.email, v.password)))}>
        <Field label="Email" type="email" autoComplete="email" {...field('email')} />
        <Field label="Password" type="password" autoComplete="current-password" {...field('password')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Continue</Button>
      </form>
    </AccountPage>
  );
}

function CodeStep({ step, back, done }: { step: SignInStep; back: () => void; done: (recoveryCodes: string[] | null) => Promise<void> }) {
  const first = step.next === 'SET_UP_TOTP';
  const { field, submit, busy, formError } = useZodForm(z.object({ code: z.string().trim().min(6, 'Enter the code') }), { code: '' });
  return (
    <AccountPage title={first ? 'Connect your authenticator app' : 'Enter your code'} footer={<Button kind="quiet" onClick={back}>Start again</Button>}>
      {first && step.totpUri && step.totpSecret ? (
        <>
          <p>Staff sign in with a code as well. Scan this with an authenticator app, then enter the code it shows.</p>
          <div className="w-fit rounded-lg bg-white p-4"><QRCodeSVG value={step.totpUri} size={176} title="QR code for your authenticator app" /></div>
          <p className="text-muted">You cannot scan it? Type this into the app: <code className="break-all text-ink">{step.totpSecret.match(/.{1,4}/g)?.join(' ')}</code></p>
        </>
      ) : <p className="text-muted">Open your authenticator app. If you do not have it, use one of your recovery codes.</p>}
      <form noValidate className="space-y-4" onSubmit={submit(async ({ code }) => done((await api.auth.signInCode(step.challenge!, code)).recoveryCodes))}>
        <Field label="Code" autoComplete="one-time-code" {...field('code')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} className="w-full">Sign in</Button>
      </form>
    </AccountPage>
  );
}

function RecoveryCodes({ codes, done }: { codes: string[]; done: () => Promise<void> }) {
  return (
    <AccountPage title="Save your recovery codes">
      <p>Each one works once if you lose your phone. They are not shown again, so keep them in a safe place.</p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border border-line bg-card p-4 font-mono">{codes.map((code) => <li key={code}>{code}</li>)}</ul>
      <Button kind="secondary" onClick={() => void navigator.clipboard.writeText(codes.join('\n'))}>Copy</Button>
      <Button className="w-full" onClick={() => void done()}>I have saved them</Button>
    </AccountPage>
  );
}
