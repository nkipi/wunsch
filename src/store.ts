/*
 * Data layer. People, wishes, groups and claims live in Convex (see `convex/`),
 * so the same person can use Wunsch on several devices.
 *
 * There are no passwords. Each device keeps a long random token of its own in
 * localStorage and sends it with every call; the server keeps only a hash of
 * it and works out who you are from that. "Use on another device" in Profile
 * shows a short link: a phone that opens it makes a token of its own and is
 * signed in as the same person. Profile lists these devices, and each can be
 * signed out on its own. (#31, #1, #7)
 *
 * The screens only talk to the functions exported here. The "owner never sees
 * claims" rule is enforced on the server (`convex/data.ts`): claims on your own
 * wishes are never sent to your device. `claimFor` below only shapes the UI.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { ConvexReactClient, useQuery } from 'convex/react';
import type { OptimisticLocalStore } from 'convex/browser';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import { detectLang, isLang, type Lang } from './i18n';
import { thisDeviceLabel } from './device';
import { colorFor, groupShade } from './palette';

export type Person = { id: string; name: string; color?: string; demo?: boolean };
export type Wish = {
  id: string;
  ownerId: string;
  title: string;
  details: string;
  link: string;
  /**
   * The wish's photo: the owner's own (`own`), or the one copied from the shop
   * link's page on the server. Null if there is neither, or while the shop is
   * still being asked. (#14)
   */
  photo: { url: string; own: boolean } | null;
  /**
   * Only for the owner: the shop is being asked for its photo, or it sent
   * none the last time. Null otherwise. (#14)
   */
  shopPhoto: 'asking' | 'nothing' | null;
  createdAt: number;
  /**
   * The owner deleted it after I promised it. Only ever sent to the giver;
   * it stays until they let it go.
   */
  deleted: boolean;
  /**
   * The owner marked it as received. Sent to the owner, for their "Received"
   * section, and to whoever promised it; nobody else sees it any more. (#34)
   */
  received: boolean;
};
export type Group = { id: string; name: string; code: string; memberIds: string[]; color?: string };

export type State = {
  /** False while the first answer from the server is still on its way. */
  ready: boolean;
  me: string | null;
  lang: Lang;
  people: Record<string, Person>;
  wishes: Wish[];
  groups: Group[];
  /**
   * wishId -> personId of the giver, or null when the giver is in none of my
   * groups (the wish is taken, but I don't learn by whom). Never includes
   * claims on my own wishes.
   */
  claims: Record<string, string | null>;
};

// ---------- the Convex connection ----------

const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
if (!url) {
  throw new Error('VITE_CONVEX_URL is not set. Run `npx convex dev` once, or add it to your hosting settings.');
}
export const convex = new ConvexReactClient(url);

// ---------- what this device remembers ----------

type Local = {
  /** Language before sign-in, and a cache of the person's saved language for the next start. */
  lang: Lang;
  /** Token of the person using this device right now. */
  token: string | null;
  /**
   * Prototype only: personId -> token for everyone who has been signed in on
   * this device (demo people too), for "View as". Always empty in production,
   * so a shared family computer never keeps anyone's token but the current one.
   */
  accounts: Record<string, string>;
  /**
   * This device was signed out from another one (Profile → Your devices), so
   * the start screen says so instead of greeting a new person. Cleared once
   * the device is signed in again.
   */
  signedOut?: boolean;
};

const KEY = 'wunsch:device:v1';

/** Adds a token to `accounts`, except in production, where nothing is kept. */
const remember = (accounts: Record<string, string>, id: string, t: string) =>
  __SHOW_PROTOTYPE_TOOLS__ ? { ...accounts, [id]: t } : {};

function saveLocal(l: Local) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}

