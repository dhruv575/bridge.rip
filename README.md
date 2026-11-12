# Cosign Bridge

A standalone, passwordless inbox for your selected Signal groups. React web app, Electron desktop shell, Expo/React Native iOS client, and a Node 24/Fastify backend. No dependency on the Cosign application, Convex, or Beeper.

## Status and boundaries

This is a **text and photo pilot**, not a complete replacement Signal client. It implements QR linking, per-device isolated Signal workers, private chat selection, membership checks, text send/receive, outgoing sync, duplicate suppression, conservative disappearing-message expiry, and sender-scoped remote deletion. Browser and mobile clients poll while open. Group pictures and JPEG/PNG/WebP/GIF photos are supported (GIFs become still images). Photos over 12 MiB or 40 megapixels are rejected; supported photos are resized to at most 2048px, stripped of metadata and stored as WebP. Calls, file/video attachments, photo uploads, reactions, edit events, read receipts, message search, historical import, and background push notifications are not supported. New messages start appearing after chat selection; old messages are not imported.

Automated tests use a fake Signal transport and do not prove delivery through Signal. `scripts/signal-smoke.ts` exercises the real executable and Signal provisioning service without linking an account or sending a message. A full round trip requires the account owner to scan a QR and explicitly choose a test group.

## Trust model

The server is a linked Signal endpoint: it holds private keys and can decrypt account traffic. Group filtering is an application policy, **not a Signal-scoped permission**. Users explicitly consent before linking. Only selected group text and supported photos enter the application database. Signal-cli downloads incoming attachments before emitting events; the bridge immediately removes referenced source files after processing, including unselected chats, DMs, and view-once content. A periodic sweep removes orphaned spool files older than ten minutes. This is transient server processing, not a Signal-scoped download permission. Signal itself maintains its own account/contact/group state. Do not claim the service is zero-knowledge or that its filtering prevents access to unrelated incoming messages.

Every user has a separate signal-cli configuration directory. There are no usernames or passwords. Device session tokens are random, hashed in storage, and expire after 30 days. Losing or ending the session requires linking Signal again. Web sessions use HttpOnly, SameSite=Strict cookies; native tokens use iOS SecureStore. Cross-origin browser requests are rejected. Raw Signal output and private error logs are never logged. HTTPS is required for production clients.

Messages and normalized photos are stored in plaintext on the restricted server volume; infrastructure operators can access them. SQLite secure-delete is enabled, but filesystem snapshots/backups can retain deleted content. No backup policy is provisioned by this project. Disappearing text expires from its original send timestamp, which is deliberately earlier than Signal’s read-based behavior. This pilot does not claim full Signal feature/protocol parity.

## Local setup

1. Install Node 24+, Java 25+, and [signal-cli 0.14.10](https://github.com/AsamK/signal-cli/releases/tag/v0.14.10).
2. `npm ci` and copy `.env.example` to `.env`.
3. Set `SIGNAL_CLI_BIN` to the executable on Linux/macOS. On Windows use `JAVA_BIN` and `SIGNAL_CLI_CLASSPATH=C:/path/to/signal-cli-0.14.10/lib/*` (no shell wrapper is executed).
4. `npm run build`, then `npm start`. Open http://localhost:4310.
5. Click **Connect Signal**, then scan the QR from Signal Settings ? Linked devices.
6. Choose the chats for this device. Selections are private; each device must link its own Signal account.

For frontend development use `npm run dev:api` plus `npm run dev`, with `PUBLIC_ORIGIN=http://localhost:4311` in `.env`. Do not expose the development server publicly.

## Railway

Deploy the root Dockerfile as one service, one replica, in **US West / California (`us-west2`)**, with a persistent volume at `/data`. Keep this region explicitly configured on the service; do not inherit the workspace region. Set `DATA_DIR=/data`, `HOST=0.0.0.0`, `PORT=4310`, and `PUBLIC_ORIGIN` to the exact HTTPS service origin. Health endpoint: `/api/health` (application readiness, not proof that every Signal worker is connected).

The initial pilot uses SQLite on the same persistent volume as the Signal keys, keeping operations simple. This intentionally differs from the proposed Postgres option. Do not horizontally replicate it. A larger deployment needs Postgres and durable per-account worker ownership; one JVM per linked account has meaningful memory cost. Pin and regularly update signal-cli; unofficial clients can break as Signal changes.

Run `railway up --service bridge --detach`, then verify that exact deployment reaches SUCCESS. No production credentials belong in Git. Docker contains signal-cli; its upstream licensing and notices remain applicable. This repository does not vendor the Signal source or binaries.

## Clients

- **Web:** Served by the backend after `npm run build`.
- **Windows:** `npm run desktop:win` creates an NSIS installer in `release/`. It is unsigned unless signing credentials are configured. The desktop shell only loads the configured HTTPS origin with sandboxing and Node integration disabled.
- **macOS:** Run `npm ci && npm run desktop:mac` on a Mac. Distribution requires Apple signing/notarization credentials; a Windows build is not macOS validation.
- **iOS:** `npm ci --prefix mobile`, then `npm start --prefix mobile`. The hosted backend is configured by default; override `EXPO_PUBLIC_BRIDGE_URL` at build time. Connect through Signal, with no separate login. `npm run export --prefix mobile` validates bundling, not installation. Run EAS build on an authorized Expo/Apple account to produce a signed IPA/TestFlight build. No Apple submission is made by these scripts.

The desktop backend defaults to the pilot Railway URL. Override with `BRIDGE_URL` or a `server.json` containing `{"url":"https://your-server"}` in Electron’s app user-data directory. No user password is embedded in the binary.

## Validation

```sh
npm run build
npm test
npx playwright install chromium
npm run test:browser
npm run typecheck --prefix mobile
npm run export --prefix mobile
npx tsx --env-file=.env scripts/signal-smoke.ts
```

Before calling real messaging validated: link two consenting test accounts; select only a test group; verify incoming/outgoing text in both directions, sync from the primary phone, duplicate suppression after reconnect, group removal and membership removal, disappearing-message expiry, and server restart with keys preserved. Confirm a nonapproved group and a private DM never enter application storage. Send only to the explicitly authorized test group.

To revoke the bridge, remove **Cosign Bridge** from Signal’s Linked devices first. Then an operator can remove the corresponding app sessions, message records, and Signal directory. There is no destructive account-unregister endpoint: unregistering a primary Signal account is never part of this app’s workflow.

## Cosign design system

Web and native use the actual Cosign primitives, semantic tokens, and bundled Geist fonts in `vendor/cosign-ui`. The snapshot is independent of the Cosign backend. `provenance.json` records upstream paths, hashes and commit; `npm run ui:sync -- C:/dev/a16z/cosign` refreshes the snapshot. Do not edit vendored components directly. Native components are extracted with TypeScript from their canonical owner, with required dependencies preserved.

Follow Cosign?s `design.md`, `.agents/skills/cosign-ui/SKILL.md`, and the `cosign-ios-interactions` skill when changing screens. Signal-specific rows are local compositions because Cosign?s person rows depend on profile identity. Buttons, fields, status messages, loaders, native controls and color tokens retain their canonical owners. `npm run storybook` renders the actual screen components; `npm run build-storybook` validates the catalog.

Photos use authenticated, no-store endpoints and never the public Cosign CDN. Message deletion, expiration, deselection, and membership removal cascade to stored photos. Group pictures are fetched from the linked Signal account and are available only for joined, unblocked groups. Older photos skipped by the previous release cannot be recovered by this application.
