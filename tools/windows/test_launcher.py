import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import brain as b
ORIGINAL_REPO = b.REPO


class Tests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        for ctx in (patch.dict(os.environ), patch.object(b, "BASE", root),
                    patch.object(b, "REPO", root / "Brain")):
            ctx.start()
            self.addCleanup(ctx.stop)

    def test_repository_relative_to_launcher(self):
        self.assertEqual(Path(b.__file__).resolve().parents[2], ORIGINAL_REPO)

    def test_existing(self):
        b.REPO.mkdir()
        with self.assertRaises(RuntimeError):
            b.checkout()
        subprocess.run(["git", "init", "-q"], cwd=b.REPO, check=True)
        subprocess.run(["git", "remote", "add", "origin", b.URL], cwd=b.REPO, check=True)
        file = b.REPO / "AGENTS.md"
        file.write_text("unsaved work")
        b.checkout()
        self.assertEqual(file.read_text(), "unsaved work")

    def test_missing(self):
        with self.assertRaises(RuntimeError):
            b.checkout()
        self.assertFalse(b.REPO.exists())

    def test_ssh_branch(self):
        b.REPO.mkdir()
        def git(*args):
            return subprocess.check_output(["git", *args], cwd=b.REPO)
        git("init", "-q", "-b", "my-experiment")
        git("remote", "add", "origin", "git@github.com:faheemkhaskheli9/Brain.git")
        f = b.REPO / "AGENTS.md"
        f.write_text("staged")
        git("add", "AGENTS.md")
        f.write_text("local")
        before = git("status", "--porcelain", "-b")
        b.checkout()
        self.assertEqual(before, git("status", "--porcelain", "-b"))
        self.assertEqual(git("show", ":AGENTS.md"), b"staged")
        self.assertEqual(f.read_text(), "local")

    def test_wrong_remote(self):
        (b.REPO / ".git").mkdir(parents=True)
        (b.REPO / "AGENTS.md").touch()
        with patch.object(subprocess, "check_output", return_value="other"), self.assertRaises(RuntimeError):
            b.checkout()

    def simulate(self, answer):
        with patch.object(subprocess, "Popen") as server, patch.object(b, "run") as run, \
                patch.object(b, "api", side_effect=[{"models": []}, {"response": answer}]):
            server.return_value.poll.return_value = None
            try:
                b.session(True)
            finally:
                server.return_value.terminate.assert_called_once()
            self.assertEqual(run.call_args.kwargs["cwd"], b.REPO)
            self.assertIn("--no-auto-commits", run.call_args.args)
            self.assertEqual(os.environ["OLLAMA_NO_CLOUD"], "1")
            self.assertEqual(os.environ["OLLAMA_API_BASE"], b.HOST)

    def test_empty_answer(self):
        with self.assertRaises(RuntimeError):
            self.simulate("")
        self.assertFalse((b.BASE / "ready-git-v1").exists())

    def test_setup(self):
        self.simulate("OK")
        self.assertTrue((b.BASE / "ready-git-v1").exists())


if __name__ == "__main__":
    unittest.main()
