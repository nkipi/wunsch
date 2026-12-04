import { describe, expect, test } from 'vitest';
import { FALLBACK_LANG, detectLang } from './i18n';

describe('detectLang', () => {
  test('a regional variant counts as its main language', () => {
    expect(detectLang(['de-CH'])).toBe('de');
    expect(detectLang(['en-GB', 'de'])).toBe('en');
  });

  test('picks the first supported language further down the list', () => {
    expect(detectLang(['fr', 'de'])).toBe('de');
    expect(detectLang(['fr-FR', 'it', 'EN-us', 'de'])).toBe('en');
  });

  test('uses the same fallback when nothing matches or the list is empty', () => {
    expect(detectLang(['fr', 'it'])).toBe(FALLBACK_LANG);
    expect(detectLang([])).toBe(FALLBACK_LANG);
  });
});
