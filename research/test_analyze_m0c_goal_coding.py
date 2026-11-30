"""Tests for analyze_m0c_goal_coding: selection recomputation and fail-closed gates."""
import copy
import unittest

from analyze_m0c_goal_coding import analyze

GRIDS = {"brain": [0.001, 0.002], "q": [0.1, 0.2]}
ARMS = ["brain-absolute", "brain-relative", "brain-blind", "q-relative", "random"]
SEEDS = [101, 102]


def scores(dev, held, learner, blind):
    split = {"success": held, "maxGoalsPerRepeat": 1 if blind else 2}
    return {"training": {"decisions": 10 if learner else 0}, "policyOracleQueries": 0,
            "dev": {"success": dev, "maxGoalsPerRepeat": 1 if blind else 2},
            "scattered": dict(split), "barrier": dict(split)}


def record():
    runs = []
    for arm in ARMS:
        kind = arm.split("-")[0]
        blind = arm in ("brain-blind", "random")
        params = GRIDS.get(kind, [None])
        for p in params:
            for s in SEEDS:
                dev = 0.6 if p in (0.002, 0.2) else 0.3
                held = {"q": 0.7, "brain": 0.4}.get(kind, 0.2) if p != 0.001 else 0.1
                runs.append({"arm": arm if p is None else f"{arm}@{p}", "seed": s, "status": "ok",
                             "scores": scores(dev, held, p is not None, blind)})
    sel = {a: {"selected": GRIDS[a.split("-")[0]][1]} for a in ARMS if a.split("-")[0] in GRIDS}
    return {"experiment": "brain-world/m0c-goal-coding-controls", "commit": "x", "runs": runs,
            "config": {"seeds": SEEDS, "budget": 10, "grids": GRIDS, "arms": ARMS,
                       "selection": sel}}


class GoalCodingTests(unittest.TestCase):
    def test_valid(self):
        out = analyze(record())
        self.assertEqual(out["selected"]["brain-absolute"], 0.002)
        self.assertAlmostEqual(out["arms"]["q-relative"]["scattered"]["minusCeiling"], 0.2)
        self.assertEqual(out["wp3"]["strongestControl"], "q-relative")
        self.assertEqual(out["wp3"]["candidate"], "brain-absolute", "tie keeps absolute")
        self.assertAlmostEqual(out["secondary"]["candidate-vs-control"]["diff"], -0.3)

    def test_error_rows_score_zero(self):
        r = record()
        for row in r["runs"]:
            if row["arm"] == "q-relative@0.2":
                row["status"], row["scores"] = "error", {}
        r["config"]["selection"]["q-relative"]["selected"] = 0.1
        self.assertEqual(analyze(r)["arms"]["q-relative"]["heldout"], 0.7)

    def test_gates(self):
        def blind_break(r):
            next(x for x in r["runs"] if x["arm"] == "random")["scores"]["barrier"][
                "maxGoalsPerRepeat"] = 2
        mutations = [
            lambda r: r["runs"].pop(),
            lambda r: r["runs"].append(copy.deepcopy(r["runs"][0])),
            lambda r: r["runs"][0].update(seed=3),
            lambda r: r["runs"][0]["scores"]["training"].update(decisions=9),
            lambda r: r["runs"][0]["scores"].update(policyOracleQueries=1),
            blind_break,
            lambda r: r["config"]["selection"]["q-relative"].update(selected=0.1),
            lambda r: r["runs"][0].update(arm="brain-absolute@0.5"),
        ]
        for m in mutations:
            r = record()
            m(r)
            with self.assertRaises(ValueError):
                analyze(r)


if __name__ == "__main__":
    unittest.main()
