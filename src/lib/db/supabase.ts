import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getSupabaseConfig(): {
  url: string | null;
  serviceRoleKey: string | null;
  configured: boolean;
} {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    null;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    null;

  return {
    url,
    serviceRoleKey,
    configured: Boolean(url && serviceRoleKey),
  };
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const { url, serviceRoleKey, configured } = getSupabaseConfig();
  if (!configured || !url || !serviceRoleKey) {
    return null;
  }

  const sig = `${url}::${serviceRoleKey.length}`;
  if (cachedAdminClient && cachedSignature === sig) {
    return cachedAdminClient;
  }

  cachedAdminClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedSignature = sig;
  return cachedAdminClient;
}
