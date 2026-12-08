import { describe, expect, test } from 'vitest';
import { dayAndMonth, deviceLabel, timeAgo } from './device';

describe('deviceLabel', () => {
  test('names common phones, tablets and computers with their browser', () => {
    expect(
      deviceLabel(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('iPhone · Safari');
    expect(
      deviceLabel(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('iPhone · Chrome');
    expect(
      deviceLabel(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe('Mac · Chrome');
    expect(
      deviceLabel(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      ),
    ).toBe('Windows · Edge');
    expect(deviceLabel('Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0')).toBe('Android · Firefox');
    expect(
      deviceLabel(
        'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Android · Samsung Internet');
  });

  test('an iPad says it is a Mac, but has a touch screen', () => {
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
    expect(deviceLabel(ua, 0)).toBe('Mac · Safari');
    expect(deviceLabel(ua, 5)).toBe('iPad · Safari');
  });

  test('the app on the home screen is called App, and unknown browsers give what is known', () => {
    expect(
      deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 0, true),
    ).toBe('iPhone · App');
    expect(deviceLabel('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Linux');
    expect(deviceLabel('')).toBe('');
  });
});

describe('timeAgo', () => {
  const now = new Date(2026, 11, 8, 9, 0).getTime();
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();

  test('counts calendar days, then weeks, months and years', () => {
    expect(timeAgo(at(2026, 11, 8, 1), now, 'en')).toBe('today');
    expect(timeAgo(at(2026, 11, 7, 23), now, 'en')).toBe('yesterday');
    expect(timeAgo(at(2026, 11, 5), now, 'en')).toBe('3 days ago');
    expect(timeAgo(at(2026, 10, 30), now, 'en')).toBe('1 week ago');
    expect(timeAgo(at(2026, 10, 17), now, 'en')).toBe('3 weeks ago');
    expect(timeAgo(at(2026, 8, 1), now, 'en')).toBe('3 months ago');
    expect(timeAgo(at(2024, 11, 1), now, 'en')).toBe('2 years ago');
  });

  test('in German', () => {
    expect(timeAgo(at(2026, 11, 8), now, 'de')).toBe('heute');
    expect(timeAgo(at(2026, 11, 7), now, 'de')).toBe('gestern');
    expect(timeAgo(at(2026, 10, 17), now, 'de')).toBe('vor 3 Wochen');
  });

  test('a clock a little ahead never makes it the future', () => {
    expect(timeAgo(now + 60_000, now, 'en')).toBe('today');
  });
});

test('dayAndMonth', () => {
  const t = new Date(2026, 11, 9).getTime();
  expect(dayAndMonth(t, 'en')).toBe('9 December');
  expect(dayAndMonth(t, 'de')).toBe('9. Dezember');
});
