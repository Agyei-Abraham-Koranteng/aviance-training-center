import { createClient } from '@supabase/supabase-js';

declare const process: any; // Allow use of process.env in non‑Node contexts

const viteEnv = typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, string | undefined> }).env : undefined;

// Base URL – prefers Vite env (client) then Node env (server) then fallback.
const SUPABASE_URL =
  viteEnv?.VITE_SUPABASE_URL ??
  (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ??
  'https://zbzfwgdezpjwizkfgpmb.supabase.co';

// Public anon/publishable key – used in the browser.
const ANON_KEY =
  viteEnv?.VITE_SUPABASE_ANON_KEY ??
  viteEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ??
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) ??
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_PUBLISHABLE_KEY) ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpiemZ3Z2RlenBqd2l6a2ZncG1iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NjMzNTQsImV4cCI6MjExMTUzOTM1NH0.Z1lLZ6gZrgOpGKxvX4DLLEkqiNEEfDmjNVwbfp3c4Bw';

// Service‑role secret – server‑only, never exposed to client code.
const SERVICE_ROLE_KEY =
  (typeof process !== 'undefined' && process.env?.SUPABASE_SERVICE_ROLE_KEY) ??
  '';

const isServer = typeof window === 'undefined';

// Initialise Supabase client. Server side uses service‑role key when available.
export const supabase = createClient(
  SUPABASE_URL,
  isServer && SERVICE_ROLE_KEY ? SERVICE_ROLE_KEY : ANON_KEY
);
