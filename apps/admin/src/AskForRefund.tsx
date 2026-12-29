import { staffApi, type CurrencyCode } from '@ride/api';
import { Button, Dialog, Field, money, Notice, useZodForm } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { useMay } from './screens';

/** Staff only ask. Someone who may approve refunds decides, and the payment service then sends the money. */
export function AskForRefund({ rideId, leftPaise, currency }: { rideId: number; leftPaise: number; currency: CurrencyCode }) {
  const may = useMay();
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  if (leftPaise <= 0 || !(may('support:handle') || may('refund:approve'))) return null;
  if (asked) return <Notice>The refund is waiting for approval.</Notice>;
  return (
    <>
      <Button kind="secondary" onClick={() => setOpen(true)}>Ask for a refund</Button>
      {open && <RefundDialog rideId={rideId} leftPaise={leftPaise} currency={currency} close={() => setOpen(false)} done={() => setAsked(true)} />}
    </>
  );
}

function RefundDialog({ rideId, leftPaise, currency, close, done }: { rideId: number; leftPaise: number; currency: CurrencyCode; close: () => void; done: () => void }) {
  const queries = useQueryClient();
  const [key] = useState(() => crypto.randomUUID()); // a second click is the same request
  const schema = z.object({
    amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount, like 12.50').refine((v) => Number(v) > 0 && Math.round(Number(v) * 100) <= leftPaise, `At most ${money(leftPaise, currency)}`),
    reason: z.string().trim().min(1, 'Give a reason').max(255),
  });
  const { field, submit, busy, formError } = useZodForm(schema, { amount: String(leftPaise / 100), reason: '' });
  return (
    <Dialog title={`Refund for ride ${rideId}`} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ amount, reason }) => {
        await staffApi.payments.askForRefund(rideId, Math.round(Number(amount) * 100), reason, key);
        await Promise.all([queries.invalidateQueries({ queryKey: ['payments'] }), queries.invalidateQueries({ queryKey: ['refunds'] })]);
        done();
        close();
      })}>
        <Field label={`Amount (${currency})`} inputMode="decimal" hint={`At most ${money(leftPaise, currency)}`} {...field('amount')} />
        <Field label="Reason" {...field('reason')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" busy={busy}>Ask for refund</Button>
          <Button kind="secondary" onClick={close}>Close</Button>
        </div>
      </form>
    </Dialog>
  );
}
