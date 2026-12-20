// Cloudflare Pages Function: serves every /api/* request using the same core code that the tests exercise.
// Secrets (SUPABASE_SERVICE_KEY, ...) are set in the Cloudflare dashboard (Settings > Variables and Secrets), never in the repo or the browser.
import { createApp } from "../../backend/core/app.js";
import { SupabaseStore } from "../../backend/core/store-supabase.js";
import { SupabaseAuth } from "../../backend/core/auth-supabase.js";
import { json } from "../../backend/core/http.js";

let cached;
function appFor(env) {
  if (cached) return cached;
  for (const k of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_KEY", "ADMIN_EMAIL"]) if (!env[k]) return null;
  cached = createApp({ store: new SupabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY }), auth: new SupabaseAuth({ url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY }), env: { SUPABASE_URL: env.SUPABASE_URL, SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY, ADMIN_EMAIL: env.ADMIN_EMAIL, GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID, PREMIUM_FOR_ALL: env.PREMIUM_FOR_ALL, ADMIN_REQUIRE_MFA: env.ADMIN_REQUIRE_MFA, ALLOWED_ORIGINS: env.ALLOWED_ORIGINS } });
  return cached;
}
export async function onRequest({ request, env }) {
  const app = appFor(env);
  if (!app) return json(503, { error: "The service is not configured yet." });   // never says which setting is missing
  return app(request, { ip: request.headers.get("cf-connecting-ip") || "unknown" });
}
