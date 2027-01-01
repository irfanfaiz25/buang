"""Pictures of every hand pose as the player sees it, in the temp folder. Used by hand.py with ART_PREVIEW=1."""
import math
import os
import tempfile

import bpy
from mathutils import Matrix, Vector


def run(rig, hand, poses, items):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 480, 700
    scene.world = bpy.data.worlds.new("preview")
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.48, 0.42, 1)
    camera = bpy.data.objects.new("preview", bpy.data.cameras.new("preview"))
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle = math.radians(38)
    lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "AREA"))
    lamp.data.energy, lamp.data.size = 8, 0.4
    lamp.location = (0.3, 0.5, 0.6)
    lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    scene.collection.objects.link(lamp)
    scene.camera = camera
    white = bpy.data.materials.new("white")
    for name, action in poses.items():
        rig.animation_data.action = action
        shown = items.get(name)
        ball = None
        if shown:
            if shown.half is None:
                bpy.ops.mesh.primitive_uv_sphere_add(radius=shown.radius, location=shown.center)
            else:
                bpy.ops.mesh.primitive_cylinder_add(
                    radius=shown.radius, depth=shown.half * 2, location=shown.center, rotation=(0, math.pi / 2, 0))
            ball = bpy.context.active_object
            ball.data.materials.append(white)
        # Two views: down the arm into the palm, and from the thumb side.
        for view, place in (("palm", Vector((0.05, -0.25, -0.5))), ("side", Vector((-0.5, 0.0, -0.15)))):
            camera.location = place
            aim = Vector((0, 0.06, -0.03))
            camera.rotation_euler = (aim - place).to_track_quat("-Z", "Y").to_euler()
            lamp.location = place + Vector((0.2, 0.2, 0.1))
            lamp.rotation_euler = (aim - lamp.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(tempfile.gettempdir(), f"buang-hand-{name}-{view}.png")
            bpy.ops.render.render(write_still=True)
        if ball:
            bpy.data.objects.remove(ball)
