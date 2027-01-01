"""
The boarding room: walls, floor, ceiling, window, door, furniture and props, and the piece of hallway behind the
door, with the late afternoon light baked in.
Writes room.glb, room-light.webp (light map) and room-env.hdr (what items reflect).
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import door
import fan
import furniture
import numpy as np
import props
from common import (
    DRAFT, HERE, OUT, SETTINGS, array_image, denoise, export, game, material, mesh_object, noise,
    normals_from_height, read_pixels, require_light, save_webp, select_only, start,
)
from mathutils import Vector
from shapes import Boxes, join, light_uv

W = SETTINGS["room"]["halfWidth"]
H = SETTINGS["room"]["height"]
BACK = SETTINGS["room"]["back"]
FRONT = SETTINGS["room"]["front"]
DOOR = SETTINGS["door"]
DEPTH = FRONT - BACK

# Lower part of the walls has darker, glossier paint, as in many Indonesian houses.
BAND = 1.05
TILE = 0.4
# Window opening in the back wall.
WX0, WX1, WY0, WY1 = 0.22, 1.12, 1.05, 2.1
WALL_DEPTH = door.WALL_DEPTH
# The hallway runs along the back wall, from HX0 to HX1. It ends before the window, which looks outside.
HX0, HX1, HALL_DEPTH = -1.9, 0.1, 1.3

# Light map: where each surface sits (pixels in a 2048 atlas) and its size.
ATLAS = 2048
RECTS = {
    "floor": (0, 0, 740, 1318),
    "left": (756, 0, 1254, 594),
    "back": (756, 610, 832, 702),
    "right": (0, 1334, 798, 378),
    "ceiling": (0, 1728, 278, 312),
    "front": (2018, 8, 24, 24),  # Nobody sees this wall.
    "door": (820, 1334, 332, 378),
    "trim": (1604, 610, 430, 700),
    "furniture": (1168, 1330, 700, 710),
    "hall-wall": (1884, 1330, 156, 400),
    "hall-floor": (1884, 1746, 156, 294),
    "props": (294, 1728, 858, 312),
}
# The light map stores light / LIGHT_SCALE. Travels in room.glb with PROBE, so the game always matches.
LIGHT_SCALE = 4.0
# Where reflections are captured (game coordinates).
PROBE = (0.0, 1.0, -2.4)

rng = np.random.default_rng(4)
scene = start(samples=1024, gpu=True)


# --- Textures made here ---------------------------------------------------------------------

def floor_images():
    """Cream ceramic tiles, 4 by 4 in one image, each slightly different."""
    n, size = 4, 1024
    cell = size // n
    grout = 1.5
    color = np.zeros((size, size, 3), np.float32)
    height = np.ones((size, size), np.float32)
    rough = np.zeros((size, size), np.float32)
    veins = noise(size, size, (6, 6), rng, 5)
    speckle = rng.random((size, size), np.float32)
    for j in range(n):
        for i in range(n):
            area = np.s_[j * cell : (j + 1) * cell, i * cell : (i + 1) * cell]
            tone = 1 + rng.uniform(-0.035, 0.035)
            warm = rng.uniform(-0.01, 0.01)
            color[area] = np.array([0.80 + warm, 0.755, 0.67 - warm]) * tone
    color *= (0.94 + 0.12 * veins)[..., None]
    color *= (1 - 0.09 * (speckle > 0.985))[..., None]
    rough[:] = 0.12 + 0.16 * noise(size, size, (5, 5), rng, 4)
    edge = np.minimum(np.arange(size) % cell, cell - 1 - np.arange(size) % cell)
    distance = np.minimum(edge[:, None], edge[None, :]).astype(np.float32)
    joint = np.clip((grout + 1 - distance) / 2, 0, 1)
    color = color * (1 - joint[..., None]) + np.array([0.50, 0.46, 0.39]) * joint[..., None]
    rough = rough * (1 - joint) + 0.9 * joint
    # Rounded tile edges catch the light.
    height = np.clip(distance / 7, 0, 1) ** 0.5
    normal = normals_from_height(height, 1.1)
    orm = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
    return (
        array_image("floor-color", np.clip(color, 0, 1)),
        array_image("floor-normal", normal, color=False),
        array_image("floor-orm", orm, color=False),
    )


def outside_image():
    """A blurred garden and sky. Out of focus on purpose: nobody should look for detail there."""
    h, w = 128, 128
    y = np.linspace(0, 1, h)[:, None, None]
    sky = np.array([1.0, 0.86, 0.62]) * (1 - y) + np.array([0.86, 0.92, 0.95]) * y
    leaves = np.array([0.36, 0.39, 0.20]) * (0.6 + 0.9 * noise(h, w, (5, 5), rng, 3)[..., None])
    line = 0.42 + 0.35 * noise(1, w, (1, 4), rng, 2)[0]
    mask = np.clip((line[None, :] - y[..., 0]) * 7 + 0.5, 0, 1)[..., None]
    return array_image("outside", np.clip(sky * (1 - mask) + leaves * mask, 0, 1))


plaster = bpy.data.images.load(os.path.join(HERE, "textures/painted_plaster_wall_nor_gl_1k.jpg"))
plaster.colorspace_settings.name = "Non-Color"
plaster.scale(512, 512)
floor_color, floor_normal, floor_orm = floor_images()

MATERIALS = {
    "wall-upper": material("wall-upper", (0.79, 0.72, 0.58), 0.85, plaster, 0.8),
    "wall-lower": material("wall-lower", (0.27, 0.40, 0.31), 0.48, plaster, 0.6),
    "ceiling": material("ceiling", (0.78, 0.75, 0.68), 0.95),
    "floor": material("floor", (1, 1, 1), 0.3, floor_normal, 1, floor_color, floor_orm),
    "wood": material("wood", (0.25, 0.13, 0.065), 0.45),
    "iron": material("iron", (0.055, 0.05, 0.045), 0.5),
}


# --- Surfaces -------------------------------------------------------------------------------

def surface(name, origin, right, up, panels):
    """
    A flat wall, floor or ceiling. origin is the corner at (0, 0); right and up are full-length
    edges. panels are (x0, x1, y0, y1, material) in metres on that plane.
    """
    origin, right, up = Vector(origin), Vector(right), Vector(up)
    w, h = right.length, up.length
    px, py, pw, ph = RECTS[name]
    verts, faces, mats, tiled, light = [], [], [], [], []
    used = sorted({p[4] for p in panels})
    # Split large faces, so vertex precision and normal maps behave.
    for x0, x1, y0, y1, mat in panels:
        base = len(verts)
        for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
            verts.append(game(*(origin + right / w * x + up / h * y)))
            size = 4 * TILE if mat == "floor" else 1.6
            tiled.append((x / size, y / size))
            # Half a pixel of padding inside the rectangle.
            light.append(((px + 0.5 + x / w * (pw - 1)) / ATLAS, (py + 0.5 + y / h * (ph - 1)) / ATLAS))
        faces.append((base, base + 1, base + 2, base + 3))
        mats.append(used.index(mat))
    return mesh_object(name, verts, faces, [MATERIALS[m] for m in used], mats, {"UVMap": tiled, "Light": light})


def bands(w, x0=0.0, x1=None):
    x1 = w if x1 is None else x1
    return [(x0, x1, 0, BAND, "wall-lower"), (x0, x1, BAND, H, "wall-upper")]


# The back wall has two openings: the door on the left and the window on the right.
DX0, DX1 = (W + x for x in DOOR["x"])
back_wall = [
    (0, DX0, 0, WY0, "wall-lower"),
    (DX1, 2 * W, 0, WY0, "wall-lower"),
    (0, DX0, WY0, WY1, "wall-upper"),
    (DX0, DX1, DOOR["height"], WY1, "wall-upper"),
    (DX1, W + WX0, WY0, WY1, "wall-upper"),
    (W + WX1, 2 * W, WY0, WY1, "wall-upper"),
    (0, 2 * W, WY1, H, "wall-upper"),
]
surfaces = [
    surface("floor", (-W, 0, FRONT), (2 * W, 0, 0), (0, 0, -DEPTH), [(0, 2 * W, 0, DEPTH, "floor")]),
    surface("back", (-W, 0, BACK), (2 * W, 0, 0), (0, H, 0), back_wall),
    surface("left", (-W, 0, FRONT), (0, 0, -DEPTH), (0, H, 0), bands(DEPTH)),
    surface("right", (W, 0, BACK), (0, 0, DEPTH), (0, H, 0), bands(DEPTH)),
    surface("ceiling", (-W, H, BACK), (2 * W, 0, 0), (0, 0, DEPTH), [(0, 2 * W, 0, DEPTH, "ceiling")]),
    surface("front", (W, 0, FRONT), (-2 * W, 0, 0), (0, H, 0), bands(2 * W)),
]

HALL = HX1 - HX0
HALL_BACK = BACK - HALL_DEPTH
hall_surfaces = [
    surface("hall-wall", (HX0, 0, HALL_BACK), (HALL, 0, 0), (0, H, 0), bands(HALL)),
    # Starts behind the threshold.
    surface("hall-floor", (HX0, 0, BACK - WALL_DEPTH), (HALL, 0, 0), (0, 0, WALL_DEPTH - HALL_DEPTH),
            [(0, HALL, 0, HALL_DEPTH - WALL_DEPTH, "floor")]),
]
# The rest of the hallway is out of sight, and only keeps daylight out during the bake.
mesh_object(
    "hall-shell",
    [game(x, y, z) for x in (HX0, HX1) for y in (0, H) for z in (HALL_BACK, BACK)],
    [(0, 1, 3, 2), (4, 6, 7, 5), (2, 3, 7, 6)], [MATERIALS["ceiling"]],
)


# --- Window ---------------------------------------------------------------------------------

trim = Boxes()
outer = BACK - WALL_DEPTH
wood, iron, paint = 0, 1, 2
# Reveal: the thickness of the wall around the opening.
trim.add(WX0 - 0.02, WX0, WY0, WY1, outer, BACK, paint)
trim.add(WX1, WX1 + 0.02, WY0, WY1, outer, BACK, paint)
trim.add(WX0, WX1, WY1, WY1 + 0.02, outer, BACK, paint)
# Sill and frame. Nothing stands out more than 2 cm, because trash bounces off the flat wall.
trim.add(WX0 - 0.05, WX1 + 0.05, WY0 - 0.035, WY0, outer, BACK + 0.02, wood)
F = 0.045
for x0, x1, y0, y1 in (
    (WX0 - 0.03, WX0 + F, WY0, WY1 + 0.03), (WX1 - F, WX1 + 0.03, WY0, WY1 + 0.03),
    (WX0 + F, WX1 - F, WY1 - F, WY1 + 0.03), (WX0 + F, WX1 - F, WY0, WY0 + F),
):
    trim.add(x0, x1, y0, y1, BACK - 0.05, BACK + 0.012, wood)
middle = (WX0 + WX1) / 2
trim.add(middle - 0.022, middle + 0.022, WY0 + F, WY1 - F, BACK - 0.05, BACK + 0.006, wood)
# Teralis: iron bars against thieves, in nearly every kos window.
bar = 0.006
for x in np.linspace(WX0 + F, WX1 - F, 9)[1:-1]:
    if abs(x - middle) > 0.03:
        trim.add(x - bar, x + bar, WY0, WY1, outer + 0.01, outer + 0.01 + 2 * bar, iron)
for y in (WY0 + 0.27, WY1 - 0.27):
    trim.add(WX0, WX1, y - bar, y + bar, outer + 0.012, outer + 0.012 + 2 * bar, iron)
trim_object = trim.build("trim", [MATERIALS["wood"], MATERIALS["iron"], MATERIALS["wall-upper"]])

light_uv(trim_object, RECTS["trim"], ATLAS, margin=0.006)

furniture_object, furniture_materials = furniture.build()
MATERIALS |= furniture_materials
light_uv(furniture_object, RECTS["furniture"], ATLAS, margin=0.006)

props_object, clothes, props_materials = props.build(RECTS["props"], ATLAS)
MATERIALS |= props_materials
# The clothes swing along with the door they hang on.
door_object = door.build(furniture_materials, clothes)
light_uv(door_object, RECTS["door"], ATLAS, margin=0.006)
# The game draws the fan itself, because it moves. Here it only adds its shadow.
fan.place_in_room()

# Nako: tilted glass slats.
slats = Boxes()
count = 9
step = (WY1 - WY0 - 2 * F) / count
for x0, x1 in ((WX0 + F, middle - 0.022), (middle + 0.022, WX1 - F)):
    for i in range(count):
        y = WY0 + F + (i + 0.5) * step
        slats.add(x0, x1, y - 0.0025, y + 0.0025, BACK - 0.075, BACK + 0.0, 0, math.radians(38))
glass = bpy.data.materials.new("glass")
glass.use_nodes = True
nodes, links = glass.node_tree.nodes, glass.node_tree.links
nodes.clear()
clear, frosted, blend = (nodes.new(n) for n in ("ShaderNodeBsdfTransparent", "ShaderNodeBsdfTranslucent", "ShaderNodeMixShader"))
clear.inputs[0].default_value = (0.86, 0.93, 0.9, 1)
blend.inputs[0].default_value = 0.35
links.new(clear.outputs[0], blend.inputs[1])
links.new(frosted.outputs[0], blend.inputs[2])
links.new(blend.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
slat_object = slats.build("slats", [glass])

outside_material = bpy.data.materials.new("outside")
outside_material.use_nodes = True
nodes, links = outside_material.node_tree.nodes, outside_material.node_tree.links
nodes.clear()
emission, texture = nodes.new("ShaderNodeEmission"), nodes.new("ShaderNodeTexImage")
texture.image = outside_image()
emission.inputs["Strength"].default_value = 3.0
links.new(texture.outputs[0], emission.inputs[0])
links.new(emission.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
z = BACK - 0.9
corners = [(HX1, 0.0, z), (3.0, 0.0, z), (3.0, 3.2, z), (HX1, 3.2, z)]
outside = mesh_object("outside", [game(*c) for c in corners], [(0, 1, 2, 3)], [outside_material], None,
                      {"UVMap": [(0.37, 0), (1, 0), (1, 1), (0.37, 1)]})
# A picture, not a light: the sun and sky lamps below do the lighting.
outside.visible_diffuse = False
outside.visible_shadow = False


# --- Light ----------------------------------------------------------------------------------

def lamp(name, kind, position, target, color, energy, **options):
    data = bpy.data.lights.new(name, kind)
    data.color = color
    data.energy = energy
    for key, value in options.items():
        setattr(data, key, value)
    obj = bpy.data.objects.new(name, data)
    obj.location = game(*position)
    obj.rotation_euler = (Vector(game(*target)) - Vector(game(*position))).to_track_quat("-Z", "Y").to_euler()
    obj.visible_camera = False
    obj.visible_glossy = False
    bpy.context.collection.objects.link(obj)


# Low sun from behind the window, turned so its patch stays left of every bin position.
azimuth, elevation = math.radians(38), math.radians(28)
direction = Vector((-math.sin(azimuth) * math.cos(elevation), -math.sin(elevation), math.cos(azimuth) * math.cos(elevation)))
center = Vector((middle, (WY0 + WY1) / 2, BACK))
lamp("sun", "SUN", center - direction * 6, center, (1.0, 0.66, 0.36), 9, angle=math.radians(0.9))
lamp("sky", "AREA", (middle, center.y, outer - 0.03), (middle, center.y - 0.25, 0), (1.0, 0.9, 0.76), 130,
     shape="RECTANGLE", size=WX1 - WX0, size_y=WY1 - WY0)
# Light from the open door and corridor behind the player.
lamp("corridor", "AREA", (0.2, 1.7, FRONT - 0.05), (0, 0.9, -3), (0.86, 0.93, 1.0), 26, shape="RECTANGLE", size=1.6, size_y=1.8)
# A weak bulb further down the hallway. Dark on purpose, so whoever opens the door stands out.
lamp("bulb", "POINT", (-1.6, 2.3, BACK - 0.7), (-1.6, 0, BACK - 0.7), (1.0, 0.74, 0.46), 1.2, shadow_soft_size=0.06)


# --- Bake -----------------------------------------------------------------------------------

# Bumps are too small for the light map. The game adds them from the normal maps.
bumps = []
for mat in MATERIALS.values():
    for link in [l for l in mat.node_tree.links if l.to_socket.name == "Normal" and l.to_node.type == "BSDF_PRINCIPLED"]:
        bumps.append((mat, link.from_socket, link.to_socket))
        mat.node_tree.links.remove(link)

baked = [*surfaces, trim_object, furniture_object, props_object, door_object, *hall_surfaces]
# The bake takes minutes. ART_REUSE_LIGHT=1 repeats only the steps after it.
CACHE = os.path.join(tempfile.gettempdir(), f"buang-room-light{'-draft' if DRAFT else ''}.npy")


def bake_light():
    light_image = bpy.data.images.new("light", ATLAS, ATLAS, float_buffer=True)
    light_image.colorspace_settings.name = "Non-Color"
    for mat in MATERIALS.values():
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.name = "bake-target"
        node.image = light_image
        mat.node_tree.nodes.active = node
    for obj in baked:
        obj.data.uv_layers["Light"].active = True
        select_only(obj)
        # The hallway is only ever seen through the open door, so that is how it is lit.
        door_object.hide_render = obj in hall_surfaces
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=6, use_clear=False)
        print("baked", obj.name, flush=True)
    door_object.hide_render = False

    light = read_pixels(light_image)[..., :3]
    for name, (px, py, pw, ph) in RECTS.items():
        if name not in ("trim", "back", "furniture", "props", "door"):  # These have gaps by design.
            area = DEPTH * (2 * W if name in ("floor", "ceiling") else H)
            require_light(name, light[py : py + ph, px : px + pw], furniture.covered_share(name, area))
    for mat in MATERIALS.values():
        mat.node_tree.nodes.remove(mat.node_tree.nodes["bake-target"])
    return denoise(light)


if os.environ.get("ART_REUSE_LIGHT") and os.path.exists(CACHE):
    light = np.load(CACHE)
else:
    light = bake_light()
    np.save(CACHE, light)
for mat, source, target in bumps:
    mat.node_tree.links.new(source, target)


def worn(name, strength):
    """Dirt and fading for one surface, multiplied into its light so it never repeats."""
    px, py, pw, ph = RECTS[name]
    y = np.linspace(0, 1, ph)[:, None]
    x = np.linspace(0, 1, pw)[None, :]
    blotches = noise(ph, pw, (4, 5), rng, 5)
    fine = noise(ph, pw, (30, 40), rng, 3)
    value = 1 - strength * np.clip((blotches - 0.45) * 2.2, 0, 1) * (0.5 + 0.5 * fine)
    if name == "floor":
        edge = np.minimum(np.minimum(x, 1 - x) * 2 * W, np.minimum(y, 1 - y) * DEPTH)
        value *= 1 - 0.28 * np.exp(-edge / 0.05) * (0.4 + fine)
    elif name != "ceiling":
        up = y * H
        value *= 1 - 0.4 * np.exp(-up / 0.07) * (0.3 + fine)
        # Scuffs from furniture and feet.
        scuff = noise(ph, pw, (60, 7), rng, 2)
        value *= 1 - 0.07 * (scuff > 0.66) * np.exp(-((up - 0.35) / 0.3) ** 2)
    if name == "back":
        # Rain that found its way under the window.
        along = x * 2 * W - W
        streaks = noise(1, pw, (1, 60), rng, 2)
        inside = np.clip((along - WX0 + 0.05) / 0.05, 0, 1) * np.clip((WX1 + 0.05 - along) / 0.05, 0, 1)
        below = np.clip((WY0 - y * H) / 0.05, 0, 1) * np.exp(-np.clip(WY0 - y * H, 0, None) / 0.4)
        value *= 1 - 0.5 * inside * below * np.clip((streaks - 0.45) * 3, 0, 1)
    light[py : py + ph, px : px + pw] *= value[..., None]


for name, strength in (("floor", 0.1), ("left", 0.12), ("back", 0.12), ("right", 0.12), ("ceiling", 0.16)):
    worn(name, strength)

stored = np.clip(light / LIGHT_SCALE, 0, 1)
print("light: median", np.median(light[light > 0]), "99.9%", np.percentile(light, 99.9),
      "clipped", float((light > LIGHT_SCALE).mean()))
stored = np.where(stored <= 0.0031308, stored * 12.92, 1.055 * stored ** (1 / 2.4) - 0.055)
stored += (rng.random(stored.shape) - 0.5) / 255  # Hides steps in soft gradients.
save_webp(np.clip(stored, 0, 1), "room-light.webp", 98)


# --- Reflections ----------------------------------------------------------------------------

camera = bpy.data.objects.new("probe", bpy.data.cameras.new("probe"))
camera.data.type = "PANO"
camera.data.panorama_type = "EQUIRECTANGULAR"
# The picture's centre looks along +X, as three.js expects.
camera.location = game(*PROBE)
camera.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
bpy.context.collection.objects.link(camera)
scene.camera = camera
scene.render.resolution_x, scene.render.resolution_y = 512, 256
scene.render.resolution_percentage = 100
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = "HDR"
scene.render.image_settings.color_mode = "RGB"
scene.render.filepath = os.path.join(OUT, "room-env.hdr")
# Small enough for the CPU, and Metal crashes on this render in Blender 5.2.
scene.cycles.device = "CPU"
scene.cycles.samples = 64 if DRAFT else 1024
bpy.ops.render.render(write_still=True)

# A preview straight from Blender, to compare the game with.
if DRAFT or os.environ.get("ART_PREVIEW"):
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = math.radians(55)
    camera.location = game(0, 1.05, 0)
    camera.rotation_euler = (math.pi / 2 - 0.21, 0, 0)
    scene.render.resolution_x, scene.render.resolution_y = 1100, 800
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = os.path.join(tempfile.gettempdir(), "buang-room-preview.png")
    bpy.ops.render.render(write_still=True)


# --- Export ---------------------------------------------------------------------------------

for obj in baked:
    obj.data.uv_layers["UVMap"].active = True
front = next(s for s in surfaces if s.name == "front")
# Never on screen: it only blocks and bounces light during the bake.
baked.remove(front)
# The game only draws the hallway while the door is open, so it is one object.
baked = [obj for obj in baked if obj not in hall_surfaces] + [join("hallway", hall_surfaces)]
for obj in baked:
    obj["lightScale"] = LIGHT_SCALE
    obj["probe"] = PROBE
export([*baked, slat_object, outside], "room.glb", export_image_format="WEBP", export_image_quality=82, export_extras=True)
