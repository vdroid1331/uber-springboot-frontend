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

const OFFLINE = 'No connection. Check your internet and try again.';

let app: AppId = 'rider';
let onSignedOut = () => {};
let refreshing: Promise<boolean> | null = null;

/** Called once, before the app starts. */
export function configureApi(id: AppId, signedOut: () => void) {
  app = id;
  onSignedOut = signedOut;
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
      throw new ApiError(r.status, 'Please try again in a moment.');
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Paths where a 401 means a wrong password, not an old token. */
const isSignIn = (path: string) => path.startsWith('/api/v1/auth/sign') || path === '/api/v1/auth/refresh';

export async function request<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  let response = await send(method, path, body, headers);
  if (response.status === 401 && !isSignIn(path)) {
    if (await refresh()) {
      response = await send(method, path, body, headers);
    }
    if (response.status === 401) {
      onSignedOut();
    }
  }
  const text = await response.text();
  const data: unknown = text && response.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : null;
  if (response.ok) {
    return data as T;
  }
  const problem = data as { detail?: string; errors?: Record<string, string> } | null;
  throw new ApiError(response.status, problem?.detail ?? 'Something went wrong. Please try again.', problem?.errors);
}
