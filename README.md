# Wunsch

A shared wishlist for family and friends. Add the things you'd like, create a group,
send the link, and others can promise to give a gift. You never see who is giving what.

## Status: prototype with real storage

- Data is stored in [Convex](https://convex.dev), so lists, groups and invite links work across devices.
- No passwords: each device keeps a secret token. **Profile → Use on another device** shows a personal
  link that signs a second device in as the same person.
- A demo group with Helga and Paul is created on first start (not in production) so you can try giving gifts.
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

1. In the Convex dashboard, create a production deploy key (Settings → Deploy keys).
2. In Vercel, add it as the environment variable `CONVEX_DEPLOY_KEY` for Production.
3. Set the Vercel build command to `npx convex deploy --cmd 'npm run build'`.
   This pushes the backend and passes the production `VITE_CONVEX_URL` to the build.

For preview deployments, either add a preview deploy key the same way or set `VITE_CONVEX_URL`
to your dev deployment's URL.

## How the data is kept private

`convex/data.ts` holds every read and write. Each call carries the device token and the server
checks who is asking. You only receive your own groups, the people in them and their wishes.
Claims on your own wishes are never sent to your device, so the "owner never sees who gives what"
rule cannot be got around from the browser. `convex/data.test.ts` checks these rules.

## Colours

The colour palette, what each shade is for and how to change it: [docs/colors.md](docs/colors.md).

## Decisions so far

- No passwords: you enter your name and the app remembers you on this device; a personal link moves you to another device.
- One wishlist per person, visible to all of their groups.
- Other group members see who is giving a gift; the list owner never does.
- German and English; starts in the browser's language.
- Larger text, 56px buttons and inline confirmations, with users 50+ in mind.
