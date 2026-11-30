"""analyze_m0c_sealed_v13: v1.2 decision rule on comb/rooms2, plus gate and schedule checks."""
import copy
import unittest

from analyze_m0c_sealed_v13 import analyze

SEEDS = list(range(1, 21))
EP = 192
HASH = {"comb": "c", "rooms2": "r"}
STAGES = [{"cell": "d1-g1", "share": 0.5}, {"cell": "dopen-gopen", "share": 0.5}]


def score(comb, rooms2, learner):
    def fam(x):
        return {"success": x, "episodes": EP, "maxGoalsPerRepeat": 1}
    return {"training": {"decisions": 10 if learner else 0,
                         "stages": [{"cell": s["cell"]} for s in STAGES] if learner else []},
            "policyOracleQueries": 0, "sealedHashes": dict(HASH), "train": {"success": 0.5},
            "comb": fam(comb), "rooms2": fam(rooms2),
            "regression": {"rooms": {"success": 0.1}, "maze": {"success": 0.2}}}


def record(cand=(0.75, 0.75), ctrl=(0.5, 0.5), gate="PASS"):
    arms = {"brain-absolute": 0.008, "q-relative": 0.2, "random": None, "heuristic": None}
    vals = {"brain-absolute": cand, "q-relative": ctrl, "random": (0.0, 0.0), "heuristic": (0.8, 0.8)}
    runs = []
    for a, p in arms.items():
        for s in SEEDS:
            j = (s % 3) / EP
            runs.append({"arm": a, "seed": s, "status": "ok",
                         "scores": score(vals[a][0] + j, vals[a][1] + j, p is not None)})
    return {"experiment": "brain-world/m0c-sealed-confirmation-v13", "commit": "x", "runs": runs,
            "config": {"candidate": "brain-absolute", "control": "q-relative", "budget": 10, "arms": arms,
                       "gate": gate, "schedule": {"variant": "native", "stretch": 3, "stages": STAGES}}}


MANIFEST = {"familyHashes": {str(s): dict(HASH) for s in SEEDS}}


class Tests(unittest.TestCase):
    def test_pass_hold_and_regression(self):
        out = analyze(record(), MANIFEST)
        self.assertEqual(out["decision"], "PASS")
        self.assertAlmostEqual(out["regression"]["brain-absolute"]["maze"], 0.2)
        self.assertEqual(analyze(record(cand=(0.875, 0.5625)), MANIFEST)["decision"], "HOLD")

    def test_refuses_without_gate_pass(self):
        with self.assertRaisesRegex(ValueError, "gate"):
            analyze(record(gate="FAIL"), MANIFEST)

    def test_refuses_schedule_deviation(self):
        r = copy.deepcopy(record())
        r["runs"][0]["scores"]["training"]["stages"][0]["cell"] = "d2-g2"
        with self.assertRaisesRegex(ValueError, "schedule"):
            analyze(r, MANIFEST)

    def test_refuses_hash_mismatch_and_missing_rows(self):
        r = copy.deepcopy(record())
        r["runs"][3]["scores"]["sealedHashes"]["comb"] = "x"
        with self.assertRaisesRegex(ValueError, "hash"):
            analyze(r, MANIFEST)
        r = copy.deepcopy(record())
        r["runs"].pop()
        with self.assertRaisesRegex(ValueError, "missing"):
            analyze(r, MANIFEST)


if __name__ == "__main__":
    unittest.main()
