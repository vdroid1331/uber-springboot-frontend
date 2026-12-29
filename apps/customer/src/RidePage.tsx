import type { Ride } from '@ride/api';
import { t } from '@ride/i18n';
import { Map, type Marker } from '@ride/map';
import { CancelRide, ContactButtons, RateRide, ReceiptCard, RideAddresses, RidePage, RideTitle, SafetyCard, useDriverLocation, useEvery, usePeople, usePool, useRoute } from '@ride/rides';
import { buttonClass, CAR_NAMES, Card, duration, formatDateTime, formatTime, isOpen, Line, Load, money, Notice, PAYMENT_METHOD, Rating, Spinner, Title } from '@ride/ui';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { canChange, ChangeTrip } from './ChangeTrip';
import { PayCard } from './PayCard';

export const CustomerRidePage = () => <RidePage>{(ride) => (isOpen(ride.bookingStatus) ? <LiveRide ride={ride} /> : <FinishedRide ride={ride} />)}</RidePage>;

function LiveRide({ ride }: { ride: Ride }) {
  const { startLocation, endLocation, bookingStatus: status } = ride;
  const stops = useMemo(() => ride.stops.map((s) => s.location), [ride.stops]);
  const rental = ride.service === 'RENTAL';
  const trip = useRoute(startLocation, rental ? null : endLocation, stops).data;
  const car = useDriverLocation(ride.bookingId).data;
  const carAt = ride.driverId ? car?.position : undefined;
  // Until the driver arrives, the map shows their way to the pickup. After that it shows the trip.
  const coming = status === 'DRIVER_ASSIGNED' && !!carAt;
  const lastCarAt = useEvery(carAt ?? null, 30_000);
  const wayToPickup = useRoute(coming ? lastCarAt : null, startLocation).data;
  const markers = useMemo<Marker[]>(
    () => [{ kind: 'pickup', point: startLocation }, ...(coming || rental ? [] : [...stops.map((point) => ({ kind: 'stop' as const, point })), { kind: 'destination' as const, point: endLocation }]), ...(carAt ? [{ kind: 'car' as const, point: carAt }] : [])],
    [startLocation, endLocation, stops, rental, coming, carAt],
  );
  const arrives = status !== 'CAB_ARRIVED' && ride.driverId ? car?.arrivesAt : null;
  const arrival = { time: arrives ? formatTime(arrives) : '', duration: arrives ? duration((Date.parse(arrives) - Date.parse(car!.at)) / 1000) : '' };
  return (
    <>
      <div role="status" className="space-y-1">
        <Title><RideTitle ride={ride} /></Title>
        {status === 'SCHEDULED' && ride.scheduledFor && <p>{t('Your pickup is on {time}. We look for a driver about 15 minutes before that, and you hear from us here.', { time: formatDateTime(ride.scheduledFor) })}</p>}
        {status === 'REQUESTED' && <p className="flex items-center gap-3 text-muted"><Spinner /> {t('Asking drivers near you. This can take a minute.')}</p>}
        {status === 'CAB_ARRIVED' && <p>{t('Your driver is waiting at the pickup.')}</p>}
        {ride.poolId !== null && <PoolNews ride={ride} />}
        {arrives && <p>{status !== 'IN_RIDE' ? t('Your driver arrives at {time}, in {duration}.', arrival) : ride.parcel ? t('Your parcel arrives at {time}, in {duration}.', arrival) : t('You arrive at {time}, in {duration}.', arrival)}</p>}
      </div>
      {ride.startCode && (
        <Card>
          <p>{t('Tell your driver this code to start the ride:')}</p>
          <p className="text-4xl font-bold tracking-widest tabular-nums" data-testid="start-code">{ride.startCode}</p>
        </Card>
      )}
      {ride.parcel?.deliveryCode && (
        <Card>
          <p>{t('Send this code to {name}. The driver asks for it when handing over the parcel:', { name: ride.parcel.recipientName })}</p>
          <p className="text-4xl font-bold tracking-widest tabular-nums" data-testid="delivery-code">{ride.parcel.deliveryCode}</p>
        </Card>
      )}
      {ride.driverId && <DriverCard ride={ride} />}
      <Map markers={markers} path={(coming ? wayToPickup : trip)?.points} center={startLocation} />
      <Card>
        <RideAddresses ride={ride} />
        <dl>{ride.farePaise !== null && <Line label={t('Price')}>{money(ride.farePaise, ride.currency)} ({PAYMENT_METHOD[ride.paymentMethod ?? 'ONLINE']})</Line>}</dl>
      </Card>
      {canChange(ride) && <ChangeTrip ride={ride} />}
      {ride.driverId && <SafetyCard ride={ride} by="rider" />}
      {status !== 'IN_RIDE' && <CancelRide ride={ride} by="rider" />}
    </>
  );
}

/** Only how many others there are, not who or where. */
function PoolNews({ ride }: { ride: Ride }) {
  const pool = usePool(ride).data;
  if (!pool) return null;
  return (
    <p>
      {pool.others === 0 ? t('You are alone in the car so far. Others can still join on the way.') : t('You share the car. Other bookings in it: {count}.', { count: pool.others })}
      {pool.stopsBefore > 0 && ` ${t('Stops before yours: {count}.', { count: pool.stopsBefore })}`}
    </p>
  );
}

function DriverCard({ ride }: { ride: Ride }) {
  const people = usePeople(ride);
  return (
    <Card title={t('Your driver')}>
      <Load query={people}>{({ driver, car }) => (
        <dl>
          {driver && <Line label={t('Name')}>{driver.firstName} · <Rating value={driver.rating} /></Line>}
          {car && <Line label={t('Car')}>{car.color} {car.brand} {car.model} ({CAR_NAMES[car.carType]})</Line>}
          {car && <Line label={t('Number plate')}><strong>{car.plateNumber}</strong></Line>}
        </dl>
      )}</Load>
      <ContactButtons ride={ride} by="rider" name={people.data?.driver?.firstName ?? t('your driver')} />
    </Card>
  );
}

function FinishedRide({ ride }: { ride: Ride }) {
  const people = usePeople(ride);
  const completed = ride.bookingStatus === 'COMPLETED';
  const due = completed || !!ride.cancellationFeePaise;
  return (
    <>
      <Title><RideTitle ride={ride} /></Title>
      {ride.bookingStatus === 'NO_DRIVER_FOUND' && <Notice>{t('All drivers near you are busy. Please try again in a few minutes. You pay nothing.')}</Notice>}
      {due && <PayCard rideId={ride.bookingId} />}
      {completed && <RateRide rideId={ride.bookingId} who={people.data?.driver?.firstName ?? t('your driver')} />}
      <ReceiptCard ride={ride} />
      <Link to="/" className={buttonClass('secondary')}>{t('Book another ride')}</Link>
    </>
  );
}
