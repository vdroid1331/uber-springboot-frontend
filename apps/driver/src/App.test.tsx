import type { RideOfferMessage, RideStatusMessage } from '@ride/api';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';

const live = vi.hoisted(() => ({ handlers: {} as Record<string, Set<(message: unknown) => void>>, send: vi.fn(() => true) }));

vi.mock('@ride/realtime', async () => {
  const { useEffect, useEffectEvent } = await import('react');
  return {
    RealtimeProvider: ({ children }: { children: unknown }) => children,
    useRealtime: () => ({ connected: true, send: live.send }),
    useTopic: (topic: string, handler: (message: unknown) => void) => {
      const handle = useEffectEvent(handler);
      useEffect(() => {
        const listener = (message: unknown) => handle(message);
        const all = (live.handlers[topic] ??= new Set()).add(listener);
        return () => void all.delete(listener);
      }, [topic]);
    },
  };
});

const say = (topic: string, message: Partial<RideOfferMessage> | Partial<RideStatusMessage>) => act(() => live.handlers[topic]?.forEach((handle) => handle(message)));
const point = { latitude: 28.6, longitude: 77.2 };
const offer = (seconds: number) => ({ bookingId: 5, open: true, pickup: point, destination: point, farePaise: 36600, expiresAt: new Date(Date.now() + seconds * 1000).toISOString() });
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  live.send.mockClear();
  sessionStorage.clear();
  const answers: Record<string, unknown> = {
    'v1/auth/me': { id: 2, email: 'd@example.com', phoneNumber: '+919876543210', roles: ['DRIVER'], permissions: [] },
    'v1/drivers/me': { id: 2, name: 'Ravi', approvalStatus: 'APPROVED', rating: null, car: null, licenseNumber: null, approvalNote: null },
    'location/drivers/me/online': { online: false },
    'location/map/address': [{ name: 'Connaught Place', address: '', location: point }],
    'location/map/route': { meters: 1200, seconds: 300, estimated: false, points: [] },
  };
  vi.stubGlobal('fetch', async (url: string) => json(answers[url.split('?')[0]!.replace('/driver/api/', '')] ?? null));
});
afterEach(cleanup);

const open = async () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  await screen.findByRole('heading', { name: 'You are offline' });
};

test('a driver accepts an offer and hears that another driver was faster', async () => {
  await open();
  say('ride-offers', offer(15));
  fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));
  expect(live.send).toHaveBeenCalledWith('rideResponse', { bookingId: 5, response: true });
  say('ride-offers', { bookingId: 5, open: false });
  expect(screen.getByText(/Another driver got this ride/)).toBeDefined();
  expect(screen.queryByRole('button', { name: /Accept|Waiting/ })).toBeNull();
});

test('an offer goes away without a message when it was not answered in time', async () => {
  await open();
  say('ride-offers', offer(1));
  expect(screen.getByRole('button', { name: 'Accept' })).toBeDefined();
  await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull(), 3000);
  expect(screen.queryByText(/Another driver/)).toBeNull();
});
