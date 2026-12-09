/*
 * All reads and writes for Wunsch. Every function takes the caller's device
 * `token` and works out who they are from it, so a person can only ever see
 * and change what they are allowed to.
 *
 * The important rule, "the owner of a wish never learns who is giving it",
 * is enforced here: `snapshot` leaves out every claim on the caller's own
 * wishes, so that information never leaves the server.
 */
import { v } from 'convex/values';
import { env, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { PALETTE, colorFor, groupShade, hueOf, isPersonColor, pickColor, pickGroupColor } from '../src/palette';

type Ctx = QueryCtx | MutationCtx;

const clean = (s: string, max: number) => s.trim().slice(0, max);

function inviteCode() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

/** Hex SHA-256 of a device token. Only this is stored, never the token itself. (#7) */
export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Tokens are 64 hex characters (32 random bytes); anything this short is not one. */
const MIN_TOKEN = 20;

/** Who a token belongs to, and which of their devices it is. */
async function signedIn(ctx: Ctx, token: string): Promise<{ me: Doc<'people'>; device: Doc<'devices'> } | null> {
  if (token.length < MIN_TOKEN) return null;
  const tokenHash = await hashToken(token);
  const device = await ctx.db
    .query('devices')
    .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
    .unique();
  if (!device) return null;
  const me = await ctx.db.get(device.personId);
  return me ? { me, device } : null;
}

async function personByToken(ctx: Ctx, token: string) {
  return (await signedIn(ctx, token))?.me ?? null;
}

async function requireMe(ctx: Ctx, token: string) {
  const me = await personByToken(ctx, token);
  if (!me) throw new Error('Unknown device token');
  return me;
}

/** The device's own name, like "iPhone · Safari". Only its owner ever sees it. */
const cleanLabel = (label: string | undefined) => (label ? clean(label, 60) : '') || undefined;

/** Signs a new device in as `personId`. The device made `token` and keeps it; only its hash is stored. */
async function addDevice(ctx: MutationCtx, personId: Id<'people'>, token: string, label: string | undefined) {
  if (token.length < MIN_TOKEN) throw new Error('Token too short');
  const tokenHash = await hashToken(token);
  const taken = await ctx.db
    .query('devices')
    .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
    .first();
  if (taken) throw new Error('Token taken');
  return await ctx.db.insert('devices', { personId, tokenHash, label: cleanLabel(label), lastUsedAt: Date.now() });
}

async function groupIdsOf(ctx: Ctx, personId: Id<'people'>) {
  const rows = await ctx.db
    .query('memberships')
    .withIndex('by_person', (q) => q.eq('personId', personId))
    .collect();
  return rows.map((m) => m.groupId);
}

async function isMember(ctx: Ctx, groupId: Id<'groups'>, personId: Id<'people'>) {
  const row = await ctx.db
    .query('memberships')
    .withIndex('by_group_person', (q) => q.eq('groupId', groupId).eq('personId', personId))
    .unique();
  return row !== null;
}

async function sharesGroup(ctx: Ctx, a: Id<'people'>, b: Id<'people'>) {
  if (a === b) return true;
  for (const g of await groupIdsOf(ctx, a)) {
    if (await isMember(ctx, g, b)) return true;
  }
  return false;
}

async function memberIdsOf(ctx: Ctx, groupId: Id<'groups'>) {
  const rows = await ctx.db
    .query('memberships')
    .withIndex('by_group', (q) => q.eq('groupId', groupId))
    .collect();
  return rows.map((m) => m.personId);
}

/** The colour a person is shown with; older records without one fall back like the app does. */
const colorOfPerson = (p: Doc<'people'>) => p.color ?? colorFor(p._id);
const colorOfGroup = (g: Doc<'groups'>) => groupShade(g.color, g._id);

async function personColors(ctx: Ctx, ids: Id<'people'>[]) {
  const people = await Promise.all(ids.map((id) => ctx.db.get(id)));
  return people.flatMap((p) => (p ? [colorOfPerson(p)] : []));
}

/** Colours of the groups a person is in, so a new group can look different from them. */
async function groupColorsOf(ctx: Ctx, personId: Id<'people'>) {
  const groups = await Promise.all((await groupIdsOf(ctx, personId)).map((g) => ctx.db.get(g)));
  return groups.flatMap((g) => (g ? [colorOfGroup(g)] : []));
}

/**
 * Makes sure nobody else in `groupId` has the same colour as `me`, and that
 * `me` doesn't share the group's hue. If they do (or `me` still has a colour
 * from an older palette), `me` gets a new colour that is free in this group
 * and, where possible, in their other groups too. People who were already in
 * the group keep their colours.
 */
async function giveDistinctColor(ctx: MutationCtx, me: Doc<'people'>, groupId: Id<'groups'>) {
  const group = await ctx.db.get(groupId);
  const others = (await memberIdsOf(ctx, groupId)).filter((id) => id !== me._id);
  const people = await personColors(ctx, others);
  const withGroup = [...people, ...(group ? [colorOfGroup(group)] : [])];
  // Two people with the same colour is worse than a person sharing the pale
  // group's hue, so once every hue is used, only the people count.
  const full = new Set(withGroup.map(hueOf).filter((i) => i >= 0)).size >= PALETTE.length;
  const taken = full ? people : withGroup;
  const mine = colorOfPerson(me);
  if (isPersonColor(mine) && !taken.some((c) => hueOf(c) === hueOf(mine))) return;

  const elsewhere = new Set<Id<'people'>>();
  const otherGroups: string[] = [];
  for (const g of await groupIdsOf(ctx, me._id)) {
    if (g === groupId) continue;
    const doc = await ctx.db.get(g);
    if (doc) otherGroups.push(colorOfGroup(doc));
    for (const id of await memberIdsOf(ctx, g)) if (id !== me._id) elsewhere.add(id);
  }
  const avoid = [...(await personColors(ctx, [...elsewhere])), ...otherGroups];
  await ctx.db.patch(me._id, { color: pickColor(taken, avoid) });
}

async function deleteGroupIfEmpty(ctx: MutationCtx, groupId: Id<'groups'>) {
  const anyone = await ctx.db
    .query('memberships')
    .withIndex('by_group', (q) => q.eq('groupId', groupId))
    .first();
  if (!anyone) await ctx.db.delete(groupId);
}

async function deleteClaimsOn(ctx: MutationCtx, wishId: Id<'wishes'>) {
  const rows = await ctx.db
    .query('claims')
    .withIndex('by_wish', (q) => q.eq('wishId', wishId))
    .collect();
  for (const c of rows) await ctx.db.delete(c._id);
}

/** Deletes a wish for good, with its photos: the owner's own and the copied shop photo. */
async function deleteWish(ctx: MutationCtx, w: Doc<'wishes'>) {
  if (w.photoId) await ctx.storage.delete(w.photoId);
  if (w.preview?.imageId) await ctx.storage.delete(w.preview.imageId);
  await ctx.db.delete(w._id);
}

/**
 * Deletes a promise. If its wish was already deleted by the owner and was only
 * kept for this giver, the wish goes for good too.
 */
export async function deleteClaim(ctx: MutationCtx, c: Doc<'claims'>) {
  await ctx.db.delete(c._id);
  const w = await ctx.db.get(c.wishId);
  if (!w || w.deletedAt === undefined) return;
  const another = await ctx.db
    .query('claims')
    .withIndex('by_wish', (q) => q.eq('wishId', w._id))
    .first();
  if (!another) await deleteWish(ctx, w);
}

/**
 * Removes promises between `personId` and people they no longer share any
 * group with, in both directions: their promises on those people's wishes,
 * and those people's promises on their wishes. Otherwise a wish would stay
 * "taken" for everyone while the giver can no longer see it or undo it.
 */
async function dropClaimsWithoutSharedGroup(ctx: MutationCtx, personId: Id<'people'>) {
  let removed = 0;
  for (const c of await ctx.db
    .query('claims')
    .withIndex('by_giver', (q) => q.eq('giverId', personId))
    .collect()) {
    const w = await ctx.db.get(c.wishId);
    if (!w || !(await sharesGroup(ctx, personId, w.ownerId))) {
      await deleteClaim(ctx, c);
      removed++;
    }
  }
  for (const w of await ctx.db
    .query('wishes')
    .withIndex('by_owner', (q) => q.eq('ownerId', personId))
    .collect()) {
    for (const c of await ctx.db
      .query('claims')
      .withIndex('by_wish', (q) => q.eq('wishId', w._id))
      .collect()) {
      if (!(await sharesGroup(ctx, personId, c.giverId))) {
        await deleteClaim(ctx, c);
        removed++;
      }
    }
  }
  return removed;
}

// ---------- reads ----------

const publicPerson = (p: Doc<'people'>) => ({
  id: p._id as string,
  name: p.name,
  color: p.color,
  demo: p.demo,
});

/**
 * The wish's photo: the owner's own if they uploaded one, else the one copied
 * from the shop link's page; null when there is neither. (#14)
 */
async function photoOf(ctx: QueryCtx, w: Doc<'wishes'>) {
  if (w.photoId) {
    const url = await ctx.storage.getUrl(w.photoId);
    if (url) return { url, own: true };
  }
  const p = w.preview;
  if (!p?.imageId || p.link !== w.link) return null;
  const url = await ctx.storage.getUrl(p.imageId);
  return url ? { url, own: false } : null;
}

/**
 * Everything the caller may see: themselves, their groups, the people in
 * those groups, those people's wishes, and the claims on other people's wishes.
 */
export const snapshot = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const me = await personByToken(ctx, token);
    if (!me) return null;

    const people: Record<string, ReturnType<typeof publicPerson>> = { [me._id]: publicPerson(me) };
    const groups = [];
    for (const groupId of await groupIdsOf(ctx, me._id)) {
      const g = await ctx.db.get(groupId);
      if (!g) continue;
      const members = await ctx.db
        .query('memberships')
        .withIndex('by_group', (q) => q.eq('groupId', groupId))
        .collect();
      for (const m of members) {
        if (people[m.personId]) continue;
        const p = await ctx.db.get(m.personId);
        if (p) people[p._id] = publicPerson(p);
      }
      groups.push({
        id: g._id as string,
        name: g.name,
        code: g.code,
        color: g.color,
        memberIds: members.map((m) => m.personId as string),
      });
    }

    const wishes = [];
    // wishId -> giver, or null when the giver shares no group with the caller.
    const claims: Record<string, string | null> = {};
    for (const personId of Object.keys(people) as Id<'people'>[]) {
      const rows = await ctx.db
        .query('wishes')
        .withIndex('by_owner', (q) => q.eq('ownerId', personId))
        .collect();
      for (const w of rows) {
        const deleted = w.deletedAt !== undefined;
        const received = w.receivedAt !== undefined;
        // A deleted wish is gone for its owner, and nobody may learn it was promised.
        if (deleted && w.ownerId === me._id) continue;
        const c =
          w.ownerId === me._id
            ? null
            : await ctx.db
                .query('claims')
                .withIndex('by_wish', (q) => q.eq('wishId', w._id))
                .first();
        // A deleted or received wish is off the list: besides the owner of a
        // received one, only the person who promised it still sees it. (#23, #34)
        if ((deleted || received) && w.ownerId !== me._id && c?.giverId !== me._id) continue;
        wishes.push({
          id: w._id as string,
          ownerId: w.ownerId as string,
          title: w.title,
          details: w.details,
          link: w.link,
          photo: await photoOf(ctx, w),
          // Only the owner sees whether the shop is being asked. (#14)
          shopPhoto: w.ownerId === me._id ? (w.shopPhoto?.state ?? null) : null,
          createdAt: w._creationTime,
          deleted,
          received,
        });
        // The secret: claims on my own wishes are never sent to me.
        if (!c) continue;
        // The giver can be someone the caller shares no group with (Anna and
        // Ben share a group, Carl only shares one with Ben, and Carl promised
        // Ben's wish). Anna then sees the wish as taken, but not by whom.
        claims[w._id] = people[c.giverId] ? c.giverId : null;
      }
    }

    return { me: me._id as string, lang: me.lang ?? null, people, wishes, groups, claims };
  },
});

