# RemDesk for Windows (desktop app)

A small Electron program that shows your RemDesk website in its own Windows window (Start-menu icon, desktop shortcut, rounded app, title bar
that blends with the app). The notebook, sign-in, Messages and Google Drive storage all work exactly as on the website, because this program
only opens your site. When you update the website, the desktop app shows the update straight away: you do not have to rebuild it.

## For students
Run `RemDesk-Setup-1.0.1.exe`, press Next, then Open RemDesk. The first time, type your RemDesk web address once. Change it later from
Help > Change RemDesk address. Installing needs no administrator rights. To remove it: Windows Settings > Apps > RemDesk > Uninstall
(notebooks stored on the computer are kept in the app's data folder, `%APPDATA%\RemDesk`, and are not deleted by uninstalling).

## Build it yourself (on Windows, 5 minutes)
1. Install Node.js 20 or newer from nodejs.org.
2. Put your address in `app-config.json`, e.g. `{ "url": "https://your-remdesk-site.com" }` (optional: without it the app asks on first run).
3. In this folder run:  `npm install`  then  `npm run dist`
4. The installer appears in `release/` (RemDesk-Setup-<version>.exe, made by electron-builder).
   Try it without installing: `npm start` (set the environment variable REMDESK_URL=https://... to point it at a test site).

`build/installer.nsi` is a plain NSIS script that builds the same kind of installer without Wine (used for the file you were sent, which was
assembled on Linux). Build the app folder with `npm run dist:dir`, then compile it with `makensis build/installer.nsi`.

## What it does and does not do
* Only your RemDesk address can load in the window. Every other link opens in the normal browser. No camera, microphone or location access.
* Google Drive storage: Google's permission window opens inside the app. Google sometimes refuses sign-in inside desktop programs; if it does,
  use Drive storage in the browser app instead, or choose "on this device" storage.
* Not signed: Windows may show "Windows protected your PC" (SmartScreen) the first time. Choose More info > Run anyway. A code-signing
  certificate (about $100-400 a year) removes this.
* Notebooks stored "on this device" belong to the app (or to the browser) they were created in; they do not appear in the other one.
* The window's outer corners are drawn by Windows. The rounded look is the app inside it.
* The title-bar colour follows the website theme (the website tells the app its colour). This needs the website version 2026.12.9 or newer.
