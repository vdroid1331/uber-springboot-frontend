import { api, type DocumentType, type Driver, type DriverDocument, type SaveDriver } from '@ride/api';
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
      <Title>Before you can drive</Title>
      {driver.approvalStatus === 'DENIED' ? <Notice kind="error">Your application was not approved{driver.approvalNote ? `: ${driver.approvalNote}` : '.'} Correct it below and we check it again.</Notice>
        : missing > 0 ? <Notice>{driver.approvalNote ?? 'Add your car and three documents. Then we check them.'}</Notice>
        : <Notice>{driver.approvalNote ?? 'We have everything and are checking it. This page changes when you can start.'}</Notice>}
      <DriverForm driver={driver} />
      <Documents />
    </>
  );
}

const text = (what: string) => z.string().trim().min(1, `Enter ${what}`).max(100);
const schema = z.object({
  name: text('your name'),
  licenseNumber: text('the number of your licence'),
  plateNumber: text('the number plate'),
  brand: text('the brand'),
  model: text('the model'),
  color: text('the colour'),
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
    <Card title="You and your car">
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={submit(async ({ name: newName, licenseNumber: licence, ...newCar }) => {
        const body: SaveDriver = { name: newName, licenseNumber: licence, car: newCar };
        queries.setQueryData(DRIVER, await api.driver.save(body));
        form.reset(form.getValues());
      })}>
        <Field label="Name" autoComplete="name" {...field('name')} />
        <Field label="Driving licence number" {...field('licenseNumber')} />
        <Field label="Number plate" {...field('plateNumber')} />
        <Field label="Type of car" {...field('carType')}>{CAR_TYPES.map((type) => <option key={type} value={type}>{CAR_NAMES[type]}</option>)}</Field>
        <Field label="Brand" {...field('brand')} />
        <Field label="Model" {...field('model')} />
        <Field label="Colour" {...field('color')} />
        <div className="space-y-3 sm:col-span-2">
          {approved && <p className="text-muted">If you change your licence or car, we check it again before you can drive.</p>}
          {formError && <Notice kind="error">{formError}</Notice>}
          <Button type="submit" busy={busy} disabled={!form.formState.isDirty}>Save details</Button>
        </div>
      </form>
    </Card>
  );
}

export function Documents() {
  const documents = useDocuments();
  return (
    <Card title="Documents">
      <p className="text-muted">PDF, JPEG or PNG, up to 5 MB each.</p>
      <Load query={documents}>{(list) => (
        <ul className="divide-y divide-line">
          {(Object.keys(DOCUMENT_NAMES) as DocumentType[]).map((type) => <li key={type} className="py-4"><DocumentRow type={type} document={list.find((d) => d.type === type)} /></li>)}
        </ul>
      )}</Load>
    </Card>
  );
}

const upload = z.object({
  expiresOn: z.string().min(1, 'Enter the date'),
  file: z.custom<FileList>().refine((files) => files?.length === 1, 'Choose a file').refine((files) => !files?.[0] || files[0].size <= 5 * 1024 * 1024, 'This file is larger than 5 MB'),
});

function DocumentRow({ type, document }: { type: DocumentType; document: DriverDocument | undefined }) {
  const queries = useQueryClient();
  const [replacing, setReplacing] = useState(false);
  const { field, submit, busy, formError, form } = useZodForm<z.infer<typeof upload>>(upload, { expiresOn: '' });
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium">{DOCUMENT_NAMES[type]}</h3>
        {document && !replacing && <Button kind="secondary" onClick={() => setReplacing(true)} aria-label={`Replace ${DOCUMENT_NAMES[type]}`}>Replace</Button>}
      </div>
      {document && <p className="text-muted">Valid until {formatDay(document.expiresOn)}. <a href={api.driver.documentUrl(type)} className="text-accent underline">Download</a></p>}
      {(!document || replacing) && (
        <form noValidate aria-label={DOCUMENT_NAMES[type]} className="mt-3 grid items-start gap-4 sm:grid-cols-2" onSubmit={submit(async ({ expiresOn, file }) => {
          await api.driver.uploadDocument(type, expiresOn, file[0]!);
          form.reset();
          setReplacing(false);
          await Promise.all([queries.invalidateQueries({ queryKey: DOCUMENTS }), queries.invalidateQueries({ queryKey: DRIVER })]);
        })}>
          <Field label="File" type="file" accept="application/pdf,image/jpeg,image/png" {...field('file')} />
          <Field label="Valid until" type="date" {...field('expiresOn')} />
          <div className="space-y-3 sm:col-span-2">
            {formError && <Notice kind="error">{formError}</Notice>}
            <Button type="submit" busy={busy}>Upload</Button>
          </div>
        </form>
      )}
    </>
  );
}
