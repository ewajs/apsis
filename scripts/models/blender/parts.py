"""
Parts for the spacecraft Apsis models itself, in Blender (docs/guides/models.md).

Each model's script (`<id>.py` beside this file) builds its spacecraft from these parts
and calls `export()`. `npm run models -- --id <id>` runs it headless:

    blender -b --factory-startup -P scripts/models/blender/<id>.py -- <out.glb>

and feeds the GLB through the same pipeline as every other model.

Units are metres, in the body frame the app shares (ADR 0013): +Z along the high-gain
antenna's boresight, +Y along the solar arrays. The export keeps Blender's axes as they
are (no Y-up turn), so a part placed at Blender's (x, y, z) lands at the body frame's.

The look is tuned for one hard light, the Sun, with a faint fill (the app's studio
surround): insulation blanket in slightly puffed, crinkled pillows with dark seams (a
tiling normal map of crinkled foil, made here from noise), solar panels textured with
their real cells, dishes with their feeds, struts, nozzles, baffles. Everything random
is seeded, so a model builds the same every time.
"""

import math
import os
import random
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

# --- The scene ------------------------------------------------------------------------


def reset():
    """Empties the scene: a model script starts from nothing."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _MATERIALS.clear()


def out_path():
    """The GLB to write: the first argument after `--`, or one in the temp folder."""
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return args[0] if args else os.path.join(tempfile.gettempdir(), "apsis-model.glb")


def export(path=None):
    """
    Joins every part into one object (one glTF mesh, one primitive per material) and
    writes it as GLB, Blender's axes kept as the body frame's.
    """
    path = path or out_path()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.convert(target="MESH")  # applies modifiers
    bpy.ops.object.join()
    craft = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    craft.name = "craft"
    # No stray points or slivers: the pipeline measures and centres the model by its
    # vertices, and would count ones no triangle uses.
    bm = bmesh.new()
    bm.from_mesh(craft.data)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(craft.data)
    bm.free()
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=False,
        export_apply=True,
        export_image_format="AUTO",
        export_extras=False,
    )
    print(f"apsis: wrote {path}")


# --- Textures, made from noise --------------------------------------------------------

_TEXTURES = os.path.join(tempfile.gettempdir(), "apsis-blender-textures")


def _save_image(name, rgba, colour):
    """Writes an RGBA float array (rows from the bottom) as a PNG and loads it."""
    os.makedirs(_TEXTURES, exist_ok=True)
    height, width, _ = rgba.shape
    image = bpy.data.images.new(name, width, height, alpha=False)
    image.pixels.foreach_set(np.ascontiguousarray(rgba, dtype=np.float32).ravel())
    image.filepath_raw = os.path.join(_TEXTURES, f"{name}.png")
    image.file_format = "PNG"
    image.save()
    image.colorspace_settings.name = colour
    return image


def _band_noise(n, low, high, seed):
    """Noise that tiles: random phases on the frequencies between `low` and `high`."""
    rng = np.random.default_rng(seed)
    k = np.fft.fftfreq(n) * n
    radius = np.hypot(*np.meshgrid(k, k))
    amplitude = np.where((radius >= low) & (radius <= high), 1 / np.maximum(radius, 1), 0)
    spectrum = amplitude * np.exp(2j * math.pi * rng.random((n, n)))
    field = np.real(np.fft.ifft2(spectrum))
    return field / np.abs(field).max()


def _facets(n, count, tilt, rng):
    """
    Crumpled foil: the tile cut into `count` cells around random points (Voronoi, wrapping
    round so it tiles), each a flat facet tilted at random by up to `tilt`. Returns the
    facets' slopes, (dx, dy) per pixel.
    """
    points = rng.random((count, 2)) * n
    slopes = rng.normal(0, tilt, (count, 2))
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    best = np.full((n, n), np.inf, np.float32)
    owner = np.zeros((n, n), np.int32)
    for i, (px, py) in enumerate(points):
        dx = np.abs(x - px)
        dy = np.abs(y - py)
        d = np.minimum(dx, n - dx) ** 2 + np.minimum(dy, n - dy) ** 2
        closer = d < best
        best[closer] = d[closer]
        owner[closer] = i
    return slopes[owner, 0], slopes[owner, 1]


def crinkle_map(seed=3, size=1024):
    """
    The crinkles of insulation foil, as a tiling normal map: flat facets tilted every
    which way, large and small (Voronoi cells), over a gentle undulation.
    """
    name = f"crinkle-{seed}"
    if name in bpy.data.images:
        return bpy.data.images[name]
    rng = np.random.default_rng(seed)
    big_x, big_y = _facets(size, 70, 0.16, rng)
    small_x, small_y = _facets(size, 600, 0.07, rng)
    waves = _band_noise(size, 1, 4, seed)
    wave_x = (np.roll(waves, -1, 1) - np.roll(waves, 1, 1)) * size * 0.012
    wave_y = (np.roll(waves, -1, 0) - np.roll(waves, 1, 0)) * size * 0.012
    dx, dy = big_x + small_x + wave_x, big_y + small_y + wave_y
    normal = np.dstack([-dx, -dy, np.ones_like(dx)])
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    rgba = np.dstack([normal * 0.5 + 0.5, np.ones_like(dx)])
    return _save_image(name, rgba, "Non-Color")


def cells_map(name, across, down, colour, gap_colour, finger_colour, seed=5, px=64):
    """
    Solar cells as a tiling colour map: `across` × `down` cells per tile, each a slightly
    different blue (cells vary from batch to batch), with fine silver fingers and the
    substrate showing in the gaps between them.
    """
    if name in bpy.data.images:
        return bpy.data.images[name]
    rng = np.random.default_rng(seed)
    height, width = down * px, across * px
    image = np.zeros((height, width, 4), np.float32)
    image[..., 3] = 1
    image[..., :3] = gap_colour
    gap = max(1, px // 48)
    y, x = np.mgrid[0:px, 0:px]
    for row in range(down):
        for column in range(across):
            shade = 1 + rng.normal(0, 0.06)
            cell = np.broadcast_to(np.array(colour) * shade, (px, px, 3)).copy()
            # Fine fingers and the two busbars, faint: from a few metres away a cell
            # reads as its colour, not as its wiring.
            fingers = (x % (px // 6) == 0) & (y > gap) & (y < px - gap)
            cell[fingers] = cell[fingers] * 0.85 + np.array(finger_colour) * 0.15
            busbar = (np.abs(y - px * 0.08) < 1) | (np.abs(y - px * 0.92) < 1)
            cell[busbar] = cell[busbar] * 0.5 + np.array(finger_colour) * 0.5
            block = cell[gap : px - gap, gap : px - gap]
            image[row * px + gap : (row + 1) * px - gap, column * px + gap : (column + 1) * px - gap, :3] = block
    return _save_image(name, image, "sRGB")


# --- Materials ------------------------------------------------------------------------

_MATERIALS = {}


def _srgb(hex_colour):
    """A hex colour (sRGB, as a designer writes it) in Blender's linear RGBA."""
    value = int(hex_colour.lstrip("#"), 16)
    channels = [(value >> shift & 255) / 255 for shift in (16, 8, 0)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return (*linear, 1.0)


def _principled(name, colour, metallic=0.0, roughness=0.5, normal=None, normal_strength=1.0,
                base=None, emission=None, two_sided=False):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = not two_sided
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = _srgb(colour)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if base is not None:
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = base
        links.new(texture.outputs["Color"], bsdf.inputs["Base Color"])
    if normal is not None:
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = normal
        normal_map = nodes.new("ShaderNodeNormalMap")
        normal_map.inputs["Strength"].default_value = normal_strength
        links.new(texture.outputs["Color"], normal_map.inputs["Color"])
        links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = _srgb(emission)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return material


# Each: what it is, and how it's made. Colours are sRGB hex; the glTF carries them as
# base colour, metalness and roughness, which the app's renderer reads the same way.
_RECIPES = {
    # Aluminised Kapton, the amber "gold" blanket, crinkled.
    "gold": dict(colour="#d8962f", metallic=1.0, roughness=0.3, normal="crinkle", normal_strength=1.0),
    # A paler, greener gold: Kapton over a thinner aluminium (Japanese and Chinese craft).
    "gold-pale": dict(colour="#d6b35a", metallic=1.0, roughness=0.3, normal="crinkle", normal_strength=1.0),
    # Silver blanket: aluminised Mylar or silvered Teflon outside.
    "silver": dict(colour="#c9cdd2", metallic=1.0, roughness=0.26, normal="crinkle", normal_strength=1.0),
    # Black Kapton (carbon-loaded), as on many craft's sun-facing parts.
    "black-blanket": dict(colour="#1a1b1e", metallic=0.0, roughness=0.42, normal="crinkle", normal_strength=0.7),
    # White beta cloth / ceramic fabric of craft that fly near the Sun.
    "ceramic": dict(colour="#d2cdc1", metallic=0.0, roughness=0.85, normal="crinkle", normal_strength=0.35),
    # The dark core under the blanket, showing in its seams.
    "seam": dict(colour="#0c0c0e", roughness=0.7),
    "black": dict(colour="#141518", roughness=0.5),
    "white": dict(colour="#e8e7e2", roughness=0.45),
    # White paint of radiators and dishes, a touch warmer and rougher.
    "white-paint": dict(colour="#efede6", roughness=0.6),
    "aluminium": dict(colour="#b4b8bd", metallic=0.95, roughness=0.32),
    "titanium": dict(colour="#8d8a85", metallic=0.9, roughness=0.42),
    # Carbon fibre: struts, panel frames, booms.
    "carbon": dict(colour="#2a2b2e", metallic=0.3, roughness=0.45),
    # Optical solar reflectors: mirror tiles that shed heat.
    "mirror": dict(colour="#e3e6ea", metallic=1.0, roughness=0.06),
    "panel-back": dict(colour="#3f4145", roughness=0.62),
    # The back of a flexible array's blanket: Kapton, brown and a little glossy.
    "flex-back": dict(colour="#4a3222", metallic=0.2, roughness=0.45),
    # Engine bells: heat-tinted niobium or steel.
    "engine": dict(colour="#6b6158", metallic=0.85, roughness=0.42, two_sided=True),
    # Germanium-coated black Kapton of sunshades and dishes' covers.
    "germanium": dict(colour="#2b2d31", metallic=0.6, roughness=0.35),
    # Optics behind a baffle, and lenses.
    "glass": dict(colour="#0b1020", metallic=0.2, roughness=0.05),
    # Copper-coloured (gold-plated) parts: connectors, sensors' bodies.
    "copper": dict(colour="#b36b3a", metallic=1.0, roughness=0.35),
}


def mat(name):
    """One of the shared materials, by name (see `_RECIPES`), made once per model."""
    if name in _MATERIALS:
        return _MATERIALS[name]
    recipe = dict(_RECIPES[name])
    if recipe.get("normal") == "crinkle":
        recipe["normal"] = crinkle_map()
    _MATERIALS[name] = _principled(name, **recipe)
    return _MATERIALS[name]


def material(name, colour, **options):
    """A material of the model's own (a colour the shared ones lack), made once."""
    if name not in _MATERIALS:
        if options.get("normal") == "crinkle":
            options["normal"] = crinkle_map()
        _MATERIALS[name] = _principled(name, colour, **options)
    return _MATERIALS[name]


def cells_material(name="cells", colour="#1b2c5c", gap="#9aa0a8", finger="#b9c0c8",
                   cell=(0.04, 0.07), across=8, down=8, seed=5):
    """
    Solar cells, `cell` metres (across, along) each: a colour map of real cells under
    glass. Returns the material and the tile's size in metres, for the panel's UVs.
    """
    tile = (cell[0] * across, cell[1] * down)
    if name not in _MATERIALS:
        # The image stores sRGB values as written; Blender linearises them when it reads.
        to_rgb = lambda c: [(int(c.lstrip("#"), 16) >> shift & 255) / 255 for shift in (16, 8, 0)]
        image = cells_map(name, across, down, to_rgb(colour), to_rgb(gap), to_rgb(finger), seed)
        # Glass over silicon: a dielectric's faint reflection, the blue underneath.
        _MATERIALS[name] = _principled(name, colour, metallic=0.0, roughness=0.24, base=image)
    return _MATERIALS[name], tile


# --- Meshes ---------------------------------------------------------------------------

# Blanket textures repeat every this many metres.
BLANKET_TILE_M = 0.7


def mesh_object(name, bm, materials, sharp_deg=35):
    """An object from a bmesh: its materials, smooth shading with sharp edges kept."""
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(sharp_deg))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _box_uv(bm, tile=BLANKET_TILE_M):
    """Box-projected texture coordinates, in units of `tile` metres."""
    uv = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        n = face.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        u, v = [(1, 2), (0, 2), (0, 1)][axis]
        for loop in face.loops:
            co = loop.vert.co
            loop[uv].uv = (co[u] / tile, co[v] / tile)


