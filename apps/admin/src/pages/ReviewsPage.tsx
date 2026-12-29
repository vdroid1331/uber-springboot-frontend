import { staffApi, type ReviewRow } from '@ride/api';
import { Button, formatDateTime, Rating, Title } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Badge, DriverLink, ReasonDialog, RideLink, RiderLink } from '../parts';
import { ChoiceFilter, DataTable, Filters, SearchFilter, type Column } from '../table';

export function ReviewsPage() {
  const queries = useQueryClient();
  const [asking, setAsking] = useState<{ review: ReviewRow; hide: boolean } | null>(null);
  const columns = useMemo((): Column<ReviewRow>[] => [
    { id: 'reportedAt', header: 'Reported', sortable: true, cell: (r) => (r.reportedAt ? formatDateTime(r.reportedAt) : '–') },
    { id: 'rating', header: 'Rating', sortable: true, cell: (r) => <Rating value={r.rating} /> },
    { id: 'content', header: 'Review', cell: (r) => (
      <div className="max-w-md min-w-64 break-words whitespace-normal"><p>{r.content ?? <span className="text-muted">Only stars</span>}</p>{r.reportReason && <p className="text-sm text-muted">Reported because: {r.reportReason}</p>}</div>
    ) },
    { id: 'author', header: 'Written by', cell: (r) => (r.author === 'RIDER' ? <RiderLink id={r.riderId} /> : <DriverLink id={r.driverId} />) },
    { id: 'ride', header: 'Ride', cell: (r) => <RideLink id={r.bookingId} /> },
    { id: 'state', header: 'State', cell: (r) => (r.hidden ? <Badge tone="quiet">Hidden</Badge> : r.reportedAt && !r.moderatedAt ? <Badge tone="open">To check</Badge> : <Badge tone="good">Visible</Badge>) },
    { id: 'actions', header: 'Decision', cell: (r) => (
      <div className="flex gap-3">
        {!r.hidden && <Button kind="quiet" onClick={() => setAsking({ review: r, hide: true })}>Hide</Button>}
        {(r.hidden || (r.reportedAt && !r.moderatedAt)) && <Button kind="quiet" onClick={() => setAsking({ review: r, hide: false })}>{r.hidden ? 'Show again' : 'Keep'}</Button>}
      </div>
    ) },
  ], []);
  return (
    <>
      <Title>Reviews</Title>
      <Filters>
        <SearchFilter hint="Words in the review, or a ride number" />
        <ChoiceFilter name="state" label="State" options={{ REPORTED: 'Reported, to check', HIDDEN: 'Hidden' }} />
      </Filters>
      <DataTable name="reviews" source={staffApi.reviews} columns={columns} rowKey={(r) => r.id} empty="No reviews match" defaults={{ sort: '-reportedAt' }} />
      {asking && (
        <ReasonDialog title={asking.hide ? 'Hide this review?' : 'Keep this review visible?'} confirm={asking.hide ? 'Hide' : 'Keep'} danger={asking.hide} close={() => setAsking(null)}
          onConfirm={async (note) => {
            await staffApi.reviews.decide(asking.review.id, asking.hide, note);
            await queries.invalidateQueries({ queryKey: ['reviews'] });
          }}>
          <p className="break-words">{asking.review.content}</p>
          {asking.hide && <p className="text-muted">It no longer counts for the average rating.</p>}
        </ReasonDialog>
      )}
    </>
  );
}
