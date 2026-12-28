import { beforeEach, expect, test, vi } from 'vitest';
import { api, ApiError, configureApi } from './index';

const signedOut = vi.fn();
const calls: { method: string; path: string; headers: Record<string, string> }[] = [];
let answer: (path: string, count: number) => Response;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  calls.length = 0;
  signedOut.mockClear();
  configureApi('rider', signedOut);
  document.cookie = 'rider_csrf=token-1';
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    calls.push({ method: init.method ?? 'GET', path, headers: init.headers as Record<string, string> });
    return answer(path, calls.filter((c) => c.path === path).length);
  });
});

test('renews an old token once for several requests, then repeats them', async () => {
  answer = (path, count) => (path.endsWith('/refresh') ? new Response(null, { status: 204 }) : count === 1 ? json(401, {}) : json(200, { path }));
  await Promise.all([api.rider.get(), api.rides.list(0)]);
  expect(calls.filter((c) => c.path.endsWith('/refresh'))).toHaveLength(1);
  expect(calls).toHaveLength(5);
  expect(signedOut).not.toHaveBeenCalled();
});

test('signs out when the session is over, but not when the server has a problem', async () => {
  answer = (path) => (path.endsWith('/refresh') ? new Response(null, { status: 503 }) : json(401, {}));
  await expect(api.rider.get()).rejects.toMatchObject({ status: 503 });
  expect(signedOut).not.toHaveBeenCalled();
  answer = () => json(401, { detail: 'Sign in to continue.' });
  await expect(api.rider.get()).rejects.toMatchObject({ status: 401 });
  expect(signedOut).toHaveBeenCalledOnce();
});

test('a wrong password does not renew the token', async () => {
  answer = () => json(401, { detail: 'Wrong email or password.' });
  await expect(api.auth.signIn('a@example.com', 'x')).rejects.toThrow('Wrong email or password.');
  expect(calls).toHaveLength(1);
});

test('changes repeat the CSRF cookie, and errors keep the text for each field', async () => {
  answer = () => json(400, { detail: 'Invalid', errors: { name: 'must not be blank' } });
  const error = await api.rider.save('').catch((e: unknown) => e);
  expect(calls[0]?.headers['X-CSRF-Token']).toBe('token-1');
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).errors.name).toBe('must not be blank');
});

test('no connection has its own message', async () => {
  answer = () => {
    throw new TypeError('Failed to fetch');
  };
  await expect(api.rider.get()).rejects.toMatchObject({ status: 0 });
});
