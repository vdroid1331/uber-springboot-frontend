import { ApiError, staffApi, type PaymentDetails, type PaymentRow } from '@ride/api';
import { Card, CURRENCY_NAMES, Empty, formatDateTime, Line, Load, money, PAYMENT_STATUS, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { AskForRefund } from '../AskForRefund';
import { Badge, DriverLink, Go, PaymentBadge, REFUND, RideLink, RiderLink } from '../parts';
import { ChoiceFilter, DataTable, DayFilter, Filters, SearchFilter, type Column } from '../table';

const METHOD = { ONLINE: 'Online', CASH: 'Cash', BUSINESS: 'Company' };
const ACCOUNTS = { PROVIDER: 'Payment provider', DRIVER_CASH: 'Cash with drivers', DRIVER: 'Drivers', COMMISSION: 'Commission', PROMOTION: 'Vouchers we paid', BUSINESS: 'Owed by companies', BANK: 'Bank' };

const COLUMNS: Column<PaymentRow>[] = [
  { id: 'bookingId', header: 'Ride', sortable: true, cell: (p) => <Go to={`/payments/${p.bookingId}`}>Ride {p.bookingId}</Go> },
  { id: 'createdAt', header: 'Created', sortable: true, cell: (p) => formatDateTime(p.createdAt) },
  { id: 'status', header: 'Status', cell: (p) => <PaymentBadge status={p.status} /> },
  { id: 'reason', header: 'For', cell: (p) => (p.reason === 'RIDE' ? 'Ride' : 'Cancellation fee') },
  { id: 'method', header: 'Method', cell: (p) => METHOD[p.method] },
  { id: 'rider', header: 'Rider', cell: (p) => <RiderLink id={p.riderId} /> },
  { id: 'driver', header: 'Driver', cell: (p) => <DriverLink id={p.driverId} /> },
  { id: 'amountPaise', header: 'Amount', sortable: true, number: true, cell: (p) => money(p.amountPaise, p.currency) },
  { id: 'commission', header: 'Commission', number: true, cell: (p) => money(p.commissionPaise, p.currency) },
  { id: 'refunded', header: 'Refunded', number: true, cell: (p) => (p.refundedPaise ? money(p.refundedPaise, p.currency) : '–') },
];

export function PaymentsPage() {
  const ledger = useQuery({ queryKey: ['payments', 'ledger'], queryFn: staffApi.payments.ledger });
  return (
    <>
      <Title>Payments</Title>
      <Load query={ledger}>{(l) => (
        <Card title={<span className="flex flex-wrap items-center gap-3">Ledger <Badge tone={l.balanced ? 'good' : 'bad'}>{l.balanced ? 'Balanced' : 'Does not balance'}</Badge></span>}>
          {[...new Set(l.accounts.map((a) => a.currency))].map((currency) => (
            <section key={currency} aria-label={currency} className="not-first:mt-4 not-first:border-t not-first:border-line not-first:pt-4">
              <h3 className="mb-2 font-medium">{CURRENCY_NAMES[currency]}</h3>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-2 lg:grid-cols-4">
                {l.accounts.filter((a) => a.currency === currency).map((a) => <div key={a.account}><dt className="text-sm text-muted">{ACCOUNTS[a.account]}</dt><dd className="font-semibold">{money(a.amountPaise, currency)}</dd></div>)}
              </dl>
            </section>
          ))}
        </Card>
      )}</Load>
      <Filters>
        <SearchFilter hint="Ride number, or an ID from the provider" />
        <ChoiceFilter name="status" label="Status" options={PAYMENT_STATUS} />
        <ChoiceFilter name="method" label="Method" options={METHOD} />
        <DayFilter name="from" label="From" />
        <DayFilter name="to" label="To" />
      </Filters>
      <DataTable name="payments" source={staffApi.payments} columns={COLUMNS} rowKey={(p) => p.id} empty="No payments match" />
    </>
  );
}

export function PaymentPage() {
  const id = Number(useParams().id);
  const details = useQuery({ queryKey: ['payments', id], queryFn: () => staffApi.payments.details(id), enabled: Number.isSafeInteger(id) });
  if (!Number.isSafeInteger(id) || (details.error instanceof ApiError && details.error.status === 404)) return <Empty title="This payment was not found"><Go to="/payments">All payments</Go></Empty>;
  return <><Title>Payment for ride {id}</Title><Load query={details}>{(d) => <Details details={d} />}</Load></>;
}

/** Everything is read only. A payment only changes through the provider or an approved refund. */
function Details({ details: { payment, orders, events, refunds, ledger } }: { details: PaymentDetails }) {
  const show = (amount: number) => money(amount, payment.currency);
  const refundable = payment.method === 'ONLINE' && (payment.status === 'PAID' || payment.status === 'PARTIALLY_REFUNDED');
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card title={<PaymentBadge status={payment.status} />}>
        <dl>
          <Line label="Ride"><RideLink id={payment.bookingId} /></Line>
          <Line label="Rider"><RiderLink id={payment.riderId} /></Line>
          <Line label="Driver"><DriverLink id={payment.driverId} /></Line>
          <Line label="Method">{METHOD[payment.method]}</Line>
          <Line label="Amount">{show(payment.amountPaise)}</Line>
          {payment.discountPaise > 0 && <Line label="Voucher">{show(payment.discountPaise)}</Line>}
          {payment.businessId && <Line label="Company">{payment.businessId}</Line>}
          <Line label="Commission">{show(payment.commissionPaise)}</Line>
          <Line label="Refunded">{show(payment.refundedPaise)}</Line>
          <Line label="Paid">{payment.paidAt ? formatDateTime(payment.paidAt) : 'Not yet'}</Line>
        </dl>
        {refundable && <div className="mt-4"><AskForRefund rideId={payment.bookingId} leftPaise={payment.amountPaise - payment.refundedPaise} currency={payment.currency} /></div>}
      </Card>
      <Rows title="Refunds" head={['Asked', 'Amount', 'Reason', 'Status']} rows={refunds.map((r) => [formatDateTime(r.createdAt), show(r.amountPaise), r.reason, REFUND[r.status]])} />
      <Rows title="Attempts to pay" head={['Started', 'Provider', 'Order', 'Status']} rows={orders.map((o) => [formatDateTime(o.createdAt), o.provider, <code key="id" className="break-all">{o.providerOrderId}</code>, o.status.toLowerCase().replace('_', ' ')])} />
      <Rows title="Messages from the provider" head={['Received', 'Order', 'State', 'Amount']} rows={events.map((e) => [formatDateTime(e.receivedAt), <code key="id" className="break-all">{e.providerOrderId}</code>, e.state?.toLowerCase(), e.amountPaise === null ? '–' : show(e.amountPaise)])} />
      <Rows title="Ledger" head={['Written', 'For', 'Account', 'Amount']} rows={ledger.map((l) => [formatDateTime(l.createdAt), l.reference, ACCOUNTS[l.account], show(l.amountPaise)])} />
    </div>
  );
}

function Rows({ title, head, rows }: { title: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <Card title={title}>
      {rows.length === 0 ? <p className="text-muted">None</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted">{head.map((h) => <th key={h} scope="col" className="py-1 pr-4 font-medium">{h}</th>)}</tr></thead>
            <tbody>{rows.map((row, i) => <tr key={i} className="border-t border-line">{row.map((cell, j) => <td key={j} className="min-w-20 py-1.5 pr-4 align-top break-words tabular-nums">{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
