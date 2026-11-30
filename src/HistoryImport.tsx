import { useRef, useState } from "react";
import { Button } from "@bridge/ui/Button";
import { TextField } from "@bridge/ui/Field";
import { StatusMessage } from "@bridge/ui/StatusMessage";
import { api } from "./api";

export function HistoryImport({ onImported }: { onImported: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<{
    account: string;
    messages: unknown[];
    contacts?: unknown[];
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  return (
    <>
      <Button
        variant="quietMuted"
        size="compact"
        onClick={() => dialog.current?.showModal()}
      >
        Import history
      </Button>
      <dialog
        ref={dialog}
        className="history-dialog"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2>Import Signal history</h2>
        <p>
          Choose a history file exported from Signal Desktop. Only channels you
          have added to Bridge are imported. Existing messages won’t be duplicated.
        </p>
        <TextField
          label="History file"
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={async (e) => {
            setHistory(null);
            setError("");
            setStatus("");
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 100 * 1024 * 1024)
                throw Error("History file is too large.");
              const data = JSON.parse(await file.text());
              if (
                typeof data.account !== "string" ||
                !Array.isArray(data.messages)
              )
                throw Error("Choose a Signal Desktop history export.");
              setHistory(data);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        {status && <p role="status">{status}</p>}
        <div className="history-actions">
          <Button
            variant="quietMuted"
            size="compact"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Close
          </Button>
          <Button
            size="compact"
            disabled={busy || !history?.messages.length}
            onClick={async () => {
              if (!history) return;
              setBusy(true);
              setError("");
              try {
                for (let i = 0; i < history.messages.length; i += 100) {
                  await api("/history", {
                    account: history.account,
                    contacts: history.contacts,
                    messages: history.messages.slice(i, i + 100),
                  });
                  setStatus(
                    `Imported ${Math.min(i + 100, history.messages.length).toLocaleString()} of ${history.messages.length.toLocaleString()} messages`,
                  );
                }
                setStatus("History imported. Your chats are ready.");
                setHistory(null);
                onImported();
              } catch (e) {
                setError(
                  (e as Error).message + " You can safely retry this file.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy
              ? "Importing…"
              : history
                ? `Import ${history.messages.length.toLocaleString()} messages`
                : "Import messages"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
