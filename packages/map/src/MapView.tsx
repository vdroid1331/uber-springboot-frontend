import type { GeoPoint } from '@ride/api';
import * as maplibregl from 'maplibre-gl';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { glider } from './glide';

export type Marker = { kind: 'pickup' | 'destination' | 'car' | 'me'; point: GeoPoint };
export type MapProps = {
  markers: Marker[];
  /** The line of the route. */
  path?: GeoPoint[];
  /** Shown while there are no markers. */
  center: GeoPoint;
  /** Makes the map a way to choose a place. */
  onPick?: (point: GeoPoint) => void;
};

maplibregl.setWorkerUrl(worker);

// Free OpenStreetMap maps from openfreemap.org. Another provider only needs another address.
const STYLES = {
  light: (import.meta.env.VITE_MAP_STYLE as string | undefined) ?? 'https://tiles.openfreemap.org/styles/liberty',
  dark: (import.meta.env.VITE_MAP_STYLE_DARK as string | undefined) ?? 'https://tiles.openfreemap.org/styles/dark',
};
const LOOK: Record<Marker['kind'], [text: string, label: string]> = {
  pickup: ['A', 'Pickup'],
  destination: ['B', 'Destination'],
  car: ['🚗', 'Car'],
  me: ['●', 'You'],
};
const lngLat = (p: GeoPoint): [number, number] => [p.longitude, p.latitude];
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function MapView({ markers, path, center, onPick }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>(null);
  const shown = useRef<Partial<Record<Marker['kind'], maplibregl.Marker>>>({});
  const [glide] = useState(glider);
  const [works] = useState(() => !!document.createElement('canvas').getContext('webgl2'));
  const [ready, setReady] = useState(false);
  const pick = useEffectEvent((e: maplibregl.MapMouseEvent) => onPick?.({ latitude: e.lngLat.lat, longitude: e.lngLat.lng }));
  const moved = useRef(false); // once people move the map themselves, it stays where they want it
  const start = useEffectEvent(() => lngLat(markers[0]?.point ?? center));

  useEffect(() => {
    if (!box.current) return;
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const created = new maplibregl.Map({ container: box.current, style: dark ? STYLES.dark : STYLES.light, center: start(), zoom: 13 });
    map.current = created;
    created.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    created.on('click', (e) => pick(e));
    const byHand = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) moved.current = true;
    };
    created.on('dragstart', byHand);
    created.on('zoomstart', byHand);
    created.on('load', () => {
      created.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      created.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1f8a52', 'line-width': 5 } });
      setReady(true);
    });
    const markersOnMap = shown.current;
    return () => {
      glide.stop();
      for (const kind of Object.keys(markersOnMap)) delete markersOnMap[kind as Marker['kind']];
      setReady(false);
      created.remove();
      map.current = null;
    };
  }, [glide]);

  useEffect(() => {
    if (!map.current) return;
    for (const kind of Object.keys(LOOK) as Marker['kind'][]) {
      const wanted = markers.find((m) => m.kind === kind);
      const existing = shown.current[kind];
      if (!wanted) {
        if (kind === 'car') glide.stop();
        existing?.remove();
        delete shown.current[kind];
      } else if (existing) {
        if (kind === 'car' && !reducedMotion()) glide.to(existing, wanted.point);
        else existing.setLngLat(lngLat(wanted.point));
      } else {
        const element = document.createElement('div');
        [element.textContent, element.ariaLabel] = LOOK[kind];
        element.role = 'img';
        element.className = `grid size-8 place-items-center rounded-full border-2 border-card font-bold ${kind === 'me' ? 'text-accent' : 'bg-accent text-on-accent'}`;
        shown.current[kind] = new maplibregl.Marker({ element }).setLngLat(lngLat(wanted.point)).addTo(map.current);
      }
    }
  }, [markers, glide]);

  useEffect(() => {
    if (!ready) return;
    const line = (path ?? []).map(lngLat);
    map.current?.getSource<maplibregl.GeoJSONSource>('route')?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } });
  }, [path, ready]);

  const showAll = useEffectEvent(() => {
    const points = [...markers.map((m) => m.point), ...(path ?? [])];
    const bounds = new maplibregl.LngLatBounds();
    for (const point of points.length ? points : [center]) bounds.extend(lngLat(point));
    map.current?.fitBounds(bounds, { padding: { top: 50, right: 50, bottom: 80, left: 50 }, maxZoom: 15, duration: reducedMotion() ? 0 : 600 });
  });
  const places = JSON.stringify(markers.filter((m) => m.kind !== 'car' && m.kind !== 'me'));
  useEffect(() => {
    moved.current = false;
    showAll();
  }, [places]);
  const hasPath = !!path?.length;
  useEffect(() => {
    if (hasPath && !moved.current) showAll();
  }, [hasPath]);
  // The car moves all the time. The view follows only when the car would leave it.
  useEffect(() => {
    const view = map.current?.getBounds();
    if (view && !moved.current && markers.some((m) => !view.contains(lngLat(m.point)))) showAll();
  }, [markers]);

  if (!works) return <p className="grid h-full place-items-center p-6 text-center text-muted">This browser cannot show the map. You can still use everything else.</p>;
  return <div ref={box} className={`h-full ${onPick ? '[&_canvas]:cursor-crosshair' : ''}`} />;
}
