"""
Hayabusa2, JAXA's asteroid sample-return craft (Ryugu, 2018–2019; now on to 1998 KY26).

References:
- JAXA's renders, "Hayabusa2 front view.jpg" and "はやぶさ2.jpg" (Wikimedia Commons,
  JAXA/Akihiro Ikeshita): a box in pale gold blanket with black panels, two flat
  high-gain antennas side by side on top, two wings of three panels on long yokes, the
  sampler horn below, the re-entry capsule's gold dome on one face.
- NASA's diagram, "20190605 hayabusa-diagram-tpr-01.png": the star trackers' pair at
  the top edge, the capsule, the horn, the cameras and the small landers on the bottom.
- Dimensions (JAXA, hayabusa2.jaxa.jp): the body 1 × 1.6 × 1.25 m, 6 m across the
  arrays; four μ10 ion engines on one face.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, dish, export, group, lathe,
    mat, material, nozzle, reset, sphere, strut, wing,
)

BUS = (1.0, 1.6, 1.25)
X, Y, Z = (s / 2 for s in BUS)
PANEL = dict(width=1.3, panel_length=0.52)


def build():
    reset()
    blanket(box_shape(BUS), mat("gold-pale"), pillow=0.45, puff=0.02, seed=5)
    # Black radiator panels let into the blanket on the sides.
    for sx in (1, -1):
        for k, (y, z) in enumerate([(-0.42, 0.25), (0.4, -0.15), (-0.35, -0.35)]):
            box((0.02, 0.42, 0.34), mat("black"), at=(sx * (X + 0.03), y, z), bevel=0.004)

    # Two flat high-gain antennas on top, X band and Ka band, in silver covers.
    for y, d in ((-0.4, 0.92), (0.42, 0.84)):
        cylinder(0.12, 0.12, mat("aluminium"), at=(0.02, y, Z))
        disc = cylinder(d, 0.05, mat("silver"), at=(0.02, y, Z + 0.12), segments=48)
        cylinder(d * 1.02, 0.015, mat("black"), at=(0.02, y, Z + 0.118), segments=48)
    # The medium-gain dish at a corner, and the star trackers' pair at the top edge.
    dish(0.28, 0.06, mat("white-paint"), at=(-0.36, 0.72, Z + 0.05), rotate=(-20, 0, 0))
    for y in (-0.12, 0.1):
        baffle(0.13, 0.22, at=(X - 0.05, y, Z + 0.04), rotate=(0, 55, 0), outer=mat("copper"))

    # The arrays: three panels a wing on long yokes.
    cells = cells_material("hayabusa2-cells", colour="#141c38", gap="#3a3f47", finger="#8f97a2",
                           cell=(0.04, 0.06))
    for side in (1, -1):
        wing(3, PANEL["width"], PANEL["panel_length"], cells, gap=0.04, yoke=0.55,
             at=(0, side * Y, 0.05), rotate=(0, 0, 0 if side > 0 else 180), name=f"wing{side}")

    # The re-entry capsule on +X, a gold dome in its ring.
    cylinder(0.5, 0.06, mat("black"), at=(X + 0.02, 0.1, 0.05), rotate=(0, 90, 0))
    lathe([(0, 0.2), (0.12, 0.19), (0.2, 0.12), (0.22, 0.02), (0.22, 0)],
          [mat("gold")] * 4, at=(X + 0.06, 0.1, 0.05), rotate=(0, 90, 0), name="capsule")

    # The ion engines on −X: four grids on a gimballed plate, with neutralisers.
    plate = group("ion-engines", at=(-X - 0.05, 0.0, -0.05), rotate=(0, -90, 0))
    box((0.55, 0.55, 0.06), mat("aluminium"), parent=plate, bevel=0.01)
    for i in (-1, 1):
        for j in (-1, 1):
            cylinder(0.2, 0.1, mat("engine"), at=(i * 0.14, j * 0.14, 0.03), parent=plate)
            cylinder(0.16, 0.002, mat("black"), at=(i * 0.14, j * 0.14, 0.13), parent=plate)
            cylinder(0.04, 0.12, mat("aluminium"), at=(i * 0.24, j * 0.04, 0.03), parent=plate)
    # Chemical thrusters on the lower corners, firing down and out.
    for sx in (1, -1):
        for sy in (1, -1):
            nozzle(0.06, 0.08, at=(sx * (X - 0.06), sy * (Y - 0.06), -Z), rotate=(sy * 35, -sx * 35, 0))

    bottom()


def bottom():
    """The sampler horn below, the cameras and the small landers around it."""
    # The horn: a corrugated tube with a cone at its mouth.
    corrugations = []
    for k in range(16):
        z = -0.06 * k
        corrugations += [(0.11, z), (0.125, z - 0.03)]
    corrugations.append((0.11, -0.96))
    horn = lathe(corrugations, [mat("black-blanket")] * (len(corrugations) - 1),
                 at=(0.15, 0.05, -Z), name="horn")
    lathe([(0.11, 0), (0.17, -0.12), (0.17, -0.14), (0.0, -0.14)],
          [mat("aluminium")] * 3, at=(0.15, 0.05, -Z - 0.96), name="horn-mouth")
    # The optical navigation cameras (one telescope, two wide), the laser altimeter.
    baffle(0.12, 0.12, at=(-0.25, -0.4, -Z), rotate=(180, 0, 0), outer=mat("silver"))
    baffle(0.08, 0.06, at=(-0.25, -0.2, -Z), rotate=(180, 0, 0))
    box((0.24, 0.24, 0.16), mat("gold"), at=(-0.25, 0.45, -Z - 0.08), bevel=0.01)
    cylinder(0.16, 0.06, mat("glass"), at=(-0.25, 0.45, -Z - 0.18))
    # The impactor (SCI) and a lander's case, and the target markers.
    cylinder(0.3, 0.2, mat("gold"), at=(0.25, -0.45, -Z - 0.2))
    box((0.3, 0.28, 0.14), mat("silver"), at=(-0.05, 0.6, -Z - 0.07), bevel=0.01)
    for k in range(3):
        sphere(0.1, mat("silver"), at=(0.36, 0.3 + 0.12 * k, -Z - 0.05))


build()
export()
