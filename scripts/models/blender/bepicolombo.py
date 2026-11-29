"""
BepiColombo as it flies in Mercury orbit before its two orbiters part (from November
2026): the transfer module gone, ESA's Mercury Planetary Orbiter (MPO) carries JAXA's
Mio inside its sunshield, MOSIF.

References:
- ESA's factsheet ("BepiColombo factsheet", esa.int) and its MPO pages
  (cosmos.esa.int/web/bepicolombo/mpo, sci.esa.int/web/bepicolombo/-/48872-spacecraft):
  the MPO's body 3.9 × 2.2 × 1.7 m with its radiator 3.7 m wide on one side, always
  away from the Sun; a single wing of three panels, 7.5 m deployed, a mix of cells and
  mirrors (70–30) to keep it below 200 °C; a steerable 1 m high-gain dish, the
  medium-gain antenna on its boom, the magnetometers on a 2.8 m boom; Mio 1.8 m across
  and 1.1 m high. Largest dimension: the body's length plus the wing, 3.9 + 7.5 m.
- ESA, "BepiColombo images antennas" (M-CAM selfies with the stack's diagram): the
  white high-temperature blanket, the dish's white front, MOSIF's gored white cone.
- JAXA's Mio drawings: an octagonal drum, its sides half cells, half mirrors.

The radiator faces −X: the app keeps the Sun on the +X side (`defaultAttitude`), so it
stays in shade as the real one does, and MOSIF with Mio sits on the sunward +X face.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, dish, export, group, lathe,
    mat, material, nozzle, prism_shape, reset, solar_panel, strut, wing,
)

# The MPO's body: thin along X (radiator to MOSIF), long along the wing's axis.
BUS = (1.7, 3.9, 2.2)
X, Y, Z = (s / 2 for s in BUS)
WING = dict(width=1.6, panel_length=1.95, panels=3, yoke=1.45)
# The wing's turn about its axis, off facing +Z: towards the Sun, but obliquely.
WING_TILT = 55
MIO = dict(radius=0.95, height=1.1)
MOSIF = dict(length=1.1, base=1.0, rim=1.22)


def build():
    reset()
    blanket(box_shape(BUS), mat("ceramic"), pillow=0.8, puff=0.03, seed=51)

    # The wing: cells with every third column a mirror, turned obliquely to the Sun.
    cells = cells_material("bepi-cells", colour="#1b2b66", gap="#30353f", finger="#8a96b4",
                           cell=(0.04, 0.07), seed=7)
    w = wing(WING["panels"], WING["width"], WING["panel_length"], cells, gap=0.05,
             yoke=WING["yoke"], at=(0, Y, 0),
             mirror_columns=[(0.4 + 0.53 * k, 0.53 + 0.53 * k) for k in range(3)])
    w.rotation_euler = (0, math.radians(WING_TILT), 0)

    radiator()
    sunshield_with_mio()

    # The high-gain dish on its two-axis mast, near the far end from the wing.
    strut((0, -1.3, Z), (0, -1.3, Z + 0.7), 0.12, mat("aluminium"))
    box((0.22, 0.22, 0.18), mat("black"), at=(0, -1.3, Z + 0.72))
    dish(1.0, 0.16, mat("white-paint"), mat("ceramic"), at=(0, -1.3, Z + 0.8))
    cylinder(0.12, 0.3, mat("white"), at=(0, -1.3, Z + 0.82))
    for k in range(3):
        a = math.radians(120 * k)
        strut((0.45 * math.cos(a), -1.3 + 0.45 * math.sin(a), Z + 0.94),
              (0, -1.3, Z + 1.14), 0.012, mat("white"))
    # The medium-gain antenna on its boom.
    strut((0.3, 0.9, Z), (0.3, 0.4, Z + 1.1), 0.07, mat("aluminium"))
    dish(0.8, 0.07, mat("white-paint"), mat("ceramic"), at=(0.3, 0.4, Z + 1.1),
         rotate=(-25, 0, 0))

    # The magnetometer boom, its sensors at the tip and 0.8 m in from it.
    strut((0, -1.55, -Z), (0, -1.55, -Z - 2.8), 0.06, mat("carbon"))
    for along in (2.8, 2.0):
        box((0.12, 0.12, 0.12), mat("ceramic"), at=(0, -1.55, -Z - along), bevel=0.01)
    # The underside: instruments' apertures (BELA, MERTIS, SIMBIO-SYS…), and thrusters.
    for x, y, d in ((-0.3, 0.2, 0.32), (0.35, 0.55, 0.22), (-0.35, 1.2, 0.26)):
        baffle(d, 0.18, at=(x, y, -Z), rotate=(180, 0, 0), outer=mat("ceramic"))
    for x in (0.6, -0.6):
        for y in (1.7, -1.7):
            nozzle(0.09, 0.14, at=(x, y, -Z - 0.01))


def radiator():
    """
    The MPO's radiator on −X: a white panel behind rows of slanted slats that keep
    Mercury's heat off it, and the star trackers' baffles at its edge.
    """
    face = -X - 0.03
    box((0.04, 3.7, 2.0), mat("white-paint"), at=(face, 0, 0), bevel=0.01)
    slats = 14
    for k in range(slats):
        box((0.16, 3.62, 0.012), mat("mirror"), at=(face - 0.08, 0, -0.93 + 1.86 * k / (slats - 1)),
            rotate=(0, -20, 0), bevel=0.0)
    for y in (1.2, 1.5, 1.8):
        baffle(0.16, 0.25, at=(face, y - 0.05, Z - 0.05), rotate=(0, -67, 0))


def sunshield_with_mio():
    """
    MOSIF and Mio on the MPO's +X face: a cone of white blanket, faceted like its gores,
    holding Mio, an octagonal drum whose sides are half solar cells (the outer half) and
    half mirrors, its antenna on its far deck. Built along +Z, then turned to +X.
    """
    root = group("mosif", at=(X, 0, 0), rotate=(0, 90, 0))
    # The cone: 16 gores, inside and out.
    lathe([(MOSIF["base"], 0), (MOSIF["rim"], MOSIF["length"]),
           (MOSIF["rim"] - 0.02, MOSIF["length"]), (MOSIF["base"] - 0.02, 0)],
          [mat("ceramic"), mat("ceramic"), mat("ceramic")], segments=16, parent=root,
          name="mosif-cone", sharp_deg=15)
    for z, r in ((0, MOSIF["base"]), (MOSIF["length"], MOSIF["rim"])):
        lathe([(r + 0.03, z - 0.03), (r + 0.03, z + 0.03), (r - 0.03, z + 0.03), (r - 0.03, z - 0.03),
               (r + 0.03, z - 0.03)], [mat("aluminium")] * 4, segments=48, parent=root,
              name="hoop")
    # Mio: its drum, sides of mirrors below and cells above.
    bottom = MOSIF["length"] * 0.35
    top = bottom + MIO["height"]
    blanket(prism_shape(8, MIO["radius"] * 0.96, MIO["height"]), mat("ceramic"), pillow=0.6,
            puff=0.015, seed=9, at=(0, 0, bottom + MIO["height"] / 2), parent=root)
    cells = cells_material("mio-cells", colour="#1c2a5e", gap="#30353f", finger="#8a96b4",
                           cell=(0.04, 0.06), seed=11)
    apothem = MIO["radius"] * math.cos(math.pi / 8) + 0.01
    side = 2 * MIO["radius"] * math.sin(math.pi / 8) - 0.04
    half = MIO["height"] / 2 - 0.02
    for k in range(8):
        angle = math.degrees((k + 0.5) * math.pi / 4)
        face = group("mio-face", rotate=(0, 0, angle), parent=root)
        # Panels stand up the drum's side, facing out along the face's +X.
        solar_panel(side, half, cells, at=(apothem, 0, bottom + 0.01), rotate=(90, 0, 90),
                    parent=face, mirror_columns=[(0, side)])
        solar_panel(side, half, cells, at=(apothem, 0, bottom + half + 0.03), rotate=(90, 0, 90),
                    parent=face)
    # Its despun antenna on the far deck.
    strut((0, 0, top), (0, 0, top + 0.32), 0.16, mat("aluminium"), parent=root)
    dish(0.6, 0.06, mat("white-paint"), mat("ceramic"), at=(0, 0, top + 0.3), parent=root)


build()
export()
