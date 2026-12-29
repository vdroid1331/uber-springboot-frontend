import { api, ApiError, staffApi, type CancelReason, type Ride, type RideRow, type Timeline } from '@ride/api';
import {
  Button, CANCEL_REASONS, Card, CAR_NAMES, Dialog, Empty, Field, duration, formatDateTime, isOpen, Line, Load, Messages, money, Notice, PAYMENT_METHOD, PAYMENT_STATUS, RIDE_STATUS, SERVICE_NAMES, Title, useZodForm,
} from '@ride/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { z } from 'zod';
import { AskForRefund } from '../AskForRefund';
import { DriverLink, Go, PaymentBadge, ReasonDialog, RideBadge, RideLink, RiderLink } from '../parts';
import { useMay } from '../screens';
import { ChoiceFilter, DataTable, DayFilter, Filters, SearchFilter, type Column } from '../table';

const COLUMNS: Column<RideRow>[] = [
  { id: 'bookingId', header: 'Ride', sortable: true, cell: (r) => <RideLink id={r.bookingId} /> },
  { id: 'createdAt', header: 'Requested', sortable: true, cell: (r) => formatDateTime(r.createdAt) },
  { id: 'status', header: 'Status', cell: (r) => <RideBadge status={r.status} /> },
  { id: 'route', header: 'From and to', cell: (r) => <span className="block max-w-64 truncate">{r.startAddress ?? 'A point on the map'}<br />{r.endAddress ?? 'A point on the map'}</span> },
  { id: 'service', header: 'Kind', cell: (r) => SERVICE_NAMES[r.service] },
  { id: 'city', header: 'City', cell: (r) => r.city ?? '–' },
  { id: 'rider', header: 'Rider', cell: (r) => <RiderLink id={r.riderId} /> },
  { id: 'driver', header: 'Driver', cell: (r) => <DriverLink id={r.driverId} /> },
  { id: 'farePaise', header: 'Price', sortable: true, number: true, cell: (r) => (r.farePaise === null ? '–' : money(r.farePaise, r.currency)) },
  { id: 'payment', header: 'Payment', cell: (r) => <PaymentBadge status={r.paymentStatus} /> },
];

export function RidesPage() {
  const cities = useQuery({ queryKey: ['cities'], queryFn: staffApi.rides.cities, staleTime: Infinity });
  return (
    <>
      <Title>Rides</Title>
      <Filters>
        <SearchFilter hint="Ride number or address" />
        <ChoiceFilter name="status" label="Status" options={RIDE_STATUS} />
        <ChoiceFilter name="service" label="Kind" options={SERVICE_NAMES} />
        <ChoiceFilter name="paymentStatus" label="Payment" options={PAYMENT_STATUS} />
        <ChoiceFilter name="city" label="City" options={Object.fromEntries((cities.data ?? []).map((c) => [c.name, c.name]))} />
        <DayFilter name="from" label="From" />
        <DayFilter name="to" label="To" />
      </Filters>
      <DataTable name="rides" source={staffApi.rides} columns={COLUMNS} rowKey={(r) => r.bookingId} empty="No rides match" />
    </>
  );
}

export function RidePage() {
  const id = Number(useParams().id);
  const may = useMay();
  const live = { refetchInterval: 5000, enabled: Number.isSafeInteger(id) };
  const ride = useQuery({ queryKey: ['rides', id], queryFn: () => api.rides.get(id), ...live });
  const timeline = useQuery({ queryKey: ['rides', id, 'timeline'], queryFn: () => staffApi.rides.timeline(id), ...live });
  if (!live.enabled || (ride.error instanceof ApiError && ride.error.status === 404)) return <Empty title="This ride was not found"><Go to="/rides">All rides</Go></Empty>;
  return (
    <>
      <Title>Ride {id}</Title>
      <Load query={ride}>{(r) => <Load query={timeline}>{(t) => (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Facts ride={r} timeline={t} />
          <div className="space-y-4">
            <History timeline={t} />
            {may('ride:manage') && <Chat rideId={id} />}
          </div>
        </div>
      )}</Load>}</Load>
    </>
  );
}

