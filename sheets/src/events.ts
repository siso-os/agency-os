// Live updates for Sheets: one LISTEN connection per API process fans Postgres notifications (sent by the store inside
// each write's transaction, so only committed changes are heard) out to the browsers watching a table over SSE.
import pg from "pg";
import { SHEETS_CHANNEL, type SheetChangeEvent } from "./store.ts";

type Listener = (event: SheetChangeEvent | { kind: "reload" }) => void;

export class SheetsEventBus {
  private readonly pool: pg.Pool;
  private client: pg.Client | null = null;
  private connecting: Promise<void> | null = null;
  private readonly listeners = new Map<string, Set<Listener>>();
  private closed = false;
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  private key(workspaceId: string, tableId: string): string {
    return workspaceId + "|" + tableId;
  }

  /** Starts listening (once) and resolves when Postgres has confirmed the LISTEN. */
  async ready(): Promise<void> {
    if (this.client) return;
    if (!this.connecting) {
      this.connecting = this.connect().finally(() => {
        this.connecting = null;
      });
    }
    await this.connecting;
  }

  private async connect(): Promise<void> {
    // Its own connection, never one of the pool's: a LISTEN holds its connection for as long as it lives.
    const client = new pg.Client(this.pool.options as pg.ClientConfig);
    client.on("notification", (message) => {
      if (message.channel !== SHEETS_CHANNEL || !message.payload) return;
      let event: SheetChangeEvent;
      try {
        event = JSON.parse(message.payload) as SheetChangeEvent;
      } catch {
        return;
      }
      for (const listener of this.listeners.get(this.key(event.workspaceId, event.tableId)) ?? []) listener(event);
    });
    client.on("error", () => this.lost(client));
    client.on("end", () => this.lost(client));
    await client.connect();
    await client.query(`LISTEN ${SHEETS_CHANNEL}`);
    this.client = client;
  }

  /** The LISTEN connection dropped: watchers reload (they may have missed changes) and it reconnects. */
  private lost(client: pg.Client): void {
    if (this.client !== client) return;
    this.client = null;
    client.removeAllListeners("notification");
    for (const set of this.listeners.values()) for (const listener of set) listener({ kind: "reload" });
    if (this.closed || this.retry || !this.listeners.size) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.ready().catch(() => this.lost(client));
    }, 1000);
  }

  subscribe(workspaceId: string, tableId: string, listener: Listener): () => void {
    const key = this.key(workspaceId, tableId);
    const set = this.listeners.get(key) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(key, set);
    return () => {
      set.delete(listener);
      if (!set.size) this.listeners.delete(key);
    };
  }

  watchers(): number {
    let n = 0;
    for (const set of this.listeners.values()) n += set.size;
    return n;
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.retry) clearTimeout(this.retry);
    const client = this.client;
    this.client = null;
    if (client) await client.end().catch(() => undefined);
  }
}
