"""
The ibu kos: curlers, two crooked koyo, a brown batik daster and a sandal in her hand.
Writes ibu-kos.glb with the meshes that the game poses: "body", "head" (turns on the neck), "face"
(on the head, with the shapes in SHAPES) and "arm" (swings the sandal from the shoulder).

She stands at the origin and looks along +Z. Her right is at -X. All positions are game coordinates.
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import SETTINGS, array_image, export, game, material, mesh_object, noise, select_only, start
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from shapes import crease, join, lathe, sheet, tube

# shout: mouth wide open. shut: eyes closed. worry: brows up, as when something hits her.
SHAPES = ("shout", "shut", "worry")
NECK = (0, 1.31, -0.01)
SHOULDER = (-0.205, 1.175, 0.0)

# Colors as they look on a screen.
SKIN, BLUSH, LIPS = (0.80, 0.56, 0.41), (0.84, 0.43, 0.34), (0.66, 0.27, 0.25)
HAIR, BROW = (0.13, 0.085, 0.075), (0.11, 0.07, 0.06)
PINK, KOYO, WHITE = (0.96, 0.42, 0.60), (0.97, 0.93, 0.82), (0.97, 0.96, 0.94)
BLACK, MAW, GOLD = (0.05, 0.035, 0.03), (0.28, 0.05, 0.05), (0.90, 0.68, 0.25)
RUBBER, SOLE = (0.10, 0.34, 0.78), (0.90, 0.90, 0.88)

rng = np.random.default_rng(8)
scene = start(samples=256)


# --- Cloth ----------------------------------------------------------------------------------

def batik():
    """Brown batik with cream and teal flowers and golden leaves. Repeats in both directions."""
    n = 512
    axis = (np.arange(n) + 0.5) / n
    x, y = np.meshgrid(axis, axis)
    color = np.broadcast_to(np.array([0.40, 0.155, 0.085]), (n, n, 3)).copy()

    def lay(mask, tone):
        nonlocal color
        color += (np.array(tone) - color) * np.clip(mask, 0, 1)[..., None]

    def near(cx, cy):
        """Distance and angle to a point, across the seams."""
        dx, dy = (x - cx + 0.5) % 1 - 0.5, (y - cy + 0.5) % 1 - 0.5
        return np.hypot(dx, dy), np.arctan2(dy, dx)

    def leaf(cx, cy, turn, size):
        dx, dy = (x - cx + 0.5) % 1 - 0.5, (y - cy + 0.5) % 1 - 0.5
        along = dx * math.cos(turn) + dy * math.sin(turn)
        across = -dx * math.sin(turn) + dy * math.cos(turn)
        edge = 1 - (along / size) ** 2 - (across / (size * 0.36)) ** 2
        lay(edge * 9, (0.86, 0.58, 0.28))
        lay((edge - 0.3) * 9, (0.60, 0.30, 0.13))
        lay((0.006 - np.abs(across)) * 300 * (edge > 0), (0.92, 0.72, 0.42))

    def flower(cx, cy, size, turn, petal, heart):
        r, a = near(cx, cy)
        edge = size * (0.62 + 0.38 * np.abs(np.cos(2.5 * (a + turn)))) - r
        lay(edge * 160, (0.24, 0.08, 0.05))
        lay((edge - size * 0.09) * 160, petal)
        lines = np.abs(np.sin(2.5 * (a + turn))) * r
        lay((0.0045 - np.abs(np.cos(2.5 * (a + turn)) < 0.18) * 0 - lines) * 260 * (r < size * 0.6), (0.55, 0.24, 0.13))
        lay((size * 0.24 - r) * 160, heart)

    cream, teal, rust = (0.95, 0.84, 0.66), (0.22, 0.47, 0.52), (0.72, 0.30, 0.13)
    places = [(0.24, 0.25, 0.17, cream), (0.74, 0.70, 0.18, cream), (0.70, 0.20, 0.12, teal), (0.22, 0.74, 0.13, teal), (0.48, 0.48, 0.09, cream)]
    for cx, cy, size, _ in places:
        for turn in rng.uniform(0, 2 * math.pi) + np.array([0, 2.2, 4.1]):
            leaf(cx + math.cos(turn) * size * 1.15, cy + math.sin(turn) * size * 1.15, turn, size * 0.62)
    for cx, cy, size, petal in places:
        flower(cx, cy, size, rng.uniform(0, 6), petal, rust if petal is not teal else cream)
    color *= 0.92 + 0.16 * noise(n, n, (6, 6), rng, 3, wrap=True)[..., None]
    return array_image("batik-dress", np.clip(color, 0, 1))


MATERIALS = {
    "dress": material("dress", (1, 1, 1), 0.85, color_image=batik()),
    "dull": material("kos-dull", (1, 1, 1), 0.62),
    "shiny": material("kos-shiny", (1, 1, 1), 0.3),
}


# --- Parts ----------------------------------------------------------------------------------

def linear(tone):
    tone = np.asarray(tone, float)
    return np.where(tone <= 0.04045, tone / 12.92, ((tone + 0.055) / 1.055) ** 2.4)


def points_of(obj):
    """Vertex positions in game coordinates."""
    co = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)


def finish(obj, tone=(1, 1, 1), **moves):
    """
    Stores the color of a part, and where its vertices go in each of SHAPES, so parts can be joined
    before those exist. tone is one color, or a function of the vertex positions.
    """
    mesh, count = obj.data, len(obj.data.vertices)
    colors = np.ones((count, 4), np.float32)
    colors[:, :3] = linear(tone(points_of(obj)) if callable(tone) else tone)
    mesh.attributes.new("tone", "FLOAT_COLOR", "POINT").data.foreach_set("color", colors.ravel())
    here = points_of(obj)
    for name in SHAPES:
        move = points_of(moves[name]) - here if name in moves else np.zeros_like(here)
        # Back to Blender's axes.
        move = np.stack([move[:, 0], -move[:, 2], move[:, 1]], 1).astype(np.float32)
        mesh.attributes.new(name, "FLOAT_VECTOR", "POINT").data.foreach_set("vector", move.ravel())
    for other in moves.values():
        bpy.data.objects.remove(other)
    if "UVMap" not in mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    return obj


def face_outward(obj):
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def ball(name, mat, center, radii, sides=20, rings=12, turn=None):
    """An egg shape. turn is a rotation in Blender's axes around its center."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=sides, ring_count=rings)
    obj = bpy.context.active_object
    obj.name = name
    x, y, z = radii
    obj.data.transform(Matrix.Translation(game(*center)) @ (turn or Matrix.Identity(4)) @ Matrix.Diagonal((x, z, y, 1)))
    obj.data.materials.append(MATERIALS[mat])
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    return obj


