"""Blueprint v1.3 WP2 analyzer: integrity, learnability gate and preregistered outcomes.

Integrity (fails closed): wrong experiment, non-development seeds, missing/duplicate rows,
off-grid values, wrong total or per-stage budgets, a schedule that differs from the recorded
one or between rows, policy oracle calls, a goal-blind arm above one goal per pair, or a
recorded selection that disagrees with the dev-only recomputation. Error rows score 0.

Gate (research/m0c-curriculum-gate-protocol-2026-11-30.md): candidate = the Brain coding arm
(absolute or relative) with the higher selected dev mean (ties -> absolute). UNINFORMATIVE if
its tuning curve is flat (every grid value has the same dev mean). PASS needs train success
>= 0.25 and paired dev (candidate - brain-blind) bootstrap 95% CI lower bound > 0.

Usage: python research/analyze_m0c_curriculum.py RESULT.json [ANALYSIS.json]
"""
import json
import math
import sys

from analyze_m0c_goal_coding import bootstrap, mean

EXPERIMENT = "brain-world/m0c-curriculum-gate"
FAMILIES = ("scattered", "barrier")
BLIND = {"brain-blind", "random"}
CEILING = 0.5
LEARN = 0.25


def _arm(label):
    if "@" in label:
        a, p = label.split("@", 1)
        return a, float(p)
    return label, None


def stage_budgets(stages, budget):
    n = [math.floor(s["share"] * budget) for s in stages]
    n[-1] = budget - sum(n[:-1])
    return n


