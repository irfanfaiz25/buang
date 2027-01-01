"""
The small things that make the room lived in. Used by room.py.

All props share one small picture (the palette) and two materials, dull and shiny, so together
they cost the phone two draw calls. Things that trash can hit follow FURNITURE in src/game/config.ts.
"""
import math

import numpy as np
from common import PARTS, SETTINGS, array_image, material, noise
from shapes import Boxes, cloth_box, crease, drop_faces, join, lathe, light_uv, sheet, tube

BACK = SETTINGS["room"]["back"]
WALL = SETTINGS["room"]["halfWidth"]
DOOR = SETTINGS["door"]
FAN = SETTINGS["fan"]
SIZE = 512

# Its own random numbers, so changing props never changes the rest.
rng = np.random.default_rng(33)


# --- Palette --------------------------------------------------------------------------------

COLORS = {
    "white": (0.86, 0.85, 0.81), "cream": (0.80, 0.74, 0.62), "black": (0.05, 0.05, 0.055),
    "charcoal": (0.16, 0.165, 0.18), "grey": (0.52, 0.52, 0.51), "silver": (0.66, 0.66, 0.65),
    "red": (0.70, 0.15, 0.11), "blue": (0.13, 0.33, 0.62), "navy": (0.13, 0.17, 0.27),
    "yellow": (0.87, 0.66, 0.20), "green": (0.25, 0.42, 0.18), "leaf": (0.33, 0.52, 0.22),
    "terracotta": (0.66, 0.34, 0.22), "soil": (0.16, 0.10, 0.07), "carton": (0.68, 0.52, 0.35),
    "tape": (0.80, 0.68, 0.48), "teal": (0.16, 0.42, 0.42), "maroon": (0.42, 0.12, 0.14),
}
# Pictures in the palette: left, bottom, width, height.
PICTURES = {"plaid": (4, 4, 216, 216), "sarong": (228, 4, 216, 216), "calendar": (4, 228, 200, 276), "hoodie": (212, 228, 112, 276), "jacket": (332, 228, 112, 276)}


def swatch(name):
    """Middle of a color's square, as a texture position."""
    return (480 / SIZE, (14 + 26 * list(COLORS).index(name)) / SIZE)


def stripes(width, height, ground, bands):
    """Woven checks. bands are (repeats, position, width, color, strength)."""
    x, y = np.meshgrid((np.arange(width) + 0.5) / width, (np.arange(height) + 0.5) / height)
    color = np.broadcast_to(np.array(ground), (height, width, 3)).copy()
    for axis in (x, y):
        for repeats, position, wide, tone, strength in bands:
            inside = np.abs((axis * repeats - position + 0.5) % 1 - 0.5) < wide / 2
            color += (np.array(tone) - color) * (inside * strength)[..., None]
    return color * (0.94 + 0.12 * rng.random((height, width, 1)))


DIGITS = ["757", "262", "71747", "71717", "55711", "74717", "74757", "71111", "75757", "75717"]


def digit(number):
    """A 3 by 5 pixel digit."""
    rows = {"757": "75557", "262": "26227"}.get(DIGITS[number], DIGITS[number])
    return np.array([[int(row) >> (2 - i) & 1 for i in range(3)] for row in rows], bool)


def calendar_picture(width, height):
    """A wall calendar: a mountain view above the days of a month."""
    page = np.empty((height, width, 3), np.float32)
    page[:] = (0.88, 0.86, 0.80)
    split = int(height * 0.44)
    y = np.linspace(0, 1, split)[:, None, None]
    view = np.array([0.93, 0.62, 0.36]) * (1 - y) + np.array([0.36, 0.55, 0.72]) * y
    view = np.broadcast_to(view, (split, width - 12, 3)).copy()
    x = np.linspace(0, 1, width - 12)
    for level, sharp, tone in ((0.70, 1.0, (0.42, 0.47, 0.60)), (0.46, 0.6, (0.24, 0.36, 0.40)), (0.24, 0.3, (0.13, 0.25, 0.17))):
        ridge = level - sharp * 0.55 * np.abs(x - 0.35 - 0.3 * (1 - sharp)) + 0.12 * (noise(1, len(x), (1, 7), rng, 3)[0] - 0.5)
        view[np.linspace(0, 1, split)[:, None] < ridge[None, :]] = tone
    page[height - split - 6 : height - 6, 6 : width - 6] = view
    top = height - split - 16
    page[top - 12 : top, 14 : width - 14] = (0.62, 0.13, 0.10)
    column, row = (width - 20) // 7, 21
    for day in range(1, 32):
        # The first of January 2027 is a Friday.
        place = day + 4
        left, up = 12 + place % 7 * column, top - 32 - place // 7 * row
        ink = (0.72, 0.12, 0.10) if place % 7 == 0 else (0.14, 0.14, 0.16)
        for i, number in enumerate(str(day)):
            shape = np.kron(digit(int(number))[::-1], np.ones((2, 2), bool))
            page[up : up + 10, left + i * 8 : left + i * 8 + 6][shape] = ink
    return page


