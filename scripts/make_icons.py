"""
Membuat ikon aplikasi (PWA) secara terprogram.

    python3 scripts/make_icons.py

Membutuhkan Pillow (`pip install pillow`). Hasil: public/icons/icon-192.png,
icon-512.png, dan maskable-512.png. Ikon berupa kartu 6-6 di atas meja hijau
dengan bingkai emas.
"""

import math
import os

from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icons")
SS = 4  # supersampling

FELT_INNER = (26, 97, 69)
FELT_OUTER = (5, 26, 18)
GOLD = (212, 175, 55)
GOLD_LIGHT = (246, 226, 160)
GOLD_DARK = (140, 108, 32)
IVORY = (248, 242, 226)
IVORY_SHADE = (228, 217, 190)
INK = (27, 22, 12)

# posisi titik untuk angka 6 pada grid 3x3 (baris, kolom)
PIPS_6 = [(r, c) for r in range(3) for c in (0, 2)]


def gradient(size: int) -> Image.Image:
    small = 128
    img = Image.new("RGB", (small, small))
    px = img.load()
    c = (small - 1) / 2
    maxr = math.hypot(c, c)
    for y in range(small):
        for x in range(small):
            t = min(1.0, math.hypot(x - c, y - c) / maxr) ** 1.3
            px[x, y] = tuple(int(FELT_INNER[i] + (FELT_OUTER[i] - FELT_INNER[i]) * t) for i in range(3))
    return img.resize((size, size), Image.BICUBIC)


def tile_layer(size: int, tile_h: float, angle: float) -> Image.Image:
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    h = int(size * tile_h)
    w = int(h * 0.5)
    x0 = (size - w) // 2
    y0 = (size - h) // 2
    radius = int(w * 0.17)

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off = int(size * 0.018)
    sd.rounded_rectangle([x0 + off, y0 + off * 2, x0 + w + off, y0 + h + off * 2], radius, fill=(0, 0, 0, 170))
    shadow = shadow.filter(ImageFilter.GaussianBlur(size * 0.016))
    layer = Image.alpha_composite(layer, shadow)

    d = ImageDraw.Draw(layer)
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius, fill=IVORY, outline=GOLD_DARK, width=max(2, size // 170))
    # sedikit bayangan di sisi kanan-bawah
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius, outline=IVORY_SHADE, width=max(1, size // 400))

    mid = y0 + h // 2
    pad = int(w * 0.12)
    d.line([(x0 + pad, mid), (x0 + w - pad, mid)], fill=(96, 74, 30), width=max(2, size // 200))

    cell = (w - 2 * pad) / 3
    pip_r = cell * 0.34
    for half in (0, 1):
        top = y0 + pad if half == 0 else mid + pad
        for r, c in PIPS_6:
            cx = x0 + pad + cell * (c + 0.5)
            cy = top + cell * (r + 0.5)
            d.ellipse([cx - pip_r, cy - pip_r, cx + pip_r, cy + pip_r], fill=INK)

    return layer.rotate(angle, resample=Image.BICUBIC, expand=False)


def make_icon(size: int, maskable: bool) -> Image.Image:
    big = size * SS
    base = gradient(big).convert("RGBA")

    if not maskable:
        # bingkai emas tipis
        ring = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        rd = ImageDraw.Draw(ring)
        inset = int(big * 0.035)
        rd.rounded_rectangle([inset, inset, big - inset, big - inset], int(big * 0.2), outline=GOLD, width=max(2, big // 110))
        base = Image.alpha_composite(base, ring)

    tile = tile_layer(big, 0.56 if maskable else 0.72, -12)
    base = Image.alpha_composite(base, tile)

    if not maskable:
        # sudut membulat
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], int(big * 0.22), fill=255)
        base.putalpha(mask)

    return base.resize((size, size), Image.LANCZOS)


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, size, maskable in (
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("maskable-512.png", 512, True),
    ):
        path = os.path.join(OUT_DIR, name)
        make_icon(size, maskable).save(path, optimize=True)
        print("ditulis:", os.path.relpath(path))


if __name__ == "__main__":
    main()
