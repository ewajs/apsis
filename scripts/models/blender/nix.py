"""
Nix, Pluto's moon, approximate: New Horizons saw it only from afar, and no shape model
was published.

References:
- Weaver et al. 2016, "The small satellites of Pluto as observed by New Horizons"
  (Science 351, aae0030): about 50 × 35 × 33 km, elongated; a large crater, ringed in
  reddish material, on the face New Horizons saw best.
- NASA/JHUAPL/SwRI's best image of Nix (July 2015, LORRI with Ralph colour).

An ellipsoid of those semi-axes, lumpy, with its crater and a few smaller ones. Written
as an OBJ in km in the body's frame (x towards longitude 0, z north).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import export_obj, reset, rock  # noqa: E402

reset()
shape = rock(
    (24.9, 16.6, 15.6),
    craters=[(20, 15, 22, 0.1), (200, -10, 14, 0.06), (120, 40, 10, 0.05), (290, -40, 9, 0.04)],
    lumps=0.09,
    seed=34,
)
export_obj(shape)
