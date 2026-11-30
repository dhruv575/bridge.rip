import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { targetUrl, sameOrigin, externalUrl, windowBounds } = createRequire(
  import.meta.url,
)("../desktop/policy.cjs");

test("desktop rejects credential-bearing and unsafe navigation URLs", () => {
  for (const value of [
    "https://user:secret@example.com",
    "http://example.com",
    "file:///tmp/test",
    "javascript:alert(1)",
  ])
    assert.throws(() => targetUrl(value));
  const target = targetUrl("https://example.com/app");
  assert.equal(sameOrigin("https://user@example.com/app", target), false);
  assert.equal(sameOrigin("https://example.com.evil.test", target), false);
  assert.equal(sameOrigin("https://example.com/chat", target), true);
  assert.equal(externalUrl("file:///tmp/test"), null);
  assert.equal(externalUrl("https://user:secret@example.com"), null);
  assert.equal(targetUrl("http://127.0.0.1:4310").port, "4310");
});

test("restoring a disconnected monitor keeps the entire window visible", () => {
  const displays = [{ workArea: { x: 0, y: 0, width: 800, height: 600 } }];
  const bounds = windowBounds(
    { x: 4000, y: -3000, width: 2000, height: 1000 },
    displays,
  );
  assert.ok(bounds.x >= 0 && bounds.y >= 0);
  assert.ok(bounds.x + bounds.width <= 800 && bounds.y + bounds.height <= 600);
  assert.ok(
    bounds.minWidth <= bounds.width && bounds.minHeight <= bounds.height,
  );
  assert.ok(
    Number.isFinite(
      windowBounds({ width: "broken", height: NaN }, displays).width,
    ),
  );
});
