# Reaction alignment and feedback — 2026-11-16

Incoming message badges sit on the right edge; outgoing badges sit on the left. Desktop follows the same alignment rule.

Native picker opening uses a restrained 260ms spring, dismissal retains the modal for a 140ms exit, and the people panel animates width/height over 220ms. The backdrop fades independently; glass ancestors animate transforms only. Reduce Motion is passed to every transition. Badges stay hidden until exit completes.

Haptics: light impact on badge opening, selection feedback immediately on a reaction tap and people/tools toggles, error notification on transport failure. No extra network-delayed selection tick. A refresh failure after a confirmed reaction does not produce an error haptic or imply the mutation failed.

Checks: native typecheck, nine viewport/position scenarios, explicit incoming/outgoing geometric alignment, reduced-motion opening/closing, people expansion, removal and idempotent failure retry. Native tactile feel is not physically verified on this Windows host; user authorized best-effort release.

Published iOS OTA group 837ff660-643a-4349-a28e-9d54f71926d4, runtime 0.1.2. Native export passed. Desktop alignment regression passes; Chromium reports flow-start/flow-end as computed equivalents for flex-start/flex-end.
