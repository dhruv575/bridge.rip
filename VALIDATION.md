# Validation — 2026-11-12

## Completed

- `npm run build`: TypeScript and production Vite build passed.
- `npm test`: five backend behavior tests passed. Covers authentication, origin checks, encoded URL access, admin authorization, per-user isolation, approved-group-only persistence, rejected direct messages and view-once content, duplicate events, expiry, sender-scoped deletion with replay tombstones, membership revocation, idempotent send, ambiguous-send suppression, and group removal cleanup.
- `npm run test:browser`: Chromium login → approved inbox → send through the fake transport → logout passed. Desktop (1280px) and phone (390px) layouts checked; no horizontal overflow. Screenshots are in ignored `test-results/`.
- `npm audit --omit=dev --audit-level=high`: zero reported production dependency vulnerabilities after updating `@fastify/static` to 10.1.10. This is not a security certification.
- `npm run typecheck --prefix mobile`: passed.
- `npm run export --prefix mobile`: iOS Hermes bundle exported successfully using Expo SDK 54 and native Expo Crypto.
- Actual signal-cli 0.14.10 + Java 25 on Windows: process launch, JSON-RPC `listAccounts`, and `startLink` against Signal passed. No account was linked.
- Hosted Railway HTTPS page, cookie login, and a genuine Signal linking QR were exercised using `scripts/validate-hosted.ts`. No Signal messages were sent.
- NSIS Windows installer generated locally; unsigned. Distribution artifacts are ignored under `release/`.
- Packaged Windows executable launched via Playwright Electron, loaded the hosted HTTPS login, and confirmed `window.require` is unavailable. Screenshot: `test-results/windows-app.png`.

## Not established

- Actual inbound/outbound Signal message delivery, sync, group membership changes, and expiry against a linked test account. The owner must scan the QR and identify the test group first. Automated transport fixtures are not real Signal traffic.
- iPhone installation, APNs delivery, or an App Store/TestFlight release. A successful JavaScript export is not a native build or device test. APNs is not implemented.
- macOS execution, DMG generation, signing, or notarization. A manual macOS CI build recipe is provided.
- Attachments, calls, reactions, edits, complete Signal history, and full Signal compatibility. These are outside this text-only pilot.
- Multi-replica operation, large-user load, penetration testing, backup/restore, or recovery from all Signal protocol changes.

## Hosted pilot

- App: https://bridge-production-66be6215.up.railway.app
- Railway project: https://railway.com/project/65222403-a93e-4ba9-83a9-fd6bbabfa988
- Service: `bridge`; persistent volume at `/data`; one replica.
- Final application deployment `913d0290-7ce9-420a-ba25-3a63ad29457c` reached Railway `SUCCESS` on 2026-11-12.
- Credentials: `.data/pilot-login.json`, local and Git-ignored. Bootstrap environment values have been cleared after account creation.
- No production Cosign data, backend, or authentication was used or changed.
