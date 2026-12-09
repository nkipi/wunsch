/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import { GROUP_PALETTE, PALETTE, hueOf } from '../src/palette';
import schema from './schema';
import { hashToken } from './data';
import type { Id } from './_generated/dataModel';

const modules = import.meta.glob('./**/*.ts');
const tok = (n: string) => n.padEnd(40, 'x');

// Dev and previews set ALLOW_DEMO=true; production leaves it out.
const allowDemo = () => vi.stubEnv('ALLOW_DEMO', 'true');
afterEach(() => vi.unstubAllEnvs());

async function setup() {
  const t = convexTest(schema, modules);
  const anna = await t.mutation(api.data.setName, { token: tok('anna'), name: 'Anna' });
  const ben = await t.mutation(api.data.setName, { token: tok('ben'), name: 'Ben' });
  const carl = await t.mutation(api.data.setName, { token: tok('carl'), name: 'Carl' });
  const groupId = await t.mutation(api.data.createGroup, { token: tok('anna'), name: 'Family' });
  const snap = await t.query(api.data.snapshot, { token: tok('anna') });
  const code = snap!.groups[0].code;
  await t.mutation(api.data.joinGroup, { token: tok('ben'), code });
  const wishId = await t.mutation(api.data.addWish, { token: tok('anna'), title: 'Book', details: '', link: '' });
  return { t, anna, ben, carl, groupId, code, wishId };
}

