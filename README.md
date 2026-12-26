# Misconception Debugger

A student submits buggy Python for a known problem. We don't hand over the answer. We prove the code is wrong, ask the student to predict what it returns, and then show **what they misunderstood**.

ForgeHacks December 2026, AI + Education.

This README covers **Role A: finding the wrong belief behind a bug**. The problems and code runner (B) and the screens (C) are not in this repo yet.

## Contents

1. [How Role A works](#1-how-role-a-works)
2. [Files](#2-files)
3. [Run it](#3-run-it)
4. [API for the frontend](#4-api-for-the-frontend)
5. [What the engine must send](#5-what-the-engine-must-send)
6. [What was done](#6-what-was-done)
7. [Model and dataset](#7-model-and-dataset)
8. [Results](#8-results)
9. [Known limits](#9-known-limits)
10. [Next steps](#10-next-steps)

## 1. How Role A works

Example: a student writes `return list(set(lst))` to remove duplicates. For `[2, 1]` it returns `[1, 2]`, but the task needs `[2, 1]`. We ask:

> Were you thinking that set() keeps the items in the order they first appeared?

`diagnose()` tries four things in order and stops at the first that works:

| Step | What it does | `source` | Speed |
|---|---|---|---|
| 1. Label | Looks up the pattern ID in `patterns_to_label.json` | `known` | instant |
| 2. Rule | Recognises the mistake from the error and the code, using `rules.py` | `known` | instant |
| 3. Local model | Asks a small AI model running on the same computer | `guess` | about 4 s, up to about 17 s for the first one |
| 4. Facts only | "Your code returned X, but the task needs Y" | `unknown` | instant |

Steps 1 and 2 use no AI. If Ollama is off, step 3 is skipped and the app still works.

**Words we use**

- **Pattern:** one type of wrong behaviour. Codes that give the same outputs on the same test inputs share a pattern ID.
- **Label:** the belief and explanation written for a pattern.
- **Rule:** a check that recognises a mistake without needing a pattern ID.

## 2. Files

| File | Purpose |
|---|---|
| `Code/diagnose.py` | `diagnose()` and `judge_prediction()` |
| `Code/rules.py` | 69 rules for recognising mistakes |
| `Code/patterns_to_label.json` | 25 common patterns, 24 with labels |
| `Code/api.py` | The API the frontend calls |
| `Code/sample_from_b.json` | 10 real buggy submissions for testing |

## 3. Run it

You need Python 3.11. For step 3 you also need [Ollama](https://ollama.com), but everything else works without it.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install fastapi==0.168.4 uvicorn==0.58.0
ollama pull qwen3.5:4b

cd Code
..\.venv\Scripts\python.exe diagnose.py                          # try the 10 sample bugs
..\.venv\Scripts\python.exe -m uvicorn api:app --port 8000       # start the API
```

Restart the API after changing labels or rules. Send one request before a demo, because the first model answer is slower.

## 4. API for the frontend

Address: `http://localhost:8000`. There is a test page at `/docs` (it needs internet; the API does not).

| Endpoint | Send | Get back |
|---|---|---|
| `POST /diagnose` | the case from section 5 | `{"source", "belief", "explanation", "buggy_line"}` |
| `POST /judge` | `{"prediction": "[2, 1]", "case": {...}}` | `{"result": "surprised"}` |

`belief` is empty when `source` is `unknown`. `buggy_line` is often empty.

What to do with the `/judge` result:

| Result | Meaning | Show |
|---|---|---|
| `surprised` | They predicted the correct answer, so they thought the code worked | The belief |
| `saw_it_coming` | They predicted the wrong output | Skip the belief and ask them to fix it |
| `other_belief` | They predicted something else | Ask why, and show the trace |

**For C:**

- Call `/diagnose` as soon as a failing input is found, but don't show the result until the student has predicted. This hides the model's delay.
- Always show a `guess` as a question, never as a fact.
- Only `localhost:5173` and `127.0.0.1:5173` can call the API from a browser. For another address, change `allow_origins` in `api.py`.

## 5. What the engine must send

One object for each wrong submission:

```json
{
  "problem_id": "question_3",
  "task": "what the function should do",
  "code": "the student's code",
  "pattern": "b706847f4a",
  "call": "remove_extras([2, 1])",
  "actual": "[1, 2]",
  "expected": "[2, 1]",
  "trace": "each line that ran, with variable values"
}
```

All fields are required except `trace`. If there is no pattern ID, send `""` and the rules still work.

**For B:**

- `actual` and `expected` are Python `repr` strings.
- **If the code crashes,** send the full error as `actual`, for example `IndexError: list index out of range`. Many rules depend on this.
- **If it returns nothing,** send `None`.
- **Please test empty lists and tuples.** Many real mistakes only show up there.
- **Pattern IDs** must match `patterns_to_label.json`, or the labels won't be used. Where possible, use the `call` saved with the pattern, because some explanations mention that exact input.
- Don't use text lists with repeats, like `['b', 'a', 'b']`, to build IDs for `remove_extras`. Python can order a set of text differently on each run, so the ID can change.

**Still to agree:** what to send for correct code, syntax errors, and code that never finishes.

## 6. What was done

1. **Ran the starting version.** It worked on all 10 samples, but only 2 of 25 patterns had labels. By our reading, 4 of the model's 8 guesses were wrong.
2. **Wrote labels for 22 more patterns** after reading their example codes. One pattern, `b66e26c60d`, has no label because its 5 examples have 5 different mistakes. Rules explain those instead (see step 7).
3. **Built the API** and tested it with Ollama on and unreachable.
4. **Tested the labels on the full Refactory dataset.** They fit well but reached only 18% of wrong submissions, because they covered wrong values and not crashes or `None`.
5. **Wrote 64 rules** to cover those cases, using one half of the data and keeping the other half hidden for testing.
6. **Reviewed the matches** on the hidden half and tightened the rules behind the poor ones.
7. **Added 5 rules** for `b66e26c60d`: 4 for specific mistakes and 1 general fallback. The results in section 8 were measured before this.

## 7. Model and dataset

**Model:** `qwen3.5:4b`, running locally through Ollama. No student code leaves the computer. We did not train or fine-tune it. It is only used when no label or rule fits.

**Dataset:** [Refactory](https://github.com/githubhuyang/refactory), from the National University of Singapore. It has 2,442 correct and 1,783 wrong submissions from 361 students, for 5 problems:

| ID | Function | Task |
|---|---|---|
| `question_1` | `search` | Find where a number belongs in a sorted sequence |
| `question_2` | `unique_day`, `unique_month`, `contains_unique_day` | Check for unique birthdays |
| `question_3` | `remove_extras` | Remove repeated items and keep the order |
| `question_4` | `sort_age` | Sort people from oldest to youngest |
| `question_5` | `top_k` | Return the k greatest values |

We used it to find common mistakes and to test our answers, not to train a model.

## 8. Results

**Coverage:** how many of the 1,783 wrong submissions get an instant answer, without AI.

| | Labels only | Labels + rules |
|---|---|---|
| Instant answer | 316 (18%) | **1,260 (71%)** |
| Instant answer if pattern IDs don't match | 0 | 1,234 (69%) |

Another 55 submissions are unfinished functions, which get their own message and are not counted above.

**Does it work on code we didn't design for?** These percentages leave out 61 submissions that our test inputs could not break.

| Half of the data | Instant answer |
|---|---|
| Used to write the rules | 75% |
| Hidden until testing | 71% |

**Are the answers right?** This was judged by reading the code, not by asking students.

| Check | Result |
|---|---|
| Labels on the full dataset | 2 of 316 clearly did not fit |
| Rules on the hidden half | about 13 poor fits in about 370 matches (about 96% fit) |
| Correct submissions that share a labelled pattern | 0 of 2,442 |

The 96% was measured before the poor rules were tightened. The matches have not all been read again since.

**API:** all 10 samples worked with Ollama on and unreachable, and all 30 test predictions were judged correctly.

## 9. Known limits

- The rules are written for these 5 problems. Some are general, but a new problem would need new ones.
- About a quarter of wrong submissions still go to the model, whose guesses are often wrong.
- Pattern IDs have not been tested with B's engine.
- The full app has not been tested together, or with Wi-Fi off.
- We have not tested with real students.

## 10. Next steps

Deadline: **Dec 27, 2026, 12:00 PM ET (10:30 PM IST)**.

| Order | Task | Who |
|---|---|---|
| 1 | Agree the open cases in section 5 | A + B |
| 2 | Send real cases from the engine to `/diagnose` | B, with A |
| 3 | Connect the screens to both endpoints | C, with A |
| 4 | Test the full flow with Ollama on, Ollama off and Wi-Fi off | everyone |
| 5 | Pick demo bugs that get an instant answer, and record the video (3 minutes at most) | C, with A |

Only if there is time: a follow-up question on similar code, or a teacher page showing common mistakes in a class.

## Credits

Both JSON files contain student code from **Refactory**, which is licensed under [LGPL-3.0](https://github.com/githubhuyang/refactory/blob/master/LICENSE).

> Yang Hu, Umair Z. Ahmed, Sergey Mechtaev, Ben Leong, Abhik Roychoudhury. *Re-factoring based Program Repair applied to Programming Assignments.* ASE 2019, pages 388-398.
