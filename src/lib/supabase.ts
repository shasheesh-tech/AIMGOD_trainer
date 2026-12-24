import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '')
  .trim()
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+(?:rest|auth)\/v\d+\/?.*$/i, '')
  .replace(/\/+$/, '');
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '')
  .trim()
  .replace(/^['"]|['"]$/g, '');

const hasValidUrl = /^https?:\/\/.+/.test(rawUrl);
const hasAnonKey = rawAnonKey.length > 0;

export const isSupabaseConfigured: boolean = hasValidUrl && hasAnonKey;

/**
 * Singleton browser Supabase client using only the public URL and publishable/anon key.
 * Never initialize with a service_role key in client-side code.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;
