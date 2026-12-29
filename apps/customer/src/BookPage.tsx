import { api, type Place, type ServiceType } from '@ride/api';
import { t } from '@ride/i18n';
import { currentPosition, DEFAULT_CENTER, Map, samePoint, type Marker } from '@ride/map';
import { placeAt, UNNAMED, useCurrentRide, useRoute } from '@ride/rides';
import { Button, Card, Field, hours as inHours, isUnpaid, Load, Loading, money, Notice, SERVICE_NAMES, Title } from '@ride/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { PlaceInput } from './PlaceInput';
import { Prices } from './Prices';
import { placesOf, StopsEditor, type Stops } from './StopsEditor';

/** A place in the form: an end of the trip, or the key of a stop. */
type Spot = 'pickup' | 'destination' | number;

const ABOUT: Record<ServiceType, string> = {
  RIDE: t('A car just for you'),
  POOL: t('Cheaper, with other riders on your way'),
  RENTAL: t('A car and driver for some hours'),
  INTERCITY: t('Trips of 30 km and more'),
  PARCEL: t('We bring something to someone'),
};
const withStops = (service: ServiceType) => service === 'RIDE' || service === 'INTERCITY';
const HOURS = [1, 2, 3, 4, 6, 8, 10, 12];
const SOONEST = 35 * 60_000;
const LATEST = 30 * 24 * 3600_000;

