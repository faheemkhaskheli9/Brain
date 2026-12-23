"""Tests for analyze_m0c_step_norm: window rules and fail-closed integrity gates."""
import copy
import unittest

from analyze_m0c_step_norm import ARMS, MODES, analyze, choose, summarize

GRID = [0.001, 0.002, 0.004]
SEEDS = [101, 102]


def record(dev=0.4):
    runs = []
    for m in MODES:
        for a in ARMS:
            for e in GRID:
                for s in SEEDS:
                    step = e if m == "fixed" else e / 2
                    runs.append({"arm": f"{m}:{a}@eta{e}", "seed": s, "split": "dev-step-window",
                                 "status": "ok", "scores": {"dev": {"success": dev},
                                 "training": {"decisions": 10, "stepNorm": m,
                                              "meanActorStep": step}}})
    rec = {"experiment": "brain-world/m0c-step-norm-windows", "commit": "x", "runs": runs,
           "config": {"etaGrid": GRID, "devSeeds": SEEDS, "budget": 10}}
    rec["config"]["chosen"] = analyze_choice(rec)
    return rec


def analyze_choice(rec):
    rec = copy.deepcopy(rec)
    rec["config"]["chosen"] = None
    try:
        analyze(rec)
    except ValueError as e:
        assert "disagrees" in str(e)
    summ = {(m, a): summarize({e: [0.4, 0.4] for e in GRID}, GRID) for m in MODES for a in ARMS}
    return choose(summ)


class StepNormTests(unittest.TestCase):
    def test_window_rules(self):
        s = summarize({0.001: [0.1, 0.1], 0.002: [0.3, 0.3], 0.004: [0.5, None]}, GRID)
        self.assertEqual(s["best"], 0.002)
        self.assertEqual(s["window"], [0.002, 0.002])
        self.assertEqual(summarize({e: [0, 0] for e in GRID}, GRID)["width"], 0)

    def test_valid_record(self):
        out = analyze(record())
        self.assertEqual(out["rows"], len(MODES) * len(ARMS) * len(GRID) * len(SEEDS))
        self.assertEqual(out["chosen"]["native"]["mode"], "fixed")
        self.assertEqual(out["chosen"]["native"]["exit"], "PASS")

    def test_gates_fail_closed(self):
        mutations = [
            lambda r: r["runs"].pop(),
            lambda r: r["runs"].append(copy.deepcopy(r["runs"][0])),
            lambda r: r["runs"][0].update(seed=5),
            lambda r: r["runs"][0]["scores"]["training"].update(decisions=9),
            lambda r: r["runs"][0]["scores"]["training"].update(meanActorStep=1.0),
            lambda r: r["config"]["chosen"]["native"].update(mode="fanin"),
            lambda r: r.update(experiment="other"),
        ]
        for mutate in mutations:
            r = record()
            mutate(r)
            with self.assertRaises(ValueError):
                analyze(r)


if __name__ == "__main__":
    unittest.main()
