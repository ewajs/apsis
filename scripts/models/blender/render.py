"""
Renders a model under one hard light, to compare it with photos of the real spacecraft
(docs/guides/models.md, "Our own"):

    blender -b --factory-startup -P scripts/models/blender/render.py -- \
        <model.glb or shape.obj> <out.png> [reference images…] [--ar <ar-1m.glb>]

Writes a contact sheet: the model from three-quarters, from +X, from +Y and from +Z (the
antenna's side), lit by a single sun from the upper front with a faint fill, as the app
shows it; with `--ar`, the 1 m AR copy as a standing person sees it on the floor; and
the reference photos beside. Takes the raw GLB Blender exported (the app's own is
Meshopt-compressed, which Blender's importer doesn't read), in the body frame.
"""

import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1 :]
ar = None
if "--ar" in args:
    i = args.index("--ar")
    ar = args[i + 1]
    del args[i : i + 2]
model, out, references = args[0], args[1], args[2:]
TILE = 640
work = tempfile.mkdtemp(prefix="apsis-render-")


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type == "OPTIX"
        scene.cycles.device = "GPU"
    except TypeError:
        pass
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = TILE
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("space")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.012, 0.013, 0.016, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    scene.world = world
    return scene


def frame(objects):
    lo = Vector((1e9,) * 3)
    hi = Vector((-1e9,) * 3)
    for o in objects:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            p = o.matrix_world @ Vector(corner)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


def shoot(scene, direction, up, size, centre, name, sun_from, lens=50):
    camera = bpy.data.objects.get("camera")
    if camera is None:
        camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
        scene.collection.objects.link(camera)
        scene.camera = camera
    camera.data.lens = lens
    camera.data.clip_start = size / 100
    camera.data.clip_end = size * 20
    direction = Vector(direction).normalized()
    camera.location = centre + direction * size * 1.6
    look = (centre - camera.location).normalized()
    camera.rotation_mode = "QUATERNION"
    camera.rotation_quaternion = look.to_track_quat("-Z", "Y")
    # Re-align the camera's up with the wanted one.
    right = look.cross(Vector(up)).normalized()
    true_up = right.cross(look)
    from mathutils import Matrix

    m = Matrix((right, true_up, -look)).transposed()
    camera.rotation_quaternion = m.to_quaternion()
    sun = bpy.data.objects.get("sun")
    if sun is None:
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = 4.0
        sun.data.angle = math.radians(0.53)
        scene.collection.objects.link(sun)
        fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
        fill.data.energy = 0.25
        fill.data.angle = math.radians(40)
        scene.collection.objects.link(fill)
    sun.rotation_mode = "QUATERNION"
    sun.rotation_quaternion = (-Vector(sun_from).normalized()).to_track_quat("-Z", "Y")
    fill = bpy.data.objects["fill"]
    fill.rotation_mode = "QUATERNION"
    fill.rotation_quaternion = (-(-direction + Vector((0, 0, -0.5)))).normalized().to_track_quat("-Z", "Y")
    path = os.path.join(work, f"{name}.png")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def load_pixels(path, size):
    image = bpy.data.images.load(path)
    w, h = image.size
    k = min(size[0] / w, size[1] / h)
    image.scale(max(1, int(w * k)), max(1, int(h * k)))
    w, h = image.size
    pixels = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(h, w, 4)


def sheet(tiles, refs, path):
    columns = 3
    cells = tiles + refs
    rows = math.ceil(len(cells) / columns)
    canvas = np.zeros((rows * TILE, columns * TILE, 4), np.float32)
    canvas[..., 3] = 1
    canvas[..., :3] = 0.08
    for k, p in enumerate(cells):
        pixels = load_pixels(p, (TILE - 8, TILE - 8))
        h, w = pixels.shape[:2]
        row = rows - 1 - k // columns  # images are stored bottom-up
        x = (k % columns) * TILE + (TILE - w) // 2
        y = row * TILE + (TILE - h) // 2
        canvas[y : y + h, x : x + w] = pixels
    image = bpy.data.images.new("sheet", canvas.shape[1], canvas.shape[0])
    image.pixels.foreach_set(canvas.ravel())
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    print(f"apsis: wrote {path}")


scene = setup()
if model.endswith(".obj"):
    # A small body's shape (`npm run shapes`), in km, its axes kept.
    bpy.ops.wm.obj_import(filepath=model, forward_axis="Y", up_axis="Z")
    rock = bpy.data.materials.new("rock")
    rock.use_nodes = True
    rock.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.18, 0.17, 0.16, 1)
    rock.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    for o in scene.objects:
        o.data.materials.append(rock)
        o.data.shade_smooth()
else:
    bpy.ops.import_scene.gltf(filepath=model)
objects = list(scene.objects)
# The importer turns glTF's Y-up into Blender's Z-up, (x, y, z) to (x, −z, y); the
# export kept Blender's axes, so a turn of −90° about x brings the body frame back.
body = bpy.data.objects.new("body-frame", None)
scene.collection.objects.link(body)
body.rotation_euler = (0 if model.endswith(".obj") else math.radians(-90), 0, 0)
for o in objects:
    if o.parent is None:
        o.parent = body
objects.append(body)
bpy.context.view_layer.update()
lo, hi = frame(objects)
centre = (lo + hi) / 2
size = max(hi - lo)
sun = (1.0, -0.4, 0.9)
tiles = [
    shoot(scene, (1.0, -1.1, 0.8), (0, 0, 1), size, centre, "three-quarters", sun),
    shoot(scene, (-1.0, 1.2, 0.6), (0, 0, 1), size, centre, "other-quarter", (-1, 0.8, 0.9)),
    shoot(scene, (1, 0, 0.0001), (0, 0, 1), size, centre, "from-x", (1, -0.3, 0.6)),
    shoot(scene, (0.0001, -1, 0), (0, 0, 1), size, centre, "from-y", (0.3, -1, 0.6)),
    shoot(scene, (0.0001, 0.0001, 1), (0, 1, 0), size, centre, "from-z", (0.4, -0.3, 1)),
]
if ar:
    for o in objects:
        o.hide_render = True
    bpy.ops.import_scene.gltf(filepath=ar)
    floor = bpy.data.objects.new("floor", bpy.data.meshes.new("floor"))
    import bmesh

    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=3)
    bm.to_mesh(floor.data)
    grey = bpy.data.materials.new("floor")
    grey.diffuse_color = (0.12, 0.12, 0.12, 1)
    grey.use_nodes = True
    grey.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.1, 0.1, 0.1, 1)
    floor.data.materials.append(grey)
    scene.collection.objects.link(floor)
    # A standing person, 1.6 m eyes, 1.8 m away, looking at the copy on the floor.
    camera = scene.camera
    camera.data.lens = 35
    camera.location = (1.3, -1.25, 1.6)
    target = Vector((0, 0, 0.45))
    camera.rotation_mode = "QUATERNION"
    camera.rotation_quaternion = (target - camera.location).to_track_quat("-Z", "Y")
    scene.render.filepath = os.path.join(work, "ar.png")
    bpy.ops.render.render(write_still=True)
    tiles.append(scene.render.filepath)
sheet(tiles, references, out)
