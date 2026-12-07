import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Add them to .env.local'
  )
}

export const supabase = createClient(url, key)

/** Tables and views in the `trading` schema (MT5 history synced from the PC). */
export const tradingDb = supabase.schema('trading')

export async function getSession() {
  const { data } = await supabase.auth.getSession()
  return data.session
}
