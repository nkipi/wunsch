import { describe, expect, test } from 'vitest';
import { charsetOf, isPublicAddress, pageUrl, parsePage, sniffImage } from './linkPreview';

describe('which links the server may fetch (#14)', () => {
  test('ordinary shop links, with or without https://', () => {
    expect(pageUrl('https://www.manufactum.de/schal-a123/')?.href).toBe('https://www.manufactum.de/schal-a123/');
    expect(pageUrl('  zalando.de/schal ')?.href).toBe('https://zalando.de/schal');
    expect(pageUrl('http://shop.example.com:80/x')?.href).toBe('http://shop.example.com/x');
    expect(pageUrl('https://93.184.216.34/')).not.toBeNull();
  });

  test.each([
    '',
    'ftp://shop.example.com/',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'https://user:pw@shop.example.com/',
    'https://shop.example.com:8080/',
    'http://localhost/',
    'http://localhost:3000/',
    'http://printer.local/',
    'http://router/',
    'http://metadata.google.internal/',
    'http://127.0.0.1/',
    'http://2130706433/', // 127.0.0.1 written as one number
    'http://0x7f.1/',
    'http://10.0.0.5/',
    'http://169.254.169.254/latest/meta-data/',
    'http://192.168.1.1/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fd00::1]/',
    'http://[fe80::1]/',
  ])('refuses %s', (link) => {
    expect(pageUrl(link)).toBeNull();
  });

  test('public and private addresses', () => {
    for (const ip of ['93.184.216.34', '8.8.8.8', '2a00:1450:4001:82a::200e', '[2606:4700::6810:84e5]', '::ffff:8.8.8.8']) {
      expect(isPublicAddress(ip), ip).toBe(true);
    }
    for (const ip of [
      '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255',
      '192.168.0.1', '192.0.2.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
      '::', '::1', '::ffff:10.0.0.1', '::ffff:7f00:1', '64:ff9b::a00:1', '2002:c0a8:101::1', 'fc00::1', 'fd12:3456::1',
      'fe80::1%en0', 'ff02::1', '2001:db8::1', 'not an ip', '1.2.3', '256.1.1.1',
    ]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });
});

describe('reading a shop page (#14)', () => {
  const url = new URL('https://www.manufactum.de/schal/');

  test('Open Graph tags, with the shop name taken off the title', () => {
    const html = `<html><head>
      <title>Ignored</title>
      <meta property="og:title" content="Merino-Schal, grau | Manufactum">
      <meta property="og:site_name" content="Manufactum">
      <meta content="/img/schal.jpg?w=800&amp;h=800" property="og:image" />
    </head></html>`;
    expect(parsePage(html, url)).toEqual({
      title: 'Merino-Schal, grau',
      site: 'Manufactum',
      image: 'https://www.manufactum.de/img/schal.jpg?w=800&h=800',
    });
  });

  test('a schema.org Product photo wins over a shop logo in og:image', () => {
    const html = `<meta property="og:image" content="https://cdn.shop.de/logo.png">
      <script type="application/ld+json">{"@context":"https://schema.org","@graph":[
        {"@type":"WebSite","name":"Shop"},
        {"@type":["Product"],"name":"Scarf","image":[{"url":"//cdn.shop.de/scarf.jpg"}]}]}</script>`;
    expect(parsePage(html, url).image).toBe('https://cdn.shop.de/scarf.jpg');
  });

  test('falls back to <title> and the host, and decodes entities', () => {
    const html = `<title>
      Schal &amp; M&uuml;tze &#8211; www.example.de</title>`;
    expect(parsePage(html, new URL('https://www.example.de/x'))).toEqual({
      title: 'Schal & Mütze – www.example.de',
      site: 'example.de',
      image: undefined,
    });
  });

  test('the title loses the host name at its end too', () => {
    expect(parsePage('<title>Wool scarf - example.de</title>', new URL('https://example.de/')).title).toBe('Wool scarf');
    expect(parsePage('<title>Pure Merino Schal 27x180 - red at ROECKL</title>', new URL('https://roeckl.com/')).title).toBe(
      'Pure Merino Schal 27x180 - red',
    );
    expect(parsePage('<title>Schal bei OTTO</title>', new URL('https://www.otto.de/')).title).toBe('Schal');
    // Only the shop's own name goes.
    expect(parsePage('<title>Kochbuch von Tim Mälzer</title>', url).title).toBe('Kochbuch von Tim Mälzer');
  });

  test('nothing usable: no title, no photo, no data: URLs, no scripts', () => {
    const html = `<meta property="og:image" content="data:image/png;base64,AAAA">
      <meta property="og:image:secure_url" content="javascript:alert(1)">
      <script type="application/ld+json">{ not json</script>`;
    expect(parsePage(html, url)).toEqual({ title: undefined, site: 'manufactum.de', image: undefined });
  });

  test('long titles are cut, line breaks and tabs become spaces', () => {
    const t = parsePage(`<meta name="twitter:title" content="${'a'.repeat(300)}">`, url).title!;
    expect(t.length).toBe(200);
    expect(t.endsWith('…')).toBe(true);
    expect(parsePage('<title>a\n\tb</title>', url).title).toBe('a b');
  });

  test('charset from the header, then the page, then UTF-8', () => {
    expect(charsetOf('text/html; charset=ISO-8859-1', '<meta charset="utf-8">')).toBe('iso-8859-1');
    expect(charsetOf('text/html', '<meta charset="windows-1252">')).toBe('windows-1252');
    expect(charsetOf('text/html', '<head>')).toBe('utf-8');
  });
});

describe('only real photos are kept (#14)', () => {
  const bytes = (...parts: (number[] | string)[]) =>
    new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)).concat(Array(16).fill(0)));

  test.each([
    [bytes([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    [bytes([0x89], 'PNG\r\n'), 'image/png'],
    [bytes('GIF89a'), 'image/gif'],
    [bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 '), 'image/webp'],
    [bytes([0, 0, 0, 0x1c], 'ftypavif'), 'image/avif'],
    [bytes('<svg xmlns="http://www.w3.org/2000/svg">'), null],
    [bytes('<!doctype html>'), null],
    [new Uint8Array([0xff, 0xd8]), null],
  ])('%#', (b, type) => {
    expect(sniffImage(b)).toBe(type);
  });
});
