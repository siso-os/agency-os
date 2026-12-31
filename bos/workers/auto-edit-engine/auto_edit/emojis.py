"""Emoji pop-ups on spoken words (17 Oct 2026): the editor's `emoji` item, planned from what she says and drawn by the
stage. The web editor already previews these (Preview.tsx: a pop with overshoot at x,y % of the frame, `size` % of its
width); the Mac mini render now draws the same (stage.js buildEmojis) and sounds each one (sfx.py).

  plan(words, D, kit, ...) -> [{t, end, emoji, word, x, y, size, sound, why}]

Rules: a word with an emoji in TABLE (adapt.EMOJI's things, plus feelings and emphasis), the kit's banned list never,
her allowed list first. One pop at a time, EMOJI_GAP apart, at most one every EMOJI_EVERY seconds of the reel, never
over a panel or screen (only over the speaker), never on top of the hook title. Left and right of her head in turn."""
from __future__ import annotations

import re

from . import adapt as AD

# feelings, reactions and emphasis, on top of adapt.EMOJI (things she names)
FEEL = {
    "love": "❤️", "loved": "❤️", "hate": "😤", "hated": "😤", "crazy": "🤯", "insane": "🤯", "wild": "🤯", "mind": "🤯",
    "cry": "😭", "cried": "😭", "crying": "😭", "laugh": "😂", "laughing": "😂", "funny": "😂", "hilarious": "😂", "lol": "😂",
    "omg": "😱", "wow": "😱", "shocked": "😳", "shook": "😳", "embarrassing": "😳", "awkward": "😬", "cringe": "😬", "yikes": "😬",
    "tired": "😴", "exhausted": "😴", "sleep": "😴", "sleepy": "😴", "bored": "🙄", "boring": "🙄", "literally": "🙄", "whatever": "🙄",
    "hot": "🔥", "lit": "🔥", "cold": "🥶", "freezing": "🥶", "sick": "🤒", "ill": "🤒", "workout": "💪", "strong": "💪", "stronger": "💪",
    "hungry": "🍽️", "food": "🍽️", "eat": "🍽️", "eating": "🍽️", "dinner": "🍽️", "lunch": "🍽️", "breakfast": "🥞", "snack": "🍿",
    "rich": "💰", "paid": "💰", "pay": "💰", "earn": "💰", "earned": "💰", "profit": "💰", "broke": "💸", "expensive": "💸", "cheap": "🏷️",
    "stop": "✋", "never": "🚫", "no": "🚫", "nope": "🚫", "banned": "🚫", "yes": "✅", "done": "✅", "finally": "✅", "think": "🤔",
    "thinking": "🤔", "secret": "🤫", "wait": "⏳", "happy": "😊", "excited": "🤩", "obsessed": "🤩", "sad": "😢", "party": "🎉",
    "celebrate": "🎉", "birthday": "🎂", "text": "💬", "texted": "💬", "dm": "💬", "dms": "💬", "message": "💬", "call": "📞", "called": "📞",
    "boyfriend": "💘", "girlfriend": "💘", "date": "💘", "dating": "💘", "ex": "💔", "heartbroken": "💔", "kiss": "💋", "beach": "🏖️",
    "sun": "☀️", "sunny": "☀️", "rain": "🌧️", "raining": "🌧️", "travel": "✈️", "flight": "✈️", "plane": "✈️", "holiday": "🏝️", "vacation": "🏝️",
    "shopping": "🛍️", "shop": "🛍️", "outfit": "👗", "dress": "👗", "makeup": "💄", "lipstick": "💄", "hair": "💇‍♀️", "nails": "💅", "skincare": "🧴",
    "shower": "🚿", "bed": "🛏️", "morning": "🌅", "night": "🌙", "weekend": "🥂", "drink": "🍹", "drinks": "🍹", "dance": "💃", "dancing": "💃",
    "run": "🏃‍♀️", "running": "🏃‍♀️", "walk": "🚶‍♀️", "pray": "🙏", "please": "🙏", "thank": "🙏", "thanks": "🙏", "goal": "🎯", "goals": "🎯",
    "win": "🏆", "won": "🏆", "winner": "🏆", "lose": "📉", "lost": "📉", "grow": "📈", "growth": "📈", "views": "👀", "look": "👀", "watch": "👀",
    "listen": "👂", "quiet": "🤫", "loud": "📢", "warning": "⚠️", "careful": "⚠️", "danger": "⚠️", "time": "⏰", "late": "⏰", "fast": "⚡", "quick": "⚡",
    "slow": "🐢", "baby": "👶", "mom": "👩‍👧", "mum": "👩‍👧", "dad": "👨‍👧", "family": "👨‍👩‍👧", "friend": "👯‍♀️", "friends": "👯‍♀️", "bestie": "👯‍♀️",
    "work": "💼", "job": "💼", "boss": "👑", "queen": "👑", "king": "👑", "school": "🎓", "study": "📚", "clean": "🧹", "cleaning": "🧹",
    "cook": "🍳", "cooking": "🍳", "recipe": "🍳", "drive": "🚗", "driving": "🚗", "home": "🏠", "flat": "🏠", "apartment": "🏠", "gift": "🎁",
    "present": "🎁", "surprise": "🎁", "star": "⭐", "magic": "✨", "glow": "✨", "glowing": "✨", "perfect": "💯", "hundred": "💯", "percent": "💯",
}
TABLE = dict(AD.EMOJI, **FEEL)

