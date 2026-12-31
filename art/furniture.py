"""
The big things in the room: mattress, cloth wardrobe, desk and door. Used by room.py.
Sizes come from FURNITURE and DOOR in src/game/config.ts, which are also what trash bounces off,
so models stay inside those boxes.
"""
import math

import numpy as np
from common import SETTINGS, array_image, material, noise, normals_from_height
from shapes import Boxes, cloth_box, drop_faces, join, metric_uv, tube

BACK = SETTINGS["room"]["back"]
FURNITURE = {name: item["parts"] for name, item in SETTINGS["furniture"].items()}
DOOR = SETTINGS["door"]
TEXTURE = 512

# Its own random numbers, so changing furniture never changes the walls.
rng = np.random.default_rng(21)


# --- Textures -------------------------------------------------------------------------------

def batik_image():
    """Kawung, a classic batik pattern: four petals around every crossing. One repeat is 4 by 4."""
    axis = (np.arange(TEXTURE) + 0.5) / TEXTURE * 4
    x, y = np.meshgrid(axis, axis)
    fx, fy = x % 1 - 0.5, y % 1 - 0.5
    # Mirroring one quarter gives all four petals.
    along = (np.abs(fx) + np.abs(fy)) / math.sqrt(2) - 0.36
    across = (np.abs(fx) - np.abs(fy)) / math.sqrt(2)
    petal = np.sqrt((along / 0.285) ** 2 + (across / 0.15) ** 2)
    soft = 0.05
    inside = np.clip((1 - petal) / soft, 0, 1)
    ring = np.clip((0.70 - petal) / soft, 0, 1)
    heart = np.clip((0.56 - petal) / soft, 0, 1)
    # A split along each petal, like a seed.
    seed = np.clip((0.014 - np.abs(across)) / 0.01, 0, 1) * np.clip((0.12 - np.abs(along)) / 0.02, 0, 1)
    star = np.clip((0.075 - np.maximum(np.abs(fx), np.abs(fy))) / 0.012, 0, 1)
    ground, cream, brown = (np.array(c) for c in ((0.115, 0.12, 0.17), (0.80, 0.68, 0.47), (0.42, 0.21, 0.10)))
    color = np.broadcast_to(ground, (TEXTURE, TEXTURE, 3)).copy()
    for mask, tone in ((inside, cream), (ring, brown), (heart, cream), (seed, brown), (star, brown)):
        color += (tone - color) * mask[..., None]
    # Hand-dyed cloth is uneven, with fine cracks from the wax.
    color *= 0.86 + 0.28 * noise(TEXTURE, TEXTURE, (5, 5), rng, 4, wrap=True)[..., None]
    cracks = np.abs(noise(TEXTURE, TEXTURE, (9, 9), rng, 3, wrap=True) - 0.5) < 0.004
    color[cracks] = color[cracks] * 0.7
    return array_image("batik", np.clip(color, 0, 1))


def cloth_normal(name, wrinkles, strength):
    """Soft creases plus the weave."""
    creases = noise(TEXTURE, TEXTURE, wrinkles, rng, 2, wrap=True)
    threads = np.sin(np.arange(TEXTURE) * math.pi / 2)
    weave = threads[:, None] * threads[None, :]
    return array_image(name, normals_from_height(creases * strength + weave * 0.05), color=False)


def hanging_cloth(name, color):
    """
    Color and normal of cloth with long upright folds. The folds are in the color as well,
    because baked light does not react to normal maps.
    """
    folds = noise(TEXTURE, TEXTURE, (1, 13), rng, 2, wrap=True) + 0.5 * noise(TEXTURE, TEXTURE, (4, 26), rng, 2, wrap=True)
    slope = np.roll(folds, -3, 1) - np.roll(folds, 3, 1)
    shade = 1 + np.clip(slope * 1.5, -0.15, 0.15) + (folds - folds.mean()) * 0.22
    grain = 1 + (rng.random((TEXTURE, TEXTURE)) - 0.5) * 0.1
    picture = np.array(color) * (shade * grain)[..., None]
    normal = array_image(f"{name}-normal", normals_from_height(folds * 3), color=False)
    return array_image(name, np.clip(picture, 0, 1)), normal


