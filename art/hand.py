"""
The player's right forearm and hand, with a grip for every item.
Writes hand.glb: one skinned mesh and one-frame animations that serve as poses:
"open", "page" for holding a sheet of paper by its edge, and "<item>-loose" and "<item>-tight"
for an item before and after squeezing.

Hand space, in metres: wrist at the origin, fingers along +Y, back of the hand +Z, thumb at -X.
"""
import math
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from common import HERE, SETTINGS, export, material, select_only
from mathutils import Matrix, Vector

# Half the thickness of a finger, and how deep its pad sinks into what it holds.
FINGER, PRESS = 0.0078, 0.0015
PALM = -0.022
FINGERS = ("finger2", "finger3", "finger4", "finger5")
LIMITS = [math.radians(a) for a in (88, 105, 70)]

bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(os.path.join(HERE, "source", "arm.blend")) as (_, wanted):
    wanted.objects = ["hand", "hand-rig"]
for obj in wanted.objects:
    bpy.context.collection.objects.link(obj)
hand, rig = bpy.data.objects["hand"], bpy.data.objects["hand-rig"]
bones = rig.data.bones
# Settings that MPFB leaves behind would end up in the game file.
for obj in (hand, rig):
    for key in list(obj.keys()):
        del obj[key]


class Item:
    """A ball, or a cylinder lying across the palm, resting against it."""

    def __init__(self, radius, half=None):
        self.radius, self.half = radius, half
        self.center = Vector((0.004, 0.066 + radius * 0.35, PALM - radius * 0.94))

    def distance(self, p):
        d = p - self.center
        if self.half is not None:
            d.x = max(0.0, abs(d.x) - self.half)
        return d.length - self.radius


def about(point, rotation):
    return Matrix.Translation(point) @ rotation.to_4x4() @ Matrix.Translation(-point)


class Chain:
    """The three joints of a finger. Rotations are around axes in hand space, in the rest pose."""

    def __init__(self, name):
        self.names = [f"{name}-{i}" for i in (1, 2, 3)]
        self.heads = [bones[n].head_local.copy() for n in self.names]
        self.ends = [*self.heads[1:], bones[self.names[2]].tail_local.copy()]

    def place(self, joint, share, rotations):
        """Where a point on a bone ends up; share runs from 0 at its joint to 1 at its end."""
        p = self.heads[joint].lerp(self.ends[joint], share)
        for i in range(joint, -1, -1):
            p = about(self.heads[i], rotations[i]) @ p
        return p


def curl(finger, item, together):
    """Closes a finger joint by joint until it touches the item or the palm."""
    chain = Chain(finger)
    direction = (chain.ends[2] - chain.heads[0]).normalized()
    axis = Vector((direction.y, -direction.x, 0)).normalized()
    # Spread fingers move side by side when they close.
    spread = Matrix.Rotation(math.atan2(direction.x, direction.y) * together, 3, "Z")
    rotations = [spread, Matrix.Identity(3), Matrix.Identity(3)]
    for joint, limit in enumerate(LIMITS):
        angle = 0.0
        while angle < limit:
            step = Matrix.Rotation(-(angle + 0.01), 3, spread @ axis if joint == 0 else axis)
            trial = list(rotations)
            trial[joint] = step @ spread if joint == 0 else step
            points = [chain.place(joint, share, trial) for share in (0.35, 0.65, 0.95)]
            if any(item.distance(p) < FINGER - PRESS or p.z > PALM - FINGER and p.y < 0.09 for p in points):
                break
            rotations = trial
            angle += 0.01
    return dict(zip(chain.names, rotations))


def oppose(item, rng, toward=Vector((-0.62, 0.38, -0.68))):
    """Lays the thumb on this side of the item, found by trying small changes."""
    chain = Chain("finger1")
    target = item.center + toward.normalized() * (item.radius + FINGER - PRESS)
    if item.half is not None:
        target = item.center + Vector((-min(0.03, item.half), 0.25 * item.radius, -item.radius - FINGER + PRESS))
    hinges = []
    for joint in (1, 2):
        along = (chain.ends[joint] - chain.heads[joint]).normalized()
        hinges.append(along.cross(Vector((0.55, 0.1, -0.83))).normalized())

    def build(v):
        base = Vector(v[:3])
        first = Matrix.Rotation(base.length, 3, base.normalized()) if base.length > 1e-6 else Matrix.Identity(3)
        return [first, Matrix.Rotation(v[3], 3, hinges[0]), Matrix.Rotation(v[4], 3, hinges[1])]

    def cost(v):
        rotations = build(v)
        miss = (chain.place(2, 0.75, rotations) - target).length
        inside = sum(
            max(0.0, FINGER - PRESS - item.distance(chain.place(joint, share, rotations)))
            for joint in (0, 1, 2) for share in (0.5, 1.0)
        )
        bent = sum(max(0.0, -a) + max(0.0, a - 1.0) for a in v[3:])
        return miss * 100 + inside * 300 + bent * 3 + 0.25 * float(np.dot(v, v))

    best = np.zeros(5)
    score, size = cost(best), 0.4
    for i in range(6000):
        trial = best + rng.normal(scale=size, size=5)
        value = cost(trial)
        if value < score:
            best, score = trial, value
        if i % 1000 == 999:
            size *= 0.45
    return dict(zip(chain.names, build(best)))


