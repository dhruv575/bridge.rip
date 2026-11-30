# Reliability and notifications validation — November 30, 2026

Implemented:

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

Real Signal-account messaging tests were explicitly waived. Synthetic transports and a fake push provider do not prove APNs delivery, physical-device action handling, Signal interoperability or macOS behavior. A new 0.1.3 iOS binary is required; an OTA update for 0.1.2 is insufficient.

## Observed release receipts

- Source: `40a0f721dfe4cc8469b3188c69a8df5c535c5c4c`; desktop MIT notice added in `8579af7a123bf6e956dbe92ecd9baa731c7cbe5d`.
- [CI 46382564154](https://github.com/dhruv575/bridge.rip/actions/runs/46382564154) and [desktop-license head CI 46383215521](https://github.com/dhruv575/bridge.rip/actions/runs/46383215521) passed all four jobs. The earlier Linux link fixture timing failure was corrected before release.
- Railway `ffad44bd-bb86-4e72-9a90-7bb73489c477`: SUCCESS. Production health returned 200; unauthenticated notification registration returned 401. Previous deployment `458846fa-ee3d-4478-a07b-57ce5f5d79e3` is the rollback reference.
- Vercel `dpl_CNxbWRzHSWwFBADzWv1zdet8bmHQ`: Ready, aliased to bridge.rip and www.bridge.rip; public page returned 200.
- [Windows desktop 0.1.1](https://github.com/dhruv575/bridge.rip/releases/tag/desktop-v0.1.1) published with checksum. Final packaged ASAR includes the MIT license. Installer remains unsigned. SHA-256: `5facdbeb6d423f7ef0c4147bcd5086ffebe09acb1f60881a204eea759d0a2572`.
- EAS iOS build `90aeb0f3-3dff-494d-bad9-77180fd76d51`: FINISHED, version 0.1.3 (15). Downloaded IPA confirms version/build and embedded production push entitlement for the existing application identifier.
- EAS submission `6573357b-6dfd-4202-a8b4-ecf128243ae1` uploaded successfully. Apple processing/tester availability is checked separately below.
- No OTA was published; runtime 0.1.2 clients need the new binary for notification support.
- Apple build `fb2d3566-2af7-48c9-ad44-9f4159e24d9b`: VALID, internal IN_BETA_TESTING. Existing Personal internal group has access to all builds; its build listing independently includes build 15. This confirms internal installability, not physical installation or external beta approval.