function Facts({ ride, timeline }: { ride: Ride; timeline: Timeline }) {
  const may = useMay();
  const people = useQuery({ queryKey: ['rides', ride.bookingId, 'people', ride.driverId], queryFn: () => api.rides.people(ride.bookingId) });
  const amount = ride.bookingStatus === 'COMPLETED' ? ride.farePaise : ride.cancellationFeePaise;
  return (
    <div className="space-y-4">
      <Card title={<RideBadge status={ride.bookingStatus} />}>
        <dl>
          <Line label="Kind">{SERVICE_NAMES[ride.service]}{ride.seats > 1 && `, ${ride.seats} seats`}{ride.rentalHours !== null && `, ${ride.rentalHours} h`}</Line>
          {ride.scheduledFor && <Line label="Pickup at">{formatDateTime(ride.scheduledFor)}</Line>}
          <Line label="From">{ride.startAddress ?? 'A point on the map'}</Line>
          {ride.stops.map((s, i) => <Line key={i} label={`Stop ${i + 1}`}>{s.address ?? 'A point on the map'}</Line>)}
          <Line label="To">{ride.endAddress ?? 'A point on the map'}</Line>
          <Line label="Rider">{people.data?.rider.firstName} <RiderLink id={ride.riderId} /></Line>
          <Line label="Driver">{people.data?.driver?.firstName} <DriverLink id={ride.driverId} /></Line>
          {people.data?.car && <Line label="Car">{people.data.car.brand} {people.data.car.model}, {people.data.car.plateNumber}</Line>}
          <Line label="Car type">{ride.carType ? CAR_NAMES[ride.carType] : '–'}</Line>
          <Line label="Requested">{formatDateTime(ride.createdAt)}</Line>
          {timeline.startedAt && <Line label="Started">{formatDateTime(timeline.startedAt)}</Line>}
          {timeline.endedAt && <Line label="Ended">{formatDateTime(timeline.endedAt)}</Line>}
          {timeline.cancelReason && <Line label="Why it was cancelled">{CANCEL_REASONS[timeline.cancelReason].text}</Line>}
          <Line label="Agreed price">{ride.farePaise === null ? '–' : money(ride.farePaise, ride.currency)}</Line>
          {ride.surgePercent > 100 && <Line label="Demand">{(ride.surgePercent / 100).toFixed(1)}×</Line>}
          {ride.discountPaise > 0 && <Line label="Voucher">{money(-ride.discountPaise, ride.currency)}</Line>}
          {!!ride.cancellationFeePaise && <Line label="Cancellation fee">{money(ride.cancellationFeePaise, ride.currency)}</Line>}
          <Line label="Payment">{ride.paymentStatus ? <PaymentBadge status={ride.paymentStatus} /> : ride.paymentMethod ? PAYMENT_METHOD[ride.paymentMethod] : '–'}</Line>
          {timeline.refundedPaise > 0 && <Line label="Refunded">{money(timeline.refundedPaise, ride.currency)}</Line>}
        </dl>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {may('ride:manage') && isOpen(ride.bookingStatus) && <Actions ride={ride} />}
          {may('payment:view') && ride.paymentStatus && <Go to={`/payments/${ride.bookingId}`}>Payment details</Go>}
          {ride.paymentMethod === 'ONLINE' && (ride.paymentStatus === 'PAID' || ride.paymentStatus === 'PARTIALLY_REFUNDED') && !!amount
            && <AskForRefund rideId={ride.bookingId} leftPaise={amount - timeline.refundedPaise} currency={ride.currency} />}
        </div>
      </Card>
    </div>
  );
}

