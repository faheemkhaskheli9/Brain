"""Synthetic checks of every preregistered WP1 rule: classes, eta and variant choice, stretch
choice, stage order and shares, NEGATIVE branches and fail-closed row accounting."""
import copy
import unittest

from analyze_m0c_reward_starvation import analyze

CELLS = ["d1-g1", "d2-g1", "dopen-gopen"]
VARIANTS = {"native": {"trace": None, "etas": [0.004, 0.008]},
            "trace-one-step": {"trace": "one-step", "etas": [0.008, 0.016]}}


def run(label, cell, s, seed, rate, frozen, deliveries=None, status="ok"):
    return {"arm": f"{label}|{cell}|x{s}", "seed": seed, "split": "dev-reward-starvation",
            "status": status, "reason": None, "seconds": 0.1, "checkpoint": None,
            "scores": {"deliveryRate": rate, "afterFirstReward": 0.5,
                       "frozen": {"success": frozen, "maxGoalsPerRepeat": 1}, "policyOracleQueries": 0,
                       "training": {"deliveries": 5 if deliveries is None else deliveries,
                                    "decisions": 10},
                       "primary": {"success": frozen}}}


def record(values, rand=(0.01, 5)):
    """values[(label, cell, s)] = (rate, frozen); missing Brain entries default to (0, 0)."""
    runs = []
    for c in CELLS:
        for s in (1, 3):
            for seed in (101, 102):
                runs.append(run("random", c, s, seed, rand[0], 0.0, rand[1]))
                for v, cfg in VARIANTS.items():
                    for e in cfg["etas"]:
                        rate, fz = values.get((f"{v}@{e}", c, s), (0.0, 0.0))
                        runs.append(run(f"{v}@{e}", c, s, seed, rate, fz))
    return {"schema": "brain-result/1", "experiment": "brain-world/m0c-reward-starvation",
            "command": "x", "commit": "abc", "created": "2026-11-30T00:00:00Z", "environment": {},
            "config": {"variants": VARIANTS, "cells": CELLS, "stretches": [1, 3], "seeds": [101, 102],
                       "budget": 10},
            "budgets": {"trainDecisionsPerRow": 10}, "metrics": {"primary.success": "higher"},
            "baseline": None, "runs": runs}


class Rules(unittest.TestCase):
    def test_classes(self):
        a = analyze(record({("native@0.004", "d1-g1", 1): (0.5, 0.3),
                            ("native@0.004", "d2-g1", 1): (0.2, 0.1)}))
        t = a["table"]["native@0.004"]
        self.assertEqual(t["d1-g1|x1"]["class"], "learns")
        self.assertEqual(t["d2-g1|x1"]["class"], "partial")
        self.assertEqual(t["dopen-gopen|x1"]["class"], "credit-limited")
        b = analyze(record({}, rand=(0.0, 0)))
        self.assertEqual(b["table"]["native@0.004"]["d1-g1|x1"]["class"], "no-reward")

    def test_choice_schedule_and_shares(self):
        vals = {("native@0.008", c, 3): (0.6, 0.4) for c in CELLS}
        vals.update({("native@0.008", "d1-g1", 1): (0.6, 0.4)})
        vals.update({("trace-one-step@0.016", "d1-g1", 3): (0.6, 0.9)})
        a = analyze(record(vals))
        self.assertEqual(a["variant"], "native")
        self.assertEqual(a["chosenEta"]["native"]["eta"], 0.008)
        self.assertEqual(a["exit"], "PASS")
        sch = a["schedule"]
        self.assertEqual(sch["stretch"], 3)
        self.assertEqual([x["cell"] for x in sch["stages"]], ["d1-g1", "d2-g1", "dopen-gopen"])
        self.assertEqual([x["share"] for x in sch["stages"]], [0.25, 0.25, 0.5])

    def test_ties(self):
        # Equal counts and means across variants -> trace-one-step; equal etas -> smaller eta.
        vals = {("native@0.004", "d1-g1", 1): (0.6, 0.4), ("native@0.008", "d1-g1", 1): (0.6, 0.4),
                ("trace-one-step@0.008", "d1-g1", 1): (0.6, 0.4),
                ("trace-one-step@0.016", "d1-g1", 1): (0.6, 0.4)}
        a = analyze(record(vals))
        self.assertEqual(a["variant"], "trace-one-step")
        self.assertEqual(a["chosenEta"]["trace-one-step"]["eta"], 0.008)
        self.assertEqual(a["schedule"]["stretch"], 1)
        # Equal learning-cell count across stretches -> the smaller stretch.
        vals = {("native@0.004", "d1-g1", 1): (0.6, 0.4), ("native@0.004", "d2-g1", 3): (0.6, 0.4)}
        self.assertEqual(analyze(record(vals))["schedule"]["stretch"], 1)

    def test_only_final_cell(self):
        a = analyze(record({("native@0.004", "dopen-gopen", 1): (0.6, 0.5)}))
        self.assertEqual(a["schedule"]["stages"], [{"cell": "dopen-gopen", "share": 1.0}])

    def test_negative_branches(self):
        a = analyze(record({}))
        self.assertEqual((a["exit"], a["branch"]), ("NEGATIVE", "D1"))
        b = analyze(record({}, rand=(0.0, 0)))
        self.assertEqual((b["exit"], b["branch"]), ("NEGATIVE", "D1-prime"))

    def test_errors_score_zero(self):
        r = record({("native@0.004", "d1-g1", 1): (0.6, 0.3)})
        for x in r["runs"]:
            if x["arm"] == "native@0.004|d1-g1|x1" and x["seed"] == 102:
                x["status"], x["reason"], x["scores"] = "error", "diverged", {"primary": None}
        t = analyze(r)["table"]["native@0.004"]["d1-g1|x1"]
        self.assertEqual((t["errors"], t["frozen"]), (1, 0.15))
        self.assertEqual(t["class"], "partial")

    def test_integrity_fails_closed(self):
        for field, value, msg in (("decisions", 11, "budget"), ("oracle", 1, "oracle")):
            r = record({})
            x = next(x for x in r["runs"] if x["arm"].startswith("native"))
            if field == "decisions":
                x["scores"]["training"]["decisions"] = value
            else:
                x["scores"]["policyOracleQueries"] = value
            with self.assertRaisesRegex(ValueError, msg):
                analyze(r)
        r = record({})
        r["runs"][0]["scores"]["frozen"]["maxGoalsPerRepeat"] = 2
        with self.assertRaisesRegex(ValueError, "blind"):
            analyze(r)

    def test_missing_or_duplicate_rows_fail(self):
        r = record({})
        r2 = copy.deepcopy(r)
        r2["runs"].pop()
        with self.assertRaises(ValueError):
            analyze(r2)
        r3 = copy.deepcopy(r)
        r3["runs"].append(copy.deepcopy(r3["runs"][0]))
        with self.assertRaises(ValueError):
            analyze(r3)


if __name__ == "__main__":
    unittest.main()
