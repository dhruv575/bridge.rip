# Inline composer mentions — 2026-11-16

Native @ completion now opens an anchored glass list inspired by Agent Comms SlashSuggestions. Keyboard stays open on selection; only the cursor fragment is replaced and existing UTF-16 mention ranges are adjusted. Removed the attachment-menu mention tool. Member requests have a deadline, retry, empty state and cancellation guard. Switching conversations remounts the composer.

Web completion supports Enter/Tab, Escape even for empty results, cursor selection tracking, and composition-safe keyboard handling. Enter on no matches cannot send accidentally. Dark popup colors override shared button variants; transition respects reduced motion.

Desktop empty composer grid-row gaps removed; single-line height tested at <=44px. Multiline growth remains bounded.

Validation: mobile typecheck and iOS export passed, shared boundary/range test passed, all five message-actions browser tests passed including mentions, reactions and scroll anchoring. Screenshot inspected using sample data. Physical iPhone keyboard behavior remains unverified.

Released: Vercel dpl_8p75MREybk4MHQ1Ydkm2chVmY767 aliased bridge.rip; iOS OTA group c5c19777-9110-4af4-b777-920821fff409 runtime 0.1.2. Live browser confirmed 42px composer and dark inline mention surface. No messages sent during verification.
