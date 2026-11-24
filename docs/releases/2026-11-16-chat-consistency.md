# Bridge chat consistency release — November 16, 2026

## Published

- Web: https://bridge.rip — Vercel `dpl_BvR1HHr1gpZrhyQmq99kEHnbj27b`, production ready.
- Backend: Railway `1b6bfbe9-3764-443e-adf1-7a4cd538d7a8`, successful.
- iOS: production OTA group `af422faa-2f7d-4642-922a-f1b62237e172`, runtime `0.1.2`; update `01a1e484-c1c9-785f-a93b-f2136550fb2a`.

## Changes

Inline conversation search, icon menus, compact Signal-style bubbles, consistent server/channel navigation, bounded latest-message synchronization, camera-roll versus document selection, and startup/reconnection continuity. Server DMs follow live channel membership and canonical recipient aliases. Server edits queue scoped, deduplicated Desktop history jobs with visible progress and retry states.

Encrypted search now reconciles additions, edits and deletions through an authorized change cursor. An import no longer invalidates and restarts every complete history download. Search and Library retain decrypted data only in memory. See [system architecture and invariants](../SYSTEM_AND_INVARIANTS.md).

## Verification

- Root suite: 48 passed, one Linux-only check skipped on Windows.
- Native suite: six passed; native typecheck and iOS export passed.
- Browser regression suite: six passed, including linking, server edits, account reset, encrypted search/preview rendering, message actions, and pairing.
- Production: authenticated inline search returned results; another query reused history without a full download. Conversation retained 200 visible message records, with no horizontal overflow.
- Production Signal worker initialized using RAM-only temporary storage.
- Both existing server history jobs completed: 6,814 and 12,536 messages processed, with normal identity deduplication. The smaller job recovered automatically after the backend rollout interrupted its first pass.
- Temporary maintenance SSH access was revoked and its local keys removed. The history source uses its separately scoped credential and an owner-only configuration outside the repository.

## Limits

No physical iPhone interaction test was performed in this Windows session. First search downloads and decrypts authorized history locally and can take substantially longer than later searches. Automatic history requires the configured Signal Desktop source to be online; it cannot restore messages absent from that installation or historical attachment bytes. No Signal messages were sent as part of the production smoke checks.
