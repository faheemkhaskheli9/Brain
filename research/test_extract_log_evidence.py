"""The log extractor must rebuild archived results exactly and fail closed on damage."""
import base64
import gzip
import unittest
from pathlib import Path

from extract_log_evidence import parse

ARCHIVED = Path(__file__).resolve().parent / "results" / "sweep-timeout-2026-11-30.json"


def log_lines(raw: bytes, name="timeout", size=4000, prefix="2026-11-30T00:00:00.0Z "):
    b = base64.b64encode(gzip.compress(raw, mtime=0)).decode()
    lines = [f"{prefix}SWEEP_B64 {name} {i // size:05d} {b[i:i + size]}" for i in range(0, len(b), size)]
    return lines + [f"{prefix}SWEEP_END {name} {len(raw)}"]


class ExtractTests(unittest.TestCase):
    def setUp(self):
        self.raw = ARCHIVED.read_bytes()
        self.lines = log_lines(self.raw, size=500)
        self.assertGreater(len(self.lines), 3)

    def test_round_trip_is_exact(self):
        self.assertEqual(parse(["noise"] + self.lines + ["more noise"]), {"timeout": self.raw})

    def test_shuffled_lines_still_exact(self):
        self.assertEqual(parse(list(reversed(self.lines)))["timeout"], self.raw)

    def test_missing_chunk_fails(self):
        with self.assertRaises(ValueError):
            parse(self.lines[:1] + self.lines[2:])

    def test_missing_end_fails(self):
        with self.assertRaises(ValueError):
            parse(self.lines[:-1])

    def test_wrong_size_fails(self):
        bad = self.lines[:-1] + [self.lines[-1].replace(str(len(self.raw)), str(len(self.raw) + 1))]
        with self.assertRaisesRegex(ValueError, "bytes decoded"):
            parse(bad)

    def test_conflicting_duplicate_fails(self):
        dup = self.lines[0][:-4] + "AAAA"
        with self.assertRaisesRegex(ValueError, "conflicting"):
            parse(self.lines + [dup])

    def test_schema_failure_fails(self):
        with self.assertRaisesRegex(ValueError, "schema"):
            parse(log_lines(b'{"schema": "brain-result/1", "metrics": {}}'))


if __name__ == "__main__":
    unittest.main()
