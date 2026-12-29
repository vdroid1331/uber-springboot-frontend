import { ApiError, staffApi, type Driver, type DriverRow } from '@ride/api';
import { Button, Card, CAR_NAMES, DOCUMENT_NAMES, Empty, ErrorNotice, formatDateTime, formatDay, Line, Load, Notice, Rating, Title } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { APPROVAL, ApprovalBadge, Go, ReasonDialog, Suspended } from '../parts';
import { PrivateDetails, SuspendButton } from '../PersonActions';
import { useMay } from '../screens';
import { ChoiceFilter, DataTable, Filters, SearchFilter, useFilters, type Column } from '../table';

const COLUMNS: Column<DriverRow>[] = [
  { id: 'id', header: 'Number', sortable: true, cell: (d) => d.id },
  { id: 'name', header: 'Name', sortable: true, cell: (d) => <Go to={`/drivers/${d.id}`}>{d.name}</Go> },
  { id: 'phoneNumber', header: 'Phone', cell: (d) => d.phoneNumber },
  { id: 'car', header: 'Car', cell: (d) => (d.carType ? `${d.plateNumber}, ${CAR_NAMES[d.carType]}` : 'None yet') },
  { id: 'documents', header: 'Documents', number: true, cell: (d) => d.documents },
  { id: 'status', header: 'Status', cell: (d) => (d.suspended ? <Suspended /> : <ApprovalBadge status={d.approvalStatus} />) },
  { id: 'rating', header: 'Rating', sortable: true, cell: (d) => <Rating value={d.rating} /> },
  { id: 'createdAt', header: 'Joined', sortable: true, cell: (d) => formatDateTime(d.createdAt) },
];
const WAITING = { status: 'PENDING', ready: 'true', sort: 'createdAt' };

export function DriversPage() {
  const { get } = useFilters();
  const waiting = get('ready') === 'true';
  const tab = (active: boolean) => `flex min-h-11 items-center border-b-2 px-3 ${active ? 'border-accent font-semibold' : 'border-transparent text-muted'}`;
  return (
    <>
      <Title>Drivers</Title>
      <nav aria-label="Lists of drivers" className="flex border-b border-line">
        <Link to="/drivers" aria-current={!waiting || undefined} className={tab(!waiting)}>All drivers</Link>
        <Link to={`/drivers?${new URLSearchParams(WAITING)}`} aria-current={waiting || undefined} className={tab(waiting)}>Ready for approval</Link>
      </nav>
      <Filters key={String(waiting)}>
        <SearchFilter hint="Name, number plate or full phone number" />
        {!waiting && <ChoiceFilter name="status" label="Approval" options={APPROVAL} />}
        {!waiting && <ChoiceFilter name="suspended" label="Account" options={{ false: 'Active', true: 'Suspended' }} />}
      </Filters>
      <DataTable name="drivers" source={staffApi.drivers} columns={COLUMNS} rowKey={(d) => d.id} empty={waiting ? 'Nobody is waiting' : 'No drivers match'} />
    </>
  );
}

export function DriverPage() {
  const id = Number(useParams().id);
  const driver = useQuery({ queryKey: ['drivers', id], queryFn: () => staffApi.drivers.get(id), enabled: Number.isSafeInteger(id) });
  if (!Number.isSafeInteger(id) || (driver.error instanceof ApiError && driver.error.status === 404)) return <Empty title="This driver was not found"><Go to="/drivers">All drivers</Go></Empty>;
  return (
    <Load query={driver}>{(d) => (
      <>
        <Title>{d.name}</Title>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card title={<span className="flex flex-wrap gap-2"><ApprovalBadge status={d.approvalStatus} />{d.suspended && <Suspended />}</span>}>
            <dl>
              <Line label="Driver number">{d.id}</Line>
              <Line label="Rating"><Rating value={d.rating} /></Line>
              <PrivateDetails id={d.id} kind="driver" phoneNumber={d.phoneNumber} licenseNumber={d.licenseNumber} />
              <Line label="Car">{d.car ? `${d.car.color} ${d.car.brand} ${d.car.model}, ${CAR_NAMES[d.car.carType]}` : 'Not given'}</Line>
              {d.car && <Line label="Number plate">{d.car.plateNumber}</Line>}
              {d.approvalNote && <Line label="Note to the driver">{d.approvalNote}</Line>}
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-4"><SuspendButton id={d.id} kind="driver" suspended={d.suspended} /><Go to={`/rides?driverId=${d.id}`}>Rides</Go></div>
          </Card>
          <Documents driver={d} />
        </div>
      </>
    )}</Load>
  );
}

function Documents({ driver }: { driver: Driver }) {
  const may = useMay();
  const documents = useQuery({ queryKey: ['drivers', driver.id, 'documents'], queryFn: () => staffApi.drivers.documents(driver.id), enabled: may('driver:view') });
  return (
    <Card title="Documents">
      <Load query={documents}>{(list) => (
        <>
          {list.length === 0 && <p className="text-muted">Nothing was uploaded yet.</p>}
          <ul className="divide-y divide-line">
            {list.map((doc) => (
              <li key={doc.type} className="flex items-center justify-between gap-3 py-2">
                <span>{DOCUMENT_NAMES[doc.type]}<span className="block text-sm text-muted">{new Date(doc.expiresOn) < new Date() ? 'Expired on' : 'Valid until'} {formatDay(doc.expiresOn)}</span></span>
                <a href={staffApi.drivers.documentUrl(driver.id, doc.type)} className="flex min-h-11 items-center text-accent underline underline-offset-4">Download<span className="sr-only"> {DOCUMENT_NAMES[doc.type]}</span></a>
              </li>
            ))}
          </ul>
          {list.length > 0 && <p className="mt-2 text-sm text-muted">Each download is written to the audit log.</p>}
        </>
      )}</Load>
      {may('driver:approve') && <Decision driver={driver} />}
    </Card>
  );
}

function Decision({ driver }: { driver: Driver }) {
  const queries = useQueryClient();
  const [denying, setDenying] = useState(false);
  const decide = useMutation({
    mutationFn: ({ status, note }: { status: 'APPROVED' | 'DENIED'; note: string | null }) => staffApi.drivers.decide(driver.id, status, note),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['drivers'] }),
  });
  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      {decide.isSuccess && <Notice>{decide.data.approvalStatus === 'APPROVED' ? 'The driver can go online now.' : 'The driver was told why.'}</Notice>}
      {!denying && <ErrorNotice error={decide.error} />}
      <div className="flex flex-wrap gap-2">
        {driver.approvalStatus !== 'APPROVED' && <Button busy={decide.isPending} onClick={() => decide.mutate({ status: 'APPROVED', note: null })}>Approve</Button>}
        {driver.approvalStatus !== 'DENIED' && <Button kind="danger" onClick={() => setDenying(true)}>Do not approve</Button>}
      </div>
      {denying && (
        <ReasonDialog title="Do not approve this driver?" label="What is wrong? The driver sees this" confirm="Do not approve" danger close={() => setDenying(false)}
          onConfirm={(note) => decide.mutateAsync({ status: 'DENIED', note })} />
      )}
    </div>
  );
}
