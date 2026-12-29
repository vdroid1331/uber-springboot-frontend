import { api, type MockOutcome, type Order } from '@ride/api';
import { t } from '@ride/i18n';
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
    <Card title={t('Payment')}>
      <Load query={payment}>{(p) => {
        const amount = money(p.amountPaise, p.currency);
        if (!isUnpaid(p.status)) return <Notice>{p.refundedPaise > 0 ? t('{refunded} of {amount} was refunded.', { refunded: money(p.refundedPaise, p.currency), amount }) : p.method === 'BUSINESS' ? t('Your company pays {amount}.', { amount }) : t('{amount} is paid. Thank you.', { amount })}</Notice>;
        if (sent && p.status === 'PENDING') return <p role="status" className="flex items-center gap-3"><Spinner /> {t('Waiting for the bank. You can leave this page.')}</p>;
        const cash = p.method === 'CASH';
        return (
          <div className="space-y-3">
            {p.status === 'FAILED' && <Notice kind="error">{t('The payment did not work. No money was taken. Please try again.')}</Notice>}
            {cash && <p>{t('Give {amount} in cash to your driver, who then confirms it.', { amount })}</p>}
            <Button kind={cash ? 'secondary' : 'primary'} className="w-full" busy={start.isPending} onClick={() => start.mutate()}>{cash ? t('Pay online instead') : t('Pay {amount}', { amount })}</Button>
            <ErrorNotice error={start.error} />
          </div>
        );
      }}</Load>
      {order && <MockCheckout order={order} close={() => setOrder(null)} done={() => { setOrder(null); setSent(true); }} />}
    </Card>
  );
}

const OUTCOMES: Record<MockOutcome, string> = {
  SUCCEED: t('Pay successfully'),
  FAIL: t('Let the bank refuse it'),
  TIME_OUT: t('Never answer'),
  LOSE_WEBHOOK: t('Pay, but lose the confirmation'),
};

/** Stands in for a payment provider's page. A real provider brings its own. */
function MockCheckout({ order, close, done }: { order: Order; close: () => void; done: () => void }) {
  const pay = useMutation({ mutationFn: (outcome: MockOutcome) => api.payments.mockCheckout(order.orderId, outcome), onSuccess: done });
  return (
    <Dialog title={t('Test payment of {amount}', { amount: money(order.amountPaise, order.currency) })} onClose={close}>
      <p className="mb-4 text-muted">{t('No real money is used. Choose what should happen.')}</p>
      <div className="grid gap-2">
        {(Object.keys(OUTCOMES) as MockOutcome[]).map((outcome) => (
          <Button key={outcome} kind={outcome === 'SUCCEED' ? 'primary' : 'secondary'} disabled={pay.isPending} onClick={() => pay.mutate(outcome)}>{OUTCOMES[outcome]}</Button>
        ))}
        <Button kind="quiet" onClick={close}>{t('Not now')}</Button>
      </div>
      <ErrorNotice error={pay.error} />
    </Dialog>
  );
}
