import { api, type BusyCell, type GeoPoint } from '@ride/api';
import { t } from '@ride/i18n';
import { square, type Area } from '@ride/map';
import { distance } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';

const LEVELS = [
  { level: 3, name: t('Far too few cars'), strength: 0.55 },
  { level: 2, name: t('More riders than cars'), strength: 0.35 },
  { level: 1, name: t('Enough cars'), strength: 0.15 },
] as const;

/** Clockwise from the north. */
const TOWARDS = [
  (d: string) => t('{distance} to the north', { distance: d }),
  (d: string) => t('{distance} to the north-east', { distance: d }),
  (d: string) => t('{distance} to the east', { distance: d }),
  (d: string) => t('{distance} to the south-east', { distance: d }),
  (d: string) => t('{distance} to the south', { distance: d }),
  (d: string) => t('{distance} to the south-west', { distance: d }),
  (d: string) => t('{distance} to the west', { distance: d }),
  (d: string) => t('{distance} to the north-west', { distance: d }),
];
const METERS_PER_DEGREE = 111_195;

/** Counted by the server every 20 seconds, from the requests of the last minutes. */
export const useDemand = (online: boolean) => useQuery({ queryKey: ['demand'], queryFn: api.driver.demand, enabled: online, refetchInterval: 20_000 });

export const areasOf = (cells: BusyCell[]): Area[] => cells.map((cell) => ({
  id: `${cell.latitude},${cell.longitude}`, color: 2, strength: LEVELS.find((l) => l.level === cell.level)!.strength, points: square(cell),
}));

const isIn = (p: GeoPoint, c: BusyCell) => p.latitude >= c.latitude && p.latitude < c.latitude + c.size && p.longitude >= c.longitude && p.longitude < c.longitude + c.size;

export function whereIs(cell: BusyCell, from: GeoPoint): string {
  if (isIn(from, cell)) return t('Right where you are');
  const north = (cell.latitude + cell.size / 2 - from.latitude) * METERS_PER_DEGREE;
  const east = (cell.longitude + cell.size / 2 - from.longitude) * METERS_PER_DEGREE * Math.cos((from.latitude * Math.PI) / 180);
  const part = Math.round(Math.atan2(east, north) / (Math.PI / 4));
  return TOWARDS[(part + 8) % 8]!(distance(Math.hypot(north, east)));
}

/** Explains the squares on the map, and says the same in words. */
export function Busy({ cells, position }: { cells: BusyCell[]; position: GeoPoint | null }) {
  const [busiest] = cells; // the server sorts them
  if (!busiest) return <p className="text-muted">{t('No busy places near you right now.')}</p>;
  return (
    <div className="space-y-1">
      {position && <p>{t('Busiest place: {place}', { place: whereIs(busiest, position) })}</p>}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {LEVELS.map(({ level, name, strength }) => (
          <li key={level} className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 border border-chart-2" style={{ background: `color-mix(in srgb, var(--color-chart-2) ${strength * 100}%, transparent)` }} />{name}
          </li>
        ))}
      </ul>
    </div>
  );
}