function loadLocal(): Local {
  const fresh: Local = { lang: detectLang(), token: null, accounts: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved: Local = { ...fresh, ...JSON.parse(raw) };
      if (!isLang(saved.lang)) saved.lang = fresh.lang;
      // Older versions kept everyone's token in production too: forget them now.
      if (!__SHOW_PROTOTYPE_TOOLS__ && Object.keys(saved.accounts).length > 0) {
        saved.accounts = {};
        saveLocal(saved);
      }
      return saved;
    }
  } catch {
    /* storage unavailable: start fresh */
  }
  return fresh;
}

let local: Local = loadLocal();
const listeners = new Set<() => void>();

function commitLocal(next: Local) {
  local = next;
  saveLocal(local);
  document.documentElement.lang = local.lang;
  listeners.forEach((l) => l());
}

document.documentElement.lang = local.lang;

/**
 * Another tab of this browser changed who is signed in, for example by
 * opening someone's "use on another device" link. Follow it here too, so a
 * tab left open doesn't keep showing the previous person. A page that belongs
 * to that person (their wish, someone in their group) may mean nothing to the
 * new one, so a tab that switches people starts again from the wish list.
 */
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  const next = loadLocal();
  const switched = !!next.token && next.token !== local.token;
  local = next;
  document.documentElement.lang = local.lang;
  listeners.forEach((l) => l());
  if (switched) location.hash = '#/wishes';
});

function useLocal(): Local {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => local,
  );
}

/** 32 random bytes, hex. Long enough that nobody can guess it. */
function createToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const EMPTY: Pick<State, 'people' | 'wishes' | 'groups' | 'claims'> = {
  people: {},
  wishes: [],
  groups: [],
  claims: {},
};

export function useStore(): State {
  const l = useLocal();
  const data = useQuery(api.data.snapshot, l.token ? { token: l.token } : 'skip');
  // Once signed in, the language saved on the person wins over this device's guess.
  const saved = data?.lang ?? null;
  useEffect(() => {
    if (saved && saved !== local.lang) commitLocal({ ...local, lang: saved });
  }, [saved]);
  // The server no longer knows this device's token: it was signed out.
  const gone = !!l.token && data === null;
  useEffect(() => {
    if (gone) forgetDevice(l.token!);
  }, [gone, l.token]);
  useEffect(() => {
    if (l.token) openDevice(l.token);
  }, [l.token]);
  if (!l.token) return { ready: true, me: null, lang: l.lang, ...EMPTY };
  if (data === undefined) return { ready: false, me: null, lang: l.lang, ...EMPTY };
  if (data === null) return { ready: true, me: null, lang: l.lang, ...EMPTY };
  const { lang, ...rest } = data;
  return { ready: true, ...rest, lang: lang ?? l.lang };
}

/** The group behind an invite code: undefined while loading, null if the code is unknown. */
export function useInvite(code: string | undefined) {
  return useQuery(api.data.inviteByCode, code ? { code } : 'skip');
}

/** Forgets a token the server no longer knows, and remembers to say why on the start screen. */
function forgetDevice(t: string) {
  if (local.token !== t) return;
  const accounts = Object.fromEntries(Object.entries(local.accounts).filter(([, v]) => v !== t));
  commitLocal({ ...local, token: null, accounts, signedOut: true });
}

const opened = new Set<string>();

/**
 * Once per token and visit: tells the server this device is in use. A device
 * still on the token it shared with the person's other devices before #31
 * gets a token of its own here and keeps that from now on.
 */
async function openDevice(t: string) {
  if (opened.has(t)) return;
  opened.add(t);
  const newToken = createToken();
  try {
    const kept = await convex.mutation(api.data.openDevice, { token: t, newToken, label: thisDeviceLabel() });
    if (kept && kept !== t && local.token === t) {
      opened.add(kept);
      const accounts = Object.fromEntries(
        Object.entries(local.accounts).map(([id, v]) => [id, v === t ? kept : v]),
      );
      commitLocal({ ...local, token: kept, accounts });
    }
  } catch {
    // Offline or an older backend: try again on the next visit.
    opened.delete(t);
  }
}

