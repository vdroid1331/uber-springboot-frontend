import { language, t } from '@ride/i18n';

export type AppId = 'rider' | 'driver' | 'admin';

/** What went wrong, in words that can be shown. {@link errors} has one text per form field. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const OFFLINE = t('No connection. Check your internet and try again.');

let app: AppId = 'rider';
let onSignedOut = () => {};
let refreshing: Promise<boolean> | null = null;
let askForCode: (() => Promise<boolean>) | null = null;
let asking: Promise<boolean> | null = null;

/** Called once, before the app starts. */
export function configureApi(id: AppId, signedOut: () => void) {
  app = id;
  onSignedOut = signedOut;
}

/**
 * Some things staff do need a fresh code from their authenticator app. The handler asks for it and returns whether it was right.
 * The request is then sent again.
 */
export function onCodeNeeded(handler: (() => Promise<boolean>) | null) {
  askForCode = handler;
}

export const appPath = () => `/${app}`;

const cookie = (name: string) => document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

async function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
  const change = method !== 'GET';
  if (change && !cookie(`${app}_csrf`)) {
    await fetch(`/${app}/api/v1/auth/me`).catch(() => null); // any answer sets the cookie
  }
  const json = body !== undefined && !(body instanceof FormData);
  try {
    return await fetch(`/${app}${path}`, {
      method,
      body: json ? JSON.stringify(body) : (body as FormData | undefined),
      headers: {
        'Accept-Language': language,
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...(change ? { 'X-CSRF-Token': cookie(`${app}_csrf`) ?? '' } : {}),
        ...headers,
      },
    });
  } catch {
    throw new ApiError(0, OFFLINE);
  }
}

/** Several requests can fail at once, but the token is renewed only once. Returns false when the session is over. */
function refresh(): Promise<boolean> {
  refreshing ??= send('POST', '/api/v1/auth/refresh')
    .then((r) => {
      if (r.ok) return true;
      if (r.status === 401) return false;
      throw new ApiError(r.status, t('Please try again in a moment.'));
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Asks once, however many requests wait for it. */
function confirmCode(): Promise<boolean> {
  asking ??= (askForCode?.() ?? Promise.resolve(false)).finally(() => {
    asking = null;
  });
  return asking;
}

type Problem = { detail?: string; code?: string; errors?: Record<string, string> } | null;

const isJson = (response: Response) => response.headers.get('Content-Type')?.includes('json');

/** Paths where a 401 means a wrong password, not an old token. */
const isSignIn = (path: string) => path.startsWith('/api/v1/auth/sign') || path === '/api/v1/auth/refresh';

/** Returns the answer if it is a good one. */
async function answer(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response> {
  let response = await send(method, path, body, headers);
  if (response.status === 401 && !isSignIn(path)) {
    if (await refresh()) {
      response = await send(method, path, body, headers);
    }
    if (response.status === 401) {
      onSignedOut();
    }
  }
  if (response.ok) return response;
  const problem = (isJson(response) ? await response.json().catch(() => null) : null) as Problem;
  if (problem?.code === 'SECOND_FACTOR_NEEDED' && (await confirmCode())) {
    return answer(method, path, body, headers);
  }
  throw new ApiError(response.status, problem?.detail ?? t('Something went wrong. Please try again.'), problem?.errors);
}

export async function request<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  const response = await answer(method, path, body, headers);
  const text = await response.text();
  return (text && isJson(response) ? JSON.parse(text) : null) as T;
}

/** Saves a file from the server on the device. */
export async function download(path: string) {
  const response = await answer('GET', path);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await response.blob());
  link.download = /filename="?([^";]+)/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'export.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