def folded(width, height, color, contrast):
    """Plain cloth hanging from a hook, with folds in the color because baked light ignores normal maps."""
    folds = noise(height, width, (2, 7), rng, 3)
    slope = np.roll(folds, -2, 1) - np.roll(folds, 2, 1)
    return np.array(color) * (1 + np.clip(slope * 2.5, -1, 1) * contrast + (folds - 0.5) * contrast)[..., None]


def palette():
    picture = np.full((SIZE, SIZE, 3), 0.5, np.float32)
    makers = {
        "plaid": lambda w, h: stripes(w, h, (0.60, 0.17, 0.14), (
            (3, 0.5, 0.42, (0.10, 0.13, 0.22), 0.55), (3, 0.5, 0.06, (0.85, 0.80, 0.68), 0.6), (3, 0.0, 0.05, (0.88, 0.72, 0.35), 0.5))),
        "sarong": lambda w, h: stripes(w, h, (0.20, 0.36, 0.33), (
            (4, 0.5, 0.36, (0.09, 0.16, 0.20), 0.6), (4, 0.0, 0.07, (0.85, 0.78, 0.55), 0.65), (4, 0.18, 0.03, (0.75, 0.36, 0.22), 0.7))),
        "calendar": calendar_picture,
        "hoodie": lambda w, h: folded(w, h, (0.60, 0.595, 0.575), 0.16),
        "jacket": lambda w, h: folded(w, h, (0.22, 0.26, 0.32), 0.2),
    }
    for name, (x, y, width, height) in PICTURES.items():
        # The edge is repeated outwards, so neighbours do not shine through from far away.
        padded = np.pad(makers[name](width, height), ((4, 4), (4, 4), (0, 0)), "edge")
        picture[y - 4 : y + height + 4, x - 4 : x + width + 4] = padded
    for i, tone in enumerate(COLORS.values()):
        picture[1 + 26 * i : 27 + 26 * i, 456:508] = tone
    return array_image("props", np.clip(picture, 0, 1))


def paint(obj, name):
    """Gives an object one color, or stretches a picture over the positions it already has."""
    layer = obj.data.uv_layers.get("UVMap") or obj.data.uv_layers.new(name="UVMap")
    uv = np.empty(len(layer.data) * 2, np.float32)
    layer.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    if name in COLORS:
        uv[:] = swatch(name)
    else:
        x, y, width, height = PICTURES[name]
        uv = (uv - uv.min(0)) / np.maximum(uv.max(0) - uv.min(0), 1e-6)
        uv = (uv * (width, height) + (x, y)) / SIZE
    layer.data.foreach_set("uv", uv.astype(np.float32).ravel())
    return obj


# --- Props ----------------------------------------------------------------------------------

def box(name, mat, color, *bounds):
    made = Boxes()
    made.add(*bounds)
    return paint(made.build(name, [mat]), color)


def standing(x0, y0, z0):
    """Places a lathe shape upright with its foot at this point."""
    return lambda x, height, z: (x0 + x, y0 + height, z0 + z)


def middle(limits):
    return (limits[0] + limits[1]) / 2


