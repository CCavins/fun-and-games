#!/usr/bin/env python3
"""
Prepare Picture Snap's pictures for the web. Run from the repo root.

  python3 scripts/jigsaw-pictures.py add FOLDER   crop FOLDER/*.png (or .jpg) to 2:3 at 800x1200 WebP
  python3 scripts/jigsaw-pictures.py thumbs       rebuild thumbs.webp in the order of pictures.ts

Each picture gets the lowest quality that still measures as the same image
(structural similarity), so calm pictures come out small and busy ones keep detail.
"""
import io
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

FOLDER = Path('src/jigsaw')
SIZE = (800, 1200)
MATCH = 0.95


def similarity(a, b):
    """Mean structural similarity over 8x8 blocks, mostly on brightness."""
    total = 0.0
    for channel, weight in zip(range(3), (0.8, 0.1, 0.1)):
        x, y = (np.asarray(image.convert('YCbCr'), dtype=np.float64)[..., channel] for image in (a, b))
        h, w = (x.shape[0] // 8 * 8, x.shape[1] // 8 * 8)
        x, y = (v[:h, :w].reshape(h // 8, 8, w // 8, 8) for v in (x, y))
        mx, my = x.mean((1, 3)), y.mean((1, 3))
        vx, vy = x.var((1, 3)), y.var((1, 3))
        cov = (x * y).mean((1, 3)) - mx * my
        c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
        total += weight * (((2 * mx * my + c1) * (2 * cov + c2)) / ((mx ** 2 + my ** 2 + c1) * (vx + vy + c2))).mean()
    return total


def encode(image, quality):
    out = io.BytesIO()
    image.save(out, 'WEBP', quality=quality, method=6)
    return out.getvalue()


def smallest(image):
    low, high = 55, 90
    while low < high:
        middle = (low + high) // 2
        if similarity(image, Image.open(io.BytesIO(encode(image, middle)))) >= MATCH:
            high = middle
        else:
            low = middle + 1
    return encode(image, low), low


def add(source):
    for path in sorted(Path(source).iterdir()):
        if path.suffix not in ('.png', '.jpg'):
            continue
        image = ImageOps.fit(Image.open(path).convert('RGB'), SIZE, Image.LANCZOS)
        data, quality = smallest(image)
        (FOLDER / 'pictures' / f'{path.stem}.webp').write_bytes(data)
        print(f'{path.stem}: q{quality}, {len(data) // 1024} KB')


def thumbs():
    ids = re.findall(r"(?:\{ id: |made\()'(\w+)'", (FOLDER / 'pictures.ts').read_text())
    sheet = Image.new('RGB', (128 * 10, 192 * -(-len(ids) // 10)), '#1c2a58')
    for i, name in enumerate(ids):
        image = Image.open(FOLDER / 'pictures' / f'{name}.webp').convert('RGB')
        sheet.paste(ImageOps.fit(image, (128, 192), Image.LANCZOS), (i % 10 * 128, i // 10 * 192))
    sheet.save(FOLDER / 'thumbs.webp', 'WEBP', quality=72, method=6)
    print(f'{len(ids)} thumbnails, {(FOLDER / "thumbs.webp").stat().st_size // 1024} KB')


if __name__ == '__main__':
    if sys.argv[1:2] == ['add'] and len(sys.argv) == 3:
        add(sys.argv[2])
    elif sys.argv[1:] == ['thumbs']:
        thumbs()
    else:
        sys.exit(__doc__)
