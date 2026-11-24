# Native conversation layout and composer

The iOS conversation now uses flat Discord-style author rows instead of left/right bubbles: avatars and inline timestamps begin each sender run, replies appear above the author, and counted reaction pills sit below messages. Incoming mentions and replies to the signed-in Signal identity receive an amber background and left rule. Display names are never used to infer identity.

The Slack-inspired composer places its multiline field above the action toolbar. It supports explicit expansion/collapse, quick emoji, inline member completion, native photo/file selection, collection attachments, reply cancellation and existing send retry semantics. Swipe-to-reply and long-hold gesture implementation is unchanged; reaction actions retain their existing overlay and haptics.

An additive authenticated `selfIds` field on `/api/me` resolves the account's Signal phone/UUID aliases from joined group membership without new Signal RPCs, schema migration or data reset. Failed optional identity refresh does not discard loaded chats. Deploy this backend change before the OTA.

## Verification

- Root build/typecheck and backend suite: 64 passed, one Linux-only test skipped on Windows.
- Native typecheck, unit tests, and iOS Hermes export.
- Actual native components rendered in browser previews at 320, 393 and 430 pixels: mention/reply highlighting, composer expansion and draft preservation, emoji/member insertion, empty-send disabled state, attachment choices and reaction overlay.
- Reaction review: nine viewport/position checks plus emoji metrics, expansion, dismissal, removal and idempotent retry.
- These previews use synthetic content and are not physical iPhone screenshots. Keyboard/gesture feel, VoiceOver and on-device OTA installation remain device-verification limits.

No native dependencies, app version, native configuration or signing identity changed. Target runtime remains `0.1.2`, production iOS channel. Previous OTA group `06e00dc8-8fea-474c-b7f2-54fd3f688f09` is the compatible rollback reference.

The user's request explicitly authorizes publishing this OTA and sending a readiness notice through Agent Comms.

## Published release

- Source commit: `815141af8ee9ca1c8413a1edb9cf0706fe39ba1c`, pushed to private GitHub `dhruv575/bridge.rip`.
- Railway deployment: `5bb38d10-c76f-4fb1-84b8-1eeb7449352d`, SUCCESS in `us-west2`. Production health and authenticated `selfIds` response verified with a disposable unlinked session, then signed out. No real Signal messages sent.
- iOS OTA group: `9425581d-e325-47a7-96ea-cfac6484f281`; update: `01a20cc8-ae74-75fc-8681-c09e77825393`; production runtime `0.1.2`.
- Expo update endpoint returned HTTP 200 and the exact published update ID for production/iOS/0.1.2.
- Final native tests: 14 passed. No new binary needed for build 13; older runtime 0.1.1/build 11 must upgrade to build 13 to receive this update.
- Final iOS bundle export passed; physical iPhone gestures/keyboard and installation remain unverified from this Windows session.

## Composer restored at user request

The composer and its supporting icons were restored to their pre-experiment source (`32642f3`), including the original `Message` placeholder in the app. Discord-style rows, reactions and yellow highlights remain. No onboarding changes were shipped.

Source: `d576c04269b8d14859bba20c284e5c333e069d8b`. Production iOS OTA group: `da8d8b37-1645-4e7e-9a24-2f0efc92a9e7`; update: `01a20cd0-0c07-75e6-9015-ceb54c43709a`; runtime `0.1.2`. Verified HTTP 200 and the exact update ID from the production update endpoint.

Native typecheck, 14 native tests and iOS export passed. Three-width component review passed for the restored composer, draft/send state, highlights, attachment menu and reaction overlay. One browser screenshot capture failed transiently; the repeated review passed. Physical iPhone verification remains outstanding.