def wood_image(name, light, dark, lines):
    """Grain along V."""
    broad = noise(TEXTURE, TEXTURE, (1, 9), rng, 3, wrap=True)
    fine = noise(TEXTURE, TEXTURE, (3, lines), rng, 2, wrap=True)
    pores = noise(TEXTURE, TEXTURE, (14, 130), rng, 1, wrap=True) > 0.8
    blend = np.clip(0.6 * broad + 0.5 * fine - 0.05, 0, 1)[..., None]
    color = np.array(light) * (1 - blend) + np.array(dark) * blend
    color[pores] *= 0.92
    return array_image(name, np.clip(color, 0, 1))


def make_materials():
    hanging, hanging_normal = hanging_cloth("wardrobe-cloth", (0.37, 0.41, 0.45))
    return {
        "batik": material("batik", (1, 1, 1), 0.9, cloth_normal("batik-normal", (5, 5), 7), 1, batik_image()),
        "wardrobe-cloth": material("wardrobe-cloth", (1, 1, 1), 0.85, hanging_normal, 1, hanging),
        "wardrobe-edge": material("wardrobe-edge", (0.035, 0.035, 0.04), 0.6),
        "door-wood": material("door-wood", (1, 1, 1), 0.42, None, 1,
                              wood_image("door-wood", (0.49, 0.345, 0.245), (0.375, 0.25, 0.17), 60)),
        "desk-wood": material("desk-wood", (1, 1, 1), 0.38, None, 1,
                              wood_image("desk-wood", (0.70, 0.51, 0.34), (0.57, 0.39, 0.25), 50)),
        "steel": material("steel", (0.42, 0.41, 0.39), 0.35),
    }


# --- Models ---------------------------------------------------------------------------------

def waves(count, longest, shortest):
    """Smooth irregular waves over two coordinates, from about -1 to 1."""
    parts = []
    for i in range(count):
        length = longest * (shortest / longest) ** (i / max(1, count - 1))
        angle, phase = rng.uniform(0, math.pi), rng.uniform(0, 2 * math.pi)
        parts.append((2 * math.pi / length * math.cos(angle), 2 * math.pi / length * math.sin(angle), phase))
    return lambda s, t: sum(np.sin(a * s + b * t + p) for a, b, p in parts) / count * 1.6


def mattress(mats):
    base, cushion = FURNITURE["mattress"]["base"], FURNITURE["mattress"]["pillow"]
    dents, folds = waves(6, 0.9, 0.18), waves(4, 0.3, 0.09)

    def slept_on(p, n):
        """Dips in the top and loose cloth on the sides, never outside the box."""
        up = np.clip(n[:, 1], 0, 1)
        side = 1 - up
        sink = 0.007 * (1 + dents(p[:, 0], p[:, 2])) * up
        loose = 0.007 * (1 + folds(p[:, 0] + p[:, 2], p[:, 1] * 0.5)) * side * np.clip((base["y"][1] - p[:, 1]) / 0.08, 0, 1)
        return -n * (sink + loose)[:, None]

    def puffed(p, n):
        """Flat at the seams and full in the middle."""
        middle = [(cushion[a][0] + cushion[a][1]) / 2 for a in "xz"]
        half = [(cushion[a][1] - cushion[a][0]) / 2 for a in "xz"]
        u, v = np.abs(p[:, 0] - middle[0]) / half[0], np.abs(p[:, 2] - middle[1]) / half[1]
        full = np.clip((1 - u**3) * (1 - v**2.4), 0, 1) ** 0.5
        bottom, height = cushion["y"][0], cushion["y"][1] - cushion["y"][0]
        move = np.zeros_like(p)
        level = (p[:, 1] - bottom) / height
        move[:, 1] = height * (0.12 + level * (0.12 + 0.76 * full)) - level * height - 0.004
        # Corners stay out, sides pull in.
        move[:, 0] = (middle[0] - p[:, 0]) * 0.07 * (1 - v**2)
        move[:, 2] = (middle[1] - p[:, 2]) * 0.10 * (1 - u**2)
        return move

    return [
        cloth_box("mattress", mats["batik"], base, 0.035, 0.07, slept_on, 0.42, open_sides=("-y", "+x")),
        cloth_box("pillow", mats["batik"], cushion, 0.028, 0.035, puffed, 0.30),
    ]


