"""
Tiangong, China's space station, as completed in November 2022: the Tianhe core module
with the Wentian and Mengtian laboratories on its node's side ports, in a T.

References:
- Wikipedia, "Tiangong space station": Tianhe 16.6 m long, 4.2 m across; Wentian and
  Mengtian 17.9 m long, 4.2 m across, on the node's starboard and port ports; the
  station 55.6 m by 39 m; each module with two steerable flexible arrays (gallium
  arsenide).
- "Chinese Tiangong Space Station.jpg" (render, Wikimedia Commons) and
  "Tiangong Space Station config 2022 EN.jpg" (configuration graph): the labs' arrays on
  masts at their outer ends, two blankets a wing, dark with an orange grid and orange
  end boxes; Tianhe's smaller wings along the labs' axis on its big section; the robotic
  arm on Tianhe.
- "Rear view of Tiangong Space Station.jpg" (CMSA, from Tianzhou before docking): white
  modules, the node in the middle with a Shenzhou on its nadir port, the labs' wings
  running up and down from their ends.

Body frame (as the ISS's): +Z to nadir, toward Earth (the node's nadir port), +Y along
the labs (Wentian at +Y, Mengtian at −Y), Tianhe running aft along −X from the node.
Visiting craft (Shenzhou, Tianzhou) are left out: they come and go.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import (  # noqa: E402
    blanket, box, cells_material, cylinder, dish, export, flexible_wing, group, mat,
    material, prism_shape, reset, sphere, strut,
)

NODE_R = 1.4
# Tianhe aft of the node along −X: (start, end, diameter) of each stretch.
TIANHE = [(-1.35, -5.6, 2.8), (-6.4, -12.6, 4.2), (-12.6, -15.0, 3.6)]
# A lab out along +Y from the node: its big section, then its smaller far end.
LAB = [(1.35, 10.6, 4.2), (11.4, 17.4, 3.1)]
# Each lab wing: how far the blankets start from the lab's axis, their length, width.
LAB_WING = dict(offset=4.0, length=23.6, width=5.0)
TIANHE_WING = dict(offset=2.6, length=11.0, width=3.4)


def segment(x0, x1, diameter, axis, seed, material_name="ceramic"):
    """
    One stretch of a module's hull along `axis` ('x' or 'y') between x0 and x1, in white
    blanket, with a dark ring where it meets the next.
    """
    length = abs(x1 - x0)
    middle = (x0 + x1) / 2
    shape = prism_shape(20, diameter / 2, length)
    turn = (0, 90, 0) if axis == "x" else (90, 0, 0)
    at = (middle, 0, 0) if axis == "x" else (0, middle, 0)
    blanket(shape, mat(material_name), pillow=1.6, puff=0.03, seed=seed, at=at, rotate=turn)
    for end in (x0, x1):
        ring_at = (end, 0, 0) if axis == "x" else (0, end, 0)
        sign = 1 if (end == x1) == (x1 > x0) else -1
        cylinder(diameter * 1.01, 0.12, mat("aluminium"), at=ring_at,
                 rotate=(0, 90 * sign, 0) if axis == "x" else (-90 * sign, 0, 0))


def cone(x0, x1, d0, d1, axis):
    """A conical step between two stretches of different diameter."""
    turn = (0, 90 if x1 > x0 else -90, 0) if axis == "x" else (-90 if x1 > x0 else 90, 0, 0)
    at = (x0, 0, 0) if axis == "x" else (0, x0, 0)
    cylinder(d0, abs(x1 - x0), mat("ceramic"), at=at, rotate=turn, top_diameter=d1, segments=24)


def docking_port(at, rotate, diameter=1.3):
    """A docking ring with its guide petals, looking out along the parent's +Z."""
    port = group("port", at=at, rotate=rotate)
    cylinder(diameter, 0.45, mat("silver"), parent=port)
    cylinder(diameter * 0.8, 0.12, mat("aluminium"), at=(0, 0, 0.45), parent=port)
    for k in range(3):
        a = math.radians(120 * k)
        box((0.32, 0.06, 0.3), mat("aluminium"), parent=port,
            at=(math.cos(a) * diameter * 0.38, math.sin(a) * diameter * 0.38, 0.62),
            rotate=(0, 0, math.degrees(a) + 90))
    return port


def lab_wing(cells, lab_end, side, turn):
    """A lab's wing on its mast, up (side −1, toward zenith) or down (+1, nadir)."""
    mount = group("lab-wing-mount", at=(0, lab_end, 0))
    # The mast from the lab's end, and the drive the wing turns on.
    cylinder(0.5, LAB_WING["offset"], mat("aluminium"), rotate=(0 if side > 0 else 180, 0, 0),
             parent=mount, segments=16)
    cylinder(0.75, 0.6, mat("white"), at=(0, 0, side * LAB_WING["offset"] * 0.6),
             rotate=(0 if side > 0 else 180, 0, 0), parent=mount)
    wing = flexible_wing(LAB_WING["width"], LAB_WING["length"], cells, mast=0.12,
                         at=(0, 0, side * LAB_WING["offset"]), parent=mount)
    # Out along ±Z, and turned about its own mast toward the Sun.
    wing.rotation_mode = "YXZ"
    wing.rotation_euler = (math.radians(side * 90), math.radians(turn), 0)
    end_boxes(wing, LAB_WING["width"], LAB_WING["length"])
    return mount


