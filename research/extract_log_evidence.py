"""Rebuild brain-result/1 files from CI job logs (blueprint v1.3 WP0, H07).

Evidence workflows print each result as gzip+base64 chunks:

    SWEEP_B64 <name> <index> <chunk>
    SWEEP_END <name> <byte-count>

Log lines may carry a timestamp or other prefix. For every name the chunks must be
contiguous from 00000, the decoded byte count must equal SWEEP_END, and the JSON must pass
result_schema.validate. Any gap, duplicate, size mismatch or schema error fails closed.

Usage: python research/extract_log_evidence.py LOG [LOG ...] --out-dir DIR [--name NAME]
"""
from __future__ import annotations

import argparse
import base64
import gzip
import json
import re
from pathlib import Path

from result_schema import validate

CHUNK = re.compile(r"SWEEP_B64 (\S+) (\d{5}) ([A-Za-z0-9+/=]+)\s*$")
END = re.compile(r"SWEEP_END (\S+) (\d+)\s*$")


def parse(lines) -> dict[str, bytes]:
    chunks: dict[str, dict[int, str]] = {}
    ends: dict[str, int] = {}
    for line in lines:
        if m := CHUNK.search(line):
            parts = chunks.setdefault(m.group(1), {})
            i = int(m.group(2))
            if i in parts and parts[i] != m.group(3):
                raise ValueError(f"{m.group(1)}: conflicting chunk {i}")
            parts[i] = m.group(3)
        elif m := END.search(line):
            if m.group(1) in ends and ends[m.group(1)] != int(m.group(2)):
                raise ValueError(f"{m.group(1)}: conflicting SWEEP_END")
            ends[m.group(1)] = int(m.group(2))
    out = {}
    for name in sorted(set(chunks) | set(ends)):
        parts = chunks.get(name, {})
        if name not in ends:
            raise ValueError(f"{name}: missing SWEEP_END")
        if sorted(parts) != list(range(len(parts))) or not parts:
            raise ValueError(f"{name}: chunks not contiguous from 00000")
        raw = gzip.decompress(base64.b64decode("".join(parts[i] for i in range(len(parts)))))
        if len(raw) != ends[name]:
            raise ValueError(f"{name}: {len(raw)} bytes decoded, SWEEP_END says {ends[name]}")
        problems = validate(json.loads(raw))
        if problems:
            raise ValueError(f"{name}: schema: {problems[0]}")
        out[name] = raw
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("logs", nargs="+")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--name", action="append")
    a = ap.parse_args(argv)
    lines = [ln for p in a.logs for ln in Path(p).read_text(encoding="utf-8", errors="replace").splitlines()]
    files = parse(lines)
    if a.name:
        missing = set(a.name) - set(files)
        if missing:
            raise SystemExit(f"not in logs: {sorted(missing)}")
        files = {k: v for k, v in files.items() if k in a.name}
    out = Path(a.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for name, raw in files.items():
        (out / f"{name}.json").write_bytes(raw)
        print(f"{name}: {len(raw)} bytes, schema ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
