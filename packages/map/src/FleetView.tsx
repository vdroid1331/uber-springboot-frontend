import type { GeoPoint } from '@ride/api';
import type * as maplibregl from 'maplibre-gl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { canShowMaps, createMap, lngLat, reducedMotion } from './base';

/** @property color one of the chart colours */
export type Dot = { id: string; point: GeoPoint; color: 1 | 2 | 3 };
/** @property strength between 0 and 1, how much it stands out */
export type Area = { id: string; points: GeoPoint[]; color: 1 | 2 | 3 | 'accent'; strength: number };
export type FleetProps = {
  dots: Dot[];
  areas?: Area[];
  /** Makes the map a way to choose a place. */
  onPick?: (point: GeoPoint) => void;
  selected: string | null;
  onSelect: (id: string) => void;
  center: GeoPoint;
  zoom: number;
};

/** Draws everything on the map's own canvas, which stays fast with thousands of cars. */
const NO_AREAS: Area[] = [];

export default function FleetView({ dots, areas = NO_AREAS, onPick, selected, onSelect, center, zoom }: FleetProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [works] = useState(canShowMaps);
  const select = useEffectEvent((id: unknown) => typeof id === 'string' && onSelect(id));
  const pick = useEffectEvent((e: maplibregl.MapMouseEvent) => onPick?.({ latitude: e.lngLat.lat, longitude: e.lngLat.lng }));
  const start = useEffectEvent((element: HTMLElement) => createMap(element, center, zoom));

  useEffect(() => {
    if (!box.current) return;
    const created = start(box.current);
    const style = getComputedStyle(box.current);
    // The map does not know light-dark(), so the browser works the colours out first
    const color = (name: string) => {
      const probe = document.createElement('i');
      probe.style.color = `var(--color-${name})`;
      created.getContainer().append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value || style.color;
    };
    created.on('load', () => {
      const areaColor = ['match', ['get', 'color'], '1', color('chart-1'), '2', color('chart-2'), '3', color('chart-3'), color('accent')] as maplibregl.ExpressionSpecification;
      created.addSource('areas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      created.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': areaColor, 'fill-opacity': ['get', 'strength'] } });
      created.addLayer({ id: 'borders', type: 'line', source: 'areas', paint: { 'line-color': areaColor, 'line-width': 2 } });
      created.on('click', (e) => pick(e));
      created.addSource('dots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      created.addLayer({
        id: 'dots', type: 'circle', source: 'dots',
        paint: {
          'circle-radius': ['case', ['get', 'selected'], 11, 7],
          'circle-color': ['match', ['get', 'color'], 1, color('chart-1'), 2, color('chart-2'), color('chart-3')],
          'circle-stroke-width': ['case', ['get', 'selected'], 4, 2],
          'circle-stroke-color': color('card'),
        },
      });
      created.on('click', 'dots', (e) => select(e.features?.[0]?.properties.id));
      created.on('mouseenter', 'dots', () => (created.getCanvas().style.cursor = 'pointer'));
      created.on('mouseleave', 'dots', () => (created.getCanvas().style.cursor = ''));
      setMap(created);
    });
    return () => {
      setMap(null);
      created.remove();
    };
  }, []);

  useEffect(() => {
    map?.getSource<maplibregl.GeoJSONSource>('dots')?.setData({
      type: 'FeatureCollection',
      features: dots.map((dot) => ({ type: 'Feature', properties: { id: dot.id, color: dot.color, selected: dot.id === selected }, geometry: { type: 'Point', coordinates: lngLat(dot.point) } })),
    });
  }, [map, dots, selected]);

  useEffect(() => {
    map?.getSource<maplibregl.GeoJSONSource>('areas')?.setData({
      type: 'FeatureCollection',
      features: areas.filter((a) => a.points.length > 2).map((a) => ({ type: 'Feature', properties: { color: String(a.color), strength: a.strength }, geometry: { type: 'Polygon', coordinates: [[...a.points, a.points[0]!].map(lngLat)] } })),
    });
  }, [map, areas]);

  const { latitude, longitude } = center;
  useEffect(() => {
    map?.easeTo({ center: [longitude, latitude], zoom, duration: reducedMotion() ? 0 : 600 });
  }, [map, latitude, longitude, zoom]);

  if (!works) return <p className="grid h-full place-items-center p-6 text-center text-muted">This browser cannot show the map. The table has the same information.</p>;
  return <div ref={box} className={`h-full ${onPick ? '[&_canvas]:cursor-crosshair' : ''}`} />;
}
