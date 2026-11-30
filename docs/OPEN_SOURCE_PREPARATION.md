# Open-source preparation

The repository remains private. Contribution infrastructure is prepared, but an open-source license has not been applied: permission to redistribute the inherited UI code and artwork is awaiting the owner's confirmation. MIT is the proposed permissive license. Do not describe the repository as open source until the license decision is complete.

The UI now lives in `packages/ui` as `@bridge/ui`, with no private-repository sync command or external image-CDN rewriting. Existing component behavior, CSS values, SVG geometry and fonts are preserved. Installed-app identifiers are intentionally retained for upgrade continuity; forks should follow SELF_HOSTING.md. Historical commits still contain predecessor names and code. No history rewrite or visibility change was performed.

## Observed validation

- Root TypeScript/Vite build, 75 unit tests (one Linux-only skip on Windows), desktop security checks and Storybook build passed.
- Native typecheck, 20 unit tests and iOS export passed.
- Maintained web onboarding browser flow passed.
- Actual native chat browser fixture passed at 320, 393 and 430 pixels; before/after chat screenshots were pixel-identical at all three widths. No physical iPhone validation was performed.
- All 19 pre-existing binary assets have unchanged SHA-256 hashes. The 26 retained shared UI source/style modules are equivalent after identifier/comment normalization and removal of the unused image URL rewrite.
- Gitleaks 8.30.1 scanned all 63 pre-change commits and the prepared current source. One historical catalog-test assertion was a false positive, recorded by exact fingerprint in `.gitleaksignore`; the reviewed history and current source scans passed. This is a scanner result, not proof that all possible sensitive material is absent.
- `npm audit --omit=dev` reported zero findings. Full audit reported 11 existing Electron/build-tool findings, including two high severity; SECURITY.md records the desktop implications.

The GitHub Checks workflow tests clean checkouts without account credentials and has read-only permissions. Native and web production releases are separate operations; this preparation does not publish an OTA or deploy the backend.
