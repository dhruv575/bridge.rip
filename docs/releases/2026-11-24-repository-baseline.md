# Repository baseline — November 24, 2026

Created private GitHub repository `dhruv575/bridge.rip` and preserved the accumulated Bridge source as a versioned baseline. This is a repository cleanup, not a production deployment or a claim that source matches an earlier binary byte for byte.

- Added `docs/DEPLOYMENT.md` with independently checked Apple/EAS status, native-versus-OTA compatibility rules and release verification steps.
- Corrected stale README hosting/read-state claims and marked old validation/release notes as historical.
- Excluded local environment files, generated native previews and signing artifacts from Git; retained the placeholder `.env.example`.
- Normalized whitespace in files flagged by Git and repaired mixed encoding in historical validation notes.
- Added `npm test --prefix mobile` and scoped pairing-test title assertions to the level-two conversation heading, avoiding an ambiguous match against a message heading.

## Validation

- Web production build and native TypeScript check passed.
- Backend/shared tests: 63 passed, one Linux-specific test skipped on Windows.
- Native unit tests: nine passed.
- iOS Hermes export passed; this does not establish physical-device behavior.
- Browser suite: 13 passed, one optional live-R2 test skipped, one pairing test initially failed because of an ambiguous heading selector. After fixing the selector, the focused pairing test passed.
- Secret-pattern scan checked 737 staged/history Git objects for common private-key, GitHub/AWS/service-token and JWT formats; no matches. This is a bounded scan, not a guarantee that all sensitive information is detectable.
- Git whitespace validation passed. Local environment files and generated previews are ignored.

No Railway/Vercel deployment, EAS publication, Apple submission, or real Signal message was performed for this cleanup.
