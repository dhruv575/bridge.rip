# Bridge motion and loading continuity

User authorized all five motion areas and one combined production OTA on November 29, 2026.

## Changes

- Split Bridge logo opens onto the mounted destination over 800 ms; reduced motion fades. Slow bootstrap reveals an honest loading shell after 1.6 seconds.
- Onboarding retains its server assembly across connection/naming/selection steps, with step and progress movement.
- Conversation identity travels from the selected row to its measured header. Transcript/composer movement preserves mounted state. Confirmed reaction changes settle into their badges; contextual menus expand from the source and stay mounted through exit.
- Workspace selection uses directional movement inside the existing gesture-driven drawer.
- Search and Library retain valid results through updating and transient errors. Old-query results are dimmed and disabled; account/surface changes and denied access clear them. Index-progress refreshes coalesce rather than interrupting the current read.
- Native startup, server and conversation reads retry one transient failure. Auth and permission failures remain actionable. A pending history import no longer looks like a finished empty conversation. Previous-conversation messages cannot flash or generate read receipts under the next conversation's identity.

No native dependencies, app version, runtime or backend behavior changed. Server-read retry is opt-in for native; web retains its existing retry policy.

## Validation

- Root build passed; root tests: 65 passed, one Linux-only test skipped.
- Native typecheck, all 18 native tests, and production iOS/Hermes export passed.
- Real native-component browser fixture: splash lifecycle, retained slow search, finite retries, confirmed empty search, account isolation, rejected late responses, permission revocation, menu lifecycle, conversation selection and workspace switching passed without page errors.
- Native onboarding preview passed full flow and retained Back state at 320/393/430 pixels with zero API requests. Reaction preview passed nine viewport/position checks, expansion/dismissal, remove semantics and retry idempotency.
- Broader web browser suite: eight passed, one skipped, six failed at the obsolete `Build your first server` selector. Unchanged baseline `src/Onboarding.tsx` already renders `Create a server`; these flows did not reach their later assertions. Not an all-green web suite.
- Screenshots inspected under `.tools/motion-review`; fixtures use synthetic data. No physical iPhone motion, keyboard, VoiceOver or gesture validation claimed.

## Publication

Prepared for one compatible iOS production update on runtime `0.1.2`. Publication receipt will be recorded after EAS and update-endpoint verification.

Rollback target: update group `33ddc82a-1cba-4968-a84a-3650c176123d` (November 24, runtime `0.1.2`).
