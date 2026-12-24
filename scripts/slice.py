#!/usr/bin/env python3
"""Cut a transparent sheet laid out as a grid into one evenly spaced WebP atlas.

  python3 scripts/slice.py sheet.png out.webp COLS ROWS CELL_W CELL_H [center]

Each grid square is trimmed to what is drawn in it, scaled to fit the cell and
stood on the cell's bottom edge, so figures line up however they were generated.
"""
import sys
from PIL import Image


def main():
    source, target = sys.argv[1], sys.argv[2]
    cols, rows, cell_w, cell_h = map(int, sys.argv[3:7])
    centred = sys.argv[7:8] == ['center']
    sheet = Image.open(source).convert('RGBA')
    atlas = Image.new('RGBA', (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
    for row in range(rows):
        for col in range(cols):
            square = sheet.crop((sheet.width * col // cols, sheet.height * row // rows,
                                 sheet.width * (col + 1) // cols, sheet.height * (row + 1) // rows))
            # Faint pixels are generator noise, not part of the figure.
            box = square.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
            if not box:
                sys.exit(f'Nothing drawn at column {col}, row {row}')
            art = square.crop(box)
            scale = min((cell_w - 4) / art.width, (cell_h - 4) / art.height)
            art = art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)
            # Icons sit in the middle of their cell; characters stand on its floor.
            top = row * cell_h + (cell_h - art.height) // 2 if centred else (row + 1) * cell_h - art.height - 2
            atlas.alpha_composite(art, (col * cell_w + (cell_w - art.width) // 2, top))
    atlas.save(target, 'WEBP', quality=86, method=6)
    print(target, atlas.size)


main()
