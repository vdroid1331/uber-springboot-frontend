import { api, type DocumentType, type Driver, type DriverDocument, type SaveDriver } from '@ride/api';
import { t } from '@ride/i18n';
import { Button, CAR_NAMES, CAR_TYPES, Card, DOCUMENT_NAMES, Field, formatDay, Load, Notice, Title, useZodForm } from '@ride/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { DRIVER } from './profile';

const DOCUMENTS = ['documents'];
const useDocuments = () => useQuery({ queryKey: DOCUMENTS, queryFn: api.driver.documents });

export function Onboarding({ driver }: { driver: Driver }) {
  const documents = useDocuments();
  const missing = (driver.licenseNumber && driver.car ? 0 : 1) + Object.keys(DOCUMENT_NAMES).length - (documents.data?.length ?? 0);
  return (
    <>
      <Title>{t('Before you can drive')}</Title>
      {driver.approvalStatus === 'DENIED' ? <Notice kind="error">{t('Your application was not approved.')} {driver.approvalNote} {t('Correct it below and we check it again.')}</Notice>
        : missing > 0 ? <Notice>{driver.approvalNote ?? t('Add your car and three documents. Then we check them.')}</Notice>
        : <Notice>{driver.approvalNote ?? t('We have everything and are checking it. This page changes when you can start.')}</Notice>}
      <DriverForm driver={driver} />
      <Documents />
    </>
  );
}

const text = (missing: string) => z.string().trim().min(1, missing).max(100);
const schema = z.object({
  name: text(t('Enter your name')),
  licenseNumber: text(t('Enter the number of your licence')),
  plateNumber: text(t('Enter the number plate')),
  brand: text(t('Enter the brand')),
  model: text(t('Enter the model')),
  color: text(t('Enter the colour')),
  carType: z.enum(CAR_TYPES),
});

export function DriverForm({ driver }: { driver: Driver }) {
  const queries = useQueryClient();
  const approved = driver.approvalStatus === 'APPROVED';
  const { name, licenseNumber, car } = driver;
  const { field, submit, busy, formError, form } = useZodForm(schema, {
    name, licenseNumber: licenseNumber ?? '', plateNumber: car?.plateNumber ?? '', brand: car?.brand ?? '', model: car?.model ?? '', color: car?.color ?? '', carType: car?.carType ?? CAR_TYPES[0],
  });
  return (
    <Card title={t('You and your car')}>
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={submit(async ({ name: newName, licenseNumber: licence, ...newCar }) => {
        const body: SaveDriver = { name: newName, licenseNumber: licence, car: newCar };
        queries.setQueryData(DRIVER, await api.driver.save(body));
        form.reset(form.getValues());
      })}>
        <Field label={t('Name')} autoComplete="name" {...field('name')} />
        <Field label={t('Driving licence number')} {...field('licenseNumber')} />
        <Field label={t('Number plate')} {...field('plateNumber')} />
        <Field label={t('Type of car')} {...field('carType')}>{CAR_TYPES.map((type) => <option key={type} value={type}>{CAR_NAMES[type]}</option>)}</Field>
        <Field label={t('Brand')} {...field('brand')} />
        <Field label={t('Model')} {...field('model')} />
        <Field label={t('Colour')} {...field('color')} />
        <div className="space-y-3 sm:col-span-2">
          {approved && <p className="text-muted">{t('If you change your licence or car, we check it again before you can drive.')}</p>}
          {formError && <Notice kind="error">{formError}</Notice>}
          <Button type="submit" busy={busy} disabled={!form.formState.isDirty}>{t('Save details')}</Button>
        </div>
      </form>
    </Card>
  );
}

export function Documents() {
  const documents = useDocuments();
  return (
    <Card title={t('Documents')}>
      <p className="text-muted">{t('PDF, JPEG or PNG, up to 5 MB each.')}</p>
      <Load query={documents}>{(list) => (
        <ul className="divide-y divide-line">
          {(Object.keys(DOCUMENT_NAMES) as DocumentType[]).map((type) => <li key={type} className="py-4"><DocumentRow type={type} document={list.find((d) => d.type === type)} /></li>)}
        </ul>
      )}</Load>
    </Card>
  );
}

const upload = z.object({
  expiresOn: z.string().min(1, t('Enter the date')),
  file: z.custom<FileList>().refine((files) => files?.length === 1, t('Choose a file')).refine((files) => !files?.[0] || files[0].size <= 5 * 1024 * 1024, t('This file is larger than 5 MB')),
});

function DocumentRow({ type, document }: { type: DocumentType; document: DriverDocument | undefined }) {
  const queries = useQueryClient();
  const [replacing, setReplacing] = useState(false);
  const { field, submit, busy, formError, form } = useZodForm<z.infer<typeof upload>>(upload, { expiresOn: '' });
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium">{DOCUMENT_NAMES[type]}</h3>
        {document && !replacing && <Button kind="secondary" onClick={() => setReplacing(true)} aria-label={t('Replace {name}', { name: DOCUMENT_NAMES[type] })}>{t('Replace')}</Button>}
      </div>
      {document && <p className="text-muted">{t('Valid until {day}.', { day: formatDay(document.expiresOn) })} <a href={api.driver.documentUrl(type)} className="text-accent underline">{t('Download')}</a></p>}
      {(!document || replacing) && (
        <form noValidate aria-label={DOCUMENT_NAMES[type]} className="mt-3 grid items-start gap-4 sm:grid-cols-2" onSubmit={submit(async ({ expiresOn, file }) => {
          await api.driver.uploadDocument(type, expiresOn, file[0]!);
          form.reset();
          setReplacing(false);
          await Promise.all([queries.invalidateQueries({ queryKey: DOCUMENTS }), queries.invalidateQueries({ queryKey: DRIVER })]);
        })}>
          <Field label={t('File')} type="file" accept="application/pdf,image/jpeg,image/png" {...field('file')} />
          <Field label={t('Valid until')} type="date" {...field('expiresOn')} />
          <div className="space-y-3 sm:col-span-2">
            {formError && <Notice kind="error">{formError}</Notice>}
            <Button type="submit" busy={busy}>{t('Upload')}</Button>
          </div>
        </form>
      )}
    </>
  );
}
