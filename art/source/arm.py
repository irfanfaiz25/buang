"""
Makes arm.blend: a right forearm and hand with a finger rig, cut from a MakeHuman body.
Only needed to change the shape or skin. art/hand.py starts from the saved result.

    blender --background --python art/source/arm.py -- <folder with the skin pictures>

Needs the MPFB extension (2.0.18), and from the MakeHuman pack "skins 02":
young_lightskinned_male_diffuse_Bronze.png, skin_male_african_middleage.png, Aksel_Skin_NRM.png

Hand space, in metres: wrist at the origin, fingers along +Y, back of the hand +Z, thumb at -X.
"""
import os
import sys

import bmesh
import bpy
import numpy as np
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from mathutils import Matrix

SKINS = sys.argv[sys.argv.index("--") + 1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "arm.blend")
# How much of the darker skin goes into the mix.
DARK = 0.42
# The pictures are more orange than skin looks in warm light.
SATURATION = 0.72
# (left, bottom, width, height) in the 2048 px body pictures, and where that lands in the 1024 x 512 arm picture.
PATCHES = [((700, 4, 460, 512), (0, 0)), ((4, 1530, 330, 290), (520, 0))]
BODY, WIDTH, HEIGHT = 2048, 1024, 512

for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj)
look = TargetService.get_default_macro_info_dict()
look.update(gender=1.0, age=0.5, muscle=0.55, weight=0.45, height=0.5, proportions=0.6)
look["race"] = {"asian": 1.0, "caucasian": 0.0, "african": 0.0}
body = HumanService.create_human(macro_detail_dict=look)
rig = HumanService.add_builtin_rig(body, "default")

# Settle the body shape into the mesh.
body.shape_key_add(name="mix", from_mix=True)
coords = np.empty(len(body.data.vertices) * 3, np.float32)
body.data.shape_keys.key_blocks["mix"].data.foreach_get("co", coords)
body.shape_key_clear()
body.data.vertices.foreach_set("co", coords)

bones = rig.data.bones
keep = {
    name for name in bones.keys()
    if name.endswith(".R") and name.startswith(("finger", "metacarpal", "wrist", "lowerarm"))
}
names = {group.index: group.name for group in body.vertex_groups}
real = body.vertex_groups["body"].index
bm = bmesh.new()
bm.from_mesh(body.data)
weights = bm.verts.layers.deform.active
outside = [
    v for v in bm.verts
    if real not in v[weights] or sum(w for i, w in v[weights].items() if names[i] in keep) < 0.5
]
bmesh.ops.delete(bm, geom=outside, context="VERTS")
bm.to_mesh(body.data)
bm.free()

wrist = bones["wrist.R"].head_local.copy()
forward = (bones["finger3-1.R"].head_local - wrist).normalized()
thumb = (bones["finger2-1.R"].head_local - bones["finger5-1.R"].head_local).normalized()
up = forward.cross(thumb).normalized()
thumb = up.cross(forward).normalized()
to_hand = Matrix((-thumb, forward, up)).to_4x4() @ Matrix.Translation(-wrist)
body.modifiers.clear()
body.parent = None
body.matrix_world.identity()
body.data.transform(to_hand)
rig.data.transform(to_hand)

bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for bone in list(rig.data.edit_bones):
    if bone.name not in keep:
        rig.data.edit_bones.remove(bone)
bpy.ops.object.mode_set(mode="OBJECT")
for group in list(body.vertex_groups):
    if group.name not in keep:
        body.vertex_groups.remove(group)
# three.js drops dots from names.
for bone in rig.data.bones:
    bone.name = bone.name.removesuffix(".R")
for group in body.vertex_groups:
    group.name = group.name.removesuffix(".R")
body.name = body.data.name = "hand"
rig.name = rig.data.name = "hand-rig"
body.modifiers.new("Armature", "ARMATURE").object = rig
body.parent = rig


def picture(name):
    image = bpy.data.images.load(os.path.join(SKINS, name))
    image.colorspace_settings.name = "Non-Color"
    data = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(BODY, BODY, 4)[..., :3]


def arm_picture(name, pixels, space):
    result = np.zeros((HEIGHT, WIDTH, 4), np.float32)
    result[...] = (*pixels[1600, 100], 1)
    for (left, bottom, width, height), (x, y) in PATCHES:
        result[y : y + height, x : x + width, :3] = pixels[bottom : bottom + height, left : left + width]
    image = bpy.data.images.new(name, WIDTH, HEIGHT)
    image.colorspace_settings.name = space
    image.pixels.foreach_set(result.ravel())
    image.pack()
    return image


light, dark = picture("young_lightskinned_male_diffuse_Bronze.png"), picture("skin_male_african_middleage.png")
mixed = light * (1 - DARK) + dark * DARK
gray = mixed @ np.array([0.3, 0.59, 0.11], np.float32)
color = arm_picture("hand-color", gray[..., None] + (mixed - gray[..., None]) * SATURATION, "sRGB")
normal = arm_picture("hand-normal", picture("Aksel_Skin_NRM.png"), "Non-Color")

layer = body.data.uv_layers[0].data
uv = np.empty(len(layer) * 2, np.float32)
layer.foreach_get("uv", uv)
uv = uv.reshape(-1, 2) * BODY
moved = np.zeros(len(uv), bool)
for (left, bottom, width, height), (x, y) in PATCHES:
    inside = (uv >= (left, bottom)).all(axis=1) & (uv <= (left + width, bottom + height)).all(axis=1) & ~moved
    uv[inside] = (uv[inside] - (left, bottom) + (x, y)) / (WIDTH, HEIGHT)
    moved |= inside
if not moved.all():
    raise RuntimeError(f"{(~moved).sum()} corners lie outside PATCHES: {uv[~moved].min(0)} to {uv[~moved].max(0)}")
layer.foreach_set("uv", uv.ravel())

for obj in list(bpy.data.objects):
    if obj not in (body, rig):
        bpy.data.objects.remove(obj)
body.data.materials.clear()
skin = bpy.data.materials.new("skin")
nodes = skin.node_tree.nodes
for image in (color, normal):
    nodes.new("ShaderNodeTexImage").image = image
body.data.materials.append(skin)
body.data.polygons.foreach_set("material_index", [0] * len(body.data.polygons))
for _ in range(3):
    bpy.ops.outliner.orphans_purge(do_recursive=True)
# Only the model: a whole Blender file would also store folder names of this computer.
bpy.data.libraries.write(OUT, {body, rig}, compress=True)
print(f"wrote arm.blend: {len(body.data.polygons)} faces, {os.path.getsize(OUT) // 1024} KB")
