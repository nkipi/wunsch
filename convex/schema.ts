import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  /** One row per person. Who is signed in where is in `devices`. */
  people: defineTable({
    name: v.string(),
    color: v.string(),
    /**
     * Before #31 every device of a person shared this one plain token. The
     * migration `migrations:devicesFromTokens` moves it into `devices` (as a
     * hash) and removes it, so this field and its index go in a later change.
     */
    token: v.optional(v.string()),
    demo: v.optional(v.boolean()),
    /**
     * Short code for the "use on another device" link. Anyone who has it can
     * sign a new device in, so it is just as secret as a token. Reusable until
     * the person makes a new link (`rotateLinkCode`).
     */
    linkCode: v.optional(v.string()),
    /** Chosen app language, so every device of the person shows the same one. */
    lang: v.optional(v.union(v.literal('de'), v.literal('en'))),
  })
    .index('by_token', ['token'])
    .index('by_link_code', ['linkCode']),

  /**
   * One row per signed-in device. There are no passwords: each device keeps a
   * long random token in localStorage and sends it with every call. Only a
   * SHA-256 hash of it is stored here, so reading the database is not enough
   * to sign in as anyone. (#31, #7)
   */
  devices: defineTable({
    personId: v.id('people'),
    tokenHash: v.string(),
    /** Made on the device from its browser, like "iPhone · Safari". Missing on earlier devices. */
    label: v.optional(v.string()),
    /**
     * The person's devices from before #31, which all shared one token. The
     * first of them to open the app gets a token of its own and leaves this
     * row to the rest, so the row only stands for devices not opened since.
     */
    earlier: v.optional(v.boolean()),
    lastUsedAt: v.number(),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_person', ['personId']),

  wishes: defineTable({
    ownerId: v.id('people'),
    title: v.string(),
    details: v.string(),
    link: v.string(),
    /**
     * Set when the owner deleted a wish someone had promised. The wish then
     * stays only for its giver, so they know what happened to a gift they may
     * have bought already. It goes for good once the promise goes.
     */
    deletedAt: v.optional(v.number()),
  }).index('by_owner', ['ownerId']),

  groups: defineTable({
    name: v.string(),
    code: v.string(),
    color: v.string(),
  }).index('by_code', ['code']),

  memberships: defineTable({
    groupId: v.id('groups'),
    personId: v.id('people'),
  })
    .index('by_group', ['groupId'])
    .index('by_person', ['personId'])
    .index('by_group_person', ['groupId', 'personId']),

  /** At most one claim per wish. Never sent to the wish's owner. */
  claims: defineTable({
    wishId: v.id('wishes'),
    giverId: v.id('people'),
  })
    .index('by_wish', ['wishId'])
    .index('by_giver', ['giverId']),
});
