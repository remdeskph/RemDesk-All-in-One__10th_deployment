# Publishing the Windows download

The website has a "RemDesk for Windows" page and a dashboard card (Windows PCs only) that point to your installer.
The installer is about 110 MB. Cloudflare limits each hosted file to about 25 MB, so it cannot sit inside the website.
Host it somewhere that allows big files, then put the link in `windows-app.json`.

## One-time setup
1. Put `RemDesk-Setup-1.0.1.exe` (from `2-windows-app/installer/`) on a file host. **GitHub Releases** is free and works well:
   your repository, **Releases**, **Draft a new release**, drag the .exe in, **Publish**.
2. Copy the file's direct download link (on GitHub, right-click the file name in the release, **Copy link address**).
3. Open `windows-app.json` and paste it into `"url"`. It must start with `https://`.
4. Commit and deploy as usual. Until `"url"` is filled in, the page says "Download coming soon" and the dashboard card stays hidden.

(You can also set a `WINDOWS_DOWNLOAD_URL` build variable in Cloudflare instead of editing the file. It wins over `"url"`.)

## When you publish a new installer
Update `windows-app.json`: `version`, `fileName`, `sizeBytes` and `sha256`, plus the new `url`.
Get the fingerprint on Windows with `Get-FileHash .\RemDesk-Setup-X.Y.Z.exe` (PowerShell), or `sha256sum file` on Mac/Linux.
The page shows the fingerprint so students can check their download. Leave `sha256` empty to hide that box.

## What students see
- Dashboard card: only on Windows PCs, not inside the Windows app, not on phones or Macs, and hidden for 30 days once dismissed or after Download is pressed.
- Page: install steps, the "Windows protected your PC" note (the installer is not code-signed yet), the RemDesk address to paste on first run, and the fingerprint.
