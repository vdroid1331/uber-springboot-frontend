import { api, type ReceivedReview } from '@ride/api';
import { t } from '@ride/i18n';
import { Button, Card, Dialog, Field, Load, Notice, Rating, useZodForm } from '@ride/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';

/** What others wrote. Something that is not acceptable can be reported, and staff look at it. */
export function ReceivedReviews() {
  const reviews = useQuery({ queryKey: ['received-reviews'], queryFn: api.received.list });
  const [reporting, setReporting] = useState<ReceivedReview | null>(null);
  return (
    <Card title={t('Reviews about you')}>
      <Load query={reviews}>{(list) => {
        const written = list.filter((r) => r.content);
        return written.length === 0 ? <p className="text-muted">{t('Nobody has written anything yet.')}</p> : (
          <ul className="divide-y divide-line">
            {written.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-2">
                <p className="min-w-0 break-words"><Rating value={r.rating} /> {r.content}</p>
                {r.reported ? <span className="shrink-0 text-sm text-muted">{t('Reported')}</span> : <Button kind="quiet" onClick={() => setReporting(r)}>{t('Report')}</Button>}
              </li>
            ))}
          </ul>
        );
      }}</Load>
      {reporting && <Report review={reporting} close={() => setReporting(null)} />}
    </Card>
  );
}

function Report({ review, close }: { review: ReceivedReview; close: () => void }) {
  const queries = useQueryClient();
  const { field, submit, busy, formError } = useZodForm(z.object({ reason: z.string().trim().min(1, t('Say what is wrong')).max(500) }), { reason: '' });
  return (
    <Dialog title={t('Report this review')} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ reason }) => {
        await api.received.report(review.id, reason);
        await queries.invalidateQueries({ queryKey: ['received-reviews'] });
        close();
      })}>
        <p className="break-words text-muted">{review.content}</p>
        <Field label={t('What is wrong with it?')} {...field('reason')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" busy={busy}>{t('Report')}</Button>
          <Button kind="secondary" onClick={close}>{t('Close')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
