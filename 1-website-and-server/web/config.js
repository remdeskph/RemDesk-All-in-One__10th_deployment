// Same-origin when served by the backend; localhost when opened as an extension or file.
// Before publishing the extension, replace the URL with your real HTTPS API.
window.PASSPATH_API = location.protocol.startsWith("http") ? "" : "http://localhost:3000";

// RemDesk is the notebook + community product. Set to true to bring back the parked PassPath exam features.
window.REMDESK_EXAM_MODE = false;

// Google Drive storage is not live yet: students are asked to save on one device. Set to true when Drive goes live (the notice and the "coming soon" label switch off).
window.REMDESK_DRIVE_LIVE = false;

// RemDesk for Windows download. In production this is generated from windows-app.json by the build (see docs/WINDOWS-DOWNLOAD.md).
// Leave url empty and the Windows page says the download is coming soon.
window.REMDESK_WINDOWS = { url: "", version: "1.0.1", fileName: "RemDesk-Setup-1.0.1.exe", sizeBytes: 114964031, sha256: "6464af3c78c5620f654ee8ef25c75b2014b086afb290b3ba0f6afbe1f1ff183f" };
