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
import { env, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
import { PALETTE, colorFor, groupShade, hueOf, isPersonColor, pickColor, pickGroupColor } from '../src/palette';

type Ctx = QueryCtx | MutationCtx;

const clean = (s: string, max: number) => s.trim().slice(0, max);

function inviteCode() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

async function personByToken(ctx: Ctx, token: string) {
  if (token.length < 20) return null;
  return await ctx.db
    .query('people')
    .withIndex('by_token', (q) => q.eq('token', token))
    .unique();
}

async function requireMe(ctx: Ctx, token: string) {
  const me = await personByToken(ctx, token);
  if (!me) throw new Error('Unknown device token');
  return me;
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
  if (!another) await ctx.db.delete(w._id);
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
        // A deleted wish is gone for its owner, and nobody may learn it was promised.
        if (deleted && w.ownerId === me._id) continue;
        const c =
          w.ownerId === me._id
            ? null
            : await ctx.db
                .query('claims')
                .withIndex('by_wish', (q) => q.eq('wishId', w._id))
                .first();
        // A deleted wish is only kept for the person who promised it.
        if (deleted && c?.giverId !== me._id) continue;
        wishes.push({
          id: w._id as string,
          ownerId: w.ownerId as string,
          title: w.title,
          details: w.details,
          link: w.link,
          createdAt: w._creationTime,
          deleted,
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

/** Opened from a short "use on another device" link: hands the device the person's token. */
export const tokenForLinkCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    if (!LINK_CODE.test(code)) return null;
    const p = await ctx.db
      .query('people')
      .withIndex('by_link_code', (q) => q.eq('linkCode', code))
      .unique();
    return p ? { id: p._id as string, token: p.token } : null;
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

const langArg = v.union(v.literal('de'), v.literal('en'));

/** Creates the person for this device token, or renames them if they exist. */
export const setName = mutation({
  args: { token: v.string(), name: v.string() },
  handler: async (ctx, { token, name }) => {
    if (token.length < 20) throw new Error('Token too short');
    const n = clean(name, 60);
    if (!n) throw new Error('Name missing');
    const me = await personByToken(ctx, token);
    if (me) {
      await ctx.db.patch(me._id, { name: n });
      return me._id;
    }
    return await ctx.db.insert('people', { name: n, token, color: pickColor() });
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
      await ctx.db.delete(w._id);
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

export const addWish = mutation({
  args: { token: v.string(), ...wishFields },
  handler: async (ctx, { token, ...fields }) => {
    const me = await requireMe(ctx, token);
    const f = cleanWish(fields);
    if (!f.title) throw new Error('Title missing');
    return await ctx.db.insert('wishes', { ownerId: me._id, ...f });
  },
});

export const updateWish = mutation({
  args: { token: v.string(), id: v.id('wishes'), ...wishFields },
  handler: async (ctx, { token, id, ...fields }) => {
    const me = await requireMe(ctx, token);
    const w = await ctx.db.get(id);
    if (!w || w.ownerId !== me._id || w.deletedAt !== undefined) return;
    const f = cleanWish(fields);
    if (!f.title) throw new Error('Title missing');
    await ctx.db.patch(id, f);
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
    await ctx.db.delete(id);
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
    if (!w || w.ownerId === me._id || w.deletedAt !== undefined) return;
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
    if (helgaToken.length < 20 || paulToken.length < 20) throw new Error('Token too short');
    const de = lang === 'de';
    const groupColor = pickGroupColor([...(await groupColorsOf(ctx, me._id)), colorOfPerson(me)]);
    const helgaColor = pickColor([colorOfPerson(me), groupColor]);
    const paulColor = pickColor([colorOfPerson(me), helgaColor, groupColor]);
    const helga = await ctx.db.insert('people', { name: 'Helga', color: helgaColor, token: helgaToken, demo: true });
    const paul = await ctx.db.insert('people', { name: 'Paul', color: paulColor, token: paulToken, demo: true });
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
