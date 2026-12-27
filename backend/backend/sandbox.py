from __future__ import annotations

import ast
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any


def _looks_like_python_call(call: str) -> bool:
    text = call.strip()
    if not text or "\n" in text:
        return False
    try:
        tree = ast.parse(text, mode="eval")
        return isinstance(tree.body, ast.Call)
    except SyntaxError:
        return False


def run_code(code: str, call: str = "", timeout_s: float = 5.0) -> dict[str, Any]:
    """Execute student Python code in a short-lived subprocess."""
    call_str = call or ""
    uses_stdin = "input(" in code
    use_expr = (not uses_stdin) and _looks_like_python_call(call_str)

    if use_expr:
        harness = (
            f"{code}\n\n"
            "if __name__ == '__main__':\n"
            f"    __result = {call_str.strip()}\n"
            "    print(repr(__result))\n"
        )
        stdin_data = None
    else:
        harness = code
        if call_str:
            stdin_data = call_str if call_str.endswith("\n") else f"{call_str}\n"
        else:
            stdin_data = "\n" if uses_stdin else None

    with tempfile.TemporaryDirectory() as tmpdir:
        script_path = Path(tmpdir) / "student_run.py"
        script_path.write_text(harness, encoding="utf-8")

        try:
            proc = subprocess.run(
                [sys.executable, "-I", str(script_path)],
                cwd=tmpdir,
                input=stdin_data,
                capture_output=True,
                text=True,
                timeout=timeout_s,
                env={"PATH": "", "PYTHONIOENCODING": "utf-8"},
            )
            return {
                "stdout": proc.stdout.strip(),
                "stderr": proc.stderr.strip(),
                "timed_out": False,
            }
        except subprocess.TimeoutExpired as exc:
            out = (
                exc.stdout.decode("utf-8", errors="replace").strip()
                if isinstance(exc.stdout, bytes)
                else (exc.stdout or "").strip()
            )
            err = (
                exc.stderr.decode("utf-8", errors="replace").strip()
                if isinstance(exc.stderr, bytes)
                else (exc.stderr or "").strip()
            )
            return {
                "stdout": out,
                "stderr": err or f"Execution timed out after {timeout_s}s.",
                "timed_out": True,
            }