describe('Wunsch data rules', () => {
  test('the owner never receives claims on their own wishes', async () => {
    const { t, ben, wishId } = await setup();
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });

    const benView = await t.query(api.data.snapshot, { token: tok('ben') });
    expect(benView!.claims[wishId]).toBe(ben);

    const annaView = await t.query(api.data.snapshot, { token: tok('anna') });
    expect(annaView!.wishes.map((w) => w.id)).toContain(wishId);
    expect(annaView!.claims).toEqual({});
  });

  test('people outside the group see nothing and cannot claim', async () => {
    const { t, wishId } = await setup();
    const carlView = await t.query(api.data.snapshot, { token: tok('carl') });
    expect(carlView!.groups).toEqual([]);
    expect(carlView!.wishes).toEqual([]);
    await t.mutation(api.data.claim, { token: tok('carl'), wishId });
    const benView = await t.query(api.data.snapshot, { token: tok('ben') });
    expect(benView!.claims).toEqual({});
  });

  test('owners cannot claim their own wish, and a wish can only be claimed once', async () => {
    const { t, ben, wishId, code } = await setup();
    await t.mutation(api.data.claim, { token: tok('anna'), wishId });
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code });
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    await t.mutation(api.data.claim, { token: tok('carl'), wishId });
    const carlView = await t.query(api.data.snapshot, { token: tok('carl') });
    expect(carlView!.claims[wishId]).toBe(ben);
    // Only the giver can undo it.
    await t.mutation(api.data.unclaim, { token: tok('carl'), wishId });
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims[wishId]).toBe(ben);
  });

  test('only the owner can edit or remove a wish', async () => {
    const { t, wishId } = await setup();
    await t.mutation(api.data.updateWish, { token: tok('ben'), id: wishId, title: 'Hacked', details: '', link: '' });
    await t.mutation(api.data.removeWish, { token: tok('ben'), id: wishId });
    const view = await t.query(api.data.snapshot, { token: tok('anna') });
    expect(view!.wishes).toHaveLength(1);
    expect(view!.wishes[0].title).toBe('Book');
  });

  test('any member can rename a group; nobody else can, and the name cannot be empty', async () => {
    const { t, groupId } = await setup();
    await t.mutation(api.data.renameGroup, { token: tok('ben'), groupId: groupId as never, name: '  Christmas 2026  ' });
    const annaView = await t.query(api.data.snapshot, { token: tok('anna') });
    expect(annaView!.groups[0].name).toBe('Christmas 2026');

    await expect(
      t.mutation(api.data.renameGroup, { token: tok('carl'), groupId: groupId as never, name: 'Hacked' }),
    ).rejects.toThrow();
    await expect(t.mutation(api.data.renameGroup, { token: tok('anna'), groupId: groupId as never, name: '   ' })).rejects.toThrow();
    const after = await t.query(api.data.snapshot, { token: tok('ben') });
    expect(after!.groups[0].name).toBe('Christmas 2026');
  });

  test('tokens are never sent to anyone', async () => {
    const { t } = await setup();
    const view = await t.query(api.data.snapshot, { token: tok('ben') });
    expect(JSON.stringify(view)).not.toContain('xxxx');
  });

  test('a token from another device signs in as the same person', async () => {
    const { t, anna } = await setup();
    expect(await t.query(api.data.checkToken, { token: tok('anna') })).toBe(anna);
    expect(await t.query(api.data.checkToken, { token: tok('nobody') })).toBeNull();
  });

  test('invite codes reveal only the group name and colour', async () => {
    const { t, code } = await setup();
    const invite = await t.query(api.data.inviteByCode, { code });
    expect(Object.keys(invite!).sort()).toEqual(['code', 'color', 'id', 'name']);
    expect(GROUP_PALETTE).toContain(invite!.color);
    expect(await t.query(api.data.inviteByCode, { code: 'nope' })).toBeNull();
  });

  test('leaving the last member deletes the group; deleting an account cleans up', async () => {
    const { t, groupId, wishId } = await setup();
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    await t.mutation(api.data.deleteAccount, { token: tok('anna') });
    const benView = await t.query(api.data.snapshot, { token: tok('ben') });
    expect(benView!.wishes).toEqual([]);
    expect(benView!.claims).toEqual({});
    await t.mutation(api.data.leaveGroup, { token: tok('ben'), groupId: groupId as never });
    expect((await t.query(api.data.snapshot, { token: tok('ben') }))!.groups).toEqual([]);
    expect(await t.query(api.data.snapshot, { token: tok('anna') })).toBeNull();
  });

  test('people who share no group with the giver see the wish as taken, but not by whom', async () => {
    const { t, carl } = await setup();
    // Ben is in Family with Anna, and in Friends with Carl. Anna and Carl share no group.
    const friends = await t.mutation(api.data.createGroup, { token: tok('ben'), name: 'Friends' });
    const friendsCode = (await t.query(api.data.snapshot, { token: tok('ben') }))!.groups.find((g) => g.id === friends)!.code;
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code: friendsCode });
    const benWish = await t.mutation(api.data.addWish, { token: tok('ben'), title: 'Scarf', details: '', link: '' });
    await t.mutation(api.data.claim, { token: tok('carl'), wishId: benWish });

    const annaView = (await t.query(api.data.snapshot, { token: tok('anna') }))!;
    expect(benWish in annaView.claims).toBe(true);
    expect(annaView.claims[benWish]).toBeNull();
    expect(annaView.people[carl]).toBeUndefined();
    expect(JSON.stringify(annaView)).not.toContain('Carl');
    // Anna cannot promise it a second time.
    await t.mutation(api.data.claim, { token: tok('anna'), wishId: benWish });
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims[benWish]).toBe(carl);
  });

  test('when the giver leaves, their promise goes and the wish is free again', async () => {
    const { t, groupId, wishId, code } = await setup();
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code });
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    await t.mutation(api.data.leaveGroup, { token: tok('ben'), groupId: groupId as never });

    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims).toEqual({});
    // Carl can promise it now.
    await t.mutation(api.data.claim, { token: tok('carl'), wishId });
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims[wishId]).toBeDefined();
  });

  test('when the owner leaves, promises from people they no longer share a group with go', async () => {
    const { t, groupId, wishId, code } = await setup();
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code });
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    await t.mutation(api.data.leaveGroup, { token: tok('anna'), groupId: groupId as never });

    // Anna joins again later: her wish starts out free.
    await t.mutation(api.data.joinGroup, { token: tok('anna'), code });
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims).toEqual({});
  });

  test('promises stay when the two people still share another group', async () => {
    const { t, ben, groupId, wishId } = await setup();
    const other = await t.mutation(api.data.createGroup, { token: tok('anna'), name: 'Friends' });
    const otherCode = (await t.query(api.data.snapshot, { token: tok('anna') }))!.groups.find((g) => g.id === other)!.code;
    await t.mutation(api.data.joinGroup, { token: tok('ben'), code: otherCode });
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code: otherCode });
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });

    await t.mutation(api.data.leaveGroup, { token: tok('ben'), groupId: groupId as never });
    expect((await t.query(api.data.snapshot, { token: tok('ben') }))!.claims[wishId]).toBe(ben);
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims[wishId]).toBe(ben);
  });

  test('the migration removes promises left behind by people who left before the fix', async () => {
    const { t, groupId, wishId, ben, code } = await setup();
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code });
    // How the data looked before: Ben left, his promise stayed.
    await t.run(async (ctx) => {
      await ctx.db.insert('claims', { wishId: wishId as never, giverId: ben as never });
      const m = await ctx.db
        .query('memberships')
        .withIndex('by_group_person', (q) => q.eq('groupId', groupId as never).eq('personId', ben as never))
        .unique();
      await ctx.db.delete(m!._id);
    });
    // Stuck: still taken for Carl, by someone he no longer shares a group with.
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims[wishId]).toBeNull();

    expect(await t.mutation(internal.migrations.dropOrphanClaims, {})).toEqual({ removed: 1 });
    expect((await t.query(api.data.snapshot, { token: tok('carl') }))!.claims).toEqual({});
    expect(await t.mutation(internal.migrations.dropOrphanClaims, {})).toEqual({ removed: 0 });
  });

  test('demo data gives the new person a group with Helga and Paul', async () => {
    allowDemo();
    const t = convexTest(schema, modules);
    await t.mutation(api.data.setName, { token: tok('me'), name: 'Me' });
    const demo = await t.mutation(api.data.seedDemo, { token: tok('me'), helgaToken: tok('h'), paulToken: tok('p'), lang: 'de' });
    const view = await t.query(api.data.snapshot, { token: tok('me') });
    expect(view!.groups[0].memberIds).toHaveLength(3);
    expect(Object.values(view!.claims)).toEqual([demo.paul]);
    expect(await t.query(api.data.checkToken, { token: tok('h') })).toBe(demo.helga);
  });

  test('production refuses demo data: nobody new appears', async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.data.setName, { token: tok('me'), name: 'Me' });
    for (const value of [undefined, 'false', '1']) {
      if (value !== undefined) vi.stubEnv('ALLOW_DEMO', value);
      await expect(
        t.mutation(api.data.seedDemo, { token: tok('me'), helgaToken: tok('h'), paulToken: tok('p'), lang: 'de' }),
      ).rejects.toThrow('Demo data is turned off');
    }
    const view = await t.query(api.data.snapshot, { token: tok('me') });
    expect(Object.keys(view!.people)).toHaveLength(1);
    expect(view!.groups).toEqual([]);
    expect(await t.query(api.data.checkToken, { token: tok('h') })).toBeNull();
  });

  test('short link codes stay the same, and only the owner ever sees theirs', async () => {
    const { t } = await setup();
    const code = await t.mutation(api.data.linkCode, { token: tok('anna'), code: 'abcdefghjkmn' });
    expect(code).toBe('abcdefghjkmn');
    // Asking again keeps the first code.
    expect(await t.mutation(api.data.linkCode, { token: tok('anna'), code: 'pqrstuvwxyz2' })).toBe(code);
    // Taken codes and badly formed codes are refused.
    await expect(t.mutation(api.data.linkCode, { token: tok('ben'), code })).rejects.toThrow();
    await expect(t.mutation(api.data.linkCode, { token: tok('ben'), code: 'short' })).rejects.toThrow();
    // Link codes are never shown to other people.
    const view = await t.query(api.data.snapshot, { token: tok('ben') });
    expect(JSON.stringify(view)).not.toContain(code);
  });
});