/** Shown before joining, so only the group's name is revealed. */
export const inviteByCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const g = await ctx.db
      .query('groups')
      .withIndex('by_code', (q) => q.eq('code', code))
      .unique();
    // The colour only shows the invite in the group's tint; it reveals nothing else.
    return g ? { id: g._id as string, name: g.name, code: g.code, color: colorOfGroup(g) } : null;
  },
});

/** Used when opening a "use on another device" link. */
export const checkToken = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => ((await personByToken(ctx, token))?._id as string | undefined) ?? null,
});

/**
 * The devices the caller is signed in on, newest use first, with the one
 * asking marked `current`. Never includes tokens or their hashes. (#1)
 */
export const listDevices = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const found = await signedIn(ctx, token);
    if (!found) return null;
    const rows = await ctx.db
      .query('devices')
      .withIndex('by_person', (q) => q.eq('personId', found.me._id))
      .take(100);
    return rows
      .map((d) => ({
        id: d._id as string,
        label: d.label ?? null,
        earlier: d.earlier === true,
        lastUsedAt: d.lastUsedAt,
        createdAt: d._creationTime,
        current: d._id === found.device._id,
      }))
      .sort((a, b) => Number(b.current) - Number(a.current) || b.lastUsedAt - a.lastUsedAt);
  },
});

