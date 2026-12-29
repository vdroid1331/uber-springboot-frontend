import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

let permissions: string[];
let signedIn: boolean;
let confirmed: boolean;
let ticket: { id: number; staffId: number | null; status: string; createdAt: string; [key: string]: unknown };
let calls: { method: string; path: string; body: unknown }[];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const rider = { id: 7, name: 'Asha Rao', phoneNumber: '•••••••3210', rating: null, suspended: false, createdAt: '2026-12-01T10:00:00Z' };
const refund = { id: 3, bookingId: 5, amountPaise: 1000, currency: 'INR', reason: 'Late', status: 'REQUESTED', requestedBy: 1, decidedBy: null, providerRefundId: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' };

beforeEach(() => {
  permissions = [];
  signedIn = true;
  confirmed = false;
  ticket = { id: 4, conversationId: 2, userId: 7, app: 'RIDER', bookingId: 5, category: 'LOST_ITEM', summary: 'Lost bag', urgent: false, status: 'OPEN', staffId: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' };
  calls = [];
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const path = url.replace('/admin/api/v1', ''), method = init?.method ?? 'GET';
    calls.push({ method, path, body: init?.body ? JSON.parse(init.body as string) : null });
    if (path === '/auth/me') return signedIn ? json({ id: 1, email: 'ops@example.com', phoneNumber: null, roles: ['X'], permissions }) : json({}, 401);
    if (path === '/auth/refresh') return json({}, 401);
    if (path === '/auth/signin') return json({ next: 'SET_UP_TOTP', challenge: 'c', totpSecret: 'ABCDEFGH', totpUri: 'otpauth://totp/x?secret=ABCDEFGH' });
    if (path === '/auth/signin/totp') { signedIn = true; return json({ recoveryCodes: ['aaaa-1111'] }); }
    if (path === '/auth/confirm') { confirmed = true; return new Response(null, { status: 204 }); }
    if (path.startsWith('/riders?')) return json({ items: [rider], page: 0, more: true });
    if (path.startsWith('/payments/refunds?')) return json({ items: [refund], page: 0, more: false });
    if (path === '/payments/refunds/3/approve') return confirmed ? json({}) : json({ detail: 'Enter a new code first.', code: 'SECOND_FACTOR_NEEDED' }, 403);
    if (path === '/support/staff/tickets/4') return json({ ticket, chatStatus: ticket.status === 'TAKEN' ? 'WITH_STAFF' : 'WAITING', chatWith: ticket.staffId, messages: [{ id: 1, sender: 'USER', body: 'My bag is in the car', staffId: null, createdAt: ticket.createdAt }], otherTickets: [], suggestions: true });
    if (path.startsWith('/support/staff/tickets/4/take')) { ticket = { ...ticket, status: 'TAKEN', staffId: 1 }; return json(ticket); }
    if (path === '/support/staff/tickets/4/suggestion') return json({ summary: 'Lost a bag', reply: 'We are asking the driver.' });
    if (path === '/support/staff/tickets/4/messages') return json({}, 201);
    if (path.startsWith('/admin/overview')) {
      const day = { day: '2026-12-01', requested: 3, completed: 2, cancelled: 1, noDriverFound: 0, secondsToMatch: 5 };
      const revenue = (currency: string, revenuePaise: number) => ({ currency, days: [{ day: day.day, revenuePaise, refundedPaise: 0 }] });
      return json({ openRides: 1, driversOnline: 2, today: day, completionRate: 0.5, newRiders: 1, newDrivers: 1, days: [day], revenue: [revenue('INR', 36600), revenue('AED', 1525)] });
    }
    return json({}, 404);
  });
});
afterEach(cleanup);

/** Loaded again for each test, so that nobody is still signed in from the one before. */
async function open(path: string) {
  vi.resetModules();
  const { App } = await import('./App');
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}
const asked = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path).length;

test('staff see the screens they may use, and no others', async () => {
  permissions = ['rider:view', 'audit:view'];
  await open('/pricing');
  expect(await screen.findByText('You do not have access to this page')).toBeDefined();
  const menu = within(screen.getByRole('navigation', { name: 'Main', hidden: true }));
  expect(menu.getAllByRole('link', { hidden: true }).map((link) => link.textContent)).toEqual(['Riders', 'Businesses', 'Audit log', 'Account']);
});

test('the first sign-in connects an authenticator app and shows the recovery codes once', async () => {
  signedIn = false;
  permissions = ['rider:view'];
  await open('/');
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'ops@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password-123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('ABCD EFGH')).toBeDefined();
  fireEvent.change(screen.getByLabelText('Code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('aaaa-1111')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'I have saved them' }));
  expect(await screen.findByRole('heading', { name: 'Riders' })).toBeDefined();
});

test('search, sorting and pages are done by the server', async () => {
  permissions = ['rider:view'];
  await open('/riders');
  expect(await screen.findByRole('link', { name: 'Asha Rao' })).toBeDefined();
  expect(calls.at(-1)?.path).toBe('/riders?sort=-createdAt&size=25');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(calls.at(-1)?.path).toContain('page=1'));
  fireEvent.click(screen.getByRole('button', { name: /^Name/ }));
  await waitFor(() => expect(calls.at(-1)?.path).toBe('/riders?sort=name&size=25'));
  expect(screen.getByRole('columnheader', { name: /^Name/ }).getAttribute('aria-sort')).toBe('ascending');
  fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'asha' } });
  await waitFor(() => expect(calls.at(-1)?.path).toBe('/riders?sort=name&q=asha&size=25'));
});

test('a refund asks for a new code and then goes on by itself', async () => {
  permissions = ['refund:approve'];
  await open('/refunds');
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  fireEvent.click(screen.getByRole('button', { name: 'Approve refund' }));
  fireEvent.change(await screen.findByLabelText('Code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await waitFor(() => expect(asked('POST', '/payments/refunds/3/approve')).toBe(2));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('without the code nothing is sent again', async () => {
  permissions = ['refund:approve'];
  await open('/refunds');
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  fireEvent.click(screen.getByRole('button', { name: 'Approve refund' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
  expect(await screen.findByText('Enter a new code first.')).toBeDefined();
  expect(asked('POST', '/payments/refunds/3/approve')).toBe(1);
});

test('a draft by the AI is only sent after staff took the ticket and pressed Send', async () => {
  permissions = ['support:handle'];
  await open('/support/4');
  expect(await screen.findByText('My bag is in the car')).toBeDefined();
  expect(screen.queryByLabelText('Your answer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Take this ticket' }));
  expect(await screen.findByLabelText('Your answer')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Summarise and draft an answer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Use as a draft' }));
  expect(asked('POST', '/support/staff/tickets/4/messages')).toBe(0);
  fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'We are asking the driver now.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(calls.find((c) => c.path === '/support/staff/tickets/4/messages')?.body).toEqual({ text: 'We are asking the driver now.' }));
});

test('money in different currencies is never added up', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  permissions = ['dashboard:view'];
  await open('/');
  const tile = async (name: string) => (await screen.findByText(name)).nextElementSibling?.textContent;
  expect(await tile('Revenue (INR)')).toBe('₹366');
  expect(await tile('Revenue (AED)')).toMatch(/15\.25/);
});
