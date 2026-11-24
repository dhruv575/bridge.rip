# Signal read sync and stable desktop scrolling

Backend deployment 8257c635-ec52-4f6d-a08e-127694c4c717: SUCCESS.
Web deployment dpl_CC13V1KzQ63vnBgPtqbRJUgsyq9A: READY at https://bridge.rip.
No native binary or OTA required: existing native read-position requests use the new backend behavior.

Two-way read-state synchronization consumes Signal linked-device read events and queues Bridge read receipts through signal-cli 0.14.10. The upstream implementation preserves peer-receipt privacy settings while syncing to the account's own devices. The metadata-only durable queue deduplicates, batches, refreshes authorization and backs off on failures. Out-of-order inbound read events are reconciled on later inserts. Peer receipts cannot mark our messages read. Historical read state before this integration and manual Mark unread are not reconstructed.

Desktop scroll follows one visible-message anchor while reading, with browser anchoring disabled. Removed the second prepend height adjustment. Latest mode still follows incoming activity and explicit Latest clears historical focus.

Validation: 57 shared/backend tests passed, one Linux-only test skipped on Windows. Four browser action/reaction/scroll flows passed (including the dedicated anchor check after fixture correction). Production Signal acknowledged receipt batches; observed pending backlog fall from 1041 to 645 with completed deliveries. Live web reading position drift was 0px across polling. Physical phone end-to-end receipt appearance has not been inspected.

Primary source reviewed: https://github.com/AsamK/signal-cli/blob/v0.14.10/lib/src/main/java/org/asamk/signal/manager/internal/ManagerImpl.java (sendReceiptMessage), plus JsonSyncMessage, JsonRpcNamespace and the generated JSON-RPC client contract at the same tag.
