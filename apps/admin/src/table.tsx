import type { Page } from '@ride/api';
import { Button, Empty, ErrorNotice, Field, Loading } from '@ride/ui';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { createColumnHelper, flexRender, rowSortingFeature, tableFeatures, useTable, type SortingState } from '@tanstack/react-table';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

/** @property id for a sortable column, the name the server sorts by */
export type Column<T> = { id: string; header: string; cell: (row: T) => ReactNode; sortable?: boolean; number?: boolean };

const SIZE = 25;
const features = tableFeatures({ rowSortingFeature });

/** Filters, sorting and the page are in the address bar, so a list can be shared and is still there after going back. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  return {
    params,
    get: (name: string) => params.get(name) ?? '',
    set: (name: string, value: string) => setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name !== 'page') next.delete('page');
      return next;
    }, { replace: name !== 'page' }),
  };
}

const startOfDay = (day: string, plus = 0) => {
  const date = new Date(`${day}T00:00`);
  date.setDate(date.getDate() + plus);
  return date.toISOString();
};

/** People choose days, and the last day counts too. The server compares moments. */
export function toQuery(params: URLSearchParams, defaults: Record<string, string>) {
  const query = new URLSearchParams({ ...defaults, ...Object.fromEntries(params), size: String(SIZE) });
  const from = query.get('from');
  const to = query.get('to');
  if (from) query.set('from', startOfDay(from));
  if (to) query.set('to', startOfDay(to, 1));
  return query.toString();
}

type Props<T> = {
  name: string;
  source: { page: (query: string) => Promise<Page<T>>; download?: (query: string) => Promise<void> };
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  empty: string;
  /** Used until the person chooses something else. */
  defaults?: Record<string, string>;
  refetchInterval?: number;
};

/** Search, sorting and pages happen on the server. */
export function DataTable<T>({ name, source, columns, rowKey, empty, defaults = { sort: '-createdAt' }, refetchInterval }: Props<T>) {
  const { params, set } = useFilters();
  const query = toQuery(params, defaults);
  const list = useQuery({ queryKey: [name, 'list', query], queryFn: () => source.page(query), placeholderData: keepPreviousData, refetchInterval });
  const save = useMutation({ mutationFn: () => source.download!(query) });

  const sort = params.get('sort') ?? defaults.sort ?? '';
  const sorting = useMemo<SortingState>(() => (sort ? [{ id: sort.replace('-', ''), desc: sort.startsWith('-') }] : []), [sort]);
  const definitions = useMemo(() => {
    const helper = createColumnHelper<typeof features, { row: T }>();
    return columns.map((c) => helper.accessor((item): unknown => item.row, { id: c.id, header: c.header, enableSorting: !!c.sortable, cell: (info) => c.cell(info.row.original.row) }));
  }, [columns]);
  const items = list.data?.items;
  const data = useMemo(() => (items ?? []).map((row) => ({ row })), [items]);
  const table = useTable({
    features, columns: definitions, data,
    getRowId: (item) => String(rowKey(item.row)),
    manualSorting: true,
    enableSortingRemoval: false,
    sortDescFirst: false,
    state: { sorting },
    onSortingChange: (change) => {
      const next = (typeof change === 'function' ? change(sorting) : change)[0];
      set('sort', next ? `${next.desc ? '-' : ''}${next.id}` : '');
    },
  });
  const right = (id: string) => (columns.find((c) => c.id === id)?.number ? 'text-right tabular-nums' : 'text-left');
  if (!list.data) return list.error ? <ErrorNotice error={list.error} retry={() => void list.refetch()} /> : <Loading />;
  return (
    <div className="space-y-3">
      <ErrorNotice error={list.error ?? save.error} />
      <div className={`overflow-x-auto rounded-xl border border-line bg-card ${list.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={list.isFetching}>
        <table className="w-full whitespace-nowrap">
          <thead className="border-b border-line text-sm text-muted">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const name = String(header.column.columnDef.header);
                  return (
                    <th key={header.id} scope="col" aria-sort={sorted ? (sorted === 'desc' ? 'descending' : 'ascending') : undefined} className={`px-4 py-2 font-medium ${right(header.column.id)}`}>
                      {header.column.getCanSort() ? (
                        <button type="button" className="min-h-8 font-medium" onClick={header.column.getToggleSortingHandler()}>
                          {name} <span aria-hidden>{sorted ? (sorted === 'desc' ? '↓' : '↑') : '↕'}</span>
                        </button>
                      ) : name}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-line">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>{row.getAllCells().map((cell) => <td key={cell.id} className={`px-4 py-2.5 ${right(cell.column.id)}`}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && <Empty title={empty} />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button kind="secondary" disabled={list.data.page === 0} onClick={() => set('page', list.data.page > 1 ? String(list.data.page - 1) : '')}>Previous</Button>
        <Button kind="secondary" disabled={!list.data.more} onClick={() => set('page', String(list.data.page + 1))}>Next</Button>
        <span className="text-muted">Page {list.data.page + 1}</span>
        {source.download && <Button kind="quiet" className="ml-auto" busy={save.isPending} onClick={() => save.mutate()}>Download as CSV</Button>}
      </div>
    </div>
  );
}

export const Filters = ({ children }: { children: ReactNode }) => <div role="search" className="flex flex-wrap items-end gap-3">{children}</div>;

export function SearchFilter({ hint }: { hint: string }) {
  const { get, set } = useFilters();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="w-full sm:w-80">
      <Field label="Search" type="search" placeholder={hint} defaultValue={get('q')} onChange={(e) => {
        const text = e.target.value.trim();
        clearTimeout(timer.current);
        timer.current = setTimeout(() => set('q', text), 300);
      }} />
    </div>
  );
}

/** @param options the values the server knows, with the words for them */
export function ChoiceFilter({ name, label, options, all = 'All' }: { name: string; label: string; options: Record<string, string>; all?: string }) {
  const { get, set } = useFilters();
  return (
    <div>
      <Field label={label} value={get(name) as never} onChange={(e) => set(name, e.target.value)}>
        <option value="">{all}</option>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </Field>
    </div>
  );
}

export function DayFilter({ name, label }: { name: string; label: string }) {
  const { get, set } = useFilters();
  return <div><Field label={label} type="date" value={get(name)} onChange={(e) => set(name, e.target.value)} /></div>;
}
