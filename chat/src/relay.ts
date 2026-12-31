// The Buzz relay (block/buzz, Apache-2.0), spoken to from the server only: HTTP /query and /events with NIP-98 auth
// for reads and writes, a NIP-42 websocket for live events. Shapes follow buzz's own clients (crates/buzz-acp
// src/relay.rs bridge_post/query/submit_event; NOSTR.md in block/buzz).
import { nip98Header, signEvent, type EventTemplate, type Keys, type NostrEvent } from "./nostr.ts";

export type Filter = Record<string, unknown>;

/** The relay said no (403/400 with its reason) or could not be reached (status 503). */
export class RelayError extends Error {
  readonly status: number;
  readonly reason: string;
  constructor(status: number, reason: string) {
    super(`relay ${status}: ${reason}`);
    this.status = status;
    this.reason = reason;
  }
}

export class Relay {
  readonly http: string;
  readonly ws: string;
  readonly timeoutMs: number;
  constructor(url: string, timeoutMs = 8000) {
    this.timeoutMs = timeoutMs;
    this.http = url.replace(/\/+$/, "").replace(/^ws/, "http");
    this.ws = this.http.replace(/^http/, "ws");
  }

  private async post(path: string, payload: unknown, keys: Keys): Promise<unknown> {
    const body = JSON.stringify(payload);
    const url = this.http + path;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST", body, redirect: "error", signal: AbortSignal.timeout(this.timeoutMs),
        headers: { "content-type": "application/json", authorization: nip98Header(url, "POST", body, keys) },
      });
    } catch {
      throw new RelayError(503, "relay unreachable");
    }
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    if (!res.ok) {
      const reason = (json as { error?: string } | null)?.error ?? (text.slice(0, 200) || res.statusText);
      throw new RelayError(res.status >= 500 ? 503 : res.status, reason);
    }
    return json;
  }

  async query(keys: Keys, filters: Filter[]): Promise<NostrEvent[]> {
    const out = await this.post("/query", filters, keys);
    if (!Array.isArray(out)) throw new RelayError(503, "query answer is not a list");
    return out as NostrEvent[];
  }

  /** Signs (unless already signed) and submits. Returns the event the relay accepted. */
  async publish(keys: Keys, ev: EventTemplate | NostrEvent): Promise<NostrEvent> {
    const signed = "sig" in ev ? ev : signEvent(ev, keys);
    const out = (await this.post("/events", signed, keys)) as { accepted?: boolean; message?: string } | null;
    if (out && out.accepted === false) throw new RelayError(400, out.message || "rejected");
    return signed;
  }

  async ready(): Promise<boolean> {
    try {
      const r = await fetch(this.http, { headers: { accept: "application/nostr+json" }, signal: AbortSignal.timeout(3000) });
      return r.ok;
    } catch {
      return false;
    }
  }

  /**
   * A live subscription as `keys`: connects, answers the NIP-42 challenge, sends REQ, calls onEvent for each event
   * (stored ones first, then live). onClose fires once, with the reason, when the socket ends for any reason.
   */
  subscribe(keys: Keys, filters: Filter[], onEvent: (e: NostrEvent) => void, onClose: (reason: string) => void, onLive?: () => void): () => void {
    const sub = `s${Math.random().toString(36).slice(2, 10)}`;
    let closed = false;
    let ws: WebSocket;
    const end = (reason: string) => {
      if (closed) return;
      closed = true;
      try { ws.close(); } catch { /* already closed */ }
      onClose(reason);
    };
    try {
      ws = new WebSocket(this.ws);
    } catch {
      queueMicrotask(() => onClose("relay unreachable"));
      return () => {};
    }
    const send = (m: unknown) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
    let authed = false;
    const authTimer = setTimeout(() => !authed && end("auth timeout"), this.timeoutMs);
    ws.onmessage = (m) => {
      let msg: unknown[];
      try { msg = JSON.parse(String(m.data)); } catch { return; }
      if (!Array.isArray(msg)) return;
      if (msg[0] === "AUTH" && typeof msg[1] === "string") {
        send(["AUTH", signEvent({ kind: 22242, tags: [["relay", this.ws], ["challenge", msg[1]]], content: "" }, keys)]);
      } else if (msg[0] === "OK" && !authed) {
        if (msg[2] === true) {
          authed = true;
          clearTimeout(authTimer);
          send(["REQ", sub, ...filters]);
        } else end(`auth refused: ${String(msg[3] ?? "")}`);
      } else if (msg[0] === "EVENT" && msg[1] === sub && msg[2]) onEvent(msg[2] as NostrEvent);
      else if (msg[0] === "EOSE" && msg[1] === sub) onLive?.();
      else if (msg[0] === "CLOSED" && msg[1] === sub) end(`closed: ${String(msg[2] ?? "")}`);
    };
    ws.onerror = () => end("relay error");
    ws.onclose = () => end("relay closed");
    return () => { clearTimeout(authTimer); end("client closed"); };
  }
}