def rice_cooker(dull, shiny):
    body = PARTS["riceCooker"]["body"]
    x, z, tall = middle(body["x"]), middle(body["z"]), body["y"][1]
    r = (body["x"][1] - body["x"][0]) / 2 - 0.004
    at = standing(x, 0, z)
    # The rounded front of the pot is where its switch sits.
    front = z + r
    return [
        paint(lathe("pot", shiny, [(0, 0.012), (r * 0.86, 0.012), (r * 0.95, 0.03), (r, 0.07), (r, 0.165), (r * 0.985, 0.18)], at, 32), "white"),
        paint(lathe("foot", dull, [(r * 0.8, 0), (r * 0.8, 0.014)], at, 24), "charcoal"),
        paint(lathe("band", shiny, [(r * 0.985, 0.176), (r * 1.01, 0.18), (r * 1.01, 0.19), (r * 0.98, 0.194)], at, 32), "silver"),
        paint(lathe("lid", shiny, [(r * 0.98, 0.192), (r * 0.93, 0.212), (r * 0.7, 0.231), (r * 0.35, 0.24), (0, 0.242)], at, 32), "white"),
        paint(lathe("vent", dull, [(0.018, 0.236), (0.018, 0.247), (0, 0.248)], standing(x + 0.045, 0, z - 0.03), 12), "charcoal"),
        paint(tube("handle", shiny, [(x - 0.045, 0.232, z), (x - 0.036, tall - 0.004, z), (x + 0.02, tall - 0.004, z), (x + 0.03, 0.234, z)], 0.006), "charcoal"),
        box("panel", shiny, "silver", x - 0.032, x + 0.032, 0.05, 0.125, front - 0.02, front + 0.004),
        box("switch", dull, "charcoal", x - 0.012, x + 0.012, 0.058, 0.074, front + 0.003, front + 0.014),
        box("lamp-cook", dull, "red", x - 0.02, x - 0.01, 0.098, 0.106, front + 0.003, front + 0.007),
        box("lamp-warm", dull, "yellow", x + 0.01, x + 0.02, 0.098, 0.106, front + 0.003, front + 0.007),
        paint(tube("cord", dull, [(x + 0.09, 0.03, z - 0.05), (x + 0.15, 0.006, z - 0.02), (x + 0.21, 0.006, z - 0.06), (x + 0.25, 0.012, z - 0.085)], 0.0035, 6), "black"),
    ]


def power(dull):
    """A power strip on the floor, its socket on the wall, and one for the fan."""
    strip = Boxes()
    x0, x1, z0, z1 = 0.34, 0.56, BACK + 0.03, BACK + 0.085
    strip.add(x0, x1, 0, 0.026, z0, z1)
    holes = Boxes()
    for i in range(4):
        x = x0 + 0.03 + i * 0.053
        holes.add(x - 0.016, x + 0.016, 0.026, 0.0275, (z0 + z1) / 2 - 0.016, (z0 + z1) / 2 + 0.016)
    side = -WALL
    cord = [(FAN["x"], 0.012, FAN["z"] - 0.16), (FAN["x"] - 0.06, 0.005, FAN["z"] - 0.24), (side + 0.05, 0.005, FAN["z"] - 0.2), (side + 0.02, 0.06, FAN["z"] - 0.18), (side + 0.02, 0.27, FAN["z"] - 0.18)]
    return [
        paint(strip.build("strip", [dull]), "white"),
        paint(holes.build("holes", [dull]), "grey"),
        paint(tube("strip-cord", dull, [(x1, 0.012, z0 + 0.02), (x1 + 0.05, 0.005, z0 + 0.03), (x1 + 0.07, 0.03, z0 - 0.012), (x1 + 0.07, 0.29, z0 - 0.012)], 0.0035, 6), "white"),
        box("socket", dull, "white", x1 + 0.03, x1 + 0.11, 0.27, 0.35, BACK, BACK + 0.012),
        box("plug", dull, "charcoal", x1 + 0.055, x1 + 0.085, 0.285, 0.315, BACK + 0.012, BACK + 0.034),
        paint(tube("fan-cord", dull, cord, 0.0035, 6), "black"),
        box("fan-socket", dull, "white", side, side + 0.012, 0.25, 0.33, FAN["z"] - 0.22, FAN["z"] - 0.14),
        box("fan-plug", dull, "charcoal", side + 0.012, side + 0.034, 0.265, 0.295, FAN["z"] - 0.195, FAN["z"] - 0.165),
        box("light-switch", dull, "white", -0.12, -0.04, 1.14, 1.22, BACK, BACK + 0.012),
        box("light-key", dull, "cream", -0.105, -0.055, 1.155, 1.205, BACK + 0.012, BACK + 0.016),
    ]


def calendar(dull):
    x0, x1, y0, y1 = -0.155, 0.125, 1.33, 1.72
    def page(u, v):
        # Paper curls away from the wall at the bottom.
        return x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, BACK + 0.004 + 0.014 * (1 - v) ** 3 * (0.5 + u)
    x = (x0 + x1) / 2
    return [
        paint(sheet("calendar", dull, 4, 8, page), "calendar"),
        box("binding", dull, "maroon", x0, x1, y1 - 0.004, y1 + 0.008, BACK, BACK + 0.008),
        paint(tube("string", dull, [(x - 0.05, y1 + 0.004, BACK + 0.005), (x, y1 + 0.045, BACK + 0.006), (x + 0.05, y1 + 0.004, BACK + 0.005)], 0.0015, 4), "charcoal"),
    ]


