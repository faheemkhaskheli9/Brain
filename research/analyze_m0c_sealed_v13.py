"""Blueprint v1.3 WP3 decision: the v1.2 sealed analysis (Holm over P1/P2, per-family
>= +0.10 with CI lower bound > 0) applied to the v1.3 sealed families comb and rooms2.

Extra gates (fail closed): the record must state a WP2 gate PASS, and every learner row must
have followed the recorded curriculum schedule. v1.2 rooms/maze scores are regression only.
Usage: python research/analyze_m0c_sealed_v13.py RESULT.json [ANALYSIS.json]
"""
import json
import os
import sys

import analyze_m0c_sealed

EXPERIMENT = "brain-world/m0c-sealed-confirmation-v13"
FAMILIES = ("comb", "rooms2")
MANIFEST = os.path.join(os.path.dirname(__file__), "results",
                        "m0c-sealed-families-v13-manifest-2026-11-30.json")


def analyze(record, manifest):
    cfg = record.get("config", {})
    if cfg.get("gate") != "PASS":
        raise ValueError("sealed confirmation without a WP2 gate PASS")
    cells = [s["cell"] for s in cfg["schedule"]["stages"]]
    for r in record["runs"]:
        if r["status"] == "ok" and cfg["arms"].get(r["arm"]) is not None:
            if [s["cell"] for s in r["scores"]["training"]["stages"]] != cells:
                raise ValueError("row did not follow the curriculum schedule")
    out = analyze_m0c_sealed.analyze(record, manifest, families=FAMILIES, experiment=EXPERIMENT)
    out["regression"] = {
        a: {f: sum(r["scores"]["regression"][f]["success"] for r in record["runs"]
                   if r["arm"] == a and r["status"] == "ok") / len(out["seeds"])
            for f in ("rooms", "maze")} for a in cfg["arms"]}
    return out


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: analyze_m0c_sealed_v13.py RESULT.json [ANALYSIS.json]")
    with open(sys.argv[1]) as f:
        rec = json.load(f)
    with open(MANIFEST) as f:
        man = json.load(f)
    text = json.dumps(analyze(rec, man), indent=2)
    if len(sys.argv) == 3:
        with open(sys.argv[2], "w") as f:
            f.write(text + "\n")
    print(text)