/** Whether this device was signed out from another one; see `Local.signedOut`. */
export function useSignedOut(): boolean {
  return useLocal().signedOut === true;
}

const token = () => {
  if (!local.token) throw new Error('Not signed in');
  return local.token;
};

// ---------- reads ----------

export const me = (s: State) => (s.me ? s.people[s.me] : null);

export const personColor = (p: Person) => p.color ?? colorFor(p.id);
/** A group's pale colour (step 50) for its card and page; older colours keep their hue. */
export const groupColor = (g: Group) => groupShade(g.color, g.id);

/** Includes wishes the owner deleted or received after I promised them (see `Wish.deleted`, `Wish.received`). */
export const wishesOf = (s: State, ownerId: string) =>
  s.wishes.filter((w) => w.ownerId === ownerId).sort((a, b) => a.createdAt - b.createdAt);

/** The wishes still on the owner's list, for counts. */
export const liveWishCount = (s: State, ownerId: string) =>
  s.wishes.filter((w) => w.ownerId === ownerId && !w.deleted && !w.received).length;

export const groupsOf = (s: State, personId: string) =>
  s.groups.filter((g) => g.memberIds.includes(personId));

/**
 * Whether this wish is taken, as seen by `viewerId`, and by whom. `giver` is
 * null when the giver is in none of the viewer's groups. The owner always gets
 * null, because claims on their own wishes are never sent to them.
 */
export function claimFor(s: State, wish: Wish, viewerId: string): { giver: Person | null } | null {
  if (wish.ownerId === viewerId || !(wish.id in s.claims)) return null;
  const giverId = s.claims[wish.id];
  return { giver: giverId ? s.people[giverId] ?? null : null };
}

/** Can `viewerId` see `ownerId`'s list? Only if they share a group. */
export const sharesGroup = (s: State, viewerId: string, ownerId: string) =>
  s.groups.some((g) => g.memberIds.includes(viewerId) && g.memberIds.includes(ownerId));

const LINK_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function newLinkCode(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  // 248 is the largest multiple of 31 below 256; this tiny bias is irrelevant here.
  return Array.from(bytes, (b) => LINK_ALPHABET[b % LINK_ALPHABET.length]).join('');
}

const linkUrl = (code: string) => `${location.origin}${location.pathname}#/d/${code}`;

/** Short link that signs another device in as the current person. */
export async function deviceLink(): Promise<string | null> {
  if (!local.token) return null;
  let code: string | null = null;
  for (let i = 0; i < 3 && !code; i++) {
    try {
      code = await convex.mutation(api.data.linkCode, { token: local.token, code: newLinkCode() });
    } catch {
      /* code already taken (practically never): try another */
    }
  }
  return code ? linkUrl(code) : null;
}

/** Replaces the person's link, so the old one stops working. Devices stay signed in. Throws if it fails. (#1) */
export async function makeNewDeviceLink(): Promise<string> {
  let lastError: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return linkUrl(await convex.mutation(api.data.rotateLinkCode, { token: token(), code: newLinkCode() }));
    } catch (e) {
      // Code already taken (practically never), or offline: try once more, then give up.
      lastError = e;
    }
  }
  throw lastError;
}

export type Device = {
  id: string;
  label: string | null;
  /** The person's devices from before each device had its own token, not opened since. */
  earlier: boolean;
  lastUsedAt: number;
  createdAt: number;
  current: boolean;
};

/** The devices the current person is signed in on: undefined while loading. (#1) */
export function useDevices(): Device[] | undefined {
  const l = useLocal();
  const list = useQuery(api.data.listDevices, l.token ? { token: l.token } : 'skip');
  return list ?? undefined;
}

// ---------- writes ----------

/**
 * Changes the language on this device and, once signed in, for the person on
 * every device. Never throws: if saving fails, this device keeps the choice.
 */
