import { api, type EarningsDay } from '@ride/api';
import { Button, Card, Empty, formatDay, Line, Load, money, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

const PERIODS = { 7: 'Last 7 days', 30: 'Last 30 days' };
/** The backend counts days in India. */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const total = (days: EarningsDay[], key: 'earnedPaise' | 'commissionPaise' | 'cashCollectedPaise' | 'payments') => days.reduce((sum, day) => sum + day[key], 0);

export function EarningsPage() {
  const [period, setPeriod] = useState<keyof typeof PERIODS>(7);
  const days = useQuery({ queryKey: ['earnings', period], queryFn: () => api.payments.earningsPerDay(period) });
  const balance = useQuery({ queryKey: ['earnings', 'balance'], queryFn: api.payments.earnings });
  return (
    <>
      <Title>Earnings</Title>
      <fieldset className="flex gap-2">
        <legend className="sr-only">Period</legend>
        {([7, 30] as const).map((p) => <Button key={p} kind={p === period ? 'primary' : 'secondary'} aria-pressed={p === period} onClick={() => setPeriod(p)}>{PERIODS[p]}</Button>)}
      </fieldset>
      <Load query={days}>{(list) => (
        <>
          <Card title={PERIODS[period]}>
            <dl>
              <Line label="Today">{money(list.find((d) => d.day === today())?.earnedPaise ?? 0)}</Line>
              <Line label="Fares">{money(total(list, 'earnedPaise') + total(list, 'commissionPaise'))}</Line>
              <Line label="Commission">{money(-total(list, 'commissionPaise'))}</Line>
              <Line strong label="You earned">{money(total(list, 'earnedPaise'))}</Line>
            </dl>
          </Card>
          <Card title="Per day">
            {list.length === 0 ? <Empty title="No paid rides in this time" /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-right tabular-nums">
                  <thead className="text-muted"><tr><th scope="col" className="py-2 text-left font-normal">Day</th><th scope="col" className="font-normal">Rides</th><th scope="col" className="font-normal">In cash</th><th scope="col" className="font-normal">Earned</th></tr></thead>
                  <tbody>{list.map((d) => (
                    <tr key={d.day} className="border-t border-line"><th scope="row" className="py-2 text-left font-normal">{formatDay(d.day)}</th><td>{d.payments}</td><td>{money(d.cashCollectedPaise)}</td><td className="font-medium">{money(d.earnedPaise)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}</Load>
      <Card title="Balance">
        <Load query={balance}>{(b) => (
          <dl>
            <Line label="Earned in total">{money(b.earnedPaise)}</Line>
            <Line label="Already received in cash">{money(b.cashCollectedPaise)}</Line>
            <Line strong label={b.payablePaise < 0 ? 'You owe us' : 'We owe you'}>{money(Math.abs(b.payablePaise))}</Line>
          </dl>
        )}</Load>
      </Card>
    </>
  );
}
