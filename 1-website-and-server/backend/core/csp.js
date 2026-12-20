// One definition of the page's security headers, used by the dev server AND by the Cloudflare Pages build (_headers file).
// Scripts are self-hosted (web/vendor/ holds the OCR and PPTX libraries) except Google Identity Services. No third-party CDN is trusted for script.
// 'wasm-unsafe-eval' only lets the OCR engine compile WebAssembly; it does NOT allow eval() or inline script. Provider API origins are allowed only for user-initiated AI requests.
export function buildCsp({ supabaseUrl = "", prod = false } = {}) {
  const sb = supabaseUrl ? " " + supabaseUrl.replace(/\/$/, "") : "";
  return ["default-src 'none'", "script-src 'self' https://accounts.google.com/gsi/client 'wasm-unsafe-eval'", "style-src 'self' https://fonts.googleapis.com https://accounts.google.com/gsi/style", "style-src-attr 'unsafe-inline'",
    "font-src https://fonts.gstatic.com", "img-src 'self' data: blob:", "connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/ https://api.openai.com https://api.anthropic.com https://generativelanguage.googleapis.com" + sb, "worker-src 'self' blob:", "frame-src https://accounts.google.com/gsi/",
    "manifest-src 'self'", "base-uri 'none'", "form-action 'self'", "object-src 'none'", "frame-ancestors 'none'", ...(prod ? ["upgrade-insecure-requests"] : [])].join("; ");
}
export function pageHeaders(opts = {}) {
  return { "content-security-policy": buildCsp(opts), "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "cross-origin-opener-policy": "same-origin-allow-popups",
    "permissions-policy": "geolocation=(), camera=(), microphone=(), payment=()", "x-frame-options": "DENY", ...(opts.prod ? { "strict-transport-security": "max-age=31536000; includeSubDomains" } : {}) };
}
