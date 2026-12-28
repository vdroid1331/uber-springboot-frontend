import { api, type GeoPoint, type Place } from '@ride/api';

/** One line for a place, short enough for the backend. */
export const placeText = (place: Place) => [place.name, place.address].filter(Boolean).join(', ').slice(0, 255);

/** The place at a point of the map. It also works while the address service does not. */
export async function placeAt(location: GeoPoint): Promise<Place> {
  const [found] = await api.map.address(location).catch(() => []);
  return { name: found?.name ?? 'Point on the map', address: found?.address ?? '', location };
}
