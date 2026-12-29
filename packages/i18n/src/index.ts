import { createElement, Fragment, type ReactNode } from 'react';
import type hi from './hi';

/** The English text is the key, so the code can be read without looking anything up. */
export type Text = keyof typeof hi;

type Names<S> = S extends `${string}{${infer Name}}${infer Rest}` ? Name | Names<Rest> : never;
/** What goes into the {places} of a text. The type check wants all of them. */
type Values<K, V> = [Names<K>] extends [never] ? [] : [values: Record<Names<K>, V>];

/** Each name is written in its own language, so that people find theirs. */
export const LANGUAGES = { en: 'English', hi: 'हिन्दी', ar: 'العربية' };
export type Language = keyof typeof LANGUAGES;

const LOCALES: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN', ar: 'ar-AE' };
const KEY = 'language';

export let language: Language = 'en';
/** For dates, numbers and amounts of money. */
export let locale = LOCALES.en;
/** False in the admin app, which exists in English only. */
export let translated = false;
let texts: Partial<Record<string, string>> = {};

const known = (code: string | null | undefined) => (code && code in LANGUAGES ? (code as Language) : undefined);

/** The language someone chose on this device. */
export const chosenLanguage = () => known(localStorage.getItem(KEY));

/**
 * Loads the texts. This has to end before the app itself is loaded: then every text can be looked up at once,
 * also those outside of components. That is why another language needs a reload.
 */
export async function startLanguage(wanted = chosenLanguage() ?? navigator.languages.map((l) => known(l.split('-')[0])).find(Boolean) ?? 'en') {
  translated = true;
  if (wanted !== 'en') texts = (await (wanted === 'hi' ? import('./hi') : import('./ar'))).default;
  language = wanted;
  locale = LOCALES[wanted];
  document.documentElement.lang = wanted;
  document.documentElement.dir = wanted === 'ar' ? 'rtl' : 'ltr';
}

export function chooseLanguage(wanted: Language) {
  localStorage.setItem(KEY, wanted);
  if (wanted !== language) location.reload();
}

const lookUp = (text: string) => texts[text] ?? text;

/** Keeps a name or a number in Latin letters from mixing up the words around it in Arabic. */
const apart = (value: string | number) => (language === 'ar' ? `\u2068${value}\u2069` : String(value));

/** The text in the language of the person. */
export function t<K extends Text>(text: K, ...[values]: Values<K, string | number>): string {
  return values ? lookUp(text).replace(/\{(\w+)\}/g, (_, name: Names<K>) => apart(values[name])) : lookUp(text);
}

/** The same, for a text with links or other elements in it. */
export function rich<K extends Text>(text: K, values: Record<Names<K>, ReactNode>): ReactNode {
  return lookUp(text).split(/\{(\w+)\}/).map((part, i) => createElement(Fragment, { key: i }, i % 2 ? values[part as Names<K>] : part));
}
