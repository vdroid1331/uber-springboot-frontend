import { ApiError } from '@ride/api';
import { t } from '@ride/i18n';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react';

const BUTTON = {
  primary: 'px-4 bg-accent text-on-accent',
  secondary: 'px-4 border border-line bg-card text-ink',
  danger: 'px-4 bg-danger text-card',
  quiet: 'text-accent underline-offset-4 hover:underline',
};

export function buttonClass(kind: keyof typeof BUTTON = 'primary') {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg font-medium disabled:opacity-60 ${BUTTON[kind]}`;
}

export function Button({ kind = 'primary', busy = false, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof BUTTON; busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={busy || rest.disabled} aria-busy={busy} className={`${buttonClass(kind)} ${className}`}>
      {children}
      {busy && <Spinner />}
    </button>
  );
}

export function Spinner() {
  return <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

export function Loading({ label = t('Loading') }: { label?: string }) {
  return (
    <p role="status" className="flex items-center gap-3 py-6 text-muted">
      <Spinner /> {label}
    </p>
  );
}

const INPUT = 'min-h-11 w-full rounded-lg border border-line bg-card px-3 text-ink aria-invalid:border-danger';

/** A label, an input and its error, connected for screen readers. */
export function Field({ label, hint, error, children, ...input }: { label: string; hint?: string; error?: string; children?: ReactNode } & ComponentProps<'input'>) {
  const id = useId();
  const about = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      {children ? (
        <select id={id} aria-invalid={!!error} aria-describedby={about} className={INPUT} {...(input as unknown as ComponentProps<'select'>)}>{children}</select>
      ) : (
        <input id={id} aria-invalid={!!error} aria-describedby={about} dir={input.type === 'email' || input.type === 'tel' ? 'ltr' : undefined} className={`${INPUT} ${input.type === 'file' ? 'py-2' : ''} rtl:text-right`} {...input} />
      )}
      {error ? <p id={`${id}-error`} className="mt-1 text-sm text-danger">{error}</p> : hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function Card({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-card p-4 ${className}`}>
      {title && <h2 className="mb-3 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error'; children: ReactNode }) {
  const look = { info: 'bg-accent-soft', warn: 'bg-warn-soft', error: 'bg-danger-soft text-danger' }[kind];
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 ${look}`}>{children}</div>;
}

export const errorText = (error: unknown) => (error instanceof ApiError ? error.message : t('Something went wrong. Please try again.'));

/** Shows nothing when there is no error, so it can always be rendered. */
export function ErrorNotice({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <Notice kind="error">
      <p>{errorText(error)}</p>
      {retry && <button type="button" onClick={retry} className="mt-1 font-medium underline">{t('Try again')}</button>}
    </Notice>
  );
}

/** Loading, error and content of something from the server. */
export function Load<T>({ query, children }: { query: { data: T | undefined; error: unknown; refetch: () => unknown }; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  return query.error ? <ErrorNotice error={query.error} retry={() => void query.refetch()} /> : <Loading />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-muted">{children}</div>}
    </div>
  );
}

/** The browser's own dialog keeps the focus inside and closes with Escape. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-xl bg-card p-5 text-ink backdrop:bg-black/50">
      <h2 id={id} className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </dialog>
  );
}

export function Stars({ value, onChange }: { value: number; onChange: (stars: number) => void }) {
  return (
    <fieldset className="flex gap-1">
      <legend className="sr-only">{t('Rating')}</legend>
      {[1, 2, 3, 4, 5].map((stars) => (
        <label key={stars} className={`rounded text-4xl leading-none has-focus-visible:outline-3 has-focus-visible:outline-accent ${stars <= value ? 'text-accent' : 'text-line'}`}>
          <input type="radio" name="rating" className="sr-only" checked={value === stars} onChange={() => onChange(stars)} aria-label={t('{stars} of 5 stars', { stars })} />
          <span aria-hidden>★</span>
        </label>
      ))}
    </fieldset>
  );
}

export const Rating = ({ value }: { value: number | null }) =>
  value === null ? <span className="text-muted">{t('New')}</span> : <span><span aria-hidden>★</span><span className="sr-only">{t('Rating')}</span> {value.toFixed(1)}</span>;

/** A row with a name on the left and a value on the right. */
export function Line({ label, children, strong = false }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${strong ? 'border-t border-line pt-2 text-lg font-semibold' : ''}`}>
      <dt className={strong ? '' : 'text-muted'}>{label}</dt>
      <dd className="text-end tabular-nums">{children}</dd>
    </div>
  );
}
