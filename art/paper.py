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
from common import array_image, export, material, start
from crumple import bake_down, facets, lighter_copy, to_srgb
from mathutils import Matrix, Vector

STAGES = 4
SIZE = 0.93
TEXTURE = 512
TRIANGLES = 1000
# Distance between the blue lines, relative to the loose ball.
LINE_GAP = 0.15

scene = start(samples=256)
rng = np.random.default_rng(12)


def build(stage):
    t = stage / (STAGES - 1)
    big, big_count = facets(round(34 + 60 * t), 0.62 - 0.3 * t, rng)
    medium, _ = facets(round(170 + 160 * t), 0.24 - 0.06 * t, rng)
    small, _ = facets(1100, 0.075, rng)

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
    pen = np.array([0.02, 0.035, 0.16])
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
            # Handwriting: loops above the line, with gaps between the words.
            along = hit.dot(other) * math.cos(angle[index]) - hit.dot(side) * math.sin(angle[index])
            if math.sin(along * 9 + shift[index] * 40) > -0.6:
                loop = 0.76 + 0.13 * math.sin(along * 2 * math.pi / 0.055)
                tone = tone + (pen - tone) * max(0.0, 1 - abs(place - loop) / 0.12)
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

    low = lighter_copy(high, f"paper-{stage}", TRIANGLES)
    normal = bake_down(high, low, "NORMAL", TEXTURE)
    tone = bake_down(high, low, "EMIT", TEXTURE)
    shade = bake_down(high, low, "AO", TEXTURE)
    # Keep the deepest folds readable, and slightly warm because light passes through paper.
    shade = np.clip(shade, 0, 1) ** np.array([0.85, 0.95, 1.05])
    tone = np.clip(tone * (0.22 + 0.78 * shade), 0, 1)
    low.data.materials.clear()
    low.data.materials.append(
        material(f"paper-{stage}", (1, 1, 1), 0.92, array_image(f"paper-{stage}-normal", normal, color=False), 1,
                 array_image(f"paper-{stage}-color", to_srgb(tone))))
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
