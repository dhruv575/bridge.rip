# Bridge system and invariants

Audited November 16, 2026. This describes the implementation, including its limits, rather than a proposed architecture.

## Components and data flow

Bridge has a React web client (Vercel, `bridge.rip`), an Expo iOS client, and an Electron web shell. They use one Fastify/Node 24 service on Railway. That service owns one SQLite database on `/data` and a separate signal-cli worker/configuration for each independently linked account. It must run as one replica; SQLite and worker ownership are not distributed.

Signal traffic enters the worker, passes account/conversation/expiry checks, and is encrypted with the account's history public key before application persistence. Clients receive encrypted content over authenticated HTTPS, decrypt locally, and render or index it in memory. Outbound content necessarily reaches the linked Signal endpoint in plaintext before Signal encrypts it for recipients.

A server is an account-owned name, icon, ordered channel references, and derived people. It is not a separate Signal group, account, message store, or access grant. A channel can appear in multiple servers without copying its messages. The global direct-message entry is account-wide; a server's direct-message list is restricted to people in that server's live channels.

## Identity and authorization

1. All stored account data is owner-scoped. A guessed message, server, file, history job, or pairing ID never grants access.
2. Signal remains the authority for channel membership. Read and mutation routes refresh membership and fail closed on unavailable authorization. Name/profile enrichment is optional and must never block an authorized message read.
3. A readable channel must be both selected and currently joined/unblocked. A readable DM must have a peer in the union of currently joined, selected channels. Canonical recipient UUIDs and known phone aliases resolve to the same peer.
4. Server presentation is narrower than account authorization. `serverScope.ts` filters a server's DMs by its people; it is not the security boundary. The backend independently checks every request.
5. Adding a channel to a server selects it for ingestion. Removing a server reference or deleting a server does not delete retained history or silently unsubscribe a channel used elsewhere. Explicit account selection changes and membership loss do revoke access and prune ineligible content.
6. Device sessions are independent random bearer credentials stored as hashes, with a 30-day expiry. Web uses HttpOnly/SameSite cookies; iOS uses SecureStore. Browser origins are checked exactly. Pairing creates another device session for the same account; it does not create another Signal endpoint.
7. Late responses from an old account or conversation cannot replace the current view. Session changes clear decrypted caches and local drafts. Revocation errors clear inaccessible visible messages.

## Encryption and retention

The history envelope uses TweetNaCl authenticated public-key encryption with an ephemeral sender key, random nonce, and context binding. This is **not Signal's Double Ratchet**. The history private key stays on clients and moves between devices inside the encrypted pairing payload; the recovery key is the fallback when devices are lost.

Message bodies, attachment bytes/names, preview content, reactions and private notes are encrypted before application storage. Routing metadata (account IDs, channel IDs, timestamps, sender identities, sizes, membership, server organization) remains readable. Signal credentials are also server-readable. Bridge is therefore not a zero-knowledge service and does not provide end-to-end secrecy from its linked server while sending or receiving.

Pending uploads use an ephemeral server-memory key. Restarting the service can make unsent uploads unavailable; clients must attach them again. Signal attachment spool and temporary processing use verified Linux tmpfs. Unselected and view-once attachments are discarded; orphaned spool files are swept. Production refuses the plaintext test fallback.

Expired, view-once, erased and remotely deleted content must not reappear through history import, search, media routes or sync. Stable message identities deduplicate live events and repeated imports. Sender-scoped remote deletion must not let one person delete another person's messages. Migration removes legacy application plaintext from SQLite/WAL, but historical backups may still contain it.

## Message synchronization and sending

`GET /messages/sync` starts with the latest 200 messages. Subsequent requests use a per-conversation revision cursor and return at most 500 change records per page, consolidated to current messages plus removed IDs. Message, metadata, file, photo and reaction triggers populate a metadata-only change ledger. The ledger retains 24 hours; per-conversation revision floors force a fresh snapshot when a cursor is too old. Missing, future or invalid cursors cannot skip authorization.

The client merges by stable message ID and sorts by timestamp/ID. An old-history import below the visible window enables older paging instead of inserting thousands of rows into the current viewport. Initial resets remove stale cached content; normal deltas preserve already loaded older pages. Older paging uses timestamp plus ID to avoid timestamp ties. Focused historical jumps may request a larger context through the existing history endpoint.

