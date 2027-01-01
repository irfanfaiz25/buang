"""
Four stages of a black plastic bag, from open to knotted tight.
Writes bag.glb with meshes bag-0 to bag-3. Unit size: the filled part has a radius of about 1.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import SETTINGS, array_image, export, game, material, mesh_object, noise, start
from crumple import bake_down, facets, lighter_copy, to_srgb
from mathutils import Vector

STAGES = SETTINGS["stages"]
TEXTURE = 512
TRIANGLES = 2000
AROUND, ALONG = 400, 260

scene = start(samples=128)
rng = np.random.default_rng(21)


def blend(a, b, t):
    return a + (b - a) * t


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def ridges(angle, count, wander, sharp=1.0):
    """Folds running up the bag: 0 in the creases, 1 on the ridges, at uneven distances."""
    wave = np.abs(((angle / (2 * math.pi) * count + wander) % 1) * 2 - 1)
    return wave**sharp


def shape(stage):
    """Points of the detailed bag as (rows, columns, xyz), in game axes."""
    t = stage / (STAGES - 1)
    # Folds are shared by all stages, so squeezing tightens one bag instead of swapping it.
    local = np.random.default_rng(77)
    angle = np.linspace(0, 2 * math.pi, AROUND, endpoint=False)[None, :]
    s = np.linspace(0, 1, ALONG)[:, None]
    neck_radius, neck_height = blend(0.5, 0.1, t**0.7), blend(0.84, 0.8, t)
    # From the bottom to the neck, and from there to the mouth.
    split = 0.66
    body, skirt = np.clip(s / split, 0, 1), np.clip((s - split) / (1 - split), 0, 1)
    polar = body * math.pi * 0.86
    radius = np.sin(np.minimum(polar, math.pi * 0.86)) ** 0.85
    end = math.sin(math.pi * 0.86) ** 0.85
    close = smooth(0.62, 1, body)
    radius = radius + (neck_radius - end) * close
    height = -np.cos(polar) * 0.96
    height = height + (neck_height - (-math.cos(math.pi * 0.86) * 0.96)) * close

    # The mouth: two handles, which become the ears of the knot.
    handle = np.abs(np.cos(angle)) ** blend(3, 2, t)
    length = blend(0.17, 0.2, t) + handle * blend(0.2, 0.52, t)
    flare = blend(0.2, 0.2, t) + handle * blend(0.1, 0.42, t)
    radius = radius + flare * skirt**blend(0.8, 0.6, t)
    droop = blend(0.25, 0.62, t) * handle
    height = height + length * (skirt - droop * skirt**2.2)
    # Knotted ears are flat.
    flat = 1 - blend(0.0, 0.72, t) * smooth(0, 0.35, skirt)

    wander = noise(ALONG, AROUND, (3, 5), local, octaves=3, wrap=True) - 0.5
    near_neck = np.exp(-(((s - split) / blend(0.15, 0.2, t)) ** 2))
    pleats = ridges(angle, 17, wander * 1.6) - 0.5
    fine = ridges(angle, 41, wander * 3.1 + 0.3) - 0.5
    radius = radius * (1 + near_neck * (0.42 * pleats + 0.16 * fine) + skirt * blend(0.08, 0.16, t) * pleats)
    height = height + skirt * (0.12 * wander + 0.02 * pleats)
    x, z = radius * np.cos(angle), radius * np.sin(angle) * flat
    points = np.stack([x, np.broadcast_to(height, x.shape), z], axis=-1)

    # Rubbish pushes the bag out in lumps with taut, flat pieces between them.
    crumple = [facets(round(blend(26, 60, t)), 0.17, rng)[0], facets(round(blend(150, 260, t)), 0.11, rng)[0],
               facets(900, 0.05, rng)[0]]
    push = np.ones(points.shape[:2])
    filled = 1 - smooth(0.7, 1.0, body[:, 0])
    middle = Vector((0, 0, 0))
    for row in range(ALONG):
        weight = max(0.25, float(filled[row]))
        for column in range(AROUND):
            direction = Vector(points[row, column]).normalized()
            factor = 1.0
            for layer in crumple:
                factor *= layer.ray_cast(middle, direction)[3] or 1.0
            push[row, column] = 1 + (factor - 1) * weight
    points *= push[..., None]
    if t > 0:
        # The knot itself: a small roll of plastic around the neck.
        roll = np.exp(-(((s - split - 0.015) / 0.045) ** 2)) * 0.17 * smooth(0.3, 1, t)
        twist = 1 + 0.35 * np.sin(angle * 3 + s * 60)
        points[..., 0] += roll * twist * np.cos(angle)
        points[..., 2] += roll * twist * np.sin(angle)
    size = points[: int(ALONG * split * 0.8)]
    return points / np.linalg.norm(size, axis=-1).mean() * 0.97


def build(stage):
    points = shape(stage)
    verts = [game(*p) for p in points.reshape(-1, 3)]
    faces = []
    for row in range(ALONG - 1):
        for i in range(AROUND):
            a, b = row * AROUND + i, row * AROUND + (i + 1) % AROUND
            faces.append((a, a + AROUND, b + AROUND, b))
    high = mesh_object(f"high-{stage}", verts, faces, smooth=True)
    low = lighter_copy(high, f"bag-{stage}", TRIANGLES)
    normal = bake_down(high, low, "NORMAL", TEXTURE)
    shade = np.clip(bake_down(high, low, "AO", TEXTURE), 0, 1)
    # Thin black plastic: a little lighter and bluer where a single layer lets light through.
    color = np.array([0.020, 0.021, 0.026]) * (0.35 + 0.65 * shade) + np.array([0.012, 0.013, 0.017]) * shade**3
    low.data.materials.clear()
    low.data.materials.append(
        material(f"bag-{stage}", (1, 1, 1), 0.3, array_image(f"bag-{stage}-normal", normal, color=False), 1,
                 array_image(f"bag-{stage}-color", to_srgb(color))))
    bpy.data.objects.remove(high)
    # All stages sit in the same place; finished ones must not shade the next.
    low.hide_render = True
    print(f"stage {stage}: {len(low.data.polygons)} triangles", flush=True)
    return low


world = bpy.data.worlds.new("world")
scene.world = world
world.light_settings.distance = 0.5
stages = [build(stage) for stage in range(STAGES)]
for obj in stages:
    obj.hide_render = False
export(stages, "bag.glb", export_image_format="WEBP", export_image_quality=80)
