import { useEffect, useEffectEvent, useState } from 'react';

/** A value that changes at most this often, so that the route is not asked for at every step of the car. */
export function useEvery<T>(value: T | null, ms: number) {
  const [kept, setKept] = useState(value);
  if (kept === null && value !== null) setKept(value); // the first one counts at once
  const update = useEffectEvent(() => setKept(value));
  useEffect(() => {
    const timer = setInterval(() => update(), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return kept;
}