def end_boxes(wing, width, length):
    """The orange boxes at a flexible wing's root and tip, and the grey tensioning band."""
    orange = material("tiangong-orange", "#d4561d", roughness=0.55)
    for y in (0.0, length):
        box((width + 0.1, 0.28, 0.22), orange, at=(0, y, 0), parent=wing, bevel=0.02)
    for y in (length * 0.36,):
        for half in (-1, 1):
            box((width / 2 - 0.2, 0.7, 0.03), material("tiangong-grey", "#8b8e92", roughness=0.6),
                at=(half * width / 4, y, 0.004), parent=wing, bevel=0.0)


def build():
    reset()
    cells = cells_material("tiangong-cells", colour="#3b1f16", gap="#b8541f", finger="#7a3a1c",
                           cell=(0.62, 0.62), across=4, down=4, seed=9)

    # The node: a sphere with ports forward (+X), to nadir (+Z) and zenith (−Z).
    sphere(NODE_R * 2.05, mat("ceramic"))
    docking_port((NODE_R, 0, 0), (0, 90, 0))
    docking_port((0, 0, NODE_R), (0, 0, 0))
    docking_port((0, 0, -NODE_R), (180, 0, 0))

    # Tianhe, aft along −X.
    for k, (x0, x1, d) in enumerate(TIANHE):
        segment(x0, x1, d, "x", seed=20 + k)
    cone(-5.6, -6.4, 2.8, 4.2, "x")
    docking_port((-15.0, 0, 0), (0, -90, 0), diameter=1.1)
    # Its radiators along the big section's sides, its dish, its arm.
    for side in (1, -1):
        box((5.0, 0.06, 1.4), mat("white-paint"), at=(-9.5, side * 2.16, -1.2), bevel=0.01)
    dish(1.0, 0.18, mat("white-paint"), at=(-13.6, 1.2, -1.75), rotate=(200, 0, 0))
    arm(start=(-4.2, 0, -1.4))
    for side in (1, -1):
        mount = group("tianhe-wing", at=(-11.0, side * 2.1, 0), rotate=(0, 0, 0 if side > 0 else 180))
        cylinder(0.3, TIANHE_WING["offset"], mat("aluminium"), rotate=(-90, 0, 0), parent=mount)
        wing = flexible_wing(TIANHE_WING["width"], TIANHE_WING["length"], cells, mast=0.1,
                             at=(0, TIANHE_WING["offset"], 0), rotate=(0, 50, 0), parent=mount)
        end_boxes(wing, TIANHE_WING["width"], TIANHE_WING["length"])

    # The labs: Wentian along +Y, Mengtian along −Y.
    for sign, name, seed in ((1, "wentian", 40), (-1, "mengtian", 60)):
        for k, (y0, y1, d) in enumerate(LAB):
            segment(sign * y0, sign * y1, d, "y", seed=seed + k)
        cone(sign * 10.6, sign * 11.4, 4.2, 3.1, "y")
        end = sign * (LAB[-1][1] + 0.3)
        cylinder(1.6, 0.6, mat("aluminium"), at=(0, sign * LAB[-1][1], 0),
                 rotate=(-90 * sign, 0, 0))
        for side in (1, -1):
            lab_wing(cells, end, side, turn=35)
        # Radiators along the big section, an exposed payload frame on the far end.
        for k in range(2):
            box((0.06, 3.6, 1.5), mat("white-paint"), at=(2.16, sign * (4 + 4 * k), 0.9), bevel=0.01)
        frame = material("payload-frame", "#9a9ea3", metallic=0.6, roughness=0.4)
        box((1.4, 4.0, 0.3), frame, at=(0, sign * 14.2, 1.7), bevel=0.02)
        for k in range(4):
            box((0.6, 0.7, 0.5), mat("gold") if k % 2 else mat("white"),
                at=(0.3 * (k % 2 * 2 - 1), sign * (12.8 + k * 0.9), 2.1), bevel=0.02)
        # The flag on the big section's side.
        flag = material("flag-red", "#c8251c", roughness=0.6)
        box((0.02, 0.9, 0.6), flag, at=(2.12, sign * 2.8, -0.5), bevel=0.0)
        # The airlock (Wentian's crew lock, Mengtian's cargo lock) on the far end.
        cylinder(1.3, 0.5, mat("silver"), at=(-1.5, sign * 12.6, 0), rotate=(0, -90, 0))
        # A lab's own small arm.
        strut((1.2, sign * 15.5, -1.2), (2.4, sign * 13.0, -2.6), 0.18, mat("white"))


def arm(start):
    """Tianhe's 10 m robotic arm, folded along the hull: two booms and three joints."""
    a = (start[0], start[1] + 1.2, start[2] - 0.3)
    elbow = (a[0] - 4.6, a[1] + 0.3, a[2] - 0.9)
    wrist = (elbow[0] + 1.2, elbow[1] - 0.2, elbow[2] - 4.0)
    for p in (a, elbow, wrist):
        sphere(0.5, mat("white"), at=p)
    strut(a, elbow, 0.36, mat("white"))
    strut(elbow, wrist, 0.36, mat("white"))
    cylinder(0.42, 0.6, mat("aluminium"), at=wrist, rotate=(180, 0, 0))


build()
export()
