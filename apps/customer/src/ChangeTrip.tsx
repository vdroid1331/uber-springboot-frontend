import { api, type Place, type Ride } from '@ride/api';
import { t } from '@ride/i18n';
import { useShowRide } from '@ride/rides';
import { Button, Card, Dialog, distance, duration, ErrorNotice, money } from '@ride/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PlaceInput } from './PlaceInput';
import { placesOf, StopsEditor, toStop, type Stops } from './StopsEditor';

export const canChange = (ride: Ride) => (ride.service === 'RIDE' || ride.service === 'INTERCITY') && ['DRIVER_ASSIGNED', 'CAB_ARRIVED', 'IN_RIDE'].includes(ride.bookingStatus);

const place = (location: Place['location'], address: string | null): Place => ({ name: address ?? t('A point on the map'), address: '', location });

/** Another destination or more stops, also while driving. The rider sees the new price before anything changes. */
export function ChangeTrip({ ride }: { ride: Ride }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button kind="secondary" className="w-full" onClick={() => setOpen(true)}>{t('Change destination or stops')}</Button>;
  return <ChangeForm ride={ride} close={() => setOpen(false)} />;
}

function ChangeForm({ ride, close }: { ride: Ride; close: () => void }) {
  const showRide = useShowRide();
  const saved = useQuery({ queryKey: ['saved-places'], queryFn: api.rider.places });
  const [destination, setDestination] = useState(place(ride.endLocation, ride.endAddress));
  const [stops, setStops] = useState<Stops>(() => ride.stops.filter((s) => !s.reachedAt).map((s, key) => ({ key, place: place(s.location, s.address) })));
  const quote = useMutation({ mutationFn: () => api.rides.quoteChange(ride.bookingId, { endLocation: destination.location, endAddress: toStop(destination).address, stops: placesOf(stops).map(toStop) }) });
  const confirm = useMutation({ mutationFn: (quoteId: number) => api.rides.confirmChange(ride.bookingId, quoteId), onSuccess: (changed) => { showRide(changed); close(); }, onError: () => quote.reset() });
  return (
    <Card title={t('Change your trip')}>
      <div className="space-y-4">
        <StopsEditor stops={stops} onChange={setStops} near={ride.endLocation} saved={saved.data} />
        <PlaceInput label={t('Destination')} value={destination} near={ride.endLocation} saved={saved.data} onChange={setDestination} />
        <ErrorNotice error={quote.error ?? confirm.error} />
        <div className="flex gap-2">
          <Button busy={quote.isPending} disabled={stops.some((s) => !s.place)} onClick={() => { confirm.reset(); quote.mutate(); }}>{t('See the new price')}</Button>
          <Button kind="secondary" onClick={close}>{t('Keep the trip')}</Button>
        </div>
      </div>
      {quote.data && (
        <Dialog title={t('The ride then costs {price}', { price: money(quote.data.fare.totalPaise, ride.currency) })} onClose={() => quote.reset()}>
          <div className="space-y-4">
            <p>{t('{distance}, about {time}', { distance: distance(quote.data.fare.meters), time: duration(quote.data.fare.seconds) })}.{ride.farePaise !== null && ` ${t('Now it costs {price}.', { price: money(ride.farePaise, ride.currency) })}`}</p>
            <div className="flex gap-2">
              <Button busy={confirm.isPending} onClick={() => confirm.mutate(quote.data.quoteId)}>{t('Change the trip')}</Button>
              <Button kind="secondary" onClick={() => quote.reset()}>{t('Go back')}</Button>
            </div>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
