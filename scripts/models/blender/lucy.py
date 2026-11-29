"""
Lucy, NASA's tour of Jupiter's Trojan asteroids (Lockheed Martin, SwRI).

References:
- NASA/KSC, "Lucy Spacecraft Rotation" and "Lucy Solar Array Pop & Catch" (Wikimedia
  Commons, 2021): the bus in silver blanket, the high-gain dish under its silver cover.
- Lockheed Martin, the spacecraft with one array deployed in test (eoPortal, figure 29):
  the decagonal UltraFlex arrays, dark round-cornered cells on gold substrate, ten gores
  on ribs.
- NASA, the artist's rendition at a Trojan (eoPortal, figure 3): both arrays out to the
  sides facing the dish's way, the instrument pointing platform on its arm.
- SwRI and NASA, the instrument platform's diagrams (L'LORRI, L'Ralph, L'TES, T2CAM).
- Dimensions (science.nasa.gov/mission/lucy/spacecraft): 15.82 m wide, 7.28 m high with
  the arrays deployed, 2.0 m deep; each array 7.3 m across; a 2 m high-gain antenna.

Each wing is drawn fully open; in flight one latched at about 347°, which no one would
see at this size.
"""

import math
import os
import sys

import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, dish, export, group,
    lathe, mat, material, mesh_object, nozzle, place, reset, strut,
)

BUS = (1.9, 1.22, 1.3)
X, Y, Z = (s / 2 for s in BUS)
ARRAY_R = 3.65
GORES = 10


def ultraflex(radius, gores, cells, at=(0, 0, 0), rotate=(0, 0, 0), name="ultraflex"):
    """
    A round fold-out array (UltraFlex) facing +Z, its hub at the origin: `gores`
    triangular blankets of cells between ribs, with the substrate's gold rim.
    """
    material_cells, tile = cells
    root = group(name, at, rotate)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    hub = 0.25
    for k in range(gores):
        a0 = 2 * math.pi * k / gores
        a1 = 2 * math.pi * (k + 1) / gores
        inset = 0.03
        corners = [
            Vector((hub * math.cos(a0 + 0.08), hub * math.sin(a0 + 0.08), 0.004)),
            Vector(((radius - 0.06) * math.cos(a0 + inset), (radius - 0.06) * math.sin(a0 + inset), 0.004)),
            Vector(((radius - 0.06) * math.cos(a1 - inset), (radius - 0.06) * math.sin(a1 - inset), 0.004)),
            Vector((hub * math.cos(a1 - 0.08), hub * math.sin(a1 - 0.08), 0.004)),
        ]
        face = bm.faces.new([bm.verts.new(c) for c in corners])
        face.material_index = 1
        for loop in face.loops:
            loop[uv].uv = (loop.vert.co.x / tile[0], loop.vert.co.y / tile[1])
    # The gold substrate behind, a decagon.
    ring = [bm.verts.new((radius * math.cos(2 * math.pi * k / gores),
                          radius * math.sin(2 * math.pi * k / gores), 0)) for k in range(gores)]
    back = bm.faces.new(list(reversed(ring)))
    back.material_index = 0
    front = bm.faces.new([bm.verts.new(v.co + Vector((0, 0, 0.002))) for v in ring])
    front.material_index = 0
    substrate = material("ultraflex-substrate", "#b48a2c", metallic=0.7, roughness=0.4)
    place(mesh_object(name, bm, [substrate, material_cells], sharp_deg=20), parent=root)
    # The ribs, and the hub.
    for k in range(gores):
        a = 2 * math.pi * k / gores
        strut((hub * math.cos(a), hub * math.sin(a), 0.01),
              (radius * math.cos(a), radius * math.sin(a), 0.01), 0.035,
              material("rib", "#c9a43e", metallic=0.6, roughness=0.4), parent=root)
    cylinder(0.5, 0.12, mat("black"), parent=root, segments=24)
    return root


