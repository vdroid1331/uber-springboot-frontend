import { api, type Driver, type ServiceType } from '@ride/api';
import { t } from '@ride/i18n';
import { AccountSettings } from '@ride/auth';
import { ReceivedReviews } from '@ride/rides';
import { Button, Card, ErrorNotice, Load, Notice, Rating, SERVICE_NAMES, Title } from '@ride/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Documents, DriverForm } from './Onboarding';
import { DRIVER, useDriver } from './profile';

export function AccountPage() {
  const driver = useDriver();
  return (
    <>
      <Title>{t('Account')}</Title>
      <Load query={driver}>{(d) => <><p>{t('Your rating:')} <Rating value={d.rating} /></p><Services driver={d} /><DriverForm driver={d} /></>}</Load>
      <Documents />
      <ReceivedReviews />
      <AccountSettings />
    </>
  );
}

const ABOUT: Record<ServiceType, string> = {
  RIDE: t('One rider, from here to there'),
  POOL: t('Several riders who go the same way'),
  RENTAL: t('You drive one rider for some hours'),
  INTERCITY: t('Long trips to other cities'),
  PARCEL: t('You bring something to someone'),
};

function Services({ driver }: { driver: Driver }) {
  const queries = useQueryClient();
  const [chosen, setChosen] = useState<ServiceType[]>(driver.services);
  const save = useMutation({ mutationFn: () => api.driver.setServices(chosen), onSuccess: (saved) => queries.setQueryData(DRIVER, saved) });
  return (
    <Card title={t('Which rides do you take?')}>
      <fieldset className="space-y-1">
        <legend className="sr-only">{t('Kinds of rides')}</legend>
        {(Object.keys(ABOUT) as ServiceType[]).map((s) => (
          <label key={s} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" aria-label={`${SERVICE_NAMES[s]}: ${ABOUT[s]}`} className="size-5 shrink-0 accent-accent" checked={chosen.includes(s)} onChange={(e) => { save.reset(); setChosen(e.target.checked ? [...chosen, s] : chosen.filter((c) => c !== s)); }} />
            <span><span className="font-medium">{SERVICE_NAMES[s]}</span> <span className="text-sm text-muted">{ABOUT[s]}</span></span>
          </label>
        ))}
      </fieldset>
      <div className="mt-3 space-y-3">
        <ErrorNotice error={save.error} />
        {save.isSuccess && <Notice>{t('Saved. It counts from your next offer on.')}</Notice>}
        <Button busy={save.isPending} disabled={!chosen.length} onClick={() => save.mutate()}>{t('Save')}</Button>
      </div>
    </Card>
  );
}
