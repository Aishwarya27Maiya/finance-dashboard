import { createClient } from '@supabase/supabase-js'

/*
  The connection to your Supabase project.

  The two values come from .env.local (see .env.example). Vite only exposes
  variables that start with VITE_ to browser code.

  The publishable key is meant to be public: anyone can see it in the browser.
  That is fine because every table has Row Level Security, so the key alone
  cannot read anything. Only a signed-in user can, and only their own rows.
*/

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

function isValidUrl(value) {
  return Boolean(value && /^https?:\/\/[^/:]+\.[^/]+/.test(value) && URL.canParse(value))
}

export const isSupabaseConfigured = isValidUrl(url) && Boolean(key && !key.endsWith('xxx'))

export const supabase = createClient(isSupabaseConfigured ? url : 'http://localhost', key ?? 'missing-key', {
  auth: {
    persistSession: true, // stay signed in after closing the tab
    autoRefreshToken: true, // quietly renew the session before it expires
    detectSessionInUrl: true, // pick up the session from email links (confirm, reset password)
  },
})
