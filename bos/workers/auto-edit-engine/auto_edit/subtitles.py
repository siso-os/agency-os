"""Caption and question items -> an ASS file libass burns in, drawn like the editor draws them
(src/features/reel-editor/CaptionOverlay.tsx): same preset fonts, sizes, colours, stroke, box, position, word reveal.
The editor's caption fonts (SIL OFL, woff2) are turned into TTF once, with fontTools, so libass can use them."""
from __future__ import annotations

import os
import re

from .media import OUT_H, OUT_W

# Copy of CAPSTY in src/features/reel-editor/catalogue.ts (tests/test_engine.py checks the ids still match).
CAPSTY = {
    "flight": dict(ff="Montserrat", fw=900, sz=6.2, col="#050505", hi="#050505", box="#3fe3f2", up=True, ref=True),
    "green": dict(ff="Montserrat", fw=900, sz=7.4, col="#FFFFFF", hi="#48f07a", st=1, up=True),
    "pink": dict(ff="Montserrat", fw=900, sz=7.4, col="#FFFFFF", hi="#ff61a6", st=1, up=True),
    "hormozi": dict(ff="Poppins", fw=900, sz=8, col="#FFFFFF", hi="#FFD60A", st=1.4, up=True),
    "tiktok": dict(ff="Montserrat", fw=700, sz=6.4, col="#FFFFFF", hi="#FFFFFF", st=0.9),
    "igclassic": dict(ff="Inter", fw=500, sz=5.6, col="#FFFFFF", hi="#FFFFFF", st=0.4),
    "meme": dict(ff="Bebas Neue", fw=400, sz=10, col="#FFFFFF", hi="#FFFFFF", st=1.3, sh=True, up=True, y=16),
    "boxq": dict(ff="Poppins", fw=600, sz=5.6, col="#000000", hi="#000000", box="#FFFFFF", y=30),
    "pill": dict(ff="Inter", fw=500, sz=4.8, col="#FFFFFF", hi="#FFFFFF", box="#1A1A1A", pill=True, y=80),
    "neon": dict(ff="Montserrat", fw=800, sz=7, col="#FF2D7A", hi="#FB5607", glow="#FF006E", up=True),
    "orange": dict(ff="Poppins", fw=800, sz=6, col="#FFFFFF", hi="#FFFFFF", box="#FF6B35", bar=True, up=True),
    "typew": dict(ff="Courier Prime", fw=700, sz=5.4, col="#E8E8E8", hi="#FFFFFF", sh=True),
    "soft": dict(ff="Outfit", fw=300, sz=5.8, col="#E4E4E4", hi="#FFFFFF", sh=True, low=True, y=78),
    "twotone": dict(ff="Montserrat", fw=800, sz=6, col="#000000", hi="#FF1493", box="#FFFFFF", up=True),
    "script": dict(ff="Pacifico", fw=400, sz=7.4, col="#F2E2C8", hi="#FFFFFF", sh=True),
    "clean": dict(ff="Montserrat", fw=700, sz=4.4, col="#FFFFFF", hi="#29C4DC", sh=True, y=72),
    "cleantitle": dict(ff="Montserrat", fw=800, sz=6, col="#FFFFFF", hi="#29C4DC", sh=True, y=20),
}
DEFAULT_KEYWORDS = ["TRUTH", "LIE", "CRUSH", "DMS", "FOOTBALLER", "HARRY"]

# editor font files (relative to the repo root) per family; Montserrat is the app's variable face
FONT_FILES = {
    "Montserrat": "src/assets/fonts/montserrat.woff2",
    "Poppins": {600: "src/features/reel-editor/fonts/poppins-600.woff2", 800: "src/features/reel-editor/fonts/poppins-800.woff2",
                900: "src/features/reel-editor/fonts/poppins-900.woff2"},
    "Inter": "src/features/reel-editor/fonts/inter-500.woff2",
    "Bebas Neue": "src/features/reel-editor/fonts/bebas-neue-400.woff2",
    "Courier Prime": "src/features/reel-editor/fonts/courier-prime-700.woff2",
    "Outfit": "src/features/reel-editor/fonts/outfit-300.woff2",
    "Pacifico": "src/features/reel-editor/fonts/pacifico-400.woff2",
}
FALLBACK_FONT = {"Montserrat": "Arial Black", "Poppins": "Arial Black", "Inter": "Helvetica", "Bebas Neue": "Impact",
                 "Courier Prime": "Courier New", "Outfit": "Helvetica", "Pacifico": "Snell Roundhand"}


