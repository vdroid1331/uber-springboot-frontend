import { api, type BusinessMember, type CurrencyCode, type Invoice, type MyBusiness, type SaveBusiness } from '@ride/api';
import { rich, t } from '@ride/i18n';
import { useAccount } from '@ride/auth';
import { Button, Card, CURRENCY_NAMES, Dialog, ErrorNotice, Field, formatDateTime, formatDay, Line, Load, money, Notice, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { z } from 'zod';

const BUSINESS = ['business'];
const MEMBERS = ['business-members'];

/** A company pays for the rides of its people and gets one invoice a month. */
export function BusinessPage() {
  const mine = useQuery({ queryKey: BUSINESS, queryFn: api.business.mine });
  return (
    <>
      <Title>{t('Business')}</Title>
      <Load query={mine}>{(business) => (business ? <Mine mine={business} /> : <Start />)}</Load>
    </>
  );
}

function Start() {
  const queries = useQueryClient();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('invite') ?? '');
  const show = (mine: MyBusiness) => queries.setQueryData(BUSINESS, mine);
  const join = useMutation({ mutationFn: api.business.join, onSuccess: show });
  return (
    <>
      <Card title={t('Join your company')}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); join.mutate(token.trim()); }}>
          <Field label={t('Invitation')} hint={t('Someone at your company can send you one')} autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
          <ErrorNotice error={join.error} />
          <Button type="submit" disabled={!token.trim()} busy={join.isPending}>{t('Join')}</Button>
        </form>
      </Card>
      <Card title={t('Open an account for your company')}>
        <p className="mb-4 text-muted">{t('You invite your colleagues, who then choose “My company pays”. We check new companies first.')}</p>
        <DetailsForm save={t('Open account')} send={async (details) => show(await api.business.create(details))} />
      </Card>
    </>
  );
}

const schema = z.object({
  name: z.string().trim().min(1, t('Enter the name')).max(100),
  gstin: z.string().trim().toUpperCase().regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, t('This is not a GSTIN')),
  currency: z.enum(['INR', 'AED', 'GBP']),
  billingAddress: z.string().trim().min(1, t('Enter the address')).max(255),
});

