import { staffApi, type PromoRow, type ServiceType } from '@ride/api';
import { Button, CURRENCY_NAMES, Dialog, Empty, ErrorNotice, Field, formatDay, Load, money, Notice, SERVICE_NAMES, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { Badge } from '../parts';

const PROMOS = ['promos'];

const worth = (p: PromoRow) => [p.percent ? `${p.percent}%` : '', p.flatPaise ? money(p.flatPaise, p.currency) : ''].filter(Boolean).join(' and ');
const rules = (p: PromoRow) => [
  `up to ${money(p.maxDiscountPaise, p.currency)}`,
  p.minFarePaise ? `from ${money(p.minFarePaise, p.currency)}` : '',
  p.firstRideOnly ? 'first ride only' : '',
  p.service ? SERVICE_NAMES[p.service].toLowerCase() : '',
  p.city ?? '',
].filter(Boolean).join(', ');

export function VouchersPage() {
  const queries = useQueryClient();
  const promos = useQuery({ queryKey: PROMOS, queryFn: staffApi.promos.list });
  const [creating, setCreating] = useState(false);
  const toggle = useMutation({ mutationFn: (p: PromoRow) => staffApi.promos.setActive(p.id, !p.active), onSuccess: () => queries.invalidateQueries({ queryKey: PROMOS }) });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Title>Vouchers</Title><Button onClick={() => setCreating(true)}>New voucher</Button></div>
      <p className="text-muted">We pay the discount. Drivers earn the same as without one. Vouchers for invited friends are made automatically and are not listed here.</p>
      <ErrorNotice error={toggle.error} />
      <Load query={promos}>{(all) => all.length === 0 ? <Empty title="No vouchers yet" /> : (
        <div className="overflow-x-auto rounded-xl border border-line bg-card">
          <table className="w-full whitespace-nowrap">
            <thead className="border-b border-line text-left text-sm text-muted"><tr>{['Code', 'Discount', 'Valid', 'Used', 'Cost', 'State', 'Action'].map((h) => <th key={h} scope="col" className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {all.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="px-4 py-2 text-left font-medium">{p.code}<p className="max-w-72 truncate text-sm font-normal text-muted">{p.description}</p></th>
                  <td className="px-4 py-2">{worth(p)}<p className="text-sm text-muted">{rules(p)}</p></td>
                  <td className="px-4 py-2">{formatDay(p.startsAt)} to {formatDay(p.endsAt)}</td>
                  <td className="px-4 py-2 tabular-nums">{p.uses}{p.maxUses !== null && ` of ${p.maxUses}`}</td>
                  <td className="px-4 py-2 tabular-nums">{money(p.discountPaise, p.currency)}</td>
                  <td className="px-4 py-2"><Badge tone={p.active ? 'good' : 'quiet'}>{p.active ? 'Active' : 'Off'}</Badge></td>
                  <td className="px-4 py-2"><Button kind="quiet" aria-label={`Turn ${p.active ? 'off' : 'on'} ${p.code}`} busy={toggle.isPending && toggle.variables.id === p.id} onClick={() => toggle.mutate(p)}>Turn {p.active ? 'off' : 'on'}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}</Load>
      {creating && <Create close={() => setCreating(false)} />}
    </>
  );
}

const whole = (max: number) => z.string().regex(/^\d+$/, 'Enter a whole number').refine((v) => Number(v) <= max, `At most ${max}`);
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/, 'Choose a day');
const schema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, '3 to 20 letters and numbers'),
  description: z.string().trim().min(1, 'Say what riders get').max(255),
  percent: whole(100), flat: whole(10_000), most: whole(10_000).refine((v) => Number(v) >= 1, 'At least 1'), from: whole(100_000),
  currency: z.enum(['INR', 'AED', 'GBP']), city: z.string(), service: z.string(), firstRideOnly: z.boolean(),
  maxUses: z.string().regex(/^\d{0,9}$/, 'Enter a whole number').refine((v) => v === '' || Number(v) >= 1, 'At least 1'), usesPerRider: whole(1000).refine((v) => Number(v) >= 1, 'At least 1'),
  startsOn: day, endsOn: day,
}).refine((v) => Number(v.percent) + Number(v.flat) > 0, { path: ['percent'], message: 'Give a percentage or an amount' })
  .refine((v) => v.endsOn >= v.startsOn, { path: ['endsOn'], message: 'This is before the first day' });

