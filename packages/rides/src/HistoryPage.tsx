import { api, ApiError, type Ride } from '@ride/api';
import { t } from '@ride/i18n';
import { Button, Empty, ErrorNotice, formatDateTime, hours, Load, money, RIDE_STATUS, SERVICE_NAMES, Title } from '@ride/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useRide } from './queries';

export function HistoryPage({ title, empty }: { title: string; empty: string }) {
  const rides = useInfiniteQuery({
    queryKey: ['rides'],
    queryFn: ({ pageParam }) => api.rides.list(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.more ? last.page + 1 : undefined),
  });
  return (
    <>
      <Title>{title}</Title>
      <Load query={rides}>{({ pages }) => {
        const all = pages.flatMap((page) => page.items);
        return all.length === 0 ? <Empty title={empty} /> : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-card">
            {all.map((ride) => <li key={ride.bookingId}><HistoryRow ride={ride} /></li>)}
          </ul>
        );
      }}</Load>
      {rides.data && <ErrorNotice error={rides.error} />}
      {rides.hasNextPage && <Button kind="secondary" className="w-full" busy={rides.isFetchingNextPage} onClick={() => void rides.fetchNextPage()}>{t('Show older rides')}</Button>}
    </>
  );
}

function HistoryRow({ ride }: { ride: Ride }) {
  const amount = ride.bookingStatus === 'COMPLETED' ? ride.farePaise : ride.cancellationFeePaise;
  return (
    <Link to={`/rides/${ride.bookingId}`} className="block p-4 hover:bg-accent-soft">
      <span className="flex justify-between gap-4 font-medium">
        <span className="truncate">{ride.service === 'RENTAL' ? t('{time} with a car', { time: hours(ride.rentalHours ?? 0) }) : (ride.endAddress ?? t('A point on the map'))}</span>
        {!!amount && <span className="tabular-nums">{money(amount, ride.currency)}</span>}
      </span>
      <span className="text-sm text-muted">{formatDateTime(ride.scheduledFor ?? ride.createdAt)}, {ride.service !== 'RIDE' && `${SERVICE_NAMES[ride.service].toLowerCase()}, `}{RIDE_STATUS[ride.bookingStatus].toLowerCase()}</span>
    </Link>
  );
}

/** Loads the ride in the address bar. */
export function RidePage({ children }: { children: (ride: Ride) => ReactNode }) {
  const id = Number(useParams().id);
  const ride = useRide(id);
  if (!Number.isSafeInteger(id) || (ride.error instanceof ApiError && ride.error.status === 404)) {
    return <Empty title={t('This ride was not found')}><Link to="/rides" className="text-accent underline">{t('See your rides')}</Link></Empty>;
  }
  return <Load query={ride}>{(loaded) => <div key={id} className="space-y-4">{children(loaded)}<p><Link to={`/help?ride=${id}`} className="font-medium text-accent underline underline-offset-4">{t('Get help with this ride')}</Link></p></div>}</Load>;
}