def wardrobe(mats):
    box = FURNITURE["wardrobe"]["body"]
    (x0, x1), (y0, y1), (z0, z1) = box["x"], box["y"], box["z"]
    foot = 0.07
    cover = {"x": (x0 + 0.004, x1 - 0.008), "y": (y0 + foot, y1), "z": (z0 + 0.004, z1 - 0.004)}
    drape, small = waves(5, 0.42, 0.14), waves(5, 0.2, 0.08)
    height = y1 - foot

    def hang(p, n):
        """Cloth pulled tight at the poles, slack between them, with long upright folds."""
        level = (p[:, 1] - y0 - foot) / height
        across_x = np.clip((p[:, 0] - x0) / (x1 - x0), 0, 1)
        across_z = np.clip((p[:, 2] - z0) / (z1 - z0), 0, 1)
        front, side, top = np.abs(n[:, 0]), np.abs(n[:, 2]), np.clip(n[:, 1], 0, 1)
        slack = front * np.sin(math.pi * across_z) + side * np.sin(math.pi * across_x)
        s = p[:, 2] * front + p[:, 0] * side
        folds = 0.5 + 0.5 * (0.6 * drape(s, p[:, 1] * 0.3) + 0.4 * small(s, p[:, 1] * 0.4))
        inward = slack * (0.012 + 0.03 * np.sin(math.pi * np.clip(level, 0, 1)) ** 0.7) * (0.35 + folds)
        inward += top * 0.045 * np.sin(math.pi * across_x) * np.sin(math.pi * across_z)
        return -n * np.clip(inward, 0, None)[:, None]

    cloth = cloth_box("wardrobe", mats["wardrobe-cloth"], cover, 0.02, 0.03, hang, 1.2, wrap=True, open_sides=("-x", "-y"))
    edge, steel = mats["wardrobe-edge"], mats["steel"]
    e = 0.005
    front, near, far, top = x1 - 0.012, z1 - 0.012, z0 + 0.012, y1 - 0.012
    parts = [cloth]
    # Piping along the seams, and the two zips of the front flap.
    for name, points in (
        ("rim", [(x0 + 0.01, top, near), (front, top, near), (front, top, far)]),
        ("seam-near", [(front, foot + 0.01, near), (front, top, near)]),
        ("seam-far", [(front, foot + 0.01, far), (front, top, far)]),
        ("hem", [(x0 + 0.01, foot + 0.012, near), (front, foot + 0.012, near), (front, foot + 0.012, far)]),
    ):
        parts.append(tube(name, edge, points, e))
    for share in (0.3, 0.7):
        z = z0 + (z1 - z0) * share
        parts.append(tube("zip", edge, [(x1 - 0.014, foot + 0.02, z), (x1 - 0.03, foot + height * 0.5, z), (x1 - 0.012, top - 0.01, z)], 0.0035))
    for x, z in ((x1 - 0.03, z1 - 0.03), (x1 - 0.03, z0 + 0.03), (x0 + 0.03, z1 - 0.03)):
        parts.append(tube("foot", steel, [(x, y0, z), (x, foot + 0.04, z)], 0.011))
    return parts


