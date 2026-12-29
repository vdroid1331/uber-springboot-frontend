import { api, type CancelReason, type Ride } from '@ride/api';
import { t } from '@ride/i18n';
import { Button, CANCEL_REASONS, Dialog, ErrorNotice, Load, money } from '@ride/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useShowRide } from './queries';

export function CancelRide({ ride, by }: { ride: Ride; by: 'rider' | 'driver' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="secondary" className="w-full" onClick={() => setOpen(true)}>{t('Cancel ride')}</Button>
      {open && <CancelDialog ride={ride} by={by} close={() => setOpen(false)} />}
    </>
  );
}

function CancelDialog({ ride, by, close }: { ride: Ride; by: 'rider' | 'driver'; close: () => void }) {
  const [reason, setReason] = useState<CancelReason | null>(null);
  const showRide = useShowRide();
  const fee = useQuery({ queryKey: ['cancellation-fee', ride.bookingId], queryFn: () => api.rides.cancellationFee(ride.bookingId), enabled: by === 'rider', staleTime: 0, gcTime: 0 });
  const cancel = useMutation({ mutationFn: (why: CancelReason) => api.rides.cancel(ride.bookingId, why), onSuccess: (cancelled) => { showRide(cancelled); close(); } });
  const reasons = (Object.keys(CANCEL_REASONS) as CancelReason[]).filter((r) => CANCEL_REASONS[r].by === by);
  return (
    <Dialog title={t('Cancel this ride?')} onClose={close}>
      <div className="space-y-4">
        {by === 'rider' && <Load query={fee}>{({ feePaise }) => <p>{feePaise > 0 ? t('Your driver is already on the way, so this costs {price}.', { price: money(feePaise, ride.currency) }) : t('This is free.')}</p>}</Load>}
        <fieldset>
          <legend className="mb-1 font-medium">{t('Why are you cancelling?')}</legend>
          {reasons.map((r) => (
            <label key={r} className="flex min-h-11 items-center gap-3">
              <input type="radio" name="reason" className="size-5 accent-accent" checked={reason === r} onChange={() => setReason(r)} />
              {CANCEL_REASONS[r].text}
            </label>
          ))}
        </fieldset>
        <ErrorNotice error={cancel.error} />
        <div className="flex gap-2">
          <Button kind="danger" disabled={!reason} busy={cancel.isPending} onClick={() => reason && cancel.mutate(reason)}>{t('Cancel ride')}</Button>
          <Button kind="secondary" onClick={close}>{t('Keep ride')}</Button>
        </div>
      </div>
    </Dialog>
  );
}
