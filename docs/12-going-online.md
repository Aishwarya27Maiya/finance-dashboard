# 12 · Going online with Vercel

The app is a set of plain files (HTML, JavaScript, CSS) made by `npm run build` into the `dist`
folder. [Vercel](https://vercel.com) hosts those files for free and gives you an address like
`https://finance-yourname.vercel.app`. Your data stays in Supabase, exactly as on your computer.

```
Browser ──loads the page──▶ Vercel (just the app's files)
   │
   └──reads/writes data──▶ Supabase (your database, with the privacy rules)
```

## What's already set up

| File | What it does |
|---|---|
| `vercel.json` | Builds with `npm run build`, serves `dist`, and sends every address (like `/trips`) to `index.html` so React Router can show the right page. Also adds a few safety headers and lets browsers cache the app's files. |
| `vite.config.js` | Pages load on demand, so the first visit downloads less. |
| `index.html` | `noindex` asks search engines not to list the site. |

## The two keys on Vercel

Vercel builds the app itself, so it needs the same two values as your `.env.local`:

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Your project URL, `https://….supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The **publishable** key (`sb_publishable_…`) or the older `anon` key |

These are safe to put in the browser: the privacy rules (note 04) decide what anyone can see.
**Never** add the `secret` / `service_role` key to Vercel or anywhere in this app.

## Steps (with GitHub, the usual way)

1. **Put the code on GitHub.** Make a new **private** repository and push this folder to it.
   `.env.local` is in `.gitignore`, so your keys stay on your computer.
2. **Import it on Vercel.** Sign in at vercel.com with GitHub → **Add New… → Project** → pick the
   repository. Vercel spots Vite by itself.
3. **Add the two keys** under **Environment Variables** before the first deploy (table above).
4. **Deploy.** After a minute you get your address.
5. **Tell Supabase the new address.** In Supabase → **Authentication → URL Configuration**:
   - **Site URL**: your Vercel address, e.g. `https://finance-yourname.vercel.app`
   - **Redirect URLs**: add `https://finance-yourname.vercel.app/**` (keep the localhost one for
     working on your computer)

   Without this, the links in sign-up and password-reset emails would point at `localhost`.
6. **Try it:** sign in, open a few pages, and send yourself a password reset to check the email link.

From then on, every push to GitHub makes Vercel build and publish the new version by itself.

## Without GitHub (Vercel's command line)

In the project folder run `npx vercel` and follow the questions (it asks you to sign in in the
browser). Add the two keys with `npx vercel env add VITE_SUPABASE_URL` and
`npx vercel env add VITE_SUPABASE_PUBLISHABLE_KEY`, then publish with `npx vercel --prod`.
Step 5 above (Supabase URLs) is still needed.

## Before you share the address with your partner

- Remove the sample data in **Settings → Sample data** once you've added your own.
- **Settings → Export and backup** downloads a copy of your data whenever you want one.
- Supabase's free plan pauses a project after a week with no visits; opening the site wakes it up.