def limb(a, b, ra, rb):
    """Balls in a row, for blob()."""
    steps = max(3, round(math.dist(a, b) / min(ra, rb) * 2.5))
    return [(tuple(np.array(a) + (np.array(b) - a) * t), (ra + (rb - ra) * t,) * 3) for t in np.linspace(0, 1, steps)]


def blob(name, balls, voxel, triangles):
    """Melts balls into one soft skin."""
    obj = join(name, [ball("lump", "dull", center, radii) for center, radii in balls])
    for kind, options in (
        ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}),
        ("SMOOTH", {"factor": 0.5, "iterations": 5}),
    ):
        modifier = obj.modifiers.new(kind, kind)
        for key, value in options.items():
            setattr(modifier, key, value)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    modifier = obj.modifiers.new("fewer", "DECIMATE")
    modifier.ratio = min(1, triangles / sum(len(p.vertices) - 2 for p in obj.data.polygons))
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.data.materials.clear()
    obj.data.materials.append(MATERIALS["dull"])
    obj.data.polygons.foreach_set("material_index", [0] * len(obj.data.polygons))
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    return obj


# --- Head -----------------------------------------------------------------------------------

def skull():
    balls = [
        ((0, 1.495, 0), (0.148, 0.16, 0.148)),
        # Full cheeks, jaw and a double chin.
        ((0, 1.425, 0.018), (0.158, 0.098, 0.132)), ((0, 1.365, 0.03), (0.105, 0.05, 0.088)),
        *(((side * 0.085, 1.425, 0.085), (0.058, 0.05, 0.05)) for side in (-1, 1)),
        ((0, 1.463, 0.158), (0.021, 0.03, 0.02)), ((0, 1.449, 0.168), (0.025, 0.02, 0.023)),
        *(((side * 0.025, 1.445, 0.155), (0.017, 0.014, 0.017)) for side in (-1, 1)),
        # Brow ridge, pulled down in the middle.
        *(((side * 0.05, 1.522, 0.118), (0.046, 0.018, 0.03)) for side in (-1, 1)),
        *(((side * 0.155, 1.465, -0.012), (0.018, 0.042, 0.027)) for side in (-1, 1)),
        *limb((0, 1.38, -0.02), (0, 1.25, -0.02), 0.078, 0.085),
    ]

    def tone(p):
        color = np.broadcast_to(np.array(SKIN), p.shape).copy()
        for cx, cy, size, share in ((-0.09, 1.43, 0.045, 0.6), (0.09, 1.43, 0.045, 0.6), (0, 1.449, 0.024, 0.45)):
            away = np.hypot(p[:, 0] - cx, p[:, 1] - cy) / size
            color += (np.array(BLUSH) - color) * (share * np.exp(-away**2) * (p[:, 2] > 0.03))[:, None]
        return color

    return finish(blob("skull", balls, 0.0065, 2300), tone)


