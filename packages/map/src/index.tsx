import type { GeoPoint } from '@ride/api';
import { lazy, Suspense } from 'react';
import type { MapProps } from './MapView';

export type { MapProps, Marker } from './MapView';
export { usePosition, currentPosition, type PositionState } from './position';

// The map library is large, so it is loaded only where a map is shown
const MapView = lazy(() => import('./MapView'));

/** Where a map starts when nothing else is known: New Delhi. */
export const DEFAULT_CENTER: GeoPoint = { latitude: 28.6139, longitude: 77.209 };

export const samePoint = (a: GeoPoint | null, b: GeoPoint | null) => a?.latitude === b?.latitude && a?.longitude === b?.longitude;

export function Map(props: MapProps) {
  return (
    <div className="h-72 overflow-hidden rounded-xl border border-line bg-card sm:h-96">
      <Suspense fallback={<p role="status" className="grid h-full place-items-center text-muted">Loading the map</p>}>
        <MapView {...props} />
      </Suspense>
    </div>
  );
}
