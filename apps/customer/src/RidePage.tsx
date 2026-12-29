import type { Ride } from '@ride/api';
import { Map, type Marker } from '@ride/map';
import { CancelRide, RateRide, ReceiptCard, RideAddresses, RidePage, RideTitle, useDriverLocation, useEvery, usePeople, useRoute } from '@ride/rides';
import { buttonClass, CAR_NAMES, Card, duration, formatTime, isOpen, Line, Load, money, Notice, Rating, Spinner, Title } from '@ride/ui';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { PayCard } from './PayCard';

export const CustomerRidePage = () => <RidePage>{(ride) => (isOpen(ride.bookingStatus) ? <LiveRide ride={ride} /> : <FinishedRide ride={ride} />)}</RidePage>;

function LiveRide({ ride }: { ride: Ride }) {
  const { startLocation, endLocation, bookingStatus: status } = ride;
  const trip = useRoute(startLocation, endLocation).data;
  const car = useDriverLocation(ride.bookingId).data;
  const carAt = ride.driverId ? car?.position : undefined;
  // Until the driver arrives, the map shows their way to the pickup. After that it shows the trip.
  const coming = status === 'DRIVER_ASSIGNED' && !!carAt;
  const lastCarAt = useEvery(carAt ?? null, 30_000);
  const wayToPickup = useRoute(coming ? lastCarAt : null, startLocation).data;
  const markers = useMemo<Marker[]>(
    () => [{ kind: 'pickup', point: startLocation }, ...(coming ? [] : [{ kind: 'destination' as const, point: endLocation }]), ...(carAt ? [{ kind: 'car' as const, point: carAt }] : [])],
    [startLocation, endLocation, coming, carAt],
  );
  const arrives = status !== 'CAB_ARRIVED' && ride.driverId ? car?.arrivesAt : null;
  return (
    <>
      <div role="status" className="space-y-1">
        <Title><RideTitle ride={ride} /></Title>
        {status === 'REQUESTED' && <p className="flex items-center gap-3 text-muted"><Spinner /> Asking drivers near you. This can take a minute.</p>}
        {status === 'CAB_ARRIVED' && <p>Your driver is waiting at the pickup.</p>}
        {arrives && <p>{status === 'IN_RIDE' ? 'You arrive' : 'Your driver arrives'} at {formatTime(arrives)}, in {duration((Date.parse(arrives) - Date.parse(car!.at)) / 1000)}.</p>}
      </div>
      {ride.startCode && (
        <Card>
          <p>Tell your driver this code to start the ride:</p>
          <p className="text-4xl font-bold tracking-widest tabular-nums" data-testid="start-code">{ride.startCode}</p>
        </Card>
      )}
      {ride.driverId && <DriverCard ride={ride} />}
      <Map markers={markers} path={(coming ? wayToPickup : trip)?.points} center={startLocation} />
      <Card>
        <RideAddresses ride={ride} />
        <dl>{ride.farePaise !== null && <Line label="Price">{money(ride.farePaise)} ({ride.paymentMethod === 'CASH' ? 'cash' : 'online'})</Line>}</dl>
      </Card>
      {status !== 'IN_RIDE' && <CancelRide ride={ride} by="rider" />}
    </>
  );
}

function DriverCard({ ride }: { ride: Ride }) {
  const people = usePeople(ride);
  return (
    <Card title="Your driver">
      <Load query={people}>{({ driver, car }) => (
        <dl>
          {driver && <Line label="Name">{driver.firstName} · <Rating value={driver.rating} /></Line>}
          {car && <Line label="Car">{car.color} {car.brand} {car.model} ({CAR_NAMES[car.carType]})</Line>}
          {car && <Line label="Number plate"><strong>{car.plateNumber}</strong></Line>}
        </dl>
      )}</Load>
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
      {ride.bookingStatus === 'NO_DRIVER_FOUND' && <Notice>All drivers near you are busy. Please try again in a few minutes. You pay nothing.</Notice>}
      {due && <PayCard rideId={ride.bookingId} />}
      {completed && <RateRide rideId={ride.bookingId} who={people.data?.driver?.firstName ?? 'your driver'} />}
      <ReceiptCard ride={ride} />
      <Link to="/" className={buttonClass('secondary')}>Book another ride</Link>
    </>
  );
}
