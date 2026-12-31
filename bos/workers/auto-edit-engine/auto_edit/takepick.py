"""Best take, by rules only (no AI bill). People repeat lines while filming: each take's words are split into lines at
real pauses, lines that say the same thing (in any take of the same filming step) are grouped, and each group keeps its
LAST clean, complete version. Then every kept line gets its cut points: in just before the first word, out where the
silence after the last word begins.

Creative Direction takes carry `step` (the filming step, one part of the reference: one take per step or several) and
`kept` (she pressed "Use this take"). Lines only group within their own step, steps play in order, and a take she
did not keep is never used. Camera-roll takes have no step: they are one pool, in upload order."""
from __future__ import annotations

import re
from difflib import SequenceMatcher

LINE_GAP = 0.35   # a word gap this long, confirmed as silence, ends a line
CUT_IN = 0.06     # cut in this far before the first word
OUT_MAX = 0.6     # the silence after the last word must start within this, else end a little after the word
OUT_PAD = 0.12
TAIL_WORDS = 3    # a false start this short at the end of a step's take is cut (the next step says it again)
FILLERS = {"um", "uh", "erm", "er", "ah", "hmm", "mm", "uhm"}
RESTART = {"sorry", "wait", "again", "oops", "scratch", "redo", "restart"}
_TOK = re.compile(r"[a-z0-9']+")


def tokens(text: str) -> list[str]:
    return [t.strip("'") for t in _TOK.findall(text.lower()) if t.strip("'") and t.strip("'") not in FILLERS]


def split_lines(words: list[dict], silences: list[tuple[float, float]], gap: float = LINE_GAP) -> list[dict]:
    """Lines of one take. A break needs both a word gap of `gap` and a measured silence inside it (Whisper's word
    times can be 0.1-0.3 s off, so the gap alone is not trusted), or sentence-ending punctuation plus any silence."""
    lines, cur = [], []

    def quiet(a: float, b: float, need: float) -> bool:
        return any(min(b, e) - max(a, s) >= need for s, e in silences)

    for i, w in enumerate(words):
        if cur:
            prev = cur[-1]
            g = w["s"] - prev["e"]
            if w.get("brk") or (g >= gap and quiet(prev["e"] - 0.15, w["s"] + 0.15, min(gap, 0.25))) or (
                    prev["w"].rstrip()[-1:] in ".?!" and g > 0.05 and quiet(prev["e"] - 0.1, w["s"] + 0.1, 0.08)):
                lines.append(cur)
                cur = []
        cur.append(w)
    if cur:
        lines.append(cur)
    out = []
    for ws in lines:
        text = " ".join(w["w"] for w in ws)
        out.append(dict(words=ws, start=ws[0]["s"], end=ws[-1]["e"], text=text, tokens=tokens(text),
                        prob=sum(w["p"] for w in ws) / len(ws)))
    return out


def same_line(a: list[str], b: list[str]) -> float:
    """How surely two lines are the same line said twice (0..1). A false start ("rent is cheaper the further out")
    counts as the same line as the full one."""
    if not a or not b:
        return 0.0
    if len(a) == 1 or len(b) == 1:
        return 1.0 if a == b else 0.0
    sm = SequenceMatcher(None, a, b, autojunk=False)
    m = sum(x.size for x in sm.get_matching_blocks())
    ratio = 2 * m / (len(a) + len(b))
    short = min(len(a), len(b))
    contain = m / short if short >= 3 else 0.0
    # the shorter one must also start the same way: a different line that shares a phrase is not a repeat
    starts = sm.find_longest_match(0, min(4, len(a)), 0, min(4, len(b))).size >= min(2, short)
    return max(ratio, contain if starts else 0.0)


def _restarted(line: dict, rep: list[str]) -> bool:
    return any(t in RESTART and t not in rep for t in line["tokens"])


