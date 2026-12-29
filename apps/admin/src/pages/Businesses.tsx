import { api, ApiError, staffApi, type BusinessRow, type BusinessStatus, type Invoice } from '@ride/api';
import { Button, Card, Empty, ErrorNotice, formatDateTime, formatDay, Line, Load, money, Title } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { Badge, Go, ReasonDialog, RiderLink } from '../parts';
import { useMay } from '../screens';
import { ChoiceFilter, DataTable, Filters, SearchFilter, type Column } from '../table';

const STATUS: Record<BusinessStatus, string> = { PENDING: 'Waiting for approval', ACTIVE: 'Active', SUSPENDED: 'Suspended' };
const StatusBadge = ({ status }: { status: BusinessStatus }) => <Badge tone={status === 'ACTIVE' ? 'good' : status === 'PENDING' ? 'open' : 'bad'}>{STATUS[status]}</Badge>;

const COLUMNS: Column<BusinessRow>[] = [
  { id: 'id', header: 'Number', sortable: true, cell: (b) => b.id },
  { id: 'name', header: 'Name', sortable: true, cell: (b) => <Go to={`/businesses/${b.id}`}>{b.name}</Go> },
  { id: 'gstin', header: 'GSTIN', cell: (b) => b.gstin ?? '–' },
  { id: 'members', header: 'People', number: true, cell: (b) => b.members },
  { id: 'status', header: 'Status', cell: (b) => <StatusBadge status={b.status} /> },
  { id: 'createdAt', header: 'Opened', sortable: true, cell: (b) => formatDateTime(b.createdAt) },
];

export function BusinessesPage() {
  return (
    <>
      <Title>Businesses</Title>
      <Filters><SearchFilter hint="Name, number or GSTIN" /><ChoiceFilter name="status" label="Status" options={STATUS} /></Filters>
      <DataTable name="businesses" source={staffApi.businesses} columns={COLUMNS} rowKey={(b) => b.id} empty="No businesses match" />
    </>
  );
}

export function BusinessPage() {
  const id = Number(useParams().id);
  const may = useMay();
  const queries = useQueryClient();
  const [asking, setAsking] = useState<'ACTIVE' | 'SUSPENDED' | null>(null);
  const details = useQuery({ queryKey: ['businesses', id], queryFn: () => staffApi.businesses.get(id), enabled: Number.isSafeInteger(id) });
  if (!Number.isSafeInteger(id) || (details.error instanceof ApiError && details.error.status === 404)) return <Empty title="This business was not found"><Go to="/businesses">All businesses</Go></Empty>;
  return (
    <Load query={details}>{({ business, members }) => (
      <>
        <Title>{business.name}</Title>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Card title={<StatusBadge status={business.status} />}>
            <dl>
              <Line label="GSTIN">{business.gstin ?? '–'}</Line>
              <Line label="Billing address">{business.billingAddress}</Line>
              <Line label="Currency">{business.currency}</Line>
              <Line label="Opened">{formatDateTime(business.createdAt)}</Line>
              {business.statusNote && <Line label="Note">{business.statusNote}</Line>}
            </dl>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              {may('rider:manage') && (business.status === 'ACTIVE' ? <Button kind="danger" onClick={() => setAsking('SUSPENDED')}>Suspend</Button> : <Button onClick={() => setAsking('ACTIVE')}>{business.status === 'PENDING' ? 'Approve' : 'Activate again'}</Button>)}
              {may('payment:view') && <Go to={`/payments?businessId=${id}`}>Payments</Go>}
              {may('payment:view') && <Go to={`/invoices?businessId=${id}`}>Invoices</Go>}
              {may('refund:approve') && <WriteInvoice businessId={id} />}
            </div>
          </Card>
          <Card title="People">
            <ul className="divide-y divide-line">{members.map((m) => <li key={m.riderId} className="flex justify-between gap-4 py-2"><span>{m.name} <RiderLink id={m.riderId} /></span><span className="text-muted">{m.role === 'ADMIN' ? 'Administrator' : 'Member'}{m.monthlyLimitPaise !== null && `, up to ${money(m.monthlyLimitPaise, business.currency)} a month`}</span></li>)}</ul>
          </Card>
        </div>
        {asking && (
          <ReasonDialog title={`${asking === 'ACTIVE' ? 'Activate' : 'Suspend'} ${business.name}?`} confirm={asking === 'ACTIVE' ? 'Activate' : 'Suspend'} danger={asking === 'SUSPENDED'} close={() => setAsking(null)}
            onConfirm={async (note) => { await staffApi.businesses.setStatus(id, asking, note); await queries.invalidateQueries({ queryKey: ['businesses'] }); }}>
            <p>{asking === 'ACTIVE' ? 'Its people can then take rides that the company pays each month.' : 'Its people can no longer book rides on the company. The administrators see your reason.'}</p>
          </ReasonDialog>
        )}
      </>
    )}</Load>
  );
}

