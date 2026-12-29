import { api, type Place, type Rider } from '@ride/api';
import { rich, t } from '@ride/i18n';
import { AccountSettings } from '@ride/auth';
import { DEFAULT_CENTER } from '@ride/map';
import { addressOf, ReceivedReviews, soon } from '@ride/rides';
import { Button, Card, ErrorNotice, Field, Load, Notice, phoneNumber, Rating, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { PlaceInput } from './PlaceInput';

export function AccountPage() {
  const rider = useQuery({ queryKey: ['rider'], queryFn: api.rider.get, ...soon });
  return (
    <>
      <Title>{t('Account')}</Title>
      <Load query={rider}>{(data) => <Details rider={data} />}</Load>
      <SavedPlaces />
      <Contacts />
      <Invite />
      <Card title={t('Business')}><p>{t('Your company can pay for your rides.')} <Link to="/business" className="font-medium text-accent underline">{t('Join or open a company account')}</Link></p></Card>
      <ReceivedReviews />
      <AccountSettings />
    </>
  );
}

function Details({ rider }: { rider: Rider }) {
  const queries = useQueryClient();
  const { field, submit, busy, formError, form } = useZodForm(z.object({ name: z.string().trim().min(1, t('Enter your name')).max(100) }), { name: rider.name });
  return (
    <Card title={t('Your details')}>
      <p className="mb-3">{t('Your rating:')} <Rating value={rider.rating} /></p>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ name }) => {
        queries.setQueryData(['rider'], await api.rider.save(name));
        form.reset({ name });
      })}>
        <Field label={t('Name')} autoComplete="name" {...field('name')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} disabled={!form.formState.isDirty}>{t('Save name')}</Button>
      </form>
    </Card>
  );
}

function SavedPlaces() {
  const queries = useQueryClient();
  const places = useQuery({ queryKey: ['saved-places'], queryFn: api.rider.places });
  const [label, setLabel] = useState('');
  const [place, setPlace] = useState<Place | null>(null);
  const reload = () => queries.invalidateQueries({ queryKey: ['saved-places'] });
  const remove = useMutation({ mutationFn: api.rider.deletePlace, onSuccess: reload });
  const save = useMutation({
    mutationFn: (p: Place) => api.rider.savePlace(label.trim(), addressOf(p) ?? null, p.location),
    onSuccess: () => {
      setLabel('');
      setPlace(null);
      return reload();
    },
  });
  return (
    <Card title={t('Saved places')}>
      <Load query={places}>{(list) => (
        <ul className="divide-y divide-line">
          {list.map((p) => (
            <li key={p.label} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0"><span className="block font-medium">{p.label}</span><span className="block truncate text-sm text-muted">{p.address}</span></span>
              <Button kind="secondary" aria-label={t('Delete {name}', { name: p.label })} busy={remove.isPending && remove.variables === p.label} onClick={() => remove.mutate(p.label)}>{t('Delete')}</Button>
            </li>
          ))}
        </ul>
      )}</Load>
      <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (place) save.mutate(place); }}>
        <Field label={t('Name of the place')} placeholder={t('Home')} maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} />
        <PlaceInput label={t('Address')} value={place} near={DEFAULT_CENTER} onChange={setPlace} />
        <ErrorNotice error={save.error ?? remove.error} />
        <Button type="submit" kind="secondary" disabled={!label.trim() || !place} busy={save.isPending}>{t('Save place')}</Button>
      </form>
    </Card>
  );
}

const contactSchema = z.object({ name: z.string().trim().min(1, t('Enter a name')).max(100), phoneNumber });
const CONTACTS = ['contacts'];
const MAX_CONTACTS = 5;

/** People to reach quickly from the emergency button. */
function Contacts() {
  const queries = useQueryClient();
  const contacts = useQuery({ queryKey: CONTACTS, queryFn: api.rider.contacts });
  const { field, submit, busy, formError, form } = useZodForm(contactSchema, { name: '', phoneNumber: '+91' });
  const remove = useMutation({ mutationFn: api.rider.deleteContact, onSuccess: () => queries.invalidateQueries({ queryKey: CONTACTS }) });
  return (
    <Card title={t('People you trust')}>
      <p className="mb-2 text-muted">{t('In an emergency you can send them your ride with one tap. We do not write to them ourselves.')}</p>
      <Load query={contacts}>{(list) => (
        <>
          <ul className="divide-y divide-line">
            {list.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span><span className="block font-medium">{c.name}</span><span dir="ltr" className="text-sm text-muted">{c.phoneNumber}</span></span>
                <Button kind="secondary" aria-label={t('Delete {name}', { name: c.name })} busy={remove.isPending && remove.variables === c.id} onClick={() => remove.mutate(c.id)}>{t('Delete')}</Button>
              </li>
            ))}
          </ul>
          <ErrorNotice error={remove.error} />
          {list.length < MAX_CONTACTS && (
            <form noValidate className="mt-4 space-y-4" onSubmit={submit(async (values) => {
              queries.setQueryData(CONTACTS, await api.rider.addContact(values.name, values.phoneNumber));
              form.reset();
            })}>
              <Field label={t('Name of the person')} autoComplete="off" {...field('name')} />
              <Field label={t('Phone number of the person')} type="tel" autoComplete="off" {...field('phoneNumber')} />
              {formError && <Notice kind="error">{formError}</Notice>}
              <Button type="submit" kind="secondary" busy={busy}>{t('Add person')}</Button>
            </form>
          )}
        </>
      )}</Load>
    </Card>
  );
}

function Invite() {
  const queries = useQueryClient();
  const [code, setCode] = useState('');
  const referral = useQuery({ queryKey: ['referral'], queryFn: api.rides.referral });
  const enter = useMutation({
    mutationFn: () => api.rides.enterReferralCode(code.trim().toUpperCase()),
    onSuccess: (now) => {
      queries.setQueryData(['referral'], now);
      void queries.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });
  return (
    <Card title={t('Invite friends')}>
      <Load query={referral}>{(r) => (
        <div className="space-y-3">
          <p>{rich('Give friends your code {code}. Both of you get a voucher: they at once, and you after their first ride.', { code: <strong className="tracking-wider" data-testid="referral-code">{r.code}</strong> })}</p>
          {r.invited > 0 && <p className="text-muted">{t('{invited} joined, {rewarded} took their first ride.', { invited: r.invited, rewarded: r.rewarded })}</p>}
          {enter.isSuccess && <Notice>{t('Done. Your voucher is ready when you book.')}</Notice>}
          {r.canEnterCode && (
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); enter.mutate(); }}>
              <div className="flex-1"><Field label={t('Code from a friend')} autoComplete="off" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} /></div>
              <Button type="submit" kind="secondary" disabled={!code.trim()} busy={enter.isPending}>{t('Use code')}</Button>
            </form>
          )}
          <ErrorNotice error={enter.error} />
        </div>
      )}</Load>
    </Card>
  );
}
