import { api, type Ride, type RideMessage } from '@ride/api';
import { t } from '@ride/i18n';
import { useTopic } from '@ride/realtime';
import { Button, Dialog, ErrorNotice, Load, Messages } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

const QUICK = { rider: ['I am at the pickup', 'I am coming, two minutes', 'Where are you?'], driver: ['I have arrived', 'I am stuck in traffic', 'Where are you?'] } as const;
type Quick = (typeof QUICK)['rider' | 'driver'][number];
/** The ready messages are sent in English, and each side reads them in their own language. */
const readable = (body: string) => ([...QUICK.rider, ...QUICK.driver].includes(body as Quick) ? t(body as Quick) : body);
const seenKey = (id: number) => `chat-seen-${id}`;

/** Messages and calls between rider and driver. Neither sees the phone number of the other. */
export function ContactButtons({ ride, by, name }: { ride: Ride; by: 'rider' | 'driver'; name: string }) {
  const { bookingId } = ride;
  const queries = useQueryClient();
  const key = ['messages', bookingId];
  const me = by === 'rider' ? 'RIDER' : 'DRIVER';
  const messages = useQuery({ queryKey: key, queryFn: () => api.rides.messages(bookingId) });
  const [open, setOpen] = useState<'chat' | 'call' | null>(null);
  const [seen, setSeen] = useState(() => Number(sessionStorage.getItem(seenKey(bookingId)) ?? 0));
  const add = (message: RideMessage) =>
    queries.setQueryData<RideMessage[]>(key, (old) => (old && !old.some((m) => m.id === message.id) ? [...old, message] : old));
  useTopic('ride-chat', (live) => {
    if (live.bookingId !== bookingId) return;
    add({ id: live.messageId, sender: live.sender, body: live.body, createdAt: live.at });
    if (live.sender !== me) navigator.vibrate?.(200);
  });
  const fresh = (messages.data ?? []).filter((m) => m.sender !== me && m.id > seen);
  const markSeen = () => {
    const last = messages.data?.at(-1)?.id ?? seen;
    setSeen(last);
    sessionStorage.setItem(seenKey(bookingId), String(last));
  };
  return (
    <div className="mt-3 space-y-2">
      <div className="flex gap-2">
        <Button kind="secondary" className="flex-1" onClick={() => setOpen('chat')}>{t('Message')}{fresh.length > 0 && ` (${t('{count} new', { count: fresh.length })})`}</Button>
        <Button kind="secondary" className="flex-1" onClick={() => setOpen('call')}>{t('Call')}</Button>
      </div>
      <p role="status" className="empty:hidden">{open !== 'chat' && fresh.length > 0 && `${name}: ${readable(fresh.at(-1)!.body)}`}</p>
      {open === 'chat' && (
        <Dialog title={t('Chat with {name}', { name })} onClose={() => { markSeen(); setOpen(null); }}>
          <div className="space-y-4">
            <Load query={messages}>{(all) => (all.length ? <Messages messages={all.map((m) => ({ ...m, body: readable(m.body) }))} mine={me} name={(m) => (m.sender === me ? t('You') : name)} /> : <p className="text-muted">{t('No messages yet.')}</p>)}</Load>
            <Write rideId={bookingId} quick={QUICK[by]} onSent={add} />
            <Button kind="secondary" onClick={() => { markSeen(); setOpen(null); }}>{t('Close')}</Button>
          </div>
        </Dialog>
      )}
      {open === 'call' && <Call rideId={bookingId} name={name} close={() => setOpen(null)} />}
    </div>
  );
}

function Write({ rideId, quick, onSent }: { rideId: number; quick: readonly Quick[]; onSent: (message: RideMessage) => void }) {
  const [text, setText] = useState('');
  const send = useMutation({ mutationFn: (body: string) => api.rides.send(rideId, body), onSuccess: (message) => { onSent(message); setText(''); } });
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(text.trim()); }}>
      <div className="flex flex-wrap gap-2">{quick.map((q) => <Button key={q} kind="secondary" className="text-sm" disabled={send.isPending} onClick={() => send.mutate(q)}>{t(q)}</Button>)}</div>
      <div className="flex gap-2">
        <input type="text" aria-label={t('Your message')} placeholder={t('Your message')} autoComplete="off" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-ink" />
        <Button type="submit" busy={send.isPending} disabled={!text.trim()}>{t('Send')}</Button>
      </div>
      <ErrorNotice error={send.error} />
    </form>
  );
}

function Call({ rideId, name, close }: { rideId: number; name: string; close: () => void }) {
  const call = useQuery({ queryKey: ['call', rideId], queryFn: () => api.rides.call(rideId), gcTime: 0, staleTime: Infinity });
  return (
    <Dialog title={t('Call {name}', { name })} onClose={close}>
      <div className="space-y-4">
        <Load query={call}>{({ number, test }) => (
          <>
            <p>{t('This number connects you with {name}. Neither of you sees the phone number of the other.', { name })}</p>
            <p><a dir="ltr" href={`tel:${number}`} className="text-2xl font-semibold text-accent underline">{number}</a></p>
            {test && <p className="text-muted">{t('This is a test number. Nobody answers it, because no phone company is connected yet.')}</p>}
          </>
        )}</Load>
        <Button kind="secondary" onClick={close}>{t('Close')}</Button>
      </div>
    </Dialog>
  );
}
