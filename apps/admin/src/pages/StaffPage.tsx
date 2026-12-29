import { staffApi, type Role, type StaffMember } from '@ride/api';
import { useAccount } from '@ride/auth';
import { Button, Card, Dialog, ErrorNotice, Field, formatDateTime, Load, Notice, Title, useZodForm } from '@ride/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { Badge, ReasonDialog, Suspended } from '../parts';

const STAFF = ['staff'];
const ROLES = ['roles'];
const words = (name: string) => name.charAt(0) + name.slice(1).toLowerCase().replaceAll('_', ' ');

export function StaffPage() {
  const roles = useQuery({ queryKey: ROLES, queryFn: staffApi.staff.roles });
  return <><Title>Staff and roles</Title><Load query={roles}>{(r) => <><Members roles={r.roles} /><RoleList roles={r.roles} all={r.permissions} /></>}</Load></>;
}

function Members({ roles }: { roles: Role[] }) {
  const account = useAccount();
  const queries = useQueryClient();
  const staff = useQuery({ queryKey: STAFF, queryFn: staffApi.staff.list });
  const [dialog, setDialog] = useState<{ kind: 'invite' } | { kind: 'roles' | 'suspend'; person: StaffMember } | null>(null);
  const close = () => setDialog(null);
  const reload = () => queries.invalidateQueries({ queryKey: STAFF });
  return (
    <Card title={<span className="flex items-center justify-between gap-3">Staff <Button onClick={() => setDialog({ kind: 'invite' })}>Invite someone</Button></span>}>
      <Load query={staff}>{(list) => (
        <ul className="divide-y divide-line">
          {list.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium break-all">{person.email} {person.id === account.id && <span className="font-normal text-muted">(you)</span>}</p>
                <p className="text-sm text-muted">Staff {person.id}, {person.roles.map(words).join(', ')}. {person.lastSeenAt ? `Last seen ${formatDateTime(person.lastSeenAt)}` : 'Has not signed in yet'}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {person.suspended && <Suspended />}
                {!person.secondFactor && <Badge tone="open">No authenticator app yet</Badge>}
                {person.id !== account.id && <>
                  <Button kind="quiet" aria-label={`Change roles of ${person.email}`} onClick={() => setDialog({ kind: 'roles', person })}>Change roles</Button>
                  <Button kind="quiet" aria-label={`${person.suspended ? 'Restore' : 'Suspend'} ${person.email}`} onClick={() => setDialog({ kind: 'suspend', person })}>{person.suspended ? 'Restore' : 'Suspend'}</Button>
                </>}
              </div>
            </li>
          ))}
        </ul>
      )}</Load>
      {dialog?.kind === 'invite' && <Invite roles={roles} close={close} reload={reload} />}
      {dialog?.kind === 'roles' && (
        <Choose title={`Roles of ${dialog.person.email}`} hint="They count within 15 minutes." options={roles.map((r) => r.name)} text={words} chosen={dialog.person.roles} close={close}
          save={async (chosen) => { await staffApi.staff.setRoles(dialog.person.id, chosen); await reload(); }} />
      )}
      {dialog?.kind === 'suspend' && (
        <ReasonDialog title={`${dialog.person.suspended ? 'Restore' : 'Suspend'} ${dialog.person.email}?`} confirm={dialog.person.suspended ? 'Restore' : 'Suspend'} danger={!dialog.person.suspended} close={close}
          onConfirm={async (reason) => { await staffApi.staff.setSuspended(dialog.person.id, !dialog.person.suspended, reason); await reload(); }} />
      )}
    </Card>
  );
}

function Invite({ roles, close, reload }: { roles: Role[]; close: () => void; reload: () => Promise<unknown> }) {
  const { field, submit, busy, formError } = useZodForm(z.object({ email: z.email('Enter an email address'), role: z.string().min(1, 'Choose a role') }), { email: '', role: '' });
  return (
    <Dialog title="Invite someone" onClose={close}>
      <form noValidate className="space-y-4" onSubmit={submit(async ({ email, role }) => { await staffApi.staff.invite(email, [role]); await reload(); close(); })}>
        <p className="text-muted">They get a link to choose a password. It works for three days. They connect an authenticator app when they first sign in.</p>
        <Field label="Email" type="email" {...field('email')} />
        <Field label="Role" {...(field('role') as object)}><option value="">Choose</option>{roles.map((r) => <option key={r.name} value={r.name}>{words(r.name)}</option>)}</Field>
        {formError && <Notice kind="error">{formError}</Notice>}
        <div className="flex gap-2"><Button type="submit" busy={busy}>Send invitation</Button><Button kind="secondary" onClick={close}>Close</Button></div>
      </form>
    </Dialog>
  );
}

function RoleList({ roles, all }: { roles: Role[]; all: string[] }) {
  const account = useAccount();
  const queries = useQueryClient();
  const [open, setOpen] = useState<Role | null>(null);
  return (
    <Card title="Roles">
      <ul className="divide-y divide-line">
        {roles.map((role) => (
          <li key={role.name} className="flex flex-wrap items-start justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{words(role.name)}</p>
              <p className="text-sm text-muted">{role.fixed ? 'Everything, also what is added later' : role.permissions.join(', ') || 'Nothing yet'}</p>
            </div>
            {!role.fixed && !account.roles.includes(role.name) && <Button kind="quiet" aria-label={`Change permissions of ${words(role.name)}`} onClick={() => setOpen(role)}>Change permissions</Button>}
          </li>
        ))}
      </ul>
      {open && (
        <Choose title={`What ${words(open.name).toLowerCase()} may do`} hint="This changes it for everyone with this role, within 15 minutes." options={all} text={(name) => name} chosen={open.permissions}
          locked={(name) => !account.permissions.includes(name)} close={() => setOpen(null)}
          save={async (chosen) => { await staffApi.staff.setPermissions(open.name, chosen); await queries.invalidateQueries({ queryKey: ROLES }); }} />
      )}
    </Card>
  );
}

type ChooseProps = {
  title: string;
  hint: string;
  options: string[];
  text: (option: string) => string;
  chosen: string[];
  /** Nobody can give or take what they do not have. */
  locked?: (option: string) => boolean;
  save: (chosen: string[]) => Promise<unknown>;
  close: () => void;
};

function Choose({ title, hint, options, text, chosen, locked, save, close }: ChooseProps) {
  const [now, setNow] = useState(() => new Set(chosen));
  const change = useMutation({ mutationFn: () => save([...now]), onSuccess: close });
  return (
    <Dialog title={title} onClose={close}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); change.mutate(); }}>
        <p className="text-muted">{hint}</p>
        <fieldset className="grid gap-x-4 sm:grid-cols-2">
          <legend className="sr-only">{title}</legend>
          {options.map((option) => (
            <label key={option} className="flex min-h-10 items-center gap-3">
              <input type="checkbox" className="size-5 accent-accent" disabled={locked?.(option)} checked={now.has(option)}
                onChange={(e) => { const next = new Set(now); if (e.target.checked) next.add(option); else next.delete(option); setNow(next); }} />
              {text(option)}
            </label>
          ))}
        </fieldset>
        <ErrorNotice error={change.error} />
        <div className="flex gap-2"><Button type="submit" busy={change.isPending}>Save</Button><Button kind="secondary" onClick={close}>Close</Button></div>
      </form>
    </Dialog>
  );
}
