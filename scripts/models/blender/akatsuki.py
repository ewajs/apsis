"""
Akatsuki (PLANET-C), JAXA's Venus Climate Orbiter, in orbit around Venus since 2015.

References:
- JAXA's CG, "Akatsuki CG01.png" (Wikimedia Commons): a box in pale green-gold blanket,
  two wings of two panels each held out on long booms, the cameras' white hoods on one
  face, the engine in a gold skirt underneath.
- "Akatsuki-1.jpg" (JAXA's scale model, Wikimedia Commons): the flat round high-gain
  antenna filling the top face, thrusters at the corners, the cameras' dark windows.
- Dimensions (Wikipedia; JAXA's "PLANET-C" pages): the bus 1.45 × 1.04 × 1.44 m; two
  arrays of about 1.4 m² each; a flat high-gain antenna; a 500 N engine; five cameras
  (IR1, IR2, UVI, LIR, LAC).

The arrays' span isn't published: from the CG, about 5.2 m (booms about 1 m long).
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, export, group, lathe, mat,
    nozzle, reset, solar_panel, strut,
)

BUS = (1.04, 1.45, 1.44)
X, Y, Z = (s / 2 for s in BUS)
BOOM = 1.0
PANEL = 0.84


def build():
    reset()
    blanket(box_shape(BUS), mat("gold-pale"), pillow=0.5, puff=0.02, seed=8)

    # The flat high-gain antenna on top: a white disc on a short ring.
    cylinder(0.98, 0.08, mat("aluminium"), at=(0, -0.1, Z), segments=48)
    cylinder(0.96, 0.03, mat("white"), at=(0, -0.1, Z + 0.08), segments=64)
    # A medium-gain horn and a low-gain antenna beside it.
    cylinder(0.12, 0.2, mat("white"), at=(0.3, 0.55, Z), top_diameter=0.2)
    cylinder(0.05, 0.25, mat("white"), at=(-0.35, 0.58, Z))

    cells = cells_material("akatsuki-cells", colour="#1a2b6e", gap="#3c4352", finger="#a9b2c4",
                           cell=(0.035, 0.06))
    for side in (1, -1):
        mount = group("wing", at=(0, side * Y, 0.05), rotate=(0, 0, 0 if side > 0 else 180))
        cylinder(0.14, 0.12, mat("black"), rotate=(-90, 0, 0), parent=mount)
        strut((0, 0.1, 0), (0, BOOM, 0), 0.06, mat("gold-pale"), parent=mount)
        frame = group("panels", at=(0, BOOM, 0), rotate=(0, 20, 0), parent=mount)
        for half in (-1, 1):
            solar_panel(PANEL, PANEL, cells, at=(half * (PANEL / 2 + 0.02), 0, 0), parent=frame)
        box((0.08, 0.08, 0.08), mat("aluminium"), at=(0, 0.02, -0.03), parent=frame)

    cameras()
    # Thrusters at the top and bottom corners.
    for sx in (1, -1):
        for sy in (1, -1):
            for sz in (1, -1):
                nozzle(0.05, 0.07, at=(sx * (X - 0.05), sy * (Y - 0.05), sz * (Z + 0.02)),
                       rotate=(0 if sz < 0 else 180, 0, 0))

    # The engine underneath, in its skirt of gold blanket, and the launch adapter ring.
    lathe([(0.32, 0), (0.42, -0.08), (0.42, -0.12)], [mat("gold"), mat("gold")],
          at=(0, 0, -Z), name="skirt")
    cylinder(0.84, 0.04, mat("aluminium"), at=(0, 0, -Z - 0.04), caps=False)
    nozzle(0.2, 0.3, at=(0, 0, -Z - 0.02), throat=0.35)


def cameras():
    """The five cameras on +X, the side that looks at Venus."""
    face = X + 0.02
    deck = group("cameras", at=(face, 0, 0))
    for (y, z, d, length) in ((-0.3, 0.35, 0.16, 0.18), (0.0, 0.42, 0.14, 0.16),
                              (0.3, 0.3, 0.18, 0.22)):
        box((0.18, d + 0.06, d + 0.06), mat("white"), at=(0.09, y, z), parent=deck)
        baffle(d, length, at=(0.18, y, z), rotate=(0, 90, 0), outer=mat("white"), parent=deck)
    # LIR and LAC: dark square windows.
    for y in (-0.15, 0.2):
        box((0.04, 0.2, 0.2), mat("black"), at=(0.02, y, -0.15), parent=deck)
        box((0.01, 0.15, 0.15), mat("glass"), at=(0.045, y, -0.15), parent=deck)
    # The star trackers, angled away from the Sun.
    for y in (-0.5, -0.32):
        baffle(0.1, 0.16, at=(0.02, y, -0.45), rotate=(0, 120, 0), parent=deck)


build()
export()
