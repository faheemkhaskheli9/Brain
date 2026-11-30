"""Integrity check and preregistered outcomes for the WP2 goal-coding protocol.

Fails closed on: missing/duplicate rows, non-development seeds, wrong training budgets,
policy oracle calls, a goal-blind arm above one goal per pair, or a recorded selection that
disagrees with the dev-only recomputation. Error rows are kept and score 0.
Primary: heldout success - 0.5 per family (seed bootstrap 95% CI). Secondary: paired
brain-relative - brain-absolute and best Brain - strongest non-Brain learner.
"""
import json
import random
import sys

EXPERIMENT = "brain-world/m0c-goal-coding-controls"
FAMILIES = ("scattered", "barrier")
BLIND = {"brain-blind", "random"}
CEILING = 0.5


def _arm(label):
    if "@" in label:
        a, p = label.split("@", 1)
        return a, float(p)
    return label, None


def mean(xs):
    return sum(xs) / len(xs) if xs else 0.0


def bootstrap(diffs, n=10000, seed=0):
    rnd = random.Random(seed)
    k = len(diffs)
    stats = sorted(mean([diffs[rnd.randrange(k)] for _ in range(k)]) for _ in range(n))
    return [stats[int(0.025 * n)], stats[int(0.975 * n) - 1]]


def analyze(record):
    if record.get("experiment") != EXPERIMENT:
        raise ValueError("wrong experiment")
    cfg = record["config"]
    seeds, budget, grids, arms = cfg["seeds"], cfg["budget"], cfg["grids"], cfg["arms"]
    if any(s < 101 for s in seeds):
        raise ValueError("non-development seed")
    rows = {}
    for r in record["runs"]:
        arm, p = _arm(r["arm"])
        key = (arm, p, r["seed"])
        if arm not in arms or r["seed"] not in seeds or key in rows:
            raise ValueError("invalid or duplicate row " + r["arm"])
        learner = arm.split("-")[0] in grids
        if learner and p not in grids[arm.split("-")[0]]:
            raise ValueError("value off grid")
        if r["status"] == "ok":
            s = r["scores"]
            if s["training"]["decisions"] != (budget if learner else 0):
                raise ValueError("training budget mismatch")
            if s.get("policyOracleQueries") != 0:
                raise ValueError("policy oracle call")
            if arm in BLIND and any(s[f]["maxGoalsPerRepeat"] > 1 for f in ("dev",) + FAMILIES):
                raise ValueError("goal-blind ceiling violated")
        rows[key] = r

    def score(arm, p, seed, split):
        r = rows.get((arm, p, seed))
        if r is None:
            raise ValueError(f"missing row {arm}@{p} seed {seed}")
        return r["scores"][split]["success"] if r["status"] == "ok" else 0.0

    selected = {}
    for arm in arms:
        kind = arm.split("-")[0]
        if kind not in grids:
            selected[arm] = None
            for s in seeds:
                score(arm, None, s, "dev")
            continue
        grid = grids[kind]
        curve = [(p, mean([score(arm, p, s, "dev") for s in seeds])) for p in grid]
        best = curve[0]
        for c in curve:
            if c[1] > best[1] + 1e-12:
                best = c
        selected[arm] = best[0]
        if cfg["selection"][arm]["selected"] != best[0]:
            raise ValueError("recorded selection disagrees for " + arm)

    per = {arm: {f: [score(arm, selected[arm], s, f) for s in seeds] for f in ("dev",) + FAMILIES}
           for arm in arms}
    out = {"experiment": EXPERIMENT, "commit": record.get("commit"), "seeds": seeds,
           "budget": budget, "selected": selected, "arms": {}}
    for arm in arms:
        a = {"dev": mean(per[arm]["dev"])}
        for f in FAMILIES:
            d = [x - CEILING for x in per[arm][f]]
            a[f] = {"success": mean(per[arm][f]), "minusCeiling": mean(d), "ci": bootstrap(d)}
        a["heldout"] = mean([mean(per[arm][f]) for f in FAMILIES])
        out["arms"][arm] = a

    def held(arm):
        return [mean([per[arm][f][i] for f in FAMILIES]) for i in range(len(seeds))]

    def paired(x, y):
        d = [u - v for u, v in zip(held(x), held(y))]
        return {"a": x, "b": y, "diff": mean(d), "ci": bootstrap(d)}

    brains = [a for a in arms if a in ("brain-absolute", "brain-relative")]
    controls = [a for a in arms if a.split("-")[0] in ("q", "ac")]
    if brains and controls:
        cand = max(brains, key=lambda a: (out["arms"][a]["heldout"], a == "brain-absolute"))
        ctrl = max(controls, key=lambda a: out["arms"][a]["heldout"])
        out["wp3"] = {"candidate": cand, "candidateParam": selected[cand],
                      "strongestControl": ctrl, "controlParam": selected[ctrl]}
        out["secondary"] = {"candidate-vs-control": paired(cand, ctrl)}
        if len(brains) == 2:
            out["secondary"]["relative-vs-absolute"] = paired("brain-relative", "brain-absolute")
    return out


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: analyze_m0c_goal_coding.py RESULT.json [ANALYSIS.json]")
    with open(sys.argv[1]) as f:
        result = analyze(json.load(f))
    text = json.dumps(result, indent=2)
    if len(sys.argv) == 3:
        with open(sys.argv[2], "w") as f:
            f.write(text + "\n")
    print(text)