export async function setLang(lang: Lang) {
  commitLocal({ ...local, lang });
  const t = local.token;
  if (!t) return;
  // Switch at once instead of waiting for the server.
  const optimisticUpdate = (store: OptimisticLocalStore, args: { lang: Lang }) => {
    const now = store.getQuery(api.data.snapshot, { token: t });
    if (now) store.setQuery(api.data.snapshot, { token: t }, { ...now, lang: args.lang });
  };
  try {
    await convex.mutation(api.data.setLang, { token: t, lang }, { optimisticUpdate });
  } catch {
    /* older backend or offline: this device keeps the choice */
  }
}

/** Creates the person on first call (with demo data outside production), renames afterwards. */
export async function setName(name: string) {
  if (local.token) {
    await convex.mutation(api.data.setName, { token: local.token, name });
    return;
  }
  const t = createToken();
  const id = await convex.mutation(api.data.setName, { token: t, name, label: thisDeviceLabel() });
  const accounts = remember(local.accounts, id, t);
  if (__SHOW_PROTOTYPE_TOOLS__) {
    const helgaToken = createToken();
    const paulToken = createToken();
    try {
      const demo = await convex.mutation(api.data.seedDemo, { token: t, helgaToken, paulToken, lang: local.lang });
      accounts[demo.helga] = helgaToken;
      accounts[demo.paul] = paulToken;
    } catch {
      // This backend has demo data turned off (no ALLOW_DEMO): start without
      // Helga and Paul rather than lose the person just created.
    }
  }
  opened.add(t);
  commitLocal({ ...local, token: t, accounts, signedOut: false });
  // Save the language separately, so signing up never depends on it working.
  await setLang(local.lang);
}

/**
 * Signs this device in from a "use on another device" link, with a new token
 * of its own, or keeps its token if it is already signed in as that person.
 * The link keeps working for the person's other devices. (#31)
 */
export function signInWithLinkCode(code: string): Promise<boolean> {
  const clean = code.toLowerCase().replace(/[^a-z0-9]/g, '');
  // One sign-in per link at a time: a double tap (or React running the effect
  // twice in development) must not sign this device in as two devices.
  let running = redeeming.get(clean);
  if (!running) {
    running = redeem(clean).finally(() => redeeming.delete(clean));
    redeeming.set(clean, running);
  }
  return running;
}

const redeeming = new Map<string, Promise<boolean>>();

async function redeem(clean: string): Promise<boolean> {
  const found = await convex.mutation(api.data.redeemLinkCode, {
    code: clean,
    token: createToken(),
    label: thisDeviceLabel(),
    currentToken: local.token ?? undefined,
  });
  if (!found) return false;
  const { id, token: t } = found;
  if (t !== local.token) opened.add(t);
  commitLocal({ ...local, token: t, accounts: remember(local.accounts, id, t), signedOut: false });
  return true;
}

/**
 * Older long links carry the token itself, the one all of the person's devices
 * shared before #31. `openDevice` then gives this device a token of its own.
 */
export async function signInWithToken(t: string): Promise<boolean> {
  const id = await convex.query(api.data.checkToken, { token: t });
  if (!id) return false;
  commitLocal({ ...local, token: t, accounts: remember(local.accounts, id, t), signedOut: false });
  return true;
}

/** Returns the new wish's id. */
export async function addWish(fields: Pick<Wish, 'title' | 'details' | 'link'>): Promise<string> {
  return await convex.mutation(api.data.addWish, { token: token(), ...fields });
}

export async function updateWish(id: string, fields: Pick<Wish, 'title' | 'details' | 'link'>) {
  await convex.mutation(api.data.updateWish, { token: token(), id: id as Id<'wishes'>, ...fields });
}

/** Deletes the wish's photo, the owner's own or the shop's; the link stays. (#14) */
export async function deleteWishPhoto(id: string) {
  await convex.mutation(api.data.deleteWishPhoto, { token: token(), id: id as Id<'wishes'> });
}

/** Asks the shop link's page for its photo again; it replaces the wish's photo if the shop sends one. (#14) */
export async function askShopAgain(id: string) {
  await convex.mutation(api.data.askShopAgain, { token: token(), id: id as Id<'wishes'> });
}

