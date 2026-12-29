import type { RideOfferMessage, RideStatusMessage, SupportChatMessage } from '@ride/api';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';
import { Busy, whereIs } from './Demand';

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

const say = (topic: string, message: Partial<RideOfferMessage> | Partial<RideStatusMessage> | Partial<SupportChatMessage>) => act(() => live.handlers[topic]?.forEach((handle) => handle(message)));
const point = { latitude: 28.6, longitude: 77.2 };
const offer = (seconds: number) => ({ bookingId: 5, open: true, pickup: point, destination: point, farePaise: 36600, expiresAt: new Date(Date.now() + seconds * 1000).toISOString() });
let answers: Record<string, unknown>;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  live.send.mockClear();
  sessionStorage.clear();
  answers = {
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

test('the help chat says that an AI answers, shows its answer while it is written, and ignores the chat of the other app', async () => {
  const question = { id: 1, sender: 'USER', body: 'How do I get paid?', createdAt: '2026-12-01T10:00:00Z' };
  answers['v1/support/articles'] = [{ title: 'What is a commission?', body: 'A part of each fare.' }];
  answers['v1/support/chat'] = { conversationId: 9, status: 'ASSISTANT', assistant: true, answering: true, messages: [question], tickets: [] };
  await open();
  fireEvent.click(screen.getByRole('link', { name: 'Help' }));
  expect(await screen.findByText(/An AI assistant answers first and can be wrong/)).toBeDefined();
  expect(await screen.findByText('A part of each fare.')).toBeDefined();
  expect(screen.getByText('Looking into it')).toBeDefined();
  const event = { conversationId: 9, status: 'ASSISTANT', sender: 'ASSISTANT', at: '2026-12-01T10:00:05Z' } as const;
  say('support-chat', { ...event, conversationId: 8, messageId: null, body: 'For a rider' });
  expect(screen.queryByText('For a rider')).toBeNull();
  say('support-chat', { ...event, messageId: null, body: 'Every week' });
  expect(screen.getByText('Every week')).toBeDefined();
  const body = 'Every week. <a href="https://evil.example">Click</a>';
  answers['v1/support/chat'] = { conversationId: 9, status: 'ASSISTANT', assistant: true, answering: false, messages: [question, { id: 2, sender: 'ASSISTANT', body, createdAt: event.at }], tickets: [] };
  say('support-chat', { ...event, messageId: 2, body });
  expect(screen.getAllByText(body)).toHaveLength(1);
  expect(screen.queryByText('Every week')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Click' })).toBeNull();
});

test('drivers who are online read where most riders wait', async () => {
  const cell = (latitude: number, longitude: number) => ({ latitude, longitude, size: 0.02, level: 3 as const });
  expect(whereIs(cell(28.59, 77.19), point)).toBe('Right where you are');
  expect(whereIs(cell(28.69, 77.19), point)).toBe('11.1 km to the north');
  expect(whereIs(cell(28.59, 77.29), point)).toBe('9.8 km to the east');
  expect(whereIs(cell(28.54, 77.13), point)).toMatch(/to the south-west$/);
  expect(whereIs(cell(28.64, 77.13), point)).toMatch(/to the north-west$/);
  const { rerender } = render(<Busy cells={[]} position={point} />);
  expect(screen.getByText('No busy places near you right now.')).toBeDefined();
  rerender(<Busy cells={[cell(28.69, 77.19), cell(28.59, 77.19)]} position={point} />);
  expect(screen.getByText('Busiest place: 11.1 km to the north')).toBeDefined();
});
