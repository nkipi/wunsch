/*
 * One-off data fixes, run by hand from the Convex dashboard or the CLI:
 *
 *   npx convex run migrations:recolorAll
 *   npx convex run migrations:dropOrphanClaims
 *   npx convex run migrations:devicesFromTokens
 *
 * They are internal, so the app can't call them.
 */
import { internalMutation } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { GROUP_PALETTE, hueOf, isPersonColor, pickColor, pickGroupColor } from '../src/palette';
import { deleteClaim, hashToken } from './data';

/**
 * Moves everyone to the current palettes and removes clashes: afterwards no two
 * people who share a group have the same colour (as long as nobody shares groups
 * with more people than there are colours), groups get pale tints whose hue
 * differs from their members' and from the members' other groups where
 * possible. Colours that are already fine are kept. Safe to run more than once.
 */
export const recolorAll = internalMutation({
  args: {},
  handler: async (ctx) => {
    const people = await ctx.db.query('people').collect();
    const groups = await ctx.db.query('groups').collect();
    const memberships = await ctx.db.query('memberships').collect();

    const membersOf = new Map<Id<'groups'>, Id<'people'>[]>();
    const groupsOf = new Map<Id<'people'>, Id<'groups'>[]>();
    for (const m of memberships) {
      membersOf.set(m.groupId, [...(membersOf.get(m.groupId) ?? []), m.personId]);
      groupsOf.set(m.personId, [...(groupsOf.get(m.personId) ?? []), m.groupId]);
    }
    const coMembers = (id: Id<'people'>) => {
      const out = new Set<Id<'people'>>();
      for (const g of groupsOf.get(id) ?? []) for (const p of membersOf.get(g) ?? []) if (p !== id) out.add(p);
      return out;
    };

    // People with the most co-members first: they are the hardest to fit.
    const order = [...people].sort((a, b) => coMembers(b._id).size - coMembers(a._id).size);
    const done = new Map<Id<'people'>, string>();
    let changedPeople = 0;
    for (const p of order) {
      const taken = [...coMembers(p._id)].flatMap((id) => (done.has(id) ? [done.get(id)!] : []));
      const keep = isPersonColor(p.color) && !taken.some((c) => hueOf(c) === hueOf(p.color));
      const color = keep ? p.color!.toUpperCase() : pickColor(taken);
      done.set(p._id, color);
      if (color !== p.color) {
        await ctx.db.patch(p._id, { color });
        changedPeople++;
      }
    }

    const groupColor = new Map<Id<'groups'>, string>();
    let changedGroups = 0;
    for (const g of groups) {
      const siblings = new Set<Id<'groups'>>();
      for (const p of membersOf.get(g._id) ?? []) for (const s of groupsOf.get(p) ?? []) if (s !== g._id) siblings.add(s);
      const members = (membersOf.get(g._id) ?? []).flatMap((p) => (done.has(p) ? [done.get(p)!] : []));
      const taken = [...members, ...[...siblings].flatMap((s) => (groupColor.has(s) ? [groupColor.get(s)!] : []))];
      // Keep the group's hue if it still fits, but always at the current group step.
      const hue = hueOf(g.color);
      const keep = hue >= 0 && !taken.some((c) => hueOf(c) === hue);
      const color = keep ? GROUP_PALETTE[hue] : pickGroupColor(taken);
      groupColor.set(g._id, color);
      if (color !== g.color) {
        await ctx.db.patch(g._id, { color });
        changedGroups++;
      }
    }
    return { changedPeople, changedGroups };
  },
});

/**
 * Removes promises whose giver no longer shares any group with the wish's
 * owner, or whose wish is gone. Before issue #3 was fixed, leaving a group kept
 * these, so the wishes stayed "taken" for everyone and nobody could free them.
 * Safe to run more than once.
 */
export const dropOrphanClaims = internalMutation({
  args: {},
  handler: async (ctx) => {
    const groupsOf = new Map<Id<'people'>, Set<Id<'groups'>>>();
    for (const m of await ctx.db.query('memberships').collect()) {
      if (!groupsOf.has(m.personId)) groupsOf.set(m.personId, new Set());
      groupsOf.get(m.personId)!.add(m.groupId);
    }
    const share = (a: Id<'people'>, b: Id<'people'>) =>
      [...(groupsOf.get(a) ?? [])].some((g) => groupsOf.get(b)?.has(g));

    let removed = 0;
    for (const c of await ctx.db.query('claims').collect()) {
      const w = await ctx.db.get(c.wishId);
      if (!w || !share(c.giverId, w.ownerId)) {
        await deleteClaim(ctx, c);
        removed++;
      }
    }
    return { removed };
  },
});

/**
 * Before #31 all of a person's devices shared the plain token in
 * `people.token`. This turns it into one "earlier devices" row in `devices`,
 * keeping only its hash, and removes the plain token. Nobody is signed out:
 * each of those devices gets a token of its own the next time it opens the
 * app (`openDevice`). Safe to run more than once.
 */
export const devicesFromTokens = internalMutation({
  args: {},
  handler: async (ctx) => {
    let moved = 0;
    for (const p of await ctx.db.query('people').collect()) {
      if (p.token === undefined) continue;
      const tokenHash = await hashToken(p.token);
      const already = await ctx.db
        .query('devices')
        .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
        .first();
      if (!already) {
        await ctx.db.insert('devices', { personId: p._id, tokenHash, earlier: true, lastUsedAt: Date.now() });
      }
      await ctx.db.patch(p._id, { token: undefined });
      moved++;
    }
    return { moved };
  },
});
