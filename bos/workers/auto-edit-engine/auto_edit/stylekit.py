"""Style kit phase 1: the reference gives the structure, the brand kit gives the skin.

theme(kit, reference_accent) -> the colours and type the stage draws with (stage.js reads it as SPEC.theme):
  accent, accent2, text, onAccent    her kit's colours (edit.style.colors with use accent / accent2 / text);
  title {family, weight, upper, scale}   her title font (edit.style.fonts with use title, a STYLE_KIT_FONTS id);
  cap {family, weight, upper, color, hi, stroke, box, px, words, chars}   her caption preset (subtitles.CAPSTY).
Each part falls back to the reference's look when her kit has none, and the whole reference look is kept when the
reel's style says keepReferenceLook. `source` says, per part, which one won (it goes into the items' reasons)."""
from __future__ import annotations

import re

from .subtitles import CAPSTY

# STYLE_KIT_FONTS (../../packages/platform-contracts/src/creative-direction.ts) -> the stage's bundled faces (stage/fonts, all SIL OFL)
FONTS = {
    "inter": dict(family="Inter", weights=(100, 900), title=800, cap=700),
    "montserrat": dict(family="Montserrat", weights=(100, 900), title=800, cap=700),
    "poppins": dict(family="Poppins", weights=(800, 900), title=800, cap=800),
    "bebas": dict(family="Bebas Neue", weights=(400, 400), title=400, cap=400, upper=True, scale=1.22),
    "outfit": dict(family="Outfit", weights=(300, 300), title=300, cap=300),
    "cormorant": dict(family="Cormorant Garamond", weights=(300, 700), title=700, cap=700, scale=1.16),
    "pacifico": dict(family="Pacifico", weights=(400, 400), title=400, cap=400, scale=0.92),
    "figtree": dict(family="Figtree", weights=(300, 900), title=800, cap=700),
    "courier": dict(family="Courier Prime", weights=(700, 700), title=700, cap=700),
}
THIN = {"cormorant", "outfit", "pacifico"}   # fine strokes: they get a darker studio to read on a bright wall
FAMILY_ID = {v["family"]: k for k, v in FONTS.items()}
REF_ACCENT2 = "#1FA8EC"   # the reference-standard title's second line
REF_CAP = dict(family="Inter", weight=700, upper=False, color="#FFFFFF", stroke=0, box=None, px=47, words=5, chars=26, preset="clean")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def _hex(c) -> str | None:
    return c if isinstance(c, str) and HEX.match(c) else None


def luminance(hex_: str) -> float:
    r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5))
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4  # noqa: E731
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def on_colour(hex_: str) -> str:
    """Text on a fill of this colour: near-black on light fills, white on dark ones (whichever contrasts more)."""
    L = luminance(hex_)
    return "#0B0F14" if (L + 0.05) / 0.0545 > 1.05 / (L + 0.05) else "#FFFFFF"


def _snap(font: dict, w: int) -> int:
    lo, hi = font["weights"]
    return max(lo, min(hi, w))


def kit_fields(style: dict | None) -> dict:
    """The structured kit fields of a reel's style (edit.style / the job's styleKit)."""
    st = style or {}
    cols = {str(c.get("use") or "").lower(): _hex(c.get("hex")) for c in st.get("colors") or [] if isinstance(c, dict)}
    fonts = {str(f.get("use") or "").lower(): str(f.get("name") or "").lower() for f in st.get("fonts") or [] if isinstance(f, dict)}
    preset = str(st.get("captionPreset") or "").strip().lower()
    return dict(accent=cols.get("accent"), accent2=cols.get("accent2"), text=cols.get("text"),
                titleFont=fonts.get("title") if fonts.get("title") in FONTS else None,
                captionPreset=preset if preset in CAPSTY and preset not in ("cleantitle",) else None,
                keep=bool(st.get("keepReferenceLook")))


def theme(style: dict | None, ref_accent: str) -> dict:
    k = kit_fields(style)
    use = not k["keep"]
    src = {}

    def pick(name, kit_v, ref_v):
        src[name] = "kit" if use and kit_v else "reference"
        return kit_v if use and kit_v else ref_v

    accent = pick("accent", k["accent"], ref_accent)
    accent2 = pick("accent2", k["accent2"] or (k["accent"] if use and k["accent"] else None), REF_ACCENT2)
    text = pick("text", k["text"], "#FFFFFF")
    tf = FONTS[pick("titleFont", k["titleFont"], "inter")]
    title = dict(id=FAMILY_ID[tf["family"]], family=tf["family"], weight=_snap(tf, tf["title"]), upper=bool(tf.get("upper")), scale=tf.get("scale", 1.0),
                 thin=FAMILY_ID[tf["family"]] in THIN)
    preset = pick("captionPreset", k["captionPreset"], "clean")
    if preset == "clean":
        cap = dict(REF_CAP, color=text, hi=accent)
    else:
        cs = CAPSTY[preset]
        fid = FAMILY_ID.get(cs["ff"], "inter")
        f = FONTS[fid]
        px = round(min(80, max(44, cs["sz"] * 10.8)) * f.get("scale", 1.0))
        big = px >= 60
        box = cs.get("box")
        cap = dict(family=f["family"], weight=_snap(f, cs["fw"]), upper=bool(cs.get("up") or f.get("upper")),
                   color=text if src["text"] == "kit" else cs["col"], hi=accent if src["accent"] == "kit" else cs["hi"],
                   stroke=round(4 * float(cs.get("st") or 0), 1), box=box, px=px, words=3 if big else 5, chars=16 if big else 26, preset=preset)
    return dict(accent=accent, accent2=accent2, text=text, onAccent=on_colour(accent), title=title, cap=cap, source=src, keep=k["keep"])


def describe(th: dict) -> str:
    """One line for the items' reasons: what came from her kit and what from the reference."""
    s = th["source"]
    kit = [n for n, v in s.items() if v == "kit"]
    if th["keep"]:
        return "This reel keeps the reference's look (keep reference look is on)."
    if not kit:
        return "Her kit has no colours or fonts yet, so the reference's look is used."
    names = {"accent": f"accent {th['accent']}", "accent2": f"second accent {th['accent2']}", "text": f"text {th['text']}",
             "titleFont": f"title font {th['title']['family']}", "captionPreset": f"caption style {th['cap']['preset']}"}
    return "From her style kit: " + ", ".join(names[n] for n in kit) + "."