describe('devices (#31, #1, #7)', () => {
  const CODE = 'abcdefghjkmn';
  async function withLink() {
    const s = await setup();
    await s.t.mutation(api.data.linkCode, { token: tok('anna'), code: CODE });
    return s;
  }
  const devicesOf = (t: Awaited<ReturnType<typeof setup>>['t'], token: string) =>
    t.query(api.data.listDevices, { token });

  test('opening the link twice signs in two devices, each with its own token', async () => {
    const { t, anna } = await withLink();
    expect(await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone'), label: 'iPhone · Safari' })).toEqual({ id: anna, token: tok('phone') });
    expect(await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('laptop'), label: 'Mac · Chrome' })).toEqual({ id: anna, token: tok('laptop') });
    for (const token of [tok('anna'), tok('phone'), tok('laptop')]) {
      expect((await t.query(api.data.snapshot, { token }))!.me).toBe(anna);
    }
    const list = await devicesOf(t, tok('phone'));
    expect(list!.map((d) => d.label).sort()).toEqual(['Mac · Chrome', 'iPhone · Safari', null]);
    expect(list!.filter((d) => d.current).map((d) => d.label)).toEqual(['iPhone · Safari']);
    // Opening it again on the same device (an answer lost on the way) adds nothing.
    await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone'), label: 'iPhone · Safari' });
    expect(await devicesOf(t, tok('anna'))).toHaveLength(3);
    // Nor does opening it from a bookmark on a device that is already signed in: it keeps its token.
    expect(
      await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('fresh'), currentToken: tok('laptop') }),
    ).toEqual({ id: anna, token: tok('laptop') });
    expect(await devicesOf(t, tok('anna'))).toHaveLength(3);
    // A device signed in as someone else becomes a new device of Anna's.
    expect(
      await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('bens-pc'), currentToken: tok('ben') }),
    ).toEqual({ id: anna, token: tok('bens-pc') });
    expect(await devicesOf(t, tok('anna'))).toHaveLength(4);
  });

  test('unknown or badly formed link codes sign nobody in', async () => {
    const { t } = await withLink();
    expect(await t.mutation(api.data.redeemLinkCode, { code: 'pqrstuvwxyz2', token: tok('x') })).toBeNull();
    expect(await t.mutation(api.data.redeemLinkCode, { code: 'short', token: tok('x') })).toBeNull();
    expect(await t.query(api.data.checkToken, { token: tok('x') })).toBeNull();
  });

  test('a token already in use cannot be used for a new device', async () => {
    const { t } = await withLink();
    await expect(t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('ben') })).rejects.toThrow('Token taken');
  });

  test('no plain token is stored anywhere, and the device list shows none', async () => {
    const { t } = await withLink();
    await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone') });
    const everything = await t.run(async (ctx) => ({
      people: await ctx.db.query('people').collect(),
      devices: await ctx.db.query('devices').collect(),
    }));
    const dump = JSON.stringify(everything);
    expect(dump).not.toContain('xxxx');
    expect(everything.devices.every((d) => /^[0-9a-f]{64}$/.test(d.tokenHash))).toBe(true);
    const listed = JSON.stringify(await devicesOf(t, tok('anna')));
    expect(listed).not.toContain('xxxx');
    for (const d of everything.devices) expect(listed).not.toContain(d.tokenHash);
  });

  test('people only see and sign out their own devices', async () => {
    const { t } = await withLink();
    await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone') });
    expect(await devicesOf(t, tok('ben'))).toHaveLength(1);
    const phone = (await devicesOf(t, tok('anna')))!.find((d) => !d.current)!;
    await t.mutation(api.data.signOutDevice, { token: tok('ben'), deviceId: phone.id as never });
    expect(await t.query(api.data.checkToken, { token: tok('phone') })).not.toBeNull();
    expect(await devicesOf(t, tok('nobody'))).toBeNull();
  });

  test('a signed-out device stops working at once; the others keep working', async () => {
    const { t, anna } = await withLink();
    await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone') });
    const phone = (await devicesOf(t, tok('anna')))!.find((d) => !d.current)!;
    await t.mutation(api.data.signOutDevice, { token: tok('anna'), deviceId: phone.id as never });
    expect(await t.query(api.data.snapshot, { token: tok('phone') })).toBeNull();
    await expect(t.mutation(api.data.addWish, { token: tok('phone'), title: 'X', details: '', link: '' })).rejects.toThrow();
    expect(await t.mutation(api.data.openDevice, { token: tok('phone'), newToken: tok('phone2') })).toBeNull();
    expect((await t.query(api.data.snapshot, { token: tok('anna') }))!.me).toBe(anna);
    expect(await devicesOf(t, tok('anna'))).toHaveLength(1);
  });

  test('a new link stops the old one; devices stay signed in', async () => {
    const { t, anna } = await withLink();
    await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone') });
    expect(await t.mutation(api.data.rotateLinkCode, { token: tok('anna'), code: 'pqrstuvwxyz2' })).toBe('pqrstuvwxyz2');
    expect(await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('thief') })).toBeNull();
    expect((await t.mutation(api.data.redeemLinkCode, { code: 'pqrstuvwxyz2', token: tok('tablet') }))!.id).toBe(anna);
    expect(await t.mutation(api.data.linkCode, { token: tok('phone'), code: CODE })).toBe('pqrstuvwxyz2');
    expect(await devicesOf(t, tok('anna'))).toHaveLength(3);
    // Codes someone else has, and badly formed ones, are refused.
    await t.mutation(api.data.linkCode, { token: tok('ben'), code: 'bbbbbbbbbbbb' });
    await expect(t.mutation(api.data.rotateLinkCode, { token: tok('anna'), code: 'bbbbbbbbbbbb' })).rejects.toThrow();
    await expect(t.mutation(api.data.rotateLinkCode, { token: tok('anna'), code: 'short' })).rejects.toThrow();
  });

  test('opening the app notes the last use at most once an hour and fills in a missing label', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-08T10:00:00Z'));
      const { t } = await setup();
      const first = (await devicesOf(t, tok('anna')))![0];
      expect(first.label).toBeNull();
      vi.setSystemTime(new Date('2026-12-08T10:30:00Z'));
      expect(await t.mutation(api.data.openDevice, { token: tok('anna'), newToken: tok('n1'), label: 'Mac · Safari' })).toBe(tok('anna'));
      let now = (await devicesOf(t, tok('anna')))![0];
      expect(now.label).toBe('Mac · Safari');
      expect(now.lastUsedAt).toBe(first.lastUsedAt);
      vi.setSystemTime(new Date('2026-12-08T11:30:00Z'));
      await t.mutation(api.data.openDevice, { token: tok('anna'), newToken: tok('n2'), label: 'Other' });
      now = (await devicesOf(t, tok('anna')))![0];
      expect(now.lastUsedAt).toBe(Date.parse('2026-12-08T11:30:00Z'));
      expect(now.label).toBe('Mac · Safari');
    } finally {
      vi.useRealTimers();
    }
  });

  test('each device behind a "Devices from before" row gets a token of its own', async () => {
    const { t, anna } = await setup();
    // What the migration in #31 left for each person: one row for all the
    // devices that shared their old token.
    await t.run(async (ctx) =>
      ctx.db.insert('devices', { personId: anna, tokenHash: await hashToken(tok('old')), earlier: true, lastUsedAt: 0 }),
    );
    expect((await t.query(api.data.snapshot, { token: tok('old') }))!.me).toBe(anna);
    // The phone opens the app and moves to a token of its own; the row stays for the laptop.
    expect(await t.mutation(api.data.openDevice, { token: tok('old'), newToken: tok('phone'), label: 'iPhone · Safari' })).toBe(tok('phone'));
    expect(await t.mutation(api.data.openDevice, { token: tok('old'), newToken: tok('laptop'), label: 'Mac · Chrome' })).toBe(tok('laptop'));
    const list = await t.query(api.data.listDevices, { token: tok('phone') });
    expect(list!.map((d) => [d.label, d.earlier, d.current])).toEqual(
      expect.arrayContaining([
        ['iPhone · Safari', false, true],
        ['Mac · Chrome', false, false],
        [null, true, false],
      ]),
    );
    // Signing out the earlier devices stops the old token, not the new ones.
    const earlier = list!.find((d) => d.earlier)!;
    await t.mutation(api.data.signOutDevice, { token: tok('phone'), deviceId: earlier.id as never });
    expect(await t.query(api.data.checkToken, { token: tok('old') })).toBeNull();
    expect(await t.query(api.data.checkToken, { token: tok('laptop') })).toBe(anna);
  });

  test('deleting an account deletes its devices', async () => {
    const { t } = await withLink();
    await t.mutation(api.data.redeemLinkCode, { code: CODE, token: tok('phone') });
    await t.mutation(api.data.deleteAccount, { token: tok('anna') });
    expect(await t.query(api.data.checkToken, { token: tok('phone') })).toBeNull();
    const left = await t.run((ctx) => ctx.db.query('devices').collect());
    expect(left).toHaveLength(2); // Ben and Carl
  });
});

