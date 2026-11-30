# Third-party components

Third-party components retain their own licenses. A license for Bridge does not replace these notices or grant trademark rights.

## Geist fonts

The unmodified Geist files in `public/fonts` and `mobile/assets/fonts` are by Vercel in collaboration with basement.studio, licensed under the SIL Open Font License 1.1. The full copyright and license are included as `OFL.txt` in both directories. [Upstream source and license](https://github.com/vercel/geist-font/blob/main/LICENSE.txt).

## Signal integration

The Dockerfile downloads signal-cli 0.14.10; it is not authored by Bridge. signal-cli is licensed under GPL-3.0; its distribution includes additional libraries with their own licenses. Preserve those notices when distributing images or binaries. [Pinned source](https://github.com/AsamK/signal-cli/tree/v0.14.10) and [upstream license](https://github.com/AsamK/signal-cli/blob/v0.14.10/LICENSE).

Bridge is unofficial and is not affiliated with or endorsed by Signal. Signal names and marks belong to their respective owners.

## Dependencies and optional tools

JavaScript dependencies are listed and pinned in the root and mobile package locks; their license files ship with their installed packages. Electron, Expo, React Native, Node and Java retain their respective licenses. The optional Desktop history importer downloads a pinned external reader; the GIF catalog requires per-item source/license metadata. Consult the corresponding scripts and upstream distributions before redistributing them or their outputs.
