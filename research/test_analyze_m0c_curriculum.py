"""WP2 analyzer: gate decisions, branches and fail-closed integrity on synthetic records."""
import copy
import unittest

from analyze_m0c_curriculum import analyze, stage_budgets

GRIDS = {"brain": [0.001, 0.002], "q": [0.1, 0.2]}
ARMS = ["brain-absolute", "brain-relative", "brain-blind", "q-relative", "random"]
STAGES = [{"cell": "d1-g1", "share": 0.5}, {"cell": "dopen-gopen", "share": 0.5}]
SEEDS = [101, 102, 103, 104]
BUDGET = 11


def sc(v, blind=False):
    return {"success": v, "maxGoalsPerRepeat": 1 if blind else 2}


def row(arm, p, seed, train=0.0, dev=0.0, held=0.0, status="ok"):
    kind = arm.split("-")[0]
    learner = kind in GRIDS
    blind = arm in ("brain-blind", "random")
    stages = [{"cell": s["cell"], "decisions": n} for s, n in zip(STAGES, stage_budgets(STAGES, BUDGET))]
    scores = {"training": {"decisions": BUDGET if learner else 0, "stages": stages if learner else []},
              "train": sc(train, blind), "dev": sc(dev, blind), "scattered": sc(held, blind),
              "barrier": sc(held, blind), "x3": {"dev": sc(dev), "scattered": sc(held), "barrier": sc(held)},
              "primary": {"success": dev}, "policyOracleQueries": 0}
    if kind == "brain":
        scores["variant"] = "native"
    r = {"arm": f"{arm}@{p}" if learner else arm, "seed": seed, "split": "dev-curriculum",
         "status": status, "reason": None if status == "ok" else "x", "seconds": 0.1,
         "checkpoint": None, "scores": scores}
    return r


def record(vals):
    """vals[(arm, p)] = (train, dev, held) or per-seed list of tuples."""
    runs = []
    for arm in ARMS:
        kind = arm.split("-")[0]
        ps = GRIDS[kind] if kind in GRIDS else [None]
        for p in ps:
            for i, s in enumerate(SEEDS):
                v = vals.get((arm, p), (0.0, 0.0, 0.0))
                if isinstance(v, list):
                    v = v[i]
                runs.append(row(arm, p, s, *v))
    rec = {"experiment": "brain-world/m0c-curriculum-gate", "commit": "abc", "runs": runs,
           "config": {"seeds": SEEDS, "budget": BUDGET, "grids": GRIDS, "arms": ARMS,
                      "schedule": {"variant": "native", "stretch": 3, "stages": STAGES}, "selection": {}}}
    for arm in ARMS:
        kind = arm.split("-")[0]
        if kind in GRIDS:
            curve = [(p, sum((vals.get((arm, p), (0, 0, 0)) if not isinstance(vals.get((arm, p)), list)
                              else vals[(arm, p)][0])[1:2]) or 0) for p in GRIDS[kind]]
            rec["config"]["selection"][arm] = {"selected": None, "curve": curve}
    return rec


def fix_selection(rec):
    """Record the analyzer's own selection (tests target the gate, not the bookkeeping check)."""
    try:
        analyze(rec)
    except ValueError as e:
        if "selection" not in str(e):
            raise
    for arm in ARMS:
        kind = arm.split("-")[0]
        if kind in GRIDS:
            by = {}
            for r in rec["runs"]:
                if r["arm"].startswith(arm + "@"):
                    p = float(r["arm"].split("@")[1])
                    by.setdefault(p, []).append(r["scores"]["dev"]["success"] if r["status"] == "ok" else 0)
            best = GRIDS[kind][0]
            for p in GRIDS[kind]:
                if sum(by[p]) / len(by[p]) > sum(by[best]) / len(by[best]) + 1e-12:
                    best = p
            rec["config"]["selection"][arm]["selected"] = best
    return rec