describe('deleting a promised wish', () => {
  async function promised() {
    const s = await setup();
    await s.t.mutation(api.data.joinGroup, { token: tok('carl'), code: s.code });
    await s.t.mutation(api.data.claim, { token: tok('ben'), wishId: s.wishId });
    await s.t.mutation(api.data.removeWish, { token: tok('anna'), id: s.wishId });
    const view = (who: string) => s.t.query(api.data.snapshot, { token: tok(who) });
    const rowExists = () => s.t.run(async (ctx) => (await ctx.db.get(s.wishId)) !== null);
    return { ...s, view, rowExists };
  }

  test('the owner and the group stop seeing it, the giver still sees it, marked as deleted', async () => {
    const { wishId, ben, view } = await promised();
    expect((await view('anna'))!.wishes).toEqual([]);
    const carl = (await view('carl'))!;
    expect(carl.wishes).toEqual([]);
    expect(carl.claims).toEqual({});

    const benView = (await view('ben'))!;
    expect(benView.wishes).toHaveLength(1);
    expect(benView.wishes[0]).toMatchObject({ id: wishId, title: 'Book', deleted: true });
    expect(benView.claims[wishId]).toBe(ben);
  });

  test('a wish nobody promised is deleted as before', async () => {
    const { t, wishId } = await setup();
    await t.mutation(api.data.removeWish, { token: tok('anna'), id: wishId });
    expect(await t.run(async (ctx) => ctx.db.get(wishId))).toBeNull();
    expect((await t.query(api.data.snapshot, { token: tok('ben') }))!.wishes).toEqual([]);
  });

  test('when the giver lets it go, it is gone for good', async () => {
    const { t, wishId, view, rowExists } = await promised();
    await t.mutation(api.data.unclaim, { token: tok('ben'), wishId });
    expect((await view('ben'))!.wishes).toEqual([]);
    expect(await rowExists()).toBe(false);
  });

  test('nobody but the giver can let it go, claim it or change it', async () => {
    const { t, wishId, ben, view, rowExists } = await promised();
    await t.mutation(api.data.unclaim, { token: tok('carl'), wishId });
    await t.mutation(api.data.unclaim, { token: tok('anna'), wishId });
    await t.mutation(api.data.claim, { token: tok('carl'), wishId });
    await t.mutation(api.data.updateWish, { token: tok('anna'), id: wishId, title: 'Back', details: '', link: '' });
    await t.mutation(api.data.removeWish, { token: tok('anna'), id: wishId });
    expect(await rowExists()).toBe(true);
    expect((await view('anna'))!.wishes).toEqual([]);
    expect((await view('carl'))!.wishes).toEqual([]);
    const benView = (await view('ben'))!;
    expect(benView.wishes[0]).toMatchObject({ title: 'Book', deleted: true });
    expect(benView.claims[wishId]).toBe(ben);
  });

  test('the giver sees the latest version of a wish they promised', async () => {
    const { t, wishId } = await setup();
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    await t.mutation(api.data.updateWish, { token: tok('anna'), id: wishId, title: 'Book, hardcover', details: '', link: '' });
    await t.mutation(api.data.removeWish, { token: tok('anna'), id: wishId });
    const benView = (await t.query(api.data.snapshot, { token: tok('ben') }))!;
    expect(benView.wishes[0]).toMatchObject({ title: 'Book, hardcover', deleted: true });
  });

  test('it goes for good when the giver leaves or deletes their account', async () => {
    const left = await promised();
    await left.t.mutation(api.data.leaveGroup, { token: tok('ben'), groupId: left.groupId as never });
    expect(await left.rowExists()).toBe(false);

    const gone = await promised();
    await gone.t.mutation(api.data.deleteAccount, { token: tok('ben') });
    expect(await gone.rowExists()).toBe(false);
  });

  test('wishes still on the list are never marked as deleted', async () => {
    const { t, wishId } = await setup();
    const view = (await t.query(api.data.snapshot, { token: tok('ben') }))!;
    expect(view.wishes.find((w) => w.id === wishId)!.deleted).toBe(false);
  });
});

