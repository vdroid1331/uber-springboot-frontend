import type { GeoPoint } from '@ride/api';
import { t } from '@ride/i18n';
import { useEffect, useState } from 'react';

const toPoint = (p: GeolocationPosition): GeoPoint => ({ latitude: p.coords.latitude, longitude: p.coords.longitude });

const reason = (error: GeolocationPositionError) =>
  error.code === error.PERMISSION_DENIED ? t('Allow this site to use your location in the browser settings, then try again.') : t('Your location could not be found. Please try again.');

export function currentPosition(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(t('This browser cannot share a location.')));
    navigator.geolocation.getCurrentPosition((p) => resolve(toPoint(p)), (e) => reject(new Error(reason(e))), { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 });
  });
}

export type PositionState = { position: GeoPoint | null; error: string | null };

/** Follows the device while {@code active}. */
export function usePosition(active: boolean): PositionState {
  const [state, setState] = useState<PositionState>({ position: null, error: null });
  useEffect(() => {
    if (!active || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => setState({ position: toPoint(p), error: null }),
      (e) => setState((old) => ({ position: old.position, error: reason(e) })),
      { enableHighAccuracy: true, maximumAge: 5_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [active]);
  return state;
}
