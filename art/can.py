"""
Four stages of a drink can, from empty to stamped flat. Writes can.glb with meshes can-0 to can-3
in real size, standing on their bottom around the origin. The brand is made up.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import SETTINGS, array_image, export, game, material, mesh_object, noise, select_only, start
from crumple import to_srgb
from lettering import lettering
from shapes import crease, join

STAGES = SETTINGS["stages"]
SPEC = SETTINGS["items"]["can"]
SIDES = 48
# Rows of the wall. A whole number per fold keeps the creases sharp.
FOLDS, ROWS_PER_FOLD = 4, 4
CORNERS = 5
# Profiles as (share of the radius, metres from that end). They keep their shape when the wall folds.
BOTTOM = [(0.0, 0.007), (0.45, 0.0055), (0.68, 0.001), (0.73, 0.0), (0.78, 0.001), (0.94, 0.009), (0.99, 0.0125)]
TOP = [(0.985, 0.0135), (0.93, 0.0085), (0.83, 0.0035), (0.835, 0.0004), (0.82, 0.0), (0.79, 0.0004),
       (0.775, 0.005), (0.735, 0.0055), (0.72, 0.0045), (0.0, 0.0045)]
LID = 0.0045
SIZE = 1024
# The label fills the upper half of the picture; the ends share the lower half.
ENDS = {"top": (0.25, 0.25), "bottom": (0.75, 0.25)}
END_SCALE = 0.235

rng = np.random.default_rng(4)
# How far each corner of each fold is pushed out of its regular place: no can folds evenly.
CORNER_IN = rng.random((FOLDS + 1, CORNERS)) * 0.2 - 0.08
CORNER_TURN = rng.normal(scale=0.16, size=(FOLDS + 1, CORNERS))


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def label():
    """The print around the can, twice, so its name always shows. Linear color."""
    width, height = SIZE // 2, SIZE // 2
    v, u = np.mgrid[0:height, 0:width] / np.array([height, width])[:, None, None]
    red, deep = np.array([0.62, 0.03, 0.025]), np.array([0.30, 0.008, 0.02])
    silver, yellow = np.array([0.90, 0.89, 0.87]), np.array([0.95, 0.52, 0.04])
    color = red + (deep - red) * smooth(0.75, 0.0, v)[..., None]

    def paint(mask, tone):
        nonlocal color
        color = color + (tone - color) * np.clip(mask, 0, 1)[..., None]

    # A wave that joins up with the other side.
    wave = 0.24 + 0.055 * np.sin(2 * math.pi * u) + 0.02 * np.sin(4 * math.pi * u + 1)
    paint(smooth(0.052, 0.046, np.abs(v - wave)), silver)
    paint(smooth(0.016, 0.011, np.abs(v - wave - 0.082)), yellow)
    for _ in range(26):
        x, y, r = rng.random(), 0.36 + 0.55 * rng.random(), 0.006 + 0.016 * rng.random() ** 2
        away = np.hypot(np.minimum(np.abs(u - x), 1 - np.abs(u - x)) * 1.03, v - y)
        paint(0.55 * smooth(0.005, 0.002, np.abs(away - r)), silver)
    shadow = lettering("BUANG!", width, height, 0.27, (0.012, 0.09), weight=0.05)
    paint(shadow, deep * 0.5)
    paint(lettering("BUANG!", width, height, 0.27, (0, 0.105), weight=0.03), silver)
    paint(lettering("SODA KOS", width, height, 0.095, (0, -0.045), weight=0.02), yellow)
    paint(lettering("330 ml", width, height, 0.05, (0, -0.42), shear=0, weight=0.01), silver)
    return np.hstack([color, color])


def picture():
    """Label above, both ends below."""
    half = SIZE // 2
    pixels = np.empty((SIZE, SIZE, 3), np.float32)
    pixels[half:] = label()
    grain = noise(half, SIZE, (200, 6), rng, octaves=2)
    pixels[:half] = np.array([0.74, 0.75, 0.76]) * (0.9 + 0.2 * grain[..., None])
    y, x = (np.mgrid[0:half, 0:SIZE] + 0.5) / SIZE
    for cx, cy in ENDS.values():
        away = np.hypot(x - cx, y - cy) / END_SCALE
        # Dirt collects in the groove.
        pixels[:half] *= (1 - 0.45 * np.exp(-(((away - 0.76) / 0.02) ** 2)))[..., None]
    # The opened mouth, and the pressed line around it.
    cx, cy = ENDS["top"]
    mouth = np.hypot((x - cx) / 0.27, (y - cy - 0.37 * END_SCALE) / 0.23 * 1.0) / END_SCALE
    pixels[:half] *= (1 - 0.4 * np.exp(-(((mouth - 1.2) / 0.06) ** 2)))[..., None]
    hole = smooth(1.03, 0.97, mouth)[..., None]
    pixels[:half] = pixels[:half] * (1 - hole) + 0.006 * hole
    return np.clip(pixels, 0, 1)


def fold_outline(angle, row):
    """
    Radius of the crushed wall, 1 on the outside. A squeezed tube folds into diamonds: rings of
    corners that stand between those of the ring below, with flat triangles in between.
    """
    ring = min(int(row), FOLDS - 1)
    f = row - ring

    def corners(k):
        step = 2 * math.pi / CORNERS
        turn = (np.arange(CORNERS) + 0.5 * (k % 2) + CORNER_TURN[k]) * step
        radius = 1 - CORNER_IN[k]
        return np.stack([np.cos(turn), np.sin(turn)], axis=1) * radius[:, None]

    low, high = corners(ring), corners(ring + 1)
    outline = []
    for i in range(CORNERS):
        if ring % 2 == 0:
            pairs = ((i, i), ((i + 1) % CORNERS, i))
        else:
            pairs = ((i, i), (i, (i + 1) % CORNERS))
        outline.extend(low[a] * (1 - f) + high[b] * f for a, b in pairs)
    direction = np.array([math.cos(angle), math.sin(angle)])
    for a, b in zip(outline, [*outline[1:], outline[0]]):
        # Where the line from the middle crosses this edge.
        edge = b - a
        cross = direction[0] * edge[1] - direction[1] * edge[0]
        if abs(cross) < 1e-9:
            continue
        along = (a[0] * edge[1] - a[1] * edge[0]) / cross
        share = (a[0] * direction[1] - a[1] * direction[0]) / cross
        if along > 0 and -1e-6 <= share <= 1 + 1e-6:
            return along
    raise RuntimeError("Folded wall has a gap")


def build(stage, mat):
    t = stage / (STAGES - 1)
    radius, half = (a + (b - a) * t for a, b in (SPEC["radius"], SPEC["halfHeight"]))
    crushed = 0 if t == 0 else 0.35 + 0.65 * t
    low, high = -half + BOTTOM[-1][1], half - TOP[0][1]
    # A foot does not come down straight: the top ends up tilted and beside the bottom.
    lean, slide = math.radians(13) * math.sin(math.pi * min(1, t * 1.3) / 2), 0.004 * t

    def place(x, y, z):
        up = min(1.0, max(0.0, (y - low) / (high - low)))
        turn = (up - 0.5) * lean * (0.4 + 0.6 * (1 - t) + 0.3)
        return game(x * math.cos(turn) - (y - up * high) * math.sin(turn) + slide * (up - 0.5) * 2,
                    y + x * math.sin(turn), z)

    # (radius, height, position in the picture) per ring; position is None for the ends.
    rings = [(r * radius, -half + y, "bottom", None) for r, y in BOTTOM]
    count = FOLDS * ROWS_PER_FOLD
    rings += [(radius, low + (high - low) * i / count, "wall", i / count) for i in range(count + 1)]
    rings += [(r * radius, half - y, "top", None) for r, y in TOP]
    verts = []
    for r, y, part, share in rings:
        for i in range(SIDES):
            angle = 2 * math.pi * i / SIDES
            size = r
            if part == "wall":
                size *= 1 + (fold_outline(angle, share * FOLDS) - 1) * crushed
            elif r > 0.9 * radius:
                # The stiff ends only give way where they meet the wall.
                share = (r / radius - 0.9) / 0.1
                size *= 1 + (fold_outline(angle, 0 if part == "bottom" else FOLDS) - 1) * crushed * share
            verts.append(place(size * math.cos(angle), y, size * math.sin(angle)))

    first, last = len(BOTTOM), len(rings) - len(TOP) - 1

    def corner_uv(ring, i):
        r, y, part, _ = rings[ring]
        if part != "wall":
            cx, cy = ENDS[part]
            a = 2 * math.pi * i / SIDES
            mirror = -1 if part == "top" else 1
            return cx + END_SCALE * r / radius * math.cos(a), cy + mirror * END_SCALE * r / radius * math.sin(a)
        share = (ring - first) / (last - first)
        return 1 - i / SIDES, 0.502 + 0.496 * share

    faces, uvs = [], []
    for ring in range(len(rings) - 1):
        for i in range(SIDES):
            a, b = (ring, i), (ring + 1, i)
            quad = [a, b, (ring + 1, i + 1), (ring, i + 1)]
            faces.append([k * SIDES + j % SIDES for k, j in quad])
            parts = {rings[ring][2], rings[ring + 1][2]}
            if parts == {"bottom", "wall"} or parts == {"wall", "top"}:
                # Where the print meets bare metal, both rings use the metal's part of the picture.
                end = (parts - {"wall"}).pop()
                cx, cy = ENDS[end]
                uvs.extend((cx + END_SCALE * math.cos(2 * math.pi * j / SIDES),
                            cy + END_SCALE * math.sin(2 * math.pi * j / SIDES)) for _, j in quad)
            else:
                uvs.extend(corner_uv(k, j) for k, j in quad)
    body = mesh_object(f"body-{stage}", verts, faces, [mat], None, {"UVMap": uvs}, smooth=True)
    # Split along the folds, not across them, or their edges look torn.
    select_only(body)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.quads_convert_to_tris(quad_method="SHORTEST_DIAGONAL")
    bpy.ops.object.mode_set(mode="OBJECT")
    crease(body, 24)

    # The ring to pull, riveted to the middle of the lid.
    outline = 20
    tab_verts, tab_faces = [], []
    for level in (0.0004, 0.0016):
        for scale in (1.0, 0.55):
            for i in range(outline):
                a = 2 * math.pi * i / outline
                x, z = 0.0068 * math.cos(a) * scale, 0.0062 + 0.0098 * math.sin(a) * scale
                if scale < 1:
                    z += 0.0024
                tab_verts.append(place(x, half - LID + level, z))
    for i in range(outline):
        j = (i + 1) % outline
        tab_faces += [
            (2 * outline + j, 2 * outline + i, 3 * outline + i, 3 * outline + j),
            (2 * outline + i, 2 * outline + j, j, i),
            (3 * outline + j, 3 * outline + i, outline + i, outline + j),
        ]
    # Plain metal beside the round end.
    plain = [(0.02, 0.02)] * sum(len(f) for f in tab_faces)
    tab = mesh_object(f"tab-{stage}", tab_verts, tab_faces, [mat], None, {"UVMap": plain}, smooth=True)
    crease(tab, 40)
    return join(f"can-{stage}", [body, tab])


start(samples=16)
mat = material("can", (1, 1, 1), 0.34, color_image=array_image("can", to_srgb(picture())))
next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Metallic"].default_value = 0.75
mat.use_backface_culling = True
cans = [build(stage, mat) for stage in range(STAGES)]
export(cans, "can.glb", export_image_format="WEBP", export_image_quality=85)
print(f"{sum(len(p.vertices) - 2 for p in cans[0].data.polygons)} triangles per can")
