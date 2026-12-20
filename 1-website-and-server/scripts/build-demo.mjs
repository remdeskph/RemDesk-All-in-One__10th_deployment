// Builds ONE self-contained DEMO file: the normal front end plus demo/demo-shim.js, which fakes the server and pre-loads a fake student.
//   node scripts/build-demo.mjs [output-path] [--admin]   default: dist-standalone/remdesk-demo.html (student)
//   --admin builds the admin preview instead: opens signed in as a fake admin, on the Admin page (default output remdesk-admin-demo.html)
// Opens by double-click with NO backend. For previewing only; never deploy it (the shim accepts any sign-in).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), web = path.join(root, "web");
const ADMIN = process.argv.includes("--admin"), outArg = process.argv.slice(2).find(a => !a.startsWith("--"));
const out = path.resolve(outArg || path.join(root, "dist-standalone", ADMIN ? "remdesk-admin-demo.html" : "remdesk-demo.html"));
let html = fs.readFileSync(path.join(web, "index.html"), "utf8"); let n = { css: 0, js: 0 };
const safeJs = s => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
html = html.replace(/<link rel="stylesheet" href="(style\.css)">/, (_, f) => { n.css++; return "<style>\n" + fs.readFileSync(path.join(web, f), "utf8").replace(/<\/style/gi, "<\\/style") + "\n</style>"; });
html = html.replace(/<script src="([\w.\-]+\.js)"><\/script>/g, (_, f) => { n.js++; return "<script>\n/* ---- " + f + " ---- */\n" + safeJs(fs.readFileSync(path.join(web, f), "utf8")) + "\n</script>"; });
if (n.css !== 1 || n.js < 14) throw new Error("Unexpected index.html layout: css=" + n.css + " js=" + n.js);
const shim = (ADMIN ? "<script>window.RD_DEMO_ADMIN = true;</script>\n" : "") + "<script>\n/* ---- demo-shim.js (DEMO ONLY) ---- */\n" + safeJs(fs.readFileSync(path.join(root, "demo", "demo-shim.js"), "utf8")) + "\n</script>\n";
const first = html.indexOf("<script>\n/* ---- config.js ----"); if (first < 0) throw new Error("config.js block not found");
html = html.slice(0, first) + shim + html.slice(first);
html = html.replace("<head>", "<head>\n<!-- RemDesk DEMO build: fake test account, fake server, sample data. Do not deploy. Built " + new Date().toISOString() + " -->");
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log("Wrote " + out + " (" + (html.length / 1024).toFixed(0) + " KB)");
