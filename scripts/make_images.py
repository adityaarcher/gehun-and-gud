"""Generates the original product illustrations (SVG) used by the shop.
Run: python3 scripts/make_images.py   (output: public/images/products/*.svg)
"""
import math, os, random

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "images", "products")
os.makedirs(OUT, exist_ok=True)

def wrap(label, bg, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img" aria-label="{label}">'
            f'<rect width="400" height="300" fill="{bg}"/>'
            f'<ellipse cx="200" cy="254" rx="150" ry="17" fill="#3b2318" opacity=".14"/>{body}</svg>')

def seeds(rng, n, cx, cy, rx, ry, fill, w=7, h=3.5):
    out = []
    while len(out) < n:
        x, y = rng.uniform(cx - rx, cx + rx), rng.uniform(cy - ry, cy + ry)
        if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1:
            out.append(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{w}" ry="{h}" fill="{fill}" transform="rotate({rng.randint(0,180)} {x:.0f} {y:.0f})"/>')
    return "".join(out)

def loaf(label, bg, crust, light, score, seed_fill=None, seed_n=0):
    rng = random.Random(label)
    b = (f'<path d="M58 205C58 125 118 92 200 92S342 125 342 205C342 236 322 248 292 248H108C78 248 58 236 58 205Z" fill="{crust}"/>'
         f'<path d="M80 170C95 125 140 106 200 106S305 125 320 170C280 140 120 140 80 170Z" fill="{light}" opacity=".45"/>')
    for x in (128, 175, 222, 269):
        b += f'<path d="M{x} 118 L{x+26} 170" stroke="{score}" stroke-width="9" stroke-linecap="round"/>'
    if seed_fill:
        b += seeds(rng, seed_n, 200, 180, 118, 52, seed_fill)
    return b

def pav():
    b = ""
    for r, y in enumerate((120, 180)):
        for c, x in enumerate((70, 160, 250)):
            b += (f'<rect x="{x}" y="{y}" width="86" height="62" rx="30" fill="#c98b3d"/>'
                  f'<rect x="{x+8}" y="{y+6}" width="70" height="30" rx="15" fill="#e8b765" opacity=".75"/>')
    return b

def garlic():
    b = ""
    for i in range(4):
        x = 58 + i * 78
        b += (f'<g transform="rotate(-8 {x+40} 160)"><rect x="{x}" y="105" width="72" height="120" rx="22" fill="#b87a33"/>'
              f'<rect x="{x+6}" y="111" width="60" height="64" rx="16" fill="#f3d27a"/>'
              f'<rect x="{x+6}" y="111" width="60" height="64" rx="16" fill="#f6e7a8" opacity=".5"/>'
              f'<circle cx="{x+22}" cy="132" r="5" fill="#3f7d3a"/><circle cx="{x+44}" cy="150" r="6" fill="#3f7d3a"/>'
              f'<circle cx="{x+30}" cy="162" r="4" fill="#5a9a47"/><circle cx="{x+52}" cy="126" r="4" fill="#5a9a47"/></g>')
    return b

def nankhatai():
    b = ""
    for x, y in ((115, 150), (200, 128), (285, 150), (158, 208), (243, 208), (200, 175)):
        b += (f'<circle cx="{x}" cy="{y}" r="40" fill="#d9a85f"/><circle cx="{x}" cy="{y}" r="33" fill="#eacb8d"/>'
              f'<path d="M{x-18} {y-10}L{x-4} {y+2}M{x+4} {y-16}L{x+14} {y-2}M{x-12} {y+14}L{x+2} {y+8}" stroke="#c69348" stroke-width="3" stroke-linecap="round"/>'
              f'<circle cx="{x}" cy="{y}" r="6" fill="#7aa35a"/>')
    return b

def jeera():
    rng = random.Random("jeera")
    b = ""
    for x, y in ((130, 175), (215, 150), (290, 190), (200, 205), (110, 215)):
        b += (f'<circle cx="{x}" cy="{y}" r="44" fill="#c9893b"/><circle cx="{x}" cy="{y}" r="37" fill="#e6b872"/>'
              f'<circle cx="{x}" cy="{y}" r="30" fill="none" stroke="#c9893b" stroke-width="3" stroke-dasharray="3 7" stroke-linecap="round"/>'
              + seeds(rng, 9, x, y, 26, 26, "#5b3a1e", 4, 2))
    return b

def rusk():
    b = ""
    for i, (x, y, a) in enumerate(((70, 120, -6), (200, 112, 4), (80, 190, 3), (205, 185, -5))):
        b += (f'<g transform="rotate({a} {x+60} {y+35})"><rect x="{x}" y="{y}" width="125" height="70" rx="16" fill="#b9782f"/>'
              f'<rect x="{x+6}" y="{y+6}" width="113" height="46" rx="12" fill="#dba35a"/>'
              f'<path d="M{x+20} {y+22}h20M{x+55} {y+34}h26M{x+88} {y+20}h16" stroke="#b9782f" stroke-width="4" stroke-linecap="round"/></g>')
    return b

def wedge(bands, top_color, extra=""):
    shape = "M62 238L338 238L338 150Q338 138 322 142L78 190Q62 194 62 208Z"
    out = f'<clipPath id="w"><path d="{shape}"/></clipPath><g clip-path="url(#w)">'
    y = 240
    for h, col in bands:
        out += f'<rect x="50" y="{y-h}" width="300" height="{h}" fill="{col}"/>'
        y -= h
    out += f'<rect x="50" y="120" width="300" height="{y-120}" fill="{top_color}"/></g>'
    return out + extra

def banana_cake():
    fruit = ""
    for x, y in ((120, 178), (170, 168), (222, 158), (274, 150)):
        fruit += (f'<ellipse cx="{x}" cy="{y}" rx="19" ry="12" fill="#f5e3a0" transform="rotate(-14 {x} {y})"/>'
                  f'<circle cx="{x}" cy="{y}" r="3" fill="#c79b3b"/>')
    return wedge([(42, "#d79a45"), (14, "#f1d79b"), (42, "#c98a38")], "#8a5a2b", fruit +
                 '<circle cx="140" cy="150" r="7" fill="#8a5a2b"/><circle cx="250" cy="130" r="7" fill="#8a5a2b"/>')

def pineapple():
    return wedge([(34, "#f1d48b"), (16, "#fff6e0"), (34, "#f1d48b"), (14, "#fff6e0")], "#f2c230",
                 '<circle cx="290" cy="132" r="13" fill="#b32424"/><path d="M290 119q6-12 14-12" stroke="#3f7d3a" stroke-width="4" fill="none"/>'
                 '<path d="M110 176l22-10M160 166l22-10M210 156l22-10" stroke="#e0a915" stroke-width="5" stroke-linecap="round"/>')

def choc_cake():
    b = ""
    for i, y in enumerate((190, 148, 106)):
        b += f'<rect x="92" y="{y}" width="216" height="42" rx="6" fill="#4b2a1c"/>'
        if i < 2:
            b += f'<rect x="92" y="{y-6}" width="216" height="10" rx="5" fill="#f3dcc0"/>'
    b += '<path d="M88 112Q88 92 108 92H292Q312 92 312 112V118Q300 118 298 134Q296 146 286 134Q280 122 270 134Q262 150 252 134Q244 120 232 136Q224 150 214 134Q206 120 196 134Q186 150 176 134Q168 122 158 136Q150 148 142 134Q132 120 122 134Q114 148 106 130Q98 118 88 120Z" fill="#2f1810"/>'
    b += '<circle cx="200" cy="84" r="14" fill="#c01f2f"/><circle cx="195" cy="79" r="4" fill="#fff" opacity=".5"/><path d="M200 70q8-18 20-18" stroke="#3f7d3a" stroke-width="4" fill="none"/>'
    return b

def fruit_cake():
    rng = random.Random("fruit")
    b = ('<rect x="62" y="110" width="276" height="136" rx="22" fill="#5a2f1a"/>'
         '<path d="M62 135Q80 112 110 120Q140 100 175 118Q215 98 250 118Q290 102 320 120Q338 125 338 138V135Q338 120 322 112H78Q62 116 62 135Z" fill="#fff4e0"/>')
    cols = ["#c9243a", "#e08b24", "#3f7d3a", "#f0cf5a", "#8c2f72"]
    for _ in range(34):
        x, y = rng.randint(82, 318), rng.randint(150, 232)
        b += f'<circle cx="{x}" cy="{y}" r="{rng.randint(5,9)}" fill="{rng.choice(cols)}"/>'
    return b

def cupcake():
    b = '<path d="M130 160H270L252 244H148Z" fill="#2c8c8a"/>'
    for x in range(156, 250, 18):
        b += f'<path d="M{x} 164L{x+(-3 if x<200 else 3)} 242" stroke="#1d6b69" stroke-width="3"/>'
    b += ('<ellipse cx="200" cy="158" rx="82" ry="26" fill="#f4a6b8"/><ellipse cx="200" cy="130" rx="62" ry="24" fill="#f7bccb"/>'
          '<ellipse cx="200" cy="106" rx="40" ry="20" fill="#f4a6b8"/><circle cx="200" cy="82" r="12" fill="#c01f2f"/>')
    for x, y, c in ((150, 150, "#ffd23f"), (190, 166, "#3f7d3a"), (240, 154, "#ffffff"), (170, 128, "#ffffff"), (226, 126, "#ffd23f"), (200, 104, "#3f7d3a")):
        b += f'<rect x="{x}" y="{y}" width="12" height="4" rx="2" fill="{c}" transform="rotate({x%60} {x} {y})"/>'
    return b

def brownie():
    b = ""
    for i, (x, y) in enumerate(((78, 150), (160, 128), (206, 168))):
        b += (f'<rect x="{x}" y="{y}" width="120" height="86" rx="10" fill="#2f1810"/>'
              f'<rect x="{x}" y="{y}" width="120" height="68" rx="10" fill="#4b2a1c"/>'
              f'<path d="M{x+18} {y+20}l24 10 16-14M{x+70} {y+14}l20 16" stroke="#8a5a3c" stroke-width="3" fill="none" stroke-linecap="round"/>'
              f'<path d="M{x+86} {y+40}q8-10 16 0q-4 12-16 0Z" fill="#c79a5b"/>')
    return b

def puff(filling, fleck):
    b = ('<rect x="82" y="112" width="236" height="132" rx="26" fill="#b9792f"/>'
         '<rect x="90" y="118" width="220" height="86" rx="20" fill="#e6b45f"/>')
    for y in (134, 152, 170, 188):
        b += f'<path d="M104 {y}H296" stroke="#c98d3a" stroke-width="4" stroke-linecap="round" stroke-dasharray="40 12"/>'
    b += f'<rect x="100" y="212" width="200" height="22" rx="8" fill="{filling}"/>'
    rng = random.Random(filling)
    for _ in range(14):
        b += f'<circle cx="{rng.randint(108,292)}" cy="{rng.randint(216,230)}" r="4" fill="{fleck}"/>'
    return b

ITEMS = {
    "whole-wheat-loaf": ("Whole-wheat loaf", "#f6e2b3", loaf("Whole-wheat loaf", "", "#8a5326", "#c58a45", "#e9c58b")),
    "pav": ("Pav", "#fbe7b8", pav()),
    "multigrain-loaf": ("Multigrain loaf", "#e9efe0", loaf("Multigrain loaf", "", "#6b4423", "#a8793f", "#d9b27a", "#f3e2b0", 30)),
    "garlic-bread": ("Garlic bread", "#e6efd9", garlic()),
    "nankhatai": ("Nankhatai", "#fbe9c9", nankhatai()),
    "jeera-biscuits": ("Jeera biscuits", "#f1e6d2", jeera()),
    "atta-rusk": ("Atta rusk", "#f5e6cf", rusk()),
    "banana-cake": ("Jaggery banana cake", "#f9ecc6", banana_cake()),
    "chocolate-cake": ("Chocolate cake", "#f6dfe0", choc_cake()),
    "fruit-cake": ("Fruit cake", "#f4e0c2", fruit_cake()),
    "cupcake": ("Vanilla cupcake", "#dff0ee", cupcake()),
    "brownie": ("Walnut brownie", "#efe0d2", brownie()),
    "pineapple-pastry": ("Pineapple pastry", "#fbf1c8", pineapple()),
    "veg-puff": ("Veg puff", "#f7e3c2", puff("#7c9a3a", "#e0842b")),
    "paneer-puff": ("Paneer puff", "#f3e6d3", puff("#f6e9c8", "#d9a441")),
}
for slug, (label, bg, body) in ITEMS.items():
    open(os.path.join(OUT, slug + ".svg"), "w").write(wrap(label, bg, body))
print(len(ITEMS), "images written")
