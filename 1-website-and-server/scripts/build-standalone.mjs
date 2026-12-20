// Builds ONE self-contained HTML file (CSS and all scripts inlined) from web/. No dependencies.
//   node scripts/build-standalone.mjs [output-path]        default: dist-standalone/remdesk-standalone.html
// Meant for previewing, offline viewing and local use. It is NOT what you deploy to Cloudflare Pages: that host sends a
// Content-Security-Policy that (correctly) blocks inline scripts. Use scripts/build-pages.mjs for deployment.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), web = path.join(root, "web");
const out = path.resolve(process.argv[2] || path.join(root, "dist-standalone", "remdesk-standalone.html"));
let html = fs.readFileSync(path.join(web, "index.html"), "utf8"); let n = { css: 0, js: 0 };
const safeJs = s => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");   // keep the HTML parser from ending a script early
html = html.replace(/<link rel="stylesheet" href="(style\.css)">/, (_, f) => { n.css++; return "<style>\n" + fs.readFileSync(path.join(web, f), "utf8").replace(/<\/style/gi, "<\\/style") + "\n</style>"; });
html = html.replace(/<script src="([\w.\-]+\.js)"><\/script>/g, (_, f) => { n.js++; return "<script>\n/* ---- " + f + " ---- */\n" + safeJs(fs.readFileSync(path.join(web, f), "utf8")) + "\n</script>"; });
if (n.css !== 1 || n.js < 10 || /<script src="[\w.\-]+\.js"/.test(html) || /href="style\.css"/.test(html)) throw new Error("Unexpected index.html layout: css=" + n.css + " js=" + n.js);
html = html.replace("<head>", "<head>\n<!-- RemDesk standalone build. One file: styles and scripts are inlined. Needs the RemDesk backend for accounts (see README: Standalone file). Built " + new Date().toISOString().slice(0, 10) + ". -->");
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log("Wrote " + out + " (" + (html.length / 1024).toFixed(0) + " KB; " + n.css + " stylesheet, " + n.js + " scripts inlined)");