def desk(mats):
    boards, knob = Boxes(), Boxes()
    for name, part in FURNITURE["desk"].items():
        (x0, x1), (y0, y1), (z0, z1) = part["x"], part["y"], part["z"]
        if name == "drawer":
            # A frame with two fronts that stand a little apart.
            boards.add(x0, x1, y0, y1, z0, z1 - 0.018)
            middle = (x0 + x1) / 2
            for a, b in ((x0 + 0.004, middle - 0.002), (middle + 0.002, x1 - 0.004)):
                boards.add(a, b, y0 - 0.004, y1 - 0.006, z1 - 0.018, z1)
                center = (a + b) / 2
                knob.add(center - 0.045, center + 0.045, (y0 + y1) / 2 - 0.006, (y0 + y1) / 2 + 0.006, z1, z1 + 0.014)
        else:
            boards.add(x0, x1, y0, y1, z0, z1)
    wood = boards.build("desk", [mats["desk-wood"]])
    drop_faces(wood, lambda c, n: n[1] < -0.9 and c[1] < 0.01 or n[2] < -0.9)
    metric_uv(wood, 0.8, grain="x")
    handles = knob.build("handles", [mats["steel"]])
    return [wood, handles]


def door(mats):
    """Panelled door, nearly flush with the wall: trash bounces off the flat wall behind it."""
    (x0, x1), top = DOOR["x"], DOOR["height"]
    wood = Boxes()
    frame, out = 0.055, BACK + 0.016
    wood.add(x0 - frame, x0, 0, top + frame, BACK, out)
    wood.add(x1, x1 + frame, 0, top + frame, BACK, out)
    wood.add(x0, x1, top, top + frame, BACK, out)
    # The leaf: stiles and rails around sunken panels.
    face, sunk = BACK + 0.012, BACK + 0.003
    stile, a, b = 0.11, x0 + 0.004, x1 - 0.004
    middle = (a + b) / 2
    rails = [(0.008, 0.2), (0.86, 1.02), (top - 0.13, top - 0.004)]
    wood.add(a, b, 0.008, top - 0.004, BACK, sunk)
    wood.add(a, a + stile, 0.008, top - 0.004, sunk, face)
    wood.add(b - stile, b, 0.008, top - 0.004, sunk, face)
    for y0, y1 in rails:
        wood.add(a + stile, b - stile, y0, y1, sunk, face)
    for y0, y1 in ((rails[0][1], rails[1][0]), (rails[1][1], rails[2][0])):
        wood.add(middle - 0.045, middle + 0.045, y0, y1, sunk, face)
        for c, d in ((a + stile, middle - 0.045), (middle + 0.045, b - stile)):
            wood.add(c + 0.028, d - 0.028, y0 + 0.028, y1 - 0.028, sunk, face - 0.002)
    leaf = wood.build("door", [mats["door-wood"]])
    drop_faces(leaf, lambda c, n: n[2] < -0.9 or n[1] < -0.9 and c[1] < 0.01)
    metric_uv(leaf, 0.9, grain="y")
    plate = Boxes()
    x = b - stile / 2
    plate.add(x - 0.018, x + 0.018, 0.88, 1.08, face, face + 0.004)
    lock = plate.build("lock", [mats["steel"]])
    lever = tube("lever", mats["steel"], [(x, 1.02, face), (x, 1.02, face + 0.03), (x - 0.02, 1.02, face + 0.034), (x - 0.1, 1.018, face + 0.034)], 0.007)
    return [leaf, lock, lever]


def covered_share(surface, area):
    """How much of the floor or a side wall is hidden by furniture standing against it."""
    half_width = SETTINGS["room"]["halfWidth"]
    hidden = 0
    for parts in FURNITURE.values():
        for part in parts.values():
            wide, high, deep = (part[a][1] - part[a][0] for a in "xyz")
            if surface == "floor" and part["y"][0] == 0:
                hidden += wide * deep
            elif surface == "left" and part["x"][0] == -half_width or surface == "right" and part["x"][1] == half_width:
                hidden += high * deep
    return hidden / area


def build():
    """Returns all furniture as one object, and its materials by name."""
    mats = make_materials()
    parts = [*mattress(mats), *wardrobe(mats), *desk(mats), *door(mats)]
    for part in parts:
        if "UVMap" not in part.data.uv_layers:
            metric_uv(part)
    return join("furniture", parts), mats