/** The currency is chosen once, because the invoices are in it. */
function DetailsForm({ details, save, send }: { details?: SaveBusiness; save: string; send: (details: SaveBusiness) => Promise<unknown> }) {
  const { field, submit, busy, formError } = useZodForm(schema, { name: details?.name ?? '', gstin: details?.gstin ?? '', currency: details?.currency ?? 'INR', billingAddress: details?.billingAddress ?? '' });
  return (
    <form noValidate className="space-y-4" onSubmit={submit(({ gstin, ...rest }) => send({ ...rest, ...(gstin && { gstin }) }))}>
      <Field label={t('Name of the company')} autoComplete="organization" {...field('name')} />
      <Field label={t('GSTIN (optional)')} hint={t('Printed on your invoices')} autoComplete="off" {...field('gstin')} />
      <Field label={t('Billing address')} autoComplete="street-address" {...field('billingAddress')} />
      {!details && <Field label={t('Currency')} hint={t('The company can pay for rides in this currency only')} {...(field('currency') as object)}>{Object.entries(CURRENCY_NAMES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</Field>}
      {formError && <Notice kind="error">{formError}</Notice>}
      <Button type="submit" busy={busy}>{save}</Button>
    </form>
  );
}

function Mine({ mine: { business, role, monthlyLimitPaise } }: { mine: MyBusiness }) {
  const queries = useQueryClient();
  const me = useAccount().id;
  const [editing, setEditing] = useState(false);
  const leave = useMutation({ mutationFn: () => api.business.removeMember(me), onSuccess: () => queries.setQueryData(BUSINESS, null) });
  return (
    <>
      {business.status === 'PENDING' && <Notice>{t('We are checking {name}. After that you can book rides that the company pays.', { name: business.name })}</Notice>}
      {business.status === 'SUSPENDED' && <Notice kind="warn">{t('{name} cannot pay for rides at the moment', { name: business.name })}{business.statusNote && `: ${business.statusNote}`}</Notice>}
      <Card title={business.name}>
        <dl>
          <Line label={t('You are')}>{role === 'ADMIN' ? t('Administrator') : t('Member')}</Line>
          <Line label={t('Your limit per month')}>{monthlyLimitPaise === null ? t('None') : money(monthlyLimitPaise, business.currency)}</Line>
          {business.gstin && <Line label={t('GSTIN')}>{business.gstin}</Line>}
          <Line label={t('Billing address')}>{business.billingAddress}</Line>
        </dl>
        <ErrorNotice error={leave.error} />
        <div className="mt-4 flex flex-wrap gap-2">
          {role === 'ADMIN' && <Button kind="secondary" onClick={() => setEditing(true)}>{t('Change details')}</Button>}
          <Button kind="secondary" busy={leave.isPending} onClick={() => leave.mutate()}>{t('Leave the company')}</Button>
        </div>
      </Card>
      {editing && (
        <Dialog title={t('Company details')} onClose={() => setEditing(false)}>
          <DetailsForm save={t('Save')} details={{ name: business.name, gstin: business.gstin ?? undefined, currency: business.currency, billingAddress: business.billingAddress }}
            send={async (details) => { queries.setQueryData(BUSINESS, await api.business.change(details)); setEditing(false); }} />
        </Dialog>
      )}
      {role === 'ADMIN' && <><Members me={me} currency={business.currency} /><Invoices /></>}
    </>
  );
}

function Members({ me, currency }: { me: number; currency: CurrencyCode }) {
  const members = useQuery({ queryKey: MEMBERS, queryFn: api.business.members });
  const [editing, setEditing] = useState<BusinessMember | null>(null);
  const invite = useMutation({ mutationFn: api.business.invite });
  return (
    <Card title={t('People')}>
      <Load query={members}>{(all) => (
        <ul className="divide-y divide-line">
          {all.map((m) => (
            <li key={m.riderId} className="flex items-center justify-between gap-3 py-2">
              <span><span className="block font-medium">{m.name}{m.riderId === me && ` (${t('you')})`}</span>
                <span className="text-sm text-muted">{m.role === 'ADMIN' ? t('Administrator') : t('Member')}, {m.monthlyLimitPaise === null ? t('no limit') : t('up to {amount} a month', { amount: money(m.monthlyLimitPaise, currency) })}</span></span>
              <Button kind="secondary" aria-label={t('Change {name}', { name: m.name })} onClick={() => setEditing(m)}>{t('Change')}</Button>
            </li>
          ))}
        </ul>
      )}</Load>
      <div className="mt-4 space-y-2">
        <Button busy={invite.isPending} onClick={() => invite.mutate()}>{t('Invite someone')}</Button>
        <ErrorNotice error={invite.error} />
        {invite.data && (
          <Notice>
            <p>{t('Send this link to your colleague. It works until {time}.', { time: formatDateTime(invite.data.expiresAt) })}</p>
            <p dir="ltr" className="font-medium break-all" data-testid="invite">{`${location.origin}/business?invite=${encodeURIComponent(invite.data.token)}`}</p>
          </Notice>
        )}
      </div>
      {editing && <MemberDialog member={editing} me={me} currency={currency} close={() => setEditing(null)} />}
    </Card>
  );
}

const memberSchema = z.object({ role: z.enum(['ADMIN', 'MEMBER']), limit: z.string().trim().regex(/^\d{0,7}$/, t('Enter a whole amount, or nothing for no limit')) });

function MemberDialog({ member, me, currency, close }: { member: BusinessMember; me: number; currency: CurrencyCode; close: () => void }) {
  const queries = useQueryClient();
  const reload = async () => {
    await Promise.all([queries.invalidateQueries({ queryKey: MEMBERS }), queries.invalidateQueries({ queryKey: BUSINESS })]);
    close();
  };
  const { field, submit, busy, formError } = useZodForm<z.infer<typeof memberSchema>>(memberSchema, { role: member.role, limit: member.monthlyLimitPaise === null ? '' : String(member.monthlyLimitPaise / 100) });
  const remove = useMutation({ mutationFn: () => api.business.removeMember(member.riderId), onSuccess: reload });
  return (
    <Dialog title={member.name} onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ role, limit }) => { await api.business.setMember(member.riderId, role, limit ? Number(limit) * 100 : null); await reload(); })}>
        <Field label={t('Role')} {...(field('role') as object)}><option value="MEMBER">{t('Member')}</option><option value="ADMIN">{t('Administrator')}</option></Field>
        <Field label={t('Limit per month ({currency})', { currency })} hint={t('Empty for no limit')} inputMode="numeric" {...field('limit')} />
        {formError && <Notice kind="error">{formError}</Notice>}
        <ErrorNotice error={remove.error} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={busy}>{t('Save')}</Button>
          {member.riderId !== me && <Button kind="danger" busy={remove.isPending} onClick={() => remove.mutate()}>{t('Remove from the company')}</Button>}
          <Button kind="secondary" onClick={close}>{t('Close')}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function Invoices() {
  const account = useQuery({ queryKey: ['business-account'], queryFn: api.business.account });
  const save = useMutation({ mutationFn: (invoice: Invoice) => api.business.downloadInvoice(invoice.id) });
  return (
    <Card title={t('Invoices')}>
      <Load query={account}>{({ openPaise, currency, invoices }) => (
        <>
          <p className="mb-2">{rich('Rides since the last invoice: {amount}. The next one comes at the start of the month.', { amount: <strong>{money(openPaise, currency)}</strong> })}</p>
          <ul className="divide-y divide-line">
            {invoices.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                <span><span className="block font-medium">{t('Invoice {id}', { id: i.id })}, {money(i.totalPaise, i.currency)}</span><span className="text-sm text-muted">{formatDay(i.createdAt)}, {i.paidAt ? t('paid {day}', { day: formatDay(i.paidAt) }) : t('not paid yet')}</span></span>
                <Button kind="secondary" aria-label={t('Download invoice {id}', { id: i.id })} busy={save.isPending && save.variables.id === i.id} onClick={() => save.mutate(i)}>{t('Download')}</Button>
              </li>
            ))}
          </ul>
          <ErrorNotice error={save.error} />
        </>
      )}</Load>
    </Card>
  );
}
