// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import ar from './ar';
import hi from './hi';

const places = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();

test('a translation has the same places for names and numbers as the English text', () => {
  for (const [text, translation] of [...Object.entries(hi), ...Object.entries(ar)]) expect(places(translation), text).toEqual(places(text));
});

test('every text is used somewhere', () => {
  const root = `${process.cwd()}/../../`; // tests run in their package
  const code = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((f) => /^(apps|packages)\/\w+\/src\/.*\.tsx?$/.test(f) && !f.includes('.test.') && !f.startsWith('packages/i18n/'))
    .map((f) => readFileSync(root + f, 'utf8')).join('\n');
  expect(Object.keys(hi).filter((text) => !code.includes(`'${text.replaceAll("'", "\\'")}'`))).toEqual([]);
});

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});
const start = async (browser: string[]) => {
  vi.stubGlobal('navigator', { languages: browser });
  const i18n = await import('./index');
  await i18n.startLanguage();
  return i18n;
};

test('the browser decides until someone chooses', async () => {
  expect((await start(['fr-FR', 'hi-IN', 'en-IN'])).t('Sign in')).toBe('साइन इन');
  vi.resetModules();
  localStorage.setItem('language', 'en');
  expect((await start(['hi-IN'])).t('Sign in')).toBe('Sign in');
  vi.resetModules();
  localStorage.setItem('language', 'xx');
  expect((await start(['fr-FR'])).language).toBe('en');
});

test('Arabic goes from right to left and keeps values apart', async () => {
  const { t, rich, locale } = await start(['ar']);
  expect(document.documentElement).toMatchObject({ lang: 'ar', dir: 'rtl' });
  expect(t('Pay {amount}', { amount: '₹5' })).toBe('دفع \u2068₹5\u2069');
  expect(rich('Call {name}', { name: 'x' })).toHaveLength(3);
  expect(new Intl.NumberFormat(locale).format(12)).toBe('12');
});
