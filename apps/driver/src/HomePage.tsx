import { api } from '@ride/api';
import { t } from '@ride/i18n';
import { DEFAULT_CENTER, Map, type Marker } from '@ride/map';
import { useCurrentRide } from '@ride/rides';
import { Card, Load, Notice, Spinner, Title } from '@ride/ui';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link, Navigate } from 'react-router';
import { areasOf, Busy, useDemand } from './Demand';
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
  const demand = useDemand(online);
  const areas = useMemo(() => areasOf(demand.data ?? []), [demand.data]);
  return (
    <>
      <Title>{online ? t('You are online') : t('You are offline')}</Title>
      <Card>
        <button type="button" role="switch" aria-checked={online} disabled={changing} onClick={() => setOnline(!online)} className="flex min-h-14 w-full items-center justify-between gap-4 text-start">
          <span><span className="block font-medium">{t('Take rides')}</span><span className="text-muted">{online ? t('We show you rides near you here.') : t('Go online to get rides near you.')}</span></span>
          {changing ? <Spinner /> : (
            <span aria-hidden className={`flex h-8 w-14 shrink-0 rounded-full p-1 ${online ? 'justify-end bg-accent' : 'bg-line'}`}><span className="size-6 rounded-full bg-card" /></span>
          )}
        </button>
      </Card>
      {error && <Notice kind="error">{error.message}</Notice>}
      {online && <Queue />}
      {online && <Notice>{t('Keep this page open and the screen on. In the background the browser stops sending your location.')}</Notice>}
      {online && <Map markers={markers} areas={areas} center={position ?? DEFAULT_CENTER} />}
      {online && demand.data && <Busy cells={demand.data} position={position} />}
      <Accepted />
    </>
  );
}

/** At an airport the driver who came first is asked first. */
function Queue() {
  const queue = useQuery({ queryKey: ['airport-queue'], queryFn: api.driver.airportQueue, refetchInterval: 15_000 }).data;
  if (!queue?.airport) return null;
  return <Notice><p className="font-medium">{t('{airport}: you are number {place} of {drivers}', { airport: queue.airport, place: queue.place ?? 0, drivers: queue.drivers ?? 0 })}</p><p>{t('Drivers who came first are asked first. You lose your place when you leave the airport or go offline.')}</p></Notice>;
}

function Accepted() {
  const score = useQuery({ queryKey: ['acceptance'], queryFn: api.driver.acceptance }).data;
  return (
    <p className="text-muted">
      {!!score?.offers && `${t('You took {percent}% of your last {offers} offers. Drivers who take more offers are asked earlier.', { percent: Math.round(score.acceptance * 100), offers: score.offers })} `}
      <Link to="/account" className="text-accent underline">{t('Choose which rides you take')}</Link>
    </p>
  );
}
