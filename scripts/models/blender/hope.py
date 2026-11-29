"""
Hope, the Emirates Mars Mission's orbiter (MBRSC with CU-LASP, ASU and UC Berkeley).

References:
- Photo, the spacecraft with its arrays deployed before shipment (MBRSC/CU-LASP,
  eurekalert.org/multimedia/710084): the black dish, two wings of two panels, gold
  blanket all over.
- Render, Wikipedia's "Mars Hope Probe.png" (MBRSC): a cuboid bus with chamfered edges,
  the wings at its top edges with the cells facing the dish's way, the instruments on
  one side, a mast at a back corner.
- Dimensions (Wikipedia; UNOOSA 2020 "EMM" presentation; Amiri et al. 2022, Space
  Science Reviews 218:4): 2.37 m wide, 2.90 m tall with the dish; 7.9 m across the
  deployed arrays (1800 W, fixed); a 1.85 m high-gain dish; six 120 N thrusters, eight
  5 N RCS thrusters; EXI, EMIRS and EMUS on the instrument deck.

The arrays are fixed and face the same way as the dish: near Mars, Earth and the Sun
stand close in the sky. The instrument deck is put on +X, the side the app lights.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, cells_material, chamfered_box_shape, cylinder, dish, export, group, mat,
    nozzle, reset, strut, wing,
)

BUS = (2.37, 2.37, 2.05)
TOP = BUS[2] / 2
DISH = dict(diameter=1.85, depth=0.33)
PANEL = dict(width=1.55, panel_length=1.27)


def build():
    reset()
    blanket(chamfered_box_shape(BUS, 0.22), mat("gold"), pillow=1.0, puff=0.04, seed=11)

    # The high-gain dish on its pedestal, with the feed and its subreflector on struts.
    cylinder(0.7, 0.16, mat("gold"), at=(0, 0, TOP))
    base = TOP + 0.16
    dish(DISH["diameter"], DISH["depth"], mat("black"), mat("black-blanket"), at=(0, 0, base))
    cylinder(0.14, 0.62, mat("black"), at=(0, 0, base + 0.05), top_diameter=0.09)
    cylinder(0.32, 0.03, mat("black"), at=(0, 0, base + 0.67))
    for k in range(4):
        import math

        a = math.radians(45 + 90 * k)
        r = 0.78
        strut((r * math.cos(a), r * math.sin(a), base + DISH["depth"] * 0.72),
              (0.12 * math.cos(a), 0.12 * math.sin(a), base + 0.67), 0.018, mat("black"))

    # Two fixed wings at the top edges, cells facing +Z with the dish.
    cells = cells_material("hope-cells", colour="#22397a", cell=(0.04, 0.07))
    for side in (1, -1):
        wing(2, PANEL["width"], PANEL["panel_length"], cells, gap=0.04, yoke=0.18,
             at=(0, side * BUS[1] / 2, TOP - 0.05), rotate=(0, 0, 0 if side > 0 else 180),
             name=f"wing{side}")

    instrument_deck()

    # A mast at the back corner: star trackers and a low-gain antenna on top.
    box((0.32, 0.32, 0.75), mat("gold"), at=(-BUS[0] / 2 + 0.3, -BUS[1] / 2 + 0.3, TOP + 0.37))
    baffle(0.14, 0.22, at=(-BUS[0] / 2 + 0.3, -BUS[1] / 2 + 0.3, TOP + 0.75), rotate=(25, -20, 0))
    cylinder(0.05, 0.25, mat("white"), at=(-BUS[0] / 2 + 0.3, -BUS[1] / 2 + 0.42, TOP + 0.75))

    # Underneath: the launch adapter ring and the six main thrusters around it.
    cylinder(1.2, 0.12, mat("aluminium"), at=(0, 0, -TOP - 0.12), caps=False)
    cylinder(1.16, 0.12, mat("black"), at=(0, 0, -TOP - 0.119), caps=False)
    import math

    for k in range(6):
        a = math.radians(30 + 60 * k)
        nozzle(0.13, 0.2, at=(0.85 * math.cos(a), 0.85 * math.sin(a), -TOP - 0.02))
    # RCS thrusters in pairs on the lower corners.
    for sx in (1, -1):
        for sy in (1, -1):
            nozzle(0.05, 0.07, at=(sx * 1.08, sy * 1.08, -TOP + 0.1), rotate=(sy * 50, -sx * 50, 0))


def instrument_deck():
    """EXI, EMIRS and EMUS on the +X face, with the star trackers' baffles."""
    face = BUS[0] / 2 + 0.04
    deck = group("deck", at=(face, 0, 0))
    # EMIRS: a big box with its scanning mirror's round port.
    box((0.35, 0.5, 0.45), mat("silver"), at=(0.17, 0.35, -0.15), parent=deck)
    cylinder(0.24, 0.12, mat("black"), at=(0.33, 0.35, -0.08), rotate=(0, 90, 0), parent=deck)
    # EXI: the camera, its two lenses in baffles.
    box((0.28, 0.32, 0.3), mat("black-blanket"), at=(0.14, -0.3, 0.1), parent=deck)
    baffle(0.11, 0.16, at=(0.28, -0.36, 0.14), rotate=(0, 90, 0), parent=deck)
    baffle(0.11, 0.16, at=(0.28, -0.24, 0.14), rotate=(0, 90, 0), parent=deck)
    # EMUS: the ultraviolet spectrograph, a long box with its slit's hood.
    box((0.3, 0.32, 0.62), mat("white"), at=(0.15, -0.3, -0.42), parent=deck)
    box((0.14, 0.18, 0.1), mat("black"), at=(0.33, -0.3, -0.62), parent=deck)
    # Star trackers looking out at an angle.
    for y in (0.8, 0.55):
        baffle(0.12, 0.2, at=(0.05, y, 0.55), rotate=(-30, 70, 0), parent=deck)


build()
export()