Polling is single-flight. Quiet deltas and expiry checks preserve message-array identity; native bubbles are memoized with stable handlers. The native directory refresh runs every 15 seconds after linking, while active conversation changes still poll every three seconds. Verified decryption results are cached in bounded, per-session memory; key changes clear them. Large page decoding yields to interaction work. Membership checks still consult Signal on every read, but identical membership snapshots skip SQLite rewrites. Header and response-body deadlines bound client requests. Optional profile lookups are background work, coalesced and bounded. Safe GET gateway failures may retry once; mutations never retry automatically. The account API and media bursts have separate quotas. The desktop history worker paces uploads to leave foreground headroom.

Every send/reaction carries an idempotency key. An unconfirmed response must not generate a new key or blindly resend. Drafts and attachments remain available on failure. Server creation similarly reuses its request UUID after timeout, so a committed-but-unacknowledged save does not create another server.

## Automatic history import

Creating a server or changing its channel selection queues a durable history job. Existing servers get a job once. A configured Windows Signal Desktop source claims the job with a lease, reads only the selected channel and eligible DM conversations, and uploads small batches. The local reader opens the Desktop SQLCipher database in query-only mode, including its WAL. Database keys and history private keys never leave the computer; automatic mode does not write a plaintext JSON export.

The source credential is a separate 90-day random token stored as a hash server-side and in an owner-only local config. It can only claim history jobs and submit batches. It cannot read messages, send messages, pair devices, or use normal account routes. Each batch revalidates account, live membership, server scope and lease after awaiting upstream work. Editing the server invalidates the old job/lease. Duplicate batches deduplicate through normal ingestion; abandoned/failed jobs become retryable after five minutes. Deleting the server cascades its job.

The UI distinguishes waiting for Desktop, queued, importing with counts, paused/retrying, and available message counts. Existing messages remain usable throughout. A sleeping/disconnected source cannot import until it returns.

**Limit:** signal-cli 0.14.10 does not expose the official Signal phone-history transfer flow. Automatic import uses history actually present in the configured Signal Desktop installation. It cannot recover messages absent there. The current Desktop converter preserves text, quotes, mentions, formatting and preview metadata; historical attachment bytes are not restored and attachment-only messages use placeholders. New live attachments work normally. Other accounts need their own explicitly configured Desktop source; one person's Desktop must never supply another account's history.

## Search and media

Search and Library operate over decrypted, authorized history in client memory. Search terms never go to the server. Search uses compact recent-first pages (100 initially, up to 500 while extending) scoped by exact conversation ID. Results appear before archive indexing completes, with a visible partial-results state. Closing search pauses archive work. The search index updates incrementally rather than rebuilding on each page. Library retains its richer history path. An empty search field does not initiate a download.

Search snapshots may persist locally only as AES-256-GCM ciphertext, with a random nonce and owner/scope-bound authenticated data. The cache key is domain-separated from the device history secret using SHA-256. Web uses IndexedDB; native uses the OS cache directory and the installed Expo Crypto native AES implementation. No plaintext message cache or search index is written to disk. Before returning cached results, the client validates current account/access and reconciles edits/deletions through the change ledger. Old ledger cursors rebuild from recent pages; account changes clear in-memory state. Expired messages are excluded. The cache is an optimization, never an authorization source. Requests must not be invalidated by unrelated background polling.

The initial encrypted history download captures a change cursor. `/vault/changes` reconciles additions, edits, reactions, saves and removals that occurred during paging, so an active import does not force repeated full downloads. Later searches incrementally update the same memory snapshot. Every delta refreshes authorization; membership revocation contributes removals. A cursor older than ledger retention forces a fresh download. Sender/channel labels refresh with the snapshot. Account identity is checked on every reconciliation page.

Media endpoints check the owning retained message and current access. Download links are authenticated, not public bucket URLs. Preview fetching validates destinations against SSRF, bounds responses and encrypts stored preview content. Decrypted media caches are bounded and cleared on session/background lifecycle where appropriate. Historical media absence is not represented as a successfully restored image.

## UI contract

