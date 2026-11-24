# Approved Bridge onboarding release

Published November 24, 2026 after user approval of the Bridge mark family. Source: `f641e240a02623a4cc7140444b081f53088cb240` (clean working tree).

The onboarding edits the server name in its header, offers twelve geometric Bridge-inspired icons plus custom upload, docks the icon into the server rail, assembles chosen chats as channels, and expands into a browsable mock workspace. The footer preview remains isolated from account mutations. Existing saved server icons are unchanged.

## Published artifacts

- Web: Vercel `dpl_35JHHF6uGDQwYxQL5iQ5pxnnYVBm`, READY, production aliases bridge.rip and www.bridge.rip.
- iOS production OTA: group `33ddc82a-1cba-4968-a84a-3650c176123d`, update `01a20f61-109e-7326-8d7c-8bd5fc1720d3`, runtime `0.1.2`.
- API: unchanged; no backend deployment required.

## Verification

- Root build and 65 tests passed; one Linux-only test skipped on Windows.
- Native typecheck, all 14 native tests, and iOS Hermes export passed.
- Web/native browser flows at 320/393/430 passed, including custom upload, picker state, Back, selection, retry/idempotency, and mock isolation.
- Live bridge.rip footer preview completed with the approved icon options, two selected chats, expanded workspace, conversation open/back, and restoration of the welcome screen. Zero API mutations. Same-origin API health passed.
- Expo's production channel endpoint returned HTTP 200 with the exact published update ID for runtime 0.1.2.
- No native module/config changes from the prior production release; compatible with the existing 0.1.2 binary (build 13). Publication does not prove installation on a specific phone. Physical iPhone keyboard, photo picker, motion and accessibility remain unverified.

## Rollback targets

Web: `dpl_9F1Ej24KpjsLx1eKkRbDo9gFvcpa`. iOS: group `803824d4-5935-41a8-af68-7d714febef2c`. No data migration or backend rollback needed.
