import { api, ApiError, type DriverLocationMessage, type GeoPoint, type Ride, type RoutePath } from '@ride/api';
import { useTopic } from '@ride/realtime';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

/** For things the backend creates a moment after the event that causes them, such as a payment or a new profile. */
export const soon = {
  retry: (count: number, error: unknown) => count < 10 && (!(error instanceof ApiError) || [0, 404].includes(error.status) || error.status >= 500),
  retryDelay: 1000,
};

export const CURRENT_RIDE = ['current-ride'];
export const useCurrentRide = () => useQuery({ queryKey: CURRENT_RIDE, queryFn: api.rides.current });
export const useRide = (id: number) => useQuery({ queryKey: ['ride', id], queryFn: () => api.rides.get(id) });
/** Who is on the other side changes when a driver accepts. */
export const usePeople = (ride: Ride) => useQuery({ queryKey: ['people', ride.bookingId, ride.driverId], queryFn: () => api.rides.people(ride.bookingId) });
export const usePayment = (id: number, enabled: boolean, refetchInterval: number | false = false) =>
  useQuery({ queryKey: ['payment', id], queryFn: () => api.payments.get(id), enabled, refetchInterval, ...soon });
/** The last known place of the driver. It only comes from live messages. */
export const useDriverLocation = (id: number) => useQuery<DriverLocationMessage>({ queryKey: ['driver-location', id], queryFn: skipToken, staleTime: Infinity });

export const useRoute = (from: GeoPoint | null | undefined, to: GeoPoint | null | undefined) =>
  useQuery({
    queryKey: ['route', from, to],
    queryFn: from && to ? () => api.map.route(from, to) : skipToken,
    staleTime: Infinity,
    // While the car moves, the last line to the same place stays until the new one is there
    placeholderData: (last: RoutePath | undefined, query) => (from && JSON.stringify(query?.queryKey[2]) === JSON.stringify(to) ? last : undefined),
  });

/** Keeps everything about rides up to date. Used once in each app. */
export function useRideUpdates() {
  const queries = useQueryClient();
  const reload = (...keys: unknown[][]) => keys.forEach((queryKey) => void queries.invalidateQueries({ queryKey }));
  useTopic('ride-status', ({ bookingId }) => reload(CURRENT_RIDE, ['ride', bookingId], ['rides'], ['payments']));
  useTopic('payment-status', ({ bookingId }) => reload(['payment', bookingId], ['receipt', bookingId], ['ride', bookingId], ['rides'], ['payments'], ['earnings']));
}

/** Shows the answer to a change at once, before the live message arrives. */
export function useShowRide() {
  const queries = useQueryClient();
  return (ride: Ride) => {
    queries.setQueryData(['ride', ride.bookingId], ride);
    void queries.invalidateQueries({ queryKey: CURRENT_RIDE });
    void queries.invalidateQueries({ queryKey: ['rides'] });
  };
}
