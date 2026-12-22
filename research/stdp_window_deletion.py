"""Does the STDP window shape decide whether a learned spike-pattern detector survives missing spikes? (H053)

Tests a claim from Danesh et al. 2026, arXiv:2612.04176 (preprint; see
research/literature-scan-2026-12-22.md): for one leaky integrate-and-fire neuron that learns a
repeating spike pattern hidden in Poisson noise, post-before-pre depression shrinks the detector's
spare-input margin so that one missing input spike can silence it, while a window with no
post-before-pre depression and a ~1 ms post-before-pre potentiating lobe keeps spare inputs.

Toy, after Masquelier, Guyonneau & Thorpe 2008 (doi:10.1371/journal.pone.0001377): N afferents fire
Poisson spikes at RATE; the stream is cut into L ms segments, and each segment is, with probability
P_PATTERN (never twice in a row), one frozen Poisson segment (the pattern), otherwise fresh noise, so
every afferent has the same rate inside and outside the pattern. The neuron is event driven: every
input spike adds EPS * w_i to v, v decays with TAU_M, and v >= 1 fires a spike and resets v to 0.
Pairing is nearest-spike: at a post spike each afferent's last pre spike is paired (d = t_post -
t_pre >= 0); at a pre spike the last post spike is paired (d < 0). Weights are clipped to [0, 1].

Arms (d in ms, positive = pre before post):
  A  game   the Brain Lab rule in game/sim.py: +a exp(-d/20) for d >= 0, -a exp(d/20) for d < 0,
            equal gains, no per-spike term. Only the gain a is shared with the other arms.
  B  paper  +a for 0 <= d <= 4; -A_D exp(-(d-4)/20) for d > 4 (leading inputs are depressed);
            +A_LOBE for -1 <= d < 0; 0 for d < -1; and W_OUT added to every weight per post spike.
  C  paper + post-before-pre depression: B with -A_C exp(d/20) for d < -1. One factor changed.

Pilot log (dev seeds 100-104, before any held-out run): with A_C = A_P = 0.03 arm C learned 0/5
(every weight fell to 0); A_C in {0.003, 0.006, 0.01, 0.015} gave 4/5, 3/5, 3/5, 4/5. Frozen at
A_C = A_D = 0.015 (B's own depression gain, not the best-looking value). Arm A (game rule) learned 0/5
at every setting: all weights went to 1 and it fired ~180 Hz; it is kept unchanged as the game's rule.
Added after the pilot, before the held-out run: a secondary unfiltered readout (k = 1 hit rate on all
seeds where the arm detected anything), because in the pilot one C seed (101) was fragile
(k = 1 hit 0.24) but missed the learned bar (hit 0.80), so the filter alone would hide it.

Pre-registered (written here before the held-out run):
  Gains     tuned on dev seeds 100-104 only, so that arm B learns; then frozen. Seeds 0-19 held out.
  Learned   intact test (plasticity off, TEST_S seconds, new noise): hit rate >= 0.9 (a post spike
            within the pattern segment) and false alarms <= 1 Hz outside pattern segments.
  Deletion  for each pattern presentation in the test stream, delete k in {1, 2, 3} pattern spikes,
            drawn at random from the spikes of strong afferents (w > 0.5) that arrive before the
            neuron's intact first-spike latency in that presentation. Same noise, same deletions
            draw for all arms per seed. Hit rate at k is measured on the presentations the intact
            neuron detected.
  Primary   seeds where both B and C learned: hit rate at k = 1, B vs C, two-sided exact sign test.
            Prediction: B > C. Refuted if B <= C on average or the sign test p >= 0.05.
  Secondary A vs B the same way at k = 1; learn counts per arm; hit rates at k = 2, 3; the margin
            (strong-afferent spikes before the intact latency) per arm.

Run: python research/stdp_window_deletion.py            (held-out seeds 0-19)
     python research/stdp_window_deletion.py dev [A_C] [arms]   (pilot on dev seeds 100-104)
"""
import csv
import math
import sys
from pathlib import Path

import numpy as np

N, RATE, L, P_PATTERN = 200, 10.0, 50.0, 0.25  # afferents, Hz, ms, pattern probability per segment
TAU_M, EPS = 10.0, 0.12                        # ms; EPSP size per unit weight (threshold = 1)
TRAIN_S, TEST_S = 200.0, 60.0                  # seconds
A_P, A_D, A_LOBE, W_OUT = 0.03, 0.015, 0.03, -0.003  # gains (tuned on dev seeds only)
A_C = float(sys.argv[2]) if len(sys.argv) > 2 else 0.015  # arm C post-before-pre depression gain (= A_D)
TAU_STDP = 20.0
KS = (1, 2, 3)
ARMS = sys.argv[3] if len(sys.argv) > 3 else "ABC"  # pilot only: e.g. "C"


