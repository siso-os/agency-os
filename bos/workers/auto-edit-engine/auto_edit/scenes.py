"""Reference layouts -> designed scenes for the stage (stage/stage.js), timed on spoken words.

Each placed layout (restyle.place) is matched to a scene by what the reference shows in it (the text read off its
frames): a tool card, an app studio, a chat, agents picking takes, waveforms being cut, an export, the add-ons list,
label pills, the plugin + comment call to action, or a plain panel. The scene's content comes from the reference's
text with her names swapped in (adapt.py), and every element comes in on the word she says it on (or spread evenly
when she never says it). Every element entrance is also a sound hit: the hit's time is the element's first visible
frame, so the sound starts on the frame the picture changes (sfx.py lays them, proof measures them)."""
from __future__ import annotations

import math
import re

from . import adapt as AD
from . import restyle as RS
from . import visual as VI
from . import wording as WD
from .media import FPS

SPLIT_Y, FULL_Y = 767, 1920
WIPE = 0.34
CARD_RECT = dict(x=70, y=260, w=940, h=296)
HIT_GAP = 0.12           # two hits closer than this: keep the stronger one
RANK = {"whoosh": 0, "ding": 1, "pop": 2, "snip": 2, "click": 3, "tick": 3}


def snap(t: float) -> float:
    """On the frame grid: the element's first visible frame is exactly this time."""
    return round(round(t * FPS) / FPS, 4)


def first_frame(t: float) -> float:
    """The first frame that shows an element whose entrance starts at t (stage.js shows it from the frame at or after t)."""
    return round(math.ceil(t * FPS - 0.25) / FPS, 4)  # times are stored rounded: a quarter frame of slack, as stage.js


class Words:
    def __init__(self, words: list[dict]):
        self.w = words

    def at(self, keys, a: float, b: float, after: float | None = None, lead: float = 0.04) -> float | None:
        """When she first says one of `keys` inside [a, b) (after `after`), a moment before the word."""
        ks = {k.lower() for k in keys}
        for w in self.w:
            if w["t0"] < a - 0.05 or w["t0"] >= b:
                continue
            if after is not None and w["t0"] - lead <= after + 1e-3:
                continue
            n = WD.norm(w["text"])
            if n in ks or any(n.startswith(k) for k in ks if len(k) >= 5):
                return max(a, w["t0"] - lead)
        return None

    def text(self, a: float, b: float) -> list[dict]:
        return [w for w in self.w if a - 0.05 <= w["t0"] < b]


PCT = r"\W*\d{1,3}\s?%\W*"
DASH = r"earnings|payout|chargebacks|referrals|last \d+ days|gross"
NOTICE = r"won.?t get much reach|isn.?t being shown|can.?t be shown|not eligible|limited reach|restricted|violat|try again later"


def archetype(layout: str, text: list[str], ref_words: str = "") -> str:
    j = " | ".join(text).lower()
    w = ref_words.lower()
    if re.search(r"suspended|confirm that it|precaution", j):
        return "alert"
    pct = [t for t in text if re.fullmatch(PCT, t.strip())]
    if len(pct) >= 2 and len(pct) >= len(text) - 1 and not re.search(r"posts|followers|following", j):
        return "pyramid"  # 15% / 30% / 45%: the rank ladder, each tier a percentage
    caps = sum(1 for t in text if re.fullmatch(r"\W*[A-Z]{3,}\W*", t.strip()))
    if re.search(DASH, j) and (caps >= 2 or re.search(r"\$\s?\d", j)):
        return "dashboard"  # the earnings / stats screenshot: tabs, Earnings, a $ figure, a chart
    if layout == "text":
        numbered = sum(1 for t in text if re.match(r"^\W*\d{1,2}\W", t.strip()))
        if numbered >= 2:
            return "outline"  # numbered headings with no card behind them, filling in
        if "comment" in j and len(text) <= 3:
            return "cta"  # "Comment „WM" under this video" on a coloured box
        if len(text) <= 2 and len(j.split()) <= 7:
            return "banner"  # one line on a coloured box: a section's name
        return "panel"
    if layout in ("card", "split", "screen") and re.search(NOTICE, j):
        return "notice"  # the app's own warning ("This trial reel won't get much reach"): a designed dialog, its words
    if layout == "card" and "comment" in j:
        return "keyword"
    if layout in ("screen", "split") and sum(k in j for k in ("posts", "followers", "following")) >= 2:
        return "profile"
    if layout == "card" and sum(k in j for k in ("posts", "followers", "following")) >= 2:
        return "profilecard"  # a profile screenshot over the speaker: a designed profile card, the part she names ringed
    if layout == "card" and len(list_rows(text)) >= LIST_MIN:
        return "steps"   # a list the speaker reads out ("Mirror the video", "Speed to 1.1x", ...): numbered rows
    if layout in ("screen", "split") and "phone" in w and re.search(r"prox|vpn|farm", w):
        return "phones"
    if layout == "card":
        return "toolcard"
    if layout == "chips":
        return "chips"
    if re.search(r"agent \d", j):
        return "agents"
    if "comment" in j or "plugin" in j or "setup guide" in j:
        return "plugin"
    if re.search(r"\.mp4|export", j):
        return "export"
    if re.search(r"message|\?", j) and layout == "split":
        return "chat"
    if all(k in j for k in ("captions", "music")) or "animations" in j and "word" in j:
        return "addons"
    if sum(k in j for k in ("cut", "sound", "captions", "render", "animation")) >= 3:
        return "studio"
    return "panel"


def _even(a: float, b: float, n: int, k: int, lo: float = 0.35, span: float = 0.7) -> float:
    return a + lo + (b - a - lo) * span * k / max(1, n)


def _clean_file(t: str) -> str:
    t = re.sub(r"^\W*[A-Za-z0-9]\s+(?=[A-Z])", "", t.strip())
    return re.sub(r"\s*[•·]\s*", " · ", t).strip()


