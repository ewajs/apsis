"""
NASA's Psyche spacecraft (JPL, Maxar), on its way to the asteroid Psyche (arrival 2029).

References:
- JPL's press kit (jpl.nasa.gov/press-kits/psyche, "The Spacecraft"): a box bus 2.2 m
  wide by 2.4 m deep, 4.9 m tall with the 2 m booms of the magnetometers and the
  gamma-ray and neutron spectrometer; two cross-shaped wings of five panels, each 11.3
  by 7.3 m, from opposite sides (24.76 m in all); the 2 m fixed high-gain dish, the
  laser-communications telescope (DSOC) beside it; four Hall-effect thrusters.
- NASA/JPL-Caltech/ASU, "Psyche Mission Psyche Spacecraft.png" (Wikimedia Commons): the
  bus and the dish in silver blanket, violet cells, the wings on long V yokes.
- "Psyche-spacecraft-diagram.png" (NASA/JPL): the dish on the top deck, the booms'
  tower, the thrusters in pairs on the bottom.

Here the bus stands along X: the instrument deck at +X, the thrusters at −X, the dish
on +Z.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, dish, export, group, mat,
    material, reset, solar_panel, strut,
)

BUS = (2.9, 2.2, 2.4)
X, Y, Z = (s / 2 for s in BUS)
WING = dict(length=11.3, width=7.3)
GAP = 0.05
PANEL_W = (WING["width"] - 2 * GAP) / 3
PANEL_L = 2.6
YOKE = WING["length"] - 3 * PANEL_L - 2 * GAP


def cross_wing(cells, side):
    """A wing along ±Y: a long V yoke, three panels in a row and two beside the middle one."""
    wing = group("wing", at=(0, side * Y, 0), rotate=(0, 0, 0 if side > 0 else 180))
    step = PANEL_L + GAP
    for across, along in ((0, 0), (0, 1), (0, 2), (1, 1), (-1, 1)):
        solar_panel(PANEL_W, PANEL_L, cells, at=(across * (PANEL_W + GAP), YOKE + along * step, 0),
                    parent=wing, name="panel")
    for edge in (-1, 1):
        strut((edge * 0.4, 0.05, 0), (edge * PANEL_W * 0.45, YOKE, -0.02), 0.06, mat("aluminium"),
              parent=wing)
    strut((-PANEL_W * 0.45, YOKE, -0.02), (PANEL_W * 0.45, YOKE, -0.02), 0.05, mat("aluminium"),
          parent=wing)
    cylinder(0.2, 0.15, mat("black"), rotate=(-90, 0, 0), parent=wing)
    return wing


def build():
    reset()
    blanket(box_shape(BUS), mat("silver"), pillow=0.7, puff=0.03, seed=61)
    cells = cells_material("psyche-cells", colour="#2c2a72", gap="#3a2c3a", finger="#8f7d9a",
                           cell=(0.04, 0.07), seed=29)
    for side in (1, -1):
        cross_wing(cells, side)

    # The 2 m dish on +Z under its silver cover, and DSOC's telescope in its sunshade.
    cylinder(0.3, 0.12, mat("aluminium"), at=(0.35, 0, Z))
    dish(2.0, 0.36, mat("silver"), mat("silver"), at=(0.35, 0, Z + 0.12))
    cylinder(0.42, 0.9, mat("silver"), at=(-1.05, 0.6, Z))
    cylinder(0.3, 0.02, mat("glass"), at=(-1.05, 0.6, Z + 0.9))

    # The thrusters, in two pairs on gimballed plates at the bottom, firing along −X.
    for z in (0.55, -0.55):
        box((0.06, 0.9, 0.5), mat("aluminium"), at=(-X - 0.03, 0, z))
        for y in (0.22, -0.22):
            hall = group("hall", at=(-X - 0.06, y, z), rotate=(0, -90, 0))
            cylinder(0.3, 0.12, mat("engine"), parent=hall)
            cylinder(0.24, 0.005, mat("black"), at=(0, 0, 0.12), parent=hall)
            cylinder(0.12, 0.01, mat("aluminium"), at=(0, 0, 0.122), parent=hall)
            cylinder(0.05, 0.14, mat("aluminium"), at=(0.2, 0, 0.0), parent=hall)

    # The booms on the deck: magnetometers (two, one at the tip and one part way), and
    # the gamma-ray and neutron spectrometer at the tip of the other.
    strut((X, -0.55, -0.7), (X + 2.0, -0.55, -0.7), 0.06, mat("carbon"))
    for along in (2.0, 1.25):
        box((0.14, 0.14, 0.14), mat("white"), at=(X + along, -0.55, -0.7), bevel=0.01)
    strut((X, 0.55, -0.7), (X + 1.7, 0.55, -0.7), 0.09, mat("carbon"))
    cylinder(0.28, 0.4, mat("gold"), at=(X + 1.45, 0.55, -0.7), rotate=(0, 90, 0))
    # The pair of imagers on the deck.
    for y in (0.25, -0.25):
        cylinder(0.18, 0.35, mat("white"), at=(X, y, 0.6), rotate=(0, 90, 0))
        baffle(0.12, 0.08, at=(X + 0.35, y, 0.6), rotate=(0, 90, 0))


build()
export()