def place(obj, at=(0, 0, 0), rotate=(0, 0, 0), parent=None):
    """Puts a part at `at`, turned by `rotate` (degrees about x, y, z), under `parent`."""
    obj.location = at
    obj.rotation_euler = [math.radians(a) for a in rotate]
    if parent is not None:
        obj.parent = parent
    return obj


def group(name, at=(0, 0, 0), rotate=(0, 0, 0), parent=None):
    """An empty that parts hang from, to move and turn them together."""
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    return place(empty, at, rotate, parent)


def box(size, material, at=(0, 0, 0), rotate=(0, 0, 0), bevel=0.01, parent=None, name="box"):
    """A box `size` = (x, y, z), centred, its edges rounded by `bevel` to catch light."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) / 3), segments=2,
                        profile=0.5, affect="EDGES")
    _box_uv(bm)
    return place(mesh_object(name, bm, [material]), at, rotate, parent)


def prism(sides, radius, height, material, at=(0, 0, 0), rotate=(0, 0, 0), parent=None,
          name="prism", flat_first=True, bevel=0.01):
    """
    A prism along Z, centred: `sides` faces, `radius` to its corners. With `flat_first`,
    a face (not a corner) looks along +X.
    """
    bm = bmesh.new()
    turn = math.pi / sides if flat_first else 0
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius,
                          depth=height, matrix=Matrix.Rotation(turn, 4, "Z"))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, profile=0.5,
                        affect="EDGES")
    _box_uv(bm)
    return place(mesh_object(name, bm, [material], sharp_deg=50), at, rotate, parent)


def cylinder(diameter, length, material, at=(0, 0, 0), rotate=(0, 0, 0), parent=None,
             segments=32, name="cylinder", top_diameter=None, caps=True):
    """A cylinder (or truncated cone) along +Z from its base at the origin."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=segments, radius1=diameter / 2,
                          radius2=(top_diameter if top_diameter is not None else diameter) / 2,
                          depth=length, matrix=Matrix.Translation((0, 0, length / 2)))
    _box_uv(bm)
    return place(mesh_object(name, bm, [material]), at, rotate, parent)