def build(placed: dict, recipe: dict, words: list[dict], gloss: list[str], subs: dict[str, str], D: float,
          handle: str = "@creator", raw: dict | None = None, retry: dict | None = None, ladders: list[dict] | None = None) -> dict:
    """-> {scenes: [...], boundary: [...], hits: [{t, sound, key, why}]}
    retry: {reference layout start: scene kind} from the gap check (refcheck.retry_plan): those reference panels are
    placed as that kind even where the usual rule leaves them out, and fall back to the plain panel (its own words, rows
    ticking in) where that kind still cannot be filled. Such scenes carry retry: true.
    ladders: the reference's rank pyramid as it builds, on her timeline (talk.ladder_times): one pyramid scene per time it is
    on screen, each with one more tier filled, in place of the one complete pyramid the layout reader would give."""
    retry = {round(float(k), 2): v for k, v in (retry or {}).items()}
    W = Words(words)
    by_start = {round(e["start"], 2): e for e in recipe.get("events", [])}
    lays = [x for x in placed["layouts"]]
    main = [x for x in lays if x["layout"] != "chips"]
    scenes, hits = [], []

    def hit(t, sound, key, why):
        if t is not None:
            hits.append(dict(t=first_frame(t), sound=sound, key=key, why=why))

    tool_names = [n for n, _ in AD.names_said(words, gloss, subs) if AD.term(n)["mark"] != "mono" or n in subs.values()]
    main_tool = AD.term(tool_names[0]) if tool_names else AD.term(AD.apply_subs("Claude", subs) if "Claude" in gloss else (gloss[0] if gloss else "Studio"))
    prev = None
    for i, L in enumerate(lays):
        lay = L["layout"]
        if lay == "speaker":
            prev = None if lay == "speaker" else prev
            continue
        ev = by_start.get(round(L["ref_start"], 2)) or {}
        text = [AD.apply_subs(t, subs) for t in RS.clean_text(ev.get("text") or [])]
        kind = archetype(lay, text, L.get("ref_words") or ev.get("words") or "")
        forced = retry.get(round(L["ref_start"], 2))
        if forced:
            kind = forced
        if kind == "pyramid" and ladders:
            continue  # the pyramid comes from the ladder pass below, built up a tier at a time
        a, b = snap(L["start"]), snap(L["end"])
        sid = f"s{len(scenes) + 1}"
        sp = dict(id=sid, kind=kind, layout=lay, start=a, end=b, data={}, els=[], ref=L["ref_start"])
        if forced:
            sp["retry"] = True
        if ev.get("box"):  # the reference's pop-up: where it sat beside the face (stage.js keeps it off speaker face)
            sp["refBox"], sp["refFace"] = ev["box"], ev.get("face")
        said = W.text(a, b)
        if kind == "profilecard":
            nxt = next((x["start"] for x in lays[i + 1:] if x["layout"] not in ("speaker", "chips")), D)
            d = profile_card(W, words, a, b, min(nxt, D), handle, gloss, subs)
            if d is None and not forced:
                continue  # nothing of it is named: no card (never an empty one)
            if d is None:
                kind = sp["kind"] = "panel"  # the gap check asked for it: its own words on the plain panel
        if kind == "profilecard":
            sp["end"] = b = snap(d.pop("end"))
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:card", "the profile card drops in")
            for k, part in enumerate(d["parts"]):
                hit(part["on"], "pop", f"{sid}:ring{k}", f"the {part['part']} is ringed as she names it")
            if d.get("rankAt") is not None:
                hit(d["rankAt"], "ding", f"{sid}:rank", f"\"top {d['rank']}\" stamps on as she says it")
            scenes.append(sp)
            prev = sp
            continue
        if kind == "steps":
            d = steps(W, words, ev.get("text") or [], a, b, D, subs, raw_words=(L.get("ref_words") or ev.get("words") or ""))
            if d is None:
                # she reads out too little of it: not a list of hers (the old rule below), or on a retry its rows on the panel
                kind = sp["kind"] = "panel" if forced else "toolcard"
            else:
                sp["end"] = b = snap(d.pop("end"))
                sp["data"] = d
                hit(a, "whoosh", f"{sid}:card", "the list drops in")
                for k, r in enumerate(d["rows"]):
                    hit(r["on"], "tick", f"{sid}:row{k}", f"step {r['n']} ({r['label']}) comes in as she says it")
                if d.get("statsOn") is not None:
                    hit(d["statsOn"], "whoosh", f"{sid}:stats", "the list turns into her numbers")
                    for k, st in enumerate(d["stats"]):
                        hit(st["on"], "ding", f"{sid}:stat{k}", f"{st['value']} counts up as she says it")
                scenes.append(sp)
                prev = sp
                continue
        if kind == "notice":
            d = notice(ev.get("text") or [], a)
            sp["data"] = d
            hit(d["inAt"], "whoosh", f"{sid}:card", "the app's warning pops up")
            scenes.append(sp)
            prev = sp
            continue
        if kind == "toolcard" and not [n for n, _ in AD.names_said(said, gloss, subs)]:
            continue  # a card with nothing she names on it would be empty: no card (the reference's look stays in the cut)
        if kind == "chips":
            heard = {x for w in list(words) + [dict(text=t) for t in (L.get("ref_words") or "").split()] for x in _toks(w["text"])}
            keep = [t for t in (L.get("items") or []) if _toks(t) and set(_toks(t)) <= heard]
            if not keep and forced:  # the gap check asked for them: the labels the reference shows that read as words
                keep = [t for t in (L.get("items") or text) if VI.legible(t, 1.0)][:4]
            L = dict(L, items=keep)
            if not L["items"]:
                continue  # OCR that nobody says ("AFO/") is not a label: no chips
        if kind == "toolcard":
            terms = []
            for n, t0 in AD.names_said(said, gloss, subs):
                if n.lower() not in {x[0].lower() for x in terms}:
                    terms.append((n, snap(max(a + 0.3, t0 - 0.04))))
            terms = terms[:2]
            app = W.at(["app", "apps", "editor", "premiere", "capcut", "software"], a, b, after=terms[0][1] + 0.3 if terms else a + 0.3)
            if terms and len(terms) > 1 and app and app > terms[1][1] - 0.4:
                app = None
            ppl_off = app if app else (terms[1][1] if len(terms) > 1 else None)
            els = [dict(type="people", on=a, off=snap(ppl_off) if ppl_off else None,
                        moves=[dict(t=a, pos="c")] + ([dict(t=terms[0][1], pos="l")] if terms else []))]
            hit(a, "whoosh", f"{sid}:card", "the card drops in")
            if terms:
                t1 = terms[0][1]
                t2 = terms[1][1] if len(terms) > 1 else None
                els.append(dict(type="arrow", on=t1, off=t2, moves=[dict(t=t1, pos="c")]))
                els.append(dict(type="tile", term=AD.term(terms[0][0]), on=t1, off=t2, moves=[dict(t=t1, pos="r")]))
                hit(t1, "pop", f"{sid}:el{len(els) - 1}", f"the {terms[0][0]} tile pops in as she says it")
                if app:
                    app = snap(app)
                    els.append(dict(type="editor", on=app, off=t2, moves=[dict(t=app, pos="l")]))
                    hit(app, "pop", f"{sid}:el{len(els) - 1}", "an editing app takes the people's place")
                if t2:
                    els.append(dict(type="tile", term=AD.term(terms[1][0]), on=t2, off=None, moves=[dict(t=t2, pos="c")]))
                    hit(t2, "pop", f"{sid}:el{len(els) - 1}", f"the {terms[1][0]} tile takes the middle as she says it")
            sp["els"] = els
        elif kind == "studio":
            rows = []
            for r in (L.get("items") or [])[:5]:
                lab, _, sub = AD.apply_subs(r, subs).partition(" · ")
                rows.append(dict(label=lab, sub=sub))
            rv = L.get("reveals") or []
            for k, r in enumerate(rows):
                r["on"] = snap(max(a + 0.38 + 0.2 * k, rv[k] if k < len(rv) else _even(a, b, len(rows), k)))
            for k in range(1, len(rows)):
                rows[k]["on"] = snap(max(rows[k]["on"], rows[k - 1]["on"] + 0.2))
            title = AD.apply_subs(L.get("title") or "Studio", subs)
            fon = W.at(["video", "production", "software", "whole"], a, b) or a + 0.6
            sp["data"] = dict(title=title, tool=main_tool, rows=rows, facesOn=snap(max(a + 0.45, fon)), waveOn=snap(max(a + 0.7, fon + 0.3)), takes=9)
            if prev and prev["kind"] == "toolcard" and abs(prev["end"] - a) < 0.05:
                sp["from"] = dict(CARD_RECT)
            hit(a, "whoosh", f"{sid}:win", "the app window opens")
            for k, r in enumerate(rows):
                hit(r["on"], "tick", f"{sid}:row{k}", f"the {r['label']} row comes in")
            hit(sp["data"]["facesOn"], "pop", f"{sid}:faces", "raw takes line up")
        elif kind == "chat":
            ask = next((t for t in text if t.endswith("?")), "What are we making today?")
            file = next((_clean_file(t) for t in text if re.search(r"\.(mov|mp4)", t, re.I) and "·" in _clean_file(t)), None) \
                or next((_clean_file(t) for t in text if re.search(r"\.(mov|mp4)", t, re.I)), "IMG_4821.MOV · 07:12 · 2,1 GB")
            if raw:  # her own footage: its name, length and size
                m, sec = divmod(int(round(raw["seconds"])), 60)
                gb = raw["bytes"] / 1e9
                size = f"{gb:.1f} GB".replace(".", ",") if gb >= 1 else f"{raw['bytes'] / 1e6:.0f} MB"
                file = f"{raw['name']} · {m:02d}:{sec:02d} · {size}"
            fname = file.split(" · ")[0]
            typed = max((t for t in text if t[:1].islower() and len(t.split()) >= 3), key=len, default="cut it like my last reel")
            ph = next((t for t in text if t.lower().startswith("message")), f"Message {main_tool['label']}")
            d = dict(ask=ask, file=file, fileName=fname, typed=typed, placeholder=ph, tool=main_tool, askOn=a, inputOn=snap(a + 0.12))
            d["fileOn"] = snap(W.at(["file", "raw", "footage", "clip", "video"], a, b, after=a + 0.25) or a + 0.6)
            to = W.at(["tell", "how", "explain"], a, b, after=d["fileOn"] + 0.2) or snap(d["fileOn"] + 0.5)
            toff = W.at(["look", "like", "style"], a, b, after=to + 0.4) or to + 1.4
            d["typeOn"], d["typeOff"] = snap(to), snap(max(to + 0.8, min(toff + 0.2, to + 2.2)))
            d["thumbsOn"] = snap(W.at(["example", "examples", "inspiration", "reference"], a, b, after=d["typeOff"] - 0.6) or d["typeOff"] + 0.4)
            send = W.at(["once", "send", "done", "careful"], a, b, after=d["thumbsOn"] + 0.6)
            d["sendAt"] = snap(min(send if send else b - 0.8, b - 0.5))
            if d["sendAt"] <= d["thumbsOn"] + 0.3:
                d["sendAt"] = None
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:head", "the chat slides in")
            hit(d["fileOn"], "pop", f"{sid}:chip", "her file drops into the chat")
            hit(d["thumbsOn"], "pop", f"{sid}:thumb0", "the example reels attach")
            hit(d["sendAt"], "click", f"{sid}:sent", "send: her message goes up")
        elif kind in ("agents",):
            agents = []
            for r in (L.get("items") or []):
                m = re.match(r"(Agent \d)\s*·\s*(.+)", r)
                if m:
                    agents.append(dict(name=m.group(1), role=m.group(2)))
            agents = agents[:3] or [dict(name=f"Agent {k + 1}", role=x) for k, x in enumerate(("Takes", "Speech", "Cut"))]
            durs = [t for t in RS.clean_text(ev.get("text") or []) if re.fullmatch(r"\d:\d\d\.\d", t)]
            durs += [t for t in re.findall(r"\d:\d\d\.\d", " ".join(ev.get("text") or [])) if t not in durs]
            fill = ["0:06.8", "0:07.2", "0:06.4", "0:05.1", "0:05.9", "0:05.3", "0:04.2", "0:04.6", "0:03.9"]
            durs = (durs + fill[len(durs):])[:9]
            cut_t = W.at(["stumblers", "stumbles", "stumbler", "pauses", "mistakes", "silences"], a, b, after=a + 1.5)
            end_agents = snap(cut_t) if cut_t and cut_t < b - 1.0 else b
            first = W.at(["fitting", "takes", "best", "fit"], a, end_agents, after=a + 0.3) or a + 0.7
            lines = []
            for r in range(3):
                lines.append(dict(label=f"Line {r + 1}", takes=durs[r * 3:r * 3 + 3], on=snap(max(a + 0.4, first) + r * 0.28), best=[1, 0, 2][r]))
            scan_on = snap(lines[-1]["on"] + 0.35)
            scan_off = W.at(["entire", "recording", "whole"], a, end_agents, after=scan_on + 0.6) or scan_on + 1.4
            scan_off = snap(min(scan_off, end_agents - 0.4))
            for r, ln in enumerate(lines):
                ln["pickAt"] = snap(scan_off + r * 0.22)
            sp["end"] = end_agents
            sp["data"] = dict(agents=agents, lines=lines, tool=main_tool, agentsOn=a, scanOn=scan_on, scanOff=scan_off)
            hit(a, "whoosh", f"{sid}:agent0", "the agents come in")
            for r, ln in enumerate(lines):
                hit(ln["on"], "pop", f"{sid}:line{r}", f"line {r + 1}'s takes line up")
            for r, ln in enumerate(lines):
                hit(ln["pickAt"], "tick", f"{sid}:pick{r}", f"the best take of line {r + 1} is ticked")
            if end_agents < b:
                scenes.append(sp)
                sid = f"s{len(scenes) + 1}"
                cuts = []
                keys = ["stumblers", "stumbles", "stumbler", "pauses", "dumb", "mistakes", "silences", "bad"]
                after = end_agents - 0.1
                xs = [(0, 0.22), (1, 0.48), (0, 0.66), (2, 0.18), (2, 0.6)]
                while len(cuts) < 4:
                    t = W.at(keys, end_agents - 0.1, b, after=after)
                    if t is None:
                        break
                    row, x = xs[len(cuts)]
                    cuts.append(dict(row=row, x=x, w=0.12, on=snap(max(t, end_agents + 0.25 + 0.3 * len(cuts)))))
                    after = t + 0.2
                if not cuts:
                    cuts = [dict(row=r, x=x, w=0.12, on=snap(end_agents + 0.4 + 0.5 * k)) for k, (r, x) in enumerate(xs[:3])]
                sp = dict(id=sid, kind="waves", layout="screen", start=end_agents, end=b, data=dict(cuts=cuts), els=[])
                hit(end_agents, "whoosh", f"{sid}:panel", "the waveforms swap in")
                for k, c in enumerate(cuts):
                    hit(c["on"], "snip", f"{sid}:cut{k}", "a cut lands on what she names")
        elif kind == "export":
            fout = next((t for t in text if t.lower().endswith(".mp4")), "Reel_final.mp4")
            m, s = divmod(int(round(D)), 60)
            d = dict(fileOut=fout, meta=f"{m}:{s:02d} · 1080 × 1920", clipsOn=a, phoneOn=snap(a + 0.15))
            merge = W.at(["one", "together", "into"], a, b, after=a + 0.4)
            d["mergeAt"] = snap(merge) if merge else snap(a + 0.9)
            fa = W.at(["after", "edit", "finished", "then"], a, b, after=d["mergeAt"] + 0.6)
            d["fileAt"] = snap(fa) if fa else snap(d["mergeAt"] + 1.2)
            ex = W.at(["export", "exported", "download"], a, b, after=d["fileAt"] + 0.5)
            d["exportAt"] = snap(ex) if ex else snap(min(b - 1.2, d["fileAt"] + 2.0))
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:clip0", "raw takes come in")
            hit(d["mergeAt"], "whoosh", f"{sid}:clip0", "the takes fly into one video")
            hit(d["fileAt"] + 0.22, "pop", f"{sid}:info", "the finished file appears")
            hit(d["exportAt"], "click", f"{sid}:btn", "Export is pressed")
            hit(d["exportAt"] + 0.7, "ding", f"{sid}:done", "exported")
        elif kind == "addons":
            labels = [r for r in (L.get("items") or []) if r.lower() in ("captions", "music", "animations", "subtitles", "sound", "effects")]
            labels = labels[:3] or ["Captions", "Music", "Animations"]
            rv = L.get("reveals") or RS._reveals(labels, said, a, b)
            rows = [dict(label=AD.apply_subs(lab, subs), on=snap(max(a + 0.5 + 0.25 * k, rv[k] if k < len(rv) else _even(a, b, 3, k)))) for k, lab in enumerate(labels)]
            for k in range(1, len(rows)):
                rows[k]["on"] = snap(max(rows[k]["on"], rows[k - 1]["on"] + 0.3))
            wb = [t for t in text if t.lower().startswith("word")]
            d = dict(rows=rows, capA="word by", capB="word", capOn=snap(a + 0.4))
            mus = next((r for r in rows if r["label"].lower() in ("music", "sound")), None)
            ani = next((r for r in rows if r["label"].lower().startswith("anim") or r["label"].lower() == "effects"), None)
            d["chipOn"] = snap(mus["on"] + 0.1) if mus else None
            d["chartOn"] = snap(ani["on"] + 0.1) if ani else None
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:phone", "the phone and the list come in")
            for k, r in enumerate(rows):
                hit(r["on"], "tick", f"{sid}:row{k}", f"{r['label']} is ticked as she says it")
            hit(d["chipOn"], "pop", f"{sid}:chip", "music lands on the phone")
            hit(d["chartOn"], "pop", f"{sid}:chart", "an animation sticker lands on the phone")
        elif kind == "chips":
            labels = [re.sub(r"\s*[®©•·]\s*$", "", t).strip() for t in (L.get("items") or [])][:4]
            rv = L.get("reveals") or []
            items = [dict(label=lab, on=snap(max(a + 0.2 + 0.3 * k, rv[k] if k < len(rv) else a + 0.2 + 0.3 * k))) for k, lab in enumerate(labels)]
            for k in range(1, len(items)):
                items[k]["on"] = snap(max(items[k]["on"], items[k - 1]["on"] + 0.25))
            sp["data"] = dict(items=items)
            hit(a, "click", f"{sid}:corner0", "camera-frame corners snap on")
            for k, it in enumerate(items):
                hit(it["on"], "pop", f"{sid}:pill{k}", f"the {it['label']} pill pops on")
        elif kind == "plugin":
            plugin = next((t for t in text if "plugin" in t.lower()), "Plugin")
            guide = next((t for t in text if "guide" in t.lower()), "Setup guide")
            plugin = re.sub(r"^\W*\w?\s+(?=Plugin)", "", plugin)
            guide = re.sub(r"^\W*:?\w?\s+(?=Setup)", "", guide)
            d = dict(plugin=plugin, guide=guide, handle=handle)
            d["pluginOn"] = snap(W.at(["plugin"], a, b) or a + 0.1)
            d["guideOn"] = snap(W.at(["guide"], a, b, after=d["pluginOn"] + 0.3) or d["pluginOn"] + 0.8)
            st = W.at(["step"], a, b, after=d["guideOn"] + 0.2)
            d["stepsOn"] = snap(st) if st else None
            # "comment the word X" (or a mishearing like "call it the word X"): the comments sheet comes up on "comment", else on "word"
            sh = W.at(["comment", "comments"], a, b, after=d["guideOn"] + 0.4) or W.at(["word"], a, b, after=d["guideOn"] + 0.4)
            d["sheetAt"] = snap(sh) if sh else None
            kw = None
            for k, w in enumerate(said):
                if WD.norm(w["text"]) == "word" and k + 1 < len(said):
                    kw = re.sub(r"[^\w]", "", said[k + 1]["text"])
                    break
            if not kw:
                kw = next((t for t in text if t.istitle() and len(t.split()) == 1 and t.lower() not in ("comments", "reply", "follow", "plugin")), main_tool["label"])
            d["keyword"] = AD.apply_subs(kw[:1].upper() + kw[1:], subs)
            rp = W.at(["send", "sent", "over"], a, b, after=(d["sheetAt"] or a) + 0.4) if d["sheetAt"] else None
            d["replyAt"] = snap(rp) if rp else None
            lk = W.at(["follow"], a, b, after=(d["replyAt"] or d["sheetAt"] or a) + 0.2) if d["sheetAt"] else None
            d["likeAt"] = snap(lk) if lk else None
            sp["data"] = d
            if abs(d["pluginOn"] - a) > HIT_GAP:
                hit(a, "whoosh", None, "the plate comes down")
            hit(d["pluginOn"], "pop", f"{sid}:plug", "the plugin card pops in")
            hit(d["guideOn"], "pop", f"{sid}:guide", "the setup guide pops in")
            hit(d["stepsOn"], "tick", f"{sid}:st0", "the three steps light up")
            hit(d["sheetAt"], "whoosh", f"{sid}:sheet", "the comments slide up")
            hit(d["replyAt"], "ding", f"{sid}:rep", "the auto-reply lands: sent")
            hit(d["likeAt"], "pop", f"{sid}:hrt", "the comment gets a like")
        elif kind == "alert":
            # the platform's "we suspended your account" pop-up, dropped over the speaker (read off the reference)
            head = [t for t in text if not re.search(r"suspend|precaution", t.lower())][:2]
            d = dict(title=" ".join(head) or "Confirm that it's you", body="We've suspended your account as a precaution.",
                     button="Continue", handle=handle, inAt=snap(a + 0.04))
            sp["data"] = d
            hit(d["inAt"], "whoosh", f"{sid}:card", "the pop-up drops in")
        elif kind == "keyword":
            # "comment: X" header at the top: the reference's keyword, coming in when he says "comment"
            m = next((re.search(r"comment\W*[\u201e\u201c\"']?\s*([A-Za-z0-9]+)", t, re.I) for t in text if "comment" in t.lower()), None)
            kw = (m.group(1) if m else "") or main_tool["label"]
            said_kw = next((re.sub(r"[^\w]", "", said[k + 1]["text"]) for k, w in enumerate(said[:-1]) if WD.norm(w["text"]) == "word"), None)
            # the reference holds the header over the whole call to action: up with the scene, or on "comment" said right away
            # where he spells his keyword out ("B-A-N-D-S") that is the keyword: the DM automation has to match what he
            # says, and a spelled word is the one thing Whisper cannot hear as a different word
            ref_kw, kw = kw, spelled_word(said) or kw
            on = W.at(["comment"], a, min(b, a + 1.5)) or a + 0.04
            d = dict(keyword=kw.upper(), refKeyword=ref_kw.upper(), said=said_kw, onAt=snap(max(a, on)))
            sp["data"] = d
            hit(d["onAt"], "pop", f"{sid}:kw", f"the comment keyword {kw.upper()} pops on")
        elif kind == "profile":
            # the reference's grey profile mock: its parts go red as he names what gets flagged (state carries over every
            # profile scene: the times are where HE says it anywhere in the reel; a part named before this scene is shown done)
            def first(keys, after=None):
                return W.at(keys, 0.0, D, after=after)
            lk = first(["link", "links", "linktree", "beacons"])
            fl = first(["flagged", "flag"], after=lk)
            pr = first(["provider", "providers"], after=fl)
            d = dict(handle=handle, stats=[t for t in ("Posts", "Followers", "Following") if t.lower() in " ".join(text).lower()] or ["Posts", "Followers", "Following"],
                     emojiAt=first(["emoji", "emojis"]), linksAt=lk, brands=_brands(words), flagAt=fl,
                     hlAt=first(["highlights", "highlight"]), newAt=first(["new"], after=pr - 1.5 if pr else None) if pr else None,
                     customAt=first(["custom"]))
            for k in ("emojiAt", "linksAt", "flagAt", "hlAt", "newAt", "customAt"):
                d[k] = snap(d[k]) if d[k] is not None else None
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:win", "the profile comes in")
            for k, snd, why in (("emojiAt", "snip", "the emojis in the bio go red"), ("linksAt", "pop", "the link providers pop in"),
                                ("flagAt", "snip", "the links get flagged red"), ("hlAt", "pop", "the highlights come in, flagged"),
                                ("newAt", "pop", "a new provider pill, ticked"), ("customAt", "pop", "the custom link pill")):
                if d[k] is not None and a + 0.2 <= d[k] < b - 0.1:
                    hit(d[k], snd, f"{sid}:{k[:-2]}", why)
        elif kind == "phones":
            # one account per phone, then what to stay away from: each part on the word he says it on
            ph = W.at(["phone"], a, b) or a + 0.3
            items = [("shield", "Proxies", W.at(["proxies", "proxy"], a, b, after=ph)), ("globe", "VPNs", W.at(["vpns", "vpn"], a, b, after=ph)),
                     ("grid", "Phone farms", W.at(["farms", "farm", "firms"], a, b, after=ph))]
            items = [dict(icon=ic, label=lb, on=snap(t if t is not None else _even(a, b, 3, k, lo=1.4))) for k, (ic, lb, t) in enumerate(items)]
            last = max(it["on"] for it in items)
            bad = W.at(["fuck", "crazy", "ruin", "kill"], a, b, after=last + 0.2)
            no = bad if bad is not None else (last + 0.6 if last + 0.6 < b - 0.3 else None)
            d = dict(phonesAt=snap(max(a + 0.2, ph)), items=items, noAt=snap(no) if no is not None else None)
            sp["data"] = d
            hit(a, "whoosh", None, "the plate comes down")
            hit(d["phonesAt"], "pop", f"{sid}:phones", "two phones, one account each")
            for k, it in enumerate(items):
                hit(it["on"], "tick", f"{sid}:it{k}", f"{it['label']} comes in")
            hit(d["noAt"], "snip", f"{sid}:no", "struck through: stay away")
        elif kind == "pyramid":
            d = pyramid(W, ev.get("text") or text, a, b, L.get("ref_words") or ev.get("words") or "")
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:card", "the rank pyramid drops in")
            for k, tier in enumerate(d["tiers"]):
                if tier.get("on") is not None:
                    hit(tier["on"], "pop", f"{sid}:tier{k}", f"the {tier['pct']}% tier lights up as she says it")
        elif kind == "dashboard":
            d = dashboard(W, said, [AD.apply_subs(t, subs) for t in (ev.get("text") or text)], a, b, handle)
            sp["data"] = d
            hit(a, "whoosh", f"{sid}:card", "the stats screenshot comes in")
            hit(d["figureOn"], "ding", f"{sid}:figure", f"{d['figure']} counts up as she says it")
            hit(d["chartOn"], "pop", f"{sid}:chart", "the chart draws")
        elif kind == "outline":
            d = outline(W, words, ev.get("text") or text, a, b, subs)
            sp["data"] = d
            for k, hd in enumerate(d["heads"]):
                hit(hd["on"], "pop", f"{sid}:head{k}", f"{hd['n']}. {hd['label']} fills in as she reaches it")
                for m, pt in enumerate(hd["points"]):
                    hit(pt["on"], "tick", f"{sid}:pt{k}_{m}", f"\"{pt['label']}\" pops under it")
        elif kind == "banner":
            line = AD.apply_subs(" ".join(_dedupe(text)[:2]) or (L.get("items") or ["Step"])[0], subs)
            d = dict(line=line, colour=ev.get("colour"), onAt=a, top=_top(ev, 300))
            sp["data"] = d
            hit(a, "pop", f"{sid}:box", f"the banner \"{line}\" pops on")
        elif kind == "cta":
            d = cta(W, said, text, a, b, ev.get("colour"), main_tool["label"], subs)
            d["top"] = _top(ev, 300)
            sp["data"] = d
            hit(d["onAt"], "pop", f"{sid}:box", f"the comment box ({d['keyword']}) pops on")
        else:
            rows = [dict(label=AD.apply_subs(r, subs)) for r in (L.get("items") or text)[:5]]
            rv = L.get("reveals") or []
            for k, r in enumerate(rows):
                r["on"] = snap(max(a + 0.4 + 0.2 * k, rv[k] if k < len(rv) else _even(a, b, len(rows), k)))
            sp["data"] = dict(title=AD.apply_subs(L.get("title") or "", subs), rows=rows, tool=main_tool)
            hit(a, "whoosh", f"{sid}:win", "the panel comes in")
            for k, r in enumerate(rows):
                hit(r["on"], "tick", f"{sid}:row{k}", "a row comes in")
        scenes.append(sp)
        prev = sp
    for k, sp in enumerate(pyramid_steps(ladders or [], D, len(scenes))):
        scenes.append(sp)
        hit(sp["start"], "whoosh", f"{sp['id']}:card", "the rank pyramid comes back")
        hit(sp["data"]["tiers"][sp["data"]["newTier"]]["on"], "pop", f"{sp['id']}:tier", f"the {sp['data']['pct']}% tier fills in as she says it")
    # chips never share the screen with another scene (a card that waits for her number still holds it): two things
    # stacked at the top read as clutter, and the card already says it
    # (on a retry the labels the gap check asked for stay, and a card still up from before ends where they come in)
    for c in scenes:
        if c["kind"] == "chips" and c.get("retry"):
            for o in scenes:
                if o is not c and o["kind"] != "chips" and o["start"] < c["start"] - 0.5 and c["start"] < o["end"]:
                    o["end"] = c["start"]
    gone = {c["id"] for c in scenes if c["kind"] == "chips"
            and any(o is not c and o["kind"] != "chips" and o["start"] < c["end"] and c["start"] < o["end"] for o in scenes)}
    for c in scenes:  # a panel read off the frame with no card behind it gives way to a card up at the same time
        if c["layout"] == "text" and c["id"] not in gone:
            for o in scenes:
                if o is not c and o["layout"] not in ("text", "chips") and o["id"] not in gone and o["start"] < c["end"] and c["start"] < o["end"] \
                        and min(o["end"], c["end"]) - max(o["start"], c["start"]) > 0.5 * (c["end"] - c["start"]):
                    gone.add(c["id"])
    scenes = [c for c in scenes if c["id"] not in gone]
    hits = [h for h in hits if not (h.get("key") or "").split(":")[0] in gone]
    # the plate: speaker/card/chips 0, split 767, screen 1920; a wipe at every change
    target = {"speaker": 0, "card": 0, "chips": 0, "text": 0, "split": SPLIT_Y, "screen": FULL_Y}
    marks = sorted([(snap(x["start"]), target[x["layout"]]) for x in main] + [(snap(D), 0)])
    boundary, cur = [], 0
    for t, v in marks:
        if v != cur and t < D - 0.05:
            boundary.append(dict(t=t, **{"from": cur}, to=v, dur=WIPE))
            if not any(abs(h["t"] - t) < HIT_GAP and h["sound"] == "whoosh" for h in hits):
                hits.append(dict(t=t, sound="whoosh", key=None, why="the plate wipes back"))
            cur = v
    return dict(scenes=scenes, boundary=boundary, hits=thin(hits, D), gloss=list(gloss))


