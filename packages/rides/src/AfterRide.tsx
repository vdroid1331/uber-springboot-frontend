import { api, type Receipt, type Ride } from '@ride/api';
import { Button, CANCEL_REASONS, Card, distance, duration, ErrorNotice, Line, Load, money, Notice, PAYMENT_STATUS, RIDE_STATUS, Stars, formatDateTime } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

export function RideAddresses({ ride }: { ride: Ride }) {
  return (
    <dl>
      <Line label="From">{ride.startAddress ?? 'A point on the map'}</Line>
      <Line label="To">{ride.endAddress ?? 'A point on the map'}</Line>
    </dl>
  );
}

export function ReceiptCard({ ride }: { ride: Ride }) {
  const receipt = useQuery({ queryKey: ['receipt', ride.bookingId], queryFn: () => api.rides.receipt(ride.bookingId) });
  return (
    <Card title="Receipt">
      <RideAddresses ride={ride} />
      <Load query={receipt}>{(r) => <ReceiptLines receipt={r} />}</Load>
    </Card>
  );
}

function ReceiptLines({ receipt: r }: { receipt: Receipt }) {
  return (
    <dl>
      {r.startedAt && <Line label="Started">{formatDateTime(r.startedAt)}</Line>}
      {r.endedAt && <Line label="Ended">{formatDateTime(r.endedAt)}</Line>}
      {r.cancelReason && <Line label="Reason">{CANCEL_REASONS[r.cancelReason].text}</Line>}
      {r.fare && (
        <>
          <Line label="Base fare">{money(r.fare.basePaise)}</Line>
          <Line label={`Distance, ${distance(r.fare.meters)}`}>{money(r.fare.distancePaise)}</Line>
          <Line label={`Time, ${duration(r.fare.seconds)}`}>{money(r.fare.timePaise)}</Line>
          {r.fare.adjustmentPaise !== 0 && <Line label="Minimum fare and rounding">{money(r.fare.adjustmentPaise)}</Line>}
        </>
      )}
      {r.duePaise > 0 && <Line strong label={r.fare ? 'Total' : 'Cancellation fee'}>{money(r.duePaise)}</Line>}
      {r.duePaise > 0 && r.paymentStatus && <Line label="Payment">{PAYMENT_STATUS[r.paymentStatus]}{r.paymentMethod && ` (${r.paymentMethod === 'CASH' ? 'cash' : 'online'})`}</Line>}
      {r.refundedPaise > 0 && <Line label="Refunded">{money(r.refundedPaise)}</Line>}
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
    <Card title={`Rate ${who}`}>
      <Load query={mine}>{([review]) => review ? <Notice>You gave {review.rating} of 5 stars. Thank you.</Notice> : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); rate.mutate(); }}>
          <Stars value={stars} onChange={setStars} />
          <label className="block">
            <span className="mb-1 block font-medium">Comment (optional)</span>
            <textarea maxLength={255} rows={2} value={content} onChange={(e) => setContent(e.target.value)} className="w-full rounded-lg border border-line bg-card p-3" />
          </label>
          <ErrorNotice error={rate.error} />
          <Button type="submit" disabled={!stars} busy={rate.isPending}>Send rating</Button>
        </form>
      )}</Load>
    </Card>
  );
}
