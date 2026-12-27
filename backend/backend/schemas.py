from pydantic import BaseModel


class DiagnoseRequest(BaseModel):
    problem_id: str = "custom"
    task: str = "Diagnose the misconception in this Python snippet."
    code: str
    pattern: str = ""
    call: str = ""
    actual: str = ""
    expected: str = ""
    trace: str = ""


class RunRequest(BaseModel):
    code: str
    call: str = ""


class VerifyRequest(BaseModel):
    problem_id: str = "custom"
    task: str = "Diagnose the misconception in this Python snippet."
    code: str
    pattern: str = ""
    call: str = ""
    actual: str = ""
    expected: str = ""
    trace: str = ""
    prediction: str
    actual_output: str = ""


class RunResponse(BaseModel):
    stdout: str
    stderr: str
    timed_out: bool