class Face:
    """Finds places on the front of the head."""

    def __init__(self, obj):
        self.tree = BVHTree.FromPolygons([v.co for v in obj.data.vertices], [p.vertices for p in obj.data.polygons])

    def __call__(self, x, y, lift=0.0):
        hit, normal, *_ = self.tree.ray_cast(Vector(game(x, y, 1)), Vector(game(0, 0, -1)))
        if hit is None:
            raise RuntimeError(f"Nothing at ({x}, {y}) on the face")
        hit = hit + normal * lift
        return hit.x, hit.z, -hit.y


def strip(name, mat, face, line, width, rise, lift=0.0015, size=(14, 4)):
    """A raised band on the face. line(s) gives its middle and width(s) its height, for s from -1 to 1."""
    def place(u, v):
        s = 2 * u - 1
        x, y = line(s)
        return face(x, y + (v - 0.5) * width(s), lift + rise * math.sin(math.pi * v) ** 0.6 * (1 - s**4))
    return sheet(name, MATERIALS[mat], *size, place)


def brow(face, side):
    def made(inner, outer, arch):
        """Heights of both ends above the eye."""
        def line(s):
            t = (s + 1) / 2
            return side * (0.019 + 0.083 * t), 1.508 + inner + (outer - inner) * t + arch * math.sin(math.pi * t)
        return strip("brow", "dull", face, line, lambda s: 0.0185 * (1 - 0.72 * ((s + 1) / 2) ** 2), 0.005)
    return finish(made(0, 0.034, 0.007), BROW, worry=made(0.036, 0.022, 0.008), shout=made(-0.006, 0.040, 0.007))


