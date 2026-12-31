"""The reference is the template, spoken words decide what is shown.

Where the reference names a thing (a tool, a product, an ingredient) and she names a different thing in the same place,
the card shows HER thing in the same style: the reference says "a free tool called Hyperframes", she says "a free tool
called Higgsfield", so the tool tile, the window title and the caption highlight say Higgsfield. Found by lining up the
two transcripts word by word (difflib) and reading the swapped names out of the "replace" stretches.

Each thing gets a mark for its tile: a drawn brand mark for tools we know (original drawings, never copied logos), an
emoji for everyday things (flour, eggs, a phone...), else a monogram tile in a colour picked from the name."""
from __future__ import annotations

import re
from difflib import SequenceMatcher

from . import wording as WD

# known tools: spoken forms (normalised, joined) -> (mark, how it is written)
BRANDS = {
    "claude": ("claude", "Claude"), "anthropic": ("claude", "Claude"), "claudecode": ("claude", "Claude Code"),
    "hyperframes": ("hyperframes", "HyperFrames"), "hyperframe": ("hyperframes", "HyperFrames"),
    "higgsfield": ("higgsfield", "Higgsfield"), "higgs": ("higgsfield", "Higgsfield"), "higgsfieldai": ("higgsfield", "Higgsfield"),
    "chatgpt": ("chatgpt", "ChatGPT"), "gpt": ("chatgpt", "ChatGPT"), "openai": ("chatgpt", "ChatGPT"),
    "capcut": ("capcut", "CapCut"), "instagram": ("instagram", "Instagram"), "insta": ("instagram", "Instagram"),
    "premiere": ("mono", "Premiere Pro"), "premierepro": ("mono", "Premiere Pro"), "davinci": ("mono", "DaVinci"),
    "finalcut": ("mono", "Final Cut"), "runway": ("mono", "Runway"), "sora": ("mono", "Sora"), "veo": ("mono", "Veo"),
    "midjourney": ("mono", "Midjourney"), "canva": ("mono", "Canva"), "notion": ("mono", "Notion"), "gemini": ("mono", "Gemini"),
    "kling": ("mono", "Kling"), "elevenlabs": ("mono", "ElevenLabs"), "descript": ("mono", "Descript"), "opusclip": ("mono", "Opus Clip"),
    "tiktok": ("mono", "TikTok"), "youtube": ("mono", "YouTube"),
}
EMOJI = {
    "flour": "🌾", "egg": "🥚", "eggs": "🥚", "sugar": "🍬", "butter": "🧈", "milk": "🥛", "salt": "🧂", "pepper": "🌶️",
    "oil": "🫒", "tomato": "🍅", "tomatoes": "🍅", "garlic": "🧄", "onion": "🧅", "lemon": "🍋", "cheese": "🧀", "bread": "🍞",
    "chicken": "🍗", "rice": "🍚", "pasta": "🍝", "pizza": "🍕", "coffee": "☕", "tea": "🍵", "water": "💧", "money": "💰",
    "cash": "💵", "phone": "📱", "camera": "📷", "laptop": "💻", "computer": "💻", "music": "🎵", "fire": "🔥", "heart": "❤️",
    "gym": "🏋️", "car": "🚗", "house": "🏠", "book": "📖", "idea": "💡", "clock": "⏰", "rocket": "🚀", "chart": "📈",
    "email": "📧", "dog": "🐶", "cat": "🐱", "apple": "🍎", "banana": "🍌", "strawberry": "🍓", "chocolate": "🍫", "cake": "🎂",
    "wine": "🍷", "beer": "🍺", "avocado": "🥑", "honey": "🍯", "salmon": "🍣", "steak": "🥩", "potato": "🥔", "carrot": "🥕",
    "spinach": "🥬", "yogurt": "🥣", "protein": "💪", "mic": "🎙️", "microphone": "🎙️", "light": "💡", "ring": "💍",
}


def _key(words: list[str]) -> str:
    return "".join(WD.norm(w) for w in words)


def term(label: str) -> dict:
    """A thing's tile: {label, mark, ch?}. label is how it is written on screen."""
    k = _key(label.split())
    if k in BRANDS:
        m, disp = BRANDS[k]
        return dict(label=disp, mark=m)
    if k in EMOJI:
        return dict(label=label.strip().capitalize(), mark="emoji", ch=EMOJI[k])
    return dict(label=label.strip(), mark="mono")


def is_name(word: str, names: set[str]) -> bool:
    k = WD.norm(word)
    return bool(k) and (k in names or k in BRANDS or k in EMOJI)


def substitutions(ref_words: list[str], her_words: list[str], names: list[str]) -> dict[str, str]:
    """{reference name -> her name} where she says a different thing in the same place. Names = the reference's glossary
    (its capitalised words). Two-word names on her side are joined ("chat gpt" -> ChatGPT, "Higgs field" -> Higgsfield)."""
    nm = {WD.norm(n) for n in names} | set(BRANDS)
    a = [WD.norm(w) for w in ref_words]
    b = [WD.norm(w) for w in her_words]
    out: dict[str, str] = {}
    for op, i1, i2, j1, j2 in SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op != "replace" or i2 - i1 > 2 or j2 - j1 > 3:
            continue
        ref_name = [ref_words[i] for i in range(i1, i2) if a[i] in nm and a[i] not in WD.STOP]
        if not ref_name:
            continue
        hers = [her_words[j] for j in range(j1, j2) if b[j] and b[j] not in WD.STOP]
        if not hers:
            continue
        hk = _key(hers)
        if hk == _key(ref_name) or hk in {WD.norm(x) for x in ref_name}:
            continue
        rk = WD.norm(ref_name[0])
        disp = BRANDS[hk][1] if hk in BRANDS else " ".join(re.sub(r"^[^\w]+|[^\w]+$", "", h) for h in hers)
        disp = disp if any(c.isupper() for c in disp) else disp.title()
        canon = BRANDS[rk][1] if rk in BRANDS else re.sub(r"^[^\w]+|[^\w]+$", "", ref_name[0])
        out[canon] = disp
    return out


def apply_subs(text: str, subs: dict[str, str]) -> str:
    """Swap the reference's names for hers inside a piece of text read off the reference ("Claude Studio")."""
    for a, b in sorted(subs.items(), key=lambda x: -len(x[0])):
        text = re.sub(rf"\b{re.escape(a)}\b", b, text, flags=re.I)
    return text


def names_said(words: list[dict], names: list[str], subs: dict[str, str]) -> list[tuple[str, float]]:
    """The things she names, in order, with when: [(written name, t0)]. Two-word brands count once ("chat gpt")."""
    nm = {WD.norm(n): n for n in names}
    for v in subs.values():
        nm[_key(v.split())] = v
    out = []
    i = 0
    while i < len(words):
        w = words[i]
        two = _key([w["text"], words[i + 1]["text"]]) if i + 1 < len(words) else ""
        k = WD.norm(w["text"])
        if two and (two in BRANDS or two in nm):
            out.append(((BRANDS[two][1] if two in BRANDS else nm[two]), w["t0"]))
            i += 2
            continue
        if k in BRANDS:
            out.append((BRANDS[k][1], w["t0"]))
        elif k in nm and k not in WD.STOP:
            out.append((nm[k], w["t0"]))
        i += 1
    return out
