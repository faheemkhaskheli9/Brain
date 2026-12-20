"""Windows launcher for Brain. All project-specific state lives under the user's profile."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import tomllib
import urllib.request
import venv

BASE = Path.home() / "BrainLocal"
REPO = Path(__file__).resolve().parents[2]
URL = "https://github.com/faheemkhaskheli9/Brain.git"
MODEL = "qwen3.5:4b"
HOST = "http://127.0.0.1:11447"
PY = BASE / "project" / "Scripts" / "python.exe"
AIDER = BASE / "assistant" / "Scripts" / "aider.exe"


def run(*args, cwd=BASE):
    print(">", *args, flush=True)
    subprocess.run(list(map(str, args)), cwd=cwd, check=True)


def ensure_tool(name, package, candidates):
    if not shutil.which(name) and not any(p.is_file() for p in candidates):
        if not shutil.which("winget"):
            raise RuntimeError(f"Install {package} or Windows App Installer, then retry.")
        run("winget", "install", "--exact", "--id", package, "--source", "winget")
    if not shutil.which(name):
        for exe in candidates:
            if exe.is_file():
                os.environ["PATH"] = str(exe.parent) + os.pathsep + os.environ["PATH"]
                break
    if not shutil.which(name):
        raise RuntimeError(f"Reopen Brain.cmd to refresh PATH or install {package}.")
    if name != "ollama":
        run(name, "--version")


def checkout():
    print("Using existing repository:", REPO, flush=True)
    if not (REPO / ".git").exists() or not (REPO / "AGENTS.md").is_file():
        raise RuntimeError(f"Expected an existing Brain checkout at {REPO}. No clone attempted.")
    origin = subprocess.check_output(["git", "remote", "get-url", "origin"], cwd=REPO, text=True).strip()
    normalized = origin.lower().rstrip("/").removesuffix(".git")
    for prefix in ("git@github.com:", "ssh://git@github.com/"):
        if normalized.startswith(prefix):
            normalized = "https://github.com/" + normalized[len(prefix):]
    if normalized != URL.lower().removesuffix(".git"):
        raise RuntimeError(f"Unexpected Git origin in {REPO}. Check git remote -v.")
    run("git", "status", "--short", "--branch", cwd=REPO)


def install():
    local = Path(os.environ["LOCALAPPDATA"]) / "Programs"
    program = Path(os.environ["ProgramFiles"])
    ensure_tool("git", "Git.Git", [p / "Git/cmd/git.exe" for p in (program, local)])
    ensure_tool("node", "OpenJS.NodeJS.LTS", [program / "nodejs/node.exe"])
    ensure_tool("ollama", "Ollama.Ollama", [local / "Ollama/ollama.exe"])
    checkout()
    project = tomllib.loads((REPO / "pyproject.toml").read_text(encoding="utf-8"))["project"]
    deps = project["dependencies"] + project["optional-dependencies"]["research"]
    for folder, packages in [("project", [*deps, "ruff", "pytest"]),
                             ("assistant", ["aider-chat"])]:
        directory = BASE / folder
        python = directory / "Scripts/python.exe"
        if not python.exists():
            venv.create(directory, with_pip=True)
        run(python, "-m", "pip", "install", *packages)
        run(python, "-m", "pip", "check")
    run(AIDER, "--version")
    if shutil.which("nvidia-smi"):
        subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total,driver_version", "--format=csv"])


def api(endpoint, payload=None, timeout=2):
    data = None if payload is None else json.dumps(payload).encode()
    request = urllib.request.Request(HOST + "/api/" + endpoint, data=data,
                                     headers={"Content-Type": "application/json"})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=timeout) as response:
        return json.load(response)


def checks():
    run(PY, "research/test_agent_learning.py", cwd=REPO)
    run("node", "game/ecosystem/test_ecosystem.mjs", "1", cwd=REPO)


def session(setup):
    os.environ.update(OLLAMA_HOST=HOST, OLLAMA_API_BASE=HOST, OLLAMA_NO_CLOUD="1",
                      OLLAMA_NUM_PARALLEL="1", OLLAMA_MAX_LOADED_MODELS="1",
                      OLLAMA_CONTEXT_LENGTH="8192", AIDER_ANALYTICS="false")
    with (BASE / "ollama.log").open("ab") as log:
        server = subprocess.Popen(["ollama", "serve"], cwd=BASE, stdout=log, stderr=log)
        try:
            for _ in range(60):
                if server.poll() is not None:
                    raise RuntimeError("Local port 11447 unavailable or Ollama failed. See BrainLocal/ollama.log.")
                try:
                    tags = api("tags")["models"]
                    time.sleep(0.5)
                    if server.poll() is None:
                        break
                except OSError:
                    time.sleep(0.5)
            else:
                raise RuntimeError("Ollama did not start. See BrainLocal/ollama.log.")
            if not any(m["name"] == MODEL for m in tags):
                run("ollama", "pull", MODEL)
            print("Checking local inference...", flush=True)
            answer = api("generate", dict(model=MODEL, prompt="Reply with OK", stream=False,
                                          think=False, options=dict(num_predict=32)), timeout=300)
            if not answer.get("response", "").strip():
                raise RuntimeError("Empty inference response. Check Ollama and available memory.")
            run("ollama", "ps")
            if setup:
                (BASE / "ready-git-v1").touch()
            os.environ["PATH"] = str(PY.parent) + os.pathsep + os.environ["PATH"]
            os.environ["VIRTUAL_ENV"] = str(PY.parent.parent)
            print("Ready. Use /add to select files, /diff to inspect changes and /exit to quit.")
            run(AIDER, "--model", "ollama_chat/" + MODEL, "--no-auto-commits", "--no-analytics",
                "--no-gitignore", "--no-dirty-commits", "--chat-history-file", BASE / "chat.md",
                "--input-history-file", BASE / "input.history",
                "--no-check-update", "--map-tokens", "512", "--read", "AGENTS.md", cwd=REPO)
        finally:
            if server.poll() is None:
                server.terminate()
                server.wait(timeout=15)


def main():
    BASE.mkdir(exist_ok=True)
    os.chdir(BASE)
    os.environ["PYTHONUTF8"] = "1"
    mode = sys.argv[1] if len(sys.argv) > 1 else "start"
    setup = mode == "repair" or not all(p.exists() for p in (PY, AIDER, BASE / "ready-git-v1"))
    if setup:
        install()
        checks()
    else:
        checkout()
    if mode == "check":
        if not setup:
            checks()
        return
    if mode == "shell":
        os.environ["PATH"] = str(PY.parent) + os.pathsep + os.environ["PATH"]
        os.environ["VIRTUAL_ENV"] = str(PY.parent.parent)
        run("cmd.exe", "/d", "/k", cwd=REPO)
        return
    session(setup)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as error:
        print("Stopped:", error, "\nSee README.txt. Retry with Repair.cmd after fixing the error.")
        sys.exit(1)