def sphere(diameter, material, at=(0, 0, 0), parent=None, name="sphere", segments=32):
    """A sphere."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=segments // 2,
                              radius=diameter / 2)
    _box_uv(bm)
    return place(mesh_object(name, bm, [material], sharp_deg=80), at, (0, 0, 0), parent)


def strut(start, end, diameter, material=None, parent=None, name="strut"):
    """A rod between two points (in the parent's frame), carbon unless told otherwise."""
    start, end = Vector(start), Vector(end)
    axis = end - start
    obj = cylinder(diameter, axis.length, material or mat("carbon"), segments=10, name=name)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    obj.location = start
    if parent is not None:
        obj.parent = parent
    return obj


def lathe(profile, materials_by_segment, at=(0, 0, 0), rotate=(0, 0, 0), parent=None,
          segments=64, name="lathe", sharp_deg=40):
    """
    A surface of revolution about +Z from `profile`, a list of (radius, z) points; each
    stretch between points takes the material index given in `materials_by_segment`
    (one index per stretch), so one shape can be white in front and dark behind.
    """
    bm = bmesh.new()
    rings = []
    for k in range(segments):
        angle = 2 * math.pi * k / segments
        rings.append([bm.verts.new((r * math.cos(angle), r * math.sin(angle), z)) for r, z in profile])
    material_list = sorted(set(materials_by_segment), key=lambda m: m.name)
    for k in range(segments):
        a, b = rings[k], rings[(k + 1) % segments]
        for i in range(len(profile) - 1):
            corners = [a[i], b[i], b[i + 1], a[i + 1]]
            if corners[0].co == corners[3].co or corners[1].co == corners[2].co:
                corners = [c for j, c in enumerate(corners) if j != (0 if corners[0].co == corners[3].co else 1)]
            try:
                face = bm.faces.new(corners)
            except ValueError:
                continue
            face.material_index = material_list.index(materials_by_segment[i])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _box_uv(bm)
    return place(mesh_object(name, bm, material_list, sharp_deg), at, rotate, parent)


def dish(diameter, depth, front, back=None, rim=0.025, at=(0, 0, 0), rotate=(0, 0, 0),
         parent=None, name="dish"):
    """
    A parabolic dish facing +Z, its vertex at the origin: `front` its reflecting side,
    `back` its back (with a rolled rim between, that catches the light).
    """
    back = back or front
    r = diameter / 2
    thickness = max(0.012, diameter * 0.012)
    profile = [(0.0, 0.0)]
    steps = 20
    for i in range(1, steps + 1):
        x = r * i / steps
        profile.append((x, depth * (x / r) ** 2))
    profile += [(r + rim * 0.5, depth + rim * 0.3), (r + rim, depth), (r + rim * 0.6, depth - thickness * 2)]
    for i in range(steps, -1, -1):
        x = r * i / steps
        profile.append((x * 0.98, depth * (x / r) ** 2 - thickness * 2.5))
    bands = [front] * steps + [front, back, back] + [back] * (steps + 1)
    return lathe(profile, bands, at, rotate, parent, name=name, segments=72)


def nozzle(exit_diameter, length, at=(0, 0, 0), rotate=(0, 0, 0), parent=None, throat=0.3,
           name="nozzle", material=None):
    """An engine bell opening towards −Z from its throat at the origin."""
    r = exit_diameter / 2
    outer = []
    steps = 10
    for i in range(steps + 1):
        t = i / steps
        outer.append((r * (throat + (1 - throat) * t ** 0.7), -length * t))
    inner = [(x * 0.94, z + length * 0.01) for x, z in reversed(outer)]
    profile = [(r * throat * 0.6, length * 0.15)] + outer + inner
    m = material or mat("engine")
    return lathe(profile, [m] * (len(profile) - 1), at, rotate, parent, name=name, segments=32)


def baffle(diameter, length, at=(0, 0, 0), rotate=(0, 0, 0), parent=None, outer=None,
           name="baffle"):
    """
    A light baffle (a star tracker's or a camera's) opening towards +Z: a flared tube,
    black inside, with the optics at the bottom.
    """
    r = diameter / 2
    profile = [(0, 0.01), (r * 0.6, 0.01), (r * 0.6, 0.0), (r * 0.7, 0.0), (r, length),
               (r * 1.06, length), (r * 0.78, -0.002)]
    o = outer or mat("black")
    bands = [mat("glass"), mat("black"), mat("black"), mat("black"), o, o]
    return lathe(profile, bands, at, rotate, parent, name=name, segments=28)


def blanket(base, material, pillow=0.7, puff=0.035, seam=0.01, seed=1, name="blanket",
            at=(0, 0, 0), rotate=(0, 0, 0), parent=None, core=True):
    """
    Wraps a convex body in insulation blanket: each face of `base` (a bmesh, which this
    takes over) is cut into pieces about `pillow` metres across, each laid on slightly
    puffed and wrinkled, with dark seams between them where the core shows. Returns the
    object (the core, if `core`, and the pillows in one).
    """
    rng = random.Random(seed)
    out = bmesh.new()
    pieces = []  # (centre, ring points, normal)
    base.faces.ensure_lookup_table()
    for face in base.faces:
        n = face.normal.copy()
        corners = [v.co.copy() for v in face.verts]
        # The face's own axes: u along its longest edge, v across.
        edges = [(corners[(i + 1) % len(corners)] - corners[i]) for i in range(len(corners))]
        u = max(edges, key=lambda e: e.length).normalized()
        v = n.cross(u).normalized()
        origin = corners[0]
        flat = [((c - origin).dot(u), (c - origin).dot(v)) for c in corners]
        us, vs = [p[0] for p in flat], [p[1] for p in flat]
        width, height = max(us) - min(us), max(vs) - min(vs)
        across = max(1, round(width / pillow))
        down = max(1, round(height / pillow))
        # Pieces of uneven size, as blankets are cut to fit what's under them.
        xs = _splits(min(us), width, across, rng)
        ys = _splits(min(vs), height, down, rng)
        for i in range(across):
            for j in range(down):
                cell = (xs[i], ys[j], xs[i + 1], ys[j + 1])
                polygon = _clip(flat, cell)
                if len(polygon) < 3:
                    continue
                points = [origin + u * x + v * y for x, y in polygon]
                pieces.append((points, n))
    for points, n in pieces:
        _pillow(out, points, n, puff * (0.6 + 0.8 * rng.random()), seam, rng)
    if core:
        core_bm = base.copy()
        offset = 0.0
        for f in core_bm.faces:
            f.material_index = 1
        bmesh.ops.inset_region(core_bm, faces=core_bm.faces[:], thickness=0.0, depth=-offset)
        core_mesh = bpy.data.meshes.new("core")
        core_bm.to_mesh(core_mesh)
        core_bm.free()
        out.from_mesh(core_mesh)
        bpy.data.meshes.remove(core_mesh)
    base.free()
    _box_uv(out)
    obj = mesh_object(name, out, [material, mat("seam")], sharp_deg=60)
    return place(obj, at, rotate, parent)


def _splits(start, length, count, rng):
    """`count` + 1 cut positions along a length, evenly spaced give or take a fifth."""
    step = length / count
    cuts = [start + step * (k + (rng.uniform(-0.2, 0.2) if 0 < k < count else 0)) for k in range(count + 1)]
    return cuts


def _clip(polygon, rect):
    """A convex polygon (2D points) clipped to a rectangle (x0, y0, x1, y1)."""
    x0, y0, x1, y1 = rect
    edges = [(lambda p: p[0] >= x0, lambda a, b: _cut(a, b, 0, x0)),
             (lambda p: p[0] <= x1, lambda a, b: _cut(a, b, 0, x1)),
             (lambda p: p[1] >= y0, lambda a, b: _cut(a, b, 1, y0)),
             (lambda p: p[1] <= y1, lambda a, b: _cut(a, b, 1, y1))]
    for inside, cut in edges:
        result = []
        for k in range(len(polygon)):
            a, b = polygon[k - 1], polygon[k]
            if inside(b):
                if not inside(a):
                    result.append(cut(a, b))
                result.append(b)
            elif inside(a):
                result.append(cut(a, b))
        polygon = result
        if not polygon:
            break
    return polygon


def _cut(a, b, axis, value):
    t = (value - a[axis]) / (b[axis] - a[axis])
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def _pillow(bm, points, normal, puff, seam, rng, rings=4):
    """
    One piece of blanket over a convex polygon: shrunk by the seam, its edge subdivided,
    rings drawn in towards its centre and lifted, flat on top and steep at the edge, with
    a few soft wrinkles.
    """
    centre = sum(points, Vector()) / len(points)
    boundary = []
    for k in range(len(points)):
        a, b = points[k], points[(k + 1) % len(points)]
        # Enough points along each edge for the puff to round off, no more.
        steps = max(2, min(6, round((b - a).length / 0.15)))
        for s in range(steps):
            boundary.append(a.lerp(b, s / steps))
    size = max((p - centre).length for p in boundary)
    shrink = max(0.0, 1 - seam / max(size, 1e-6))
    boundary = [centre + (p - centre) * shrink for p in boundary]
    phase = Vector((rng.random() * 50, rng.random() * 50, rng.random() * 50))
    wrinkle = 2.5 / max(size, 0.2)
    grid = []
    for ring in range(rings):
        t = ring / rings
        lift = puff * (1 - (1 - t) ** 3)
        row = []
        for p in boundary:
            q = centre + (p - centre) * (1 - t)
            bump = noise.noise(q * wrinkle + phase) * puff * 0.5 * min(1, 3 * t)
            row.append(bm.verts.new(q + normal * (lift + bump + 0.002)))
        grid.append(row)
    top = bm.verts.new(centre + normal * (puff + 0.002 + noise.noise(centre * wrinkle + phase) * puff * 0.5))
    count = len(boundary)
    for ring in range(rings - 1):
        for k in range(count):
            bm.faces.new([grid[ring][k], grid[ring][(k + 1) % count],
                          grid[ring + 1][(k + 1) % count], grid[ring + 1][k]])
    for k in range(count):
        bm.faces.new([grid[-1][k], grid[-1][(k + 1) % count], top])
    # The edge folds under, so a seam reads as a gap, not a cliff.
    under = [bm.verts.new(centre + (p - centre) + normal * -0.01) for p in boundary]
    for k in range(count):
        bm.faces.new([under[k], under[(k + 1) % count], grid[0][(k + 1) % count], grid[0][k]])


def box_shape(size):
    """A box's bmesh (for `blanket`), centred."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.normal_update()
    return bm


def chamfered_box_shape(size, chamfer):
    """A box's bmesh (for `blanket`) with its four vertical edges cut off by `chamfer`."""
    bm = box_shape(size)
    vertical = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) > 0.99]
    bmesh.ops.bevel(bm, geom=vertical, offset=chamfer, segments=1, affect="EDGES")
    bm.normal_update()
    return bm