/** The chosen file is not a photo the browser can open, or the server refused it. */
export class NotAPhoto extends Error {}

/** Longest side of an uploaded photo: plenty for a card, about 200 KB as a JPEG. */
const PHOTO_MAX_SIDE = 1200;

/**
 * A phone photo of 10 MB, made small enough for a list: at most 1200px on its
 * longest side, as a JPEG, on white where it was see-through. The browser
 * turns the photo upright and opens HEIC where it can.
 */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new NotAPhoto();
    }
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = canvas.getContext('2d');
    if (!c) throw new Error('No canvas');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No JPEG'))), 'image/jpeg', 0.85),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Uploads the owner's own photo for a wish; it replaces any photo it had. (#14) */
export async function uploadWishPhoto(id: string, file: File) {
  const photo = await shrinkPhoto(file);
  const uploadUrl = await convex.mutation(api.data.photoUploadUrl, { token: token() });
  const res = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': photo.type }, body: photo });
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
  const { storageId } = (await res.json()) as { storageId: Id<'_storage'> };
  const saved = await convex.mutation(api.data.setWishPhoto, { token: token(), id: id as Id<'wishes'>, storageId });
  if (!saved) throw new NotAPhoto();
}

export async function removeWish(id: string) {
  await convex.mutation(api.data.removeWish, { token: token(), id: id as Id<'wishes'> });
}

/** I got this gift: it moves to my "Received" section and leaves the group's lists. (#34) */
export async function markReceived(id: string) {
  await convex.mutation(api.data.markReceived, { token: token(), id: id as Id<'wishes'> });
}

/** Puts a received wish back on my list. (#34) */
export async function putBackWish(id: string) {
  await convex.mutation(api.data.putBackWish, { token: token(), id: id as Id<'wishes'> });
}

export async function createGroup(name: string): Promise<string | null> {
  if (!local.token) return null;
  return await convex.mutation(api.data.createGroup, { token: local.token, name });
}

/** Returns the group id, or null if the code is unknown. */
export async function joinGroup(code: string): Promise<string | null> {
  return await convex.mutation(api.data.joinGroup, { token: token(), code });
}

export async function renameGroup(groupId: string, name: string) {
  await convex.mutation(api.data.renameGroup, { token: token(), groupId: groupId as Id<'groups'>, name });
}

export async function leaveGroup(groupId: string) {
  await convex.mutation(api.data.leaveGroup, { token: token(), groupId: groupId as Id<'groups'> });
}

export async function claim(wishId: string) {
  await convex.mutation(api.data.claim, { token: token(), wishId: wishId as Id<'wishes'> });
}

/** Signs one of my other devices out; it sees the start screen with a note on its next look. (#1) */
export async function signOutDevice(deviceId: string) {
  await convex.mutation(api.data.signOutDevice, { token: token(), deviceId: deviceId as Id<'devices'> });
}

export async function unclaim(wishId: string) {
  await convex.mutation(api.data.unclaim, { token: token(), wishId: wishId as Id<'wishes'> });
}

// ---------- prototype helpers ----------

/** People this device can switch to: everyone it has a token for. */
export function useSwitchable(s: State): Person[] {
  const l = useLocal();
  return Object.values(s.people).filter((p) => p.id === s.me || l.accounts[p.id]);
}

/** Switch this device to another person it has a token for. */
export function switchPerson(id: string) {
  const t = local.accounts[id];
  if (t) commitLocal({ ...local, token: t });
}

/**
 * Deletes every person this device has a token for, then forgets them. In
 * production `accounts` is always empty, so this can only ever delete the
 * person signed in right now.
 */
export async function resetAll() {
  const tokens = new Set(Object.values(local.accounts));
  if (local.token) tokens.add(local.token);
  for (const t of tokens) await convex.mutation(api.data.deleteAccount, { token: t });
  commitLocal({ lang: local.lang, token: null, accounts: {}, signedOut: false });
}
