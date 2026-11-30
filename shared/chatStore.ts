import type { Message, Mention, Upload } from "./types";

export type ChatSnapshot = {
  cursor: number;
  messages: Message[];
  hasOlder: boolean;
  updated: number;
};
export type PendingSend = {
  id: string;
  group: string;
  body: string;
  uploads: Upload[];
  mentions: Mention[];
  reply?: Message;
  created: number;
  state: "sending" | "unconfirmed" | "failed";
  error?: string;
};
type Archive = {
  version: 1;
  chats: Record<string, ChatSnapshot>;
  outbox: PendingSend[];
};
export interface ChatStorage {
  read(): Promise<Archive | undefined>;
  write(value: Archive): Promise<void>;
}
const fresh = (): Archive => ({ version: 1, chats: {}, outbox: [] });
const live = (m: Message) => !m.expires || m.expires > Date.now();
/** Storage adapter must authenticate/encrypt the entire archive for one owner. */
export class ChatStore {
  private data: Archive = fresh();
  private closed = false;
  private writes = Promise.resolve();
  readonly ready: Promise<void>;
  constructor(private storage: ChatStorage) {
    this.ready = storage
      .read()
      .then((value) => {
        if (
          this.closed ||
          value?.version !== 1 ||
          !value.chats ||
          !Array.isArray(value.outbox)
        )
          return;
        this.data = value;
        this.data.outbox = this.data.outbox
          .slice(-50)
          .map((p) => ({
            ...p,
            state: p.state === "sending" ? "unconfirmed" : p.state,
          }));
        this.bound();
      })
      .catch(() => {
        this.data = fresh();
      });
  }
  close() {
    this.closed = true;
    this.data = fresh();
  }
  private bound() {
    this.data.outbox = this.data.outbox.map((p) =>
      p.reply?.expires && p.reply.expires <= Date.now()
        ? {
            ...p,
            reply: {
              ...p.reply,
              body: "",
              photos: [],
              files: [],
              previews: [],
            },
          }
        : p,
    );
    const entries = Object.entries(this.data.chats)
      .filter(([, s]) => s.updated > Date.now() - 7 * 86400000)
      .sort((a, b) => b[1].updated - a[1].updated)
      .slice(0, 24);
    let bytes = 0;
    this.data.chats = {};
    for (const [id, s] of entries) {
      const messages = s.messages.filter(live).slice(-100);
      const size = JSON.stringify(messages).length * 2;
      if (bytes + size > 4 * 1024 * 1024) continue;
      bytes += size;
      this.data.chats[id] = {
        ...s,
        messages,
        hasOlder: s.hasOlder || s.messages.length > 100,
      };
    }
  }
  snapshot(group: string) {
    const s = this.data.chats[group];
    return s ? { ...s, messages: s.messages.filter(live) } : undefined;
  }
  pending(group?: string) {
    return this.data.outbox.filter((p) => !group || p.group === group);
  }
  async persist() {
    if (this.closed) throw Error("Session changed");
    this.bound();
    const value = JSON.parse(JSON.stringify(this.data)) as Archive;
    const write = this.writes
      .catch(() => {})
      .then(() => {
        if (this.closed) throw Error("Session changed");
        return this.storage.write(value);
      });
    this.writes = write;
    return write;
  }
  async save(group: string, snapshot: ChatSnapshot) {
    await this.ready;
    if (this.closed) return;
    this.data.chats[group] = snapshot;
    await this.persist();
  }
  async revoke(group: string) {
    await this.ready;
    if (this.closed) return;
    delete this.data.chats[group];
    this.data.outbox = this.data.outbox.filter((p) => p.group !== group);
    await this.persist();
  }
  async retain(groups: string[]) {
    await this.ready;
    if (this.closed) return;
    const allowed = new Set(groups);
    let changed = false;
    for (const g of Object.keys(this.data.chats))
      if (!allowed.has(g)) {
        delete this.data.chats[g];
        changed = true;
      }
    const outbox = this.data.outbox.filter((p) => allowed.has(p.group));
    if (outbox.length !== this.data.outbox.length) {
      this.data.outbox = outbox;
      changed = true;
    }
    if (changed) await this.persist();
  }
  async enqueue(p: PendingSend) {
    await this.ready;
    if (this.closed) throw Error("Session changed");
    if (this.data.outbox.length >= 50)
      throw Error("Resolve pending messages before sending more");
    this.data.outbox.push(p);
    try {
      await this.persist();
    } catch (e) {
      this.data.outbox = this.data.outbox.filter((row) => row.id !== p.id);
      throw e;
    }
  }
  async status(id: string, state: PendingSend["state"], error?: string) {
    await this.ready;
    this.data.outbox = this.data.outbox.map((p) =>
      p.id === id ? { ...p, state, error } : p,
    );
    await this.persist();
  }
  async remove(id: string) {
    await this.ready;
    this.data.outbox = this.data.outbox.filter((p) => p.id !== id);
    await this.persist();
  }
}
