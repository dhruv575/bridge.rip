# Avatar column gesture correction

Restored the original transcript width and alignment by removing the extra 32-point layout lane. The existing 56-point avatar gutter (including the row border) is the drawer opening region. Within it, only touches beginning on the measured circular profile picture may reply; surrounding space, grouped-message gaps and quote gutters yield to the drawer. Body swipes still reply. Drawer waits for row gestures to reject or finish, using the same gesture API family as the installed drawer. Start eligibility is retained through the touch stream; vertical drags and cancellations cannot send replies. Long hold in blank gutter space does not open message actions.

Removed the production “Try onboarding” entry and its unused modal/state from native and web. Real first-run onboarding and development preview fixtures remain available.

Validation: root build and 74 root tests passed (one Linux-only skip); native typecheck, 20 tests and production iOS export passed. Actual component browser gesture fixture at 320/393/430 passed original alignment, avatar/body replies, surrounding-column navigation, vertical rejection, blank-column hold rejection, composer, attachment and reaction flows. The fixture uses real gesture detectors with drawer-style parent arbitration; it is not physical iPhone validation. Narrow-screen screenshot inspected.

Web first-run setup, discovery/save recovery, handoff, returning-account bypass, absence of Try onboarding and isolated development previews passed in the actual web browser flow.

No native dependency/runtime or backend change. Prior OTA group: `6e2a8318-9934-4a4f-9049-9da004aaf9e4`, runtime `0.1.2`.

## Publication

Source `fe17b1ce6261112f01883b37159b5c277400d71c` pushed to main before publication.

- Vercel `dpl_ET4u2hWfnbaenDPG6EpsM2a21Z1r` independently verified Ready, production alias bridge.rip. Live production browser flow with mocked API data passed setup/retry/handoff/returning-account checks and absence of the removed shortcut. Real same-origin API health returned HTTP 200.
- One production iOS OTA group `69b66414-f5b1-4029-8a8d-0e224fc95cec`, update `01a22aae-32aa-7cd6-b6ae-9f6d3faafd67`, runtime `0.1.2`, published 2026-11-30T04:19:49.034Z (November 29 Pacific).
- Independent EAS channel readback: active, exact source/update/group, clean working tree. Device endpoint HTTP 200 exact update/runtime at 04:20:22.995Z. No installed-phone claim.
- Local receipts: .tools/avatar-gestures-{ota-result,ota-channel,ota-endpoint}.json and Vercel command output. No backend deployment.
