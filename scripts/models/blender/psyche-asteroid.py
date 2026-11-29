"""
The asteroid 16 Psyche, approximate: there's no published shape model in the archives
the app draws from yet (NASA's Psyche arrives in 2029).

References:
- Shepard et al. 2021, "Asteroid 16 Psyche: Shape, Features, and Global Map" (Planetary
  Science Journal 2:125), from Arecibo radar and adaptive-optics images: about
  278 × 238 × 171 km, a mean diameter of 226 km; a flattened, lumpy body with a few
  broad depressions tens of kilometres deep, among them a large one near its south
  pole and two in its northern hemisphere.
- Ferrais et al. 2020 (Astronomy & Astrophysics 638, L15), VLT/SPHERE images: the same
  size and flattening, with large depressions.

An ellipsoid of those semi-axes, made lumpy, with broad shallow basins where the radar
shape has its depressions. Written as an OBJ in km in the body's frame (x towards
longitude 0, z north) for `npm run shapes`.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import export_obj, reset, rock  # noqa: E402

reset()
shape = rock(
    (139, 119, 85.5),
    craters=[
        # Broad basins: longitude, latitude, radius (degrees), depth (fraction of radius).
        (40, -60, 35, 0.14),
        (160, 35, 28, 0.11),
        (290, 25, 24, 0.09),
        (220, -20, 18, 0.07),
        # Smaller craters.
        (95, 10, 9, 0.045),
        (330, -35, 8, 0.04),
        (10, 45, 7, 0.04),
        (250, 60, 10, 0.04),
        (130, -25, 6, 0.035),
        (60, 25, 5, 0.03),
        (190, -50, 6, 0.03),
    ],
    lumps=0.07,
    seed=16,
)
export_obj(shape)
