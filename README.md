# Bridge

**Turn your Signal groups into an organized workspace.**

Bridge is for communities and teams whose conversations already live in Signal but need a calmer way to find channels, follow replies, search history and catch up. Group related chats into servers, use the same connection on your laptop and iPhone, and keep Signal as the messaging network.

- Organize existing groups and eligible DMs into workspaces.
- Find messages and shared files with search that runs on your device.
- Reply, react and share photos/files across web, desktop and iOS.
- Self-host the linked endpoint when you want to control the infrastructure.

<img src="docs/images/chat-preview.png" width="340" alt="Bridge conversation showing replies, reactions and highlighted mentions" />

*Real chat components rendered in a browser with synthetic demo messages; this is not a physical iPhone capture.*

**Privacy first decision:** the Bridge server is a linked Signal device and can read live messages. Encrypted history does not remove that trust. Read the [trust model](#trust-model) or [privacy options and scaling plan](docs/PRIVACY_AND_SCALING.md) before linking.

[Self-host](docs/SELF_HOSTING.md) ? [Contribute](CONTRIBUTING.md) ? [Architecture](docs/SYSTEM_AND_INVARIANTS.md) ? [Shared code](shared/README.md)

The React web app, Electron shell, Expo/React Native client and Node/Fastify backend build from this repository alone.

Contributor guide: [CONTRIBUTING.md](CONTRIBUTING.md). Security reporting: [SECURITY.md](SECURITY.md). Fork and hosting setup: [SELF_HOSTING.md](docs/SELF_HOSTING.md).

Deployment and current iOS release status: [deployment guide](docs/DEPLOYMENT.md). Historical release notes are point-in-time records.

## Status and boundaries

Bridge supports multiple servers sharing Signal channels, eligible DMs, encrypted retained history, text/photos/files, reactions/replies, local search and Library, QR device pairing, and native media/gesture controls. Calls are not implemented. Push delivery and notification actions require the new native 0.1.3 runtime and configured push credentials; existing 0.1.2 binaries cannot gain them through OTA. Replies unlock/open Bridge to send using its protected session. Bridge tracks read positions and synchronizes supported Signal read events. Browser and mobile clients synchronize while open. Automatic history jobs use a configured Windows Signal Desktop source; they cannot recover content missing from that installation, and historical attachment bytes are not restored.

See [the system architecture and invariants](docs/SYSTEM_AND_INVARIANTS.md) for the current security boundaries, data flow, history jobs, synchronization, UI contracts and regression coverage.

Automated tests use a fake Signal transport and do not prove delivery through Signal. `scripts/signal-smoke.ts` exercises the real executable and Signal provisioning service without linking an account or sending a message. Real-account round-trip testing is not part of the automated suite. Synthetic tests cover authorization, durable queues, provider failures, reconnect/sync and idempotent sends without messaging ordinary chats.

## Trust model

The server is a linked Signal endpoint: it holds private keys and can decrypt account traffic. Group filtering is an application policy, **not a Signal-scoped permission**. Users explicitly consent before linking. Selected channel messages and existing DMs with members of those channels enter the application database, including supported attachments, links, and native mention ranges. Signal-cli downloads incoming attachments before emitting events; the bridge immediately removes referenced source files after processing, including unselected chats, ineligible DMs, and view-once content. A periodic sweep removes orphaned spool files older than ten minutes. This is transient server processing, not a Signal-scoped download permission. Signal itself maintains its own account/contact/group state. Do not claim the service is zero-knowledge or that its filtering prevents access to unrelated incoming messages.

Every independently linked account has a separate signal-cli configuration directory. There are no usernames or passwords. Device session tokens are random, hashed in storage, and expire after 30 days. Phones can pair with an existing signed-in desktop session without linking Signal again. Paired devices share that connection and its selected chats. Web sessions use HttpOnly, SameSite=Strict cookies; native tokens use iOS SecureStore. Cross-origin browser requests are rejected. Raw Signal output and private error logs are never logged. HTTPS is required for production clients.

Message bodies, files/photos, filenames, preview text/URLs, reactions, and private notes are encrypted before application storage, using a public key whose private key stays on clients. Existing accounts convert when a client sets up its history key; until then, their old data remains and new Signal processing is paused. Operational metadata and Signal credentials remain server-readable. The server still sees plaintext during Signal receive/send. Save the recovery key in Settings: losing every device and the recovery key makes encrypted history unrecoverable. Old filesystem snapshots/backups can retain pre-migration plaintext. See [the researched design and rollout requirements](docs/encrypted-history.md).

## Local setup

1. Install Node 24+, Java 25+, and [signal-cli 0.14.10](https://github.com/AsamK/signal-cli/releases/tag/v0.14.10).
2. `npm ci` and copy `.env.example` to `.env`.
3. Run the real backend on Linux with a verified tmpfs at `/dev/shm/coslack` (or `SIGNAL_VOLATILE_DIR`), and set `SIGNAL_CLI_BIN`. The container entrypoint places temporary data in memory and disables core dumps. Windows supports client development and fake-transport tests; real Signal workers fail closed there.
4. `npm run build`, then `npm start`. Open http://localhost:4310.
5. Click **Connect Signal**, then scan the QR from Signal Settings > Linked devices.
6. Choose the chats for this connection. Selections are private to the connection and shared with phones paired through Settings.

For frontend development use `npm run dev:api` plus `npm run dev`, with `PUBLIC_ORIGIN=http://localhost:4311` in `.env`. Do not expose the development server publicly.

## Railway

Deploy the root Dockerfile as one service, one replica, in **US West / California (`us-west2`)**, with a persistent volume at `/data`. Keep this region explicitly configured on the service; do not inherit the workspace region. Set `DATA_DIR=/data`, `HOST=0.0.0.0`, `PORT=4310`, and `PUBLIC_ORIGIN` to the exact HTTPS service origin. Health endpoint: `/api/health` (application readiness, not proof that every Signal worker is connected).

The initial pilot uses SQLite on the same persistent volume as the Signal keys, keeping operations simple. This intentionally differs from the proposed Postgres option. Do not horizontally replicate it. A larger deployment needs Postgres and durable per-account worker ownership; one JVM per linked account has meaningful memory cost. Pin and regularly update signal-cli; unofficial clients can break as Signal changes.

Run `railway up --service bridge --detach`, then verify that exact deployment reaches SUCCESS. No production credentials belong in Git. Docker contains signal-cli; its upstream licensing and notices remain applicable. This repository does not vendor the Signal source or binaries.

## Clients

- **Web:** Vercel serves `https://bridge.rip`; `/api` proxies to Railway. The backend also serves its bundled client.
- **Windows:** `npm run desktop:win` creates an NSIS installer in `release/`. It is unsigned unless signing credentials are configured. The desktop shell only loads the configured HTTPS origin with sandboxing and Node integration disabled.
- **macOS:** Run `npm ci && npm run desktop:mac` on a Mac. Distribution requires Apple signing/notarization credentials; a Windows build is not macOS validation.
- **iOS:** `npm ci --prefix mobile`, then `npm start --prefix mobile`. The hosted backend is configured by default; override `EXPO_PUBLIC_BRIDGE_URL` at build time. Connect through Signal, with no separate login. `npm run export --prefix mobile` validates bundling, not installation. Run EAS build on an authorized Expo/Apple account to produce a signed IPA/TestFlight build. No Apple submission is made by these scripts.

The desktop shell retains the legacy `https://coslack.co` origin for installed-session compatibility. Override with `BRIDGE_URL` or a `server.json` containing `{"url":"https://your-server"}` in Electron’s app user-data directory. No user password is embedded in the binary.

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

## Shared UI

Web and native share local components, tokens and bundled Geist fonts in `packages/ui`. Edit these components here; no external repository or sync command is needed. `npm run storybook` renders the actual screens and `npm run build-storybook` validates the catalog.

Photos use authenticated, no-store endpoints. Deletion, expiration, deselection and membership removal cascade to stored photos. Group pictures come from the linked Signal account and are available only for joined, unblocked groups.

## Existing Signal history

The bridge uses signal-cli 0.14.10, which does not implement the official phone-to-linked-device history transfer. The Windows recovery helper reads an existing Signal Desktop database in a query-only transaction, including its live WAL, without closing Signal. It downloads a pinned, SHA-256-verified signalbackup-tools reader solely to unwrap the local database key, then uses the installed Signal Desktop SQLCipher module. Keys stay in process memory and never reach Railway or browser output.

1. Create a private JSON selection file containing `[{"id":"<selected Signal group id>"}]`. Use only the chats selected in Bridge.
2. Run `npx tsx scripts/export-desktop-history.ts <selection.json> <history.json>` on that Windows computer. Keep output outside Git (for example `.tools/history/`).
3. In the linked web/desktop Bridge session, choose **Import history**, select the export, then import. The server rejects a mismatched Signal account or any unselected group. Retries are idempotent. Delete the temporary history export afterward.

The importer preserves available text, sender names, original timestamps, outgoing attribution, and conservative expiry. It excludes view-once, erased/deleted, expired content and system events. Historical attachment-only messages retain a label pointing to Signal Desktop; historical attachment bytes are not imported. It cannot recover content absent from that desktop. New photo handling is unchanged. Profiles use authenticated Signal avatar reads and the shared person avatar, with an anonymous fallback when Signal has no accessible picture.

Web and iOS support older-message paging beyond 200 messages. Loaded history survives polling; expiry and deletion are rechecked. The import UI is on desktop web, while imported history is available to clients using that linked connection, including paired native app sessions.


## Slack-style workspace and rich messages

The clients use a server rail, compact channel guide, server-scoped DMs, Signal-style message bubbles and icon-based contextual menus. Search expands inline; encrypted history is indexed on the client. Shared low-level controls are maintained in this repository.

Attach, drop, or paste up to 10 files totaling 25 MB per send. Original bytes download through authenticated private routes; photos receive sanitized previews, and supported audio/video can play inline on web. Unknown or active formats are download-only. Pending uploads expire after one hour and are bound to the linked session and conversation. Links are clickable; received Signal preview cards and images render, and the link composer can send a native preview. Plain URL cards show the URL/hostname without fetching arbitrary websites. Type @ to choose a channel member; mention offsets use Signal's UTF-16 positions. Incoming bold, italic, monospace, strike, and spoiler ranges render on web. Native supports file picking/sharing, links, and mention selection; it requires a new signed build for the added Expo native modules.

DM eligibility is the union of members of all selected, joined, unblocked channels. Existing conversations appear when received, synced, or imported. Clicking a member opens shared context; Message on Signal opens a DM without sending anything. Removing the final shared channel removes its stored DM history and files. This is application filtering, not a Signal account permission.

To recover existing eligible DMs, the Windows export helper also accepts `{ "groups": [{"id":"selected-group-id"}], "members": [{"id":"Signal UUID","number":"optional phone"}] }`. Obtain these from the linked session's `/api/groups` and `/api/members`; the server rechecks eligibility during import. Only matching Desktop conversations with messages are exported. Available contact names, mention ranges, formatting, and preview text are preserved. Historical attachment bytes still require the original Signal Desktop; the export currently records attachment-only placeholders. Never commit the private selection or history exports.


## Search, catch-up and personal workspace

Search indexes decrypted message text and filenames in client memory with MiniSearch; queries do not reach the server. Use `from:"Maya"`, `in:"Builders"`, `after:2026-10-01`, `before:2026-11-01`, `has:file`, or `has:link`. Access and history revision are checked before reusing a snapshot. Catch up shows incoming messages since the last explicit Mark caught up, within 1/7/30 days. People shows shared channels and retained context. Follow-ups supports encrypted notes, due dates, waiting and done states; reminders surface inside the app, not through push. Library deduplicates links locally and lists retained files.


Server-side MCP access and token creation are disabled for encrypted accounts; old tokens are revoked during conversion. The legacy implementation remains only for pre-conversion compatibility and tests. Luna has been removed entirely.

Shared pictures are explicitly curated images keyed by Signal UUID, not copied from another user's private Signal avatar. A backend administrator can PUT image bytes to `/api/admin/people/:uuid/image`, or run `DATA_DIR=/data npx tsx scripts/set-person-image.ts <uuid> <image-path>` on the backend. Reads still require membership eligibility. Shared pictures override Signal pictures; the existing fallback remains when neither exists.

Reactions preserve each person's current emoji and synchronize add/remove events with Signal. Reply shows a quoted author and original-message preview, and clicking it opens the original. Deleted/expired originals show an unavailable label without retaining a copied body. The desktop exporter now preserves quote references and available reactions; `--context-only` exports only messages with that metadata for idempotent backfills. Only context actually retained by Signal Desktop can be recovered.

## Public domains

The primary web app is https://bridge.rip, hosted by Vercel with same-origin API requests proxied to Railway. The legacy https://coslack.co domain remains for existing clients. Native iOS calls Railway directly. See the [deployment guide](docs/DEPLOYMENT.md) for release paths and current iOS status.

Browser origins must remain an exact allowlist; never use wildcard or arbitrary request-host matching. Sessions use host-only cookies, so changing domains does not transfer a browser session. Existing installation identifiers and storage keys remain stable across branding changes.

## Pair an existing connection with your phone

Link Signal in Coslack on your computer, then open **Settings → Connect your phone → Generate pairing code**. Copy the complete code. In the native app choose **Connect existing account** and paste it. The longer code contains a client-only transfer key; only its lookup portion goes to the server. Both devices use the same Signal connection, selected chats, history key, and workspace settings. Changing selected chats affects both devices.

Codes expire after five minutes, work once, and are stored only as hashes. Generating another code invalidates the previous code from that session; Cancel code or signing out of the issuing session also invalidates it. Redemption requires explicit consent and is rate limited. Each phone receives its own 30-day session token in SecureStore. Signing out revokes only that session; the Signal worker and MCP tokens stay active while another unexpired session exists. Revoke the linked device in Signal to disconnect the shared Signal connection entirely.

This flow requires the updated backend/web deployment and an updated native build. It uses no new native modules. Standalone QR linking remains available when Signal is on another device.

## License

Bridge is licensed under the [MIT License](LICENSE), including the local shared UI. Bundled fonts and external dependencies retain their respective licenses; see [third-party notices](THIRD_PARTY_NOTICES.md).
