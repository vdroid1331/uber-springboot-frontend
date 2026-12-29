import type { GeoPoint } from '@ride/api';
import { LngLat, type Marker } from 'maplibre-gl';

const LONGEST = 5000;
/** In metres. Further than this is not driving: the position was wrong or updates were missing. */
const JUMP = 1000;

type Moves = Pick<Marker, 'getLngLat' | 'setLngLat'>;

/** Moves a marker smoothly from one position to the next, in about the time until the one after that arrives. */
export function glider() {
  let frame = 0;
  let last = 0;
  let target: GeoPoint | null = null;
  const stop = () => {
    cancelAnimationFrame(frame);
    target = null;
  };
  const to = (marker: Moves, point: GeoPoint) => {
    if (target?.latitude === point.latitude && target.longitude === point.longitude) return;
    cancelAnimationFrame(frame);
    target = point;
    const start = performance.now();
    const time = Math.min(start - last, LONGEST);
    last = start;
    const from = marker.getLngLat();
    if (from.distanceTo(new LngLat(point.longitude, point.latitude)) > JUMP) {
      marker.setLngLat([point.longitude, point.latitude]);
      return;
    }
    const step = (now: number) => {
      const part = Math.min(1, Math.max(0, now - start) / time);
      marker.setLngLat([from.lng + (point.longitude - from.lng) * part, from.lat + (point.latitude - from.lat) * part]);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  return { to, stop };
}
