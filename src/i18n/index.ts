import { greek } from './el.ts';
import { greekStory } from './elStory.ts';

export const LANGUAGES = { en: 'English', el: 'Ελληνικά' } as const;
export type Language = keyof typeof LANGUAGES;
export const DEFAULT_LANGUAGE: Language = 'en';

const catalogs: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  el: { ...greek, ...greekStory },
};
let language: Language = DEFAULT_LANGUAGE;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value);
}

export function getLanguage(): Language { return language; }

export function setLanguage(next: Language): void {
  language = next;
}

/** English is the source text. Missing translations fall back to that text. */
export function t(message: string, values?: Readonly<Record<string, string | number>>): string {
  const catalog = catalogs[language];
  const text = catalog && Object.hasOwn(catalog, message) ? catalog[message] : message;
  return values ? text.replace(/\{(\w+)\}/g, (key, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : key) : text;
}