- Conversation search expands in the existing header; results overlay the existing conversation. Closing it retains the draft and chat context.
- Secondary tools use a three-dot menu with icons. Short action lists use compact contextual menus; large searchable collections/editors use the shared dark drawer. Native modal dismissal completes before opening another modal or OS picker.
- Native messages use a newest-first inverted list. Latest means offset zero. The floating latest control appears only when meaningfully away from the newest content, does not consume a permanent layout row, and never pulls a reader down during scrolling. Web follows the same behavior with its normal-direction scroll container.
- Native conversations use flat author rows with avatars and inline timestamps at the start of each sender run. Reply context breaks a run; reactions sit below the message. Incoming mentions/replies to the signed-in Signal identity have an amber background and left rule. Web retains its existing bubble presentation. Native swipe-to-reply and long-hold actions keep their existing gesture ownership.
- Loading, empty, failed and refreshing states are distinct. Never render empty onboarding because the first account request failed. Retain usable content during transient refresh failures; successful refresh clears reconnecting status.
- Native startup reveals the mounted destination through the split Bridge mark. A slow bootstrap reveals its loading shell after 1.6 seconds rather than holding branding indefinitely. The reveal never delays mounting or intercepts touches, and Reduce Motion uses a short fade.
- Native session, server and message reads retry one transient failure after 800 ms. Each underlying network request retains its existing full-response deadline. Authentication/permission/validation failures are not retried by this policy; mutations are never replayed. Existing periodic reads continue after exhaustion.
- Search and Library retain results only inside the same account and surface. Previous-query results are dimmed and noninteractive while replaced. Permission failures clear retained results, scope changes discard them, and late responses cannot replace the current query. Indexing progress coalesces behind the in-flight read instead of cancelling it repeatedly. A confirmed empty message page during a pending history import is described as importing, not a finished empty conversation.
- Conversation rendering and read receipts use the current credential/conversation owner stamp, including the render before navigation effects run. Navigation motion never restarts on a quiet poll. Onboarding keeps its server assembly mounted across steps; contextual glass menus retain their surface through dismissal and only animate transforms.
- Photos opens the camera roll through the native image picker; Files opens the document picker. Mentions work through typing `@`; there is no redundant permanent mention button.
- Glass is limited to controls/chrome and has accessibility/unsupported-platform fallbacks. Native gesture, keyboard and glass behavior still require physical-device review; web-rendered native previews are not iPhone evidence.

## Verification and operations

Regression coverage lives in `tests/history-sync.test.ts`, `tests/message-sync.test.ts`, `tests/servers.test.ts`, `tests/bridge.test.ts`, `tests/vault.test.ts`, `tests/local-history.test.ts`, pairing/media tests, `mobile/tests`, and Playwright browser flows. Coverage includes cross-account denial, membership revocation, stale leases, duplicate import, hung contact enrichment, sync pagination/deletion/reactions, timeout recovery, editor retries, local search and viewport behavior.

Before release run root build/tests, native typecheck/tests/iOS export, and relevant browser flows. Deploy the backend first for new endpoints, then web and OTA. Verify the exact Railway deployment, Vercel production alias and EAS production update/runtime. Do not claim an exported bundle proves iPhone interaction quality or fake-transport tests prove Signal delivery. New native modules require a compatible binary, not just OTA.

The local source runs `node --import tsx scripts/history-source.ts <protected-config>` with the repository as its working directory. Its config contains only the HTTPS origin and scoped token; never log or commit it. Revoke through `DELETE /api/history/source`. Renew the credential before expiry. Signing out the final device revokes the source credential. Keep the machine signed in and available for queued jobs. Logs contain counts/status only.

## Primary references checked

