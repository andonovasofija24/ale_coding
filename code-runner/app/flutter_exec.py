"""
Runs ONE Flutter widget test inside the sandbox (as the slot user) and turns `flutter test`'s JSON report into what
the runner expects from any program:

    stdout   : what the test printed (print / debugPrint), compared with the expected output
    stderr   : "COMPILE ERROR\\n..." or "RUNTIME ERROR\\n..." (exit code 1) when the code does not compile or the
               test throws / an expect() fails

Standalone on purpose (run with `python3 -I`): it imports nothing from the runner.

    python3 -I -B flutter_exec.py <project dir>
"""
import json
import os
import re
import subprocess
import sys

FLUTTER_ROOT = os.environ.get("FLUTTER_ROOT", "/opt/flutter")
DART = os.path.join(FLUTTER_ROOT, "bin", "cache", "dart-sdk", "bin", "dart")
TOOL = [DART, "--packages=" + os.path.join(FLUTTER_ROOT, "packages", "flutter_tools", ".dart_tool", "package_config.json"),
        os.path.join(FLUTTER_ROOT, "bin", "cache", "flutter_tools.snapshot")]
TEST_FILE = "test/ale_test.dart"

# Lines of the test file the platform writes before the teacher's test code (see languages.build_flutter):
# compiler messages in the test file are shifted back by this many lines.
TEST_HEADER_LINES = int(os.environ.get("ALE_TEST_HEADER_LINES", "0"))
SOLUTION_HEADER_LINES = int(os.environ.get("ALE_SOLUTION_HEADER_LINES", "0"))


def _clean(text: str, project: str) -> str:
    """Paths relative to the project, the platform's own lines out of the line numbers, no Flutter tool noise."""
    text = text.replace("file://" + project + "/", "").replace(project + "/", "")

    def shift(m: re.Match) -> str:
        name, line = m.group(1), int(m.group(2))
        name = name + ".dart"
        off = SOLUTION_HEADER_LINES if name.endswith("solution.dart") else TEST_HEADER_LINES
        return f"{name}:{max(1, line - off)}"
    text = re.sub(r"((?:package:ale_app/|lib/)solution|test/ale_test)\.dart:(\d+)", lambda m: shift(m), text)
    text = re.sub(r"(?:package:ale_app/|lib/)solution\.dart", "solution.dart", text).replace("test/ale_test.dart", "test.dart")
    text = re.sub(r"Compilation failed for testPath=\S+:\s*", "", text)
    drop = ("To run this test again:", "The test description was:", "══╡", "════", "When the exception was thrown",
            "Test failed. See exception logs above.")
    return "\n".join(ln for ln in text.splitlines() if not ln.strip().startswith(drop)).strip()


def main() -> int:
    project = os.path.abspath(sys.argv[1])
    env = dict(os.environ)
    env.update({"FLUTTER_ROOT": FLUTTER_ROOT, "FLUTTER_ALREADY_LOCKED": "true", "FLUTTER_SUPPRESS_ANALYTICS": "true",
                "CI": "true", "PUB_ENVIRONMENT": "flutter_cli:ale",
                # the SDK belongs to root; git (used by the tool for its version) must accept it anyway
                "GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "safe.directory", "GIT_CONFIG_VALUE_0": "*"})
    p = subprocess.run(TOOL + ["--no-version-check", "--suppress-analytics", "test", "--no-pub", "--reporter", "json",
                               "--timeout", "none", TEST_FILE],
                       cwd=project, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace")
    printed: list[str] = []
    load_errors: list[str] = []
    test_errors: list[str] = []
    other: list[str] = []
    loading_ids: set[int] = set()
    passed = False
    for line in p.stdout.splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            if line.strip():
                other.append(line)
            continue
        if not isinstance(ev, dict):
            continue
        kind = ev.get("type")
        if kind == "testStart":
            test = ev.get("test") or {}
            if str(test.get("name", "")).startswith("loading "):
                loading_ids.add(test.get("id"))
        elif kind == "print":
            printed.append(str(ev.get("message", "")))
        elif kind == "error":
            msg = str(ev.get("error", "")).strip()
            stack = str(ev.get("stackTrace", "")).strip()
            # keep only the stack frames in the student's or the test's code
            frames = [f for f in stack.splitlines() if "solution.dart" in f or "ale_test.dart" in f][:6]
            text = msg + ("\n" + "\n".join(frames) if frames else "")
            (load_errors if ev.get("testID") in loading_ids else test_errors).append(text)
        elif kind == "testDone" and not ev.get("hidden") and ev.get("result") == "success":
            passed = True
    sys.stdout.write("".join(m + "\n" for m in printed))
    sys.stdout.flush()
    compile_failed = load_errors or (not passed and not test_errors and
                                     re.search(r"(?m)^\S+\.dart:\d+:\d+: Error:", p.stdout + p.stderr))
    if compile_failed:
        details = "\n".join(load_errors) or "\n".join(other) or p.stderr
        details = re.sub(r"^Failed to load \"[^\"]*\":\s*", "", details.strip())
        sys.stderr.write("COMPILE ERROR\n" + _clean(details, project)[-4000:] + "\n")
        return 1
    if test_errors:
        sys.stderr.write("RUNTIME ERROR\n" + _clean("\n\n".join(test_errors), project)[-3000:] + "\n")
        return 1
    if not passed:
        why = (p.stderr.strip() or "\n".join(other[-20:]) or f"flutter test exited with code {p.returncode}")
        sys.stderr.write("RUNTIME ERROR\n" + _clean(why, project)[-3000:] + "\n")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