def eye(face, side):
    x, y = side * 0.058, 1.483
    fx, fy, fz = face(x, y)
    center = np.array([fx, fy, fz - 0.014])
    radii = np.array([0.034, 0.0255, 0.023])
    parts = [finish(ball("eye", "shiny", center, radii, 20, 12), WHITE)]
    # She looks straight at the player.
    parts.append(finish(ball("iris", "shiny", center + (-side * 0.002, -0.001, 0.0185), (0.0138, 0.0148, 0.0062), 16, 8), BLACK))
    parts.append(finish(ball("glint", "shiny", center + (0.005, 0.0055, 0.0243), (0.0034, 0.0034, 0.0016), 8, 6), WHITE))

    def lid(name, grow, slope, end, thick):
        """Part of a shell around the eye, from the top down to end (radians above the middle)."""
        def place(u, v):
            around = math.pi * (u - 0.5) * 1.15
            # Lower towards the nose, which makes her stare angry.
            low = end - slope * math.sin(around) * -side
            up = low + (thick if thick else (math.pi / 2 - low)) * v
            reach = math.cos(up)
            return tuple(center + radii * grow * (math.sin(around) * reach, math.sin(up), math.cos(around) * reach))
        return sheet(name, MATERIALS["dull"], 14, 2 if thick else 6, place)

    for name, tone, grow, thick in (("lid", SKIN, 1.09, 0), ("lash", BLACK, 1.14, 0.17)):
        # Closed lids bulge over the iris.
        open_ = lid(name, grow, 0.26, 0.36, thick)
        closed = lid(name, grow + 0.17, 0.0, -0.72, thick)
        parts.append(finish(open_, tone, shut=closed))
    return parts


def mouth(face):
    def made(wide, gape, frown):
        """Upper lip, lower lip, the dark inside and the teeth."""
        def edge(s, share):
            return 1.398 - frown * s * s + share * gape * (1 - s * s) ** 0.7
        def lip(share, height):
            return strip("lip", "dull", face, lambda s: (s * wide, edge(s, share)), lambda s: height * (1 - 0.6 * s * s), 0.005, 0.002)
        def inside(name, top, bottom, lift, tone_width):
            return sheet(name, MATERIALS["dull"], 14, 4, lambda u, v: (
                lambda s: face(s * wide * tone_width, edge(s, bottom) + (edge(s, top) - edge(s, bottom)) * v, lift))(2 * u - 1))
        return [lip(0.45, 0.011), lip(-0.55, 0.013), inside("maw", 0.45, -0.55, 0.0012, 1), inside("teeth", 0.42, 0.22, 0.002, 0.8)]
    closed, open_ = made(0.043, 0.007, 0.011), made(0.047, 0.062, 0.006)
    return [finish(a, tone, shout=b) for a, b, tone in zip(closed, open_, (LIPS, LIPS, MAW, WHITE))]


def koyo(face, x, y, turn):
    """A pain patch, stuck on crooked."""
    def place(u, v):
        a, b = (u - 0.5) * 0.060, (v - 0.5) * 0.040
        edge = min(u, 1 - u, v, 1 - v) > 0
        return face(x + a * math.cos(turn) - b * math.sin(turn), y + a * math.sin(turn) + b * math.cos(turn), 0.0045 if edge else 0.0005)
    return finish(sheet("koyo", MATERIALS["dull"], 10, 8, place), KOYO)


def curler(center, axis, radius=0.035, half=0.05):
    """A pink tube with hair wound around its middle."""
    turn = Vector((0, 1, 0)).rotation_difference(Vector(axis))
    def place(x, along, z):
        p = turn @ Vector((x, along, z))
        return tuple(np.array(center) + p)
    r = radius
    pink = lathe("curler", MATERIALS["shiny"], [
        (r * 0.74, -half * 0.3), (r * 0.74, -half), (r * 1.08, -half), (r * 1.08, -half * 0.84), (r * 0.9, -half * 0.8),
        (r * 0.9, half * 0.8), (r * 1.08, half * 0.84), (r * 1.08, half), (r * 0.74, half), (r * 0.74, half * 0.3)], place, 12)
    wound = lathe("wound", MATERIALS["dull"], [
        (0, -half * 0.3), (r * 0.8, -half * 0.3), (r * 0.9, -half * 0.58), (r * 1.14, -half * 0.5), (r * 1.22, -half * 0.2), (r * 1.17, 0),
        (r * 1.22, half * 0.2), (r * 1.14, half * 0.5), (r * 0.9, half * 0.58), (r * 0.8, half * 0.3), (0, half * 0.3)], place, 12)
    return [finish(pink, PINK), finish(wound, HAIR)]