def garment(name, mat, picture, hook, wide, long, seed):
    """Clothing on a hook: narrow at the top, falling in folds that grow towards the hem."""
    chance = np.random.default_rng(seed)
    x, top, wall = hook
    waves = [(chance.uniform(5, 15), chance.uniform(0, 6.3), chance.uniform(-1.5, 1.5)) for _ in range(5)]
    parts = []

    def hang(shift, half, drop, length, depth, narrow):
        def place(u, v):
            down = 1 - v
            s = 2 * u - 1
            spread = narrow + (1 - narrow) * min(1, down / 0.3) ** 0.65
            fold = sum(math.sin(a * s * (0.35 + 0.65 * spread) + b + c * down) for a, b, c in waves) / 5
            round_ = math.sqrt(max(0.0, 1 - s * s))
            z = wall + round_ * depth * (0.55 + 0.45 * math.sin(math.pi * min(1, down * 0.9 + 0.12))) + round_ * fold * 0.02 * min(1, down * 2.5)
            sway = 0.01 * math.sin(3 * down + b0) * down
            hem = 0.018 * math.sin(4 * s + b0) * down**4
            return x + shift * min(1, down / 0.22) + s * half * spread + sway, top - drop - length * down + hem, max(wall + 0.001, z)
        b0 = chance.uniform(0, 6)
        return paint(sheet(name, mat, 20, 20, place), picture)

    parts.append(hang(0, wide / 2, 0, long, 0.062, 0.2))
    for side in (-1, 1):
        parts.append(hang(side * wide * 0.36, 0.042, 0.075, long * 0.74, 0.078, 0.7))
    return parts


def clothes(dull, shiny):
    limits = PARTS["clothes"]["hanging"]
    x0, x1 = limits["x"]
    wall, top = BACK + 0.013, limits["y"][1]
    parts = [box("rail", dull, "cream", x0 + 0.02, x1 - 0.02, top + 0.005, top + 0.05, wall, wall + 0.012)]
    places = [x0 + 0.13, middle((x0, x1)), x1 - 0.13]
    for x in places:
        parts.append(paint(tube("hook", shiny, [(x, top + 0.03, wall + 0.01), (x, top + 0.02, wall + 0.045), (x, top + 0.035, wall + 0.055)], 0.0045, 6), "silver"))
    parts += garment("hoodie", dull, "hoodie", (places[0], top + 0.02, wall), 0.225, 0.66, 5)
    parts += garment("jacket", dull, "jacket", (places[1], top + 0.02, wall), 0.215, 0.70, 11)
    parts += garment("shirt", dull, "plaid", (places[2], top + 0.02, wall), 0.215, 0.62, 23)
    # The hood falls over the front.
    x = places[0]
    parts.append(paint(sheet("hood", dull, 12, 10, lambda u, v: (
        x + (2 * u - 1) * 0.075 * math.sin(math.pi * (0.2 + 0.72 * v)) ** 0.6, top - 0.17 + 0.19 * v,
        wall + 0.03 + 0.055 * math.sqrt(max(0, 1 - (2 * u - 1) ** 2)) * math.sin(math.pi * (0.12 + 0.8 * v)))), "hoodie"))
    return parts


def doormat(dull):
    """A keset woven from leftover cloth, in uneven stripes."""
    x0, x1, z0, z1 = -0.98, -0.36, BACK + 0.06, BACK + 0.44
    tones = ["maroon", "cream", "navy", "yellow", "teal", "cream", "red", "navy", "cream", "teal", "maroon"]
    edges = np.linspace(z0, z1, len(tones) + 1)
    return [box("mat", dull, tone, x0, x1, 0, 0.009, a, b) for tone, a, b in zip(tones, edges, edges[1:])]


