"""Role A: find the wrong belief behind a student's bug.

Order of trust:
  1. known   - a pattern your team has labelled (patterns_to_label.json),
               or a mistake proven by the code and the result (rules.py)
  2. guess   - the local model's guess, always shown to the student as a question
  3. unknown - no belief, just the proven facts

Run:  python diagnose.py          tries every bug in sample_from_b.json
      python diagnose.py 3        tries only the first 3
Needs Ollama running, with:  ollama pull qwen3.5:4b
"""
import ast
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

from rules import find_rule

HERE = Path(__file__).resolve().parent
OLLAMA_URL = "http://localhost:11434/api/chat"
MODEL = "qwen3.5:4b"

SCHEMA = {
    "type": "object",
    "properties": {"buggy_line": {"type": "string"}, "belief": {"type": "string"}},
    "required": ["buggy_line", "belief"],
}

PROMPT = """A beginner wrote Python code that is wrong. We ran it, so the outputs below are facts. Do not dispute them.

TASK: {task}

STUDENT CODE:
{code}

CALL: {call}
STUDENT CODE RETURNED: {actual}
CORRECT RESULT: {expected}

Work out which line makes the result wrong, and what the student wrongly believed when writing it.
Return JSON:
- buggy_line: that one line, copied exactly from the student code
- belief: one short question starting "Were you thinking that". It must describe a FALSE idea about how this code or Python behaves. Do not give the fix."""


def load_labels(path=HERE / "patterns_to_label.json"):
    patterns = json.loads(Path(path).read_text(encoding="utf-8"))
    return {p["pattern"]: p for p in patterns if p["belief"].strip()}


def ask_model(prompt):
    body = {
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "format": SCHEMA,
        "think": False,
        "stream": False,
        "keep_alive": "30m",
        "options": {"temperature": 0, "num_ctx": 4096, "num_predict": 250},
    }
    request = urllib.request.Request(
        OLLAMA_URL, json.dumps(body).encode(), {"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.load(response)["message"]["content"]


def diagnose(case, labels):
    """Input: one result from B. Output: always safe to show to a student."""
    crashed = re.match(r"\w+(Error|Exception)\b", case["actual"])
    facts = f"Your code {'stopped with' if crashed else 'returned'} {case['actual']}, but the task needs {case['expected']}."
    label = labels.get(case["pattern"])
    # Different mistakes can give identical outputs, so a label can also require some code.
    if label and label.get("code_must_contain", "") in case["code"]:
        return {"source": "known", "belief": label["belief"],
                "explanation": label["explanation"] or facts, "buggy_line": ""}
    rule = find_rule(case)
    if rule:
        return {"source": "known", "belief": rule["belief"],
                "explanation": rule["explanation"], "buggy_line": ""}
    prompt = PROMPT.format(**case)
    for _ in range(2):  # one retry if the JSON is broken
        try:
            answer = json.loads(ask_model(prompt))
            belief, line = answer["belief"].strip(), answer["buggy_line"].strip()
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
        except OSError as error:  # Ollama is off or too slow: the app must still work
            print(f"   [model unavailable: {error}]")
            break
        real_lines = [text.strip() for text in case["code"].splitlines()]
        if belief:
            return {"source": "guess", "belief": belief, "explanation": facts,
                    "buggy_line": line if line in real_lines else ""}
    return {"source": "unknown", "belief": "", "explanation": facts, "buggy_line": ""}


def same_value(a, b):
    """'[1,2]' equals '[1, 2]', but '1' does not equal 'True'."""
    try:
        return repr(ast.literal_eval(a.strip())) == repr(ast.literal_eval(b.strip()))
    except (ValueError, SyntaxError):
        return a.strip() == b.strip()


def judge_prediction(prediction, case):
    """What the student's prediction tells us. Plain code, no AI."""
    if same_value(prediction, case["actual"]):
        return "saw_it_coming"  # they already understand what the code does
    if same_value(prediction, case["expected"]):
        return "surprised"  # they thought the code worked: show the belief
    return "other_belief"  # they expected something else: ask them why


if __name__ == "__main__":
    labels = load_labels()
    cases = json.loads((HERE / "sample_from_b.json").read_text(encoding="utf-8"))
    if len(sys.argv) > 1:
        cases = cases[: int(sys.argv[1])]
    print(f"{len(labels)} patterns labelled so far")
    for number, case in enumerate(cases, 1):
        start = time.time()
        result = diagnose(case, labels)
        print(f"\n#{number} {case['call']} -> {case['actual']} (should be {case['expected']})")
        print(f"   source:  {result['source']}")
        print(f"   belief:  {result['belief'] or '(none)'}")
        print(f"   explain: {result['explanation']}")
        print(f"   line:    {result['buggy_line'] or '(none)'}")
        print(f"   {time.time() - start:.1f}s")