const dayFrom = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
/** The last day counts too. */
const moment = (date: string, plus = 0) => {
  const at = new Date(`${date}T00:00`);
  at.setDate(at.getDate() + plus);
  return at.toISOString();
};

function Create({ close }: { close: () => void }) {
  const queries = useQueryClient();
  const cities = useQuery({ queryKey: ['cities'], queryFn: staffApi.rides.cities, staleTime: Infinity });
  const { form, field, submit, busy, formError } = useZodForm<z.infer<typeof schema>>(schema as z.ZodType<z.infer<typeof schema>, z.infer<typeof schema>>, {
    code: '', description: '', percent: '20', flat: '0', most: '100', from: '0', currency: 'INR', city: '', service: '', firstRideOnly: false, maxUses: '', usesPerRider: '1', startsOn: dayFrom(0), endsOn: dayFrom(30),
  });
  const cityField = field('city');
  const currency = form.watch('currency');
  return (
    <Dialog title="New voucher" onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async (v) => {
        await staffApi.promos.create({
          code: v.code, description: v.description, percent: Number(v.percent), flatPaise: Number(v.flat) * 100, maxDiscountPaise: Number(v.most) * 100, minFarePaise: Number(v.from) * 100,
          currency: v.currency, ...(v.city && { city: v.city }), ...(v.service && { service: v.service as ServiceType }), firstRideOnly: v.firstRideOnly,
          ...(v.maxUses && { maxUses: Number(v.maxUses) }), usesPerRider: Number(v.usesPerRider), startsAt: moment(v.startsOn), endsAt: moment(v.endsOn, 1),
        });
        await queries.invalidateQueries({ queryKey: PROMOS });
        close();
      })}>
        <Field label="Code" autoComplete="off" {...field('code')} />
        <Field label="What riders read" {...field('description')} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Discount in percent" inputMode="numeric" {...field('percent')} />
          <Field label={`And an amount (${currency})`} inputMode="numeric" {...field('flat')} />
          <Field label={`At most (${currency})`} inputMode="numeric" {...field('most')} />
          <Field label={`For rides from (${currency})`} inputMode="numeric" {...field('from')} />
          <Field label="City" {...(cityField as object)} onChange={(e) => {
            void cityField.onChange(e);
            const city = cities.data?.find((c) => c.name === e.target.value);
            if (city) form.setValue('currency', city.currency);
          }}><option value="">Everywhere</option>{cities.data?.map((c) => <option key={c.name}>{c.name}</option>)}</Field>
          <Field label="Currency" hint="The voucher works only for rides in it" {...(field('currency') as object)}>{Object.entries(CURRENCY_NAMES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</Field>
          <Field label="Kind of ride" {...(field('service') as object)}><option value="">All</option>{Object.entries(SERVICE_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</Field>
          <Field label="Uses in total" hint="Empty for no limit" inputMode="numeric" {...field('maxUses')} />
          <Field label="Uses per rider" inputMode="numeric" {...field('usesPerRider')} />
          <Field label="First day" type="date" {...field('startsOn')} />
          <Field label="Last day" type="date" {...field('endsOn')} />
        </div>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" {...form.register('firstRideOnly')} /> Only for the first ride</label>
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2"><Button type="submit" busy={busy}>Create voucher</Button><Button kind="secondary" onClick={close}>Close</Button></div>
      </form>
    </Dialog>
  );
}
