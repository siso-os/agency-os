import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statfsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dispatch, settlement } from "./decisions.ts";
import {
  exploreSettlementBfs,
  exploreSpoolerBfs,
  verifyDeterministicConvergence,
} from "./replay.tla.ts";
import {
  FakeSpooler, ReferenceHost, Refused, Terminal, intentDigest, type Envelope, type HostPort, type Intent,
} from "./terminal-contract.ts";

// The package also discovers this file in its Vitest project.
const { test }: { test(name: string, run: () => void | Promise<void>): void } =
  process.env.VITEST ? await import("vitest") : await import("node:test");

const day = 86_400_000;
const auth = { writerEpoch: 1, operator: "operator-01" };
const sale: Intent = {
  operator: auth.operator, currency: "USD", amountMinor: 125,
  items: [{ sku: "item-01", quantity: 2 }, { sku: "item-02", quantity: 1 }],
};

function setup(dir: string) {
  const clock = { now: day };
  const openHost = () => new ReferenceHost(dir, () => clock.now);
  const host = openHost();
  host.authorize(auth.operator, 100 * day);
  const openTerminal = (release: "A" | "B") => new Terminal(dir, release, "terminal-epoch-01");
  return { clock, host, openHost, openTerminal, terminal: openTerminal("A"), spooler: new FakeSpooler(dir) };
}

function journalTempRoot() {
  if (process.platform === "linux") {
    try {
      const { type, bavail, bsize } = statfsSync("/tmp");
      if (type === 0x01021994 && bavail * bsize >= 64 * 1024 ** 2) return "/tmp";
    } catch { /* fall back to OS tmpdir */ }
  }
  return tmpdir();
}

