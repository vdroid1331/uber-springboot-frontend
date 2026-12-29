import { api, type GeoPoint, type Place } from '@ride/api';
import { t } from '@ride/i18n';

/** What a place without a name is called. */
export const UNNAMED = t('Point on the map');

/** One line for a place, short enough for the backend. */
export const placeText = (place: Place) => [place.name, place.address].filter(Boolean).join(', ').slice(0, 255);

/** For the backend: nothing instead of our own words, because others may read it in another language. */
export const addressOf = (place: Place) => (place.name === UNNAMED && !place.address ? undefined : placeText(place));

/** The place at a point of the map. It also works while the address service does not. */
export async function placeAt(location: GeoPoint): Promise<Place> {
  const [found] = await api.map.address(location).catch(() => []);
  return { name: found?.name ?? UNNAMED, address: found?.address ?? '', location };
}