// ---------- people ----------

/** 12 characters from an alphabet without look-alikes: about 59 bits, far too many to guess. */
const LINK_CODE = /^[abcdefghjkmnpqrstuvwxyz23456789]{12}$/;

/**
 * Returns the caller's link code, saving `code` first if they have none yet.
 * The device makes the code with a secure random generator.
 */
export const linkCode = mutation({
  args: { token: v.string(), code: v.string() },
  handler: async (ctx, { token, code }) => {
    const me = await requireMe(ctx, token);
    if (me.linkCode) return me.linkCode;
    if (!LINK_CODE.test(code)) throw new Error('Bad link code');
    const taken = await ctx.db
      .query('people')
      .withIndex('by_link_code', (q) => q.eq('linkCode', code))
      .first();
    if (taken) throw new Error('Link code taken');
    await ctx.db.patch(me._id, { linkCode: code });
    return code;
  },
});

/**
 * Opened from a short "use on another device" link. Signs the opening device
 * in with the token it made, as a device of its own, so the person's other
 * tokens never leave their devices. The link keeps working: WhatsApp and then
 * Safari, the home-screen app and bookmarks can all open it. (#31)
 */
export const redeemLinkCode = mutation({
  args: {
    code: v.string(),
    token: v.string(),
    label: v.optional(v.string()),
    /** The token this device has now, if any. */
    currentToken: v.optional(v.string()),
  },
  handler: async (ctx, { code, token, label, currentToken }) => {
    if (!LINK_CODE.test(code)) return null;
    const p = await ctx.db
      .query('people')
      .withIndex('by_link_code', (q) => q.eq('linkCode', code))
      .unique();
    if (!p) return null;
    // Already signed in here as this person (a bookmark or the home-screen app
    // opens the link every time): keep the device it is, don't add another.
    for (const t of [currentToken, token]) {
      if (t && (await signedIn(ctx, t))?.me._id === p._id) return { id: p._id as string, token: t };
    }
    await addDevice(ctx, p._id, token, label);
    return { id: p._id as string, token };
  },
});

