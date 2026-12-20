// RemDesk backend for local development, tests and any Node host. The same core (./core/app.js) runs on Cloudflare Pages Functions in production.
//   BACKEND=local (default): file-backed store + built-in dev sign-in.   BACKEND=supabase: Supabase Auth + Supabase database (needs the SUPABASE_* variables).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./core/app.js";
import { MemoryStore } from "./core/store-memory.js";
import { SupabaseStore } from "./core/store-supabase.js";
import { SupabaseAuth } from "./core/auth-supabase.js";
import { createLocalAuth } from "./core/auth-local.js";
import { pageHeaders } from "./core/csp.js";

const here = path.dirname(fileURLToPath(import.meta.url)), env = process.env, WEB_DIR = path.resolve(here, "..", "web"), PORT = +env.PORT || 3000;
const cloud = env.BACKEND === "supabase";
let store, auth, localRoutes = null;
if (cloud) { store = new SupabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY }); auth = new SupabaseAuth({ url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY, cacheMs: env.AUTH_CACHE_MS === undefined ? 5000 : +env.AUTH_CACHE_MS }); }
else { store = new MemoryStore({ file: env.DATA_FILE || path.join(here, "data.json") }); const la = createLocalAuth({ store, env }); auth = la; localRoutes = la.routes; await la.seedAdmin(); }

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".wasm": "application/wasm", ".gz": "application/gzip" };
const PAGE_HEADERS = pageHeaders({ supabaseUrl: cloud ? env.SUPABASE_URL : "", prod: false });
const serveStatic = async pathname => {
  let rel; try { rel = decodeURIComponent(pathname); } catch { return new Response("Bad request", { status: 400 }); }
  const p = path.resolve(WEB_DIR, "." + (rel === "/" ? "/index.html" : rel));
  if (!p.startsWith(WEB_DIR + path.sep)) return new Response("Forbidden", { status: 403 });
  try { const buf = await fs.promises.readFile(p); return new Response(buf, { status: 200, headers: { "content-type": MIME[path.extname(p)] || "application/octet-stream", ...PAGE_HEADERS } }); }
  catch { return new Response("Not found", { status: 404, headers: { "x-content-type-options": "nosniff" } }); }
};
const handle = createApp({ store, auth, env: { ...env }, localRoutes, serveStatic });

http.createServer(async (req, res) => {
  try {
    const chunks = []; let n = 0; const hasBody = !["GET", "HEAD"].includes(req.method);
    if (hasBody) for await (const c of req) { n += c.length; if (n > 1e6) { res.writeHead(413); return res.end(); } chunks.push(c); }
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (k !== "cf-connecting-ip") headers.set(k, Array.isArray(v) ? v.join(",") : v);
    const request = new Request("http://" + (req.headers.host || "localhost") + req.url, { method: req.method, headers, body: hasBody && n ? Buffer.concat(chunks) : undefined });
    const r = await handle(request, { ip: req.socket.remoteAddress || "unknown" });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); res.writeHead(500); res.end(); }
}).listen(PORT, () => console.log("RemDesk running on http://localhost:" + PORT + (cloud ? " (Supabase)" : " (local)")));
setInterval(() => store.sweep().catch(() => {}), 6e5).unref();