LIST_MIN = 3          # rows that make a list
STEP_LEAD = 0.04
STEP_BEFORE = 0.6     # ...this long before the card's own start
STAT_AFTER = 0.6      # a number she says this long after the last step is a result, not a step
STAT_LABEL = 4        # words under a stat
STAT_SKIP = {"came", "come", "comes", "of", "which", "were", "was", "are", "is", "out", "and", "so", "that", "who", "it"}
STOPS = WD.STOP | {"by", "at", "be", "or", "as", "an", "with", "from", "up", "its"}


def list_rows(text: list[str]) -> list[str]:
    """The rows of a list read off a card: short labels that start with a capital ("Mirror the video", "Speed to 1.1x"),
    not a lone number ("10", "(10") or a sentence."""
    out = []
    for t in RS.clean_text(text):
        t = re.sub(r"^\W*\d{1,2}\W*\s+(?=[A-Za-z])", "", t).strip()  # "1 Mirror the video": the badge read as text
        ws = t.split()
        if 1 <= len(ws) <= 6 and t[:1].isupper() and len(re.findall(r"[A-Za-z]{2,}", t)) >= 1 and t not in out:
            out.append(t)
    return out


def _spell(t: str, vocab: dict[str, str]) -> str:
    """OCR slips ("Adiust the briahtness") fixed against the words said in the reel: a word not in them that is 75% like
    one of them takes its spelling (case kept)."""
    from difflib import get_close_matches

    def one(m):
        x = m.group(0)
        k = x.lower()
        if k in vocab or len(k) < 4:
            return x
        c = get_close_matches(k, list(vocab), n=1, cutoff=0.75)
        if not c:
            return x
        y = vocab[c[0]]
        return y[:1].upper() + y[1:] if x[:1].isupper() else y
    return re.sub(r"[A-Za-z]+", one, t)


