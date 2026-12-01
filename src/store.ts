/*
 * Prototype data layer. Everything lives in this browser's localStorage.
 *
 * The screens only talk to the functions exported here, so this file can later
 * be swapped for a Supabase-backed version. In that version the "owner never
 * sees claims" rule must be enforced by the database (row level security),
 * not by `claimFor` below, which only filters what the UI shows.
 */
import { useSyncExternalStore } from 'react';
import { detectLang, type Lang } from './i18n';
import { colorFor, randomColor } from './palette';

export type Person = { id: string; name: string; color?: string; demo?: boolean };
export type Wish = {
  id: string;
  ownerId: string;
  title: string;
  details: string;
  link: string;
  createdAt: number;
};
export type Group = { id: string; name: string; code: string; memberIds: string[]; color?: string };

type State = {
  me: string | null;
  lang: Lang;
  people: Record<string, Person>;
  wishes: Wish[];
  groups: Group[];
  /** wishId -> personId of the giver */
  claims: Record<string, string>;
};

const KEY = 'wunsch:v1';

const fresh = (): State => ({
  me: null,
  lang: detectLang(),
  people: {},
  wishes: [],
  groups: [],
  claims: {},
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch {
    /* storage unavailable: start fresh */
  }
  return fresh();
}

let state: State = load();
const listeners = new Set<() => void>();

function commit(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
  document.documentElement.lang = state.lang;
  listeners.forEach((l) => l());
}

document.documentElement.lang = state.lang;

export function useStore(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const code = () => {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

// ---------- reads ----------

export const me = (s: State) => (s.me ? s.people[s.me] : null);

export const personColor = (p: Person) => p.color ?? colorFor(p.id);
export const groupColor = (g: Group) => g.color ?? colorFor(g.id);

export const wishesOf = (s: State, ownerId: string) =>
  s.wishes.filter((w) => w.ownerId === ownerId).sort((a, b) => a.createdAt - b.createdAt);

export const groupsOf = (s: State, personId: string) =>
  s.groups.filter((g) => g.memberIds.includes(personId));

/** Who is giving this wish, as seen by `viewerId`. The owner always gets null. */
export function claimFor(s: State, wish: Wish, viewerId: string): Person | null {
  if (wish.ownerId === viewerId) return null;
  const giver = s.claims[wish.id];
  return giver ? s.people[giver] ?? null : null;
}

export const groupByCode = (s: State, c: string) => s.groups.find((g) => g.code === c) ?? null;

/** Can `viewerId` see `ownerId`'s list? Only if they share a group. */
export const sharesGroup = (s: State, viewerId: string, ownerId: string) =>
  s.groups.some((g) => g.memberIds.includes(viewerId) && g.memberIds.includes(ownerId));

// ---------- writes ----------

export function setLang(lang: Lang) {
  commit({ ...state, lang });
}

/** Creates the user on first call, renames afterwards. */
export function setName(name: string) {
  const clean = name.trim();
  if (state.me) {
    const p = state.people[state.me];
    commit({ ...state, people: { ...state.people, [p.id]: { ...p, name: clean } } });
    return;
  }
  const id = uid();
  const next: State = { ...state, me: id, people: { ...state.people, [id]: { id, name: clean, color: randomColor() } } };
  commit(seedDemo(next, id));
}

export function addWish(fields: Pick<Wish, 'title' | 'details' | 'link'>) {
  if (!state.me) return;
  const w: Wish = {
    id: uid(),
    ownerId: state.me,
    title: fields.title.trim(),
    details: fields.details.trim(),
    link: fields.link.trim(),
    createdAt: Date.now(),
  };
  commit({ ...state, wishes: [...state.wishes, w] });
}

export function updateWish(id: string, patch: Pick<Wish, 'title' | 'details' | 'link'>) {
  commit({
    ...state,
    wishes: state.wishes.map((w) => (w.id === id && w.ownerId === state.me ? { ...w, ...patch } : w)),
  });
}

export function removeWish(id: string) {
  const claims = { ...state.claims };
  delete claims[id];
  commit({ ...state, wishes: state.wishes.filter((w) => !(w.id === id && w.ownerId === state.me)), claims });
}

export function createGroup(name: string): string | null {
  if (!state.me) return null;
  const g: Group = { id: uid(), name: name.trim(), code: code(), memberIds: [state.me], color: randomColor() };
  commit({ ...state, groups: [...state.groups, g] });
  return g.id;
}

export function joinGroup(c: string): Group | null {
  const g = groupByCode(state, c);
  if (!g || !state.me) return g;
  if (!g.memberIds.includes(state.me)) {
    commit({
      ...state,
      groups: state.groups.map((x) => (x.id === g.id ? { ...x, memberIds: [...x.memberIds, state.me!] } : x)),
    });
  }
  return g;
}

export function leaveGroup(groupId: string) {
  commit({
    ...state,
    groups: state.groups
      .map((g) => (g.id === groupId ? { ...g, memberIds: g.memberIds.filter((m) => m !== state.me) } : g))
      .filter((g) => g.memberIds.length > 0),
  });
}

export function claim(wishId: string) {
  const w = state.wishes.find((x) => x.id === wishId);
  if (!w || !state.me || w.ownerId === state.me || state.claims[wishId]) return;
  commit({ ...state, claims: { ...state.claims, [wishId]: state.me } });
}

export function unclaim(wishId: string) {
  if (state.claims[wishId] !== state.me) return;
  const claims = { ...state.claims };
  delete claims[wishId];
  commit({ ...state, claims });
}

// ---------- prototype helpers ----------

export function switchPerson(id: string) {
  if (state.people[id]) commit({ ...state, me: id });
}

export function resetAll() {
  commit({ ...fresh(), lang: state.lang });
}

function seedDemo(s: State, meId: string): State {
  const de = s.lang === 'de';
  const helga: Person = { id: uid(), name: 'Helga', color: '#86B8EB', demo: true };
  const paul: Person = { id: uid(), name: 'Paul', color: '#8CC38A', demo: true };
  const t = Date.now();
  const mk = (ownerId: string, title: string, details = '', link = '', i = 0): Wish => ({
    id: uid(),
    ownerId,
    title,
    details,
    link,
    createdAt: t + i,
  });
  const hw = [
    mk(helga.id, de ? 'Gartenhandschuhe' : 'Gardening gloves', de ? 'Größe M, gerne grün' : 'Size M, green if possible', '', 1),
    mk(helga.id, de ? 'Kochbuch mit italienischen Rezepten' : 'Italian cookbook', de ? 'Gern mit vielen Bildern, gebunden' : 'Hardcover, with lots of photos', '', 2),
    mk(helga.id, de ? 'Wärmflasche mit Strickbezug' : 'Hot water bottle with knitted cover', de ? 'Bezug in Rot oder Grau' : 'Cover in red or grey', '', 3),
  ];
  const pw = [
    mk(paul.id, de ? 'Kopfhörer' : 'Headphones', de ? 'Kabellos, schwarz' : 'Wireless, black', '', 4),
    mk(paul.id, de ? 'Kinogutschein' : 'Cinema voucher', de ? 'Für das Kino in der Altstadt' : 'For the old town cinema', '', 5),
  ];
  const group: Group = {
    id: uid(),
    name: de ? 'Demo-Familie' : 'Demo family',
    code: code(),
    memberIds: [meId, helga.id, paul.id],
    color: '#F08A6C',
  };
  return {
    ...s,
    people: { ...s.people, [helga.id]: helga, [paul.id]: paul },
    wishes: [...s.wishes, ...hw, ...pw],
    groups: [...s.groups, group],
    // Paul already promised Helga's gloves, so the claimed state is visible right away.
    claims: { ...s.claims, [hw[0].id]: paul.id },
  };
}
