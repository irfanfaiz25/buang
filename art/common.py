"""Shared helpers. Game space is Y-up with the player looking along -Z; Blender is Z-up."""
import json
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SETTINGS = json.loads(sys.argv[sys.argv.index("--") + 1])
OUT = SETTINGS["out"]
DRAFT = SETTINGS["draft"]
# The boxes trash bounces off, by furniture name and part name.
PARTS = {name: item["parts"] for name, item in SETTINGS["furniture"].items()}


def game(x, y, z):
    """Game coordinates to Blender coordinates."""
    return (x, -z, y)


def start(samples, gpu=False):
    """
    An empty scene that renders with Cycles. Blender 5.2 sometimes loses work on Apple GPUs and
    returns black pictures, so only use the GPU for long bakes and check them with require_light.
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = max(16, samples // 16) if DRAFT else samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.seed = 1
    if not gpu:
        return scene
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            break
    return scene


def mesh_object(name, vertices, faces, materials=(), face_materials=None, uvs=None, smooth=False):
    """uvs maps a layer name to one (u, v) per face corner."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for material in materials:
        mesh.materials.append(material)
    if face_materials is not None:
        mesh.polygons.foreach_set("material_index", face_materials)
    for layer, coords in (uvs or {}).items():
        mesh.uv_layers.new(name=layer).data.foreach_set("uv", np.asarray(coords, dtype=np.float32).ravel())
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(faces))
    mesh.validate()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def material(name, color, roughness, normal=None, normal_strength=1.0, color_image=None, orm_image=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness

    def image_node(image):
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        return node

    if color_image:
        links.new(image_node(color_image).outputs["Color"], bsdf.inputs["Base Color"])
    if orm_image:
        split = nodes.new("ShaderNodeSeparateColor")
        links.new(image_node(orm_image).outputs["Color"], split.inputs["Color"])
        links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    if normal:
        node = nodes.new("ShaderNodeNormalMap")
        node.inputs["Strength"].default_value = normal_strength
        links.new(image_node(normal).outputs["Color"], node.inputs["Color"])
        links.new(node.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def array_image(name, pixels, color=True, is_float=False):
    """An image from a (height, width, 3) array. Row 0 is the bottom."""
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, float_buffer=is_float)
    image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[..., :3] = pixels
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    return image


def read_pixels(image):
    data = np.empty(image.size[0] * image.size[1] * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(image.size[1], image.size[0], 4)


def save_webp(pixels, name, quality):
    """Writes values from 0 to 1 as they are."""
    image = array_image("save", pixels.astype(np.float32), color=False)
    scene = bpy.context.scene
    settings = scene.render.image_settings
    settings.file_format = "WEBP"
    settings.color_mode = "RGB"
    settings.quality = quality
    scene.view_settings.view_transform = "Raw"
    image.save_render(os.path.join(OUT, name), scene=scene)
    bpy.data.images.remove(image)


def normals_from_height(height, strength=1.0):
    """A normal map (0 to 1) from a height picture that repeats at its edges."""
    dx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
    dy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    normal = np.dstack([-dx * strength, -dy * strength, np.ones_like(dx)])
    return normal / np.linalg.norm(normal, axis=2, keepdims=True) * 0.5 + 0.5


def noise(height, width, cells, rng, octaves=4, wrap=False):
    """
    Smooth 0 to 1 noise. cells is the number of large blobs across (height, width).
    With wrap it repeats without a seam.
    """
    total = np.zeros((height, width), dtype=np.float32)
    weight = 0
    for octave in range(octaves):
        ny, nx = (max(1, round(c * 2**octave)) for c in cells)
        grid = rng.random((ny + 1, nx + 1), dtype=np.float32)
        if wrap:
            grid[-1], grid[:, -1] = grid[0], grid[:, 0]
        y, x = np.linspace(0, ny, height, endpoint=False), np.linspace(0, nx, width, endpoint=False)
        yi, xi = y.astype(int), x.astype(int)
        fy, fx = (y - yi)[:, None], (x - xi)[None, :]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        top = grid[yi][:, xi] * (1 - fx) + grid[yi][:, xi + 1] * fx
        bottom = grid[yi + 1][:, xi] * (1 - fx) + grid[yi + 1][:, xi + 1] * fx
        total += (top * (1 - fy) + bottom * fy) * 0.5**octave
        weight += 0.5**octave
    return total / weight


def require_light(name, pixels, covered=0.0):
    """Stops the build when a bake came back (partly) black. covered is the share hidden behind furniture."""
    dark = float((pixels.max(axis=-1) <= 1e-4).mean())
    if not np.isfinite(pixels).all() or dark > covered + 0.02:
        raise RuntimeError(f"Bake of {name} failed: {dark:.0%} is black. Run it again.")


def denoise(pixels):
    """Cleans up a render or bake with Open Image Denoise."""
    scene = bpy.context.scene
    image = array_image("noisy", pixels, color=False, is_float=True)
    tree = bpy.data.node_groups.new("Denoise", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    source = tree.nodes.new("CompositorNodeImage")
    source.image = image
    clean = tree.nodes.new("CompositorNodeDenoise")
    output = tree.nodes.new("NodeGroupOutput")
    tree.links.new(source.outputs["Image"], clean.inputs["Image"])
    tree.links.new(clean.outputs["Image"], output.inputs[0])

    # The compositor only runs as part of a render, so render nothing at the right size.
    temp = bpy.data.scenes.new("Denoise")
    temp.render.resolution_y, temp.render.resolution_x = pixels.shape[:2]
    temp.render.resolution_percentage = 100
    temp.render.engine = "CYCLES"
    temp.cycles.samples = 1
    temp.camera = bpy.data.objects.new("DenoiseCamera", bpy.data.cameras.new("DenoiseCamera"))
    temp.collection.objects.link(temp.camera)
    temp.compositing_node_group = tree
    temp.render.image_settings.file_format = "OPEN_EXR"
    temp.render.image_settings.color_depth = "32"
    temp.render.filepath = os.path.join(bpy.app.tempdir, "denoised.exr")
    bpy.ops.render.render(write_still=True, scene=temp.name)
    result = bpy.data.images.load(temp.render.filepath)
    result.colorspace_settings.name = "Non-Color"
    cleaned = read_pixels(result)[..., :3].copy()
    bpy.data.scenes.remove(temp)
    bpy.context.window.scene = scene
    return cleaned


def select_only(*objects):
    """Selects these objects and makes the first one active."""
    # Blender lists removed objects, and misses new ones, until it is told to update.
    bpy.context.view_layer.update()
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj in objects)
    bpy.context.view_layer.objects.active = objects[0]


def export(objects, name, **options):
    """Writes the objects to a GLB in the assets folder."""
    select_only(*objects)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, name),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        **({"export_animations": False} | options),
    )
    print(f"wrote {name}: {os.path.getsize(os.path.join(OUT, name)) // 1024} KB")