def prism_shape(sides, radius, height, flat_first=True, squash=(1.0, 1.0)):
    """A prism's bmesh along Z (for `blanket`), centred, `radius` to its corners."""
    bm = bmesh.new()
    turn = math.pi / sides if flat_first else 0
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius,
                          depth=height, matrix=Matrix.Rotation(turn, 4, "Z"))
    bmesh.ops.scale(bm, vec=Vector((squash[0], squash[1], 1)), verts=bm.verts)
    bm.normal_update()
    return bm


def solar_panel(width, length, cells, at=(0, 0, 0), rotate=(0, 0, 0), parent=None,
                thickness=0.03, frame=0.02, name="panel", back=None, mirror_columns=()):
    """
    A rigid solar panel in the x–y plane, `width` across x and `length` along +Y from
    the origin, its cells (`cells_material`'s result) facing +Z inside a thin frame.
    `mirror_columns` lists strips (x0, x1, in metres from the panel's −x edge) laid
    with mirrors instead of cells.
    """
    material, tile = cells
    bm = bmesh.new()
    # The substrate, with its frame.
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((width, length, thickness)), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector((0, length / 2, 0)), verts=bm.verts)
    for f in bm.faces:
        f.material_index = 0
    # The cells, a sheet just above the substrate inside the frame.
    x0, x1 = -width / 2 + frame, width / 2 - frame
    y0, y1 = frame, length - frame
    z = thickness / 2 + 0.002
    strips = [(x0, x1, 1)]
    for m0, m1 in mirror_columns:
        new = []
        for a, b, kind in strips:
            c, d = -width / 2 + m0, -width / 2 + m1
            if d <= a or c >= b or kind != 1:
                new.append((a, b, kind))
                continue
            if c > a:
                new.append((a, c, 1))
            new.append((max(a, c), min(b, d), 2))
            if d < b:
                new.append((d, b, 1))
        strips = new
    uv = bm.loops.layers.uv.verify()
    for a, b, kind in strips:
        vs = [bm.verts.new((a, y0, z)), bm.verts.new((b, y0, z)), bm.verts.new((b, y1, z)),
              bm.verts.new((a, y1, z))]
        face = bm.faces.new(vs)
        face.material_index = kind
        for loop in face.loops:
            co = loop.vert.co
            loop[uv].uv = ((co.x - x0) / tile[0], (co.y - y0) / tile[1])
    materials = [back or mat("panel-back"), material, mat("mirror")]
    obj = mesh_object(name, bm, materials, sharp_deg=30)
    return place(obj, at, rotate, parent)


