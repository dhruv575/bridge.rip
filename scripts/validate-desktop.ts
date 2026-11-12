import { _electron as electron, expect } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "bridge-desktop-"));
const app = await electron.launch({
  executablePath: resolve("release/win-unpacked/Cosign Bridge.exe"),
  args: ["--user-data-dir=" + dir],
});
try {
  const page = await app.firstWindow();
  await expect(page.getByLabel("Username")).toBeVisible({ timeout: 45000 });
  await expect(page.getByLabel("Password")).toBeVisible();
  if (
    !page.url().startsWith("https://bridge-production-66be6215.up.railway.app")
  )
    throw new Error("Unexpected origin");
  const isolated = await page.evaluate(
    () => typeof (window as any).require === "undefined",
  );
  if (!isolated) throw new Error("Node integration exposed");
  await page.screenshot({ path: "test-results/windows-app.png" });
  console.log(
    "PASS: packaged Windows app loads HTTPS login with Node integration unavailable in page.",
  );
} finally {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}
