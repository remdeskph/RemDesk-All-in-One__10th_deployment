// Small, dependency-free HTTP helpers that work in Node 20+ and in Cloudflare Workers (Web standard Request/Response).
export class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
export const err = (status, message, code) => new HttpError(status, message, code);

// Every API response carries these. The API never serves HTML, so the CSP is "nothing may load or run".
export const SECURITY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cross-origin-resource-policy": "same-origin",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "permissions-policy": "geolocation=(), camera=(), microphone=(), payment=()",
};
export const json = (status, obj, extra = {}) => new Response(status === 204 || status === 304 ? null : JSON.stringify(obj), { status, headers: { ...SECURITY_HEADERS, ...extra } });   // 204 must have no body

// Reads a JSON object body with a hard size cap that is enforced while streaming (not only from the Content-Length header).
export async function readJson(request, limit = 2e5) {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") || "")) throw err(415, "Send JSON.");
  const declared = Number(request.headers.get("content-length"));
  if (declared && declared > limit) throw err(413, "Request too large.");
  const reader = request.body && request.body.getReader(); if (!reader) return {};
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    n += value.length; if (n > limit) { try { await reader.cancel(); } catch {} throw err(413, "Request too large."); }
    parts.push(value);
  }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const text = new TextDecoder().decode(all); if (!text.trim()) return {};
  let v; try { v = JSON.parse(text); } catch { throw err(400, "Invalid JSON."); }
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw err(400, "Send a JSON object.");
  return v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = v => typeof v === "string" && UUID.test(v);
export const str = (v, max) => String(v ?? "").trim().slice(0, max);
export const isEmail = v => typeof v === "string" && v.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
export const randomId = () => crypto.randomUUID();
