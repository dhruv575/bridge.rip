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
