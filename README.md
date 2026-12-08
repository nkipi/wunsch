# Wunsch

A shared wishlist for family and friends. Add the things you'd like, create a group,
send the link, and others can promise to give a gift. You never see who is giving what.

## Status: prototype with real storage

- Data is stored in [Convex](https://convex.dev), so lists, groups and invite links work across devices.
- No passwords: each device keeps a secret token. **Profile → Use on another device** shows a personal
  link that signs a second device in as the same person.
- A demo group with Helga and Paul is created on first start (not in production) so you can try giving gifts. The backend needs `ALLOW_DEMO=true` for this; see [docs/deploying.md](docs/deploying.md).
- **Profile → Prototype only** lets you view the app as another person, to check that claims stay secret.

## Run it

```bash
npm install
npx convex dev
```

The first `npx convex dev` asks you to log in to Convex and create a project. It writes
`VITE_CONVEX_URL` to `.env.local` and keeps running, pushing changes in `convex/` as you save.
In a second terminal:

```bash
npm run dev
```

Tests for the data rules (run in memory, no Convex account needed):

```bash
npm test
```

## Deploying on Vercel

The frontend (Vercel) and the backend (`convex/`, on Convex) must always be updated together,
for production and for pull request previews. How to set up the deploy keys and the build
command: [docs/deploying.md](docs/deploying.md).

## How the data is kept private

`convex/data.ts` holds every read and write. Each call carries the device's own token and the server
checks who is asking. The server stores only a SHA-256 hash of each token, one per device, so reading
the database is not enough to sign in as anyone; **Profile → Your devices** signs a device out. You only receive your own groups, the people in them and their wishes.
Claims on your own wishes are never sent to your device, so the "owner never sees who gives what"
rule cannot be got around from the browser. `convex/data.test.ts` checks these rules.

## Design

How the app looks and behaves and why (button order, confirmations, empty states, wording):
[docs/design.md](docs/design.md). Add to it when you make a design decision.

The colour palette, what each shade is for and how to change it: [docs/colors.md](docs/colors.md).

## Decisions so far

- No passwords: you enter your name and the app remembers you on this device; a personal link moves you to another device.
- One wishlist per person, visible to all of their groups.
- Other group members see who is giving a gift; the list owner never does.
- German and English; starts in the browser's language.
- Larger text, 56px buttons and inline confirmations, with users 50+ in mind.
