# origin: own build. Turns painted cards (PNG) into what the app shows: a small WebP, its depth (near is white) and the colour of its paper.
# Run it from `bos`:  python3 bin/cards/cut.py <folder with PNG files> <depth_anything_v2_small.onnx>
# Needs onnxruntime, numpy and Pillow. The depth model is Depth Anything V2 small, Apache-2.0
# (huggingface.co/onnx-community/depth-anything-v2-small, onnx/model_quantized.onnx, 27 MB). It is a tool: it never ships.
import json, sys
from pathlib import Path
import numpy as np, onnxruntime as ort
from PIL import Image, ImageFilter

src, model = Path(sys.argv[1]), sys.argv[2]
out = Path(__file__).resolve().parents[2] / 'src/scenery/cards'; out.mkdir(parents=True, exist_ok=True)
opt = ort.SessionOptions(); opt.intra_op_num_threads = 3; opt.log_severity_level = 3
net = ort.InferenceSession(model, opt, providers=['CPUExecutionProvider'])

def depth(im):
    w, h = im.size; high = 700; wide = round(high * w / h / 14) * 14
    x = np.asarray(im.resize((wide, high), Image.LANCZOS), np.float32) / 255
    x = ((x - [.485, .456, .406]) / [.229, .224, .225]).transpose(2, 0, 1)[None].astype(np.float32)
    d = net.run(None, {net.get_inputs()[0].name: x})[0].squeeze(); lo, hi = np.percentile(d, [1, 99.5])
    g = Image.fromarray((np.clip((d - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)).resize((400, round(400 * h / w)), Image.BICUBIC)
    # A crisp edge moves cleanly; a soft one smears.
    return g.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.6))

for file in sorted([*src.glob('*.png'), *src.glob('road/*.png')]):
    road = file.parent.name == 'road'; name = 'road-' + file.stem.split('-', 1)[1] if road else file.stem
    if (out / f'{name}.webp').exists() and (out / f'{name}.webp').stat().st_mtime > file.stat().st_mtime: continue
    im = Image.open(file).convert('RGB')
    im.resize((560, 560) if road else (640, 960), Image.LANCZOS).save(out / f'{name}.webp', quality=78, method=6)
    depth(im).save(out / f'{name}-depth.webp', quality=84, method=6)
    print(name, (out / f'{name}.webp').stat().st_size)

# The list is made from what lies in the folder, so that no picture is named that is not there.
rows = []
CREAM, DARK = '#f7e8ca', '#2b160c'
def light(c):
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]; v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]
def apart(a, b): a, b = sorted((light(a), light(b)), reverse=True); return (a + .05) / (b + .05)
def ink(paper):
    """Cream like the lamp where the paper is dark, dark where it is light, and in between the foot of the card a shade darker."""
    if apart(paper, DARK) >= 5: return DARK, 0
    for shade in range(0, 60, 2):
        if apart('#' + ''.join('%02x' % round(int(paper[i:i + 2], 16) * (1 - shade / 100)) for i in (1, 3, 5)), CREAM) >= 5: return CREAM, shade / 100
for file in sorted(out.glob('*.webp')):
    name = file.stem
    if name.endswith('-depth'): continue
    im = Image.open(file).convert('RGB'); w, h = im.size
    low = np.asarray(im.crop((int(w * .1), int(h * .9), int(w * .9), int(h * .985))), np.float32).reshape(-1, 3)
    paper = '#%02x%02x%02x' % tuple(int(round(v)) for v in np.median(low, 0)); at = lambda f: f"new URL('./cards/{f}.webp', import.meta.url).href"
    deep = f", depth: {at(name + '-depth')}" if (out / f'{name}-depth.webp').exists() else ''
    words, shade = ink(paper)
    rows.append(f"  '{name}': {{ paper: '{paper}', ink: '{words}', {f'shade: {shade}, ' if shade else ''}{'square: true, ' if w == h else ''}scene: {at(name)}{deep} }},")
(out.parent / 'cards.ts').write_text("""// origin: own build. Written by bin/cards/cut.py from the pictures in ./cards: each card, its depth and the colour of its paper. Fetched when drawn.
export interface CardArt { /** The colour at its foot. */ paper: string; /** What reads on it. */ ink: string; /** How much darker the foot has to be for that. */ shade?: number; /** One by one instead of 2 by 3: its scene fills the upper three quarters. */ square?: true; scene: string; depth?: string }
const pictures = {
""" + '\n'.join(rows) + """
} satisfies Record<string, CardArt>
export type CardPicture = keyof typeof pictures
export const CARD_PICTURES: Readonly<Record<CardPicture, CardArt>> = pictures
export const isCardPicture = (name: string): name is CardPicture => name in pictures
""")
