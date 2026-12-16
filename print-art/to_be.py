"""Dad to Be / Mom to Be tees: playful lettering for white shirts.
Run: python print-art/to_be.py [font]   ->  print-ready/dad-to-be.png, mom-to-be.png (300 dpi, transparent)
     python print-art/to_be.py sheet    ->  output/to-be-fonts.jpg (font comparison)
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = {
    "luckiest": "LuckiestGuy-Regular.ttf",
    "sniglet": "Sniglet-ExtraBold.ttf",
    "pacifico": "Pacifico-Regular.ttf",
    "lobster": "Lobster-Regular.ttf",
}
INK = (62, 53, 44)        # espresso, same as the other tees on light shirts
HEART = (214, 84, 84)     # warm red accent
REF = "PSALM 127:3"
W = 2700                  # 9 in at 300 dpi


def heart(d, cx, cy, s, fill):
    r = s // 4
    d.ellipse([cx - 2 * r, cy - r, cx, cy + r], fill=fill)
    d.ellipse([cx, cy - r, cx + 2 * r, cy + r], fill=fill)
    d.polygon([(cx - 2 * r + 2, cy + r // 3), (cx + 2 * r - 2, cy + r // 3), (cx, cy + 2 * r + r // 2)], fill=fill)


def art(word, font_key, scale=1.0):
    f = os.path.join(HERE, "fonts", FONTS[font_key])
    big = ImageFont.truetype(f, int(820 * scale))
    small = ImageFont.truetype(f, int(380 * scale))
    ref = ImageFont.truetype(os.path.join(HERE, "fonts", "DejaVuSans-Bold.ttf"), int(90 * scale))
    img = Image.new("RGBA", (int(W * scale), int(2000 * scale)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = img.width // 2
    b = d.textbbox((0, 0), word, font=big)
    y = int(40 * scale)
    d.text((cx - (b[2] - b[0]) // 2 - b[0], y - b[1]), word, font=big, fill=INK)
    y += b[3] - b[1] + int(70 * scale)
    t = "to be"
    sb = d.textbbox((0, 0), t, font=small)
    hs = int(300 * scale)
    tw = sb[2] - sb[0] + int(60 * scale) + hs
    x = cx - tw // 2
    d.text((x - sb[0], y - sb[1]), t, font=small, fill=INK)
    heart(d, x + sb[2] - sb[0] + int(60 * scale) + hs // 2, y + (sb[3] - sb[1]) // 2 - hs // 6, hs, HEART)
    y += sb[3] - sb[1] + int(110 * scale)
    # Letter-spaced verse reference.
    rx = cx - sum(d.textlength(ch, font=ref) + 18 * scale for ch in REF) // 2
    for ch in REF:
        d.text((rx, y), ch, font=ref, fill=INK)
        rx += d.textlength(ch, font=ref) + 18 * scale
    y += int(110 * scale)
    return img.crop((0, 0, img.width, y)).crop(img.crop((0, 0, img.width, y)).getbbox())


def sheet():
    tiles = []
    for k in FONTS:
        tile = Image.new("RGB", (1300, 700), (250, 250, 248))
        dd = ImageDraw.Draw(tile)
        for i, w in enumerate(["Dad", "Mom"]):
            a = art(w, k, 0.2)
            tile.paste(a, (40 + i * 640 + (560 - a.width) // 2, 120 + (520 - a.height) // 2), a)
        dd.text((30, 25), k, fill=(120, 120, 120), font=ImageFont.truetype(os.path.join(HERE, "fonts", "DejaVuSans-Bold.ttf"), 40))
        tiles.append(tile)
    out = Image.new("RGB", (2620, 1420), (210, 210, 210))
    for i, t in enumerate(tiles):
        out.paste(t, (10 + (i % 2) * 1305, 10 + (i // 2) * 705))
    p = os.path.join(HERE, "output", "to-be-fonts.jpg")
    out.save(p, quality=88)
    print(p)


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else "luckiest"
    if arg == "sheet":
        sheet()
    else:
        for w in ["Dad", "Mom"]:
            a = art(w, arg, 1.45)  # Mom about 9 in wide; Dad uses the same letter size
            p = os.path.join(HERE, "print-ready", f"{w.lower()}-to-be.png")
            a.save(p, dpi=(300, 300))
            print(p, a.size)
