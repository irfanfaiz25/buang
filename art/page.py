"""
The sheet of paper that gets crumpled at the start of a round: a school test with a bad mark.
Writes page.glb with one mesh, "page", in real size, facing +Z around the origin. Its shape keys
"gather" and "ball" bend it into a bowl and then into a ball the size of paper-0.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
from common import SETTINGS, array_image, export, game, material, noise, start
from crumple import facets, to_srgb
from lettering import lettering
from mathutils import Vector
from shapes import sheet

WIDTH, HEIGHT = 0.148, 0.21
COLUMNS, ROWS = 30, 42
PIXELS = (720, 508)
BALL = SETTINGS["items"]["paper"]["radius"][0] * 1.24

start(samples=16)
rng = np.random.default_rng(9)
big, small = facets(38, 0.5, rng)[0], facets(200, 0.2, rng)[0]


def flat(u, v):
    """Held by its sides: it bulges a little and the top leans back."""
    x, y = (u - 0.5) * WIDTH, (v - 0.5) * HEIGHT
    return x, y, 0.012 * math.cos(math.pi * (u - 0.5)) - 0.03 * v**2 + 0.004 * math.sin(5 * v + 3 * u)


def wrapped(u, v, reach, radius, dents):
    """The sheet laid around a dented ball, its middle in front. reach is how far around its edges get."""
    x, y = u * 2 - 1, v * 2 - 1
    away = 0.5 * max(abs(x), abs(y)) + 0.5 * min(1, math.hypot(x, y))
    turn, polar = math.atan2(y, x), away * reach
    d = Vector((math.sin(polar) * math.cos(turn), math.sin(polar) * math.sin(turn), math.cos(polar)))
    middle = Vector((0, 0, 0))
    dent = big.ray_cast(middle, d)[3] / 0.8 * small.ray_cast(middle, d)[3] / 0.92
    return d * radius * (1 + (dent - 1) * dents)


def gather(u, v):
    x, y, z = wrapped(u, v, 1.55, 0.078, 0.9)
    return x, y * 1.12, z - 0.035


def ball(u, v):
    return tuple(wrapped(u, v, 2.95, BALL, 1.0))


def picture():
    height, width = PIXELS
    y, x = (np.mgrid[0:height, 0:width] + 0.5) * HEIGHT / height
    color = np.array([0.86, 0.85, 0.80]) * (0.96 + 0.05 * noise(height, width, (5, 4), rng)[..., None])
    blue, pen, red = np.array([0.30, 0.42, 0.68]), np.array([0.02, 0.035, 0.16]), np.array([0.62, 0.02, 0.02])

    def paint(mask, tone):
        nonlocal color
        color = color + (tone - color) * np.clip(mask, 0, 1)[..., None]

    gap, margin = 0.008, 0.022
    lines = (y / gap) % 1
    paint(0.75 * (np.abs(lines - 0.5) < 0.035) * (y < HEIGHT - 0.022), blue)
    paint(0.7 * (np.abs(x - margin) < 0.0003), red)
    # Handwriting from a distance: words made of quick loops on every line.
    ink = np.zeros((height, width))
    scale = height / HEIGHT
    for row in range(3, 21):
        base = (row + 0.5) * gap + 0.0006
        place = margin + 0.004
        stop = WIDTH - 0.01 - 0.05 * rng.random() ** 2
        while place < stop:
            length = 0.006 + 0.014 * rng.random()
            steps = np.linspace(0, 1, 420)
            loops = steps * length / 0.0021 * 2 * math.pi + rng.random() * 6
            tall = 0.0011 * (1 + 0.9 * np.maximum(0, np.sin(loops * 0.31 + rng.random() * 6)) ** 4)
            px = place + steps * length + 0.0007 * np.cos(loops)
            py = base + tall * (1 + np.sin(loops))
            for dx in (0, 1):
                for dy in (0, 1):
                    columns, rows = (px * scale).astype(int) + dx, (py * scale).astype(int) + dy
                    keep = (columns < width) & (rows < height)
                    ink[rows[keep], columns[keep]] = 0.85
            place += length + 0.0035
    paint(ink, pen)
    # The teacher's verdict.
    paint(0.95 * lettering("35", width, height, 0.17, (0.17, 0.333), shear=0.25, weight=0.012), red)
    ring = np.hypot((x - WIDTH * 0.745) / 0.029, (y - HEIGHT * 0.832) / 0.021)
    paint(0.9 * (np.abs(ring - 1 - 0.05 * np.sin(np.arctan2(y - 0.17, x - 0.11))) < 0.035), red)
    return np.clip(color, 0, 1)


mat = material("page", (1, 1, 1), 0.92, color_image=array_image("page", to_srgb(picture())))
page = sheet("page", mat, COLUMNS, ROWS, flat)
page.shape_key_add(name="flat")
for shape in (gather, ball):
    key = page.shape_key_add(name=shape.__name__)
    for i, point in enumerate(key.data):
        row, column = divmod(i, COLUMNS + 1)
        point.co = game(*shape(column / COLUMNS, row / ROWS))
# The game shades every piece flat, which suits folded paper and needs no normals per shape.
export([page], "page.glb", export_apply=False, export_morph=True, export_morph_normal=False, export_normals=False,
       export_image_format="WEBP", export_image_quality=82)
