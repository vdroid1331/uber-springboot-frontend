import { ApiError, staffApi, type RiderRow } from '@ride/api';
import { Card, Empty, formatDateTime, Line, Load, Rating, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { Go, Suspended } from '../parts';
import { PrivateDetails, SuspendButton } from '../PersonActions';
import { ChoiceFilter, DataTable, Filters, SearchFilter, type Column } from '../table';

const COLUMNS: Column<RiderRow>[] = [
  { id: 'id', header: 'Number', sortable: true, cell: (r) => r.id },
  { id: 'name', header: 'Name', sortable: true, cell: (r) => <Go to={`/riders/${r.id}`}>{r.name}</Go> },
  { id: 'phoneNumber', header: 'Phone', cell: (r) => r.phoneNumber },
  { id: 'rating', header: 'Rating', sortable: true, cell: (r) => <Rating value={r.rating} /> },
  { id: 'status', header: 'Status', cell: (r) => (r.suspended ? <Suspended /> : 'Active') },
  { id: 'createdAt', header: 'Joined', sortable: true, cell: (r) => formatDateTime(r.createdAt) },
];

export function RidersPage() {
  return (
    <>
      <Title>Riders</Title>
      <Filters>
        <SearchFilter hint="Name, number or full phone number" />
        <ChoiceFilter name="suspended" label="Status" options={{ false: 'Active', true: 'Suspended' }} />
      </Filters>
      <DataTable name="riders" source={staffApi.riders} columns={COLUMNS} rowKey={(r) => r.id} empty="No riders match" />
    </>
  );
}

export function RiderPage() {
  const id = Number(useParams().id);
  const rider = useQuery({ queryKey: ['riders', id], queryFn: () => staffApi.riders.get(id), enabled: Number.isSafeInteger(id) });
  if (!Number.isSafeInteger(id) || (rider.error instanceof ApiError && rider.error.status === 404)) return <Empty title="This rider was not found"><Go to="/riders">All riders</Go></Empty>;
  return (
    <Load query={rider}>{(r) => (
      <>
        <Title>{r.name}</Title>
        <Card className="max-w-xl" title={r.suspended ? <Suspended /> : undefined}>
          <dl>
            <Line label="Rider number">{r.id}</Line>
            <Line label="Joined">{formatDateTime(r.createdAt)}</Line>
            <Line label="Rating"><Rating value={r.rating} /></Line>
            <PrivateDetails id={r.id} kind="rider" phoneNumber={r.phoneNumber} />
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <SuspendButton id={r.id} kind="rider" suspended={r.suspended} />
            <Go to={`/rides?riderId=${r.id}`}>Rides</Go>
          </div>
        </Card>
      </>
    )}</Load>
  );
}