def sandals(dull):
    """Sandal jepit: white soles with blue straps."""
    parts = []
    for x, z, turn, side in ((-0.76, BACK + 0.62, 0.12, 1), (-0.62, BACK + 0.65, -0.2, -1)):
        def spot(across, along, height):
            c, s = math.cos(turn), math.sin(turn)
            return x + across * c - along * s, height, z + across * s + along * c
        outline = []
        for a in np.linspace(0, 2 * math.pi, 28, endpoint=False):
            along = math.cos(a) * 0.128
            # Wide at the toes, narrow at the arch.
            half = 0.047 - 0.006 * math.cos(a) * -1 - 0.007 * math.exp(-((along - 0.02) / 0.04) ** 2)
            outline.append((math.sin(a) * half, along))
        for low, high, tone, grow in ((0.0, 0.009, "blue", 1.0), (0.009, 0.017, "white", 0.985)):
            made = Boxes()
            count = len(outline)
            for height in (low, high):
                made.verts += [_blender(spot(p * grow, q * grow, height)) for p, q in outline]
            made.faces += [(i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count)]
            made.faces += [tuple(range(count)), tuple(range(count, 2 * count))]
            made.mats += [0] * len(made.faces)
            parts.append(paint(made.build("sole", [dull]), tone))
        # Toes point to the door.
        toe = spot(0.004 * side, -0.07, 0.016)
        for edge in (-1, 1):
            knee = spot(edge * 0.026, -0.03, 0.042)
            end = spot(edge * 0.043, 0.028, 0.014)
            parts.append(paint(tube("strap", dull, [toe, spot(edge * 0.007, -0.062, 0.032), knee, spot(edge * 0.04, 0.005, 0.034), end], 0.0055, 6), "blue"))
    return parts


def _blender(point):
    x, y, z = point
    return x, -z, y


def on_the_desk(dull, shiny):
    desk = PARTS["desk"]["top"]["y"][1]
    screen, pile = PARTS["laptop"]["screen"], PARTS["books"]["pile"]
    x0, x1, z = screen["x"][0], screen["x"][1], screen["z"][1]
    lid = Boxes()
    lid.add(x0, x1, desk + 0.012, screen["y"][1], z - 0.034, z - 0.027, 0, math.radians(-14))
    glass = Boxes()
    glass.add(x0 + 0.01, x1 - 0.01, desk + 0.026, screen["y"][1] - 0.01, z - 0.0268, z - 0.0262, 0, math.radians(-14))
    keys = Boxes()
    for row in range(5):
        for column in range(12):
            a = x0 + 0.02 + column * 0.0235
            keys.add(a, a + 0.019, desk + 0.014, desk + 0.0158, z + 0.02 + row * 0.021, z + 0.037 + row * 0.021)
    parts = [
        paint(lid.build("lid", [shiny]), "charcoal"),
        paint(glass.build("glass", [shiny]), "black"),
        box("laptop", shiny, "charcoal", x0, x1, desk, desk + 0.014, z - 0.004, z + 0.21),
        paint(keys.build("keys", [dull]), "black"),
        box("touchpad", dull, "grey", middle((x0, x1)) - 0.045, middle((x0, x1)) + 0.045, desk + 0.014, desk + 0.0146, z + 0.142, z + 0.198),
    ]
    height, (a, b), (c, d) = desk, pile["x"], pile["z"]
    for thick, inset, shift, tone in ((0.034, 0.0, 0.0, "navy"), (0.026, 0.012, 0.004, "maroon"), (0.032, 0.006, -0.003, "teal"), (0.022, 0.02, 0.006, "yellow")):
        l, r, back, front = a + inset + shift, b - inset + shift, c + inset, d - inset * 0.6
        parts.append(box("book", dull, tone, l, r, height, height + 0.003, back, front))
        parts.append(box("pages", dull, "white", l + 0.003, r - 0.004, height + 0.003, height + thick - 0.003, back + 0.003, front - 0.004))
        parts.append(box("book", dull, tone, l, r, height + thick - 0.003, height + thick, back, front))
        parts.append(box("spine", dull, tone, l, l + 0.003, height + 0.003, height + thick - 0.003, back, front))
        height += thick
    # An enamel mug near the edge.
    x, front = 0.885, -4.29
    at = standing(x, desk, front)
    parts += [
        paint(lathe("mug", shiny, [(0, 0.002), (0.036, 0.002), (0.039, 0.008), (0.039, 0.084), (0.035, 0.084), (0.035, 0.066), (0, 0.066)], at, 24), "white"),
        paint(lathe("mug-rim", shiny, [(0.0395, 0.079), (0.0405, 0.0845), (0.0345, 0.0855)], at, 24), "blue"),
        paint(lathe("coffee", shiny, [(0.0349, 0.067), (0, 0.0675)], at, 24), "soil"),
        paint(tube("ear", shiny, [(x + 0.038, desk + 0.07, front), (x + 0.062, desk + 0.066, front), (x + 0.066, desk + 0.042, front), (x + 0.056, desk + 0.026, front), (x + 0.038, desk + 0.02, front)], 0.0048, 6), "white"),
    ]
    # Pens in a cup, and a plant.
    x, back = 1.40, -4.36
    parts.append(paint(lathe("cup", dull, [(0, 0), (0.034, 0), (0.036, 0.09), (0.032, 0.09), (0.031, 0.02), (0, 0.02)], standing(x, desk, back), 20), "teal"))
    for dx, dz, lean, tone in ((-0.014, 0.006, -0.03, "yellow"), (0.012, 0.01, 0.035, "blue"), (0.002, -0.014, 0.008, "red")):
        parts.append(paint(tube("pen", dull, [(x + dx * 0.6, desk + 0.02, back + dz * 0.6), (x + dx + lean, desk + 0.155, back + dz * 1.6)], 0.0036, 6), tone))
    x, back = 1.49, -4.56
    parts.append(paint(lathe("pot", dull, [(0, 0), (0.042, 0), (0.056, 0.085), (0.06, 0.086), (0.06, 0.1), (0.052, 0.1), (0.05, 0.088), (0, 0.088)], standing(x, desk, back), 22), "terracotta"))
    parts.append(paint(lathe("soil", dull, [(0.0505, 0.09), (0, 0.092)], standing(x, desk, back), 16), "soil"))
    for i in range(17):
        angle, reach = i * 2.4 + rng.uniform(-0.2, 0.2), rng.uniform(0.07, 0.115)
        rise, wide = rng.uniform(0.09, 0.2), rng.uniform(0.013, 0.02)
        # Leaves near the wall stay in front of it.
        dx, dz = math.cos(angle), math.sin(angle) * (0.75 if math.sin(angle) > 0 else 0.6)
        def leaf(u, v, dx=dx, dz=dz, reach=reach, rise=rise, wide=wide):
            side = (2 * u - 1) * wide * math.sin(math.pi * min(1, 0.06 + 0.94 * v)) ** 0.7
            out = reach * v**1.25
            return x + dx * out - dz * side, desk + 0.09 + rise * math.sin(v * 2.0) + abs(2 * u - 1) * 0.004, back + dz * out + dx * side
        parts.append(paint(sheet("leaf", dull, 2, 6, leaf), "leaf" if i % 3 else "green"))
    return parts


