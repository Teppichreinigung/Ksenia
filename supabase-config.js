import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://wddbynjyghsieldwbxer.supabase.co";
const supabaseAnonKey = "sb_publishable_ZlZ4bTs5ajXL7SU4eZvtEA_zXmBCugt";

export const isSupabaseConfigured = ![
  supabaseUrl.includes("YOUR_PROJECT_ID"),
  supabaseAnonKey.startsWith("YOUR_")
].some(Boolean);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    })
  : null;