def build():
    reset()
    blanket(box_shape(BUS), mat("silver"), pillow=0.5, puff=0.025, seed=21)
    # Black radiators on the bus's ±X sides.
    for sx in (1, -1):
        box((0.02, 0.9, 0.8), mat("black"), at=(sx * (X + 0.02), 0, -0.15), bevel=0.004)
        for k in range(5):
            box((0.025, 0.86, 0.012), mat("aluminium"), at=(sx * (X + 0.03), 0, -0.5 + 0.17 * k),
                bevel=0)

    # The 2 m high-gain dish on top, under its silver cover, with its feed.
    cylinder(1.0, 0.18, mat("silver"), at=(0, 0, Z), segments=32)
    dish(2.0, 0.42, mat("silver"), mat("silver"), at=(0, 0, Z + 0.15))
    cylinder(0.3, 0.06, mat("white"), at=(0, 0, Z + 0.62))

    # The arrays: their edges close to the bus, facing the dish's way.
    cells = cells_material("lucy-cells", colour="#141a33", gap="#b48a2c", finger="#2a3150",
                           cell=(0.075, 0.075), across=6, down=6, seed=17)
    for side in (1, -1):
        hub = side * (Y + ARRAY_R + 0.05)
        ultraflex(ARRAY_R, GORES, cells, at=(0, hub, 0.2), name=f"array{side}")
        strut((0, side * Y, 0.2), (0, side * (Y + 0.3), 0.2), 0.12, mat("aluminium"))
        cylinder(0.2, 0.2, mat("black"), at=(0, side * Y, 0.2), rotate=(-90 * side, 0, 0))

    instrument_platform()

    # The main engine and thrusters underneath, the launch ring.
    cylinder(1.0, 0.12, mat("aluminium"), at=(0, 0, -Z - 0.12), caps=False)
    nozzle(0.3, 0.4, at=(0, 0, -Z - 0.02))
    for sx in (1, -1):
        for sy in (1, -1):
            nozzle(0.06, 0.08, at=(sx * (X - 0.08), sy * (Y - 0.08), -Z), rotate=(sy * 30, -sx * 30, 0))


def instrument_platform():
    """The instrument pointing platform on its arm on +X: L'LORRI, L'Ralph, L'TES."""
    strut((X, -0.2, 0.3), (X + 0.7, -0.2, 0.3), 0.14, mat("aluminium"))
    cylinder(0.3, 0.2, mat("black"), at=(X + 0.6, -0.2, 0.3), rotate=(0, 90, 0))
    deck = group("ipp", at=(X + 0.95, -0.2, 0.3), rotate=(0, 0, 0))
    tan = material("ipp-tan", "#b9a37a", metallic=0.2, roughness=0.55)
    box((0.45, 1.3, 0.6), tan, parent=deck, bevel=0.02)
    # L'LORRI: a long barrel with its baffle.
    cylinder(0.32, 0.6, material("lorri", "#3a3d55", metallic=0.3, roughness=0.5),
             at=(0.2, -0.45, 0.05), rotate=(0, 90, 0), parent=deck)
    baffle(0.3, 0.12, at=(0.8, -0.45, 0.05), rotate=(0, 90, 0), parent=deck)
    # L'Ralph: its square sunshade horn.
    box((0.35, 0.4, 0.4), mat("white"), at=(0.3, 0.42, 0.05), parent=deck)
    cylinder(0.32, 0.25, mat("silver"), at=(0.48, 0.42, 0.05), rotate=(0, 90, 0),
             top_diameter=0.55, parent=deck)
    # L'TES and the two terminal tracking cameras.
    box((0.08, 0.3, 0.3), mat("glass"), at=(0.25, 0.0, 0.0), parent=deck)
    for z in (0.18, 0.32):
        baffle(0.1, 0.1, at=(0.24, -0.15, z - 0.1), rotate=(0, 90, 0), parent=deck)


build()
export()
