import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  /** One row per person. Who is signed in where is in `devices`. */
  people: defineTable({
    name: v.string(),
    color: v.string(),
    demo: v.optional(v.boolean()),
    /**
     * Short code for the "use on another device" link. Anyone who has it can
     * sign a new device in, so it is just as secret as a token. Reusable until
     * the person makes a new link (`rotateLinkCode`).
     */
    linkCode: v.optional(v.string()),
    /** Chosen app language, so every device of the person shows the same one. */
    lang: v.optional(v.union(v.literal('de'), v.literal('en'))),
  }).index('by_link_code', ['linkCode']),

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
    /**
     * Set when the owner marked the wish as received. It leaves the group's
     * lists and waits in the owner's "Received" section. If someone had
     * promised it, their promise stays, so they see the owner got it. (#34)
     */
    receivedAt: v.optional(v.number()),
    /**
     * What the shop link's page says about the product, fetched once when the
     * link is saved (`preview.ts`), so lists never wait for the shop. (#14)
     * Without a title or photo the link shows as plain text.
     */
    /**
     * A photo the owner uploaded themselves, shown instead of the shop's. It
     * stays when the link changes. (#14)
     */
    photoId: v.optional(v.id('_storage')),
    /**
     * The shop is being asked for its photo (`asking`, since the time it was
     * asked), or it sent none the last time (`nothing`). Gone once it sent
     * one, or the owner uploaded or deleted a photo. Shown to the owner in
     * Edit wish. (#14)
     */
    shopPhoto: v.optional(
      v.object({
        state: v.union(v.literal('asking'), v.literal('nothing')),
        since: v.number(),
      }),
    ),
    preview: v.optional(
      v.object({
        /** The link this was fetched for, as typed. Any other link means it is out of date. */
        link: v.string(),
        title: v.optional(v.string()),
        /** The shop's name, or the link's host. */
        site: v.optional(v.string()),
        /** The product photo, copied so the shop never sees who looks at a list. Gone if the owner deleted it. */
        imageId: v.optional(v.id('_storage')),
        fetchedAt: v.number(),
      }),
    ),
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