const HOUR = 60 * 60 * 1000;

/**
 * Called once when the app opens. Notes when the device was last used (at most
 * once an hour) and fills in its label. A device still on the token of a
 * "Devices from before" row (shared by all of a person's devices before #31)
 * moves to `newToken`, a token of its own; the app keeps the token this
 * returns. Null if the token is unknown: the device was signed out.
 */
export const openDevice = mutation({
  args: { token: v.string(), newToken: v.string(), label: v.optional(v.string()) },
  handler: async (ctx, { token, newToken, label }) => {
    const found = await signedIn(ctx, token);
    if (!found) return null;
    const { me, device } = found;
    if (device.earlier) {
      await addDevice(ctx, me._id, newToken, label);
      return newToken;
    }
    const now = Date.now();
    const lastUsedAt = now - device.lastUsedAt >= HOUR ? now : undefined;
    const newLabel = device.label ? undefined : cleanLabel(label);
    if (lastUsedAt !== undefined || newLabel !== undefined) {
      await ctx.db.patch(device._id, {
        ...(lastUsedAt !== undefined && { lastUsedAt }),
        ...(newLabel !== undefined && { label: newLabel }),
      });
    }
    return token;
  },
});

/** Signs one of the caller's devices out: its token stops working at once. (#1) */
export const signOutDevice = mutation({
  args: { token: v.string(), deviceId: v.id('devices') },
  handler: async (ctx, { token, deviceId }) => {
    const me = await requireMe(ctx, token);
    const d = await ctx.db.get(deviceId);
    if (d && d.personId === me._id) await ctx.db.delete(deviceId);
  },
});

/**
 * Replaces the caller's link code with `code`, so a link that got out stops
 * working. Devices stay signed in. The device makes the code with a secure
 * random generator. (#1)
 */
export const rotateLinkCode = mutation({
  args: { token: v.string(), code: v.string() },
  handler: async (ctx, { token, code }) => {
    const me = await requireMe(ctx, token);
    if (!LINK_CODE.test(code)) throw new Error('Bad link code');
    const taken = await ctx.db
      .query('people')
      .withIndex('by_link_code', (q) => q.eq('linkCode', code))
      .first();
    if (taken) throw new Error('Link code taken');
    await ctx.db.patch(me._id, { linkCode: code });
    return code;
  },
});

