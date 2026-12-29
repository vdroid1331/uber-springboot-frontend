import { ApiError, staffApi, type Ticket, type TicketDetails } from '@ride/api';
import { useAccount } from '@ride/auth';
import { Messages } from '@ride/support';
import { Button, Card, Empty, ErrorNotice, formatDateTime, Line, Load, Notice, Title } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Badge, DriverLink, Go, ReasonDialog, RideLink, RiderLink } from '../parts';
import { useMay } from '../screens';
import { ChoiceFilter, DataTable, Filters, SearchFilter, type Column } from '../table';

const CATEGORY: Record<Ticket['category'], string> = {
  FARE: 'Fare', PAYMENT: 'Payment', DRIVER: 'About a driver', RIDER: 'About a rider', LOST_ITEM: 'Lost item', ACCOUNT: 'Account', APP: 'App', SAFETY: 'Safety', OTHER: 'Other',
};
const STATUS: Record<Ticket['status'], string> = { OPEN: 'Waiting', TAKEN: 'In progress', RESOLVED: 'Resolved' };
const TicketBadge = ({ status }: { status: Ticket['status'] }) => <Badge tone={status === 'RESOLVED' ? 'good' : status === 'OPEN' ? 'bad' : 'open'}>{STATUS[status]}</Badge>;
const Person = ({ ticket }: { ticket: Ticket }) => (ticket.app === 'DRIVER' ? <DriverLink id={ticket.userId} /> : <RiderLink id={ticket.userId} />);

const COLUMNS: Column<Ticket>[] = [
  { id: 'ticket', header: 'Ticket', cell: (t) => <Go to={`/support/${t.id}`}>Ticket {t.id}</Go> },
  { id: 'urgent', header: 'Urgent', sortable: true, cell: (t) => (t.urgent ? <Badge tone="bad">Urgent</Badge> : '–') },
  { id: 'status', header: 'Status', cell: (t) => <TicketBadge status={t.status} /> },
  { id: 'category', header: 'About', cell: (t) => CATEGORY[t.category] },
  { id: 'summary', header: 'Summary', cell: (t) => <span className="block max-w-96 min-w-52 break-words whitespace-normal">{t.summary}</span> },
  { id: 'person', header: 'From', cell: (t) => <Person ticket={t} /> },
  { id: 'staff', header: 'Handled by', cell: (t) => (t.staffId ? `Staff ${t.staffId}` : '–') },
  { id: 'createdAt', header: 'Opened', sortable: true, cell: (t) => formatDateTime(t.createdAt) },
];

export function SupportPage() {
  return (
    <>
      <Title>Support</Title>
      <Filters>
        <SearchFilter hint="Words, or a ticket, ride or person's number" />
        <ChoiceFilter name="status" label="Status" options={STATUS} />
        <ChoiceFilter name="category" label="About" options={CATEGORY} />
      </Filters>
      <DataTable name="tickets" source={staffApi.support.tickets} columns={COLUMNS} rowKey={(t) => t.id} empty="No tickets match" defaults={{ sort: '-urgent' }} refetchInterval={10_000} />
    </>
  );
}

export function TicketPage() {
  const id = Number(useParams().id);
  const details = useQuery({ queryKey: ['tickets', id], queryFn: () => staffApi.support.ticket(id), enabled: Number.isSafeInteger(id), refetchInterval: 3000 });
  if (!Number.isSafeInteger(id) || (details.error instanceof ApiError && details.error.status === 404)) return <Empty title="This ticket was not found"><Go to="/support">All tickets</Go></Empty>;
  return <><Title>Ticket {id}</Title><Load query={details}>{(d) => <Details key={id} details={d} />}</Load></>;
}

