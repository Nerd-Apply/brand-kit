#!/usr/bin/env python3
"""make-employer-logos.py: Nerd University's employer marks, made here so no real employer's logo is in the kit.

  python3 -I nerd-university/tools/make-employer-logos.py

Each mark is the employer's name set in Albert Sans 700 (assets/fonts/albert-sans-700-normal.woff2), ink #1E1E20 on
transparent, at the pixel size of the guide's logo it replaces (tools/cut-assets.py LOGO). The name takes one line, or
two when it is two words and that sets it larger, at the largest size that fits inside a small margin, centred. It is
set at 8 times the size and scaled down, so a name a few pixels high keeps even spacing (hinting at 7px does not).
Writes assets/guide/employer-<id>.png.
"""
import pathlib
from PIL import Image, ImageDraw, ImageFont

NU = pathlib.Path(__file__).resolve().parents[1]
FONT = NU / "assets/fonts/albert-sans-700-normal.woff2"
INK = (0x1E, 0x1E, 0x20, 255)
MARKS = {  # file: (name, (width, height) of the logo it replaces)
    "employer-nerdstay.png": ("Nerdstay", (105, 105)),             # was Airbnb
    "employer-nerdlight.png": ("Nerdlight Systems", (42, 44)),     # was Anduril
    "employer-nerdtally.png": ("Nerdtally", (46, 46)),             # was Datadog
    "employer-nerdframe.png": ("Nerdframe", (42, 46)),             # was Figma
    "employer-nerdgene.png": ("Nerdgene", (106, 105)),             # was Moderna
    "employer-nerdpay.png": ("Nerdpay", (42, 46)),                 # was Stripe
    "employer-nerdride.png": ("Nerdride", (46, 44)),               # was Zoox
    "employer-nerdindex.png": ("Nerdindex", (46, 46)),             # was S&P Global
}
MARGIN = 0.08   # of the shorter side, kept clear all round
OVER = 8        # set this many times larger, then scaled down


def layouts(name):
    yield name
    if " " in name:
        yield name.replace(" ", "\n", 1)


def fit(text, w, h):
    """The largest font size at which the text's ink fits w x h; with its box at that size."""
    best = None
    for size in range(4, 400):
        f = ImageFont.truetype(str(FONT), size)
        box = ImageDraw.Draw(Image.new("L", (1, 1))).multiline_textbbox((0, 0), text, font=f, align="center", spacing=size * 0.1)
        if box[2] - box[0] > w or box[3] - box[1] > h:
            break
        best = (size, f, box)
    return best


def make(name, size):
    w, h = size[0] * OVER, size[1] * OVER
    pad = round(min(w, h) * MARGIN)
    choice = max((fit(t, w - 2 * pad, h - 2 * pad) + (t,) for t in layouts(name)), key=lambda c: c[0])
    pt, font, box, text = choice
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    x = (w - (box[2] - box[0])) / 2 - box[0]
    y = (h - (box[3] - box[1])) / 2 - box[1]
    ImageDraw.Draw(im).multiline_text((x, y), text, font=font, fill=INK, align="center", spacing=pt * 0.1)
    return im.resize(size, Image.LANCZOS), pt / OVER, text


for file, (name, size) in MARKS.items():
    im, pt, text = make(name, size)
    im.save(NU / "assets/guide" / file, "PNG", optimize=True)
    print(f"  {file} {size[0]}x{size[1]} {pt:g}px {text!r}")
