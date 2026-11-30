# Local chats, pending sends and lightweight media

User authorized the chat responsiveness fix and thumbnail/original attachment behavior. Scope is the native chat client plus backward-compatible backend support.

- Encrypted native archive: up to 24 conversations, 100 recent messages each, 4 MB text/metadata budget, seven-day cache age. No media bytes. Matching authorized cursors render cached content; changed cursors reconcile before reuse. Cold startup still validates session/vault/access.
- Foreground active-chat and inbox long polling returns on changes, with 15-second heartbeat and cancellation on background/scope changes. Local revision detection is every 200 ms; Signal membership checks remain enforced. This is not background push.
- Pending rows appear immediately. Immutable send IDs and contents persist before networking. Confirmation returns the canonical message directly, without a second history read. Explicit retries first consult durable send receipts, surviving backend restarts without re-sending. Ambiguous sends remain unconfirmed; no automatic replay. Up to 50 unresolved sends, with existing upload expiry.
- Separately encrypted 640-pixel WebP thumbnails for new supported images, untouched original files fetched on open/share. Existing photo endpoint remains compatible; old encrypted previews are not retroactively recompressed. Video/audio files only load when opened; idle video poster extraction no longer downloads entire videos.
- Scope/expiry/deletion handling includes persistent cache revocation, account generation guards, and removal of quoted source text when that source is deleted.

## Validation

Root build passed. Root tests: 74 passed, one Linux-only skip. Native typecheck and 19 tests passed. Production iOS export passed; EAS re-exports the final committed source before publication. Actual native-component browser checks passed delivery/retry/media and chat gestures/composer at 320/393/430 widths; narrow screenshots inspected. Tests cover bounded cache restoration, serialized writes, failed persistence, account isolation, deletion/expiry, long-poll wake/access/session checks, encrypted thumbnail context/original bytes/cascade, and send receipt recovery across backend restart.

No physical iPhone timing, native filesystem runtime, gesture or real Signal round-trip claim. No measured device speedup. Native dependencies/runtime remain unchanged. No automatic resend or background push was added. Browser fixtures use synthetic data.

Rollback OTA target: `fda5a30f-892d-4324-b572-059f579a4ee3`, runtime `0.1.2`. Backend additions are compatible with older clients and retain the previous photo endpoint.

## Publication

Source `ce44b49b91f017edd13db6f392356962fa4e9a3c` was committed and pushed to main before deployment.

- Railway deployment `1dee2ae3-ad96-476e-975a-dac114c1c486` independently reported SUCCESS at 2026-11-30T03:54:08Z in us-west2, using the existing volume/service. Health returned HTTP 200; new update/status endpoints returned the expected unauthenticated 401. No private conversation was read or real message sent for production verification.
- Exactly one production iOS OTA: group `6e2a8318-9934-4a4f-9049-9da004aaf9e4`, update `01a22a98-3eb1-71fa-b55e-81166f82bed2`, runtime `0.1.2`, published 2026-11-30T03:55:50.321Z.
- EAS production channel independently read back active, exact source/group/update and clean working tree. Device update endpoint returned HTTP 200 with the exact update/runtime at 03:56:22.664Z. This proves availability, not installation on a specific phone.
- EAS exported the final committed application successfully. No new binary/native modules. No manual Vercel deployment.
- Local receipts: .tools/local-chats-railway-{status,deploy}.json and .tools/local-chats-ota-{result,channel,endpoint}.json.

Prior Railway deployment: `1062bffa-73a1-4215-8d20-98bc7a43c155`. Roll back the OTA first if rolling back backend support; older backend lacks receipt and update endpoints.
