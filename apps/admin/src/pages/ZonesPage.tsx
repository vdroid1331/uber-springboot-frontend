import { staffApi, type GeoPoint, type Zone, type ZoneType } from '@ride/api';
import { DEFAULT_CENTER, FleetMap, type Area, type Dot } from '@ride/map';
import { Button, Card, Dialog, ErrorNotice, Field, Load, money, Notice, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useMemo, useState } from 'react';
import { z } from 'zod';
import { Badge } from '../parts';

const ZONES = ['zones'];
const TYPES: Record<ZoneType, { name: string; about: string; color: 1 | 2 | 3 }> = {
  SERVICE_AREA: { name: 'Service area', about: 'If a city has one, pickups there are only possible inside it.', color: 1 },
  NO_PICKUP: { name: 'No pickup', about: 'Nobody can be picked up here.', color: 2 },
  AIRPORT: { name: 'Airport', about: 'Drivers wait in a queue. The pickup fee is added to the price.', color: 3 },
};

export function ZonesPage() {
  const zones = useQuery({ queryKey: ZONES, queryFn: staffApi.zones.list });
  const [editing, setEditing] = useState<Zone | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Zone | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><Title>Zones</Title>{!editing && <Button onClick={() => setEditing('new')}>New zone</Button>}</div>
      <Load query={zones}>{(all) => editing ? <Editor key={editing === 'new' ? 'new' : editing.id} zone={editing === 'new' ? null : editing} others={all.filter((z) => z !== editing)} close={() => setEditing(null)} /> : (
        <>
          <ZoneMap zones={all} />
          <div className="overflow-x-auto rounded-xl border border-line bg-card">
            <table className="w-full whitespace-nowrap">
              <thead className="border-b border-line text-left text-sm text-muted"><tr>{['Name', 'Kind', 'Pickup fee', 'State', 'Action'].map((h) => <th key={h} scope="col" className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {all.map((z) => (
                  <tr key={z.id}>
                    <th scope="row" className="px-4 py-2 text-left font-medium">{z.name}</th>
                    <td className="px-4 py-2">{TYPES[z.type].name}</td>
                    <td className="px-4 py-2 tabular-nums">{z.pickupFeePaise ? money(z.pickupFeePaise, z.currency) : '–'}</td>
                    <td className="px-4 py-2"><Badge tone={z.active ? 'good' : 'quiet'}>{z.active ? 'Active' : 'Off'}</Badge></td>
                    <td className="px-4 py-2"><div className="flex gap-3"><Button kind="quiet" aria-label={`Edit ${z.name}`} onClick={() => setEditing(z)}>Edit</Button><Button kind="quiet" aria-label={`Delete ${z.name}`} onClick={() => setDeleting(z)}>Delete</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}</Load>
      {deleting && <Delete zone={deleting} close={() => setDeleting(null)} />}
    </>
  );
}

const areaOf = (id: string, type: ZoneType, points: GeoPoint[], active = true): Area => ({ id, points, color: TYPES[type].color, strength: active ? 0.25 : 0.05 });
const middle = (points: GeoPoint[]): GeoPoint => ({
  latitude: (Math.min(...points.map((p) => p.latitude)) + Math.max(...points.map((p) => p.latitude))) / 2,
  longitude: (Math.min(...points.map((p) => p.longitude)) + Math.max(...points.map((p) => p.longitude))) / 2,
});
const nothing = () => {};

function ZoneMap({ zones }: { zones: Zone[] }) {
  const areas = useMemo(() => zones.map((z) => areaOf(String(z.id), z.type, z.area, z.active)), [zones]);
  return (
    <div className="space-y-2">
      <FleetMap dots={[]} areas={areas} selected={null} onSelect={nothing} center={zones[0] ? middle(zones[0].area) : DEFAULT_CENTER} zoom={10} />
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {Object.values(TYPES).map((t) => <li key={t.name} className="flex items-center gap-1.5"><span aria-hidden className="size-3" style={{ background: `var(--color-chart-${t.color})` }} />{t.name}</li>)}
      </ul>
    </div>
  );
}

const text = (points: GeoPoint[]) => points.map((p) => `${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`).join('\n');
/** Ignores lines that are not finished. The form says so before it is saved. */
const parse = (corners: string) => corners.split('\n').flatMap((line): GeoPoint[] => {
  const [latitude, longitude, ...more] = line.split(',').map((n) => (n.trim() ? Number(n) : NaN));
  return more.length === 0 && Math.abs(latitude!) <= 90 && Math.abs(longitude!) <= 180 ? [{ latitude: latitude!, longitude: longitude! }] : [];
});

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  type: z.enum(['SERVICE_AREA', 'NO_PICKUP', 'AIRPORT']),
  fee: z.string().regex(/^\d{1,3}$/, 'Enter a whole amount, up to 999'),
  active: z.boolean(),
  corners: z.string().refine((c) => parse(c).length >= 3, 'At least three corners')
    .refine((c) => parse(c).length === c.split('\n').filter((l) => l.trim()).length, 'Each line needs a latitude, a comma and a longitude'),
});

/** The corners can be clicked on the map or typed. Both change the same list. */
function Editor({ zone, others, close }: { zone: Zone | null; others: Zone[]; close: () => void }) {
  const queries = useQueryClient();
  const id = useId();
  const { form, field, submit, busy, formError } = useZodForm<z.infer<typeof schema>>(schema, {
    name: zone?.name ?? '', type: zone?.type ?? 'NO_PICKUP', fee: String((zone?.pickupFeePaise ?? 0) / 100), active: zone?.active ?? true, corners: text(zone?.area ?? []),
  });
  const { corners, type } = form.watch();
  const areas = useMemo(() => [...others.map((o) => areaOf(String(o.id), o.type, o.area, false)), areaOf('this', type, parse(corners))], [others, type, corners]);
  const dots = useMemo((): Dot[] => parse(corners).map((point, i) => ({ id: String(i), point, color: TYPES[type].color })), [corners, type]);
  const [center] = useState(() => (zone ? middle(zone.area) : others[0] ? middle(others[0].area) : DEFAULT_CENTER));
  const change = (points: GeoPoint[]) => form.setValue('corners', text(points), { shouldValidate: form.formState.isSubmitted });
  const { error, ...cornerField } = field('corners');
  return (
    <Card title={zone ? `Edit ${zone.name}` : 'New zone'}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ name, fee, active }) => {
        await staffApi.zones.save(zone?.id ?? null, { name, type, active, area: parse(corners), pickupFeePaise: Number(fee) * 100 });
        await queries.invalidateQueries({ queryKey: ZONES });
        close();
      })}>
        <p className="text-muted">Click the corners on the map, one after the other.</p>
        <FleetMap dots={dots} areas={areas} selected={null} onSelect={nothing} center={center} zoom={zone ? 12 : 10} onPick={(point) => change([...parse(corners), point])} />
        <div className="flex gap-2">
          <Button kind="secondary" disabled={!corners} onClick={() => change(parse(corners).slice(0, -1))}>Remove last corner</Button>
          <Button kind="secondary" disabled={!corners} onClick={() => change([])}>Start again</Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" {...field('name')} />
          <Field label="Kind" hint={TYPES[type].about} {...(field('type') as object)}>{Object.entries(TYPES).map(([value, t]) => <option key={value} value={value}>{t.name}</option>)}</Field>
          <Field label={zone ? `Pickup fee (${zone.currency})` : 'Pickup fee'} hint="In the currency of the city" inputMode="numeric" {...field('fee')} />
          <div>
            <label htmlFor={id} className="mb-1 block font-medium">Corners</label>
            <textarea id={id} rows={4} placeholder="28.55620, 77.10000" aria-invalid={!!error} className="w-full rounded-lg border border-line bg-card p-3 tabular-nums aria-invalid:border-danger" {...cornerField} />
            {error && <p className="mt-1 text-sm text-danger">{error}</p>}
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" {...form.register('active')} /> Active</label>
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2"><Button type="submit" busy={busy}>Save zone</Button><Button kind="secondary" onClick={close}>Close</Button></div>
      </form>
    </Card>
  );
}

function Delete({ zone, close }: { zone: Zone; close: () => void }) {
  const queries = useQueryClient();
  const remove = useMutation({ mutationFn: () => staffApi.zones.delete(zone.id), onSuccess: async () => { await queries.invalidateQueries({ queryKey: ZONES }); close(); } });
  return (
    <Dialog title={`Delete ${zone.name}?`} onClose={close}>
      <div className="space-y-4">
        <p>To keep it for later, turn it off instead.</p>
        <ErrorNotice error={remove.error} />
        <div className="flex gap-2"><Button kind="danger" busy={remove.isPending} onClick={() => remove.mutate()}>Delete zone</Button><Button kind="secondary" onClick={close}>Close</Button></div>
      </div>
    </Dialog>
  );
}
