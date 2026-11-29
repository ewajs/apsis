"""
Hera, ESA's planetary-defence probe to Didymos and Dimorphos (OHB), launched 2024.

References:
- ESA, "Hera spacecraft design.jpg" (Wikimedia Commons): a box with its 1.13 m dish on
  one face, the instruments (AFC cameras, TIRI, HyperScout-H, PALT, the CubeSats'
  dispensers) on the face beside it, two wings of three panels on V-shaped yokes.
- ESA/Science Office, "Hera in orbit.jpg": the box in gold blanket, deep blue panels.
- Dimensions (ESA's Hera pages and fact sheet): the body about 1.6 × 1.6 × 1.7 m; the
  arrays about 11.5 m across; a 1.13 m high-gain antenna.

Body frame: +Z out of the dish, the instruments on +X, the arrays along ±Y. The CubeSats,
Milani and Juventas, are in their dispensers.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, dish, export, group, mat,
    material, nozzle, reset, strut, wing,
)

BUS = (1.6, 1.6, 1.7)
X, Y, Z = (s / 2 for s in BUS)
PANEL = dict(width=1.35, panel_length=1.28)


def build():
    reset()
    blanket(box_shape(BUS), mat("gold"), pillow=0.55, puff=0.025, seed=41)

    # The 1.13 m dish on +Z on a short pedestal, with its feed on a tripod.
    cylinder(0.4, 0.12, mat("gold"), at=(0, 0, Z))
    dish(1.13, 0.2, mat("white-paint"), mat("gold"), at=(0, 0, Z + 0.12))
    cylinder(0.12, 0.08, mat("white-paint"), at=(0, 0, Z + 0.55))
    for k in range(3):
        a = math.radians(90 + 120 * k)
        strut((0.5 * math.cos(a), 0.5 * math.sin(a), Z + 0.12 + 0.16),
              (0.05 * math.cos(a), 0.05 * math.sin(a), Z + 0.56), 0.015, mat("white"))

    # The arrays, three panels a wing, on V yokes.
    cells = cells_material("hera-cells", colour="#1c2e7a", gap="#2a3140", finger="#7d8db8",
                           cell=(0.04, 0.07), seed=27)
    for side in (1, -1):
        wing(3, PANEL["width"], PANEL["panel_length"], cells, gap=0.05, yoke=0.75,
             at=(0, side * Y, 0), rotate=(0, 0, 0 if side > 0 else 180), name=f"wing{side}")

    instruments()
    # Thrusters at the corners, the launch ring underneath.
    for sx in (1, -1):
        for sy in (1, -1):
            nozzle(0.06, 0.08, at=(sx * (X - 0.07), sy * (Y - 0.07), -Z), rotate=(sy * 30, -sx * 30, 0))
    cylinder(1.0, 0.12, mat("aluminium"), at=(0, 0, -Z - 0.12), caps=False)
    nozzle(0.2, 0.25, at=(0, 0, -Z - 0.02))


def instruments():
    """The instrument deck on +X, as ESA's design drawing has it."""
    deck = group("deck", at=(X + 0.01, 0, 0), rotate=(0, 90, 0))
    # Two AFC cameras and TIRI, looking out along +X.
    for (u, v) in ((-0.45, 0.45), (-0.45, 0.2)):
        cylinder(0.14, 0.2, mat("silver"), at=(u, v, 0), parent=deck)
        baffle(0.12, 0.08, at=(u, v, 0.2), parent=deck)
    box((0.24, 0.2, 0.22), mat("black-blanket"), at=(-0.2, 0.42, 0.11), parent=deck)
    baffle(0.1, 0.06, at=(-0.2, 0.42, 0.22), parent=deck)
    # HyperScout-H and PALT, the laser altimeter.
    box((0.22, 0.18, 0.2), mat("silver"), at=(-0.5, -0.4, 0.1), parent=deck)
    box((0.12, 0.1, 0.01), mat("glass"), at=(-0.5, -0.4, 0.205), parent=deck)
    cylinder(0.1, 0.35, mat("aluminium"), at=(0.0, -0.05, 0), parent=deck)
    cylinder(0.08, 0.01, mat("glass"), at=(0.0, -0.05, 0.35), parent=deck)
    # The CubeSats' dispensers, Milani and Juventas.
    for (u, v) in ((-0.45, -0.05), (0.35, 0.35)):
        box((0.3, 0.3, 0.12), mat("aluminium"), at=(u, v, 0.06), parent=deck, bevel=0.01)
        box((0.24, 0.24, 0.005), mat("black"), at=(u, v, 0.125), parent=deck, bevel=0)


build()
export()
