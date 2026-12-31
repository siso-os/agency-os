import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { goalTitles, parseGoals, treeCounts } from "../src/goals.ts";
import { goalBands } from "../src/view.ts";
import { HOUSE } from "./helpers.ts";

const text = readFileSync(join(HOUSE, "GOALS.md"), "utf8");
const tree = parseGoals(text);
const goal = (id: string) => tree.projects.flatMap((p) => p.goals).find((g) => g.id === id)!;

describe("GOALS.md, parsed with no walls", () => {
  it("reads the title, the intro and each project's heading, owner and why", () => {
    expect(tree.title).toBe("Maple Street Tiles: goals");
    expect(tree.intro).toEqual(["What the shop is building towards this winter."]);
    expect(tree.projects.map((p) => [p.num, p.name, p.tagline, p.owner, p.why])).toEqual([
      ["1", "Shop", "orders online", "Website owner", "customers ask to order samples without calling."],
      ["2", "Orders and stock", "", "Orders owner", "the shop sells what the warehouse sheet says it has."],
    ]);
  });

  it("reads each goal's mark, owner and note", () => {
    expect(goal("1.1")).toMatchObject({ title: "Sample orders on the site", state: "doing", owner: "Website owner", inherited: false, note: null });
    expect(goal("1.2")).toMatchObject({ state: "you", owner: "Website owner", inherited: true, note: "needs the courier's account details" });
    expect(goal("1.3")).toMatchObject({ state: "done", note: null });
    expect(goal("1.4")).toMatchObject({ state: "todo", owner: "Website owner", inherited: false, note: "after 1.1" });
    expect(goal("2.2")).toMatchObject({ state: "todo", owner: "Orders owner", inherited: true, note: null });
    expect(goal("2.4")).toMatchObject({ title: "Gift cards", state: null });
  });

  it("reads the marked sub-lines under a goal", () => {
    expect(goal("1.1").subs.map((s) => [s.id, s.state, s.text])).toEqual([
      ["1.1.1", "done", "Sample picker on every tile page"],
      ["1.1.2", "doing", "Pay for samples by card"],
      ["1.1.3", "todo", "Free samples over £50"],
    ]);
    expect(goal("2.1").subs.map((s) => s.state)).toEqual(["done", "you"]);
  });

  it("counts each state, per project and for the tree, with the sub-lines that need you", () => {
    expect(tree.projects.map((p) => p.counts)).toEqual([
      { done: 1, doing: 1, todo: 1, you: 1, none: 0, total: 4 },
      { done: 1, doing: 1, todo: 1, you: 0, none: 1, total: 4 },
    ]);
    expect(treeCounts(tree)).toEqual({ done: 2, doing: 2, todo: 2, you: 1, none: 1, total: 8, subsYou: 1 });
  });

  it("puts goals in the page's bands: needs you (goals and sub-lines), in work, on the horizon (with no mark), done", () => {
    const b = goalBands(tree.projects);
    expect(b.you.map((x) => [x.goal.id, x.sub?.id ?? null])).toEqual([["1.2", null], ["2.1", "2.1.2"]]);
    expect(b.doing.map((x) => x.goal.id)).toEqual(["1.1", "2.1"]);
    expect(b.todo.map((x) => x.goal.id)).toEqual(["1.4", "2.2", "2.4"]);
    expect(b.done.map((x) => x.goal.id)).toEqual(["1.3", "2.3"]);
  });

  it("names every goal and sub-line by its id", () => {
    const t = goalTitles(tree);
    expect(t["1.2"]).toBe("Delivery dates at checkout");
    expect(t["1.1.2"]).toBe("Pay for samples by card");
    expect(goalTitles(null)).toEqual({});
  });

  it("reads Windows line ends, emoji variation selectors, and several goals or sub-lines on one bullet", () => {
    const odd = "## 1. One\r\n- **1.1 A** ▶️ · **1.2 B** ✅\r\n  - ✅ x · ○ y\r\n- **1.3 C** ○ Picker ✅ · Card ▶\r\n";
    const t = parseGoals(odd);
    const gs = t.projects[0]!.goals;
    expect(gs.map((g) => [g.id, g.state])).toEqual([["1.1", "doing"], ["1.2", "done"], ["1.3", "todo"]]);
    expect(gs[1]!.subs.map((s) => [s.text, s.state])).toEqual([["x", "done"], ["y", "todo"]]);
    expect(gs[2]!.subs.map((s) => [s.text, s.state])).toEqual([["Picker", "done"], ["Card", "doing"]]);
  });

  it("knows an owner the rows name", () => {
    const t = parseGoals("## 1. One\n- **1.1 A** ▶ Sam (this week)\n", { owners: ["Sam"] });
    expect(t.projects[0]!.goals[0]).toMatchObject({ owner: "Sam", inherited: false, note: "this week" });
  });
});
