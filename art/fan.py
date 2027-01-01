"""
The standing fan. Writes fan.glb with three meshes, because two of them move in the game:
"stand", "head" (turns left and right) and "blades" (spin). The head looks along +X.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import SETTINGS, export, game, material
from mathutils import Matrix
from shapes import Boxes, crease, join, lathe, sheet, tube

FAN = SETTINGS["fan"]
TALL, REACH = FAN["y"], FAN["head"]
WIRES = 44


def upright(x, y, z):
    return x, y, z


def sideways(x, along, z):
    """Turns a lathe shape so its axis runs along the fan's view."""
    return along, x, z


def stand(mats):
    body, metal, dark = mats
    buttons = Boxes()
    for i in range(4):
        z = -0.036 + i * 0.024
        buttons.add(0.085, 0.112, 0.04, 0.052, z - 0.008, z + 0.008)
    return join("stand", [
        lathe("base", body, [(0, 0), (0.185, 0), (0.19, 0.008), (0.185, 0.02), (0.15, 0.034), (0.06, 0.046), (0.034, 0.06), (0.026, 0.1), (0.0, 0.1)], upright, 40),
        lathe("tube", body, [(0.019, 0.09), (0.019, TALL * 0.55), (0, TALL * 0.55)], upright, 16),
        lathe("collar", dark, [(0.019, TALL * 0.55 - 0.05), (0.027, TALL * 0.55 - 0.045), (0.027, TALL * 0.55), (0.012, TALL * 0.55 + 0.012)], upright, 16),
        lathe("pole", metal, [(0.0115, TALL * 0.5), (0.0115, TALL - 0.06)], upright, 14),
        buttons.build("buttons", [dark]),
    ])


def cage_wire(angle, front):
    """One wire from the middle of the cage to its rim."""
    points = []
    for share in np.linspace(0, 1, 6):
        r = 0.034 + (REACH - 0.034) * share
        bulge = (1 - share**2.6) * (0.05 if front else -0.045)
        points.append((bulge, r * math.cos(angle), r * math.sin(angle)))
    return points


def head(mats):
    body, metal, dark = mats
    ring = [(0, math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, 49)]
    parts = [
        tube("rim", metal, [(0, y * REACH, z * REACH) for _, y, z in ring], 0.0055, 8),
        tube("middle-ring", metal, [(0.026, y * REACH * 0.72, z * REACH * 0.72) for _, y, z in ring], 0.0017, 4),
        lathe("badge", body, [(0, 0.058), (0.026, 0.057), (0.036, 0.05), (0.036, 0.044), (0, 0.044)], sideways, 24),
        lathe("motor", body, [(0, -0.16), (0.03, -0.158), (0.05, -0.142), (0.058, -0.11), (0.058, -0.06), (0.044, -0.04), (0, -0.04)], sideways, 28),
        lathe("neck", dark, [(0.02, -0.075), (0.024, -0.04), (0.024, 0.0)], lambda x, y, z: (x - 0.03, y, z), 14),
        # The knob that starts the turning.
        lathe("knob", dark, [(0.0, 0.082), (0.009, 0.08), (0.009, 0.05)], lambda x, y, z: (x - 0.1, y, z), 12),
        # Bends from the pole to behind the cage.
        tube("arm", body, [(0, -0.075, 0), (-0.02, -0.05, 0), (-0.04, -0.03, 0)], 0.017, 10),
    ]
    for i in range(WIRES):
        angle = 2 * math.pi * i / WIRES
        parts.append(tube("wire", metal, cage_wire(angle, True), 0.0012, 4))
        parts.append(tube("wire", metal, cage_wire(angle + math.pi / WIRES, False), 0.0012, 4))
    return join("head", parts)


def blades(plastic, dark):
    def blade(turn):
        def place(u, v):
            r = 0.024 + (REACH - 0.044) * v
            # Wide and rounded at the tip, twisted like a propeller.
            wide = 0.95 * math.sin(math.pi * min(1, 0.22 + 0.62 * v)) * (1 - max(0, v - 0.86) ** 2 * 22)
            angle = turn + (u - 0.5) * wide
            x = 0.004 + (u - 0.5) * (0.052 - 0.024 * v)
            return x, r * math.cos(angle), r * math.sin(angle)
        return sheet("blade", plastic, 8, 10, place)

    hub = lathe("hub", dark, [(0, 0.03), (0.02, 0.028), (0.026, 0.018), (0.026, -0.03), (0, -0.03)], sideways, 20)
    return join("blades", [hub, *(blade(2 * math.pi * i / 3) for i in range(3))])


def build():
    """The parts at their place around the foot of the fan: stand, head, blades."""
    body = material("fan-body", (0.30, 0.37, 0.34), 0.42)
    metal = material("fan-metal", (0.40, 0.42, 0.40), 0.4)
    dark = material("fan-dark", (0.06, 0.065, 0.065), 0.5)
    plastic = material("fan-blades", (0.36, 0.60, 0.58), 0.3)
    parts = [stand((body, metal, dark)), head((body, metal, dark)), blades(plastic, dark)]
    for part in parts:
        crease(part)
        part.location = (0, 0, 0)
    for part in parts[1:]:
        part.location = game(0, TALL, 0)
    return parts


def place_in_room():
    """Puts the fan in the room, looking at the middle of its sweep, so it casts a shadow in the baked light."""
    foot = Matrix.Translation(game(FAN["x"], 0, FAN["z"]))
    for part in build():
        part.matrix_world = foot @ part.matrix_basis


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    made = build()
    export(made, "fan.glb")
    print("triangles:", sum(len(p.vertices) - 2 for o in made for p in o.data.polygons))