def repo_root() -> str:
    env = os.environ.get("STUDIO_REPO")
    if env:
        return env
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))


def font_name(ff: str, fw: int) -> str:
    return f"studio {ff} {fw}"


def prepare_fonts(fonts_dir: str, needed: set[tuple[str, int]]) -> dict[tuple[str, int], str]:
    """TTFs named 'studio <family> <weight>' in fonts_dir; returns the ASS font name per (family, weight)."""
    os.makedirs(fonts_dir, exist_ok=True)
    names = {}
    for ff, fw in needed:
        name = font_name(ff, fw)
        out = os.path.join(fonts_dir, re.sub(r"\W+", "-", name) + ".ttf")
        if not os.path.isfile(out):
            try:
                _convert(ff, fw, name, out)
            except Exception:
                names[(ff, fw)] = FALLBACK_FONT.get(ff, "Helvetica")
                continue
        names[(ff, fw)] = name
    return names


def _convert(ff: str, fw: int, name: str, out: str) -> None:
    from fontTools.ttLib import TTFont

    src = FONT_FILES[ff]
    if isinstance(src, dict):
        src = src.get(fw) or src[min(src, key=lambda w: abs(w - fw))]
    font = TTFont(os.path.join(repo_root(), src))
    if "fvar" in font:
        from fontTools.varLib import instancer

        axes = {a.axisTag: a for a in font["fvar"].axes}
        loc = {"wght": max(axes["wght"].minValue, min(axes["wght"].maxValue, fw))} if "wght" in axes else {}
        font = instancer.instantiateVariableFont(font, loc)
    font.flavor = None
    nm = font["name"]
    for rec in list(nm.names):
        if rec.nameID in (1, 4, 16):
            nm.setName(name, rec.nameID, rec.platformID, rec.platEncID, rec.langID)
        elif rec.nameID == 6:
            nm.setName(re.sub(r"\W+", "-", name), rec.nameID, rec.platformID, rec.platEncID, rec.langID)
        elif rec.nameID in (2, 17):
            nm.setName("Regular", rec.nameID, rec.platformID, rec.platEncID, rec.langID)
    font["OS/2"].usWeightClass = 400
    font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~0b100001) | 0b1000000  # regular, not bold/italic
    font["head"].macStyle = 0
    font.save(out)


def _ass_col(hex_: str, alpha: int = 0) -> str:
    h = hex_.lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        m = re.match(r"rgba?\((\d+),\s*(\d+),\s*(\d+)", hex_)
        h = "".join(f"{int(v):02X}" for v in m.groups()) if m else "FFFFFF"
    return f"&H{alpha:02X}{h[4:6]}{h[2:4]}{h[0:2]}".upper()


def _t(t: float, up: bool = False) -> str:
    """ASS time (1/100 s). Starts round up and ends round down, so two captions that meet never share a frame."""
    import math

    t = max(0.0, t)
    t = (math.ceil(t * 100 - 1e-6) if up else math.floor(t * 100 + 1e-6)) / 100
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def _esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace("{", "(").replace("}", ")").replace("\n", " ")


def text_items(edit: dict) -> list[dict]:
    return sorted([x for x in edit["items"] if x["enabled"] and x["kind"] in ("caption", "question")], key=lambda x: x["start"])


def needed_fonts(edit: dict) -> set[tuple[str, int]]:
    kit = edit["style"]
    out = set()
    for x in text_items(edit):
        s = CAPSTY.get(str(x["params"].get("style") or kit.get("captionPreset") or "pink"), CAPSTY["pink"])
        out.add((s["ff"], s["fw"]))
    return out


