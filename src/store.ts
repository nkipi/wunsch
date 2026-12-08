/*
 * Data layer. People, wishes, groups and claims live in Convex (see `convex/`),
 * so the same person can use Wunsch on several devices.
 *
 * There are no passwords. Each device keeps a long random token in
 * localStorage and sends it with every call; the server works out who you are
 * from it. "Use on another device" in Profile shows a link that carries the
 * token, so opening it on a phone signs that phone in as the same person.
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
import { colorFor, groupShade } from './palette';

export type Person = { id: string; name: string; color?: string; demo?: boolean };
export type Wish = {
  id: string;
  ownerId: string;
  title: string;
  details: string;
  link: string;
  createdAt: number;
  /**
   * The owner deleted it after I promised it. Only ever sent to the giver;
   * it stays until they let it go.
   */
  deleted: boolean;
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
function newToken(): string {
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

const token = () => {
  if (!local.token) throw new Error('Not signed in');
  return local.token;
};

// ---------- reads ----------

export const me = (s: State) => (s.me ? s.people[s.me] : null);

export const personColor = (p: Person) => p.color ?? colorFor(p.id);
/** A group's pale colour (step 50) for its card and page; older colours keep their hue. */
export const groupColor = (g: Group) => groupShade(g.color, g.id);

/** Includes wishes the owner deleted after I promised them (see `Wish.deleted`). */
export const wishesOf = (s: State, ownerId: string) =>
  s.wishes.filter((w) => w.ownerId === ownerId).sort((a, b) => a.createdAt - b.createdAt);

/** The wishes still on the owner's list, for counts. */
export const liveWishCount = (s: State, ownerId: string) =>
  s.wishes.filter((w) => w.ownerId === ownerId && !w.deleted).length;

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
  return code ? `${location.origin}${location.pathname}#/d/${code}` : null;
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
  const t = newToken();
  const id = await convex.mutation(api.data.setName, { token: t, name });
  const accounts = remember(local.accounts, id, t);
  if (__SHOW_PROTOTYPE_TOOLS__) {
    const helgaToken = newToken();
    const paulToken = newToken();
    try {
      const demo = await convex.mutation(api.data.seedDemo, { token: t, helgaToken, paulToken, lang: local.lang });
      accounts[demo.helga] = helgaToken;
      accounts[demo.paul] = paulToken;
    } catch {
      // This backend has demo data turned off (no ALLOW_DEMO): start without
      // Helga and Paul rather than lose the person just created.
    }
  }
  commitLocal({ ...local, token: t, accounts });
  // Save the language separately, so signing up never depends on it working.
  await setLang(local.lang);
}

/** Signs this device in with a token from a "use on another device" link. */
export async function signInWithLinkCode(code: string): Promise<boolean> {
  const clean = code.toLowerCase().replace(/[^a-z0-9]/g, '');
  const found = await convex.query(api.data.tokenForLinkCode, { code: clean });
  if (!found) return false;
  commitLocal({ ...local, token: found.token, accounts: remember(local.accounts, found.id, found.token) });
  return true;
}

/** Older long links carry the token itself. */
export async function signInWithToken(t: string): Promise<boolean> {
  const id = await convex.query(api.data.checkToken, { token: t });
  if (!id) return false;
  commitLocal({ ...local, token: t, accounts: remember(local.accounts, id, t) });
  return true;
}

export async function addWish(fields: Pick<Wish, 'title' | 'details' | 'link'>) {
  await convex.mutation(api.data.addWish, { token: token(), ...fields });
}

export async function updateWish(id: string, fields: Pick<Wish, 'title' | 'details' | 'link'>) {
  await convex.mutation(api.data.updateWish, { token: token(), id: id as Id<'wishes'>, ...fields });
}

export async function removeWish(id: string) {
  await convex.mutation(api.data.removeWish, { token: token(), id: id as Id<'wishes'> });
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
  commitLocal({ lang: local.lang, token: null, accounts: {} });
}
