const { app, BrowserWindow, session, shell, nativeTheme } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_URL = "https://coslack.co";
const MIN_WIDTH = 860;
const MIN_HEIGHT = 620;

if (!app.requestSingleInstanceLock()) app.quit();
function readJson(file, fallback = {}) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function safeTarget() {
  const config = readJson(path.join(app.getPath("userData"), "server.json"));
  const url = new URL(process.env.BRIDGE_URL || config.url || DEFAULT_URL);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("Coslack URL must use HTTPS");
  return url;
}
function createWindow() {
  const target = safeTarget();
  const boundsFile = path.join(app.getPath("userData"), "window.json");
  const saved = readJson(boundsFile);
  const win = new BrowserWindow({
    width: Math.max(saved.width || 1280, MIN_WIDTH), height: Math.max(saved.height || 860, MIN_HEIGHT),
    ...(Number.isFinite(saved.x) && Number.isFinite(saved.y) ? { x: saved.x, y: saved.y } : {}),
    minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#16181b" : "#ffffff",
    autoHideMenuBar: true,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "hidden",
    titleBarOverlay: process.platform === "darwin" ? false : { color: nativeTheme.shouldUseDarkColors ? "#1b1e22" : "#fafafa", symbolColor: nativeTheme.shouldUseDarkColors ? "#f2f2f0" : "#171717", height: 42 },
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  win.on("close", () => { if (!win.isMaximized() && !win.isMinimized()) fs.writeFileSync(boundsFile, JSON.stringify(win.getBounds())); });
  win.webContents.on("did-finish-load", () => { void win.webContents.insertCSS(`
    body::before { content:""; display:block; position:fixed; z-index:9999; inset:0 0 auto; height:42px; -webkit-app-region:drag; pointer-events:none; }
    body > #root > header, body > #root > .app > header { padding-right:${process.platform === "darwin" ? 0 : 142}px !important; }
    button, a, input, textarea, [role="button"] { -webkit-app-region:no-drag; }
  `); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    try { const link = new URL(url); if (["https:", "http:"].includes(link.protocol) && !link.username && !link.password) void shell.openExternal(link.href); } catch {}
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, next) => { try { if (new URL(next).origin !== target.origin) event.preventDefault(); } catch { event.preventDefault(); } });
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());
  void win.loadURL(target.toString());
  return win;
}
let mainWindow;
app.on("second-instance", () => { if (!mainWindow) return; if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); });
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  mainWindow = createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
