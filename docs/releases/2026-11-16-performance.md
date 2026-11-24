# Bridge performance pass

## Root causes removed

- Search blocked on downloading/decrypting the entire archive. It now starts with 100 recent messages, scopes conversation requests, and extends in batches of up to 500. Partial results are labelled explicitly.
- Every reopening repeated expensive public-key decryption. Search snapshots now persist only as owner/scope-bound AES-256-GCM ciphertext and reconcile current authorization/deletions before reuse. Foreground idle work prepares the index; backgrounding pauses it.
- Native expiry ticks allocated a new message list every second even when no message expired. Quiet ticks and empty deltas now preserve identity.
- The native directory refreshed every three seconds, repeatedly decrypting unchanged previews. Linked directory refreshes now run every 15 seconds, with bounded session-scoped decryption reuse. Active chat deltas still refresh every three seconds.
- Native bubbles and web rich content/media now avoid rerendering unchanged messages during typing. Stable callback dispatchers still read current state.
- Every authorized read rewrote identical SQLite membership tables. Live Signal checks remain mandatory, but unchanged snapshots skip the writes.
- Web startup briefly selected an unrelated directory row before the selected server's channel. Only the server selection now owns the initial channel.
- Opening mentions/people refreshes names once, so asynchronous contact enrichment cannot leave initial placeholder names stuck in the picker.

## Measurements

Production web, real account data:

- First encrypted search page: 100 messages in 244 ms.
- First conversation-search results: 994 ms, before archive completion.
- First global-search results: 995 ms, before archive completion.
- Repeat query: 946 ms.
- Reopened conversation search: 1,019 ms, complete cached results and zero history-page downloads.

These include browser automation overhead and are desktop-browser measurements, not physical iPhone measurements. Older uncached history continues indexing progressively; first results are not a claim that the entire archive was searched in one second.

`npx tsx scripts/benchmark-chat.ts` on Node/V8: ten repeated decryptions of 200 synthetic messages took 923.15 ms before reuse and 2.24 ms with reuse (about 412x for that isolated operation). Cold decryption was 92.27 ms. This is not an overall app speedup claim.

## Validation and deployment

Shared/backend tests, native tests, browser linking/server/action/search/cache flows, root/native typechecks and iOS export passed. Tests verify cache ciphertext, warm reload without downloads, partial results, pause behavior, context/key isolation, membership denial and deletion reconciliation.

Backend: Railway `f392e2c2-470e-4de1-a338-61f96d92249e`.

Web: https://bridge.rip — Vercel production `dpl_8nGbj33VqbPSLsw8Sx7k5LUeQNQr`.

iOS production OTA: `164ef6df-4e93-4e71-a501-e3f2f7c9924f`, runtime `0.1.2`, update `01a1e58b-7e02-75cd-b5a1-234c9da8e182`. No new native dependency or binary is required.

See [system invariants](../SYSTEM_AND_INVARIANTS.md) for encryption and access boundaries. Search terms remain client-side; no plaintext search index is persisted.
