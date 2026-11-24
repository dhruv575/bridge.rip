# Server navigation and iOS cleanup — 2026-11-16

## Model
- The existing workspace migrates once into **My server**, retaining its channels and encrypted history. Existing named servers remain intact.
- Servers are account-owned channel collections. A channel can belong to multiple servers. Signal membership is authoritative.
- The server editor queries all joined, unblocked, active Signal groups, independently of the old selected-chat list. Adding a channel subscribes it for encrypted history ingestion.
- Removing a server or a channel association does not delete Signal groups or stored history. Leaving a Signal group still revokes access.
- Older clients cannot unsubscribe a channel still referenced by another server.
- The desktop and mobile web rail selects servers. The React Native source has the same rail and unrestricted channel selection; no native binary release is claimed.

## References and cleanup
Reviewed the IOS thread identified through Agent Comms (01a1d72d-9c9a-7083-9ae8-d4269441f763), its user attachments from November 14–15 (76 images and sampled video frames), and the iOS implementation audit and shared MessageComposer source in cosign-ios-feed. Private reference images remain only in ignored local test artifacts.

Applied the relevant patterns: persistent server identity, full-width selectable rows, searchable channel sheets with a fixed action area, mobile bottom-sheet geometry, retained content during dismissal, dim/blur backdrops, a compact contextual composer menu, softer reaction surfaces, aligned search controls, useful loading/empty/error states, and plain-language settings. CSS glass is a web approximation, not native Liquid Glass.

## Verification
- Root and native TypeScript checks.
- Backend regressions cover one-time migration, any joined channel, ownership, shared channel references, compatibility with older clients, revocation, and delete-without-recreation.
- Browser coverage includes the rail, adding a previously unselected channel, persistence, empty servers, mobile editor, deletion, retained messages, and keyboard dismissal of the composer menu.
- Search/library regression covers decrypted previews, bounded thumbnail fetches, long names, and narrow layouts.
- Physical iPhone gestures, keyboard geometry, and native rendering still require device verification.
