# Bridge iOS chat pass - November 16, 2026

## Changes

- Atomic linked-session bootstrap waits for conversations; first-load failures remain retryable rather than becoming empty onboarding. Polls cannot overlap, foreground resumes fetches, and requests bound both headers and bodies.
- Search no longer restarts every five seconds. Pagination waits for actual results. Explore has Search, Library, and More rather than six competing tabs.
- Persistent sliding server drawer with a dedicated DM entry, distinct channel presentation, compact search access, and haptic selection.
- Virtualized messages, bounded warm conversation cache, retained messages on refresh failure, loading skeletons, explicit retry, and a latest-messages control.
- UI-thread swipe-to-reply and hold-to-react. Drawer edge is excluded from the reply gesture. Actions remain accessible through an explicit button.
- Bounded multiline keyboard-aware composer with native glass where supported, opaque accessibility fallback, attachment sheet, inline reply preview, and send feedback. Failed sends preserve content and request IDs.
- Dark mention/action sheets, photo grids with paged/pinch-zoom viewing, native video/audio playback, richer link/library previews, media loading/retry, bounded account-scoped decrypted memory cache, and cleanup of decrypted playback temporary files.
- QR account pairing included from the preceding work.
- Reusable skill: `C:/Users/dhruv/.codex/skills/bridge-ios-chat/SKILL.md`.

## Validation

- Mobile TypeScript check passed.
- iOS Hermes production bundle export passed; native APIs checked against installed SDK 58 declarations.
- Nine regression tests passed covering bootstrap ordering, failed group load, full-response deadlines, JSON errors, history isolation/reuse, and QR parsing.
- Two browser integration tests passed for pairing and encrypted search/library previews.
- Web production build passed.
- Native config introspection confirms version/runtime 0.1.2, OTA enabled, QR camera usage text, and no microphone/background audio permission.
- Skill validator passed.

## Physical device checks still required

Windows cannot execute iOS UIKit or establish physical gesture quality. On the new TestFlight binary test first join and return, drawer swipe versus reply swipe, vertical scrolling and long hold, keyboard movement and multiline composition, reaction/save/send errors, media paging/zoom/playback/background dismissal, denied camera permission, and Reduce Motion/Transparency. Browser tests do not establish native visual correctness.

## Release

New camera, gesture, keyboard, glass, audio/video and clipboard native modules require the 0.1.2 binary. Do not send this bundle to runtime 0.1.1. Record EAS build and Apple processing/internal tester status after completion.

### Build blocker

EAS accepted the source archive and incremented the remote build number from 11 to 12, then rejected build creation because the dg16z account exhausted its free iOS quota until December 1. No build ID or new binary was created; nothing was submitted to Apple and no OTA was published for these changes. A consult_user question asks for authorization for Expo Starter ($19/month plus additional usage, $45 build credit included), an available Mac build host, or waiting for quota renewal. Recheck the next actual build number when retrying.

### Quota resolved

Dhruv approved the paid upgrade. Expo checkout completed and the account billing page confirms Starter at $19/month plus usage, $45 build credit, with the next base bill estimated for December 16, 2026. Production build 13 (0.1.2) was accepted in the high-priority queue: `21589de1-9b9d-45e0-9628-d78496ee462f`. Automatic Apple submission: `ead4a7ea-36e2-4bfc-a87a-0c8c5bd5a32b`. Existing public beta build 9 remains WAITING_FOR_BETA_REVIEW; do not present its link as publicly ready yet.

### Release verified

Build 13 (0.1.2) finished successfully. Apple build `0a6d9695-50ab-49d6-b961-9644eafcc52f` is VALID / IN_BETA_TESTING and available to the internal group. The signed IPA was inspected: version 0.1.2, build 13, runtime 0.1.2, production OTA channel, updates enabled, and QR camera permission present. This binary includes the native interaction changes; no incompatible OTA was sent to 0.1.1.

The web QR pairing update is live on bridge.rip via Vercel deployment `dpl_767EsLexvBcfHsyubUsxkTUoD7xD`. Production HTML and QR bundle marker were verified and `/api/health` returned 200. The initial Vercel attempt caught the mobile regression test living under root tests while mobile is excluded from web uploads; that test now lives at `mobile/tests/loading.test.ts`, and its tests and mobile typecheck pass.
