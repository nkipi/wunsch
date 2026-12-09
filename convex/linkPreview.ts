/*
 * The parts of a shop link preview that need no network (#14): which addresses
 * the server may fetch, reading the photo, title and shop name out of a page,
 * and telling a real image from anything else. `preview.ts` does the fetching.
 *
 * The server fetches whatever link a person types, so everything here assumes
 * the link, the page and the photo are hostile.
 */

/** Pages and photos are only fetched from these, on their usual ports. */
const PORTS: Record<string, string> = { 'http:': '80', 'https:': '443' };

/** Never more than this many redirects from the link to the page, or to the photo. */
export const MAX_REDIRECTS = 3;
/** Each request gives up after this long. */
export const TIMEOUT_MS = 8000;
/** Enough for any page's head and the product data in its body; the rest is not read. */
export const PAGE_MAX_BYTES = 1_000_000;
/** A larger photo is not copied. A typical shop photo is 50 to 300 KB. */
export const IMAGE_MAX_BYTES = 5_000_000;

const TITLE_MAX = 200;
const SITE_MAX = 80;

/**
 * The URL to fetch for what a person typed as a shop link, or null if it must
 * not be fetched: not http(s), a user name or password in it, an unusual port,
 * or a host that is plainly local or private. A host name can still resolve to
 * a private address; `preview.ts` checks every address it connects to.
 */
export function pageUrl(link: string): URL | null {
  const v = link.trim();
  if (!v) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  if (!(u.protocol in PORTS)) return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== PORTS[u.protocol]) return null;
  const host = u.hostname.toLowerCase();
  // The URL parser already turned shorthand like http://2130706433 into 127.0.0.1.
  if (isIpLiteral(host)) return isPublicAddress(host) ? u : null;
  if (!host.includes('.')) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|home\.arpa)$/.test(host)) return null;
  return u;
}

const isIpLiteral = (host: string) => host.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(host);

function v4Parts(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

function isPublicV4([a, b, c]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127) return false; // "this" network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false; // private
  if (a === 192 && b === 168) return false; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // protocol assignments, documentation
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51 && c === 100) return false; // documentation
  if (a === 203 && b === 0 && c === 113) return false; // documentation
  return a < 224; // multicast and reserved
}

