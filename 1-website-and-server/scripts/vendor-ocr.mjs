// One-time setup for Photo-to-Notes (OCR). Run on a machine WITH internet:   node scripts/vendor-ocr.mjs
// Copies the Tesseract.js engine into web/vendor/tesseract/ so RemDesk serves it itself. No third-party CDN is trusted for script,
// and students' photos never leave the browser. Needs: npm, and internet access for the language files.
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import os from "node:os";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), out = path.join(root, "web", "vendor", "tesseract");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rd-ocr-"));
execSync("npm init -y", { cwd: tmp, stdio: "ignore" });
execSync("npm install --no-audit --no-fund tesseract.js@5 tesseract.js-core@5", { cwd: tmp, stdio: "inherit" });
const nm = path.join(tmp, "node_modules");
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, "core"), { recursive: true }); fs.mkdirSync(path.join(out, "lang"), { recursive: true });
for (const f of ["tesseract.min.js", "worker.min.js"]) fs.copyFileSync(path.join(nm, "tesseract.js", "dist", f), path.join(out, f));
for (const f of fs.readdirSync(path.join(nm, "tesseract.js-core"))) if (/^tesseract-core.*\.(js|wasm)$/.test(f)) fs.copyFileSync(path.join(nm, "tesseract.js-core", f), path.join(out, "core", f));
// Language data (English + Filipino). "fast" models: small and good enough for printed text.
for (const l of ["eng", "fil"]) {
  const r = await fetch(`https://github.com/naptha/tessdata/raw/gh-pages/4.0.0_fast/${l}.traineddata.gz`);
  if (!r.ok) throw new Error("Could not download " + l + " language data (HTTP " + r.status + ")");
  fs.writeFileSync(path.join(out, "lang", l + ".traineddata.gz"), Buffer.from(await r.arrayBuffer()));
}
fs.copyFileSync(path.join(nm, "tesseract.js", "LICENSE.md"), path.join(out, "LICENSE.md"));
fs.rmSync(tmp, { recursive: true, force: true });
console.log("OCR engine installed in", out, "- commit web/vendor/ and redeploy. Check the version numbers you installed and note them in docs/PHASE-2-INTELLIGENCE.md.");
