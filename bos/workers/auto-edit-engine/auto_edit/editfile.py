"""Recipe + picks -> the studio reel editor's edit file (../../packages/platform-contracts/src/reel-editor.ts, reelEditFileSchema).
Every item says where it came from and why: `ref` = copied from the reference, `auto` = chosen by the auto-edit.
Extra params the editor does not use yet (transition, speed, freeze, wordTimes, karaoke, match) ride along so a
re-render of the file reproduces the draft; the editor ignores keys it does not know."""
from __future__ import annotations

import re

from .media import FPS

DEFAULT_KIT = {
    "colors": [{"name": "studio pink", "hex": "#FF61A6", "use": "Keywords, accents"}],
    "captionPreset": "pink", "captionBackup": "soft",
    "fonts": [{"name": "Montserrat Black", "use": "Captions"}],
    "emoji": {"allowed": [], "banned": [], "rules": []},
    "filter": {"name": "natural", "label": "Natural", "strength": 0, "note": ""},
    "effectsTone": "", "notes": "", "skipped": [],
}

ITEM_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
KINDS = {"clip": "video", "caption": "text", "question": "text", "zoom": "fx", "pulse": "fx", "emoji": "fx",
         "graphic": "look", "filter": "look", "music": "audio", "sfx": "audio"}


def kit_of(job_kit: dict | None) -> dict:
    """Her style kit with any missing field filled from the default, so the file always validates."""
    kit = dict(DEFAULT_KIT)
    for k, v in (job_kit or {}).items():
        kit[k] = v
    for k in ("emoji", "filter"):
        merged = dict(DEFAULT_KIT[k])
        merged.update(kit.get(k) or {})
        kit[k] = merged
    kit["colors"] = [c for c in kit.get("colors") or [] if isinstance(c, dict) and HEX.match(str(c.get("hex", "")))][:20] or DEFAULT_KIT["colors"]
    return kit


def r3(x: float) -> float:
    return round(float(x), 3)


def _cut(s: str, n: int) -> str:
    return s if len(s) <= n else s[:n - 1] + "…"


def fmt(t: float) -> str:
    return f"{t:.2f} s"