const langArg = v.union(v.literal('de'), v.literal('en'));

/** Creates the person, with this device as their first, or renames them if they exist. */
export const setName = mutation({
  args: { token: v.string(), name: v.string(), label: v.optional(v.string()) },
  handler: async (ctx, { token, name, label }) => {
    if (token.length < MIN_TOKEN) throw new Error('Token too short');
    const n = clean(name, 60);
    if (!n) throw new Error('Name missing');
    const me = await personByToken(ctx, token);
    if (me) {
      await ctx.db.patch(me._id, { name: n });
      return me._id;
    }
    const personId = await ctx.db.insert('people', { name: n, color: pickColor() });
    await addDevice(ctx, personId, token, label);
    return personId;
  },
});

/** Saves the language chosen in Profile, for all of the person's devices. */
export const setLang = mutation({
  args: { token: v.string(), lang: langArg },
  handler: async (ctx, { token, lang }) => {
    const me = await requireMe(ctx, token);
    await ctx.db.patch(me._id, { lang });
  },
});

/** Removes a person and everything that belongs to them. */
export const deleteAccount = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const me = await personByToken(ctx, token);
    if (!me) return;
    for (const w of await ctx.db
      .query('wishes')
      .withIndex('by_owner', (q) => q.eq('ownerId', me._id))
      .collect()) {
      await deleteClaimsOn(ctx, w._id);
      await deleteWish(ctx, w);
    }
    for (const c of await ctx.db
      .query('claims')
      .withIndex('by_giver', (q) => q.eq('giverId', me._id))
      .collect()) {
      await deleteClaim(ctx, c);
    }
    for (const m of await ctx.db
      .query('memberships')
      .withIndex('by_person', (q) => q.eq('personId', me._id))
      .collect()) {
      await ctx.db.delete(m._id);
      await deleteGroupIfEmpty(ctx, m.groupId);
    }
    for (const d of await ctx.db
      .query('devices')
      .withIndex('by_person', (q) => q.eq('personId', me._id))
      .collect()) {
      await ctx.db.delete(d._id);
    }
    await ctx.db.delete(me._id);
  },
});

// ---------- wishes ----------

const wishFields = { title: v.string(), details: v.string(), link: v.string() };
const cleanWish = (f: { title: string; details: string; link: string }) => ({
  title: clean(f.title, 200),
  details: clean(f.details, 2000),
  link: clean(f.link, 2000),
});

/** How long the shop gets before Edit wish says it sent nothing: 3 redirects and a photo, 8 s each. */
const ASK_SHOP_MS = 45_000;

/**
 * Asks the shop link's page for its photo, title and shop name in the
 * background, after `delayMs`. Marks the wish as asking, and gives up after
 * ASK_SHOP_MS, so Edit wish never waits forever. (#14)
 */
export async function askShop(ctx: MutationCtx, wishId: Id<'wishes'>, link: string, delayMs = 0) {
  if (!link) {
    await ctx.db.patch(wishId, { shopPhoto: undefined });
    return;
  }
  const since = Date.now() + delayMs;
  await ctx.db.patch(wishId, { shopPhoto: { state: 'asking', since } });
  await ctx.scheduler.runAfter(delayMs, internal.preview.fetchPreview, { wishId, link, since });
  await ctx.scheduler.runAfter(delayMs + ASK_SHOP_MS, internal.data.stopAsking, { wishId, since });
}

/** The shop never answered: Edit wish says it sent nothing. */
export const stopAsking = internalMutation({
  args: { wishId: v.id('wishes'), since: v.number() },
  handler: async (ctx, { wishId, since }) => {
    const w = await ctx.db.get(wishId);
    if (w?.shopPhoto?.state === 'asking' && w.shopPhoto.since === since) {
      await ctx.db.patch(wishId, { shopPhoto: { state: 'nothing', since } });
    }
    return null;
  },
});

export const addWish = mutation({
  args: { token: v.string(), ...wishFields },
  handler: async (ctx, { token, ...fields }) => {
    const me = await requireMe(ctx, token);
    const f = cleanWish(fields);
    if (!f.title) throw new Error('Title missing');
    const id = await ctx.db.insert('wishes', { ownerId: me._id, ...f });
    await askShop(ctx, id, f.link);
    return id;
  },
});

