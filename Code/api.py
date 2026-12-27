from fastapi import Body, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from diagnose import diagnose, judge_prediction, load_labels

app = FastAPI(title="Misconception Debugger: Role A")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8001",
        "http://127.0.0.1:8001",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)
labels = load_labels()


class Case(BaseModel):
    """One wrong submission, as sent by B."""

    problem_id: str = "custom"
    task: str = "Diagnose the misconception in this Python snippet."
    code: str
    pattern: str = ""
    call: str = ""
    actual: str = ""
    expected: str = ""
    trace: str = ""


@app.post("/diagnose")
def diagnose_bug(case: Case):
    return diagnose(case.model_dump(), labels)


@app.post("/judge")
def judge(case: Case, prediction: str = Body()):
    return {"result": judge_prediction(prediction, case.model_dump())}