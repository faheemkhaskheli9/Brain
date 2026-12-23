"""Integrity check and preregistered window rules for the WP1 step-norm protocol.

Recomputes every curve, best eta, usable window and per-arm choice from raw rows and
rejects the file if the JavaScript summary disagrees, a row is missing or duplicated,
a seed is not a development seed, a training budget is wrong, or a "fixed" row did not
apply eta exactly. Diverged (status "error") rows are kept and score 0.
"""
import json
import sys

EXPERIMENT = "brain-world/m0c-step-norm-windows"
ARMS = ("native", "trace-one-step", "no-hidden")
MODES = ("fixed", "fanin")


def _parse(label):
    mode, rest = label.split(":", 1)
    arm, eta = rest.rsplit("@eta", 1)
    return mode, arm, float(eta)


def summarize(cells, grid):
    """cells: {eta: [score or None for diverged]} -> curve, best, window."""
    curve = []
    for eta in grid:
        vals = cells[eta]
        curve.append({"eta": eta, "dev": sum(v or 0.0 for v in vals) / len(vals),
                      "diverged": sum(v is None for v in vals)})
    at = 0
    for i, s in enumerate(curve):
        if s["dev"] > curve[at]["dev"] + 1e-12:
            at = i
    best = curve[at]

    def usable(s):
        return s["diverged"] == 0 and s["dev"] >= best["dev"] / 2 and s["dev"] > 0

    if not usable(best):
        return {"best": best["eta"], "bestDev": best["dev"], "window": None, "width": 0,
                "curve": curve}
    lo = hi = at
    while lo > 0 and usable(curve[lo - 1]):
        lo -= 1
    while hi < len(curve) - 1 and usable(curve[hi + 1]):
        hi += 1
    return {"best": best["eta"], "bestDev": best["dev"],
            "window": [curve[lo]["eta"], curve[hi]["eta"]], "width": hi - lo + 1, "curve": curve}


def choose(summ):
    out = {}
    for arm in ARMS:
        pick = None
        for mode in MODES:
            s = summ[mode, arm]
            if pick is None or s["width"] > pick[1]["width"] or (
                    s["width"] == pick[1]["width"] and s["bestDev"] > pick[1]["bestDev"] + 1e-12):
                pick = (mode, s)
        mode, s = pick
        out[arm] = {"mode": mode, "eta": s["best"], "window": s["window"],
                    "windowWidth": s["width"], "exit": "PASS" if s["width"] >= 2 else "NEGATIVE"}
    return out


def analyze(record):
    if record.get("experiment") != EXPERIMENT:
        raise ValueError("wrong experiment")
    cfg = record["config"]
    grid, seeds, budget = cfg["etaGrid"], cfg["devSeeds"], cfg["budget"]
    if any(s < 101 for s in seeds):
        raise ValueError("non-development seed")
    cells = {}
    for row in record["runs"]:
        mode, arm, eta = _parse(row["arm"])
        key = (mode, arm, eta, row["seed"])
        if (mode not in MODES or arm not in ARMS or eta not in grid or row["seed"] not in seeds
                or key in cells or row["split"] != "dev-step-window"):
            raise ValueError("invalid or duplicate row " + row["arm"])
        if row["status"] == "ok":
            t = row["scores"]["training"]
            if t["decisions"] != budget or t.get("stepNorm") != mode:
                raise ValueError("training budget or mode mismatch")
            if mode == "fixed" and abs(t["meanActorStep"] - eta) > 1e-12:
                raise ValueError("fixed mode did not apply eta")
            if mode == "fanin" and t["meanActorStep"] > eta + 1e-12:
                raise ValueError("fanin step above eta")
            cells[key] = row["scores"]["dev"]["success"]
        else:
            cells[key] = None
    if len(cells) != len(MODES) * len(ARMS) * len(grid) * len(seeds):
        raise ValueError("missing rows")
    summ = {(m, a): summarize({e: [cells[m, a, e, s] for s in seeds] for e in grid}, grid)
            for m in MODES for a in ARMS}
    chosen = choose(summ)
    if chosen != cfg["chosen"]:
        raise ValueError("recorded choice disagrees with recomputation")
    return {"experiment": EXPERIMENT, "commit": record.get("commit"), "seeds": seeds,
            "grid": grid, "budget": budget, "rows": len(cells),
            "diverged": sum(v is None for v in cells.values()),
            "summaries": {f"{m}:{a}": s for (m, a), s in summ.items()}, "chosen": chosen}


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: analyze_m0c_step_norm.py RESULT.json [ANALYSIS.json]")
    with open(sys.argv[1]) as f:
        out = analyze(json.load(f))
    text = json.dumps(out, indent=2)
    if len(sys.argv) == 3:
        with open(sys.argv[2], "w") as f:
            f.write(text + "\n")
    print(text)
