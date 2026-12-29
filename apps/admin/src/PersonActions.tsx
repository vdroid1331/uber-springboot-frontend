import { staffApi, type PersonalDetails } from '@ride/api';
import { Button, Line } from '@ride/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ReasonDialog } from './parts';
import { useMay } from './screens';

type Person = { id: number; kind: 'rider' | 'driver'; phoneNumber: string; licenseNumber?: string | null };

/** Numbers are masked until someone gives a reason to see them. */
export function PrivateDetails({ id, kind, phoneNumber, licenseNumber }: Person) {
  const [shown, setShown] = useState<PersonalDetails | null>(null);
  const [asking, setAsking] = useState(false);
  const source = kind === 'rider' ? staffApi.riders : staffApi.drivers;
  return (
    <>
      <Line label="Phone number">{shown?.phoneNumber ?? phoneNumber}</Line>
      {kind === 'driver' && <Line label="Licence number">{shown?.licenseNumber ?? licenseNumber ?? 'Not given'}</Line>}
      {!shown && <Button kind="quiet" onClick={() => setAsking(true)}>Show full numbers</Button>}
      {asking && (
        <ReasonDialog title="Show full numbers?" label="Why do you need them?" confirm="Show" close={() => setAsking(false)}
          onConfirm={async (reason) => setShown(await source.reveal(id, reason))} />
      )}
    </>
  );
}

export function SuspendButton({ id, kind, suspended }: { id: number; kind: 'rider' | 'driver'; suspended: boolean }) {
  const queries = useQueryClient();
  const may = useMay();
  const [asking, setAsking] = useState(false);
  if (!may(kind === 'rider' ? 'rider:manage' : 'driver:approve')) return null;
  return (
    <>
      <Button kind={suspended ? 'primary' : 'danger'} onClick={() => setAsking(true)}>{suspended ? 'Restore account' : 'Suspend account'}</Button>
      {asking && (
        <ReasonDialog title={suspended ? 'Restore this account?' : 'Suspend this account?'} confirm={suspended ? 'Restore' : 'Suspend'} danger={!suspended} close={() => setAsking(false)}
          onConfirm={async (reason) => {
            await staffApi.setSuspended(id, !suspended, reason);
            // The profile learns about it from an event a moment later
            setTimeout(() => void queries.invalidateQueries({ queryKey: [`${kind}s`] }), 1500);
            await queries.invalidateQueries({ queryKey: [`${kind}s`] });
          }}>
          {!suspended && <p>They are signed out everywhere within 15 minutes. A ride that is going on can still end.</p>}
        </ReasonDialog>
      )}
    </>
  );
}
