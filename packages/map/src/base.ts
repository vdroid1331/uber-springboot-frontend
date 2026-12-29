import type { GeoPoint } from '@ride/api';
import { t } from '@ride/i18n';
import * as maplibregl from 'maplibre-gl';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(worker);

// Free OpenStreetMap maps from openfreemap.org. Another provider only needs another address.
const STYLES = {
  light: (import.meta.env.VITE_MAP_STYLE as string | undefined) ?? 'https://tiles.openfreemap.org/styles/liberty',
  dark: (import.meta.env.VITE_MAP_STYLE_DARK as string | undefined) ?? 'https://tiles.openfreemap.org/styles/dark',
};

const WORDS = {
  'Map.Title': t('Map'),
  'NavigationControl.ZoomIn': t('Zoom in'),
  'NavigationControl.ZoomOut': t('Zoom out'),
  'AttributionControl.ToggleAttribution': t('Who made this map'),
};

export const lngLat = (p: GeoPoint): [number, number] => [p.longitude, p.latitude];
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const canShowMaps = () => !!document.createElement('canvas').getContext('webgl2');

export function createMap(container: HTMLElement, center: GeoPoint, zoom: number) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const map = new maplibregl.Map({ container, style: dark ? STYLES.dark : STYLES.light, center: lngLat(center), zoom, locale: WORDS });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  return map;
}
