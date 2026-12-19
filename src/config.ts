/**
 * Public Supabase project settings. Both are meant to ship in the app: the publishable key only allows
 * what the database's row-level security rules allow (each person sees only their own data).
 * Build-time VITE_SUPABASE_* variables override them, e.g. to point a copy at a different project.
 */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://njgdlcgmrwzjcycfzigw.supabase.co'
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? 'sb_publishable_bxEWFblojdxPHoWwKhe9zQ_QDIb4SCl'
