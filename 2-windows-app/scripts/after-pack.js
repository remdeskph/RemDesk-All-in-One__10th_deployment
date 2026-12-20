/* Puts the RemDesk icon and name on RemDesk.exe without needing Wine (electron-builder's own editor is Windows-only or needs Wine).
   Runs after the app is assembled, before the installer is made. */
const fs = require("fs"), path = require("path");
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== "win32") return;
  const { NtExecutable, NtExecutableResource } = require("pe-library");
  const ResEdit = require("resedit");
  const exePath = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + ".exe");
  const exe = NtExecutable.from(fs.readFileSync(exePath)), res = NtExecutableResource.from(exe);
  const icons = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(ctx.packager.projectDir, "build", "icon.ico"))).icons.map(i => i.data);
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  if (groups.length) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups[0].id, groups[0].lang, icons);
  else ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, icons);
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const v = ctx.packager.appInfo.version.split(".").concat(["0", "0", "0"]).slice(0, 3).map(Number);
    vi.setFileVersion(v[0], v[1], v[2], 0); vi.setProductVersion(v[0], v[1], v[2], 0);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: "RemDesk", ProductName: "RemDesk", InternalName: "RemDesk", OriginalFilename: "RemDesk.exe", LegalCopyright: "RemDesk", CompanyName: "RemDesk" });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
};