def analyze(record):
    if record.get("experiment") != EXPERIMENT:
        raise ValueError("wrong experiment")
    cfg = record["config"]
    seeds, budget, grids, arms, schedule = cfg["seeds"], cfg["budget"], cfg["grids"], cfg["arms"], cfg["schedule"]
    if any(s < 101 for s in seeds):
        raise ValueError("non-development seed")
    expect = stage_budgets(schedule["stages"], budget)
    rows = {}
    for r in record["runs"]:
        arm, p = _arm(r["arm"])
        key = (arm, p, r["seed"])
        if arm not in arms or r["seed"] not in seeds or key in rows:
            raise ValueError("invalid or duplicate row " + r["arm"])
        kind = arm.split("-")[0]
        learner = kind in grids
        if learner and p not in grids[kind]:
            raise ValueError("value off grid")
        if r["status"] == "ok":
            s = r["scores"]
            t = s["training"]
            if t["decisions"] != (budget if learner else 0):
                raise ValueError("training budget mismatch")
            if learner:
                if [x["cell"] for x in t["stages"]] != [x["cell"] for x in schedule["stages"]]:
                    raise ValueError("schedule differs from the recorded schedule")
                if [x["decisions"] for x in t["stages"]] != expect:
                    raise ValueError("stage budget mismatch")
                if kind == "brain" and s.get("variant") != schedule["variant"]:
                    raise ValueError("Brain variant differs from the schedule")
            if s.get("policyOracleQueries") != 0:
                raise ValueError("policy oracle call")
            if arm in BLIND and any(s[f]["maxGoalsPerRepeat"] > 1 for f in ("train", "dev") + FAMILIES):
                raise ValueError("goal-blind ceiling violated")
        rows[key] = r

    def score(arm, p, seed, split, x3=False):
        r = rows.get((arm, p, seed))
        if r is None:
            raise ValueError(f"missing row {arm}@{p} seed {seed}")
        if r["status"] != "ok":
            return 0.0
        return (r["scores"]["x3"] if x3 else r["scores"])[split]["success"]

    selected, flat = {}, {}
    for arm in arms:
        kind = arm.split("-")[0]
        if kind not in grids:
            selected[arm] = None
            for s in seeds:
                score(arm, None, s, "dev")
            continue
        curve = [(p, mean([score(arm, p, s, "dev") for s in seeds])) for p in grids[kind]]
        best = curve[0]
        for c in curve:
            if c[1] > best[1] + 1e-12:
                best = c
        selected[arm] = best[0]
        flat[arm] = max(v for _, v in curve) - min(v for _, v in curve) < 1e-12
        if cfg["selection"][arm]["selected"] != best[0]:
            raise ValueError("recorded selection disagrees for " + arm)

    splits = ("train", "dev") + FAMILIES
    per = {a: {f: [score(a, selected[a], s, f) for s in seeds] for f in splits} for a in arms}
    per3 = {a: {f: [score(a, selected[a], s, f, True) for s in seeds] for f in ("dev",) + FAMILIES}
            for a in arms}
    out = {"experiment": EXPERIMENT, "commit": record.get("commit"), "seeds": seeds, "budget": budget,
           "schedule": schedule, "selected": selected, "flatCurve": flat, "arms": {}}
    for a in arms:
        held = [mean([per[a][f][i] for f in FAMILIES]) for i in range(len(seeds))]
        entry = {"train": mean(per[a]["train"]), "dev": mean(per[a]["dev"]), "heldout": mean(held),
                 "trainToHeldoutDrop": mean(per[a]["train"]) - mean(held),
                 "x3": {f: mean(per3[a][f]) for f in ("dev",) + FAMILIES}}
        for f in FAMILIES:
            d = [x - CEILING for x in per[a][f]]
            entry[f] = {"success": mean(per[a][f]), "minusCeiling": mean(d), "ci": bootstrap(d)}
        out["arms"][a] = entry

    brains = [a for a in ("brain-absolute", "brain-relative") if a in arms]
    if not brains or "brain-blind" not in arms:
        return out
    cand = max(brains, key=lambda a: (out["arms"][a]["dev"], a == "brain-absolute"))
    blind_diff = [u - v for u, v in zip(per[cand]["dev"], per["brain-blind"]["dev"])]
    gate = {"candidate": cand, "candidateParam": selected[cand], "train": out["arms"][cand]["train"],
            "devMinusBlind": mean(blind_diff), "ci": bootstrap(blind_diff)}
    if flat[cand]:
        gate["decision"] = "UNINFORMATIVE"
    elif gate["train"] >= LEARN and gate["ci"][0] > 0:
        gate["decision"] = "PASS"
    else:
        gate["decision"] = "FAIL"
    out["gate"] = gate
    controls = [a for a in arms if a.split("-")[0] in ("q", "ac")]
    control_learns = [a for a in controls if out["arms"][a]["train"] >= LEARN]
    above = {(a, f): out["arms"][a][f]["ci"][0] > 0 for a in brains for f in FAMILIES}
    if gate["decision"] != "PASS":
        branch = "D2" if control_learns else "D1"
    elif not any(above.values()):
        branch = "D3"
    elif "brain-relative" in brains and any(above[("brain-relative", f)] for f in FAMILIES) and \
            not any(above.get(("brain-absolute", f), False) for f in FAMILIES):
        branch = "D4"
    else:
        branch = "transfer-candidate"
    out["branch"] = branch
    out["controlsReachingLearn"] = control_learns
    if controls:
        ctrl = max(controls, key=lambda a: out["arms"][a]["heldout"])
        out["wp3"] = {"candidate": cand, "candidateParam": selected[cand], "strongestControl": ctrl,
                      "controlParam": selected[ctrl], "runWp3": gate["decision"] == "PASS"}
    return out


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: analyze_m0c_curriculum.py RESULT.json [ANALYSIS.json]")
    with open(sys.argv[1]) as f:
        result = analyze(json.load(f))
    text = json.dumps(result, indent=2)
    if len(sys.argv) == 3:
        with open(sys.argv[2], "w") as f:
            f.write(text + "\n")
    print(json.dumps({k: result.get(k) for k in ("gate", "branch", "wp3")}, indent=2))
