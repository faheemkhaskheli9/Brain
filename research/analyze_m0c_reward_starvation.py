"""Blueprint v1.3 WP1 analyzer: classify reward starvation, choose the Brain variant and freeze
the WP2 curriculum schedule. Every rule is fixed in the preregistration
(research/m0c-reward-starvation-protocol-2026-11-30.md); rows that errored score 0.

Usage: python research/analyze_m0c_reward_starvation.py RESULT.json [--out ANALYSIS.json]
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict

from result_schema import validate

LEARN = 0.25          # frozen completion at the fixture deadline
MARGIN = 0.01         # Brain delivery rate must exceed random's by more than 1 pp
FINAL = "dopen-gopen"
FINAL_SHARE = 0.5
TIE_VARIANT = "trace-one-step"


def level(v: str) -> int:
    return 9 if v == "open" else int(v)


def cell_order(cell: str) -> tuple[int, int]:
    d, g = cell.split("-")
    return level(d[1:]), level(g[1:])


def aggregate(record: dict) -> dict:
    groups = defaultdict(list)
    for r in record["runs"]:
        label, cell, stretch = r["arm"].split("|")
        groups[(label, cell, int(stretch[1:]))].append(r)
    out = {}
    for key, rows in groups.items():
        ok = [r for r in rows if r["status"] == "ok"]
        n = len(rows)
        out[key] = {
            "seeds": n, "errors": n - len(ok),
            "deliveryRate": sum(r["scores"]["deliveryRate"] for r in ok) / n,
            "frozen": sum(r["scores"]["frozen"]["success"] for r in ok) / n,
            "afterFirstReward": sum(r["scores"]["afterFirstReward"] for r in ok) / n,
            "deliveries": sum(r["scores"]["training"]["deliveries"] for r in ok),
        }
    return out


def classify(brain: dict, rand: dict) -> str:
    if brain["frozen"] >= LEARN:
        return "learns"
    above = brain["deliveryRate"] > rand["deliveryRate"] + MARGIN
    if above:
        return "partial"
    return "no-reward" if rand["deliveries"] == 0 else "credit-limited"


def analyze(record: dict) -> dict:
    if validate(record):
        raise ValueError("invalid brain-result/1 record")
    if not record["runs"]:
        raise ValueError("no rows")
    budget = record["config"]["budget"]
    for r in record["runs"]:
        if r["status"] != "ok":
            continue
        s = r["scores"]
        if s["training"]["decisions"] != budget:
            raise ValueError("training budget mismatch " + r["arm"])
        if s.get("policyOracleQueries") != 0:
            raise ValueError("policy oracle call " + r["arm"])
        if r["arm"].startswith("random|") and s["frozen"]["maxGoalsPerRepeat"] > 1:
            raise ValueError("goal-blind ceiling violated")
    agg = aggregate(record)
    variants = record["config"]["variants"]
    cells = record["config"]["cells"]
    stretches = record["config"]["stretches"]
    seeds = len(record["config"]["seeds"])
    units = [(c, s) for c in cells for s in stretches]
    for c, s in units:
        for label in ["random"] + [f"{v}@{e}" for v, cfg in variants.items() for e in cfg["etas"]]:
            if agg.get((label, c, s), {}).get("seeds") != seeds:
                raise ValueError(f"missing or duplicate rows for {label} {c} x{s}")
    table = {}
    for v, cfg in variants.items():
        for eta in cfg["etas"]:
            label = f"{v}@{eta}"
            table[label] = {f"{c}|x{s}": {**agg[(label, c, s)],
                                          "random": agg[("random", c, s)],
                                          "class": classify(agg[(label, c, s)], agg[("random", c, s)])}
                            for c, s in units}

    def stats(label):
        t = table[label]
        return (sum(u["class"] == "learns" for u in t.values()),
                sum(u["frozen"] for u in t.values()) / len(t))

    chosen_eta = {}
    for v, cfg in variants.items():
        best = None
        for eta in cfg["etas"]:            # grid order is ascending, so ties keep the smaller eta
            n, m = stats(f"{v}@{eta}")
            if best is None or n > best[1] or (n == best[1] and m > best[2] + 1e-12):
                best = (eta, n, m)
        chosen_eta[v] = {"eta": best[0], "learningUnits": best[1], "meanFrozen": best[2]}
    ranked = sorted(variants, key=lambda v: (-chosen_eta[v]["learningUnits"],
                                             -round(chosen_eta[v]["meanFrozen"], 12),
                                             v != TIE_VARIANT))
    variant = ranked[0]
    label = f"{variant}@{chosen_eta[variant]['eta']}"
    t = table[label]
    per_stretch = {s: [c for c in cells if t[f"{c}|x{s}"]["class"] == "learns"] for s in stretches}
    best_s = max(stretches, key=lambda s: (len(per_stretch[s]), -s))
    learned = per_stretch[best_s]
    classes = [u["class"] for u in t.values()]
    if not learned:
        branch = "D1" if any(c in ("credit-limited", "partial") for c in classes) else "D1-prime"
        decision = {"exit": "NEGATIVE", "branch": branch, "schedule": None}
    else:
        early = sorted((c for c in learned if c != FINAL), key=cell_order)
        stages = [{"cell": c, "share": (1 - FINAL_SHARE) / len(early)} for c in early]
        stages.append({"cell": FINAL, "share": FINAL_SHARE if early else 1.0})
        decision = {"exit": "PASS", "branch": None,
                    "schedule": {"variant": variant, "eta": chosen_eta[variant]["eta"],
                                 "stretch": best_s, "stages": stages}}
    counts = {lab: {k: sum(u["class"] == k for u in tab.values())
                    for k in ("learns", "partial", "credit-limited", "no-reward")}
              for lab, tab in table.items()}
    return {"protocol": "m0c-reward-starvation-v1.3-wp1",
            "rules": {"learn": LEARN, "margin": MARGIN, "finalShare": FINAL_SHARE,
                      "tieVariant": TIE_VARIANT},
            "table": table, "classCounts": counts, "chosenEta": chosen_eta, "variant": variant,
            "learningCellsByStretch": {str(s): per_stretch[s] for s in stretches},
            **decision}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("result")
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    res = analyze(json.load(open(a.result, encoding="utf-8")))
    text = json.dumps(res, indent=1, sort_keys=True) + "\n"
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text)
    print("variant", res["variant"], res["chosenEta"][res["variant"]], "exit", res["exit"], res["branch"] or "")
    print("schedule", json.dumps(res["schedule"]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