def build(job: dict, recipe: dict, slots: list[dict], picks: list[dict], takes: list[dict], snapped: list[bool]) -> dict:
    kit = kit_of(job.get("styleKit"))
    allow = kit.get("allowFx") or {}
    dur = r3(recipe["reference"]["duration"])
    items: list[dict] = []

    def add(id_, kind, name, start, duration, params, source, reason):
        start = max(0.0, r3(start))
        duration = r3(min(duration, dur - start))
        if duration <= 0:
            return
        items.append(dict(id=id_, track=KINDS[kind], kind=kind, name=_cut(name, 200), start=start, duration=duration,
                          params=params, source=source, reason=_cut(reason, 500), enabled=True))

    # raw takes on the reference's shots
    by_id = {t["id"]: t for t in takes}
    for i, (sl, pk) in enumerate(zip(slots, picks)):
        tk = by_id[pk["take"]]
        label = f"take {tk['angle']}" if tk.get("angle") else tk["name"]
        params = {"mediaId": tk["id"], "inPt": pk["inPt"], "vol": 0}
        if tk.get("angle"):
            params["angle"] = tk["angle"]
        tr = sl.get("transition_in") or {}
        if i and tr.get("type", "cut") != "cut":
            params["transition"] = {"type": tr["type"], "dur": tr["dur"]}
        if sl.get("speed"):
            params["speed"] = [dict(s) for s in sl["speed"]]
        if sl.get("freeze"):
            params["freeze"] = [dict(f) for f in sl["freeze"]]
        if pk.get("cropX") is not None:
            params["cropX"] = pk["cropX"]
        cut_note = "Start of the reel" if i == 0 else (
            f"Cut at {fmt(sl['start'])} copied from the reference" + (", on the beat" if snapped[i] else "")
            + (f", {tr['type']} {tr['dur']:.1f} s like the reference" if tr.get("type", "cut") != "cut" else ""))
        extras = [w for w, on in (("slow motion", sl.get("speed")), ("freeze frame", sl.get("freeze"))) if on]
        add(f"c{i + 1}", "clip", f"Shot {i + 1} · {label}", sl["start"], sl["end"] - sl["start"], params, "auto",
            f"Her {label} from {fmt(pk['inPt'])} fills the reference's shot {i + 1} ({fmt(sl['end'] - sl['start'])}): "
            + ", ".join(pk["why"]) + f". {cut_note}." + (f" Copies the reference's {' and '.join(extras)}." if extras else ""))

    # the reference's on-screen text, re-typed in her caption style
    caps = recipe["captions"]
    st = caps.get("style") or {}
    preset = kit.get("captionPreset") or "pink"
    hi = kit["colors"][0]["hex"]
    for k, ln in enumerate(caps.get("lines") or []):
        d = ln["end"] - ln["start"]
        params = {"text": ln["text"], "style": preset, "hiCol": hi, "size": 100, "y": max(10, min(92, round(ln["y"] * 100))),
                  "anim": "word" if ln["anim"] in ("word", "karaoke") else "pop", "keywords": [],
                  "wordTimes": [r3(max(0.0, w["start"] - ln["start"])) for w in ln["words"]]}
        if ln["anim"] == "karaoke":
            params["karaoke"] = True
        how = {"karaoke": "word by word with the spoken word lit", "word": "revealed word by word", "none": "all at once"}[ln["anim"]]
        add(f"s{k + 1}", "caption", "Caption", ln["start"], max(d, 1 / FPS), params, "ref",
            f"Measured from the reference: \"{_cut(ln['text'], 120)}\" on screen {fmt(ln['start'])}–{fmt(ln['end'])}, {round(ln['y'] * 100)}% down, "
            f"{how}{', boxed' if st.get('boxed') else ''} (Apple Vision text reading). Re-typed in her caption style \"{preset}\".")

    # the reference's punch-ins: the push (from 100%) then the hold until the shot ends
    zi = 0
    for i, sl in enumerate(slots):
        for z in sl.get("zoom", [])[:1]:
            to = round(min(160, max(101, z["to"] * 100)))
            a = sl["start"] + z["t"]
            zi += 1
            add(f"z{zi}", "zoom", "Punch-in", a, max(0.1, z["dur"]), {"from": 100, "to": to, "ease": "snap"}, "ref",
                f"Measured from the reference: punch-in to {to}% at {fmt(a)} on shot {i + 1} (feature tracking, confidence {z['confidence']:.2f}; "
                "zoom reading is the weakest part of the engine, check it)")
            hold = sl["end"] - (a + max(0.1, z["dur"]))
            if hold > 1 / FPS:
                zi += 1
                add(f"z{zi}", "zoom", "Punch-in hold", a + max(0.1, z["dur"]), hold, {"from": to, "to": to, "ease": "snap"}, "ref",
                    f"Holds the reference's {to}% punch-in until its cut at {fmt(sl['end'])}")

    # colour: halfway to the reference's look, then her kit look on top
    filt = kit["filter"]
    add("f1", "filter", filt.get("label") or "Look", 0, dur,
        {"name": filt.get("name") or "natural", "intensity": int(filt.get("strength") or 0),
         "match": {"labMean": recipe["look"]["lab_mean"], "labStd": recipe["look"]["lab_std"], "strength": 50}}, "auto",
        "Colour moved halfway to the reference's look (Reinhard colour transfer at 50%)"
        + (f", then her look {filt.get('label') or filt.get('name')} at {int(filt.get('strength') or 0)}%" if (filt.get("name") or "natural") != "natural" and filt.get("strength") else "")
        + (f". Her note: {filt['note']}" if filt.get("note") else ""))

    # the reference's sound under everything
    ref = job["reference"]
    src = ref.get("audioPath") or ref["videoPath"]
    bpm = recipe.get("bpm")
    add("m1", "music", "Original sound", 0, dur, {"sound": "original", "vol": 100, "inPt": 0, **({"bpm": bpm} if bpm else {}),
                                                  "file": src.rsplit("/", 1)[-1]}, "ref",
        "The reference's original sound under the whole reel" + (f", {bpm:.0f} BPM (beat found by librosa)" if bpm else "")
        + ". Her own sound is off on every shot (minimal mode copies the reference).")

    # one studio extra in minimal mode: a soft pulse on the first on-beat cut after the hook
    if allow.get("pulse", True) is not False and recipe.get("beats"):
        cand = [(i, sl) for i, sl in enumerate(slots) if i and snapped[i] and sl["start"] >= min(3.0, dur / 4)]
        if cand:
            i, sl = cand[0]
            add("p1", "pulse", "Soft zoom pulse", sl["start"], min(0.45, sl["end"] - sl["start"]), {"amount": 8}, "auto",
                f"studio extra: soft pulse on the beat at the cut into shot {i + 1} ({fmt(sl['start'])}), the first on-beat cut after the hook. "
                "Minimal mode plays it at half strength.")

    cuts = [r3(sl["start"]) for sl in slots[1:]]
    creator = job.get("creator") or {}
    return {
        "file": _cut(f"{job['reelId']}.auto.edit.json", 200),
        "version": 0,
        "reel": _cut(str(job.get("title") or job["reelId"]), 200),
        "creator": {"id": _cut(str(creator.get("id", "")), 80), "name": _cut(str(creator.get("name", "")), 200),
                    "handle": _cut(str(creator.get("handle", "")), 100)},
        "duration": dur,
        "ratio": "9:16",
        "strength": "minimal" if job.get("mode", "minimal") == "minimal" else "more",
        "style": kit,
        "cuts": cuts,
        "items": items,
    }


