import { api, ApiError, type CarType, type SharedRide } from '@ride/api';
import { rich, t } from '@ride/i18n';
import { Map, type Marker } from '@ride/map';
import { BRAND, CAR_NAMES, Card, Empty, formatTime, isOpen, Line, Load, RIDE_STATUS, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useParams } from 'react-router';

/** For people who got a link. They do not need an account. */
export function SharePage() {
  const token = useParams().token!;
  const ride = useQuery({ queryKey: ['shared', token], queryFn: () => api.rides.shared(token), refetchInterval: ({ state }) => (state.error ? false : 5000) });
  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <p className="text-lg font-bold text-accent">{BRAND}</p>
      {ride.error instanceof ApiError && ride.error.status === 404 ? <Empty title={t('This link has ended')}>{t('A shared ride can be seen until 30 minutes after it ends.')}</Empty>
        : <Load query={ride}>{(r) => <Follow ride={r} />}</Load>}
    </main>
  );
}

function Follow({ ride }: { ride: SharedRide }) {
  const { pickup, destination, stops, carPlace, car } = ride;
  const markers = useMemo<Marker[]>(() => [
    { kind: 'pickup', point: pickup }, ...stops.map((s) => ({ kind: 'stop' as const, point: s.location })), { kind: 'destination', point: destination },
    ...(carPlace ? [{ kind: 'car' as const, point: carPlace.position }] : []),
  ], [pickup, destination, stops, carPlace]);
  return (
    <>
      <div role="status"><Title>{t('{name}’s ride: {status}', { name: ride.rider, status: RIDE_STATUS[ride.status].toLowerCase() })}</Title></div>
      {isOpen(ride.status) && <Map markers={markers} center={pickup} />}
      <Card>
        <dl>
          {carPlace && <Line label={t('Car seen at')}>{formatTime(carPlace.at)}</Line>}
          {ride.driver && <Line label={t('Driver')}>{ride.driver}</Line>}
          {car && <Line label={t('Car')}>{car.color} {car.brand} {car.model} ({CAR_NAMES[car.carType as CarType]})</Line>}
          {car && <Line label={t('Number plate')}><strong>{car.plateNumber}</strong></Line>}
          <Line label={t('From')}>{ride.startAddress ?? t('A point on the map')}</Line>
          <Line label={t('To')}>{ride.endAddress ?? t('A point on the map')}</Line>
        </dl>
      </Card>
      <p className="text-muted">{rich('If you think someone is in danger, call {number}.', { number: <a href="tel:112" className="font-semibold underline">112</a> })}</p>
    </>
  );
}
