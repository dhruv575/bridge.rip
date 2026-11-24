# Unread, scoped search, and the conversation landing

Deployed web and backend, plus iOS production OTA for runtime 0.1.2.

- Web conversations use compact Signal-style bubbles, restrained headers, bounded link cards and a slim composer.
- Channel/DM names are bold when unread, with small markers and server rail indicators. Shared read positions advance only for visible latest incoming content.
- Chat search is bounded to its conversation; server search to its channels and eligible DMs. Empty scopes stay empty. Closing restores the original view/drawer. Search snapshots remain encrypted and query text stays local.
- Startup presents an animated Bridge mark with reduced-motion support and no artificial delay. A scoped unread/recent conversation landing replaces the Choose a conversation dead end.
- Fixed initial web scroll intent after media/layout changes; jumping to latest clears historical focus.

Validation: 55 backend/shared tests passed, one Linux-only test skipped on Windows; six native tests passed; web typecheck/build, native typecheck/iOS export passed; inbox and scoped-search browser flows passed. Production health and authenticated UI checked. No physical iPhone animation verification.

Railway: cd9bc409-0936-410b-a60c-ac4dcd23d6ad (SUCCESS)
Vercel: dpl_2geNEKFF9Bw1YHRDsBCGKnR2hv5g (READY), https://bridge.rip
EAS update group: 9a2d8e28-6ee8-431d-92ab-68abdad1f9c8
EAS iOS update: 01a1e5a3-b0c5-7cd0-8899-c8c57a88a8cb

The animated opening state is delivered in the app bundle; the OS launch-screen configuration is unchanged by this OTA.


Desktop reaction follow-up: compact emoji/count pills overlap the lower bubble edge; own reactions have a distinct selected fill and outline. Large counts retain numeric alignment, rows wrap and reserve space before the following message. The picker has a quiet dark surface. Three browser action/reaction checks pass, including keyboard dismissal, touch, positioning, and no collision with following bubbles.

Signal read synchronization research: signal-cli 0.14.10 supports incoming syncMessage.readMessages and sending read receipts with linked-device sync. Bridge currently ignores incoming read-sync messages. No outbound Signal receipt behavior was enabled in this release. A subsequent implementation must distinguish linked-device read state from peer receipts and respect receipt privacy settings; historic imported read state needs reconciliation.
`nDesktop reaction web deployment: dpl_BCYpqio93hYkmkMn7eMXBjgZ3jPv (READY). Narrow desktop wrapping also passed.
