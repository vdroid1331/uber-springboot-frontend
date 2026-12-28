import { api, type RideOfferMessage } from '@ride/api';
import { useRealtime, useTopic } from '@ride/realtime';
import { useRoute } from '@ride/rides';
import { Button, Card, distance, duration, Line, money, Notice } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useDuty } from './duty';

type Offer = { [K in keyof RideOfferMessage]: NonNullable<RideOfferMessage[K]> };

/** Offers appear on every page. */
export function Offers() {
  const navigate = useNavigate();
  const { send } = useRealtime();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [accepted, setAccepted] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const remove = (id: number) => {
    setOffers((old) => old.filter((o) => o.bookingId !== id));
    if (accepted === id) {
      setAccepted(null);
      setMessage('Another driver got this ride, or the rider cancelled it.');
    }
  };
  useTopic('ride-offers', (offer) => {
    if (!offer.open) return remove(offer.bookingId);
    setMessage(null);
    setOffers((old) => [...old.filter((o) => o.bookingId !== offer.bookingId), offer as Offer]);
    navigator.vibrate?.(300);
  });
  // Only the driver who got the ride receives this
  useTopic('ride-status', (ride) => {
    if (ride.status !== 'DRIVER_ASSIGNED') return;
    setOffers([]);
    setAccepted(null);
    void navigate(`/rides/${ride.bookingId}`);
  });
  const answer = (id: number, response: boolean) => {
    if (!send('rideResponse', { bookingId: id, response })) return setMessage('No connection. Please try again in a moment.');
    if (response) setAccepted(id);
    else setOffers((old) => old.filter((o) => o.bookingId !== id));
  };

  return (
    <div aria-live="assertive" className="space-y-4 empty:hidden">
      {message && <Notice kind="warn">{message}</Notice>}
      {offers.map((offer) => (
        <OfferCard key={offer.bookingId} offer={offer} waiting={accepted === offer.bookingId} answer={(yes) => answer(offer.bookingId, yes)} expired={() => remove(offer.bookingId)} />
      ))}
    </div>
  );
}

function OfferCard({ offer, waiting, answer, expired }: { offer: Offer; waiting: boolean; answer: (yes: boolean) => void; expired: () => void }) {
  const { position } = useDuty();
  const [from] = useState(position); // does not change with every step of the car
  const toPickup = useRoute(from, offer.pickup).data;
  const trip = useRoute(offer.pickup, offer.destination).data;
  const pickup = useQuery({ queryKey: ['address', offer.pickup], queryFn: () => api.map.address(offer.pickup), staleTime: Infinity }).data?.[0];
  const destination = useQuery({ queryKey: ['address', offer.destination], queryFn: () => api.map.address(offer.destination), staleTime: Infinity }).data?.[0];
  const left = useSecondsUntil(offer.expiresAt, expired);
  return (
    <Card title="New ride" className="border-2 border-accent">
      <dl>
        <Line label="Price"><strong className="text-lg">{money(offer.farePaise)}</strong></Line>
        <Line label="Pickup">{pickup?.name ?? 'On the map'}{toPickup && `, ${distance(toPickup.meters)} away`}</Line>
        <Line label="Destination">{destination?.name ?? 'On the map'}</Line>
        {trip && <Line label="Trip">{distance(trip.meters)}, {duration(trip.seconds)}</Line>}
      </dl>
      <div className="mt-4 flex gap-2">
        <Button className="flex-1" busy={waiting} onClick={() => answer(true)}>{waiting ? 'Waiting for confirmation' : 'Accept'}</Button>
        {!waiting && <Button kind="secondary" onClick={() => answer(false)}>Decline</Button>}
      </div>
      <p aria-hidden className="mt-2 text-center text-muted tabular-nums">{left} seconds left</p>
    </Card>
  );
}

function useSecondsUntil(time: string, onEnd: () => void) {
  const seconds = () => Math.max(0, Math.ceil((Date.parse(time) - Date.now()) / 1000));
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const timer = setInterval(() => {
      setLeft(seconds());
      if (seconds() === 0) onEnd();
    }, 500);
    return () => clearInterval(timer);
  });
  return left;
}
