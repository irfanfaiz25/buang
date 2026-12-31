"""Building blocks for models of the room. All positions are game coordinates in metres."""
import math

import bmesh
import bpy
import numpy as np
from common import game, mesh_object, select_only


class Boxes:
    """Collects straight boxes into one object."""

    def __init__(self):
        self.verts, self.faces, self.mats = [], [], []

    def add(self, x0, x1, y0, y1, z0, z1, mat=0, tilt=0.0):
        """A box, optionally tilted around its long X axis."""
        cy, cz = (y0 + y1) / 2, (z0 + z1) / 2
        base = len(self.verts)
        for x, y, z in ((a, b, c) for a in (x0, x1) for b in (y0, y1) for c in (z0, z1)):
            dy, dz = y - cy, z - cz
            y = cy + dy * math.cos(tilt) - dz * math.sin(tilt)
            z = cz + dy * math.sin(tilt) + dz * math.cos(tilt)
            self.verts.append(game(x, y, z))
        for face in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            self.faces.append(tuple(base + i for i in face))
            self.mats.append(mat)

    def build(self, name, materials):
        obj = mesh_object(name, self.verts, self.faces, materials, self.mats)
        select_only(obj)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        return obj


def tube(name, material, points, radius, sides=8):
    """A round bar along a line of points."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = max(0, sides // 4 - 1)
    curve.use_fill_caps = True
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for point, place in zip(line.points, points):
        point.co = (*game(*place), 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    select_only(obj)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    obj.data.materials.clear()
    obj.data.materials.append(material)
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    return obj


def lathe(name, material, profile, place, sides=24):
    """Turns a line of (radius, height) points around an axis. place(x, height, z) puts it in the room."""
    verts, faces = [], []
    for radius, height in profile:
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            verts.append(game(*place(radius * math.cos(angle), height, radius * math.sin(angle))))
    for ring in range(len(profile) - 1):
        for i in range(sides):
            a, b = ring * sides + i, ring * sides + (i + 1) % sides
            faces.append((a, a + sides, b + sides, b))
    obj = mesh_object(name, verts, faces, [material], None, None, smooth=True)
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # Rings with radius 0 become one point.
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def sheet(name, material, columns, rows, place):
    """A bent surface. place(u, v) with u and v from 0 to 1 gives points, which also become the texture position."""
    verts, uv = [], []
    for j in range(rows + 1):
        for i in range(columns + 1):
            u, v = i / columns, j / rows
            verts.append(game(*place(u, v)))
            uv.append((u, v))
    faces = []
    for j in range(rows):
        for i in range(columns):
            a = j * (columns + 1) + i
            faces.append((a, a + 1, a + columns + 2, a + columns + 1))
    return mesh_object(name, verts, faces, [material], None, {"UVMap": [uv[i] for f in faces for i in f]}, smooth=True)


def cloth_box(name, material, box, radius, cell, shape=None, size=1.0, wrap=False, open_sides=()):
    """
    A soft box: rounded edges, and a surface that shape(points, normals) may move, in metres.
    The pattern runs over the edges without a break. By default it hangs down from the top like
    a sheet; with wrap it goes around the sides. size is the width of one repeat.
    open_sides lists faces nobody sees, such as "-y" for the bottom.
    """
    low, high = (np.array([box[a][i] for a in "xyz"], float) for i in (0, 1))
    lines = []
    for a, b in zip(low, high):
        inner = np.linspace(a + radius, b - radius, max(2, round((b - a - 2 * radius) / cell) + 1))
        lines.append(np.concatenate([[a, a + 0.45 * radius], inner, [b - 0.45 * radius, b]]))
    points, index, faces, uvs = [], {}, [], []

    def corner(p):
        key = tuple(np.round(p, 5))
        if key not in index:
            index[key] = len(points)
            points.append(p)
        return index[key]

    def pattern(p, axis, sign):
        drop = high[1] - p[1]
        if axis == 1:
            return p[0], p[2]
        if wrap:
            return (sign * p[2] if axis == 0 else sign * p[0] + 0.37), p[1]
        return (p[0] + sign * drop, p[2]) if axis == 0 else (p[0], p[2] + sign * drop)

    for axis in range(3):
        for sign in (-1, 1):
            if f"{'-+'[sign > 0]}{'xyz'[axis]}" in open_sides:
                continue
            u, v = [a for a in range(3) if a != axis]
            for i in range(len(lines[u]) - 1):
                for j in range(len(lines[v]) - 1):
                    quad = []
                    for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                        p = np.empty(3)
                        p[axis] = (high if sign > 0 else low)[axis]
                        p[u], p[v] = lines[u][a], lines[v][b]
                        quad.append(p)
                    normal = np.cross(quad[1] - quad[0], quad[2] - quad[0])
                    if normal[axis] * sign < 0:
                        quad.reverse()
                    faces.append([corner(p) for p in quad])
                    uvs.extend((np.array(pattern(p, axis, sign)) / size).tolist() for p in quad)

    points = np.array(points)
    core = np.clip(points, low + radius, high - radius)
    normals = points - core
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    points = core + normals * radius
    if shape:
        points = points + shape(points, normals)
    # game() mirrors nothing, so the winding stays correct.
    return mesh_object(name, [game(*p) for p in points], faces, [material], None, {"UVMap": uvs}, smooth=True)


def metric_uv(obj, size=1.0, grain="y"):
    """Lays textures on straight faces in real size, with their V direction along the grain axis."""
    layer = obj.data.uv_layers.get("UVMap") or obj.data.uv_layers.new(name="UVMap")
    axes = {"x": 0, "y": 1, "z": 2}
    for face in obj.data.polygons:
        n = face.normal
        flat = int(np.argmax([abs(n.x), abs(n.z), abs(n.y)]))
        others = [a for a in (0, 1, 2) if a != flat]
        along = axes[grain] if axes[grain] in others else others[1]
        across = next(a for a in others if a != along)
        for loop in face.loop_indices:
            co = obj.data.vertices[obj.data.loops[loop].vertex_index].co
            place = (co.x, co.z, -co.y)
            # The shift keeps separate boards from showing the same grain.
            layer.data[loop].uv = ((place[across] + 0.31 * flat) / size, place[along] / size)


def crease(obj, degrees=38):
    """Smooth shading, except across sharp edges."""
    select_only(obj)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(degrees))


def join(name, objects):
    select_only(*objects)
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = obj.data.name = name
    return obj


def drop_faces(obj, hidden):
    """Removes faces nobody can see, so they take no space in the light map. hidden(center, normal) decides."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    gone = []
    for face in bm.faces:
        c, n = face.calc_center_median(), face.normal
        if hidden((c.x, c.z, -c.y), (n.x, n.z, -n.y)):
            gone.append(face)
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()


def light_uv(obj, rect, atlas, margin):
    """Unfolds an object into its rectangle of the light map."""
    if "UVMap" not in obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    obj.data.uv_layers.new(name="Light")
    obj.data.uv_layers["Light"].active = True
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(island_margin=margin, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    layer = obj.data.uv_layers["Light"].data
    uv = np.empty(len(layer) * 2, np.float32)
    layer.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    uv = (uv - uv.min(0)) / (uv.max(0) - uv.min(0))
    x, y, width, height = rect
    uv = (np.array([x + 2, y + 2]) + uv * np.array([width - 4, height - 4])) / atlas
    layer.foreach_set("uv", uv.astype(np.float32).ravel())
