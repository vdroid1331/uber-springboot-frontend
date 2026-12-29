import { api, ApiError, configureApi, type Account, type AppId } from '@ride/api';
import { chooseLanguage, chosenLanguage, language, t, translated, type Language } from '@ride/i18n';
import { Button, ErrorNotice, Loading } from '@ride/ui';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

export const ME = ['me'];
const AccountContext = createContext<Account | null>(null);

/** Sets up server data and sign-in for one app. */
export function createSession(app: AppId) {
  const queries = new QueryClient({
    defaultOptions: {
      // Without a connection people get a message at once. The default would wait silently and send later.
      mutations: { networkMode: 'always' },
      queries: {
        networkMode: 'always',
        staleTime: 10_000,
        // Only what can work a moment later is tried again
        retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
      },
    },
  });
  configureApi(app, () => {
    if (queries.getQueryData(ME)) signedOut(queries);
  });
  return function Session({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queries}>{children}</QueryClientProvider>;
  };
}

/** Nothing of one person may stay for the next. */
function signedOut(queries: QueryClient) {
  queries.setQueryData(ME, null);
  queries.removeQueries({ predicate: (query) => query.queryKey[0] !== ME[0] });
}

export function useMe() {
  return useQuery({
    queryKey: ME,
    staleTime: 60_000,
    queryFn: async (): Promise<Account | null> => {
      try {
        return await api.auth.me();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
}

/** What someone chose on this device counts for their emails too. On a new device they get the language of their account. */
async function agreeOnLanguage(account: Account) {
  if (!translated || account.language === language) return;
  if (chosenLanguage()) await api.auth.setLanguage(language).catch(() => null);
  else chooseLanguage(account.language as Language);
}

/** Loads the account after the cookies are there, which opens the app. */
export function useEnter() {
  const queries = useQueryClient();
  return async () => {
    const account = await api.auth.me();
    await agreeOnLanguage(account);
    queries.setQueryData(ME, account);
  };
}

export function useSignIn() {
  const enter = useEnter();
  return async (email: string, password: string) => {
    await api.auth.signIn(email, password);
    await enter();
  };
}

export function useSignOut() {
  const queries = useQueryClient();
  return async (everywhere = false) => {
    await (everywhere ? api.auth.endAllSessions() : api.auth.signOut());
    signedOut(queries);
  };
}

/** Shows its content to signed-in people only, and brings others back here after they sign in. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe();
  const here = useLocation();
  if (me.data) return <AccountContext value={me.data}>{children}</AccountContext>;
  if (me.data === null) return <Navigate to="/sign-in" replace state={{ from: here.pathname + here.search }} />;
  return (
    <main className="mx-auto max-w-md p-6">
      {me.error ? <><ErrorNotice error={me.error} /><Button className="mt-4" onClick={() => void me.refetch()}>{t('Try again')}</Button></> : <Loading />}
    </main>
  );
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const me = useMe();
  const { state } = useLocation() as { state: { from?: string } | null };
  return me.data ? <Navigate to={state?.from ?? '/'} replace /> : children;
}

export function useAccount(): Account {
  const account = use(AccountContext);
  if (!account) throw new Error('RequireAuth is missing');
  return account;
}
