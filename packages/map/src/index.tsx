import type { GeoPoint } from '@ride/api';
import { t } from '@ride/i18n';
import { lazy, Suspense, type ReactNode } from 'react';
import type { FleetProps } from './FleetView';
import type { MapProps } from './MapView';

export type { MapProps, Marker } from './MapView';
export type { Dot, FleetProps } from './FleetView';
export type { Area } from './base';
export { square } from './square';
export { usePosition, currentPosition, type PositionState } from './position';

// The map library is large, so it is loaded only where a map is shown
const MapView = lazy(() => import('./MapView'));
const FleetView = lazy(() => import('./FleetView'));

/** Where a map starts when nothing else is known: New Delhi. */
export const DEFAULT_CENTER: GeoPoint = { latitude: 28.6139, longitude: 77.209 };

export const samePoint = (a: GeoPoint | null, b: GeoPoint | null) => a?.latitude === b?.latitude && a?.longitude === b?.longitude;

function Frame({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-line bg-card ${className}`}>
      <Suspense fallback={<p role="status" className="grid h-full place-items-center text-muted">{t('Loading the map')}</p>}>{children}</Suspense>
    </div>
  );
}

export const Map = (props: MapProps) => <Frame className="h-72 sm:h-96"><MapView {...props} /></Frame>;

/** Many cars and riders at once, for staff. */
export const FleetMap = (props: FleetProps) => <Frame className="h-96 lg:h-[34rem]"><FleetView {...props} /></Frame>;
