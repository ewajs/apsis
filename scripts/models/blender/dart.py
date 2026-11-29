"""
DART, NASA's Double Asteroid Redirection Test (APL), which struck Dimorphos on
26 September 2022.

References:
- NASA/JHUAPL renders, "DART spacecraft model 2.png" and "Pd-dart-spacecraft-with-rosa.png"
  (Wikimedia Commons): a box in gold blanket between two long roll-out arrays (ROSA),
  blankets of cells between two silver booms with a roller at the tip; DRACO, the camera,
  looking out of one face; the flat radial-slot antenna on another.
- NASA's printable model, "Double Asteroid Redirection Test (DART).stl"
  (science.nasa.gov 3D resources), for proportions.
- Dimensions (NASA's DART press kit): the bus about 1.2 × 1.3 × 1.3 m; each array
  8.6 m long and 2.4 m wide, about 19 m across; the high-gain antenna a 0.6 m flat
  radial line slot array; the NEXT-C ion engine.

Body frame: +Z out of the flat antenna, DRACO on +X (the way it flew into Dimorphos), the
ion engine on −X, the arrays along ±Y.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, export, group, mat, material,
    nozzle, reset, solar_panel, strut,
)

BUS = (1.2, 1.3, 1.3)
X, Y, Z = (s / 2 for s in BUS)
ROSA = dict(length=8.6, width=2.4, root=0.45)


def rosa(cells, side):
    """A roll-out array along ±Y: a blanket of cells between two booms, the roller at its tip."""
    wing = group("rosa", at=(0, side * Y, 0), rotate=(0, 0, 0 if side > 0 else 180))
    L, W, r = ROSA["length"], ROSA["width"], ROSA["root"]
    # The blanket, in segments of cells.
    segments = 6
    seg = (L - 0.2) / segments
    for k in range(segments):
        solar_panel(W - 0.12, seg - 0.03, cells, thickness=0.008, frame=0.03,
                    at=(0, r + 0.1 + k * seg, 0), parent=wing, back=mat("flex-back"))
    # The booms along its edges, the roller at its tip, the yoke at its root.
    for edge in (-1, 1):
        strut((edge * W / 2, r, 0), (edge * W / 2, r + L, 0), 0.07, mat("aluminium"), parent=wing)
        strut((0, 0.1, 0), (edge * W * 0.28, r, 0), 0.05, mat("aluminium"), parent=wing)
    cylinder(0.14, W + 0.1, mat("aluminium"), at=(-(W + 0.1) / 2, r + L, 0), rotate=(0, 90, 0),
             parent=wing)
    box((W + 0.05, 0.12, 0.12), mat("black"), at=(0, r, 0), parent=wing, bevel=0.01)
    cylinder(0.16, 0.12, mat("black"), rotate=(-90, 0, 0), parent=wing)
    return wing


def build():
    reset()
    blanket(box_shape(BUS), mat("gold"), pillow=0.45, puff=0.02, seed=31)

    # The flat radial line slot antenna on +Z.
    cylinder(0.64, 0.05, mat("aluminium"), at=(0, 0.1, Z), segments=48)
    cylinder(0.6, 0.012, material("rlsa", "#2b2c30", metallic=0.5, roughness=0.4),
             at=(0, 0.1, Z + 0.05), segments=48)

    # DRACO, the camera, on +X: a telescope in its baffle; star trackers beside it.
    cylinder(0.26, 0.35, mat("black-blanket"), at=(X, 0.1, 0.2), rotate=(0, 90, 0))
    baffle(0.24, 0.16, at=(X + 0.35, 0.1, 0.2), rotate=(0, 90, 0))
    for y in (-0.35, -0.5):
        baffle(0.1, 0.15, at=(X, y, 0.45), rotate=(0, 60, 0))

    # The NEXT-C ion engine on −X, in its gimbal ring, and the hydrazine thrusters.
    cylinder(0.5, 0.15, mat("aluminium"), at=(-X, 0, -0.1), rotate=(0, -90, 0))
    cylinder(0.42, 0.2, mat("engine"), at=(-X - 0.15, 0, -0.1), rotate=(0, -90, 0))
    cylinder(0.36, 0.005, mat("black"), at=(-X - 0.35, 0, -0.1), rotate=(0, -90, 0))
    for sy in (1, -1):
        for sz in (1, -1):
            nozzle(0.05, 0.07, at=(-X + 0.05, sy * (Y - 0.08), sz * (Z - 0.08)),
                   rotate=(sz * 0 + (180 if sz > 0 else 0), 0, 0))

    cells = cells_material("dart-cells", colour="#1a2550", gap="#c4a040", finger="#7f8aa5",
                           cell=(0.04, 0.07), seed=23)
    for side in (1, -1):
        rosa(cells, side)

    # The launch ring underneath.
    cylinder(0.8, 0.1, mat("aluminium"), at=(0, 0, -Z - 0.1), caps=False)


build()
export()
