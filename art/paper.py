"""
Four stages of a crumpled page from an exercise book, from loosely balled to tight.
Writes paper.glb with meshes paper-0 to paper-3. Unit size: the average radius is SIZE.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import array_image, export, material, read_pixels, select_only, start
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

STAGES = 4
SIZE = 0.93
TEXTURE = 512
TRIANGLES = 1000
# Distance between the blue lines, relative to the loose ball.
LINE_GAP = 0.15

scene = start(samples=256)
rng = np.random.default_rng(12)


def sphere_points(count):
    """Evenly spread directions with some disorder."""
    i = np.arange(count) + 0.5
    phi, theta = np.arccos(1 - 2 * i / count), np.pi * (1 + 5**0.5) * i
    points = np.stack([np.cos(theta) * np.sin(phi), np.sin(theta) * np.sin(phi), np.cos(phi)], axis=1)
    points += rng.normal(scale=0.9 / math.sqrt(count), size=points.shape)
    return points / np.linalg.norm(points, axis=1, keepdims=True)


def facets(count, depth):
    """A faceted ball: flat pieces between points pushed in or out at random, like folded paper."""
    points = sphere_points(count)
    mesh = bpy.data.meshes.new("hull")
    mesh.from_pydata(points.tolist(), [], [])
    obj = bpy.data.objects.new("hull", mesh)
    bpy.context.collection.objects.link(obj)
    # Edit mode changes every selected mesh, so finished stages must not be selected.
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.convex_hull()
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode="OBJECT")
    # Mostly shallow with a few deep dents.
    push = 1 - depth * rng.random(len(mesh.vertices)) ** 1.6
    verts = [v.co * p for v, p in zip(mesh.vertices, push)]
    polygons = [tuple(p.vertices) for p in mesh.polygons]
    bpy.data.objects.remove(obj)
    return BVHTree.FromPolygons(verts, polygons), len(polygons)


def build(stage):
    t = stage / (STAGES - 1)
    big, big_count = facets(round(34 + 60 * t), 0.62 - 0.3 * t)
    medium, _ = facets(round(170 + 160 * t), 0.24 - 0.06 * t)
    small, _ = facets(1100, 0.075)

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=7, radius=1)
    high = bpy.context.active_object
    high.name = f"high-{stage}"
    origin = Vector((0, 0, 0))
    # Each big facet shows the page at its own angle, some of them the blank margin.
    angle = rng.random(big_count) * math.pi
    shift = rng.random(big_count)
    blank = rng.random(big_count) < 0.2
    colors = np.ones((len(high.data.vertices), 4), np.float32)
    paper, ink = np.array([0.86, 0.85, 0.80]), np.array([0.16, 0.30, 0.62])
    radii = np.empty(len(high.data.vertices))
    for i, vertex in enumerate(high.data.vertices):
        d = vertex.co.normalized()
        hit, normal, index, r1 = big.ray_cast(origin, d)
        r2 = medium.ray_cast(origin, d)[3]
        r3 = small.ray_cast(origin, d)[3]
        r = r1 * r2 * r3
        radii[i] = r
        vertex.co = d * r
        tone = paper
        if not blank[index]:
            side = normal.orthogonal().normalized()
            other = normal.cross(side)
            across = hit.dot(side) * math.cos(angle[index]) + hit.dot(other) * math.sin(angle[index])
            place = (across / LINE_GAP + shift[index]) % 1
            tone = paper + (ink - paper) * 0.9 * max(0.0, 1 - abs(place - 0.5) / 0.085)
        colors[i, :3] = tone
    scale = SIZE / radii.mean()
    high.data.transform(Matrix.Scale(scale, 4))
    attribute = high.data.color_attributes.new("Page", "FLOAT_COLOR", "POINT")
    attribute.data.foreach_set("color", colors.ravel())
    page = bpy.data.materials.new("page")
    page.use_nodes = True
    nodes, links = page.node_tree.nodes, page.node_tree.links
    nodes.clear()
    source, emission = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeEmission")
    source.layer_name = "Page"
    links.new(source.outputs[0], emission.inputs[0])
    links.new(emission.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
    high.data.materials.append(page)

    low = high.copy()
    low.data = high.data.copy()
    low.data.materials.clear()
    low.data.color_attributes.remove(low.data.color_attributes["Page"])
    low.name = low.data.name = f"paper-{stage}"
    bpy.context.collection.objects.link(low)
    modifier = low.modifiers.new("decimate", "DECIMATE")
    modifier.ratio = TRIANGLES / len(low.data.polygons)
    select_only(low)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    low.data.polygons.foreach_set("use_smooth", [True] * len(low.data.polygons))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")

    def bake(kind):
        mat = bpy.data.materials.new("target")
        mat.use_nodes = True
        image = bpy.data.images.new("target", TEXTURE, TEXTURE, float_buffer=True)
        image.colorspace_settings.name = "Non-Color"
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        mat.node_tree.nodes.active = node
        low.data.materials.clear()
        low.data.materials.append(mat)
        high.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.06, max_ray_distance=0.15, margin=8)
        # Copy: Blender may reuse the memory for the next bake.
        return read_pixels(image)[..., :3].copy()

    normal = bake("NORMAL")
    tone = bake("EMIT")
    shade = bake("AO")
    # Keep the deepest folds readable, and slightly warm because light passes through paper.
    shade = np.clip(shade, 0, 1) ** np.array([0.85, 0.95, 1.05])
    tone = np.clip(tone * (0.22 + 0.78 * shade), 0, 1)
    encoded = np.where(tone <= 0.0031308, tone * 12.92, 1.055 * tone ** (1 / 2.4) - 0.055)
    low.data.materials.clear()
    low.data.materials.append(
        material(f"paper-{stage}", (1, 1, 1), 0.92, array_image(f"paper-{stage}-normal", normal, color=False), 1,
                 array_image(f"paper-{stage}-color", encoded)))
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
export(stages, "paper.glb", export_image_format="WEBP", export_image_quality=80)