def pick(takes: list[dict], match: float = 0.6) -> dict:
    """takes: [{id, order, step?, kept?, duration, words, silences}] -> {'lines': [...kept, in script order], 'groups': [...]}"""
    seq = []
    # a take she marked not kept ("Use this take" on another one) is never used, not even for a line only it has
    unkept = [tk for tk in takes if tk.get("kept") is False]
    for tk in sorted([t for t in takes if t.get("kept") is not False], key=lambda t: ((t.get("step") or 0), t["order"])):
        # words of an attempt she redid (wording.restarts marks them `drop`) are cut; a line always breaks where they were
        live, gap_ = [], False
        for w in tk["words"]:
            if w.get("drop"):
                gap_ = True
                continue
            live.append(dict(w, brk=True) if gap_ and live else w)
            gap_ = False
        for ln in split_lines(live, tk["silences"]):
            if not ln["tokens"] or all(t in RESTART for t in ln["tokens"]):
                continue  # only "um" or "sorry": nothing to keep
            seq.append(dict(ln, take=tk["id"], step=tk.get("step") or 0, kept=tk.get("kept") is not False,
                            take_end=tk["duration"], order=tk["order"]))
    groups: list[dict] = []
    for ln in seq:
        best, bs = None, 0.0
        for g in groups:
            if g["step"] != ln["step"]:
                continue
            s = same_line(g["rep"], ln["tokens"])
            if s > bs:
                best, bs = g, s
        if best is not None and bs >= match:
            best["members"].append(ln)
            if len(ln["tokens"]) > len(best["rep"]):
                best["rep"] = ln["tokens"]
        else:
            groups.append(dict(step=ln["step"], rep=ln["tokens"], members=[ln]))
    chosen = []
    for gi, g in enumerate(groups):
        full = len(g["rep"])
        for m in g["members"]:
            why = []
            if len(m["tokens"]) < 0.85 * full:
                why.append("incomplete")
            if _restarted(m, g["rep"]):
                why.append("restarted")
            if m["prob"] < 0.45:
                why.append("unclear")
            if m["take_end"] - m["end"] < 0.08:
                why.append("cut off by the end of the take")
            m["clean"], m["faults"] = not why, why
        pool = [m for m in g["members"] if m["clean"]]
        if pool and any(m["kept"] for m in pool):
            pool = [m for m in pool if m["kept"]]
        if pool:
            win = pool[-1]
            reason = f"last clean take of {len(g['members'])}" if len(g["members"]) > 1 else "said once"
        else:  # nothing clean: the most complete one, the latest of those
            win = max(g["members"], key=lambda m: (len(m["tokens"]), m["order"], m["start"]))
            reason = "no clean take, the most complete one (" + ", ".join(win["faults"]) + ")"
        g["winner"], g["reason"] = win, reason
        chosen.append(dict(win, group=gi, reason=reason, repeats=len(g["members"]),
                           dropped=[dict(take=m["take"], start=m["start"], text=m["text"], faults=m["faults"] or ["earlier take"])
                                    for m in g["members"] if m is not win]))
    order = script_order(groups, seq)
    chosen.sort(key=lambda c: (c["step"], order[c["group"]]))
    # a false start at the very end of a step's take ("Because..." then the take stops, and the next step's take starts
    # the sentence again): a few words with no clean take, cut off by the end of the take, while a later step exists
    last_step = max((c["step"] for c in chosen), default=0)
    last_of = {}
    for c in chosen:
        last_of[c["step"]] = c
    tails = [c for c in chosen if c["step"] < last_step and len([t for t in c["tokens"] if t not in RESTART]) <= TAIL_WORDS
             and ((not c["clean"] and "cut off by the end of the take" in c["faults"])
                  or (c is last_of[c["step"]] and (c["text"].rstrip().endswith("...") or c["text"].rstrip()[-1:] not in ".?!")))]
    for c in tails:
        c["reason"] = "a false start at the end of the take (the next step starts the sentence again): cut"
    chosen = [c for c in chosen if c not in tails]
    return dict(lines=chosen, groups=len(groups), said=len(seq), tails=tails,
                not_kept=[dict(take=tk["id"], step=tk.get("step"), seconds=round(tk["duration"], 2)) for tk in unkept])