def grip(item, together):
    pose = oppose(item, np.random.default_rng(3))
    for finger in FINGERS:
        pose |= curl(finger, item, together)
    return pose


def released():
    """Fingers flung open."""
    pose = {}
    for finger, angles in zip(FINGERS, ((4, 10, 6), (8, 13, 8), (12, 16, 10), (14, 18, 12))):
        chain = Chain(finger)
        for name, angle in zip(chain.names, angles):
            pose[name] = Matrix.Rotation(-math.radians(angle), 3, "X")
    return pose


def pinch():
    """Holds a sheet of paper: fingers flat behind it, thumb in front. Returns the pose and where the paper is."""
    pose = {}
    for finger, angles in zip(FINGERS, ((58, 24, 8), (60, 28, 10), (64, 32, 12), (68, 36, 14))):
        chain = Chain(finger)
        for name, angle in zip(chain.names, angles):
            pose[name] = Matrix.Rotation(-math.radians(angle), 3, "X")
    chain = Chain("finger2")
    pad = chain.place(2, 0.6, [pose[name] for name in chain.names])
    # The paper lies on the side of the finger that faces the wrist.
    paper = Item(0.001)
    paper.center = pad + Vector((0, -FINGER, 0))
    toward = Vector((0, -1, 0))
    return pose | oppose(paper, np.random.default_rng(5), toward), paper


def save_pose(name, pose):
    """Stores rotations given in hand space as an animation of one frame."""
    action = bpy.data.actions.new(name)
    rig.animation_data_create().action = action
    for bone in rig.pose.bones:
        rest = bone.bone.matrix_local.to_3x3()
        turn = pose.get(bone.name, Matrix.Identity(3))
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = (rest.inverted() @ turn @ rest).to_quaternion()
        bone.keyframe_insert("rotation_quaternion", frame=0)
    action.use_fake_user = True
    return action


# The arm is cut at the elbow. Stretch that end, so it stays below the screen when the arm swings.
sides = Counter(edge for face in hand.data.polygons for edge in face.edge_keys)
for i in {i for edge, faces in sides.items() if faces == 1 for i in edge}:
    vertex = hand.data.vertices[i]
    if vertex.co.y < -0.2:
        vertex.co.y -= 0.14

# The rough body mesh gets round fingers. Done before the poses, while it is at rest.
select_only(hand)
smooth = hand.modifiers.new("smooth", "SUBSURF")
smooth.levels = 1
bpy.ops.object.modifier_move_to_index(modifier=smooth.name, index=0)
bpy.ops.object.modifier_apply(modifier=smooth.name)
hand.data.polygons.foreach_set("use_smooth", [True] * len(hand.data.polygons))
hand.data.materials.clear()
hand.data.materials.append(
    material("hand", (1, 1, 1), 0.55, bpy.data.images["hand-normal"], 1.0, bpy.data.images["hand-color"]))

poses = {"open": save_pose("open", released())}
centers = {}


def set_center(name, item):
    """Where the game has to put the item, relative to the wrist and in its own axes."""
    centers[name] = item
    x, y, z = item.center
    hand[name] = [x, z, -y]


page_pose, page = pinch()
poses["page"] = save_pose("page", page_pose)
set_center("page", page)
for kind, spec in SETTINGS["items"].items():
    for tight, state in enumerate(("loose", "tight")):
        half = spec["halfHeight"][tight] if "halfHeight" in spec else None
        item = Item(spec["radius"][tight], half)
        name = f"{kind}-{state}"
        poses[name] = save_pose(name, grip(item, 0.25 + 0.6 * tight))
        set_center(name, item)

if os.environ.get("ART_PREVIEW"):
    import preview_hand

    preview_hand.run(rig, hand, poses, centers)

rig.animation_data.action = None
for bone in rig.pose.bones:
    bone.rotation_quaternion = (1, 0, 0, 0)
export([hand, rig], "hand.glb", export_animations=True, export_animation_mode="ACTIONS", export_extras=True,
       export_image_format="WEBP", export_image_quality=85, export_optimize_animation_size=False)
print(f"{sum(len(p.vertices) - 2 for p in hand.data.polygons)} triangles, poses: {', '.join(poses)}")
