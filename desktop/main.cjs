const { app, BrowserWindow, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
app.whenReady().then(() => {
  const config = path.join(app.getPath("userData"), "server.json");
  const stored = fs.existsSync(config)
    ? JSON.parse(fs.readFileSync(config, "utf8"))
    : {};
  const target =
    process.env.BRIDGE_URL ||
    stored.url ||
    "https://bridge-production-66be6215.up.railway.app";
  const url = new URL(target);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw new Error("Bridge URL must use HTTPS");
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
  const win = new BrowserWindow({
    width: 1200,
    height: 850,
    minWidth: 700,
    minHeight: 550,
    backgroundColor: "#faf9f6",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    const link = new URL(target);
    if (
      ["https:", "http:"].includes(link.protocol) &&
      !link.username &&
      !link.password
    )
      void shell.openExternal(link.href);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, next) => {
    if (new URL(next).origin !== url.origin) event.preventDefault();
  });
  void win.loadURL(url.toString());
});
app.on("window-all-closed", () => app.quit());
