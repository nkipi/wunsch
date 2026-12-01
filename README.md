# Wunsch

A shared wishlist for family and friends. Add the things you'd like, create a group,
send the link, and others can promise to give a gift. You never see who is giving what.

## Status: clickable prototype

- Data is stored only in this browser (`localStorage`), so invite links only work on the same device for now.
- A demo group with Helga and Paul is created on first start so you can try giving gifts.
- **Profile → Prototype only** lets you view the app as another person, to check that claims stay secret.

## Run it

```bash
npm install
npm run dev
```

## Decisions so far

- No passwords: you enter your name and the app remembers you on this device.
- One wishlist per person, visible to all of their groups.
- Other group members see who is giving a gift; the list owner never does.
- German and English; starts in the browser's language.
- Larger text, 56px buttons and inline confirmations, with users 50+ in mind.

## Next step: real storage

`src/store.ts` is the only file that reads or writes data. The plan is to replace it with
Supabase (Postgres + anonymous sign-in), with the "owner never sees claims" rule enforced
by row level security in the database instead of in the browser.
