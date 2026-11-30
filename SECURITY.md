# Security

Bridge is an unofficial linked Signal endpoint. Its server can decrypt incoming Signal traffic; encrypted retained history does not make the server zero-knowledge. See the [trust model](README.md#trust-model) before hosting it.

## Reporting a vulnerability

Use GitHub's [private vulnerability reporting](https://github.com/dhruv575/bridge.rip/security/advisories/new) when available. If the private form is unavailable, contact the maintainer through the contact details on [their GitHub profile](https://github.com/dhruv575) to arrange a private channel. Do not put exploit details, account identifiers, message bodies or credentials in a public issue.

Include affected versions, reproduction steps with synthetic data, impact and a proposed fix if available. Do not test against other users or the hosted service without permission. We do not promise a response SLA.

## Supported versions

Security fixes target the current `main` branch. This is an early project without a supported long-term release series. Self-hosters must follow changes to Signal, signal-cli, Node, Java and client dependencies.

## Operational requirements

Use HTTPS, exact origin allowlists, a private persistent data volume, and Linux tmpfs for transient Signal data. Do not expose development servers or publish account directories/backups. Keep one worker owner per linked account. Backups may contain credentials and historical plaintext from before encryption migration.

## Dependency audit baseline

At the November 30, 2026 preparation check, `npm audit --omit=dev` reported no advisories. The full root audit reported 11 findings in Electron and development/build tooling (including two high severity). Electron is a development dependency in npm but is the shipped desktop runtime, so that result does **not** certify desktop releases as secure. Review and update the desktop runtime before distributing a new desktop release. No dependency audit proves the absence of vulnerabilities.
