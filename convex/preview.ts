'use node';
/*
 * Fetches a shop link once, when it is saved, and keeps what the page says
 * about the product: its photo (copied into Convex storage), title and shop
 * name. (#14)
 *
 * The link is whatever a person typed, so the fetch is fenced in: http(s) on
 * the usual ports only, every address it connects to must be on the public
 * internet (checked as the connection is made, so a host name can't switch to
 * a private address in between), at most three redirects, eight seconds per
 * request, 1 MB of page and 5 MB of photo. The photo is only kept if its bytes
 * are a JPEG, PNG, GIF, WebP or AVIF.
 *
 * Node, not the default runtime, because only Node lets us check the address
 * that each connection actually goes to.
 */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import zlib from 'node:zlib';
import { v } from 'convex/values';
import { internalAction } from './_generated/server';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  IMAGE_MAX_BYTES,
  MAX_REDIRECTS,
  PAGE_MAX_BYTES,
  TIMEOUT_MS,
  charsetOf,
  hostName,
  isPublicAddress,
  pageUrl,
  parsePage,
  sniffImage,
  type Found,
} from './linkPreview';

/** Resolves a host name, and refuses it if any of its addresses is not public. */
const publicOnly: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0);
    const list = addresses as dns.LookupAddress[];
    if (!list.length || !list.every((a) => isPublicAddress(a.address))) {
      return callback(new Error(`Refused: ${hostname} is not a public address`), '', 0);
    }
    if (options.all) return (callback as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

type Response = { url: URL; status: number; type: string; location?: string; body: Buffer };

/**
 * One GET request. A body longer than `maxBytes` is cut there when `truncate`
 * is set (a page: the part we need comes first), and refused otherwise (a photo).
 */
function get(url: URL, accept: string, maxBytes: number, truncate: boolean): Promise<Response> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.get(
      url,
      {
        lookup: publicOnly,
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; WunschLinkPreview/1.0)',
          accept,
          'accept-language': 'de,en;q=0.8',
          'accept-encoding': 'gzip, deflate, br',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers['content-type'] ?? '').toLowerCase();
        if (status >= 300 && status < 400) {
          res.resume();
          finish(() => resolve({ url, status, type, location: res.headers.location, body: Buffer.alloc(0) }));
          req.destroy();
          return;
        }
        const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();
        const stream =
          encoding === 'gzip' || encoding === 'x-gzip'
            ? res.pipe(zlib.createGunzip())
            : encoding === 'deflate'
              ? res.pipe(zlib.createInflate())
              : encoding === 'br'
                ? res.pipe(zlib.createBrotliDecompress())
                : res;
        const chunks: Buffer[] = [];
        let size = 0;
        const done = () => finish(() => resolve({ url, status, type, body: Buffer.concat(chunks) }));
        stream.on('data', (chunk: Buffer) => {
          if (settled) return;
          size += chunk.length;
          if (size > maxBytes) {
            if (truncate) {
              chunks.push(chunk.subarray(0, chunk.length - (size - maxBytes)));
              done();
            } else {
              finish(() => reject(new Error('Too large')));
            }
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        stream.on('end', done);
        stream.on('error', (e) => finish(() => reject(e)));
      },
    );
    req.on('error', (e) => finish(() => reject(e)));
    const timer = setTimeout(() => {
      finish(() => reject(new Error('Timed out')));
      req.destroy();
    }, TIMEOUT_MS);
  });
}

/** GET that follows up to three redirects, each checked like the first link. */
async function follow(start: URL, accept: string, maxBytes: number, truncate: boolean): Promise<Response | null> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await get(url, accept, maxBytes, truncate);
    if (res.status < 300 || res.status >= 400) return res.status >= 200 && res.status < 300 ? res : null;
    if (!res.location) return null;
    const next = pageUrl(new URL(res.location, url).href);
    if (!next) return null;
    url = next;
  }
  return null;
}

function decode(body: Buffer, contentType: string): string {
  const charset = charsetOf(contentType, body.subarray(0, 2048).toString('latin1'));
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder('utf-8').decode(body);
  }
}

async function readPage(url: URL): Promise<Found> {
  const res = await follow(url, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', PAGE_MAX_BYTES, true);
  if (!res || !/html|xml/.test(res.type)) return {};
  return parsePage(decode(res.body, res.type), res.url);
}

async function readImage(src: string): Promise<Blob | null> {
  const url = pageUrl(src);
  if (!url) return null;
  const res = await follow(url, 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8', IMAGE_MAX_BYTES, false);
  if (!res) return null;
  const type = sniffImage(res.body);
  return type ? new Blob([new Uint8Array(res.body)], { type }) : null;
}

export const fetchPreview = internalAction({
  args: { wishId: v.id('wishes'), link: v.string(), since: v.number() },
  handler: async (ctx, { wishId, link, since }) => {
    const url = pageUrl(link);
    let found: Found = {};
    let imageId: Id<'_storage'> | undefined;
    if (url) {
      try {
        found = await readPage(url);
      } catch (e) {
        // Shops that refuse automated requests, time out or don't exist: the plain link stays.
        console.log(`No preview for ${url.host}: ${(e as Error).message}`);
      }
      if (found.image) {
        try {
          const blob = await readImage(found.image);
          if (blob) imageId = await ctx.storage.store(blob);
        } catch (e) {
          console.log(`No photo for ${url.host}: ${(e as Error).message}`);
        }
      }
    }
    await ctx.runMutation(internal.data.savePreview, {
      wishId,
      link,
      since,
      title: found.title,
      site: found.site ?? (url ? hostName(url) : undefined),
      imageId,
    });
    return null;
  },
});
