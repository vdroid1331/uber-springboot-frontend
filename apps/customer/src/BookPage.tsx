import { api, type CarType, type PaymentMethod, type Place, type Quote } from '@ride/api';
import { currentPosition, DEFAULT_CENTER, Map, samePoint, type Marker } from '@ride/map';
import { CURRENT_RIDE, placeAt, placeText, useCurrentRide, useRoute, useShowRide } from '@ride/rides';
import { Button, CAR_NAMES, Card, distance, duration, ErrorNotice, isUnpaid, Load, Loading, money, Notice, Title } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { PlaceInput } from './PlaceInput';

type End = 'pickup' | 'destination';

export function BookPage() {
  const current = useCurrentRide();
  return <Load query={current}>{(ride) => (ride ? <Navigate to={`/rides/${ride.bookingId}`} replace /> : <Book />)}</Load>;
}

function Book() {
  const [places, setPlaces] = useState<Record<End, Place | null>>({ pickup: null, destination: null });
  const [picking, setPicking] = useState<End>('pickup');
  const { pickup, destination } = places;
  const payments = useQuery({ queryKey: ['payments'], queryFn: api.payments.list });
  const saved = useQuery({ queryKey: ['saved-places'], queryFn: api.rider.places });
  const route = useRoute(pickup?.location, destination?.location);
  const unpaid = payments.data?.items.find((p) => isUnpaid(p.status));

  const set = (end: End, place: Place) => {
    setPlaces((old) => ({ ...old, [end]: place }));
    if (end === 'pickup' && !destination) setPicking('destination');
  };
  const locate = useMutation({ mutationFn: async () => placeAt(await currentPosition()), onSuccess: (place) => set('pickup', place) });
  const pick = async (location: Place['location']) => {
    const end = picking;
    set(end, { name: 'Point on the map', address: '', location });
    const named = await placeAt(location);
    setPlaces((old) => (samePoint(old[end]?.location ?? null, location) ? { ...old, [end]: named } : old));
  };
  const markers = useMemo<Marker[]>(
    () => [...(pickup ? [{ kind: 'pickup' as const, point: pickup.location }] : []), ...(destination ? [{ kind: 'destination' as const, point: destination.location }] : [])],
    [pickup, destination],
  );
  const near = pickup?.location ?? DEFAULT_CENTER;

  if (unpaid) {
    return (
      <>
        <Title>Book a ride</Title>
        <Notice kind="warn">
          <p>{money(unpaid.amountPaise)} is still open from an earlier ride. You can book again after paying it.</p>
          <Link to={`/rides/${unpaid.bookingId}`} className="font-medium underline">Pay now</Link>
        </Notice>
      </>
    );
  }
  return (
    <>
      <Title>Book a ride</Title>
      <Card className="space-y-4">
        <PlaceInput label="Pickup" value={pickup} near={near} saved={saved.data} onFocus={() => setPicking('pickup')} onChange={(place) => set('pickup', place)} />
        <Button kind="quiet" busy={locate.isPending} onClick={() => locate.mutate()}>Use my location</Button>
        {locate.error && <Notice kind="error">{locate.error.message}</Notice>}
        <PlaceInput label="Destination" value={destination} near={near} saved={saved.data} onFocus={() => setPicking('destination')} onChange={(place) => set('destination', place)} />
      </Card>
      <p className="text-muted">You can also click the map to choose the {picking}.</p>
      <Map markers={markers} path={route.data?.points} center={DEFAULT_CENTER} onPick={(point) => void pick(point)} />
      {pickup && destination && <Prices key={JSON.stringify([pickup.location, destination.location])} pickup={pickup} destination={destination} />}
    </>
  );
}

function Prices({ pickup, destination }: { pickup: Place; destination: Place }) {
  const queries = useQueryClient();
  const navigate = useNavigate();
  const showRide = useShowRide();
  const [carType, setCarType] = useState<CarType | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('ONLINE');
  const quotes = useQuery({
    queryKey: ['quotes', pickup.location, destination.location],
    queryFn: () => api.rides.quotes({ startLocation: pickup.location, endLocation: destination.location, startAddress: placeText(pickup), endAddress: placeText(destination) }),
    staleTime: Infinity,
    gcTime: 0,
    // Asks again shortly before the prices expire
    refetchInterval: ({ state }) => (state.data?.[0] ? Math.max(1000, Date.parse(state.data[0].expiresAt) - Date.now() - 5000) : false),
  });
  const book = useMutation({
    mutationFn: (quote: Quote) => api.rides.book(quote.quoteId, method),
    onSuccess: (ride) => {
      queries.setQueryData(CURRENT_RIDE, ride);
      showRide(ride);
      void navigate(`/rides/${ride.bookingId}`);
    },
    onError: () => void quotes.refetch(), // each price works once
  });
  if (quotes.isPending) return <Loading label="Getting prices" />;
  return (
    <Load query={quotes}>{(list) => {
      const chosen = list.find((q) => q.carType === carType) ?? list[0];
      if (!chosen) return <Notice>There are no cars for this trip.</Notice>;
      return (
        <Card title="Choose a car">
          <p className="mb-2 text-muted">{distance(chosen.fare.meters)}, about {duration(chosen.fare.seconds)}{chosen.fare.estimatedRoute && ' (estimated)'}</p>
          <fieldset>
            <legend className="sr-only">Car</legend>
            {list.map((q) => (
              <label key={q.carType} className={`flex min-h-14 items-center gap-3 rounded-lg px-3 ${q === chosen ? 'bg-accent-soft' : ''}`}>
                <input type="radio" name="car" className="size-5 accent-accent" checked={q === chosen} onChange={() => setCarType(q.carType)} />
                <span className="flex-1 font-medium">{CAR_NAMES[q.carType]}</span>
                <span className="tabular-nums">{money(q.fare.totalPaise)}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="mt-4 flex flex-wrap gap-x-6">
            <legend className="font-medium">Pay with</legend>
            {(['ONLINE', 'CASH'] as const).map((m) => (
              <label key={m} className="flex min-h-11 items-center gap-2">
                <input type="radio" name="method" className="size-5 accent-accent" checked={method === m} onChange={() => setMethod(m)} />
                {m === 'CASH' ? 'Cash' : 'Online, after the ride'}
              </label>
            ))}
          </fieldset>
          <ErrorNotice error={book.error} />
          <Button className="mt-4 w-full" busy={book.isPending || quotes.isFetching} onClick={() => book.mutate(chosen)}>Book {CAR_NAMES[chosen.carType]} for {money(chosen.fare.totalPaise)}</Button>
        </Card>
      );
    }}</Load>
  );
}
