import { staffApi, type AuditEntry } from '@ride/api';
import { formatDateTime, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Go } from '../parts';
import { ChoiceFilter, DataTable, DayFilter, Filters, SearchFilter, type Column } from '../table';

const PAGES: Record<string, string> = { ride: '/rides', rider: '/riders', driver: '/drivers' };

function Target({ name }: { name: string }) {
  const [kind = '', id = ''] = name.split(':');
  return PAGES[kind] && /^\d+$/.test(id) ? <Go to={`${PAGES[kind]}/${id}`}>{kind} {id}</Go> : name.replace(':', ' ');
}

const text = (value: unknown) => (value === null || value === undefined ? 'nothing' : Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value));

export function AuditPage() {
  const staff = useQuery({ queryKey: ['staff'], queryFn: staffApi.staff.list, staleTime: 60_000 });
  const columns = useMemo((): Column<AuditEntry>[] => {
    const names = new Map(staff.data?.map((s) => [s.id, s.email]));
    return [
      { id: 'createdAt', header: 'When', sortable: true, cell: (e) => formatDateTime(e.createdAt) },
      { id: 'actor', header: 'Who', cell: (e) => names.get(e.actorId) ?? `Staff ${e.actorId}` },
      { id: 'action', header: 'What', cell: (e) => <code>{e.action}</code> },
      { id: 'target', header: 'About', cell: (e) => <Target name={e.target} /> },
      { id: 'changes', header: 'Changes and reason', cell: (e) => (
        <div className="max-w-lg min-w-56 break-words whitespace-normal">
          {Object.entries(e.changes).map(([name, c]) => <p key={name}><span className="text-muted">{name}:</span> {text(c.before)} → {text(c.after)}</p>)}
          {e.note && <p>“{e.note}”</p>}
        </div>
      ) },
    ];
  }, [staff.data]);
  return (
    <>
      <Title>Audit log</Title>
      <p className="text-muted">Everything staff did. Nobody can change or delete an entry, not even here.</p>
      <Filters>
        <SearchFilter hint="Action, target or reason" />
        <ChoiceFilter name="actorId" label="Who" options={Object.fromEntries((staff.data ?? []).map((s) => [s.id, s.email]))} all="Everyone" />
        <DayFilter name="from" label="From" />
        <DayFilter name="to" label="To" />
      </Filters>
      <DataTable name="audit" source={staffApi.audit} columns={columns} rowKey={(e) => e.id} empty="Nothing matches" refetchInterval={10_000} />
    </>
  );
}
