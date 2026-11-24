# Servers

Servers are named collections of selected Signal group channels. Create, rename, edit their channel lists, and delete them from the server controls on web or mobile. There is no configured limit on the number of servers. The existing limit of 200 selected Signal channels per account still applies.

Each channel can belong to several servers. Messages, read state, drafts, and attachments remain attached to the original conversation; adding a channel to another server does not copy history. Removing a channel from a server or deleting a server leaves the underlying channel and history intact. All chats remains available, including channels not assigned to a server. Direct messages remain global.

Server people lists are the distinct people in their currently accessible channels (excluding the current account, consistent with existing channel member lists). Being listed in a server does not grant access to its other channels. Signal membership remains authoritative. Deselecting a Signal channel or losing membership removes its server associations as part of the existing access refresh.

This first version organizes one account's chats, synchronized across its paired devices. Servers are not shared invitation spaces and do not add Signal members or create Signal groups. Search, library, and the global People view remain account-wide. Server names, channel associations, and member metadata are stored as ordinary metadata; message encryption is unchanged.

Storage uses `servers` and the many-to-many `server_channels` table. The API provides `GET /api/servers`, `POST /api/servers`, and `PUT`/`DELETE /api/servers/:id`. Every route enforces account ownership. Create/update validate channel access after refreshing Signal membership. Paired devices use the same owner ID. New tables are additive; existing chats remain in All chats without rewriting history.

Validation covers ownership, paired sessions, overlapping channels, deduplicated people, persistence across database reopen, channel revocation, deletion without history loss, and web creation/editing/switching at desktop and phone widths. Native TypeScript and iOS export checks do not substitute for a physical-device test.
