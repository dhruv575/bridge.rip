const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { _electron: electron } = require("playwright");

async function main() {
  const server = http.createServer((request, response) => {
    if (request.url === "/redirect") { response.writeHead(302, { Location: "https://example.com/blocked" }); response.end(); return; }
    response.writeHead(200, { "Content-Type": "text/html", "Content-Security-Policy": "default-src 'self'; script-src 'unsafe-inline'" });
    response.end("<!doctype html><title>Coslack safety fixture</title><main>Coslack</main><script>window.runtime={node:typeof require,process:typeof process}</script>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.equal(typeof address, "object");
  const origin = `http://127.0.0.1:${address.port}`;
  let app;
  try {
    app = await electron.launch({ args: [path.join(__dirname, "../desktop/main.cjs")], env: { ...process.env, BRIDGE_URL: origin } });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    assert.deepEqual(await page.evaluate(() => window.runtime), { node: "undefined", process: "undefined" });
    const preferences = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences());
    assert.equal(preferences.sandbox, true);
    assert.equal(preferences.contextIsolation, true);
    assert.equal(preferences.nodeIntegration, false);
    await page.evaluate(() => { location.href = "https://example.com/blocked"; });
    await page.waitForTimeout(250);
    assert.equal(new URL(page.url()).origin, origin);
    await page.evaluate(() => { location.href = "/redirect"; });
    await page.waitForTimeout(300);
    assert.notEqual(new URL(page.url()).origin, "https://example.com");
    await page.goto(origin);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer());
    await require("@playwright/test").expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getURL())).toMatch(/^data:text\/html/);
    await require("@playwright/test").expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript("document.body.innerText"))).toContain("Let's reconnect");
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript("document.querySelector('a').click()"));
    await require("@playwright/test").expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getURL())).toBe(origin + "/");
    await require("@playwright/test").expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript("window.runtime"))).toEqual({ node: "undefined", process: "undefined" });
  } finally {
    try { await app?.close(); }
    finally { await new Promise((resolve) => server.close(resolve)); }
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
