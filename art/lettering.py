"""Text for textures."""
import os

import bpy
from common import read_pixels


def lettering(text, width, height, size, place, shear=0.18, weight=0.02):
    """White text on black, rendered with Blender's own font. Values from 0 to 1.
    The picture is 1 high, and place counts from its middle."""
    scene = bpy.data.scenes.new("lettering")
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.view_settings.view_transform = "Raw"
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(bpy.app.tempdir, "lettering.png")
    camera = bpy.data.objects.new("lettering", bpy.data.cameras.new("lettering"))
    camera.data.type, camera.data.ortho_scale = "ORTHO", max(1, width / height)
    camera.location = (0, 0, 2)
    curve = bpy.data.curves.new("lettering", "FONT")
    curve.body, curve.size, curve.shear, curve.offset = text, size, shear, weight * size
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    glow = bpy.data.materials.new("glow")
    glow.use_nodes = True
    nodes = glow.node_tree.nodes
    nodes.clear()
    glow.node_tree.links.new(
        nodes.new("ShaderNodeEmission").outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
    curve.materials.append(glow)
    words = bpy.data.objects.new("lettering", curve)
    words.location = (*place, 0)
    scene.collection.objects.link(camera)
    scene.collection.objects.link(words)
    scene.camera = camera
    bpy.ops.render.render(write_still=True, scene=scene.name)
    image = bpy.data.images.load(scene.render.filepath)
    image.colorspace_settings.name = "Non-Color"
    pixels = read_pixels(image)[..., 0].copy()
    bpy.data.images.remove(image)
    bpy.data.scenes.remove(scene)
    return pixels