def wing(panels, width, panel_length, cells, gap=0.05, yoke=0.4, at=(0, 0, 0),
         rotate=(0, 0, 0), parent=None, name="wing", hinge_drive=True, mirror_columns=()):
    """
    A wing along +Y: `panels` panels in a row, beginning `yoke` metres from the origin
    (the arm's drive, at the bus), on a yoke of two splayed rods.
    """
    root = group(name, at, rotate, parent)
    for p in range(panels):
        solar_panel(width, panel_length, cells, at=(0, yoke + p * (panel_length + gap), 0),
                    parent=root, name=f"{name}-panel-{p}", mirror_columns=mirror_columns)
        if p > 0:
            for side in (-1, 1):
                box((0.04, gap + 0.04, 0.04), mat("aluminium"), parent=root, bevel=0.005,
                    at=(side * width * 0.35, yoke + p * (panel_length + gap) - gap / 2, -0.01))
    if yoke > 0.05:
        spread = width * 0.7
        for side in (-1, 1):
            strut((0, 0.08, -0.02), (side * spread / 2, yoke + 0.02, -0.02), 0.035, parent=root)
        strut((-spread / 2, yoke, -0.02), (spread / 2, yoke, -0.02), 0.03, parent=root)
    if hinge_drive:
        cylinder(0.16, 0.12, mat("black"), rotate=(-90, 0, 0), parent=root)
    return root


