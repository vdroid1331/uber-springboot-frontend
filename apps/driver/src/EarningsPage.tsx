import { api, type CurrencyCode, type Earnings, type EarningsDay } from '@ride/api';
import { t } from '@ride/i18n';
import { Button, Card, CURRENCY_NAMES, CURRENCY_ZONES, Empty, formatDay, Line, Load, money, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

const PERIODS = { 7: t('Last 7 days'), 30: t('Last 30 days') };
/** The backend counts days where the currency is used. */
const today = (currency: CurrencyCode) => new Intl.DateTimeFormat('en-CA', { timeZone: CURRENCY_ZONES[currency] }).format(new Date());
const total = (days: EarningsDay[], key: 'earnedPaise' | 'commissionPaise' | 'cashCollectedPaise' | 'payments') => days.reduce((sum, day) => sum + day[key], 0);

export function EarningsPage() {
  const [period, setPeriod] = useState<keyof typeof PERIODS>(7);
  const days = useQuery({ queryKey: ['earnings', period], queryFn: () => api.payments.earningsPerDay(period) });
  const balances = useQuery({ queryKey: ['earnings', 'balance'], queryFn: api.payments.earnings });
  return (
    <>
      <Title>{t('Earnings')}</Title>
      <fieldset className="flex gap-2">
        <legend className="sr-only">{t('Period')}</legend>
        {([7, 30] as const).map((p) => <Button key={p} kind={p === period ? 'primary' : 'secondary'} aria-pressed={p === period} onClick={() => setPeriod(p)}>{PERIODS[p]}</Button>)}
      </fieldset>
      <Load query={balances}>{(all) => (
        <Load query={days}>{(list) => all.map((balance) => (
          <section key={balance.currency} aria-label={CURRENCY_NAMES[balance.currency]} className="space-y-4">
            {all.length > 1 && <h2 className="pt-2 text-xl font-semibold">{CURRENCY_NAMES[balance.currency]}</h2>}
            <InOneCurrency balance={balance} days={list.filter((d) => d.currency === balance.currency)} title={PERIODS[period]} />
          </section>
        ))}</Load>
      )}</Load>
    </>
  );
}

/** Amounts in different currencies are never added up. */
function InOneCurrency({ balance, days, title }: { balance: Earnings; days: EarningsDay[]; title: string }) {
  const { currency } = balance;
  const show = (amount: number) => money(amount, currency);
  return (
    <>
      <Card title={title}>
        <dl>
          <Line label={t('Today')}>{show(days.find((d) => d.day === today(currency))?.earnedPaise ?? 0)}</Line>
          <Line label={t('Fares')}>{show(total(days, 'earnedPaise') + total(days, 'commissionPaise'))}</Line>
          <Line label={t('Commission')}>{show(-total(days, 'commissionPaise'))}</Line>
          <Line strong label={t('You earned')}>{show(total(days, 'earnedPaise'))}</Line>
        </dl>
      </Card>
      <Card title={t('Per day')}>
        {days.length === 0 ? <Empty title={t('No paid rides in this time')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-end tabular-nums">
              <thead className="text-muted"><tr><th scope="col" className="py-2 text-start font-normal">{t('Day')}</th><th scope="col" className="text-end font-normal">{t('Rides')}</th><th scope="col" className="text-end font-normal">{t('In cash')}</th><th scope="col" className="text-end font-normal">{t('Earned')}</th></tr></thead>
              <tbody>{days.map((d) => (
                <tr key={d.day} className="border-t border-line"><th scope="row" className="py-2 text-start font-normal">{formatDay(d.day)}</th><td>{d.payments}</td><td>{show(d.cashCollectedPaise)}</td><td className="font-medium">{show(d.earnedPaise)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title={t('Balance')}>
        <dl>
          <Line label={t('Earned in total')}>{show(balance.earnedPaise)}</Line>
          <Line label={t('Already received in cash')}>{show(balance.cashCollectedPaise)}</Line>
          <Line strong label={balance.payablePaise < 0 ? t('You owe us') : t('We owe you')}>{show(Math.abs(balance.payablePaise))}</Line>
        </dl>
      </Card>
    </>
  );
}
