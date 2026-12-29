import { staffApi, type DeadLetter, type FlagView } from '@ride/api';
import { Button, Card, ErrorNotice, formatDateTime, Load, Title } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Badge, ReasonDialog } from '../parts';
import { ChoiceFilter, DataTable, Filters, type Column } from '../table';

export function SystemPage() {
  return <><Title>System</Title><div className="grid items-start gap-4 xl:grid-cols-2"><Services /><Switches /></div><Failed /></>;
}

const STATUS = { UP: ['good', 'Works'], DOWN: ['bad', 'Does not answer'], MISSING: ['bad', 'Not running'] } as const;

function Services() {
  const services = useQuery({ queryKey: ['services'], queryFn: staffApi.system.services, refetchInterval: 10_000 });
  return (
    <Card title="Services">
      <Load query={services}>{(list) => (
        <ul className="divide-y divide-line">
          {list.map((s) => {
            const [tone, text] = STATUS[s.status as keyof typeof STATUS] ?? (['bad', s.status] as const);
            return (
              <li key={s.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{s.name}<span className="block text-sm text-muted">{s.instances.map((i) => `${i.address}, ${i.milliseconds} ms`).join(' · ') || 'No copy is registered'}</span></span>
                <Badge tone={tone}>{text}</Badge>
              </li>
            );
          })}
        </ul>
      )}</Load>
      {services.data && <ErrorNotice error={services.error} />}
    </Card>
  );
}

function Switches() {
  const queries = useQueryClient();
  const flags = useQuery({ queryKey: ['flags'], queryFn: staffApi.system.flags });
  const [asking, setAsking] = useState<FlagView | null>(null);
  return (
    <Card title="Switches">
      <Load query={flags}>{(list) => (
        <ul className="divide-y divide-line">
          {list.map((f) => (
            <li key={f.name} className="flex items-center justify-between gap-4 py-3">
              <span>{f.description}<span className="block text-sm text-muted">{f.changedAt ? `Changed ${formatDateTime(f.changedAt)}, by staff ${f.changedBy}` : 'Never changed'}</span></span>
              <button type="button" role="switch" aria-checked={f.on} aria-label={f.description} onClick={() => setAsking(f)}
                className={`relative h-8 w-14 shrink-0 rounded-full border-2 ${f.on ? 'border-accent bg-accent' : 'border-muted bg-card'}`}>
                <span className={`absolute top-1 size-5 rounded-full transition-[left] ${f.on ? 'left-7 bg-on-accent' : 'left-1 bg-muted'}`} />
              </button>
            </li>
          ))}
        </ul>
      )}</Load>
      {asking && (
        <ReasonDialog title={`Turn this ${asking.on ? 'off' : 'on'}?`} confirm={asking.on ? 'Turn off' : 'Turn on'} danger={asking.on} close={() => setAsking(null)}
          onConfirm={async (note) => { await staffApi.system.setFlag(asking.name, !asking.on, note); await queries.invalidateQueries({ queryKey: ['flags'] }); }}>
          <p>{asking.description}. This reaches every service within about 10 seconds.</p>
        </ReasonDialog>
      )}
    </Card>
  );
}

const DECIDED = { OPEN: 'Open', REPLAYED: 'Sent again', DISMISSED: 'Dismissed' };

/** Messages a service gave up on. */
function Failed() {
  const queries = useQueryClient();
  const decide = useMutation({
    mutationFn: ({ id, what }: { id: number; what: 'replay' | 'dismiss' }) => staffApi.system.decideFailed(id, what),
    onSettled: () => queries.invalidateQueries({ queryKey: ['failed'] }),
  });
  const { mutate, isPending } = decide;
  const columns = useMemo((): Column<DeadLetter>[] => [
    { id: 'failedAt', header: 'Failed', sortable: true, cell: (m) => formatDateTime(m.failedAt) },
    { id: 'topic', header: 'Topic', cell: (m) => <><code>{m.topic}</code>{m.consumer && <span className="block text-sm text-muted">In {m.consumer}</span>}</> },
    { id: 'message', header: 'Problem and message', cell: (m) => (
      <div className="max-w-xl min-w-64 break-words whitespace-normal"><p>{m.error ?? 'Unknown'}</p><details><summary className="text-sm text-muted">Message</summary><code className="text-sm break-all">{m.payload}</code></details></div>
    ) },
    { id: 'status', header: 'State', cell: (m) => <Badge tone={m.status === 'OPEN' ? 'bad' : 'quiet'}>{DECIDED[m.status]}</Badge> },
    { id: 'actions', header: 'Decision', cell: (m) => m.status === 'OPEN' && (
      <div className="flex gap-3">
        <Button kind="quiet" disabled={isPending} onClick={() => mutate({ id: m.id, what: 'replay' })}>Send again</Button>
        <Button kind="quiet" disabled={isPending} onClick={() => mutate({ id: m.id, what: 'dismiss' })}>Dismiss</Button>
      </div>
    ) },
  ], [mutate, isPending]);
  return (
    <section className="space-y-3" aria-labelledby="failed">
      <h2 id="failed" className="text-lg font-semibold">Failed messages</h2>
      <p className="text-muted">Send one again after its cause is fixed. Services that had handled it already ignore the copy.</p>
      <Filters><ChoiceFilter name="status" label="State" options={DECIDED} /></Filters>
      <ErrorNotice error={decide.error} />
      <DataTable name="failed" source={staffApi.system.failed} columns={columns} rowKey={(m) => m.id} empty="No failed messages" defaults={{ sort: '-failedAt' }} />
    </section>
  );
}
