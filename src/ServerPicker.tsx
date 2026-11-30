import {serverConversations} from "../shared/serverScope";
import { BrandMark } from "./BrandMark";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Button } from "@bridge/ui/Button";
import { CheckboxField, TextField } from "@bridge/ui/Field";
import { StatusMessage } from "@bridge/ui/StatusMessage";
import { api, type Group } from "./api";
import { Icon } from "./Icons";
import type { useServers } from "../shared/useServers";

export function ServerPicker({ model, groups, onSelect, editRequest = 0 }: { model: ReturnType<typeof useServers>; groups: Group[]; onSelect: (id: string) => void; editRequest?: number }) {
  const [editing, setEditing] = useState<{ requestId?:string; id?: string; name: string; icon?: string | null; channels: string[] } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [available, setAvailable] = useState<Group[]>([]), [loading, setLoading] = useState(false), [query, setQuery] = useState("");
  const iconInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeEditor = () => {
    setClosing(true);
    closeTimer.current = setTimeout(() => { setEditing(null); setClosing(false); }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 140);
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const lastEditRequest = useRef(editRequest);
  useEffect(() => { if (editing) dialog.current?.showModal(); else dialog.current?.close(); }, [!!editing]);
  const current = model.current;
  const start = (existing: boolean) => { setError(""); setQuery(""); setEditing(existing && current ? { id: current.id, name: current.name, icon: current.icon, channels: [...current.channels] } : { requestId:crypto.randomUUID(), name: "", channels: [] }); };
  useEffect(() => {
    if (!editing) return;
    let alive = true; setLoading(true);
    void api<Group[]>("/groups/available").then(rows => { if (alive) setAvailable(rows); }).catch(e => { if (alive) setError(e.message); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [!!editing]);
  useEffect(() => {
    if (editRequest !== lastEditRequest.current) { lastEditRequest.current = editRequest; start(true); }
  }, [editRequest]);
  return <><nav className="server-picker" aria-label="Servers">
    <span className="server-brand" aria-label="Bridge"><BrandMark size={28}/></span>
    <div className="server-rail-list">
      {model.servers.map(s => <button key={s.id} className={"server-orb " + (serverConversations(groups,s).some(g=>g.unread)?"has-unread ":"") + (model.selected === s.id ? "is-current" : "")} aria-label={s.name} aria-current={model.selected === s.id ? "page" : undefined} title={s.name} onClick={() => onSelect(s.id)}><span>{s.icon ? <img src={s.icon} alt="" /> : s.name.split(/\s+/).slice(0,2).map(w=>w[0]).join("").toLowerCase()}</span><span className="server-tooltip">{s.name}</span></button>)}
      <button className="server-orb server-add" aria-label="Create server" title="Create server" onClick={() => start(false)}><Icon name="plus" /></button>
    </div>
    {model.error && <StatusMessage tone="danger">{model.error}</StatusMessage>}
    </nav>{createPortal(<dialog ref={dialog} className={"server-dialog" + (closing ? " is-closing" : "")} aria-labelledby="server-dialog-title" onClick={e => { if (e.target === e.currentTarget && !busy) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeEditor(); } }} onCancel={e => { e.preventDefault(); if (!busy) closeEditor(); }} onClose={() => setEditing(null)}>
      {editing && <form inert={closing} onSubmit={async e => {
        e.preventDefault(); setBusy(true); setError("");
        try { const row = await model.save({ requestId:editing.requestId, name: editing.name, icon: editing.icon, channels: editing.channels }, editing.id); onSelect(row.id); closeEditor(); }
        catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      }}>
        <div className="server-sheet-heading"><div><h2 id="server-dialog-title">{editing.id ? "Edit server" : "Create server"}</h2></div><button type="button" className="sheet-close" aria-label="Close server editor" disabled={busy} onClick={closeEditor}>×</button></div>
        <div className="server-profile-row"><div className="server-icon-editor">
          <button type="button" className="server-icon-upload" disabled={busy} onClick={() => iconInput.current?.click()} aria-label={editing.icon ? "Change icon" : "Add icon"}>
            {editing.icon ? <img src={editing.icon} alt="Server icon preview" /> : <Icon name="plus" />}
            <span>{editing.icon ? "Change icon" : "Add icon"}</span>
          </button>
            <input ref={iconInput} hidden type="file" accept="image/png,image/jpeg,image/webp" aria-label="Server icon" disabled={busy} onChange={async e => {
              const file = e.target.files?.[0]; e.target.value = "";
              if (!file) return;
              if (file.size > 10 * 1024 * 1024) { setError("Choose an image smaller than 10 MB."); return; }
              setBusy(true); setError("");
              try {
                const bitmap = await createImageBitmap(file);
                const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128;
                const size = Math.min(bitmap.width, bitmap.height);
                canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width-size)/2, (bitmap.height-size)/2, size, size, 0, 0, 128, 128);
                bitmap.close();
                const icon = canvas.toDataURL("image/png");
                setEditing(old => old ? {...old, icon} : old);
              } catch { setError("This image could not be read. Choose a PNG, JPEG or WebP image."); }
              finally { setBusy(false); }
            }} />

          {editing.icon && <Button type="button" variant="quietMuted" disabled={busy} onClick={() => setEditing({...editing, icon:null})}>Remove icon</Button>}
        </div>
        <TextField appearance="boxInset" showCount={false} className="server-name-field" label="Server name" value={editing.name} maxLength={80} autoFocus onChange={e => setEditing({ ...editing, name: e.target.value })} />
        </div>
        <p>Add any Signal channel you belong to. History imports automatically when Signal Desktop is connected.</p>
        <div className="server-channel-search"><Icon name="search" /><TextField label="Find Signal channels" labelHidden placeholder="Find Signal channels" appearance="plainSearch" value={query} onChange={e=>setQuery(e.target.value)} /></div>
        <div className="server-selection-count">{editing.channels.length} selected <span>{loading ? "Loading channels…" : `${available.length} available`}</span></div>
        <div className="server-channel-choices">
          {available.filter(g => g.name.toLowerCase().includes(query.toLowerCase())).map(g => <CheckboxField key={g.id} className="server-channel-choice" appearance="menuChoice" aria-label={g.name} label={<><span className="channel-choice-name">{g.name}</span><span className="channel-choice-check" aria-hidden="true">{editing.channels.includes(g.id) && <Icon name="check" />}</span></>} checked={editing.channels.includes(g.id)} onChange={e => setEditing({ ...editing, channels: e.target.checked ? [...editing.channels, g.id] : editing.channels.filter(id => id !== g.id) })} />)}
          {!loading && !available.length && <p>No Signal channels are available yet. You can add channels later.</p>}
          {!loading && !!available.length && !available.some(g=>g.name.toLowerCase().includes(query.toLowerCase())) && <p>No channels match this search.</p>}
        </div>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        <div className="server-dialog-actions">
          {editing.id && <Button type="button" variant="quietMuted" disabled={busy} onClick={async () => {
            if (!window.confirm("Delete this server? This does not delete Signal channels or message history.")) return;
            setBusy(true); setError("");
            try { await model.remove(editing.id!); onSelect(model.servers.find(s => s.id !== editing.id)?.id ?? ""); closeEditor(); }
            catch (e) { setError((e as Error).message); } finally { setBusy(false); }
          }}>Delete server</Button>}
          <Button type="button" variant="quietMuted" disabled={busy} onClick={closeEditor}>Cancel</Button>
          <Button type="submit" disabled={busy || !editing.name.trim()}>{busy ? "Saving…" : "Save server"}</Button>
        </div>
      </form>}
    </dialog>, document.body)}</>;
}