export const updateWish = mutation({
  args: { token: v.string(), id: v.id('wishes'), ...wishFields },
  handler: async (ctx, { token, id, ...fields }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined || w.receivedAt !== undefined) return;
    const f = cleanWish(fields);
    if (!f.title) throw new Error('Title missing');
    if (f.link !== w.link) {
      // A new link gets a new preview; the old photo goes now.
      if (w.preview?.imageId) await ctx.storage.delete(w.preview.imageId);
      await ctx.db.patch(id, { ...f, preview: undefined, shopPhoto: undefined });
      // The owner's own photo stays, and the shop's would only replace it.
      if (!w.photoId) await askShop(ctx, id, f.link);
      return;
    }
    // Saving again doesn't ask the shop again: *Get photo from the shop link* does.
    await ctx.db.patch(id, f);
  },
});

/**
 * Keeps what `preview.fetchPreview` found. The answer is out of date, and its
 * photo thrown away, if the wish is gone, its link changed, or the owner
 * uploaded or deleted a photo since the shop was asked (`since`). A photo
 * replaces the owner's own: they asked for the shop's. Without one, the
 * photo the wish has stays, and Edit wish says the shop sent nothing.
 */
export const savePreview = internalMutation({
  args: {
    wishId: v.id('wishes'),
    link: v.string(),
    since: v.number(),
    title: v.optional(v.string()),
    site: v.optional(v.string()),
    imageId: v.optional(v.id('_storage')),
  },
  handler: async (ctx, { wishId, link, since, title, site, imageId }) => {
    const w = await ctx.db.get(wishId);
    if (!w || w.link !== link || w.shopPhoto?.since !== since) {
      if (imageId) await ctx.storage.delete(imageId);
      return null;
    }
    const fetchedAt = Date.now();
    if (!imageId) {
      const kept = w.preview?.link === link ? w.preview.imageId : undefined;
      await ctx.db.patch(wishId, {
        preview: { link, title, site, imageId: kept, fetchedAt },
        shopPhoto: { state: 'nothing', since },
      });
      return null;
    }
    if (w.photoId) await ctx.storage.delete(w.photoId);
    if (w.preview?.imageId && w.preview.imageId !== imageId) await ctx.storage.delete(w.preview.imageId);
    await ctx.db.patch(wishId, {
      photoId: undefined,
      preview: { link, title, site, imageId, fetchedAt },
      shopPhoto: undefined,
    });
    return null;
  },
});

/**
 * *Get photo from the shop link* in Edit wish: asks the shop again, for a
 * wish whose photo is the owner's own, was deleted, or never came. The own
 * photo stays until the shop sends one. (#14)
 */
export const askShopAgain = mutation({
  args: { token: v.string(), id: v.id('wishes') },
  handler: async (ctx, { token, id }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined || w.receivedAt !== undefined || !w.link) return;
    if (w.shopPhoto?.state === 'asking') return;
    await askShop(ctx, id, w.link);
  },
});

/** Where the browser uploads a photo for `setWishPhoto`. Any signed-in person. (#14) */
export const photoUploadUrl = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    await requireMe(ctx, token);
    return await ctx.storage.generateUploadUrl();
  },
});

/** What an uploaded photo may be. The browser sends a JPEG of about 200 KB. */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const PHOTO_MAX_BYTES = 5_000_000;
/** Only a file uploaded just now: an older one may be someone else's photo. */
const PHOTO_MAX_AGE_MS = 60 * 60 * 1000;

/**
 * The owner's own photo for a wish, just uploaded. It replaces any earlier own
 * photo and the shop's, which are deleted. False, and the file deleted, if it
 * is not a photo. (#14)
 */
export const setWishPhoto = mutation({
  args: { token: v.string(), id: v.id('wishes'), storageId: v.id('_storage') },
  handler: async (ctx, { token, id, storageId }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    const file = await ctx.db.system.get('_storage', storageId);
    if (!file || Date.now() - file._creationTime > PHOTO_MAX_AGE_MS) throw new Error('Photo missing');
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined || w.receivedAt !== undefined) {
      throw new Error('Not your wish');
    }
    if (!PHOTO_TYPES.includes(file.contentType ?? '') || file.size > PHOTO_MAX_BYTES) {
      // Returned, not thrown: throwing would undo the delete.
      await ctx.storage.delete(storageId);
      return false;
    }
    if (w.photoId && w.photoId !== storageId) await ctx.storage.delete(w.photoId);
    if (w.preview?.imageId) await ctx.storage.delete(w.preview.imageId);
    await ctx.db.patch(id, {
      photoId: storageId,
      preview: w.preview && { ...w.preview, imageId: undefined },
      shopPhoto: undefined,
    });
    return true;
  },
});

