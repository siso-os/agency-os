"""Draw a seamless procedural cork tile in NumPy and Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE = 512
OUT = Path(__file__).resolve().parent / 'cork.webp'


def seamless_noise(rng, grid, size):
    base = rng.random((grid, grid), dtype=np.float32)
    tiled = np.tile(base, (3, 3))
    im = Image.fromarray((tiled * 255).astype(np.uint8), mode='L')
    up = im.resize((size * 3, size * 3), Image.Resampling.BICUBIC)
    arr = np.asarray(up, dtype=np.float32) / 255.0
    return arr[size:size * 2, size:size * 2]


def make_cork():
    rng = np.random.default_rng(20261231)
    # Build on a 3x3 periodic canvas so every rotated grain wraps seamlessly.
    pad = 40
    span = SIZE + pad * 2
    low = seamless_noise(rng, 14, SIZE)
    mid = seamless_noise(rng, 44, SIZE)
    fine = seamless_noise(rng, 128, SIZE)

    base = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
    base += np.array([186.0, 134.0, 82.0], dtype=np.float32)
    base += ((low - 0.5) * 26.0 + (mid - 0.5) * 20.0 + (fine - 0.5) * 14.0)[..., None] * np.array([1.0, 0.86, 0.68], dtype=np.float32)
    tiled = np.tile(np.clip(base, 0, 255).astype(np.uint8), (3, 3, 1))
    im = Image.fromarray(tiled[SIZE - pad:SIZE * 2 + pad, SIZE - pad:SIZE * 2 + pad], mode='RGB').convert('RGBA')
    overlay = Image.new('RGBA', (span, span), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    palette = [
        (146, 96, 52),
        (168, 118, 68),
        (194, 144, 92),
        (212, 166, 114),
        (132, 84, 44),
        (178, 126, 74),
    ]

    # Irregular rotated cork granules wrapped periodically across tile boundaries.
    for _ in range(1800):
        cx = float(rng.uniform(0, SIZE))
        cy = float(rng.uniform(0, SIZE))
        rx = float(rng.uniform(3.5, 10.5))
        ry = float(rng.uniform(2.5, 7.5))
        ang = float(rng.uniform(0, np.pi))
        n_pts = int(rng.integers(5, 8))
        thetas = np.sort(rng.uniform(0, 2 * np.pi, n_pts))
        radii = rng.uniform(0.72, 1.15, n_pts)
        ca, sa = np.cos(ang), np.sin(ang)
        local = []
        for th, rd in zip(thetas, radii):
            px = np.cos(th) * rx * rd
            py = np.sin(th) * ry * rd
            local.append((px * ca - py * sa, px * sa + py * ca))
        r, g, b = palette[int(rng.integers(0, len(palette)))]
        jitter = rng.integers(-9, 10, 3)
        col = (
            int(np.clip(r + jitter[0], 0, 255)),
            int(np.clip(g + jitter[1], 0, 255)),
            int(np.clip(b + jitter[2], 0, 255)),
            int(rng.integers(85, 165)),
        )
        for ox in (-SIZE, 0, SIZE):
            for oy in (-SIZE, 0, SIZE):
                x0 = cx + ox + pad
                y0 = cy + oy + pad
                if -20 <= x0 <= span + 20 and -20 <= y0 <= span + 20:
                    pts = [(x0 + dx, y0 + dy) for dx, dy in local]
                    draw.polygon(pts, fill=col)

    # Fine dark cork crevices / pores.
    for _ in range(520):
        cx = float(rng.uniform(0, SIZE))
        cy = float(rng.uniform(0, SIZE))
        rx = float(rng.uniform(1.2, 4.2))
        ry = float(rng.uniform(0.9, 2.8))
        ang = float(rng.uniform(0, np.pi))
        thetas = np.linspace(0, 2 * np.pi, 6, endpoint=False)
        ca, sa = np.cos(ang), np.sin(ang)
        local = [(np.cos(th) * rx * ca - np.sin(th) * ry * sa,
                  np.cos(th) * rx * sa + np.sin(th) * ry * ca) for th in thetas]
        col = (88, 52, 26, int(rng.integers(55, 125)))
        for ox in (-SIZE, 0, SIZE):
            for oy in (-SIZE, 0, SIZE):
                x0 = cx + ox + pad
                y0 = cy + oy + pad
                if -10 <= x0 <= span + 10 and -10 <= y0 <= span + 10:
                    draw.polygon([(x0 + dx, y0 + dy) for dx, dy in local], fill=col)

    im = Image.alpha_composite(im, overlay).convert('RGB')
    tile = np.asarray(im.crop((pad, pad, pad + SIZE, pad + SIZE)), dtype=np.float32)
    grain = rng.normal(0.0, 1.0, (SIZE, SIZE)).astype(np.float32)
    tile += grain[..., None] * np.array([6.0, 5.0, 4.0], dtype=np.float32)
    arr = np.clip(tile, 0, 255).astype(np.uint8)
    # Seamless subtle softening on 3x3 tiled copy.
    soft = Image.fromarray(np.tile(arr, (3, 3, 1)), mode='RGB').filter(ImageFilter.GaussianBlur(radius=0.7))
    soft.crop((SIZE, SIZE, SIZE * 2, SIZE * 2)).save(OUT, quality=86, method=6)


if __name__ == '__main__':
    make_cork()