def check(edit: dict) -> list[str]:
    """The schema's rules, mirrored for a quick check in Python (the zod schema is the real gate: validate-edit.mjs)."""
    errs = []
    for k in ("file", "version", "reel", "creator", "duration", "ratio", "strength", "style", "cuts", "items"):
        if k not in edit:
            errs.append(f"missing {k}")
    if errs:
        return errs
    if not 0 < edit["duration"] <= 3600:
        errs.append("duration out of range")
    if edit["ratio"] not in ("9:16", "4:5", "1:1", "16:9"):
        errs.append("bad ratio")
    if edit["strength"] not in ("off", "minimal", "more", "bold"):
        errs.append("bad strength")
    if any(not (0 <= c <= 3600) for c in edit["cuts"]):
        errs.append("cut out of range")
    ids = set()
    for i, it in enumerate(edit["items"]):
        where = f"items[{i}]"
        if set(it) - {"id", "track", "kind", "name", "start", "duration", "params", "source", "reason", "enabled", "edited"}:
            errs.append(f"{where}: unknown keys")
        if not ITEM_ID.match(str(it.get("id", ""))):
            errs.append(f"{where}: bad id")
        if it.get("id") in ids:
            errs.append(f"{where}: duplicate id")
        ids.add(it.get("id"))
        if it.get("kind") not in KINDS or it.get("track") not in set(KINDS.values()):
            errs.append(f"{where}: bad kind/track")
        if not (0 <= it.get("start", -1) <= 3600) or not (0 < it.get("duration", 0) <= 3600):
            errs.append(f"{where}: bad time")
        if it.get("source") not in ("ref", "auto", "you"):
            errs.append(f"{where}: bad source")
        if len(it.get("name", "")) > 200 or len(it.get("reason", "")) > 500:
            errs.append(f"{where}: text too long")
        if not isinstance(it.get("enabled"), bool) or not isinstance(it.get("params"), dict):
            errs.append(f"{where}: bad enabled/params")
    if len(edit["items"]) > 2000:
        errs.append("too many items")
    return errs
