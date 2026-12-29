import { staffApi, type City, type DemandCell, type GeoPoint, type LiveDriver, type OpenRide, type RideStatus } from '@ride/api';
import { DEFAULT_CENTER, FleetMap, type Area, type Dot } from '@ride/map';
import { CAR_NAMES, Empty, ErrorNotice, Field, formatTime, isOpen, Load, RIDE_STATUS, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { ChoiceFilter, Filters, useFilters } from '../table';
import { DriverLink, RideBadge, RideLink, RiderLink } from '../parts';

const EVERY = 4000;
const OPEN = Object.fromEntries(Object.entries(RIDE_STATUS).filter(([status]) => isOpen(status as RideStatus) && status !== 'SCHEDULED'));
const FREE = 'FREE';
const KEY = [
  { color: 1, name: 'Free driver' },
  { color: 2, name: 'Rider who is waiting for a driver' },
  { color: 3, name: 'Driver with a ride' },
] as const;

/** One thing on the map and in the table: a ride, or a driver without one. */
type Item = { id: string; point: GeoPoint; color: 1 | 2 | 3; ride: OpenRide | null; driver: LiveDriver | null };

function join(rides: OpenRide[], drivers: LiveDriver[]): Item[] {
  const byRide = new Map(drivers.filter((d) => d.bookingId).map((d) => [d.bookingId, d]));
  const open = new Set(rides.map((r) => r.bookingId));
  return [
    ...rides.map((ride): Item => {
      const driver = byRide.get(ride.bookingId) ?? null;
      return { id: `ride-${ride.bookingId}`, ride, driver, color: ride.driverId ? 3 : 2, point: driver?.position ?? { latitude: ride.startLatitude, longitude: ride.startLongitude } };
    }),
    ...drivers.filter((d) => !d.bookingId || !open.has(d.bookingId)).map((driver): Item => ({ id: `driver-${driver.driverId}`, ride: null, driver, color: 1, point: driver.position })),
  ];
}

/** Good enough for a filter: a degree is about 111 km. */
const inCity = (point: GeoPoint, city: City) =>
  Math.hypot(point.latitude - city.latitude, (point.longitude - city.longitude) * Math.cos((city.latitude * Math.PI) / 180)) * 111 <= city.radiusKm;

/** The city where most is going on. */
function busiest(items: Item[], cities: City[]): City | undefined {
  const count = (city: City) => items.filter((item) => inCity(item.point, city)).length;
  return cities.toSorted((a, b) => count(b) - count(a))[0];
}

/** Squares where many riders wait for few cars. The higher the price, the darker. */
const busy = (cells: DemandCell[]): Area[] => cells.filter((c) => c.percent > 100).map(({ latitude, longitude, size, percent }) => ({
  id: `${latitude},${longitude}`,
  color: 'accent',
  strength: Math.min(0.6, 0.15 + (percent - 100) / 250),
  points: [[0, 0], [0, 1], [1, 1], [1, 0]].map(([north, east]) => ({ latitude: latitude + north! * size, longitude: longitude + east! * size })),
}));

export function LivePage() {
  const { get, set } = useFilters();
  const rides = useQuery({ queryKey: ['live-rides'], queryFn: staffApi.rides.open, refetchInterval: EVERY });
  const drivers = useQuery({ queryKey: ['live-drivers'], queryFn: staffApi.liveDrivers, refetchInterval: EVERY });
  const demand = useQuery({ queryKey: ['demand'], queryFn: staffApi.demand, refetchInterval: 20_000 });
  const areas = useMemo(() => busy(demand.data ?? []), [demand.data]);
  const cities = useQuery({ queryKey: ['cities'], queryFn: staffApi.rides.cities, staleTime: Infinity });
  const city = cities.data?.find((c) => c.name === get('city')) ?? null;
  const status = get('status');
  const items = useMemo(() => join(rides.data ?? [], drivers.data ?? [])
    .filter((item) => (!city || inCity(item.point, city)) && (!status || (item.ride ? item.ride.status === status : status === FREE))), [rides.data, drivers.data, city, status]);
  const dots = useMemo((): Dot[] => items.map(({ id, point, color }) => ({ id, point, color })), [items]);
  const selected = items.find((item) => item.id === get('show')) ?? null;
  // Chosen once, so that the map does not jump while someone looks at it
  const [home, setHome] = useState<GeoPoint | null>(null);
  if (!home && rides.data && drivers.data && cities.data) setHome(busiest(join(rides.data, drivers.data), cities.data) ?? DEFAULT_CENTER);
  const center = selected?.point ?? city ?? home ?? DEFAULT_CENTER;
  return (
    <>
      <Title>Live map</Title>
      <Filters>
        <div>
          <Field label="City" value={get('city') as never} onChange={(e) => set('city', e.target.value)}>
            <option value="">All</option>
            {cities.data?.map((c) => <option key={c.name}>{c.name}</option>)}
          </Field>
        </div>
        <ChoiceFilter name="status" label="Status" options={{ ...OPEN, [FREE]: 'Free drivers' }} />
      </Filters>
      <ErrorNotice error={rides.data && drivers.data ? (rides.error ?? drivers.error) : null} />
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-2">
          <FleetMap dots={dots} areas={areas} selected={selected?.id ?? null} onSelect={(id) => set('show', id)} center={center} zoom={selected ? 13 : 10} />
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {KEY.map(({ color, name }) => (
              <li key={color} className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full" style={{ background: `var(--color-chart-${color})` }} />{name}: {items.filter((i) => i.color === color).length}</li>
            ))}
            <li className="flex items-center gap-1.5"><span aria-hidden className="size-3 border border-accent bg-accent-soft" />Higher prices: {areas.length === 0 ? 'nowhere' : `${areas.length} ${areas.length === 1 ? 'square' : 'squares'}, up to ${(Math.max(...demand.data!.map((c) => c.percent)) / 100).toFixed(1)}×`}</li>
          </ul>
        </div>
        <Load query={rides}>{() => <Load query={drivers}>{() => <LiveTable items={items} selected={selected?.id ?? null} onSelect={(id) => set('show', id)} />}</Load>}</Load>
      </div>
    </>
  );
}

function LiveTable({ items, selected, onSelect }: { items: Item[]; selected: string | null; onSelect: (id: string) => void }) {
  if (!items.length) return <div className="rounded-xl border border-line bg-card"><Empty title="Nothing here right now" /></div>;
  return (
    <div className="max-h-[34rem] overflow-auto rounded-xl border border-line bg-card">
      <table className="w-full whitespace-nowrap">
        <thead className="sticky top-0 bg-card text-left text-sm text-muted">
          <tr>{['Map', 'Ride', 'Status', 'Driver'].map((name) => <th key={name} scope="col" className="px-3 py-2 font-medium">{name}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map(({ id, ride, driver }) => (
            <tr key={id} className={id === selected ? 'bg-accent-soft' : ''}>
              <td className="px-3 py-2"><button type="button" aria-pressed={id === selected} className="min-h-9 text-accent underline-offset-4 hover:underline" onClick={() => onSelect(id === selected ? '' : id)}>{id === selected ? 'Let go' : 'Show'}</button></td>
              <td className="px-3 py-2">{ride ? <><RideLink id={ride.bookingId} /><p className="text-sm text-muted"><RiderLink id={ride.riderId} />, {formatTime(ride.createdAt)}</p></> : <span className="text-muted">None</span>}</td>
              <td className="px-3 py-2">{ride ? <RideBadge status={ride.status} /> : 'Free'}</td>
              <td className="px-3 py-2"><DriverLink id={ride?.driverId ?? driver?.driverId ?? null} />{driver?.carType && <p className="text-sm text-muted">{CAR_NAMES[driver.carType]}</p>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
