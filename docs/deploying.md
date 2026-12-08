# Deploying: Vercel and Convex

Wunsch has two parts that must always match:

- the **frontend** (the React app in `src/`), built and hosted by Vercel;
- the **backend** (the functions and schema in `convex/`), running on Convex.

Every Vercel build must also update the Convex backend it talks to. If it doesn't, the new
frontend calls functions or sends fields that the old backend does not know. Convex rejects those
calls, and the app shows "That did not work. Please check your internet connection…".

## Production (already set up)

1. Convex dashboard → your project → **Production** deployment → Settings → **Deploy keys** →
   generate a **production deploy key**.
2. Vercel → project → Settings → **Environment Variables**: add `CONVEX_DEPLOY_KEY` with that key,
   ticked for **Production** only.
3. Vercel → project → Settings → **Build and Deployment** → Build Command:

   ```bash
   npx convex deploy --cmd 'npm run build'
   ```

   With that key, `convex deploy` first pushes `convex/` to the production backend. It then runs
   `npm run build` with `VITE_CONVEX_URL` set to the production URL.

## Previews (one backend per branch): recommended

So that every pull request preview has a backend with that branch's code:

1. Convex dashboard → your project → Settings → **Deploy keys** → generate a
   **preview deploy key**. (If your Convex plan does not offer preview deployments, use the
   fallback below.)
2. Vercel → Settings → Environment Variables: add `CONVEX_DEPLOY_KEY` again, this time with the
   **preview** key and ticked for **Preview** only. Production keeps its own key.
3. If Vercel has a `VITE_CONVEX_URL` variable for **Preview**, delete it. `convex deploy` sets
   the URL itself.
4. Keep the build command from above. With a preview key, `convex deploy` creates a fresh
   Convex preview deployment named after the Git branch, pushes the branch's `convex/` code to
   it and builds the app against it.
5. Redeploy the open preview: Vercel → Deployments → the preview → ⋯ → **Redeploy**.

How to check it worked: in the Vercel build log you should see Convex deploying functions to a
preview deployment, and in the Convex dashboard a deployment with the branch's name.

Good to know:

- A preview backend **starts empty**. That's fine for Wunsch: sign up in the preview and the demo
  people (Helga and Paul) are created, as long as the preview has `ALLOW_DEMO=true` (see below).
- Convex removes preview deployments by itself after a while, so nothing needs cleaning up.

## Previews on the dev backend: fallback

If you can't use preview deploy keys, previews can share your dev backend:

1. Vercel → Environment Variables: `VITE_CONVEX_URL` = your dev deployment's URL (from
   `.env.local` after `npx convex dev`), ticked for **Preview** only. No `CONVEX_DEPLOY_KEY` for
   Preview.
2. Vercel has one build command for every environment, and `convex deploy` fails without a key.
   So use a build command that only deploys when there is a key:

   ```bash
   if [ -n "$CONVEX_DEPLOY_KEY" ]; then npx convex deploy --cmd 'npm run build'; else npm run build; fi
   ```
3. **Every time a branch changes anything in `convex/`**, push it to the dev backend yourself
   before testing the preview:

   ```bash
   git checkout <the branch>
   ```

   ```bash
   npx convex dev --once
   ```

Downside: all previews share one backend, which holds whichever branch's code you pushed last.
Two open branches that change `convex/` will break each other's previews. This is what happened
with the language change in pull request 24.

## Demo data: `ALLOW_DEMO`

The demo people Helga and Paul are made by `seedDemo`, and the backend only allows that where the
Convex environment variable `ALLOW_DEMO` is `true`. Production must never have it, so nobody can
fill the real app with demo people.

- **Dev backend:** set it once with `npx convex env set ALLOW_DEMO true`.
- **Preview backends:** Convex dashboard → your project → Settings → **Environment Variables** →
  add `ALLOW_DEMO` = `true` under the defaults for **Preview** deployments. Every new preview
  backend then starts with it.
- **Production:** leave it out.

Without it, signing up still works; the new person just starts without Helga and Paul.

## Merging to main

Nothing to do by hand. The production build pushes the new `convex/` code before it builds the
app. Schema changes must be safe for the data that's already there (new fields optional, or a
migration in `convex/migrations.ts`). Otherwise `convex deploy` stops the build, and production
stays on the old version.
