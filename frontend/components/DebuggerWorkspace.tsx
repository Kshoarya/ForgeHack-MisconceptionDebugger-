'use client'

import { useCallback, useEffect, useState } from 'react'
import { CodeEditorPane } from '@/components/CodeEditorPane'
import { ErrorBanner } from '@/components/ErrorBanner'
import { GuidedLoop } from '@/components/GuidedLoop'
import { HistoryDrawer } from '@/components/HistoryDrawer'
import { WorkspaceHeader } from '@/components/WorkspaceHeader'
import { diagnose, runCode, toWorkspaceError, verifyPrediction } from '@/lib/api'
import { localVerify } from '@/lib/compare'
import { HISTORY_LIMIT, loadHistory, saveHistory } from '@/lib/history'
import { getSnippet, SAMPLE_SNIPPETS } from '@/lib/snippets'
import type {
  Diagnosis,
  HistoryEntry,
  RunResult,
  VerifyResult,
  WorkspaceError,
} from '@/lib/types'

const INITIAL_SNIPPET = SAMPLE_SNIPPETS[0]

function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function DebuggerWorkspace() {
  const [snippetId, setSnippetId] = useState(INITIAL_SNIPPET.id)
  const [code, setCode] = useState(INITIAL_SNIPPET.code)

  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null)
  const [diagnosisCode, setDiagnosisCode] = useState('')
  const [prediction, setPrediction] = useState('')
  const [sealedPrediction, setSealedPrediction] = useState<string | null>(null)
  const [runResult, setRunResult] = useState<RunResult | null>(null)
  const [verification, setVerification] = useState<VerifyResult | null>(null)

  const [diagnosing, setDiagnosing] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<WorkspaceError | null>(null)

  const [mockMode, setMockMode] = useState(true)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [focusSignal, setFocusSignal] = useState(0)

  const busy = diagnosing || running
  const isStale = diagnosis !== null && diagnosisCode !== code
  const currentSnippet = getSnippet(snippetId)
  const edited = currentSnippet ? code !== currentSnippet.code : code.trim().length > 0
  const sampleName = currentSnippet ? currentSnippet.name : 'Custom snippet'

  useEffect(() => {
    setHistory(loadHistory())
  }, [])

  const closeHistory = useCallback(() => setHistoryOpen(false), [])

  const clearRound = useCallback(() => {
    setDiagnosis(null)
    setDiagnosisCode('')
    setPrediction('')
    setSealedPrediction(null)
    setRunResult(null)
    setVerification(null)
    setError(null)
  }, [])

  function handleSelectSnippet(id: string) {
    if (diagnosing || running) return
    const snippet = getSnippet(id)
    if (!snippet) return
    setSnippetId(snippet.id)
    setCode(snippet.code)
    clearRound()
  }

  function handleCodeChange(next: string) {
    setCode(next)
    if (sealedPrediction !== null || runResult !== null || verification !== null) {
      setPrediction('')
      setSealedPrediction(null)
      setRunResult(null)
      setVerification(null)
      setError(null)
    }
  }

  function handleReset() {
    if (diagnosing || running) return
    setCode(currentSnippet ? currentSnippet.code : '')
    clearRound()
  }

  async function handleDiagnose() {
    if (diagnosing || running || code.trim().length === 0) return
    setDiagnosing(true)
    setError(null)
    try {
      const result = await diagnose(code, mockMode)
      setDiagnosis(result)
      setDiagnosisCode(code)
      setPrediction('')
      setSealedPrediction(null)
      setRunResult(null)
      setVerification(null)
    } catch (cause) {
      setError(toWorkspaceError(cause, 'diagnose'))
    } finally {
      setDiagnosing(false)
    }
  }

  function recordSession(args: {
    diagnosis: Diagnosis
    verdict: VerifyResult
    committedPrediction: string
    run: RunResult
  }) {
    const entry: HistoryEntry = {
      id: createEntryId(),
      timestamp: Date.now(),
      snippetName: currentSnippet
        ? `${currentSnippet.name}${code !== currentSnippet.code ? ' (edited)' : ''}`
        : 'Custom snippet',
      misconception: args.diagnosis.misconception,
      matched: args.verdict.matched,
      prediction: args.committedPrediction,
      actualOutput: args.run.stdout,
    }
    const next = [entry, ...history].slice(0, HISTORY_LIMIT)
    setHistory(next)
    saveHistory(next)
  }

  async function handleRun() {
    if (!diagnosis || isStale || sealedPrediction !== null || diagnosing || running) return
    const committedPrediction = prediction
    if (committedPrediction.trim().length === 0) return

    setRunning(true)
    setError(null)
    try {
      const result = await runCode(code, diagnosis.counterexample_input, mockMode)

      let verdict: VerifyResult
      if (result.timed_out) {
        setError({
          kind: 'execution-timeout',
          source: 'run',
          title: 'Execution timed out (infinite loop detected)',
          detail:
            'The program ran past the 5-second limit and was stopped before printing anything. Check your loop condition, then re-diagnose the fix.',
        })
        verdict = {
          matched: false,
          feedback:
            'The program never finished, so there was no output to compare against your prediction. Your guess stays on record.',
        }
      } else {
        try {
          verdict = await verifyPrediction(
            {
              code,
              input: diagnosis.counterexample_input,
              prediction: committedPrediction,
              actual_output: result.stdout,
            },
            mockMode,
          )
        } catch (cause) {
          setError(toWorkspaceError(cause, 'verify'))
          verdict = localVerify(committedPrediction, result.stdout)
        }
      }

      setSealedPrediction(committedPrediction)
      setRunResult(result)
      setVerification(verdict)
      recordSession({ diagnosis, verdict, committedPrediction, run: result })
    } catch (cause) {
      setError(toWorkspaceError(cause, 'run'))
    } finally {
      setRunning(false)
    }
  }

  function handleEditCode() {
    setPrediction('')
    setSealedPrediction(null)
    setRunResult(null)
    setVerification(null)
    setError(null)
    setFocusSignal((value) => value + 1)
  }

  function handleTryNext() {
    if (diagnosing || running) return
    const currentIndex = SAMPLE_SNIPPETS.findIndex((snippet) => snippet.id === snippetId)
    const next = SAMPLE_SNIPPETS[(currentIndex + 1) % SAMPLE_SNIPPETS.length]
    setSnippetId(next.id)
    setCode(next.code)
    clearRound()
  }

  function handleToggleMockMode(next: boolean) {
    setMockMode(next)
    setError(null)
  }

  function handleSwitchToMock() {
    setMockMode(true)
    setError(null)
  }

  function handleClearHistory() {
    setHistory([])
    saveHistory([])
  }

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <WorkspaceHeader
        snippets={SAMPLE_SNIPPETS}
        activeSnippetId={snippetId}
        onSelectSnippet={handleSelectSnippet}
        mockMode={mockMode}
        onToggleMockMode={handleToggleMockMode}
        historyCount={history.length}
        onOpenHistory={() => setHistoryOpen(true)}
        busy={busy}
      />

      <main className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[minmax(0,44fr)_minmax(0,56fr)]">
        <CodeEditorPane
          code={code}
          onCodeChange={handleCodeChange}
          sampleName={sampleName}
          edited={edited}
          busy={busy}
          diagnosing={diagnosing}
          hasDiagnosis={diagnosis !== null}
          stale={isStale}
          onDiagnose={handleDiagnose}
          onReset={handleReset}
          focusSignal={focusSignal}
        />

        <div className="flex min-h-0 flex-col bg-background">
          {error && (
            <div className="shrink-0 px-4 pt-4 lg:px-6">
              <ErrorBanner
                error={error}
                onDismiss={() => setError(null)}
                onSwitchToMock={handleSwitchToMock}
                mockMode={mockMode}
              />
            </div>
          )}

          <div className="min-h-0 flex-1 lg:overflow-y-auto">
            <GuidedLoop
              snippets={SAMPLE_SNIPPETS}
              diagnosis={diagnosis}
              stale={isStale}
              diagnosing={diagnosing}
              running={running}
              prediction={prediction}
              onPredictionChange={setPrediction}
              onRun={handleRun}
              sealedPrediction={sealedPrediction}
              actualOutput={runResult?.stdout ?? ''}
              stderr={runResult?.stderr ?? ''}
              timedOut={runResult?.timed_out ?? false}
              verification={verification}
              onSelectSnippet={handleSelectSnippet}
              onEditCode={handleEditCode}
              onTryNext={handleTryNext}
            />
          </div>
        </div>
      </main>

      <HistoryDrawer
        open={historyOpen}
        entries={history}
        onClose={closeHistory}
        onClear={handleClearHistory}
      />
    </div>
  )
}
