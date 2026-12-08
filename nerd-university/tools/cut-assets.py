#!/usr/bin/env python3
"""cut-assets.py: Nerd University's pictures, all from its one source, the sample guide.

  python3 -I schools/nerd-university/tools/cut-assets.py <guide pdf page images folder> <Sales Demos images.json> <Viewer mark.png>

Nerd University is Nerd Apply's fictional sample college. It has no website; everything about it is in
NerdApply_Sales_Demos/sample-guides/John_Doe_-_Nerd_University_Opportunity_Guide_for_John_Doe__preview.pdf
(20 pages, each one 680x880 JPEG; `pdfimages -png <pdf> <folder>/pg` writes pg-000.png .. pg-019.png).
NerdApply_Sales_Demos/schools/nerdu/images.json holds crops already cut from those pages (schools/nerdu/build_images.py);
the seal is the one the Opportunity Viewer serves (apps/web/public/schools/nerd-university/mark.png).
Boxes are (page, x0, y0, x1, y1) in the 680x880 page image, page counted from 1. The guide is a low-resolution
preview, so every picture here is soft at print size: a sample, not a print master.
"""
import base64, io, json, pathlib, sys
from PIL import Image, ImageDraw

pages, demo_json, seal = map(pathlib.Path, sys.argv[1:4])
out = pathlib.Path(__file__).resolve().parents[1] / "assets" / "guide"
out.mkdir(parents=True, exist_ok=True)
PG = {}


def page(n):
    if n not in PG:
        PG[n] = Image.open(pages / f"pg-{n - 1:03d}.png").convert("RGB")
    return PG[n]


def save(im, name, fmt="JPEG"):
    p = out / name
    if fmt == "PNG": im.save(p, "PNG", optimize=True)
    else: im.convert("RGB").save(p, "JPEG", quality=90)
    print(" ", p.name, im.size)


BOX = {
    "cover.jpg": (1, 0, 175, 680, 635),          # cover: the columned hall on the lawn, below the guide's title and seal
    "back.jpg": (20, 0, 160, 680, 635),          # back cover: the oak and the brick path
    "professors-reading-room.jpg": (8, 0, 0, 680, 540),   # above the guide's own title   # "Meet Your Professors": the domed reading room
    "opener-clubs.jpg": (5, 0, 0, 620, 100),     # page 5 bands, cut above their titles and left of their numerals
    "opener-community.jpg": (5, 0, 177, 620, 290),
    "opener-campus.jpg": (5, 0, 353, 620, 470),
    "opener-career.jpg": (5, 0, 529, 620, 640),
    "opener-road.jpg": (5, 0, 706, 620, 830),
    "career-header.jpg": (14, 0, 0, 680, 165),   # students outside a glass hall, above "See the Career Ahead"
    "road-destination.jpg": (16, 70, 405, 610, 742),     # "South San Francisco, California": move-in on the lawn
    "history-2011.jpg": (18, 143, 79, 680, 237),  # Lantern Hall
    "history-2015.jpg": (18, 143, 241, 680, 398), # first graduation, Rotunda Library lawn
    "history-2016.jpg": (18, 143, 402, 680, 557), # Tradewind Hall
    "history-2024.jpg": (18, 143, 562, 680, 717), # Saltmarsh Science Center
    "history-2027.jpg": (18, 143, 722, 680, 880), # Launch Week
    "qr.png": (20, 440, 716, 576, 852),          # the guide's QR code
}
PORTRAIT = {  # page 9, the five professors
    "prof-colin-brandt.jpg": (9, 46, 52, 171, 177),
    "prof-rebecca-thorsen.jpg": (9, 46, 216, 171, 341),
    "prof-keiko-donnelly.jpg": (9, 46, 380, 171, 505),
    "prof-andrew-hsieh.jpg": (9, 46, 544, 171, 669),
    "prof-gregory-albrecht.jpg": (9, 46, 708, 171, 833),
}
LOGO = {  # pages 14-15, "See the Career Ahead" and "More Jobs in This Lane": the employers' marks as the guide prints them
    # the guide's eight employer marks were real employers' logos: none is cut; made marks take their places
    # (tools/make-employer-logos.py)
}
CIRCLE = {  # pages 10-11, "Meet Your Fellow Nerds": the whole circles
    "class-1.jpg": (10, 180, 148, 412, 388),
    "class-2.jpg": (10, 380, 438, 578, 636),
    "class-3.jpg": (10, 338, 760, 454, 876),
    "class-4.jpg": (11, 412, 56, 668, 294),
    "class-5.jpg": (11, 168, 256, 356, 444),
    "class-6.jpg": (11, 414, 592, 664, 842),
}
for name, b in {**BOX, **PORTRAIT, **LOGO}.items():
    save(page(b[0]).crop(b[1:]), name, "PNG" if name.endswith(".png") else "JPEG")
for name, (n, x0, y0, x1, y1) in CIRCLE.items():  # inside the white ring: the square the circle holds, a little loose
    i = round((x1 - x0) * 0.12)
    save(page(n).crop((x0 + i, y0 + i, x1 - i, y1 - i)), name)

# spreads: the campus map (pages 12 and 13) and the road (page 17 on the right, a white verso), 1360x880 like the 1224x792 pt spread
m = Image.new("RGB", (1360, 880), "white"); m.paste(page(12), (0, 0)); m.paste(page(13), (680, 0)); save(m, "campus-map.jpg")
r = Image.new("RGB", (1360, 880), "white"); r.paste(page(17), (680, 0)); save(r, "road.jpg")

# crops the Sales Demos already cut from the same pages
demo = json.loads(demo_json.read_text(encoding="utf-8"))
for k in ("mascot", "ledger", "trading", "rotunda", "wharf", "saltmarsh", "dining", "breakwater", "movein", "fellows", "capstone",
          "fin", "fin2200", "fin3200", "fin4100", "iof", "ugr", "coop", "chess", "pcg", "finsoc", "reclub", "sif", "econ", "quant", "entre"):
    head, b64 = demo[k].split(",", 1)
    im = Image.open(io.BytesIO(base64.b64decode(b64)))
    save(im, f"{k}.png" if "png" in head else f"{k}.jpg", "PNG" if "png" in head else "JPEG")

s = Image.open(seal).convert("RGBA"); save(s, "seal.png", "PNG")
