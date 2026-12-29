import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const answers: Record<string, unknown> = {};
let asked: string[];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

vi.mock('@ride/realtime', () => ({
  RealtimeProvider: ({ children }: { children: unknown }) => children,
  useRealtime: () => ({ connected: true }),
  useTopic: () => {},
}));

beforeEach(() => {
  for (const key of Object.keys(answers)) delete answers[key];
  asked = [];
  localStorage.clear();
  vi.stubGlobal('fetch', async (url: string, options?: { headers?: Record<string, string> }) => {
    asked.push(options?.headers?.['Accept-Language'] ?? '');
    const path = url.split('?')[0]!.replace('/rider/api/', '');
    return path in answers ? json(200, answers[path]) : json(401, { detail: 'Sign in to continue.' });
  });
});
afterEach(cleanup);

const open = async (path: string) => {
  vi.resetModules(); // the app keeps what it loaded
  await (await import('@ride/i18n')).startLanguage();
  const [{ App }, { MemoryRouter }] = await Promise.all([import('./App'), import('react-router')]);
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
};

test('people who are not signed in see the sign-in page', async () => {
  await open('/account');
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeDefined();
});

test('an unpaid ride has to be paid before the next one', async () => {
  answers['v1/auth/me'] = { id: 1, email: 'a@example.com', phoneNumber: '+919876543210', roles: ['RIDER'], permissions: [] };
  answers['v1/booking/current'] = null;
  answers['v1/riders/me/places'] = [];
  answers['v1/payments'] = { items: [{ id: 1, bookingId: 7, status: 'FAILED', amountPaise: 36600, currency: 'INR' }], page: 0, more: false };
  await open('/');
  const pay = await screen.findByRole('link', { name: 'Pay now' });
  expect(pay.getAttribute('href')).toBe('/rides/7');
  expect(screen.getByText(/₹366 is still open/)).toBeDefined();
  fireEvent.click(screen.getByRole('link', { name: 'Help' }));
  expect(await screen.findByRole('heading', { name: 'Help' })).toBeDefined();
});

test('the app speaks the language someone chose, and the server is asked in it', async () => {
  localStorage.setItem('language', 'ar');
  answers['v1/auth/me'] = { id: 1, email: 'a@example.com', phoneNumber: '+919876543210', roles: ['RIDER'], permissions: [], language: 'ar' };
  answers['v1/booking/current'] = null;
  answers['v1/riders/me/places'] = [];
  answers['v1/payments'] = { items: [{ id: 1, bookingId: 7, status: 'FAILED', amountPaise: 1250, currency: 'GBP' }], page: 0, more: false };
  await open('/');
  expect(await screen.findByRole('link', { name: 'ادفع الآن' })).toBeDefined();
  expect(screen.getByText(/12\.50/)).toBeDefined();
  expect(document.documentElement.dir).toBe('rtl');
  expect(new Set(asked)).toEqual(new Set(['ar']));
});