# the sound that goes with a pop: a reaction gets its own hit (sfx.py), a thing a plain pop
SOUND = {"🤯": "boom", "😱": "boom", "💰": "cash", "💵": "cash", "💸": "cash", "📷": "shutter", "📸": "shutter", "💬": "bell", "📱": "bell",
         "📞": "bell", "🙄": "scratch", "😬": "scratch", "🚫": "scratch", "✋": "scratch", "⚠️": "boom", "🏆": "ding", "✅": "ding", "💯": "ding",
         "🎉": "ding", "⚡": "whoosh", "✈️": "whoosh", "🏃‍♀️": "whoosh"}
EMOJI_GAP = 2.5      # s between two pops
EMOJI_EVERY = 4.0    # at most one pop per this many seconds of reel
EMOJI_HOLD = 1.3     # s a pop stays
EMOJI_SIZE = 24      # % of the frame width (Preview.tsx reads size the same way)
SIDES = ((26.0, 27.0), (74.0, 27.0))   # x, y in % of the frame: left and right of her head, above the captions
STOP_WORDS = {"no"}  # too common as a word to pop on its own; it pops only when she stresses it (said alone / at a pause)


def _norm(w: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(w).lower())


def emoji_for(word: str, kit: dict | None = None) -> str | None:
    """The emoji a word gets, or None: the kit's banned list wins, then TABLE."""
    k = _norm(word)
    e = TABLE.get(k)
    if not e:
        return None
    ban = set((kit or {}).get("banned") or [])
    return None if e in ban else e


def plan(words: list[dict], D: float, kit: dict | None = None, layouts: list[dict] | None = None, title_end: float = 0.0,
         clip_ends: list[float] | None = None) -> list[dict]:
    """words: [{text, t0, t1}] on the timeline. layouts: restyle's placed layouts [{layout, start, end}] (pops only over
    the speaker). title_end: the hook title's end (no pop under it). clip_ends: the cuts (a pop never crosses one)."""
    k = kit or {}
    allowed = list(k.get("allowed") or [])
    busy = [(float(x["start"]), float(x["end"])) for x in (layouts or []) if x.get("layout") not in (None, "speaker")]
    cuts = sorted(float(c) for c in (clip_ends or []))
    cands = []
    for w in words:
        e = emoji_for(w["text"], k)
        if not e:
            continue
        n = _norm(w["text"])
        raw = str(w.get("raw") or w["text"])
        if n in STOP_WORDS and not re.search(r"[.!?,]$", raw):
            continue
        t = round(float(w["t0"]), 3)
        if t < title_end + 0.2 or t > D - 0.6:
            continue
        if any(a - 0.2 <= t < b + 0.2 for a, b in busy):
            continue
        score = (2.0 if e in allowed else 0.0) + (1.0 if e in SOUND else 0.0) + (0.5 if n in FEEL else 0.0)
        cands.append(dict(t=t, emoji=e, word=w["text"], score=score))
    # strongest first, then spread: never two within EMOJI_GAP, never more than D / EMOJI_EVERY in all
    cap = max(1, int(D // EMOJI_EVERY))
    out: list[dict] = []
    for c in sorted(cands, key=lambda c: (-c["score"], c["t"])):
        if len(out) >= cap or any(abs(c["t"] - o["t"]) < EMOJI_GAP for o in out):
            continue
        out.append(c)
    out.sort(key=lambda c: c["t"])
    for i, c in enumerate(out):
        end = c["t"] + EMOJI_HOLD
        nxt = next((x for x in cuts if x > c["t"] + 0.3), None)
        if nxt is not None:
            end = min(end, nxt)
        c["end"] = round(min(end, D), 3)
        c["x"], c["y"] = SIDES[i % 2]
        c["size"] = EMOJI_SIZE
        c["sound"] = SOUND.get(c["emoji"], "pop")
        c["why"] = (f"{c['emoji']} pops in as she says \"{c['word']}\"" + (" (on her kit's list)" if c["emoji"] in allowed else "")
                    + f", {'left' if i % 2 == 0 else 'right'} of her head, with a {c['sound']}.")
        c.pop("score", None)
    return out