def head():
    """The head, and everything on it that moves. Apart, so only the face carries the extra shapes."""
    made = skull()
    face = Face(made)
    parts, moving = [made], mouth(face)
    for side in (-1, 1):
        moving += [brow(face, side), *eye(face, side)]
        parts.append(finish(ball("earring", "shiny", (side * 0.163, 1.418, -0.005), (0.009, 0.009, 0.009), 10, 8), GOLD))
    # The left one sits closer to the middle, or her curlers would hide it.
    parts += [koyo(face, -0.082, 1.572, 0.62), koyo(face, 0.070, 1.578, -0.5)]
    for x, y in ((-0.083, 1.447), (0.062, 1.402)):
        parts.append(finish(ball("mole", "dull", face(x, y), (0.0042, 0.0042, 0.003), 8, 6), BLACK))
    parts.append(finish(ball("hair", "dull", (0, 1.535, -0.045), (0.172, 0.158, 0.165), 26, 14), HAIR))
    parts.append(finish(ball("nape", "dull", (0, 1.44, -0.085), (0.125, 0.11, 0.09), 16, 8), HAIR))
    # Curlers follow the hairline. The outer ones show their open end.
    for degrees, toward in ((-82, 0.95), (-44, 0.75), (0, 0.0), (44, -0.75), (82, -0.95)):
        a = math.radians(degrees)
        place = (0.168 * math.sin(a), 1.545 + 0.158 * math.cos(a), 0.045 - 0.03 * abs(math.sin(a)))
        side = np.array([math.cos(a), -math.sin(a), 0]) * (1 - 0.55 * abs(toward)) + np.array([0, 0, 1]) * abs(toward) * 0.9
        parts += curler(place, side / np.linalg.norm(side), 0.037 if degrees else 0.041, 0.048 if degrees else 0.062)
    for degrees in (-50, 50):
        a = math.radians(degrees)
        parts += curler((0.15 * math.sin(a), 1.55 + 0.145 * math.cos(a), -0.085), (math.cos(a), -math.sin(a), 0), 0.036, 0.05)
    return join("head", parts), join("face", moving)


# --- Body -----------------------------------------------------------------------------------

def smooth_line(points, heights):
    """Values at these heights along a soft line through (height, ...) points."""
    points = np.array(points)
    t = np.interp(heights, points[:, 0], np.arange(len(points)))
    i = np.clip(t.astype(int), 0, len(points) - 2)
    f = (t - i)[:, None]
    f = f * f * (3 - 2 * f) * 0.5 + f * 0.5
    return points[i] * (1 - f) + points[i + 1] * f


def dress():
    # Height, half width, half depth, how far it sits forward.
    shape = [(0.27, 0.285, 0.20, 0.0), (0.55, 0.272, 0.20, 0.005), (0.82, 0.268, 0.208, 0.015), (0.98, 0.240, 0.198, 0.022),
             (1.12, 0.232, 0.195, 0.03), (1.21, 0.205, 0.158, 0.016), (1.27, 0.155, 0.118, 0.0), (1.315, 0.104, 0.098, -0.006)]
    rows, columns = 34, 44
    levels = smooth_line(shape, np.linspace(0.27, 1.315, rows + 1))

    def place(u, v):
        # The seam is at her back.
        a = 2 * math.pi * u + math.pi
        y, wide, deep, ahead = levels[round(v * rows)]
        loose = np.clip((1.05 - y) / 0.75, 0, 1) ** 1.3
        fold = 1 + loose * (0.055 * math.sin(9 * a + 1.3 * math.sin(3 * y + 1)) + 0.03 * math.sin(5 * a + 2))
        return wide * fold * math.sin(a), y, ahead + deep * fold * math.cos(a)
    made = sheet("dress", MATERIALS["dress"], columns, rows, place)
    uv = made.data.uv_layers["UVMap"].data
    # Three repeats around her, and the same size upwards.
    for corner in uv:
        corner.uv = (corner.uv[0] * 3, corner.uv[1] * 2)
    return finish(made)