def on_the_wardrobe(dull):
    carton = PARTS["carton"]["box"]
    (x0, x1), (y0, y1), (z0, z1) = carton["x"], carton["y"], carton["z"]
    seam = middle((x0, x1))
    return [
        box("carton", dull, "carton", x0, x1, y0, y1, z0, z1),
        box("tape", dull, "tape", seam - 0.025, seam + 0.025, y1 - 0.07, y1 + 0.001, z0 - 0.001, z1 + 0.001),
        box("label", dull, "white", x0 + 0.03, x0 + 0.12, y0 + 0.05, y0 + 0.11, z1, z1 + 0.001),
    ]


def sarong(dull):
    """Folded at the foot of the bed."""
    pile = PARTS["sarong"]["folded"]
    low, high = pile["y"]
    step = (high - low) / 3
    parts = []
    for i in range(3):
        slip = 0.008 * (i % 2)
        layer = {"x": (pile["x"][0] + slip, pile["x"][1] - slip * 0.5), "y": (low + i * step, low + (i + 1) * step),
                 "z": (pile["z"][0] + slip * 0.6, pile["z"][1] - slip)}
        parts.append(paint(cloth_box("sarong", dull, layer, 0.0085, 0.08, open_sides=("-y",)), "sarong"))
    return parts


def build(light_rect, atlas):
    """
    Returns all props as one object, unfolded for the light map; the clothes, which belong to the door;
    and the materials of both by name.
    """
    picture = palette()
    dull = material("props-dull", (1, 1, 1), 0.85, color_image=picture)
    shiny = material("props-shiny", (1, 1, 1), 0.28, color_image=picture)
    parts = [
        *rice_cooker(dull, shiny), *power(dull), *calendar(dull), *doormat(dull), *sandals(dull),
        *on_the_desk(dull, shiny), *on_the_wardrobe(dull), *sarong(dull),
    ]
    props, worn = join("props", parts), join("clothes", clothes(dull, shiny))
    for made in (props, worn):
        drop_faces(made, lambda c, n: n[1] < -0.9 and c[1] < 0.02 or n[2] < -0.9 and c[2] < BACK + 0.02)
        crease(made)
    light_uv(props, light_rect, atlas, margin=0.006)
    return props, worn, {m.name: m for m in (dull, shiny)}