def make_pattern(rng):
    n = rng.poisson(N * RATE * L / 1000)
    t = rng.uniform(0, L, n)
    return rng.integers(0, N, n), t


def make_stream(rng, pattern, seconds):
    """Returns afferent ids, times (ms, sorted) and pattern onsets (ms)."""
    ids, times, onsets, prev = [], [], [], False
    for s in range(int(seconds * 1000 / L)):
        t0 = s * L
        if not prev and rng.random() < P_PATTERN:
            pi, pt = pattern
            ids.append(pi)
            times.append(pt + t0)
            onsets.append(t0)
            prev = True
        else:
            n = rng.poisson(N * RATE * L / 1000)
            ids.append(rng.integers(0, N, n))
            times.append(rng.uniform(t0, t0 + L, n))
            prev = False
    ids, times = np.concatenate(ids), np.concatenate(times)
    order = np.argsort(times, kind="stable")
    return ids[order], times[order], np.array(onsets)


def w_pre_before_post(arm, d):
    """Weight change for afferents whose last pre spike led the post spike by d >= 0 ms (array)."""
    if arm == "A":
        return A_P * np.exp(-d / TAU_STDP)
    return np.where(d <= 4.0, A_P, -A_D * np.exp(-(d - 4.0) / TAU_STDP))


def w_post_before_pre(arm, u):
    """Weight change for a pre spike u > 0 ms after the last post spike (scalar)."""
    if arm == "A":
        return -A_P * math.exp(-u / TAU_STDP)
    if u <= 1.0:
        return A_LOBE
    return -A_C * math.exp(-u / TAU_STDP) if arm == "C" else 0.0


def run(arm, w, ids, times, plastic):
    """Simulate; returns post spike times. Updates w in place when plastic."""
    v, t_last, last_post = 0.0, 0.0, -math.inf
    last_pre = np.full(N, -math.inf)
    posts = []
    for i, t in zip(ids.tolist(), times.tolist()):
        v *= math.exp(-(t - t_last) / TAU_M)
        t_last = t
        if plastic and last_post > -math.inf:
            w[i] = min(1.0, max(0.0, w[i] + w_post_before_pre(arm, t - last_post)))
        last_pre[i] = t
        v += EPS * w[i]
        if v >= 1.0:
            v, last_post = 0.0, t
            posts.append(t)
            if plastic:
                d = t - last_pre
                seen = np.isfinite(d)
                w[seen] += w_pre_before_post(arm, d[seen])
                if arm != "A":
                    w += W_OUT
                np.clip(w, 0.0, 1.0, out=w)
    return np.array(posts)


def score(posts, onsets, seconds):
    """Hit per onset (first spike latency or nan) and false-alarm rate (Hz)."""
    lat = np.full(len(onsets), np.nan)
    inside = np.zeros(len(posts), bool)
    for j, t0 in enumerate(onsets):
        m = (posts >= t0) & (posts < t0 + L)
        inside |= m
        if m.any():
            lat[j] = posts[m][0] - t0
    bg_s = seconds - len(onsets) * L / 1000
    return lat, (~inside).sum() / bg_s


def delete_spikes(rng, ids, times, onsets, lat, strong, k):
    """Drop k strong-afferent pattern spikes before the intact latency in each detected presentation."""
    keep = np.ones(len(times), bool)
    for t0, la in zip(onsets, lat):
        if np.isnan(la):
            continue
        lo, hi = np.searchsorted(times, [t0, t0 + la], side="left")
        cand = [j for j in range(lo, hi + 1) if j < len(times) and times[j] <= t0 + la and strong[ids[j]]]
        if cand:
            keep[rng.choice(cand, size=min(k, len(cand)), replace=False)] = False
    return ids[keep], times[keep]


