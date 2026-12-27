import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import httpx

from schemas import DiagnoseRequest, RunRequest, RunResponse, VerifyRequest
from sandbox import run_code

app = FastAPI(title="Misconception Debugger - Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

ROLE_A_URL = os.getenv("ROLE_A_URL", "http://127.0.0.1:8000")


@app.post("/diagnose")
async def diagnose_code(request: DiagnoseRequest):
    try:
        async with httpx.AsyncClient(timeout=130.0) as client:
            response = await client.post(
                f"{ROLE_A_URL}/diagnose",
                json=request.model_dump(),
            )
            response.raise_for_status()
            raw = response.json()
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Person A's diagnosis service is unavailable.")
    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=502, detail=f"Diagnosis service returned an error: {e.response.text}"
        )

    belief = str(raw.get("belief") or "").strip()
    source = str(raw.get("source") or "unknown")
    buggy_line = str(raw.get("buggy_line") or "").strip()
    explanation = str(raw.get("explanation") or "").strip()
    counterexample = str(raw.get("counterexample_input") or request.call or "2 4 6").strip()

    return {
        "misconception": belief or f"Mental model check ({source})",
        "hypothesis": f"Suspected line: {buggy_line}" if buggy_line else f"Diagnosis source: {source}",
        "counterexample_input": counterexample,
        "explanation": explanation,
    }


@app.post("/run", response_model=RunResponse)
def execute_code(request: RunRequest) -> RunResponse:
    result = run_code(request.code, request.call)
    return RunResponse(**result)


@app.post("/verify")
async def verify_prediction(request: VerifyRequest):
    try:
        case = request.model_dump(exclude={"prediction", "actual_output"})
        if not case.get("actual") and request.actual_output:
            case["actual"] = request.actual_output
        async with httpx.AsyncClient(timeout=130.0) as client:
            response = await client.post(
                f"{ROLE_A_URL}/judge",
                json={"case": case, "prediction": request.prediction},
            )
            response.raise_for_status()
            raw = response.json()
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Person A's judging service is unavailable.")
    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=502, detail=f"Judging service returned an error: {e.response.text}"
        )

    verdict = str(raw.get("result") or "other_belief")
    matched = verdict == "saw_it_coming"
    feedback_map = {
        "saw_it_coming": "Your prediction matched what the code actually produced.",
        "surprised": "You predicted the expected output, but the buggy code behaved differently.",
        "other_belief": "Your prediction differed from both the actual and expected output.",
    }
    return {
        "matched": matched,
        "feedback": feedback_map.get(verdict, f"Judgment: {verdict}"),
    }


@app.get("/")
def home():
    return {"message": "Misconception Debugger Backend is running!"}