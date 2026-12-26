"""Role A API: lets the app call diagnose() and judge_prediction().

Run from this folder:
    ..\\.venv\\Scripts\\python.exe -m uvicorn api:app --port 8000
Restart it after changing patterns_to_label.json, because labels load at startup.
"""
from fastapi import Body, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from diagnose import diagnose, judge_prediction, load_labels

app = FastAPI(title="Misconception Debugger: Role A")
# Lets C's app, which runs at a different local address, call this one.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)
labels = load_labels()


class Case(BaseModel):
    """One wrong submission, as sent by B."""

    problem_id: str
    task: str
    code: str
    pattern: str
    call: str
    actual: str
    expected: str
    trace: str = ""


@app.post("/diagnose")
def diagnose_bug(case: Case):
    return diagnose(case.model_dump(), labels)


@app.post("/judge")
def judge(case: Case, prediction: str = Body()):
    return {"result": judge_prediction(prediction, case.model_dump())}
