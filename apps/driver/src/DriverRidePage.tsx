import { api, type Ride, type RideStatus } from '@ride/api';
import { t } from '@ride/i18n';
import { Map, type Marker } from '@ride/map';
import { CancelRide, ContactButtons, RateRide, ReceiptCard, RideAddresses, RidePage, SafetyCard, useCurrentRide, useEvery, usePayment, usePeople, usePool, useRoute, useShowRide } from '@ride/rides';
import { Button, buttonClass, Card, distance, duration, ErrorNotice, Field, isOpen, isUnpaid, Line, Load, money, Notice, PAYMENT_METHOD, Rating, RIDE_STATUS, Title, useZodForm } from '@ride/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { useDuty } from './duty';

export const DriverRidePage = () => <RidePage>{(ride) => (isOpen(ride.bookingStatus) ? <Drive ride={ride} /> : <Finished ride={ride} />)}</RidePage>;

const HEADINGS: Partial<Record<RideStatus, string>> = { DRIVER_ASSIGNED: t('Drive to the pickup'), CAB_ARRIVED: t('Wait for your rider'), IN_RIDE: t('Drive to the destination') };

function Drive({ ride }: { ride: Ride }) {
  const { position, error } = useDuty();
  const { startLocation, endLocation, bookingStatus: status } = ride;
  const stop = nextStop(ride);
  const rental = ride.service === 'RENTAL' && status === 'IN_RIDE';
  const target = status === 'IN_RIDE' ? (stop?.location ?? endLocation) : startLocation;
  const from = useEvery(position, 30_000);
  const route = useRoute(status === 'CAB_ARRIVED' || rental ? null : from, target).data;
  const people = usePeople(ride);
  const markers = useMemo<Marker[]>(
    () => [...(rental ? [] : [{ kind: status !== 'IN_RIDE' ? 'pickup' as const : stop ? 'stop' as const : 'destination' as const, point: target }]), ...(position ? [{ kind: 'car' as const, point: position }] : [])],
    [status, target, stop, rental, position],
  );
  return (
    <>
      <div role="status">
        <Title>{rental ? t('Drive where your rider wants') : stop && status === 'IN_RIDE' ? t('Drive to the next stop') : (HEADINGS[status] ?? RIDE_STATUS[status])}</Title>
        {route && <p>{t('{distance}, about {time}', { distance: distance(route.meters), time: duration(route.seconds) })}</p>}
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      <OtherRideFirst ride={ride} />
      <Map markers={markers} path={route?.points} center={target} />
      <NextStep ride={ride} />
      <Card title={t('Ride')}>
        <dl>{people.data && <Line label={t('Rider')}>{people.data.rider.firstName} · <Rating value={people.data.rider.rating} /></Line>}</dl>
        <RideAddresses ride={ride} />
        <dl>{ride.farePaise !== null && <Line label={t('Price')}>{money(ride.farePaise, ride.currency)} ({PAYMENT_METHOD[ride.paymentMethod ?? 'ONLINE']})</Line>}</dl>
        <ContactButtons ride={ride} by="driver" name={people.data?.rider.firstName ?? t('your rider')} />
      </Card>
      {ride.poolId !== null && <PoolCard ride={ride} />}
      <SafetyCard ride={ride} by="driver" />
      {status !== 'IN_RIDE' && <CancelRide ride={ride} by="driver" />}
    </>
  );
}

const nextStop = (ride: Ride) => ride.stops.find((s) => !s.reachedAt);

/** In a shared car the next stop can belong to another ride. */
function OtherRideFirst({ ride }: { ride: Ride }) {
  const current = useCurrentRide().data;
  if (!current || current.bookingId === ride.bookingId) return null;
  return <Link to={`/rides/${current.bookingId}`} className={`${buttonClass()} w-full`}>{t('Your next stop is for another ride: open it')}</Link>;
}

const whom = ({ seats, address }: { seats: number; address: string | null }) => ({ people: seats === 1 ? t('1 person') : t('2 people'), place: address ?? t('A point on the map') });

function PoolCard({ ride }: { ride: Ride }) {
  const pool = usePool(ride);
  return (
    <Card title={t('All stops of the shared car')}>
      <Load query={pool}>{({ stops }) => (
        <ol className="list-decimal space-y-1 ps-5">
          {stops.map((s) => (
            <li key={`${s.bookingId}-${s.kind}`} className={s.done ? 'text-muted line-through' : s.you ? 'font-medium' : ''}>
              {s.kind === 'PICKUP' ? t('Pick up {people}: {place}', whom(s)) : t('Drop off {people}: {place}', whom(s))}
              {!s.you && !s.done && <> (<Link to={`/rides/${s.bookingId}`} className="text-accent underline">{t('ride {id}', { id: s.bookingId })}</Link>)</>}{s.done && <span className="sr-only"> ({t('done')})</span>}
            </li>
          ))}
        </ol>
      )}</Load>
    </Card>
  );
}

