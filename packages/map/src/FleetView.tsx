import type { GeoPoint } from '@ride/api';
import type * as maplibregl from 'maplibre-gl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { addAreaLayers, canShowMaps, createMap, lngLat, reducedMotion, showAreas, themeColor, type Area } from './base';

/** @property color one of the chart colours */
export type Dot = { id: string; point: GeoPoint; color: 1 | 2 | 3 };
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
    const color = (name: string) => themeColor(created, name);
    created.on('load', () => {
      addAreaLayers(created);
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
    showAreas(map, areas);
  }, [map, areas]);

  const { latitude, longitude } = center;
  useEffect(() => {
    map?.easeTo({ center: [longitude, latitude], zoom, duration: reducedMotion() ? 0 : 600 });
  }, [map, latitude, longitude, zoom]);

  if (!works) return <p className="grid h-full place-items-center p-6 text-center text-muted">This browser cannot show the map. The table has the same information.</p>;
  return <div ref={box} className={`h-full ${onPick ? '[&_canvas]:cursor-crosshair' : ''}`} />;
}
