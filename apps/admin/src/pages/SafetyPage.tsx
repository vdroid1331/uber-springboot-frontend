import { staffApi, type SosAlert } from '@ride/api';
import { Card, Empty, Button, formatDateTime, Line, Load, Title } from '@ride/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, DriverLink, ReasonDialog, RideBadge, RideLink, RiderLink } from '../parts';

const ALERTS = ['sos'];
export const useAlerts = () => useQuery({ queryKey: ALERTS, queryFn: staffApi.sos.list, refetchInterval: 5000 });

export function SafetyPage() {
  const queries = useQueryClient();
  const alerts = useAlerts();
  const [open, setOpen] = useState<SosAlert | null>(null);
  return (
    <>
      <Title>Safety</Title>
      <p className="text-muted">People who pressed the emergency button in their app. Call them first, then write down what you did.</p>
      <Load query={alerts}>{(all) => all.length === 0 ? <Empty title="Nobody needs help" /> : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {all.map((a) => (
            <li key={a.id}>
              <Card title={<span className="flex flex-wrap items-center gap-3">{a.raisedBy === 'RIDER' ? 'Rider' : 'Driver'} asks for help <Badge tone={a.handledAt ? 'good' : 'bad'}>{a.handledAt ? 'Handled' : 'Open'}</Badge></span>}>
                <dl>
                  <Line label="When">{formatDateTime(a.createdAt)}</Line>
                  <Line label="Ride"><RideLink id={a.bookingId} /> <RideBadge status={a.status} /></Line>
                  <Line label="Rider"><RiderLink id={a.riderId} /></Line>
                  <Line label="Driver"><DriverLink id={a.driverId} /></Line>
                  <Line label="Where">{a.latitude !== null && a.longitude !== null
                    ? <a className="text-accent underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${a.latitude}&mlon=${a.longitude}#map=17/${a.latitude}/${a.longitude}`}>{a.latitude.toFixed(5)}, {a.longitude.toFixed(5)}</a>
                    : 'Unknown. See the ride on the live map.'}</Line>
                  {a.handledAt && <Line label="Handled">{formatDateTime(a.handledAt)}, by staff {a.handledBy}</Line>}
                </dl>
                {a.note && <p className="mt-2 break-words">“{a.note}”</p>}
                {!a.handledAt && <Button className="mt-4" onClick={() => setOpen(a)}>Mark as handled</Button>}
              </Card>
            </li>
          ))}
        </ul>
      )}</Load>
      {open && <ReasonDialog title={`Handled the emergency on ride ${open.bookingId}?`} label="What did you do?" confirm="Mark as handled" close={() => setOpen(null)} onConfirm={async (note) => { await staffApi.sos.handle(open.id, note); await queries.invalidateQueries({ queryKey: ALERTS }); }} />}
    </>
  );
}