- [signal-cli 0.14.10 command reference](https://github.com/AsamK/signal-cli/blob/v0.14.10/man/signal-cli.1.adoc): local contact listing versus recipient profile refresh; available linking commands.
- [Signal linked devices](https://support.signal.org/hc/en-us/articles/360007320551-Linked-Devices): official client transfer behavior, which must not be confused with this adapter's capabilities.
- Agent Comms `apps/mobile/src/Chat.tsx`: inverted list, latest positioning, inline search and gesture boundaries.
- Cosign `packages/ui/src/native/routes/conversation.tsx` and native drawers: grouped bubbles, loading continuity, keyboard and modal geometry.


## Search navigation and unread state

- A chat search has exactly one opaque conversation ID. A server search contains only its channels and eligible DMs from current membership; an empty scope is empty, never global. Scope keys are canonical and bind encrypted cached snapshots. Backend search pages accept routing IDs only; query text stays on the device. Client filtering still applies when reusing a complete global index, including `in:` filters.
- Closing search restores its origin (including the native channel drawer / narrow web guide). Selecting a result keeps the chat open. Search does not unmount the composer or discard drafts. Server changes dismiss the previous search.
- Unread state is per account and conversation, shared by every server containing that conversation and by devices using that account. Incoming, unexpired messages after the monotonic `read_state.last_read` position count as unread. Outgoing messages do not. These are Bridge read positions, not Signal read receipts.
- A client advances read position only while the app is foreground, the conversation is visible, and the reader is at latest. Search, tools, drawer, historical jumps and background sessions must not mark hidden content read. Use the greatest loaded incoming timestamp, never the wall clock, so unseen later arrivals remain unread. Failed writes retry without losing local chat content.
- Landing suggestions rank unread conversations first and then recency, restricted to the active server or direct-message scope. Loading is separate from an empty result. The opening Bridge animation respects Reduce Motion and adds no artificial wait or network request.


## Signal read synchronization

Bridge now consumes authenticated linked-device `syncMessage.readMessages` from signal-cli 0.14.10. The event account and self source must match the owner; peer read receipts cannot change our read state. Sender UUID/number plus the exact sent timestamp identify an incoming message and its conversation. Read positions only advance. Out-of-order events are retained as routing metadata for 30 days and reconciled when the matching message is inserted, including imports.

Local reads commit immediately and queue metadata-only receipt deliveries. A completed per-message record prevents repeated receipts on every visit. The worker serializes batches of at most 100 timestamps for one owner/sender, refreshes authorization, drops inaccessible work, excludes expired content and retries transport failures with backoff. Message deletion cascades to delivery state. Incoming self-device reads mark corresponding delivery rows complete, so they do not echo back into Signal. Shutdown drains the worker before closing SQLite.

The upstream sendReceipt implementation checks the account's synchronized ReadReceipts configuration before notifying a peer, but sends the linked-device sync even when peer receipts are disabled. Bridge does not override that configuration. Empty successful results represent this privacy-disabled case and are accepted. No chat message is sent by this path.

This is forward read-state synchronization, not a complete historical read-state export. Old imported conversations cannot be declared read without a matching Signal event or an explicit Bridge read. A manual Signal Mark unread action is not represented by readMessages and is not mirrored.

## Desktop viewport ownership

Browser scroll anchoring is disabled on the chat viewport. One saved visible-message ID and its viewport offset preserve the reading position across history prepends, reaction/poll updates, late media sizing and viewport changes. Explicit latest mode follows the tail. Wheel/touch/scrollbar/keyboard reading stops tail-following; returning to the bottom or pressing Latest re-enables it. Loading older history no longer applies a second scroll-height correction. Search keeps the mounted chat and composer.

References: signal-cli v0.14.10 ManagerImpl.sendReceiptMessage, JsonSyncMessage, JsonSyncReadMessage and JsonRpcNamespace in the upstream repository.


## Private media collection

The private collection is account-scoped and independent of Signal message retention. Users explicitly upload GIF, PNG, JPEG, or WebP media; no chat history is copied automatically and no external GIF provider is queried. Titles and tags are encrypted with the account vault key and searched locally after decryption. The server stores only encrypted metadata plus MIME, size, creation time, and an opaque ID. Original media is encrypted with context `collection:<id>` before entering a private R2 bucket through a credential-protected Worker. The storage credential is server-only.

Every collection API requires a current account session and owner-qualified database lookup. A per-owner queue serializes quota checks and mutations. Upload IDs are stable across retries; an existing ID is immutable and does not create a duplicate. Limits are 250 items / 250 MB per account and 10 MB per item. Only file-signature-validated supported images are accepted. Failed storage writes do not create index rows; failed commits attempt object cleanup. Reads recheck existence after storage access. Deletion removes the object and index entry, leaving already-sent Signal attachments unchanged.

Selecting an item decrypts it on the client and uploads it through the existing authorized conversation attachment path. It adds to a draft and never sends automatically. Collection media is excluded from the native persistent-in-session media cache so a deleted item cannot be silently reattached from that cache. Collection titles/tags remain private to the account, not shared with other server members. The initial collection is empty; uploads seed the index.

## Native identity highlights and composer (November 24)

`/api/me.selfIds` contains only the authenticated account identifier and aliases matched to that identifier in the account's joined Signal group membership. Names are never identity evidence. The native first snapshot refreshes these aliases after loading groups; failure of that optional refresh does not discard successfully loaded conversations. Yellow attention styling uses valid native mention ranges or the quoted author identity, with a loaded outgoing original as a fallback. Outgoing messages are not highlighted.

The native composer uses the original bounded expanding capsule with a separate attachment control and a contextual send button. Reply snippets, inline @ completion, uploads, idempotency and keyboard avoidance retain their existing paths. The November 24 Slack-inspired toolbar/expansion experiment was reverted at the user's request; the flat message layout and yellow highlights remain.

## Explicit first-server onboarding (November 24)

New clients send `explicitServer: true` when creating a session. This records the existing server-migration marker before any chat selection, preventing the legacy automatic “My server.” Older clients omit the flag and retain their previous migration behavior. Existing servers, selected groups, and history are never reset. Server-list loading must succeed before showing first-server setup; an error is not an empty account.

First-server setup saves through the existing owner-authorized server endpoint with a stable creation request ID. Discovery retries and refreshes preserve the entered name and selections. The save response updates the server model directly; no second upstream refresh blocks success. Another device completing setup is observed through the existing server poll. The desktop screen exposes encrypted Bridge pairing directly through “Continue on iPhone.” Native defaults to the laptop linking flow; a direct same-phone Signal handoff is not verified or advertised. Unsaved form choices remain local to the mounted flow; pairing resumes the account’s saved state, not the other device’s unfinished form.

The “Try onboarding” footer opens a separate, local preview. `useFirstServer` receives no API source in this mode: fixtures, simulated connection and completion cannot create a session, select real chats, create a server or send a message. Closing the preview preserves the underlying live screen and draft. Native read receipts pause while this preview is open. The recovery reminder appears after real first-server creation, is stored per account on the device, and remains until explicitly acknowledged. No history transfer is promised by the onboarding UI.

Native message URLs use explicit blue styling and a link accessibility role, including when a rich preview exists. The compact composer remains unchanged.

## Native local chats and lightweight media (November 29)

Native stores up to 100 recent messages in each of 24 conversations, with a 4 MB text/metadata budget and seven-day cache age. The archive and up to 50 unresolved outbox entries are AES-GCM encrypted using a key derived from the history secret, authenticated to the account. No attachment bytes are included. Native crypto performs bulk encryption; installed Expo iOS writes replace the file atomically. Writes serialize across session generations. Unresolved outbox entries are retained until resolved or access is revoked.

A freshly authorized group list supplies conversation cursors. A matching cached cursor can render immediately; changed caches reconcile server deltas before publication. Cold startup still requires session/vault/access validation. Expired messages are filtered locally; authorization failures and removed groups purge their cache/outbox. This is a bounded recent-history cache, not unrestricted offline access or a full archive replica.

Foreground active chat and inbox use bounded long polling (15 seconds, local revision checks every 200 ms), with a finite retry delay on failure. Background/scope changes abort watchers. Authorization remains checked before message reads and again after a held request; session validity is checked at return. Inbox watch returns only an account-scoped revision and triggers the normal authorized snapshot flow. No background APNs or WebSocket claim.

Sending publishes a pending row immediately, persists its immutable request ID/body/attachment IDs before networking, and uses the returned canonical message directly. Unknown delivery survives restart as unconfirmed. Retry is explicit and keeps the same ID; it does not bypass the server's existing ambiguous-delivery guard or automatically resend. Draft text remains in the outbox if the request fails. Attachment IDs retain the existing server upload expiry.

New supported image attachments get a separately encrypted 640-pixel WebP preview (quality 68). Preview authorization/expiry/deletion match the original; the thumbnail cascades through its photo FK. Existing photo responses remain compatible. Native transcript loads the thumbnail; gallery opening/sharing uses the untouched stored file, with original downloads limited to the active page. Existing encrypted photos without small previews retain their prior preview. Unsupported image previews use tap-to-open placeholders. Videos/audio download only when opened; idle video poster extraction no longer downloads whole files.

## Avatar-column gesture ownership correction

The transcript uses its original full width. The existing profile-picture gutter opens the drawer when a rightward swipe starts in blank space. Only a swipe starting inside the measured circular avatar replies from that gutter; message-body swipes also reply. Row gestures block the parent drawer while eligible, and reject blank-gutter touches so the parent can activate. Avatar measurement occurs on the UI thread at touch start, including after scrolling. No extra navigation column is laid out. Production native/web no longer expose Try onboarding; actual first-run setup remains.
## Self-mention identity

Mention labels resolve the linked account number and authenticated group-derived UUID aliases as `You` before contact-name fallback. Identity matching remains account scoped and never uses display-name equality. When the alias set is first learned or changes, existing messages mentioning those aliases enter the normal bounded delta stream, so persisted clients replace stale fallback labels. Identical membership polls do not generate repeated deltas. This also repairs cached labels after a backend restart; bodies and UTF-16 ranges remain unchanged.
