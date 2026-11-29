"""Build a size-bounded variable-font subset (Phase 0 resilience, 2026-11-09).

Subsets a full upstream WOFF2 to the given unicode ranges, then instances
its variation axes so the result stays under the 45 KB per-response budget
(see public/fonts/MANIFEST.md and scripts/check-budget.mjs). The output is
deterministic: the upstream `head.modified` timestamp is kept.

Usage (fonttools 4.64.0 with the woff extra):
    uvx --from "fonttools[woff]==4.64.0" python scripts/subset-fonts-core.py \
        <full.woff2> <out.woff2> <axis=min:max|axis=value,...> <unicodes> [features]

`features` is a comma-separated OpenType feature list; default "*" (all).
The exact arguments used for each shipped file are in public/fonts/MANIFEST.md.
"""

import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer


def parse_limits(spec: str) -> dict:
    limits = {}
    for part in spec.split(","):
        tag, value = part.split("=")
        if ":" in value:
            low, high = value.split(":")
            limits[tag] = (float(low), float(high))
        else:
            limits[tag] = float(value)
    return limits


def main() -> None:
    if len(sys.argv) < 5:
        sys.exit(__doc__)
    src, out, limits, unicodes = sys.argv[1:5]
    features = sys.argv[5].split(",") if len(sys.argv) > 5 else ["*"]

    font = TTFont(src, recalcTimestamp=False)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = features
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.notdef_glyph = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(unicodes))
    subsetter.subset(font)

    font = instancer.instantiateVariableFont(font, parse_limits(limits))
    font.recalcTimestamp = False
    font.flavor = "woff2"
    font.save(out)
    print(out, os.path.getsize(out))


if __name__ == "__main__":
    main()