/** What a date field of the browser wants: local time without a zone. */
const forField = (time: number) => new Date(time - new Date(time).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function BookPage() {
  const current = useCurrentRide();
  // The ride we remember can be over by now, so ask first: otherwise this page sends the rider back to it
  if (current.data && current.isFetching) return <Loading />;
  return <Load query={current}>{(ride) => (ride ? <Navigate to={`/rides/${ride.bookingId}`} replace /> : <Book />)}</Load>;
}

function Book() {
  const [service, setService] = useState<ServiceType>('RIDE');
  const [ends, setEnds] = useState<Record<'pickup' | 'destination', Place | null>>({ pickup: null, destination: null });
  const [stops, setStops] = useState<Stops>([]);
  const [picking, setPicking] = useState<Spot>('pickup');
  const [later, setLater] = useState(false);
  const [opened] = useState(() => Date.now()); // the server checks the time again
  const [time, setTime] = useState(() => forField(Date.now() + 60 * 60_000));
  const [seats, setSeats] = useState(1);
  const [hours, setHours] = useState(2);
  const { pickup } = ends;
  const destination = service === 'RENTAL' ? null : ends.destination;
  const payments = useQuery({ queryKey: ['payments'], queryFn: api.payments.list });
  const saved = useQuery({ queryKey: ['saved-places'], queryFn: api.rider.places });
  const via = useMemo(() => (withStops(service) ? placesOf(stops) : []), [service, stops]);
  const viaPoints = useMemo(() => via.map((p) => p.location), [via]);
  const route = useRoute(pickup?.location, destination?.location, viaPoints);
  const unpaid = payments.data?.items.find((p) => isUnpaid(p.status) && p.method !== 'BUSINESS');

  const set = (spot: Spot, place: Place) => {
    if (typeof spot === 'number') return setStops((old) => old.map((s) => (s.key === spot ? { ...s, place } : s)));
    setEnds((old) => ({ ...old, [spot]: place }));
    if (spot === 'pickup' && !ends.destination) setPicking('destination');
  };
  const locate = useMutation({ mutationFn: async () => placeAt(await currentPosition()), onSuccess: (place) => set('pickup', place) });
  // The field that was chosen last can be gone by now
  const spot: Spot = typeof picking === 'number' ? (withStops(service) && stops.some((s) => s.key === picking) ? picking : 'destination') : service === 'RENTAL' ? 'pickup' : picking;
  const pick = async (location: Place['location']) => {
    set(spot, { name: UNNAMED, address: '', location });
    const named = await placeAt(location);
    // Only if nobody chose another place in the meantime
    const update = (old: Place | null) => (samePoint(old?.location ?? null, location) ? named : old);
    if (typeof spot === 'number') setStops((old) => old.map((s) => (s.key === spot ? { ...s, place: update(s.place) } : s)));
    else setEnds((old) => ({ ...old, [spot]: update(old[spot]) }));
  };
  const markers = useMemo<Marker[]>(() => [
    ...(pickup ? [{ kind: 'pickup' as const, point: pickup.location }] : []),
    ...viaPoints.map((point) => ({ kind: 'stop' as const, point })),
    ...(destination ? [{ kind: 'destination' as const, point: destination.location }] : []),
  ], [pickup, destination, viaPoints]);
  const near = pickup?.location ?? DEFAULT_CENTER;

  if (unpaid) {
    return (
      <>
        <Title>{t('Book a ride')}</Title>
        <Notice kind="warn">
          <p>{t('{amount} is still open from an earlier ride. You can book again after paying it.', { amount: money(unpaid.amountPaise, unpaid.currency) })}</p>
          <Link to={`/rides/${unpaid.bookingId}`} className="font-medium underline">{t('Pay now')}</Link>
        </Notice>
      </>
    );
  }
  const scheduled = later && service !== 'POOL';
  const at = Date.parse(time);
  const timeError = !scheduled ? null : Number.isNaN(at) ? t('Choose a day and a time') : at < opened + SOONEST - 5 * 60_000 ? t('At least 30 minutes from now') : at > opened + LATEST ? t('At most 30 days ahead') : null;
  const complete = pickup && (service === 'RENTAL' || destination) && !timeError && (!withStops(service) || via.length === stops.length);
  return (
    <>
      <Title>{t('Book a ride')}</Title>
      <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <legend className="sr-only">{t('What do you need?')}</legend>
        {(Object.keys(ABOUT) as ServiceType[]).map((s) => (
          <label key={s} className={`rounded-xl border p-3 has-focus-visible:outline-3 has-focus-visible:outline-accent ${s === service ? 'border-accent bg-accent-soft' : 'border-line bg-card'}`}>
            <input type="radio" name="service" className="sr-only" checked={s === service} onChange={() => setService(s)} />
            <span className="block font-medium">{SERVICE_NAMES[s]}</span>
            <span className="block text-sm text-muted">{ABOUT[s]}</span>
          </label>
        ))}
      </fieldset>
      <Card className="space-y-4">
        <PlaceInput label={t('Pickup')} value={pickup} near={near} saved={saved.data} onFocus={() => setPicking('pickup')} onChange={(place) => set('pickup', place)} />
        <Button kind="quiet" className="me-4" busy={locate.isPending} onClick={() => locate.mutate()}>{t('Use my location')}</Button>
        {locate.error && <Notice kind="error">{locate.error.message}</Notice>}
        {withStops(service) && <StopsEditor stops={stops} onChange={setStops} near={near} saved={saved.data} onFocus={setPicking} />}
        {service !== 'RENTAL' && <PlaceInput label={t('Destination')} value={destination} near={near} saved={saved.data} onFocus={() => setPicking('destination')} onChange={(place) => set('destination', place)} />}
        {service === 'RENTAL' && <Field label={t('For how long?')} hint={t('Each hour includes 10 km. The driver takes you wherever you want.')} value={hours as never} onChange={(e) => setHours(Number(e.target.value))}>{HOURS.map((h) => <option key={h} value={h}>{inHours(h)}</option>)}</Field>}
        {service === 'POOL' ? (
          <Field label={t('Seats')} value={seats as never} onChange={(e) => setSeats(Number(e.target.value))}><option value={1}>{t('1 seat')}</option><option value={2}>{t('2 seats')}</option></Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('When?')} value={(later ? 'later' : 'now') as never} onChange={(e) => setLater(e.target.value === 'later')}><option value="now">{t('Now')}</option><option value="later">{t('Later')}</option></Field>
            {later && <Field label={t('Day and time of the pickup')} type="datetime-local" min={forField(opened + SOONEST)} max={forField(opened + LATEST)} value={time} error={timeError ?? undefined} onChange={(e) => setTime(e.target.value)} />}
          </div>
        )}
      </Card>
      <p className="text-muted">{typeof spot === 'number' ? t('You can also click the map to choose stop {number}.', { number: stops.findIndex((s) => s.key === spot) + 1 })
        : spot === 'pickup' ? t('You can also click the map to choose the pickup.') : t('You can also click the map to choose the destination.')}</p>
      <Map markers={markers} path={route.data?.points} center={DEFAULT_CENTER} onPick={(point) => void pick(point)} />
      {complete && (
        <Prices order={{ service, pickup, destination, stops: via, scheduledFor: scheduled ? new Date(at).toISOString() : undefined, seats: service === 'POOL' ? seats : undefined, rentalHours: service === 'RENTAL' ? hours : undefined }} />
      )}
    </>
  );
}
