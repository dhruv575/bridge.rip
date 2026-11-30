const {
  app,
  BrowserWindow,
  session,
  shell,
  nativeTheme,
  screen,
  Menu,
  dialog,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const {
  targetUrl,
  sameOrigin,
  externalUrl,
  windowBounds,
} = require("./policy.cjs");

// Keep the installed app identity and profile path so existing sessions survive.
const DEFAULT_URL = "https://coslack.co";
let mainWindow;
function readJson(file, fallback = {}) {
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8"));
    return value && typeof value === "object" ? value : fallback;
  } catch {
    return fallback;
  }
}
function safeTarget() {
  const config = readJson(path.join(app.getPath("userData"), "server.json"));
  return targetUrl(process.env.BRIDGE_URL || config.url || DEFAULT_URL);
}
function focusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}
function createWindow() {
  const target = safeTarget();
  const boundsFile = path.join(app.getPath("userData"), "window.json");
  const saved = readJson(boundsFile);
  const win = new BrowserWindow({
    ...windowBounds(saved, screen.getAllDisplays()),
    show: false,
    title: "Bridge",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#16181b" : "#ffffff",
    autoHideMenuBar: true,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "hidden",
    titleBarOverlay:
      process.platform === "darwin"
        ? false
        : {
            color: nativeTheme.shouldUseDarkColors ? "#1b1e22" : "#fafafa",
            symbolColor: nativeTheme.shouldUseDarkColors
              ? "#f2f2f0"
              : "#171717",
            height: 42,
          },
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    },
  });
  let retryTimer,
    recovering = false,
    retryCount = 0,
    closed = false;
  const clearRetry = () => {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  };
  const load = () => {
    if (closed) return;
    clearRetry();
    recovering = false;
    void win.loadURL(target.href).catch((error) => {
      if (error?.code !== "ERR_ABORTED" && error?.errno !== -3) recover();
    });
  };
  const recover = () => {
    if (closed || recovering) return;
    recovering = true;
    // Local, script-free recovery UI. No private server error or URL is rendered.
    const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Reconnect — Bridge</title><style>:root{color-scheme:light dark}body{font:16px system-ui;margin:0;display:grid;place-content:center;height:100vh;padding:0 32px;box-sizing:border-box}main{max-width:430px}h1{font-size:24px}p{line-height:1.6;opacity:.7}a{color:inherit}</style><main><h1>Let's reconnect</h1><p>Bridge couldn't reach your workspace. Your account is still saved on this device.</p><a href="https://bridge.invalid/retry">Try again</a></main>`;
    void win
      .loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html))
      .catch(() => {});
    win.show();
    if (retryCount < 3)
      retryTimer = setTimeout(load, [2000, 5000, 15000][retryCount++]);
  };
  win.once("ready-to-show", () => {
    if (saved.maximized === true) win.maximize();
    win.show();
  });
  win.on("close", () => {
    try {
      fs.mkdirSync(path.dirname(boundsFile), { recursive: true });
      fs.writeFileSync(
        boundsFile,
        JSON.stringify({
          ...win.getNormalBounds(),
          maximized: win.isMaximized(),
        }),
      );
    } catch {
      /* Read-only profiles must not prevent closing. */
    }
  });
  win.on("closed", () => {
    closed = true;
    clearRetry();
    nativeTheme.off("updated", updateTheme);
    if (mainWindow === win) mainWindow = undefined;
  });
  const updateTheme = () => {
    if (closed) return;
    win.setBackgroundColor(
      nativeTheme.shouldUseDarkColors ? "#16181b" : "#ffffff",
    );
    if (process.platform !== "darwin")
      win.setTitleBarOverlay({
        color: nativeTheme.shouldUseDarkColors ? "#1b1e22" : "#fafafa",
        symbolColor: nativeTheme.shouldUseDarkColors ? "#f2f2f0" : "#171717",
        height: 42,
      });
  };
  nativeTheme.on("updated", updateTheme);
  win.webContents.on("did-finish-load", () => {
    if (!sameOrigin(win.webContents.getURL(), target)) return;
    retryCount = 0;
    recovering = false;
    clearRetry();
    void win.webContents
      .insertCSS(
        `body::before { content:""; display:block; position:fixed; z-index:9999; inset:0 0 auto; height:42px; -webkit-app-region:drag; pointer-events:none; } body > #root > header, body > #root > .app > header { padding-right:${process.platform === "darwin" ? 0 : 142}px !important; } button, a, input, textarea, [role="button"] { -webkit-app-region:no-drag; }`,
      )
      .catch(() => {});
  });
  win.webContents.on(
    "did-fail-load",
    (_event, code, _description, _url, isMainFrame) => {
      if (isMainFrame && code !== -3) recover();
    },
  );
  win.webContents.on("render-process-gone", () => recover());
  win.webContents.setWindowOpenHandler(({ url }) => {
    const link = externalUrl(url);
    if (link) void shell.openExternal(link).catch(() => {});
    return { action: "deny" };
  });
  const guardNavigation = (event, next) => {
    if (
      recovering &&
      win.webContents.getURL().startsWith("data:") &&
      next === "https://bridge.invalid/retry"
    ) {
      event.preventDefault();
      retryCount = 0;
      load();
      return;
    }
    if (!sameOrigin(next, target)) event.preventDefault();
  };
  win.webContents.on("will-navigate", guardNavigation);
  win.webContents.on("will-redirect", guardNavigation);
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());
  const template = [
    ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
    {
      label: "File",
      submenu: [
        {
          label: "Reconnect",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            retryCount = 0;
            load();
          },
        },
        { type: "separator" },
        { role: process.platform === "darwin" ? "close" : "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
    {
      label: "Help",
      submenu: [
        {
          label: "Bridge documentation",
          click: () => {
            void shell
              .openExternal("https://github.com/dhruv575/bridge.rip")
              .catch(() => {});
          },
        },
        {
          label: "About Bridge",
          click: () => {
            void dialog.showMessageBox(win, {
              type: "info",
              title: "Bridge",
              message: `Bridge ${app.getVersion()}`,
              detail: `Electron ${process.versions.electron}\nAn independent Signal workspace.\nUpdates: github.com/dhruv575/bridge.rip/releases`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  load();
  return win;
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", focusWindow);
  app
    .whenReady()
    .then(() => {
      session.defaultSession.setPermissionRequestHandler(
        (_contents, _permission, callback) => callback(false),
      );
      session.defaultSession.setPermissionCheckHandler(() => false);
      mainWindow = createWindow();
      app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0)
          mainWindow = createWindow();
        else focusWindow();
      });
    })
    .catch(() => {
      dialog.showErrorBox(
        "Bridge couldn't start",
        "Check that your configured Bridge server URL uses HTTPS and contains no username or password.",
      );
      app.quit();
    });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
