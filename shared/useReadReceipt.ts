import { useEffect, useRef } from "react";
import type { Message } from "./types";
// Bridge read position only; this does not transmit Signal read receipts.
export function useReadReceipt({
  session,
  group,
  messages,
  visible,
  request,
  onRead,
}: {
  session: string;
  group?: string;
  messages: Message[];
  visible: () => boolean;
  request: (path: string, body: unknown) => Promise<unknown>;
  onRead: (group: string, through: number) => void;
}) {
  const current = useRef({ group, messages, visible, request, onRead });
  current.current = { group, messages, visible, request, onRead };
  useEffect(() => {
    const read = new Map<string, number>();
    let stopped = false,
      busy = false;
    const check = async () => {
      const c = current.current;
      if (stopped || busy || !c.group || !c.visible()) return;
      const through = c.messages.reduce(
        (n, m) =>
          !m.outgoing && (!m.groupId || m.groupId === c.group)
            ? Math.max(n, m.timestamp)
            : n,
        0,
      );
      if (!through || through <= (read.get(c.group) ?? 0)) return;
      busy = true;
      try {
        await c.request("/read", { group: c.group, through });
        if (!stopped) {
          read.set(c.group, through);
          c.onRead(c.group, through);
        }
      } catch {
        /* A later tick retries without discarding the read position. */
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void check(), 2000);
    void check();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [session]);
}
