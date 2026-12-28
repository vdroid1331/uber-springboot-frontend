import { api, type Ride, type RideStatus } from '@ride/api';
import { Map, type Marker } from '@ride/map';
import { CancelRide, RateRide, ReceiptCard, RideAddresses, RidePage, usePayment, usePeople, useRoute, useShowRide } from '@ride/rides';
import { Button, buttonClass, Card, distance, duration, ErrorNotice, Field, isOpen, isUnpaid, Line, Load, money, Notice, Rating, RIDE_STATUS, Title, useZodForm } from '@ride/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { useDuty } from './duty';

export const DriverRidePage = () => <RidePage>{(ride) => (isOpen(ride.bookingStatus) ? <Drive ride={ride} /> : <Finished ride={ride} />)}</RidePage>;

const HEADINGS: Partial<Record<RideStatus, string>> = { DRIVER_ASSIGNED: 'Drive to the pickup', CAB_ARRIVED: 'Wait for your rider', IN_RIDE: 'Drive to the destination' };

function Drive({ ride }: { ride: Ride }) {
  const { position, error } = useDuty();
  const { startLocation, endLocation, bookingStatus: status } = ride;
  const target = status === 'IN_RIDE' ? endLocation : startLocation;
  const from = useEvery(position, 30_000);
  const route = useRoute(status === 'CAB_ARRIVED' ? null : from, target).data;
  const people = usePeople(ride);
  const markers = useMemo<Marker[]>(
    () => [{ kind: status === 'IN_RIDE' ? 'destination' : 'pickup', point: target }, ...(position ? [{ kind: 'car' as const, point: position }] : [])],
    [status, target, position],
  );
  return (
    <>
      <div role="status">
        <Title>{HEADINGS[status] ?? RIDE_STATUS[status]}</Title>
        {route && <p>{distance(route.meters)}, about {duration(route.seconds)}</p>}
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      <Map markers={markers} path={route?.points} center={target} />
      <NextStep ride={ride} />
      <Card title="Ride">
        <dl>{people.data && <Line label="Rider">{people.data.rider.firstName} · <Rating value={people.data.rider.rating} /></Line>}</dl>
        <RideAddresses ride={ride} />
        <dl>{ride.farePaise !== null && <Line label="Price">{money(ride.farePaise)} ({ride.paymentMethod === 'CASH' ? 'cash' : 'paid online'})</Line>}</dl>
      </Card>
      {status !== 'IN_RIDE' && <CancelRide ride={ride} by="driver" />}
    </>
  );
}

/** A value that changes at most this often, so that the route is not asked for at every step of the car. */
function useEvery<T>(value: T | null, ms: number) {
  const [kept, setKept] = useState(value);
  const update = useEffectEvent(() => setKept(value));
  useEffect(() => {
    const timer = setInterval(() => update(), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return kept ?? value;
}

function NextStep({ ride }: { ride: Ride }) {
  const showRide = useShowRide();
  const step = useMutation({ mutationFn: (status: RideStatus) => api.rides.setStatus(ride.bookingId, status), onSuccess: showRide });
  const { field, submit, busy, formError } = useZodForm(z.object({ code: z.string().regex(/^\d{4}$/, 'Enter the 4 digits') }), { code: '' });
  if (ride.bookingStatus === 'CAB_ARRIVED') {
    return (
      <Card>
        <form noValidate className="space-y-4" onSubmit={submit(async ({ code }) => showRide(await api.rides.setStatus(ride.bookingId, 'IN_RIDE', code)))}>
          <Field label="Start code" hint="Ask your rider for it" inputMode="numeric" autoComplete="off" maxLength={4} {...field('code')} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <Button type="submit" busy={busy} className="w-full">Start ride</Button>
        </form>
      </Card>
    );
  }
  const [next, label] = ride.bookingStatus === 'IN_RIDE' ? (['COMPLETED', 'Complete ride'] as const) : (['CAB_ARRIVED', 'I have arrived'] as const);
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
      {completed && <PaymentCard rideId={ride.bookingId} />}
      {completed && <RateRide rideId={ride.bookingId} who={people.data?.rider.firstName ?? 'your rider'} />}
      <ReceiptCard ride={ride} />
      <Link to="/" className={buttonClass('secondary')}>Back to rides near you</Link>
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
    <Card title="Payment">
      <Load query={payment}>{(p) => (
        !isUnpaid(p.status) ? <Notice>{money(p.amountPaise)} is paid.</Notice>
          : p.method === 'ONLINE' ? <p>The rider pays {money(p.amountPaise)} online. You do not have to wait for it.</p> : (
            <div className="space-y-3">
              <p>Ask your rider for {money(p.amountPaise)} in cash.</p>
              <Button className="w-full" busy={received.isPending} onClick={() => received.mutate()}>I received {money(p.amountPaise)}</Button>
              <ErrorNotice error={received.error} />
            </div>
          )
      )}</Load>
    </Card>
  );
}