def sleeve(points, radii):
    """A short, wide sleeve along a line of points. It starts inside the dress."""
    points = [Vector(p) for p in points]
    along = (points[-1] - points[1]).normalized()
    side = along.cross(Vector((0, 0, 1))).normalized()
    front = side.cross(along)
    def place(u, v):
        a, i = -2 * math.pi * u, v * (len(points) - 1)
        k = min(int(i), len(points) - 2)
        center = points[k].lerp(points[k + 1], i - k)
        r = radii[k] + (radii[k + 1] - radii[k]) * (i - k)
        r *= 1 + 0.05 * v * math.sin(5 * a)
        return tuple(center + side * (math.cos(a) * r) + front * (math.sin(a) * r))
    made = sheet("sleeve", MATERIALS["dress"], 20, 8, place)
    for corner in made.data.uv_layers["UVMap"].data:
        corner.uv = (corner.uv[0], corner.uv[1] * 0.45)
    return finish(made)


def sandal(place, turn, size=1.0):
    """Sandal jepit, 27 cm, sole along +Y and straps on +Z before it is turned and placed."""
    def spot(x, y, z):
        return tuple(np.array(place) + turn @ (Vector((x * 1.12, y, z)) * size))
    def outline(t, grow):
        y = math.cos(t) * 0.135
        half = 0.05 + 0.010 * math.cos(t) - 0.008 * math.exp(-((y + 0.02) / 0.045) ** 2)
        return math.sin(t) * half * grow, y * grow
    parts = []
    for z0, z1, tone, grow in ((-0.018, -0.006, RUBBER, 1.05), (-0.006, 0.003, SOLE, 1.0)):
        # Rings on the sole itself, because shade is stored per point.
        rings = [(z0, grow), (z1, grow), (z1, grow * 0.9), (z1, grow * 0.5)]
        verts = [game(*spot(*outline(2 * math.pi * i / 30, g), z)) for z, g in rings for i in range(30)]
        faces = [(r + i, r + (i + 1) % 30, r + 30 + (i + 1) % 30, r + 30 + i) for r in (0, 30, 60) for i in range(30)]
        faces += [tuple(range(29, -1, -1)), tuple(range(90, 120))]
        sole = mesh_object("sole", verts, faces, [MATERIALS["dull"]])
        face_outward(sole)
        parts.append(finish(sole, tone))
    for edge in (-1, 1):
        line = [(0.0, 0.075, 0.0), (edge * 0.006, 0.068, 0.018), (edge * 0.026, 0.03, 0.032), (edge * 0.042, -0.015, 0.024), (edge * 0.047, -0.04, 0.0)]
        parts.append(finish(tube("strap", MATERIALS["shiny"], [spot(*p) for p in line], 0.0075, 8), RUBBER))
    return parts


def fist(wrist):
    """Holds the sandal by its heel: palm behind the sole, four fingers around the front, thumb from the other side."""
    balls = limb(wrist, (-0.296, 1.232, 0.168), 0.037, 0.040)
    for y in (1.203, 1.228, 1.253, 1.278):
        balls += limb((-0.350, y, 0.178), (-0.346, y, 0.222), 0.0145, 0.0145) + limb((-0.346, y, 0.222), (-0.300, y - 0.002, 0.236), 0.0145, 0.0125)
    return balls + limb((-0.248, 1.222, 0.180), (-0.240, 1.255, 0.218), 0.019, 0.016) + limb((-0.240, 1.255, 0.218), (-0.262, 1.292, 0.236), 0.016, 0.0135)


