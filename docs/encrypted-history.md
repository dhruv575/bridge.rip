# Encrypted history: design, evidence, and rollout

This protects retained **message content** from a copy of the application database. It does not make the hosted Signal bridge end-to-end encrypted: the bridge holds Signal protocol credentials and sees plaintext during receive/send processing. A compromised running bridge can capture future messages. A compromised web origin can serve JavaScript that extracts a browser's history key.

## Implementation and research

Research checked 2026-11-15 against the actual pinned Signal CLI version and installed Expo SDK.

| Reference | Applied decision |
| --- | --- |
| [TweetNaCl.js documentation and audit links](https://github.com/dchest/tweetnacl-js) and [Cure53 audit](https://tweetnacl.js.org/audits/cure53.pdf) | Pin TweetNaCl.js 1.0.3. Use its public-key `box` and symmetric `secretbox`; no home-grown cipher, KDF, or ratchet. The library audit is **not** an audit of Coslack's integration. The upstream README also records limitations and fixes after the audit. |
| [NaCl-compatible public-key authenticated encryption](https://doc.libsodium.org/public-key_cryptography/authenticated_encryption) and [sealed boxes](https://doc.libsodium.org/public-key_cryptography/sealed_boxes) | The server only needs the recipient public key. Use a fresh ephemeral sender keypair and 24-byte random nonce for every envelope. Our versioned framing uses `crypto_box` semantics, **not** the libsodium sealed-box wire format. |
| [Matrix key backups and encrypted attachments](https://spec.matrix.org/v1.18/client-server-api/#server-side-key-backups) | Treat key transfer/recovery separately from authentication. Encrypt the account private key before uploading a pairing bundle; transfer its independent random wrapping key outside the server request. This is conceptual reuse, not Matrix protocol compatibility. |
| [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) | Keep a small private key in device-only Keychain storage; do not assume app data or biometrics can provide recovery. Expo Crypto supplies the native CSPRNG. |
| [Web Crypto](https://www.w3.org/TR/WebCryptoAPI/) | Wrap browser key material with a non-extractable AES-GCM CryptoKey stored through IndexedDB structured cloning. This limits accidental plain key export, not malicious same-origin JavaScript. |
| [SQLite secure_delete](https://sqlite.org/pragma.html#pragma_secure_delete) and [FTS5 secure-delete](https://sqlite.org/fts5.html#the_secure_delete_configuration_option) | Enable both; encrypted accounts have no server content index. Rebuild the remaining legacy-only index, checkpoint/truncate WAL, and VACUUM after conversion. No claim that this erases infrastructure snapshots, SSD remanence, or old exports. |
| [signal-cli 0.14.10 options](https://github.com/AsamK/signal-cli/blob/v0.14.10/man/signal-cli.1.adoc) and [MessageSendLogStore](https://github.com/AsamK/signal-cli/blob/v0.14.10/lib/src/main/java/org/asamk/signal/manager/storage/sendLog/MessageSendLogStore.java) | Disable the plaintext 24-hour resend log. Before starting a worker, remove existing resend-log rows from its stopped account DB and compact/checkpoint it. This sacrifices that resend-recovery facility. |
| [signal-cli AttachmentStore](https://github.com/AsamK/signal-cli/blob/v0.14.10/lib/src/main/java/org/asamk/signal/manager/storage/AttachmentStore.java) | Incoming downloads create temporary and final plaintext files. Point the attachment directory at verified Linux tmpfs, place JVM temporary files there, and retain immediate cleanup plus orphan sweeping. |
| [MiniSearch](https://github.com/lucaong/minisearch) | Use an existing in-memory client full-text search implementation. Fetch an authorized encrypted snapshot; decrypt/index only on the client. Check revision and access before reuse. |
| [Linux tmpfs documentation](https://www.kernel.org/doc/html/latest/filesystems/tmpfs.html) | Verify the filesystem type and fail closed on disk-backed storage. Disable/encrypt host swap: tmpfs alone does not guarantee pages never reach swap. |

## Keys and envelopes

Each independently linked account has a random 32-byte Curve25519 private key generated on a client. Only its public key is registered with the server. The server cannot replace a registered public key through the normal API. All paired devices share the account's private key in this version.

`cv1:` encodes JSON `[context, ephemeralPublicKey, nonce, ciphertext]`, with binary fields in base64. NaCl box uses Curve25519, XSalsa20, and Poly1305. The encrypted payload repeats the context and contains the value. Decryption authenticates before parsing; message-body and attachment readers additionally check the expected record context. The sender ephemeral private key is zeroed after use where JavaScript permits. JavaScript garbage collection prevents a guarantee that every transient plaintext allocation is erased immediately.

There is no ratchet or forward secrecy for stored history: compromising the account history key exposes ciphertext encrypted to it. Session revocation blocks new downloads but cannot erase a previously copied key or history. Per-device cryptographic rotation/re-encryption is not implemented.

The recovery key is the base64 private key, available in web/native Settings. Keep it in a password manager. Losing all copies makes history unrecoverable. The server does not escrow it.

## Pairing

The desktop generates a random 256-bit transfer key and secretbox-encrypts the account private key. Only that encrypted bundle goes to `/api/pairing`. The displayed pairing string combines the five-minute single-use lookup code with the transfer key. The phone sends **only the lookup portion** to `/api/pairing/redeem`, decrypts the returned bundle locally, verifies the recovered public key, saves it to SecureStore, then saves its independently issued session token. The full code must never be placed in a URL query, log, analytics event, or server request. Generation, cancellation, redemption and source logout retain the prior one-time-session controls.

This longer pairing string replaces the old 12-character-only flow. Copy/paste is supported. No server-visible password or short code is used as an encryption key.

## Data coverage and deliberate clear metadata

Encrypted before application SQLite writes: message bodies, original attachment bytes, normalized photos, filenames, received preview URLs/titles/descriptions, reaction emoji, saved private notes. History import follows the same ingestion path. Photo/file endpoints return ciphertext; clients produce local object URLs or native data URIs. Native explicit sharing uses a temporary local file and removes it afterward.

Clear operational metadata remains: Signal account credentials, identity/contact/group records and pictures, channel selections and memberships, sender/channel IDs and names, timestamps, expiry, message/file IDs, MIME types, sizes/dimensions, quote references, mention recipients/ranges, formatting ranges, reaction actors/times, and follow-up state/due dates. This is content encryption, not metadata confidentiality. Signal's own encrypted incoming envelope cache and protocol credentials remain in its configuration directory.

Pending outgoing uploads are encrypted with a process-only key because Signal still needs their plaintext when sending. They are invalidated on restart and expire after one hour. Send deduplication uses a process-keyed fingerprint rather than a guessable persisted hash of message text. A retry with an old request ID after restart fails closed; it is not blindly resent.

Luna, its API, environment options, UI, schema, and cached results are removed. Server-side MCP content access and token creation are unavailable for encrypted accounts. Search terms stay on the client. Link cards use received preview metadata or the URL; server-side automatic enrichment cannot inspect encrypted history.

## Migration and deployment

1. Ship backend/web and the updated native bundle together. Old clients cannot decrypt this format.
2. On an authenticated client's `/me` flow, save its private key **before** public-key registration. Registration converts that account's existing history transactionally. Other devices must restore the recovery key or pair with a device that has it. Unconverted accounts cannot start Signal workers or write new history in normal operation; do not turn on the test-only plaintext option.
3. The code does not delete or rewrite external backups. Inventory and separately retire old plaintext snapshots/exports under the operator's retention policy before making a stronger historical-erasure claim. Existing inactive accounts retain their old data until a client performs their key setup/conversion.
4. Real Signal workers now require Linux and verified tmpfs. Docker uses `/dev/shm/coslack` by default; `SIGNAL_VOLATILE_DIR` can select a larger tmpfs. Provision enough memory for concurrent attachments and Java buffers. Disable host swap or use encrypted swap, and exclude RAM paths from backups. The entrypoint disables core dumps and places SQLite/JVM temp data in tmpfs; Java heap dumps are disabled. Windows is still usable for fake-transport tests and client development, not the private real-Signal backend.
5. Keep existing Signal account DBs stopped during the pre-start cleanup. One service replica owns the persistent volume, as before. Do not run another signal-cli process against those same directories.
6. Save a recovery key, restart the server, pair a phone, and validate real receive/send/photos/history before rollout. Automated fake-transport and bundle tests do not validate Signal delivery or physical iOS behavior.

Production data has not been migrated by local development. No deployment or independent cryptographic audit is implied by these changes.

### Native library packaging

Search and library share one in-flight history download and a memory-only search index. The web client decrypts in small batches to keep navigation responsive. Preview cards preserve images supplied by Signal. Missing previews use an authenticated POST with the client-decrypted URL: this URL is temporarily visible to the bridge and fetched public website, but is not placed in access-log query strings. The existing SSRF-protected fetcher validates destinations and redirects, holds a bounded memory-only preview cache, rechecks message access after fetching, and returns metadata and image bytes encrypted to the account key with `Cache-Control: no-store`. No plaintext preview is added to the database. Search terms remain local.

The production image extracts Signal's native library and SQLite JNI library to `/opt/signal-native` at build time. Libsignal's embedded resource is removed so its `System.loadLibrary` fallback loads the same binary from `java.library.path`; SQLite uses `org.sqlite.lib.path`. These files are executable application code, not user content. Message temporary files and attachments remain on tmpfs. This avoids extracting the roughly 200 MB Signal library into Docker's default 64 MB, non-executable `/dev/shm`. The image build runs `listAccounts` to exercise JNI initialization, and `scripts/check-signal-runtime.ts` verifies the real JSON-RPC worker with an empty temporary account directory. A `--version` check alone cannot catch this failure.