describe('receiving a wish (#34)', () => {
  async function received(promisedBy?: string) {
    const s = await setup();
    await s.t.mutation(api.data.joinGroup, { token: tok('carl'), code: s.code });
    if (promisedBy) await s.t.mutation(api.data.claim, { token: tok(promisedBy), wishId: s.wishId });
    await s.t.mutation(api.data.markReceived, { token: tok('anna'), id: s.wishId });
    const view = (who: string) => s.t.query(api.data.snapshot, { token: tok(who) });
    return { ...s, view };
  }

  test('the owner keeps it, marked received; it leaves the group, and nobody can promise it', async () => {
    const { t, wishId, view } = await received();
    const anna = (await view('anna'))!;
    expect(anna.wishes[0]).toMatchObject({ id: wishId, received: true, deleted: false });
    expect(anna.claims).toEqual({});
    expect((await view('ben'))!.wishes).toEqual([]);
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    expect(await t.run(async (ctx) => ctx.db.query('claims').collect())).toEqual([]);
  });

  test('the giver still sees it, marked received; the rest of the group does not', async () => {
    const { wishId, ben, view } = await received('ben');
    const benView = (await view('ben'))!;
    expect(benView.wishes[0]).toMatchObject({ id: wishId, received: true });
    expect(benView.claims[wishId]).toBe(ben);
    expect((await view('carl'))!.wishes).toEqual([]);
    // The owner still never learns it was promised.
    expect((await view('anna'))!.claims).toEqual({});
  });

  test('when the giver lets it go, only the promise goes: the owner keeps the wish', async () => {
    const { t, wishId, view } = await received('ben');
    await t.mutation(api.data.unclaim, { token: tok('ben'), wishId });
    expect((await view('ben'))!.wishes).toEqual([]);
    expect((await view('anna'))!.wishes[0]).toMatchObject({ id: wishId, received: true });
  });

  test('putting it back returns it to the list as it was, promise included', async () => {
    const { t, wishId, ben, view } = await received('ben');
    await t.mutation(api.data.putBackWish, { token: tok('anna'), id: wishId });
    expect((await view('anna'))!.wishes[0]).toMatchObject({ received: false });
    const carl = (await view('carl'))!;
    expect(carl.wishes[0]).toMatchObject({ id: wishId, received: false });
    expect(carl.claims[wishId]).toBe(ben);
  });

  test('only the owner can mark it received or put it back, and a received wish cannot be edited', async () => {
    const { t, wishId } = await setup();
    const view = (who: string) => t.query(api.data.snapshot, { token: tok(who) });
    await t.mutation(api.data.markReceived, { token: tok('ben'), id: wishId });
    expect((await view('anna'))!.wishes[0].received).toBe(false);
    await t.mutation(api.data.markReceived, { token: tok('anna'), id: wishId });
    await t.mutation(api.data.putBackWish, { token: tok('ben'), id: wishId });
    await t.mutation(api.data.updateWish, { token: tok('anna'), id: wishId, title: 'Other', details: '', link: '' });
    expect((await view('anna'))!.wishes[0]).toMatchObject({ title: 'Book', received: true });
  });

  test('a received wish the owner deletes stays for its giver, still marked received', async () => {
    const { t, wishId, view } = await received('ben');
    await t.mutation(api.data.removeWish, { token: tok('anna'), id: wishId });
    expect((await view('anna'))!.wishes).toEqual([]);
    expect((await view('ben'))!.wishes[0]).toMatchObject({ received: true, deleted: true });
    await t.mutation(api.data.unclaim, { token: tok('ben'), wishId });
    expect(await t.run(async (ctx) => ctx.db.get(wishId))).toBeNull();
  });

  test('wishes on the list are never marked received', async () => {
    const { t, wishId } = await setup();
    const view = (await t.query(api.data.snapshot, { token: tok('ben') }))!;
    expect(view.wishes.find((w) => w.id === wishId)!.received).toBe(false);
  });
});

