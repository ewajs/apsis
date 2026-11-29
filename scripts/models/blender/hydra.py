"""
Hydra, Pluto's outermost moon, approximate: New Horizons saw it only from afar, and no
shape model was published.

References:
- Weaver et al. 2016, "The small satellites of Pluto as observed by New Horizons"
  (Science 351, aae0030): about 51 × 36 × 31 km, elongated and irregular, perhaps two
  lobes; a bright surface (water ice) with a few dark craters.
- NASA/JHUAPL/SwRI's best image of Hydra (July 2015, LORRI).

An ellipsoid of those semi-axes, lumpy, pinched at its middle by two broad hollows on
opposite sides, as the image hints at two lobes. Written as an OBJ in km in the body's
frame (x towards longitude 0, z north).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import export_obj, reset, rock  # noqa: E402

reset()
shape = rock(
    (25.5, 18.0, 15.5),
    craters=[(90, 0, 30, 0.12), (270, 5, 28, 0.1), (10, 30, 8, 0.05), (170, -35, 9, 0.05)],
    lumps=0.08,
    seed=35,
)
export_obj(shape)
