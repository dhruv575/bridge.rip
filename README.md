# Coslack

A standalone, passwordless inbox for your selected Signal groups. React web app, Electron desktop shell, Expo/React Native iOS client, and a Node 24/Fastify backend. No dependency on the Cosign application, Convex, or Beeper.

## Status and boundaries

This is a **text and photo pilot**, not a complete replacement Signal client. It implements QR linking, per-device isolated Signal workers, private chat selection, membership checks, text send/receive, outgoing sync, duplicate suppression, conservative disappearing-message expiry, and sender-scoped remote deletion. Browser and mobile clients poll while open. Group pictures and JPEG/PNG/WebP/GIF photos are supported (GIFs become still images). Photos over 12 MiB or 40 megapixels are rejected; supported photos are resized to at most 2048px, stripped of metadata and stored as WebP. Calls, file/video attachments, photo uploads, reactions, edit events, read receipts, message search and background push notifications are not supported. New messages start appearing after chat selection. Existing desktop history can be imported into selected chats; see below.

Automated tests use a fake Signal transport and do not prove delivery through Signal. `scripts/signal-smoke.ts` exercises the real executable and Signal provisioning service without linking an account or sending a message. A full round trip requires the account owner to scan a QR and explicitly choose a test group.

## Trust model

The server is a linked Signal endpoint: it holds private keys and can decrypt account traffic. Group filtering is an application policy, **not a Signal-scoped permission**. Users explicitly consent before linking. Selected channel messages and existing DMs with members of those channels enter the application database, including supported attachments, links, and native mention ranges. Signal-cli downloads incoming attachments before emitting events; the bridge immediately removes referenced source files after processing, including unselected chats, ineligible DMs, and view-once content. A periodic sweep removes orphaned spool files older than ten minutes. This is transient server processing, not a Signal-scoped download permission. Signal itself maintains its own account/contact/group state. Do not claim the service is zero-knowledge or that its filtering prevents access to unrelated incoming messages.

Every user has a separate signal-cli configuration directory. There are no usernames or passwords. Device session tokens are random, hashed in storage, and expire after 30 days. Losing or ending the session requires linking Signal again. Web sessions use HttpOnly, SameSite=Strict cookies; native tokens use iOS SecureStore. Cross-origin browser requests are rejected. Raw Signal output and private error logs are never logged. HTTPS is required for production clients.

Messages, original attachment bytes, and normalized photos are stored in plaintext on the restricted server volume; infrastructure operators can access them. SQLite secure-delete is enabled, but filesystem snapshots/backups can retain deleted content. No backup policy is provisioned by this project. Disappearing text expires from its original send timestamp, which is deliberately earlier than Signal’s read-based behavior. This pilot does not claim full Signal feature/protocol parity.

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

Before calling real messaging validated: link two consenting test accounts; select only a test group; verify incoming/outgoing text in both directions, sync from the primary phone, duplicate suppression after reconnect, group removal and membership removal, disappearing-message expiry, and server restart with keys preserved. Confirm a nonapproved group and a DM with someone outside selected channels never enter application storage. Send only to the explicitly authorized test group.

To revoke the bridge, remove **Coslack** from Signal’s Linked devices first. Then an operator can remove the corresponding app sessions, message records, and Signal directory. There is no destructive account-unregister endpoint: unregistering a primary Signal account is never part of this app’s workflow.

## Cosign design system

Web and native use the actual Cosign primitives, semantic tokens, and bundled Geist fonts in `vendor/cosign-ui`. The snapshot is independent of the Cosign backend. `provenance.json` records upstream paths, hashes and commit; `npm run ui:sync -- C:/dev/a16z/cosign` refreshes the snapshot. Do not edit vendored components directly. Native components are extracted with TypeScript from their canonical owner, with required dependencies preserved.

Follow Cosign?s `design.md`, `.agents/skills/cosign-ui/SKILL.md`, and the `cosign-ios-interactions` skill when changing screens. Signal-specific rows are local compositions because Cosign?s person rows depend on profile identity. Buttons, fields, status messages, loaders, native controls and color tokens retain their canonical owners. `npm run storybook` renders the actual screen components; `npm run build-storybook` validates the catalog.

Photos use authenticated, no-store endpoints and never the public Cosign CDN. Message deletion, expiration, deselection, and membership removal cascade to stored photos. Group pictures are fetched from the linked Signal account and are available only for joined, unblocked groups. Older photos skipped by the previous release cannot be recovered by this application.

## Existing Signal history

The bridge uses signal-cli 0.14.10, which does not implement the official phone-to-linked-device history transfer. The Windows recovery helper reads an existing Signal Desktop database in a query-only transaction, including its live WAL, without closing Signal. It downloads a pinned, SHA-256-verified signalbackup-tools reader solely to unwrap the local database key, then uses the installed Signal Desktop SQLCipher module. Keys stay in process memory and never reach Railway or browser output.

1. Create a private JSON selection file containing `[{"id":"<selected Signal group id>"}]`. Use only the chats selected in Bridge.
2. Run `npx tsx scripts/export-desktop-history.ts <selection.json> <history.json>` on that Windows computer. Keep output outside Git (for example `.tools/history/`).
3. In the linked web/desktop Bridge session, choose **Import history**, select the export, then import. The server rejects a mismatched Signal account or any unselected group. Retries are idempotent. Delete the temporary history export afterward.