def write_ass(edit: dict, path: str, font_names: dict[tuple[str, int], str]) -> int:
    """Returns how many caption items were drawn."""
    kit = edit["style"]
    W, H = OUT_W, OUT_H
    styles, events = {}, []
    for x in text_items(edit):
        p = x["params"]
        sid = str(p.get("style") or kit.get("captionPreset") or "pink")
        s = CAPSTY.get(sid, CAPSTY["pink"])
        css_px = s["sz"] / 100 * W * (float(p.get("size", 100)) / 100)
        fs = round(css_px * 1.2)  # libass sizes the whole line box; CSS sizes the em
        name = f"S_{sid}_{round(float(p.get('size', 100)))}"
        if name not in styles:
            box = s.get("box")
            border = 3 if box else 1
            outline = round(css_px * 0.25) if box else round((s.get("st") or 0) * css_px * 0.16 / 2, 1)
            if s.get("glow"):
                outline = max(outline, round(css_px * 0.08))
            ocol = _ass_col(box) if box else _ass_col(s["glow"]) if s.get("glow") else "&H00000000"
            back = _ass_col(box) if box else "&H60000000"
            shadow = round(css_px * 0.06) if s.get("sh") else 0
            styles[name] = (f"Style: {name},{font_names.get((s['ff'], s['fw']), 'Helvetica')},{fs},{_ass_col(s['col'])},{_ass_col(s['col'])},"
                            f"{ocol},{back},0,0,0,0,100,100,{1 if s.get('up') else 0},0,{border},{outline},{shadow},5,{round(W * 0.06)},{round(W * 0.06)},0,1")
        text = str(p.get("text", ""))
        text = text.lower() if s.get("low") else text.upper() if s.get("up") else text
        words = text.split()
        if not words:
            continue
        kws = [str(k).upper() for k in p["keywords"]] if isinstance(p.get("keywords"), list) else DEFAULT_KEYWORDS
        hi = _ass_col(str(p.get("hiCol") or s["hi"]))
        y = float(p.get("y", s.get("y", 72)))
        pos = f"\\an5\\pos({W // 2},{round(y / 100 * H)})" + ("\\blur6" if s.get("glow") else "")
        start, dur = float(x["start"]), float(x["duration"])
        anim = str(p.get("anim", "none"))
        n = len(words)
        wt = p.get("wordTimes") if isinstance(p.get("wordTimes"), list) and len(p["wordTimes"]) == n and not x.get("edited") else None
        times = [float(v) for v in wt] if wt else [0.7 * dur * i / n for i in range(n)]
        karaoke = bool(p.get("karaoke")) and wt is not None

        always = {int(v) for v in p["lit"] if isinstance(v, (int, float))} if isinstance(p.get("lit"), list) else set()
        brk = int(p["breakAfter"]) if isinstance(p.get("breakAfter"), (int, float)) else -1

        def word(i: int, shown: int, lit: int | None) -> str:
            core = re.sub(r"[^A-Z0-9']", "", words[i].upper())
            col = hi if (lit == i or i in always or (lit is None and not s.get("ref") and core in kws)) else None
            w = _esc(words[i])
            if col:
                w = f"{{\\c{col}}}{w}{{\\c{_ass_col(s['col'])}}}"
            if i >= shown:
                w = f"{{\\alpha&HFF&}}{w}{{\\alpha&H00&}}"
            return w + ("\\N" if i == brk and i + 1 < n else "")

        def join(parts) -> str:
            parts = list(parts)
            return "".join(x + ("" if x.endswith("\\N") or k + 1 == len(parts) else " ") for k, x in enumerate(parts))

        if anim == "word" or karaoke:
            for i in range(n):
                a = start + times[i]
                b = start + times[i + 1] if i + 1 < n else start + dur
                if b - a <= 0.005:
                    continue
                shown = n if karaoke else i + 1
                events.append(f"Dialogue: 0,{_t(a, True)},{_t(b)},{name},,0,0,0,,{{{pos}}}" + join(word(j, shown, i if karaoke else None) for j in range(n)))
        else:
            pop = "\\fscx82\\fscy82\\t(0,160,\\fscx100\\fscy100)" if anim == "pop" else ""
            events.append(f"Dialogue: 0,{_t(start, True)},{_t(start + dur)},{name},,0,0,0,,{{{pos}{pop}}}" + join(word(j, n, None) for j in range(n)))
    hdr = (f"[Script Info]\nScriptType: v4.00+\nPlayResX: {W}\nPlayResY: {H}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\n"
           "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, "
           "ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n")
    with open(path, "w") as f:
        f.write(hdr + "\n".join(styles.values()) + "\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
                + "\n".join(events) + "\n")
    return len(text_items(edit))
