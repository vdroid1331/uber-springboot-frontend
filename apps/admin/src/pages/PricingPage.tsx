import { staffApi, type City, type PriceList, type PricePreview, type Prices, type ServiceType } from '@ride/api';
import { Button, Card, CAR_NAMES, Dialog, ErrorNotice, Field, formatDateTime, Load, money, Notice, SERVICE_NAMES, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';

const PARTS = [
  ['basePaise', 'Base'],
  ['perKmPaise', 'Per km'],
  ['perMinutePaise', 'Per minute'],
  ['minimumPaise', 'Minimum'],
] as const;

export function PricingPage() {
  const prices = useQuery({ queryKey: ['prices'], queryFn: staffApi.prices.list });
  const cities = useQuery({ queryKey: ['cities'], queryFn: staffApi.rides.cities });
  const [service, setService] = useState<ServiceType>('RIDE');
  const [open, setOpen] = useState<PriceList | null>(null);
  return (
    <>
      <Title>Pricing</Title>
      <p className="text-muted">New prices count for rides that are booked from then on. A price a rider was already shown stays.</p>
      <div className="w-48"><Field label="Kind of ride" value={service as never} onChange={(e) => setService(e.target.value as ServiceType)}>{Object.entries(SERVICE_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</Field></div>
      <Load query={prices}>{(list) => (
        <div className="grid gap-4 2xl:grid-cols-2">
          {[...new Set(list.map((p) => p.city))].map((city) => (
            <Card key={city} title={city}>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap">
                  <thead className="text-sm text-muted"><tr><th scope="col" className="py-2 text-left font-medium">Car type</th>
                    {PARTS.map(([key, name]) => <th key={key} scope="col" className="px-3 py-2 text-right font-medium">{name}</th>)}<th scope="col"><span className="sr-only">Change</span></th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {list.filter((p) => p.city === city && p.service === service).map((p) => (
                      <tr key={p.carType}>
                        <th scope="row" className="py-1 text-left font-medium">{CAR_NAMES[p.carType]}</th>
                        {PARTS.map(([key]) => <td key={key} className="px-3 py-1 text-right tabular-nums">{money(p[key], p.currency)}</td>)}
                        <td className="py-1 text-right"><Button kind="quiet" aria-label={`Change ${city} ${CAR_NAMES[p.carType]}`} onClick={() => setOpen(p)}>Change</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {cities.data?.filter((c) => c.name === city).map((c) => <MaxSurge key={c.maxSurgePercent} city={c} />)}
            </Card>
          ))}
        </div>
      )}</Load>
      {open && <PriceDialog list={open} close={() => setOpen(null)} />}
    </>
  );
}

/** How far prices can rise when many riders wait for few cars. */
function MaxSurge({ city }: { city: City }) {
  const queries = useQueryClient();
  const [percent, setPercent] = useState(city.maxSurgePercent);
  const save = useMutation({ mutationFn: () => staffApi.prices.setMaxSurge(city.name, percent), onSuccess: () => queries.invalidateQueries({ queryKey: ['cities'] }) });
  return (
    <form className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Field label={`Highest price in ${city.name} when demand is high`} value={percent as never} onChange={(e) => setPercent(Number(e.target.value))}>
        {[...new Set([100, 125, 150, 175, 200, 250, 300, city.maxSurgePercent])].toSorted((a, b) => a - b).map((p) => <option key={p} value={p}>{p === 100 ? 'Never higher than usual' : `${p / 100} times the usual price`}</option>)}
      </Field>
      <Button type="submit" kind="secondary" busy={save.isPending} disabled={percent === city.maxSurgePercent}>Save</Button>
      <ErrorNotice error={save.error} />
    </form>
  );
}

const amount = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount, like 12.50');
const schema = z.object({
  basePaise: amount, perKmPaise: amount, perMinutePaise: amount, minimumPaise: amount,
  km: z.coerce.string().regex(/^\d+(\.\d+)?$/, 'Enter a number').refine((v) => Number(v) >= 0.1 && Number(v) <= 200, 'Between 0.1 and 200'),
  minutes: z.coerce.string().regex(/^\d+$/, 'Enter whole minutes').refine((v) => Number(v) <= 1440, 'At most 1440'),
  note: z.string().trim().min(1, 'Say why').max(500),
});
type Values = z.infer<typeof schema>;
const toPrices = (v: Values): Prices => Object.fromEntries(PARTS.map(([key]) => [key, Math.round(Number(v[key]) * 100)])) as Prices;

/** New prices can only be published after looking at what they do to a ride. */
function PriceDialog({ list, close }: { list: PriceList; close: () => void }) {
  const queries = useQueryClient();
  const values = Object.fromEntries(PARTS.map(([key]) => [key, String(list[key] / 100)])) as Record<(typeof PARTS)[number][0], string>;
  const { field, submit, busy, formError, form } = useZodForm(schema as z.ZodType<Values, Values>, { ...values, km: '8', minutes: '20', note: '' });
  const [checked, setChecked] = useState<{ prices: string; result: PricePreview } | null>(null);
  const preview = useMutation({
    mutationFn: async () => {
      if (!(await form.trigger(['basePaise', 'perKmPaise', 'perMinutePaise', 'minimumPaise', 'km', 'minutes']))) return;
      const v = form.getValues();
      const prices = toPrices(v);
      setChecked({ prices: JSON.stringify(prices), result: await staffApi.prices.preview(list, prices, Number(v.km) * 1000, Number(v.minutes) * 60) });
    },
  });
  const now = form.watch();
  const seen = checked?.prices === JSON.stringify(toPrices(now));
  return (
    <Dialog title={`${CAR_NAMES[list.carType]} in ${list.city}, ${SERVICE_NAMES[list.service].toLowerCase()}`} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async (v) => {
        await staffApi.prices.publish(list, toPrices(v), v.note);
        await queries.invalidateQueries({ queryKey: ['prices'] });
        close();
      })}>
        <div className="grid grid-cols-2 gap-3">{PARTS.map(([key, name]) => <Field key={key} label={`${name} (${list.currency})`} inputMode="decimal" {...field(key)} />)}</div>
        <fieldset className="rounded-lg border border-line p-3">
          <legend className="px-1 font-medium">Try it on a ride</legend>
          <div className="grid grid-cols-2 gap-3"><Field label="Kilometres" inputMode="decimal" {...field('km')} /><Field label="Minutes" inputMode="numeric" {...field('minutes')} /></div>
          <Button kind="secondary" className="mt-3 w-full" busy={preview.isPending} onClick={() => preview.mutate()}>Compare prices</Button>
          <ErrorNotice error={preview.error} />
          {checked && seen && <p role="status" className="mt-3">Now <strong>{money(checked.result.now.totalPaise, list.currency)}</strong>, then <strong>{money(checked.result.then.totalPaise, list.currency)}</strong></p>}
        </fieldset>
        <Field label="Why do you change it?" hint="Kept in the audit log" {...field('note')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        {!seen && <p className="text-sm text-muted">Compare the prices first, then you can publish them.</p>}
        <div className="flex gap-2">
          <Button type="submit" busy={busy} disabled={!seen}>Publish prices</Button>
          <Button kind="secondary" onClick={close}>Close</Button>
        </div>
      </form>
      <Versions list={list} />
    </Dialog>
  );
}

function Versions({ list }: { list: PriceList }) {
  const [open, setOpen] = useState(false);
  const history = useQuery({ queryKey: ['prices', list.city, list.service, list.carType], queryFn: () => staffApi.prices.history(list.city, list.service, list.carType), enabled: open });
  return (
    <details className="mt-4 border-t border-line pt-3" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Earlier versions</summary>
      {open && <Load query={history}>{(versions) => (
        <ul className="mt-2 space-y-3">
          {versions.map((v) => (
            <li key={v.version} className="text-sm">
              <p className="font-medium">Version {v.version}, {formatDateTime(v.createdAt)}{v.changedBy && `, by staff ${v.changedBy}`}</p>
              <p className="tabular-nums">{PARTS.map(([key, name]) => `${name} ${money(v[key], list.currency)}`).join(' · ')}</p>
              {v.note && <p className="text-muted">{v.note}</p>}
            </li>
          ))}
        </ul>
      )}</Load>}
    </details>
  );
}
