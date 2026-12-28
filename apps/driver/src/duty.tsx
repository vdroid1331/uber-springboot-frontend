import { api, type GeoPoint } from '@ride/api';
import { currentPosition, usePosition } from '@ride/map';
import { useRealtime } from '@ride/realtime';
import { useCurrentRide } from '@ride/rides';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useEffectEvent, useState, type ReactNode } from 'react';

const ONLINE = ['online'];
const WANTED = 'wants-to-be-online';
/** The backend takes a driver offline after 30 seconds without a position. */
const SEND_EVERY = 4000;

type Duty = {
  online: boolean | undefined;
  changing: boolean;
  setOnline: (online: boolean) => void;
  position: GeoPoint | null;
  error: Error | null;
};
const DutyContext = createContext<Duty | null>(null);

/** Sends where the driver is, on every page, while they are online or on a ride. */
export function DutyProvider({ children }: { children: ReactNode }) {
  const queries = useQueryClient();
  const { connected, send } = useRealtime();
  const ride = useCurrentRide().data;
  // Remembered for this tab, so that a reload or a tunnel does not end the shift
  const [wanted, setWanted] = useState(() => sessionStorage.getItem(WANTED) === 'yes');
  const want = (value: boolean) => {
    setWanted(value);
    sessionStorage.setItem(WANTED, value ? 'yes' : 'no');
  };
  const status = useQuery({ queryKey: ONLINE, queryFn: api.driver.isOnline, refetchInterval: wanted && 15_000 });
  const online = status.data?.online;
  const change = useMutation({
    mutationFn: async (on: boolean) => {
      await (on ? api.driver.goOnline(await currentPosition()) : api.driver.goOffline());
      return { online: on };
    },
    onMutate: () => queries.cancelQueries({ queryKey: ONLINE }),
    onSuccess: (now) => {
      queries.setQueryData(ONLINE, now);
      want(now.online);
    },
    onError: () => want(false),
  });
  const { mutate, isPending } = change;

  const comeBack = wanted && online === false && connected && !isPending;
  useEffect(() => {
    if (comeBack) mutate(true);
  }, [comeBack, mutate]);

  const active = !!online || !!ride;
  const { position, error } = usePosition(active);
  const report = useEffectEvent(() => {
    if (position) send('position', position);
  });
  const known = position !== null;
  useEffect(() => {
    if (!active || !connected || !known) return;
    report();
    const timer = setInterval(() => report(), SEND_EVERY);
    return () => clearInterval(timer);
  }, [active, connected, known]);
  useKeepScreenOn(active);

  return (
    <DutyContext value={{ online, changing: isPending, setOnline: mutate, position, error: change.error ?? (active && error ? new Error(error) : null) }}>
      {children}
    </DutyContext>
  );
}

/** A phone that goes to sleep stops sending positions. */
function useKeepScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      const got = await navigator.wakeLock.request('screen').catch(() => null); // refused when the battery is low
      if (ended) void got?.release();
      else lock = got;
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [on]);
}

export function useDuty(): Duty {
  const duty = use(DutyContext);
  if (!duty) throw new Error('DutyProvider is missing');
  return duty;
}
