# Reliability and notifications validation — November 30, 2026

Implemented locally:

- Shared client modules under `shared/`, with platform adapters retained.
- Expo push registration, preview preference (on by default), durable delivery references, bounded retries, receipts and token invalidation.
- Authenticated notification tap/reply/read actions; iOS unlocks and opens Bridge to send. Replies use the ordinary durable outbox and stable idempotency keys.
- Electron 45.5.0 / builder 26.18.0, navigation/redirect protections, local recovery screen, native menus and display-safe window restoration. Desktop version 0.1.1.
- Refreshed browser integration fixtures and full browser suite in CI.
- Product README with a clearly labeled synthetic preview, privacy/scaling analysis, and a single-host Compose template.

Observed local checks:

- Root production build passed; 86 tests passed, one Linux-only test skipped on Windows.
- Full browser suite: 14 passed, one optional live R2 test skipped.
- Maintained onboarding browser review passed.
- Native typecheck and 20 native tests passed; iOS bundle export passed.
- Actual Electron security test passed, including redirect blocking and forced renderer-crash recovery.
- Windows NSIS packaging passed. No signing certificate is configured.
- Storybook build and repository hygiene checks passed.
- Compose configuration parsed successfully. Local Linux Docker runtime was unavailable, so this is not a local container boot claim.
- Root production-dependency audit: zero advisories. Full audit: nine moderate build-tool advisories, zero high/critical.

Real Signal-account messaging tests were explicitly waived. Synthetic transports and a fake push provider do not prove APNs delivery, physical-device action handling, Signal interoperability or macOS behavior. A new 0.1.3 iOS binary is required; an OTA update for 0.1.2 is insufficient. Build, submission and deployment receipts will be recorded separately after they are observed.
