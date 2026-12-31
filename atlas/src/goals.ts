// A house's goal tree, parsed from its GOALS.md. Pure. Lifted from the Projects Hub (
// apps/projects/lib/goals.mjs: the parser, esc and inline) with no wall rules: a house's own Atlas shows all of it.
//
//   # Title
//   intro lines
//   ## 1. Project: tagline (owner: Name)
//   Why: a paragraph under the heading
//   - **1.1 Title** ▶ owner, or a note
//     - ✅ a sub-line · ○ another
//
// Marks: ✅ done, ▶ in work, ○ not started, ⛔ needs you.

export const STATES = {
  done: { mark: "✅", word: "Done" },
  doing: { mark: "▶", word: "In work" },
  todo: { mark: "○", word: "Not started" },
  you: { mark: "⛔", word: "Needs you" },
} as const;
export type GoalState = keyof typeof STATES;
const BY_MARK: Record<string, GoalState> = Object.fromEntries(Object.entries(STATES).map(([key, s]) => [s.mark, key as GoalState]));
const MARK = /^(✅|▶|○|⛔)\s*/;

export type Sub = { id: string; text: string; state: GoalState | null; line: number };
export type Goal = { id: string; title: string; state: GoalState | null; owner: string | null; inherited: boolean; note: string | null; line: number; subs: Sub[] };
export type Counts = Record<GoalState | "none", number> & { total: number };
export type Project = { num: string; id: string; name: string; tagline: string; owner: string | null; seat: string | null; why: string | null; line: number; goals: Goal[]; counts: Counts };
export type GoalTree = { title: string | null; intro: string[]; projects: Project[] };

// Emoji variation selectors ride along with some marks (▶️); they mean nothing here.
const clean = (s: unknown) => String(s ?? "").replace(/️/g, "");