/**
 * The owner deletes the wish's photo: their own, and the shop's (a wrong one,
 * a shop logo, say). The wish shows none until they upload one, ask the shop
 * again or change the link. (#14)
 */
export const deleteWishPhoto = mutation({
  args: { token: v.string(), id: v.id('wishes') },
  handler: async (ctx, { token, id }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined) return;
    if (w.photoId) await ctx.storage.delete(w.photoId);
    if (w.preview?.imageId) await ctx.storage.delete(w.preview.imageId);
    await ctx.db.patch(id, {
      photoId: undefined,
      preview: w.preview && { ...w.preview, imageId: undefined },
      shopPhoto: undefined,
    });
  },
});

/**
 * Deletes a wish. A wish someone promised is only marked as deleted, so the
 * giver still sees it (and what became of it) until they let it go. The owner
 * can't tell the difference: either way the wish is gone for them.
 */
export const removeWish = mutation({
  args: { token: v.string(), id: v.id('wishes') },
  handler: async (ctx, { token, id }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined) return;
    const promised = await ctx.db
      .query('claims')
      .withIndex('by_wish', (q) => q.eq('wishId', id))
      .first();
    if (promised) {
      await ctx.db.patch(id, { deletedAt: Date.now() });
      return;
    }
    await deleteWish(ctx, w);
  },
});

/**
 * The owner got this gift. The wish leaves the group's lists, so nobody else
 * promises it, and waits in the owner's "Received" section. A promise on it
 * stays, so its giver sees that the owner got it. (#34)
 */
export const markReceived = mutation({
  args: { token: v.string(), id: v.id('wishes') },
  handler: async (ctx, { token, id }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined || w.receivedAt !== undefined) return;
    await ctx.db.patch(id, { receivedAt: Date.now() });
  },
});

/** Puts a received wish back on the owner's list as it was, promise included. (#34) */
export const putBackWish = mutation({
  args: { token: v.string(), id: v.id('wishes') },
  handler: async (ctx, { token, id }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined || w.receivedAt === undefined) return;
    await ctx.db.patch(id, { receivedAt: undefined });
  },
});

// ---------- groups ----------

export const createGroup = mutation({
  args: { token: v.string(), name: v.string() },
  handler: async (ctx, { token, name }) => {
    const me = await requireMe(ctx, token);
    const n = clean(name, 80);
    if (!n) throw new Error('Name missing');
    // Different from the person's other groups, and never the person's own hue.
    const color = pickGroupColor([...(await groupColorsOf(ctx, me._id)), colorOfPerson(me)]);
    const groupId = await ctx.db.insert('groups', { name: n, code: inviteCode(), color });
    await ctx.db.insert('memberships', { groupId, personId: me._id });
    return groupId as string;
  },
});

/** Any member can rename the group, to fix a typo or reuse it for a new occasion. (#27) */
export const renameGroup = mutation({
  args: { token: v.string(), groupId: v.id('groups'), name: v.string() },
  handler: async (ctx, { token, groupId, name }) => {
    const me = await requireMe(ctx, token);
    if (!(await isMember(ctx, groupId, me._id))) throw new Error('Not a member of this group');
    const n = clean(name, 80);
    if (!n) throw new Error('Name missing');
    await ctx.db.patch(groupId, { name: n });
  },
});

export const joinGroup = mutation({
  args: { token: v.string(), code: v.string() },
  handler: async (ctx, { token, code }) => {
    const me = await requireMe(ctx, token);
    const g = await ctx.db
      .query('groups')
      .withIndex('by_code', (q) => q.eq('code', code))
      .unique();
    if (!g) return null;
    if (!(await isMember(ctx, g._id, me._id))) {
      await ctx.db.insert('memberships', { groupId: g._id, personId: me._id });
      await giveDistinctColor(ctx, me, g._id);
    }
    return g._id as string;
  },
});

export const leaveGroup = mutation({
  args: { token: v.string(), groupId: v.id('groups') },
  handler: async (ctx, { token, groupId }) => {
    const me = await requireMe(ctx, token);
    const row = await ctx.db
      .query('memberships')
      .withIndex('by_group_person', (q) => q.eq('groupId', groupId).eq('personId', me._id))
      .unique();
    if (!row) return;
    await ctx.db.delete(row._id);
    await deleteGroupIfEmpty(ctx, groupId);
    // Promises still stand with people shared through another group.
    await dropClaimsWithoutSharedGroup(ctx, me._id);
  },
});

