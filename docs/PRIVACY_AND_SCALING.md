# Privacy and scaling

## What the server can see

Bridge joins Signal as a linked device. The process needs the linked device's Signal keys and receives plaintext while handling messages. Encrypting retained history for client-held keys protects the stored history; it does not protect messages from an administrator who can change the running server. Selecting groups is a Bridge policy. Signal does not issue this endpoint a groups-only credential.

This distinction also applies to an attacker who compromises the server. HTTPS, encrypted disks, isolated workers and short retention reduce exposure but cannot turn this architecture into an end-to-end encrypted relay between Signal and Bridge's clients.

### Practical choices

| Deployment | Who must be trusted with live Signal traffic? | Status |
| --- | --- | --- |
| Hosted Bridge | Host administrators and their infrastructure | Current |
| Bridge on your own machine/server | You and that machine's administrators | Supported; see self-hosting guide |
| User-owned Signal connector, encrypted cloud relay | The connector machine; relay still observes delivery metadata | Future design, not implemented |
| Signal directly in each client | Each client device; requires maintaining a Signal-compatible endpoint on every platform | Major independent client project, not a small backend change |

The most useful improvement today is easier self-hosting. The larger architectural improvement is a connector that holds Signal keys on a user's computer or personal server, encrypts content for their paired clients before relaying it, and decrypts outgoing requests locally. That needs authenticated key exchange, key rotation/revocation, an encrypted offline queue, attachment transfer, reconnect recovery and an always-available connector. It cannot be delivered by merely moving the current database or adding another encryption layer on the hosted server.

## Notification privacy

Message previews are enabled by default. A preview includes a sender name and a bounded message excerpt sent through Expo and Apple/Google push delivery. Users can turn previews off in native Settings, which sends generic wording instead. Operational routing identifiers still travel with the notification.

Push jobs persist message/device references and delivery state, never preview plaintext. Up to 500 recent previews are retained in memory for at most an hour. A restarted worker can deliver a generic notification from its durable queue. Expired messages, revoked sessions, removed conversations and messages already read are checked before a new send. An already delivered lock-screen preview cannot be reliably recalled after deletion; device notification privacy settings still matter.

Notifications are best effort. Provider receipts acknowledge a handoff, not that a person saw a notification. Retry payloads use the same message collapse identifier to reduce duplicates. Replies require unlocking/opening Bridge, validate the current account and conversation, persist in the normal outbox, and use stable server idempotency keys. An uncertain send is never silently retried with a new ID.

## Scaling the current deployment

Keep the current SQLite deployment at one replica. Its persistent volume, in-memory long polls and Signal processes assume one owner. Increasing replica count can duplicate account workers and split state. `MAX_SIGNAL_WORKERS` bounds local process capacity; it is not a distributed scheduler.

First measure memory per linked account, process startup time, receive lag, oldest pending push, API latency, SQLite write contention and queue depth. Increase capacity only against those measurements. Bound queues and reject excess onboarding clearly rather than silently evicting active accounts. Keep metadata enrichment off message-critical paths.

A staged hosted architecture:

1. Separate stateless API gateways from account workers; retain exactly one active Signal owner per account.
2. Add a durable ownership directory with leases **and fencing tokens**. Route sends to the current owner. Never start a replacement until the old owner has relinquished access or been fenced off.
3. Migrate shared metadata, sessions, idempotency receipts and job queues to Postgres with explicit transactions. Move encrypted media to private object storage. Keep Signal key/config directories private to their owner.
4. Publish committed message revisions to gateways; clients reconcile against durable cursors after reconnect. A pub/sub message alone is not the source of truth.
5. Drain workers before deploy, reconcile unfinished sends before retrying, and test lease loss, process death, queue replay and restore. Rebalance accounts in batches; don't run two workers against the same Signal config.

SQLite can remain useful inside an isolated account shard. Postgres alone does not solve per-account JVM cost or ownership. A multi-account signal-cli process may reduce memory but increases failure and isolation scope; benchmark and review it before adopting it. None of these distributed changes has been applied to production as part of this documentation.