function Actions({ ride }: { ride: Ride }) {
  const queries = useQueryClient();
  const [asking, setAsking] = useState<'reassign' | 'cancel' | null>(null);
  const done = () => queries.invalidateQueries({ queryKey: ['rides'] });
  const close = () => setAsking(null);
  return (
    <>
      {(ride.bookingStatus === 'DRIVER_ASSIGNED' || ride.bookingStatus === 'CAB_ARRIVED') && <Button kind="secondary" onClick={() => setAsking('reassign')}>Find another driver</Button>}
      <Button kind="danger" onClick={() => setAsking('cancel')}>Cancel ride</Button>
      {asking === 'reassign' && (
        <ReasonDialog title="Find another driver?" confirm="Find another driver" close={close} onConfirm={async (note) => { await staffApi.rides.reassign(ride.bookingId, note); await done(); }}>
          <p>The driver loses this ride, and the search starts again without them.</p>
        </ReasonDialog>
      )}
      {asking === 'cancel' && <CancelDialog ride={ride} close={close} done={done} />}
    </>
  );
}

const REASONS = (Object.keys(CANCEL_REASONS) as CancelReason[]).filter((r) => CANCEL_REASONS[r].by === 'staff') as [CancelReason, ...CancelReason[]];

function CancelDialog({ ride, close, done }: { ride: Ride; close: () => void; done: () => Promise<unknown> }) {
  const { field, submit, busy, formError } = useZodForm<{ reason: CancelReason; note: string }>(z.object({ reason: z.enum(REASONS), note: z.string().trim().min(1, 'Say what happened').max(500) }), { reason: 'STAFF_OTHER', note: '' });
  return (
    <Dialog title={`Cancel ride ${ride.bookingId}?`} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ reason, note }) => { await staffApi.rides.cancel(ride.bookingId, reason, note); await done(); close(); })}>
        <p>The rider pays nothing, and both people are told at once.</p>
        <Field label="Reason" {...(field('reason') as object)}>{REASONS.map((r) => <option key={r} value={r}>{CANCEL_REASONS[r].text}</option>)}</Field>
        <Field label="What happened?" hint="Kept in the audit log" {...field('note')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" kind="danger" busy={busy}>Cancel ride</Button>
          <Button kind="secondary" onClick={close}>Keep ride</Button>
        </div>
      </form>
    </Dialog>
  );
}

const CHANGED_BY: Record<string, string> = { RIDER: 'the rider', DRIVER: 'the driver', STAFF: 'staff', SYSTEM: 'the system' };

/** Every step of the ride and every driver who was asked, in order. */
function History({ timeline }: { timeline: Timeline }) {
  const events = [
    ...timeline.history.map((h) => ({ at: h.createdAt, text: <><strong className="font-medium">{RIDE_STATUS[h.status]}</strong>, by {CHANGED_BY[h.changedBy] ?? h.changedBy.toLowerCase()}{h.driverId && <>, <DriverLink id={h.driverId} /></>}</>, note: h.note })),
    ...timeline.offers.map((o) => ({ at: o.createdAt, text: <><DriverLink id={o.driverId} /> was asked{o.declined && ' and declined'} (search {o.attempt}{o.etaSeconds !== null && `, ${duration(o.etaSeconds)} away`})</>, note: null })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <Card title="Timeline">
      <ol className="space-y-3 border-l-2 border-line pl-4">
        {events.map((event, i) => (
          <li key={i}>
            <p>{event.text}</p>
            {event.note && <p className="break-words">“{event.note}”</p>}
            <p className="text-sm text-muted">{formatDateTime(event.at)}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const WRITER = { RIDER: 'Rider', DRIVER: 'Driver', ADMIN: 'Staff' };

/** Loaded only when someone needs it, for example after a complaint. */
function Chat({ rideId }: { rideId: number }) {
  const [open, setOpen] = useState(false);
  const messages = useQuery({ queryKey: ['rides', rideId, 'messages'], queryFn: () => api.rides.messages(rideId), enabled: open });
  return (
    <Card title="Messages between rider and driver">
      {!open ? <Button kind="secondary" onClick={() => setOpen(true)}>Show messages</Button>
        : <Load query={messages}>{(all) => (all.length ? <Messages messages={all} mine="DRIVER" name={(m) => WRITER[m.sender]} /> : <p className="text-muted">None</p>)}</Load>}
    </Card>
  );
}
