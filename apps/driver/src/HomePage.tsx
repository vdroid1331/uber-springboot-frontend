import { DEFAULT_CENTER, Map, type Marker } from '@ride/map';
import { useCurrentRide } from '@ride/rides';
import { Card, Load, Notice, Spinner, Title } from '@ride/ui';
import { useMemo } from 'react';
import { Navigate } from 'react-router';
import { useDuty } from './duty';
import { Onboarding } from './Onboarding';
import { useDriver } from './profile';

export function HomePage() {
  const ride = useCurrentRide();
  const driver = useDriver();
  return (
    <Load query={ride}>{(current) => current ? <Navigate to={`/rides/${current.bookingId}`} replace /> : (
      <Load query={driver}>{(d) => (d.approvalStatus === 'APPROVED' ? <GoOnline /> : <Onboarding driver={d} />)}</Load>
    )}</Load>
  );
}

function GoOnline() {
  const { online = false, changing, setOnline, position, error } = useDuty();
  const markers = useMemo<Marker[]>(() => (position ? [{ kind: 'me', point: position }] : []), [position]);
  return (
    <>
      <Title>{online ? 'You are online' : 'You are offline'}</Title>
      <Card>
        <button type="button" role="switch" aria-checked={online} disabled={changing} onClick={() => setOnline(!online)} className="flex min-h-14 w-full items-center justify-between gap-4 text-left">
          <span><span className="block font-medium">Take rides</span><span className="text-muted">{online ? 'We show you rides near you here.' : 'Go online to get rides near you.'}</span></span>
          {changing ? <Spinner /> : (
            <span aria-hidden className={`flex h-8 w-14 shrink-0 rounded-full p-1 ${online ? 'justify-end bg-accent' : 'bg-line'}`}><span className="size-6 rounded-full bg-card" /></span>
          )}
        </button>
      </Card>
      {error && <Notice kind="error">{error.message}</Notice>}
      {online && <Notice>Keep this page open and the screen on. In the background the browser stops sending your location.</Notice>}
      {online && <Map markers={markers} center={position ?? DEFAULT_CENTER} />}
    </>
  );
}
