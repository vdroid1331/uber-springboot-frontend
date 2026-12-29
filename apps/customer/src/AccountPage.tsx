import { api, type Place, type Rider } from '@ride/api';
import { AccountSettings } from '@ride/auth';
import { DEFAULT_CENTER } from '@ride/map';
import { placeText, ReceivedReviews, soon } from '@ride/rides';
import { Button, Card, ErrorNotice, Field, Load, Notice, Rating, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { PlaceInput } from './PlaceInput';

export function AccountPage() {
  const rider = useQuery({ queryKey: ['rider'], queryFn: api.rider.get, ...soon });
  return (
    <>
      <Title>Account</Title>
      <Load query={rider}>{(data) => <Details rider={data} />}</Load>
      <SavedPlaces />
      <ReceivedReviews />
      <AccountSettings />
    </>
  );
}

function Details({ rider }: { rider: Rider }) {
  const queries = useQueryClient();
  const { field, submit, busy, formError, form } = useZodForm(z.object({ name: z.string().trim().min(1, 'Enter your name').max(100) }), { name: rider.name });
  return (
    <Card title="Your details">
      <p className="mb-3">Your rating: <Rating value={rider.rating} /></p>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ name }) => {
        queries.setQueryData(['rider'], await api.rider.save(name));
        form.reset({ name });
      })}>
        <Field label="Name" autoComplete="name" {...field('name')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" busy={busy} disabled={!form.formState.isDirty}>Save name</Button>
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
    mutationFn: (p: Place) => api.rider.savePlace(label.trim(), placeText(p), p.location),
    onSuccess: () => {
      setLabel('');
      setPlace(null);
      return reload();
    },
  });
  return (
    <Card title="Saved places">
      <Load query={places}>{(list) => (
        <ul className="divide-y divide-line">
          {list.map((p) => (
            <li key={p.label} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0"><span className="block font-medium">{p.label}</span><span className="block truncate text-sm text-muted">{p.address}</span></span>
              <Button kind="secondary" aria-label={`Delete ${p.label}`} busy={remove.isPending && remove.variables === p.label} onClick={() => remove.mutate(p.label)}>Delete</Button>
            </li>
          ))}
        </ul>
      )}</Load>
      <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (place) save.mutate(place); }}>
        <Field label="Name of the place" placeholder="Home" maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} />
        <PlaceInput label="Address" value={place} near={DEFAULT_CENTER} onChange={setPlace} />
        <ErrorNotice error={save.error ?? remove.error} />
        <Button type="submit" kind="secondary" disabled={!label.trim() || !place} busy={save.isPending}>Save place</Button>
      </form>
    </Card>
  );
}
