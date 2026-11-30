"""Blueprint v1.2/v1.3 WP4: pin the archived WP1-WP3 evidence and re-derive every analysis.

For each pinned artifact: the raw brain-result/1 bytes must match their git blob SHA, the raw
file must pass result_schema validation, and re-running the preregistered analyzer must
reproduce the committed analysis exactly. Any edit, dropped row or silently changed decision
fails closed. Updating a pin requires editing PINS in a reviewed change.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import analyze_m0c_curriculum
import analyze_m0c_goal_coding
import analyze_m0c_reward_starvation
import analyze_m0c_sealed
import analyze_m0c_sealed_v13
import analyze_m0c_step_norm
from result_schema import validate

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "research" / "results"

PINS = [
    {"raw": "m0c-step-norm-windows-2026-11-30.json",
     "analysis": "m0c-step-norm-analysis-2026-11-30.json",
     "blob": "17aea177f6f43c809628e750f94b3dc9118eac7e", "analyzer": "step_norm"},
    {"raw": "m0c-goal-coding-10seed-2026-11-30.json",
     "analysis": "m0c-goal-coding-analysis-2026-11-30.json",
     "blob": "4c61e839b2ea53ed64722d6b04c6a80f35b03fd7", "analyzer": "goal_coding"},
    {"raw": "m0c-sealed-confirmation-20seed-2026-11-30.json",
     "analysis": "m0c-sealed-confirmation-analysis-2026-11-30.json",
     "blob": "0469209011447b721c0020eadce75a652b77e7bc", "analyzer": "sealed"},
    {"raw": "m0c-reward-starvation-10seed-2026-11-30.json",
     "analysis": "m0c-reward-starvation-analysis-2026-11-30.json",
     "blob": "eeb107173d7bac5d2df1066e6a887459e5fe6165", "analyzer": "reward_starvation"},
    {"raw": "m0c-curriculum-gate-10seed-2026-11-30.json",
     "analysis": "m0c-curriculum-gate-analysis-2026-11-30.json",
     "blob": "5633680afa422cd123ccfbbcc9fbe08637114bf3", "analyzer": "curriculum"},
]


def blob_sha(raw: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()


def reanalyze(kind: str, record: dict) -> dict:
    if kind == "step_norm":
        return analyze_m0c_step_norm.analyze(record)
    if kind == "goal_coding":
        return analyze_m0c_goal_coding.analyze(record)
    if kind == "sealed":
        manifest = json.loads((RESULTS / "m0c-sealed-families-manifest-2026-11-30.json")
                              .read_text(encoding="utf-8"))
        return analyze_m0c_sealed.analyze(record, manifest)
    if kind == "reward_starvation":
        return analyze_m0c_reward_starvation.analyze(record)
    if kind == "curriculum":
        return analyze_m0c_curriculum.analyze(record)
    if kind == "sealed_v13":
        manifest = json.loads((RESULTS / "m0c-sealed-families-v13-manifest-2026-11-30.json")
                              .read_text(encoding="utf-8"))
        return analyze_m0c_sealed_v13.analyze(record, manifest)
    raise ValueError("unknown analyzer " + kind)


def check_pin(pin: dict, results: Path = RESULTS) -> list[str]:
    errors = []
    raw = (results / pin["raw"]).read_bytes()
    if blob_sha(raw) != pin["blob"]:
        errors.append(f"{pin['raw']}: archived bytes changed")
    record = json.loads(raw)
    errors += [f"{pin['raw']}: {e}" for e in validate(record)]
    try:
        fresh = json.loads(json.dumps(reanalyze(pin["analyzer"], record)))
    except (ValueError, KeyError, TypeError) as e:
        return errors + [f"{pin['raw']}: analyzer rejected the record: {e}"]
    stored = json.loads((results / pin["analysis"]).read_text(encoding="utf-8"))
    if fresh != stored:
        errors.append(f"{pin['analysis']}: committed analysis differs from recomputation")
    return errors


def check_all(pins=PINS, results: Path = RESULTS) -> list[str]:
    return [e for pin in pins for e in check_pin(pin, results)]


if __name__ == "__main__":
    problems = check_all()
    for p in problems:
        print("FAIL", p)
    if problems:
        raise SystemExit(1)
    print(f"{len(PINS)} pinned M0 evidence artifacts re-derived exactly")