/** Invoices come at the start of each month. This one is for a company that leaves earlier. */
function WriteInvoice({ businessId }: { businessId: number }) {
  const queries = useQueryClient();
  const write = useMutation({ mutationFn: () => staffApi.invoices.create(businessId), onSuccess: () => queries.invalidateQueries({ queryKey: ['invoices'] }) });
  return (
    <>
      <Button kind="secondary" busy={write.isPending} onClick={() => write.mutate()}>Write an invoice now</Button>
      {write.data && <p role="status">Invoice {write.data.id} over {money(write.data.totalPaise, write.data.currency)} is written.</p>}
      <ErrorNotice error={write.error} />
    </>
  );
}

export function InvoicesPage() {
  const may = useMay();
  const queries = useQueryClient();
  const [paying, setPaying] = useState<Invoice | null>(null);
  const save = useMutation({ mutationFn: api.business.downloadInvoice });
  const { mutate } = save;
  const canPay = may('refund:approve');
  const columns = useMemo((): Column<Invoice>[] => [
    { id: 'id', header: 'Invoice', sortable: true, cell: (i) => i.id },
    { id: 'createdAt', header: 'Written', sortable: true, cell: (i) => formatDay(i.createdAt) },
    { id: 'business', header: 'Company', cell: (i) => <Go to={`/businesses/${i.businessId}`}>{i.name}</Go> },
    { id: 'totalPaise', header: 'Amount', number: true, cell: (i) => money(i.totalPaise, i.currency) },
    { id: 'status', header: 'Status', cell: (i) => <><Badge tone={i.paidAt ? 'good' : 'open'}>{i.paidAt ? `Paid ${formatDay(i.paidAt)}` : 'Not paid yet'}</Badge>{i.paidNote && <p className="text-sm text-muted">{i.paidNote}</p>}</> },
    { id: 'actions', header: 'Action', cell: (i) => (
      <div className="flex gap-3">
        <Button kind="quiet" aria-label={`Download invoice ${i.id}`} onClick={() => mutate(i.id)}>Download</Button>
        {canPay && !i.paidAt && <Button kind="quiet" aria-label={`Mark invoice ${i.id} as paid`} onClick={() => setPaying(i)}>Mark as paid</Button>}
      </div>
    ) },
  ], [mutate, canPay]);
  return (
    <>
      <Title>Invoices</Title>
      <Filters><ChoiceFilter name="paid" label="Status" options={{ false: 'Not paid yet', true: 'Paid' }} /></Filters>
      <ErrorNotice error={save.error} />
      <DataTable name="invoices" source={staffApi.invoices} columns={columns} rowKey={(i) => i.id} empty="No invoices" />
      {paying && (
        <ReasonDialog title={`Did ${paying.name} pay ${money(paying.totalPaise, paying.currency)}?`} label="Reference of the bank transfer" confirm="Mark as paid" close={() => setPaying(null)}
          onConfirm={async (note) => { await staffApi.invoices.markPaid(paying.id, note); await queries.invalidateQueries({ queryKey: ['invoices'] }); }} />
      )}
    </>
  );
}
