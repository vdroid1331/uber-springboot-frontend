import { api, type Ride } from '@ride/api';
import { rich, t } from '@ride/i18n';
import { currentPosition } from '@ride/map';
import { BRAND, Button, buttonClass, Card, Dialog, ErrorNotice, Load, Notice } from '@ride/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';

const createLink = async (rideId: number) => `${location.origin}/share/${(await api.rides.share(rideId)).token}`;

/** Help in an emergency, and for riders a link with which others can follow the ride. */
export function SafetyCard({ ride, by }: { ride: Ride; by: 'rider' | 'driver' }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const share = useMutation({
    mutationFn: () => createLink(ride.bookingId),
    onSuccess: async (url) => {
      setNote(null);
      try {
        if (navigator.share) return await navigator.share({ title: t('My ride with {brand}', { brand: BRAND }), url });
        await navigator.clipboard.writeText(url);
        setNote(t('The link is copied. Send it to someone you trust.'));
      } catch {
        // They closed the window of the phone, or the browser does not allow copying. The link is on the page.
      }
    },
  });
  return (
    <Card title={t('Safety')}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {by === 'rider' && <Button kind="secondary" className="flex-1" busy={share.isPending} onClick={() => share.mutate()}>{t('Share my ride')}</Button>}
          <Button kind="danger" className="flex-1" onClick={() => setOpen(true)}>{t('Emergency')}</Button>
        </div>
        {share.data && (
          <div className="text-sm">
            <p role="status">{note ?? t('Anyone with this link can follow the ride until 30 minutes after it ends.')}</p>
            <a dir="ltr" href={share.data} className="break-all text-accent underline">{share.data}</a>
          </div>
        )}
        <ErrorNotice error={share.error} />
      </div>
      {open && <Emergency ride={ride} by={by} close={() => setOpen(false)} />}
    </Card>
  );
}

function Emergency({ ride, by, close }: { ride: Ride; by: 'rider' | 'driver'; close: () => void }) {
  const alert = useMutation({
    mutationFn: async () => {
      // The place can take a while, and help should not wait for it
      const place = currentPosition().catch(() => null);
      await api.rides.sos(ride.bookingId, null);
      void place.then((position) => position && api.rides.sos(ride.bookingId, position).catch(() => null));
    },
  });
  return (
    <Dialog title={t('Do you need help?')} onClose={close}>
      <div className="space-y-4">
        <p>{t('If someone is in danger, call the emergency number first.')}</p>
        <a href="tel:112" className={`${buttonClass('danger')} w-full`}>{t('Call 112')}</a>
        {alert.isSuccess ? <Notice>{t('Our safety team knows about your ride and where the car is. They look at it now.')}</Notice>
          : <Button kind="secondary" className="w-full" busy={alert.isPending} onClick={() => alert.mutate()}>{t('Alert our safety team')}</Button>}
        <ErrorNotice error={alert.error} />
        {by === 'rider' && <TellContacts rideId={ride.bookingId} />}
        <Button kind="quiet" onClick={close}>{t('Close')}</Button>
      </div>
    </Dialog>
  );
}

/** Opens a ready message on the phone. The rider sends it from their own number. */
function TellContacts({ rideId }: { rideId: number }) {
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: api.rider.contacts });
  const link = useQuery({ queryKey: ['share-link', rideId], queryFn: () => createLink(rideId), staleTime: Infinity, retry: false, enabled: !!contacts.data?.length });
  const text = encodeURIComponent(`${t('I need help.')} ${link.data ? `${t('Follow my ride here:')} ${link.data}` : t('I am in a taxi.')}`);
  return (
    <Load query={contacts}>{(all) => all.length === 0 ? <p className="text-sm text-muted">{rich('Add people you trust in your {account}, to reach them from here.', { account: <Link to="/account" className="underline">{t('account')}</Link> })}</p> : (
      <div>
        <h3 className="mb-1 font-medium">{t('Message someone you trust')}</h3>
        <ul className="flex flex-wrap gap-2">
          {all.map((c) => <li key={c.id}><a href={`sms:${c.phoneNumber}?&body=${text}`} className={buttonClass('secondary')}>{c.name}</a></li>)}
        </ul>
      </div>
    )}</Load>
  );
}
