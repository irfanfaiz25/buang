"""
The plastic bin. Writes bin.glb, with soft shading in its vertex colours, and bin-shadow.webp,
the darkening it causes on the floor around it.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import SETTINGS, export, game, material, mesh_object, read_pixels, require_light, save_webp, select_only, start

TOP = SETTINGS["bin"]["topRadius"]
BOTTOM = SETTINGS["bin"]["bottomRadius"]
HEIGHT = SETTINGS["bin"]["height"]
HALF_WALL = SETTINGS["bin"]["wall"] / 2
SEGMENTS = 96
RIBS = 24
# Side of the floor area covered by the shadow, in metres. Matches SHADOW_SIZE in Bin.tsx.
SHADOW_SIZE = 1.4

scene = start(samples=1024)


def radius(y):
    return BOTTOM + (TOP - BOTTOM) * y / HEIGHT


# Profile from the outer bottom, over the rolled rim, down to the middle of the inside.
# Each point is (radius, height, how much the ribs stick out here).
profile = [(BOTTOM + HALF_WALL - 0.006, 0.0, 0), (BOTTOM + HALF_WALL, 0.006, 0)]
for y in np.linspace(0.03, HEIGHT - 0.075, 9):
    edge = min(y - 0.03, HEIGHT - 0.075 - y)
    profile.append((radius(y) + HALF_WALL, float(y), 1 if edge > 0.001 else 0))
for y, out in ((HEIGHT - 0.066, 0.0), (HEIGHT - 0.062, 0.004), (HEIGHT - 0.05, 0.004), (HEIGHT - 0.046, 0.0), (HEIGHT - 0.022, 0.0)):
    profile.append((radius(y) + HALF_WALL + out, y, 0))
rim, rim_r = (TOP + 0.007, HEIGHT - 0.006), 0.010
for angle in np.linspace(-60, 180, 11):
    a = math.radians(angle)
    profile.append((rim[0] + rim_r * math.cos(a), rim[1] + rim_r * math.sin(a), 0))
for y in np.linspace(HEIGHT - 0.03, 0.03, 12):
    profile.append((radius(y) - HALF_WALL, float(y), 0))
profile += [(BOTTOM - HALF_WALL - 0.008, 0.018, 0)]
profile += [(r, 0.016, 0) for r in (0.11, 0.07, 0.03)]

verts, faces = [], []
for r, y, rib in profile:
    for s in range(SEGMENTS):
        a = 2 * math.pi * s / SEGMENTS
        bump = 0.0035 * rib * (1 if (s * RIBS * 2 // SEGMENTS) % 2 else 0)
        verts.append(game((r + bump) * math.cos(a), y, (r + bump) * math.sin(a)))
for ring in range(len(profile) - 1):
    for s in range(SEGMENTS):
        a, b = ring * SEGMENTS + s, ring * SEGMENTS + (s + 1) % SEGMENTS
        faces.append((a, a + SEGMENTS, b + SEGMENTS, b))
verts.append(game(0, 0.016, 0))
last = (len(profile) - 1) * SEGMENTS
faces += [(last + s, len(verts) - 1, last + (s + 1) % SEGMENTS) for s in range(SEGMENTS)]

plastic = material("plastic", (0.035, 0.15, 0.42), 0.36)
bucket = mesh_object("bin", verts, faces, [plastic], smooth=True)
bucket.data.set_sharp_from_angle(angle=math.radians(35))


def bake(obj, **options):
    select_only(obj)
    bpy.ops.object.bake(use_clear=True, **options)


half = SHADOW_SIZE / 2
corners = [(-half, 0, half), (half, 0, half), (half, 0, -half), (-half, 0, -half)]
ground = mesh_object("ground", [game(*c) for c in corners], [(0, 1, 2, 3)], [material("ground", (0.7, 0.66, 0.58), 0.9)],
                     None, {"UVMap": [(0, 0), (1, 0), (1, 1), (0, 1)]})

world = bpy.data.worlds.new("world")
scene.world = world
world.use_nodes = True
background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
background.inputs[0].default_value = (1, 1, 1, 1)
world.light_settings.distance = 0.6

shade = bucket.data.color_attributes.new("Shade", "BYTE_COLOR", "CORNER")
bucket.data.color_attributes.active_color = shade
scene.render.bake.target = "VERTEX_COLORS"
bake(bucket, type="AO")
scene.render.bake.target = "IMAGE_TEXTURES"

# Light on the floor with and without the bin: a lamp where the window is, plus the bright room.
window = bpy.data.lights.new("window", "AREA")
window.energy, window.size = 60, 1.1
lamp = bpy.data.objects.new("window", window)
lamp.location = game(0.67, 1.55, -1.75)
lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.collection.objects.link(lamp)
background.inputs[1].default_value = 0.8
target = bpy.data.images.new("shadow", 256, 256, float_buffer=True)
target.colorspace_settings.name = "Non-Color"
node = ground.data.materials[0].node_tree.nodes.new("ShaderNodeTexImage")
node.image = target
ground.data.materials[0].node_tree.nodes.active = node


def floor_light():
    bake(ground, type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"})
    return read_pixels(target)[..., :3].mean(axis=2)


with_bin = floor_light()
bucket.hide_render = True
without_bin = floor_light()
require_light("the floor", without_bin[..., None])
bucket.hide_render = False
ratio = np.clip(with_bin / without_bin, 0, 1)
# Fade to "no change" at the border, so the square never shows.
axis = np.abs(np.linspace(-1, 1, 256))
border = np.clip((1 - np.maximum(axis[:, None], axis[None, :])) / 0.25, 0, 1)
# Warm, because light bouncing around this room is warm.
tint = np.array([0.66, 0.74, 0.84])
save_webp(1 - ((1 - ratio) * border)[..., None] * tint, "bin-shadow.webp", 92)

export([bucket], "bin.glb", export_vertex_color="ACTIVE", export_texcoords=False)
