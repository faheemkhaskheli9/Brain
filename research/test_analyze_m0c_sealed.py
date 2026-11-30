"""Tests for analyze_m0c_sealed: decision rule and fail-closed gates."""
import copy
import unittest

from analyze_m0c_sealed import analyze

SEEDS = list(range(1, 21))
EP = 192
HASH = {"rooms": "r", "maze": "m"}


def score(rooms, maze, learner):
    def fam(x):
        return {"success": x, "episodes": EP, "maxGoalsPerRepeat": 1}
    return {"training": {"decisions": 10 if learner else 0}, "policyOracleQueries": 0,
            "sealedHashes": dict(HASH), "train": {"success": 0.5},
            "rooms": fam(rooms), "maze": fam(maze)}


def record(cand=(0.75, 0.75), ctrl=(0.5, 0.5)):
    arms = {"brain-absolute": 0.008, "q-relative": 0.2, "random": None, "heuristic": None}
    vals = {"brain-absolute": cand, "q-relative": ctrl, "random": (0.0, 0.0),
            "heuristic": (0.8, 0.8)}
    runs = []
    for a, p in arms.items():
        for s in SEEDS:
            jitter = (s % 3) / EP
            r, m = vals[a]
            runs.append({"arm": a, "seed": s, "status": "ok",
                         "scores": score(r + jitter, m + jitter, p is not None)})
    return {"experiment": "brain-world/m0c-sealed-confirmation", "commit": "x", "runs": runs,
            "config": {"candidate": "brain-absolute", "control": "q-relative", "budget": 10,
                       "arms": arms}}


MANIFEST = {"familyHashes": {str(s): dict(HASH) for s in SEEDS}}


class SealedTests(unittest.TestCase):
    def test_pass(self):
        out = analyze(record(), MANIFEST)
        self.assertEqual(out["decision"], "PASS")
        self.assertAlmostEqual(out["primary"][0]["diff"], 0.25)

    def test_hold_when_control_wins_or_one_family_fails(self):
        self.assertEqual(analyze(record(cand=(0.25, 0.25)), MANIFEST)["decision"], "HOLD")
        self.assertEqual(analyze(record(cand=(0.875, 0.5625)), MANIFEST)["decision"], "HOLD")

    def test_error_rows_score_zero(self):
        r = record()
        for row in r["runs"]:
            if row["arm"] == "brain-absolute":
                row["status"], row["scores"] = "error", {}
        out = analyze(r, MANIFEST)
        self.assertEqual(out["arms"]["brain-absolute"]["rooms"], 0.0)
        self.assertEqual(out["decision"], "HOLD")

    def test_gates(self):
        mutations = [
            lambda r: r["runs"].pop(),
            lambda r: r["runs"].append(copy.deepcopy(r["runs"][0])),
            lambda r: r["runs"][0].update(seed=101),
            lambda r: r["runs"][0]["scores"]["training"].update(decisions=9),
            lambda r: r["runs"][0]["scores"].update(policyOracleQueries=2),
            lambda r: r["runs"][0]["scores"]["sealedHashes"].update(rooms="changed"),
            lambda r: next(x for x in r["runs"] if x["arm"] == "random")["scores"]["maze"]
            .update(maxGoalsPerRepeat=2),
            lambda r: r["config"].update(smoke=True),
        ]
        for m in mutations:
            r = record()
            m(r)
            with self.assertRaises(ValueError):
                analyze(r, MANIFEST)


if __name__ == "__main__":
    unittest.main()