The importer preserves available text, sender names, original timestamps, outgoing attribution, and conservative expiry. It excludes view-once, erased/deleted, expired content and system events. Historical attachment-only messages retain a label pointing to Signal Desktop; historical attachment bytes are not imported. It cannot recover content absent from that desktop. New photo handling is unchanged. Profiles use authenticated Signal avatar reads and Cosign?s person Avatar, with an anonymous fallback when Signal has no accessible picture.

Web and iOS support older-message paging beyond 200 messages. Loaded history survives polling; expiry and deletion are rechecked. The import UI is on desktop web, while imported history is available to clients using that linked session. Native app sessions remain independently linked.


## Slack-style workspace and rich messages

The web/Electron UI uses a workspace rail, channel and direct-message sidebar, compact author rows, member drawer, files tab, and attachment composer. It retains Cosign's actual shared controls and Geist fonts; the geometry follows Slack while colors and typography use Cosign tokens. Global search indexes the entire retained history.

Attach, drop, or paste up to 10 files totaling 25 MB per send. Original bytes download through authenticated private routes; photos receive sanitized previews, and supported audio/video can play inline on web. Unknown or active formats are download-only. Pending uploads expire after one hour and are bound to the linked session and conversation. Links are clickable; received Signal preview cards and images render, and the link composer can send a native preview. Plain URL cards show the URL/hostname without fetching arbitrary websites. Type @ to choose a channel member; mention offsets use Signal's UTF-16 positions. Incoming bold, italic, monospace, strike, and spoiler ranges render on web. Native supports file picking/sharing, links, and mention selection; it requires a new signed build for the added Expo native modules.

DM eligibility is the union of members of all selected, joined, unblocked channels. Existing conversations appear when received, synced, or imported. Clicking a member opens shared context; Message on Signal opens a DM without sending anything. Removing the final shared channel removes its stored DM history and files. This is application filtering, not a Signal account permission.

To recover existing eligible DMs, the Windows export helper also accepts `{ "groups": [{"id":"selected-group-id"}], "members": [{"id":"Signal UUID","number":"optional phone"}] }`. Obtain these from the linked session's `/api/groups` and `/api/members`; the server rechecks eligibility during import. Only matching Desktop conversations with messages are exported. Available contact names, mention ranges, formatting, and preview text are preserved. Historical attachment bytes still require the original Signal Desktop; the export currently records attachment-only placeholders. Never commit the private selection or history exports.


## Search, catch-up and personal workspace

Search indexes retained message text and attachment filenames with SQLite FTS5. Use `from:"Maya"`, `in:"Builders"`, `after:2026-10-01`, `before:2026-11-01`, `has:file`, or `has:link`. Search is scoped to the linked session and current selected conversations. Catch up shows incoming messages since the last explicit Mark caught up, within 1/7/30 days. People shows shared channels and retained context. Follow-ups supports private notes, due dates, waiting and done states; reminders currently surface inside the app, not push notifications. Library deduplicates links with original-message attribution and lists retained files. Web/Electron offers the full controls; native includes the workspace and message actions, with MCP configuration on web.

Optional Luna answers use server-only `OPENAI_API_KEY` and `OPENAI_MODEL=gpt-5.6-luna`. Each session must enable AI. Relevant excerpts are sent only when an answer is requested, using Responses API `store:false`. Answers cite messages and are bounded to 120 excerpts/60,000 characters. Cached answers expire within five minutes and are invalidated when source messages change, disappear or lose access. Keyword search, saved items and library need no OpenAI key.

Settings can create a 30-day read-only MCP bearer token for `/api/mcp`. Tools are `search_messages`, `get_message_context`, and `list_people`; they cannot send messages. Tokens are hashed in storage, revocable, and deleted on logout. The endpoint supports stateless JSON Streamable HTTP.

Shared pictures are explicitly curated images keyed by Signal UUID, not copied from another user's private Signal avatar. A backend administrator can PUT image bytes to `/api/admin/people/:uuid/image`, or run `DATA_DIR=/data npx tsx scripts/set-person-image.ts <uuid> <image-path>` on the backend. Reads still require membership eligibility. Shared pictures override Signal pictures; the existing fallback remains when neither exists.

Reactions preserve each person's current emoji and synchronize add/remove events with Signal. Reply shows a quoted author and original-message preview, and clicking it opens the original. Deleted/expired originals show an unavailable label without retaining a copied body. The desktop exporter now preserves quote references and available reactions; `--context-only` exports only messages with that metadata for idempotent backfills. Only context actually retained by Signal Desktop can be recovered.

## Public domain

The production web app is https://coslack.co. https://www.coslack.co serves the same deployment; canonical and social metadata point to the apex domain. Cloudflare DNS-only CNAME records route both names to Railway, which manages HTTPS. Railway remains in us-west2 with the existing persistent data volume.

`PUBLIC_ORIGIN=https://coslack.co` is the primary browser origin. `ADDITIONAL_ORIGINS` is an exact comma-separated allowlist, currently the previous Railway URL and https://www.coslack.co, so existing clients remain usable. Do not broaden it to wildcard or arbitrary request-host matching. Sessions are host-only cookies: a different domain does not automatically inherit a browser session. Existing desktop/mobile installation identifiers and storage keys stay stable across the rename; their display names and default server URLs are Coslack.
