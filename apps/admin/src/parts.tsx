import type { ApprovalStatus, PaymentStatus, RideStatus } from '@ride/api';
import { Button, Dialog, Field, isOpen, Notice, PAYMENT_STATUS, RIDE_STATUS, useZodForm } from '@ride/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';

export const APPROVAL: Record<ApprovalStatus, string> = { PENDING: 'Waiting for approval', APPROVED: 'Approved', DENIED: 'Not approved' };
export const REFUND: Record<string, string> = { REQUESTED: 'Waiting for a decision', APPROVED: 'On its way', DONE: 'Refunded', REJECTED: 'Rejected' };

type Tone = 'good' | 'bad' | 'open' | 'quiet';
const TONES: Record<Tone, [sign: string, look: string]> = {
  good: ['✓', 'bg-accent-soft'],
  bad: ['!', 'bg-danger-soft'],
  open: ['…', 'bg-warn-soft'],
  quiet: ['–', 'border border-line'],
};

/** The sign and the words carry the meaning, the colour only helps. */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const [sign, look] = TONES[tone];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm whitespace-nowrap ${look}`}><span aria-hidden className="font-bold">{sign}</span>{children}</span>;
}

export const RideBadge = ({ status }: { status: RideStatus }) => (
  <Badge tone={isOpen(status) ? 'open' : status === 'COMPLETED' ? 'good' : status === 'NO_DRIVER_FOUND' ? 'bad' : 'quiet'}>{RIDE_STATUS[status]}</Badge>
);
export const PaymentBadge = ({ status }: { status: PaymentStatus | null }) =>
  status && <Badge tone={status === 'PAID' ? 'good' : status === 'FAILED' ? 'bad' : status === 'PENDING' ? 'open' : 'quiet'}>{PAYMENT_STATUS[status]}</Badge>;
export const ApprovalBadge = ({ status }: { status: ApprovalStatus }) => <Badge tone={status === 'APPROVED' ? 'good' : status === 'DENIED' ? 'bad' : 'open'}>{APPROVAL[status]}</Badge>;
export const Suspended = () => <Badge tone="bad">Suspended</Badge>;

const LINK = 'font-medium text-accent underline underline-offset-4';
export const Go = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className={LINK}>{children}</Link>;
/** An ID that opens what it is about. */
export const RiderLink = ({ id }: { id: number }) => <Go to={`/riders/${id}`}>Rider {id}</Go>;
export const DriverLink = ({ id }: { id: number | null }) => (id ? <Go to={`/drivers/${id}`}>Driver {id}</Go> : <span className="text-muted">None</span>);
export const RideLink = ({ id }: { id: number }) => <Go to={`/rides/${id}`}>Ride {id}</Go>;

export const ID = /^\d+$/;

type Ask = { title: string; children?: ReactNode; label?: string; confirm: string; danger?: boolean; onConfirm: (reason: string) => Promise<unknown>; close: () => void };

/** Asks for a reason before something is done. It is kept in the audit log. */
export function ReasonDialog({ title, children, label = 'Reason', confirm, danger = false, onConfirm, close }: Ask) {
  const { field, submit, busy, formError } = useZodForm(z.object({ reason: z.string().trim().min(1, 'Give a reason').max(500) }), { reason: '' });
  return (
    <Dialog title={title} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ reason }) => { await onConfirm(reason); close(); })}>
        {children}
        <Field label={label} hint="Kept in the audit log" {...field('reason')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" kind={danger ? 'danger' : 'primary'} busy={busy}>{confirm}</Button>
          <Button kind="secondary" onClick={close}>Close</Button>
        </div>
      </form>
    </Dialog>
  );
}