def one_seed(seed):
    rng = np.random.default_rng(seed)
    pattern = make_pattern(rng)
    train = make_stream(rng, pattern, TRAIN_S)
    test = make_stream(rng, pattern, TEST_S)
    del_seed = int(rng.integers(1 << 31))
    rows = []
    for arm in ARMS:
        w = np.full(N, 0.5)
        run(arm, w, *train[:2], plastic=True)
        posts = run(arm, w, *test[:2], plastic=False)
        lat, fa = score(posts, test[2], TEST_S)
        hit = np.mean(~np.isnan(lat))
        strong = w > 0.5
        det = ~np.isnan(lat)
        margin = np.nan
        if det.any():
            ids, times = test[0], test[1]
            counts = [np.sum(strong[ids[(times >= t0) & (times <= t0 + la)]])
                      for t0, la in zip(test[2][det], lat[det])]
            margin = float(np.mean(counts))
        row = dict(seed=seed, arm=arm, hit=hit, fa_hz=fa, learned=int(hit >= 0.9 and fa <= 1.0),
                   n_strong=int(strong.sum()), margin_spikes=margin, latency_ms=float(np.nanmean(lat)) if det.any() else np.nan)
        for k in KS:
            drng = np.random.default_rng(del_seed + k)
            ids_k, times_k = delete_spikes(drng, *test[:2], test[2], lat, strong, k)
            lat_k, _ = score(run(arm, w, ids_k, times_k, plastic=False), test[2], TEST_S)
            row[f"hit_k{k}"] = float(np.mean(~np.isnan(lat_k[det]))) if det.any() else np.nan
        rows.append(row)
        print(f"seed {seed} {arm}: hit {hit:.2f} fa {fa:.2f} Hz strong {strong.sum()} margin {margin:.1f} "
              + " ".join(f"k{k} {row[f'hit_k{k}']:.2f}" for k in KS), flush=True)
    return rows


def sign_test(diffs):
    """Two-sided exact sign test p-value (zeros dropped)."""
    pos, neg = sum(d > 0 for d in diffs), sum(d < 0 for d in diffs)
    n = pos + neg
    if n == 0:
        return 1.0
    tail = sum(math.comb(n, i) for i in range(min(pos, neg) + 1)) / 2 ** n
    return min(1.0, 2 * tail)


def compare(rows, a, b, key="hit_k1"):
    by = {(r["seed"], r["arm"]): r for r in rows}
    seeds = sorted({r["seed"] for r in rows if by[(r["seed"], a)]["learned"] and by[(r["seed"], b)]["learned"]})
    diffs = [by[(s, a)][key] - by[(s, b)][key] for s in seeds]
    mean = float(np.mean(diffs)) if diffs else float("nan")
    return len(seeds), mean, sign_test(diffs)


def summarise(rows):
    for arm in ARMS:
        rs = [r for r in rows if r["arm"] == arm]
        ln = [r for r in rs if r["learned"]]
        print(f"arm {arm}: learned {len(ln)}/{len(rs)}"
              + ("".join(f"  k{k} {np.mean([r[f'hit_k{k}'] for r in ln]):.3f}" for k in KS)
                 + f"  margin {np.mean([r['margin_spikes'] for r in ln]):.1f}" if ln else ""))
        anyd = [r["hit_k1"] for r in rs if r["hit"] > 0]
        print(f"  unfiltered k1 over {len(anyd)} seeds with any detection: "
              f"mean {np.mean(anyd) if anyd else float('nan'):.3f}, below 0.5 on {sum(h < 0.5 for h in anyd)}")
    for a, b, tag in (("B", "C", "PRIMARY"), ("B", "A", "secondary")):
        if a not in ARMS or b not in ARMS:
            continue
        n, mean, p = compare(rows, a, b)
        print(f"{tag} {a} - {b} hit_k1: n={n} seeds, mean diff {mean:+.3f}, sign test p={p:.4f}")


def demo():
    """Self-check: the window functions have the signs the docstring states."""
    assert w_pre_before_post("B", np.array([2.0]))[0] > 0 > w_pre_before_post("B", np.array([10.0]))[0]
    assert w_post_before_pre("B", 0.5) > 0 and w_post_before_pre("B", 5.0) == 0.0
    assert w_post_before_pre("C", 5.0) < 0 and w_post_before_pre("A", 5.0) < 0
    assert sign_test([1] * 10) < 0.01 and sign_test([1, -1]) == 1.0


if __name__ == "__main__":
    demo()
    dev = len(sys.argv) > 1 and sys.argv[1] == "dev"
    seeds = range(100, 105) if dev else range(20)
    rows = [r for s in seeds for r in one_seed(s)]
    summarise(rows)
    if not dev:
        out = Path(__file__).parent / "data" / "stdp_window_deletion_2026-12-22.csv"
        with out.open("w", newline="") as f:
            wr = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
            wr.writeheader()
            wr.writerows(rows)
        print(f"wrote {out}")
