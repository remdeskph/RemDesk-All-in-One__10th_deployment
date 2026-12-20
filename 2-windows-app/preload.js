// Runs in a locked-down bridge: the page can only do these three small things.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("remdeskDesktop", {
  platform: process.platform,
  setTitleBar: color => ipcRenderer.send("rd:titlebar", String(color)),
  setUrl: url => ipcRenderer.invoke("rd:seturl", String(url)),
  retry: () => ipcRenderer.send("rd:retry")
});
if (process.platform === "win32") window.addEventListener("DOMContentLoaded", () => document.documentElement.classList.add("app-electron"));
