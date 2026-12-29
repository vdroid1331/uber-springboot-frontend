import { api, type Receipt, type Ride } from '@ride/api';
import { t } from '@ride/i18n';
import { Button, CANCEL_REASONS, Card, distance, duration, ErrorNotice, hours, Line, Load, money as moneyIn, Notice, PAYMENT_METHOD, PAYMENT_STATUS, RIDE_STATUS, SERVICE_NAMES, Stars, formatDateTime, formatTime } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

export function RideAddresses({ ride }: { ride: Ride }) {
  return (
    <dl>
      {ride.service !== 'RIDE' && <Line label={t('Kind')}>{SERVICE_NAMES[ride.service]}{ride.seats > 1 && `, ${t('2 seats')}`}{ride.rentalHours !== null && `, ${hours(ride.rentalHours)}`}</Line>}
      {ride.scheduledFor && <Line label={t('Pickup at')}>{formatDateTime(ride.scheduledFor)}</Line>}
      <Line label={t('From')}>{ride.startAddress ?? t('A point on the map')}</Line>
      {ride.stops.map((stop, i) => <Line key={i} label={t('Stop {number}', { number: i + 1 })}>{stop.address ?? t('A point on the map')}{stop.reachedAt && ` (${formatTime(stop.reachedAt)})`}</Line>)}
      {ride.service !== 'RENTAL' && <Line label={t('To')}>{ride.endAddress ?? t('A point on the map')}</Line>}
      {ride.parcel && <Line label={t('Parcel')}>{ride.parcel.description}</Line>}
      {ride.parcel && <Line label={t('Recipient')}>{ride.parcel.recipientName}, <a dir="ltr" className="underline" href={`tel:${ride.parcel.recipientPhone}`}>{ride.parcel.recipientPhone}</a></Line>}
    </dl>
  );
}

export function ReceiptCard({ ride }: { ride: Ride }) {
  const receipt = useQuery({ queryKey: ['receipt', ride.bookingId], queryFn: () => api.rides.receipt(ride.bookingId) });
  return (
    <Card title={t('Receipt')}>
      <RideAddresses ride={ride} />
      <Load query={receipt}>{(r) => <ReceiptLines receipt={r} />}</Load>
    </Card>
  );
}

function ReceiptLines({ receipt: r }: { receipt: Receipt }) {
  const money = (amount: number) => moneyIn(amount, r.currency);
  return (
    <dl>
      {r.startedAt && <Line label={t('Started')}>{formatDateTime(r.startedAt)}</Line>}
      {r.endedAt && <Line label={t('Ended')}>{formatDateTime(r.endedAt)}</Line>}
      {r.cancelReason && <Line label={t('Reason')}>{CANCEL_REASONS[r.cancelReason].text}</Line>}
      {r.fare && (
        <>
          <Line label={t('Base fare')}>{money(r.fare.basePaise)}</Line>
          <Line label={t('Distance, {distance}', { distance: distance(r.fare.meters) })}>{money(r.fare.distancePaise)}</Line>
          <Line label={t('Time, {time}', { time: duration(r.fare.seconds) })}>{money(r.fare.timePaise)}</Line>
          {r.fare.surgePaise > 0 && <Line label={t('Many riders, few cars')}>{money(r.fare.surgePaise)}</Line>}
          {r.fare.adjustmentPaise !== 0 && <Line label={t('Minimum fare and rounding')}>{money(r.fare.adjustmentPaise)}</Line>}
          {r.fare.feesPaise > 0 && <Line label={t('Airport fee')}>{money(r.fare.feesPaise)}</Line>}
          {r.fare.extraPaise > 0 && <Line label={r.fare.service === 'POOL' ? t('Second seat') : t('More time or distance than booked')}>{money(r.fare.extraPaise)}</Line>}
          {r.fare.discountPaise > 0 && <Line label={t('Voucher {code}', { code: r.fare.promoCode ?? '' })}>{money(-r.fare.discountPaise)}</Line>}
        </>
      )}
      {r.duePaise > 0 && <Line strong label={r.fare ? t('Total') : t('Cancellation fee')}>{money(r.duePaise)}</Line>}
      {r.duePaise > 0 && r.paymentStatus && <Line label={t('Payment')}>{PAYMENT_STATUS[r.paymentStatus]}{r.paymentMethod && ` (${PAYMENT_METHOD[r.paymentMethod]})`}</Line>}
      {r.refundedPaise > 0 && <Line label={t('Refunded')}>{money(r.refundedPaise)}</Line>}
    </dl>
  );
}

export const RideTitle = ({ ride }: { ride: Ride }) => <>{RIDE_STATUS[ride.bookingStatus]}</>;

/** One rating per ride and side. */
export function RateRide({ rideId, who }: { rideId: number; who: string }) {
  const queries = useQueryClient();
  const mine = useQuery({ queryKey: ['review', rideId], queryFn: () => api.reviews.mine(rideId) });
  const [stars, setStars] = useState(0);
  const [content, setContent] = useState('');
  const rate = useMutation({
    mutationFn: () => api.reviews.create(rideId, stars, content.trim() || null),
    onSuccess: (review) => queries.setQueryData(['review', rideId], [review]),
  });
  return (
    <Card title={t('Rate {name}', { name: who })}>
      <Load query={mine}>{([review]) => review ? <Notice>{t('You gave {stars} of 5 stars. Thank you.', { stars: review.rating })}</Notice> : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); rate.mutate(); }}>
          <Stars value={stars} onChange={setStars} />
          <label className="block">
            <span className="mb-1 block font-medium">{t('Comment (optional)')}</span>
            <textarea maxLength={255} rows={2} value={content} onChange={(e) => setContent(e.target.value)} className="w-full rounded-lg border border-line bg-card p-3" />
          </label>
          <ErrorNotice error={rate.error} />
          <Button type="submit" disabled={!stars} busy={rate.isPending}>{t('Send rating')}</Button>
        </form>
      )}</Load>
    </Card>
  );
}
