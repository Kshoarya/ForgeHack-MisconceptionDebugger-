export interface Diagnosis {
  misconception: string
  hypothesis: string
  counterexample_input: string
  explanation: string
}

export interface RunResult {
  stdout: string
  stderr: string
  timed_out: boolean
}

export interface VerifyResult {
  matched: boolean
  feedback: string
}

export interface DiagnoseRequest {
  problem_id?: string
  task?: string
  code: string
  pattern?: string
  call?: string
  actual?: string
  expected?: string
  trace?: string
}

export interface RunRequest {
  code: string
  call: string
}

export interface VerifyRequest {
  problem_id?: string
  task?: string
  code: string
  pattern?: string
  call?: string
  actual?: string
  expected?: string
  trace?: string
  prediction: string
  actual_output?: string
}

export interface SampleSnippet {
  id: string
  name: string
  description: string
  code: string
}

export interface HistoryEntry {
  id: string
  timestamp: number
  snippetName: string
  misconception: string
  matched: boolean
  prediction: string
  actualOutput: string
}

export type ApiErrorKind = 'unreachable' | 'request-timeout' | 'server' | 'invalid-response'

export type WorkspaceErrorKind = ApiErrorKind | 'execution-timeout'

export type ErrorSource = 'diagnose' | 'run' | 'verify'

export interface WorkspaceError {
  kind: WorkspaceErrorKind
  source: ErrorSource
  title: string
  detail: string
}