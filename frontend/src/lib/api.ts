import { mockDiagnose, mockRun, mockVerify } from '@/lib/mock'
import type {
  ApiErrorKind,
  DiagnoseRequest,
  Diagnosis,
  ErrorSource,
  RunRequest,
  RunResult,
  VerifyRequest,
  VerifyResult,
  WorkspaceError,
} from '@/lib/types'

const FALLBACK_API_BASE_URL = 'http://127.0.0.1:8001'

const REQUEST_TIMEOUTS_MS = {
  diagnose: 135_000,
  run: 20_000,
  verify: 135_000,
} as const

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || FALLBACK_API_BASE_URL).replace(
  /\/+$/,
  '',
)

export class ApiError extends Error {
  kind: ApiErrorKind

  constructor(kind: ApiErrorKind, message: string) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDiagnosis(value: unknown): value is Diagnosis {
  return (
    isRecord(value) &&
    typeof value.misconception === 'string' &&
    typeof value.hypothesis === 'string' &&
    typeof value.counterexample_input === 'string' &&
    typeof value.explanation === 'string'
  )
}

function isRunResult(value: unknown): value is RunResult {
  return (
    isRecord(value) &&
    typeof value.stdout === 'string' &&
    typeof value.stderr === 'string' &&
    typeof value.timed_out === 'boolean'
  )
}

function isVerifyResult(value: unknown): value is VerifyResult {
  return isRecord(value) && typeof value.matched === 'boolean' && typeof value.feedback === 'string'
}

async function postJson(path: string, body: unknown, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    if (controller.signal.aborted) {
      throw new ApiError(
        'request-timeout',
        `${path} did not respond within ${Math.round(timeoutMs / 1000)} seconds.`,
      )
    }
    throw new ApiError('unreachable', `Could not reach ${API_BASE_URL}${path}.`)
  } finally {
    clearTimeout(timer)
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    if (!response.ok) {
      throw new ApiError('server', `${path} failed with HTTP ${response.status}.`)
    }
    throw new ApiError('invalid-response', `${path} returned a response that was not valid JSON.`)
  }

  if (!response.ok) {
    const detail =
      isRecord(payload) && payload.detail !== undefined
        ? typeof payload.detail === 'string'
          ? payload.detail
          : JSON.stringify(payload.detail)
        : ''
    throw new ApiError(
      'server',
      detail
        ? `${path} failed with HTTP ${response.status}: ${detail}`
        : `${path} failed with HTTP ${response.status}.`,
    )
  }

  return payload
}

export async function diagnose(
  code: string,
  mock: boolean,
  options?: {
    problemId?: string
    task?: string
    call?: string
    actual?: string
    expected?: string
    pattern?: string
    trace?: string
  },
): Promise<Diagnosis> {
  if (mock) return mockDiagnose(code)

  const body: DiagnoseRequest = {
    problem_id: options?.problemId ?? 'custom',
    task: options?.task ?? 'Diagnose the misconception in this Python snippet.',
    code,
    pattern: options?.pattern ?? '',
    call: options?.call ?? '',
    actual: options?.actual ?? '',
    expected: options?.expected ?? '',
    trace: options?.trace ?? '',
  }
  const payload = await postJson('/diagnose', body, REQUEST_TIMEOUTS_MS.diagnose)
  if (!isDiagnosis(payload)) {
    throw new ApiError('invalid-response', 'POST /diagnose returned an unexpected payload.')
  }
  return payload
}

export async function runCode(code: string, call: string, mock: boolean): Promise<RunResult> {
  if (mock) return mockRun(code, call)

  const body: RunRequest = { code, call }
  const payload = await postJson('/run', body, REQUEST_TIMEOUTS_MS.run)
  if (!isRunResult(payload)) {
    throw new ApiError('invalid-response', 'POST /run returned an unexpected payload.')
  }
  return payload
}

export async function verifyPrediction(request: VerifyRequest, mock: boolean): Promise<VerifyResult> {
  if (mock) return mockVerify(request)

  const payload = await postJson('/verify', request, REQUEST_TIMEOUTS_MS.verify)
  if (!isVerifyResult(payload)) {
    throw new ApiError('invalid-response', 'POST /verify returned an unexpected payload.')
  }
  return payload
}

export function toWorkspaceError(error: unknown, source: ErrorSource): WorkspaceError {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case 'unreachable':
        return {
          kind: 'unreachable',
          source,
          title: 'Backend unreachable — switch to Mock Mode',
          detail: `${error.message} Start the API on ${API_BASE_URL}, or turn Mock Mode on to keep working offline.`,
        }
      case 'request-timeout':
        return {
          kind: 'request-timeout',
          source,
          title: 'Request timed out',
          detail: `${error.message} The backend may be busy or stuck.`,
        }
      case 'invalid-response':
        return {
          kind: 'invalid-response',
          source,
          title: 'Unexpected backend response',
          detail: error.message,
        }
      case 'server':
        return {
          kind: 'server',
          source,
          title: 'Backend error',
          detail: error.message,
        }
    }
  }

  return {
    kind: 'server',
    source,
    title: 'Something went wrong',
    detail: error instanceof Error ? error.message : 'An unknown error occurred.',
  }
}