describe('colours', () => {
  async function colorsInGroup(t: ReturnType<typeof convexTest>, token: string) {
    const view = await t.query(api.data.snapshot, { token });
    return view!.groups[0].memberIds.map((id) => view!.people[id].color);
  }

  test('someone who joins with a colour already used in the group gets a new one', async () => {
    const { t, anna, ben, code } = await setup();
    const carlId = await t.mutation(api.data.setName, { token: tok('carl'), name: 'Carl' });
    // Give Carl the same colour as Anna before he joins.
    await t.run(async (ctx) => {
      const a = await ctx.db.get(anna as never);
      await ctx.db.patch(carlId as never, { color: (a as { color: string }).color });
    });
    const before = await t.query(api.data.snapshot, { token: tok('anna') });
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code });
    const after = await t.query(api.data.snapshot, { token: tok('anna') });
    // People who were already there keep their colours.
    expect(after!.people[anna].color).toBe(before!.people[anna].color);
    expect(after!.people[ben].color).toBe(before!.people[ben].color);
    const colors = await colorsInGroup(t, tok('anna'));
    expect(new Set(colors).size).toBe(colors.length);
  });

  test("one person's groups all get different colours, and none take their own colour", async () => {
    const t = convexTest(schema, modules);
    const meId = await t.mutation(api.data.setName, { token: tok('me'), name: 'Me' });
    // As many groups as there are hues left once my own hue is out.
    for (let i = 0; i < PALETTE.length - 1; i++) {
      await t.mutation(api.data.createGroup, { token: tok('me'), name: `G${i}` });
    }
    const view = (await t.query(api.data.snapshot, { token: tok('me') }))!;
    const hues = view.groups.map((g) => hueOf(g.color));
    expect(hues).not.toContain(-1);
    expect(new Set(hues).size).toBe(hues.length);
    expect(hues).not.toContain(hueOf(view.people[meId].color));
  });

  test('a group as big as the palette has no repeated colours', async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.data.setName, { token: tok('p0'), name: 'P0' });
    await t.mutation(api.data.createGroup, { token: tok('p0'), name: 'Big family' });
    const code = (await t.query(api.data.snapshot, { token: tok('p0') }))!.groups[0].code;
    for (let i = 1; i < PALETTE.length; i++) {
      await t.mutation(api.data.setName, { token: tok(`p${i}`), name: `P${i}` });
      await t.mutation(api.data.joinGroup, { token: tok(`p${i}`), code });
    }
    const colors = await colorsInGroup(t, tok('p0'));
    expect(colors).toHaveLength(PALETTE.length);
    expect(new Set(colors).size).toBe(PALETTE.length);
  });

  test('demo people and new groups get colours from the palette, different from the caller', async () => {
    allowDemo();
    const t = convexTest(schema, modules);
    await t.mutation(api.data.setName, { token: tok('me'), name: 'Me' });
    await t.mutation(api.data.seedDemo, { token: tok('me'), helgaToken: tok('h'), paulToken: tok('p'), lang: 'en' });
    const view = await t.query(api.data.snapshot, { token: tok('me') });
    const colors = await colorsInGroup(t, tok('me'));
    expect(new Set(colors).size).toBe(3);
    for (const c of colors) expect(PALETTE).toContain(c);
    expect(GROUP_PALETTE).toContain(view!.groups[0].color);
    // The group's hue is nobody's hue.
    expect(colors.map(hueOf)).not.toContain(hueOf(view!.groups[0].color));
  });

  test('a new group never has the hue of the person who made it', async () => {
    for (let i = 0; i < 10; i++) {
      const t = convexTest(schema, modules);
      await t.mutation(api.data.setName, { token: tok('me'), name: 'Me' });
      await t.mutation(api.data.createGroup, { token: tok('me'), name: 'G' });
      const view = await t.query(api.data.snapshot, { token: tok('me') });
      expect(GROUP_PALETTE).toContain(view!.groups[0].color);
      expect(hueOf(view!.groups[0].color)).not.toBe(hueOf(view!.people[view!.me!].color));
    }
  });

  test('someone who joins with the hue of the group gets a new colour', async () => {
    const { t, carl, code } = await setup();
    const groupColor = (await t.query(api.data.snapshot, { token: tok('anna') }))!.groups[0].color!;
    await t.run(async (ctx) => {
      await ctx.db.patch(carl as never, { color: PALETTE[hueOf(groupColor)] });
    });
    await t.mutation(api.data.joinGroup, { token: tok('carl'), code });
    const view = await t.query(api.data.snapshot, { token: tok('carl') });
    expect(hueOf(view!.people[carl].color)).not.toBe(hueOf(groupColor));
  });

  test('the language is saved on the person and read back on every device', async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.data.setName, { token: tok('dora'), name: 'Dora' });
    await t.mutation(api.data.setLang, { token: tok('dora'), lang: 'de' });
    expect((await t.query(api.data.snapshot, { token: tok('dora') }))!.lang).toBe('de');

    // Renaming keeps the saved language; the switch in Profile changes it.
    await t.mutation(api.data.setName, { token: tok('dora'), name: 'Dora B.' });
    expect((await t.query(api.data.snapshot, { token: tok('dora') }))!.lang).toBe('de');
    await t.mutation(api.data.setLang, { token: tok('dora'), lang: 'en' });
    expect((await t.query(api.data.snapshot, { token: tok('dora') }))!.lang).toBe('en');

    // People created before languages were saved have none yet.
    const { t: t2 } = await setup();
    expect((await t2.query(api.data.snapshot, { token: tok('anna') }))!.lang).toBeNull();
  });

  test('the migration gives people who share a group different palette colours', async () => {
    const { t, anna, ben, groupId } = await setup();
    await t.run(async (ctx) => {
      await ctx.db.patch(anna as never, { color: '#ECCA53' });
      await ctx.db.patch(ben as never, { color: '#ECCA53' });
      await ctx.db.patch(groupId as never, { color: '#F08A6C' });
    });
    await t.mutation(internal.migrations.recolorAll, {});
    const colors = await colorsInGroup(t, tok('anna'));
    expect(new Set(colors).size).toBe(2);
    for (const c of colors) expect(PALETTE).toContain(c);
    const group = (await t.query(api.data.snapshot, { token: tok('anna') }))!.groups[0];
    expect(GROUP_PALETTE).toContain(group.color);
    expect(colors.map(hueOf)).not.toContain(hueOf(group.color));
  });
});

