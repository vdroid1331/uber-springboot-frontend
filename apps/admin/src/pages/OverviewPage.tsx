import { staffApi, type CurrencyCode, type Overview, type ReportDay, type Revenue, type RevenueDay } from '@ride/api';
import { Card, duration, formatDay, Load, money, Title } from '@ride/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Go } from '../parts';

const RANGES = [7, 30, 90];
type Series<Day> = { key: keyof Day; name: string; color: string };
const RIDES: Series<ReportDay>[] = [
  { key: 'completed', name: 'Completed', color: 'var(--color-chart-1)' },
  { key: 'cancelled', name: 'Cancelled', color: 'var(--color-chart-2)' },
  { key: 'noDriverFound', name: 'No driver found', color: 'var(--color-chart-3)' },
];
const REVENUE: Series<RevenueDay>[] = [{ key: 'revenuePaise', name: 'Revenue', color: 'var(--color-chart-1)' }];

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const compactMoney = (currency: CurrencyCode) => new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 });
const count = new Intl.NumberFormat('en-IN');
const percent = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 0 });

export default function OverviewPage() {
  const [days, setDays] = useState(7);
  const overview = useQuery({ queryKey: ['overview', days], queryFn: () => staffApi.overview(days), refetchInterval: 15_000, placeholderData: keepPreviousData });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Title>Overview</Title>
        <fieldset className="flex rounded-lg border border-line bg-card p-1">
          <legend className="sr-only">Period</legend>
          {RANGES.map((range) => (
            <label key={range} className={`flex min-h-9 items-center rounded-md px-3 has-focus-visible:outline-3 has-focus-visible:outline-accent ${range === days ? 'bg-accent-soft font-semibold' : 'text-muted'}`}>
              <input type="radio" name="range" className="sr-only" checked={range === days} onChange={() => setDays(range)} />{range} days
            </label>
          ))}
        </fieldset>
      </div>
      <Load query={overview}>{(data) => <div className={`space-y-4 ${overview.isPlaceholderData ? 'opacity-60' : ''}`}><Numbers data={data} days={days} /><Charts days={data.days} revenue={data.revenue} /></div>}</Load>
    </>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string | ReactElement }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold">{value}</dd>
      {note && <dd className="mt-1 text-sm text-muted">{note}</dd>}
    </div>
  );
}

/** Amounts in different currencies are never added up. The currency is only named if there are several. */
const named = (name: string, { currency }: Revenue, all: Revenue[]) => (all.length > 1 ? `${name} (${currency})` : name);

function Numbers({ data, days }: { data: Overview; days: number }) {
  const sum = (key: 'requested' | 'noDriverFound') => data.days.reduce((total, day) => total + day[key], 0);
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Tile label="Rides now" value={count.format(data.openRides)} note={<Go to="/live">Live map</Go>} />
      <Tile label="Drivers online" value={data.driversOnline === null ? 'Unknown' : count.format(data.driversOnline)} note={data.driversOnline === null ? 'The location service does not answer' : 'Now'} />
      <Tile label="Completion rate" value={data.completionRate === null ? 'No rides' : percent.format(data.completionRate)} note={`${count.format(sum('requested'))} requests in ${days} days`} />
      <Tile label="No driver found" value={count.format(sum('noDriverFound'))} note={`In ${days} days`} />
      {data.revenue.map((r) => {
        const of = (key: 'revenuePaise' | 'refundedPaise') => r.days.reduce((total, day) => total + day[key], 0);
        return <Tile key={r.currency} label={named('Revenue', r, data.revenue)} value={money(of('revenuePaise'), r.currency)} note={of('refundedPaise') ? `After ${money(of('refundedPaise'), r.currency)} of refunds` : `In ${days} days`} />;
      })}
      <Tile label="New accounts" value={count.format(data.newRiders + data.newDrivers)} note={`${count.format(data.newRiders)} riders, ${count.format(data.newDrivers)} drivers`} />
    </dl>
  );
}

function Charts({ days, revenue }: { days: ReportDay[]; revenue: Revenue[] }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <DayChart title="Rides by the day they were requested" days={days} series={RIDES} format={count.format} axis={count.format}
        more={[['Time to find a driver', (day) => (day.secondsToMatch === null ? '–' : day.secondsToMatch < 60 ? `${day.secondsToMatch} s` : duration(day.secondsToMatch))]]} />
      {revenue.map((r) => (
        <DayChart key={r.currency} title={named('Revenue by the day it was paid', r, revenue)} days={r.days} series={REVENUE} format={(amount) => money(amount, r.currency)} axis={(amount) => compactMoney(r.currency).format(amount / 100)}
          more={[['Refunded', (day) => money(day.refundedPaise, r.currency)]]} />
      ))}
    </div>
  );
}

type ChartProps<Day> = {
  title: string;
  days: Day[];
  series: Series<Day>[];
  format: (value: number) => string;
  axis: (value: number) => string;
  /** Columns that only the table has. */
  more: [string, (day: Day) => string][];
};

function DayChart<Day extends { day: string }>({ title, days, series, format, axis, more }: ChartProps<Day>) {
  const single = series.length === 1;
  return (
    <Card title={title}>
      {!single && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {series.map((s) => <li key={s.name} className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ background: s.color }} />{s.name}</li>)}
        </ul>
      )}
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="day" tickFormatter={(day: string) => shortDay.format(new Date(day))} tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tick={{ fill: 'var(--color-muted)', fontSize: 12 }} minTickGap={16} />
            <YAxis width={56} allowDecimals={false} tickFormatter={axis} tickLine={false} axisLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 12 }} />
            <Tooltip cursor={{ fill: 'var(--color-line)', opacity: 0.4 }} isAnimationActive={false}
              content={({ active, payload }) => {
                const day = active ? (payload[0]?.payload as Day | undefined) : undefined;
                return day && (
                  <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lg">
                    <p className="mb-1 text-muted">{formatDay(day.day)}</p>
                    {series.map((s) => (
                      <p key={s.name} className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-3" style={{ background: s.color }} /><strong>{format(day[s.key] as number)}</strong> <span className="text-muted">{s.name}</span></p>
                    ))}
                  </div>
                );
              }} />
            {series.map((s) => (
              <Bar key={s.name} dataKey={s.key as string} name={s.name} stackId="day" fill={s.color} maxBarSize={24} radius={single ? [4, 4, 0, 0] : 0}
                stroke="var(--color-card)" strokeWidth={single ? 0 : 2} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2">
        <summary className="text-accent">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th scope="col" className="py-1 font-medium">Day</th>
              {[...series.map((s) => s.name), ...more.map(([name]) => name)].map((name) => <th key={name} scope="col" className="py-1 pl-4 text-right font-medium">{name}</th>)}</tr></thead>
            <tbody className="tabular-nums">
              {days.toReversed().map((day) => (
                <tr key={day.day} className="border-t border-line"><th scope="row" className="py-1 text-left font-normal">{formatDay(day.day)}</th>
                  {series.map((s) => <td key={s.name} className="py-1 pl-4 text-right">{format(day[s.key] as number)}</td>)}
                  {more.map(([name, text]) => <td key={name} className="py-1 pl-4 text-right">{text(day)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