def script_order(groups: list[dict], seq: list[dict]) -> dict[int, int]:
    """The order of the script, rebuilt from every take: inside a take, a line said before another comes before it.
    Ties (and the odd take that contradicts the rest) fall back to the order lines were first said. First-said alone is
    not enough: Whisper may glue "One," onto a false start, and that false start would then outrank the real "One"."""
    gid = {id(m): gi for gi, g in enumerate(groups) for m in g["members"]}
    after: dict[int, set[int]] = {gi: set() for gi in range(len(groups))}
    prev = None
    for ln in seq:
        g = gid[id(ln)]
        if prev is not None and prev[0] == (ln["take"], ln["step"]) and prev[1] != g:
            after[prev[1]].add(g)
        prev = ((ln["take"], ln["step"]), g)
    indeg = {g: 0 for g in after}
    for a in after.values():
        for b in a:
            indeg[b] += 1
    left, out = set(after), {}
    while left:
        ready = [g for g in left if indeg[g] == 0] or [min(left)]  # a contradiction: earliest first-said breaks it
        g = min(ready)
        out[g] = len(out)
        left.discard(g)
        for b in after[g]:
            indeg[b] -= 1
    return out


def quietest(env: list[float], lo: float, hi: float, near: float) -> float | None:
    """The quietest 10 ms between lo and hi (a breath, the gap between two words), ties going to the one nearest `near`."""
    a, b = int(max(0.0, lo) * 100), int(hi * 100)
    if not env or b - a < 1 or a >= len(env):
        return None
    seg = env[a:min(b, len(env))]
    k = min(range(len(seg)), key=lambda i: (round(seg[i] / 3), abs((a + i) / 100 - near)))
    return (a + k) / 100


def voice_onset(env: list[float], lo: float, hi: float, rel_db: float = 14.0, hold: int = 4) -> float | None:
    """Where speaker voice really starts between lo and hi: the first 10 ms over (her loudest there - rel_db), held 40 ms.
    Speech-to-text puts a take's first word at ~0 s even after half a second of silence or a breath."""
    a, b = int(max(0.0, lo) * 100), min(len(env), int(hi * 100))
    if b - a < hold:
        return None
    seg = env[a:b]
    thr = max(seg) - rel_db
    for i in range(len(seg) - hold + 1):
        if all(v > thr for v in seg[i:i + hold]):
            return (a + i) / 100
    return None


def cut_points(line: dict, take: dict) -> tuple[float, float]:
    """In: CUT_IN before the first word, moved to where the sound starts when a silence ends near it. Out: where the
    silence after the last word starts. Never into the take's next word."""
    sil = take["silences"]
    ws, we = line["words"][0]["s"], line["words"][-1]["e"]
    others = [w for w in take["words"] if w["e"] <= ws - 1e-3]
    after = [w for w in take["words"] if w["s"] >= we + 1e-3]
    lo = others[-1]["e"] + 0.02 if others else 0.0
    ends = [e for s, e in sil if ws - 0.35 <= e <= ws + 0.2]
    a = (min(ends, key=lambda e: abs(e - ws)) if ends else ws) - CUT_IN
    a = max(lo, min(a, ws - 0.02), 0.0)
    starts = [s for s, e in sil if we - 0.08 <= s <= we + OUT_MAX]
    b = min(starts) if starts else we + OUT_PAD
    b = max(b, we + 0.03)
    if after:
        b = min(b, after[0]["s"] - 0.02)
    env = take.get("env") or []
    # snap both cuts to the quietest moment in reach, so no cut ever lands inside a word
    if env:
        qa = quietest(env, max(lo, ws - 0.25), ws - 0.01, ws - CUT_IN)
        if qa is not None:
            a = max(lo, qa)
        hi = min(after[0]["s"] - 0.01 if after else we + OUT_MAX, we + OUT_MAX)
        qb = quietest(env, we + 0.03, hi, b)
        if qb is not None:
            b = qb
    b = min(b, take["duration"])
    return round(a, 3), round(max(b, a + 0.1), 3)
