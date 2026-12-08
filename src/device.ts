/*
 * How a device names itself in Profile → Your devices, and how long ago it was
 * last used. Only the person themselves ever sees these. (#1)
 */
import type { Lang } from './i18n';

/**
 * "iPhone · Safari", "Mac · Chrome", "Android · Firefox". Brand names, so the
 * same in both languages; the app shows its own "A device" when it is empty.
 * `standalone` is the app opened from the home screen, which has no browser
 * name in it on iPhones.
 */
export function deviceLabel(ua: string, touchPoints = 0, standalone = false): string {
  const device = /iPhone|iPod/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /CrOS/.test(ua)
          ? 'Chromebook'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'Mac'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Linux/.test(ua)
                ? 'Linux'
                : '';
  const browser = standalone
    ? 'App'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /EdgA?\/|EdgiOS/.test(ua)
        ? 'Edge'
        : /OPR\/|OPiOS/.test(ua)
          ? 'Opera'
          : /Firefox\/|FxiOS/.test(ua)
            ? 'Firefox'
            : /Chrome\/|CriOS/.test(ua)
              ? 'Chrome'
              : /Safari\//.test(ua)
                ? 'Safari'
                : '';
  return [device, browser].filter(Boolean).join(' · ');
}

/** This device's label, from the browser it runs in. */
export function thisDeviceLabel(): string {
  if (typeof navigator === 'undefined') return '';
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
  return deviceLabel(navigator.userAgent, navigator.maxTouchPoints ?? 0, standalone);
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * "today", "yesterday", "3 days ago", "2 weeks ago", "5 months ago" (German:
 * "heute", "gestern", "vor 3 Tagen"…), counted in calendar days.
 */
export function timeAgo(then: number, now: number, lang: Lang): string {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((start(now) - start(then)) / DAY));
  if (days < 7) return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-days, 'day');
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'always' });
  if (days < 30) return rtf.format(-Math.floor(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.floor(days / 30), 'month');
  return rtf.format(-Math.floor(days / 365), 'year');
}

/** "9 December" / "9. Dezember". */
export const dayAndMonth = (t: number, lang: Lang) =>
  new Date(t).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long' });
