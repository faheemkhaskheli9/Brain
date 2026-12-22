BRAIN LOCAL   /   Windows 10 22H2 or Windows 11 x64
From the repository root run tools\windows\Brain.cmd to install and start.
Run the same command for later sessions. Internet and WinGet
(App Installer) are needed for initial downloads. Allow 20 GB free as a
starting estimate, plus room for caches and experiment data.
Review any installation prompts. No paid API key required.

What changes
  Installs missing Python 3.12, Git, Node LTS and Ollama via WinGet.
  Uses the checkout containing this launcher. Requires the original GitHub origin
  over HTTPS or SSH. No clone, pull, reset, branch switch or automatic commit.
  Any older checkout under %USERPROFILE%\BrainLocal is left alone.
  Environments, server log and Aider session history live in %USERPROFILE%\BrainLocal.
  Use Shell.cmd and git status to inspect your working tree.
  Two isolated Python environments hold Brain research dependencies and Aider.
  Downloads qwen3.5:4b to Ollama's model store. A dedicated local Ollama
  process uses 127.0.0.1:11447 with cloud features off and an 8192-token
  default. Clients may request a different context. No system-wide Ollama
  settings are changed. This is local inference, not a network sandbox.
  The normal Ollama tray application may also run separately.
  The server started by this script stops when Aider exits normally.

First task in Aider
  /read-only research/test_agent_learning.py
  /ask Explain one existing test and suggest a missing edge case.
  /drop research/test_agent_learning.py
  /add research/test_agent_learning.py
  Add one regression test for that edge case. Only edit the test file.
  /run python research/test_agent_learning.py
  /diff
  /exit

Review edits in Shell.cmd with git diff and git status. No automatic commit
or push. Aider can change real files. Review commands before approving them.
Keep tasks small. This is a supervised coding assistant, not an autonomous lab.

Other launchers
  Shell.cmd   Project terminal. Try python research/check_claims.py or
              python -m http.server 8000 --bind 127.0.0.1
              Then visit http://127.0.0.1:8000/game/world/ or /game/ecosystem/
  Check.cmd   Run Brain agent-learning tests and ecosystem seed 1.
  Repair.cmd  Repeat setup and checks. Does not reset your checkout.
  Run Brain.cmd first. The test_launcher.py tests are for launcher development.

Troubleshooting
  If PATH is stale, close the window and reopen Brain.cmd.
  For WinGet errors, update Windows App Installer or install the reported
  missing package manually. If the model fails, update Ollama, close other
  GPU applications and inspect %USERPROFILE%\BrainLocal\ollama.log.
  For a busy port, close the previous Brain session before starting another.
  Aider may warn about unknown model pricing. Local inference uses no API key.
  If an install fails, keep the first error and rerun Repair.cmd after fixing it.
  Back up or push all work before removing the BrainLocal directory.

Development
  From the repository root run python -m unittest discover -s tools/windows
  with Python 3.12. The tests use temporary Git repositories and mock Ollama.
  Review the checkout and its dependencies before installing or running it.