function scenario(label: string, run: (env: ReturnType<typeof setup>, dir: string) => Promise<void>) {
  test(label, async () => {
    const dir = mkdtempSync(join(journalTempRoot(), "pos-replay-journal-"));
    try { await run(setup(dir), dir); } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

function assertEffects(host: ReferenceHost, count: number) {
  const ledger = host.snapshot();
  assert.deepEqual(ledger.stock, { "item-01": 10 - 2 * count, "item-02": 10 - count });
  assert.deepEqual(ledger.cash, { VND: 0, USD: 125 * count });
  assert.equal(ledger.invoices.length, count);
  assert.equal(new Set(ledger.invoices.map(i => i.operationId)).size, count);
  assert.deepEqual(Object.values(ledger.receipts), ledger.invoices);
  assert.deepEqual(ledger.audit, ledger.invoices.map(({ operationId, operator }) => ({ operationId, operator })));
  assert.deepEqual(ledger.outbox, ledger.invoices.map(({ operationId }) => ({ operationId, event: "settled" })));
}

for (const [before, after] of [["A", "B"], ["B", "A"]] as const) {
  scenario(before + " to " + after + " lost ACK, restart and replay after 30 days", async ({ openTerminal, host, openHost, clock }) => {
    const first = openTerminal(before);
    const source = structuredClone(sale);
    const id = first.prepare(source);
    const pending = openTerminal(before).entry(id);
    assert.equal(pending.state, "pending");
    assert.equal(pending.envelope.protocolVersion, before === "A" ? 1 : 2);
    assert.equal(pending.envelope.localSequence, 1);
    assert.equal(pending.envelope.terminalEpoch, "terminal-epoch-01");
    assert.equal(pending.envelope.operationId, id);
    assert.equal(pending.envelope.intentDigest, intentDigest(pending.envelope));
    Object.assign(source, { amountMinor: 999 });
    const lost: HostPort = {
      async transact(envelope, authority) {
        assert.equal(openTerminal(before).entry(id).state, "in_flight");
        assert.deepEqual(envelope, pending.envelope);
        await host.transact(envelope, authority);
        throw new Error("lost acknowledgement");
      },
    };
    await assert.rejects(first.submit(id, lost, auth), /lost acknowledgement/);
    assertEffects(host, 1);
    const original = host.snapshot();
    clock.now += 30 * day;
    const restarted = openTerminal(after);
    assert.deepEqual(restarted.unsettled(), [{ ...pending, state: "unknown" }]);
    const receipt = await restarted.submit(id, openHost(), auth);
    assert.deepEqual(receipt, original.receipts[id]);
    assert.deepEqual(host.snapshot(), original);
    assert.deepEqual(openTerminal(before).entry(id), { ...pending, receipt, state: "confirmed" });
    assert.deepEqual(restarted.unsettled(), []);
    assertEffects(openHost(), 1);
    const next = restarted.prepare(sale);
    assert.notEqual(next, id);
    assert.equal(restarted.entry(next).envelope.localSequence, 2);
    assert.equal(restarted.entry(next).envelope.protocolVersion, before === "A" ? 2 : 1);
  });
}

scenario("two connections concurrently submit the same ID", async ({ terminal, openTerminal, host, openHost }) => {
  const id = terminal.prepare(sale);
  const results = await Promise.all([terminal.submit(id, host, auth), openTerminal("B").submit(id, openHost(), auth)]);
  assert.deepEqual(results[0], results[1]);
  assert.equal(terminal.entry(id).state, "confirmed");
  assertEffects(openHost(), 1);
});

scenario("a late transport failure cannot overwrite another successful acknowledgement", async ({ terminal, host }) => {
  const id = terminal.prepare(sale);
  let disconnect!: () => void;
  const wait = new Promise<void>(resolve => { disconnect = resolve; });
  const delayed = terminal.submit(id, { async transact() { await wait; throw new Error("disconnected"); } }, auth);
  await terminal.submit(id, host, auth);
  disconnect();
  await assert.rejects(delayed, /disconnected/);
  assert.equal(terminal.entry(id).state, "confirmed");
  assertEffects(host, 1);
});

scenario("identical amount, items and time are separate operations when IDs differ", async ({ terminal, host }) => {
  for (let i = 0; i < 2; i++) await terminal.submit(terminal.prepare(sale), host, auth);
  assertEffects(host, 2);
});

scenario("refuse stale digests and re-digested conflicting amounts, items or protocols", async ({ terminal, host }) => {
  const id = terminal.prepare(sale);
  const e = terminal.entry(id).envelope;
  const reordered = { items: sale.items, amountMinor: sale.amountMinor, operator: sale.operator, currency: sale.currency };
  assert.equal(intentDigest({ ...e, intent: reordered }), e.intentDigest);
  await terminal.submit(id, host, auth);
  const edits: Partial<Envelope>[] = [
    { intent: { ...sale, amountMinor: 126 } }, { intent: { ...sale, currency: "VND" } },
    { intent: { ...sale, items: [{ sku: "item-02", quantity: 2 }] } }, { protocolVersion: 2 },
  ];
  for (const edit of edits) {
    const changed = { ...e, ...edit };
    await assert.rejects(host.transact(changed, auth), /invalid digest/);
    await assert.rejects(host.transact({ ...changed, intentDigest: intentDigest(changed) }, auth), /conflict/);
  }
  await assert.rejects(host.transact({ ...e, localSequence: 2 }, auth), Refused);
  assertEffects(host, 1);
});

scenario("failed stock line rolls back every row, including operation identity", async ({ terminal, host }) => {
  const id = terminal.prepare({ ...sale, items: [...sale.items, { sku: "item-02", quantity: 100 }] });
  const before = host.snapshot();
  await assert.rejects(terminal.submit(id, host, auth), /stock/);
  assert.equal(terminal.entry(id).state, "failed");
  assert.deepEqual(host.snapshot(), before);
  assertEffects(host, 0);
});

for (const reason of ["stale writer", "expired", "revoked", "different operator"] as const) {
  for (const replay of [false, true]) scenario(reason + (replay ? " blocks receipt replay" : " blocks sale"),
    async ({ terminal, host, clock }) => {
    const id = terminal.prepare(sale);
    if (replay) await terminal.submit(id, host, auth);
    let attempt = auth;
    if (reason === "stale writer") host.rotateWriter();
    if (reason === "expired") clock.now = 100 * day;
    if (reason === "revoked") host.authorize(auth.operator, 0);
    if (reason === "different operator") {
      attempt = { ...auth, operator: "operator-02" };
      host.authorize(attempt.operator, 100 * day);
    }
    await assert.rejects(terminal.submit(id, host, attempt), Refused);
    assertEffects(host, replay ? 1 : 0);
    assert.equal(terminal.entry(id).state, replay ? "confirmed" : "failed");
  });
}

scenario("rejected replay must preserve an ambiguous commit until authorized read-back", async ({ terminal, host, clock }) => {
  const id = terminal.prepare(sale);
  const drop: HostPort = { async transact(input, authority) {
    await host.transact(input, authority);
    throw new Error("lost");
  } };
  await assert.rejects(terminal.submit(id, drop, auth), /lost/);
  host.authorize(auth.operator, 0);
  await assert.rejects(terminal.submit(id, host, auth), Refused);
  assert.equal(terminal.entry(id).state, "unknown");
  host.authorize(auth.operator, clock.now + day);
  assert.deepEqual(await terminal.submit(id, host, auth), host.snapshot().receipts[id]);
  assertEffects(host, 1);
});

for (const outcome of ["missing", "lost", "interrupted"] as const) {
  scenario("printer " + outcome + " holds dispatch until approved marked duplicate", async ({ terminal, host, spooler }, dir) => {
    assert.deepEqual(spooler.preview(sale), { amountMinor: 125, currency: "USD" });
    assertEffects(host, 0);
    const id = terminal.prepare(sale);
    const receipt = await terminal.submit(id, host, auth);
    const committed = host.snapshot();
    spooler.enqueue(receipt);
    assert.equal(spooler.job(id, "printer").state, "pending");
    spooler.send(id, "printer", outcome);
    if (outcome === "interrupted") assert.equal(spooler.job(id, "printer").state, "in_flight");
    const resumed = new FakeSpooler(dir);
    resumed.enqueue(receipt);
    assert.equal(resumed.job(id, "printer").state, "unknown");
    assert.throws(() => resumed.send(id, "printer", "ok"), /held/);
    if (outcome === "missing") assert.throws(() => resumed.readBack(id, "printer"), /unverified/);
    assert.equal(resumed.send(id, "printer", "ok", true), "duplicate");
    assert.equal(resumed.job(id, "printer").state, "confirmed");
    assert.deepEqual(resumed.job(id, "printer").attempts, ["original", "duplicate"]);
    const prints = resumed.job(id, "printer").output;
    assert.equal(prints.length, outcome === "missing" ? 1 : 2);
    assert.equal(prints.at(-1), "DUPLICATE " + receipt.invoice);
    assert.throws(() => resumed.send(id, "printer", "ok", true), /held/);
    assert.deepEqual(host.snapshot(), committed);
    assertEffects(host, 1);
  });
}

scenario("drawer acknowledgement lost, no automatic or manual duplicate, resolve by read-back", async ({ terminal, host, spooler }) => {
  const id = terminal.prepare(sale);
  spooler.enqueue(await terminal.submit(id, host, auth));
  spooler.send(id, "drawer", "lost");
  assert.equal(spooler.job(id, "drawer").state, "unknown");
  for (const approval of [false, true]) assert.throws(() => spooler.send(id, "drawer", "ok", approval), /held/);
  spooler.readBack(id, "drawer");
  assert.equal(spooler.job(id, "drawer").state, "confirmed");
  assert.deepEqual(spooler.job(id, "drawer").output, ["open"]);
  assertEffects(host, 1);
});

test("all model decisions cover refusal, replay, original and marked duplicate", () => {
  const flags = [false, true];
  for (const writer of flags) for (const rights of flags) for (const exists of flags) for (const matches of flags) {
    const result = settlement(writer, rights, exists, matches);
    assert.equal(result === "apply", writer && rights && !exists);
    assert.equal(result === "replay", writer && rights && exists && matches);
  }
  for (const state of ["pending", "in_flight", "confirmed", "unknown", "failed"] as const)
    for (const printer of flags) for (const approved of flags) {
      const result = dispatch(state, printer, approved);
      assert.equal(result === "original", state === "pending" && !approved);
      assert.equal(result === "duplicate", state === "unknown" && printer && approved);
    }
});

test("BFS formal verifier: contended concurrent POS replay preserves zero negative stock, idempotency, conservation and convergence", () => {
  const ops = [{ qty: 2, amountMinor: 200 }, { qty: 2, amountMinor: 200 }] as const;
  const res = exploreSettlementBfs({ initialStock: 3, ops });
  assert.equal(res.ok, true, JSON.stringify(res.violations, null, 2));
  assert.equal(res.violations.length, 0);
  assert.ok(res.statesExplored > 50, `expected broad state exploration, got ${res.statesExplored}`);
  assert.ok(res.transitionsExplored > 500, `expected broad transition exploration, got ${res.transitionsExplored}`);

  // At most one of the two 2-unit sales can commit against 3 units of stock; stock never goes negative.
  for (const state of res.reachable) {
    assert.ok(state.stock >= 0);
    assert.ok(state.committed[0]! + state.committed[1]! <= 1);
  }

  const conv = verifyDeterministicConvergence(res.reachable, 3, ops);
  assert.equal(conv.ok, true, conv.error ?? "expected deterministic convergence");
  assert.equal(conv.checkedStates, res.statesExplored);
});

test("BFS formal verifier: non-contended concurrent replay converges deterministically regardless of replay order", () => {
  const ops = [{ qty: 2, amountMinor: 200 }, { qty: 1, amountMinor: 100 }] as const;
  const res = exploreSettlementBfs({ initialStock: 3, ops });
  assert.equal(res.ok, true, JSON.stringify(res.violations, null, 2));
  assert.ok(res.statesExplored > 50);

  // Both operations can commit in either order, leaving exact stock=0, cash=300.
  assert.ok(res.reachable.some((s) => s.stock === 0 && s.cash === 300 && s.terminals.every((t) => t === "confirmed")));

  const conv = verifyDeterministicConvergence(res.reachable, 3, ops);
  assert.equal(conv.ok, true, conv.error ?? "expected deterministic convergence");
});

test("BFS formal verifier: printer and drawer spoolers forbid blind retries and drawer duplicates", () => {
  const printer = exploreSpoolerBfs({ device: "printer" });
  assert.equal(printer.ok, true, JSON.stringify(printer.violations, null, 2));
  assert.ok(printer.statesExplored >= 10);

  const drawer = exploreSpoolerBfs({ device: "drawer" });
  assert.equal(drawer.ok, true, JSON.stringify(drawer.violations, null, 2));
  assert.ok(drawer.statesExplored >= 5);
});

test("BFS formal verifier: planted-bug interleavings fail with concrete counterexample traces", () => {
  const contended = [{ qty: 2, amountMinor: 200 }, { qty: 2, amountMinor: 200 }] as const;

  // Planted bug 1: broken idempotency re-applies stock/cash on retry instead of replaying receipt.
  const doubleApply = exploreSettlementBfs({
    initialStock: 5,
    ops: [{ qty: 2, amountMinor: 200 }],
    settlementFn: (currentWriter, authorized, exists, matches) => {
      if (!currentWriter || !authorized) return "refuse";
      if (exists && !matches) return "refuse";
      return "apply";
    },
  });
  assert.equal(doubleApply.ok, false, "BFS must catch double-apply on replay");
  assert.equal(doubleApply.violations[0]?.invariant, "singleEffect");
  assert.ok((doubleApply.violations[0]?.trace.length ?? 0) >= 2);

  // Planted bug 2: missing stock guard lets two concurrent 2-unit sales oversell 3 units into -1.
  const oversell = exploreSettlementBfs({
    initialStock: 3,
    ops: contended,
    faults: { skipStockCheck: true },
  });
  assert.equal(oversell.ok, false, "BFS must catch negative stock under concurrent contention");
  assert.equal(oversell.violations[0]?.invariant, "zeroNegativeStock");
  assert.ok((oversell.violations[0]?.trace.length ?? 0) >= 3);

  // Planted bug 3: missing writer/authorization gate leaks receipt or applies for stale/revoked writer.
  const authBypass = exploreSettlementBfs({
    initialStock: 3,
    ops: [{ qty: 1, amountMinor: 100 }],
    settlementFn: (_currentWriter, _authorized, exists, matches) => (!exists ? "apply" : matches ? "replay" : "refuse"),
  });
  assert.equal(authBypass.ok, false, "BFS must catch stale-writer / unauthorized disclosure");
  assert.equal(authBypass.violations[0]?.invariant, "onlyAuthorized");

  // Planted bug 4: refusing a retry after a lost ACK erroneously marks an already-committed op as failed.
  const falseFail = exploreSettlementBfs({
    initialStock: 3,
    ops: [{ qty: 1, amountMinor: 100 }],
    faults: { markAmbiguousFailedOnRefuse: true },
  });
  assert.equal(falseFail.ok, false, "BFS must catch ambiguous committed op overwritten as failed");
  assert.equal(falseFail.violations[0]?.invariant, "failedImpliesUncommitted");

  // Planted bug 5: late transport failure overwrites an already-confirmed terminal entry.
  const regressedConfirm = exploreSettlementBfs({
    initialStock: 3,
    ops: [{ qty: 1, amountMinor: 100 }],
    faults: { allowConfirmedRegression: true },
  });
  assert.equal(regressedConfirm.ok, false, "BFS must catch confirmed terminal state regression");
  assert.equal(regressedConfirm.violations[0]?.invariant, "confirmedMonotonicity");

  // Planted bug 6: broken spooler dispatch permits duplicate open on a cash drawer.
  const drawerDup = exploreSpoolerBfs({
    device: "drawer",
    dispatchFn: (state, _printer, approvedDuplicate) => {
      if (state === "pending" && !approvedDuplicate) return "original";
      if (state === "unknown" && approvedDuplicate) return "duplicate";
      return "hold";
    },
  });
  assert.equal(drawerDup.ok, false, "BFS must catch duplicate dispatch on cash drawer");
  assert.equal(drawerDup.violations[0]?.invariant, "noBlindRetry");
});
