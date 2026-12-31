"""Shared by things that crumple: faceted balls, and baking a detailed shape onto a light one."""
import math

import bmesh
import bpy
import numpy as np
from common import read_pixels, select_only
from mathutils.bvhtree import BVHTree


def sphere_points(count, rng):
    """Evenly spread directions with some disorder."""
    i = np.arange(count) + 0.5
    phi, theta = np.arccos(1 - 2 * i / count), np.pi * (1 + 5**0.5) * i
    points = np.stack([np.cos(theta) * np.sin(phi), np.sin(theta) * np.sin(phi), np.cos(phi)], axis=1)
    points += rng.normal(scale=0.9 / math.sqrt(count), size=points.shape)
    return points / np.linalg.norm(points, axis=1, keepdims=True)


def facets(count, depth, rng):
    """
    A faceted ball: flat pieces between points pushed in or out at random, like folded paper.
    Returns something to ray cast from the middle, and the number of pieces.
    """
    points = sphere_points(count, rng)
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


def lighter_copy(high, name, triangles):
    """A copy with few triangles, unfolded for its own textures."""
    low = high.copy()
    low.data = high.data.copy()
    low.data.materials.clear()
    for attribute in list(low.data.color_attributes):
        low.data.color_attributes.remove(attribute)
    low.name = low.data.name = name
    bpy.context.collection.objects.link(low)
    # The modifier counts triangles, so make sure the mesh does too.
    mesh = bmesh.new()
    mesh.from_mesh(low.data)
    bmesh.ops.triangulate(mesh, faces=mesh.faces)
    mesh.to_mesh(low.data)
    mesh.free()
    modifier = low.modifiers.new("decimate", "DECIMATE")
    modifier.ratio = triangles / len(low.data.polygons)
    select_only(low)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    low.data.polygons.foreach_set("use_smooth", [True] * len(low.data.polygons))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")
    return low


def bake_down(high, low, kind, size, reach=0.06):
    """One picture of the detailed shape ("NORMAL", "EMIT" or "AO"), laid out for the light one."""
    mat = bpy.data.materials.new("target")
    mat.use_nodes = True
    image = bpy.data.images.new("target", size, size, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    mat.node_tree.nodes.active = node
    low.data.materials.clear()
    low.data.materials.append(mat)
    select_only(low, high)
    bpy.ops.object.bake(
        type=kind, use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 2.5, margin=8)
    # Copy: Blender may reuse the memory for the next bake.
    return read_pixels(image)[..., :3].copy()


def to_srgb(linear):
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * np.maximum(linear, 0) ** (1 / 2.4) - 0.055)