describe('wish photos (#14)', () => {
  // A saved link schedules the fetch. Fake timers keep it from running: it needs Node and the network.
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  // Moves the clock on without running anything scheduled, so a new ask gets a new time.
  const later = () => vi.setSystemTime(Date.now() + 1000);

  type T = Awaited<ReturnType<typeof setup>>['t'];
  const fetches = (t: T) =>
    t.run(async (ctx) =>
      (await ctx.db.system.query('_scheduled_functions').collect())
        .filter((f) => f.state.kind === 'pending' && f.name.includes('fetchPreview'))
        .map((f) => f.args[0] as { wishId: string; link: string; since: number }),
    );
  const sinceOf = (t: T, wishId: Id<'wishes'>) =>
    t.run(async (ctx) => (await ctx.db.get(wishId))!.shopPhoto?.since ?? -1);
  /** The shop's answer to the latest ask. */
  const answer = async (
    t: T,
    wishId: Id<'wishes'>,
    link: string,
    found: { title?: string; site?: string; imageId?: Id<'_storage'> } = {},
  ) => t.mutation(internal.data.savePreview, { wishId, link, since: await sinceOf(t, wishId), ...found });
  const photo = (t: T) => t.run((ctx) => ctx.storage.store(new Blob(['jpeg'], { type: 'image/jpeg' })));
  const stored = (t: T, id: Id<'_storage'>) => t.run(async (ctx) => (await ctx.db.system.get(id)) !== null);
  const wishIn = async (t: T, who: string, wishId: string) =>
    (await t.query(api.data.snapshot, { token: tok(who) }))!.wishes.find((w) => w.id === wishId)!;
  const photoIn = async (t: T, who: string, wishId: string) => (await wishIn(t, who, wishId)).photo;
  const askingIn = async (t: T, who: string, wishId: string) => (await wishIn(t, who, wishId)).shopPhoto;
  const edit = (t: T, id: Id<'wishes'>, link: string, details = '') =>
    t.mutation(api.data.updateWish, { token: tok('anna'), id, title: 'Book', details, link });

  test('saving a link asks the shop once; saving again does not', async () => {
    const { t, wishId } = await setup();
    expect(await fetches(t)).toEqual([]);
    const id = await t.mutation(api.data.addWish, { token: tok('anna'), title: 'Scarf', details: 'Grey', link: 'shop.de/scarf' });
    expect(await fetches(t)).toMatchObject([{ wishId: id, link: 'shop.de/scarf' }]);
    // Only the owner sees that the shop is being asked.
    expect(await askingIn(t, 'anna', id)).toBe('asking');
    expect(await askingIn(t, 'ben', id)).toBeNull();

    await t.mutation(api.data.updateWish, { token: tok('anna'), id, title: 'Scarf', details: 'Blue', link: 'shop.de/scarf' });
    await edit(t, wishId, '');
    expect(await fetches(t)).toHaveLength(1);
  });

  test('everyone sees the photo copied from the shop', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    await answer(t, wishId, 'shop.de/b', { title: 'The Book', site: 'Shop', imageId: await photo(t) });
    for (const who of ['anna', 'ben']) {
      const p = await photoIn(t, who, wishId);
      expect(p).toMatchObject({ own: false });
      expect(p!.url).toMatch(/^https?:\/\//);
    }
    expect(await askingIn(t, 'anna', wishId)).toBeNull();
  });

  test('a shop that sends nothing: no photo, the owner is told, and only asking again asks again', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    await answer(t, wishId, 'shop.de/b', { site: 'shop.de' });
    expect(await photoIn(t, 'ben', wishId)).toBeNull();
    expect(await askingIn(t, 'anna', wishId)).toBe('nothing');

    await edit(t, wishId, 'shop.de/b', 'Any');
    expect(await fetches(t)).toHaveLength(1);

    await t.mutation(api.data.askShopAgain, { token: tok('ben'), id: wishId });
    expect(await fetches(t)).toHaveLength(1);
    later();
    await t.mutation(api.data.askShopAgain, { token: tok('anna'), id: wishId });
    expect(await fetches(t)).toHaveLength(2);
    expect(await askingIn(t, 'anna', wishId)).toBe('asking');
    // A second tap while it is asking doesn't ask twice.
    await t.mutation(api.data.askShopAgain, { token: tok('anna'), id: wishId });
    expect(await fetches(t)).toHaveLength(2);
  });

  test('a shop that never answers counts as nothing after a while', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    const since = await sinceOf(t, wishId);
    await t.mutation(internal.data.stopAsking, { wishId, since: since - 1 });
    expect(await askingIn(t, 'anna', wishId)).toBe('asking');
    await t.mutation(internal.data.stopAsking, { wishId, since });
    expect(await askingIn(t, 'anna', wishId)).toBe('nothing');

    // The shop still answering late is welcome.
    await answer(t, wishId, 'shop.de/b', { imageId: await photo(t) });
    expect(await photoIn(t, 'ben', wishId)).toMatchObject({ own: false });
  });

  test('a new link drops the old photo; a late answer for the old link is thrown away', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/a');
    const first = await photo(t);
    await answer(t, wishId, 'shop.de/a', { title: 'A', imageId: first });
    const askedForA = await sinceOf(t, wishId);

    later();
    await edit(t, wishId, 'shop.de/b');
    expect(await photoIn(t, 'ben', wishId)).toBeNull();
    expect(await stored(t, first)).toBe(false);
    expect((await fetches(t)).map((s) => s.link)).toEqual(['shop.de/a', 'shop.de/b']);

    const late = await photo(t);
    await t.mutation(internal.data.savePreview, { wishId, link: 'shop.de/a', since: askedForA, imageId: late });
    expect(await photoIn(t, 'ben', wishId)).toBeNull();
    expect(await stored(t, late)).toBe(false);
  });

  test('only the owner can delete the photo; saving again does not bring it back', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    const imageId = await photo(t);
    await answer(t, wishId, 'shop.de/b', { title: 'The Book', site: 'Shop', imageId });

    await t.mutation(api.data.deleteWishPhoto, { token: tok('ben'), id: wishId });
    expect(await stored(t, imageId)).toBe(true);

    await t.mutation(api.data.deleteWishPhoto, { token: tok('anna'), id: wishId });
    expect(await stored(t, imageId)).toBe(false);
    expect(await photoIn(t, 'ben', wishId)).toBeNull();
    expect(await askingIn(t, 'anna', wishId)).toBeNull();
    await edit(t, wishId, 'shop.de/b', 'Any');
    expect(await fetches(t)).toHaveLength(1);
  });

  test('a wish deleted for good takes its photo with it', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    const imageId = await photo(t);
    await answer(t, wishId, 'shop.de/b', { title: 'The Book', imageId });

    // Promised: it stays for the giver, photo and all, until they let it go.
    await t.mutation(api.data.claim, { token: tok('ben'), wishId });
    await t.mutation(api.data.removeWish, { token: tok('anna'), id: wishId });
    expect(await photoIn(t, 'ben', wishId)).toMatchObject({ own: false });
    await t.mutation(api.data.unclaim, { token: tok('ben'), wishId });
    expect(await stored(t, imageId)).toBe(false);

    const other = await t.mutation(api.data.addWish, { token: tok('anna'), title: 'Pen', details: '', link: 'shop.de/p' });
    const pen = await photo(t);
    await answer(t, other, 'shop.de/p', { title: 'Pen', imageId: pen });
    await t.mutation(api.data.deleteAccount, { token: tok('anna') });
    expect(await stored(t, pen)).toBe(false);
  });

  test("the owner's own photo replaces the shop's and stays when the link changes", async () => {
    const { t, wishId } = await setup();
    const id = wishId;
    await edit(t, id, 'shop.de/b');
    const shop = await photo(t);
    await answer(t, id, 'shop.de/b', { title: 'The Book', imageId: shop });

    // Ben can't put a photo on Anna's wish.
    const bens = await photo(t);
    await expect(t.mutation(api.data.setWishPhoto, { token: tok('ben'), id, storageId: bens })).rejects.toThrow();
    expect(await photoIn(t, 'ben', id)).toMatchObject({ own: false });

    const own = await photo(t);
    await t.mutation(api.data.setWishPhoto, { token: tok('anna'), id, storageId: own });
    expect(await photoIn(t, 'ben', id)).toMatchObject({ own: true });
    expect(await stored(t, shop)).toBe(false);

    // A new link keeps it, and doesn't ask the shop: its photo would replace it.
    await edit(t, id, 'shop.de/c');
    expect(await photoIn(t, 'ben', id)).toMatchObject({ own: true });
    expect((await fetches(t)).map((s) => s.link)).toEqual(['shop.de/b']);

    // A second one replaces the first.
    const second = await photo(t);
    await t.mutation(api.data.setWishPhoto, { token: tok('anna'), id, storageId: second });
    expect(await stored(t, own)).toBe(false);

    await t.mutation(api.data.deleteWishPhoto, { token: tok('anna'), id });
    expect(await stored(t, second)).toBe(false);
    expect(await photoIn(t, 'ben', id)).toBeNull();
  });

  test('asking the shop again replaces the own photo only once the shop sends one', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    await answer(t, wishId, 'shop.de/b', { imageId: await photo(t) });
    const own = await photo(t);
    await t.mutation(api.data.setWishPhoto, { token: tok('anna'), id: wishId, storageId: own });

    later();
    await t.mutation(api.data.askShopAgain, { token: tok('anna'), id: wishId });
    await answer(t, wishId, 'shop.de/b', { title: 'The Book' });
    expect(await photoIn(t, 'ben', wishId)).toMatchObject({ own: true });
    expect(await askingIn(t, 'anna', wishId)).toBe('nothing');

    later();
    await t.mutation(api.data.askShopAgain, { token: tok('anna'), id: wishId });
    const shop = await photo(t);
    await answer(t, wishId, 'shop.de/b', { imageId: shop });
    expect(await photoIn(t, 'ben', wishId)).toMatchObject({ own: false });
    expect(await stored(t, own)).toBe(false);
  });

  test('an answer that comes after the owner uploaded a photo is thrown away', async () => {
    const { t, wishId } = await setup();
    await edit(t, wishId, 'shop.de/b');
    const asked = await sinceOf(t, wishId);
    const own = await photo(t);
    await t.mutation(api.data.setWishPhoto, { token: tok('anna'), id: wishId, storageId: own });
    const shop = await photo(t);
    await t.mutation(internal.data.savePreview, { wishId, link: 'shop.de/b', since: asked, imageId: shop });
    expect(await photoIn(t, 'ben', wishId)).toMatchObject({ own: true });
    expect(await stored(t, shop)).toBe(false);
  });

  test('a file that is not a photo is refused and deleted', async () => {
    const { t, wishId } = await setup();
    const svg = await t.run((ctx) => ctx.storage.store(new Blob(['<svg/>'], { type: 'image/svg+xml' })));
    expect(await t.mutation(api.data.setWishPhoto, { token: tok('anna'), id: wishId, storageId: svg })).toBe(false);
    expect(await stored(t, svg)).toBe(false);
    expect(await photoIn(t, 'anna', wishId)).toBeNull();
  });

  test('deleting the account deletes own photos too', async () => {
    const { t, wishId } = await setup();
    const own = await photo(t);
    await t.mutation(api.data.setWishPhoto, { token: tok('anna'), id: wishId, storageId: own });
    await t.mutation(api.data.deleteAccount, { token: tok('anna') });
    expect(await stored(t, own)).toBe(false);
  });
});