def body():
    parts = [dress()]
    for side in (-1, 1):
        foot = side * 0.1
        leg = blob("leg", [*limb((foot, 0.4, 0), (foot, 0.07, -0.01), 0.062, 0.042), ((foot, 0.04, 0.045), (0.045, 0.032, 0.095))], 0.012, 260)
        parts.append(finish(leg, SKIN))
    # One foot is bare: that sandal is in her hand.
    parts += sandal((0.1, 0.012, 0.035), Matrix(((1, 0, 0), (0, 0, 1), (0, 1, 0))).transposed())
    # Her left hand on her hip.
    shoulder, elbow, hip = (0.21, 1.17, 0.0), (0.325, 1.03, -0.03), (0.235, 0.93, 0.09)
    parts.append(sleeve([(0.10, 1.262, 0.0), (0.155, 1.235, 0.0), (0.20, 1.195, -0.003), (0.26, 1.12, -0.012), (0.315, 1.045, -0.025)], [0.03, 0.062, 0.084, 0.092, 0.099]))
    arm_ = blob("arm-left", [*limb(shoulder, elbow, 0.05, 0.058), *limb(elbow, hip, 0.056, 0.038), ((0.225, 0.905, 0.125), (0.036, 0.028, 0.05))], 0.010, 420)
    parts.append(finish(arm_, SKIN))
    return join("body", parts)


def arm():
    """Her right arm, bent, with the sandal up."""
    elbow, wrist = (-0.285, 1.045, 0.06), (-0.288, 1.18, 0.155)
    skin = blob("arm-right", [*limb(SHOULDER, elbow, 0.05, 0.058), *limb(elbow, wrist, 0.056, 0.037),
                              *fist(wrist)], 0.006, 1500)
    parts = [finish(skin, SKIN)]
    parts.append(sleeve([(-0.10, 1.262, 0.0), (-0.155, 1.235, 0.0), (-0.20, 1.195, 0.006), (-0.245, 1.125, 0.026), (-0.283, 1.06, 0.05)], [0.03, 0.062, 0.084, 0.092, 0.099]))
    lean = Matrix.Rotation(0.16, 3, "Z") @ Matrix.Rotation(-0.12, 3, "X") @ Matrix.Rotation(0.25, 3, "Y")
    parts += sandal((-0.298, 1.352, 0.203), lean, 1.22)
    return join("arm", parts)


# --- Put together ---------------------------------------------------------------------------

def bake_shade(objects, face):
    """
    Soft shadows where parts meet, multiplied into the colors of the vertices. The game lights her
    from all around, which alone would make her look flat.
    """
    world = bpy.data.worlds.new("white")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    scene.render.bake.target = "VERTEX_COLORS"
    for obj in objects:
        light = obj.data.color_attributes.new("light", "FLOAT_COLOR", "POINT")
        obj.data.color_attributes.active_color = light
        select_only(obj)
        # Brows and lids move, so they must not leave a shadow on the skin.
        face.hide_render = obj is not face
        bpy.ops.object.bake(type="AO")
    face.hide_render = False
    for obj in objects:
        count = len(obj.data.vertices) * 4
        light, tone = np.empty(count, np.float32), np.empty(count, np.float32)
        obj.data.attributes["light"].data.foreach_get("color", light)
        obj.data.attributes["tone"].data.foreach_get("color", tone)
        shade = light.reshape(-1, 4)[:, :1]
        mixed = tone.reshape(-1, 4)
        # Nothing turns black. Least of all the face: its lids come out of their shadow when they close.
        darkest = 0.65 if obj is face else 0.3
        mixed[:, :3] *= darkest + (1 - darkest) * np.clip(shade, 0, 1)
        color = obj.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        color.data.foreach_set("color", mixed.ravel())
        for name in ("light", "tone"):
            obj.data.attributes.remove(obj.data.attributes[name])
        obj.data.color_attributes.active_color = obj.data.color_attributes["Color"]


