"""Mutation tests: every injected corruption of pinned M0 evidence must fail closed."""
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from m0_evidence_guard import PINS, RESULTS, blob_sha, check_all


class GuardTests(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        for pin in PINS:
            for key in ("raw", "analysis"):
                shutil.copy(RESULTS / pin[key], self.dir / pin[key])
        for manifest in ("m0c-sealed-families-manifest-2026-11-30.json",
                         "m0c-sealed-families-v13-manifest-2026-11-30.json"):
            shutil.copy(RESULTS / manifest, self.dir / manifest)

    def tearDown(self):
        shutil.rmtree(self.dir)

    def mutate_raw(self, pin, fn, repin=True):
        path = self.dir / pin["raw"]
        rec = json.loads(path.read_text())
        fn(rec)
        raw = json.dumps(rec).encode()
        path.write_bytes(raw)
        return [{**pin, "blob": blob_sha(raw)}] if repin else [pin]

    def test_pinned_evidence_reproduces(self):
        self.assertEqual(check_all(PINS, self.dir), [])

    def test_mutations_fail_closed(self):
        for pin in PINS:
            mutations = {
                "omitted failed row": lambda r: r["runs"].remove(
                    next(x for x in r["runs"] if x["status"] != "ok")),
                "omitted ok row": lambda r: r["runs"].pop(0),
                "extra decision": lambda r: next(x for x in r["runs"] if x["status"] == "ok")[
                    "scores"]["training"].update(decisions=10**6),
                "failed row laundered": lambda r: next(x for x in r["runs"] if x["status"] != "ok")
                .update(status="ok"),
                "empty metrics": lambda r: r.update(metrics={}),
                "score changed": lambda r: _bump_score(r),
            }
            for name, fn in mutations.items():
                rec = json.loads((RESULTS / pin["raw"]).read_text())
                if name.startswith(("omitted failed", "failed row")) and all(
                        x["status"] == "ok" for x in rec["runs"]):
                    continue
                self.setUp()
                pins = self.mutate_raw(pin, fn)
                self.assertTrue(check_all(pins, self.dir), f"{pin['raw']}: {name} not detected")

    def test_v13_specific_mutations_fail_closed(self):
        """Blueprint v1.3 WP4: schedule, curriculum-budget and sealed-hash corruptions."""
        def learner(r):
            return next(x for x in r["runs"] if x["status"] == "ok" and x["scores"]["training"].get("stages"))
        kinds = {
            "curriculum": {
                "schedule differs between arms": lambda r: learner(r)["scores"]["training"]["stages"].reverse(),
                "curriculum decisions left out": lambda r: learner(r)["scores"]["training"]["stages"][0]
                .update(decisions=0),
            },
            "sealed_v13": {
                "schedule differs between arms": lambda r: learner(r)["scores"]["training"]["stages"].reverse(),
                "sealed hash changed after training": lambda r: next(
                    x for x in r["runs"] if x["status"] == "ok")["scores"]["sealedHashes"].update(comb="0" * 64),
            },
        }
        for pin in PINS:
            for name, fn in kinds.get(pin["analyzer"], {}).items():
                self.setUp()
                pins = self.mutate_raw(pin, fn)
                self.assertTrue(check_all(pins, self.dir), f"{pin['raw']}: {name} not detected")

    def test_unrepinned_byte_change_is_detected(self):
        pin = PINS[0]
        pins = self.mutate_raw(pin, lambda r: r.update(commit="0000000"), repin=False)
        self.assertTrue(any("bytes changed" in e for e in check_all(pins, self.dir)))

    def test_tampered_analysis_is_detected(self):
        pin = PINS[0]
        path = self.dir / pin["analysis"]
        a = json.loads(path.read_text())
        a["chosen"]["native"]["exit"] = "PASS"
        path.write_text(json.dumps(a))
        self.assertTrue(check_all(PINS, self.dir))


def _bump_score(record):
    for row in record["runs"]:
        if row["status"] == "ok":
            for key in ("dev", "scattered", "rooms", "frozen", "comb"):
                if key in row["scores"]:
                    s = row["scores"][key]
                    s["success"] = min(1.0, s["success"] + 0.25) if s["success"] < 0.75 else 0.0
            if row["arm"].startswith(("fixed:native", "brain", "native", "trace-one-step")):
                return


if __name__ == "__main__":
    unittest.main()
