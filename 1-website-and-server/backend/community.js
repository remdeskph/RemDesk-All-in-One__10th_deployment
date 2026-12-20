// RemDesk Community: TEXT ONLY. No images, files or HTML are ever stored or rendered.
// The rules that keep student-posted links from ever running anything:
//   1. Posts and comments are stored as plain text. The page only ever shows them with textContent (never as HTML).
//   2. Text that tries to smuggle in code (javascript:, data:, vbscript:, file:, blob: ...) is REFUSED here, so it is never stored.
//   3. Invisible and text-direction-control characters are stripped, so a link cannot disguise where it points.
//   4. The page never turns text into a clickable link. See web/community.js for the second, independent layer.
export const DEFAULT_CATEGORIES = ["Mathematics", "English", "Science", "Information Technology", "Engineering", "Nursing", "Accountancy", "Education", "Business", "Civil Service Examination", "LET Review", "General Academic Discussions"];
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
const SCHEMES = "javascript|vbscript|livescript|data|file|blob|intent|chrome|about|view-source|jar|mhtml|mocha|ms-[a-z-]+";
const DANGEROUS = new RegExp("(?:^|[^a-z0-9+.-])(?:" + SCHEMES + "):[^\\s]", "i");
export function cleanText(v, max) {
  if (v !== undefined && v !== null && typeof v !== "string") return null;   // only real text is accepted: objects, arrays and numbers are refused
  const t = String(v ?? "").replace(/\r\n?/g, "\n").replace(INVISIBLE, "").replace(/\n{3,}/g, "\n\n").trim();
  return t.length > max ? null : t;
}
// Throws a message string if the text contains code-running links or too many links.
export function linkProblem(...texts) {
  for (const t of texts) {
    if (DANGEROUS.test(t) || DANGEROUS.test(t.replace(/%0[9ad]|&#(?:9|10|13);|&(?:tab|newline);/gi, ""))) return "Links that run code (such as javascript: or data:) are not allowed.";
  }
  const n = (texts.join(" ").match(/https?:\/\//gi) || []).length;
  return n > 10 ? "Please include at most 10 links." : "";
}