// ---------- claims ----------

export const claim = mutation({
  args: { token: v.string(), wishId: v.id('wishes') },
  handler: async (ctx, { token, wishId }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(wishId);
    if (!w || w.ownerId === me._id || w.deletedAt !== undefined || w.receivedAt !== undefined) return;
    if (!(await sharesGroup(ctx, me._id, w.ownerId))) return;
    const taken = await ctx.db
      .query('claims')
      .withIndex('by_wish', (q) => q.eq('wishId', wishId))
      .first();
    if (taken) return;
    await ctx.db.insert('claims', { wishId, giverId: me._id });
  },
});

export const unclaim = mutation({
  args: { token: v.string(), wishId: v.id('wishes') },
  handler: async (ctx, { token, wishId }) => {
    const me = await requireMe(ctx, token);
    const c = await ctx.db
      .query('claims')
      .withIndex('by_wish', (q) => q.eq('wishId', wishId))
      .first();
    // On a wish the owner deleted, this is the giver letting it go: it goes for good.
    // On one the owner received, only the promise goes; the owner keeps the wish.
    if (c && c.giverId === me._id) await deleteClaim(ctx, c);
  },
});

// ---------- prototype helpers ----------

/**
 * Creates two demo people (Helga and Paul) and a demo group with the caller,
 * so there is something to try right away. The caller's device gets the demo
 * people's tokens too, so "View as" in Profile can switch to them.
 *
 * Only on deployments that set ALLOW_DEMO=true (dev and previews, see
 * `convex.config.ts`). Production refuses, so nobody can fill it with demo people.
 */
export const seedDemo = mutation({
  args: { token: v.string(), helgaToken: v.string(), paulToken: v.string(), lang: v.string() },
  handler: async (ctx, { token, helgaToken, paulToken, lang }) => {
    if (env.ALLOW_DEMO !== 'true') throw new Error('Demo data is turned off on this deployment');
    const me = await requireMe(ctx, token);
    if (helgaToken.length < MIN_TOKEN || paulToken.length < MIN_TOKEN) throw new Error('Token too short');
    const de = lang === 'de';
    const groupColor = pickGroupColor([...(await groupColorsOf(ctx, me._id)), colorOfPerson(me)]);
    const helgaColor = pickColor([colorOfPerson(me), groupColor]);
    const paulColor = pickColor([colorOfPerson(me), helgaColor, groupColor]);
    const helga = await ctx.db.insert('people', { name: 'Helga', color: helgaColor, demo: true });
    const paul = await ctx.db.insert('people', { name: 'Paul', color: paulColor, demo: true });
    await addDevice(ctx, helga, helgaToken, 'Demo');
    await addDevice(ctx, paul, paulToken, 'Demo');
    const mk = (ownerId: Id<'people'>, title: string, details: string) =>
      ctx.db.insert('wishes', { ownerId, title, details, link: '' });

    const gloves = await mk(helga, de ? 'Gartenhandschuhe' : 'Gardening gloves', de ? 'Größe M, gerne grün' : 'Size M, green if possible');
    await mk(helga, de ? 'Kochbuch mit italienischen Rezepten' : 'Italian cookbook', de ? 'Gern mit vielen Bildern, gebunden' : 'Hardcover, with lots of photos');
    await mk(helga, de ? 'Wärmflasche mit Strickbezug' : 'Hot water bottle with knitted cover', de ? 'Bezug in Rot oder Grau' : 'Cover in red or grey');
    await mk(paul, de ? 'Kopfhörer' : 'Headphones', de ? 'Kabellos, schwarz' : 'Wireless, black');
    await mk(paul, de ? 'Kinogutschein' : 'Cinema voucher', de ? 'Für das Kino in der Altstadt' : 'For the old town cinema');

    const groupId = await ctx.db.insert('groups', {
      name: de ? 'Demo-Familie' : 'Demo family',
      code: inviteCode(),
      color: groupColor,
    });
    for (const personId of [me._id, helga, paul]) {
      await ctx.db.insert('memberships', { groupId, personId });
    }
    // Paul already promised Helga's gloves, so the claimed state is visible right away.
    await ctx.db.insert('claims', { wishId: gloves, giverId: paul });
    return { helga: helga as string, paul: paul as string };
  },
});
