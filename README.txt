RemDesk, everything in one zip (website version 2026.12.20, Windows app 1.0.1)

1-website-and-server/   The whole project: the website (web/), the server (backend/, functions/, worker.js), the database files (supabase/),
                        tests, docs, and dist/ = the ready-to-upload website.
                        To go live: upload the CONTENTS of dist/ to your hosting (for example Cloudflare Pages) and deploy the server code too,
                        because the server decides who gets Premium. Keep your own config.js and settings if they differ from the ones here.
                        The README.md inside explains each feature, its settings and how to change it.

2-windows-app/          RemDesk for Windows.
   installer/RemDesk-Setup-1.0.1.exe   Give this to students. It is not code-signed, so Windows may say "Windows protected your PC":
                                       choose More info, then Run anyway. The first time it opens, it asks for your RemDesk web address.
   (the other files)                   The source of the Windows app. See README.md inside for how to rebuild the installer on Windows.

Nothing in this zip contains passwords or keys. Add your own server settings (Supabase, Google, etc.) where your hosting asks for them.
