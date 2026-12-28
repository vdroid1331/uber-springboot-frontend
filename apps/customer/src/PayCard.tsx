import { api, type MockOutcome, type Order } from '@ride/api';
import { usePayment } from '@ride/rides';
import { Button, Card, Dialog, ErrorNotice, isUnpaid, Load, money, Notice, Spinner } from '@ride/ui';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

export function PayCard({ rideId }: { rideId: number }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [sent, setSent] = useState(false);
  const payment = usePayment(rideId, true, sent && 3000); // in case the live message is lost
  const start = useMutation({
    mutationFn: () => api.payments.order(rideId, crypto.randomUUID()),
    onSuccess: (created) => {
      setSent(false);
      setOrder(created);
    },
  });
  return (
    <Card title="Payment">
      <Load query={payment}>{(p) => {
        if (!isUnpaid(p.status)) return <Notice>{p.refundedPaise > 0 ? `${money(p.refundedPaise)} of ${money(p.amountPaise)} was refunded.` : `${money(p.amountPaise)} is paid. Thank you.`}</Notice>;
        if (sent && p.status === 'PENDING') return <p role="status" className="flex items-center gap-3"><Spinner /> Waiting for the bank. You can leave this page.</p>;
        const cash = p.method === 'CASH';
        return (
          <div className="space-y-3">
            {p.status === 'FAILED' && <Notice kind="error">The payment did not work. No money was taken. Please try again.</Notice>}
            {cash && <p>Give {money(p.amountPaise)} in cash to your driver, who then confirms it.</p>}
            <Button kind={cash ? 'secondary' : 'primary'} className="w-full" busy={start.isPending} onClick={() => start.mutate()}>{cash ? 'Pay online instead' : `Pay ${money(p.amountPaise)}`}</Button>
            <ErrorNotice error={start.error} />
          </div>
        );
      }}</Load>
      {order && <MockCheckout order={order} close={() => setOrder(null)} done={() => { setOrder(null); setSent(true); }} />}
    </Card>
  );
}

const OUTCOMES: Record<MockOutcome, string> = {
  SUCCEED: 'Pay successfully',
  FAIL: 'Let the bank refuse it',
  TIME_OUT: 'Never answer',
  LOSE_WEBHOOK: 'Pay, but lose the confirmation',
};

/** Stands in for a payment provider's page. A real provider brings its own. */
function MockCheckout({ order, close, done }: { order: Order; close: () => void; done: () => void }) {
  const pay = useMutation({ mutationFn: (outcome: MockOutcome) => api.payments.mockCheckout(order.orderId, outcome), onSuccess: done });
  return (
    <Dialog title={`Test payment of ${money(order.amountPaise)}`} onClose={close}>
      <p className="mb-4 text-muted">No real money is used. Choose what should happen.</p>
      <div className="grid gap-2">
        {(Object.keys(OUTCOMES) as MockOutcome[]).map((outcome) => (
          <Button key={outcome} kind={outcome === 'SUCCEED' ? 'primary' : 'secondary'} disabled={pay.isPending} onClick={() => pay.mutate(outcome)}>{OUTCOMES[outcome]}</Button>
        ))}
        <Button kind="quiet" onClick={close}>Not now</Button>
      </div>
      <ErrorNotice error={pay.error} />
    </Dialog>
  );
}
