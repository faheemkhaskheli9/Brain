"""Integrity check and preregistered decision for the WP3 sealed confirmation.

Gates (fail closed): exactly seeds 1-20 per arm, sealed family hashes equal the committed
manifest, exact training budgets, zero policy oracle calls, goal-blind ceiling for random.
Primary (Holm over 2, exact paired sign-flip on the 1/(2*192) episode grid):
  P1 candidate - strongest control, heldout mean of the two sealed families
  P2 candidate - 0.5 goal-blind ceiling, same outcome
PASS needs both Holm p < 0.05 with positive effects, and in EACH family candidate - control
>= +0.10 with seed-bootstrap 95% CI lower bound > 0. Anything else is HOLD.
"""
import json
import os
import sys

from analyze_m0c_matched_step import bootstrap, holm, sign_flip_p

EXPERIMENT = "brain-world/m0c-sealed-confirmation"
FAMILIES = ("rooms", "maze")
SEEDS = list(range(1, 21))
MANIFEST = os.path.join(os.path.dirname(__file__), "results",
                        "m0c-sealed-families-manifest-2026-11-30.json")


def mean(xs):
    return sum(xs) / len(xs)


def analyze(record, manifest, seeds=SEEDS, families=FAMILIES, experiment=EXPERIMENT):
    FAMILIES = families  # noqa: N806 (v1.3 reuses this analysis with its own sealed families)
    if record.get("experiment") != experiment:
        raise ValueError("wrong experiment")
    cfg = record["config"]
    if cfg.get("smoke"):
        raise ValueError("smoke run is not evidence")
    cand, ctrl, budget = cfg["candidate"], cfg["control"], cfg["budget"]
    arms = list(cfg["arms"])
    got = {}
    for r in record["runs"]:
        key = (r["arm"], r["seed"])
        if r["arm"] not in arms or r["seed"] not in seeds or key in got:
            raise ValueError("invalid or duplicate row")
        if r["status"] == "ok":
            s = r["scores"]
            learner = cfg["arms"][r["arm"]] is not None
            if s["training"]["decisions"] != (budget if learner else 0):
                raise ValueError("training budget mismatch")
            if s["policyOracleQueries"] != 0:
                raise ValueError("policy oracle call")
            if s["sealedHashes"] != manifest["familyHashes"][str(r["seed"])]:
                raise ValueError("sealed family hash mismatch")
            if r["arm"] == "random" and any(s[f]["maxGoalsPerRepeat"] > 1 for f in FAMILIES):
                raise ValueError("goal-blind ceiling violated")
        got[key] = r
    if set(got) != {(a, s) for a in arms for s in seeds}:
        raise ValueError("missing rows")

    def fam(arm, f):
        return [got[arm, s]["scores"][f]["success"] if got[arm, s]["status"] == "ok" else 0.0
                for s in seeds]

    def held(arm):
        return [mean(v) for v in zip(*(fam(arm, f) for f in FAMILIES))]

    counts = {r["scores"][f]["episodes"] for r in got.values() if r["status"] == "ok"
              for f in FAMILIES}
    if len(counts) != 1:
        raise ValueError("episode counts differ across rows or families")
    den = 2 * counts.pop()
    d1 = [a - b for a, b in zip(held(cand), held(ctrl))]
    d2 = [a - 0.5 for a in held(cand)]
    p = [sign_flip_p(d1, den), sign_flip_p(d2, den)]
    adj = holm(p)
    per_family = {f: {"diff": mean([a - b for a, b in zip(fam(cand, f), fam(ctrl, f))]),
                      "ci": bootstrap([a - b for a, b in zip(fam(cand, f), fam(ctrl, f))])}
                  for f in FAMILIES}
    passed = (adj[0] < 0.05 and mean(d1) > 0 and adj[1] < 0.05 and mean(d2) > 0 and
              all(v["diff"] >= 0.10 and v["ci"][0] > 0 for v in per_family.values()))
    return {
        "experiment": experiment, "commit": record.get("commit"), "candidate": cand,
        "control": ctrl, "budget": budget, "seeds": seeds,
        "arms": {a: {f: mean(fam(a, f)) for f in FAMILIES} | {"train": mean(
            [got[a, s]["scores"]["train"]["success"] if got[a, s]["status"] == "ok" else 0.0
             for s in seeds])} for a in arms},
        "errors": sum(r["status"] != "ok" for r in got.values()),
        "primary": [
            {"test": "candidate-minus-control", "diff": mean(d1), "ci": bootstrap(d1),
             "p": p[0], "holm": adj[0]},
            {"test": "candidate-minus-ceiling", "diff": mean(d2), "ci": bootstrap(d2),
             "p": p[1], "holm": adj[1]}],
        "perFamily": per_family, "decision": "PASS" if passed else "HOLD"}


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: analyze_m0c_sealed.py RESULT.json [ANALYSIS.json]")
    with open(sys.argv[1]) as f:
        rec = json.load(f)
    with open(MANIFEST) as f:
        man = json.load(f)
    out = json.dumps(analyze(rec, man), indent=2)
    if len(sys.argv) == 3:
        with open(sys.argv[2], "w") as f:
            f.write(out + "\n")
    print(out)
