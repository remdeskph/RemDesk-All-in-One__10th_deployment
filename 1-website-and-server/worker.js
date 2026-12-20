// Cloudflare Worker entry (used by Workers Builds from GitHub; no Wrangler on your computer).
// /api/* goes to the same API code the tests exercise; everything else is the built website in dist/ (served by Cloudflare's asset hosting).
// Secrets (SUPABASE_SERVICE_KEY, ...) are set in the Cloudflare dashboard (Settings > Variables and Secrets), never in the repository.
import { onRequest } from "./functions/api/[[path]].js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api" || pathname.startsWith("/api/")) return onRequest({ request, env });
    return env.ASSETS.fetch(request);
  }
};
