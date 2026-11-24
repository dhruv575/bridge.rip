# First-server onboarding and safe preview

Published November 24, 2026. Source: `bd786414a7db1b804c9b8fa01878b4a3d49925d0` (implementation `781ab90`, native keyboard correction `8169fb9`, web packaging correction `bd78641`).

## Behavior

- New clients explicitly create their first named server after Signal connects. Existing accounts retain their servers; initial failures cannot be mistaken for an empty account.
- Optional server icon, searchable Signal chat selection, retained choices through Back/errors, periodic discovery and explicit retry, stable creation IDs, and a brief creation transition respecting Reduce Motion.
- Desktop exposes Continue on iPhone directly during setup. Native guides users through laptop linking and Bridge pairing; the locked-history screen also offers pairing from another connected device. Direct same-phone Signal linking is not established.
- Try onboarding in the footer opens an isolated mock flow. It receives no API source and cannot create sessions/servers or send messages. Closing it restores the underlying screen. Read receipts pause behind the preview.
- A per-device, account-scoped recovery reminder follows real creation. Unfinished form choices are local; device pairing resumes saved account state rather than copying an unsaved form.
- Native message URLs are blue and accessible as links, including alongside rich previews. The existing compact composer is unchanged.

## Releases

| Component | Verified artifact |
| --- | --- |
| Railway | `1062bffa-73a1-4215-8d20-98bc7a43c155`, SUCCESS, us-west2; backend source `781ab90` |
| Vercel | `dpl_9F1Ej24KpjsLx1eKkRbDo9gFvcpa`, READY, production alias https://bridge.rip |
| EAS production iOS | group `803824d4-5935-41a8-af68-7d714febef2c`; update `01a20cf0-55fe-7efc-b4c7-673ea5de4ab2`; runtime `0.1.2` |

The production Expo manifest returned HTTP 200 and this exact update ID. No native modules or runtime settings changed; this is an OTA for compatible 0.1.2 binaries, not a new TestFlight build.

The first Vercel attempt failed because its upload ignored two native policy helpers imported by existing root tests. The upload now includes those two dependency-free files without including the mobile app/dependencies; the subsequent build succeeded.

## Verification

- Root build passed; 65 root tests passed, one Linux-only test skipped on Windows.
- Native typecheck and 14 native tests passed. iOS Hermes export and EAS production bundle export passed.
- Native components rendered at 320/393/430 widths: full mock flow, preserved name/selections after Back, zero API requests, and blue URL styling beside a rich preview.
- Web integration: discovery failure/retry, creation failure/retry with the same request ID, retained selections, pairing entry, mock isolation, retained real draft, and returning-account bypass.
- Backend regression verifies opt-in explicit creation, paired-device visibility, retry deduplication, and legacy-client automatic-server compatibility.
- On live bridge.rip, completed the full mock flow with zero API mutations, closed back to the original welcome, and verified same-origin API health. Direct Railway health also passed.
- Physical iPhone keyboard, gestures, accessibility and installation were not verified. Browser screenshots are not device captures.

## Rollback

Previous iOS group: `da8d8b37-1645-4e7e-9a24-2f0efc92a9e7`. Previous Railway deployment: `5bb38d10-c76f-4fb1-84b8-1eeb7449352d`. The backend change is additive and opt-in; retain data and the persistent volume when rolling back. Older clients omit `explicitServer` and keep the legacy setup contract.
