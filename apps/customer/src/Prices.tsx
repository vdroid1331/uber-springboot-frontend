import { api, type CarType, type FareDetails, type PaymentMethod, type Place, type Quote, type SendParcel, type ServiceType } from '@ride/api';
import { rich, t } from '@ride/i18n';
import { addressOf, CURRENT_RIDE, useShowRide } from '@ride/rides';
import { Button, CAR_NAMES, Card, distance, duration, ErrorNotice, Field, formatDateTime, hours, Load, Loading, money, Notice, phoneNumber, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { toStop } from './StopsEditor';

export type Order = { service: ServiceType; pickup: Place; destination: Place | null; stops: Place[]; scheduledFor?: string; seats?: number; rentalHours?: number };

const PAY: Record<PaymentMethod, string> = { ONLINE: t('Online, after the ride'), CASH: t('Cash'), BUSINESS: t('My company pays') };

export function Prices({ order }: { order: Order }) {
  const { service, pickup, destination, stops, scheduledFor, seats, rentalHours } = order;
  const [promoCode, setPromoCode] = useState<string | undefined>();
  const [carType, setCarType] = useState<CarType | null>(null);
  const request = {
    service, scheduledFor, seats, rentalHours, promoCode, stops: stops.map(toStop),
    startLocation: pickup.location, startAddress: addressOf(pickup),
    ...(destination && { endLocation: destination.location, endAddress: addressOf(destination) }),
  };
  const quotes = useQuery({
    queryKey: ['quotes', request],
    queryFn: () => api.rides.quotes(request),
    staleTime: Infinity,
    gcTime: 0,
    // Asks again shortly before the prices expire
    refetchInterval: ({ state }) => (state.data?.[0] ? Math.max(1000, Date.parse(state.data[0].expiresAt) - Date.now() - 5000) : false),
  });
  return (
    <>
      <Voucher code={promoCode} onChange={setPromoCode} />
      {quotes.isPending ? <Loading label={t('Getting prices')} /> : (
        <Load query={quotes}>{(list) => {
          const chosen = list.find((q) => q.carType === carType) ?? list[0];
          if (!chosen) return <Notice>{t('There are no cars for this trip.')}</Notice>;
          return (
            <Card title={t('Choose a car')}>
              <Trip fare={chosen.fare} order={order} />
              <fieldset>
                <legend className="sr-only">{t('Car')}</legend>
                {list.map((q) => (
                  <label key={q.carType} className={`flex min-h-14 items-center gap-3 rounded-lg px-3 ${q === chosen ? 'bg-accent-soft' : ''}`}>
                    <input type="radio" name="car" className="size-5 accent-accent" checked={q === chosen} onChange={() => setCarType(q.carType)} />
                    <span className="flex-1 font-medium">{CAR_NAMES[q.carType]}</span>
                    {q.fare.discountPaise > 0 && <s className="text-muted tabular-nums"><span className="sr-only">{t('Before the discount')} </span>{money(q.fare.totalPaise + q.fare.discountPaise, q.fare.currency)}</s>}
                    <span className="tabular-nums">{money(q.fare.totalPaise, q.fare.currency)}</span>
                  </label>
                ))}
              </fieldset>
              <BookForm quote={chosen} order={order} refreshing={quotes.isFetching} onRefused={() => void quotes.refetch()} />
            </Card>
          );
        }}</Load>
      )}
    </>
  );
}

function Trip({ fare, order }: { fare: FareDetails; order: Order }) {
  return (
    <div className="mb-2 space-y-2">
      <p className="text-muted">
        {order.service === 'RENTAL' ? t('{time} with up to {distance}. More time or distance costs extra.', { time: hours(order.rentalHours ?? 0), distance: distance(fare.meters) })
          : `${t('{distance}, about {time}', { distance: distance(fare.meters), time: duration(fare.seconds) })}${fare.estimatedRoute ? ` (${t('estimated')})` : ''}`}
        {order.scheduledFor && `, ${t('on {time}', { time: formatDateTime(order.scheduledFor) })}`}
      </p>
      {fare.surgePercent > 100 && <Notice kind="warn">{t('Many people need a ride here right now, so prices are {times} times as high as usual. They can fall again in a few minutes.', { times: (fare.surgePercent / 100).toFixed(1) })}</Notice>}
      {fare.feesPaise > 0 && <p className="text-muted">{t('Includes an airport fee of {price}.', { price: money(fare.feesPaise, fare.currency) })}</p>}
    </div>
  );
}

/** A code from anywhere, or one of the vouchers this rider has. */
function Voucher({ code, onChange }: { code: string | undefined; onChange: (code: string | undefined) => void }) {
  const [text, setText] = useState('');
  const vouchers = useQuery({ queryKey: ['vouchers'], queryFn: api.rides.vouchers });
  if (code) {
    return <Card><div className="flex items-center justify-between gap-3"><p>{rich('Voucher {code}', { code: <strong>{code}</strong> })}</p><Button kind="secondary" onClick={() => onChange(undefined)}>{t('Remove')}</Button></div></Card>;
  }
  return (
    <Card>
      <details>
        <summary className="font-medium">{t('Use a voucher')}{!!vouchers.data?.length && ` (${t('{count} for you', { count: vouchers.data.length })})`}</summary>
        <ul className="mt-2 divide-y divide-line">
          {vouchers.data?.map((v) => (
            <li key={v.code} className="flex items-center justify-between gap-3 py-2">
              <span><span className="block font-medium">{v.code}</span><span className="text-sm text-muted">{v.description}, {t('until {time}', { time: formatDateTime(v.endsAt) })}</span></span>
              <Button kind="secondary" aria-label={t('Use {code}', { code: v.code })} onClick={() => onChange(v.code)}>{t('Use')}</Button>
            </li>
          ))}
        </ul>
        <form className="mt-2 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onChange(text.trim().toUpperCase()); }}>
          <div className="flex-1"><Field label={t('Voucher code')} autoComplete="off" maxLength={20} value={text} onChange={(e) => setText(e.target.value)} /></div>
          <Button type="submit" kind="secondary">{t('Apply')}</Button>
        </form>
      </details>
    </Card>
  );
}

const parcelSchema = z.object({
  recipientName: z.string().trim().min(1, t('Enter who gets it')).max(100),
  recipientPhone: phoneNumber,
  description: z.string().trim().min(1, t('Say what it is')).max(255),
});

function BookForm({ quote, order, refreshing, onRefused }: { quote: Quote; order: Order; refreshing: boolean; onRefused: () => void }) {
  const queries = useQueryClient();
  const navigate = useNavigate();
  const showRide = useShowRide();
  const business = useQuery({ queryKey: ['business'], queryFn: api.business.mine });
  const [method, setMethod] = useState<PaymentMethod>('ONLINE');
  const { form, field } = useZodForm<SendParcel>(parcelSchema, { recipientName: '', recipientPhone: '+91', description: '' });
  const book = useMutation({
    mutationFn: (parcel?: SendParcel) => api.rides.book(quote.quoteId, method, parcel),
    onSuccess: (ride) => {
      if (ride.bookingStatus !== 'SCHEDULED') queries.setQueryData(CURRENT_RIDE, ride);
      showRide(ride);
      void queries.invalidateQueries({ queryKey: ['vouchers'] });
      void navigate(`/rides/${ride.bookingId}`);
    },
    onError: onRefused, // each price works once
  });
  const company = business.data?.business.status === 'ACTIVE' && business.data.business.currency === quote.fare.currency ? business.data.business.name : null;
  const methods: PaymentMethod[] = company ? ['ONLINE', 'CASH', 'BUSINESS'] : ['ONLINE', 'CASH'];
  const parcel = order.service === 'PARCEL';
  const what = { car: CAR_NAMES[quote.carType], price: money(quote.fare.totalPaise, quote.fare.currency) };
  return (
    <form noValidate className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (parcel) void form.handleSubmit((values) => book.mutate(values))(e); else book.mutate(undefined); }}>
      {parcel && (
        <>
          <Field label={t('Who gets it?')} autoComplete="off" {...field('recipientName')} />
          <Field label={t('Their phone number')} type="tel" autoComplete="off" hint={t('The driver can call them')} {...field('recipientPhone')} />
          <Field label={t('What is it?')} hint={t('Nothing dangerous or forbidden, and no cash')} {...field('description')} />
        </>
      )}
      <fieldset className="flex flex-wrap gap-x-6">
        <legend className="font-medium">{t('Pay with')}</legend>
        {methods.map((m) => (
          <label key={m} className="flex min-h-11 items-center gap-2">
            <input type="radio" name="method" className="size-5 accent-accent" checked={method === m} onChange={() => setMethod(m)} />
            {m === 'BUSINESS' ? t('{name} pays', { name: company ?? '' }) : PAY[m]}
          </label>
        ))}
      </fieldset>
      <ErrorNotice error={book.error} />
      <Button type="submit" className="w-full" busy={book.isPending || refreshing}>{order.scheduledFor ? t('Schedule {car} for {price}', what) : t('Book {car} for {price}', what)}</Button>
    </form>
  );
}
