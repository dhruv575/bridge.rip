# Validation

Use CONTRIBUTING.md for the current commands. Tests use synthetic data and fake Signal transport, except explicitly invoked real Signal smoke tests. Passing tests never establish real message delivery or physical iPhone behavior.

## Automated coverage

- Root build: TypeScript and Vite web build.
- Root tests: authorization, encryption, retention, deletion, membership changes, idempotent delivery, media, pairing, history/search and account isolation.
- Desktop checks: actual Electron launch against a local HTTP fixture; renderer Node isolation, sandbox preference and cross-origin navigation blocking. CI runs this on Windows with Electron installed.
- Native: TypeScript, model/state tests and iOS bundle export.
- `tests/onboarding-browser.mjs`: actual web onboarding, retry, server setup, returning-account flow and developer preview with mocked API responses.
- `mobile/tests/*-review.mjs`: actual native components rendered in a browser fixture. These require a separate preview export; they are not physical iPhone tests.

The wider `npm run test:browser` suite has legacy onboarding selectors and fixtures that need migration. It is available for focused investigation but is not currently the PR gate; do not claim it is fully green. PR CI gates the maintained onboarding flow along with build, unit, repository hygiene and native checks.

## Manual release checks

Use consenting Signal test accounts for incoming/outgoing messages, reconnect, disappearing-message expiry, group membership revocation and server restart. On iPhone, check drawer/reply arbitration, keyboard, long hold, VoiceOver, Reduce Motion, media dismissal and background/foreground. Exporting an iOS bundle does not validate those behaviors.

Release receipts under `docs/releases` describe checks at the time they were made, not current guarantees. Private account captures and internal audit artifacts are not part of this repository.
