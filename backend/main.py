
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import httpx

from schemas import DiagnoseRequest, RunRequest, VerifyRequest
from sandbox import run_code


app = FastAPI(title="Misconception Debugger - Backend")


# Allow Person C's React frontend to communicate with us
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


# Person A's API
ROLE_A_URL = "http://127.0.0.1:8000"


# 1. Diagnose endpoint
@app.post("/diagnose")
async def diagnose_code(request: DiagnoseRequest):

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.post(
                f"{ROLE_A_URL}/diagnose",
                json=request.model_dump()
            )

            response.raise_for_status()

            return response.json()

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Person A's diagnosis service is unavailable."
        )

    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Diagnosis service returned an error: {e.response.text}"
        )


# 2. Run endpoint
@app.post("/run")
def execute_code(request: RunRequest):

    result = run_code(
        request.code,
        request.call
    )

    return result


# 3. Verify endpoint
@app.post("/verify")
async def verify_prediction(request: VerifyRequest):

    try:
        case = request.model_dump(exclude={"prediction"})

        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.post(
                f"{ROLE_A_URL}/judge",
                json={
                    "case": case,
                    "prediction": request.prediction
                }
            )

            response.raise_for_status()

            return response.json()

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Person A's judging service is unavailable."
        )

    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=502,
            detail=f"Judging service returned an error: {e.response.text}"
        )


@app.get("/")
def home():
    return {
        "message": "Misconception Debugger Backend is running!"
    }
