/*
 * One-off data fixes, run by hand from the Convex dashboard or the CLI:
 *
 *   npx convex run migrations:recolorAll
 *
 * They are internal, so the app can't call them.
 */
import { internalMutation } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { PALETTE, pickColor } from '../src/palette';

const inPalette = (c: string | undefined) => !!c && (PALETTE as readonly string[]).includes(c.toUpperCase());

/**
 * Moves everyone to the current palette and removes clashes: afterwards no two
 * people who share a group have the same colour (as long as nobody shares groups
 * with more people than there are colours), and a person's groups look
 * different from each other where possible. Colours that are already fine are
 * kept. Safe to run more than once.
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
      const keep = inPalette(p.color) && !taken.includes(p.color!.toUpperCase());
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
      const taken = [...siblings].flatMap((s) => (groupColor.has(s) ? [groupColor.get(s)!] : []));
      const keep = inPalette(g.color) && !taken.includes(g.color!.toUpperCase());
      const color = keep ? g.color!.toUpperCase() : pickColor(taken);
      groupColor.set(g._id, color);
      if (color !== g.color) {
        await ctx.db.patch(g._id, { color });
        changedGroups++;
      }
    }
    return { changedPeople, changedGroups };
  },
});