/** Words for matching an owner's name ("Website owner (Opus)" and "website owner" are one owner). */
export function ownerWords(s: unknown): string[] {
  return clean(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((w) => w && w !== "owner" && w !== "the");
}

export const slug = (s: unknown) => clean(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type Draft = Goal & { _rest: string };

/**
 * GOALS.md → { title, intro, projects: [{ num, id, name, tagline, owner, seat, why, line, counts, goals: [{ id, title,
 * state, owner, inherited, note, line, subs: [{ id, text, state, line }] }] }] }. `owners` are names the house's rows
 * use: after a goal's mark, one of them (or a project's owner, or a name ending "owner") is who holds the goal.
 */
export function parseGoals(text: string, { owners = [] }: { owners?: string[] } = {}): GoalTree {
  const lines = clean(text).replace(/\r\n?/g, "\n").split("\n");
  const out: GoalTree = { title: null, intro: [], projects: [] };
  let project: (Omit<Project, "goals"> & { goals: Draft[] }) | null = null;
  let goal: Draft | null = null;
  const known = new Set(owners.map((o) => ownerWords(o).join(" ")).filter(Boolean));
  const projects: Array<Omit<Project, "goals"> & { goals: Draft[] }> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trimEnd();
    const n = i + 1;
    let m: RegExpMatchArray | null;
    if (!out.title && (m = line.match(/^#\s+(.+)$/))) {
      out.title = m[1]!.trim();
      continue;
    }
    if ((m = line.match(/^##\s+(\d+)\.\s+(.+?)\s*$/))) {
      let head = m[2]!;
      let owner: string | null = null;
      let seat: string | null = null;
      const o = head.match(/\s*\(owner:\s*([^)]+)\)\s*$/);
      if (o) {
        head = head.slice(0, o.index);
        const [a, b] = o[1]!.split(/,\s*/, 2).map((x) => x.trim());
        owner = a || null;
        seat = b || null;
      }
      const colon = head.indexOf(": ");
      const name = colon > 0 ? head.slice(0, colon).trim() : head.trim();
      const tagline = colon > 0 ? head.slice(colon + 2).trim() : "";
      project = { num: m[1]!, id: slug(name), name, tagline, owner, seat, why: null, line: n, goals: [], counts: countStates([]) };
      if (owner) known.add(ownerWords(owner).join(" "));
      projects.push(project);
      goal = null;
      continue;
    }
    if (!project) {
      if (line.trim() && !line.startsWith("#")) out.intro.push(line.trim());
      continue;
    }
    // Lines under a project heading that are not bullets are its why, in one paragraph. An indented line that is not
    // a bullet carries on the bullet above it.
    if (line.trim() && !/^\s*-\s/.test(line) && !line.startsWith("#")) {
      const last = goal?.subs.at(-1);
      if (/^\s{2,}/.test(line) && goal) {
        if (last) last.text = `${last.text} ${line.trim()}`;
        else goal._rest = `${goal._rest} ${line.trim()}`.trim();
      } else project.why = project.why ? `${project.why} ${line.trim()}` : line.trim().replace(/^Why:\s*/, "");
      continue;
    }
    if ((m = line.match(/^-\s+(.+)$/))) {
      // One bullet can hold several goals: "**3.3 Explainer** ○ by 20 Nov · **3.4 Review** ○ by 17 Nov".
      for (const part of m[1]!.split(/\s+·\s+(?=\*\*\d)/)) {
        const g = part.match(/^\*\*(\d+(?:\.\d+)+)\s+(.+?)\*\*\s*(.*)$/);
        if (!g) continue;
        let rest = g[3]!.trim();
        let state: GoalState | null = null;
        const s = rest.match(MARK);
        if (s) {
          state = BY_MARK[s[1]!]!;
          rest = rest.slice(s[0].length).trim();
        }
        goal = { id: g[1]!, title: g[2]!.trim(), state, owner: project.owner, inherited: true, note: rest || null, line: n, subs: [], _rest: rest };
        project.goals.push(goal);
      }
      continue;
    }
    if ((m = line.match(/^\s{2,}-\s+(.+)$/)) && goal) {
      // One bullet can hold several sub-lines, each with its mark: "○ Curated skills · ○ monorepo checks".
      for (const part of m[1]!.trim().split(/\s+·\s+(?=(?:✅|▶|○|⛔))/)) {
        let rest = part.trim();
        let state: GoalState | null = null;
        const s = rest.match(MARK);
        if (s) {
          state = BY_MARK[s[1]!]!;
          rest = rest.slice(s[0].length).trim();
        }
        goal.subs.push({ id: `${goal.id}.${goal.subs.length + 1}`, text: rest, state, line: n });
      }
    }
  }
  // After the mark a goal names its owner ("▶ Website owner", "○ Orders owner (after 2.1)") or says something about
  // itself ("⛔ needs the courier's details"); then the project's owner holds it. An owner can also lead a note:
  // "○ Website owner: after the card payments".
  const isOwner = (name: string | undefined) => Boolean(name) && (known.has(ownerWords(name).join(" ")) || /\bowner$/i.test(name!));
  for (const p of projects) {
    for (const g of p.goals) {
      const o = g._rest.match(/^([^(;:,`]+?)\s*(?:\(([^)]*)\))?$/);
      const lead = g._rest.match(/^([^(;:,`]+?):\s+(.+)$/);
      if (isOwner(o?.[1]?.trim())) {
        g.owner = o![1]!.trim();
        g.inherited = false;
        g.note = o![2]?.trim() || null;
      } else if (isOwner(lead?.[1]?.trim())) {
        g.owner = lead![1]!.trim();
        g.inherited = false;
        g.note = lead![2]!.trim();
      }
      // A note of items that each end in a mark is the goal's sub-lines: "Picker ✅ · Card payments ▶".
      const items = g.note && !g.subs.length ? g.note.split(/\s+·\s+/) : [];
      if (items.length && items.every((x) => /\s(✅|▶|○|⛔)$/.test(x))) {
        g.subs = items.map((x, k) => ({ id: `${g.id}.${k + 1}`, text: x.replace(/\s(✅|▶|○|⛔)$/, "").trim(), state: BY_MARK[x.slice(-1)] ?? null, line: g.line }));
        g.note = null;
      }
    }
    p.counts = countStates(p.goals);
  }
  out.projects = projects.map((p) => ({ ...p, goals: p.goals.map(({ _rest, ...g }) => (void _rest, g)) }));
  return out;
}

export function countStates(goals: Array<{ state: GoalState | null }>): Counts {
  const c: Counts = { done: 0, doing: 0, todo: 0, you: 0, none: 0, total: goals.length };
  for (const g of goals) c[g.state ?? "none"]++;
  return c;
}

/** The whole tree's counts: goals by their own mark, and the sub-lines marked ⛔ (they need you too). */
export function treeCounts(tree: GoalTree): Counts & { subsYou: number } {
  const goals = tree.projects.flatMap((p) => p.goals);
  return { ...countStates(goals), subsYou: goals.reduce((n, g) => n + g.subs.filter((s) => s.state === "you").length, 0) };
}

/** Every goal's title by id ("1.2" → "Delivery dates at checkout"), for a row's goal. */
export function goalTitles(tree: GoalTree | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of tree?.projects ?? []) {
    for (const g of p.goals) {
      out[g.id] = g.title;
      for (const s of g.subs) out[s.id] = s.text;
    }
  }
  return out;
}

/** HTML-escaped text. */
export const esc = (v: unknown): string =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** The inline markdown the files use: `code` and **bold**. Everything else is escaped. */
export function inline(text: unknown): string {
  return esc(text).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
}