class Gate(unittest.TestCase):
    def test_uninformative_when_flat(self):
        a = analyze(fix_selection(record({})))
        self.assertEqual(a["gate"]["decision"], "UNINFORMATIVE")
        self.assertEqual(a["branch"], "D1")
        self.assertFalse(a["wp3"]["runWp3"])

    def test_pass_and_d3(self):
        a = analyze(fix_selection(record({("brain-absolute", 0.002): (0.6, 0.4, 0.3),
                                          ("brain-blind", 0.001): (0.6, 0.1, 0.1)})))
        self.assertEqual(a["gate"]["decision"], "PASS")
        self.assertEqual(a["gate"]["candidate"], "brain-absolute")
        self.assertEqual(a["gate"]["candidateParam"], 0.002)
        self.assertEqual(a["branch"], "D3")
        self.assertTrue(a["wp3"]["runWp3"])
        self.assertAlmostEqual(a["arms"]["brain-absolute"]["trainToHeldoutDrop"], 0.3)

    def test_d4_relative_transfers(self):
        a = analyze(fix_selection(record({("brain-relative", 0.001): (0.9, 0.8, 0.7),
                                          ("brain-absolute", 0.001): (0.6, 0.4, 0.2)})))
        self.assertEqual(a["gate"]["candidate"], "brain-relative")
        self.assertEqual(a["branch"], "D4")

    def test_fail_low_train_and_d2(self):
        a = analyze(fix_selection(record({("brain-absolute", 0.002): (0.2, 0.3, 0.0),
                                          ("q-relative", 0.1): (0.8, 0.3, 0.1)})))
        self.assertEqual(a["gate"]["decision"], "FAIL")
        self.assertEqual(a["branch"], "D2")

    def test_fail_not_above_blind(self):
        a = analyze(fix_selection(record({("brain-absolute", 0.002): (0.6, 0.3, 0.0),
                                          ("brain-blind", 0.002): (0.6, 0.3, 0.0)})))
        self.assertEqual(a["gate"]["decision"], "FAIL")


class Integrity(unittest.TestCase):
    def setUp(self):
        self.rec = fix_selection(record({("brain-absolute", 0.002): (0.6, 0.4, 0.3)}))
        analyze(self.rec)

    def mutate(self, fn, msg):
        r = copy.deepcopy(self.rec)
        fn(r)
        with self.assertRaisesRegex(ValueError, msg):
            analyze(r)

    def test_mutations_fail_closed(self):
        self.mutate(lambda r: r["runs"].pop(), "missing")
        self.mutate(lambda r: r["runs"].append(copy.deepcopy(r["runs"][0])), "duplicate")
        self.mutate(lambda r: r["runs"][0]["scores"]["training"].update(decisions=BUDGET - 1), "budget")
        self.mutate(lambda r: r["runs"][0]["scores"]["training"]["stages"][0].update(decisions=4), "stage budget")
        self.mutate(lambda r: r["runs"][0]["scores"]["training"]["stages"][0].update(cell="d2-g2"), "schedule")
        self.mutate(lambda r: r["runs"][0]["scores"].update(variant="trace-one-step"), "variant")
        self.mutate(lambda r: r["runs"][0]["scores"].update(policyOracleQueries=1), "oracle")
        self.mutate(lambda r: r["runs"][-1]["scores"]["dev"].update(maxGoalsPerRepeat=2), "blind")
        self.mutate(lambda r: r["config"]["selection"]["brain-absolute"].update(selected=0.001), "selection")
        self.mutate(lambda r: r["config"].update(seeds=[1, 2, 3, 4]), "non-development")

    def test_error_rows_score_zero(self):
        r = copy.deepcopy(self.rec)
        for x in r["runs"]:
            if x["arm"] == "brain-absolute@0.002" and x["seed"] == 101:
                x["status"], x["reason"] = "error", "diverged"
        a = analyze(fix_selection(r))
        self.assertAlmostEqual(a["arms"]["brain-absolute"]["train"], 0.45)


if __name__ == "__main__":
    unittest.main()
