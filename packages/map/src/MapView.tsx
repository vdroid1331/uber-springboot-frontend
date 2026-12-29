import type { GeoPoint } from '@ride/api';
import { t } from '@ride/i18n';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { addAreaLayers, canShowMaps, createMap, lngLat, reducedMotion, showAreas, type Area } from './base';
import { glider } from './glide';

export type Marker = { kind: 'pickup' | 'stop' | 'destination' | 'car' | 'me'; point: GeoPoint };
export type MapProps = {
  markers: Marker[];
  /** The line of the route. */
  path?: GeoPoint[];
  /** Drawn below everything else. */
  areas?: Area[];
  /** Shown while there are no markers. */
  center: GeoPoint;
  /** Makes the map a way to choose a place. */
  onPick?: (point: GeoPoint) => void;
};

const NO_AREAS: Area[] = [];

const LOOK: Record<Marker['kind'], [text: string, label: string]> = {
  pickup: ['A', t('Pickup')],
  stop: ['', t('Stop')], // these get numbers
  destination: ['B', t('Destination')],
  car: ['🚗', t('Car')],
  me: ['●', t('You')],
};

export default function MapView({ markers, path, areas = NO_AREAS, center, onPick }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>(null);
  const shown = useRef(new Map<string, maplibregl.Marker>());
  const [glide] = useState(glider);
  const [works] = useState(canShowMaps);
  const [ready, setReady] = useState(false);
  const pick = useEffectEvent((e: maplibregl.MapMouseEvent) => onPick?.({ latitude: e.lngLat.lat, longitude: e.lngLat.lng }));
  const moved = useRef(false); // once people move the map themselves, it stays where they want it
  const start = useEffectEvent(() => markers[0]?.point ?? center);

  useEffect(() => {
    if (!box.current) return;
    const created = createMap(box.current, start(), 13);
    map.current = created;
    created.on('click', (e) => pick(e));
    const byHand = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) moved.current = true;
    };
    created.on('dragstart', byHand);
    created.on('zoomstart', byHand);
    created.on('load', () => {
      addAreaLayers(created);
      created.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      created.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1f8a52', 'line-width': 5 } });
      setReady(true);
    });
    const markersOnMap = shown.current;
    return () => {
      glide.stop();
      markersOnMap.clear();
      setReady(false);
      created.remove();
      map.current = null;
    };
  }, [glide]);

  useEffect(() => {
    if (!map.current) return;
    const stops = markers.filter((m) => m.kind === 'stop');
    const wanted = new Map(markers.map((m) => [m.kind === 'stop' ? `stop ${stops.indexOf(m) + 1}` : m.kind, m]));
    for (const [name, existing] of shown.current) {
      if (wanted.has(name)) continue;
      if (name === 'car') glide.stop();
      existing.remove();
      shown.current.delete(name);
    }
    for (const [name, { kind, point }] of wanted) {
      const existing = shown.current.get(name);
      if (existing) {
        if (kind === 'car' && !reducedMotion()) glide.to(existing, point);
        else existing.setLngLat(lngLat(point));
      } else {
        const element = document.createElement('div');
        const [text, label] = LOOK[kind];
        const number = name.slice('stop '.length);
        element.textContent = kind === 'stop' ? number : text;
        element.ariaLabel = kind === 'stop' ? `${label} ${number}` : label;
        element.role = 'img';
        element.className = `grid size-8 place-items-center rounded-full border-2 border-card font-bold ${kind === 'me' ? 'text-accent' : 'bg-accent text-on-accent'}`;
        shown.current.set(name, new maplibregl.Marker({ element }).setLngLat(lngLat(point)).addTo(map.current));
      }
    }
  }, [markers, glide]);

  useEffect(() => {
    if (!ready) return;
    const line = (path ?? []).map(lngLat);
    map.current?.getSource<maplibregl.GeoJSONSource>('route')?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } });
  }, [path, ready]);

  useEffect(() => {
    if (ready) showAreas(map.current, areas);
  }, [areas, ready]);

  const showAll = useEffectEvent(() => {
    const points = [...markers.map((m) => m.point), ...(path ?? []), ...areas.flatMap((a) => a.points)];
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
  const hasAreas = areas.length > 0;
  useEffect(() => {
    if (hasAreas && !moved.current) showAll();
  }, [hasAreas]);
  // The car moves all the time. The view follows only when the car would leave it.
  useEffect(() => {
    const view = map.current?.getBounds();
    if (view && !moved.current && markers.some((m) => !view.contains(lngLat(m.point)))) showAll();
  }, [markers]);

  if (!works) return <p className="grid h-full place-items-center p-6 text-center text-muted">{t('This browser cannot show the map. You can still use everything else.')}</p>;
  return <div ref={box} dir="ltr" className={`h-full ${onPick ? '[&_canvas]:cursor-crosshair' : ''}`} />;
}
