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

/** @property strength between 0 and 1, how much it stands out */
export type Area = { id: string; points: GeoPoint[]; color: 1 | 2 | 3 | 'accent'; strength: number };

export const lngLat = (p: GeoPoint): [number, number] => [p.longitude, p.latitude];
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const canShowMaps = () => !!document.createElement('canvas').getContext('webgl2');

export function createMap(container: HTMLElement, center: GeoPoint, zoom: number) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const map = new maplibregl.Map({ container, style: dark ? STYLES.dark : STYLES.light, center: lngLat(center), zoom, locale: WORDS });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  return map;
}

/** The map does not know light-dark(), so the browser works a colour of the theme out first. */
export function themeColor(map: maplibregl.Map, name: string) {
  const probe = document.createElement('i');
  probe.style.color = `var(--color-${name})`;
  map.getContainer().append(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return value;
}

/** Call this once the map has loaded, before the layers that belong above. */
export function addAreaLayers(map: maplibregl.Map) {
  const color = ['match', ['get', 'color'], '1', themeColor(map, 'chart-1'), '2', themeColor(map, 'chart-2'), '3', themeColor(map, 'chart-3'), themeColor(map, 'accent')] as maplibregl.ExpressionSpecification;
  map.addSource('areas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': color, 'fill-opacity': ['get', 'strength'] } });
  map.addLayer({ id: 'borders', type: 'line', source: 'areas', paint: { 'line-color': color, 'line-width': 2 } });
}

export function showAreas(map: maplibregl.Map | null, areas: Area[]) {
  map?.getSource<maplibregl.GeoJSONSource>('areas')?.setData({
    type: 'FeatureCollection',
    features: areas.filter((a) => a.points.length > 2).map((a) => ({ type: 'Feature', properties: { color: String(a.color), strength: a.strength }, geometry: { type: 'Polygon', coordinates: [[...a.points, a.points[0]!].map(lngLat)] } })),
  });
}
