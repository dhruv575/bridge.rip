import type { HistoryStatus } from "./useServers";
export function historyLabel(history?: HistoryStatus) {
  if (!history) return "";
  if (history.state === "running")
    return history.total
      ? `Importing history: ${history.processed.toLocaleString()} of ${history.total.toLocaleString()}`
      : "Importing history from Signal Desktop";
  if (history.state === "queued") return "History import queued";
  if (history.state === "waiting") return "History waiting for Signal Desktop";
  if (history.state === "error")
    return "History import paused; retrying automatically";
  return history.available
    ? `${history.available.toLocaleString()} messages available`
    : "Ready for new messages";
}
