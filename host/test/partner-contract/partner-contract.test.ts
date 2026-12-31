import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { callback, origin, reader, tenant, workspace } from "./harness.ts";

// The package also discovers this file in its Vitest project.
const { test }: { test(name: string, run: () => void | Promise<void>): void } =
  process.env.VITEST ? await import("vitest") : await import("node:test");

const owner = "person-01";
const remote = "https://tenant-synthetic-b.invalid";
const query = {
  client_id: tenant, redirect_uri: callback, response_type: "code", scope: "openid",
  code_challenge_method: "S256", code_challenge: createHash("sha256").update("a".repeat(43)).digest("base64url"),
};

for (const version of ["A", "B"] as const) {
  test(version + " personal rooms require the sole owner and a non-null empty role list", () => {
    const block = reader(version, workspace());
    const room = { person: owner, roles: [] };
    assert.equal(block.personalRoom(room, owner), owner);
    assert.throws(() => block.personalRoom(room, "person-02"), /private room/);
    for (const roles of [null, ["reader"], ["reader", "operator"]])
      assert.throws(() => block.personalRoom({ ...room, roles }, owner), /private room/);
  });

  test(version + " retains exact currency and minor units without majority voting", () => {
    const block = reader(version, workspace());
    const usd = { currency: "USD", minor: 125 };
    const vnd = { currency: "VND", minor: 125 };
    assert.deepEqual(block.money([usd], "USD"), [{ ...usd, decimal: "1.25" }]);
    assert.deepEqual(block.money([vnd], "VND"), [{ ...vnd, decimal: "125" }]);
    for (const rows of [[vnd], [usd, usd, vnd], [usd, { minor: 0 }], [{ currency: null, minor: 125 }], []])
      assert.throws(() => block.money(rows, "USD"), /currency/);
    for (const minor of [1.25, Number.MAX_SAFE_INTEGER + 1])
      assert.throws(() => block.money([{ ...usd, minor }], "USD"), /minor units/);
  });

  test(version + " repeated SOP initialization preserves local edits, even across a reader change", () => {
    const state = workspace();
    reader(version, state).initialize();
    assert.equal(state.templates.size, 2);
    state.templates.set("sop-01", "Local edit");
    state.templates.delete("sop-02");
    for (const next of ["A", "B"] as const) {
      assert.throws(() => reader(next, state).initialize(), /already initialized/);
      assert.deepEqual([...state.templates], [["sop-01", "Local edit"]]);
    }
    state.templates.clear();
    assert.throws(() => reader(version, state).initialize(), /already initialized/);
    assert.equal(state.templates.size, 0);
  });

  test(version + " requires PKCE S256 and the original callback and scope", async () => {
    const state = workspace();
    const block = reader(version, state);
    for (const bad of [
      { code_challenge: undefined, code_challenge_method: undefined }, { code_challenge: undefined },
      { code_challenge_method: "plain" }, { redirect_uri: remote + "/callback" },
      { redirect_uri: callback + "/extra" },
    ]) await assert.rejects(block.authorize({ ...query, ...bad }), { error: "invalid_request" });
    assert.throws(() => block.authorize({ ...query, scope: "openid admin" }), /scope/);
    assert.deepEqual(block.requests, []);
    const id = await block.authorize(query);
    assert.deepEqual(block.requests, [callback]);
    block.saveSession(id, owner);
    assert.equal(block.readSession(id), owner);
    assert.equal(reader("B", state).readSession(id), owner);
  });

  test(version + " confines local files and frames to the workspace and installed origin", () => {
    const block = reader(version, workspace());
    const root = "/workspace/" + tenant;
    const file = root + "/file-01";
    assert.equal(block.localFile(file, origin), file);
    for (const path of [root + "/../file", root + "/%2e%2e%2ffile", remote + file, "//other/file",
      "/workspace/tenant-synthetic-b/file", "file:///outside", file + "?next=other", root + "/a\\b"])
      assert.throws(() => block.localFile(path, origin), /file or frame/);
    for (const frame of [remote, origin + ".invalid", "data:,test", "*"])
      assert.throws(() => block.localFile(file, frame), /file or frame/);
  });

  test(version + " concurrent clicks share one effect, a new action after acknowledgement has a new key", async () => {
    const state = workspace();
    const block = reader(version, state);
    const [first, second] = await Promise.all([block.submit("save"), block.submit("save")]);
    assert.equal(first, second);
    assert.deepEqual(state.effects, ["save"]);
    assert.notEqual(await block.submit("save"), first);
    assert.deepEqual(state.effects, ["save", "save"]);
  });
}

test("B shares an in-flight A command but can issue a new one after acknowledgement", async () => {
  const state = workspace();
  const prior = reader("A", state);
  const next = reader("B", state);
  const [first, replay] = await Promise.all([prior.submit("save"), next.submit("save")]);
  assert.equal(first, replay);
  assert.deepEqual(state.effects, ["save"]);
  assert.notEqual(await next.submit("save"), first);
  assert.deepEqual(state.effects, ["save", "save"]);
});

test("B revalidates stored A sessions before granting access", () => {
  const state = workspace();
  reader("A", state).saveSession("session-01", owner);
  const session = JSON.parse(state.sessions.get("session-01")!);
  for (const edit of [{ scope: "openid admin" }, { tenant: "tenant-synthetic-b" }, { callback: remote }, { version: 3 }]) {
    state.sessions.set("session-01", JSON.stringify({ ...session, ...edit }));
    assert.throws(() => reader("B", state).readSession("session-01"), /session refused/);
  }
});
