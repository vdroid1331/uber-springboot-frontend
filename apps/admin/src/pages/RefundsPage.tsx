import { staffApi, type RefundRow } from '@ride/api';
import { Button, Dialog, ErrorNotice, formatDateTime, money, Title } from '@ride/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Badge, REFUND, RideLink } from '../parts';
import { ChoiceFilter, DataTable, Filters, type Column } from '../table';

export function RefundsPage() {
  const [asking, setAsking] = useState<{ refund: RefundRow; approve: boolean } | null>(null);
  const columns = useMemo((): Column<RefundRow>[] => [
    { id: 'createdAt', header: 'Asked', sortable: true, cell: (r) => formatDateTime(r.createdAt) },
    { id: 'ride', header: 'Ride', cell: (r) => <RideLink id={r.bookingId} /> },
    { id: 'amountPaise', header: 'Amount', sortable: true, number: true, cell: (r) => money(r.amountPaise, r.currency) },
    { id: 'reason', header: 'Reason', cell: (r) => <span className="block max-w-80 min-w-40 break-words whitespace-normal">{r.reason}</span> },
    { id: 'people', header: 'Asked and decided by', cell: (r) => `${r.source === 'RIDER' ? 'Rider' : 'Staff'} ${r.requestedBy}${r.source === 'RIDER' ? ' in the chat' : ''}${r.decidedBy ? `, staff ${r.decidedBy}` : ''}` },
    { id: 'status', header: 'Status', cell: (r) => <Badge tone={r.status === 'DONE' ? 'good' : r.status === 'REJECTED' ? 'quiet' : 'open'}>{REFUND[r.status]}</Badge> },
    { id: 'actions', header: 'Decision', cell: (r) => r.status === 'REQUESTED' && (
      <div className="flex gap-3">
        <Button kind="quiet" onClick={() => setAsking({ refund: r, approve: true })}>Approve</Button>
        <Button kind="quiet" onClick={() => setAsking({ refund: r, approve: false })}>Reject</Button>
      </div>
    ) },
  ], []);
  return (
    <>
      <Title>Refunds</Title>
      <Filters><ChoiceFilter name="status" label="Status" options={REFUND} /></Filters>
      <DataTable name="refunds" source={staffApi.refunds} columns={columns} rowKey={(r) => r.id} empty="No refunds" />
      {asking && <Decide {...asking} close={() => setAsking(null)} />}
    </>
  );
}

function Decide({ refund, approve, close }: { refund: RefundRow; approve: boolean; close: () => void }) {
  const queries = useQueryClient();
  const decide = useMutation({
    mutationFn: () => staffApi.refunds.decide(refund.id, approve),
    onSuccess: async () => {
      await Promise.all([queries.invalidateQueries({ queryKey: ['refunds'] }), queries.invalidateQueries({ queryKey: ['payments'] })]);
      close();
    },
  });
  return (
    <Dialog title={`${approve ? 'Send' : 'Reject the refund of'} ${money(refund.amountPaise, refund.currency)}${approve ? ' back to the rider' : ''}?`} onClose={close}>
      <div className="space-y-4">
        <p className="break-words">Reason: {refund.reason}</p>
        <ErrorNotice error={decide.error} />
        <div className="flex gap-2">
          <Button kind={approve ? 'primary' : 'danger'} busy={decide.isPending} onClick={() => decide.mutate()}>{approve ? 'Approve refund' : 'Reject refund'}</Button>
          <Button kind="secondary" onClick={close}>Close</Button>
        </div>
      </div>
    </Dialog>
  );
}