/** The eight 16-bit groups of an IPv6 address, or null if it is not one. */
function v6Groups(ip: string): number[] | null {
  let s = ip;
  // An IPv4 address at the end ("::ffff:10.0.0.1") counts as two groups.
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (tail) {
    const p = v4Parts(tail[1]);
    if (!p) return null;
    s = s.slice(0, -tail[1].length) + `${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const part = (h: string) => (h ? h.split(':') : []);
  const head = part(halves[0]);
  const rest = halves.length === 2 ? part(halves[1]) : [];
  const fill = 8 - head.length - rest.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  const groups = [...head, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...rest];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

/**
 * False for loopback, private, link-local, shared, documentation, multicast and
 * other addresses that are not on the public internet, in IPv4 and IPv6 (with
 * or without brackets), and for anything that is not an IP address at all.
 */
export function isPublicAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '').replace(/%.*$/, '').toLowerCase();
  const p4 = v4Parts(ip);
  if (p4) return isPublicV4(p4);
  const g = v6Groups(ip);
  if (!g) return false;
  const embedded = () => [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255];
  if (g.slice(0, 5).every((x) => x === 0)) {
    // ::ffff:a.b.c.d is an IPv4 address; ::, ::1 and ::a.b.c.d are never public.
    return g[5] === 0xffff ? isPublicV4(embedded()) : false;
  }
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return isPublicV4(embedded()); // NAT64
  if (g[0] === 0x2002) return isPublicV4([g[1] >> 8, g[1] & 255, g[2] >> 8, g[2] & 255]); // 6to4
  if ((g[0] & 0xfe00) === 0xfc00) return false; // unique local
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return false; // link-local, site-local
  if (g[0] >= 0xff00) return false; // multicast
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] === 0)) return false; // documentation, Teredo
  return true;
}

/** The shop's name when the page doesn't give one: its host without "www.". */
export const hostName = (u: URL) => u.hostname.replace(/^www\./i, '');

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  eacute: 'é', egrave: 'è', euro: '€', ndash: '–', mdash: '—', hellip: '…',
  laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  reg: '®', trade: '™', copy: '©', middot: '·', bull: '•',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[e] ?? whole;
  });
}

/** Plain, single-line text of at most `max` characters, or undefined if nothing is left. */
function tidy(s: string | undefined, max: number): string | undefined {
  if (!s) return undefined;
  const t = decodeEntities(s)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return undefined;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-z_:][-a-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
    const key = m[1].toLowerCase();
    if (!(key in out)) out[key] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

/** An absolute http(s) URL for `src` on the page at `base`, or undefined. */
function absolute(src: unknown, base: URL): string | undefined {
  if (typeof src !== 'string') return undefined;
  const v = decodeEntities(src.trim());
  if (!v || v.startsWith('data:')) return undefined;
  try {
    const u = new URL(v, base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** The first image of a schema.org Product in the page's JSON-LD, which shops fill in for search engines. */
function productImage(html: string): unknown {
  const pick = (img: unknown): unknown => {
    if (Array.isArray(img)) return pick(img[0]);
    if (img && typeof img === 'object') return (img as Record<string, unknown>).url ?? (img as Record<string, unknown>).contentUrl;
    return img;
  };
  const find = (node: unknown, depth: number): unknown => {
    if (!node || typeof node !== 'object' || depth > 6) return undefined;
    if (Array.isArray(node)) {
      for (const n of node) {
        const hit = find(n, depth + 1);
        if (hit) return hit;
      }
      return undefined;
    }
    const o = node as Record<string, unknown>;
    const type = o['@type'];
    const isProduct = type === 'Product' || (Array.isArray(type) && type.includes('Product'));
    if (isProduct && o.image) return pick(o.image);
    return find(o['@graph'], depth + 1) ?? find(o.mainEntity, depth + 1);
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const hit = find(JSON.parse(m[1]), 0);
      if (hit) return hit;
    } catch {
      // Broken JSON-LD is common; try the next block.
    }
  }
  return undefined;
}

/**
 * Drops the shop's name from the end of a page title: "Merino scarf | Manufactum",
 * "Merino scarf at ROECKL" and "Schal bei Otto" all become the product alone.
 */
function withoutSite(title: string, site: string, host: string): string {
  const names = [site, host, host.replace(/\.[a-z]+$/i, '')].map((n) => n.toLowerCase());
  for (const pattern of [/^(.+?)\s+[|\-–—:·•]\s+([^|\-–—:·•]+)$/, /^(.+?)\s+(?:at|bei|on|auf)\s+(\S+)$/i]) {
    const m = pattern.exec(title);
    if (m && names.includes(m[2].trim().toLowerCase())) return m[1].trim();
  }
  return title;
}

export type Found = { title?: string; site?: string; image?: string };

/**
 * What a shop page says about itself: the product photo (schema.org Product,
 * then Open Graph, then Twitter), the page title (Open Graph, Twitter, then
 * <title>) without the shop's name at the end, and the shop's name (Open Graph,
 * then the host). Everything comes back as plain text or an absolute URL.
 */
export function parsePage(html: string, url: URL): Found {
  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? '').toLowerCase();
    if (key && a.content !== undefined && !(key in meta)) meta[key] = a.content;
  }
  let imageLink: string | undefined;
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    if ((a.rel ?? '').toLowerCase() === 'image_src') {
      imageLink = a.href;
      break;
    }
  }
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];

  const host = hostName(url);
  const site = tidy(meta['og:site_name'], SITE_MAX) ?? host;
  const rawTitle = tidy(meta['og:title'] ?? meta['twitter:title'] ?? titleTag, TITLE_MAX);
  const title = rawTitle && withoutSite(rawTitle, site, host);
  const image = [
    productImage(html),
    meta['og:image:secure_url'],
    meta['og:image'],
    meta['og:image:url'],
    meta['twitter:image'],
    meta['twitter:image:src'],
    meta.image,
    imageLink,
  ]
    .map((src) => absolute(src, url))
    .find(Boolean);
  return { title: title || undefined, site, image };
}

/** The charset a page is in, from its Content-Type header or its <meta charset>. */
export function charsetOf(contentType: string, head: string): string {
  const fromHeader = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1];
  const fromMeta = /<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1];
  return (fromHeader ?? fromMeta ?? 'utf-8').toLowerCase();
}

/**
 * The image type that the bytes themselves show, or null if they are not a
 * photo we keep. The shop's Content-Type is not trusted, and SVG is never
 * kept: it can carry scripts.
 */
export function sniffImage(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'image/avif' | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'GIF8') return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp' && /^avi[fs]$/.test(ascii(8, 12))) return 'image/avif';
  return null;
}