def _keys(row: str) -> set[str]:
    out = set()
    for x in re.split(r"[\s\-/]+", row.lower()) + [x for x in row.lower().split() if "-" in x]:  # "B-roll": roll and broll
        k = re.sub(r"[^a-z0-9]", "", x)
        if (len(k) >= 3 and k not in STOPS) or re.search(r"\d", k):
            out.add(k)
    return out


def _k(w: str) -> str:
    return re.sub(r"[^a-z0-9]", "", w.lower())


def steps(W: "Words", words: list[dict], text: list[str], a: float, b: float, D: float, subs: dict[str, str],
          raw_words: str = "") -> dict | None:
    """The reference's list, numbered, each row coming in on the word she starts saying it with ("change" of "change the
    song"), the row she is on lit. Rows she never says are not hers and are left out; fewer than LIST_MIN rows said: None.
    Numbers she says after the last row (a result: "473 paid subs yesterday", "37% from trial reels") become a stat card
    in the same place: the list makes way for it and each number counts up as she says it."""
    vocab = {}
    for w in list(words) + [dict(text=x) for x in raw_words.split()]:
        for x in re.findall(r"[A-Za-z]+", w["text"]):
            vocab.setdefault(x.lower(), x.lower())
    rows = [_spell(AD.apply_subs(r, subs), vocab) for r in list_rows(text)]
    keys = [_keys(r) for r in rows]
    said = [w for w in words if a - STEP_BEFORE <= w["t0"] < b + 0.3]  # the first row can be said as the card drops in
    hk = [_k(w["text"]) for w in said]
    # her "1.1X" can be one word or two ("1", "1X"): a number row also matches the two read together
    pairs = {i: hk[i] + hk[i + 1] for i in range(len(hk) - 1)}
    found, after, used = [], a - STEP_BEFORE, set()
    for r, ks in zip(rows, keys):
        own = {k for k in ks if not any(k in o for o in keys if o is not ks)} or ks
        cand = [i for i, w in enumerate(said) if i not in used and (hk[i] in own or pairs.get(i) in own
                                                                    or any(len(k) >= 5 and hk[i].startswith(k[:5]) for k in own))]
        # the next row in the list's order; else wherever she says it: she swapped two rows ("Add a sticker, add a little
        # overlay" where the list has overlay first), and a row she says is hers whatever its place
        hit = next((i for i in cand if said[i]["t0"] >= after), cand[0] if cand else None)
        if hit is None:
            continue
        i0 = hit
        while i0 > 0 and i0 - 1 not in used and said[i0 - 1]["t0"] >= said[hit]["t0"] - 1.5 and (hk[i0 - 1] in ks or hk[i0 - 1] in STOPS):
            i0 -= 1
        while i0 < hit and hk[i0] not in ks:  # start on one of the row's own words, not a "the" before it
            i0 += 1
        used.update(range(i0, hit + 1))
        found.append(dict(label=r, at=said[i0]["t0"]))
        after = max(after, said[hit]["t0"] + 0.15)
    found.sort(key=lambda x: x["at"])  # numbered in the order she says them
    for k, x in enumerate(found):
        on = snap(max(a + 0.3, x.pop("at") - STEP_LEAD))
        if k and on < found[k - 1]["on"] + 0.25:
            on = snap(found[k - 1]["on"] + 0.25)
        x["on"] = on
    if len(found) < LIST_MIN:
        return None
    for k, r in enumerate(found):
        r["n"] = k + 1
    stats = []
    for i, w in enumerate(words):
        if w["t0"] < found[-1]["on"] + STAT_AFTER or w["t0"] >= b + 0.3 or len(stats) >= 2:
            continue
        m = re.fullmatch(r"(\d[\d,.]*)(%?)", w["text"])
        if not m or (not m.group(2) and len(re.sub(r"\D", "", m.group(1))) < 2):
            continue
        lab = []
        for x in words[i + 1: i + 1 + STAT_LABEL + 2]:
            if re.fullmatch(r"\d[\d,.]*%?", x["text"]) or x["t0"] - w["t1"] > 1.6:
                break
            if not lab and _k(x["text"]) in STAT_SKIP:
                continue
            lab.append(x["text"])
            if len(lab) >= STAT_LABEL or x["text"].endswith((".", "!", "?")):
                break
        while lab and _k(lab[-1]) in STAT_SKIP | STOPS:
            lab.pop()
        if not lab:
            continue
        num = float(re.sub(r"[^\d.]", "", m.group(1)) or 0)
        stats.append(dict(value=w["text"], num=num, pct=bool(m.group(2)), label=" ".join(lab).lower(), on=snap(max(a + 0.5, w["t0"] - STEP_LEAD))))
    stats_on = None
    if stats:
        stats_on = snap(max(found[-1]["on"] + 1.0, stats[0]["on"] - 0.3))
        stats[0]["on"] = max(stats[0]["on"], snap(stats_on + 0.2))
    cols = 2 if len(found) > 5 else 1
    return dict(rows=found, cols=cols, per=-(-len(found) // cols), stats=stats, statsOn=stats_on, end=b)


LADDER = [15, 30, 45, 70, 80, 90]   # the rank ladder #5 shows, top tier first, where the reference's tiers do not all read
DASH_TABS = ["STATEMENTS", "OVERVIEW", "ENGAGEMENT", "REACH", "FANS"]
DASH_ROWS = ["Earnings", "Payout Requests", "Chargebacks", "Referrals"]
DASH_FILTERS = ["All", "Subscriptions", "Tips", "Posts", "Messages", "Streams"]
TEST_FIGURE = 12480.00   # the dashboard's figure where neither she nor the reference says one: test data, never a real account


def _top(ev: dict, default: int) -> int:
    """Where the reference's panel sat (its box top, in 1080x1920 px), inside the safe zone."""
    box = ev.get("box")
    return int(max(230, min(1100, round(box[1] * 1920)))) if box else default


def _pcts(text: list[str]) -> list[int]:
    out = []
    for t in text:
        for m in re.findall(r"(\d{1,3})\s?%", t):
            v = int(m)
            if 0 < v <= 100 and v not in out:
                out.append(v)
    return out


def pyramid(W: "Words", text: list[str], a: float, b: float, ref_words: str = "") -> dict:
    """The rank ladder: tiers from the reference's percentages (the ladder filled in where fewer than three read), the top
    tier (the smallest share) first. A tier lights on the word she says its number with; the reference's own tier words
    name which tiers it lit (its "15%." -> the top)."""
    read = _pcts(text)
    tiers = sorted(set(read) | (set(LADDER) if len(read) < 3 else set()))
    on = {}
    for w in W.text(a - 0.3, b + 0.3):
        m = re.fullmatch(r"(\d{1,3})\s?%?", w["text"].replace(",", ""))
        if m and int(m.group(1)) in tiers and int(m.group(1)) not in on:
            on[int(m.group(1))] = snap(max(a + 0.3, w["t0"] - STEP_LEAD))
    lit = sorted(on, key=lambda v: on[v])
    for k in range(1, len(lit)):  # two numbers in one breath still land one after the other
        on[lit[k]] = snap(max(on[lit[k]], on[lit[k - 1]] + 0.25))
    return dict(tiers=[dict(pct=v, label=f"{v}%", on=on.get(v)) for v in tiers], onAt=a, said=[int(x) for x in re.findall(r"(\d{1,3})\s?%", ref_words)])


TIER_IN = 0.12   # the new tier fills this long after the pyramid comes back


def pyramid_steps(ladders: list[dict], D: float, n0: int = 0) -> list[dict]:
    """The pyramid built up as the reference builds it: one scene per time it is on screen ([{pct, at, hold}] on her
    timeline), every tier there from the start as an empty outline, the ones reached so far filled, the new one filling
    as she says it. layout "card", so stage.js moves it off speaker face."""
    steps = sorted([x for x in ladders if x.get("pct") is not None], key=lambda x: x["at"])
    pcts = sorted({x["pct"] for x in steps})
    out, reached = [], []
    for k, x in enumerate(steps):
        a = snap(x["at"])
        nxt = steps[k + 1]["at"] if k + 1 < len(steps) else D
        b = snap(min(a + max(0.4, x["hold"]), nxt - 0.05, D))
        if b - a < 0.3:
            continue
        reached.append(x["pct"])
        tiers = [dict(pct=v, label=f"{v}%", on=(snap(a + TIER_IN) if v == x["pct"] else a) if v in reached else None) for v in pcts]
        out.append(dict(id=f"s{n0 + len(out) + 1}", kind="pyramid", layout="card", start=a, end=b, els=[], ref=x.get("ref_start"),
                        step=k + 1, data=dict(tiers=tiers, onAt=a, build=True, pct=x["pct"], newTier=pcts.index(x["pct"]), said=[x["pct"]])))
    return out


def _dedupe(lines: list[str]) -> list[str]:
    """OCR reads the same banner twice with different quote marks: keep the first of near-identical lines."""
    out, seen = [], set()
    for t in lines:
        key = re.sub(r"[^a-z0-9]+", "", t.lower())
        if key and key not in seen:
            seen.add(key)
            out.append(t)
    return out


def _money(words: list[dict], a: float, b: float) -> tuple[float, float] | None:
    """Her figure inside the scene: "$310k", "310 k", "310 thousand", "$12,480" -> (value, when)."""
    ws = [w for w in words if a - 0.3 <= w["t0"] < b + 0.3]
    for i, w in enumerate(ws):
        m = re.fullmatch(r"\$?(\d[\d,]*(?:\.\d+)?)\s?([kKmM]|thousand|million|grand)?\W*", w["text"])
        if not m:
            continue
        num = m.group(1)
        # "$310" ",000" split by the transcriber: glue the thousands groups back on
        j = i + 1
        while j < len(ws) and re.fullmatch(r",\d{3}\W*", ws[j]["text"]):
            num += re.sub(r"\W+$", "", ws[j]["text"])
            j += 1
        nxt = ws[j]["text"].lower().strip(".,!?") if j < len(ws) else ""
        unit = (m.group(2) or "").lower() or (nxt if nxt in ("k", "thousand", "grand", "m", "million") else "")
        if not (w["text"].startswith("$") or unit or (i and ws[i - 1]["text"].lower() in ("dollars", "made", "earned", "revenue"))
                or nxt in ("dollars", "bucks")):
            continue
        v = float(num.replace(",", ""))
        v *= 1000 if unit in ("k", "thousand", "grand") else 1_000_000 if unit in ("m", "million") else 1
        if v >= 100:
            return v, w["t0"]
    return None


def dashboard(W: "Words", said: list[dict], text: list[str], a: float, b: float, handle: str) -> dict:
    """The earnings screenshot: tab row, Earnings and its rows, Last 30 days, the filter pills, a big $ figure that counts
    up as she says her number (else the figure read off the reference, else test data), a line chart over a month.
    Nothing on it is a real account's: the chart is drawn from a seed, the cents from the figure."""
    tabs = [t.strip(" *|•") for t in text if re.fullmatch(r"\W*[A-Z]{3,}\W*", t.strip())][:5] or DASH_TABS
    sections = [t for t in text if re.fullmatch(r"[A-Z][a-z]+( [A-Z][a-z]+)?", t.strip()) and t.strip() not in tabs][:4] or DASH_ROWS
    period = next((t for t in text if re.search(r"last \d+ days", t.lower())), "Last 30 days")
    hers = _money(said, a, b)
    ref_fig = next((float(m.replace(",", "")) for t in text for m in re.findall(r"\$\s?(\d[\d,]*(?:\.\d\d)?)", t)), None)
    if hers:
        value, at, src = hers[0], hers[1], "spoken words"
    elif ref_fig:
        value, at, src = ref_fig, None, "the reference"
    else:
        value, at, src = TEST_FIGURE, None, "test data"
    if value == int(value) and src == "spoken words":
        # "$310k" said: a screenshot shows the exact amount, so the ladder of cents comes from the number itself (never a real one)
        seed = int(value) % 997
        value = value + (seed * 83) % 1000 + ((seed * 29) % 100) / 100
    figure = "${:,.2f}".format(value)
    on = snap(max(a + 0.4, at - STEP_LEAD)) if at is not None else snap(a + 0.5)
    seed = sum(ord(c) for c in handle) % 1000
    return dict(tabs=tabs, sections=sections, period=period, filters=DASH_FILTERS, figure=figure, value=round(value, 2), figureOn=on,
                chartOn=snap(on + 0.35), seed=seed, source=src, handle=handle)


def outline(W: "Words", words: list[dict], text: list[str], a: float, b: float, subs: dict[str, str]) -> dict:
    """Numbered headings ("1. HUMANIZE", "2. EASY") with their bullet points under them, no card behind: the numbers are
    up from the start, each heading's words fill in on the word she says it with (else spread over the scene), its
    points pop under it one by one on their words, and the next heading pushes them away."""
    heads, cur = [], None
    for t in text:
        t = AD.apply_subs(t, subs).strip()
        m = re.match(r"^\W*(\d{1,2})(?:[.)]|\s[-–:])\s*(.*)$", t)
        if m and not re.match(r"^\s*[•·\-–*]", t):
            cur = dict(n=int(m.group(1)), label=m.group(2).strip(" :.-"), points=[])
            heads.append(cur)
        elif re.match(r"^\s*[•·\-–*]", t) and cur is not None:
            cur["points"].append(dict(label=re.sub(r"^\s*[•·\-–*]\s*", "", t).strip()))
        elif cur is not None and len(cur["points"]) < 4 and t and not cur["label"]:
            cur["label"] = t.strip(" :.-")
    heads = heads[:5]
    if not heads:
        return dict(heads=[], top=0)
    # the first heading is often named a beat before the outline is up ("...where H stands for" / "humanize"): look back 1.5 s
    after = a - 1.5
    for k, hd in enumerate(heads):
        keys = _keys(hd["label"]) if hd["label"] else set()
        on = W.at(keys, a - 1.5 if k == 0 else a - 0.3, b, after=after) if keys else None
        hd["on"] = snap(max(a + 0.3, on)) if on is not None else None
        if hd["on"] is not None:
            after = hd["on"] + 0.2
    # headings she never names come evenly between the ones she does (an outline the reference holds is held whole)
    known = [hd["on"] for hd in heads if hd["on"] is not None]
    for k, hd in enumerate(heads):
        if hd["on"] is None:
            prev = max([x["on"] for x in heads[:k] if x["on"] is not None] + [a])
            nxt = min([x["on"] for x in heads[k + 1:] if x["on"] is not None] + [b])
            hd["on"] = snap(prev + (nxt - prev) / (2 if k + 1 < len(heads) and heads[k + 1]["on"] is None else 1.6))
    for k in range(1, len(heads)):
        heads[k]["on"] = snap(max(heads[k]["on"], heads[k - 1]["on"] + 0.4))
    for k, hd in enumerate(heads):
        end = heads[k + 1]["on"] if k + 1 < len(heads) else b
        after = hd["on"]
        for m, pt in enumerate(hd["points"][:4]):
            keys = _keys(pt["label"])
            on = W.at(keys, hd["on"], end, after=after) if keys else None
            pt["on"] = snap(on) if on is not None else snap(_even(hd["on"], end, len(hd["points"]), m, lo=0.5, span=0.8))
            pt["on"] = snap(max(pt["on"], after + 0.25))
            after = pt["on"]
        hd["points"] = hd["points"][:4]
        hd["off"] = snap(end) if k + 1 < len(heads) else None
    return dict(heads=heads, top=0, known=len(known))


def cta(W: "Words", said: list[dict], text: list[str], a: float, b: float, colour: str | None, fallback: str, subs: dict[str, str]) -> dict:
    """"Comment „X" under this video" on a coloured box: the reference's lines with her keyword (the word she spells out,
    or says after "word"), up on her "comment"."""
    m = next((re.search(r"comment\W*[\u201e\u201c\"']?\s*([A-Za-z0-9]+)", t, re.I) for t in text if "comment" in t.lower()), None)
    ref_kw = (m.group(1) if m else "") or fallback
    said_kw = next((re.sub(r"[^\w]", "", said[k + 1]["text"]) for k, w in enumerate(said[:-1]) if WD.norm(w["text"]) == "word"), None)
    kw = spelled_word(said) or said_kw or ref_kw
    kw = AD.apply_subs(kw, subs)
    lines = [AD.apply_subs(t, subs) for t in text[:2]] or [f"Comment \u201e{ref_kw}\u201c under", "this video:"]
    if m:
        lines = [re.sub(re.escape(m.group(1)), kw, ln) if ln.lower().find("comment") >= 0 else ln for ln in lines]
    lines = [re.sub(r"[\u201e\u201c\"']+\s*(\w+)\s*[\u201e\u201c\"']+", lambda mm: f"\u201e{mm.group(1)}\u201c", ln) for ln in lines]
    on = W.at(["comment"], a, min(b, a + 1.5)) or a + 0.04
    return dict(lines=lines, keyword=kw.upper(), refKeyword=ref_kw.upper(), colour=colour, onAt=snap(max(a, on)))


def notice(text: list[str], a: float) -> dict:
    """The app's warning, in its words: a title, its line of explanation, OK and More options."""
    lines = RS.clean_text(text)
    title = next((t for t in lines if re.search(NOTICE, t.lower()) and len(t.split()) <= 9), lines[0] if lines else "This reel won't get much reach")
    body = " ".join(t for t in lines if t != title and len(t.split()) >= 3)
    body = re.sub(r"\s+", " ", body).strip()[:140]
    return dict(title=title, body=body, button="OK", more="More options" if any("option" in t.lower() for t in lines) else "",
                inAt=snap(a + 0.02))


CANVAS_VID = dict(x=260, y=420, w=760, h=1351)  # her 9:16 footage shrunk into the page's hole (the same aspect)


def canvas(text: str, label: str, emoji: str | None, a: float, b: float, term: dict | None = None, id_: str = "cv1") -> dict:
    """The meme canvas (17 Oct 2026, from yolothelary's "positioned" reels): a white page with her video shrunk into a hole,
    a quote on top, a label beside it and a big emoji (or a brand tile) in the margin. One scene, the whole reel or a stretch."""
    d = dict(text=re.sub(r"\s+", " ", str(text or "")).strip()[:90], label=str(label or "").strip()[:14], vid=dict(CANVAS_VID))
    if term:
        d["term"] = term
    else:
        d["emoji"] = emoji or "😭"
    return dict(id=id_, kind="canvas", layout="frame", start=snap(a), end=round(b, 4), data=d, els=[])


def _toks(t: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", t.lower())


# what she names on a profile, and the part of the card it rings
PROFILE_PARTS = [("picture", ["pic", "picture", "photo", "pfp", "avatar", "selfie"]), ("username", ["username", "handle", "name"]),
                 ("bio", ["bio", "description"]), ("link", ["link", "links", "cta", "linktree"]),
                 ("highlights", ["highlight", "highlights", "stories", "story"])]
PROFILE_AFTER = 1.6   # her number ("...you're in the top | 80%") can land just after the card's words: the card waits for it


def profile_card(W: "Words", words: list[dict], a: float, b: float, nxt: float, handle: str, gloss: list[str],
                 subs: dict[str, str]) -> dict | None:
    """A profile screenshot in the reference -> her profile card: each part she names (picture, username, bio, link,
    highlights) is ringed on the word, a term she names (USP, CTA) tags it, and the number she ranks it with ("top 80%")
    stamps on. None when she names no part and says no number: then there is nothing to show."""
    parts = []
    for part, keys in PROFILE_PARTS:
        t = W.at(keys, a, b + 0.2)
        if t is not None:
            parts.append(dict(part=part, on=snap(max(a + 0.3, t))))
    parts.sort(key=lambda p: p["on"])
    rank, rank_at = None, None
    for k, w in enumerate(words):
        if a - 0.05 <= w["t0"] < min(nxt, b + PROFILE_AFTER):
            m = re.fullmatch(r"(\d{1,3})\s?%?", w["text"])
            if m and (w["text"].endswith("%") or (k + 1 < len(words) and WD.norm(words[k + 1]["text"]) in ("percent", "%"))
                      or (k and WD.norm(words[k - 1]["text"]) == "top")):
                rank, rank_at = f"{m.group(1)}%", snap(max(a + 0.4, w["t0"] - 0.04))
                break
    tags = [(n, t0) for n, t0 in AD.names_said(W.text(a, b + 0.2), gloss, subs) if n.lower() not in {"of", "ig"}]
    if not parts and rank is None:
        return None
    end = max(b, min(nxt, (rank_at + 0.9) if rank_at is not None else b))
    return dict(handle=handle, parts=parts, rank=rank, rankAt=rank_at, end=end,
                tags=[dict(label=AD.term(n)["label"], on=snap(max(a + 0.3, t0 - 0.04))) for n, t0 in tags[:1]])


def spelled_word(words: list[dict]) -> str | None:
    """A word spelled out in capitals letter by letter, 3+ letters: "B-A-N-D-S" as one token, or "B", "-A", "-N"... as several."""
    best, run = None, []
    for w in list(words) + [dict(text="..")]:
        parts = [re.sub(r"[^A-Za-z]", "", x) for x in re.split(r"[-\s,.]+", w["text"]) if re.sub(r"[^A-Za-z]", "", x)]
        if parts and all(len(x) == 1 and x.isupper() for x in parts):  # capitals only: "a" is a word, not a letter
            run += [x.upper() for x in parts]
            continue
        if len(run) >= 3 and (best is None or len(run) > len(best)):
            best = run
        run = []
    return "".join(best) if best else None


LINK_BRANDS = [(r"\b(beacons?|bouncy|bounce)\b", "Beacons"), (r"get\s*all\s*my\s*links|getallmylinks|get on my links", "GetAllMyLinks"),
               (r"\blink\s*tree\b|\blinktree\b", "Linktree"), (r"\bstan\b", "Stan"), (r"\blinkme\b", "LinkMe")]


def _brands(words: list[dict]) -> list[str]:
    """Link providers he names (Whisper hears "Beacons, GetAllMyLinks" as "bouncy or get all my links")."""
    j = " ".join(w["text"] for w in words).lower()
    found = [(m.start(), b) for rx, b in LINK_BRANDS for m in [re.search(rx, j)] if m]
    return [b for _, b in sorted(found)][:3]


def thin(hits: list[dict], D: float) -> list[dict]:
    """One sound per moment: within HIT_GAP keep the stronger (whoosh > ding > pop > tick); never past the end."""
    out: list[dict] = []
    for h in sorted([h for h in hits if h["t"] is not None and 0 <= h["t"] < D - 0.1], key=lambda h: (RANK[h["sound"]], h["t"])):
        if any(abs(h["t"] - o["t"]) < HIT_GAP for o in out):
            continue
        out.append(h)
    return sorted(out, key=lambda h: h["t"])