function Details({ details }: { details: TicketDetails }) {
  const { ticket, messages, otherTickets } = details;
  const me = useAccount().id;
  const may = useMay();
  const mine = ticket.status === 'TAKEN' && ticket.staffId === me;
  const [text, setText] = useState('');
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[2fr_1fr]">
      <Card title="Chat">
        <div className="space-y-4">
          <Messages messages={messages} mine="STAFF" name={(m) => (m.sender === 'STAFF' ? (m.staffId === me ? 'You' : `Staff ${m.staffId}`) : m.sender === 'ASSISTANT' ? 'Assistant (AI)' : ticket.app === 'DRIVER' ? 'Driver' : 'Rider')} />
          {mine && <Reply id={ticket.id} text={text} setText={setText} />}
        </div>
      </Card>
      <div className="space-y-4">
        <Card title={<span className="flex flex-wrap items-center gap-2"><TicketBadge status={ticket.status} />{ticket.urgent && <Badge tone="bad">Urgent</Badge>}</span>}>
          <p className="mb-3 break-words">{ticket.summary}</p>
          <dl>
            <Line label="About">{CATEGORY[ticket.category]}</Line>
            <Line label="From"><Person ticket={ticket} /></Line>
            {ticket.bookingId && <Line label="Ride">{may('ride:view') ? <RideLink id={ticket.bookingId} /> : ticket.bookingId}</Line>}
            <Line label="Opened">{formatDateTime(ticket.createdAt)}</Line>
            <Line label="Handled by">{ticket.staffId ? (ticket.staffId === me ? 'You' : `Staff ${ticket.staffId}`) : 'Nobody yet'}</Line>
          </dl>
          <Actions details={details} mine={mine} />
          {otherTickets.length > 0 && <p className="mt-4">Also open in this chat: {otherTickets.map((t) => <span key={t.id} className="mr-3"><Go to={`/support/${t.id}`}>Ticket {t.id}</Go></span>)}</p>}
        </Card>
        {details.suggestions && ticket.status !== 'RESOLVED' && <Suggestion id={ticket.id} use={mine ? setText : null} />}
      </div>
    </div>
  );
}

const useReload = () => {
  const queries = useQueryClient();
  return () => queries.invalidateQueries({ queryKey: ['tickets'] });
};

function Reply({ id, text, setText }: { id: number; text: string; setText: (text: string) => void }) {
  const reload = useReload();
  const send = useMutation({ mutationFn: () => staffApi.support.reply(id, text.trim()), onSuccess: async () => { setText(''); await reload(); } });
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <label className="block">
        <span className="mb-1 block font-medium">Your answer</span>
        <textarea rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-line bg-card p-3" />
      </label>
      <ErrorNotice error={send.error} />
      <Button type="submit" busy={send.isPending} disabled={!text.trim()}>Send</Button>
    </form>
  );
}

function Actions({ details: { ticket, chatWith }, mine }: { details: TicketDetails; mine: boolean }) {
  const reload = useReload();
  const me = useAccount().id;
  const [resolving, setResolving] = useState(false);
  const other = [chatWith, ticket.staffId].find((id) => id !== null && id !== me) ?? null;
  const take = useMutation({ mutationFn: () => staffApi.support.take(ticket.id, other !== null), onSettled: reload });
  if (ticket.status === 'RESOLVED') return null;
  return (
    <div className="mt-4 space-y-3">
      {other !== null && <Notice kind="warn">Staff {other} is in this chat. Only take it over if they cannot go on.</Notice>}
      {mine ? <Button kind="secondary" onClick={() => setResolving(true)}>Resolve</Button> : <Button busy={take.isPending} onClick={() => take.mutate()}>{other === null ? 'Take this ticket' : 'Take over'}</Button>}
      <ErrorNotice error={take.error} />
      {resolving && (
        <ReasonDialog title="Resolve this ticket?" label="What was done?" confirm="Resolve" close={() => setResolving(false)} onConfirm={async (note) => { await staffApi.support.resolve(ticket.id, note); await reload(); }}>
          <p>The person is told that the request is closed. They can write again at any time.</p>
        </ReasonDialog>
      )}
    </div>
  );
}

/** Nothing is sent from here. The draft goes into the answer box, where it is changed first. */
function Suggestion({ id, use }: { id: number; use: ((text: string) => void) | null }) {
  const ask = useMutation({ mutationFn: () => staffApi.support.suggestion(id) });
  return (
    <Card title="Suggestion by AI">
      <div className="space-y-3">
        {ask.data ? (
          <>
            <p className="break-words"><strong className="font-medium">Summary:</strong> {ask.data.summary}</p>
            <p className="rounded-lg bg-accent-soft p-3 break-words whitespace-pre-wrap">{ask.data.reply}</p>
            {!use && <p className="text-sm text-muted">Take the ticket to answer.</p>}
          </>
        ) : <p className="text-sm text-muted">Reads the chat, without phone numbers and email addresses, and writes a summary and a draft. Check both.</p>}
        <div className="flex flex-wrap items-center gap-3">
          {ask.data && use && <Button kind="secondary" onClick={() => use(ask.data.reply)}>Use as a draft</Button>}
          <Button kind="quiet" busy={ask.isPending} onClick={() => ask.mutate()}>{ask.data ? 'Ask again' : 'Summarise and draft an answer'}</Button>
        </div>
        <ErrorNotice error={ask.error} />
      </div>
    </Card>
  );
}
