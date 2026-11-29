"""
Solar Orbiter, ESA's (with NASA) Sun-watching probe, flying as close as 0.28 AU.

References:
- NASA/Ben Smegelsky, "Solar Orbiter spacecraft is prepared for encapsulation…"
  (Wikimedia Commons, 2020): the bus in black blanket, the heat shield on top
  overhanging it, the black high-gain dish on a side.
- ESA/Airbus, "Solar Orbiter STM" and "STM heat shield" (Commons): the shield's front of
  dark grey Solar Black in panels edged in silver tape, its feedthrough doors (round
  hatches with swinging lids) for the remote-sensing instruments.
- Dimensions (ESA's Solar Orbiter factsheet): the spacecraft 2.5 × 3.1 × 2.7 m, the
  heat shield 3.1 × 2.4 m; two arrays of three panels, 18 m across; a 1.1 m steerable
  high-gain antenna; a 4.4 m instrument boom; three 6.5 m RPW antennas.

Body frame (as Parker's): the heat shield on +Z, flown to the Sun (`pointing: sun`); the
arrays along ±Y; the high-gain dish on +X; the instrument boom out of the back (−Z).
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    baffle, blanket, box, box_shape, cells_material, cylinder, dish, export, group, mat,
    material, reset, sphere, strut, wing,
)

BUS = (2.2, 2.7, 2.3)
X, Y, Z = (s / 2 for s in BUS)
SHIELD = dict(x=2.4, y=3.1, standoff=0.3, thickness=0.12)
PANEL = dict(width=1.2, panel_length=2.12)


def build():
    reset()
    blanket(box_shape(BUS), mat("black-blanket"), pillow=0.7, puff=0.03, seed=13)
    heat_shield()

    # The arrays, three panels a wing, cells with strips of mirrors to shed heat, tilted
    # edge-on to the Sun a little, as they fly near perihelion.
    cells = cells_material("solo-cells", colour="#16285e", gap="#454b55", finger="#9aa4b4",
                           cell=(0.04, 0.07))
    for side in (1, -1):
        w = wing(3, PANEL["width"], PANEL["panel_length"], cells, gap=0.05, yoke=1.0,
                 at=(0, side * Y, 0.2), rotate=(0, 0, 0 if side > 0 else 180),
                 name=f"wing{side}", mirror_columns=((0.38, 0.5), (0.74, 0.86)))
        w.rotation_mode = "YXZ"
        w.rotation_euler = (0, math.radians(30 * side), math.radians(0 if side > 0 else 180))

    # The high-gain dish on its two-axis mast on +X, and the medium-gain antenna.
    strut((X, 0.4, 0.4), (X + 0.6, 0.4, 0.4), 0.12, mat("aluminium"))
    dish(1.1, 0.2, mat("black"), mat("black-blanket"), at=(X + 0.62, 0.4, 0.4), rotate=(0, 70, 0))
    cylinder(0.08, 0.5, mat("black"), at=(X + 0.7, 0.4, 0.4), rotate=(0, 70, 0))
    cylinder(0.3, 0.4, mat("silver"), at=(X, -0.9, -0.3), rotate=(0, 90, 0), top_diameter=0.4)

    # The instrument boom out of the back, with the magnetometers and the search coil.
    boom_root = (-0.5, -0.8, -Z)
    boom_end = (-0.5, -0.8, -Z - 4.4)
    strut(boom_root, boom_end, 0.07, mat("carbon"))
    for t in (0.55, 1.0):
        p = [a + (b - a) * t for a, b in zip(boom_root, boom_end)]
        box((0.14, 0.14, 0.14), mat("gold"), at=p, bevel=0.01)
    box((0.3, 0.3, 0.2), mat("silver"), at=(-0.5, -0.8, -Z - 0.1), bevel=0.02)
    # The three RPW antennas, from the shield's back corners and the boom side.
    for a, b in (((X, Y, Z - 0.2), (X + 3.2, Y + 5.6, Z + 0.4)),
                 ((-X, Y, Z - 0.2), (-X - 3.2, Y + 5.6, Z + 0.4)),
                 ((0.0, -Y, Z - 0.2), (0.0, -Y - 6.4, Z + 0.4))):
        strut(a, b, 0.025, mat("aluminium"))

    # Thrusters at the back corners, the launch ring at the back.
    cylinder(1.2, 0.12, mat("aluminium"), at=(0, 0, -Z - 0.12), caps=False)
    for sx in (1, -1):
        for sy in (1, -1):
            cylinder(0.06, 0.1, mat("engine"), at=(sx * (X - 0.1), sy * (Y - 0.1), -Z - 0.1))
    # Star trackers on the side, looking away from the Sun.
    for y in (0.9, 1.15):
        baffle(0.14, 0.22, at=(-X - 0.02, y, -0.4), rotate=(0, -120, 0))


def heat_shield():
    """
    The heat shield on +Z: a slab overhanging the bus on its standoffs, its front in
    Solar Black panels edged with silver tape, the feedthrough doors in it.
    """
    front = material("solar-black", "#36383b", roughness=0.9, normal="crinkle",
                     normal_strength=0.25)
    z0 = Z + SHIELD["standoff"]
    sx, sy, t = SHIELD["x"], SHIELD["y"], SHIELD["thickness"]
    box((sx, sy, t), front, at=(0, 0, z0 + t / 2), bevel=0.03)
    box((sx - 0.1, sy - 0.1, 0.06), mat("silver"), at=(0, 0, z0 - 0.03), bevel=0.01)
    # Silver tape along the panels' joins.
    tape = mat("silver")
    for x in (-0.4, 0.45):
        box((0.025, sy - 0.05, 0.006), tape, at=(x, 0, z0 + t + 0.002), bevel=0)
    for y in (-0.7, 0.6):
        box((sx - 0.05, 0.025, 0.006), tape, at=(0, y, z0 + t + 0.002), bevel=0)
    # The doors of the remote-sensing instruments' windows.
    lid = material("door", "#4a4c50", metallic=0.4, roughness=0.55)
    for (x, y, d) in ((-0.8, 1.0, 0.36), (-0.8, 0.25, 0.28), (-0.85, -0.45, 0.3),
                      (-0.75, -1.15, 0.42), (0.1, 1.15, 0.24), (0.8, -1.2, 0.22)):
        cylinder(d, 0.02, lid, at=(x, y, z0 + t), segments=32)
        box((d * 1.1, d * 0.5, 0.02), lid, at=(x + d * 0.35, y, z0 + t + 0.02), bevel=0.01,
            rotate=(0, 0, 20))
    # The standoffs between shield and bus.
    for i in (-1, 1):
        for j in (-1, 1):
            strut((i * (X - 0.2), j * (Y - 0.2), Z), (i * (X - 0.3), j * (Y - 0.3), z0), 0.05,
                  mat("titanium"))


build()
export()
