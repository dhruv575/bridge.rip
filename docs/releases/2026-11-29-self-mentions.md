# Self-mention labels

Source `429ba5b7df4886af586c9fd85aa360f6d5e60cc4` resolves the linked account number and group-derived UUID aliases as `You` before contact fallback. Existing messages mentioning affected aliases enter delta sync when identities are learned or change, including after restart, so persisted labels repair. Quiet polls remain unchanged. Bodies and mention offsets are preserved; other accounts' IDs do not match.

Validation: root build and 75 tests passed (one Linux-only skip). After narrowing invalidation to affected mentions, five focused identity/sync tests and TypeScript passed. Tests cover UUID and number, another account's UUID, existing cached labels, historical reads, restart and quiet polling. No client changes, OTA or physical-device validation.

Railway deployment `458846fa-ee3d-4478-a07b-57ce5f5d79e3` independently reported SUCCESS at `2026-11-30T04:37:32.387Z`, us-west2. Direct and bridge.rip API health returned HTTP 200 after completion. An earlier probe during deployment returned 502. Real-account mention rendering was not inspected. Rollback: `1dee2ae3-ad96-476e-975a-dac114c1c486`.