def use_vertex_colors():
    """Multiplies the colors of the vertices into every material."""
    for mat in MATERIALS.values():
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        color, mix = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeMix")
        color.layer_name = "Color"
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        source = bsdf.inputs["Base Color"].links
        if source:
            links.new(source[0].from_socket, mix.inputs[6])
        else:
            mix.inputs[6].default_value = (1, 1, 1, 1)
        links.new(color.outputs[0], mix.inputs[7])
        links.new(mix.outputs[2], bsdf.inputs["Base Color"])


def add_shapes(obj):
    count = len(obj.data.vertices)
    moves = {}
    for name in SHAPES:
        values = np.empty(count * 3, np.float32)
        obj.data.attributes[name].data.foreach_get("vector", values)
        moves[name] = values
        obj.data.attributes.remove(obj.data.attributes[name])
    if not any(np.abs(v).max() > 1e-6 for v in moves.values()):
        return
    rest = np.empty(count * 3, np.float32)
    obj.data.vertices.foreach_get("co", rest)
    obj.shape_key_add(name="Basis")
    for name, move in moves.items():
        obj.shape_key_add(name=name).data.foreach_set("co", rest + move)


def turn_around(obj, point):
    """Makes this point the origin of a part."""
    obj.data.transform(Matrix.Translation(game(*point)).inverted() @ obj.matrix_world)
    obj.matrix_world = Matrix.Translation(game(*point))


def preview(made):
    """Pictures of her faces in the temp folder."""
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.68, 0.56, 1)
    camera = bpy.data.objects.new("preview", bpy.data.cameras.new("preview"))
    lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "AREA"))
    lamp.data.energy, lamp.data.size = 30, 1.0
    lamp.location = game(1.5, 2.0, 2.0)
    lamp.rotation_euler = (Vector(game(0, 1.2, 0)) - lamp.location).to_track_quat("-Z", "Y").to_euler()
    for obj in (camera, lamp):
        scene.collection.objects.link(obj)
    scene.camera = camera
    scene.cycles.samples, scene.cycles.use_denoising = 32, True
    scene.render.resolution_x, scene.render.resolution_y = 560, 760
    scene.view_settings.view_transform = "AgX"
    keys = made[2].data.shape_keys.key_blocks
    views = {
        "whole": ((0.45, 1.15, 4.2), (0, 0.92, 0), 28, {}),
        "face": ((0.18, 1.45, 1.6), (0, 1.47, 0), 24, {}),
        "shout": ((0.18, 1.45, 1.6), (0, 1.47, 0), 24, {"shout": 1}),
        "hurt": ((0.18, 1.45, 1.6), (0, 1.47, 0), 24, {"shout": 0.5, "shut": 1, "worry": 1}),
    }
    for name, (place, aim, angle, shapes) in views.items():
        for key in SHAPES:
            keys[key].value = shapes.get(key, 0)
        camera.data.angle = math.radians(angle)
        camera.location = game(*place)
        camera.rotation_euler = (Vector(game(*aim)) - camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(tempfile.gettempdir(), f"buang-ibu-kos-{name}.png")
        bpy.ops.render.render(write_still=True)
    for key in SHAPES:
        keys[key].value = 0


made = [body(), *head(), arm()]
for obj in made:
    crease(obj, 50)
bake_shade(made, made[2])
for obj, point in zip(made[1:], (NECK, NECK, SHOULDER)):
    turn_around(obj, point)
# After moving the origins, which shapes do not follow.
for obj in made:
    add_shapes(obj)
# Only her clothes have a picture.
for obj in made[1:3]:
    obj.data.uv_layers.remove(obj.data.uv_layers["UVMap"])
use_vertex_colors()
export(made, "ibu-kos.glb", export_vertex_color="MATERIAL", export_all_vertex_colors=False, export_image_format="WEBP", export_image_quality=82,
       export_apply=False, export_morph_normal=False)
print("triangles:", sum(len(p.vertices) - 2 for o in made for p in o.data.polygons))
if os.environ.get("ART_PREVIEW"):
    preview(made)
