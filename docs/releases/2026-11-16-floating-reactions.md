# Floating iOS reactions and channel names — 2026-11-16

Reactions now use overlapping round badges above each bubble. Tapping opens a dimmed, glass-backed overlay with a horizontal emoji strip and a separate compact people summary. The summary expands to a horizontal row of circular initials with names. Current API supplies names only, so no profile photos are fabricated. Own reaction is blue; choosing it removes it. Long pressing an emoji inspects its people. Secondary message actions are behind the strip's more button. Retry request IDs and in-flight serialization remain unchanged.

Decorative hashes are removed from web/iOS conversation headers, channel lists and server pickers; neutral chat icons remain. User-supplied channel names are preserved verbatim.

Validation: mobile typecheck, web build, native components rendered on web with sample data. Verified people expansion, dismissal and reopening. Glass fallback screenshots are not physical iPhone verification. Native glass, gesture feel and VoiceOver still need device review.

Released web deployment dpl_2oij3DfJGHuTZeKjhEz3Ku2ZqDWg (bridge.rip) and iOS OTA group 8847ec60-efd0-445d-b8e3-acdc7e3cdc99, runtime 0.1.2. Five browser regression tests pass. Published source map verified to include visible reaction error handling.

## Reaction regression correction — not released

The 11:30 iPhone screenshot exposed failures that web rendering did not detect: system emoji were clipped by Body's fixed 24px line height; menu placement reserved 310px for closed actions; the selected message was dimmed with unrelated content. Prior screenshots were insufficient evidence for native correctness.

Local corrections: dedicated system-font ReactionEmoji with explicit line height and box dimensions; measured actual bubble bounds rather than badge-only anchors; geometry places a 60px strip immediately adjacent to the bubble; four backdrop regions leave the selected message undimmed; closed actions reserve no height; menu waits for a valid measurement and remeasures when keyboard hides. Compact summary reduced to 96px; name labels show first names with explicit text metrics.

Validation: native typecheck and two geometry regression tests pass; iOS export checked separately. No production OTA for these corrections. Native verification is blocked by Windows host without an accessible iOS simulator/device; requested Mac/device host information. Do not treat web screenshots or compilation as native rendering verification.

## Best-effort verification and authorized release

User explicitly authorized best-effort checks and deployment without a Mac/device on 2026-11-16. Checked the actual native message/overlay components through React Native Web at 320x568, 393x852 and 430x932, with selected messages at top/middle/bottom (nine cases). Verified explicit 40px line box for 28px system emoji, no vertical glyph clipping, strip/message separation, expanded-people/strip separation, dismiss/reopen, selected-reaction removal, visible failure and repeated retry retaining the same requestId. Full chat compact/expanded screenshots inspected against reference. Rounded SVG backdrop mask avoids the rectangular undimmed border. Existing badges hide during the picker to avoid duplicate/cropped badges beneath the strip.

Native typecheck and geometry tests pass. Final EAS export supplies native bundle validation; physical iOS rendering remains unverified. No claim of pixel parity with Apple emoji artwork or real profile photos (reaction payload still has names only).

Repeat UI check: export mobile/preview entry to mobile/preview-dist, then run node mobile/tests/reaction-review.mjs. The test owns its HTTP server and closes it; screenshots go to .tools/reaction-review.

Published production iOS OTA group 8f69816c-c1c8-428c-970a-37817e02cd76, update 01a1e5e8-a4af-78f5-956e-6f4a95ebc674, runtime 0.1.2. Exported native source map verified to include explicit emoji metrics, measured bubble anchor and rounded focus mask. User authorized best-effort release without physical device access.
