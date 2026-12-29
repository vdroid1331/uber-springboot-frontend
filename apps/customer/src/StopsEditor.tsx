import type { GeoPoint, Place, SavedPlace, Stop } from '@ride/api';
import { t } from '@ride/i18n';
import { addressOf } from '@ride/rides';
import { Button } from '@ride/ui';
import { PlaceInput } from './PlaceInput';

export type Stops = { key: number; place: Place | null }[];
const MAX_STOPS = 3;

export const toStop = (place: Place): Stop => ({ location: place.location, address: addressOf(place) });
export const placesOf = (stops: Stops) => stops.flatMap((s) => (s.place ? [s.place] : []));

/** Places on the way, in the order in which the car goes there. */
export function StopsEditor({ stops, onChange, near, saved, onFocus }: { stops: Stops; onChange: (stops: Stops) => void; near: GeoPoint; saved?: SavedPlace[]; onFocus?: (key: number) => void }) {
  return (
    <>
      {stops.map(({ key, place }, i) => (
        <div key={key} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <PlaceInput label={t('Stop {number}', { number: i + 1 })} value={place} near={near} saved={saved} onFocus={() => onFocus?.(key)} onChange={(p) => onChange(stops.map((s) => (s.key === key ? { key, place: p } : s)))} />
          </div>
          <Button kind="secondary" aria-label={t('Remove stop {number}', { number: i + 1 })} onClick={() => onChange(stops.filter((s) => s.key !== key))}>{t('Remove')}</Button>
        </div>
      ))}
      {stops.length < MAX_STOPS && <Button kind="quiet" onClick={() => onChange([...stops, { key: Math.max(0, ...stops.map((s) => s.key)) + 1, place: null }])}>{t('Add a stop')}</Button>}
    </>
  );
}