/** Asks for the four digits that prove that the right person is there. */
function CodeCard({ ride, next, label, hint, button }: { ride: Ride; next: RideStatus; label: string; hint: string; button: string }) {
  const showRide = useShowRide();
  const { field, submit, busy, formError } = useZodForm(z.object({ code: z.string().regex(/^\d{4}$/, t('Enter the 4 digits')) }), { code: '' });
  return (
    <Card>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ code }) => showRide(await api.rides.setStatus(ride.bookingId, next, code)))}>
        <Field label={label} hint={hint} inputMode="numeric" autoComplete="off" maxLength={4} {...field('code')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} className="w-full">{button}</Button>
      </form>
    </Card>
  );
}

function NextStep({ ride }: { ride: Ride }) {
  const showRide = useShowRide();
  const step = useMutation({ mutationFn: (status: RideStatus) => api.rides.setStatus(ride.bookingId, status), onSuccess: showRide });
  const reach = useMutation({ mutationFn: () => api.rides.stopReached(ride.bookingId), onSuccess: showRide });
  const parcel = ride.service === 'PARCEL';
  if (ride.bookingStatus === 'CAB_ARRIVED') {
    return <CodeCard key="start" ride={ride} next="IN_RIDE" label={t('Start code')} hint={parcel ? t('Ask the sender for it') : t('Ask your rider for it')} button={parcel ? t('I have the parcel') : t('Start ride')} />;
  }
  if (ride.bookingStatus === 'IN_RIDE' && nextStop(ride)) {
    return (
      <div className="space-y-3">
        <Button className="w-full" busy={reach.isPending} onClick={() => reach.mutate()}>{t('I am at the stop')}</Button>
        <ErrorNotice error={reach.error} />
      </div>
    );
  }
  if (ride.bookingStatus === 'IN_RIDE' && parcel) {
    return <CodeCard key="end" ride={ride} next="COMPLETED" label={t('Delivery code')} hint={t('Ask {name} for it', { name: ride.parcel?.recipientName ?? '' })} button={t('Parcel delivered')} />;
  }
  const [next, label] = ride.bookingStatus === 'IN_RIDE' ? (['COMPLETED', t('Complete ride')] as const) : (['CAB_ARRIVED', t('I have arrived')] as const);
  return (
    <div className="space-y-3">
      <Button className="w-full" busy={step.isPending} onClick={() => step.mutate(next)}>{label}</Button>
      <ErrorNotice error={step.error} />
    </div>
  );
}

function Finished({ ride }: { ride: Ride }) {
  const people = usePeople(ride);
  const completed = ride.bookingStatus === 'COMPLETED';
  return (
    <>
      <Title>{RIDE_STATUS[ride.bookingStatus]}</Title>
      {ride.poolId !== null && <OtherRideFirst ride={ride} />}
      {completed && <PaymentCard rideId={ride.bookingId} />}
      {completed && <RateRide rideId={ride.bookingId} who={people.data?.rider.firstName ?? t('your rider')} />}
      <ReceiptCard ride={ride} />
      <Link to="/" className={buttonClass('secondary')}>{t('Back to rides near you')}</Link>
    </>
  );
}

function PaymentCard({ rideId }: { rideId: number }) {
  const queries = useQueryClient();
  const payment = usePayment(rideId, true);
  const received = useMutation({
    mutationFn: () => api.payments.cashReceived(rideId),
    onSuccess: (paid) => {
      queries.setQueryData(['payment', rideId], paid);
      void queries.invalidateQueries({ queryKey: ['earnings'] });
    },
  });
  return (
    <Card title={t('Payment')}>
      <Load query={payment}>{(p) => (
        p.method === 'BUSINESS' ? <Notice>{t('The company of your rider pays {amount}.', { amount: money(p.amountPaise, p.currency) })}</Notice> : !isUnpaid(p.status) ? <Notice>{t('{amount} is paid.', { amount: money(p.amountPaise, p.currency) })}</Notice>
          : p.method === 'ONLINE' ? <p>{t('The rider pays {amount} online. You do not have to wait for it.', { amount: money(p.amountPaise, p.currency) })}</p> : (
            <div className="space-y-3">
              <p>{t('Ask your rider for {amount} in cash.', { amount: money(p.amountPaise, p.currency) })}{p.discountPaise > 0 && ` ${t('We pay you the voucher of {amount}.', { amount: money(p.discountPaise, p.currency) })}`}</p>
              <Button className="w-full" busy={received.isPending} onClick={() => received.mutate()}>{t('I received {amount}', { amount: money(p.amountPaise, p.currency) })}</Button>
              <ErrorNotice error={received.error} />
            </div>
          )
      )}</Load>
    </Card>
  );
}