def flexible_wing(width, length, cells, at=(0, 0, 0), rotate=(0, 0, 0), parent=None,
                  name="flex-wing", mast=0.08, segments=1, blanket_gap=0.04, back=None):
    """
    A flexible roll-out or fold-out array along +Y: blankets of cells `width` across,
    `length` long, held taut by a central mast (Tiangong's, the ISS's), split into
    `segments` blankets along its length.
    """
    root = group(name, at, rotate, parent)
    seg = (length - blanket_gap * (segments - 1)) / segments
    for half in (-1, 1):
        for s in range(segments):
            solar_panel(width / 2 - mast, seg, cells, thickness=0.01, frame=0.015,
                        at=(half * (width / 4 + mast / 2), s * (seg + blanket_gap), 0),
                        parent=root, name=f"{name}-blanket", back=back or mat("flex-back"))
    cylinder(mast, length, mat("aluminium"), rotate=(-90, 0, 0), parent=root, segments=12)
    box((width + 0.05, 0.08, 0.05), mat("aluminium"), at=(0, length, 0), parent=root)
    return root


# --- Small bodies -----------------------------------------------------------------------


def rock(semi_axes_km, craters=(), lumps=0.06, seed=1, subdivisions=7):
    """
    An approximate small body (for one with no published shape): an ellipsoid of the
    given semi-axes in km (x towards longitude 0, z north), made lumpy with smooth noise
    a `lumps` fraction of its size, and dented by `craters`: (longitude°, latitude°,
    radius°, depth as a fraction of the body's mean radius), each a bowl with a raised
    rim. Returns the bmesh.
    """
    a, b, c = semi_axes_km
    mean = (a * b * c) ** (1 / 3)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    rng = random.Random(seed)
    offset = Vector((rng.random() * 100, rng.random() * 100, rng.random() * 100))
    centres = []
    for lon, lat, radius_deg, depth in craters:
        lo, la = math.radians(lon), math.radians(lat)
        centres.append((Vector((math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))),
                        math.radians(radius_deg), depth))
    for v in bm.verts:
        direction = v.co.normalized()
        # Two octaves of lumps and a finer roughness, as fractions of the size.
        bump = (noise.noise(direction * 1.6 + offset) * lumps
                + noise.noise(direction * 4.0 + offset) * lumps * 0.35
                + noise.noise(direction * 12.0 + offset) * lumps * 0.08)
        for centre, radius, depth in centres:
            angle = direction.angle(centre)
            t = angle / radius
            if t < 1:
                bump -= depth * (1 - t * t)
            elif t < 1.6:
                bump += depth * 0.18 * math.sin(math.pi * (t - 1) / 0.6)
        point = Vector((direction.x * a, direction.y * b, direction.z * c))
        v.co = point + direction * (bump * mean)
    bm.normal_update()
    return bm


def export_obj(bm, path=None):
    """Writes a bmesh as a Wavefront OBJ (vertices and triangles), its units as they are."""
    path = path or out_path()
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.index_update()
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w") as out:
        for v in bm.verts:
            out.write(f"v {v.co.x:.4f} {v.co.y:.4f} {v.co.z:.4f}\n")
        for f in bm.faces:
            out.write("f " + " ".join(str(v.index + 1) for v in f.verts) + "\n")
    print(f"apsis: wrote {path}")
