import { createClient } from '@supabase/supabase-js';
import { resolveSupabaseConfig } from './supabase-config';

export type BackendProbeStatus = 'available' | 'unavailable' | 'config-unavailable';

/** A non-authenticated infrastructure probe. No session or domain data is accessed. */
export async function probeSupabase(url: string | undefined, key: string | undefined): Promise<BackendProbeStatus> {
  const result = resolveSupabaseConfig(url, key);
  if (!result.ok) return 'config-unavailable';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const client = createClient(result.config.url, result.config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await client.rpc('backend_readiness').abortSignal(controller.signal);
    return !error && data === 'crescedia-ready-v1' ? 'available' : 'unavailable';
  } catch {
    // Never expose the URL, key, headers, or internal SDK error in UI/logs.
    return 'unavailable';
  } finally {
    clearTimeout(timeout);
  }
}
