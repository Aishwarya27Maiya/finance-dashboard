# How login works

## The pieces

| File                           | Job                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `src/lib/supabase.js`          | Creates the one Supabase connection the whole app shares                      |
| `src/lib/auth.jsx`             | `AuthProvider` keeps track of who is signed in; `useAuth()` reads it anywhere |
| `src/app/RequireAuth.jsx`      | Sends signed-out visitors to `/login`                                         |
| `src/pages/auth/*`             | Sign in, create account, forgot and reset password                            |
| Migration 1, `handle_new_user` | Database trigger that creates your profile when you sign up                   |

## Creating an account

```
SignupPage ── supabase.auth.signUp(email, password, { display_name }) ──▶ Supabase Auth
                                                                          │ adds a row to auth.users
                                                                          ▼
                                       trigger handle_new_user() ──▶ profiles row + starter categories
                                                                          │
                                       confirmation email ◀───────────────┘
Click the link ──▶ back to the app, now signed in
```

## Signing in

1. `supabase.auth.signInWithPassword()` sends the email and password to Supabase.
2. If they match, Supabase returns a **session**: a short-lived access token (a JWT, valid about an hour)
   and a refresh token. The library saves them in the browser's localStorage.
3. Every database request after that carries the access token. The database reads your user id
   from it, and that id is what `auth.uid()` returns inside the privacy rules.
4. Before the token expires, the library swaps the refresh token for a new one, so you stay signed in.

## Staying up to date

`AuthProvider` calls `supabase.auth.onAuthStateChange()`, which fires on sign in, sign out, token refresh
and password recovery. Any component can call `useAuth()` to get `user`, `profile` and `signOut()`.

## Resetting a password

1. **Forgot password** calls `resetPasswordForEmail()`, which emails a link to `/reset-password`.
2. The link signs you in with a temporary "recovery" session.
3. `/reset-password` calls `supabase.auth.updateUser({ password })` to save the new one.

## Important: hiding a page is not security

`RequireAuth` only decides what the app **shows**. Someone could still call the database directly with the
publishable key. What keeps data private is RLS in the database. See [04-row-level-security.md](04-row-level-security.md).
