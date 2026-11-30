# Contributing to Bridge

Bridge is a web, desktop and native inbox for Signal. Start with [README.md](README.md) and [the architecture](docs/SYSTEM_AND_INVARIANTS.md). Use issues for bugs and small proposals; discuss large changes before implementing them. Keep pull requests focused and describe the user-visible result and the checks performed.

## Development

Use Node 24 and npm. Run `npm ci`, then `npm ci --prefix mobile` for native work. Copy `.env.example` to `.env`. No account credentials are needed for automated tests. Real Signal workers require Linux, Java 25, signal-cli and verified tmpfs; Windows and macOS can develop clients and run fake-transport tests.

The shared UI is maintained in `packages/ui`, exposed as `@bridge/ui` on web and imported directly by native. Its components, tokens and geometry are local source. No private repository, UI sync command or remote asset service is required. Preserve existing layouts, accessibility and Reduce Motion behavior unless a PR deliberately changes them.

## Checks

```sh
npm run build
npm test
npm run test:desktop
npm run check:repository
npm run typecheck --prefix mobile
npm test --prefix mobile
npm run export --prefix mobile
npx playwright install chromium
node tests/onboarding-browser.mjs
```

PR CI runs these checks. The wider `npm run test:browser` suite contains older navigation fixtures; see [VALIDATION.md](VALIDATION.md) for its current limits. For UI changes, provide before/after screenshots and exercise the actual affected component. Native browser previews do not establish physical iPhone behavior. Run Storybook with `npm run storybook`.

## Privacy and compatibility

- Never commit `.env`, session tokens, Signal account directories, history exports, private screenshots, signing keys or real message fixtures. Use invented data in tests and bug reports.
- Keep reads and writes scoped to the authenticated account and currently permitted conversation. Preserve ciphertext boundaries, expiry, deletion and membership revocation.
- Do not retry uncertain sends automatically. Preserve idempotency keys and explicit retry behavior.
- Preserve installed application IDs, storage keys and runtime compatibility. Forks should configure their own identifiers and backend; see [self-hosting](docs/SELF_HOSTING.md).
- CI uses fake Signal transport. Real-account tests require consenting accounts and a designated test conversation.

Report security problems privately using [SECURITY.md](SECURITY.md), not a public issue. Be respectful, constructive and specific in review; do not post personal information or harassment. Maintainers may remove abusive content.
