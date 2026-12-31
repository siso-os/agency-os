import { createHash, randomUUID } from "node:crypto";
import {
  closeSync, fsyncSync, linkSync, mkdirSync, openSync, readdirSync, readFileSync, unlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { dispatch, settlement, type Status } from "./decisions.ts";

// Small reference store. Each revision is a complete snapshot. An exclusive hard link
// publishes all changed rows together. A competing writer must re-read and re-check
// permissions and uniqueness. The update function must have no external effects.
class Journal<T> {
  private readonly dir: string;
  private readonly initial: T;
  constructor(dir: string, initial: T) {
    this.dir = dir;
    this.initial = initial;
    mkdirSync(dir, { recursive: true });
  }

  private latest() {
    const revision = readdirSync(this.dir).reduce((n, f) => /^\d+$/.test(f) ? Math.max(n, Number(f)) : n, 0);
    const state: T = revision ? JSON.parse(readFileSync(join(this.dir, String(revision)), "utf8")) : structuredClone(this.initial);
    return { revision, state };
  }

  read() { return this.latest().state; }

  transact<R>(update: (state: T) => R): R {
    for (;;) {
      const { revision, state } = this.latest();
      const result = update(state);
      const tmp = join(this.dir, randomUUID());
      writeFileSync(tmp, JSON.stringify(state), { flag: "wx", flush: true });
      try {
        linkSync(tmp, join(this.dir, String(revision + 1)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
        throw error;
      } finally {
        unlinkSync(tmp);
      }
      const fd = openSync(this.dir, "r");
      try { fsyncSync(fd); } finally { closeSync(fd); }
      return result;
    }
  }
}

export type Intent = Readonly<{
  operator: string;
  currency: "USD" | "VND";
  amountMinor: number;
  items: readonly Readonly<{ sku: string; quantity: number }>[];
}>;
export type Envelope = Readonly<{
  operationId: string;
  terminalEpoch: string;
  localSequence: number;
  protocolVersion: 1 | 2;
  intentDigest: string;
  intent: Intent;
}>;
type Receipt = Readonly<{
  operationId: string; intentDigest: string; invoice: string; operator: string;
  amountMinor: number; currency: Intent["currency"]; committedAt: number;
}>;
type Authority = { writerEpoch: number; operator: string };
export interface HostPort {
  transact(envelope: Envelope, authority: Authority): Promise<Receipt>;
}
export class Refused extends Error {}

const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const identifier = (s: string) => typeof s === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(s);
function exact(record: object, fields: string) {
  if (Object.keys(record).sort().join(",") !== fields) throw new Refused("invalid intent shape");
}

// The wire tuple fixes field order. Line order belongs to the sale. All monetary
// values are integer minor units. Neither retry time nor client release is part of identity.
export function intentDigest(e: Omit<Envelope, "intentDigest">) {
  const { operator, currency, amountMinor, items } = e.intent;
  exact(e.intent, "amountMinor,currency,items,operator");
  if (!identifier(e.terminalEpoch) || !positive(e.localSequence) ||
      e.operationId !== e.terminalEpoch + ":" + e.localSequence || ![1, 2].includes(e.protocolVersion) ||
      !identifier(operator) || !["USD", "VND"].includes(currency) || !positive(amountMinor) ||
      !Array.isArray(items) || items.length === 0) throw new Refused("invalid intent");
  const lines = items.map(item => {
    exact(item, "quantity,sku");
    if (!identifier(item.sku) || !positive(item.quantity)) throw new Refused("invalid line");
    return [item.sku, item.quantity];
  });
  const data = [e.operationId, e.terminalEpoch, e.localSequence, e.protocolVersion, operator, currency, amountMinor, lines];
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

type Entry = { envelope: Envelope; state: Status; receipt?: Receipt };
type Queue = { terminalEpoch: string; sequence: number; entries: Record<string, Entry> };

export class Terminal {
  private readonly queue: Journal<Queue>;
  private readonly version: 1 | 2;
  constructor(dir: string, release: "A" | "B", terminalEpoch: string) {
    this.queue = new Journal<Queue>(join(dir, "terminal"), { terminalEpoch, sequence: 0, entries: {} });
    this.version = release === "A" ? 1 : 2;
    if (this.queue.read().terminalEpoch !== terminalEpoch) throw new Refused("terminal epoch mismatch");
  }

  prepare(intent: Intent) {
    return this.queue.transact(q => {
      const localSequence = ++q.sequence;
      const operationId = q.terminalEpoch + ":" + localSequence;
      const data = { operationId, terminalEpoch: q.terminalEpoch, localSequence, protocolVersion: this.version, intent };
      const envelope = { ...data, intentDigest: intentDigest(data) };
      q.entries[operationId] = { envelope, state: "pending" };
      return operationId;
    });
  }

  entry(id: string) { return this.queue.read().entries[id]!; }
  unsettled() {
    return Object.values(this.queue.read().entries).filter(e => e.state !== "confirmed" && e.state !== "failed");
  }

  async submit(id: string, port: HostPort, authority: Authority) {
    const { envelope, prior } = this.queue.transact(q => {
      const entry = q.entries[id];
      if (!entry || entry.state === "failed") throw new Refused("no pending intent");
      const prior = entry.state;
      if (prior !== "confirmed") entry.state = "in_flight";
      return { envelope: entry.envelope, prior };
    });
    try {
      const receipt = await port.transact(envelope, authority);
      if (receipt.operationId !== id || receipt.intentDigest !== envelope.intentDigest)
        throw new Error("unmatched acknowledgement");
      this.queue.transact(q => {
        q.entries[id]!.receipt = receipt;
        q.entries[id]!.state = "confirmed";
      });
      return receipt;
    } catch (error) {
      this.queue.transact(q => {
        const entry = q.entries[id]!;
        // A rejection on a later attempt says nothing about a lost earlier ACK.
        if (!entry.receipt) entry.state = error instanceof Refused && prior === "pending" &&
          entry.state !== "unknown" ? "failed" : "unknown";
      });
      throw error;
    }
  }
}

type Ledger = {
  writerEpoch: number;
  rights: Record<string, number>; // Operator -> expiry on the host clock.
  stock: Record<string, number>;
  cash: Record<Intent["currency"], number>;
  invoices: Receipt[];
  audit: { operationId: string; operator: string }[];
  outbox: { operationId: string; event: "settled" }[];
  receipts: Record<string, Receipt>;
};

export class ReferenceHost implements HostPort {
  private readonly db: Journal<Ledger>;
  private readonly now: () => number;
  constructor(dir: string, now: () => number) {
    this.now = now;
    this.db = new Journal<Ledger>(join(dir, "host"), {
      writerEpoch: 1, rights: {}, stock: { "item-01": 10, "item-02": 10 }, cash: { VND: 0, USD: 0 },
      invoices: [], audit: [], outbox: [], receipts: {},
    });
  }
  snapshot() { return this.db.read(); }
  authorize(operator: string, until: number) {
    this.db.transact(db => { db.rights[operator] = until; });
  }
  rotateWriter() { return this.db.transact(db => ++db.writerEpoch); }

  async transact(input: Envelope, authority: Authority) {
    const e = structuredClone(input);
    const { writerEpoch, operator } = authority;
    await Promise.resolve(); // Admit concurrent submissions before the transaction.
    return this.db.transact(db => {
      const now = this.now();
      const { operationId, intent, intentDigest: digest } = e;
      if (intentDigest(e) !== digest) throw new Refused("invalid digest");
      const prior = db.receipts[operationId];
      const authorized = operator === intent.operator && Object.hasOwn(db.rights, operator) && db.rights[operator]! > now;
      const decision = settlement(db.writerEpoch === writerEpoch, authorized, !!prior, prior?.intentDigest === digest);
      if (decision === "refuse") throw new Refused("writer, rights or intent conflict");
      if (decision === "replay") return prior!;

      for (const { sku, quantity } of intent.items) {
        if (!Object.hasOwn(db.stock, sku) || db.stock[sku]! < quantity) throw new Refused("insufficient stock");
        db.stock[sku]! -= quantity;
      }
      const { currency, amountMinor } = intent;
      db.cash[currency] += amountMinor;
      if (!Number.isSafeInteger(db.cash[currency])) throw new Refused("cash overflow");
      const receipt = { operationId, intentDigest: digest, invoice: "invoice-" + (db.invoices.length + 1),
        operator, currency, amountMinor, committedAt: now };
      db.invoices.push(receipt);
      db.audit.push({ operationId, operator });
      db.outbox.push({ operationId, event: "settled" });
      db.receipts[operationId] = receipt;
      return receipt;
    });
  }
}

type Device = "printer" | "drawer";
type Job = { state: Status; attempts: ("original" | "duplicate")[]; output: string[]; invoice: string };
type Spool = Record<string, Record<Device, Job>>;

// A device can consume a receipt, never call the settlement port. Each job is
// persisted before I/O. A restart treats an interrupted dispatch as ambiguous.
export class FakeSpooler {
  private readonly jobs: Journal<Spool>;
  constructor(dir: string) {
    this.jobs = new Journal<Spool>(join(dir, "devices"), {});
    this.jobs.transact(jobs => {
      for (const pair of Object.values(jobs))
        for (const job of Object.values(pair)) if (job.state === "in_flight") job.state = "unknown";
    });
  }

  preview(intent: Intent) { return { currency: intent.currency, amountMinor: intent.amountMinor }; }
  enqueue({ operationId, invoice }: Receipt) {
    const pending = (): Job => ({ state: "pending", attempts: [], output: [], invoice });
    this.jobs.transact(jobs => {
      jobs[operationId] ??= { printer: pending(), drawer: pending() };
    });
  }
  job(id: string, device: Device) { return this.jobs.read()[id]![device]; }
  send(id: string, device: Device, outcome: "ok" | "missing" | "lost" | "interrupted", approvedDuplicate = false) {
    const mark = this.jobs.transact(jobs => {
      const job = jobs[id]![device];
      const action = dispatch(job.state, device === "printer", approvedDuplicate);
      if (action === "hold") throw new Refused("device held");
      job.state = "in_flight";
      job.attempts.push(action);
      return action;
    });
    // Fake hardware log is independent of whether the terminal saw an acknowledgement.
    if (outcome !== "missing") this.jobs.transact(jobs => {
      const job = jobs[id]![device];
      const text = mark === "duplicate" ? "DUPLICATE " + job.invoice : job.invoice;
      job.output.push(device === "drawer" ? "open" : text);
    });
    if (outcome === "interrupted") return;
    this.jobs.transact(jobs => {
      const job = jobs[id]![device];
      job.state = outcome === "ok" ? "confirmed" : "unknown";
    });
    return mark;
  }
  readBack(id: string, device: Device) {
    this.jobs.transact(jobs => {
      const job = jobs[id]![device];
      if (job.state !== "unknown") throw new Refused("no unresolved dispatch");
      if (!job.output.length) throw new Refused("unverified dispatch");
      job.state = "confirmed";
    });
  }
}
